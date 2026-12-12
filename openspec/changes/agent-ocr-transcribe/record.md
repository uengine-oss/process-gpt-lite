# 기록

## 묶인 PR
- Lite: uengine-oss/process-gpt-lite `feat/agent-ocr-transcribe` — 그림 PDF 쪽 읽기(`chat_file_read` · `folder_read`, `server/lib/pdfPages.js`), 받아쓰기 키 거절(`key_refused` · `retry: false`), 시험 · 회귀 §180 · 스펙 · ADR · 비교 보고서
- deepagents: uengine-oss/process-gpt-deepagents `feat/agent-see-pdf-pages` — `view_pages` · `PageViewMiddleware`(read_file 의 PDF · 그림도 쪽 그림, 사용자 메시지로) · 위생 안내 · 시스템 스킬 `media-reading` · `tests/test_page_view.py` · `tests/live/eval_view_pages.py`
- 둘은 따로 배포해도 된다: Lite 만 나가면 Lite 도구가 쪽 글을 주고(에이전트 쪽은 지금과 같음), deepagents 만 나가면 작업 공간의 PDF · 그림을 모델이 본다. 스킬 `media-reading` 의 「folder_read · chat_file_read 가 쪽 글을 주기도 한다」는 Lite 가 나가야 맞는다.

## 위임 판단
- 2026-12-12 · 고칠 곳이 deepagents 저장소(하네스)라 그 저장소에 새 작업 트리(`/Users/uengine/uengine-platform/deepagents-see-pages`, origin/master c60be2c = 운영 이미지)로 PR 을 만들었다(병합 안 함) — proposal 「위임 판단」대로.
- 2026-12-12 · 받아쓰기 401 은 운영 설정으로 판단(아래) — 코드는 답의 모양만 고쳤고, 운영 LiteLLM · k8s 는 건드리지 않았다.
- 2026-12-12 · 묶여 있는 `pdf` 스킬(anthropics-skills — 스캔 PDF 는 pytesseract)은 바깥 저장소의 것이라 고치지 않고, 우리 시스템 스킬 `media-reading` 이 순서를 정한다.

## 받아쓰기 401 — 원인과 바꿀 값(운영 설정, 오케스트레이터가 반영)
- 근거: 운영 `GET https://uengine.process-gpt.io/lite/api/config` 의 `transcribe` = `ok: false, model: gpt-4o-mini-transcribe, error: http-401, fallback: false`(2026-12-12 10:30 UTC). 이 값은 서버 자체 시험(같은 키 · 같은 두 모델 · 내장 한국어 소리, 도구 · MCP 를 거치지 않음)이다 → 도구 코드 문제가 아니다. 회의 자막 · 입력창 받아쓰기도 같은 이유로 멈춰 있다.
- 같은 서비스 키(`litellm-proxy-secret` 의 `LLM_PROXY_API_KEY` — Lite `PRO_TRANSCRIBE_API_KEY` = `PRO_LLM_API_KEY`)로 채팅 모델은 답한다 → 키 자체가 아니라 LiteLLM 의 받아쓰기 모델 설정이다.
- 바꿀 값:
  1. LiteLLM DB 모델 `gpt-4o-mini-transcribe` · `whisper-1` 의 `litellm_params.api_key` ← 지금 유효한 OpenAI 키(12-07 에 `gpt-5.6-luna` 에 넣은 것). 12-03 에 두 모델에 넣은 키가 12-07 luna 처럼 만료된 것으로 보인다. 도우미: `python3 ~/.claude/tools/lite/ll_openai_stt.py show` → `apply`.
  2. `show` 에서 서비스 키 `process-gpt` 의 허용 모델에 두 모델이 빠져 있으면 넣는다.
  3. 확인: `curl -s https://uengine.process-gpt.io/lite/api/config | jq .transcribe` → `ok: true`(실패 뒤에는 1분마다 다시 시험), 배포 점검 `tests/deploy/stt.spec.js`(D-STT-01~03).

## 운영 반영(Accept 때)
- 운영 SQL 없음(deploy.json 을 만들지 않음).
- Lite 이미지: 그대로 배포(서버 이미지에 poppler-utils 가 이미 있음 — `install/docker/pgpt.Dockerfile`).
- deepagents 이미지: PR 병합 → 이미지 → process-gpt-k8s 의 이미지 태그(대화별 실행 파드는 유휴 정리 뒤 새 이미지).
- 받아쓰기: 위 「바꿀 값」(LiteLLM DB — 코드와 무관하게 먼저 해도 된다).

## 시험
2026-12-12, 이 작업 트리 · deepagents 작업 트리, 개발 DB · 로컬 저장소, BFF 는 `NODE_PATH=…/process-gpt-lite-mailatt/server/node_modules`. 실제 모델은 부르지 않았다.
- Lite 단위: `pdfPages.test.js` PP-U-01~06 6/6 · `chatFileRead.test.js` CR-U-01~10 10/10 · `speechFile.test.js` TA-U-01~21 21/21.
- Lite 통합(가짜 LiteLLM · 실제 poppler · 실제 /mcp/models): `agentOcrTranscribe.integration.test.js` AOT-I-01~04 4/4. 첫 실행은 개발 DB 가 복구 모드라 AOT-I-04 가 건너뛰어졌고, DB 가 돌아온 뒤 다시 돌려 4/4.
- deepagents: `tests/test_page_view.py` 24/24. 전체 913개 중 실패 15개(`test_input_data_offload` · `test_process_generation_validation` · `test_skill_upload_api` · `test_skills_router_repo_api`)는 origin/master 에서도 같은 15개가 실패한다(이 변경과 무관 — 환경 · DB 의존).
- 비교 탐침: `research/probe-before.txt`(운영 판) · `probe-after-*.txt`(고친 판).
- 실제 모델 평가(돌리지 않음, 명령만):
  - `cd server && AOT_EVAL_ENV=<.env> node eval/pdfPages/measure.mjs --n 3` — 쪽마다 CER ≤ 0.15 · 숫자 · 이름 포함, 90% 이상 통과(AOT-EV-01)
  - `cd <process-gpt-deepagents> && LLM_PROXY_URL=… LLM_PROXY_API_KEY=… LLM_MODEL=claude-opus-5-5 .venv/bin/python tests/live/eval_view_pages.py --n 3` — read_file · view_pages 로 열고(OCR 없이) 질문 3개 모두 맞으면 통과
