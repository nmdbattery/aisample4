import axios from "axios";
import AdmZip from "adm-zip";
import { parseString } from "xml2js";
import { promisify } from "util";
import PQueue from "p-queue";
import { config } from "../config.js";
import { parseNumber, delay } from "../utils/helpers.js";
import { logger } from "../utils/logger.js";
import type { CorpCodeMap, MajorShareholder, DividendInfo, SubsidiaryInfo } from "../types.js";

const parseXml = promisify(parseString);

// DART API rate limiter: 분당 100회
const dartQueue = new PQueue({
  intervalCap: config.dart.rateLimit.max,
  interval: config.dart.rateLimit.interval,
  carryoverConcurrencyCount: true,
});

/** DART API 호출 헬퍼 */
async function dartGet<T>(endpoint: string, params: Record<string, string>): Promise<T | null> {
  return dartQueue.add(async () => {
    try {
      const response = await axios.get(`${config.dart.baseUrl}/${endpoint}`, {
        params: { crtfc_key: config.dart.apiKey, ...params },
      });

      const data = response.data;
      if (data.status && data.status !== "000") {
        if (data.status === "013") {
          logger.warn(`DART API [${endpoint}]: 등록 IP 불일치`);
        } else if (data.status === "020") {
          logger.error(`DART API: 요청 제한 초과`);
        } else if (data.status === "800") {
          // 데이터 없음 — 정상 케이스 (미공시 종목 등)
          return null;
        } else {
          logger.warn(`DART API [${endpoint}]: ${data.message} (${data.status})`);
        }
        return null;
      }

      return data as T;
    } catch (error) {
      logger.error(`DART API [${endpoint}] 호출 실패: ${error}`);
      return null;
    }
  }) as Promise<T | null>;
}

/**
 * DART 고유번호(corp_code) 매핑 테이블 구축
 * corpCode.xml ZIP 다운로드 → stock_code ↔ corp_code 매핑
 */
export async function fetchCorpCodeMap(): Promise<CorpCodeMap> {
  logger.info("DART corp_code 매핑 테이블 구축 시작");
  const map: CorpCodeMap = {};

  try {
    const response = await axios.get(`${config.dart.baseUrl}/corpCode.xml`, {
      params: { crtfc_key: config.dart.apiKey },
      responseType: "arraybuffer",
    });

    const zip = new AdmZip(Buffer.from(response.data));
    const entries = zip.getEntries();
    const xmlEntry = entries.find((e) => e.entryName === "CORPCODE.xml");

    if (!xmlEntry) {
      logger.error("CORPCODE.xml을 ZIP에서 찾을 수 없음");
      return map;
    }

    const xmlContent = xmlEntry.getData().toString("utf-8");
    const parsed = (await parseXml(xmlContent)) as any;
    const list = parsed?.result?.list ?? [];

    for (const item of list) {
      const stockCode = item.stock_code?.[0]?.trim();
      const corpCode = item.corp_code?.[0]?.trim();
      const corpName = item.corp_name?.[0]?.trim();

      if (stockCode && corpCode) {
        map[stockCode] = { corpCode, corpName };
      }
    }

    logger.info(`DART corp_code 매핑: ${Object.keys(map).length}개 상장사 로드`);
  } catch (error) {
    logger.error(`DART corp_code 매핑 실패: ${error}`);
  }

  return map;
}

interface DartShareholderResponse {
  status: string;
  list: Array<{
    nm: string;
    relate: string;
    bsis_posesn_stock_co: string;
    bsis_posesn_stock_qota_rt: string;
    trmend_posesn_stock_co: string;
    trmend_posesn_stock_qota_rt: string;
  }>;
}

/**
 * 최대주주 현황 조회
 */
export async function fetchMajorShareholders(
  corpCode: string,
  bsnsYear: string,
  reprtCode: string = "11011",
): Promise<MajorShareholder[]> {
  const data = await dartGet<DartShareholderResponse>("hyslrSttus.json", {
    corp_code: corpCode,
    bsns_year: bsnsYear,
    reprt_code: reprtCode,
  });

  if (!data?.list) return [];

  return data.list.map((item) => ({
    name: item.nm,
    relation: item.relate,
    shareCount: parseNumber(item.trmend_posesn_stock_co),
    shareRatio: parseNumber(item.trmend_posesn_stock_qota_rt),
  }));
}

interface DartDividendResponse {
  status: string;
  list: Array<{
    se: string;
    stock_knd: string;
    thstrm: string;
    frmtrm: string;
    lwfr: string;
  }>;
}

/**
 * 배당에 관한 사항 조회
 */
export async function fetchDividendInfo(
  corpCode: string,
  bsnsYear: string,
  reprtCode: string = "11011",
): Promise<DividendInfo> {
  const data = await dartGet<DartDividendResponse>("alotMatter.json", {
    corp_code: corpCode,
    bsns_year: bsnsYear,
    reprt_code: reprtCode,
  });

  const result: DividendInfo = {
    dividendPerShare: 0,
    dividendYield: 0,
    payoutRatio: 0,
    prevDividendPerShare: 0,
  };

  if (!data?.list) return result;

  for (const item of data.list) {
    if (item.stock_knd !== "보통주") continue;

    const current = parseNumber(item.thstrm);
    const prev = parseNumber(item.frmtrm);

    if (item.se.includes("주당 현금배당금")) {
      result.dividendPerShare = current;
      result.prevDividendPerShare = prev;
    } else if (item.se.includes("배당수익률")) {
      result.dividendYield = current;
    } else if (item.se.includes("배당성향")) {
      result.payoutRatio = current;
    }
  }

  return result;
}

interface DartSubsidiaryResponse {
  status: string;
  list: Array<{
    inv_prm: string;
    invstmnt_purps: string;
    trmend_blce_qota_rt: string;
    recent_bsis_amount: string;
  }>;
}

/**
 * 타법인 출자현황 조회 (자회사 정보)
 */
export async function fetchSubsidiaries(
  corpCode: string,
  bsnsYear: string,
  reprtCode: string = "11011",
): Promise<SubsidiaryInfo[]> {
  const data = await dartGet<DartSubsidiaryResponse>("otrCprInvstmntSttus.json", {
    corp_code: corpCode,
    bsns_year: bsnsYear,
    reprt_code: reprtCode,
  });

  if (!data?.list) return [];

  return data.list.map((item) => ({
    name: item.inv_prm,
    listed: false, // 상장 여부는 별도 확인 필요
    shareRatio: parseNumber(item.trmend_blce_qota_rt),
    businessDescription: item.invstmnt_purps ?? "",
  }));
}

interface DartStockTotalResponse {
  status: string;
  list: Array<{
    se: string;
    isu_stock_totqy: string;
    distb_stock_co: string;
  }>;
}

/**
 * 주식 총수 현황 조회 (자사주 비율 계산용)
 */
export async function fetchTreasuryStockRatio(
  corpCode: string,
  bsnsYear: string,
  reprtCode: string = "11011",
): Promise<number> {
  const data = await dartGet<DartStockTotalResponse>("stockTotqySttus.json", {
    corp_code: corpCode,
    bsns_year: bsnsYear,
    reprt_code: reprtCode,
  });

  if (!data?.list) return 0;

  let totalShares = 0;
  let treasuryShares = 0;

  for (const item of data.list) {
    if (item.se.includes("보통주")) {
      totalShares = parseNumber(item.isu_stock_totqy);
    }
    if (item.se.includes("자기주식")) {
      treasuryShares = parseNumber(item.distb_stock_co || item.isu_stock_totqy);
    }
  }

  if (totalShares === 0) return 0;
  return Math.round((treasuryShares / totalShares) * 10000) / 100;
}
