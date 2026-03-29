/**
 * Notion 데이터베이스 초기 설정 스크립트
 *
 * @notionhq/client v5에서 properties 파라미터가 무시되므로
 * REST API를 직접 호출하여 스키마를 설정합니다.
 */

import axios from "axios";
import "dotenv/config";

const NOTION_TOKEN = process.env.NOTION_TOKEN ?? "";
const NOTION_VERSION = "2022-06-28"; // properties 지원하는 안정 버전

const headers = {
  Authorization: `Bearer ${NOTION_TOKEN}`,
  "Content-Type": "application/json",
  "Notion-Version": NOTION_VERSION,
};

const MAIN_DB_PROPERTIES = {
  // 종목코드는 기본 title 프로퍼티 (이미 존재)
  종목명: { rich_text: {} },
  카테고리: {
    multi_select: {
      options: [
        { name: "지주회사", color: "blue" },
        { name: "고배당주", color: "green" },
        { name: "저PBR", color: "red" },
      ],
    },
  },
  현재가: { number: { format: "number_with_commas" } },
  PBR: { number: { format: "number" } },
  배당수익률: { number: { format: "percent" } },
  배당성향: { number: { format: "percent" } },
  시가총액: { number: { format: "number_with_commas" } },
  분리과세_수혜: { checkbox: {} },
  상법개정_수혜: {
    multi_select: {
      options: [
        { name: "충실의무확대", color: "purple" },
        { name: "다중대표소송", color: "pink" },
        { name: "자사주소각의무", color: "orange" },
        { name: "집중투표제", color: "yellow" },
        { name: "독립이사제도", color: "gray" },
        { name: "감사위원분리선출", color: "brown" },
      ],
    },
  },
  대주주지분율: { number: { format: "percent" } },
  대주주연령대: {
    select: {
      options: [
        { name: "50대", color: "green" },
        { name: "60대", color: "yellow" },
        { name: "70대", color: "orange" },
        { name: "80대+", color: "red" },
      ],
    },
  },
  PBR갭비율: { number: { format: "number" } },
  주주환원필요성: {
    select: {
      options: [
        { name: "상", color: "red" },
        { name: "중", color: "yellow" },
        { name: "하", color: "green" },
      ],
    },
  },
  자사주비율: { number: { format: "percent" } },
  현금비율: { number: { format: "percent" } },
  비상장자회사_테마: {
    multi_select: {
      options: [
        { name: "바이오", color: "green" },
        { name: "반도체", color: "blue" },
        { name: "우주", color: "purple" },
        { name: "방산", color: "gray" },
        { name: "AI", color: "orange" },
      ],
    },
  },
  주요_비상장자회사: { rich_text: {} },
  종합점수: { number: { format: "number" } },
  업데이트일: { date: {} },
  투자메모: { rich_text: {} },
};

const SUMMARY_DB_PROPERTIES = {
  // 날짜는 기본 title 프로퍼티 (이미 존재)
  총_해당종목수: { number: { format: "number" } },
  TOP5_종목: { rich_text: {} },
  신규편입: { rich_text: {} },
  제외: { rich_text: {} },
  시장동향메모: { rich_text: {} },
};

async function updateDatabaseSchema(
  dbId: string,
  title: string,
  properties: Record<string, any>,
): Promise<void> {
  console.log(`"${title}" 스키마 설정 중... (${dbId})`);

  await axios.patch(
    `https://api.notion.com/v1/databases/${dbId}`,
    { properties },
    { headers },
  );

  console.log(`"${title}" 스키마 설정 완료 ✓`);
}

async function createDatabase(
  parentPageId: string,
  title: string,
  properties: Record<string, any>,
): Promise<string> {
  console.log(`"${title}" 데이터베이스 생성 중...`);

  const response = await axios.post(
    "https://api.notion.com/v1/databases",
    {
      parent: { type: "page_id", page_id: parentPageId },
      title: [{ type: "text", text: { content: title } }],
      properties,
    },
    { headers },
  );

  const dbId = response.data.id;
  console.log(`"${title}" 생성 완료: ${dbId}`);
  return dbId;
}

async function main(): Promise<void> {
  if (!NOTION_TOKEN) {
    console.error("NOTION_TOKEN이 설정되지 않았습니다.");
    process.exit(1);
  }

  const existingMainId = process.env.NOTION_DATABASE_ID;
  const existingSummaryId = process.env.NOTION_SUMMARY_DATABASE_ID;
  const parentPageId = process.env.NOTION_PARENT_PAGE_ID ?? "";

  let mainDbId: string;
  let summaryDbId: string;

  if (existingMainId) {
    await updateDatabaseSchema(existingMainId, "밸류업 스크리너 결과", MAIN_DB_PROPERTIES);
    mainDbId = existingMainId;
  } else {
    if (!parentPageId) {
      console.error("NOTION_PARENT_PAGE_ID가 설정되지 않았습니다.");
      process.exit(1);
    }
    mainDbId = await createDatabase(parentPageId, "밸류업 스크리너 결과", MAIN_DB_PROPERTIES);
  }

  if (existingSummaryId) {
    await updateDatabaseSchema(existingSummaryId, "일일 스크리너 요약", SUMMARY_DB_PROPERTIES);
    summaryDbId = existingSummaryId;
  } else {
    if (!parentPageId) {
      console.error("NOTION_PARENT_PAGE_ID가 설정되지 않았습니다.");
      process.exit(1);
    }
    summaryDbId = await createDatabase(parentPageId, "일일 스크리너 요약", SUMMARY_DB_PROPERTIES);
  }

  console.log("\n=== 설정 완료 ===");
  console.log(`NOTION_DATABASE_ID=${mainDbId}`);
  console.log(`NOTION_SUMMARY_DATABASE_ID=${summaryDbId}`);

  // 검증
  const verify = await axios.get(`https://api.notion.com/v1/databases/${mainDbId}`, { headers });
  const propCount = Object.keys(verify.data.properties).length;
  console.log(`\n메인 DB 프로퍼티 수: ${propCount}개`);
}

main().catch((error) => {
  console.error("설정 실패:", error.response?.data ?? error.message);
  process.exit(1);
});
