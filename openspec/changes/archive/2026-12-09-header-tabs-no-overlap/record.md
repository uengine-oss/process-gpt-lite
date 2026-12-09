# 기록 — header-tabs-no-overlap

세로(768) · 가로(800) 태블릿에서 머리줄의 「프로세스」 탭이 「메시지」 단추 아래로 들어가, 탭을 누르면 메신저가 열리던 결함.

- PR: [#245](https://github.com/uengine-oss/process-gpt-lite/pull/245) (feat/header-tabs-no-overlap)
- 요청: 2026-12-09 08:07 채팅. 오케스트레이터가 change를 만들지 묻자 사용자가 「모두 승인합니다.」라고 답했다. 자세한 내용은 `proposal.md`에 있다.
- 원인: 탭 알약(`TopBar.vue` `.seg`)은 채팅 영역 가운데(`--chat-center`)에 절대 위치로 배치되어 양옆 단추가 차지하는 공간을 고려하지 않았다. 오른쪽 단추 묶음(메시지 · 검색 · 프로필)이 오른쪽 끝에 붙어 있어, 창이 좁으면 마지막 탭이 「메시지」 단추 아래로 들어갔다. 「메시지」는 DOM에서 알약보다 뒤에 있어 알약 위에 그려지므로, 겹친 부분을 누르면 「메시지」가 클릭되었다.
- 고침: `src/topBarFit.js`(새 파일)가 단추 사이 공간(양쪽 8px 간격)을 정하고, 가운데 배치 → 옆으로 이동 → 스크롤의 세 단계로 알약을 배치한다. `TopBar.vue`는 크기를 측정하고(`ResizeObserver`), CSS `clamp()`로 채팅 영역의 중심 위치를 단추 사이 공간 안으로 제한한다. 접힌 목록 단추 「≡ 프로젝트」(`MainView`)도 왼쪽 단추에 포함한다. 설치한 앱의 줄바꿈 판단(`appWindow.js` `rowOf`)에는 스크롤되는 알약의 전체 폭을 사용한다. 오른쪽 단추에 아이콘만 남기는 방법은 측정 후 선택하지 않았다(`design.md` 결정 2).

## 측정(수정 전 코드 `a8b9f232`, 자체 스택, `/chat`, 터치)

전체 표: `openspec/specs/top-tabs/e2e/results/hto-measure-before.txt`(`.json`). 수정 후: `hto-measure-after.txt`.

| 폭 | 한국어: 「메시지」 아래에 가려진 부분 · 누르면 메신저가 열리는 위치 | 영어 | 수정 후(한 · 영) |
|---|---|---|---|
| 768(세로) | 「프로세스」 46px — 가운데 · 오른쪽 | 「Folders」 27 · 「Processes」 100px — 왼쪽 · 가운데 | 옆으로 이동 · 스크롤(「Processes」 52px 보임) |
| 800(가로) | 「프로세스」 30px — 오른쪽 | 「Processes」 111px(전부) | 옆으로 이동(40px 왼쪽으로) · 스크롤 |
| 820~860 | 20 · 10 · 알약 끝 2px | 111~92px — 가운데 | 옆으로 이동 · 820 스크롤, 840부터 옆으로 이동 |
| 880~1040 | 없음 | 82~2px | 가운데 배치 · 옆으로 이동 |
| 1060~1100 | 없음 | 없음 | 가운데 배치 · 1060 옆으로 이동(2px), 1080부터 가운데 배치 |

사진(직접 열어 확인함): 수정 전 `hto-00-before-800.png`(「프로세…」가 「메시지」 아래에서 잘림) · `hto-00-before-768.png` · `hto-00-before-768-en.png`.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/topBarFit.test.js` HTO-U-01~07 + `appWindow` · `leftListPlace` · `homeDockPlace` · `docLayout` | 40/40(2026-12-09). HTO-U-01은 수정 전 규칙이 측정 결과와 같은 폭(한국어 761~864 · 영어 761~1046)에서 겹침을 만드는지 계산한다. HTO-U-02는 761~2400의 모든 폭 × 한 · 영에서 겹치지 않는지(영어만 761~828 스크롤)를 계산한다. 출력: `hto-unit.txt` |
| Playwright `e2e/tests/feature/header-tabs.spec.js` F-HTO-00~07(자체 스택 — 회사 `header-tabs-ui`, 로컬 Supabase) | **8/8 통과(1.4분)**. 출력: `hto-e2e-after.txt` |
| 수정 전 코드(이 작업 트리를 수정 전 상태로 둔 채 같은 시험 실행) | 8건 중 6건 실패: F-HTO-00(23개 폭 — 예: `768 ko: 알약이 msg 과 48px 겹침 · 프로세스 이 msg 밑에 46px · 프로세스 가운데을 누르면 msg`), F-HTO-01(`프로세스 가운데을 누르면 msg`), F-HTO-02(`프로세스 이 msg 밑에 30px · 프로세스 오른쪽을 누르면 msg`), F-HTO-04(`768 en: 알약이 msg 과 127px 겹침 · … Processes 가운데을 누르면 msg`), F-HTO-05(`1000 en + 문서: Processes 이 msg 밑에 22px`), F-HTO-07(800 밤 테마 — F-HTO-02와 같음). F-HTO-03(900 · 1000 한국어)과 F-HTO-06(1280 · 390 회귀)은 수정 전에도 통과한다. 출력: `hto-e2e-before.txt` |
| 관련 시험(2026-12-09) | 각각의 자체 스택: left-list-width F-LLT-01~08(되돌린 F-LLT-03 포함) · top-tabs F-NAV-01~04 · home-dock-width F-HW-01~06 · project-thread-delete F-PD-01~06 · office-close-always-visible F-OC-01~09 · compact-composer F-CC-01~04 · 06~11 · stack-plan-share-menu F-SPL-01~03 · 05~07. 개발용과 같은 자체 스택(회사 `header-tabs-dev`, 공용 :5180 · :8787 아님): app-window F-AW-01~10 · doc-layout F-DL-01~06 · home-dismiss F-HD-01~03 · chat-thread-list F-CT-01~10 · 스모크 `screens.spec.js` 15. **96 통과.** 실패 4건은 모두 이 변경 전부터 같은 지점에서 발생했다: F-CC-05(`Expected <= 728.5 · Received 730.9375`), F-SPL-04 · F-SPL-08(aria-label 끝의 「 · 사람」), F-CT-11(`Expected > 0 · Received 0` — 시험 스택의 가짜 에이전트). F-CT-12 · 13은 순차 실행 묶음에서 F-CT-11 뒤에 있어 실행되지 않았다. 출력: `hto-regress.txt` |
| `npx vite build` | 통과(500kB를 넘는 조각에 대한 기존 경고만 있음) |
| `openspec validate header-tabs-no-overlap --strict` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |

시험 사진(직접 열어 확인함): `openspec/specs/top-tabs/e2e/results/`

- `hto-01-768-chat.png` · `hto-01-768-process.png` — 세로 768: 알약이 옆으로 이동해 다섯 탭이 모두 보임 → 「프로세스」 화면
- `hto-02-800-chat.png` · `hto-02-800-process.png` — 가로 800(사용자 상황)
- `hto-03-900-chat.png` · `hto-03-1000-chat.png` — 가로 900 · 1000
- `hto-04-768-en-chat.png` · `hto-04-800-en-chat.png` · `hto-04-800-en-chat-again.png` — 영어: 알약을 가로로 스크롤할 수 있으며, 「Processes」가 조금 잘려 보임
- `hto-05-1000-doc-ko.png` · `hto-05-1000-doc-en.png` — 문서를 옆에 연 가로 1000: 「≡ 프로젝트」 · 알약 · 오른쪽 단추
- `hto-06-1280-chat.png` · `hto-06-390-chat.png` — 회귀(PC 가운데 배치 · 휴대폰 알약 유지)
- `hto-07-800-dark-process.png` — 밤 테마

## 실제로 사용한 것

- 실제: 이 브랜치의 화면 · BFF, 로컬 Supabase(:54322), Playwright Chromium(터치 · 모바일 모방).
- 대역: 모델 · 에이전트 · 오피스 호스트는 호출하지 않는다(주소는 비어 있는 곳을 가리킴). 문서 창은 편집기 없이 옆 공간만 차지한다. 프로젝트 · 대화는 시험에서 DB에 직접 넣었다. 사람 · 회사(윤가람 · 가나정밀)는 가상의 정보다.

## 사람이 확인할 것

- 실제 세로 · 가로 태블릿에서 「프로세스」를 누르면 프로세스 화면이 열리는지.
- 영어 768 · 800에서 「Processes」가 잘려 보이는 가로 스크롤이 괜찮은지, 해당 폭에서만 「Messages」 · 「Search」를 아이콘으로 바꿀지(`design.md` 결정 2의 B안).
- 한국어 768~880에서 탭 알약이 화면 가운데에서 왼쪽으로 이동한 모양이 괜찮은지.

## 범위 밖에서 발견한 것

- 문서를 옆에 연 가로 1000에서 탭 알약은 페이지 가운데에 배치되어 문서 창 상단에 걸친다(수정 전과 같음, `hto-05-1000-doc-*.png`). 단추와는 겹치지 않는다.
- F-CC-05 · F-SPL-04 · F-SPL-08 · F-CT-11은 이 변경 전부터 실패한다(위 「이웃 시험」).

## 영상

- 데모: https://youtu.be/qEYD50tEecM (일부 공개, 1:13) — 윤가람(가상)의 태블릿. 고치기 전 코드로 띄운 화면에서 가로 800 「프로세스」 탭의 가려진 끝을 누르면 팀 메신저가 열리고, 폭 768(세로 태블릿의 폭)에서는 탭 가운데쯤을 눌러도 메신저가 열린다. 고친 코드에서는 탭 알약이 왼쪽으로 옮겨져 다섯 탭이 모두 보이고, 「프로세스」 가운데를 누르면 프로세스 화면이, 「메시지」를 누르면 메신저가 열린다(800 · 768). 영어 화면 800에서는 알약이 가로로 스크롤되어 「Processes」가 살짝 잘려 보이고, 보이는 부분을 누르면 열리면서 가운데로 온다. 이 작업 트리 코드(커밋 `59c8db82`)를 vite build로 빌드해 자체 BFF(:9031)와 함께 띄웠고, 고치기 전 화면은 origin/main `a8b9f232`의 `src`를 풀어 따로 빌드해 같은 BFF에 붙였다. 녹화 중에 상자를 재어(고치기 전 「프로세스」 492~584 · 「메시지」 554~, 고친 뒤 알약 끝 546 · 「메시지」 554, 영어 「Processes」 84px 보임) 기대와 다르면 그 판을 버리게 했다.
  - 대역: 없음. 이 화면에는 모델 · 에이전트가 필요 없어 부르지 않았다. 폭 768 장면은 머리줄이 폭만 보므로 768×432(16:9)로 녹화했고, 나레이션 · 영상 설명에 「세로 태블릿과 같은 폭」이라고 밝혔다. 손가락 표시는 녹화용으로 덧그렸다. 데모 계정 `pro-rt-header-tabs-a@uengine.org`와 회사 `header-tabs-demo`의 행은 녹화 뒤 지웠다(남은 사용자 0 · auth 0).
  - 장면 사진: `openspec/specs/top-tabs/e2e/results/header-tabs-demo-ko-frame-01~06.webp`
- 구현 설명: https://youtu.be/t45W4gFvTWk (일부 공개, 2:51) — 문제(측정한 상자로 다시 그린 머리줄 그림) · 고치기 전 실제 화면 · 원인 · 폭별 측정 표(760~1100 × 한 · 영, 고치기 전 · 고친 뒤) · 구성(바뀐 파일) · 판단 순서(가운데 → 옮김 → 스크롤) · 새로 정한 것 표 · 고친 뒤 실제 화면(F-HTO 사진) · 시험 결과 · 아직 확인하지 않은 것. 대역 없음(그림 · 시험 사진만).
- 제작 파일은 업로드와 링크 확인(oEmbed 2/2) 뒤 지웠다(영상 규칙 8): `pgpt-pro/demo/product/header-tabs-demo-ko/` · `header-tabs-explain-ko/`, `pgpt-pro/demo/explain/` 의 `diagrams/header-tabs-ko-*.html` · `extra/header-tabs-ko-*.png` · `narration/header-tabs-ko/` · `preview/header-tabs-ko/` · `out/00-header-tabs-ko.*` · `scripts/header-tabs-ko.json` — 약 90MB, 녹화용 빌드 · 고치기 전 사본(scratchpad) 약 36MB.

## PR

- 초안 PR [#245](https://github.com/uengine-oss/process-gpt-lite/pull/245) — 영상 · 기록을 push 한 뒤 검수 요청

## 검수 요청

- 검수 요청 · 2026-12-09 09:09
