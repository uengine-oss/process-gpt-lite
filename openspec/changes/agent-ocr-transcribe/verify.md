# 검증 — agent-ocr-transcribe (2026-12-12 22:30 · 단계 A+B)

## 요약
proposal · 스펙 델타 4개(chat-file-read · folder-find-open · speech-to-text · 새 agent-page-view) · design · tasks · record를 읽었습니다. 원래 스펙 3개와 견주었고, Lite 변경 코드도 봤습니다(`lib/pdfPages.js` · `lib/pdfPageJobs.js` · `sql/086` · `chatFileRead.js` · `mcp/folders.js` · `speechFile.js` · `slots.js` · k8s 매니페스트). MODIFIED 델타는 원래 요구를 빠짐없이 옮겼고, 헌법 형식(그림 · 여러 대 절)과 재사용도 대체로 지켰습니다.

고칠 것은 두 가지입니다.
- **일거리 정리(sweep)가 작업자 루프 안에서만 돕니다.** 그래서 작업 파드가 없으면 design 이 약속한 「30분 뒤 `no-worker`」가 일어나지 않고, 줄이 영영 막힙니다.
- **모델이 한 쪽도 답하지 않은 실패도 30분 동안 「끝난 결과」로 다시 씁니다.** 안내 문구는 「잠시 뒤 다시 부르라」고 하는데, 다시 불러도 같은 빈 결과가 돌아옵니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 스펙 · design 일치 | proposal 「What Changes」(그림 PDF는 모델이 직접 봄 · OCR 은 마지막 · 401 원인 가리기)가 agent-page-view · chat-file-read 추가 요구 · speech-to-text 「키를 받지 않으면…」으로 그대로 옮겨짐 | ✅ | — |
| A1 | 실패 결과 재사용과 「다시 부르라」 안내가 부딪침 | chat-file-read 「그림으로 된 PDF…」의 「같은 읽기: 끝난 지 30분이 안 됐으면 다시 읽지 않고 그 결과를 돌려준다」 ↔ 같은 요구의 「모델이 한 쪽도 답하지 않으면 no_text」. 코드에서 `readPdfPages`는 0쪽을 읽고도 done 이 되고(`pdfPageJobs.js` runJob), `enqueue`의 `kept` 조건이 그 결과를 30분 동안 다시 씀. 그런데 note 는 「잠시 뒤 다시 부르거나」(`pdfPages.js:118`) | ❌ | `read_pages`가 빈 결과는 재사용하지 않도록 스펙과 코드를 고치기(예: done 이 아니라 failed 로 두기) |
| A1 | tasks 와 델타 목록이 다름 | tasks 4.1 「스펙 델타(chat-file-read · speech-to-text · agent-tools)」 ↔ 실제 델타는 folder-find-open · agent-page-view(agent-tools 델타는 없음) | ⚠️ | tasks 4.1 을 고치기 |
| A2 | 기능 흐름(이름 · 쪽 고르기 · 이어 읽기 · busy · pending · 같은 읽기 · 임대 · 지킴이) | chat-file-read 시나리오 PP-U-02~05 · AOT-I-05~08 · PP-U-07, agent-page-view PV-01~03, speech-to-text TA-U-21 · F-AOT-01 | ✅ | — |
| A2 | 실패 응답 코드가 그림과 그림 PDF 사이에 다름 | 기존 CR-U-05: 그림 모델이 답하지 않으면 `unreadable` ↔ 새 요구: 그림 PDF 는 `no_text`. folder_read 는 실패하면 `binary: true`만 주고 `view_pages` 안내가 없음(`mcp/folders.js:91,216`) | ⚠️ | 코드 이름을 하나로 맞추거나 까닭을 적기. folder_read 에도 view_pages 안내 넣기 |
| A3 | 상한 · 줄 · 「준비 중」(config rules.specs) | 사람 상한은 바로 busy(줄 세우지 않음), 회사 상한만 줄에서 기다림. 작업 파드가 뜨는 동안은 `pending`으로 대신함 | ⚠️ | 받아쓰기와 같은 방식이라는 까닭을 「위임 판단」으로 design 에 적기 |
| A3 | 줄 전체 50개를 한 회사가 다 채울 수 있음 | 넣을 때는 사람 상한 · 전체 상한만 보고, 회사 상한은 집을 때만 봄(`pdfPageJobs.js:83-85`) | ⚠️ | 넣을 때도 회사별 줄 상한을 두거나, 까닭을 design 에 적기 |
| A3 | 사람 상한 검사와 넣기가 원자적이지 않음 | 개수를 센 뒤 insert 함(`enqueue`) — 같은 사람이 동시에 다른 읽기를 부르면 2개를 넘을 수 있음 | ⚠️ | 사람 단위 advisory 잠금 안에서 세고 넣기 |
| A3 | 권한 · 개인정보 | 다시 부르기는 chat_file_read · folder_read 의 접근 검사를 다시 거침. 일거리 테이블은 RLS · anon/authenticated 권한을 모두 거둠(`sql/086`). 로그에 이름 없음 | ✅ | — |
| A3 | 공개 저장소에 적힌 운영 · 개인 정보 | record.md:15 에 로컬 절대 경로(사용자 이름 포함), record.md:23 에 「운영 받아쓰기 멈춤 · OpenAI 키 거절」 운영 상태, proposal 첨부 Drive 링크(휴대폰 캡처) | ⚠️ | 경로와 링크는 비공개 위치로 옮기고, 운영 상태는 일반화하기 |
| A4 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼는지 | chat-file-read 「이 대화방에 올라온 파일은…」, folder-find-open 「문서 본문을 읽는다」, speech-to-text 「채팅 에이전트는 첨부된 녹음…」 — 원문 문장과 시나리오가 모두 남아 있고 더한 것만 있음(CR-U-08 에 `pages` 추가) | ✅ | — |
| A4 | 기존 스펙과의 충돌 | `read_file` · OCR · 시스템 스킬을 정한 기존 스펙 없음(Grep). folder-find-open 의 「색인 본문은 비움」과 새 요구의 「에이전트 읽기는 쪽 글」은 델타에서 명시적으로 나눔 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 동시 실행 상한 | 받아쓰기에 있던 것을 `lib/slots.js`로 꺼내 두 도구가 함께 씀(두 번째 구현 없음) | ✅ | slots.js:3-5 주석(「Redis 공유 수」 · pdfPages.js 가 쓴다)이 지금 구조와 다름 → 고치기 |
| B1 | 일거리 · 작업 파드 | `driveSyncWorker.js`의 skip locked · 임대 · claim 잠금, `privateStore.js`, `asUser`, process-gpt-k8s KEDA postgresql 트리거를 다시 씀 | ✅ | — |
| B1 | 그림 읽기 지시문 | `LOOK_PAGES`(`pdfPages.js:69`)가 `chatFileRead.js:42 LOOK`과 거의 같은 두 번째 지시문 | ⚠️ | 공통 문장을 하나로 묶기(여러 쪽 머리만 덧붙이기) |
| B1 | 쪽 그리기 | Lite 에는 PDF → 그림 기존 구현이 없음(Grep: mutool · pdfjs · pdftocairo 없음). deepagents 는 PyMuPDF, Lite 는 pdftoppm — 저장소와 실행 위치가 달라 design 결정 1 · 3 에 까닭이 있음 | ✅ | — |
| B2 | 상태 · 책임이 겹치는지 | 일거리 상태는 `pro_pdf_page_jobs` 한 곳. 앱 서버(off)와 작업 파드는 같은 코드 길. 색인 본문과 쪽 글은 나뉨 | ✅ | — |
| B2 | 회사 모델 · 키 | 작업 파드가 `asUser`→`asTenantOf`로 그 사람의 회사 · 키 · 언어로 부름(`lang.js:67`) | ✅ | 매니페스트의 `PRO_LLM_MODEL`을 앱 서버 값과 함께 바꾸라는 주의를 적기 |
| B3 | 뜻을 정규식 · 낱말로 판정하는지 | 그림 PDF 판단은 글자 수(`picturePdf`), 키 거절은 HTTP 코드(`keyRefused`), 형식은 확장자 · 바이트 — 모두 구조 판단. 사람 말 · 모델 답의 뜻을 읽는 코드는 없음 | ✅ | — |
| B3 | design 형식 · 여러 대 절 | classDiagram, sequenceDiagram 2개, 배포 flowchart, 「여러 사용자 · 여러 대일 때」, 고르지 않은 안 모두 있음 | ✅ | 머리말에 결정 기록 ID(D-MMDD-NN) 형식이 없음 → 더하기(⚠️ 수준) |
| B3 | 새 환경 변수 문서화 | `PRO_PDF_PAGES_*` 11개가 기본값과 함께 `server/.env.example:251-271`에 있음 | ✅ | — |
| B3 | 권한은 서버가 확인 | 일거리 id 로 결과를 바로 받는 길은 없고, 같은 도구를 다시 불러야 함(접근 검사 다시) | ✅ | — |
| B4 | 작업 파드가 없을 때 동작이 design 과 코드에서 다름 | design 「Risks」 · chat-file-read 「임대」 요구는 「30분 동안 아무도 집지 않은 일거리는 no-worker」라고 함. 그런데 `sweep()`은 작업자 `tick()` 안에서만 불림(`pdfPageJobs.js:219`, index.js 는 `workerOn()`일 때만 시작). 앱 서버가 off 이고 작업 파드도 없으면 아무도 정리하지 않음 → queued 가 남아 사람 상한(2)과 줄 전체(50)가 영구 busy | ❌ | 앱 서버(worker off)에서도 sweep 만 따로 돌리기(또는 넣는 쪽에서 오래된 queued 를 정리). 시나리오 AOT-I-06 에 「작업 파드 없음 30분 → no-worker」 확인을 더하기 |
| B4 | deepagents 쪽 구현 | agent-page-view 요구(50MB · 작업 공간 범위 · 최근 20쪽 · 위생 안내)는 다른 저장소 PR #21 에 있음 | ⚠️ | 확인 못 함 — 그 PR 리뷰에서 확인 |
| B4 | 체크포인트가 커짐 | 쪽 그림이 체크포인트에 남음(20쪽 ≈ 1~2MB). `offload_binary_content`는 꺼져 있음(design 「여러 사용자」 절) | ⚠️ | 켜는 기준(크기 · 시점)을 지켜볼 것에 더하기 |

## 고칠 것
1. **실패 결과를 30분 동안 다시 씀** — 모델이 한 쪽도 답하지 않은 결과(`read_pages` 비어 있음)도 done 으로 30분 재사용됩니다. 그런데 안내는 「잠시 뒤 다시 부르라」입니다. 빈 결과는 재사용하지 않도록 chat-file-read 「그림으로 된 PDF…」의 「같은 읽기」 조항과 `pdfPageJobs.js` enqueue · runJob 을 고칩니다.
2. **작업 파드가 없으면 정리가 일어나지 않음** — `sweep()`이 작업자 루프에서만 돌아서, 작업 파드가 없고 앱 서버가 off 이면 「30분 뒤 no-worker」(design Risks · 스펙 「임대」 조항)가 일어나지 않고 사람 · 전체 줄이 영구 busy 가 됩니다. 앱 서버에서도 sweep 을 돌리고, 시나리오로 확인합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 22:30 · 단계 all · 모델 opus · 152초 · docs=92616368aabf9a3b · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
