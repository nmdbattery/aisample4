import { config } from "../config.js";
import type { DividendInfo } from "../types.js";

const { screening } = config;

/**
 * 배당소득 분리과세 수혜 여부 판별 (2026~2028, 3년 한시)
 *
 * 대상: 고배당 상장법인 (ETF·리츠 제외)의 현금배당
 * 요건 (택1):
 *   ① 배당성향 40% 이상
 *   ② 배당성향 25% 이상 + 전년 대비 10% 이상 배당 증가
 *
 * 세율: 2천만원↓ 14% / 2천만원~3억 20% / 3억~50억 25% / 50억↑ 30%
 */
export function isTaxBenefitEligible(dividend: DividendInfo | undefined): boolean {
  if (!dividend) return false;

  // 요건 ①: 배당성향 40% 이상
  if (dividend.payoutRatio >= screening.highDividendPayoutThreshold) {
    return true;
  }

  // 요건 ②: 배당성향 25% 이상 + 전년비 10% 증배
  if (dividend.payoutRatio >= screening.dividendPayoutAltThreshold) {
    if (dividend.prevDividendPerShare > 0) {
      const growthRate =
        ((dividend.dividendPerShare - dividend.prevDividendPerShare) /
          dividend.prevDividendPerShare) *
        100;
      if (growthRate >= screening.dividendGrowthThreshold) {
        return true;
      }
    }
  }

  return false;
}
