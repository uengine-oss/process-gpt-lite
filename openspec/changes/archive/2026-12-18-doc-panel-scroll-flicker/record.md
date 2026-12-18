# 기록 — doc-panel-scroll-flicker

## 녹화 읽기 (2026-12-18 23:31, 31초, 데스크톱 앱)

- 받아쓴 말: 「엄청 껌뻑거리는 현상이 있는데 지금처럼」 · 「엄청 껌뻑거리는 현상이 있습니다 이렇게」 · 「와우 거의 쓸 수가 없어요」.
- 60 fps 로 뜯어 영역마다 밝기를 쟀다(원본 3456×2234 · 240 fps — 화면은 120 Hz). 스크롤한 15초부터 끝까지 992장 가운데 473장(48 %), 1초에 10~47장에서 문서 패널과 위 막대의 「프로젝트」 알약이 같은 프레임에 사라졌다. 스크롤하기 전 14초(840장)에는 2장이었다.
- 사라진 프레임에서 남은 것: 배경 사진 · 가림막, 대화 글, 입력창, 아바타, 사진 출처. 사라진 것: 문서 패널 전체, 패널 뒤 옅은 막(`.veil.side`), 위 막대의 유리 단추 — 모두 `backdrop-filter` 층(아바타는 유리가 아니라 남음).
- 사용자의 실제 문서는 쓰지 않았다. 재현 · 시험 · 영상은 지어낸 17쪽 문서 `e2e/fixtures/long-tables-doc.docx`(`long-tables-doc.py` — 가나정밀 · 윤가람 · 정하윤, 표 16개, 맥에 없는 Calibri · Consolas · Cambria — 편집기가 대체 글꼴 알림을 띄움)로 했다.

## 원인 계측

| 후보 | 잰 것 | 결과 |
|---|---|---|
| 패널 · iframe 다시 붙음 · 다시 불러옴 | 매 프레임 패널 · iframe · iframe 창 동일성, 패널 표시 · 보임 · 불투명도 | 바꾸기 전에도 웹 7,808 · 데스크톱 프레임 내내 같은 것, 숨은 프레임 0 → 아님 |
| 쪽 튐 | 매 프레임 상태 줄 쪽 번호 · 스크롤 위치 | 1 → 17 → 3 한 쪽씩, 둘 이상 뜀 0 · 거꾸로 0 → 아님 |
| 글꼴 대체 레이아웃 반복 | 대체 글꼴 문서로 위 두 가지 | 아님 |
| 이음오피스 편집기 안쪽 | 녹화에서 사라진 범위 | 편집기 밖(위 막대)도 사라짐 → 아님(이음오피스 저장소 일 없음) |
| 합성(흐림 층) | 녹화 영역 밝기, 앱이 그려 낸 프레임(데스크톱 `beginFrameSubscription` · 웹 CDP 화면 캡처), 흐림 층 · 하늘 그리기 수 | 사라진 것은 모두 흐림 층. 앱 안 프레임에는 빠진 패널 0(전 · 후) → macOS 화면 단계. 조건 둘: 문서를 감싼 `.sheet.glass` 928×906 `blur(50px)`, 사진 아래 하늘이 매 프레임 그림 |

- 같은 증상의 보고: pingdotgg/t3code #25552 · #29325 · #30759 · #40809, Chromium issue 524030512(Electron 44 · 45, macOS 120 Hz 이상, 스크롤 중 backdrop-filter 층만 한 프레임씩 빠짐, 큰 흐림을 없애면 멈추거나 크게 줆, `--disable-features=VSyncAlignedPresentationForScrolling` 으로도 멈추지만 부하가 클 때 목록이 잠깐 비는 보고).
- 이 맥은 사용자의 16인치 MacBook Pro(내장 120 Hz) — 데스크톱 시험의 requestAnimationFrame 이 120 fps 로 돌았다.
- 설치판: 설치된 앱은 0.2.13(Electron 45.3.2 — 작업 트리 `desktop/` 와 같은 Electron). 설치판과 시험 프로세스(VS Code 아래) 모두 화면 기록 권한이 없어(`getMediaAccessStatus('screen') = denied`, `screencapture` 거부) OS 단계 프레임은 잴 수 없었다. 권한을 우회하지 않았다. 작업 트리 앱으로 잰 것과 같은 Electron 이다.

## 고친 것

- `src/components/OfficeSheet.vue` · `src/components/folders/FilePreview.vue`: `.sheet` 에서 `glass`(backdrop-filter blur 50px)를 뺐다. 편집기가 다 칠해 보이는 모습은 같다. 시험용 `data-test="office-sheet-panel"` · `"file-preview-sheet"`.
- `src/sky/skyFrames.js`(새로): `skyMode` · `coverWatch` · `topLayer` · `covers`. `src/sky/PhotoBackdrop.vue` 가 덮개를 정하고(`stores/sky.js` `covered`), `src/sky/SkyCanvas.vue` 는 covered 면 그리지 않고 숨으며, 문서 편집기(`OfficeEditorFrame` · `CraftEditorFrame`)가 열려 있는 동안(`stores/sky.js` `hold()`) 멈춘다 — 창 크기가 바뀌거나 덮개가 풀리면 한 번 다시 그린다.
- `src/components/CraftLiveOverlay.vue`: 문서 위의 다이얼 · 「작업하는 중」 알약 · 답 말풍선에서 유리를 빼고 바탕을 .95~.97 로.
- `proposal.md` 의 녹화 설명에서 사용자 실제 문서 이름을 뺐다(공개 저장소 — spec-check 지적).
- `.sheet.glass` 로 찾던 기존 시험 7개 파일(folder-open · folder-trash · folder-refs · file-download · folder-edit-save · mail-work-folder · champion-folders)의 선택자를 `data-test` 로 바꿨다.
- 데스크톱 앱(`desktop/`)은 바꾸지 않았다 — 아래 「데스크톱 앱」.

## 시험

- 단위 `server/test/skyFrames.test.js` U-SF-01~04 4/4, 이웃 `appWindow.test.js` 13/13.
- 회귀(카탈로그 195) — 자기 스택 · 실제 이음오피스 편집기 · 가짜 사진 사이트:
  - 웹 Chrome `e2e/tests/feature/doc-panel-scroll.spec.js` F-DS-01~06, 데스크톱 앱 `e2e/tests/desktop/doc-panel-scroll.spec.js` F-DS-10. 마지막 실행(7de320a0): 웹 6/6 · 데스크톱 1/1 통과.
  - 바꾸기 전 = origin/main ce0ee2d3 를 따로 꺼낸 작업 트리(`/tmp`, 시험이 끝나면 지움)에 같은 시험 파일을 넣어 돌림. 바꿨기 때문에 생긴 이름(`data-mode` · `data-test`)을 보는 단언은 측정 단언 뒤에 두어, 바꾸기 전에도 측정값이 먼저 남게 했다.

| 시험 | 바꾸기 전 (main) | 바꾼 뒤 |
|---|---|---|
| F-DS-10 데스크톱 앱 · 밤 사진 · 프로젝트 방 옆 17쪽 · 1728×998 | ✘ 문서를 감싼 흐림 층 1(`div.sheet.glass` 928×906 blur(50px)) · 하늘 3,004/3,004 프레임 · 창이 그려 낸 프레임 747 가운데 패널 자리 어두운 것 0 | ✔ 0 · 0 · 537 가운데 0 |
| F-DS-01 웹 Chrome 같은 화면 · 화면 캡처 | ✘ 흐림 층 1 · 하늘 7,808/7,808 · 캡처 3,695 가운데 0 | ✔ 0 · 0 · 575 가운데 0 |
| F-DS-02 하늘 배경 · 문서 열림 → 닫음 | ✘ 흐림 층 1 · 하늘 2,995/2,995(문서가 열려 있는데도 매 프레임) | ✔ 0 · 0 · 멈춘 하늘의 파랑 확인 · 닫은 뒤 1초에 20프레임 넘게 |
| F-DS-03 낮 테마 · 단색 | (돌리지 않음 — 01 · 02 와 같은 패널) | ✔ backdrop-filter none · 하늘 0 |
| F-DS-04 휴대폰 390 · 밤 · 사진 | ✘ 흐림 층 2(`div.sheet.glass` blur(50px) · `button.dial` blur(24px)) · 하늘 1,828/1,828 | ✔ 0 · 0 · 옆 넘침 없음 |
| F-DS-05 폴더 파일 미리 보기 · 하늘 배경 | ✘ 흐림 층 1(`div.sheet.glass` 1180×906 blur(50px)) · 하늘 1,358/1,358 | ✔ backdrop-filter none · 흐림 층 0 · 하늘 0(멈춤) |
| F-DS-06 문서를 연 채 사진 배경 → 「하늘」(그사이 창 크기 바뀜) | ✘ 하늘로 돌아간 뒤 2초에 127프레임(멈추지 않음) | ✔ 1프레임(한 번 그림) · 하늘의 파랑 57(검지 않음) · 닫은 뒤 1초에 20프레임 넘게 |
| 패널 · 편집기 다시 붙음 · 안 보인 프레임 · 쪽 둘 이상 뜀 · 거꾸로 | 0 · 0 · 0 · 0(모든 시험) | 0 · 0 · 0 · 0 |

- 증거: `openspec/specs/office-live-edit/e2e/results/ds-*.png` · `ds-web-measure.json` · `ds-desktop-measure.json`(바꾼 뒤), `openspec/changes/doc-panel-scroll-flicker/e2e/before/`(바꾸기 전 측정 JSON).
- 같은 휠 560번에 걸린 시간(관찰): 데스크톱 24.7 → 19.6~20.6초(둘 다 120 fps), 웹(화면 캡처를 함께 돌림) 135.0 → 45.9~52.0초. 데모 녹화에서도 같은 휠 120번이 바꾸기 전 11.8초, 바꾼 뒤 5.4초였다.
- 화면 사진은 직접 열어 봤다(1728 PC 밤 사진 · 밤 하늘 · 낮 단색 · 휴대폰 390 밤 · 폴더 미리 보기 · 데스크톱 앱) — 빈 화면 · 넘침 · 가림 없음.
- `npx vite build` 통과(바꾸기 전 · 뒤 둘 다, 데모 녹화용).

## 데스크톱 앱

- 새 판 배포는 필요 없다. 바뀐 것은 모두 서버가 내주는 웹 화면 코드라, Lite 를 운영에 반영하면 설치된 0.2.13 창에도 그대로 들어간다(데스크톱 앱은 서버 화면을 띄우는 창).
- 반영 뒤에도 120 Hz 맥에서 깜빡이면 다음 단계(이번에 하지 않음 · 사람 승인 필요):
  - 판: 0.2.14. `desktop/src/main.js` 의 시작 부분(`app.whenReady()` 전)에서 macOS 만 `app.commandLine.appendSwitch('disable-features', …)` 로 `VSyncAlignedPresentationForScrolling` 을 끈다(지금 앱은 다른 Chromium 스위치를 쓰지 않는다. 나중에 `disable-features` 를 또 쓰면 한 목록으로 합친다 — 같은 스위치를 두 번 주면 뒤의 것만 남음).
  - 빌드: `cd desktop && npm ci && npm run dist`(맥 arm64 · x64 dmg · zip, `scripts/adhoc-sign.js` 가 퓨즈 · 임시 서명), `npm run smoke`.
  - 배포 경로: 데스크톱 릴리스 저장소 uengine-oss/process-gpt-lite-desktop 의 릴리스(vX.Y.Z — 서버의 새 버전 알림이 읽는 곳)와 홈페이지 내려받기. 큰 부하에서 목록이 잠깐 비는 회귀 보고가 있어 그 판에서 시험할 것.
- 검증 · 2026-12-19 00:42 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 00:47 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 00:55 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-19 01:04 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(1:24 · 일부 공개 · uEngine): https://youtu.be/W8vxN-w-fW4 — 같은 데스크톱 앱(이 작업 트리 `desktop/`, Electron 45.3.2, 자기 사용자 데이터 폴더)을 세 번 띄웠다. 바꾸기 전(origin/main ce0ee2d3 의 vite build) · 바꾼 뒤(7de320a0 의 vite build) · 하늘 배경(바꾼 뒤)이다. 각 회차에서 가나정밀 프로젝트 방 옆에 지어낸 17쪽 설계서를 열고 휠로 스크롤했다. 왼쪽 아래 「측정」 표시와 빨간 점선(흐림 층 상자)은 녹화가 페이지에 덧붙인 것이고, 제품 화면이 아니다. 바꾸기 전 화면에서는 문서 패널 전체가 굵은 점선 안에 있고(「있음 · 864×628 · blur(50px)」), 하늘이 1초에 122번 새로 그렸다. 바꾼 뒤에는 「없음」 · 0/초(사진에 덮여 쉼)였다. 하늘 배경에서는 문서가 열린 동안 0/초(멈춤)였고, 닫으면 다시 움직였다. 마지막 장면은 두 화면을 나란히 놓고 회귀 시험 수치를 정리한 슬라이드다. 같은 휠 120번이 바꾸기 전에는 11.8초, 바꾼 뒤에는 5.4초 걸렸다.
  - 대역 · 덧붙임: 배경 사진은 가짜 사진 사이트(지어낸 밤 SVG)에서 받았다. 편집기는 실제 이음오피스 편집기 호스트다. 모델은 쓰지 않았다. Playwright 녹화에는 macOS 가 화면에 내놓는 단계가 담기지 않아 깜빡임 자체는 보이지 않는다 — 나레이션 둘째 절과 설명란에 밝혔다.
- 구현 설명(2:40 · 일부 공개 · uEngine): https://youtu.be/fD3RlSCFRgA — 녹화 상황을 슬라이드로 옮겼다(1초마다 사라진 프레임 수 그래프 — 사용자 화면 · 문서는 쓰지 않음). 이어서 후보마다 잰 것 · 원인(사라진 것과 남은 것, 조건 둘) · 구성도 · 하늘 상태와 덮개 시점 · 정한 것과 고르지 않은 것 · spec-check 에서 고친 것 · 실제 데스크톱 앱 화면(F-DS-10 사진) · 바꾸기 전 · 뒤 시험 표와 시험하지 못한 것 · 검수할 때 볼 것을 담았다.
- 나레이션: 로컬 Qwen3-TTS(안치윤 기준 녹음 복제), 글은 codex gpt-6-astra 로 다듬음. 16:9 · 1920×1080.
- 사진: `openspec/specs/office-live-edit/e2e/results/doc-panel-scroll-flicker-demo-ko-frame-01~04.webp`(바꾸기 전 · 바꾼 뒤 · 하늘 멈춤 · 나란히), 시험 사진 `ds-01a~10b`.
- 제작 파일 삭제 · 2026-12-19 01:14 · 29곳 · 약 750MB (`pgpt-pro/demo/product/doc-panel-scroll-flicker-demo-ko` 폴더 전체 — 녹화 4편 · 편집 · 나레이션 · 장면 · 최종본 · record.mjs · sections · cut · upload · NOTES, `pgpt-pro/demo/explain/` 의 `doc-panel-scroll-flicker-ko` 도해 8 · 그림 9 · 나레이션 · 미리 보기 · 최종본 4 · 대본, /tmp 의 녹화용 빌드 3 · 바꾸기 전 측정 · 업로드 기록 · 녹화 분석, 바꾸기 전 비교용 작업 트리(`git worktree remove`), e2e/reports 2. 데모 · 시험 계정 행은 각 스택의 stop() 이 지웠고 남은 행 0을 DB 에서 확인)

## 검수 요청

- 검수 요청 · 2026-12-19 01:08
