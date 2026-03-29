import axios from "axios";
import { config } from "../config.js";
import { logger } from "../utils/logger.js";
import { lastBusinessDay } from "../utils/helpers.js";

const KRX_HEADERS = {
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: config.krx.referer,
};

/**
 * KRX 밸류업 지수 편입종목 조회
 * data.krx.co.kr 지수 구성종목 조회 API 활용
 */
export async function fetchValueUpIndexMembers(trdDd?: string): Promise<Set<string>> {
  const date = trdDd ?? lastBusinessDay();
  const members = new Set<string>();

  logger.info(`밸류업 지수 편입종목 조회 (기준일: ${date})`);

  try {
    // KRX 밸류업 지수 구성종목 조회
    const response = await axios.post(
      `${config.krx.baseUrl}${config.krx.dataEndpoint}`,
      new URLSearchParams({
        bld: "dbms/MDC/STAT/standard/MDCSTAT00601",
        indIdx: "1028",
        indIdx2: "028",
        trdDd: date,
        share: "1",
        money: "1",
        csvxls_isNo: "false",
      }).toString(),
      { headers: KRX_HEADERS },
    );

    const items: Array<{ ISU_SRT_CD: string; ISU_ABBRV: string }> =
      response.data?.OutBlock_1 ?? [];

    for (const item of items) {
      members.add(item.ISU_SRT_CD);
    }

    logger.info(`밸류업 지수 편입종목: ${members.size}개`);
  } catch (error) {
    logger.error(`밸류업 지수 조회 실패: ${error}`);
  }

  return members;
}

/**
 * KIND 기업밸류업 프로그램 공시 목록에서 밸류업 공시 여부 확인
 * (보조 — 밸류업 지수 편입과는 별도)
 */
export async function fetchValueUpDisclosures(): Promise<Set<string>> {
  const disclosed = new Set<string>();

  try {
    const response = await axios.post(
      "https://kind.krx.co.kr/valueup/disclosurelist.do",
      new URLSearchParams({
        method: "searchValueUpDisclosureList",
        pageIndex: "1",
        orderMode: "0",
      }).toString(),
      {
        headers: {
          ...KRX_HEADERS,
          Referer: "https://kind.krx.co.kr/valueup/disclosurelist.do",
        },
      },
    );

    // HTML 응답에서 종목코드 추출 (6자리 숫자 패턴)
    const html: string = response.data;
    const codePattern = /node-data="(\d{6})"/g;
    let match;
    while ((match = codePattern.exec(html)) !== null) {
      disclosed.add(match[1]!);
    }

    logger.info(`밸류업 공시 종목: ${disclosed.size}개`);
  } catch (error) {
    logger.warn(`밸류업 공시 목록 조회 실패 (보조 데이터, 무시 가능): ${error}`);
  }

  return disclosed;
}
