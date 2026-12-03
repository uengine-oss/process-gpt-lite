# 받아쓰기(음성 → 글) — 서버가 직접 시험해 결과를 알리고, 브라우저에 음성 인식이 없으면 입력창의 말도 서버가 받아쓴다

## Purpose
2026-11-25 사용자: 「지금 서버에 위스퍼모델이 없는 것 같아 위스퍼 모델이 있어야 바다쓰기 이런게 되는데 그것도 반영을 좀 해줘」.

받아쓰기는 두 가지 경로로 나뉘어 있었다.
- 채팅 입력창의 마이크: 브라우저의 음성 인식(Web Speech)만 사용하고 서버는 거치지 않았다. Chrome · Edge 웹에서는 Google의 음성 인식이 말을 받아썼지만, 데스크톱 앱(Electron의 Chromium에는 음성 인식 서비스가 없다)에서는 「데스크톱 앱에서는 음성 인식 서비스에 닿지 못했어요」라는 안내와 함께 멈췄다. Android 앱(WebView) · Firefox에서는 「이 브라우저는 받아쓰기를 지원하지 않아요」라는 안내만 보였다. 서버에 받아쓰기 모델이 있어도 이 마이크에서는 사용할 수 없었다.
- 회의: 말한 사람의 브라우저가 음성 조각(WAV)을 `POST /api/meetings/:id/audio`로 보내면, 서버가 litellm-proxy의 `/v1/audio/transcriptions`를 통해 받아쓴다(`PRO_TRANSCRIBE_MODEL`의 기본값은 `gpt-4o-mini-transcribe`, 실패하면 `PRO_TRANSCRIBE_FALLBACK_MODEL`의 기본값인 `whisper-1`을 사용하며, 시도마다 15초). 운영 litellm-proxy는 두 모델을 데이터베이스에 등록해 두고(GitOps 설정 파일에는 없다) 요청을 OpenAI로 보낸다. 그런데 서비스들이 사용하는 키(`process-gpt`)에는 `gpt-4o-mini-transcribe`만 허용되어 있고 `whisper-1`은 허용되어 있지 않다. 따라서 첫 모델이 실패하면 둘째 모델의 요청은 항상 401로 거절된다. 이런 상황은 회의에서 직접 말해 보기 전에는(로그인해 `GET /api/meetings/stats`를 읽기 전에는) 알 수 없었다.

이제는 다음과 같이 동작한다.
- 입력창의 마이크는 브라우저에 음성 인식이 있으면 지금처럼 브라우저의 음성 인식을 사용하고, 없으면(데스크톱 앱 · Android 앱 · Firefox) 서버 받아쓰기(`POST /api/dictation`)를 사용한다. 서버 받아쓰기는 회의와 같은 설정과 모델을 사용한다.
- 서버는 받아쓰기가 되는지 직접 시험하고 `/api/config`의 `transcribe`로 결과를 알린다. 키에 모델 사용이 허용되어 있지 않으면 `http-401`로 표시한다. 운영 점검 `e2e/tests/deploy/stt.spec.js`(D-STT-*)가 이를 확인한다.
- 둘째 모델도 실패하면 회의 통계의 `lastError`에 첫 모델의 실패 이유도 함께 남는다(`first`).

2026-12-03 운영(M-1203-05): 사람이 채팅에 짧은 통화 녹음을 붙이고 받아써 달라고 했다. 20분이 지나도 진행 화면은 1단계 「녹음 파일 열기」에 머물렀다. 「한 일」에는 「실행하는 중 ×11」과 「실행하는 중 · <프로젝트>.supabase.co」가 있었고, 「메모」에는 영어로 「Model still downloading probably.」 · 「The model downloaded but the process seems to have died. Rerunning.」이 남았다. 에이전트(process-gpt deepagents)에게는 받아쓰기 도구가 없었다. 그래서 샌드박스에 음성 모델을 내려받다가 프로세스가 죽었고, 다시 내려받았다. 서버는 회의에서 이미 LiteLLM의 받아쓰기 모델을 쓰고 있었지만, 에이전트는 그 모델을 쓸 수 없었다. 같은 날 사용자가 다음과 같이 결정했다: 「우리 라이트 LLM 쪽에서 전체적으로 에이전트들한테 그런 모델들을 공급해주는 [인터페이스가] SDK 에 없어」 → 「LiteLLM 모델 공통 도구」. 이제 LiteLLM의 채팅 외 모델은 기본 도구 서버 `pgpt-models`(`/mcp/models`)를 통해 모든 에이전트에게 제공된다. 첫 도구는 받아쓰기 `transcribe_audio`이다(ADR `openspec/adr/2026-12-03-litellm-models-tool-server.md`).

관련 코드: `server/lib/meetings/transcribe.js`(받아쓰기 · 자체 시험), `server/mcp/models.js`(LiteLLM 모델 도구 서버) · `server/lib/speechFile.js`(파일 받아쓰기) · `server/lib/attachments.js`(녹음 첨부 안내), `server/routes/dictation.js`, `src/serverDictation.js`, `src/useDictation.js`, `src/components/meetings/capture.js`, `server/fixtures/stt/selftest-ko.wav`(시험용 음성).

## Requirements

### Requirement: 서버는 받아쓰기가 되는지 직접 시험하고 `/api/config`로 결과를 알린다
시스템은 함께 제공하는 시험용 음성(「회의를 시작합니다」, 1.3초, 16kHz 모노 16비트 WAV)을 회의와 같은 설정(`PRO_TRANSCRIBE_BASE_URL` · `PRO_TRANSCRIBE_MODEL` · `PRO_TRANSCRIBE_FALLBACK_MODEL`)으로 받아쓰고, 그 결과를 `/api/config`의 `transcribe`로 알려야 한다(SHALL).
- 시점: 서버가 시작되고 3초 뒤에 시험하고, 이후에는 `PRO_TRANSCRIBE_SELFTEST_MIN`분마다 시험한다(기본 10분, 실패하면 1분 뒤). `0`이면 시험하지 않는다. `PRO_BACKGROUND=0`인 개발 서버는 시작할 때 한 번만 시험한다.
- 통과 조건: 응답이 도착하고, 글자가 있으며, 글자 오류율(띄어쓰기 · 문장 부호를 뺀 편집 거리 ÷ 글자 수)이 0.5 이하이다.
- 값: `ok`(참 · 거짓, 아직 시험하지 않았으면 null), `model`(응답한 모델, 없으면 처음 시도한 모델), `ms`, `at`, `error`(짧은 코드: `no-key` · `timeout` · `unreachable` · `http-<상태>` · `bad-answer` · `empty` · `mismatch`), `fallback`(첫 모델은 실패하고 대체 모델만 응답했다).
- 주소 · 키 · 상위 서버의 오류 원문은 공개하지 않는다(MUST NOT).
- 동시에 두 번 호출해도 시험은 한 번만 한다. `/api/config`는 시험이 끝날 때까지 기다리지 않는다. 쿠버네티스가 준비 상태를 확인할 때 이 주소를 호출하기 때문이다.
- 회의 통계(`GET /api/meetings/stats`)의 `transcription.selfTest`에도 같은 값을 넣는다.

#### Scenario: 키에 모델 사용이 허용되어 있지 않다
- **WHEN** litellm-proxy의 키에 `PRO_TRANSCRIBE_MODEL` 사용이 허용되어 있지 않다(「key not allowed to access model」)
- **THEN** `transcribe`는 `{ ok: false, error: "http-401", fallback: false }`이다
- **AND** D-STT-01이 「the key was refused for this model — a LiteLLM virtual key answers only its allowed models …」라는 메시지와 함께 실패한다

#### Scenario: litellm-proxy에 그 이름의 모델이 없다
- **WHEN** litellm-proxy의 설정 파일과 데이터베이스 어디에도 `PRO_TRANSCRIBE_MODEL`이라는 이름의 모델이 없다
- **THEN** `transcribe`는 `{ ok: false, error: "http-400" }`이고, D-STT-01이 「litellm-proxy has no model of that name …」이라는 메시지와 함께 실패한다

#### Scenario: 운영 환경에서 첫 모델이 받아쓴다
- **WHEN** 키에 `gpt-4o-mini-transcribe` 사용이 허용되어 있고, 그 모델이 시험용 음성을 받아쓴다
- **THEN** `transcribe`는 `{ ok: true, model: "gpt-4o-mini-transcribe", error: null, fallback: false }`이고, 둘째 모델에는 요청하지 않는다
- **AND** D-STT-01 · 02 · 03이 통과한다

#### Scenario: 첫 모델은 없고 대체 모델만 응답한다
- **WHEN** 첫 모델이 404를 반환하고, 대체 모델은 시험용 음성을 받아쓴다
- **THEN** `transcribe`는 `{ ok: true, model: <대체 모델>, error: "http-404", fallback: true }`이다
- **AND** D-STT-01은 「only the fallback model … answered」라는 메시지와 함께 실패한다. 회의 음성 조각마다 첫 모델의 응답을 먼저 기다려야 하기 때문이다

#### Scenario: 받아쓰기 서버가 응답하지 않는다
- **WHEN** 상위 서버가 시도별 제한 시간(`PRO_TRANSCRIBE_TIMEOUT_MS`, 15초) 안에 응답하지 않거나, 연결할 수 없거나, 다른 말을 반환한다
- **THEN** `error`는 각각 `timeout` · `unreachable` · `mismatch`이고 `ok`는 거짓이다. 1분 뒤 다시 시험한다

---

### Requirement: 받아쓰기가 실패하면 사람이 이해할 수 있는 이유를 반환한다
시스템은 받아쓰기가 실패하면(첫 모델이 실패하고 대체 모델이 없거나, 두 모델이 모두 실패하면) 상태 503과 사람이 이해할 수 있는 이유(「받아쓰기 서버가 응답하지 않아요. …」)를 반환해야 한다(SHALL). 상위 서버의 오류 원문(모델 이름 · 주소가 들어 있을 수 있다)은 사용자에게 보여 주지 않는다. 원문은 운영자가 확인할 수 있도록 `lastError`(회의 통계)에만 남긴다. 두 모델이 모두 실패하면 `lastError`에 둘째 모델의 실패 이유와 함께 첫 모델의 실패 이유(`first: { model, message }`)도 남긴다. 키에 둘째 모델 사용이 허용되어 있지 않아 항상 401이 반환되면, 그 401이 첫 모델의 실제 실패 이유를 가리기 때문이다.

#### Scenario: 첫 모델이 실패하고 키가 둘째 모델의 사용을 거절한다
- **WHEN** `gpt-4o-mini-transcribe`가 500을 반환하고, 키에 `whisper-1` 사용이 허용되어 있지 않아 둘째 시도에서 401이 반환된다
- **THEN** 말한 사람에게는 「받아쓰기 서버가 응답하지 않아요. …」가 보이고, 회의 통계의 `lastError`는 `{ model: "whisper-1", message: "transcription 401: …", first: { model: "gpt-4o-mini-transcribe", message: "transcription 500: …" } }`이다

#### Scenario: 회의 중 받아쓰기 모델이 없다
- **WHEN** 회의에서 말한 음성 조각을 보냈는데 litellm-proxy가 「Invalid model name … api_base=…」라는 메시지와 함께 거절한다
- **THEN** 말한 사람에게는 「받아쓰기 서버가 응답하지 않아요.」가 보이고, 응답에는 litellm과 주소가 포함되지 않는다

---

### Requirement: 브라우저에 음성 인식이 없으면 서버가 채팅 입력창의 말을 받아쓴다
시스템은 사용자가 채팅 입력창의 마이크를 눌렀을 때 브라우저에 음성 인식 서비스가 없으면(데스크톱 앱의 Chromium, Android 앱의 WebView, Firefox) 서버 받아쓰기를 사용해야 한다(SHALL). 페이지에서 녹음할 수 있어야 하며(마이크 API와 Web Audio), 둘 다 없으면 이전처럼 「이 브라우저는 받아쓰기를 지원하지 않아요」를 보여 준다. 브라우저에 음성 인식이 있으면(Chrome · Edge 웹) 지금처럼 브라우저의 음성 인식을 사용한다.
- 마이크(`getUserMedia`)를 열면 「듣는 중…」이 표시된다. 회의와 같은 방법(`capture.js`)으로 말을 조각으로 나눈다. 0.8초 동안 소리가 없으면 한 조각을 끝내고, 각 조각의 길이는 12초를 넘지 않는다. 조각이 완성될 때마다 바로 `POST /api/dictation`으로 보낸다.
- 각 조각을 받아쓴 글은 말한 순서대로 입력창의 글 뒤에 붙는다. 뒤 조각의 응답이 먼저 와도 앞 조각의 응답을 기다린다. 글이 없는 조각(소리가 없거나, 모델이 소리 없는 구간에서 지어낸 「시청해 주셔서 감사합니다」 같은 말)은 입력창에 아무것도 붙이지 않는다.
- 마이크를 누를 때의 동작 규칙인 「켜 두면 끌 때까지 듣고 저절로 보내지 않는다」는 브라우저 받아쓰기와 같다(`useDictation.js`).
- 끄면 마지막으로 쉰 뒤에 말한 부분도 한 조각으로 보낸다. 그 글이 입력창에 붙은 뒤 받아쓰기가 꺼진다(최대 20초 기다림). 마이크는 바로 꺼진다.
- 보내기(Enter · 보내기 단추)를 누르면 받아쓰기가 바로 꺼지고, 수신 중이던 글은 버린다.
- 서버가 한 조각을 받아쓰지 못하면 실패 이유를 보여 주고 멈춘다. 마이크 권한이 없거나 마이크가 없으면 브라우저 받아쓰기와 같은 안내를 보여 준다.
- 서버(`POST /api/dictation`): 로그인한 사람만 사용할 수 있다. 음성은 3MB까지 받고, 1600바이트보다 짧으면 400을 반환한다. 사용자의 주 언어로 받아쓰며, 회의와 같은 모델을 사용하고 같은 방식으로 「지어낸 말」을 걸러 낸다. 아무것도 저장하지 않는다. 한 사람이 동시에 보낼 수 있는 조각은 3개이며, 이를 넘으면 429를 반환한다.

#### Scenario: 데스크톱 앱에서 말한다
- **WHEN** 데스크톱 앱(`html.pgl-desktop`)에서 마이크를 누르고 「내일 오전에 고객사 미팅 일정을 잡아 줘」라고 말한 뒤 잠시 쉰다
- **THEN** 몇 초 안에 그 글이 입력창에 붙으며, 전송되지는 않는다(로컬 실측: 조각마다 2~4초)

#### Scenario: 끄면 말하던 조각까지 입력된다
- **WHEN** 말하는 도중에 마이크를 다시 누른다
- **THEN** 그때까지 한 말이 한 조각으로 서버에 전송되고, 받아쓴 글이 입력창에 붙은 뒤 「듣는 중…」이 사라진다. 응답에 3초 넘게 걸려도 글은 버려지지 않는다

#### Scenario: 서버가 받아쓰지 못한다
- **WHEN** 받아쓰기 서버가 없거나 응답하지 않는다
- **THEN** 입력창 위에 「받아쓰기 서버가 응답하지 않아요. …」가 표시되고 받아쓰기가 꺼진다. 입력창의 글은 그대로 유지된다

---

### Requirement: 채팅 에이전트는 첨부된 녹음 · 영상의 말을 서버의 받아쓰기로 옮긴다
시스템은 LiteLLM의 채팅 외 모델을 기본 도구 서버 `pgpt-models`(`/mcp/models`, 사람의 토큰 `Bearer {{user_jwt}}`)를 통해 모든 회사의 에이전트에게 제공해야 하고, 그 첫 도구 `transcribe_audio`로 사람이 준 녹음 · 영상의 말을 글로 옮겨야 한다(SHALL). 받아쓰기는 회의와 같은 설정과 모델(`PRO_TRANSCRIBE_*`, 첫 모델이 실패하면 대체 모델)을 쓰며, 새 비밀 값은 없다.
- 읽는 것: 사람 자신의 파일만 읽는다. 메시지의 「첨부 파일」에 있는 이 배포 저장소의 주소(그 사람이 올린 첨부와 그 사람을 위해 만들어진 파일, 그 사람 메일 첨부의 사본), 채팅 첨부의 작업 공간 경로(`/workspace/uploads/<그 사람>/…`), 그 사람이 구성원인 공유 폴더의 파일(`folder` · `path`)을 읽는다. 다른 사람의 파일과 다른 호스트의 주소는 거절하고, 그 주소로 요청하지 않는다(MUST NOT).
- 형식: 이름이 아니라 파일 내용으로 알아본다. 지원하는 형식은 m4a · mp3 · mp4 · wav · webm · ogg · flac · mpeg이다.
- 언어: 사람의 주 언어로 받아쓴다. 녹음의 언어가 다르면 에이전트가 언어(ISO 639-1)를 줄 수 있다.
- 크기와 시간: 서버에 ffmpeg가 있으면 소리만 16kHz 모노로 바꿔 10분(`PRO_TRANSCRIBE_CHUNK_S`)씩 나눠 받아쓰고, `[분:초]`로 이어 붙인다. ffmpeg가 없으면(운영 서버 이미지) 지원하는 형식이고 25MB 이하일 때만 그대로 보낸다. 그보다 크면 「25MB를 넘는다 · 나눠서 올리라」는 까닭과 나누는 방법을 알려 준다. 한 번의 호출은 에이전트의 MCP 읽기 시간(300초)보다 짧은 240초(`PRO_TRANSCRIBE_FILE_MS`) 안에 끝나고, 끝내지 못한 구간은 `missing`으로 알린다. 아무 설명 없이 시간을 넘기지 않는다.
- 답: 받아쓴 글(`text`), 길이(`duration_s`), 모델, 언어, 나눈 조각 수를 준다. 일부 구간이 비면 `incomplete` · `missing`을 준다.
- 실패: 받아쓰기가 설정되어 있지 않거나(키 없음 — 파일을 읽기 전에 답함) 두 모델이 모두 실패하면, 사람의 화면 언어로 까닭(코드: `http-<상태>` · `timeout` 등)을 알려 준다. 샌드박스에 음성 모델을 설치하지 말고 사람에게 그대로 알리라는 말도 함께 준다. 상위 서버의 주소와 키는 답에 넣지 않는다(MUST NOT).
- 도구 설명에는 말을 글로 옮길 때 늘 이 도구를 쓰고, 샌드박스에 음성 인식 모델(whisper 등)을 설치하거나 내려받지 말라고 적는다.

#### Scenario: 통화 녹음을 받아써 달라고 한다
- **WHEN** 사람이 채팅에 통화 녹음(`통화 녹음.m4a`, 브라우저가 종류를 주지 않음)을 붙이고 「이 통화 녹음 받아써 줘」라고 보낸다
- **THEN** 에이전트는 `transcribe_audio`에 그 첨부의 주소를 주고, 서버는 그 녹음을 사람의 주 언어(한국어)로 받아써 돌려준다
- **AND** 답에 받아쓴 글이 보이고, 답 아래 「어떻게 했나요」에는 「녹음 받아쓰는 중 · 통화 녹음.m4a」가 보인다

#### Scenario: 다른 사람의 녹음이나 다른 사이트의 주소
- **WHEN** 에이전트가 다른 사람의 첨부 주소나 같은 경로를 가진 다른 호스트의 주소를 준다
- **THEN** 도구는 「이 사람의 파일만 받아쓸 수 있어요」(`not_allowed`)로 답하고, 그 주소로 요청하지 않는다

#### Scenario: 25MB가 넘는 녹음, 나누는 도구가 없는 서버
- **WHEN** ffmpeg가 없는 서버에서 26MB짜리 녹음을 받아쓰려 한다
- **THEN** 도구는 받아쓰기 서비스에 보내지 않고, 25MB를 넘고 이 서버에는 나누는 도구가 없다는 까닭과 함께 25MB 이하(보통 20분 안쪽)로 나눠 하나씩 올려 달라고 안내한다

#### Scenario: 긴 녹음, ffmpeg가 있는 서버
- **WHEN** ffmpeg가 있는 서버에서 70초짜리 녹음을 30초 조각(`PRO_TRANSCRIBE_CHUNK_S=30`)으로 받아쓴다
- **THEN** 16kHz 모노 WAV 세 조각이 받아쓰기 서비스에 따로 전달되고, 답에는 `[00:00]` · `[00:30]` · `[01:00]`로 이어 붙인 글과 약 70초라는 길이가 담긴다
- **AND** 한 조각만 실패하면 나머지 글과 함께 `incomplete: true`, `missing: [{from: "01:00", to: "01:05", reason: "http-503"}]`을 돌려준다

#### Scenario: 받아쓰기가 설정되어 있지 않다
- **WHEN** 서버에 받아쓰기 키가 없다
- **THEN** 도구는 파일을 읽지 않고 「이 서버에는 받아쓰기(음성 → 글)가 설정되어 있지 않아요. 관리자에게 받아쓰기 설정을 요청해 주세요.」와 함께 샌드박스에 음성 모델을 설치하지 말라고 답한다

#### Scenario: 받아쓰기 서비스가 답하지 않는다
- **WHEN** 받아쓰기 서비스가 아무 응답도 하지 않는다
- **THEN** 도구는 정해진 시간(240초) 안에 두 모델을 시도한 뒤 「받아쓰기 서비스가 이 녹음을 받아쓰지 못했어요(timeout)」로 답한다

---

### Requirement: 녹음 · 영상을 붙이면 에이전트는 서버의 받아쓰기를 안내받는다
시스템은 사람이 채팅에 붙인 파일 가운데 소리 · 영상 파일이 있으면, 에이전트에게 보내는 메시지에 「녹음 · 영상 첨부」 한 줄을 붙여야 한다(SHALL). 이 줄에는 파일 이름, `transcribe_audio`에 줄 `file` 값(그 첨부의 주소), 샌드박스에 음성 인식 모델을 설치하거나 내려받지 말라는 말이 들어간다. 소리 · 영상인지는 파일의 종류로 정한다. 브라우저가 종류를 주지 않았거나 다른 종류를 주었으면, 올릴 때 파일 내용으로 확인한 종류를 쓴다. 사람이 쓴 말의 뜻으로 정하지 않는다.
- 이 줄은 `pgpt-models`가 그 턴의 회사 에이전트에 실제로 연결되어 있을 때만 도구를 가리킨다. `/api/config`의 `agentTools.models`와 같은 기준으로 판단하고, 2초 안에 답이 없거나 오류가 나면 연결되어 있지 않은 것으로 본다. 연결되어 있지 않으면(공통 목록에 아직 줄이 없거나 회사가 꺼 둔 경우) 이 줄은 이 작업 공간에 받아쓰기 도구가 아직 연결되어 있지 않다고 알린다. 샌드박스에 음성 인식 모델을 설치하거나 내려받지 말고, 받아쓸 수 없다는 것을 사람에게 바로 알리며, 가능한 방법(입력창의 마이크로 말해 받아쓰기, 관리자에게 연결 요청)을 함께 알려 주라고 한다. 이때는 `transcribe_audio`와 첨부 주소를 적지 않는다.

#### Scenario: 종류 없는 녹음을 붙인다
- **WHEN** 브라우저가 `application/octet-stream`으로 올린 m4a 녹음을 붙이고 받아써 달라고 한다
- **THEN** 첨부의 종류는 `audio/mp4`가 되고, 에이전트가 받는 메시지에 「녹음 · 영상 첨부 — 「통화 녹음」 file: "<그 첨부의 주소>"」 줄과 transcribe_audio 안내가 붙는다

#### Scenario: 문서만 붙인다
- **WHEN** PDF만 붙이고 요약해 달라고 한다
- **THEN** 메시지에 「녹음 · 영상 첨부」 줄이 없다

#### Scenario: 받아쓰기 도구가 아직 연결되어 있지 않다
- **WHEN** 운영 공통 MCP 목록에 `pgpt-models`가 아직 없거나 회사가 꺼 둔 상태에서 사람이 통화 녹음을 첨부하고 받아써 달라고 한다
- **THEN** 에이전트가 받는 메시지의 녹음 줄은 「이 작업 공간에는 아직 받아쓰기(음성 → 글) 도구가 연결되어 있지 않아요」로 시작하고, 샌드박스에 음성 모델을 설치하지 말며 사람에게 바로 알리고 입력창의 마이크 사용 · 관리자에게 연결 요청을 안내하라고 한다
- **AND** 그 줄에는 `transcribe_audio`와 첨부 주소가 없다
