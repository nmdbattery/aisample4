import Database from "better-sqlite3";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { logger } from "../utils/logger.js";
import type { ScreenerResult } from "../types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, "../../data/screener_history.db");

let db: Database.Database | null = null;

/** DB 초기화 및 테이블 생성 */
export function initDatabase(): Database.Database {
  if (db) return db;

  db = new Database(DB_PATH);

  db.exec(`
    CREATE TABLE IF NOT EXISTS screener_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      stock_code TEXT NOT NULL,
      name TEXT NOT NULL,
      categories TEXT,
      pbr REAL,
      dividend_yield REAL,
      payout_ratio REAL,
      market_cap REAL,
      total_score INTEGER,
      pbr_gap_ratio REAL,
      major_shareholder_ratio REAL,
      treasury_stock_ratio REAL,
      cash_ratio REAL,
      tax_benefit INTEGER,
      governance_benefits TEXT,
      subsidiary_themes TEXT,
      investment_memo TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_date ON screener_results(date);
    CREATE INDEX IF NOT EXISTS idx_stock_code ON screener_results(stock_code);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_date_stock ON screener_results(date, stock_code);
  `);

  logger.info("SQLite 데이터베이스 초기화 완료");
  return db;
}

/** 스크리너 결과 저장 (upsert) */
export function saveResults(date: string, results: ScreenerResult[]): void {
  const database = initDatabase();

  const stmt = database.prepare(`
    INSERT INTO screener_results (
      date, stock_code, name, categories, pbr, dividend_yield, payout_ratio,
      market_cap, total_score, pbr_gap_ratio, major_shareholder_ratio,
      treasury_stock_ratio, cash_ratio, tax_benefit, governance_benefits,
      subsidiary_themes, investment_memo
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
    ON CONFLICT(date, stock_code) DO UPDATE SET
      name=excluded.name, categories=excluded.categories, pbr=excluded.pbr,
      dividend_yield=excluded.dividend_yield, payout_ratio=excluded.payout_ratio,
      market_cap=excluded.market_cap, total_score=excluded.total_score,
      pbr_gap_ratio=excluded.pbr_gap_ratio,
      major_shareholder_ratio=excluded.major_shareholder_ratio,
      treasury_stock_ratio=excluded.treasury_stock_ratio,
      cash_ratio=excluded.cash_ratio, tax_benefit=excluded.tax_benefit,
      governance_benefits=excluded.governance_benefits,
      subsidiary_themes=excluded.subsidiary_themes,
      investment_memo=excluded.investment_memo
  `);

  const insertMany = database.transaction((items: ScreenerResult[]) => {
    for (const r of items) {
      stmt.run(
        date,
        r.stockCode,
        r.name,
        JSON.stringify(r.categories),
        r.pbr,
        r.dividendYield,
        r.payoutRatio,
        r.marketCap,
        r.totalScore,
        r.pbrGapRatio,
        r.majorShareholderRatio,
        r.treasuryStockRatio,
        r.cashRatio,
        r.taxBenefitEligible ? 1 : 0,
        JSON.stringify(r.governanceBenefits),
        JSON.stringify(r.subsidiaryThemes),
        r.investmentMemo,
      );
    }
  });

  insertMany(results);
  logger.info(`SQLite 저장 완료: ${results.length}개 종목 (${date})`);
}

/** 전일 스크리너 결과의 종목코드 목록 조회 (신규/이탈 비교용) */
export function getPreviousStockCodes(date: string): Set<string> {
  const database = initDatabase();

  const rows = database
    .prepare(
      `SELECT stock_code FROM screener_results
       WHERE date = (SELECT MAX(date) FROM screener_results WHERE date < ?)`,
    )
    .all(date) as { stock_code: string }[];

  return new Set(rows.map((r) => r.stock_code));
}

/** DB 연결 종료 */
export function closeDatabase(): void {
  db?.close();
  db = null;
}
