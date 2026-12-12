# 기록

## 묶인 PR
- Lite: uengine-oss/process-gpt-lite#279 `feat/agent-ocr-transcribe` — 그림 PDF 쪽 읽기(`chat_file_read` · `folder_read` → 작업 파드의 일거리 `server/lib/pdfPageJobs.js` · `server/workers/pdfPages.js` · 운영 SQL 086), 받아쓰기 키 거절(`key_refused` · `retry: false`), 시험 · 회귀 §182 · 스펙 · ADR · 비교 보고서
- 함께 가는 PR(companion): uengine-oss/process-gpt-deepagents#21 `feat/agent-see-pdf-pages` — 사용자가 이 change 를 Accept 할 때 병합한다 — `view_pages` · `PageViewMiddleware`(read_file 의 PDF · 그림도 쪽 그림, 사용자 메시지로) · 위생 안내 · 시스템 스킬 `media-reading` · `tests/test_page_view.py` · `tests/live/eval_view_pages.py`
- 둘은 따로 배포해도 된다: Lite 만 나가면 Lite 도구가 쪽 글을 주고(에이전트 쪽은 지금과 같음), deepagents 만 나가면 작업 공간의 PDF · 그림을 모델이 본다. 스킬 `media-reading` 의 「folder_read · chat_file_read 가 쪽 글을 주기도 한다」는 Lite 가 나가야 맞는다.

## 사용자 결정
- 2026-12-12(오케스트레이터 전달): 그림 PDF 쪽 읽기는 **이번 change 에서 작업 파드로** — 상태는 공유 저장소, 무거운 일은 KEDA 작업 파드 + 웜 풀, 임대. 앱 파드는 넣고 기다리고, 작업 파드가 pdftoppm + 모델 쪽 읽기. 서버별 동시 수는 지킴이로만. k8s 는 건드리지 않고 매니페스트를 change 폴더에 적어 보고(→ `k8s/process-gpt-lite-pdf-worker.yaml`, 오케스트레이터가 process-gpt-k8s 초안 PR · deploy.json). spec-check 20:19 의 물을 것 1 이 이것으로 풀렸다.
- 2026-12-12(오케스트레이터 전달): 받아쓰기 키 거절에 다시 부르지 않는 코드는 그대로 둔다. 운영은 아래 「운영: 새 OpenAI 키 필요」.
- 2026-12-12(오케스트레이터 전달): deepagents #21 은 사용자가 Accept 할 때 병합 — 이 change 의 함께 가는 PR.
- 위임 판단(구현자, 같은 날): Lite 에는 Redis 일거리 줄이 없어서, Lite 가 여러 서버에 나누는 일에 써 온 Postgres 행 + `for update skip locked` + 임대 + claim 잠금(`lib/driveSyncWorker.js`)과 플랫폼의 KEDA postgresql 트리거(process-gpt-k8s `keda/`)를 다시 썼다(design 결정 6).

## 위임 판단
- 2026-12-12 · 고칠 곳이 deepagents 저장소(하네스)라 그 저장소에 새 작업 트리(`/Users/uengine/uengine-platform/deepagents-see-pages`, origin/master c60be2c = 운영 이미지)로 PR 을 만들었다(병합 안 함) — proposal 「위임 판단」대로.
- 2026-12-12 · 받아쓰기 401 은 운영 설정으로 판단(아래) — 코드는 답의 모양만 고쳤고, 운영 LiteLLM · k8s 는 건드리지 않았다.
- 2026-12-12 · 묶여 있는 `pdf` 스킬(anthropics-skills — 스캔 PDF 는 pytesseract)은 바깥 저장소의 것이라 고치지 않고, 우리 시스템 스킬 `media-reading` 이 순서를 정한다.

## 받아쓰기 401 — 원인(운영 설정)
- 운영 `/lite/api/config` 의 `transcribe`(서버 자체 시험 — 같은 키 · 같은 두 모델, 도구 · MCP 를 거치지 않음)가 같은 `http-401` 이었다(2026-12-12 저녁) → 도구 코드 문제가 아니다. 회의 자막 · 입력창 받아쓰기도 같은 이유로 멈춰 있다.
- 같은 서비스 키로 채팅 모델은 답한다 → 키 자체가 아니라 LiteLLM 의 받아쓰기 모델 설정(모델별 상류 키 · 서비스 키가 쓸 수 있는 모델)이다.
- 바꿀 값은 오케스트레이터에게 따로 보고했다(운영 세부는 공개 저장소에 적지 않음). 확인: `/lite/api/config` 의 `transcribe.ok` 가 true(실패 뒤에는 1분마다 다시 시험), 배포 점검 D-STT-01~03.
- 운영: 새 OpenAI 키 필요 — 사용자에게 요청함(2026-12-12 — 오케스트레이터가 받아쓰기 모델 둘에 넣은 키도 OpenAI 가 「Incorrect API key」로 거절. 새 키가 올 때까지 운영 받아쓰기는 멈춰 있고, 도구는 `key_refused` · `retry: false`로 한 번에 알린다).

## 사람에게 물을 것(오케스트레이터 경유)
- (풀림) spec-check 20:19 물을 것 1 「그림 PDF 쪽 읽기를 어디서」 → 사용자 결정 2026-12-12 「작업 파드로」(위).

## 운영 반영(Accept 때)
- 운영 SQL: `server/sql/086_pdf_page_jobs.sql`(확인 `server/sql/verify/086_pdf_page_jobs.sql`) — 테이블 하나 · 색인 넷 · RLS, 더하기만 · 여러 번 돌려도 됨. 개발 DB(:54322)에만 두 번 적용하고 확인 질의 통과. `deploy.json` prod_sql.
- k8s(오케스트레이터 — 초안 PR): `k8s/process-gpt-lite-pdf-worker.yaml` — process-gpt-lite.yaml 에 작업 파드 Deployment(서버 이미지 · `node workers/pdfPages.js`) + KEDA ScaledObject(postgresql, queued + running ÷ 2, 1~5) 를 붙이고, 앱 서버 env 에 `PRO_PDF_PAGES_WORKER=off`. 순서: SQL 086 → 작업 파드 → 앱 서버 off. Lite 의 deploy.yml 이 작업 파드 이미지도 서버 이미지로 바꾼다(이 change 에서 한 줄 더함).
- Lite 이미지: 그대로 배포(서버 이미지에 poppler-utils 가 이미 있음 — `install/docker/pgpt.Dockerfile`).
- deepagents 이미지: PR 병합 → 이미지 → 배포 저장소의 이미지 태그(대화별 실행 파드는 유휴 정리 뒤 새 이미지).
- 받아쓰기: LiteLLM 의 받아쓰기 모델 설정(오케스트레이터 — 코드와 무관하게 먼저 해도 된다).

## 시험
2026-12-12, 이 작업 트리 · deepagents 작업 트리, 개발 DB · 로컬 저장소, BFF 는 `NODE_PATH=…/process-gpt-lite-mailatt/server/node_modules`. 실제 모델은 부르지 않았다.
- Lite 단위: `pdfPages.test.js` PP-U-01~07 7/7 · `chatFileRead.test.js` CR-U-01~10 10/10 · `speechFile.test.js` TA-U-01~21 21/21.
- Lite 통합(가짜 LiteLLM · 실제 poppler · 실제 /mcp/models): `agentOcrTranscribe.integration.test.js` AOT-I-01~04 4/4. 첫 실행은 개발 DB 가 복구 모드라 AOT-I-04 가 건너뛰어졌고, DB 가 돌아온 뒤 다시 돌려 4/4.
- (작업 파드 판, 같은 날 저녁) 통합 `agentOcrTranscribe.integration.test.js` AOT-I-01~11 11/11 — 쪽 읽기가 일거리 줄(`pro_pdf_page_jobs`, 개발 DB 에 sql/086)을 거치고, AOT-I-09 는 `server/workers/pdfPages.js` 를 다른 프로세스로 띄워 그 프로세스가 집어 읽고 SIGTERM 에 0 으로 끝나는 것까지. 단위 · 이웃 회귀(`speechFile` · `modelsMcp` · `transcribeSelfTest` · `folderEditRead` · `agentTools` · `pdfPages` · `chatFileRead`) 78/78. 게이트웨이 모드 `pdfPageJobs.gateway.test.js` PJ-G-01 1/1(회사 둘에 속한 사람의 읽기가 일거리의 회사에서 돎). 화면 F-AOT-01 · 02 2/2(11.6초 — 시험 스택의 서버 프로세스가 일거리를 집음, 로그 `[pdf-pages] worker job=… done`).
- 화면: `e2e/tests/feature/agent-ocr-transcribe.spec.js` F-AOT-01 · 02 — 자체 스택 8894 · 5294(가짜 모델 59994 · 가짜 에이전트 59995 · 가짜 받아쓰기 59996). F-AOT-01 은 두 번 통과(4.3분 · 2.1분). F-AOT-02 는 두 번 개발 DB 의 복구 모드(「the database system is in recovery mode」 — 맥의 Docker VM 메모리 부족, 이 변경과 무관)로 첨부 올리기 · 조회가 끊겨 실패했고, DB 가 돌아온 뒤 따로 돌려 통과(25초).
- 사진 `openspec/specs/chat-file-read/e2e/results/`: `f-aot-01-pages-and-key-light.png`(PC 1280 밝은 테마) · `f-aot-02-pages-and-key-phone-dark.png`(휴대폰 390 밤 테마) — 직접 열어 봄(쪽 글 · 키 거절 줄이 화면 안, 넘침 · 가림 없음).
- 이웃 회귀(단위): `modelsMcp` · `transcribeSelfTest` · `folderEditRead` · `agentTools` 40/40.
- deepagents: `tests/test_page_view.py` 24/24. 전체 913개 중 실패 15개(`test_input_data_offload` · `test_process_generation_validation` · `test_skill_upload_api` · `test_skills_router_repo_api`)는 origin/master 에서도 같은 15개가 실패한다(이 변경과 무관 — 환경 · DB 의존).
- 비교 탐침: `research/probe-before.txt`(운영 판) · `probe-after-*.txt`(고친 판).
- 실제 모델 평가(돌리지 않음, 명령만):
  - `cd server && AOT_EVAL_ENV=<.env> node eval/pdfPages/measure.mjs --n 3` — 쪽마다 CER ≤ 0.15 · 숫자 · 이름 포함, 90% 이상 통과(AOT-EV-01)
  - `cd <process-gpt-deepagents> && LLM_PROXY_URL=… LLM_PROXY_API_KEY=… LLM_MODEL=claude-opus-5-5 .venv/bin/python tests/live/eval_view_pages.py --n 3` — read_file · view_pages 로 열고(OCR 없이) 질문 3개 모두 맞으면 통과
- 검증 · 2026-12-12 20:19 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 20:26 · 단계 A+B · 통과 (verify.md)

## 영상
- 데모: https://youtu.be/eCwL8NBLCD4 (일부 공개, 1:09) — 윤가람(가상)이 글이 그림으로만 든 슬라이드 PDF(3쪽)와 오디오 오버뷰 녹음을 붙여 「여기서 언급된 AI 광고 자판기 시스템을 설계해 봐」 → 계획 → 에이전트가 `chat_file_read` 로 슬라이드를 읽음(서버가 쪽 세 장을 그려 모델로) → 답에 [1쪽]~[3쪽] 글 → 받아쓰기는 두 모델 모두 401 → 「다시 불러도 같아요 · 관리자가 받아쓰기 설정(키)을」 → 「어떻게 했나요」에 파일 살펴보기 · 녹음 받아쓰기 한 번.
  - 대역: 에이전트(시험 F-AOT-01 과 같은 순서로 Lite 도구를 부름) · 모델(그림을 읽지 못하고 쪽 머리마다 정해 둔 글로 답함) · 받아쓰기 서비스(언제나 401). 나레이션 첫 절과 영상 설명에 밝혔다. Lite 서버 · 화면(이 작업 트리) · 개발 DB · 저장소 · 쪽 그리기(poppler)는 실제다. 실제 모델은 부르지 않았다.
- 구현 설명: https://youtu.be/MLf4o-rk73w (일부 공개, 3:06) — 문제(운영 캡처를 슬라이드로) · Claude Code 와 비교 · 받아쓰기 401 의 원인 · 구성도(두 저장소) · 흐름 · 정한 것과 독립 검토에서 고친 것 · 실제 화면(F-AOT-01 · 02) · 시험과 시험하지 않은 것.
- 데모 장면 사진: `openspec/specs/chat-file-read/e2e/results/agent-ocr-transcribe-demo-ko-frame-01~04.webp`(첨부 · 쪽 글 · 키 거절 · 어떻게 했나요)
- 제작 파일 삭제 · 2026-12-12 20:40 · 11곳 · 81 MB (pgpt-pro/demo/product/agent-ocr-transcribe-demo-ko · agent-ocr-transcribe-explain-ko, demo/explain 의 narration · preview · diagrams · extra · out · scripts 의 agent-ocr-transcribe-ko, scratch 의 나레이션 초안 · 장면 사진)
- 검증 · 2026-12-12 20:41 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 20:43 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-12 22:30 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 22:35 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 22:38 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 22:42 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-12 22:46
