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

## 검증
- 검증 · 2026-12-11 20:44 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-11 21:02 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-11 21:04 · 단계 A+B · 통과 (verify.md)
