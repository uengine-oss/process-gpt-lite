# 작업 — download-all-large-fix

채팅으로 받은 결함 수정이다(계획 검토 단계 없음). 고치는 change 는 `lite/artifacts-download-all` 이다. 먼저 원인을 가리고, 스펙 델타와 design.md 초안을 쓴 뒤 독립 검증(spec-check)을 거쳐 구현한다. 끝낸 항목은 체크한다.

## 1. 원인 가리기

- [x] 1.1 화면 사진(2026-12-10 19:17 운영 태블릿)과 그 문구가 나오는 곳 확인 — 요청 실패 또는 받는 도중 흐름 끊김(서버가 까닭을 말한 거절이 아님)
- [x] 1.2 개발 환경에서 같은 규모(산출물 59개 · 동영상 셋 · 폴더 여러 개)로 고치기 전 코드(63aec594) 실행 — F-DLF-00(페이지 메모리 +160 MB · 탭 멈춤은 데스크톱에서 재현 안 됨) · F-DLF-01(받는 도중 파일 사라짐 → 서버가 zip 을 끊고 페이지는 「받는 중 99%」에서 멈춤) · 진단(HTTP: 첫 응답 2.35 s · 135초 읽지 않아도 끊기지 않음) → `openspec/specs/chat-artifacts/e2e/results/download-all-large-fix-before.txt`
- [x] 1.3 운영 경로의 한도 읽기(Cloudflare · 게이트웨이 · Lite 웹 nginx · Lite 서버 · `/tmp`) — design.md 「운영 경로의 한도」

## 2. 서버 (요구 「산출물을 한꺼번에 zip 하나로 내려받는다」)

- [x] 2.1 묶음 일: `POST /api/artifacts/zip/jobs` · `GET /api/artifacts/zip/jobs/:id` — 준비(크기 · 한도) · 줄(queued, 10분) · 모으기(N/M) · 묶기(%) · 다 됨 · 실패, 사람마다 만드는 것 하나(같은 묶음은 그 묶음 · 다른 묶음 409 mine) · 남기는 zip 하나(검증 A3-1), 줄 가득 409 busy
- [x] 2.2 모으기: 파일마다 끝까지 읽어 크기 확인, 실패하면 한 번 더, 그래도 실패하면 빼고 이름 — zip 은 읽어 둔 파일로만
- [x] 2.3 한도 · 임시 자리 · 남는 시간(`PRO_ARTIFACTS_ZIP_MAX_MB` · `_SPACE_MB` · `_KEEP_MINUTES` · `_QUEUE`), 동시 수는 「따로 남긴 파일」 zip 과 함께, 정리(실패 · 만료 · 다시 뜬 뒤)
- [x] 2.4 서명 주소 `GET /api/artifacts/zip/jobs/:id/file?u&exp&sig` — 메신저 미리 보기의 서명(`server/lib/team/mediaLink.js`)을 이 용도의 열쇠로 다시 씀(검증 B1-2), 403 · 410 · Range 206, 상태는 그 사람만(남 404)
- [x] 2.5 실패 기록(단계 · 순번 · 카드 id · 출처 종류 · 바이트 · 까닭 코드, 이름 · 내용 없이) — 새 길과 예전 길(`POST /api/artifacts/zip`) 모두
- [x] 2.6 설정 넷을 `server/.env.example` · `install/README.md` 에 기본값과 함께

## 3. 화면

- [x] 3.1 `useZipDownload` 의 받기를 「일 만들기 → 상태 묻기 → 서명 주소를 `<a download>`」로 — 상자 머리 · 더미 메뉴 · 오른쪽 목록 · 폴더 메뉴가 함께 바뀜
- [x] 3.2 진행 글(준비 · 차례 · 만드는 중 N/M · 묶는 중 N%) · 결과 글(내려받기를 시작했어요 · 뺀 파일 이름) · 까닭, 잠깐 닿지 않으면 30초 동안 다시 묻기
- [x] 3.3 한 · 영 사전

## 4. 시험 · 스펙 · 기록

- [x] 4.1 단위 · 통합 `server/test/artifactsZipJobs.test.js` — 임시 zip · 서명 주소 만료 · 권한(남 404) · 읽기 실패 파일 빼기 · 한도 · 정리 · 여러 요청(줄 · mine · 같은 묶음)
- [x] 4.2 Playwright `e2e/tests/feature/download-all-large-fix.spec.js` F-DLF-00~04 — 휴대폰 390 · 태블릿 1200(밤 포함) · PC 1280, 받은 zip 을 풀어 확인
- [x] 4.3 이웃 회귀: F-ADA 7/7(고친 문구 · 경로 반영), 「따로 남긴 파일」 zip(`variationSeats.review2~6`), file-download F-FD 11/11, 단위 합계 107/107 — F-ZIP-01 은 개발 DB 의 메일 금고 열쇠 문제로 실패(무관, record.md)
- [x] 4.4 `npx vite build`
- [x] 4.5 스펙 델타 `chat-artifacts`(수정 2) · `openspec validate download-all-large-fix --strict` · spec-check
- [x] 4.6 design.md 결과 · CHANGELOG · e2e/README 절 · `openspec/specs/chat-artifacts/e2e/README.md`
- [ ] 4.7 영상(데모 — 고치기 전/후 · 구현 설명), 일부 공개 → record.md 「## 영상」
