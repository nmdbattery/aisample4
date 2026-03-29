import "dotenv/config";

export const config = {
  dart: {
    apiKey: process.env.DART_API_KEY ?? "",
    baseUrl: "https://opendart.fss.or.kr/api",
    rateLimit: { interval: 60_000, max: 100 }, // 분당 100회
    dailyLimit: 10_000,
  },
  notion: {
    token: process.env.NOTION_TOKEN ?? "",
    databaseId: process.env.NOTION_DATABASE_ID ?? "",
    summaryDatabaseId: process.env.NOTION_SUMMARY_DATABASE_ID ?? "",
    rateLimit: { interval: 1_000, max: 3 }, // 초당 3회
  },
  krx: {
    baseUrl: "http://data.krx.co.kr",
    dataEndpoint: "/comm/bldAttendant/getJsonData.cmd",
    otpEndpoint: "/comm/fileDn/GenerateOTP/generate.cmd",
    csvEndpoint: "/comm/fileDn/download_csv/download.cmd",
    referer: "http://data.krx.co.kr/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201",
  },
  naver: {
    apiBaseUrl: "https://api.stock.naver.com/stock",
  },
  schedule: {
    cron: "0 7 * * 1-5", // 평일 오전 7시 KST
    timezone: "Asia/Seoul",
  },
  screening: {
    // 1차 필터 기준
    highDividendYieldThreshold: 3, // 배당수익률 3% 이상
    highDividendPayoutThreshold: 40, // 배당성향 40% 이상
    dividendPayoutAltThreshold: 25, // 배당성향 25% 이상 + 증배 10%
    dividendGrowthThreshold: 10, // 전년 대비 배당 10% 증가
    lowPbrThreshold: 0.8, // PBR 0.8배 미만
    extremeLowPbrThreshold: 0.3, // PBR 0.3배 미만 (극단적 저평가)
    // 3차 필터 기준
    majorShareholderThreshold: 30, // 대주주 지분율 30% 이상
    lowPayoutThreshold: 20, // 배당성향 20% 미만
    treasuryStockThreshold: 5, // 자사주 보유비율 5% 이상
    excessCashThreshold: 30, // 현금성 자산/시총 30% 이상
  },
  scoring: {
    basicFilter: 30, // 지주회사/고배당/저PBR 해당 개수 × 10 (최대 30)
    taxBenefit: 15, // 분리과세 수혜 충족 시 15점
    governance: 15, // 상법개정 수혜 (항목 수에 비례)
    shareholderReturn: 15, // 주주환원 필요성
    antiSuppression: 15, // 주가누르기방지법 PBR갭비율 비례
    subsidiaryTheme: 10, // 비상장자회사 테마 수 × 3 (최대 10)
  },
} as const;
