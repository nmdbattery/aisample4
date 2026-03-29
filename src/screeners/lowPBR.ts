import { config } from "../config.js";
import type { StockBasic } from "../types.js";

const { screening } = config;

export interface LowPBRResult {
  isLowPBR: boolean;
  isExtremeLow: boolean; // PBR 0.3배 미만 (극단적 저평가)
}

/**
 * 저PBR 여부 판별
 *
 * - PBR 0.8배 미만: 저PBR (주가누르기 방지법 PBR 하한선 기준)
 * - PBR 0.3배 미만: 극단적 저평가 플래그
 */
export function checkLowPBR(stock: StockBasic): LowPBRResult {
  const pbr = stock.pbr;

  // PBR이 0 이하인 경우 (적자 등) 제외
  if (pbr <= 0) {
    return { isLowPBR: false, isExtremeLow: false };
  }

  return {
    isLowPBR: pbr < screening.lowPbrThreshold,
    isExtremeLow: pbr < screening.extremeLowPbrThreshold,
  };
}
