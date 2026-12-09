# 기록 — bpmn-touch-pan

태블릿 · 휴대폰에서 「프로세스」 탭의 BPMN 그림을 손가락으로 옆으로 끌어도 움직이지 않던 결함(「전체 화면」에서도 동일).

- PR: [#255](https://github.com/uengine-oss/process-gpt-lite/pull/255) (feat/bpmn-touch-pan, 초안 → 검수 요청)
- 요청: 2026-12-09 15:58 채팅(태블릿 녹화 25초). 자세한 내용은 `proposal.md`에 있다.
- 원인: BPMN 그림(`BpmnView.vue` — bpmn-js `NavigatedViewer`)은 마우스 끌기(diagram-js `MoveCanvas`)와 휠로만 캔버스를 이동한다. 이 버전(diagram-js 15.28)에는 터치 모듈이 없다. 손가락으로 끌면 마우스 이벤트가 발생하지 않아 bpmn-js가 끌기를 인식하지 못했다. 위아래로 끌면 브라우저가 페이지를 스크롤했고, 옆으로는 스크롤할 대상이 없어 아무 반응도 없었다. 「전체 화면」도 같은 그림을 키울 뿐이었다.
- 고침: `src/lib/bpmnTouch.js`(새 파일)가 손가락별 누르기 · 끌기와 허용 방향, 두 손가락의 배율 · 중심을 결정한다. `BpmnView`는 손가락 pointer 이벤트만 전달하고 반환된 동작을 `canvas.scroll` · `canvas.zoom`으로 수행한다. 보통 보기는 `touch-action: pan-y pinch-zoom` — 옆으로 끌면 그림이, 위아래로 끌면 페이지가 움직인다. 「전체 화면」(`OntoBpmnTab`이 `full`을 전달)과 「크게 보기」는 `touch-action: none` — 모든 방향 이동 + 두 손가락 확대 · 축소다. 끈 뒤의 click은 무시하고, 터치 화면의 잘림 안내는 「손가락으로 끌어 나머지를 봐요」로 바꿨다. 마우스 동작은 그대로다.

## 고치기 전 재현(Chromium 터치 흉내)

이 change의 Playwright 시험을 고치기 전 코드(origin/main `af18f11c`의 작업 트리 사본)에서 그대로 실행했다.

| 시험 | 손가락 | 고치기 전 결과(viewbox x · y · 배율) |
|---|---|---|
| F-BTP-01 태블릿 1000×700 | 그림 위에서 왼쪽으로 320px | 실패 — −54 · −67 · 0.82 그대로(「옆으로 끈 만큼 그림이 움직임」 Received 0) |
| F-BTP-03 휴대폰 390×844 | 왼쪽으로 160px | 실패 — −30 · −512 · 0.177 그대로 |
| F-BTP-04 태블릿 1000 「전체 화면」 | 왼쪽 240 · 위 120px | 실패 — −54 · −210 · 0.82 그대로 |

출력 원문은 `openspec/specs/process-map-formal/e2e/results/btp-e2e-before.txt`, 화면은 `btp-00-before-1000.png`에 있다. 데모 녹화(아래 「영상」)에서도 고치기 전 빌드의 같은 결과를 검증했다(보통 보기 −54 · −109, 전체 화면 −54 · −223 그대로).

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/bpmn-touch.test.js` BTP-U-01~08 + `i18n-dictionary` | 11/11(2026-12-09). 출력: `btp-unit.txt` |
| Playwright `e2e/tests/feature/bpmn-touch.spec.js` F-BTP-01~09(자체 스택 — 회사 `btp-e2e`, 로컬 Supabase, Chromium 터치 흉내) | **9/9 통과(45초)**. 출력: `btp-e2e-after.txt`. 첫 실행에서 시험 코드의 오류 세 가지를 고쳤다: F-BTP-02의 1000×640은 화면이 스크롤될 만큼 길지 않아 1000×580으로 변경(스크롤 여유를 먼저 검증), F-BTP-05의 단계 이름은 패널 본문이 아닌 오른쪽 패널 제목에서 읽도록 수정, F-BTP-07의 마우스 위아래 방향 부호 수정. 부하가 큰 맥에서 Vite 첫 화면 로딩이 30초를 넘긴 적이 있어 `goto` 대기 시간을 늘렸다. |
| 이웃 `e2e/tests/feature/process-formal.spec.js` F-PO-24~38 | **20/20**(2.4분). F-PO-37(휴대폰 가로)의 전체 화면 단계에서는 그림 영역 가운데를 밀어 레인 목록을 내렸는데, 이제 전체 화면에서는 그림이 손가락 끌기를 처리하므로 스펙 문장(「그림 아래 레인 목록을 밀어」)대로 레인 목록을 밀도록 바꿨다. F-PO-32는 이 작업 트리에 `desktop/node_modules`가 없어 처음에는 `js-yaml`을 찾지 못했다(다른 작업 트리처럼 링크한 뒤 통과). 출력: `btp-neighbours.txt` |
| 이웃 `e2e/tests/feature/bpmn-arrowheads.spec.js` F-BA-01~04 | 4/4 |
| `npx vite build` | 통과(500kB를 넘는 청크에 대한 기존 경고만) |
| `openspec validate bpmn-touch-pan --strict` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |

시험 사진(직접 열어 확인함): `openspec/specs/process-map-formal/e2e/results/`

- `btp-00-before-1000.png` — 고치기 전 태블릿 1000
- `btp-01-1000-start.png` · `btp-01-1000-dragged.png` — 「손가락으로 끌어 나머지를 봐요」 · 옆으로 끌어 「고객 통보」까지
- `btp-02-1000-scrolled.png` — 1000×580, 위아래로 끌면 화면이 스크롤됨
- `btp-03-390-dragged.png` · `btp-06-390-full-pinched.png` — 휴대폰 390 · 휴대폰 전체 화면 확대
- `btp-04-1000-full-pinched.png` · `btp-04-1000-full-fit.png` — 전체 화면 두 손가락 확대 · 「맞춤」
- `btp-05-1000-step-tap.png` · `btp-05-1000-full-step-tap.png` — 누르기는 그대로(단계 패널)
- `btp-07-1280-mouse.png` — 마우스 1280(안내 「끌거나 스크롤해서 나머지를 봐요」)
- `btp-08-1000-dark-dragged.png` — 밤 테마
- `btp-09-1000-map-tab.png` — 「지도」 탭 확인

## 「지도」 탭 확인(브리프 4)

「지도」 탭의 그림(`MapGraph.vue`)은 그림 영역이 브라우저 스크롤 상자(`overflow: auto` · `touch-action: pan-x pan-y`)여서 손가락으로 옆으로 밀면 이미 움직인다. F-BTP-09(태블릿 1000): 지도 폭 1372px · 영역 952px, 260px를 밀자 `scrollLeft` 0 → 245(`btp-09-map-tab-check.txt`). 따로 고칠 것은 없다.

## 겹침

열린 PR(#250 · #248 · #140 · #131 · #82 · #6, 그리고 병합된 #249)은 `BpmnView` · `OntoBpmnTab`을 변경하지 않는다. 카탈로그는 §153(#249, 병합됨) · §154(#248) · §155(#250) 다음인 §156이다. `graph-engineering-demo`는 카탈로그 번호 없이 병합됐다. 브랜치에 origin/main을 병합했다(`e2e/README.md` 끝부분 충돌 — 두 절을 모두 유지, 시험 수 표는 `--list`로 다시 집계: feature 1083 · 합계 1190).

## 실제로 사용한 것

- 실제: 이 브랜치의 화면 · BFF, 로컬 Supabase(:54322), bpmn-js, Playwright Chromium(터치 · 모바일 흉내 — CDP `Input.dispatchTouchEvent`).
- 대역: 회사 그래프(BFF 안의 `server/test/fixtures/graphBoot.mjs`) · 모델(Classic 옮기기의 이름 짓기에 빈 응답). 사람 · 회사(윤가람 · 정하윤, 가나정밀)는 가상의 정보다.

## 사람이 확인할 것

- 실제 태블릿 · 휴대폰(안드로이드 크롬 · iOS 사파리)에서 옆으로 끌 때의 조작감, 위아래로 내리다 그림에 걸리지 않는지
- 전체 화면에서 두 손가락 확대 · 축소의 속도와 중심이 자연스러운지
- 보통 보기에서 위아래 끌기를 페이지가 처리하게 한 판단(위임 판단, `design.md` 결정 2)

## 범위 밖에서 발견한 것

- 같은 그림 컴포넌트(`BpmnView`)를 쓰는 진행 중 건의 상단 · 프로세스 카드 · 마이닝 미리 보기 · 지도의 건 흐름도도 이번 수정으로 옆으로 끌 수 있다(`design.md` 결정 6). 시험은 BPMN 탭에서만 했다.
- 휴대폰 가로 전체 화면에서는 그림이 화면의 62%를 차지하므로, 탭을 내리려면 그림 아래 레인 목록을 밀어야 한다(F-PO-37 — 915×412 · 844×390 · 주소 창이 보이는 915×340 모두 통과). 그 영역이 좁은 창에서도 조작하기 편한지는 사람이 확인한다.

## 영상

- 데모: https://youtu.be/m9jF-2MQsVQ (일부 공개, 1:10) — 윤가람(가상)의 가로 태블릿(1280×720, 손가락). 고치기 전 빌드(origin/main `af18f11c`)에서는 가나정밀 「설계 변경 요청 처리」(레인 2 · 단계 9)의 오른쪽이 잘려 있고, 손가락으로 옆으로 끌어도 · 「전체 화면」에서 끌어도 그림이 그대로다. 고친 빌드(이 브랜치)에서는 안내가 「손가락으로 끌어 나머지를 봐요」로 바뀌고, 옆으로 끌어 「고객 통보」까지 볼 수 있으며, 「설계 리뷰」를 누르면 단계 패널이 열린다. 「전체 화면」에서 위아래 · 옆으로 끌고, 두 손가락을 벌려 확대(0.82 → 2.58배) · 오므려 축소한 뒤 「맞춤」으로 흐름 전체를 본다. 두 빌드를 `vite build` + `vite preview`로 같은 자체 BFF(:9171)에 연결했고, 녹화 중에 viewbox를 측정해(고치기 전 −54 · −109 그대로, 고친 뒤 x −54 → 458) 기대와 다르면 해당 녹화를 버리도록 했다.
  - 대역: 손가락은 Chromium 터치 흉내(CDP `Input.dispatchTouchEvent`)이고, 주황 점은 녹화용으로 덧그린 손가락 표시다. 녹화에서는 브라우저 자체의 전체 화면을 껐다(헤드리스 Chromium이 화면을 800×600으로 바꿔 영상 한쪽에 작게 찍혔다). 그래서 앱의 「전체 화면」이 창을 채우는 방식으로 촬영했다. 회사 그래프 · 모델은 시험용 대역이다. 내레이션 · 영상 설명에 이를 밝혔다. 데모 계정 `pro-rt-bpmn-touch-a@uengine.org` · `-b@uengine.org`와 회사 `bpmn-touch-demo`의 행은 녹화 뒤 삭제했다(auth.users 잔여 행 0).
  - 장면 사진: `openspec/specs/process-map-formal/e2e/results/bpmn-touch-demo-ko-frame-01~05.webp`
- 구현 설명: https://youtu.be/tAeGjXrGriQ (일부 공개, 2:41) — 문제(녹화 상황을 다시 그린 슬라이드) · 원인(bpmn-js는 마우스로만 이동) · 고치기 전 재현 표 · 구성(변경한 파일) · 판단 순서 · 보통 보기 / 전체 화면 규칙 표 · 새로 정한 사항 표 · 고친 뒤 실제 화면(F-BTP 사진) · 시험 결과와 시험하지 않은 항목 · 맺음. 대역 없음(그림 · 시험 사진만).
- 제작 파일 삭제 · 2026-12-09 18:55 · 지운 곳 12곳 · 약 460MB — `pgpt-pro/demo/product/bpmn-touch-demo-ko/` · `bpmn-touch-explain-ko/`, `pgpt-pro/demo/explain/`의 `diagrams/bpmn-touch-ko-*.html` · `extra/bpmn-touch-ko-*.png` · `narration/bpmn-touch-ko/` · `preview/bpmn-touch-ko/` · `out/00-bpmn-touch-ko.*` · `scripts/bpmn-touch-ko.json`(약 80MB), scratchpad의 녹화용 빌드 두 벌 · 시험용 빌드 · 고치기 전 작업 트리 사본(`git worktree remove`, 약 380MB). 업로드 뒤 두 링크 모두 oEmbed 200을 확인했다.

## PR

- 초안 PR [#255](https://github.com/uengine-oss/process-gpt-lite/pull/255) — 영상 · 기록을 push한 뒤 검수 요청

## 검수 요청

- 검수 요청 · 2026-12-09 18:55
