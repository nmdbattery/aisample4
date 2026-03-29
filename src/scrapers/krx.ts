import axios from "axios";
import iconv from "iconv-lite";
import { config } from "../config.js";
import { parseNumber, lastBusinessDay } from "../utils/helpers.js";
import { logger } from "../utils/logger.js";
import type { StockBasic } from "../types.js";

const KRX_HEADERS = {
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: config.krx.referer,
};

/**
 * KRX OTP 기반 CSV 다운로드 방식
 * Step 1: OTP 생성 → Step 2: OTP로 CSV 다운로드
 */
async function fetchKrxCsv(params: Record<string, string>): Promise<string[][]> {
  // Step 1: OTP 발급
  const otpResponse = await axios.post(
    `${config.krx.baseUrl}${config.krx.otpEndpoint}`,
    new URLSearchParams({
      locale: "ko_KR",
      ...params,
      name: "fileDown",
      url: params.bld ?? "",
    }).toString(),
    { headers: KRX_HEADERS },
  );

  const otp = otpResponse.data;

  // Step 2: CSV 다운로드
  const csvResponse = await axios.post(
    `${config.krx.baseUrl}${config.krx.csvEndpoint}`,
    new URLSearchParams({ code: otp }).toString(),
    {
      headers: KRX_HEADERS,
      responseType: "arraybuffer",
    },
  );

  const csvText = iconv.decode(Buffer.from(csvResponse.data), "euc-kr");
  return parseCsv(csvText);
}

/** 간단한 CSV 파서 */
function parseCsv(text: string): string[][] {
  const lines = text.split("\n").filter((l) => l.trim());
  return lines.map((line) => {
    // 쌍따옴표 내 콤마 처리
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (const char of line) {
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  });
}

/**
 * KRX 전종목 PBR/PER/배당수익률/시가총액 수집
 * OTP + CSV 다운로드 방식
 */
export async function fetchAllStocksPbrData(trdDd?: string): Promise<StockBasic[]> {
  const date = trdDd ?? lastBusinessDay();
  logger.info(`KRX PBR 데이터 수집 시작 (기준일: ${date})`);

  try {
    const rows = await fetchKrxCsv({
      bld: "dbms/MDC/STAT/standard/MDCSTAT03501",
      mktId: "ALL",
      trdDd: date,
      share: "1",
      money: "1",
      csvxls_isNo: "false",
    });

    if (rows.length < 2) {
      logger.error("KRX CSV 데이터가 비어있음");
      return [];
    }

    // 첫 행은 헤더
    const header = rows[0]!;
    const dataRows = rows.slice(1);

    // 헤더에서 컬럼 인덱스 찾기
    const findCol = (keywords: string[]) =>
      header.findIndex((h) => keywords.some((kw) => h.includes(kw)));

    const colCode = findCol(["종목코드", "코드"]);
    const colName = findCol(["종목명"]);
    const colMarket = findCol(["시장구분", "시장"]);
    const colClose = findCol(["종가"]);
    const colMktCap = findCol(["시가총액"]);
    const colPer = findCol(["PER"]);
    const colPbr = findCol(["PBR"]);
    const colDvd = findCol(["배당수익률"]);

    logger.info(`KRX PBR 데이터: ${dataRows.length}개 종목 수집 완료`);

    return dataRows
      .map((row) => {
        const pbr = parseNumber(row[colPbr]);
        const closingPrice = parseNumber(row[colClose]);
        return {
          stockCode: (row[colCode] ?? "").replace(/\s/g, ""),
          name: row[colName] ?? "",
          market: row[colMarket] ?? "",
          closingPrice,
          marketCap: parseNumber(row[colMktCap]),
          pbr,
          per: parseNumber(row[colPer]),
          dividendYield: parseNumber(row[colDvd]),
          bps: pbr > 0 ? Math.round(closingPrice / pbr) : 0,
        };
      })
      .filter((s) => s.stockCode.length === 6);
  } catch (error) {
    logger.error(`KRX PBR 데이터 수집 실패: ${error}`);
    return [];
  }
}

/**
 * KRX 전종목 시가총액 수집 (보조)
 */
export async function fetchMarketCapData(trdDd?: string): Promise<Map<string, number>> {
  const date = trdDd ?? lastBusinessDay();
  const capMap = new Map<string, number>();

  try {
    const rows = await fetchKrxCsv({
      bld: "dbms/MDC/STAT/standard/MDCSTAT01501",
      mktId: "ALL",
      trdDd: date,
      share: "1",
      money: "1",
      csvxls_isNo: "false",
    });

    if (rows.length < 2) return capMap;

    const header = rows[0]!;
    const colCode = header.findIndex((h) => h.includes("종목코드") || h.includes("코드"));
    const colMktCap = header.findIndex((h) => h.includes("시가총액"));

    for (const row of rows.slice(1)) {
      const code = (row[colCode] ?? "").replace(/\s/g, "");
      if (code.length === 6) {
        capMap.set(code, parseNumber(row[colMktCap]));
      }
    }
  } catch (error) {
    logger.error(`KRX 시가총액 데이터 수집 실패: ${error}`);
  }

  return capMap;
}
