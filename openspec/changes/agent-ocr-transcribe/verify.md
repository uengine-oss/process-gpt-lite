# 검증 — agent-ocr-transcribe (2026-12-12 20:26 · 단계 A+B)

## 요약
proposal, 스펙 델타 셋(chat-file-read · speech-to-text · agent-page-view), design, tasks, record와 앞선 verify.md(20:19)를 읽었습니다. 이것을 Lite 구현(`server/lib/pdfPages.js` · `slots.js` · `chatFileRead.js` · `mcp/folders.js` · `speechFile.js` · `mcp/models.js`)과 기존 스펙(chat-file-read · speech-to-text · folder-find-open)에 맞춰 봤습니다. deepagents 저장소는 작업 폴더 밖이라 열 수 없었습니다.

앞선 검증의 고칠 것 3개는 모두 반영됐습니다.
- 한 쪽도 못 읽으면 `no_text`를 돌려줍니다.
- 동시 실행 상한을 공통 모듈 `lib/slots.js` 하나로 모았습니다.
- 앱 서버에서 돌리는 까닭을 design 결정 6에 「위임 판단」으로 적었습니다.

남은 지적은 모두 ⚠️입니다. 가장 큰 것은 둘입니다.
- `folder_read`와 「poppler 없음」 경우에, 스펙이 말한 `view_pages` 안내(그리고 `folder_read`의 `no_text`)가 없습니다.
- 기존 스펙 folder-find-open 「문서 본문을 읽는다」의 스캔 PDF 문장과 이번 동작이 어떻게 이어지는지 적혀 있지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 방향 | proposal 「What Changes」(모델이 쪽을 직접 봄 · OCR은 마지막 수단 · 401 원인 가리기)와 세 델타 · design Goals가 같은 말을 함 | ✅ | — |
| A1-2 | 한 쪽도 못 읽을 때(앞선 ❌) | chat-file-read ADDED 「그림으로 된 PDF…」 PP-U-05는 `no_text`를 말함. `chatFileRead.js:94-102`는 `read_pages`가 비면 옛 답(`no_text`)과 안내로 감. `chatFileRead.test.js:200-207`은 실제 `readPdfPages`로 확인함 | ✅ | — |
| A1-3 | 받아쓰기 키 거절 판단 | speech-to-text ADDED 「판단」(모두 401·403일 때만, 404·5xx는 `failed`)과 `speechFile.js:59-60 keyRefused`가 같음 | ✅ | — |
| A1-4 | 두 저장소를 따로 배포할 때 안내가 맞는지 | Lite의 `no_text` 안내는 `view_pages`를 가리킴(`pdfPages.js:135`). 그런데 record 「묶인 PR」은 Lite만 나가도 된다고 함. 이때 없는 도구를 가리키게 됨 | ⚠️ | record의 배포 순서에 「Lite 안내의 view_pages는 deepagents가 나가야 맞다」를 더함 |
| A2-1 | 실패 · 몰림 · 잘못된 쪽 · 이어 읽기 | PP-U-02~05 · 07, CR-U-10, TA-U-21(한 모델만 거절), PV-03(없는 파일 · 암호 · 형식) | ✅ | — |
| A2-2 | 못 읽었을 때 `view_pages` 안내 | ADDED 본문은 「쪽을 그리지 못했거나 모델이 한 쪽도 답하지 않으면 `no_text`, `view_pages`로 볼 수 있다고 알린다」고 함. 실제는 다름: ① `chat_file_read`의 poppler 없음 경우(`chatFileRead.js:96-99`)는 `unread`가 비어 안내가 없음. ② `folder_read`(`mcp/folders.js:86-95, 214`)는 두 경우 모두 `binary: true`, `text: null`로 돌려주고 `no_text`도 안내도 없음. CR-U-10 시나리오는 성공과 `bad_pages`만 다룸 | ⚠️ | 두 길에서 모두 `no_text`와 `view_pages` 안내를 싣거나, 스펙을 「chat_file_read에서 모델이 답하지 않을 때만」으로 좁힘. CR-U-10에 실패 경우를 더함 |
| A2-3 | 같은 PDF를 여러 번 읽음 | design Risks 「같은 그림 PDF를 여러 번 읽음」에 캐시를 두지 않은 까닭과 늘릴 때의 길이 있음 | ✅ | — |
| A3-1 | 권한 · 보안 | 읽기 권한은 기존 `chat_file_read`(`callerOf` · `ownRoomPath`)와 `folder_read`(구성원)를 그대로 씀. 키 거절 답에 주소 · 키를 넣지 않음(MUST NOT). agent-page-view는 이 실행의 작업 공간만 읽음 | ✅ | — |
| A3-2 | 상한 · 줄 · 회사별 상한 · 「준비 중」 | config rules.specs는 상한에 걸렸을 때 줄과 화면 안내 시나리오를 요구함. PP-U-07은 바로 `busy`이고 회사별 상한이 없음. design 결정 6에 「위임 판단」으로 까닭과 늘릴 때의 길(작업 파드 · Redis)이 적혀 있음. record 「사람에게 물을 것」의 답은 아직 기록되지 않음 | ⚠️ | 사람의 답(가 · 나 · 다)이 오면 record와 design 상태에 적음 |
| A3-3 | 저장 공간 | 쪽 그림이 체크포인트에 남음(20쪽 ≈ 1~2MB), `offload_binary_content`는 꺼져 있음. design 「여러 사용자」에 적혀 있음 | ⚠️ | 켜는 기준(크기 · 지표)을 「결과」의 지켜볼 것에 더함 |
| A3-4 | 공개 저장소 | 앞선 지적은 정리됨(「운영 세부는 공개 저장소에 적지 않음」, record:16). 로컬 경로 `/Users/…/deepagents-see-pages`(record:9)와 Drive 캡처 링크(proposal:12-14)가 남아 있고, 캡처 내용은 확인 못 함 | ⚠️ | 로컬 경로를 지우고, 캡처에 고객 정보가 없는지 확인 |
| A3-5 | 다국어 | 모든 답 문구가 `L(ko, en)`임(`pdfPages.js` · `speechFile.js:311`) | ✅ | — |
| A4-1 | MODIFIED 델타를 빠짐없이 옮겼는지 | chat-file-read 「이 대화방에 올라온 파일은…」: 본문과 CR-U-01~08이 모두 있고, 바뀐 곳은 「돌려주는 것」과 CR-U-08 `pages`뿐. speech-to-text 「채팅 에이전트는 첨부된 녹음…」: 본문과 시나리오 9개가 모두 있고, 「실패」에 `key_refused`만 더함 | ✅ | — |
| A4-2 | speech-to-text 기존 요구와 맞는지 | 「서버는 받아쓰기가 되는지 직접 시험…」의 「키에 모델 사용이 허용되어 있지 않다 → http-401」, 「받아쓰기가 실패하면…」의 「첫 모델 500 · 둘째 401」이 TA-U-21 「한 모델만 거절 → failed」와 맞음 | ✅ | — |
| A4-3 | folder-find-open 「문서 본문을 읽는다」 | 기존 요구는 「스캔 PDF는 오류 없이 본문이 비어 있는 것으로 처리」함. 이번에는 같은 도구 `folder_read`가 스캔 PDF의 쪽 글을 돌려줌. 이 요구를 chat-file-read 델타에만 적고, folder-find-open에는 델타도 참조도 없음 | ⚠️ | folder-find-open에 MODIFIED 델타를 두거나(색인은 비고, 에이전트 읽기는 쪽 글), 서로 참조하는 한 줄을 적음 |
| A4-4 | 비슷한 실패의 코드가 다름 | chat-file-read CR-U-05: 그림 파일에서 모델이 답하지 않으면 `unreadable`. 그림 PDF에서 모델이 답하지 않으면 `no_text`. 둘 다 「모델 무응답」인데 코드가 다름 | ⚠️ | 다르게 둔 까닭(옛 PDF 답과 맞춤)을 요구 본문에 한 줄 적음 |
| A4-5 | 같은 실패 길이 남은 도구 | `drive_read` · `gmail_attachment_read`(`google.js:422-427`, google-connect 스펙)는 그림 PDF에 아직 「글을 찾지 못했어요」만 돌려줌 | ⚠️ | 이번 범위 밖이면 proposal 「범위 밖」에 적고, 아니면 같은 `pdfPages`를 씀 |
| A4-6 | 스펙에 경로 · 구현 이름 | chat-file-read · speech-to-text 델타에 `openspec/changes/agent-ocr-transcribe/research/compare.md`(아카이브하면 깨짐), agent-page-view에 「design.md와 record.md」, 그리고 poppler `pdftotext` · `pdftoppm`이 들어 있음. config rules.specs 「파일 경로를 쓰지 않는다」에 어긋남 | ⚠️ | 경로는 design으로 옮기고, 스펙은 「서버의 PDF 도구」처럼 씀 |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*`(archive 제외)에 이 change만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 동시 실행 상한(앞선 ❌) | `lib/slots.js` 하나를 `speechFile.js:32,355`와 `pdfPages.js:18,87`이 함께 씀. `routes/folders.js:136 takeSlot`은 열쇠가 하나 더 있어 그대로 둔다고 design 「재사용한 것」에 적혀 있음 | ✅ | — |
| B1-2 | 추출 · 그림 읽기 · 실패 코드 | `indexer.js extract`, `llm.js chat`, `google.js textAnswer`(옛 `no_text` 답), `http-<상태>`, `publicError`를 다시 씀. 저장소에 PDF를 쪽 그림으로 그리는 다른 구현은 없음(Grep `pdftoppm|pdftocairo|mutool|pdf2image`). poppler는 이미지에 이미 있음(`pgpt.Dockerfile:59`) | ✅ | — |
| B1-3 | deepagents 쪽 재사용 | design은 `read_file_media_result` 표지, 거절 대체, PyMuPDF, `validate_path`를 다시 쓴다고 함. 작업 폴더 밖이라 코드는 확인 못 함 | ⚠️ | 그 PR 검토 때 확인 |
| B2 | 기존 계약 · 책임 충돌 | 글이 있는 PDF는 모델을 부르지 않음(`chatFileRead.test.js:193-195`). 그림 · 녹음 경로는 그대로. 같은 상태를 두 곳에서 다루지 않음. 위생 미들웨어는 안내 문구만 바뀜(확인 못 함) | ✅ | — |
| B3-1 | 뜻을 코드로 읽는지 | `picturePdf`(글자 수), `pickPages`(`pages` 인자의 꼴), `keyRefused`(HTTP 코드), `BINARY` · `DOC`(확장자)는 모두 구조로 알 수 있는 것임. 사람 말이나 답의 뜻을 정규식 · 낱말로 읽는 코드는 없음 | ✅ | — |
| B3-2 | 무거운 일의 자리 · 상한 | design 결정 6 「위임 판단」에 앱 서버 파드에서 돌리는 까닭, 파드별 상한, 회사별 상한 없음, 늘릴 때의 길이 있음. 헌법(작업 파드 · 회사별 상한 · 줄)과는 다름 | ⚠️ | A3-2와 같음. 사람의 답을 기록 |
| B3-3 | design 형식 | classDiagram, sequenceDiagram 둘(주 흐름 · 키 거절), 배포 flowchart, 「여러 사용자 · 여러 대일 때」, 결정마다 「선택하지 않은 안」, 머리말(결정 기록 「사용자 결정 없음」)이 모두 있음 | ✅ | — |
| B3-4 | 새 설정 값 | `PDF_PAGES`는 코드 상수라 새 환경 변수가 없음 | ✅ | — |
| B4-1 | 요구와 설계의 일치 | 결정 1·2와 agent-page-view, 결정 3·6과 chat-file-read ADDED, 결정 4와 speech-to-text ADDED가 짝을 이룸. 예외는 A2-2(design Risks 「no_text와 view_pages 안내」가 folder_read · poppler 없음 경우에는 안 됨) | ⚠️ | A2-2와 함께 고침 |
| B4-2 | tasks와 델타 | tasks 4.1은 델타를 「agent-tools」라 하는데, 실제 델타는 `agent-page-view`(새 capability)임. 4.2~4.4는 아직 열려 있고, 실제 모델 평가(AOT-EV-01, eval_view_pages)는 돌리지 않음(record 「시험」) | ⚠️ | 4.1 이름을 고치고, F-AOT-01(에이전트가 한 번만 부름)은 실제 모델 평가로 확인 |
| B4-3 | 스킬 `media-reading` | 스펙 · design에는 적혀 있지만 deepagents 저장소라 SKILL.md 내용은 확인 못 함 | ⚠️ | 그 PR 검토 때 순서와 `retry: false` 안내를 확인 |

## 고칠 것
없음

## 사람에게 물을 것
없음. 그림 PDF 쪽 읽기를 어디서 돌릴지는 design 결정 6에 「위임 판단」으로 적혀 있고, record 「사람에게 물을 것」으로 이미 물어 답을 기다리고 있습니다. 그래서 다시 묻지 않습니다.

판정: 통과

<!-- spec-check · 2026-12-12 20:26 · 단계 all · 모델 opus · 161초 · docs=ea09a6374bc38e75 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
