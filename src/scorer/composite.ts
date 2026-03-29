import { config } from "../config.js";
import { formatRate } from "../utils/helpers.js";
import type { ScreenerResult } from "../types.js";

const { scoring } = config;

/**
 * 종합 스코어링 (0~100점)
 *
 * 기본필터점수(30점)     — 지주회사/고배당/저PBR 해당 개수 × 10
 * 분리과세수혜(15점)     — 요건 충족 시 15점
 * 상법개정수혜(15점)     — 해당 항목 수에 비례
 * 주주환원필요성(15점)   — 과잉현금, 저배당, 자사주 보유 등
 * 주가누르기방지법(15점) — PBR갭비율에 비례
 * 비상장자회사테마(10점) — 해당 테마 수 × 3 (최대 10)
 */
export function calculateTotalScore(result: Partial<ScreenerResult>): number {
  let total = 0;

  // 1. 기본필터점수 (최대 30점)
  const categoryCount = result.categories?.length ?? 0;
  total += Math.min(categoryCount * 10, scoring.basicFilter);

  // 2. 분리과세수혜 (15점)
  if (result.taxBenefitEligible) {
    total += scoring.taxBenefit;
  }

  // 3. 상법개정수혜 (최대 15점, 6개 항목 기준)
  const govCount = result.governanceBenefits?.length ?? 0;
  total += Math.min(Math.round((govCount / 6) * scoring.governance), scoring.governance);

  // 4. 주주환원필요성 (최대 15점)
  total += calcShareholderReturnScore(result);

  // 5. 주가누르기방지법 (최대 15점, PBR갭비율 비례)
  const pbrGap = result.pbrGapRatio ?? 0;
  if (pbrGap > 0) {
    // PBR갭비율 100% 이상이면 만점, 선형 비례
    total += Math.min(Math.round((pbrGap / 100) * scoring.antiSuppression), scoring.antiSuppression);
  }

  // 6. 비상장자회사테마 (최대 10점, 테마 수 × 3)
  const themeCount = result.subsidiaryThemes?.length ?? 0;
  total += Math.min(themeCount * 3, scoring.subsidiaryTheme);

  return Math.min(total, 100);
}

/** 주주환원필요성 점수 계산 (최대 15점) */
function calcShareholderReturnScore(result: Partial<ScreenerResult>): number {
  let score = 0;

  // 대주주 지분율 30% 이상이면서 배당성향 20% 미만
  if (
    (result.majorShareholderRatio ?? 0) >= config.screening.majorShareholderThreshold &&
    (result.payoutRatio ?? 100) < config.screening.lowPayoutThreshold
  ) {
    score += 5;
  }

  // 자사주 보유비율 5% 이상 (소각 의무화 대상)
  if ((result.treasuryStockRatio ?? 0) >= config.screening.treasuryStockThreshold) {
    score += 4;
  }

  // 현금성 자산 비율 30% 이상
  if ((result.cashRatio ?? 0) >= config.screening.excessCashThreshold) {
    score += 4;
  }

  // 밸류업 미공시 (추가 감점 대신 공시 시 보너스 없음)
  // 이 항목은 별도 처리 불필요 — 기본 감점 아님

  return Math.min(score, 15);
}

/** 주주환원필요성 등급 계산 */
export function calcShareholderReturnNeed(result: Partial<ScreenerResult>): "상" | "중" | "하" {
  const score = calcShareholderReturnScore(result);
  if (score >= 10) return "상";
  if (score >= 5) return "중";
  return "하";
}

/** 투자 메모 자동 생성 */
export function generateInvestmentMemo(result: ScreenerResult): string {
  const memos: string[] = [];

  if (result.categories.includes("저PBR") && result.pbr < 0.3) {
    memos.push(`극단적 저평가 PBR ${result.pbr}`);
  }

  if (result.taxBenefitEligible) {
    memos.push("배당소득 분리과세 수혜");
  }

  if (result.pbrGapRatio > 50) {
    memos.push(`주가누르기방지법 PBR갭 ${formatRate(result.pbrGapRatio)}%`);
  }

  if (result.governanceBenefits.includes("다중대표소송")) {
    memos.push("다중대표소송 수혜 지주회사");
  }

  if (result.treasuryStockRatio >= 5) {
    memos.push(`자사주 ${formatRate(result.treasuryStockRatio)}% — 소각 의무 대상`);
  }

  if (result.subsidiaryThemes.length > 0) {
    memos.push(`비상장자회사 테마: ${result.subsidiaryThemes.join(", ")}`);
  }

  return memos.join(" | ");
}
