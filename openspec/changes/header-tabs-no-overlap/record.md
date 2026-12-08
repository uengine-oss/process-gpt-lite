# 기록 — header-tabs-no-overlap

세로(768) · 가로(800) 태블릿에서 머리줄의 「프로세스」 탭이 「메시지」 단추 밑으로 들어가, 누르면 메신저가 열리던 결함.

- PR: (초안 — 아래 「PR」)
- 요청: 2026-12-09 08:07 채팅. 오케스트레이터가 change를 만들지 묻자 사용자가 「모두 승인합니다.」라고 답했다. 자세한 내용은 `proposal.md`에 있다.
- 원인: 탭 알약(`TopBar.vue` `.seg`)은 채팅 칸 가운데(`--chat-center`)에 절대 위치로 놓이고, 양옆 단추의 자리를 몰랐다. 오른쪽 묶음(메시지 · 검색 · 프로필)이 오른쪽 끝에 붙으면서, 창이 좁으면 마지막 탭이 「메시지」 단추 밑으로 들어갔다. 「메시지」는 DOM에서 알약보다 뒤에 있어 위에 그려지므로, 겹친 곳의 누름을 가져갔다.
- 고침: `src/topBarFit.js`(새 파일)가 단추 사이 공간(양쪽 8px 띄움)을 정하고, 가운데 → 비킴 → 스크롤의 세 단계로 알약을 놓는다. `TopBar.vue`는 크기를 재고(`ResizeObserver`), CSS `clamp()`로 채팅 칸 가운데를 공간 안으로 묶는다. 접힌 목록 단추 「≡ 프로젝트」(`MainView`)도 왼쪽 단추로 센다. 설치한 앱의 줄 내림 판단(`appWindow.js` `rowOf`)은 스크롤되는 알약을 전체 폭으로 잰다. 오른쪽 단추를 아이콘만 남기는 방법은 측정해 보고 고르지 않았다(`design.md` 결정 2).

## 측정(고치기 전 코드 `a8b9f232`, 자체 스택, `/chat`, 터치)

전체 표: `openspec/specs/top-tabs/e2e/results/hto-measure-before.txt`(`.json`). 고친 뒤: `hto-measure-after.txt`.

| 폭 | 한국어: 「메시지」 밑에 든 것 · 누르면 메신저 | 영어 | 고친 뒤(한 · 영) |
|---|---|---|---|
| 768(세로) | 「프로세스」 46px — 가운데 · 오른쪽 | 「Folders」 27 · 「Processes」 100px — 왼쪽 · 가운데 | 비킴 · 스크롤(「Processes」 52px 보임) |
| 800(가로) | 「프로세스」 30px — 오른쪽 | 「Processes」 111px(전부) | 비킴(40px 왼쪽으로) · 스크롤 |
| 820~860 | 20 · 10 · 알약 끝 2px | 111~92px — 가운데 | 비킴 · 820 스크롤, 840부터 비킴 |
| 880~1040 | 없음 | 82~2px | 가운데 · 비킴 |
| 1060~1100 | 없음 | 없음 | 가운데 · 1060 비킴(2px), 1080부터 가운데 |

사진(직접 열어 보았다): 고치기 전 `hto-00-before-800.png`(「프로세…」가 「메시지」 밑에서 잘림) · `hto-00-before-768.png` · `hto-00-before-768-en.png`.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/topBarFit.test.js` HTO-U-01~07 + `appWindow` · `leftListPlace` · `homeDockPlace` · `docLayout` | 40/40(2026-12-09). HTO-U-01은 고치기 전 규칙이 측정과 같은 폭(한국어 761~864 · 영어 761~1046)에서 겹치는지, HTO-U-02는 761~2400의 모든 폭 × 한 · 영에서 겹치지 않는지(영어만 761~828 스크롤)를 계산한다. 출력: `hto-unit.txt` |
| Playwright `e2e/tests/feature/header-tabs.spec.js` F-HTO-00~07(자체 스택 — 회사 `header-tabs-ui`, 로컬 Supabase) | **8/8 통과(1.4분)**. 출력: `hto-e2e-after.txt` |
| 고치기 전 코드(이 작업 트리를 고치기 전 상태로 둔 채, 같은 시험) | 8건 가운데 6건 실패: F-HTO-00(23개 폭 — 예: `768 ko: 알약이 msg 과 48px 겹침 · 프로세스 이 msg 밑에 46px · 프로세스 가운데을 누르면 msg`), F-HTO-01(`프로세스 가운데을 누르면 msg`), F-HTO-02(`프로세스 이 msg 밑에 30px · 프로세스 오른쪽을 누르면 msg`), F-HTO-04(`768 en: 알약이 msg 과 127px 겹침 · … Processes 가운데을 누르면 msg`), F-HTO-05(`1000 en + 문서: Processes 이 msg 밑에 22px`), F-HTO-07(800 밤 — F-HTO-02와 같음). F-HTO-03(900 · 1000 한국어)과 F-HTO-06(1280 · 390 회귀)은 고치기 전에도 통과한다. 출력: `hto-e2e-before.txt` |
| 이웃 시험(2026-12-09) | 각자 자체 스택: left-list-width F-LLT-01~08(되돌린 F-LLT-03 포함) · top-tabs F-NAV-01~04 · home-dock-width F-HW-01~06 · project-thread-delete F-PD-01~06 · office-close-always-visible F-OC-01~09 · compact-composer F-CC-01~04 · 06~11 · stack-plan-share-menu F-SPL-01~03 · 05~07. 개발용과 같은 자체 스택(회사 `header-tabs-dev`, 공용 :5180 · :8787 아님): app-window F-AW-01~10 · doc-layout F-DL-01~06 · home-dismiss F-HD-01~03 · chat-thread-list F-CT-01~10 · 스모크 `screens.spec.js` 15. **96 통과.** 실패 4건은 모두 이 변경 전부터 같은 지점이다: F-CC-05(`Expected <= 728.5 · Received 730.9375`), F-SPL-04 · F-SPL-08(aria-label 끝의 「 · 사람」), F-CT-11(`Expected > 0 · Received 0` — 시험 스택의 가짜 에이전트). F-CT-12 · 13은 직렬 묶음에서 F-CT-11 뒤라 실행되지 않았다. 출력: `hto-regress.txt` |
| `npx vite build` | 통과(500kB를 넘는 조각에 대한 기존 경고만) |
| `openspec validate header-tabs-no-overlap --strict` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |

시험 사진(직접 열어 확인함): `openspec/specs/top-tabs/e2e/results/`

- `hto-01-768-chat.png` · `hto-01-768-process.png` — 세로 768: 알약이 비켜 다섯 탭이 모두 보임 → 「프로세스」 화면
- `hto-02-800-chat.png` · `hto-02-800-process.png` — 가로 800(사용자 상황)
- `hto-03-900-chat.png` · `hto-03-1000-chat.png` — 가로 900 · 1000
- `hto-04-768-en-chat.png` · `hto-04-800-en-chat.png` · `hto-04-800-en-chat-again.png` — 영어: 알약이 가로 스크롤, 「Processes」가 살짝 잘려 보임
- `hto-05-1000-doc-ko.png` · `hto-05-1000-doc-en.png` — 문서를 옆에 연 가로 1000: 「≡ 프로젝트」 · 알약 · 오른쪽 단추
- `hto-06-1280-chat.png` · `hto-06-390-chat.png` — 회귀(PC 가운데 · 휴대폰 알약 그대로)
- `hto-07-800-dark-process.png` — 밤 테마

## 무엇이 실제였나

- 실제: 이 가지의 화면 · BFF, 로컬 Supabase(:54322), Playwright Chromium(터치 · 모바일 흉내).
- 대역: 모델 · 에이전트 · 오피스 호스트는 부르지 않는다(주소는 비어 있는 곳). 문서 창은 편집기 없이 옆 자리만 차지한다. 프로젝트 · 대화는 시험이 DB에 직접 넣었다. 사람 · 회사(윤가람 · 가나정밀)는 지어낸 것이다.

## 사람이 확인할 것

- 실제 세로 · 가로 태블릿에서 「프로세스」를 누르면 프로세스 화면이 열리는지.
- 영어 768 · 800에서 「Processes」가 잘려 보이는 가로 스크롤이 괜찮은지, 그 폭에서만 「Messages」 · 「Search」를 아이콘으로 바꿀지(`design.md` 결정 2의 B안).
- 한국어 768~880에서 탭 알약이 화면 가운데에서 왼쪽으로 비켜 있는 모양이 괜찮은지.

## 범위 밖에서 찾은 것

- 문서를 옆에 연 가로 1000에서 탭 알약은 페이지 가운데에 놓여 문서 창 머리 위에 걸친다(고치기 전과 같음, `hto-05-1000-doc-*.png`). 단추와는 겹치지 않는다.
- F-CC-05 · F-SPL-04 · F-SPL-08 · F-CT-11은 이 변경 전부터 실패한다(위 「이웃 시험」).

## 영상

(녹화 · 업로드 뒤 채운다)

## PR

(초안을 연 뒤 채운다)
