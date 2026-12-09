# 작업 — zip-as-folder

계획 검토 없이 바로 구현한 변경이다(사용자가 방법을 맡김). 스펙 델타와 design.md는 구현에 맞춰 함께 작성했다. 완료한 항목은 표시했다.

## 1. 현재 처리 경로와 재현

- [x] 1.1 「앱 안에서 열지 않는 형식이에요」가 표시되는 곳 확인: 메일 시트의 첨부 칩(서버 계획 `download`), 메신저의 메일 첨부 카드 · 메일 카드, 채팅 파일 카드(여는 규칙 `link`), 공유 폴더 미리보기(「미리 볼 수 없는 형식이에요」)
- [x] 1.2 서버의 jszip이 목록 생성 · 압축 풀기에 적합하지 않은 이유 확인(전체를 메모리에 올림, 암호 항목이 있으면 전체 거부, 압축을 푸는 도중에 크기를 기준으로 중단할 수 없음) — design 결정 1
- [x] 1.3 에이전트가 ZIP을 받는 경로 확인: 「에이전트에게 맡기기」 · 「이 첨부로 묻기」는 ZIP 파일을 그대로 전달(작업 공간 경로 · 비공개 서명 주소), 샌드박스는 파이썬 이미지 — design 결정 8
- [x] 1.4 수정 전 코드(origin/main)에서 F-ZIP-00으로 「열기 없음」 기록(PC 1280 · 휴대폰 390)

## 2. 서버

- [x] 2.1 중앙 디렉터리만 읽어 목록 생성 · 항목 하나 풀기(저장 · deflate, ZIP64, 유니코드 경로 필드), 이름은 바이트로 판단(UTF-8 표시 → 올바른 UTF-8 → CP949 → Latin-1) — 「한글 이름은 깨지지 않는다」
- [x] 2.2 안전: 경로 탈출 · 절대 경로 · 제어 문자 · 링크 · 암호 · 지원하지 않는 방식 · 항목 크기 · 압축 비율(해당 항목만), 항목 수 · 풀린 크기의 합 · 손상(전체), 압축을 풀 때 센 바이트 · CRC — 「압축 폭탄 · 경로 탈출 · …」
- [x] 2.3 세 원본(메일 첨부 · 파일 카드 · 공유 폴더 파일)을 기존 권한 확인을 거쳐 조회하기, 공유 폴더 원문 경로의 권한 확인을 한곳으로 분리해 함께 사용하기 — 「볼 수 있는 사람은 원본을 볼 수 있는 사람과 같다」
- [x] 2.4 임시 캐시(압축 파일 한 벌 · 연 항목만 · 20MB를 넘는 항목은 풀면서 전송), 정리(60분 · 1GB · 오래된 것부터 · 읽는 중인 항목 제외), 이음오피스용 비공개 사본과 정리 — 「목록은 중앙 디렉터리만 …」
- [x] 2.5 API `POST /api/zip/list` · `/link` · `/editor`, `GET /api/zip/raw`(서명 · 만료 · 구간 요청 · nosniff · sandbox · `Content-Disposition` #238 규칙)
- [x] 2.6 메일 첨부의 계획에 `zip` 추가(소유자 · 대화방 공유) — 「첨부를 누르면 알맞은 도구로 열린다」

## 3. 화면

- [x] 3.1 폴더처럼 보여 주는 부분(경로 · 폴더 · 파일 · 이유 · 열지 않는 항목 · 암호 알림)과 안의 파일 보기(공유 폴더 미리보기의 형식별 보기, 글은 UTF-8이 아니면 CP949)
- [x] 3.2 앱 전체의 ZIP 시트(휴대폰은 화면 전체 · PC는 오른쪽 패널, Esc는 파일부터 닫기) — 메일 시트 · 메신저 메일 첨부 · 채팅 카드 · 메신저 공유에서 사용
- [x] 3.3 공유 폴더 미리보기 안에 같은 보기 사용, 폴더 형식 표에 `zip` 추가(작업실 · 회의 화면에서 ZIP을 글로 읽지 않도록 처리)
- [x] 3.4 메일 시트 ⋯ 「내려받기」 안내 문구(ZIP은 「이 파일을 내려받아요」), 칩 · 카드의 ZIP 표시, 영어 사전

## 4. 시험

- [x] 4.1 단위 ZIP-U-01~08(`server/test/zipRead.test.js`) 8/8
- [x] 4.2 단위 ZIP-U-09~14(`server/test/zipFolder.test.js`) 6/6 — 캐시 · 한도 · 권한(대역 원본) · 서명 · 정리 · 편집기 사본
- [x] 4.3 단위 ZIP-U-15(`openPlan.test.js`) · ZIP-U-16~19(`zipView.test.js`)
- [x] 4.4 통합 MA-Z1 · MA-Z2(`mailAttachments.integration.test.js` — 실제 DB · 저장소, 대역 Gmail): 소유자 · 다른 사용자 · 대화방 공유 · 공유 철회
- [x] 4.5 Playwright F-ZIP-01~07(`e2e/tests/feature/zip-folder.spec.js`, PC 1280 · 휴대폰 390 밝은 · 밤 테마) 7/7, 화면 사진 `openspec/specs/zip-folder/e2e/results/`
- [x] 4.6 관련 기능 회귀: `mail-attachments` 15/15 · `file-download` 11/11 · `chat-media-preview` 8/11(F-MP-09 알려진 실패) · `folder-open` 3/4(수정 전에도 같은 실패) · 서버 단위 · `vite build` — record.md 「회귀」

## 5. 문서

- [x] 5.1 스펙 델타 `zip-folder`(신규) · `mail-attachments` · `chat-media-preview`(`openspec validate zip-as-folder --strict`)
- [x] 5.2 design.md(ADR, Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 5.3 설정 표: `server/.env.example` · `install/docker-compose.yml` · `install/README.md` 「ZIP 을 폴더처럼 열기 — 한도와 임시 캐시」 · 튜토리얼 설치 장(홈페이지 브랜치 `publish/zip-as-folder`, `deploy.json`)
- [x] 5.4 CHANGELOG
- [x] 5.5 카탈로그 §157(`e2e/README.md`)
- [x] 5.6 한국어 문서 윤문(codex astra)
- [x] 5.7 데모 · 구현 설명 영상(일부 공개) → record.md 「영상」, 제작 파일 삭제

## 6. 후속 후보(이번에는 진행하지 않음)

- [ ] 6.1 「공유 폴더에 풀기」 — 편집 권한 · 같은 이름의 파일 처리 · 커밋 한도 · 비밀 파일 규칙 · 색인(design 결정 8)
- [ ] 6.2 에이전트 턴의 파일 줄에 ZIP 목록(올바르게 읽은 한글 이름)을 함께 제공하거나 목록 · 항목 읽기 도구 제공 — 파이썬 `zipfile`이 CP949 이름을 CP437로 읽는 문제
- [ ] 6.3 7z · rar · tar.gz
