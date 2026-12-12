# 검증 — agent-ocr-transcribe (2026-12-12 20:43 · 단계 A+B)

## 요약
이번 검토에서 읽은 것:
- change 문서: proposal, 스펙 델타 넷(chat-file-read · folder-find-open · speech-to-text · agent-page-view), design, tasks, record, 앞선 verify(20:41)
- Lite 구현: `pdfPages.js` · `slots.js` · `chatFileRead.js` · `speechFile.js`, `mcp/folders.js` · `mcp/models.js`
- 기존 스펙: chat-file-read · folder-find-open · speech-to-text · google-connect · agent-tools

앞선 검토의 ❌ 하나(folder-find-open 「문서 본문을 읽는다」와 충돌)는 고쳐졌다. 그 요구를 MODIFIED 델타로 빠짐없이 옮겼고, 「색인은 비고 에이전트 읽기는 쪽 글」로 나눴다. 남은 것은 모두 ⚠️ 다. 가장 큰 것은 둘이다.
- 「모델 무응답 · poppler 없음 → `no_text` + `view_pages` 안내」 요구가 `folder_read` 와 `chat_file_read` 의 poppler 없음 길에서 지켜지지 않는다.
- 쪽 읽기를 앱 서버 파드에서 돌리고 회사별 상한 · 줄이 없다. design 에 「위임 판단」으로 적혀 있다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 ↔ design 방향 | proposal 「What Changes」(모델이 쪽을 직접 봄 · OCR 은 마지막 수단 · 401 원인)와 델타 넷, design Goals 가 같은 말을 함 | ✅ | — |
| A1-2 | 키 거절 판단 | speech-to-text ADDED 「받아쓰기 서비스가 서버의 키를 받지 않으면…」 「판단」(모든 모델이 401 · 403 일 때만)이 TA-U-21 「한 모델만 거절」과 맞음. 코드 `speechFile.js:59-60` 도 같음 | ✅ | — |
| A1-3 | 실패할 때의 답이 요구와 다름 | chat-file-read ADDED 「그림으로 된 PDF 는…」은 「쪽을 그리지 못하거나 모델이 한 쪽도 답하지 않으면 `no_text` + `view_pages` 안내」라고 함. 실제는 둘 다 안 지켜짐: ① `folders.js:214` 는 `binary: true` · `text: null` 만 줌. ② `chatFileRead.js:96-99` 의 poppler 없음 길(예외)에서는 `unread` 가 비어 안내가 없음 | ⚠️ | 두 길에 `no_text` · `view_pages` 안내를 싣거나, 요구 범위를 좁힘 |
| A1-4 | 응답 필드 `pages` | 이름 하나가 둘로 쓰임: ADDED 「답」의 `pages` 는 전체 쪽 수(숫자), 입력 `pages` 는 쪽 범위(글). 필드도 도구마다 다름: `chat_file_read` 는 `pages` 와 `pages_total` 을 둘 다 주고, `folder_read` 는 `pages_total` 만 줌(`pdfPages.js:131`, `folders.js:212`). CR-U-10 「chat_file_read 와 같이」와 다름 | ⚠️ | 스펙을 `pages_total` 로 고치거나 두 도구의 필드를 맞춤 |
| A2-1 | 흐름: 이어 읽기 · 일부 실패 · 시간 초과 · 몰림 · 잘못된 쪽 · 권한 | 다음 시나리오가 있음: PP-U-02~05 · 07, CR-U-10, CR-U-04, TA-U-21, PV-03. F-AOT-01 은 「다시 부르지 않고 계속」 | ✅ | — |
| A2-2 | 같은 PDF 를 두 번 읽음 | design Risks 「같은 그림 PDF 를 여러 번 읽음」에 캐시를 두지 않은 까닭과 늘릴 때의 길이 있음 | ✅ | — |
| A3-1 | 권한 · 보안 | 권한은 기존 것을 그대로 씀: `chat_file_read` 는 대화 소유, `folder_read` 는 구성원. agent-page-view 는 이 실행의 작업 공간만 읽음. 키 거절 답에 주소 · 키를 넣지 않음(MUST NOT, `models.js:95` 는 정해 둔 필드만 넘김) | ✅ | — |
| A3-2 | 상한 · 줄 · 회사별 상한 | config rules.specs 는 「상한에 걸렸을 때 줄 서기 · 화면 안내」 시나리오를 요구함. PP-U-07 은 줄 없이 바로 `busy` 로 답함. 회사별 상한은 없고, 상한은 파드마다 셈. design 결정 6 에 「위임 판단」으로 까닭과 확장 길이 적혀 있음. record 「사람에게 물을 것」의 답은 아직 없음 | ⚠️ | 답이 오면 design 상태 · record 에 적음 |
| A3-3 | 저장 공간 | 쪽 그림이 체크포인트에 남음(20쪽 ≈ 1~2MB). `offload_binary_content` 를 켤 기준(크기)이 없음 | ⚠️ | 「결과」의 지켜볼 것에 체크포인트 크기 기준을 더함 |
| A3-4 | 공개 저장소 | `record.md:9` 에 로컬 절대 경로(`/Users/…`)가 아직 있음. proposal:12-14 의 운영 캡처 링크에 고객 정보가 있는지는 확인 못 함 | ⚠️ | 경로를 지우고, 캡처 공개 범위를 확인 |
| A3-5 | 다국어 · 설정 | 새 답 문구가 모두 `L(ko, en)` 임. 새 환경 변수가 없음(`PDF_PAGES` 는 코드 상수). `PRO_LLM_MODEL` 은 `server/.env.example:36` 에 있음 | ✅ | — |
| A4-1 | MODIFIED 를 빠짐없이 옮겼는지 | 셋 다 빠짐없음: chat-file-read 「이 대화방에 올라온 파일은…」(본문과 CR-U-01~08, 바뀐 곳은 「돌려주는 것」과 CR-U-08 `pages`), speech-to-text 「채팅 에이전트는 첨부된 녹음…」(본문과 시나리오 9개, 「실패」에 `key_refused` 만 더함), folder-find-open 「문서 본문을 읽는다」(본문과 시나리오 5개, 단서 하나와 CR-U-10 을 더함) | ✅ | — |
| A4-2 | folder-find-open 과의 충돌(앞선 ❌) | MODIFIED 델타가 생김: 「색인 · 문서 카드에는 쓰지 않는다」, chat-file-read 요구를 참조함 | ✅ | — |
| A4-3 | google-connect 의 같은 실패 길 | google-connect 는 그림 슬라이드 · 스캔 PDF 에 「글이 없다고 알린다」(spec.md:173). `drive_read` · `gmail_attachment_read` 는 그대로 빈손이고, proposal 「범위 밖」에 적혀 있지 않음 | ⚠️ | 「범위 밖」에 까닭을 적거나 후속 change 로 둠 |
| A4-4 | 비슷한 실패의 코드가 다름 | 모델이 답하지 않을 때: 그림 파일은 `unreadable`(CR-U-05), 그림 PDF 는 `no_text`(PP-U-05) | ⚠️ | 다르게 둔 까닭을 한 줄 적음 |
| A4-5 | 스펙에 경로 · 도구 이름 | 델타 본문에 `openspec/changes/…/research/compare.md`(아카이브하면 깨짐), 「design.md 와 record.md」, `pdftoppm` 이 있음. config rules.specs 「파일 경로를 쓰지 않는다」에 어긋남 | ⚠️ | 경로는 design 으로 옮김 |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에 이 change 만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 동시 실행 상한 재사용 | `lib/slots.js` 하나를 `speechFile.js` 와 `pdfPages.js:87-96` 이 함께 씀. 두 번째 구현이 없음 | ✅ | — |
| B1-2 | 추출 · 모델 호출 · 오류 재사용 | 다시 쓴 것: `indexer.js extract`(pdftotext · 쪽 수), `llm.js chat`, `publicError`(`models.js:95`), 이미지에 있는 poppler. `LOOK_PAGES` 는 여러 쪽용 지시문으로, 그림 `LOOK`(`chatFileRead.js:42`)과 규칙은 같고 문장만 다름 | ✅ | — |
| B1-3 | 쪽 읽기를 다른 PDF 도구에 쓰지 않음 | google 쪽 PDF 읽기는 `readPdfPages` 를 쓰지 않음(A4-3 과 같은 지적) | ⚠️ | 후속 change 에서 같은 모듈을 씀 |
| B1-4 | deepagents 재사용 | design 은 `read_file_media_result` · 거절 대체 · PyMuPDF · `validate_path` 를 다시 쓴다고 함. 작업 폴더 밖이라 확인 못 함 | ⚠️ | deepagents#21 검토 때 확인 |
| B2-1 | 기존 계약 · 책임 | 글이 있는 PDF 는 모델을 부르지 않음(AOT-I-02). 그림 · 녹음 길은 그대로임. 색인 본문은 바꾸지 않음. 상태를 두 곳에서 다루지 않음 | ✅ | — |
| B2-2 | `folder_read` 의 그림 PDF 판단 | 색인 본문(`row.body`)이 있으면 쪽 수 없이 1쪽 기준(10글자)으로 판단함(`folders.js:207-210`). 쪽 번호만 있는 큰 스캔 PDF 를 놓칠 수 있음 | ⚠️ | 그때도 쪽 수를 구해 판단 |
| B3-1 | 뜻을 코드로 읽는지 | 판단은 모두 구조로 알 수 있는 것임: `picturePdf`(글자 수), `pickPages`(인자의 꼴), `keyRefused`(HTTP 코드), `BINARY` · `DOC`(확장자). 사람 말이나 답의 뜻을 정규식 · 낱말로 읽는 코드는 없음 | ✅ | — |
| B3-2 | 무거운 일의 자리 · 회사별 상한 · 줄 | 헌법(작업 파드 · 회사별 상한 · 줄)과 다름. design 결정 6 에 「위임 판단」으로 까닭과 확장 길이 있음 | ⚠️ | A3-2 와 같음 |
| B3-3 | design 형식 | 다음이 모두 있음: 머리말, Context, Goals / Non-Goals, 결정마다 「선택하지 않은 안」, classDiagram, sequenceDiagram 둘, 배포 flowchart, 「여러 사용자 · 여러 대일 때」, Risks, 결과. 머리말 스펙 목록에 folder-find-open 이 반영됨 | ✅ | — |
| B4-1 | 요구와 설계의 짝 | 결정 1·2 ↔ agent-page-view, 결정 3·6 ↔ chat-file-read ADDED · folder-find-open, 결정 4 ↔ speech-to-text ADDED, 결정 5 ↔ 스킬. 실패 길(A1-3)은 설계에는 맞지만 코드와 다름 | ⚠️ | A1-3 과 함께 고침 |
| B4-2 | tasks 와 델타 | tasks 4.1 은 델타를 「chat-file-read · speech-to-text · agent-tools」라 함. 실제는 agent-page-view · folder-find-open 이고 agent-tools 델타는 없음. 실제 모델 평가(AOT-EV-01 · eval_view_pages)는 돌리지 않음 | ⚠️ | 4.1 을 고치고, 실제 모델 평가는 오케스트레이터가 돌린 뒤 record 에 적음 |
| B4-3 | 스킬 `media-reading` | SKILL.md 내용(순서 · `retry: false`)을 작업 폴더 밖이라 확인 못 함 | ⚠️ | deepagents#21 검토 때 확인 |

## 고칠 것
없음

## 사람에게 물을 것
없음. 쪽 읽기를 어디서 돌릴지(앱 서버 파드인지, 작업 파드 + Redis 상한 · 줄인지)는 design 결정 6 에 「위임 판단」으로 까닭과 함께 적혀 있다. record 「사람에게 물을 것」으로 이미 오케스트레이터에게 넘겨 답을 기다리고 있다.

판정: 통과

<!-- spec-check · 2026-12-12 20:43 · 단계 all · 모델 opus · 105초 · docs=cda6422e3ed7b548 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
