# 기록 — folder-menu-mention

## 시험 · 결과

2026-12-08, 이 작업 트리, 자체 스택(BFF 8840 · web 5240). 결과 파일과 사진은 `openspec/specs/chat-artifacts/e2e/results/`에 있다.

- 단위 F-FMM-50~53 — `server/test/folderView.test.js` 12/12(`folder-menu-mention-unit.txt`)
- 화면 F-FMM-01~08 — 8/8(`folder-menu-mention-e2e.txt`)
  - 폴더: `f-fmm-01-menu-tablet-1000.png` · `f-fmm-01-chip-tablet-1000.png`(태블릿 1000, 길게 누르기), `f-fmm-02-menu-phone-390.png` · `f-fmm-02-chip-phone-390.png`(휴대폰 390, 참여자), `f-fmm-03-menu-dark-1280.png` · `f-fmm-03-chip-dark-1280.png`(PC 1280 밤, 오른쪽 클릭), `f-fmm-04-chip-person-tablet-1000.png` · `f-fmm-04-sheet-tablet-1000.png`(칩 + @정하윤 → 채워진 「이 폴더 맡기기」), `f-fmm-05-one-chip-1280.png`(같은 폴더 두 번 → 칩 하나), `f-fmm-06-list-chip-1680.png`(오른쪽 목록)
  - 파일: `f-fmm-07-file-menu-tablet-1000.png` · `f-fmm-07-file-chip-tablet-1000.png` · `f-fmm-07-file-sheet-tablet-1000.png`(태블릿 1000, 길게 누르기 → 칩 → @정하윤 → 그 파일이 든 폴더 맡기기), `f-fmm-08-card-menu-1280.png` · `f-fmm-08-one-file-chip-1280.png`(PC 1280, 대화 카드 · 묶음 · 끌어다 놓기 → 칩 하나)
- 고치기 전 코드(origin/main 86563107)에서 F-FMM-01 실패 — 메뉴 항목이 「열기 · 이 폴더 맡기기 · 팀원에게 공유」(`folder-menu-mention-before.txt`)
- 이웃 묶음 회귀(`folder-menu-mention-regress.txt`) — F-PFH-E01~E12 13/13, F-CM-01~04 6/6, F-SPL-01~03 · 05~07 통과. F-SPL-04 · 08은 이 변경 전부터 실패한다. 더미 단추의 aria-label 끝에 붙은 「 · 사람」(77a7c11c)이 main에 이미 있는데 두 시험의 기대값은 이전 상태를 기준으로 한다. 이 변경은 그 줄을 건드리지 않았다.
- `npx vite build` 통과 · 단위 `fileMention` · `chatArtifacts` · `i18n-dictionary` 24/24
- 시험하지 않은 것: 실제 태블릿 기기(사파리 · 안드로이드 크롬)의 길게 누르기와 자판(Chromium 터치 에뮬레이션으로만 확인), 메뉴가 열린 동안 방이 바뀌는 경우(화면에서 재현할 방법이 없어 단위 F-FMM-51로만 확인), 읽기만 하는 작업본의 방에서 파일 메뉴에 「언급하기」가 표시되지 않는지(입력창 수 규칙만, 화면 시험 없음)

## 영상

- 데모 https://youtu.be/ITWPbPZYS1s (일부 공개, 1:17) — 윤가람(가상)이 가나정밀 점검 자료를 만든 프로젝트 방을 가로 태블릿(1000×750, 터치)으로 연다. 산출물 묶음에서 「설비점검」 폴더를 길게 누르면 「열기」 바로 아래에 「언급하기」가 보인다. 이를 누르면 메뉴와 상자가 닫히며 입력창에 폴더 칩이 붙는다(자판은 올라오지 않는다). @정하윤과 부탁 한 줄을 함께 보내면 받을 사람과 부탁 내용이 채워진 「이 폴더 맡기기」 창이 열린다(취소). 이어 같은 폭에서 「설비점검」 안의 점검표.md를 길게 눌러 파일 메뉴의 「언급하기」로 파일 칩을 붙인다. 휴대폰 390에서는 정하윤(참여자)이 폴더 메뉴의 「언급하기」를 눌러 「보내면 AI에게 이 폴더의 파일로 물어요」 칩을 붙인다. 이 작업 트리의 코드를 vite build로 빌드하고 자체 BFF(:9201)와 함께 실행한 스택에서 녹화했다. 원본은 pgpt-pro/demo/product/folder-mention-demo-ko/ (record.mjs · sections.json · cut.json · NOTES.md).
  - 대역: 모델(앞단 계획 · 판정 · 계획 확인)과 에이전트(deepagents)는 시험용 대역(:9206)이고, AI 답변 문장과 파일 내용은 미리 정해 두었다. 실제로 동작한 것은 Lite 서버 · 화면 · 개발 DB · 저장소 · 프로젝트 폴더(git)다. 영상 설명에 이 점을 밝혔다. 데모 계정 `pro-rt-folder-mention-a@uengine.org` · `-b@`와 회사 `folder-mention-demo`의 행 · 저장소 · 작업 폴더는 녹화 후 삭제했다(남은 수 모두 0).
- 구현 설명 https://youtu.be/276EpLqZ3mY (일부 공개, 2:27) — 문제(사용자 화면을 그림으로 다시 그린 점, 폴더 이름도 바꾼 점) · 사람 메뉴와 같은 처리 방식(메뉴는 신호만 전달, 칩은 입력창에서 추가, 버린 안) · 바뀐 파일 · 흐름(폴더 · 파일) · 결정한 사항과 예상에서 달라진 점 · 실제 화면(F-FMM 사진) · 시험 · 시험하지 않은 것. 원본은 pgpt-pro/demo/explain/scripts/folder-mention-ko.json과 diagrams/folder-mention-ko-*.html이며, 업로드한 폴더는 pgpt-pro/demo/product/folder-mention-explain-ko/이다. 대역은 없다(그림 · 시험 사진만 사용).
- 데모 장면 사진: `openspec/specs/chat-artifacts/e2e/results/folder-mention-demo-ko-frame-01~05.webp`(폴더 메뉴의 「언급하기」 · 폴더 칩 · 채워진 「이 폴더 맡기기」 · 파일 메뉴 · 휴대폰 칩)

## 검수 요청

- 검수 요청 · 2026-12-08 16:17
