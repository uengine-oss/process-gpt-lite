# 기록 — artifacts-download-all

## 시험 · 결과

2026-12-10, 이 작업 트리, 자체 스택(`e2e/lib/localStack.js`, BFF 는 `NODE_PATH` 로 `word-extractor`). 사진과 결과 파일은 `openspec/specs/chat-artifacts/e2e/results/` 에 있다.

- 단위 · 통합 ADA-U-01~06 · ADA-I-01~03 — `server/test/artifactsZip.test.js` 9/9(이름 조각이 화면의 내려받기 이름과 같은 답 · 경로가 폴더 보기와 같은 답 · 겹침 「(2)」 · zip 의 UTF-8 이름 표시 · STORE · 한도 413 · 404 · 400 · 409 mine/busy · 그만두면 자리 반환 · 보내는 중 실패는 zip 실패 · 권한(주인 · 참여자 · 남 · 남의 비공개 카드) · 실제 저장소 객체 · 사라진 객체는 빼고 셈 · 파일 하나 · 게시 없음 · 열기와 내려받기가 같은 카드에서 같은 곳을 가리킴)
- 화면 F-ADA-01~07 — `e2e/tests/feature/artifacts-download-all.spec.js` 7/7. 받은 zip 은 시험이 풀어 파일 6개의 경로 · 내용 · UTF-8 이름 표시를 확인했다. 새 창은 열리지 않았다.
  - 사진: `f-ada-01-head-phone-390-light.png` · `-dark.png`, `f-ada-01-done-phone-390-light.png` · `-dark.png`, `f-ada-02-pile-menu-phone-390.png` · `f-ada-02-note-phone-390.png` · `f-ada-02-share-all-phone-390.png`, `f-ada-03-pile-menu-dark-1280.png` · `f-ada-03-note-dark-1280.png` · `f-ada-03-list-1680.png` · `f-ada-03-list-done-1680.png`, `f-ada-04-folder-menu-phone-390.png` · `f-ada-04-file-menu-phone-390.png` · `f-ada-04-card-menu-1280.png`, `f-ada-05-skipped-phone-390.png`, `f-ada-06-too-big-phone-390.png`, `f-ada-07-waiting-1280.png`
- 고치기 전 코드(origin/main aea5e41f)에서 F-ADA-01(상자 머리에 「모두 내려받기」 없음) · F-ADA-02(더미를 길게 눌러도 메뉴 없음) · F-ADA-04(폴더 메뉴가 열기 · 언급하기 · 이 폴더 맡기기 · 팀원에게 공유뿐) 실패 — `artifacts-download-all-before.txt`
- 회귀(단위): 「따로 남긴 파일」 zip `variationSeats.review2~6` · `download` · `downloadNames` · `browserDownloadName` · `folderView` · `i18n-dictionary` 82/82. 바꾼 모듈(fileCards · trash · seats · fileNames)을 쓰는 단위 10개 파일 143/144 — 실패 1(「정리된 메일: 폴더의 사본을 열고 …」)은 개발 DB 에 남은 같은 이름의 폴더(「급여대장」) 때문에 폴더를 만들지 못한 것으로, 이 변경과 무관하다.
- 회귀(화면, 자체 스택): F-PLR 7/7 · F-FMM 8/8 · F-PFH 13/13 · F-WF 9/9 · 문맥 메뉴 6/6 · F-ZIP 7/7(1 건너뜀) · 내려받기(file-download) 11/11 · F-AS(chat-artifacts) 8/8 · F-SPL 01~03 · 05~07 통과. F-SPL-04 · 08 은 이 변경 전부터 실패한다(더미 aria-label 끝의 「 · 사람」 — folder-menu-mention 기록과 같음).
- 바꾼 이웃 시험: 폴더 메뉴 항목을 정확히 세는 F-FMM(`MENU` · 참여자 메뉴) · F-PFH-E07 에 「내려받기」를 더했다.
- `npx vite build` 통과 · `openspec validate artifacts-download-all --strict` 통과 · design.md Mermaid 2/2
- 찾은 결함(함께 고침): 「팀원에게 공유」 창이 파일 이름이 길게 이어지면 휴대폰 화면 오른쪽 밖으로 넓어졌다(그리드 항목의 최소 폭) — `SharePicker.vue` 한 줄, F-ADA-02 가 화면 안을 확인.
- 시험하지 않은 것: 실제 휴대폰(안드로이드 Chrome · iOS Safari)과 데스크톱 앱(Electron)에서의 저장(Chromium 다운로드 이벤트로만), 200 MB 가까운 큰 zip 의 시간 · 메모리, 실제로 바쁜 서버의 화면(F-ADA-07 은 네트워크에서 409 를 흉내 — 서버 쪽은 ADA-U-06), 작업 공간에만 있는 카드 · 정리한 폴더 · 휴지통 폴더의 카드로 만든 zip(읽는 곳 규칙은 열기와 같음)

## 영상

- 데모: https://youtu.be/vkx6tEgiNjE (일부 공개, 0:56) — 휴대폰 세로 화면(390×844, 터치)에서 윤가람(가상)이 가나정밀 설비 점검 프로젝트의 산출물 상자를 펼쳐 「모두 공유」 옆의 「모두 내려받기」를 누른다. 「가나정밀 설비 점검 산출물.zip」(파일 8개)이 새 창 없이 저장되고 상자 안에 결과가 표시된다. 이어 상자를 닫고 더미를 길게 눌러 더미 메뉴(펼치기 · 모두 공유 · 모두 내려받기)의 「모두 내려받기」로 다시 내려받은 뒤, 더미 옆 알림을 확인한다. 마지막으로 내려받은 zip을 확인하기 위해 녹화 스크립트가 채팅에 올린 zip을 앱의 ZIP 보기로 열어 납품 · 설비점검 › 라인1 폴더와 한글 이름이 그대로 유지되는 모습을 보여 준다. 녹화 스크립트는 브라우저가 내려받은 zip을 직접 풀어 파일 8개와 UTF-8 이름 표시를 확인했다. 이 작업 트리의 코드를 vite build로 빌드한 뒤 자체 BFF(:9231)와 함께 실행한 환경에서 녹화했다.
  - 대역: 모델(앞단 계획 · 판정 · 계획 확인)과 에이전트(deepagents)는 시험용 대역(:9236)을 사용했으며, AI 답변 문장과 파일 내용은 미리 정해 두었다. Lite 서버 · 화면 · 개발 DB · 저장소 · 프로젝트 폴더(git)는 실제로 동작했다. 이 점은 영상 설명에 밝혔다. 데모 계정 `pro-rt-download-all-a@uengine.org`와 회사 `download-all-demo`의 행 · 저장소 · 작업 폴더는 녹화 후 삭제했다(남은 수 모두 0).
- 구현 설명: https://youtu.be/FrAQL5mgB6M (일부 공개, 1:47) — 문제(사용자 녹화를 그림으로 재구성하고 파일 이름도 바꿈) · 기존 기능 계승(「따로 남긴 파일」 zip · 열기의 권한 확인 · 파일 내려받기 · 이름 규칙) · 변경한 파일 · 기본 흐름과 대안 경로 · 결정 사항과 독립 검토를 거쳐 수정한 내용 · 실제 화면(F-ADA 사진) · 시험한 항목과 시험하지 않은 항목. 그림과 시험 사진만 사용했다(대역 없음).
- 데모 장면 사진: `openspec/specs/chat-artifacts/e2e/results/download-all-demo-ko-frame-01~04.webp`(상자 안 결과 · 더미 메뉴 · 더미 옆 알림 · ZIP 보기의 라인1)
- 제작 파일 삭제 · 2026-12-10 13:37 · 10곳 · 약 61 MB (pgpt-pro/demo/product/download-all-demo-ko · download-all-explain-ko, demo/explain 의 diagrams · extra · narration · preview · out · scripts 의 download-all-ko, 녹화용 빌드 · 스택 사본)

## 승인

- 2026-12-10T10:39:44+09:00 · proposal · PO · 검토자
- 2026-12-10T10:39:44+09:00 · spec · 비즈니스 · 검토자
- 2026-12-10T10:39:44+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-10 10:37 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 10:45 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 10:49 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 10:52 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 13:22 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 13:25 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 13:37
