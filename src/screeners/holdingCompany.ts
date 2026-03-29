import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import type { StockBasic, SubsidiaryInfo } from "../types.js";
import { logger } from "../utils/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

let holdingCompanyList: string[] = [];

/** 공정위 지정 지주회사 목록 로드 */
async function loadHoldingCompanyList(): Promise<string[]> {
  if (holdingCompanyList.length > 0) return holdingCompanyList;

  try {
    const filePath = join(__dirname, "../../data/holding_companies.json");
    const raw = await readFile(filePath, "utf-8");
    holdingCompanyList = JSON.parse(raw) as string[];
    logger.info(`지주회사 목록 로드: ${holdingCompanyList.length}개`);
  } catch {
    logger.warn("holding_companies.json 로드 실패, 빈 목록 사용");
    holdingCompanyList = [];
  }

  return holdingCompanyList;
}

/**
 * 지주회사 여부 판별
 *
 * 조건 (하나 이상 충족):
 * 1. 공정위 지정 지주회사 목록에 포함
 * 2. 종목명에 "홀딩스", "지주" 포함
 * 3. 자회사 지분가치 합계가 시가총액의 50% 이상
 */
export async function isHoldingCompany(
  stock: StockBasic,
  subsidiaries?: SubsidiaryInfo[],
): Promise<boolean> {
  const list = await loadHoldingCompanyList();

  // 조건 1: 공정위 목록
  if (list.includes(stock.stockCode) || list.includes(stock.name)) {
    return true;
  }

  // 조건 2: 종목명 패턴
  if (stock.name.includes("홀딩스") || stock.name.includes("지주")) {
    return true;
  }

  // 조건 3: 자회사 지분가치 합계 (데이터가 있는 경우)
  // 이 조건은 상세 분석 단계에서 추가 확인 필요
  // subsidiaries 데이터에서 지분가치 합산은 별도 재무 데이터 필요

  return false;
}
