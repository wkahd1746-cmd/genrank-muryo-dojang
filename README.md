# 무료 도장 — AI가 추천한 검진 중, 국가가 돈을 안 받는 검사만 (2027)

**한 줄**: 출생연도·성별·보험만 넣으면 2027년 국가건강검진에서 국가가 본인부담 없이 해 주는 검사에만 빨간 **무료 도장**이 찍히고, 그 옆에 GenRank.com의 **AI 6곳 건강검진센터 순위**(2026-52주)를 나란히 놓습니다. 검진센터에 전화하기 직전 밤, “종합검진 50만 원”이라는 말에 지갑이 걱정되는 사람이 여는 화면입니다.

- **측정 주**: 2026-52 · 2026-12-20 에디션 · 방법론 v7.2
- **출처: GenRank.com** (화면 머리글·바닥글·데이터 옆에 표시)
- **국가검진 기준**: 국민건강보험공단·보건복지부·질병관리청 공개 자료, 2026-12-24 확인, 2027년 안내문 발송 전 기준
- **현재 단계**: GenRank.com API v2 연결 완료(2026-12-24 수집·원문 48답 전수 검수). GitHub 저장소 생성·push·Pages 배포·시연 영상·공모전 제출은 **하지 않았습니다**(단희님 확인 뒤 진행).

| 첫 화면 (390px) | 데스크톱 (1440px) |
|---|---|
| ![첫 화면](docs/screenshots/home-mobile-390.png) | ![데스크톱](docs/screenshots/home-desktop-1440.png) |

그 밖의 화면: [검진표 부분](docs/screenshots/sheet-mobile-390.png) · [AI 섹션](docs/screenshots/ai-section-mobile-390.png) · [검사 대조표](docs/screenshots/testmentions-mobile-390.png) · [원문 답변 검수 요약](docs/screenshots/audit-mobile-390.png) · [검수표 펼침](docs/screenshots/audit-table-mobile-390.png) · [데스크톱 검수](docs/screenshots/audit-desktop-1440.png) · [PNG 저장 결과](docs/screenshots/sheet-export-png.png) · [검사 상세](docs/screenshots/page-test-cervical.png) · [질문 상세](docs/screenshots/page-ai-question.png) · [공단 페이지](docs/screenshots/page-center-nhis.png) · [사람별 검진표](docs/screenshots/page-sheet-1999-f-h.png)

---

## 1. 누가, 언제 쓰나

- **사람**: 2027년에 국가검진 대상인 20~30대(의료급여수급권자 포함), 부모님 검진을 챙기는 자녀.
- **순간**: AI에게 “건강검진 뭐 받아야 해?”라고 물었더니 종합검진·정밀검진·수면내시경을 줄줄이 말했는데, 이게 다 내 돈인지 국가가 해 주는 건 뭔지 모르겠는 **검진센터 예약 전화 직전 밤**.
- **첫 화면에서 바로**: 출생연도 4자리 + 성별 + 보험(건강보험/의료급여) 3번 누르면 스크롤 없이 대상 여부와 첫 번째 도장이 보입니다(390×844·320×844 실측, [docs/phone-check.md](docs/phone-check.md)).

## 2. 무엇을 하나

1. **2027년 내 검진표** — 출생연도 홀짝으로 일반검진 대상 여부를 계산하고, 공통·성·연령별·6대 암검진·의료급여 생애전환기 항목 중 해당하는 것에만 도장을 찍습니다.
   - **무료** (빨간 이중 원): 국가가 전액 부담 — 일반검진·생애전환기검진 전 항목, 대장암(분변잠혈), 자궁경부암(세포검사), 의료급여·하위 50%의 모든 암검진.
   - **무료\*** (빨간 점선 원): 건보료 하위 50%·의료급여면 무료, 상위 50%면 10% — 위암·유방암·간암·폐암. 아래에서 ‘하위 50% 이하/상위 50%’를 고르면 도장이 바뀝니다.
   - **10%** (남색 원): 상위 50%로 골랐을 때의 검사비 10% 부담.
   - **확인** (회색 점선 원): 고위험군 여부(간암·폐암)나 공단 지정 연도(우울증 35세 이후 구간 1회 등)라서 조회가 필요한 항목.
2. **AI 6곳이 “건강검진센터”를 물으면** — GenRank.com 건강검진센터 카테고리 2026-52주 공개 값. 상위 10곳은 대학병원·민간 검진센터, **국민건강보험공단은 11위(40.3점, 1위 한국의학연구소 233.1점의 17%)**, 공단을 언급한 AI 답변은 **10/192답(5.2%)**. 질문 8개별 상위 10곳과 AI별 답변에 나온 이름을 볼 수 있습니다.
3. **AI가 말한 검사 vs 국가 무료 항목 + 원문 48답 전수 검수** — GenRank.com API v2 `/questions/results`로 받은 질문 8개×AI 6곳 원문 48답에서 검사 이름을 세어 2027 국가검진과 대조합니다(사전 31종 v2). 48답 전수를 하나씩 검수한 표와 검증된 어긋남·빠진 내용을 함께 보여 줍니다: 흉부 X선을 50세 기준 없이 기본 국가검진이라 말한 답 **2/48**, 2026년(짝수년도) 기준으로 출생연도를 안내한 답 **2/48**, 수면내시경을 말하면서 비용이 별도·비급여라는 점을 빠뜨린 답 **6/15**(‘수면 내시경’ 질문은 2/6), 대장내시경을 말한 **16답** 중 분변잠혈검사를 말한 답 **0답**, 공공 검진기관 이름을 부른 답 **8/48(16.7%)**. 원문에 없는 것은 모두 0으로 셉니다.
4. **이어서 할 일을 화면에서** — 바닥 막대에서 ① 공단 검진기관 찾기 ② 전화할 문장 복사 ③ 검진표 PNG 저장 ④ `.ics` 캘린더 내려받기.
5. **다시 찾아올 이유** — 올해 차례가 아닌 사람(예: 1998년생)에게는 “다음 차례 2028년”을 알려 주고 그 해 일정을 `.ics`로 저장합니다.

## 3. 실행 방법

Node.js 20 이상만 있으면 됩니다. **패키지 의존성 0개**(npm install 불필요).

```bash
# 1) 정적 사이트 빌드 (dist/ 생성: HTML 321개 + sitemap + robots + og)
node scripts/build.mjs            # 또는 npm run build

# 2) 로컬 서버
node scripts/serve.mjs 4173       # http://127.0.0.1:4173/  (또는 npm run serve)

# 3) 검증 (122개 항목: 규칙·엔진·스냅샷·API 연결·원문 검수·모든 HTML 메타·링크·키 노출)
node tests/verify.mjs             # 또는 npm test

# 4) 주간 API 수집 (키가 있을 때만. 하루·월 한도 8 + 요청 7안팎)
GENRANK_API_KEY=... node scripts/fetch_genrank.mjs   # 또는 npm run fetch (수집→검수표→빌드)
node scripts/audit_answers.mjs     # 캐시만으로 원문 검수표(data/genrank-answer-audit.json) 재계산
```

- `SITE_URL`을 바꾸면 canonical·og:image·sitemap 주소가 바뀝니다. 기본값은 제안 저장소 `https://wkahd1746-cmd.github.io/genrank-muryo-dojang/`.
- `public/og/*.png`(공유 그림 318장)는 저장소에 들어 있습니다. 순위가 바뀐 뒤 다시 그리려면:
  ```bash
  OG_FONT_DIR=/path/to/fonts python3 scripts/make_og.py  # Gowun Batang·IBM Plex Sans KR TTF
  node scripts/build.mjs
  ```
  글꼴은 [Gowun Batang](https://fonts.google.com/specimen/Gowun+Batang)과 [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR)(둘 다 SIL OFL)이고, 화면에서는 Google Fonts CSS로 불러옵니다.
- 로컬 브라우저 검증 스크립트(선택, Playwright Python)는 이 저장소에 넣지 않았고, 결과만 [docs/phone-check.md](docs/phone-check.md)에 남겼습니다.

### 폴더 구조

```
genrank-free-stamp/
├─ data/
│  ├─ checkup-rules-2027.json      # 2027 국가검진 규칙 26항목 + 출처 16개 + 가정·한계
│  ├─ genrank-public-snapshot.json # 공개 페이지에서 옮긴 초기 스냅샷(2026-52, API 키 없음)
│  ├─ genrank-live-snapshot.json   # API v2 스냅샷(2026-12-24 수집, apiConnected=true). 빌드는 이 파일을 우선 사용
│  ├─ genrank-answer-audit.json    # 원문 48답 전수 검수표(체크 9·검증된 어긋남/빠짐 7·행 48)
│  ├─ genrank-cache/2026-52.json   # 질문 8개 원문 답변·엔티티·인용(캐시)
│  ├─ dictionary.json              # 원문에서 검사 이름을 세는 고정 사전 31종 + 국가검진 신호
│  └─ fetch-failed.json            # (수집 실패 시 워크플로가 만듦) 지난 자료 안내 배너
├─ src/
│  ├─ engine.js                    # 순수 계산 엔진(브라우저·빌드 공용)
│  ├─ render.js                    # 검진표 결과 HTML 렌더러(SSR·클라이언트 공용)
│  ├─ app.js                       # 도장 애니메이션·복사·PNG(Canvas)·.ics·다시 불러오기
│  └─ styles.css                   # 검진표·고무도장 디자인
├─ scripts/
│  ├─ build.mjs                    # 정적 빌드(홈·검사 26·질문 8·센터 30·검진표 252·주차·소개)
│  ├─ fetch_genrank.mjs            # 주간 API 수집 + 원문 검사명 추출 + 검수표 + 빌드
│  ├─ audit_answers.mjs            # 원문 48답 전수 검수(규칙·사전 대조) → genrank-answer-audit.json
│  ├─ make_og.py                   # 1200×630 공유 그림 생성(선택)
│  └─ serve.mjs                    # 로컬 정적 서버
├─ tests/verify.mjs                # 122개 검증
├─ public/ (favicon.svg, og/*.png)
├─ .github/workflows/update-genrank.yml  # 월요일 07:00 KST 수집 + Pages 배포
├─ docs/ (phone-check.md, screenshots/)
├─ README.md · DEMO_SCRIPT.md
└─ dist/ (빌드 결과)
```

## 4. 데이터와 계산

### 4.1 2027년 국가건강검진 (`data/checkup-rules-2027.json`)

- **2027년은 홀수 해**: 2년 주기 일반검진·2년 주기 암검진은 **홀수년도 출생자** 차례. 직장가입자 비사무직은 매년.
- **2027년 1월 1일 검진분부터 흉부 X선 대상이 20세 이상 → 50세 이상**으로 바뀝니다(2025-12-31 복지부 발표, 2026-12-22 고시 개정 보도). 20~49세는 교사·간호사·용접원 등 고위험 직종 70개에 한시 지원 — 앱은 직업을 묻지 않으므로 20~49세에게 도장을 찍지 않고 안내만 합니다.
- **일반검진**: 공통(진찰·신체계측·시력·청력·혈압·혈액·요·구강), 이상지질혈증(남 24+·여 40+, 4년), B형간염(40세), C형간염(56세), 폐기능(56·66세), 골밀도(여 54·60·66세), 인지기능(66+ 2년), 우울증(20~34 2년, 35~39·40~49·50~59·60~69·70~79 구간 1회), 조기정신증(20~34 2년), 생활습관평가(40·50·60·70), 노인신체기능(66·70·80), 치면세균막(40).
- **6대 암검진**: 위암(40+ 2년), 대장암(50+ 매년), 간암(40+ 고위험군 6개월), 유방암(40+ 여 2년), 자궁경부암(20+ 여 2년), 폐암(54~74 고위험군 2년).
- **의료급여**: 20~64세 일반검진, 66세 이상 생애전환기검진(일반검진과 항목이 다름 — 혈압·흉부 X선·혈액·요검사 없음), 65세는 지자체 노인 일반건강진단.
- **비용**: 일반검진·생애전환기 전액 공단(국가·지자체) 부담. 암검진은 대장(분변잠혈)·자궁경부(세포검사)가 소득 무관 무료, 위·유방·간·폐는 의료급여·건보료 하위 50% 무료 / 상위 50% 10%. 수면내시경·헬리코박터·용종 제거 등은 별도.
- 출처 16곳(S1~S16)의 제목·URL·확인일·어떤 값을 가져왔는지가 JSON `meta.sources`에 있고, 화면 `/about/`·각 검사 페이지에 표시됩니다. 2027년 안내문이 나오면 다시 대조해야 합니다.

### 4.2 GenRank.com 스냅샷

- `data/genrank-public-snapshot.json` — 2026-12-24 `web_fetch`로 읽은 공개 페이지:
  - 카테고리 `services-health-checkup`: 순위 50곳(점수), 상위 15곳 AI별 언급 수(2026-49~52, 모델당 32답), 9주 순위 추이, 자주 인용된 출처 10곳.
  - 질문 8개: 질문 점수·브랜드 수, 상위 10곳(언급 답변 n/24·점수·95% CI), AI 6곳 답변에 나온 이름(공개 페이지에 표시된 곳까지), 질문별 짧은 해설.
- **2026-12-24 API v2 수집 결과 (`data/genrank-live-snapshot.json`)**: 1차 `web_fetch` 스냅샷을 API로 그대로 대조했습니다.
  - `/runs` → 최신 완료 주 `week_start 2026-12-20` = **2026-52**, 에디션 2026-12-20, 방법론 **v7.2** (`/methodology`).
  - `/categories/services-health-checkup/questions` → 전체 11개 중 **활성 8개**(퇴역 3개 제외), 점수 `rank.score` 반올림.
  - `/questions/results?slugs=(8개)` → 질문 8개 × AI 6곳 **원문 48답** 전부 `status: ok`(글자 수 85~1885자, 중간값 1164자).
  - `/categories/.../rankings?week=2026-12-20` → 278곳 중 상위 50곳. 1위 한국의학연구소 233.1점, **국민건강보험공단 11위 40.3점(1위의 17%)** — 공개 스냅샷과 일치.
  - `/categories/.../matrix?limit=15` → AI별 4주 언급 표(2026-49~52, 모델당 32답, **공단 10/192 = 5.2%**) — 공개 스냅샷 15행과 전부 일치.
  - `/models` → 패널 6곳 가중치 25/23/19/16/9/8(합 100%).
  - **API에 같은 필드가 없어 공개 페이지 값을 유지한 것**: 질문별 상위 10곳의 점수·95% CI, 9주 순위 추이(단 `/history`로 14개 기관 9주 순위는 일치 확인), 자주 인용된 출처 10곳.
- **공개 스냅샷 (`data/genrank-public-snapshot.json`)**: 1차에 `web_fetch`로 읽은 값 그대로 보관. `apiConnected:false`·`testMentions:null`은 공개 페이지 단계 기록입니다(빌드는 live 우선 사용).
- GenRank.com 이용 조건에 따라 **출처: GenRank.com**을 화면 곳곳에 표시하고, 지수 전체를 다시 배포하지 않으며(질문 8개·상위 목록만), “GenRank의 발견”처럼 변형해 제시하지 않습니다. 점수는 **AI 답변 언급 순위이며 진료 품질·가격 순위가 아님**을 화면마다 적었습니다.

### 4.3 계산 엔진 규칙 요약 (`src/engine.js`)

| 입력 | 결과 |
|---|---|
| 건강보험, 20세 이상, 홀수년도 출생 | 일반검진 대상 |
| 건강보험, 20세 이상, 짝수년도 출생 | 일반검진 대상 아님(비사무직 예외 안내), 2년 주기 암검진도 2027년 아님 / 대장암(50+)·간암(고위험 40+)은 해당 가능 |
| 의료급여, 20~64세, 홀수년도 출생 | 일반검진 대상 |
| 의료급여, 66세 이상, 홀수년도 출생 | 생애전환기검진 대상 |
| 의료급여, 65세 | 지자체 노인 일반건강진단 안내, 다음 해(66세) 생애전환기 |
| 20세 미만 | 대상 아님, 20세가 되는 해가 첫 차례 |
| 건강보험 + 상위 50% | 위·유방·간·폐 검진비 10% 도장 |
| 건강보험 + 하위 50% / 의료급여 | 위·유방·간·폐 모두 무료 |
| 간암·폐암 고위험군 체크 | `확인` → 무료/10% 도장으로 전환 |
| 우울증 35세 이후 / 생애전환기 우울증 | `확인`(구간 1회, 공단 지정 연도) |

## 5. GenRank.com API v2 연동

### 5.1 쓴·쓸 API 경로

| 경로 | 어디에 쓰나 | 지금 상태 |
|---|---|---|
| `GET /runs?language=ko` | 최신 완료 주(`week_start`→주 라벨·에디션) 확인 | ✅ `scripts/fetch_genrank.mjs` (2026-52 확인) |
| `GET /categories/services-health-checkup/questions?language=ko` | 활성 질문 8개의 slug·text·intent·score | ✅ (11개 중 퇴역 3개 제외) |
| `GET /questions/results?slugs={8개}&language=ko` | 질문 8개 × AI 6곳 **원문 `response_text`**·엔티티·인용 → 검사 이름 집계 (질문 8개 = 하루·월 한도 8) | ✅ 48답 수신 |
| `GET /categories/services-health-checkup/rankings?language=ko&week=2026-12-20` | 카테고리 순위 50곳(공단 11위 등) | ✅ |
| `GET /categories/services-health-checkup` | 카테고리 질문 8·브랜드 278·지역 질문 51·측정 주차 수 | ✅ |
| `GET /categories/services-health-checkup/matrix?limit=15` | AI별 4주 언급 표(2026-49~52) | ✅ /matrix |
| `GET /models?language=ko` | 측정 패널 6곳·가중치 | ✅ |
| `GET /methodology?language=ko` | 방법론 버전 표기(v7.2, 다음 v7.3은 2026-12-27부터) | ✅ |
| `GET /categories/services-health-checkup/history?weeks=9&top=15&entity=국민건강보험공단` | 9주 순위 추이 대조(공개 값 유지) | ✅ 대조용(14개 기관 일치) |
| `GET /questions/{slug}/results` | 질문 상세 페이지에 원문 한 줄 인용을 더할 때(2차) | 미사용 |
| `GET /entities/{id}/overview` | 기관 메타·추이(2차) | 미사용(공개 페이지 링크만 연결) |
| `GET /regions?language=ko` → 지역 질문 51개 | “내 시군구에서 AI가 부른 검진센터” 한 줄(2차, 선택) | 미사용 |

- **한도 계산(개발 트랙 키: 분 30 / 일 1,000 / 월 10,000)**: 현재 수집 1회 = 요청 8회(`/runs`, `/questions`, `/questions/results`, `/models`, `/methodology`, `/categories/{key}`, `/rankings`, `/matrix`) + `/questions/results`가 질문 8개만큼 차감 = **하루 16 안팎**. 주 1회 × 4~5주면 월 80 이하(월 10,000의 1% 미만). 2026-12-24 수집 뒤 남은 한도: 일·월 모두 넉넉함(수집 직전 일 983 / 월 9,983).
- **실행 시각**: 매주 **월요일 07:00 KST**(`cron: '0 22 * * 0'` UTC). 일요일(KST)은 주간 측정일이라 개발 키도 분·일 한도가 기본(10/분·100/일)으로 내려가므로 피했습니다.
- **키는 어디에**: 로컬은 환경변수 `GENRANK_API_KEY`, Actions는 `secrets.GENRANK_API_KEY`뿐입니다. 코드·저장소·화면·번들·로그에 `grk_`를 쓰지 않으며, `tests/verify.mjs`가 모든 HTML·스크립트·JSON에서 키 패턴을 검사합니다. `.env`는 `.gitignore`.
- **CORS 없음**: 브라우저에서 API를 직접 부르지 않고 **빌드 타임에만** 호출합니다. 그래서 정적 사이트에서도 키가 노출되지 않습니다.

### 5.2 수집 스크립트가 하는 일 (`scripts/fetch_genrank.mjs`)

1. `/runs`에서 완료된 한국 주를 고르고, `week_start`(일요일)를 주 라벨로 바꿉니다(다음 날 월요일의 ISO 주: 2026-10-25→2026-44 … 2026-12-20→2026-52). `/categories/services-health-checkup/questions`로 **활성** 질문 8개를 확인합니다(퇴역 3개 제외).
2. `/questions/results?slugs=...&language=ko`로 원문 답변 48답을 받아 `data/genrank-cache/{week}.json`에 저장합니다(질문별·모델별 `response_text`, 엔티티, 인용 상위 10, `measured_at`).
3. `data/dictionary.json`의 정규식 31종(v2)으로 검사 이름을 세고, ‘국가건강검진·국민건강보험공단·출생연도·홀수/짝수 년·무료 검진’ 신호를 말한 답변 수를 셉니다 → `testMentions`(48답, 국가검진 언급 24/48).
4. `/models`·`/methodology`·`/categories/{key}`·`/rankings?week=<일요일>`·`/matrix`로 패널·방법론·카테고리 수치·순위 50곳·AI별 4주 언급 표를 갱신합니다. 응답이 기대와 다르면 **공개 스냅샷의 해당 부분을 유지하고 `warnings`에 남깁니다**(지어내지 않음).
5. `scripts/audit_answers.mjs`의 `buildAnswerAudit`으로 원문 48답 전수 검수표(`data/genrank-answer-audit.json`)를 만듭니다(체크 9종·검증된 어긋남/빠짐 7종·행 48).
6. `data/genrank-live-snapshot.json`을 쓰고 `node scripts/build.mjs`로 다시 빌드합니다(빌드는 live가 있으면 공개 스냅샷보다 우선 사용).
7. 429/503은 `Retry-After`만큼(최대 30초) 쉬고 한 번만 재시도합니다.

> **2026-12-24 연결 때 확인한 API 사실**: `/questions/results`는 `week` 파라미터를 받지 않습니다(최신 완료 주). `/rankings`의 `week`는 주 라벨(`2026-52`)이 아니라 **주 시작 일요일(`2026-12-20`)**이어야 합니다(아니면 400 `VALIDATION_ERROR`). 모델 id는 `serpapi/naver-ai-overview`처럼 `naver`+`overview`가 들어가므로 이름 문자열만으로 `google_overview`와 구분해야 합니다(스크립트 `modelAlias`). `/matrix`의 `model_id`에는 사람이 읽을 이름이 없어 id로 매핑합니다.

### 5.3 오류·빈 결과·지난 자료 처리

| 상황 | 화면에서 |
|---|---|
| 3초 넘게 응답 없음 | “응답이 3초 넘게 오고 있어요. 기다리면 이어서 불러옵니다…” |
| `data/snapshot.json` 요청 실패(HTTP 4xx/5xx·끊김) | “AI 답을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요. 지금 화면의 2026-52주 자료는 그대로 볼 수 있어요.” |
| 원문 답변에서 검사 이름 0개 | 표 대신 “원문 답변에서 검사 이름을 찾지 못했습니다” (스크립트 `summary`) |
| 주간 수집 실패 (Actions) | 마지막 성공 스냅샷으로 배포 + 첫 화면 AI 섹션에 “이번 주 GenRank.com 측정을 아직 받지 못했어요. 마지막으로 받은 … 자료를 보여 드리고 있습니다.” 배너 (`data/fetch-failed.json`) |
| API 키 연결 전 (공개 스냅샷만 있을 때) | “API 연결 전 — 아직 비어 있는 칸” 안내, 숫자 지어내지 않음 (지금은 live 스냅샷이라 해당 없음) |

## 6. 주소 구조와 검색 노출

모든 페이지는 **빌드 타임 정적 HTML**이고, 첫 HTML에 본문·수치·GenRank 링크가 들어 있습니다. `noindex` 없음, `robots.txt` 전체 허용, `sitemap.xml` 320개 주소.

| 주소 | 내용 | 예 |
|---|---|---|
| `/` | 입력 + 검진표 + AI 대조표 + 무료 항목 사전 | `index.html` |
| `/sheet/{연도}-{성별}-{보험}/` | 사람별 2027 검진표 정적 페이지 (1950–2012 × 여/남 × 건강보험/의료급여 = 252개) | `/sheet/1999-f-h/` |
| `/test/{검사-slug}/` | 검사별 대상·주기·비용·물어볼 문장·예시·출처 (26개) | `/test/국가-자궁경부암검진/` |
| `/ai/{질문-slug}/` | 질문별 상위 10곳·AI 6곳 답변 이름·해설·GenRank 원문 링크 (8개) | `/ai/health-checkup-best-general/` |
| `/center/{기관-slug}/` | 상위 30곳 기관별 순위·AI별 언급·9주 추이·등장 질문 | `/center/국민건강보험공단/` |
| `/week/2026-52/` | 그 주 스냅샷(순위 20·공단 언급·질문·인용 출처) | 측정 주마다 영구 주소 |
| `/about/` · `/limits/` | 계산 방법·출처 16곳 / 한계·확인 순서 | |

- **페이지마다** `<title>`, `<meta name="description">`, `og:image`(1200×630 PNG, 318장), `og:url`, canonical, Twitter 카드, JSON-LD(`WebApplication`·`WebPage`·`MedicalTest`).
- **데이터 옆에** 측정 주·에디션·방법론과 GenRank.com 원문 링크(질문·카테고리·기관)를 붙였습니다.
- 내부 링크는 상대 경로라 GitHub Pages 하위 경로(`/genrank-muryo-dojang/`)에서도 그대로 동작합니다. canonical·og:image만 `SITE_URL` 절대 주소입니다.

## 7. 디자인 — “보건소 검진표 한 장 + 고무도장”

- **은유 하나**: 종이 수검표 한 장(`#fcf8ec` 위 잉크 `#1e1b16`)과 도장 두 가지(빨강 `#b3261e`, 남색 `#1b3558`). 배경은 검진표 용지색 `#f2ecdd` + 아주 옅은 종이 결.
- **글꼴**: 제목·검사 이름 `Gowun Batang`(OFL), 라벨·본문 `IBM Plex Sans KR`(OFL), 숫자·주차 `IBM Plex Mono`(OFL). 숫자는 `tabular-nums`.
- **쓰지 않은 것**: 보라·파랑 그라데이션, 이모지 아이콘, 빛나는 유리 상자, 똑같은 카드 격자, 한쪽 색 띠 카드, 대시보드형 순위 차트. AI 순위는 **증거 표**로만 작게 두고, 화면의 주인공은 내 검진표 한 장입니다.
- **도장 애니메이션**: 95ms 간격으로 scale 1.75→0.93→1, 살짝 기울어짐. `prefers-reduced-motion`이면 바로 표시.
- **문구**: “AI 기반·한눈에·스마트한·인사이트” 같은 빈말을 쓰지 않았습니다. “이 검사는 20세 이상 여성이면 2년에 한 번, 국가가 돈을 안 받습니다.”처럼 대상·주기·비용을 문장으로 씁니다.
- **휴대폰 실측**: [docs/phone-check.md](docs/phone-check.md) — 320~1440px 8개 폭에서 가로 넘침 0px, 320~430px에서 본문 16px, 누르는 칸 44px, 390×844에서 첫 도장이 바닥 막대 위에 보입니다. 대비 6.2:1 이상.

## 8. 심사 항목별 — 볼 화면과 코드

> 개발 트랙 10항목(각 10점) 기준. “화면”은 `dist/`에서 열리는 경로, “코드”는 이 저장소 파일입니다.

| 항목 | 볼 화면 | 코드·근거 |
|---|---|---|
| ① 독창성 | `/` 첫 화면의 “무료 도장”과 도장 애니메이션, 사람마다 다른 결과(생년·성별·보험) | `src/engine.js` `computeCheckup`, `src/render.js` `renderResult`; 154편 중 건강검진·국가검진·무료 검진·검진표·도장 작품 0편(기획 문서 대조) |
| ② 데이터의 새 쓰임 | AI 섹션: 공단 11위·17%·10/192답, 유료 정밀검진 질문 4/8 · 원문 48답 검사 대조표(위내시경 19·대장내시경 16·뇌 MRI 15·수면내시경 14답, 분변잠혈 0답) · 전수 검수(어긋남 4답·빠짐 사례 7종) | `data/genrank-live-snapshot.json`(API v2, `apiConnected:true`), `data/genrank-answer-audit.json`, `scripts/fetch_genrank.mjs`, `scripts/audit_answers.mjs`, `data/dictionary.json`(v2) |
| ③ 사용자와 문제 | “검진센터에 전화하기 전 밤” 첫 화면 한 줄, 3번 누르면 첫 도장, 다음 차례 `.ics` | `scripts/build.mjs` `homeBody`, `src/engine.js` `icsEvents` |
| ④ 핵심 기능 | 1999 여 → 무료 4개 / 1987 여 → 6·2·2 / 상위 50%→10% 도장 / 1998 여→2028 안내 / 복사·PNG·.ics | `src/engine.js`, `src/app.js`(`makePngBlob`, `downloadIcs`, `copyText`), `tests/verify.mjs` |
| ⑤ 디자인과 만듦새 | 수검표·도장 한 가지 은유, 모바일 390/320 화면 | `src/styles.css`, `docs/phone-check.md`, `docs/screenshots/` |
| ⑥ 검색 노출 | `/sheet/…` 252 · `/test/…` 26 · `/ai/…` 8 · `/center/…` 30 · `/week/…` | `scripts/build.mjs`(SSG, 메타·JSON-LD·sitemap·canonical), `public/og/*.png` |
| ⑦ GenRank.com 연결 | 데이터마다 측정 주 2026-52·에디션·v7.2와 질문/카테고리/기관 원문 링크, “출처: GenRank.com” · API v2 8개 경로로 수집 | `scripts/build.mjs`(`homeBody`, `questionPage`, `centerPage`), `scripts/fetch_genrank.mjs`(주간 갱신·캐시), `scripts/audit_answers.mjs`, `data/genrank-cache/2026-52.json` |
| ⑧ 안정성 | 4종 오류 문구, “AI 자료 다시 불러오기”, 키 노출 0 · API 수집 `warnings` 0 | `src/app.js`(reload), `tests/verify.mjs`(키 정규식 포함 122개 검증), `.github/workflows/update-genrank.yml` |
| ⑨ 확산: 써 본 사람 | GitHub 공개 저장소(예정) | 배포·공개는 단희님 확인 뒤. 스타·포크 조작 없음 |
| ⑩ 확산: 알린 글·영상 | YouTube 시연 영상 + 소개 글 ≤3 | `DEMO_SCRIPT.md`; 소개 글 후보: 네이버 블로그 `hohee1746` · X `@hohee3545` · 인스타 `@da_spring34` |

## 9. 검수·한계 (자세한 것은 `/limits/`)

- 2027년 안내문 발송 전이라 **2026년 공개 기준 + 2027년 시행 개편**으로 계산했습니다.
- **직업 구분(비사무직 매년 / 고위험 직종 흉부 X선)**을 묻지 않아 도장에 반영하지 않았습니다.
- **건보료 하위 50%**는 사용자가 고르게 했고, 기준은 해마다 바뀝니다.
- **우울증 35세 이후 1회**, **생애전환기 우울증**은 공단 지정 연도라 `확인` 도장입니다.
- **간암·폐암**은 고위험군 체크가 필요합니다.
- **비용**은 국가검진 항목 기준이며 수면내시경·헬리코박터 검사·용종 제거 등 추가 선택 비용은 들지 않았습니다(금액 단정 안 함).
- **AI 검사명 표**는 API v2 원문 48답을 사전 정규식(31종 v2)으로 추출했습니다. 사전에 없는 표현(동의어·줄임말)은 놓칠 수 있어, 48답 전수를 하나씩 대조한 검수표(`data/genrank-answer-audit.json`, 화면의 “원문 답변 검수” 절)를 함께 공개합니다.
- **검수에서 확인된 한계**: (1) 흉부 X선을 50세 기준 없이 기본 국가검진이라 말한 답 2/48(Q2 직장인) — 2027년 50세 이상 변경을 말한 답은 0/48. (2) 2026년(짝수년도) 기준으로 출생연도를 안내한 답 2/48 — 2027년 홀수년도 안내 0/48. (3) 수면내시경을 말한 15답 중 6답(‘수면 내시경’ 질문은 4/6)은 비용 별도·비급여를 말하지 않음. (4) 대장내시경을 말한 16답 중 분변잠혈검사(1차 무료)를 말한 답 0/48. (5) 기관 이름 263회 중 공공은 9회(3.4%), 공공 이름을 부른 답 8/48. (6) 국가검진·공단·출생연도를 한 번도 말하지 않은 답 24/48. (7) 기관 없이 지역만 되물은 답 4/48.
- **질문별 상위 10곳의 점수·95% CI와 9주 순위 추이, 인용 출처 상위 10곳**은 API v2에 같은 필드가 없어 공개 페이지 값을 유지했습니다. 순위 50곳·질문 8개·패널 가중치·4주 언급 표·원문 답변은 API 값입니다.

## 10. AI 도구 공개

- **기획·결정·검수·제출**: 참가자 본인(단희님).
- **코드 초안·데이터 정리·문구 초안**: AI 어시스턴트 **도비**(Pickle의 개인 AI 어시스턴트). 공모전 제출 설명과 시연 영상 설명란에는 같은 내용을 적습니다.
- **데이터**: GenRank.com 공개 페이지(및 연결 시 API v2), 국민건강보험공단·보건복지부·질병관리청·국립암센터·대한민국 정책브리핑 공개 자료, Google Fonts(OFL). 코드·규칙·출처는 전부 이 저장소에 공개합니다.
- 외부 데이터 수집: 1차는 `web_fetch`로 공개 페이지만 읽었고(사이트 약관·robots 허용 범위), API 연결 뒤에는 공식 API v2만 사용합니다. 지수 전체 재배포 없음.

## 11. 배포·제출 전 할 일

- [x] **GenRank 공모전 등록** — 참가 번호 `0622`, 휴대전화 문자 인증 완료, 개발 트랙 API 키 발급(분 30/일 1,000/월 10,000) → 비밀 금고 `GENRANK_API_KEY`.
- [x] **API v2 연결·원문 48답 전수 검수** — 2026-12-24 수집(`warnings` 0), `data/genrank-live-snapshot.json`·`data/genrank-answer-audit.json`·`data/genrank-cache/2026-52.json` 커밋.
- [x] **검증** — 빌드(HTML 321개) + `node tests/verify.mjs` 122개 통과 + 키 노출 0 + Playwright 390/320/1440 가로 넘침 0·콘솔 오류 0.
- [ ] **단희님 확인** — 이 README와 화면(로컬) 확인, 작품 이름·문구 확정.
- [ ] **GitHub 저장소** — `github.com/wkahd1746-cmd/genrank-muryo-dojang` 공개로 만들고 이 폴더를 push. API 키는 올리지 않음.
- [ ] **Pages 설정** — Settings → Pages → Source: **GitHub Actions**. (또는 `workflow_dispatch`로 첫 실행)
- [ ] **Secret** — Settings → Secrets and variables → Actions → `GENRANK_API_KEY`. (선택: Variables `SITE_URL`)
- [ ] **주간 수집 1회 수동 실행** — `warnings` 0, 첫 화면 “AI가 말한 검사”·순위 표 확인.
- [ ] **시연 영상** — [DEMO_SCRIPT.md](DEMO_SCRIPT.md)대로 80~100초 녹화·편집 → YouTube 공개. 설명란에 `출처: GenRank.com`, 질문 링크.
- [ ] **소개 글** 최대 3개(블로그·X·인스타) — GenRank.com과 API가 나오게. 스타·조회수 조작 금지.
- [ ] **제출** — 배포 URL · 공개 저장소 **커밋 URL** · 시연 영상 URL · 작품 이름·설명(AI 도구·범위 포함) · 소개 글 주소. 제출 직전 **개발 트랙 통과 목록을 다시 읽어** 새 통과작과 겹침이 없는지 재대조(기획 문서 5.4 테마 목록 기준).
- [ ] **주간 자동화** — 매주 월요일 07:00 KST Actions 실행 후 live 스냅샷·검수표·캐시 자동 커밋 확인.

## 12. 출처

- GenRank.com: [건강검진센터 카테고리](https://www.genrank.com/ko-kr/c/services-health-checkup) · [2026-52 주차](https://www.genrank.com/ko-kr/w/2026-52/c/services-health-checkup) · 질문 8개(`/ko-kr/q/{slug}`) · [API v2 문서](https://www.genrank.com/api/v2/docs.md) · [공모전](https://www.genrank.com/ko-kr/contest)
- 국가검진 검증 추가: [정책브리핑 제5차 암관리종합계획(2026-02-25) — 대장암 45세 내시경 2028년 목표](https://www.korea.kr/news/policyNewsView.do?newsId=148959950) (원문 답변의 해당 예고가 사실인지 대조)
- 국가검진: [공단 일반건강검진 실시안내](https://www.nhis.or.kr/nhis/healthin/wbhaca04500m01.do) · [공단 검진대상·항목](https://www.nhis.or.kr/nhis/policy/wbhada19700m01.do) · [공단 암검진](https://www.nhis.or.kr/nhis/policy/wbhada19800m01.do) · [복지부 건강검진](https://mohw.go.kr/menu.es?mid=a10706020200) · [복지부 국가암검진사업](https://www.mohw.go.kr/menu.es?mid=a10706050300) · [질병관리청 국가건강정보포털](https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6671) · [복지부 흉부 X선 50세 이상 보도자료(2025-12-31)](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156737700) · [메디컬월드뉴스 2026-12-22](https://www.medicalworldnews.co.kr/news/view.php?idx=1510979101) · [아주경제 2027 출생연도별 혜택(2026-12-22)](https://www.ajunews.com/view/20261222153415794) · [국가암지식정보센터](https://cancer.go.kr/lay1/S1T553C555/contents.do) · [부안군 보건소 암검진 대상](https://www.buan.go.kr/healthcenter/index.buan?menuCd=DOM_000000803002001000)
- 기획·대조 문서(작업 폴더 밖): `documents/GenRank_개발트랙/01_공식규정_및_기존출품작_중복배제.md`, `02_개발트랙_기획안_2안.md`
