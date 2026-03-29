import axios, { type AxiosInstance } from "axios";
import PQueue from "p-queue";
import { config } from "../config.js";
import { logger } from "../utils/logger.js";
import { todayKSTDash } from "../utils/helpers.js";
import type { ScreenerResult } from "../types.js";

// Notion REST API 직접 호출 (SDK v5의 properties 무시 문제 우회)
const notionApi: AxiosInstance = axios.create({
  baseURL: "https://api.notion.com/v1",
  headers: {
    Authorization: `Bearer ${config.notion.token}`,
    "Content-Type": "application/json",
    "Notion-Version": "2022-06-28",
  },
});

// Notion API rate limiter: 초당 3회
const notionQueue = new PQueue({
  intervalCap: config.notion.rateLimit.max,
  interval: config.notion.rateLimit.interval,
  carryoverConcurrencyCount: true,
});

/** Notion 페이지 프로퍼티 구성 */
function buildProperties(result: ScreenerResult) {
  return {
    종목코드: { title: [{ text: { content: result.stockCode } }] },
    종목명: { rich_text: [{ text: { content: result.name } }] },
    카테고리: { multi_select: result.categories.map((c) => ({ name: c })) },
    현재가: { number: result.closingPrice },
    PBR: { number: result.pbr },
    배당수익률: { number: result.dividendYield },
    배당성향: { number: result.payoutRatio },
    시가총액: { number: result.marketCap },
    분리과세_수혜: { checkbox: result.taxBenefitEligible },
    상법개정_수혜: { multi_select: result.governanceBenefits.map((g) => ({ name: g })) },
    대주주지분율: { number: result.majorShareholderRatio },
    대주주연령대: result.majorShareholderAge
      ? { select: { name: result.majorShareholderAge } }
      : { select: null },
    PBR갭비율: { number: result.pbrGapRatio },
    주주환원필요성: { select: { name: result.shareholderReturnNeed } },
    자사주비율: { number: result.treasuryStockRatio },
    현금비율: { number: result.cashRatio },
    비상장자회사_테마: { multi_select: result.subsidiaryThemes.map((t) => ({ name: t })) },
    주요_비상장자회사: { rich_text: [{ text: { content: result.keySubsidiaries } }] },
    종합점수: { number: result.totalScore },
    업데이트일: { date: { start: result.updatedAt } },
    투자메모: { rich_text: [{ text: { content: result.investmentMemo } }] },
  };
}

/**
 * 스크리너 결과를 Notion 데이터베이스에 업로드
 */
export async function publishToNotion(results: ScreenerResult[]): Promise<void> {
  if (!config.notion.token || !config.notion.databaseId) {
    logger.warn("Notion 토큰 또는 DB ID가 설정되지 않음, 스킵");
    return;
  }

  logger.info(`Notion 업로드 시작: ${results.length}개 종목`);

  const existingPages = await getExistingPages();

  let created = 0;
  let updated = 0;

  for (const result of results) {
    const pageId = existingPages.get(result.stockCode);

    try {
      if (pageId) {
        await notionQueue.add(() =>
          notionApi.patch(`/pages/${pageId}`, {
            properties: buildProperties(result),
          }),
        );
        updated++;
      } else {
        await notionQueue.add(() =>
          notionApi.post("/pages", {
            parent: { database_id: config.notion.databaseId },
            properties: buildProperties(result),
          }),
        );
        created++;
      }
    } catch (error: any) {
      logger.warn(`Notion 업로드 실패 [${result.stockCode}]: ${error.response?.data?.message ?? error.message}`);
    }
  }

  logger.info(`Notion 업로드 완료: 신규 ${created}개, 업데이트 ${updated}개`);
}

/** 기존 Notion 페이지 목록 조회 (종목코드 → page_id) */
async function getExistingPages(): Promise<Map<string, string>> {
  const pageMap = new Map<string, string>();

  try {
    let hasMore = true;
    let startCursor: string | undefined;

    while (hasMore) {
      const response: any = await notionQueue.add(async () => {
        const body: any = {
          filter: {
            property: "종목코드",
            title: { is_not_empty: true },
          },
          page_size: 100,
        };
        if (startCursor) body.start_cursor = startCursor;

        const res = await notionApi.post(
          `/databases/${config.notion.databaseId}/query`,
          body,
        );
        return res.data;
      });

      for (const page of response.results) {
        const titleProp = page.properties?.종목코드?.title;
        if (titleProp?.[0]?.text?.content) {
          pageMap.set(titleProp[0].text.content, page.id);
        }
      }

      hasMore = response.has_more;
      startCursor = response.next_cursor ?? undefined;
    }
  } catch (error: any) {
    logger.error(`Notion 기존 페이지 조회 실패: ${error.response?.data?.message ?? error.message}`);
  }

  return pageMap;
}

/**
 * 일일 요약을 Notion 요약 테이블에 기록
 */
export async function publishDailySummary(
  results: ScreenerResult[],
  prevStockCodes: Set<string>,
): Promise<void> {
  if (!config.notion.token || !config.notion.summaryDatabaseId) {
    logger.warn("Notion 요약 DB ID가 설정되지 않음, 스킵");
    return;
  }

  const today = todayKSTDash();
  const currentCodes = new Set(results.map((r) => r.stockCode));

  const top5 = results
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 5)
    .map((r) => `${r.name}(${r.totalScore}점)`)
    .join(", ");

  const newEntries = results
    .filter((r) => !prevStockCodes.has(r.stockCode))
    .map((r) => r.name)
    .join(", ");
  const removed = [...prevStockCodes]
    .filter((code) => !currentCodes.has(code))
    .join(", ");

  try {
    await notionQueue.add(() =>
      notionApi.post("/pages", {
        parent: { database_id: config.notion.summaryDatabaseId },
        properties: {
          날짜: { title: [{ text: { content: today } }] },
          총_해당종목수: { number: results.length },
          TOP5_종목: { rich_text: [{ text: { content: top5 } }] },
          신규편입: { rich_text: [{ text: { content: newEntries || "없음" } }] },
          제외: { rich_text: [{ text: { content: removed || "없음" } }] },
          시장동향메모: { rich_text: [{ text: { content: "" } }] },
        },
      }),
    );
    logger.info("일일 요약 Notion 업로드 완료");
  } catch (error: any) {
    logger.error(`일일 요약 업로드 실패: ${error.response?.data?.message ?? error.message}`);
  }
}
