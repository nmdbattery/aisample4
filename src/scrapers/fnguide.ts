import axios from "axios";
import { logger } from "../utils/logger.js";
import { parseNumber, delay } from "../utils/helpers.js";
import { config } from "../config.js";

interface NaverFinanceBasic {
  eps: number;
  bps: number;
  roe: number;
  debtRatio: number;
  cashAndEquivalents: number; // 현금성 자산 (백만원)
}

/**
 * 네이버 금융 API에서 재무 기본 데이터 조회
 * (백업 소스 — KRX/DART 데이터 보완용)
 */
export async function fetchNaverFinanceBasic(stockCode: string): Promise<NaverFinanceBasic | null> {
  try {
    const response = await axios.get(`${config.naver.apiBaseUrl}/${stockCode}/basic`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    const data = response.data;
    return {
      eps: parseNumber(data.eps),
      bps: parseNumber(data.bps),
      roe: parseNumber(data.roe),
      debtRatio: parseNumber(data.debtRatio),
      cashAndEquivalents: parseNumber(data.cashAndEquivalents),
    };
  } catch (error) {
    logger.warn(`네이버 금융 [${stockCode}] 기본 데이터 조회 실패: ${error}`);
    return null;
  }
}

interface NaverDividendHistory {
  year: string;
  dividendPerShare: number;
  dividendYield: number;
  payoutRatio: number;
}

/**
 * 네이버 금융 API에서 배당 이력 조회
 */
export async function fetchNaverDividendHistory(
  stockCode: string,
): Promise<NaverDividendHistory[]> {
  try {
    const response = await axios.get(`${config.naver.apiBaseUrl}/${stockCode}/dividend`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    const items = response.data?.dividends ?? response.data ?? [];
    if (!Array.isArray(items)) return [];

    return items.map((item: any) => ({
      year: String(item.year ?? item.fiscalYear ?? ""),
      dividendPerShare: parseNumber(item.dividendPerShare ?? item.dps),
      dividendYield: parseNumber(item.dividendYield ?? item.yield),
      payoutRatio: parseNumber(item.payoutRatio),
    }));
  } catch (error) {
    logger.warn(`네이버 금융 [${stockCode}] 배당 이력 조회 실패: ${error}`);
    return [];
  }
}

/**
 * 네이버 금융 API에서 현금성 자산 조회 (시총 대비 현금 비율 계산용)
 */
export async function fetchCashRatio(
  stockCode: string,
  marketCap: number,
): Promise<number> {
  if (marketCap <= 0) return 0;

  const basic = await fetchNaverFinanceBasic(stockCode);
  if (!basic || basic.cashAndEquivalents <= 0) return 0;

  // 현금성 자산(백만원) / 시가총액(백만원) × 100
  return Math.round((basic.cashAndEquivalents / marketCap) * 10000) / 100;
}
