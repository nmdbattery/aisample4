import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import axios from "axios";
import iconv from "iconv-lite";

dayjs.extend(utc);
dayjs.extend(timezone);

/** 숫자 문자열에서 콤마 제거 후 Number 변환 */
export function parseNumber(value: string | number | undefined | null): number {
  if (value == null) return 0;
  if (typeof value === "number") return value;
  const cleaned = value.replace(/,/g, "").trim();
  const num = Number(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

/** 금액을 억원 단위로 변환 (백만원 입력 기준) */
export function toEokWon(millionWon: number): number {
  return Math.round((millionWon / 100) * 100) / 100;
}

/** 비율을 소수점 2자리로 포맷 */
export function formatRate(value: number): number {
  return Math.round(value * 100) / 100;
}

/** KST 기준 현재 날짜 (YYYYMMDD) */
export function todayKST(): string {
  return dayjs().tz("Asia/Seoul").format("YYYYMMDD");
}

/** KST 기준 현재 날짜 (YYYY-MM-DD) */
export function todayKSTDash(): string {
  return dayjs().tz("Asia/Seoul").format("YYYY-MM-DD");
}

/** 가장 최근 영업일 (주말 제외, 공휴일은 미포함) */
export function lastBusinessDay(): string {
  let d = dayjs().tz("Asia/Seoul");
  const day = d.day();
  if (day === 0) d = d.subtract(2, "day"); // 일요일 → 금요일
  else if (day === 6) d = d.subtract(1, "day"); // 토요일 → 금요일
  return d.format("YYYYMMDD");
}

/** PBR 갭 비율 계산: (BPS × 0.8 - 현재주가) / 현재주가 × 100 */
export function calcPbrGapRatio(bps: number, currentPrice: number): number {
  if (currentPrice <= 0) return 0;
  return formatRate(((bps * 0.8 - currentPrice) / currentPrice) * 100);
}

/** EUC-KR 인코딩된 응답을 UTF-8로 디코딩 */
export async function fetchEucKr(url: string, data?: Record<string, string>): Promise<string> {
  const response = await axios.post(url, new URLSearchParams(data).toString(), {
    responseType: "arraybuffer",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: "http://data.krx.co.kr/contents/MDC/MDI/mdiLoader/index.cmd?menuId=MDC0201",
    },
  });
  return iconv.decode(Buffer.from(response.data), "euc-kr");
}

/** ms 단위 딜레이 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
