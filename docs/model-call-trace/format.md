# 모델 호출 기록의 꼴 — `model-trace/1`

실행(한 번의 일) 하나를 JSON 문서 하나로 냅니다. 관리자 화면의 「JSON 내려받기」, 시험, 평가가 모두 같은 꼴을 냅니다.

- 검사용 스키마: [format.schema.json](format.schema.json)
- 지어낸 보기: [example.json](example.json) — 자료 셋을 나란히 정리하고, 하나가 출력 한도에서 끊겨 다시 부른 실행

칸 이름은 [OpenTelemetry 생성 AI 약속](https://github.com/open-telemetry/semantic-conventions-genai)(2026-12-28 현재 상태: Development)을 따릅니다. 그 약속에 없는 것만 `pgpt.` 을 붙입니다. 약속이 아직 바뀔 수 있으므로 문서마다 `format` 에 판을 적습니다. OTLP 로 보내는 꼴은 아닙니다. 필요하면 `spans` 를 옮겨 만들 수 있게 번호와 이름만 맞춥니다.

## 문서

| 칸 | 뜻 |
|---|---|
| `format` | 늘 `model-trace/1`. 칸을 더하면 그대로 두고, 뜻이 바뀌거나 없어지면 숫자를 올립니다. 읽는 쪽은 모르는 칸을 무시합니다. |
| `run` | 실행의 요약 |
| `spans` | 실행 안의 마디. 시작한 차례대로 |
| `prompts` | 쓰인 프롬프트 틀. 열쇠는 `이름@판` |
| `truncated` | 마디가 너무 많아 일부만 실었으면 `true` |

### `run`

| 칸 | 뜻 |
|---|---|
| `id` | 실행 번호. 32자리 16진수(W3C trace-id) |
| `source` | `app` 제품 · `test` 시험 · `eval` 평가 |
| `name` | 시험과 평가가 붙인 이름. 제품에서는 없음 |
| `feature` · `job` | 사용량 꼬리표와 같은 낱말. `job` 은 뒤에서 도는 일만 |
| `start_time` · `duration_ms` | 첫 마디의 시작(ISO 8601, UTC) · 마지막 마디의 끝까지 |
| `status` | `error` 오류로 끝난 호출이 있음 · `cut` 답이 끊긴 호출이 있음 · `ok` 둘 다 없음. 앞의 것이 이깁니다 |
| `calls` · `errors` · `cuts` | 모델 호출 수 · 오류 수 · 끊긴 수. 사람이나 서버가 멈춘 호출(`error.type` 이 `aborted`)은 오류로 세지 않습니다 |
| `usage` | `input_tokens` · `output_tokens` · `reasoning_output_tokens` 의 합. 제공자가 알려 준 것만 |

`status` 는 호출의 결과입니다. 끊긴 호출을 다시 불러 일이 끝까지 됐어도 `cut` 입니다.

### `spans[]`

| 칸 | 뜻 |
|---|---|
| `span_id` | 16자리 16진수 |
| `parent_span_id` | 부모 마디. 맨 위는 `null` |
| `kind` | `call` 모델 호출 · `step` 호출을 묶은 단계 · `agent` 에이전트 서비스에 맡긴 일(안의 호출은 보이지 않음) |
| `name` | 화면에 보일 짧은 이름 |
| `start_time` · `duration_ms` | 시작 · 걸린 시간 |
| `status` | `ok` · `cut` · `error` |
| `attributes` | 아래 표 |
| `links` | 다른 마디와의 관계. `{ "span_id", "rel" }`, `rel` 은 `retry_of`(그 호출을 다시 부름) |
| `body` | 본문. 없으면 `null` |

나란히 부른 호출은 부모가 같고 시간이 겹칩니다. 차례는 `start_time` 으로 봅니다.

### `attributes`

| 이름 | 뜻 |
|---|---|
| `gen_ai.operation.name` | `chat` · `speech_to_text` · `text_to_speech` 등 |
| `gen_ai.request.model` · `gen_ai.response.model` | 부른 모델 · 답한 모델 |
| `gen_ai.request.max_tokens` | 출력 한도. 없으면 정하지 않은 것 |
| `gen_ai.request.temperature` · `gen_ai.request.reasoning.level` · `gen_ai.request.stream` | 보낸 설정 |
| `gen_ai.output.type` | `text` · `json` |
| `gen_ai.response.finish_reasons` | 제공자가 준 끝난 까닭 그대로. `length` 는 한도에서 끊김 |
| `gen_ai.usage.input_tokens` · `gen_ai.usage.output_tokens` | 토큰 |
| `gen_ai.usage.reasoning.output_tokens` | 출력 가운데 생각에 쓴 토큰. 제공자가 알려 줄 때만 |
| `gen_ai.usage.cache_read.input_tokens` | 캐시에서 읽은 입력 토큰. 알려 줄 때만 |
| `gen_ai.prompt.name` · `gen_ai.prompt.version` | 프롬프트 이름 · 틀 내용의 해시(앞 12자리). 둘 다 없으면 이름을 붙이지 않은 호출 |
| `error.type` | `refused` 제공자의 거절 · `cut` 한도에서 끊겨 답을 쓰지 못함 · `unread` 비었거나 JSON 이 아님 · `timeout` · `aborted` 사람이나 서버가 멈춤 · `network` · `error` |
| `pgpt.error.status` | 제공자의 HTTP 상태 |
| `pgpt.feature` · `pgpt.job` | 이 호출의 기능과 일 |
| `pgpt.schema.name` | 답에 요구한 JSON 스키마 이름 |
| `pgpt.http.attempts` | 호출 하나를 이루려고 보낸 요청 수. 1 이면 적지 않음 |
| `pgpt.input.chars` · `pgpt.output.chars` | 넣은 글 · 받은 글의 글자 수 |
| `pgpt.input.media` | 그림 · 소리 · 파일. `[{ "type", "bytes" }]`, 내용은 없음 |
| `pgpt.body` | 본문이 있거나 없는 까닭: `kept` · `off` · `excluded` 남기지 않는 기능 · `private` 볼 수 없는 사람 · `lost` DB 가 답하지 않아 저장하지 못함 · `expired` · `erased` |

### `body`

| 칸 | 뜻 |
|---|---|
| `gen_ai.input.messages` | `[{ "role", "parts": [{ "type": "text", "content" }] }]`. 도구를 부른 것은 `tool_call`, 그 결과는 `tool_call_response`, 그림과 파일은 `{ "type": "media", "media_type", "bytes" }` |
| `gen_ai.output.messages` | 같은 꼴에 `finish_reason` |
| `gen_ai.prompt.variables` | 틀에 채운 값. 부르는 곳이 알려 준 것만 |
| `truncated` | 길어서 가운데를 뺐으면 `true` |

비밀값은 `[masked]` 로 바뀌어 있습니다.

### `prompts["이름@판"]`

`{ "name", "version", "source", "template" }`. `source` 는 `bundled`(제품에 든 것) · `company`(회사가 고친 것) · `code`.

## 저장소에 붙일 때

시험과 평가에서 지어낸 자료로 만든 문서(`source` 가 `test` 나 `eval`)만 붙입니다. 제품에서 내려받은 문서(`app`)는 붙이지 않습니다.
