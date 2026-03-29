import { config } from "../config.js";
import { calcPbrGapRatio, formatRate } from "../utils/helpers.js";
import type { StockBasic, MajorShareholder } from "../types.js";

const { screening } = config;

export interface InheritanceResult {
  /** PBR갭비율: (BPS×0.8 - 현재주가) / 현재주가 × 100 — 양수이면 주가 올릴 유인 존재 */
  pbrGapRatio: number;
  /** 주가누르기방지법 대상 해당 여부 */
  isTarget: boolean;
  /** 대주주 연령대 추정 (공시 불가 시 빈 문자열) */
  majorShareholderAge: string;
  /** 투자 메모 */
  memo: string;
}

/**
 * 상속·증여 주가누르기방지법 대상 필터
 *
 * 스크리닝 기준:
 * 1. PBR 0.8배 미만
 * 2. 대주주(개인) 지분율이 높은 기업
 * 3. 지주회사 체제의 정점에 있는 기업
 *
 * PBR갭비율 = (BPS × 0.8 - 현재주가) / 현재주가 × 100
 *   → 양수이면 법안 통과 시 주가 상승 압력
 */
export function checkInheritanceTarget(
  stock: StockBasic,
  majorShareholders: MajorShareholder[],
  isHolding: boolean,
): InheritanceResult {
  const pbrGapRatio = calcPbrGapRatio(stock.bps, stock.closingPrice);
  const totalMajorRatio = majorShareholders.reduce((sum, s) => sum + s.shareRatio, 0);

  // PBR 0.8배 이상이면 대상 아님
  if (stock.pbr <= 0 || stock.pbr >= screening.lowPbrThreshold) {
    return {
      pbrGapRatio: 0,
      isTarget: false,
      majorShareholderAge: "",
      memo: "",
    };
  }

  const memos: string[] = [];

  // PBR 갭이 큰 경우
  if (pbrGapRatio > 50) {
    memos.push(`PBR갭 ${pbrGapRatio}% — 주가 상승 압력 매우 큼`);
  } else if (pbrGapRatio > 20) {
    memos.push(`PBR갭 ${pbrGapRatio}% — 주가 상승 유인 존재`);
  }

  // 대주주 지분율이 높은 경우
  if (totalMajorRatio >= 40) {
    memos.push(`대주주 지분 ${formatRate(totalMajorRatio)}% — 상속·증여 영향 큼`);
  }

  // 지주회사 체제 정점
  if (isHolding) {
    memos.push("지주회사 — 경영권 승계 핵심");
  }

  const isTarget =
    pbrGapRatio > 0 && (totalMajorRatio >= 20 || isHolding);

  return {
    pbrGapRatio,
    isTarget,
    majorShareholderAge: "", // 공시 자료에서 직접 추론 불가, 별도 데이터 필요
    memo: memos.join(" / "),
  };
}
