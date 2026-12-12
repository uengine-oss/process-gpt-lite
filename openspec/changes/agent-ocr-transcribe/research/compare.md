# Claude Code 와 deepagents 하네스 비교 — 그림 PDF · 한국어 녹음

- 날짜: 2026-12-12
- 계기: 운영 캡처(휴대폰 3장). 「여기서 언급된 AI 광고 자판기 시스템을 설계해 봐」를 맡겼는데 에이전트가 계획 1단계에서 멈췄다.
  - 슬라이드 PDF 13쪽: 「샌드박스 글자 인식(OCR)도 해 봤지만 한국어를 읽지 못하고 결과가 깨졌어요(예: 2쪽 'Input Node / System Processor / Output Node, 14,000 …'). 그림을 직접 보는 것도 이 환경에서는 안 돼요」
  - 오디오 오버뷰 m4a: 「받아쓰기 서비스가 http-401(인증 오류)로 두 번 실패했어요」
- 사용자 질문: 「claude 모델로는 충분히 되는데 … 하네스가 랭체인 deepagents 라 그런 걸까. claude code 로는 잘 됐었는데, 비교해 보고 어떤 도구 · 스킬이 부족한지」
- 실제 모델 평가는 하지 않았다. deepagents 는 가짜 모델로 「모델에게 무엇이 가는지」를 확인했다. Claude Code 쪽은 이 비교를 수행한 Claude Code 세션이 같은 파일을 직접 열어 확인했다.

## 자료

`make_materials.py` 로 직접 만들었다(PyMuPDF · macOS `say -v Yuna` · ffmpeg). 회사 · 사람은 지어낸 것이다.

| 자료 | 내용 | 크기 |
|---|---|---|
| `slides-ko.pdf` | 슬라이드 3쪽. 쪽마다 한국어 글을 JPEG 그림으로만 넣었다(글자 층 없음 — NotebookLM 슬라이드 PDF 와 같은 꼴) | 112 KB |
| `slides-ko-13p.pdf` | 같은 슬라이드 13쪽, 운영 캡처와 같은 쪽 수 · 2배 해상도 | 1.4 MB |
| `memo-ko.m4a` | 한국어 음성 메모 약 6초(AAC) | 46 KB |

`pdftotext slides-ko.pdf -` 는 3바이트(쪽 나눔 기호뿐)를 냈다. 꺼낼 글이 없다.

## 결과

### 그림 PDF

| 경로 | 모델이 받는 것 | 결과 |
|---|---|---|
| Claude Code `Read slides-ko.pdf` | PDF 문서 블록. 쪽마다 그림이 함께 간다(한 번에 20쪽, 10쪽 넘으면 `pages`) | 세 쪽의 한국어를 그대로 읽었다(「한 대 월 광고비 14,000원」 · 「첫 달 목표: 자판기 30대」) |
| deepagents `read_file`(지금 운영, c60be2c) | `file` 블록 → `ToolContentBlockSanitizerMiddleware` 가 「텍스트로 읽을 수 없는 내용(application/pdf) … 동시에 편집하다 깨졌을 수 있습니다」라는 글로 바꾼다(`probe-before.txt`) | 쪽을 볼 수 없다. 모델은 이 안내를 「이 환경은 그림을 못 본다」로 읽는다 |
| deepagents 샌드박스 `read_file`(500 KB 넘는 PDF) | `BaseSandbox.read` 가 `Binary file exceeds maximum preview size` 오류를 낸다(MAX_BINARY_BYTES 500 KB) | 13쪽 1.4 MB 는 블록조차 만들지 못한다 |
| 샌드박스 OCR(`apt-get install tesseract-ocr` — 기본 언어 eng · osd 뿐) | 2쪽 → `> etch 3 Bay] 14,0002` | 운영 캡처와 같은 깨짐. 한국어 데이터를 넣어도(`-l kor`, 100dpi) 다섯 줄(제목 · 항목 넷) 중 한 줄만 나왔다 |
| Lite `chat_file_read` · `folder_read`(지금) | 「이 PDF 에서는 글을 찾지 못했어요. 스캔한 PDF 이거나 …」 | 글이 없다는 말만 돌아간다. 에이전트는 샌드박스로 내려받아 OCR 을 돌린다 |
| **고친 뒤** deepagents `view_pages` · `read_file`(PDF · 그림) | 도구 결과는 글 한 줄, 바로 뒤 **사용자 메시지**에 쪽 그림(JPEG, 긴 변 1568) — `probe-after-read_file.txt` · `probe-after-view_pages.txt`(13쪽이 한 번에) | 모델이 쪽을 직접 본다. OpenAI 호환 API 에서도 user 메시지의 `image_url` 이라 거절되지 않는다 |
| **고친 뒤** Lite `chat_file_read` · `folder_read` | 서버가 `pdftoppm` 으로 쪽을 그려 회사 모델이 4쪽씩 쪽마다 글로 옮긴 것(`[1쪽] …`) | 에이전트가 어떤 모델이든 글로 받는다(그림 읽기와 같은 방식) |

그림 파일(png 211 KB): 지금 deepagents 의 `read_file` 은 그림을 **도구 결과(role tool)** 의 `image_url` 로 보낸다. Claude(LiteLLM 경유)는 받지만 OpenAI 호환 API 는 도구 결과의 그림을 받지 않는다. 운영은 12-07 · 12-08 에 기본 모델을 OpenAI 와 Claude 사이에서 바꾼 적이 있어 이 길은 모델에 따라 깨진다. 고친 뒤에는 그림도 사용자 메시지로 간다.

### 한국어 녹음(m4a)

| 경로 | 하는 일 | 결과 |
|---|---|---|
| Claude Code | Claude 모델은 소리를 입력으로 받지 않는다. Claude Code 는 셸로 이 맥에 설치된 받아쓰기(faster-whisper · mlx-whisper)나 OpenAI 키로 받아쓴다 | 이 맥의 도구와 키에 달려 있다 — 「claude code 로는 잘 됐었다」는 이 길이다 |
| deepagents(지금) | `transcribe_audio`(Lite `pgpt-models`) → Lite 서버 → LiteLLM `/audio/transcriptions`(`gpt-4o-mini-transcribe` → `whisper-1`) | 운영에서 두 모델 모두 401. 도구 답은 「잠시 뒤 다시 해 보고 …」라서 에이전트가 다시 불렀다 |

운영 `GET https://uengine.process-gpt.io/lite/api/config` 의 `transcribe`(2026-12-12 10:30 UTC, 서버 자체 시험 — 같은 키 · 같은 모델 · 내장 한국어 소리): `ok: false, model: gpt-4o-mini-transcribe, error: http-401, fallback: false`.
도구를 거치지 않은 서버 자체 시험도 401 이다. 따라서 도구 코드(경로 · 머리글 · 사람 토큰)의 문제가 아니다. 회의 자막과 입력창 받아쓰기도 같은 이유로 지금 멈춰 있다.

## 모자란 것

1. **쪽을 그림으로 보여 주는 길이 없다**(하네스). Claude Code 는 Read 가 PDF 쪽과 그림을 모델에 그대로 보여 준다. deepagents 는 PDF 를 `file` 블록으로만 만들고, 이 블록은 OpenAI 호환 API 의 도구 결과에 실을 수 없어 위생 미들웨어가 글 안내로 바꾼다. 샌드박스에서는 500 KB 가 넘으면 블록도 만들지 못한다. → `view_pages` 도구, `read_file` 로 연 PDF · 그림은 같은 길(PageViewMiddleware), 그림은 사용자 메시지로.
2. **안내가 모델을 잘못 이끈다**. 「깨졌을 수 있다」 → 「그림을 볼 수 없는 환경」으로 읽혔다. → PDF 일 때는 `view_pages` 를 가리킨다.
3. **스킬이 OCR 로 보낸다**. 묶여 있는 `pdf` 스킬(anthropics-skills)은 「OCR on scanned PDFs」로 pytesseract 를 안내한다. Claude Code 는 Read 로 쪽을 보므로 이 스킬을 따를 일이 없지만, deepagents 의 모델에게는 이것이 유일한 길이었다. → 시스템 스킬 `media-reading`: 글 꺼내기 → 비면 `view_pages` → OCR 은 마지막(한국어 데이터부터), 녹음은 `transcribe_audio`, 키 거절은 다시 부르지 않음.
4. **Lite 의 읽기 도구가 그림 PDF 에서 빈손으로 돌아온다**. 그림은 이미 회사 모델이 읽어 글로 주는데 PDF 는 그렇지 않았다. → 글이 거의 없는 PDF 는 쪽을 그려 같은 방식으로 읽는다.
5. **받아쓰기 실패 답이 「다시 해 보라」**였다. 키 거절은 다시 불러도 같다. → 두 모델 모두 401 · 403 이면 `key_refused` · `retry: false`.

## 받아쓰기 401 — 원인과 바꿀 값(운영 설정)

- 코드 원인 아님: 서버 자체 시험(도구 · MCP · 사람 토큰을 거치지 않음)이 같은 401 이다.
- 같은 서비스 키가 채팅에는 통한다: Lite `PRO_TRANSCRIBE_API_KEY` 와 `PRO_LLM_API_KEY` 는 둘 다 `litellm-proxy-secret` 의 `LLM_PROXY_API_KEY` 다(process-gpt-k8s `deployments/process-gpt-lite.yaml`). 그날 채팅(Claude Opus 5.5)은 23분 동안 돌았다. 키 자체는 살아 있다.
- 남는 것은 LiteLLM 의 받아쓰기 모델 설정이다.
  - (가장 그럴듯함) LiteLLM DB 모델 `gpt-4o-mini-transcribe` · `whisper-1` 의 `litellm_params.api_key`(OpenAI 키)가 만료됐다. 12-03 에 이 두 모델에 새 키를 넣었고, 12-07 에 `gpt-5.6-luna` 가 같은 「만료 키 401」을 내자 luna 에만 새 키를 넣었다(런북 8 · 메모리 기록).
  - (확인할 것) 서비스 키 `process-gpt` 의 허용 모델에 두 모델이 빠졌다(LiteLLM 401 `key not allowed to access model`).
- 바꿀 값:
  1. LiteLLM DB 모델 `gpt-4o-mini-transcribe` 와 `whisper-1` 의 `litellm_params.api_key` ← 지금 유효한 OpenAI 키(12-07 부터 `gpt-5.6-luna` 가 쓰는 것). 도우미: `python3 ~/.claude/tools/lite/ll_openai_stt.py show` 로 확인한 뒤 `apply`(루트 `.env` 의 `OPENAI_API_KEY` 를 두 모델에 PATCH, 값은 출력하지 않음).
  2. `show` 결과 서비스 키 `process-gpt` 의 허용 목록에 두 모델이 없으면 둘 다 넣는다.
  3. 확인: `curl -s https://uengine.process-gpt.io/lite/api/config | jq .transcribe` 가 `ok: true` 를 보여야 한다(실패 뒤에는 1분마다 다시 시험). 배포 점검 `tests/deploy/stt.spec.js`(D-STT-01~03).
- 코드에서 고친 것은 답의 모양뿐이다: 두 모델 모두 401 · 403 이면 `code: key_refused`, `retry: false`, 「다시 불러도 같아요 — 관리자가 받아쓰기 설정(키)을 고쳐야 해요」.

## 남은 것 · 위험

- 쪽 그림은 대화 상태(체크포인트)에 남는다(20쪽 ≈ 1~2 MB). 모델 요청에는 최근 20쪽만 싣는다. 체크포인트 크기를 줄이려면 deepagents 의 `offload_binary_content`(지금 꺼짐)를 켜는 것을 검토한다.
- Lite 의 쪽 읽기는 쪽마다 회사 모델 호출 비용이 든다(4쪽에 한 번, 한 번에 20쪽까지). 글이 거의 없는 PDF 에서만 한다.
- 실제 모델 평가(명령만 — 돌리지 않음):
  - Lite: `cd server && AOT_EVAL_ENV=<.env> node eval/pdfPages/measure.mjs --n 3` — 쪽마다 글자 오류율 0.15 이하 · 숫자 · 이름 포함, 90% 이상이면 통과.
  - deepagents: `cd <process-gpt-deepagents> && LLM_PROXY_URL=… LLM_PROXY_API_KEY=… LLM_MODEL=claude-opus-5-5 .venv/bin/python tests/live/eval_view_pages.py` — 같은 PDF 를 read_file · view_pages 로 열고 질문 3개, 모두 맞으면 통과.

## 파일

- `make_materials.py` — 자료 만들기
- `harness_probe.py` — deepagents 에 가짜 모델을 붙여 두 번째 요청에 실린 메시지를 langchain-openai(chat/completions)가 보낼 모양으로 출력
- `probe-before.txt` — 운영 판(c60be2c)
- `probe-after-read_file.txt` · `probe-after-view_pages.txt` — 고친 판
