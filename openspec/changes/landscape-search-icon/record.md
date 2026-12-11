# 기록 — landscape-search-icon

펼친 휴대폰 가로(태블릿 폭) · PC 의 머리줄에서 「검색」 글자 알약을 휴대폰 세로와 같은 돋보기 둥근 단추로 바꾼다.

- 요청: 2026-12-11 20:36 대시보드 · 검토자 — 「검색은 세로모드로 볼때의 ㅡ 모바일에서 ㅡ 나오던 돋보기 버튼으로...」(펼친 휴대폰 가로 화면 사진). 자세한 내용은 `proposal.md`.

## 승인

- 2026-12-11 · proposal · PO · 검토자 — 대시보드 inbox plan-approved 「proposal 승인 — 구현 시작」(오케스트레이터 전달). 물을 것(「메시지」도 아이콘?)은 위임 판단 기본값: 검색만 · 넓은 폭 전부.

## 고친 것

- 원인: 머리줄(`components/TopBar.vue`)이 검색 단추를 두 벌 그렸다 — 휴대폰(≤ 760)은 왼쪽 둥근 돋보기(`.home` + `Icon search`), 그보다 넓으면 오른쪽 `.pill-btn` 「검색」 글자 알약(다른 바탕 · 흐린 글자). 하는 일은 같다(`app.searchOpen = true`).
- 고침: `src/components/SearchButton.vue`(새) — 둥근 48px · Home 과 같은 바탕 · 돋보기 22px · 이름 「페이지와 메일 검색」 · 풀이 「검색」 · 누르면 검색 창. `TopBar` 가 휴대폰은 왼쪽(`class="home"`), 넓으면 「메시지」와 프로필 사이에 같은 컴포넌트를 둔다. 「메시지」 · 검색 창 · 탭 알약 규칙(`topBarFit`)은 그대로(주석 숫자만).
- 오른쪽 묶음이 한국어 230 → 211.9px, 영어 282 → 242.7px. 영어 화면에서 탭이 가로로 밀리는 폭 761~854 → 761~815, 한국어 탭 알약이 가운데 그대로인 폭 881 → 845 부터(`design.md` 결정 4 표). 스펙 `top-tabs` 겹침 요구의 F-HTO-00 숫자를 고쳤다.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/landscapeSearchIcon.test.js` LSI-U-01~02(사례 JSON `server/test/landscape-search-icon-cases.json`) · `topBarFit.test.js` HTO-U-01~07(오른쪽 묶음 측정값 ko 212 · en 243, 고치기 전 규칙은 ko_before 230 · en_before 282) · `appWindow` · `i18n-dictionary` | 25/25(2026-12-11). 출력 `e2e/results/lsi-unit.txt` |
| Playwright `e2e/tests/feature/header-search-icon.spec.js` F-LSI-01~05(자체 스택 — 회사 `search-icon-ui`, 로컬 Supabase) | **5/5 통과**. 출력 `e2e/results/lsi-e2e.txt` |
| 이웃: header-tabs F-HTO-00~07(넓은 화면 검색 단추를 `[data-test="topbar-search"]` 로 찾게 고침) · top-tabs F-NAV-01~04 · search-result-jump F-SRJ-00~07 · left-list-width F-LLT-01~08 · home-dock-width F-HW-01~06 | **34/34 통과**. 출력 `e2e/results/lsi-regress.txt`. F-HTO-00 측정 표 `e2e/results/hto-measure-after-search-icon.txt` — 760~1100 × 한 · 영 겹침 · 가로챔 0 |
| 스모크 `tests/smoke/screens.spec.js`(이 작업 트리의 자체 개발 스택 :9271 · :5671, 회사 `search-icon-dev`) | **15/15 통과**(S-11 넓은 화면의 `header.top button.home` 은 Home 하나). 출력 `e2e/results/lsi-smoke.txt` |
| `vite build` · `openspec validate --strict` · Mermaid 2/2 | 통과 |

시험 사진(직접 열어 확인함): `openspec/changes/landscape-search-icon/e2e/results/`

- `lsi-00-before-924-bar.png` — 고치기 전 코드(base `b6a0f396`)의 같은 화면 머리줄: 「메시지」 · 「검색」 글자 알약 · 프로필(데모 녹화의 고치기 전 장면에서 자름)
- `lsi-01-924-chat.png` · `lsi-01-924-bar.png` · `lsi-01-924-search-open.png` — 사용자 상황(펼친 휴대폰 가로 924×610): 「메시지」 · 돋보기 · 프로필 → 누르면 검색 창
- `lsi-02-<폭>-<ko|en>-bar.png`(9가지 폭 × 한 · 영) · `lsi-02-390-ko-chat.png` · `lsi-02-768-ko-chat.png` · `lsi-02-1280-ko-chat.png` — 폭마다 같은 단추, 표 `lsi-02-widths.txt`
- `lsi-03-1280-hover.png` · `lsi-03-1280-search-open.png` — PC 마우스
- `lsi-04-924-dark-chat.png` · `lsi-04-924-light-chat.png` · `lsi-04-924-*-button.png` · `lsi-04-contrast.txt` — 밤 13.64:1 · 밝은 3.49:1
- `lsi-05-390-project-bar.png` · `lsi-05-390-projects-bar.png` — 휴대폰에서 프로젝트를 연 동안 ≡ · 목록으로 돌아가면 돋보기

## 실제로 사용한 것

- 실제: 이 브랜치의 화면 · BFF, 로컬 Supabase(:54322), Playwright Chromium(터치 · 모바일 모방), 실제 서버 검색(`/api/search`).
- 대역: 모델 · 에이전트는 부르지 않는다(주소는 비어 있는 곳). 대화 · 프로젝트는 시험에서 DB 에 직접 넣었다. 사람 · 회사(윤가람 · 가나정밀)는 지어낸 것.

## 사람이 확인할 것

- 실제 접는 휴대폰(가로 · 세로)과 태블릿에서 돋보기 단추 모양 · 누름.
- 밝은 테마에서 밝은 하늘 배경 위 대비가 3.49:1 로 기준(3:1)은 넘지만 여유가 크지 않다 — Home 단추와 같은 바탕이라 이번에는 그대로 두었다.
- 「메시지」 단추도 아이콘으로 바꿀지(이번에는 PO 결정대로 그대로).

## 영상

- 데모: (업로드 대기 · 1:22) — 윤가람(가상)의 펼친 휴대폰 가로 화면(924×610 · 터치). 고치기 전 코드(origin/main `b6a0f396` 의 `src` 를 따로 빌드)는 「메시지」 · 「검색」 글자 알약 · 프로필, 고친 코드(`c7c52e99`)는 「메시지」와 프로필 사이 둥근 돋보기 → 누르면 검색 창(커서) → 「납품」 → 결과를 누르면 그 메시지로(찾기 띠). 휴대폰 세로 390 은 왼쪽 같은 돋보기, PC 1280 은 마우스(풀이 「검색」은 브라우저가 페이지 밖에 그려 녹화에 찍히지 않아 캡션으로 보임) · Esc, 밤 테마 924. 녹화 중 단추 상자 · 글자 · 풀이를 재어 기대와 다르면 그 판을 버리게 했다.
  - 대역: 모델 · 에이전트는 부르지 않음(이 화면에 필요 없음), 대화는 DB 에 직접 넣음, 검색은 실제 서버 검색. 손가락 표시 · 보라 테두리는 녹화용으로 덧그림. 데모 계정 `pro-rt-landscape-search-a@uengine.org` 와 회사 `landscape-search-demo` 의 행은 녹화 뒤 지움(남은 사용자 0 · auth 0).
  - 원본: `pgpt-pro/demo/product/landscape-search-icon-demo-ko/out/landscape-search-icon-demo-ko-ko.mp4`(나레이션 안치윤 · 자막) · 장면 사진 `e2e/results/landscape-search-icon-demo-ko-frame-01~06.webp`
- 구현 설명: (업로드 대기 · 3:10) — 문제(검토자 화면을 다시 그린 그림) · 원인(검색 단추 두 벌) · 구성(SearchButton 새로 만듦 · TopBar 고침 · topBarFit 숫자만) · 폭마다 바뀐 숫자 · 대비 · 새로 정한 것과 독립 검증에서 고친 것 · 실제 화면(고치기 전 · 고친 뒤 · 밤) · 폭별 머리줄 · 시험 · 맺음. 대역 없음(그림 · 시험 사진만). 원본: `pgpt-pro/demo/product/landscape-search-icon-explain-ko/out/landscape-search-icon-explain-ko-ko.mp4`(스크립트 `pgpt-pro/demo/explain/scripts/landscape-search-icon-ko.json`).
- 업로드 막힘(2026-12-11 21:15): 9555 Chrome 의 YouTube Studio 기본 신원이 장진영 채널로 바뀌어 있어 uEngine 채널 업로드 화면이 「이 페이지를 볼 권한이 없습니다」(두 번째 계정 자리는 로그인 안내). 다른 세션이 같이 쓰는 브라우저라 계정 전환 · 로그인은 하지 않았다. 9555 를 uEngine 채널로 되돌린 뒤 `cd pgpt-pro/demo/product && RECLOCK_LOCK=upload ~/.claude/tools/lite/reclock.sh run lsi -- python3 lib/upload.py landscape-search-icon-demo-ko`(설명은 `landscape-search-icon-explain-ko`)로 올리면 된다(일부 공개 · 구독자 알림 끔).
- 제작 파일 남김 · 2026-12-11 21:20 · 업로드 전이라 지우지 않음(올리고 링크를 확인한 뒤 영상 규칙 8 대로 지움)

## PR

- [#272](https://github.com/uengine-oss/process-gpt-lite/pull/272) (feat/landscape-search-icon)

## 검증
- 검증 · 2026-12-11 20:44 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-11 21:02 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-11 21:04 · 단계 A+B · 통과 (verify.md)

## 영상 요청

- 영상 · 2026-12-11 21:18 · 못 만듦 · 업로드 막힘 — 9555 Chrome 의 YouTube Studio 가 장진영 채널로 바뀌어 있어 uEngine 채널 권한 없음(계정 전환 · 로그인은 하지 않음). 데모 1:22 · 구현 설명 3:10 mp4 는 완성, 다시 올리기만 하면 됨

## 검수 요청

- 검수 요청 · 2026-12-11 21:18
