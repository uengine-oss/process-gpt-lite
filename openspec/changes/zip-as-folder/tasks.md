# 작업 — zip-as-folder

계획 검토 없이 바로 구현한 change다(사용자가 방법을 맡김). 스펙 델타와 design.md는 구현에 맞춰 함께 썼다. 완료한 항목에는 표시했다.

## 1. 지금의 길과 재현

- [x] 1.1 「앱 안에서 열지 않는 형식이에요」가 나오는 곳 확인: 메일 시트의 첨부 칩(서버 계획 `download`), 메신저의 메일 첨부 카드 · 메일 카드, 채팅 파일 카드(여는 규칙 `link`), 공유 폴더 미리보기(「미리 볼 수 없는 형식이에요」)
- [x] 1.2 서버의 jszip 이 목록 · 풀기에 맞지 않는 까닭 확인(전체를 메모리에, 암호 항목이 있으면 전체 거부, 푸는 도중 크기를 끊을 수 없음) — design 결정 1
- [x] 1.3 에이전트가 ZIP 을 받는 길 확인: 「에이전트에게 맡기기」 · 「이 첨부로 묻기」는 ZIP 파일 그대로(작업 공간 경로 · 비공개 서명 주소), 샌드박스는 파이썬 이미지 — design 결정 8
- [ ] 1.4 고치기 전 코드(origin/main)에서 F-ZIP-00 으로 「열기 없음」 기록(PC 1280 · 휴대폰 390)

## 2. 서버

- [x] 2.1 중앙 디렉터리만 읽는 목록 · 항목 하나 풀기(저장 · deflate, ZIP64, 유니코드 경로 필드), 이름은 바이트로(UTF-8 표시 → 올바른 UTF-8 → CP949 → Latin-1) — 「한글 이름은 깨지지 않는다」
- [x] 2.2 안전: 경로 탈출 · 절대 경로 · 제어 문자 · 링크 · 암호 · 모르는 방식 · 항목 크기 · 압축 비율(항목만), 항목 수 · 풀린 합 · 깨짐(전체), 풀 때 센 바이트 · CRC — 「압축 폭탄 · 경로 탈출 · …」
- [x] 2.3 원본 셋(메일 첨부 · 파일 카드 · 공유 폴더 파일)을 원본의 기존 확인으로 찾기, 공유 폴더 원문 경로의 확인을 한곳으로 꺼내 함께 쓰기 — 「볼 수 있는 사람은 원본을 볼 수 있는 사람과 같다」
- [x] 2.4 임시 캐시(압축 파일 한 벌 · 연 항목만 · 20MB 넘는 항목은 흘려보냄), 정리(60분 · 1GB · 오래된 것부터 · 읽는 중 제외), 이음오피스용 비공개 사본과 그 정리 — 「목록은 중앙 디렉터리만 …」
- [x] 2.5 API `POST /api/zip/list` · `/link` · `/editor`, `GET /api/zip/raw`(서명 · 만료 · 구간 요청 · nosniff · sandbox · `Content-Disposition` #238 규칙)
- [x] 2.6 메일 첨부의 계획에 `zip`(주인 · 대화방 공유) — 「첨부를 누르면 알맞은 도구로 열린다」

## 3. 화면

- [x] 3.1 폴더처럼 보는 부분(경로 · 폴더 · 파일 · 까닭 · 열지 않는 항목 · 암호 알림)과 안의 파일 보기(공유 폴더 미리보기의 형식별 보기, 글은 UTF-8 아니면 CP949)
- [x] 3.2 앱 전체의 ZIP 시트(휴대폰 화면 전체 · PC 오른쪽 패널, Esc 는 파일 먼저) — 메일 시트 · 메신저 메일 첨부 · 채팅 카드 · 메신저 공유에서
- [x] 3.3 공유 폴더 미리보기 안에 같은 보기, 폴더 형식 표에 `zip`(작업실 · 회의 화면이 ZIP 을 글로 읽지 않게)
- [x] 3.4 메일 시트 ⋯ 「내려받기」 안내 문구(ZIP 은 「이 파일을 내려받아요」), 칩 · 카드의 ZIP 표시, 영어 사전

## 4. 시험

- [x] 4.1 단위 ZIP-U-01~08(`server/test/zipRead.test.js`) 8/8
- [x] 4.2 단위 ZIP-U-09~14(`server/test/zipFolder.test.js`) 6/6 — 캐시 · 한도 · 권한(대역 원본) · 서명 · 정리 · 편집기 사본
- [x] 4.3 단위 ZIP-U-15(`openPlan.test.js`) · ZIP-U-16~19(`zipView.test.js`)
- [x] 4.4 통합 MA-Z1 · MA-Z2(`mailAttachments.integration.test.js` — 실제 DB · 저장소, 대역 Gmail): 주인 · 남 · 대화방 공유 · 거둠
- [ ] 4.5 Playwright F-ZIP-01~07(`e2e/tests/feature/zip-folder.spec.js`, PC 1280 · 휴대폰 390 밝은 · 밤), 사진 `openspec/specs/zip-folder/e2e/results/`
- [ ] 4.6 이웃 회귀: `mail-attachments` · `file-download` · `folder-open` · `chat-media-preview` · 서버 단위 전체 · `vite build`

## 5. 문서

- [x] 5.1 스펙 델타 `zip-folder`(새) · `mail-attachments` · `chat-media-preview`(`openspec validate zip-as-folder --strict`)
- [x] 5.2 design.md(ADR, Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 5.3 설정 표: `server/.env.example` · `install/docker-compose.yml` · `install/README.md` 「ZIP 을 폴더처럼 열기 — 한도와 임시 캐시」 · 튜토리얼 설치 장(홈페이지 가지 `publish/zip-as-folder`, `deploy.json`)
- [x] 5.4 CHANGELOG
- [ ] 5.5 카탈로그 §157(`e2e/README.md`)
- [ ] 5.6 한국어 문서 윤문(codex astra)
- [ ] 5.7 데모 · 구현 설명 영상(일부 공개) → record.md 「영상」, 제작 파일 삭제

## 6. 후속 후보(이번에 하지 않음)

- [ ] 6.1 「공유 폴더에 풀기」 — 편집 권한 · 같은 이름 · 커밋 한도 · 비밀 파일 규칙 · 색인(design 결정 8)
- [ ] 6.2 에이전트 턴의 파일 줄에 ZIP 목록(바르게 읽은 한글 이름)을 함께 주거나 목록 · 항목 읽기 도구 — 파이썬 `zipfile` 이 CP949 이름을 CP437 로 읽는 문제
- [ ] 6.3 7z · rar · tar.gz
