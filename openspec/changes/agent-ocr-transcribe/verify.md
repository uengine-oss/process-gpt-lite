# 검증 — agent-ocr-transcribe (2026-12-12 20:19 · 단계 A+B)

## 요약
proposal · 스펙 델타 셋(chat-file-read · speech-to-text · agent-tools) · design · tasks · record를 읽고, Lite 쪽 구현(`server/lib/pdfPages.js` · `chatFileRead.js` · `mcp/folders.js` · `speechFile.js`)과 기존 스펙을 맞춰 봤습니다. deepagents 저장소는 작업 폴더 밖이라 읽지 못했습니다.

가장 중요한 지적은 세 가지입니다.
- **스펙과 실제 동작이 다릅니다.** 스펙은 「모델이 한 쪽도 답하지 않으면 `no_text`」라고 하는데, 실제 코드는 `incomplete: true`와 빈 `text`를 돌려줍니다.
- **무거운 일을 앱 서버에서 돌립니다.** 쪽 그리기와 모델 호출을 앱 서버 파드에서 하는데, 작업 파드 원칙에 비춘 까닭이 design에 없습니다.
- **동시 실행 상한을 또 만들었습니다.** `takeSlot`을 받아쓰기 쪽에서 복사해 두 번째 구현을 만들었습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 방향 | proposal 「What Changes」(그림은 모델이 직접 보고 OCR은 마지막 수단 · 401은 원인을 가려 운영 값을 보고)와 세 델타 · design Goals가 같은 말을 함 | ✅ | — |
| A1-2 | 모델이 한 쪽도 답하지 않을 때의 결과 | chat-file-read ADDED 「그림으로 된 PDF…」 본문과 시나리오 PP-U-05는 `no_text`라고 함. 그런데 `pdfPages.js:140`은 모두 실패해도 `missing_pages`(전체) · `incomplete: true`를 싣고, `chatFileRead.js:92`는 `incomplete`이면 그 답을 그대로 돌려줌. 그래서 `no_text`가 나오지 않음. `chatFileRead.test.js:211`은 `incomplete`를 싣지 않는 가짜를 써서 이 차이를 가림 | ❌ | 스펙을 「`incomplete` · 빈 `text` · `view_pages` 안내」로 고치거나, 코드가 `read_pages`가 비면 `no_text`로 가게 고침. 실제 `readPdfPages`로 시험 |
| A1-3 | 받아쓰기 키 거절 판단 | speech-to-text ADDED 「키 거절 판단」과 `speechFile.js:59 keyRefused`가 일치함(대체 모델이 없으면 첫 코드만 봄) | ✅ | — |
| A2-1 | 실패 · 몰림 · 잘못된 쪽 · 이어 읽기 시나리오 | PP-U-02~05 · 07, CR-U-10, TA-U-21(한 모델만 거절), agent-tools(없는 파일 · 암호 · 형식) | ✅ | — |
| A2-2 | 401/403과 404가 섞인 경우 | 첫 모델이 404(모델 없음)이고 대체 모델이 401이면 키 거절이 아니라 `failed`(「잠시 뒤 다시」)가 됨. 404도 다시 불러서 나아지지 않음 | ⚠️ | 4xx 설정 오류(404 포함)도 `retry: false`로 볼지 정하고, 그 판단을 「위임 판단」으로 적음 |
| A2-3 | 같은 PDF를 두 번 읽거나 여러 사람이 읽을 때 | 그림 PDF를 부를 때마다 쪽을 다시 그리고 모델을 다시 부름(캐시 없음). 스펙 · design 모두 언급 없음 | ⚠️ | 비용 영향과 캐시를 두지 않은 까닭을 design Risks에 적음 |
| A3-1 | 권한 · 보안 | 읽는 권한은 기존 chat_file_read · folder_read 권한을 그대로 씀. 키 거절 답에 상위 서버 주소 · 키를 넣지 않음(MUST NOT). deepagents는 이 실행의 작업 공간에서만 읽음 | ✅ | — |
| A3-2 | 글자 수 한도 | 문서 본문은 20000자(MODIFIED 요구)인데, 그림 PDF는 `READ_LIMITS.chars * 2`(`chatFileRead.js:92`)와 40000자(`folders.js:89`)로 자름. 스펙에 그림 PDF 한도가 없음 | ⚠️ | ADDED 요구 「답」에 글자 수 한도를 적음 |
| A3-3 | 상한에 걸렸을 때 줄 · 화면 안내 | config rules.specs는 「상한에 걸렸을 때(줄 서기와 화면 안내)」 시나리오를 요구함. PP-U-07은 `busy` 즉시 거절뿐이고 줄 · 회사별 상한이 없음(받아쓰기 선례와 같음) | ⚠️ | B3-1과 함께 처리 |
| A3-4 | 공개 저장소에 쓴 내용 | `record.md:14-18`에 운영 호스트 · 비밀 이름(`litellm-proxy-secret`) · 서비스 키 이름 · 「키 만료」 같은 운영 상태 · 로컬 경로가 있음. proposal의 첨부 Drive 링크는 내용을 확인 못 함 | ⚠️ | 운영 값은 비공개 기록으로 옮기거나 일반 표현으로 바꿈. 캡처에 고객 정보가 있는지 확인 |
| A4-1 | MODIFIED 델타를 빠짐없이 옮겼는지 | chat-file-read 「이 대화방에 올라온 파일은…」: 원래 본문 · 시나리오 CR-U-01~08이 모두 있고, 바뀐 곳은 「돌려주는 것」의 그림 PDF와 CR-U-08의 `pages`뿐 | ✅ | — |
| A4-2 | speech-to-text 실패 문구가 두 곳에 있음 | 기존 「채팅 에이전트는 첨부된 녹음 · 영상의 말을…」의 「실패」 항목(두 모델 실패 → 까닭 `http-<상태>`)과 새 ADDED 요구가 같은 상황(두 모델 모두 401)을 따로 정함. 모순은 아니지만 겹침 | ⚠️ | 기존 요구의 「실패」 항목을 MODIFIED로 옮겨 `key_refused`를 가리키게 함 |
| A4-3 | agent-tools 스펙의 범위 | 기존 agent-tools는 「설치된 도구가 에이전트에 이어져 있는지 `/api/config`로 알린다」를 다룸. 하네스의 PDF 보기 기능은 성격이 다르고, 시나리오가 다른 저장소의 시험(`tests/test_page_view.py`)임 | ⚠️ | 새 스펙(예: `agent-media-view`)으로 두거나, 범위를 넓힌 까닭을 적음 |
| A4-4 | 스펙에 구현 경로가 들어감 | agent-tools 델타에 `core/chat/page_view.py` · `system-skills/...` · 시나리오 제목 `tests/test_page_view.py`가 있음. config rules.specs의 「모듈 경로 · 파일 경로를 쓰지 않는다」에 어긋남 | ⚠️ | 경로는 design · record로 옮기고, 시나리오 ID는 구현 이름이 없게 바꿈 |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*`에 이 change만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 그림 읽기 · 추출 · 실패 코드 재사용 | design 「재사용한 것」: LOOK 규칙 · `llm.js chat` · `indexer.js extract` · `publicError` · `http-<상태>`. `chatFileRead.js:89`와 `folders.js:210`이 같은 `picturePdf` · `readPdfPages`를 함께 씀 | ✅ | — |
| B1-2 | 동시 실행 상한이 두 번째 구현임 | `pdfPages.js:86-104 takeSlot`은 `speechFile.js:356 takeSlot`과 같은 일(한 사람 · 파드 상한, 즉시 `busy`)을 하는 복사본임. design도 「같은 꼴로」라고 적음. `routes/folders.js:136`에도 또 있음 | ❌ | 공통 상한 모듈 하나로 모아 두 곳(받아쓰기 · 그림 PDF)이 함께 씀 |
| B1-3 | deepagents 재사용 | design: `read_file_media_result` 표지 · 거절 대체 · PyMuPDF를 다시 씀. 저장소가 작업 폴더 밖이라 코드는 확인 못 함 | ⚠️ | 그 PR 검토 때 확인 |
| B2 | 기존 계약 · 책임 충돌 | 글이 있는 PDF는 모델을 부르지 않음(AOT-I-02). 녹음 · 그림 경로는 그대로. 위생 미들웨어는 안내 문구만 바뀜. 같은 상태를 두 곳에서 다루지 않음 | ✅ | — |
| B3-1 | 무거운 일을 앱 서버에서 돌림 | config context는 「문서 변환 · 오래 걸리는 작업은 앱 서버 안에서 돌리지 않는다 · 사람별 · 회사별 · 전체 상한 · 상한에 걸리면 줄」을 요구함. design 「여러 사용자 · 여러 대일 때」는 Lite 서버 파드에서 pdftoppm 최대 20쪽과 모델 최대 5번(200초)을 돌리고 파드별 메모리 상한만 둠. 원칙에서 벗어나는 까닭을 「위임 판단」으로 적지 않았고, 회사별 상한도 없음 | ❌ | 앱 서버에서 돌리는 까닭과 늘릴 때의 길(작업 파드 · Redis 상한)을 design에 적거나 구조를 바꿈(→ 물을 것 1) |
| B3-2 | 뜻을 코드로 읽는지 | `picturePdf`(글자 수) · `keyRefused`(HTTP 코드) · `.pdf` 확장자 판단은 모두 구조로 알 수 있는 것임. 사람 말 · 답의 뜻을 정규식으로 읽는 코드는 없음 | ✅ | — |
| B3-3 | design 형식 | classDiagram · sequenceDiagram 두 개(주 흐름 · 키 거절) · 배포 flowchart · 여러 사용자 절 · 「선택하지 않은 안」이 모두 있음. 머리말에 결정 기록 D-MMDD-NN이 없음 | ⚠️ | 머리말에 결정 기록 번호를 더함 |
| B3-4 | 새 설정 값 | `PDF_PAGES` 값은 코드 상수라 새 환경 변수가 없음 | ✅ | — |
| B4-1 | 요구와 설계의 일치 | 결정 1~5가 ADDED 요구 셋과 짝지어지고, tasks 2.x · 3.x와도 맞음. 예외는 A1-2(`no_text`)뿐 | ✅ | — |
| B4-2 | 스킬 `media-reading` | 스펙 · design에는 적혀 있지만 deepagents 저장소라 내용은 확인 못 함 | ⚠️ | 그 PR 검토 때 SKILL.md의 순서 · `retry: false` 안내를 확인 |

## 고칠 것
1. 모델이 한 쪽도 답하지 않을 때 스펙(`no_text`, PP-U-05 · design Risks)과 코드(`incomplete: true`와 빈 `text`, `pdfPages.js:140` · `chatFileRead.js:92`)를 맞춥니다. 시험도 가짜가 아니라 실제 `readPdfPages` 결과로 확인합니다.
2. `pdfPages.js`의 `takeSlot`은 `speechFile.js`의 것을 복사한 두 번째 구현입니다. 공통 상한 모듈 하나로 모읍니다.
3. design 「여러 사용자 · 여러 대일 때」에 다음을 적습니다.
   - 쪽 그리기와 모델 호출을 앱 서버 파드에서 돌리는 까닭(헌법의 작업 파드 원칙에서 벗어나는 것)
   - 회사별 상한이 없는 것
   - 줄 없이 `busy`로 바로 거절하는 것
   - 늘릴 때의 길
   
   모두 「위임 판단」으로 까닭과 함께 적거나, 구조를 바꿉니다.

## 사람에게 물을 것
1. 그림 PDF 쪽 읽기(pdftoppm과 회사 모델 최대 5번, 최대 200초)를 어디서 돌릴지 정해 주세요.
   - (가) 지금처럼 Lite 앱 서버 파드에서 돌립니다. 파드별 메모리 상한을 두고, 받아쓰기 도구 선례와 같습니다. 빠르게 낼 수 있지만, 파드가 늘면 전체 상한도 함께 늘고 회사별 상한이 없습니다.
   - (나) 작업 큐와 작업 파드로 옮기고, Redis로 사람별 · 회사별 · 전체 상한과 줄을 둡니다. 헌법에 맞지만 MCP 300초 안에 끝내는 설계와 비용이 늡니다.
   - (다) 이번에는 (가)로 내고, 받아쓰기와 함께 (나)로 옮기는 후속 change를 만듭니다.

판정: 고칠 것 3 · 물을 것 1

<!-- spec-check · 2026-12-12 20:19 · 단계 all · 모델 opus · 142초 · docs=6a0b7b2286aef531 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
