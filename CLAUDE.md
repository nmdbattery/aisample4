# 한국 증시 밸류업 투자종목 스크리너 (KR Value-Up Stock Screener)

## 프로젝트 개요

한국 증시에 상장된 저PBR/고배당/지주회사 종목 중, 상법개정·배당소득분리과세·상속증여세법 개편(주가누르기 방지법) 등 제도 변화의 수혜를 받는 기업을 자동으로 스크리닝하고, 매일 Notion 데이터베이스로 리포트를 전송하는 자동화 시스템.

---

## 기술 스택

- **Runtime**: Node.js (v20+) + TypeScript
- **데이터 수집**: axios, cheerio (웹 스크래핑), OpenDART API (전자공시)
- **스케줄링**: node-cron (매일 오전 7시 KST 실행)
- **Notion 연동**: @notionhq/client (Notion API)
- **DB (선택)**: SQLite (better-sqlite3) — 히스토리 보관용
- **테스트**: vitest
- **린트**: eslint + prettier

---

## 디렉토리 구조

```
kr-valueup-screener/
├── CLAUDE.md                  # 이 파일 (Claude Code 프로젝트 메모리)
├── .claude/
│   └── settings.json          # Claude Code 설정
├── src/
│   ├── index.ts               # 메인 진입점 (스케줄러)
│   ├── config.ts              # 환경변수 및 설정
│   ├── scrapers/
│   │   ├── krx.ts             # KRX 시장 데이터 (PBR, 시가총액, 배당수익률)
│   │   ├── dart.ts            # DART OpenAPI (지분구조, 사업보고서)
│   │   ├── fnguide.ts         # FnGuide/네이버금융 재무데이터
│   │   └── valueup.ts         # KRX 밸류업 지수 편입종목
│   ├── screeners/
│   │   ├── holdingCompany.ts  # 지주회사 필터
│   │   ├── highDividend.ts    # 고배당주 필터
│   │   ├── lowPBR.ts          # 저PBR 필터
│   │   ├── taxBenefit.ts      # 배당소득분리과세 수혜 필터
│   │   ├── governance.ts      # 상법개정 수혜 / 주주환원 필요성 필터
│   │   ├── inheritance.ts     # 상속·증여 주가누르기방지법 대상 필터
│   │   └── subsidiaries.ts    # 비상장자회사 테마(바이오/반도체/우주/방산/AI) 필터
│   ├── scorer/
│   │   └── composite.ts       # 종합 스코어링 로직
│   ├── notion/
│   │   └── publisher.ts       # Notion API 연동 및 데이터베이스 업데이트
│   ├── db/
│   │   └── sqlite.ts          # SQLite 히스토리 저장
│   └── utils/
│       ├── logger.ts          # 로깅 유틸
│       └── helpers.ts         # 공통 헬퍼 함수
├── data/
│   ├── holding_companies.json # 지주회사 목록 (수동 관리)
│   ├── subsidiary_themes.json # 비상장자회사 테마 매핑
│   └── screener_history.db    # SQLite DB
├── tests/
│   ├── screeners/
│   └── scrapers/
├── scripts/
│   └── setup-notion.ts        # Notion DB 초기 세팅 스크립트
├── package.json
├── tsconfig.json
├── .env.example
└── .gitignore
```

---

## 핵심 비즈니스 로직

### 1. 기본 스크리닝 조건 (1차 필터)

모든 종목은 아래 3가지 카테고리 중 하나 이상에 해당해야 함:

#### A. 지주회사 (Holding Company)
- 공정거래위원회 지정 지주회사 목록 기반
- 또는 종목명에 "홀딩스", "지주" 포함
- 또는 자회사 지분가치 합계가 시가총액의 50% 이상

#### B. 고배당주 (High Dividend)
- 배당수익률 3% 이상
- 또는 배당성향 40% 이상 (배당소득 분리과세 요건 ①)
- 또는 배당성향 25% 이상 + 전년 대비 배당 10% 이상 증가 (분리과세 요건 ②)

#### C. 저PBR (Low PBR)
- PBR 0.8배 미만 (주가누르기 방지법 PBR 하한선 기준)
- 특히 PBR 0.3배 미만은 "극단적 저평가" 플래그

### 2. 상법개정 & 배당소득분리과세 수혜 (2차 필터)

#### 상법개정 수혜 체크리스트
- **이사 충실의무 확대** (2025.7.22 시행): 이사의 주주에 대한 충실의무 명문화 → 대주주 전횡 견제
- **독립이사 제도** (2026.7.23 시행): 사외이사 → 독립이사, 의무비율 1/4 → 1/3 상향
- **감사위원 분리선출 강화**: 최대주주 3%룰 적용 강화
- **다중대표소송 도입**: 모회사 주주가 자회사 이사에 대해 소송 가능 → 지주회사 체제에서 특히 중요
- **집중투표제 의무화** (자산 2조 이상): 소수주주 이사 선임 권한 확대
- **자기주식 소각 의무화** (3차 개정, 2026.2): 취득 후 1년 내 소각 원칙

#### 배당소득 분리과세 수혜 체크리스트 (2026~2028, 3년 한시)
- 대상: 고배당 상장법인 (ETF·리츠 제외)의 현금배당
- 요건: 배당성향 40% 이상 또는, 배당성향 25% 이상 + 전년 대비 10% 이상 배당 증가
- 세율: 2천만원↓ 14% / 2천만원~3억 20% / 3억~50억 25% / 50억↑ 30%
- 판별: 직전 사업연도 배당성향 기준으로 요건 충족 여부 계산

### 3. 대주주 주주환원 필요성 & 주가누르기 방지법 (3차 필터)

#### 주주환원 재고 필요성 높은 기업
- 대주주 지분율 30% 이상이면서 배당성향 20% 미만
- 자사주 보유비율 5% 이상 (소각 의무화 대상)
- 현금성 자산 비율이 시가총액 대비 30% 이상 (과잉현금 보유)
- 밸류업 프로그램 미공시 기업

#### 상속·증여 시 주가 올려야 하는 기업 (주가누르기 방지법)
- **핵심 로직**: PBR 0.8배 미만 상장사에 대해 상속·증여 시 순자산가치 × 0.8를 과세 하한선으로 설정하는 법안 (이소영 의원 발의)
- **스크리닝 기준**:
  - PBR 0.8배 미만
  - 대주주(개인) 지분율이 높은 기업 (상속·증여 가능성)
  - 대주주 연령이 60세 이상 (상속 이슈 임박)
  - 지주회사 체제의 정점에 있는 기업 (경영권 승계 핵심)
  - 최근 5년 내 대주주 지분 변동(증여) 이력이 있는 기업
- **주가 상승 인센티브 계산**: (순자산가치 × 0.8) / 현재 주가 → 이 비율이 높을수록 법안 통과 시 주가 상승 압력 큼
- **PBR 갭 비율** = (BPS × 0.8 - 현재주가) / 현재주가 × 100 → 양수이면 주가 올릴 유인 존재

### 4. 비상장자회사 테마 필터 (4차 필터 - 보너스)

사업보고서 기반으로 비상장 자회사가 아래 테마에 해당하는지 확인:

| 테마 | 키워드 |
|------|--------|
| 바이오 | 바이오, 제약, 의료, 셀, 진단, 치료제, 신약, 헬스케어 |
| 반도체 | 반도체, 칩, 팹, 웨이퍼, 패키징, 소자, 메모리, 파운드리 |
| 우주 | 우주, 위성, 발사체, 항공우주, 궤도, 로켓, SAR |
| 방산 | 방산, 방위, 국방, 무기, 미사일, 레이더, 군수 |
| AI | AI, 인공지능, 머신러닝, 딥러닝, LLM, 데이터센터, GPU |

- DART 사업보고서 → "관계회사 현황" 섹션 파싱
- 비상장 자회사명 + 주요 사업내용에서 키워드 매칭
- 매칭된 테마와 자회사명을 결과에 포함

### 5. 종합 스코어링

각 기업에 대해 0~100점 종합 점수 부여:

```
종합점수 = 
  기본필터점수(30점) +     # 지주회사/고배당/저PBR 해당 개수 × 10
  분리과세수혜(15점) +     # 요건 충족 시 15점
  상법개정수혜(15점) +     # 해당 항목 수에 비례
  주주환원필요성(15점) +   # 과잉현금, 저배당, 자사주 보유 등
  주가누르기방지법(15점) + # PBR갭비율에 비례
  비상장자회사테마(10점)   # 해당 테마 수 × 3 (최대 10)
```

---

## 데이터 소스 & API

### 필수 API 키 (.env)
```env
# DART OpenAPI (https://opendart.fss.or.kr)
DART_API_KEY=your_dart_api_key

# Notion Integration (https://www.notion.so/my-integrations)
NOTION_TOKEN=your_notion_integration_token
NOTION_DATABASE_ID=your_database_id

# 선택: KRX 데이터 (공공데이터포털)
DATA_GO_KR_API_KEY=your_api_key
```

### 데이터 소스 우선순위
1. **KRX 정보데이터시스템** (data.krx.co.kr): PBR, 시가총액, 배당수익률, 거래량
2. **DART OpenAPI** (opendart.fss.or.kr): 대주주 현황, 사업보고서, 지분구조, 자회사 정보
3. **네이버 금융** (finance.naver.com): 재무제표, 배당 이력, 주가 (백업 소스)
4. **KRX 기업밸류업** (kind.krx.co.kr/valueup): 밸류업 공시 여부
5. **공정거래위원회**: 지주회사 지정 목록

---

## Notion 데이터베이스 스키마

### 메인 테이블: "밸류업 스크리너 결과"

| 필드명 | 타입 | 설명 |
|--------|------|------|
| 종목코드 | Title | 6자리 종목코드 |
| 종목명 | Text | 기업명 |
| 카테고리 | Multi-select | 지주회사, 고배당주, 저PBR |
| 현재가 | Number | 당일 종가 (원) |
| PBR | Number | 주가순자산비율 |
| 배당수익률 | Number | % |
| 배당성향 | Number | % |
| 시가총액 | Number | 억원 |
| 분리과세_수혜 | Checkbox | 배당소득 분리과세 요건 충족 |
| 상법개정_수혜 | Multi-select | 충실의무, 다중대표소송, 자사주소각 등 |
| 대주주지분율 | Number | % |
| 대주주연령대 | Select | 50대, 60대, 70대, 80대+ |
| PBR갭비율 | Number | (BPS×0.8-주가)/주가×100 |
| 주주환원필요성 | Select | 상, 중, 하 |
| 자사주비율 | Number | % |
| 현금비율 | Number | 현금성자산/시총 × 100 |
| 비상장자회사_테마 | Multi-select | 바이오, 반도체, 우주, 방산, AI |
| 주요_비상장자회사 | Text | 테마 해당 자회사명 나열 |
| 종합점수 | Number | 0~100 |
| 업데이트일 | Date | 데이터 갱신일 |
| 투자메모 | Text | 특이사항 자동 기재 |

### 일일 요약 테이블: "일일 스크리너 요약"

| 필드명 | 타입 | 설명 |
|--------|------|------|
| 날짜 | Title | YYYY-MM-DD |
| 총_해당종목수 | Number | 모든 조건 충족 종목 수 |
| TOP5_종목 | Text | 상위 5개 종목 요약 |
| 신규편입 | Text | 전일 대비 새로 편입된 종목 |
| 제외 | Text | 전일 대비 제외된 종목 |
| 시장동향메모 | Text | 주요 뉴스/이벤트 |

---

## 실행 명령어

```bash
# 의존성 설치
npm install

# 환경변수 설정
cp .env.example .env
# .env 파일에 API 키 입력

# Notion 데이터베이스 초기 설정
npx tsx scripts/setup-notion.ts

# 개발 모드 (1회 실행)
npx tsx src/index.ts --once

# 프로덕션 (cron 스케줄 실행)
npx tsx src/index.ts

# 테스트
npx vitest run

# 특정 스크리너만 테스트
npx vitest run tests/screeners/lowPBR.test.ts
```

---

## 스케줄링

- **실행 시간**: 매일 오전 7:00 KST (UTC+9)
  - 전일 종가 데이터 기반 스크리닝
  - 장 시작 전 Notion 업데이트 완료
- **주말/공휴일**: KRX 휴장일에는 스킵 (krx-calendar 활용)
- **실행 환경 옵션**:
  - 로컬 PC: node-cron으로 상시 실행
  - GitHub Actions: cron workflow (`.github/workflows/daily-screen.yml`)
  - AWS Lambda + EventBridge: 서버리스 옵션

### GitHub Actions 예시
```yaml
name: Daily Stock Screener
on:
  schedule:
    - cron: '0 22 * * 0-4'  # UTC 22:00 = KST 07:00 (일~목)
  workflow_dispatch:  # 수동 실행
jobs:
  screen:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npx tsx src/index.ts --once
        env:
          DART_API_KEY: ${{ secrets.DART_API_KEY }}
          NOTION_TOKEN: ${{ secrets.NOTION_TOKEN }}
          NOTION_DATABASE_ID: ${{ secrets.NOTION_DATABASE_ID }}
```

---

## 코딩 컨벤션

- TypeScript strict 모드 사용
- 함수는 순수 함수 우선, 부수 효과 최소화
- 에러 핸들링: 개별 종목 스크래핑 실패 시 해당 종목만 스킵 (전체 중단 X)
- 로깅: winston 사용, 레벨별 분리 (info/warn/error)
- Rate Limiting: DART API 1분 100회 제한 준수 (p-queue 활용)
- 숫자 포맷: 금액은 억원 단위, 비율은 소수점 2자리
- 날짜: dayjs 사용, 타임존 Asia/Seoul 고정

---

## 법률/제도 레퍼런스 (2026.3 기준)

### 상법 개정 타임라인
| 시행일 | 내용 |
|--------|------|
| 2025.7.22 | 1차: 이사 주주 충실의무 확대 (즉시 시행) |
| 2025.9.9 | 2차: 집중투표제 의무화, 감사위원 분리선출 확대 |
| 2026.2.25 | 3차: 자기주식 소각 의무화 (국회 통과) |
| 2026.7.23 | 독립이사 제도 시행 (1/3 의무선임) |
| 2027.1.1 | 전자주주총회 시행 |

### 배당소득 분리과세
- 적용기간: 2026~2028 (3년 한시, 조특법)
- 대상: 고배당 상장법인 (ETF/리츠 제외)
- 요건: 배당성향 40%↑ 또는 배당성향 25%↑ + 전년비 10%↑ 증배
- 세율: 14%(~2천만) / 20%(~3억) / 25%(~50억) / 30%(50억↑)

### 상속증여세법 개정안 (주가누르기 방지법) — 국회 계류 중
- 발의: 이소영 의원 (더불어민주당)
- 내용: PBR 0.8배 미만 상장사 → 상속·증여 시 순자산가치 × 0.8를 과세 하한선으로 도입
- 비상장주식 평가 시행령 제54조: 가중평균 가액이 순자산가치의 80% 미만이면 순자산가치 × 80%로 평가 (기존 비상장주식에 이미 적용 중)
- 상장주식에도 동일 하한선 적용하여 주가 억제 유인 제거 목적

---

## 주의사항

- 이 프로젝트는 투자 조언이 아닌 **정보 수집 도구**임
- 스크래핑 대상 사이트의 robots.txt 준수
- DART API 일일 호출 한도 확인 (10,000회/일)
- Notion API rate limit: 3 requests/second
- 개인정보(대주주 연령 등)는 공시 자료에서 추론하되, 비공개 정보는 사용하지 않음
- 법안 계류 중인 사항(상속증여세법)은 "예상 수혜" 로 표기, 확정 사항과 구분

---

## 개발 순서 (권장)

1. **Phase 1 — 데이터 수집 파이프라인**
   - KRX에서 전종목 PBR/배당수익률/시가총액 수집
   - DART에서 대주주 현황, 배당 이력 수집
   - 네이버 금융에서 재무제표 보조 데이터 수집

2. **Phase 2 — 스크리너 로직**
   - 1차 필터 (지주회사/고배당/저PBR) 구현
   - 2차 필터 (분리과세/상법개정) 구현
   - 3차 필터 (주주환원/주가누르기방지법) 구현
   - 4차 필터 (비상장자회사 테마) 구현

3. **Phase 3 — 스코어링 & 출력**
   - 종합 점수 계산
   - Notion 데이터베이스 연동
   - 일일 요약 생성

4. **Phase 4 — 자동화**
   - node-cron 스케줄러 설정
   - GitHub Actions workflow 구성
   - 에러 알림 (선택: Slack/Telegram)

5. **Phase 5 — 고도화**
   - 히스토리 DB 저장 및 추세 분석
   - PBR갭비율 변동 추적
   - 신규/이탈 종목 알림
   - 대주주 변동 감지
