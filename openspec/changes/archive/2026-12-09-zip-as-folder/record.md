# 기록 — zip-as-folder

메일 첨부 · 채팅에 올린 파일 · 공유 폴더의 ZIP에 「앱 안에서 열지 않는 형식이에요 · 내려받기」만 표시되던 동작을, 폴더처럼 열어 내부 목록을 보고 안의 파일을 그 자리에서 여는 기능으로 바꾼 변경이다.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/252 (feat/zip-as-folder, 초안 → 검수 요청)
- 요청: 2026-12-09 15:59 채팅(휴대폰 화면 사진). 자세한 내용은 `proposal.md`에 있다.
- 홈페이지(튜토리얼 설치 장의 설정 표): 브랜치 `publish/zip-as-folder`(uengine-new.github.io, `deploy.json`).

## 맡긴 판단(위임)

| 질문 | 결정 사항 | 이유 |
|---|---|---|
| 푸는 방법 | 목록은 중앙 디렉터리만 읽고, 파일은 연 항목 하나만 푼다(Node 내장 zlib, 새 패키지 없음) | 보지 않을 파일과 압축 폭탄을 풀지 않으며, 암호 항목이 있어도 목록과 알림을 제공할 수 있다. 서버의 jszip은 전체를 메모리에 올리고 암호 항목이 하나라도 있으면 전체를 거부한다 |
| 임시 위치 · 보관 시간 | 서버 임시 폴더 `pro-zip-cache`, 마지막으로 사용한 뒤 60분, 전체 1GB(오래된 것부터 정리), 20MB를 넘는 항목은 디스크에 두지 않음 | 운영 환경의 `/tmp`는 크기 한도가 있는 emptyDir이다 |
| 한도 값 | 압축 파일 200MB · 항목 1만 개 · 풀린 크기의 합 500MB(초과 시 전체 거부), 항목 100MB · 비율 100배(초과 시 해당 항목만 거부) | 200MB는 폴더 업로드 한도와 같다. 비율 100은 문서 · CSV는 허용하고 0으로 채운 파일은 차단한다 |
| 이음오피스로 여는 항목 | 해당 사용자의 비공개 사본 하나(10분간 유효한 서명 주소), 캐시와 함께 삭제 | 편집기는 저장소에서만 읽는다. 공개 주소는 만들지 않는다 |
| 에이전트 | 변경 없음 — 이미 ZIP 파일을 받아 샌드박스(파이썬)에서 푼다 | 목록을 함께 제공하거나 도구로 제공하는 것은 후속 후보(CP949 이름이 파이썬에서 깨짐) |
| 「공유 폴더에 풀기」 | 이번에는 추가하지 않음 — 후속 후보 | 편집 권한 · 같은 이름의 파일 처리 · 커밋 한도 · 비밀 파일 규칙 · 색인까지 정해야 하므로 작업 범위가 크다 |

설정 키와 기본값은 `install/README.md` 「ZIP 을 폴더처럼 열기 — 한도와 임시 캐시」, `server/.env.example`, `install/docker-compose.yml`, 튜토리얼 설치 장에 동일하게 기록했다.

## 수정 전 재현

이번 변경의 Playwright `F-ZIP-00`을 수정 전 코드(origin/main af18f11c의 작업 트리 사본)에서 실행했다(`RT_ZIP_BEFORE=1`). 대역 메일의 「가나정밀 리드 자료.zip」 칩을 누르면 PC 1280 · 휴대폰 390 모두 칩 아래에 「앱 안에서 열지 않는 형식이에요 · 내려받기」만 표시되고 ZIP 보기는 열리지 않았다 — 사용자 사진과 같은 결과다. 화면은 `openspec/specs/zip-folder/e2e/results/zip00-before-1280.png` · `zip00-before-390.png`, 출력은 `zip00-before-1209.txt`에 있다.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/zipRead.test.js` ZIP-U-01~08(목록 · 한글 이름 · 경로 탈출 · 압축 폭탄 한도 · 암호 · 깨진 ZIP · 항목 하나 풀기 · ZIP64 · 맥 항목) | 8/8 |
| 단위 `server/test/zipFolder.test.js` ZIP-U-09~14(캐시 재사용 · 연 항목 하나만 풀기 · 큰 항목을 풀면서 전송 · 한도 · 권한(대역 원본) · 서명 주소 · 정리 · 편집기 사본) | 6/6 |
| 단위 `openPlan.test.js` ZIP-U-15 · `zipView.test.js` ZIP-U-16~19 | 두 파일 14/14 |
| 통합 `mailAttachments.integration.test.js` MA-Z1(소유자 · 다른 사용자 404 · 변경한 주소 403) · MA-Z2(대화방 공유 → 동료 200, 대화방 없이 404, 공유를 철회하면 이미 받은 주소도 404) — 개발 DB · 저장소, 대역 Gmail | 2/2. 같은 파일 16/17 — 나머지 하나인 「정리된 메일: 폴더의 사본 …」은 개발 DB에 남은 같은 이름의 폴더 때문에 실패하며 origin/main에서도 실패한다 |
| Playwright `e2e/tests/feature/zip-folder.spec.js` F-ZIP-01~07(자체 스택 · office-host · 대역 Gmail, PC 1280 · 휴대폰 390 밝은 · 밤 테마) | 7/7. 수정 전 코드에서는 F-ZIP-00이 「열기 없음」을 기록(위) |
| `openspec validate zip-as-folder --strict` · Mermaid 2/2 · `vite build` | 통과 |

화면 시험 사진(직접 열어 확인함 — 빈 화면 · 넘침 · 가림 없음): `openspec/specs/zip-folder/e2e/results/`
- `zip01-1-list-1280.png`(메일 시트 위 목록) · `zip01-2-csv-1280.png`(CSV 표) · `zip01-3-pdf-1280.png`(이음오피스 PDF 「보기 전용」) · `zip01-4-download-1280.png`(열 수 없는 형식의 내려받기)
- `zip02-1-list-390-light.png` · `zip02-2-csv-390-light.png`(휴대폰 밝은 테마) · `zip03-1-list-390-dark.png` · `zip03-2-csv-390-dark.png`(휴대폰 밤 테마)
- `zip04-*-chat-*`(채팅 카드 ZIP — 목록 · 안의 그림, 1280 · 390) · `zip05-*-folder-*`(공유 폴더 미리보기 안, 1280 · 390)
- `zip06-1-safety-1280.png`(암호 알림 · 열지 않는 항목 · 압축 폭탄 차단 이유) · `zip06-2-broken-1280.png`(깨진 ZIP) · `zip07-permissions.txt`(권한 HTTP) · `zip-e2e-1209.txt`(실행 출력 요약)

첫 실행에서 발견해 수정한 사항: ZIP 시트의 배경이 반투명(`--regular-solid-bg`)이라 아래의 메일 시트 글자가 비쳐 보였다 → 불투명한 배경으로 바꾸고 다시 촬영했다.

## 회귀

- Playwright 관련 기능 묶음(이 작업 트리에서 파일별로 실행 — 각 시험이 자체 스택을 띄움): `mail-attachments` 15/15(F-MA-02 · 08의 ZIP 기대값을 「폴더처럼 열림 · ⋯ 「내려받기」」로 변경), `file-download` 11/11, `chat-media-preview` 8/11(F-MP-04의 ZIP 기대값을 바꾸고 「볼 수 없는 형식」은 7z로 확인. F-MP-09는 브리프에 명시된 알려진 실패 — 공용 `node_modules` 경로에 「tiff」가 들어 있어 발생 — 이며 10 · 11은 직렬 실행이라 실행되지 않음), `folder-open` 3/4(공용 :8787 대신 자체 스택으로 실행 — F-FO-02는 수정 전 코드에서도 같은 출력으로 실패).
- 서버 단위 시험: 변경 사항과 관련된 파일(`zipRead` · `zipFolder` · `zipView` · `openPlan` · `mailAttachments` · `folderView` · `fileSniff` · `i18n-dictionary` · `tiff`) 72/72. 전체 묶음 결과는 아래 「서버 단위 시험 전체」.
- 공유 폴더 원문 경로의 권한 확인을 한곳(`lib/folders/readThrough.js`)으로 분리했다(같은 코드 — 동작 변화 없음). `file-download`(폴더 미리보기 · 내려받기)와 F-ZIP-05 · 07이 해당 경로를 거친다.

### 서버 단위 시험 전체

`node --test --test-concurrency=1 --test-timeout=180000`(`NODE_PATH` 로 `word-extractor`), 서버 브라우저를 실제로 띄우는 `agentBrowser*` · `browser*` 파일은 뺐다(이번 변경과 닿지 않고, 다른 작업의 녹화 · 시험과 한 기계에서 겹치면 멈춰 섰다 — 첫 전체 실행이 `browser-queue-answers` 에서 한 시간 넘게 멈춤). 3035개 중 통과 2996 · 실패 18 · 취소 1 · 건너뜀 20. 실패는 모두 고치기 전 코드(origin/main af18f11c)에서도 같은 이름으로 실패한다: 불러올 때 실패하는 파일 10개(`backgroundColorStore` · `chatAgentPick` · `eventStream` · `legacyOffice` · `projectFolderRef` · `projectForkMining.integration` · `projectHandoverMining.integration` · `projectMining.integration` · `review` · `scheduleTenant.integration` — browser-download-names 기록과 같음), FFO-L3, PM-I-23, 「근거: 주인은 제목 · 원문을 …」, 「스킬 시험 단계(.skill-evals) …」, 「에이전트 연결: 일시 실패 …」, 「정리된 메일: 폴더의 사본 …」, 그리고 RV-I-11 · PS-U-04 · PP-I-30(세 파일을 고치기 전 코드에서 다시 돌려 같은 실패를 확인). 이번 변경으로 새로 생긴 실패는 없다.

## 에이전트가 ZIP을 읽는가

변경하지 않았다. 「에이전트에게 맡기기」 · 「이 첨부로 묻기」는 지금도 ZIP 파일을 그대로 전달한다(작업 공간이 이 서버에 있으면 경로, 아니면 30분간 유효한 비공개 서명 주소 — 공개 사본 없음). 에이전트 샌드박스 이미지는 `python:3.13-slim`이므로 `zipfile`로 풀 수 있다. 다만 파이썬 `zipfile`은 UTF-8 표시가 없는 이름을 CP437로 읽어 CP949 한글 이름이 깨진다(`metadata_encoding='cp949'`로 열면 올바르게 읽힌다). 턴의 파일 줄에 올바르게 읽은 목록을 함께 제공하거나 목록 · 항목 읽기를 도구로 제공하는 일은 후속 후보로 남긴다(실제 에이전트로는 확인하지 않음 — 공용 deepagents를 호출하지 않음).

## 「공유 폴더에 풀기」

추가하지 않았다(후속 후보). 편집 권한 확인, 같은 이름의 파일 처리, 한 번에 커밋할 크기 · 개수 한도, 비밀 파일 규칙, 색인을 함께 정해야 하므로 이번 변경의 범위를 넘는다. 경로 규칙(경로 탈출 · 절대 경로 · 링크 차단)은 그때 그대로 사용한다.

## 중복 변경

- 열린 PR #248 · #249 · #250 · #251과 변경한 파일이 겹치지 않는다(`CHANGELOG.md` · `e2e/README.md`는 같은 위치에 글을 추가한 경우 — 충돌이 나면 모두 남기면 된다). 카탈로그 번호는 §157.
- `src/i18n/ko-en.json`에 영어 단어를 추가했다(`scripts/i18n-add.py`).
- 검수 요청의 archive 미리 보기에서 본 스펙 `chat-media-preview`의 기존 요구사항 「TIFF · 팩스 파일도 …」이 걸렸다. 첫 문단이 배경 설명이라 SHALL 이 그 문단에 없었다(본 스펙만 검증해도 걸리는 기존 문제). 이 change 의 `chat-media-preview` 델타에 그 요구사항을 MODIFIED 로 넣어 SHALL 문단을 앞으로 옮겼다. 내용과 시나리오는 그대로다.

## 사람이 확인할 사항

- 실제 휴대폰 기기(Android Chrome · iOS Safari)에서 실제 메일의 ZIP(광고 알림의 리드 CSV 묶음) — 목록 · CSV · PDF.
- 운영 환경(서버 파드 여러 대 · `/tmp` emptyDir)에서 캐시 크기와 정리, 큰 ZIP(수십 MB)을 처음 여는 데 걸리는 시간.
- 휴대폰에서 ZIP 안의 PDF를 열면 이음오피스의 「미리보기」(쪽 그림) 칸이 열린 상태라 페이지가 작게 보인다(영상 녹화 중 발견 — 편집기 쪽 동작, 이번에는 수정하지 않음).

## 영상 요청

- 영상 · 2026-12-09 17:03 · 제작 중 · 에이전트가 녹화

## 영상

- 데모(대역 — 메일은 가짜 Gmail이 반환한 시연용 가상 메일이며, 실제 광고 플랫폼의 메일이 아님. Lite 서버 · 화면(작업 트리 빌드본, vite preview) · 개발 DB · 저장소 · 서버의 ZIP 읽기 · 이음오피스 PDF 편집기는 실제이며, 모델 · deepagents는 호출하지 않음): https://youtu.be/hV50-ZpCY6w (1:09, 일부 공개). 휴대폰 390에서 Home 「검토」 카드 → 메일 시트의 「가나정밀 리드 자료.zip」 → 폴더 형태의 목록(견적 · 도면 폴더 먼저, 파일 4개, 맥이 넣은 숨은 파일 1개 제외) → 리드 목록 CSV 표 → 견적 › 견적서.pdf(이음오피스, 「보기 전용」, 비공개 서명 주소 `zip/…`) → 경로를 눌러 맨 위로 이동 → 닫으면 메일 시트로 돌아감. PC 1280에서 공유 폴더 「가나정밀 영업」의 `자료/가나정밀 리드 자료.zip` 미리보기 안에서 폴더 형태로 탐색 → CSV, 「보안 점검 묶음.zip」의 「암호가 걸린 압축 파일이에요」 · 「열지 않는 항목 1개」(`../../밖으로.sh`) · 압축 폭탄 항목의 차단 이유 · 암호 항목을 열면 「암호가 걸려 있어 열 수 없어요」.
- 구현 설명: https://youtu.be/Ypoe-uIddSo (2:42, 일부 공개). 문제(사용자 휴대폰 화면을 다시 그림), 원인(여는 쪽 세 곳 · jszip), 구성(새로 만들거나 수정한 파일), 읽는 방법(끝 레코드 · 중앙 디렉터리 · 항목 하나, 한도 표, 한글 이름 판별 순서), 흐름(요청마다 원본 권한 확인 · 서명 경로), 결정 사항과 제외 사항을 정리한 표, 시험 사진(휴대폰 · PC · 안전), 시험 표와 시험하지 않은 사항.
- 스펙 증거: `openspec/specs/zip-folder/e2e/results/zip-folder-demo-ko-frame-01~06.webp`(01 메일 시트의 ZIP 칩 · 02 폴더 형태의 목록 · 03 CSV 표 · 04 견적서 PDF(이음오피스 보기 전용) · 05 PC 공유 폴더 미리보기 안의 CSV · 06 안전 — 암호 알림 · 열지 않는 항목)
- 데모 버전(rec/run.json): Lite fa30db1c(+ 미커밋 ZipSheet 배경 수정) · 포트 BFF 9301 · 화면 5701 · 이음오피스 5705 · 대역 Gmail 9306 · 테넌트 zip-folder-demo · 계정 pro-rt-zip-folder-a@uengine.org(윤가람) · PDF 사본은 비공개 서명 주소 · 읽기 전용 확인 · 휴대폰 시트 폭 390 · 가로 넘침 없음 · 페이지 오류 0 · 삭제 후 남은 행 · 저장소 파일 0
- 녹화 중 발견한 사항(코드는 수정하지 않음): 휴대폰 390에서 ZIP 안의 PDF를 이음오피스로 열면 편집기의 「미리보기」(쪽 그림) 칸이 열린 상태여서 페이지가 28%로 작게 보인다. 데모에서는 「패널 접기」를 눌러 53%로 표시했다(편집기가 선택을 기억하므로 한 번 접으면 다음부터 접힌 상태로 열림).
- 제작 파일 삭제 · 2026-12-09 18:36 · 11곳 · 83.9MB — 두 편 모두 업로드하고 oEmbed 200을 확인한 뒤 지웠다(드라이브로 옮기지 않음): `pgpt-pro/demo/product/zip-folder-demo-ko/` · `pgpt-pro/demo/product/zip-folder-explain-ko/` · `pgpt-pro/demo/explain/`의 `diagrams/zip-folder-ko-*.html` · `extra/zip-folder-ko-*.png` · `narration/zip-folder-ko/` · `preview/zip-folder-ko/` · `out/00-zip-folder-ko.*` · `scripts/zip-folder-ko.json`, 업로드 화면 사진 `chapters/capture/yt/product-zip-folder-*`, 이 영상의 슬라이드 캐시 5장, 녹화 · 빌드용 scratchpad(`zip-video/`). git이 추적하는 장면 사진 · 기록은 남겼다.

## 검수 요청

- 검수 요청 · 2026-12-09 20:14
