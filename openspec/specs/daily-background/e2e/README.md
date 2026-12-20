# 시험과 증거

## 서버 시험

```bash
cd server && node --test --test-concurrency=1 test/background.test.js              # 데이터베이스 · 인터넷 없이
cd server && node --test --test-concurrency=1 test/background.integration.test.js  # 실제 DB(sql/054 를 먼저) · 로컬 가짜 사진 사이트
cd server && node --test test/backgroundColor.test.js                                  # 단색: 글자색 · 덧씌우기 · 유리 패널 · 기본 색 · 서버가 받는 색
cd server && node --test --experimental-test-module-mocks test/backgroundColorStore.test.js  # 단색: 화면의 상태(서버는 손으로 답함)
```

`background.test.js`는 Commons에서 기록해 둔 응답(`server/test/fixtures/background/commons-*.json`)을 읽는다. 기록할 때 사람 이름 · 사용자 페이지 · 메일 주소는 가상의 정보로 바꿨다. Unsplash · Pexels 응답(`unsplash-search.json` · `pexels-search.json`)은 키 없이 각 API 문서의 형식에 맞춰 만든 것이다. 인터넷에는 접속하지 않는다(가짜 `getJson`).
`background.integration.test.js`는 127.0.0.1의 임시 포트에 가짜 Commons · Unsplash를 띄운다. 서버는 `PRO_BG_COMMONS_API` · `PRO_BG_UNSPLASH_API`로 해당 사이트에 요청한다. 시험마다 새 회사(`rt-bg-…`)와 일회용 보관함 키링을 쓴다.

| 스펙 시나리오 | 시험 |
|---|---|
| 소설 무렵 · 자정이 지난 다음 날(절기 계산) | 「24절기: 2026-11-22 소설 …」(한국천문연구원의 2026 · 2027 절기 날짜 12개), 「계절의 때 …」 |
| 초겨울 아침의 안개(주제 순서) · 따뜻한 무드 | 「그날의 주제: 소설 · 초겨울 아침 · 안개 → …」 |
| 사진 사이트가 멈춘 날 · 이번 주의 사진 | 「사이트가 실패하면: …」 |
| 다시 써도 되는 사진만 · 출처 | 「Commons 검색 답 읽기 …」, 「오늘의 사진(POTD) …」, 「라이선스: …」, 「Unsplash · Pexels 답 읽기 …」 |
| 해당 사이트의 CDN에서(고정 호스트만) | 「그림 주소는 그 사이트의 CDN 만 …」 |
| 오늘만 고른 다음 날 · 계속 두기(규칙) | 「선택의 규칙: …」 |
| 다른 호스트의 그림(서버의 재확인) | 「화면이 보낸 사진은 다시 본다 …」 |
| 같은 날 다시 요청하기(회사 + 날짜마다 한 번) | integration 「사이트의 답은 회사 + 날짜마다 한 번 …」 |
| 끄기 | integration 「회사 스위치: …」 |
| 고르고 새로 고침 · 오늘만 · 계속 두기 · 하늘 칸(저장 · 읽기) | integration 「한 사람의 선택: …」 |
| Unsplash 키를 넣은 회사 | integration 「회사의 Unsplash 키: …」 |
| 형식에 맞지 않는 색(서버는 `#rrggbb`만 저장) | U-BGC-01 · U-BGC-07 · integration I-BGC-01 |
| 기본 색 · 다른 색(저장 · 읽기, 날짜가 바뀌어도 유지) · 색에서 사진으로 · 색에서 하늘로 · 끄기(꺼도 색은 저장되고 사진은 403) | integration I-BGC-01 |
| 기본 색(누르면 바로 적용, 하늘 · 사진 칸은 선택되지 않은 상태) · 저장 실패 시 이전 선택 · 빠르게 여러 번 누르면 마지막 색 | U-BGC-11 · U-BGC-12 |
| 다른 색(창을 움직이는 동안 표시, 선택하면 저장, 선택하지 않고 닫으면 이전 배경) · 선택 전에 요청한 추천이 이전 선택으로 되돌리지 않음 | U-BGC-14 · U-BGC-13 |
| 색에서 사진으로 · 색에서 하늘로(화면 상태) · 끄기(색은 유지되고 사진은 하늘로 바뀜) | U-BGC-15 · U-BGC-16 |
| 저장 실패 시 서버에 마지막으로 저장된 선택으로 돌아감 · 화면과 서버 모두 마지막 색 유지(저장은 한 번에 하나씩) · 사진 · 하늘의 늦은 응답이 이후에 고른 색을 덮어쓰지 않음 · 스위치를 끈 관리자의 화면에서 사진 칸이 바로 사라짐 | U-BGC-12 · 16 · 17 · 18 |
| 응답 없는 저장 요청은 일정 시간 뒤 중단(그 뒤의 선택은 저장) · 같은 사진을 두 번 눌러도 이전 배경이 보이지 않음 · 사진 저장 중 「계속」은 방금 고른 사진에 적용, 실패하면 단추도 이전 상태로 돌아감 | U-BGC-19 · 20 · 21 |
| 자동 테마의 아주 밝은 색 · 아주 어두운 색 · 중간 색(색의 밝기에 따라 테마 결정, 4.5:1) · 밤 테마의 아주 밝은 색 · 낮 테마의 아주 어두운 색(필요한 만큼만 덧씌움) · 유리 패널 위의 글 · 기본 색이 차분하고 덧씌우지 않아도 읽기 쉬움 | U-BGC-02 · 03 · 04 · 05 · 06 |

## 화면 시험 (Playwright, `e2e/tests/feature/daily-background.spec.js`)

```bash
# 서버: 가짜 Commons 에 묻게(시험에서만 — 게이트웨이 뒤에서는 무시), 백그라운드 일 없음
cd server && PRO_PORT=8887 PRO_BACKGROUND=0 PRO_ONTOLOGY_WORKER=0 PRO_PUBLIC_URL=http://localhost:5287 \
  PRO_BG_COMMONS_API=http://127.0.0.1:59971/w/api.php node index.js
PRO_API_TARGET=http://127.0.0.1:8887 npx vite --port 5287 --strictPort --host 127.0.0.1
cd e2e && PGPT_URL=http://localhost:5287 API_URL=http://127.0.0.1:8887 RT_WORKERS=1 \
  npx playwright test tests/feature/daily-background.spec.js --project=feature
```

가짜 Commons(`127.0.0.1:59971`, `RT_BG_SITE_PORT`)는 시험 파일에서 띄운다. 가상의 사진 열 장과 파노라마 한 장(그날의 사진)은 SVG 풍경이다. 모든 검색에 같은 열 장을 반환하되, 검색어에 따라 순서를 달리한다. 시험은 Playwright 자체 Chromium(`channel: 'chromium'`)으로 실행한다. F-BG-05는 시험 계정 하나에 잠시 관리자 권한을 부여해 회사 스위치를 껐다 켠다. 시험이 끝나면 `pro_background_settings`의 행을 지우고 관리자 표시를 원래대로 되돌린다. 시험 계정의 `pro_profile.background`는 시험마다 비운다.

| 스펙 시나리오 | 시험 |
|---|---|
| 소설 무렵(날짜 · 절기) · 초겨울 아침의 안개(하늘이 첫 칸, 6~10장, 주제 이름, 330px 썸네일 · referrer 없음) | F-BG-01 |
| 고르고 새로 고침 · 다른 기기 · 고른 사진의 출처(패널 · 구석) · srcset(960 · 1280 · 1920) | F-BG-02 |
| 오늘만 고른 다음 날(가짜 시계, 다음 날 9시) · 계속 두기 · 자정이 지난 다음 날(절기) | F-BG-03 |
| 하늘 칸 · 따뜻한 무드 | F-BG-04 |
| 끄기 · 관리자가 아닌 사람(403) · 키는 「저장됨」만 | F-BG-05 |
| 390px 휴대폰 · 데이터 절약 중인 휴대폰 | F-BG-06 |
| 낮 테마의 밝은 사진 · 밤 테마의 밤하늘 사진(가림막) | F-BG-07 |
| 지워진 사진(하늘 · 안내 한 줄 · 다시 누르면 사진) · 움직임 줄이기 | F-BG-08 |
| 데스크톱 앱의 창 끌기(`html.pgl-desktop`: 끌기 띠는 `drag`, 사진은 누름을 받지 않음, 구석 출처 링크는 `no-drag`) | F-BG-09 |
| 다른 호스트의 그림 · 로그인 없음(401) · 이상한 날짜 | F-BG-10 |
| 기본 색 · 다른 색(`<input type="color">`) · 색에서 사진으로 · 색에서 하늘로(새로 고침 · 다른 기기 포함) · 자동 테마가 색에 따라 결정됨 | F-BG-12 |
| 자동 테마의 아주 밝은 색 · 아주 어두운 색 · 중간 색 · 밤 테마의 아주 밝은 색 · 낮 테마의 아주 어두운 색(화면 픽셀로 측정한 대비: 제목 4.5:1 · 패널 7:1, 테마 안내) | F-BG-13 |
| 390px 휴대폰의 단색(색 줄이 패널 안에 있고 옆으로 밀리지 않음, 손가락으로 기본 색 · 다른 색 선택, 밤 테마의 덧씌움 안내) | F-BG-14 |
| 끄기 — 하늘 칸과 단색 줄은 유지되고, 다른 사용자가 고른 색이 배경이 됨 | F-BG-05 |
| 색 고르기 창에서 색을 고르지 않고 닫기(움직였다가 닫기 · Esc로 처음 값으로 돌아가기, 1.3초 뒤에도 사진 유지) · 한낮에 짙은 색 고르기(날씨 아이콘은 해) | F-BG-15 |

## 실제 Wikimedia Commons로 한 번 (2026-11-24, 키 없음)

서버 코드(`candidatesFor`)를 실제 Commons에 연결해 실행한 뒤 사진을 모아 보고 화면에서 골라 봤다(공용 인터넷을 사용하므로 시험 스위트에는 넣지 않음).
그날 낮 · 밤의 후보는 7~9장이었고, 한 번에 1.4~2.1초가 걸렸다(주제마다 한 번씩 동시에 요청한다. 같은 날 다시 요청하면 메모리에서 응답한다).

잘 맞은 질의(「Featured pictures of …」 분류 + 낱말):
- `incategory:"Featured_pictures_of_snow"` — 눈 덮인 숲길 · 능선 · 설원(첫눈 무렵에 잘 맞음)
- `winter incategory:"Featured_pictures_of_fog"` — 「A foggy winter morning」 등 겨울 아침 안개(초겨울 아침)
- `autumn incategory:"Featured_pictures_of_landscapes|…forests|…mountains"` — 단풍 골짜기 · 숲길(늦가을)
- `frost incategory:"…landscapes|…trees|…plants|…fog"` — 서리 내린 들 · 상고대(소설 · 상강)
- `incategory:"Featured_pictures_of_the_Milky_Way"` — 은하수 밤하늘(밤 · 동지)
- `night incategory:"…cityscapes|…skylines"` — 도시 야경(활기 무드)
- `incategory:"Featured_pictures_of_sunsets"` · `…of_sunrises` + 계절 낱말 — 해 질 녘 · 해돋이
- 그날의 사진(`Template:Potd/2026-11-24`): 모로코 타자의 파노라마(30349×8999, CC BY-SA 4.0). POTD 비율(1.25~3.6) 조건으로만 포함되며, 창이 커서 3840px까지 쓴다.

고친 것:
- `Featured pictures of astronomy`에는 별 크기 비교 그림(사진이 아닌 도해)이 섞여 있어 뺐다. 밤하늘은 은하수 분류만 쓴다.
- `Featured pictures of flowers`에는 나비 같은 근접 사진이 섞여 있어, 「꽃 핀 정원」은 정원 · 공원 분류에서만 찾는다.
- CirrusSearch의 `gsrsort=random`은 같은 순서로 결과를 반환했다. 「멋진 풍경 한 장」은 날짜로 정한 쪽(`gsroffset`)에서 고른다.
- 낱말로 찾은 사진이 세 장보다 적으면(예: `spring` + 해돋이) 같은 낱말을 넓은 풍경 분류(landscapes · forests · mountains · lakes)에서 찾는다. 그래도 모자라면 주제 분류만으로 찾는다.
- 작가 칸에 적힌 웹 주소(「작가 이름 ( www.example.org/~name )」 같은 꼴)는 이름에서 제거했다. 작가 칸에 안내 표 전체가 들어 있는 경우(그날의 사진)에는 표 안의 사용자 링크 이름만 쓴다.
- 썸네일은 `thumb.wikimedia.org`에서 온다. Wikimedia는 표준 너비(330 · 500 · 960 · 1280 · 1920 · 3840)만 제공하고, 그 밖의 너비(400 · 1000 · 2560)는 400으로 거절한다.

## 결과

- `results/unit.txt`: 서버 시험(`background` 14/14, integration 4/4)과 서버 전체 회귀 시험
- `results/e2e.txt`: F-BG-01~10 10/10
- `results/unit-solid.txt` · `results/e2e-solid.txt`: 단색(2026-12-03) — 단위 U-BGC-01~07 · 11~21, integration I-BGC-01, F-BG-01~15와 변경된 F-BG-05(독립 검토 반영 뒤 다시 실행)
- 화면: `results/f-bg-*.png`(가짜 Commons의 SVG 풍경)
  - `01` 밤 테마, 하늘이 첫 칸이고 아직 고르지 않음
  - `02a` 고른 뒤: 배경 · 패널의 출처 · 구석의 출처
  - `03a` 「계속 두기」, `03b` 다음 날(가짜 시계)에도 같은 사진
  - `04` 낮 테마 · 「따뜻」 무드(「노을빛」 · 「햇살 드는 숲」이 앞)
  - `05a` 시스템 설정의 「인터넷 배경 사진」 끔, `05b` 끈 뒤 Home(띠 없음 · 하늘 · 날짜와 절기는 그대로)
  - `06` 휴대폰 390px(띠를 옆으로 넘긴 뒤, 패널 안 출처)
  - `07a` 낮 테마의 밝은 사진, `07b` 밤 테마의 밝은 사진, `07c` 밤 테마의 밤하늘, `07d` 낮 테마의 가을 골짜기(가림막과 가독성)
  - `08` 사진을 불러오지 못해 표시된 하늘 · 패널의 안내 한 줄
  - `12a` 기본 색 「밤바다」(자동 테마 → 밤), `12b` 「다른 색」으로 선택한 모래빛(자동 테마 → 낮, 「다른 색」의 점)
  - `13a` 자동 · 아주 밝은 색, `13b` 자동 · 아주 어두운 색, `13c` 자동 · 중간 회색, `13d` 낮 테마 · 아주 어두운 색(밝게 덧씌우기와 안내), `13e` 밤 테마 · 아주 밝은 색(어둡게 덧씌우기와 안내)
  - `14a` 휴대폰 390px · 밤 테마 · 「안개」(덧씌우기와 안내), `14b` 휴대폰 · 「다른 색」

시험하지 않은 것:
- 실제 Unsplash · Pexels 키로 받은 사진. 키 없이 각 API 문서의 응답 형식으로만 시험했다. Unsplash의 download 알림은 가짜 사이트로 확인했다.
- 실제 데스크톱 앱(Electron) 창에서 끌어 보기. 브라우저에서 `html.pgl-desktop`을 붙이고, 끌기 띠의 `app-region`과 사진이 누름을 받지 않는지만 확인했다.
- 운영 게이트웨이(ProcessGPT) 앞의 CSP. 이 저장소의 index.html · nginx에는 img-src 제한이 없다. 운영에서는 링크 미리보기 카드가 이미 다른 사이트의 그림을 그대로 읽고 있다.
- 영어 화면. 주제 이름은 서버가 영어로 제공하고(`label_en`), 새 화면 문구는 `src/i18n/ko-en.json`에 넣었다. 영어 화면으로 실행해 보지는 않았다.
- 단색(2026-12-03): Safari · iPhone의 색 고르기 창. 이 창이 `input` · `change`를 언제 보내는지는 확인하지 않았다(Playwright는 Chromium에서 `fill`로 두 사건을 보낸다). 실제 데스크톱 앱(Electron)의 창은 Chromium의 창과 같을 것으로 본다.
- 단색(2026-12-03)의 영어 화면. 새 문구를 `src/i18n/ko-en.json`에 넣고 번역기(`translate.js`)를 통해 한 줄씩 옮겨지는 것만 확인했다. 영어 화면으로 실행해 보지는 않았다.

## 일러스트 (2026-12-19, change theme-ai-illustration-backgrounds)

```bash
cd server && node --test test/backgroundArt.test.js                                        # 그림 목록 · 낮/밤 · WCAG AA 계산 · 영상의 그림과 같음 · 서버 값 · 창의 색
cd server && node --test --experimental-test-module-mocks test/backgroundArtStore.test.js  # 화면의 상태(서버는 손으로 답함)
cd server && node --test test/background.integration.test.js                               # I-ART-01 (실제 DB)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/illustration-background.spec.js   # 자기 스택(이 작업 트리 코드)
```

| 스펙 시나리오 | 시험 |
|---|---|
| F-ART-01 PC 에서 「능선」을 고른다(바로 보임 · 저장 · 새로 고침 · 구석 출처 없음 · 창의 색) | F-ART-01, U-ART-11, I-ART-01, U-ART-07 |
| F-ART-02 설정 › 시스템 설정에서 고르고 하늘로 돌아간다 · 테마를 바꾼다 | F-ART-02 |
| 서버가 모르는 이름 · 색이나 사진과 함께 옴(400) | U-ART-06, I-ART-01 |
| 다른 판의 앱이 저장한 이름(하늘) | F-ART-07, U-ART-06 |
| 일러스트에서 단색으로 · 사진 · 하늘로 · 색 고르기 창 | U-ART-13, I-ART-01 |
| 저장 실패 · 빠르게 여러 번 | U-ART-12 |
| F-ART-08 움직임 줄이기 | F-ART-08 |
| 화면의 모든 화소(WCAG AA) | U-ART-02(그림이 쓰는 모든 색, 계산) · U-ART-03(가림막 값) · F-ART-01~04(화소) |
| 휴대폰 세로 그림 · 화면이 밀리지 않음 · F-ART-03 휴대폰을 가로로 돌린다 | F-ART-03, U-ART-05 |
| F-ART-04 자동 테마는 해를 따른다 | F-ART-04 |
| F-ART-05 회사 스위치를 꺼도 일러스트는 남는다 | F-ART-05, U-ART-14, I-ART-01 |
| 「능선」의 밤 그림 = 영상의 그림(별만 흐리게) | U-ART-04 |
| F-ART-06 영어 화면 | F-ART-06 |
| 창의 색(installed-app-window 「창의 색은 화면 맨 위의 색을 따른다」 · 일러스트) | F-ART-01, U-ART-07 |

결과(`results/unit-art.txt` · `results/e2e-art.txt`): 단위 7/7 · 화면 상태 4/4 · 통합 6/6 · 화면 8/8. 배경 화소의 가장 낮은 대비 — 밤 능선 5.16 · 낮 바다 9.60 · 밤 숲(설정) 6.74 · 휴대폰 밤 도시 6.73 · 자동 숲 낮 8.46 / 밤 6.63. 계산(가림막의 가장 옅은 곳, 반투명 점은 먼저 그린 모든 색 위)의 가장 낮은 값은 밤 능선의 가장 밝은 별 4.66. 회귀 F-BG-01~15 를 이 작업 트리의 자기 스택에서 15/15 통과.

- `f-art-01a` PC 1280 · 밤 · 하늘 배경의 「일러스트」 줄(칸은 밤 그림), `f-art-01b` 「능선」을 고른 뒤
- `f-art-02a` PC · 낮 · 「바다」, `f-art-02b` 설정 › 시스템 설정 · 밤 테마로 바꾼 뒤 「숲」(테마 아래 「배경 일러스트」 · 「하늘로」)
- `f-art-03` 휴대폰 390 · 밤 · 「도시」(세로 그림)
- `f-art-04a` 「자동」 · 오후 1시 · 숲의 낮 그림, `f-art-04b` 새벽 2시 · 밤 그림
- `f-art-05` 회사가 인터넷 배경 사진을 끈 뒤(사진 칸 · 무드 없음, 일러스트는 남음)
- `f-art-06` 영어 화면의 설정

시험하지 않은 것: 실제 안드로이드 · iPhone 기기, 데스크톱 앱(Electron) 창, 화면을 연 채 해가 지는 순간의 바뀜(규칙은 `sky.isDay` 하나 — F-ART-04 는 두 시각에 각각 연다).
