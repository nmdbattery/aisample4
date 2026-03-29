import { config } from "../config.js";
import type { StockBasic, DividendInfo } from "../types.js";

const { screening } = config;

/**
 * 고배당주 여부 판별
 *
 * 조건 (하나 이상 충족):
 * A. 배당수익률 3% 이상
 * B. 배당성향 40% 이상 (분리과세 요건 ①)
 * C. 배당성향 25% 이상 + 전년 대비 배당 10% 이상 증가 (분리과세 요건 ②)
 */
export function isHighDividend(stock: StockBasic, dividend?: DividendInfo): boolean {
  // 조건 A: 배당수익률 3% 이상
  if (stock.dividendYield >= screening.highDividendYieldThreshold) {
    return true;
  }

  if (!dividend) return false;

  // 조건 B: 배당성향 40% 이상
  if (dividend.payoutRatio >= screening.highDividendPayoutThreshold) {
    return true;
  }

  // 조건 C: 배당성향 25% 이상 + 전년비 10% 증배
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
