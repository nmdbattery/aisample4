/**
 * Notion 연동 테스트 — 샘플 데이터로 페이지 생성
 */
import "dotenv/config";
import { publishToNotion, publishDailySummary } from "../src/notion/publisher.js";
import type { ScreenerResult } from "../src/types.js";

const sampleResults: ScreenerResult[] = [
  {
    stockCode: "005930",
    name: "삼성전자",
    market: "KOSPI",
    closingPrice: 67800,
    marketCap: 4048500,
    pbr: 1.2,
    dividendYield: 2.1,
    payoutRatio: 35,
    categories: ["고배당주"],
    taxBenefitEligible: false,
    governanceBenefits: ["충실의무확대", "집중투표제", "독립이사제도"],
    majorShareholderRatio: 20.3,
    majorShareholderAge: "",
    pbrGapRatio: 0,
    shareholderReturnNeed: "중",
    treasuryStockRatio: 12.5,
    cashRatio: 15,
    subsidiaryThemes: ["반도체", "AI"],
    keySubsidiaries: "삼성전자(반도체/AI)",
    totalScore: 55,
    investmentMemo: "자사주 12.5% — 소각 의무 대상 | 비상장자회사 테마: 반도체, AI",
    updatedAt: "2026-03-29",
  },
  {
    stockCode: "000270",
    name: "기아",
    market: "KOSPI",
    closingPrice: 95000,
    marketCap: 385000,
    pbr: 0.65,
    dividendYield: 5.2,
    payoutRatio: 45,
    categories: ["고배당주", "저PBR"],
    taxBenefitEligible: true,
    governanceBenefits: ["충실의무확대", "감사위원분리선출"],
    majorShareholderRatio: 33.9,
    majorShareholderAge: "",
    pbrGapRatio: 23.1,
    shareholderReturnNeed: "하",
    treasuryStockRatio: 3.2,
    cashRatio: 22,
    subsidiaryThemes: [],
    keySubsidiaries: "",
    totalScore: 72,
    investmentMemo: "배당소득 분리과세 수혜 | 주가누르기방지법 PBR갭 23.1%",
    updatedAt: "2026-03-29",
  },
  {
    stockCode: "003550",
    name: "LG",
    market: "KOSPI",
    closingPrice: 72000,
    marketCap: 125000,
    pbr: 0.35,
    dividendYield: 3.8,
    payoutRatio: 30,
    categories: ["지주회사", "고배당주", "저PBR"],
    taxBenefitEligible: false,
    governanceBenefits: ["충실의무확대", "다중대표소송", "감사위원분리선출"],
    majorShareholderRatio: 46.7,
    majorShareholderAge: "70대",
    pbrGapRatio: 64.3,
    shareholderReturnNeed: "상",
    treasuryStockRatio: 8.1,
    cashRatio: 35,
    subsidiaryThemes: ["바이오", "AI"],
    keySubsidiaries: "LG화학(바이오), LG CNS(AI)",
    totalScore: 88,
    investmentMemo: "극단적 저평가 PBR 0.35 | 자사주 8.1% — 소각 의무 대상 | 주가누르기방지법 PBR갭 64.3% | 다중대표소송 수혜 지주회사 | 비상장자회사 테마: 바이오, AI",
    updatedAt: "2026-03-29",
  },
];

async function main() {
  console.log("=== Notion 연동 테스트 시작 ===\n");

  console.log("1. 메인 DB에 샘플 3종목 업로드...");
  await publishToNotion(sampleResults);

  console.log("\n2. 일일 요약 업로드...");
  await publishDailySummary(sampleResults, new Set());

  console.log("\n=== 테스트 완료 — Notion 페이지를 확인해주세요 ===");
}

main().catch(console.error);
