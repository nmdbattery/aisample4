import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import type { SubsidiaryInfo, SubsidiaryTheme } from "../types.js";
import { logger } from "../utils/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** 테마별 키워드 매핑 */
const THEME_KEYWORDS: Record<SubsidiaryTheme, string[]> = {
  바이오: ["바이오", "제약", "의료", "셀", "진단", "치료제", "신약", "헬스케어"],
  반도체: ["반도체", "칩", "팹", "웨이퍼", "패키징", "소자", "메모리", "파운드리"],
  우주: ["우주", "위성", "발사체", "항공우주", "궤도", "로켓", "SAR"],
  방산: ["방산", "방위", "국방", "무기", "미사일", "레이더", "군수"],
  AI: ["AI", "인공지능", "머신러닝", "딥러닝", "LLM", "데이터센터", "GPU"],
};

/** 외부 매핑 파일 (수동 관리 보완용) */
let externalThemeMap: Record<string, SubsidiaryTheme[]> = {};

async function loadExternalThemeMap(): Promise<void> {
  try {
    const filePath = join(__dirname, "../../data/subsidiary_themes.json");
    const raw = await readFile(filePath, "utf-8");
    externalThemeMap = JSON.parse(raw);
  } catch {
    logger.warn("subsidiary_themes.json 로드 실패, 키워드 매칭만 사용");
  }
}

/**
 * 비상장자회사 테마 필터
 *
 * 사업보고서 기반으로 비상장 자회사가 테마에 해당하는지 확인:
 * - 자회사명 + 주요 사업내용에서 키워드 매칭
 * - 매칭된 테마와 자회사명을 결과에 포함
 */
export async function checkSubsidiaryThemes(
  subsidiaries: SubsidiaryInfo[],
): Promise<{ themes: SubsidiaryTheme[]; keySubsidiaries: string[] }> {
  await loadExternalThemeMap();

  const matchedThemes = new Set<SubsidiaryTheme>();
  const keySubsidiaries: string[] = [];

  for (const sub of subsidiaries) {
    // 상장 자회사는 제외
    if (sub.listed) continue;

    const searchText = `${sub.name} ${sub.businessDescription}`.toLowerCase();
    const subThemes: SubsidiaryTheme[] = [];

    // 키워드 매칭
    for (const [theme, keywords] of Object.entries(THEME_KEYWORDS) as [
      SubsidiaryTheme,
      string[],
    ][]) {
      if (keywords.some((kw) => searchText.includes(kw.toLowerCase()))) {
        subThemes.push(theme);
        matchedThemes.add(theme);
      }
    }

    // 외부 매핑 확인
    const externalThemes = externalThemeMap[sub.name];
    if (externalThemes) {
      for (const theme of externalThemes) {
        subThemes.push(theme);
        matchedThemes.add(theme);
      }
    }

    if (subThemes.length > 0) {
      keySubsidiaries.push(`${sub.name}(${subThemes.join("/")})`);
    }
  }

  return {
    themes: [...matchedThemes],
    keySubsidiaries,
  };
}
