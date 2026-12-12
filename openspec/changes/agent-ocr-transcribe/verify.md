# 검증 — agent-ocr-transcribe (2026-12-12 22:35 · 단계 A+B)

## 요약
proposal · design · 스펙 델타 4개(chat-file-read · folder-find-open · speech-to-text · agent-page-view)를 읽었습니다. 기존 스펙 3개, 그리고 Lite 코드(`pdfPageJobs.js` · `pdfPages.js` · `chatFileRead.js` · `mcp/folders.js` · `speechFile.js` · SQL 086 · k8s 매니페스트)와 대조했습니다. MODIFIED 델타는 원래 요구를 빠짐없이 옮겼고, 작업 파드 · 임대 · 상한 설계도 헌법을 대체로 따릅니다.

가장 중요한 지적은 하나입니다. 작업 파드가 일거리를 돌릴 때 일거리 행에 적힌 회사(`tenant_id`)를 쓰지 않고 사람 기준으로 회사를 다시 찾습니다. 그래서 여러 회사에 속한 사람의 읽기는 회사 문맥 없이 모델을 부릅니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 델타 일관 | proposal「What Changes」(그림 PDF는 모델이 직접 보기 · OCR은 마지막 · 401 원인 가리기) ↔ agent-page-view · chat-file-read ADDED · speech-to-text ADDED | ✅ | — |
| A1 | 문서 본문 20000자와 그림 PDF 40000자 | chat-file-read MODIFIED「돌려주는 것」은 문서 20000자, ADDED「답」은 그림 PDF 40000자 | ✅ | 그림 PDF를 따로 적어 두어 모순은 없음 |
| A1 | 「실패한 일거리를 기다리던 답은 `no_text` + `view_pages`」를 `no-worker`에서는 받을 수 없음 | chat-file-read ADDED「임대」: 앱 서버는 200초 뒤 `pending`. 30분 뒤 `no-worker`로 실패한 일거리는 다시 쓰지 않음(`pdfPageJobs.js:81` — 같은 일거리로 보는 것은 진행 중과 `done`뿐). 그래서 다시 부르면 새 일거리가 생겨 또 `pending` | ⚠️ | 작업 파드가 없을 때 에이전트가 받는 것은 `pending`이 되풀이되는 것이라고 스펙 · design Risks「작업 파드가 하나도 없음」에 맞게 적기 |
| A2 | 시나리오 범위 | 같은 읽기 · 몰림(busy) · 회사 상한 · 사라진 파드 · 집는 파드 없음 · 한 쪽도 못 읽음 · 잘못된 `pages` · 다른 사람의 대화 · 키 거절과 한 모델만 거절 | ✅ | — |
| A2 | 에이전트 턴이 취소될 때 | chat-file-read ADDED에 취소 흐름이 없음. 일거리는 그대로 돌고(사람당 2개 · 200초 안) 결과는 30분 다시 씀 | ⚠️ | 「취소해도 일거리는 끝까지 돌고 결과는 다시 쓴다」 한 줄 |
| A3 | 권한 · 개인정보 | 같은 읽기를 가리는 열쇠에 사람 id가 들어감(`jobKey`, `pdfPageJobs.js:52`) → 다른 사람에게 결과가 가지 않음. RLS를 켜고 anon · authenticated 권한 회수(SQL 086). 로그에 사람 · 파일 이름 없음 | ✅ | — |
| A3 | 헌법「상한에 걸리면 줄 세우고 화면에 알린다 · 작업 파드를 띄우는 동안은 「준비 중」」 | config.yaml rules.specs. 사람별 상한은 줄 대신 곧바로 `busy`(429). 「준비 중」은 `pending`이 대신함(웜 풀은 최소 1) | ⚠️ | 사람별 상한을 줄 세우지 않고 `busy`로 돌려보내는 까닭(에이전트가 다시 부름 · MCP 300초)을 design 「위임 판단」으로 적기 |
| A3 | 운영 설정 · 문서 | `PRO_PDF_PAGES_*` 11개가 기본값과 함께 `server/.env.example:251-271`에 있음. 배포 순서는 record.md · deploy.json | ✅ | — |
| A4 | MODIFIED 옮김(chat-file-read) | `openspec/specs/chat-file-read/spec.md`「이 대화방에 올라온 파일은 다시 첨부하지 않아도 에이전트가 읽는다」 — 본문 · 시나리오 CR-U-01~08이 모두 있고, `pages`와 그림 PDF 한 줄만 더함 | ✅ | — |
| A4 | MODIFIED 옮김(speech-to-text) | `speech-to-text`「채팅 에이전트는 첨부된 녹음 · 영상의 말을 서버의 받아쓰기로 옮긴다」 — 9개 시나리오가 그대로 있고, 「실패」 줄에 `key_refused`만 더함 | ✅ | — |
| A4 | MODIFIED 옮김(folder-find-open) | `folder-find-open`「문서 본문을 읽는다」 — 원문이 다 있음. 「본문이 없으면 모델에 보내지 않는다」(문서 카드)와 「folder_read는 쪽을 모델로」 사이는 「색인 · 문서 카드에는 쓰지 않는다」로 나눔 | ✅ | — |
| A4 | agent-page-view와 기존 스펙 | specs에서 `read_file` · 위생 · 시스템 스킬을 Grep — 겹치는 요구 없음 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md` → 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 동시 실행 상한 | 받아쓰기의 것을 `server/lib/slots.js`로 꺼내 `pdfPageJobs.js:29` · `speechFile.js`가 함께 씀 | ✅ | — |
| B1 | 글 꺼내기 · 그림 읽기 | `folders/indexer.js extract`(pdftotext), 그림 읽기 규칙(LOOK) · `llm.js chat`을 다시 씀. pdftoppm은 이번에 처음 들어옴(Grep 결과 다른 사용처 없음) | ✅ | — |
| B1 | 일거리 줄 | `pro_pdf_page_jobs`는 새 테이블이지만 `driveSyncWorker.js`의 집기 · 임대 · claim 잠금 방식을 따름. 범용 줄 모듈은 Lite에 없음 | ✅ | — |
| B1 | Process GPT 본판에 같은 OCR · 쪽 읽기가 있는지 | 이 작업 트리에 본판 코드가 없음 | ⚠️ | 확인 못 함. record.md에 본판을 찾아본 결과 한 줄 |
| B2 | 상태가 두 곳에 있는지 | 일거리 상태는 DB 행 하나, 파드 안 동시 수는 지킴이(`slots`)뿐 | ✅ | — |
| B2 | tasks.md 와 실제 델타 | tasks.md 4.1「스펙 델타(chat-file-read · speech-to-text · agent-tools)」 ↔ 실제는 agent-page-view · folder-find-open | ⚠️ | tasks.md 이름 고치기 |
| B3 | 여러 회사 — 작업 파드의 회사 문맥 | `runJob`(`pdfPageJobs.js:173`)은 `asUser(job.user_id)`만 부르고 행의 `tenant_id`는 쓰지 않음. 게이트웨이 모드(매니페스트 `PRO_TENANT_FROM_HEADER=1`)의 `asTenantOf` → `soleTenantOf`(`tenant.js:77-92`)는 회사가 여럿인 사람에게 null을 돌려줌 → 회사 문맥 없이 모델 호출(회사 키 · 사용량 귀속이 어긋남) | ❌ | `withTenant(job.tenant_id, …)` 안에서 `asUser`를 돌리고, 회사 둘에 속한 사람 시험 추가 |
| B3 | 작업 파드 · 임대 · 상한 · KEDA 웜 풀 | design 결정 6, SQL 086, `claim`(advisory lock + skip locked + 회사 상한), 매니페스트 min 1 · max 5 | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram 둘 · 배포 flowchart · 「여러 사용자 · 여러 대일 때」 절이 모두 있음 | ✅ | — |
| B3 | 뜻을 코드로 읽는지 | 그림 PDF 판단은 쪽당 글자 수, `folder_read`는 확장자 `.pdf`(`mcp/folders.js:212`), 키 거절은 HTTP 상태 코드 — 모두 구조로 판단 | ✅ | — |
| B3 | 스펙에 파일 경로 | chat-file-read · speech-to-text ADDED의 `openspec/changes/agent-ocr-transcribe/research/compare.md`, agent-page-view의 「design.md 와 record.md」 — config rules.specs「파일 경로를 쓰지 않는다」 | ⚠️ | 운영 기록 문단에서 경로를 빼고 「비교 보고서」로만 |
| B3 | 공개 저장소의 비밀 | 매니페스트는 secretKeyRef만 씀. 키 문자열은 Grep에 걸리지 않음 | ✅ | — |
| B4 | 설계와 요구 일치(Lite) | 상한 2 · 50 · 4 · 2, 200초, 임대 90초 · 30초, 30분 보관, `unread` · `lease` · `no-worker`가 스펙 · design · 코드(`JOBS()`)에서 같음 | ✅ | — |
| B4 | deepagents 쪽(`view_pages` · `PageViewMiddleware` · `media-reading`) | 다른 저장소(PR deepagents#21)라 이 작업 트리에 없음 | ⚠️ | 확인 못 함. 그 PR에서 PV-01~03 시험 결과를 record.md에 |

## 고칠 것
1. 작업 파드가 일거리를 돌릴 때 행의 `tenant_id`로 회사 문맥을 세우지 않습니다(`server/lib/pdfPageJobs.js:173`). 게이트웨이 모드에서 여러 회사에 속한 사람의 읽기는 회사 문맥 없이 모델을 부릅니다. `withTenant(job.tenant_id)` 안에서 `asUser`를 돌리고, 그 경우를 시험으로 묶어 주세요.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-12 22:35 · 단계 all · 모델 opus · 134초 · docs=52ab40ba8840de00 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
