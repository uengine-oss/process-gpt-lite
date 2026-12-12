# 검증 — agent-ocr-transcribe (2026-12-12 22:42 · 단계 A+B)

## 요약
읽은 것: proposal · design · tasks · record · 스펙 델타 4개(chat-file-read · folder-find-open · speech-to-text · 새 agent-page-view), 기존 스펙 3개와 config.yaml. 바뀐 코드도 대조했습니다(`pdfPageJobs.js` · `chatFileRead.js` · `mcp/folders.js` · `speechFile.js` · `sql/086` · k8s 매니페스트 · `.env.example`).

22:38 검증의 ❌(folder_read 실패 답 · 테이블이 없을 때의 안내 · `pages` 필드)는 코드에서 고쳐졌습니다(`mcp/folders.js:88-98` · `chatFileRead.js:91-107`). 남은 것은 모두 ⚠️입니다. 그중 가장 중요한 것은 두 가지입니다.
- 줄 전체 상한 50이 모든 회사를 합쳐 셉니다. 넣을 때 회사별 상한이 없어서, 한 회사가 다른 회사의 줄을 막을 수 있습니다.
- 임대를 잃은 파드가 PDF 사본을 지울 수 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 델타 | proposal 「What Changes」(그림 PDF는 모델이 직접 봄 · 401 원인 가리기) ↔ agent-page-view ADDED · chat-file-read ADDED · speech-to-text ADDED | ✅ | — |
| A1 | 시간 한도 | chat-file-read ADDED 「기다림」 200초 < MCP 300초, 작업 파드 읽기도 200초, 넘으면 `pending` | ✅ | — |
| A1 | 「모델이 답하지 않음」을 두 코드로 알림 | MODIFIED: 그림 파일은 `unreadable`(CR-U-05) ↔ ADDED: 그림 PDF는 `no_text` + `unread`(AOT-I-11) | ⚠️ | PDF는 예전 답(`no_text`)을 유지한다는 까닭을 요구 본문에 한 줄 적기 |
| A2 | 실패 · 같은 일 두 번 · 동시에 · 회사 둘 | AOT-I-05~11 · PP-U-04/05/07 · PJ-G-01 · TA-U-21(한 모델만 거절) | ✅ | — |
| A2 | 「준비 중」 시나리오(config rules.specs) | 웜 풀 최소 1. 늦으면 `pending`(AOT-I-06) | ⚠️ | 파드가 늘어나는 동안의 `pending`이 「준비 중」이라고 시나리오에 밝히기 |
| A2 | 실패 뒤 `view_pages` 안내를 따를 수 있는가 | ADDED 「작업 공간에 받아 `view_pages`로」 ↔ 운영에서는 첨부가 작업 공간에 놓이지 않음(chat-file-read 「파일 위치 규칙은 첨부가 실제로 있는 곳을 가리킨다」). 첨부는 주소로 받을 수 있지만, `folder_read`(지식) 파일을 작업 공간에 받는 길은 확인 못 함 | ⚠️ | 지식 PDF를 작업 공간에 받는 방법을 안내 문구나 스킬 `media-reading`에 적기 |
| A3 | 권한 · 회사 격리 | 열쇠는 사람 · 내용 · 쪽 해시 + `tenant_id`. 작업 파드는 일거리의 회사 문맥에서 읽음(`pdfPageJobs.js:177`, PJ-G-01). 테이블은 RLS를 켜고 anon · authenticated 권한을 거둠(sql/086) | ✅ | — |
| A3 | 회사 사이의 공정성 | 줄 전체 50은 모든 회사를 합쳐 셈(`pdfPageJobs.js:90-92`). 회사 상한 4는 집을 때(running)만 걸림. 한 회사가 queued 50개를 채우면 다른 회사는 넣을 때 `busy`. config context는 「사람별, 회사별, 전체 상한」 | ⚠️ | 넣을 때도 회사별 줄 상한을 두거나, 전체 상한만 둔 까닭을 design 결정 6에 「위임 판단」으로 적기 |
| A3 | 운영 설정 문서 · 비밀 | `PRO_PDF_PAGES_*` 11개가 기본값과 함께 `server/.env.example:254-271`에 있음. 매니페스트는 secretKeyRef만 씀. 운영 키 세부는 record.md에 「따로 보고」로만 남김 | ✅ | — |
| A3 | 저장 공간 · 정리 | PDF 사본은 끝나면 지우고, 행은 30분 뒤 지움. sweep은 넣는 쪽과 집는 쪽 모두에서 돎(AOT-I-10) | ✅ | — |
| A4 | MODIFIED 3개를 빠짐없이 옮김 | chat-file-read 「이 대화방에 올라온 파일은…」 · folder-find-open 「문서 본문을 읽는다」 · speech-to-text 「채팅 에이전트는 첨부된 녹음…」: 원래 문장과 시나리오가 모두 있고 덧붙임만 있음. CR-U-08은 `pages`를 더함 | ✅ | — |
| A4 | 기존 스펙과 충돌 | folder-find-open 「스캔 PDF는 색인 본문이 비어 있음」은 유지하고 에이전트 읽기만 바꿈. 다른 스펙에 OCR · 시스템 스킬 · `view_pages` 규정이 없음(Grep) | ✅ | — |
| A4 | 스펙에 구현 낱말 | ADDED 본문의 `pdftotext` · `pdftoppm` · 「임시 폴더」(config rules.specs 「구현 독립」) | ⚠️ | 「PDF 글 추출 · 쪽 그림 만들기」로 바꾸기(선택) |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 동시 실행 상한 재사용 | `server/lib/slots.js`를 `speechFile.js:32` · `pdfPageJobs.js:29`가 함께 씀 | ✅ | — |
| B1 | 그림 읽기 · 추출 · 저장소 재사용 | `chatFileRead.js` LOOK · `indexer.js extract` · `privateStore.js` · `lang.js asUser` · `tenant.js withTenant`, poppler는 이미 이미지에 있음(`pgpt.Dockerfile:57-59`) | ✅ | — |
| B1 | 일거리 줄 · 임대 | `driveSyncWorker.js` · `agenda/fire.js`와 같은 방식(Postgres `skip locked` + 임대). 공통 모듈 없이 SQL을 새로 씀(design 결정 6에 까닭이 있음) | ⚠️ | 세 번째 사용처이니 공통 줄 모듈로 꺼낼지 Non-Goal로 적기 |
| B2 | 같은 상태를 두 곳에서 다룸 | 상태는 `pro_pdf_page_jobs` 하나. 같은 읽기는 부분 유일 색인 `pro_pdf_page_jobs_live`가 막음 | ✅ | — |
| B2 | 임대를 잃은 파드의 뒷정리 | `pdfPageJobs.js:187-189`: `finally`의 `dropObject`가 자기 일거리인지(`worker`) 보지 않고 사본을 지움. 다시 집은 파드가 사본을 받기 전이면 `copy-gone`이 됨 | ⚠️ | 결과 쓰기처럼 `worker=$2`로 아직 자기 일거리일 때만 지우기 |
| B2 | 사람별 상한의 경쟁 | `pdfPageJobs.js:89-99`: 세기와 넣기가 원자적이지 않음. 여러 앱 서버가 동시에 넣으면 사람당 2개를 조금 넘을 수 있음 | ⚠️ | 허용 오차로 design에 적거나, 사람 단위 advisory lock 안에서 세고 넣기 |
| B2 | KEDA 가 회사 상한에 걸린 줄까지 셈 | 매니페스트 트리거는 queued + running 전체를 셈. 회사 상한 때문에 집지 못하는 queued에도 파드가 늘어남 | ⚠️ | 비용 영향을 Risks에 한 줄 적기 |
| B3 | design 형식 | classDiagram · sequenceDiagram 2개 · 배포 flowchart · 「여러 사용자 · 여러 대일 때」 절이 있음 | ✅ | — |
| B3 | ADR 머리말 | config context 「결정 기록 D-MMDD-NN · 작업 보드 M-…」 ↔ design.md:4에는 「사용자 결정 2026-12-12」만 있고 ID가 없음 | ⚠️ | D-1212-xx와 작업 보드 ID를 붙이기 |
| B3 | 뜻을 코드로 읽음 | `picturePdf`는 글자 수(구조), `keyRefused`는 HTTP 상태(`speechFile.js:60`), 파일 판별은 바이트 · 확장자. 사람 말을 정규식으로 읽는 코드는 없음(`/줄이 찼어요/`는 시험에만 있음) | ✅ | — |
| B3 | 작업 파드 · 웜 풀 · 임대 · 회사 상한 | `claim`은 advisory lock 안에서 회사 running 수를 셈(`pdfPageJobs.js:141-161`). ScaledObject min 1 · max 5, 앱 서버는 `PRO_PDF_PAGES_WORKER=off` | ✅ | — |
| B4 | 실패 답 계약(앞 검증의 ❌) | ADDED 「실패한 일거리를 기다리던 답은 `no_text`와 `view_pages` 안내」 · 「일거리 테이블이 없거나…」 · 「답: `pages`」 ↔ `folders.js:88-98` · `chatFileRead.js:98-107`(no_text + unreadNote, `pages` 필드) | ✅ | — |
| B4 | 받아쓰기 키 거절 | 스펙 「두 모델 모두 401/403일 때만」 ↔ `speechFile.js:60` · `:310-313`(`key_refused` · `retry: false` · `first`), 도구 설명은 `mcp/models.js:38` | ✅ | — |
| B4 | Lite만 먼저 배포될 때 | Lite 답이 `view_pages`를 안내하지만 deepagents #21이 나가기 전에는 그 도구가 없음. record.md:6은 「따로 배포해도 된다」 | ⚠️ | record.md 배포 순서에 「deepagents 먼저(또는 함께)」를 적기 |
| B4 | tasks와 델타 목록 | tasks.md 4.1은 「chat-file-read · speech-to-text · agent-tools」. 실제 델타는 chat-file-read · speech-to-text · folder-find-open · agent-page-view | ⚠️ | tasks.md 4.1 고치기 |
| B4 | folder_read의 그림 PDF 판단 | 색인 본문이 있으면 `got.pages`가 없어 쪽 수를 1로 봄(`folders.js:211-214`). 쪽 번호만 든 여러 쪽 슬라이드의 판단이 틀릴 수 있음(확인 못 함) | ⚠️ | 색인 본문을 쓸 때도 쪽 수를 구해 판단하기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-12 22:42 · 단계 all · 모델 opus · 124초 · docs=e1c29b4fd3ce6b17 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
