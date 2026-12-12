# 검증 — agent-ocr-transcribe (2026-12-12 20:41 · 단계 A+B)

## 요약
읽은 것은 다음과 같다.
- change 문서: proposal, 스펙 델타 셋(chat-file-read · speech-to-text · agent-page-view), design, tasks, record, 앞선 verify(20:26).
- Lite 구현: `server/lib/pdfPages.js` · `slots.js` · `chatFileRead.js` · `speechFile.js`, `server/mcp/folders.js` · `models.js`.
- 기존 스펙: chat-file-read · speech-to-text · folder-find-open · google-connect · agent-tools.

deepagents 저장소(`view_pages` · `media-reading`)는 작업 폴더 밖이라 열지 못했다.

가장 중요한 지적은 하나다. 이번 change 로 `folder_read` 는 스캔 PDF 의 쪽 글을 돌려준다. 그런데 기존 스펙 folder-find-open 「문서 본문을 읽는다」는 「스캔 PDF 는 본문이 비어 있는 것으로 처리」라고 하고, 이 문장을 고치는 델타가 없다. 그 밖에 `folder_read` 실패 길에 `view_pages` 안내 · `no_text` · `pages` 가 없는 점이 ⚠️로 남아 있다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 델타의 방향 | proposal 「What Changes」(모델이 쪽을 직접 봄 · OCR 은 마지막 수단 · 401 원인 가리기)와 세 델타 · design Goals 가 같은 말을 함 | ✅ | — |
| A1-2 | 키 거절 판단 | speech-to-text ADDED 「받아쓰기 서비스가 서버의 키를 받지 않으면…」의 「판단」(모두 401 · 403 일 때만)이 `speechFile.js:59-60`, 시나리오 TA-U-21 「한 모델만 거절」과 같음 | ✅ | — |
| A1-3 | 실패할 때의 답이 요구 본문과 다름 | chat-file-read ADDED 「그림으로 된 PDF 는…」은 「poppler 없음 · 모델이 한 쪽도 답하지 않음 → `no_text` + `view_pages` 안내」라고 함. 실제: ① `chat_file_read` 의 poppler 없음 길(`chatFileRead.js:96-99`)은 `unread` 가 비어 안내가 없음. ② `folder_read`(`folders.js:86-95,214`)는 `binary: true` · `text: null` 만 주고 `no_text` 도 안내도 없음 | ⚠️ | 두 길에 `view_pages` 안내를 싣거나, 요구 문장을 「chat_file_read 에서 모델이 답하지 않을 때」로 좁힘 |
| A1-4 | `folder_read` 답의 필드 | ADDED 「답」은 `pages`(전체 쪽 수)를 말하고, CR-U-10 은 「chat_file_read 와 같이」라고 함. `folder_read` 는 `pages_total` 만 주고 `pages` 가 없음(`folders.js:212`) | ⚠️ | 필드 이름을 맞추거나 스펙에 `pages_total` 을 적음 |
| A2-1 | 흐름: 실패 · 몰림 · 잘못된 쪽 · 이어 읽기 · 권한 없음 | 이어 읽기 · 일부 실패 · 몰림 · `bad_pages`: PP-U-02~05 · 07. 지식 폴더: CR-U-10. 다른 사람의 대화: CR-U-04. 한 모델만 거절: TA-U-21. 없는 파일 · 암호 · 형식: PV-03 | ✅ | — |
| A2-2 | 같은 PDF 를 두 번 읽음 | design Risks 「같은 그림 PDF 를 여러 번 읽음」에 캐시를 두지 않은 까닭과 늘릴 때의 길이 있음 | ✅ | — |
| A3-1 | 권한 · 보안 | 읽기 권한은 기존 것을 그대로 씀: `chat_file_read` 는 대화 소유, `folder_read` 는 구성원. 키 거절 답에 주소 · 키를 넣지 않음(MUST NOT, `publicError` 는 정해 둔 필드만 넘김 `models.js:95`). agent-page-view 는 이 실행의 작업 공간만 읽음 | ✅ | — |
| A3-2 | 상한 · 줄 · 회사별 상한 · 여러 대 | config rules.specs 는 「상한에 걸렸을 때 줄 · 화면 안내」 시나리오를 요구함. PP-U-07 은 바로 `busy` 로 답하고, 회사별 상한은 없으며, 상한은 파드마다 셈. 이것은 design 결정 6 「위임 판단」에 까닭과 늘릴 때의 길과 함께 적혀 있음. record 「사람에게 물을 것」의 답은 아직 없음 | ⚠️ | 답이 오면 record 와 design 상태에 적음 |
| A3-3 | 저장 공간 | 쪽 그림이 체크포인트에 남음(20쪽 ≈ 1~2MB). `offload_binary_content` 를 언제 켤지 기준이 없음 | ⚠️ | 「결과」의 지켜볼 것에 체크포인트 크기 기준을 더함 |
| A3-4 | 공개 저장소 | record:9 에 로컬 경로(`/Users/…`)가 있음. proposal:12-14 의 캡처 링크 내용은 확인 못 함. 운영 값은 「공개 저장소에 적지 않음」으로 처리됨 | ⚠️ | 로컬 경로를 지우고, 캡처에 고객 정보가 없는지 확인 |
| A3-5 | 다국어 | 새 답 문구가 모두 `L(ko, en)`(`pdfPages.js` · `speechFile.js:311`) | ✅ | — |
| A4-1 | MODIFIED 델타를 빠짐없이 옮겼는지 | chat-file-read 「이 대화방에 올라온 파일은…」: 본문과 CR-U-01~08 이 모두 있고, 바뀐 곳은 「돌려주는 것」과 CR-U-08 `pages` 뿐. speech-to-text 「채팅 에이전트는 첨부된 녹음…」: 본문과 시나리오 9개가 모두 있고, 「실패」에 `key_refused` 만 더함 | ✅ | — |
| A4-2 | folder-find-open 「문서 본문을 읽는다」와 충돌 | 기존 요구는 「에이전트가 파일 내용을 읽을 때 그 본문을 돌려준다 … 스캔 PDF 는 … 본문이 비어 있는 것으로 처리」라고 함. 새 ADDED 요구는 같은 `folder_read` 가 스캔 PDF 의 쪽 글을 돌려준다고 함. folder-find-open 델타는 없음 | ❌ | folder-find-open 에 MODIFIED 델타를 둠(색인 본문은 비고, 에이전트 읽기는 쪽 글 — chat-file-read 요구를 참조) |
| A4-3 | google-connect 의 같은 실패 길 | google-connect 「…글이 없는 파일(그림만 있는 슬라이드, 스캔한 PDF)은 글이 없다고 알려야 한다」: `drive_read` · `gmail_attachment_read`(`google.js:422`)는 그대로 빈손임. proposal 「범위 밖」에는 적혀 있지 않음 | ⚠️ | 「범위 밖」에 까닭과 함께 적거나 후속 change 로 둠 |
| A4-4 | 비슷한 실패의 코드가 다름 | 그림 파일에서 모델이 무응답이면 `unreadable`(CR-U-05), 그림 PDF 에서 무응답이면 `no_text`(PP-U-05) | ⚠️ | 코드를 다르게 둔 까닭(옛 PDF 답과 맞춤)을 한 줄 적음 |
| A4-5 | 스펙에 경로 · 도구 이름 | 델타 본문에 `openspec/changes/agent-ocr-transcribe/research/compare.md`(아카이브하면 깨짐), 「design.md 와 record.md」, `pdftoppm` · `pdftotext` 가 들어 있음. config rules.specs 「파일 경로를 쓰지 않는다」에 어긋남 | ⚠️ | 경로는 design 으로 옮기고, 스펙은 「서버의 PDF 도구」처럼 씀 |
| A5 | 열린 다른 change 와 겹침 | `openspec/changes/*`(archive 제외)에 이 change 만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 동시 실행 상한 재사용 | `lib/slots.js` 하나를 `speechFile.js:355` 와 `pdfPages.js:87` 이 함께 씀. 같은 일을 하는 두 번째 구현이 없음 | ✅ | — |
| B1-2 | 추출 · 모델 호출 · 오류 재사용 | `indexer.js extract`, `llm.js chat`, `google.js textAnswer`, `publicError`, poppler(`pgpt.Dockerfile:59` — 이미 있음)를 다시 씀 | ✅ | — |
| B1-3 | 쪽 읽기를 다른 도구에 쓰지 않음 | `google.js` 의 PDF 길은 `pdfPages` 를 쓰지 않음(A4-3 과 같은 지적) | ⚠️ | 후속 change 에서 같은 `readPdfPages` 를 씀 |
| B1-4 | deepagents 쪽 재사용 | design 은 `read_file_media_result` · 거절 대체 · PyMuPDF · `validate_path` 를 다시 쓴다고 함. 작업 폴더 밖이라 확인 못 함 | ⚠️ | deepagents#21 검토 때 확인 |
| B2-1 | 기존 계약 · 책임 | 글이 있는 PDF 는 모델을 부르지 않음(AOT-I-02). 그림 · 녹음 길은 그대로임. 상태를 두 곳에서 다루지 않음 | ✅ | — |
| B2-2 | `folder_read` 의 그림 PDF 판단 | 색인 본문(`row.body`)을 쓸 때는 쪽 수(`got.pages`)가 없어 1쪽으로 보고 10글자 기준을 적용함(`folders.js:207-210`). 쪽 번호 · 머리글만 있는 큰 스캔 PDF 는 그림 PDF 로 보지 않을 수 있음 | ⚠️ | 색인 본문을 쓸 때도 쪽 수를 구하거나, 그때는 직접 꺼낸 결과로 판단 |
| B3-1 | 뜻을 코드로 읽는지 | 쓰이는 판단은 모두 구조로 알 수 있는 것임: `picturePdf`(글자 수), `pickPages`(인자의 꼴), `keyRefused`(HTTP 코드), `BINARY` · `DOC`(확장자). 사람 말이나 답의 뜻을 정규식 · 낱말로 읽는 코드는 없음 | ✅ | — |
| B3-2 | 무거운 일의 자리 · 회사별 상한 · 줄 | 헌법(작업 파드 · 회사별 상한 · 줄)과 다름. design 결정 6 에 「위임 판단」으로 까닭과 확장 길이 적혀 있음 | ⚠️ | A3-2 와 같음 |
| B3-3 | design 형식 | 다음이 모두 있음: classDiagram, sequenceDiagram 둘, 배포 flowchart, 「여러 사용자 · 여러 대일 때」, 결정마다 「선택하지 않은 안」, 머리말 | ✅ | — |
| B3-4 | 새 설정 값 | `PDF_PAGES` 는 코드 상수라 새 환경 변수가 없음 | ✅ | — |
| B4-1 | 요구와 설계의 짝 | 결정 1·2 ↔ agent-page-view, 결정 3·6 ↔ chat-file-read ADDED, 결정 4 ↔ speech-to-text ADDED, 결정 5 ↔ 스킬. 예외는 design Risks 「no_text 와 view_pages 안내」인데, `folder_read` · poppler 없음 길에서는 지켜지지 않음(A1-3) | ⚠️ | A1-3 과 함께 고침 |
| B4-2 | tasks 와 델타 | tasks 4.1 은 델타를 「agent-tools」라 하는데 실제는 `agent-page-view`. 실제 모델 평가(AOT-EV-01 · eval_view_pages)는 돌리지 않음(record 「시험」) | ⚠️ | 4.1 이름을 고치고, F-AOT-01(한 번만 부름)은 실제 모델로 확인 |
| B4-3 | 스킬 `media-reading` | SKILL.md 내용(순서 · `retry: false`)을 확인 못 함 | ⚠️ | deepagents#21 검토 때 확인 |

## 고칠 것
1. A4-2: 기존 스펙 folder-find-open 「문서 본문을 읽는다」는 「스캔 PDF 는 본문이 비어 있는 것으로 처리」라고 한다. 이번 change 로 같은 `folder_read` 는 스캔 PDF 의 쪽 글을 돌려주는데, 이 문장을 고치는 델타가 없다. folder-find-open MODIFIED 델타를 더해, 색인 본문과 에이전트 읽기(쪽 글)를 나눠 적고 chat-file-read 요구를 참조한다.

## 사람에게 물을 것
없음. 쪽 읽기를 어디서 돌릴지는 design 결정 6 에 「위임 판단」으로 적혀 있고, record 「사람에게 물을 것」으로 이미 물어 답을 기다리고 있다.

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-12 20:41 · 단계 all · 모델 opus · 121초 · docs=107f90d58536960c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
