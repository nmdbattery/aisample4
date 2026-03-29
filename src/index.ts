import cron from "node-cron";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { config } from "./config.js";
import { logger } from "./utils/logger.js";
import { todayKSTDash, lastBusinessDay, toEokWon, delay } from "./utils/helpers.js";

// Scrapers
import { fetchAllStocksPbrData } from "./scrapers/krx.js";
import { fetchCorpCodeMap, fetchMajorShareholders, fetchDividendInfo, fetchSubsidiaries, fetchTreasuryStockRatio } from "./scrapers/dart.js";
import { fetchCashRatio } from "./scrapers/fnguide.js";
import { fetchValueUpIndexMembers } from "./scrapers/valueup.js";

// Screeners
import { isHoldingCompany } from "./screeners/holdingCompany.js";
import { isHighDividend } from "./screeners/highDividend.js";
import { checkLowPBR } from "./screeners/lowPBR.js";
import { isTaxBenefitEligible } from "./screeners/taxBenefit.js";
import { checkGovernanceBenefits } from "./screeners/governance.js";
import { checkInheritanceTarget } from "./screeners/inheritance.js";
import { checkSubsidiaryThemes } from "./screeners/subsidiaries.js";

// Scorer
import { calculateTotalScore, calcShareholderReturnNeed, generateInvestmentMemo } from "./scorer/composite.js";

// Output
import { publishToNotion, publishDailySummary } from "./notion/publisher.js";
import { saveResults, getPreviousStockCodes, closeDatabase } from "./db/sqlite.js";

import type { ScreenerResult } from "./types.js";

dayjs.extend(utc);
dayjs.extend(timezone);

/** 메인 스크리닝 프로세스 */
async function runScreener(): Promise<void> {
  const startTime = Date.now();
  const today = todayKSTDash();
  const bsnsYear = String(dayjs().tz("Asia/Seoul").year() - 1); // 직전 사업연도

  logger.info(`========== 스크리닝 시작 (${today}) ==========`);

  // Step 1: 데이터 수집
  logger.info("Step 1: 데이터 수집");

  const [stocks, corpCodeMap, valueUpMembers] = await Promise.all([
    fetchAllStocksPbrData(),
    fetchCorpCodeMap(),
    fetchValueUpIndexMembers(),
  ]);

  if (stocks.length === 0) {
    logger.error("KRX 데이터 수집 실패 — 스크리닝 중단");
    return;
  }

  logger.info(`수집 완료: ${stocks.length}개 종목, ${Object.keys(corpCodeMap).length}개 corp_code`);

  // Step 2: 1차 필터 (지주회사 / 고배당 / 저PBR)
  logger.info("Step 2: 1차 필터링");

  const candidates: Array<{
    stock: (typeof stocks)[0];
    categories: ScreenerResult["categories"];
    corpCode: string;
  }> = [];

  for (const stock of stocks) {
    const categories: ScreenerResult["categories"] = [];

    const holding = await isHoldingCompany(stock);
    if (holding) categories.push("지주회사");

    // 고배당 (KRX 데이터만으로 1차 판별)
    if (stock.dividendYield >= config.screening.highDividendYieldThreshold) {
      categories.push("고배당주");
    }

    const pbrResult = checkLowPBR(stock);
    if (pbrResult.isLowPBR) categories.push("저PBR");

    if (categories.length === 0) continue;

    const mapping = corpCodeMap[stock.stockCode];
    if (!mapping) continue; // DART corp_code 없으면 상세 분석 불가

    candidates.push({ stock, categories, corpCode: mapping.corpCode });
  }

  logger.info(`1차 필터 통과: ${candidates.length}개 종목`);

  // Step 3: 상세 분석 (DART + 네이버 금융)
  logger.info("Step 3: 상세 분석 (DART API)");

  const results: ScreenerResult[] = [];

  for (const { stock, categories, corpCode } of candidates) {
    try {
      // DART 데이터 수집 (rate limit 고려하여 순차 처리)
      const [shareholders, dividend, subsidiaries, treasuryRatio] = await Promise.all([
        fetchMajorShareholders(corpCode, bsnsYear),
        fetchDividendInfo(corpCode, bsnsYear),
        fetchSubsidiaries(corpCode, bsnsYear),
        fetchTreasuryStockRatio(corpCode, bsnsYear),
      ]);

      // 고배당 재판별 (DART 배당 데이터 기반)
      if (!categories.includes("고배당주") && isHighDividend(stock, dividend)) {
        categories.push("고배당주");
      }

      // 2차 필터: 분리과세 수혜
      const taxBenefit = isTaxBenefitEligible(dividend);

      // 대주주 지분율 합계
      const majorRatio = shareholders.reduce((sum, s) => sum + s.shareRatio, 0);
      const isHolding = categories.includes("지주회사");

      // 2차 필터: 상법개정 수혜
      const govBenefits = checkGovernanceBenefits(stock, shareholders, treasuryRatio, isHolding);

      // 3차 필터: 상속증여 주가누르기방지법
      const inheritance = checkInheritanceTarget(stock, shareholders, isHolding);

      // 3차 필터: 현금비율
      const cashRatio = await fetchCashRatio(stock.stockCode, stock.marketCap);

      // 4차 필터: 비상장자회사 테마
      const { themes, keySubsidiaries } = await checkSubsidiaryThemes(subsidiaries);

      // 결과 조합
      const partial: Partial<ScreenerResult> = {
        stockCode: stock.stockCode,
        name: stock.name,
        market: stock.market,
        closingPrice: stock.closingPrice,
        marketCap: toEokWon(stock.marketCap),
        pbr: stock.pbr,
        dividendYield: stock.dividendYield,
        payoutRatio: dividend.payoutRatio,
        categories,
        taxBenefitEligible: taxBenefit,
        governanceBenefits: govBenefits,
        majorShareholderRatio: majorRatio,
        majorShareholderAge: inheritance.majorShareholderAge,
        pbrGapRatio: inheritance.pbrGapRatio,
        treasuryStockRatio: treasuryRatio,
        cashRatio,
        subsidiaryThemes: themes,
        keySubsidiaries: keySubsidiaries.join(", "),
        updatedAt: today,
      };

      // 주주환원필요성 등급
      partial.shareholderReturnNeed = calcShareholderReturnNeed(partial);

      // 종합점수
      partial.totalScore = calculateTotalScore(partial);

      // 투자메모
      const fullResult = partial as ScreenerResult;
      fullResult.investmentMemo = generateInvestmentMemo(fullResult);

      results.push(fullResult);
    } catch (error) {
      logger.warn(`[${stock.stockCode} ${stock.name}] 상세 분석 실패, 스킵: ${error}`);
    }
  }

  // 점수 내림차순 정렬
  results.sort((a, b) => b.totalScore - a.totalScore);

  logger.info(`최종 결과: ${results.length}개 종목`);

  // Step 4: 결과 출력
  logger.info("Step 4: 결과 저장 및 업로드");

  // SQLite 저장
  const prevCodes = getPreviousStockCodes(today);
  saveResults(today, results);

  // Notion 업로드
  await publishToNotion(results);
  await publishDailySummary(results, prevCodes);

  // 상위 10개 콘솔 출력
  logger.info("===== TOP 10 종목 =====");
  for (const r of results.slice(0, 10)) {
    logger.info(
      `${r.totalScore}점 | ${r.name}(${r.stockCode}) | PBR ${r.pbr} | 배당 ${r.dividendYield}% | ${r.categories.join("/")}`,
    );
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  logger.info(`========== 스크리닝 완료 (소요: ${elapsed}초) ==========`);

  closeDatabase();
}

/** 메인 진입점 */
async function main(): Promise<void> {
  const isOnce = process.argv.includes("--once");

  if (isOnce) {
    logger.info("1회 실행 모드");
    await runScreener();
  } else {
    logger.info(`스케줄러 모드: ${config.schedule.cron} (${config.schedule.timezone})`);

    cron.schedule(
      config.schedule.cron,
      async () => {
        const day = dayjs().tz("Asia/Seoul").day();
        // 주말 스킵 (0=일, 6=토)
        if (day === 0 || day === 6) {
          logger.info("주말 — 스크리닝 스킵");
          return;
        }
        await runScreener();
      },
      { timezone: config.schedule.timezone },
    );

    logger.info("스케줄러 시작 완료. 대기 중...");
  }
}

main().catch((error) => {
  logger.error(`치명적 오류: ${error}`);
  process.exit(1);
});
