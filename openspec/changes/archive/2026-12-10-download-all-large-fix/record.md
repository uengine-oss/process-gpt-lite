# 기록 — download-all-large-fix

## 원인 가리기

2026-12-10, 이 맥, 자체 스택(`e2e/lib/localStack.js` — 회사 `download-all-large-fix`, 개발 DB · 로컬 저장소). 운영은 다시 해 보지 못했다(운영 접속 · 로그인 금지). 근거는 사용자 태블릿 사진 한 장(19:17)이다. 그 사진은 실명이 보여 저장소 · 영상에 넣지 않았다.

- 그 문구는 화면의 zip 받기에서 요청 실패(`fetch` 예외)나 받는 도중 흐름 읽기 예외(`reader.read()`)일 때만 나온다. 서버가 까닭을 말한 거절(413 · 409 · 404)이나 앞단의 시간 초과(524 · 504)는 다른 문구다.
- 고치기 전 코드(origin/main 63aec594)를 따로 꺼낸 작업 트리에서 같은 시험 파일을 돌렸다 — `openspec/specs/chat-artifacts/e2e/results/download-all-large-fix-before.txt`, 사진 `f-dlf-00-before-progress-tablet-1200.png` · `f-dlf-01-before-stuck-phone-390.png`.
  - (가) 59개 · 134 MB(동영상 셋) 묶음을 받는 동안 페이지 메모리 48 → 208 MB(+160 MB, 묶음의 1.2배). 데스크톱 Chromium 은 받기에는 성공했다.
  - (다) 받는 도중 저장소의 파일 하나를 지우자 서버가 zip 을 끊었다. 기록은 `[artifacts] zip ZIP_SOURCE_CHANGED` 한 줄뿐이었다. 늦춘 연결의 페이지는 「받는 중 99%」에서 10분 동안 끝나지 않았다.
  - (가′) 탭 멈춤 · 2분 동안 읽지 않음: 재현 못 함 — 데스크톱 Chromium 은 얼린 동안에도, Node fetch 는 135초 동안 읽지 않아도 다 받아 두었다.
  - 첫 응답(머리)까지 2.35 s — 59개의 크기를 다 잰 뒤에 머리를 보낸다.
- 운영 경로의 한도(읽기만): Cloudflare 머리까지 100초 · process-gpt 게이트웨이 `response-timeout` 600초(머리까지) · Lite 웹 nginx `/api/` 버퍼링 끔 · 3600초 · Lite 서버 1대 · `/tmp` emptyDir 5Gi. 본문의 전체 시간 · 크기 한도는 없다. 그래서 (나)는 이번 문구의 원인으로 보지 않았다 — design.md 「운영 경로의 한도」.
- 결론: 하나로 정하지 못했다. 세 후보가 모두 「페이지가 긴 흐름 하나를 끝까지 읽어 메모리에 담는다」에서 나와 그 설계를 바꿨다. 다음에는 서버 기록(단계 · 카드 · 바이트)으로 가린다.

## 시험 · 결과

2026-12-10, 이 작업 트리, 자체 스택(`e2e/lib/localStack.js`, BFF 는 `NODE_PATH` 로 `word-extractor`). 사진과 결과 파일은 `openspec/specs/chat-artifacts/e2e/results/` 에 있다.

- 단위 · 통합 `server/test/artifactsZipJobs.test.js` DLF-U-01~08 · DLF-I-01 9/9 — 임시 zip(경로 · UTF-8 이름 · STORE · 자리 반환) · 서명 주소(바꾼 서명 · 다른 사람 · 다른 회사 · 만료 · 지운 묶음) · 권한(남의 상태 404 · 열 수 있는 카드 없음 404 · 400 · 413) · 읽기 실패(다시 읽기 · 빼고 이름 · 반만 읽힌 파일 없음 · 하나도 없으면 none) · 한도(파일 하나 · 전체 · 임시 자리의 절반) · 여러 요청(mine · 같은 묶음 · 줄 · 줄 가득 busy · 10분 busy) · 임시 자리 기다림 · 정리(실패 · 만료 · 보내는 중 · 새 묶음이면 예전 zip). DLF-I-01 은 실제 저장소 객체(3 MB 동영상)로 HTTP 일 → 상태 → 로그인 없는 서명 주소 · Range 206 · 416 · 403 · 남 404 · 사라진 카드 이름 · 만료 뒤 410 · 파일 지움.
- 회귀(단위): `artifactsZip.test.js` 9/9(예전 길 `POST /api/artifacts/zip`) · 「따로 남긴 파일」 zip `variationSeats.review2~6` · `mediaLink` · `tempDirs` · `download` · `downloadNames` · `browserDownloadName` · `folderView` · `i18n-dictionary` — 위와 합쳐 107/107.
- 화면 F-DLF-00~04 — `e2e/tests/feature/download-all-large-fix.spec.js` 5/5(4.0분, 진단은 건너뜀).
  - F-DLF-00 태블릿 1200: 59개 · 134 MB, 초당 4 MB 흉내, 「묶는 중 55%」에서 140초 얼림 → 돌아와 내려받음, 59개 SHA-256 그대로, 페이지 메모리 48 → 80 MB(+33 MB — 고치기 전 +160 MB).
  - F-DLF-01 휴대폰 390: 받는 도중 저장소의 「지난주 메모.md」를 지움 → 59개 받음, 「내려받기를 시작했어요 · 가나정밀 교육 영상 산출물.zip · 파일 59개 · 1개는 읽지 못해 뺐어요 · 지난주 메모.md」. 서버 기록 `[artifacts] zip job cd34b121 collect 60/60 card <카드 id> storage 0/19 B ZIP_SOURCE_CHANGED`(두 번 읽음) · `ready · 59 in · 1 left out`.
  - F-DLF-02 휴대폰 390 밝은 · 밤: 63개 · 314 MB(예전 한도 200 MB 초과) — 보인 글 「준비하는 중…」 → 「만드는 중 0/63」 → 「묶는 중 12% · 72% · 100%」 → 「내려받기를 시작했어요 · … · 파일 63개」, 63개 SHA-256 그대로, 페이지 메모리 +19 · +17 MB.
  - F-DLF-03 태블릿 1200 밤(상자 안, 단추를 가리지 않음, 글과 바탕 색이 다름) · PC 1280(더미 메뉴 → 더미 옆 알림), 63개.
  - F-DLF-04 HTTP: 로그인 없이 200 · Range 206 · 바꾼 서명 403 · 남의 상태 404 · 새 묶음을 만들면 예전 주소 410.
  - 사진: `f-dlf-00-progress-tablet-1200.png` · `f-dlf-00-after-tablet-1200.png`, `f-dlf-01-gone-phone-390.png`, `f-dlf-02-progress-phone-390-light.png` · `-dark.png` · `f-dlf-02-done-phone-390-light.png` · `-dark.png`, `f-dlf-03-progress-tablet-1200-dark.png` · `f-dlf-03-done-tablet-1200-dark.png` · `f-dlf-03-progress-pc-1280.png` · `f-dlf-03-done-pc-1280.png`
- 고치기 전 코드(63aec594)에서 F-DLF-00(페이지 메모리 +160 MB) · F-DLF-01(「받는 중 99%」에서 10분 멈춤) 실패 — `download-all-large-fix-before.txt`, 사진 `f-dlf-00-before-progress-tablet-1200.png` · `f-dlf-01-before-stuck-phone-390.png`.
- 회귀(화면, 자체 스택): F-ADA-01~07 7/7(결과 글 「내려받기를 시작했어요」, 바쁨은 `POST /api/artifacts/zip/jobs` 의 409, F-ADA-05 는 묶음의 `skippedNames`, F-ADA-06 은 `PRO_ARTIFACTS_ZIP_MAX_MB=1` — 시험과 사진 `f-ada-*` 를 새로 찍음) · 내려받기(file-download) F-FD 11/11. F-ZIP-01 은 메일 시트가 「vault KEK … is not in the keyring」으로 열리지 않아 실패했다(이 맥 개발 DB 의 메일 금고 열쇠 — 이 변경과 무관). 직렬이라 F-ZIP-02~07 은 돌지 않았다.
- 「따로 남긴 파일」 zip 의 화면 시험(F-WL-03, `variation-seats.spec.js`)은 공용 서버를 써서 돌리지 않았다 — 바꾼 곳(zip 자리 셈)은 단위 `variationSeats.review2~6` 으로 확인.
- `npx vite build` 통과 · `openspec validate download-all-large-fix --strict` 통과 · design.md Mermaid 3/3.
- 시험하지 않은 것: 실제 휴대폰 · 태블릿(안드로이드 Chrome 의 백그라운드 탭 · iOS Safari 의 `<a download>`) · 데스크톱 앱(Electron) · 운영 게이트웨이 경로의 큰 내려받기와 이어 받기 · 서버 여러 대. 브라우저의 내려받기는 페이지의 네트워크 흉내를 따르지 않아, 느린 연결에서 브라우저가 받는 모습은 보지 못했다.

## 운영 설정

- 새 환경 변수 넷(`PRO_ARTIFACTS_ZIP_MAX_MB` 1024 · `PRO_ARTIFACTS_ZIP_SPACE_MB` 2048 · `PRO_ARTIFACTS_ZIP_KEEP_MINUTES` 15 · `PRO_ARTIFACTS_ZIP_QUEUE` 20)은 기본값이 있어 운영 매니페스트를 바꾸지 않는다. 설명서 `server/.env.example` · `install/README.md` 「zip 으로 내려받기 — 한도」.
- 게이트웨이 · nginx · Cloudflare 설정은 바꾸지 않는다(서명 주소는 이미 만든 파일을 바로 보내 「머리까지」 한도에 걸리지 않는다).
- 운영 SQL 없음.

## 영상

- 데모: https://youtu.be/8RRCP5kdavY (일부 공개, 1:35) — 태블릿(1200×800, 터치)에서 윤가람(가상)이 「가나정밀 교육 영상」 프로젝트의 산출물 상자(60개 — 문서 · 그림 · 자막 56개, 동영상 셋, 저장소에만 있는 「지난주 메모.md」)에서 「모두 내려받기」를 눌렀다. 고치기 전 코드(origin/main 63aec594)는 느린 연결(초당 4 MB 흉내)에서 시험했다. 「받는 중 N%」가 오르는 동안 녹화 스크립트가 저장소의 메모를 지우자 「받는 중 99%」에서 멈췄다(20초 더 지켜봄). 페이지 메모리는 19 → 178 MB(+159 MB)까지 늘었다. 고친 코드(이 가지 496a1da7)는 메모를 다시 올려 두고 「모두 내려받기」를 누르자마자 메모를 지웠다. 「준비하는 중…」 → 「만드는 중 0/59 · 57/59」 → 「묶는 중 48% · 99%」를 거쳐 약 9초 뒤 브라우저가 내려받았다. 상자에는 「내려받기를 시작했어요 · 가나정밀 교육 영상 산출물.zip · 파일 59개 · 1개는 읽지 못해 뺐어요 · 지난주 메모.md」가 나왔다. 페이지 메모리는 최고 +7 MB였다. 녹화 스크립트가 받은 zip(134 MB)을 풀어 59개의 SHA-256 · 폴더 · 한글 이름(UTF-8 표시)을 확인하고 결과를 띠로 보여 줬다(앱의 ZIP 보기는 134 MB를 채팅에 다시 올려야 해서 쓰지 않음). 두 코드 모두 vite build 빌드본을 vite preview로 띄우고 각자의 BFF(:9301 · :9321)로 녹화했다.
  - 대역: 모델(앞단 계획 · 판정 · 제목)과 deepagents는 녹화 스크립트의 대역(빈 포트)을 썼다. AI 답과 파일 내용은 미리 정했다(동영상은 무작위 바이트, 그림은 지어낸 화면). Lite 서버 · 화면 · 개발 DB · 저장소 · 프로젝트 폴더(git) · 브라우저의 내려받기는 실제로 동작했다. 이 사실은 나레이션 첫 절과 영상 설명에 밝혔다. 데모 계정 `pro-rt-download-all-large-a@uengine.org`와 회사 `download-all-large-demo`의 행 · 저장소 객체 · 작업 폴더는 녹화 뒤 지웠다(남은 수 모두 0).
- 구현 설명: https://youtu.be/q-CeCtc8TWY (일부 공개, 3:20) — 문제(운영 태블릿 화면을 그림으로 다시 그림, 사진은 쓰지 않음)와 원인 후보, 고치기 전 코드로 가려낸 것을 설명했다. 새 구성(바뀐 파일 · 임시 zip · 서명 주소), 묶음의 흐름과 화면 문구, 서명 주소 확인 순서와 상한을 다뤘다. 새로 정한 것, 설계와 달라진 것, 독립 검증에서 고친 것도 설명했다. 고치기 전과 뒤의 수치, 시험 사진(F-DLF-00 · 01), 데모 장면을 보여 주고 시험 결과와 시험하지 않은 것을 밝혔다. 그림 · 시험 사진 · 데모 장면만 썼다(대역 없음).
- 데모 장면 사진: `openspec/specs/chat-artifacts/e2e/results/download-all-large-demo-ko-frame-01~04.webp`(고치기 전 「받는 중 99%」 멈춤과 페이지 메모리 · 고친 뒤 「묶는 중」 · 상자 안 결과 · 받은 zip 확인)
- 녹화 중 찾은 결함: 없음. 「모두 내려받기」를 누르자마자 메모를 지운 판에서는 「준비하는 중…」이 4.5초쯤 보였다(첫 판은 1초쯤 — 크기를 재는 단계에서 사라진 파일을 다시 읽어 보는 시간으로 보임, 결과는 같음).
- 제작 파일 삭제 · 2026-12-10 20:42 · 10곳 · 약 162 MB (pgpt-pro/demo/product/download-all-large-demo-ko · download-all-large-explain-ko, demo/explain 의 diagrams · extra · narration · preview · out · scripts 의 download-all-large-ko, chapters/capture/yt 의 올리기 화면 사진, 녹화용 빌드 · 스택 사본 scratchpad/dla-video)

## 승인

- 검증 · 2026-12-10 19:40 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 19:49 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 20:15 · 단계 A+B · 통과 (verify.md)

## 영상 요청

- 영상 · 2026-12-10 20:16 · 만드는 중 · 에이전트가 녹화

## 검수 요청

- 검수 요청 · 2026-12-10 20:43

## 결정

- 결정 · 2026-12-10 · 사용자가 고른 안(오케스트레이터 설명 — 「지금은 한 대 설계로 내보냄 (추천)」): 묶음 상태는 앱 서버 메모리, zip 은 서버 임시 폴더(운영 Lite 는 지금 한 대). 공유 저장소(묶음 테이블 · 임대 · 비공개 버킷 · 작업 파드)로 옮기는 일은 서버를 늘릴 때 — design 「늘릴 때」 절.
