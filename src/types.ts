/** KRX에서 수집한 종목 기본 데이터 */
export interface StockBasic {
  stockCode: string; // 6자리 종목코드
  name: string; // 종목명
  market: string; // KOSPI / KOSDAQ
  closingPrice: number; // 종가 (원)
  marketCap: number; // 시가총액 (백만원)
  pbr: number;
  per: number;
  dividendYield: number; // 배당수익률 (%)
  bps: number; // 주당순자산가치
}

/** DART에서 수집한 대주주 정보 */
export interface MajorShareholder {
  name: string;
  relation: string;
  shareCount: number;
  shareRatio: number; // %
}

/** DART에서 수집한 배당 정보 */
export interface DividendInfo {
  dividendPerShare: number; // 주당 배당금
  dividendYield: number; // 배당수익률 %
  payoutRatio: number; // 배당성향 %
  prevDividendPerShare: number; // 전기 주당 배당금
}

/** DART 타법인 출자현황 (자회사 정보) */
export interface SubsidiaryInfo {
  name: string; // 법인명
  listed: boolean; // 상장 여부
  shareRatio: number; // 지분율 %
  businessDescription: string; // 주요 사업 내용
}

/** 스크리너 결과 */
export interface ScreenerResult {
  stockCode: string;
  name: string;
  market: string;
  closingPrice: number;
  marketCap: number; // 억원
  pbr: number;
  dividendYield: number;
  payoutRatio: number;
  // 카테고리
  categories: ("지주회사" | "고배당주" | "저PBR")[];
  // 분리과세
  taxBenefitEligible: boolean;
  // 상법개정 수혜
  governanceBenefits: string[];
  // 대주주 정보
  majorShareholderRatio: number; // %
  majorShareholderAge: string; // 50대, 60대, 70대, 80대+
  // PBR 갭
  pbrGapRatio: number;
  // 주주환원 필요성
  shareholderReturnNeed: "상" | "중" | "하";
  // 자사주/현금
  treasuryStockRatio: number; // %
  cashRatio: number; // 현금성자산/시총 × 100
  // 비상장자회사 테마
  subsidiaryThemes: string[];
  keySubsidiaries: string;
  // 종합점수
  totalScore: number;
  // 메모
  investmentMemo: string;
  // 업데이트일
  updatedAt: string;
}

/** DART corp_code 매핑 */
export interface CorpCodeMap {
  [stockCode: string]: {
    corpCode: string;
    corpName: string;
  };
}

/** 비상장자회사 테마 키워드 */
export type SubsidiaryTheme = "바이오" | "반도체" | "우주" | "방산" | "AI";
