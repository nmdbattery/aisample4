import type { StockBasic, MajorShareholder } from "../types.js";

/**
 * 상법개정 수혜 체크리스트 (2025~2027 시행)
 *
 * 각 항목의 수혜 가능성을 판별하여 해당 항목 목록 반환
 */
export function checkGovernanceBenefits(
  stock: StockBasic,
  majorShareholders: MajorShareholder[],
  treasuryStockRatio: number,
  isHolding: boolean,
): string[] {
  const benefits: string[] = [];
  const totalMajorRatio = majorShareholders.reduce((sum, s) => sum + s.shareRatio, 0);

  // 1. 이사 충실의무 확대 (2025.7.22 시행)
  // 대주주 지분율 높을수록 수혜 (이사의 주주 충실의무 명문화 → 소수주주 보호)
  if (totalMajorRatio >= 30) {
    benefits.push("충실의무확대");
  }

  // 2. 다중대표소송 도입 → 지주회사 체제에서 특히 중요
  if (isHolding) {
    benefits.push("다중대표소송");
  }

  // 3. 자기주식 소각 의무화 (2026.2.25 국회 통과)
  // 자사주 보유 기업에 직접적 수혜
  if (treasuryStockRatio >= 1) {
    benefits.push("자사주소각의무");
  }

  // 4. 집중투표제 의무화 (자산 2조 이상)
  // 시가총액으로 대략적 판별 (자산 ≈ 시총의 근사치로 사용)
  if (stock.marketCap >= 2_000_000) {
    // 2조원 이상 (백만원 기준)
    benefits.push("집중투표제");
  }

  // 5. 독립이사 제도 (2026.7.23 시행)
  // 사외이사 비율이 낮은 대형사일수록 변화 영향 큼
  if (stock.marketCap >= 1_000_000) {
    benefits.push("독립이사제도");
  }

  // 6. 감사위원 분리선출 강화
  // 대주주 3%룰 적용 → 대주주 지분 높은 기업에 수혜
  if (totalMajorRatio >= 20) {
    benefits.push("감사위원분리선출");
  }

  return benefits;
}
