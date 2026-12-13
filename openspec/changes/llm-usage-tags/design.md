# ADR: 모델 호출마다 기능 · 일 · 프로젝트 · 회사 꼬리표와 사람을 요청 머리로 실어 LiteLLM 이 모으게 한다

- 상태: 채택 · 2026-12-13 (구현 · 시험 끝, 검수 요청)
- 결정 기록: D 번호 없음 — 채팅(PO) 요청이라 proposal 승인 없이 곧바로 구현했다(갈래 A — 스펙 · 설계는 구현 뒤 역으로). 아래 결정은 모두 구현자의 위임 판단이다. 「사람별 보기를 믿으려면 Lite 전용 가상 키」는 사용자 결정으로 남긴다(Risks / Trade-offs).
- 스펙: `openspec/specs/llm-usage-tags`(새 capability) 「모든 모델 호출은 기능 · 일 · 프로젝트 · 회사 꼬리표와 사람을 달고 LiteLLM 에 간다」 외 5
- 설계 노트: 운영 문서 `docs/llm-usage-tags/README.md`(이름 목록 · 보는 법 — 관리 화면 · 관리 API · SQL)
- PR: uengine-oss/process-gpt-lite 가지 `feat/llm-usage-tags` · uengine-oss/process-gpt-deepagents#23
- 작업 보드: change `lite/llm-usage-tags`
- 바탕: origin/main 5a33c0e6 · LiteLLM v1.82.3(운영과 같은 판 — 휠 소스를 읽고, 같은 판 이미지로 시험)

## Context

운영 Claude 비용이 이틀에 $121(12-11~13)인데 어디에 쓰였는지 알 수 없다. 2026-12-13 운영 LiteLLM 의 사용 기록(`/spend/logs/ui`)에는 `request_tags` 에 LiteLLM 이 스스로 붙인 `User-Agent: node`(Lite) · `User-Agent: OpenAI/Python`(deepagents)뿐이고, `end_user` 는 비어 있다.

코드에서 확인한 것(검토 대상: Lite `server/lib/usage.js` · `llm.js` · `llmKeys.js` · `agentMeta.js`, deepagents `core/llm/model.py`):

- Lite 에는 요청 · 일마다의 맥락(AsyncLocalStorage — 사람 · 기능)이 이미 있었다. 로그인한 요청은 주소의 영역으로 기능을 정하고, 뒷일은 사람만 넣어 연다. 그래서 메일 확인 · 예약 작업 · 색인 같은 뒷일은 기능이 없다(`other`).
- `PRO_LLM_KEYS=litellm` 은 사람 · 회사별 가상 키와 본문 `metadata.tags: ["feature:…"]` 를 붙인다. 운영은 꺼져 있고, 켜면 요금제 한도 집행까지 같이 켜진다 — 범위 밖.
- 모델 호출은 대부분 채팅 클라이언트 한 곳을 지난다. 그 밖에 메시지 번역 · 받아쓰기 · 회의 통역(음성 · 실시간 번역)이 OpenAI 호환 주소(운영은 litellm-proxy)를 직접 부른다. 임베딩은 판정 서버(bge-m3)라 LiteLLM 밖이다.
- deepagents 로 가는 요청은 모두 metadata 를 만드는 한 도우미를 지난다(채팅 턴 · 예약 작업 · 공유 폴더 실행). 키 모드가 보내는 머리 X-LLM-Key · X-LLM-Tags 는 deepagents 가 읽지 않는다(그 저장소에 없음).
- 운영 LiteLLM 설정(process-gpt-k8s `litellm-proxy.yaml`): `enable_tag_filtering` · `reject_clientside_metadata_tags` 없음, `drop_params: true`. 훅 `claude_compat` 는 `user` · `metadata` 를 건드리지 않는다. 서비스 키 `process-gpt` 하나를 Lite · deepagents · 다른 Process GPT 서비스가 같이 쓴다.
- 설치판의 기본 `LLM_BASE_URL` 은 OpenAI 그 자체다 — LiteLLM 이 아닌 끝점에서도 깨지면 안 된다.

## Goals / Non-Goals

**Goals:** Lite 의 모든 모델 호출(과 Lite 가 맡긴 deepagents 의 호출)이 기능 · 일 · 프로젝트 · 회사 꼬리표와 사람을 달고, LiteLLM 이 꼬리표 · 사람별로 토큰 · 비용을 모은다. 운영자가 그것을 보는 길을 문서로 남긴다. 개인정보는 싣지 않는다.

**Non-Goals:** PRO_LLM_KEYS 를 운영에서 켜기(한도 집행), 사용량 화면 새로 만들기, 다른 서비스(대화 나누기 라우터 · 문서 편집 서버 · Process GPT 본판 서비스)의 호출에 꼬리표 달기.

## Decisions

### 1. 꼬리표는 요청 머리 `x-litellm-tags` 로 싣는다

LiteLLM v1.82.3 에서 꼬리표가 들어가는 길은 셋이다. 휠 `litellm-1.82.3-py3-none-any.whl` 의 소스에서 확인했다.

- `litellm/proxy/litellm_pre_call_utils.py` `add_request_tag_to_metadata`(848–866행)는 머리 `x-litellm-tags`(쉼표로 나눠 공백을 뗌) 또는 본문 맨 위 `tags`(목록)를 읽는다. `add_litellm_data_to_request` 가 그것을 그 경로의 메타데이터에 넣는다(1210행). 메타데이터 변수는 chat/completions 가 `metadata`, `/responses` · `/v1/messages` 가 `litellm_metadata` 다(65–89행). 머리는 어느 경로든 맞는 쪽으로 간다. 머리 이름이 `SpecialHeaders`(`_types.py` 3866행)에 없어 `clean_headers`(257행)가 지우지 않는다.
- 본문 `metadata.tags` 는 사용자가 준 `metadata` 가 그대로 그 요청의 메타데이터가 된다(같은 파일 951–953행). 위 머리 · 맨 위 `tags` 가 있으면 1210행이 덮어쓴다.
- 기록은 이렇게 남는다.
  - `litellm/litellm_core_utils/litellm_logging.py` `_get_request_tags`(5156–5178행)가 `metadata.tags`(없으면 `litellm_metadata.tags`)에 User-Agent 꼬리표를 더한다.
  - `litellm/proxy/spend_tracking/spend_tracking_utils.py`(315–324행)가 그것을 `LiteLLM_SpendLogs.request_tags` 로 쓴다.
  - `litellm/proxy/db/db_spend_update_writer.py` `add_spend_log_transaction_to_daily_tag_transaction`(2135–2175행)이 꼬리표마다 `LiteLLM_DailyTagSpend` 줄(꼬리표 × 날짜 × 키 × 모델 × 제공자 × 경로)에 더한다.
  - 가상 키로 부른 호출도 같은 길이다. 키 종류에 따라 갈리는 곳이 없고, LUT-E-01 이 가상 키로 확인했다.

머리를 고른 까닭은 셋이다.
1. 본문을 건드리지 않아 LiteLLM 이 아닌 끝점에서 안전하다. OpenAI 는 본문 `metadata` 값이 문자열이어야 해서 `metadata.tags` 목록을 400 으로 거절하는데, 설치판 기본 끝점이 OpenAI 다.
2. deepagents 가 Responses API 를 쓰면(설치판 OpenAI 기본) 본문 `metadata.tags` 는 `litellm_metadata` 로 읽히지 않는다. 머리는 맞는 쪽으로 간다.
3. Node `fetch` 와 langchain `default_headers` 어느 쪽이든 한 줄이다.

`PRO_LLM_KEYS=litellm` 일 때는 같은 꼬리표를 본문 `metadata.tags` 에도 넣는다(키 모드가 하던 그대로). 기능별 예산 확인 `auth_checks.py _tag_max_budget_check` 는 꼬리표를 `get_tags_from_request_body`(`common_utils/http_parsing_utils.py` 418–442행)로 읽는다. 이 함수는 본문 `metadata.tags` 와 맨 위 `tags` 만 본다. 이때 머리의 꼬리표도 키의 것(`pool:extra` 포함)으로 맞춘다. 그러지 않으면 1210행의 덮어쓰기가 `pool:extra` 를 지운다.

**고르지 않은 안:**
- 본문 `metadata.tags` 만(키 모드의 길을 늘 켜기): OpenAI 직결 설치판에서 모든 호출이 400 이다. 끝점이 LiteLLM 인지 설정으로 따로 물어야 하고, Responses 경로에서 빠진다.
- 본문 맨 위 `tags`: LiteLLM 은 읽고 `drop_params` 로 제공자에 보내지 않는다. 하지만 LiteLLM 이 아닌 끝점에는 모르는 필드라 엄격한 서버가 거절한다.
- 꼬리표 대신 기능마다 키를 나누기: 키 관리가 늘고, 프로젝트처럼 많은 단위에는 맞지 않는다.

### 2. 사람은 `user` 필드와 `x-litellm-end-user-id` 머리로 보내고, 늘 하나를 댄다(없으면 `system`)

LiteLLM 의 end user 는 `litellm/proxy/auth/auth_utils.py get_end_user_id_from_request_body`(709행~)가 정한다. 머리 `x-litellm-customer-id` · `x-litellm-end-user-id`(`constants.py` 1251행)를 먼저 보고, 다음으로 본문 `user` 를 본다. 정한 end user 는 사용 기록의 `end_user` 와 `LiteLLM_DailyEndUserSpend` 로 간다. 채팅 호출은 OpenAI 호환 `user` 필드(요청대로)와 머리를 함께 보내고, 본문이 JSON 이 아닌 받아쓰기 · 음성은 머리만 보낸다. Anthropic 모델로 가면 LiteLLM 이 `user` 를 Anthropic 의 `metadata.user_id` 로 옮긴다(이메일 꼴은 빼고). 무작위 UUID 라 사람을 드러내지 않는다.

**`user` 를 거절하는 끝점(위임 판단):** 끝점이 400 으로 `user` 필드를 거절하면 그 모델의 호출을 `user` 없이 다시 보내고 기억한다. 거절은 끝점이 내는 기계 문구(OpenAI 의 「Unrecognized request argument supplied: user」, 엄격한 서버의 `('body', 'user')` 「Extra inputs are not permitted」)를 읽어 안다. 이는 사람의 말이 아니라 API 오류의 꼴이고, 모델 호환(`llm-model-compat` 「모델이 거절한 temperature는 빼고 다시 보내며 이를 기억한다」)이 같은 자리에서 같은 방식으로 한다. 「400 이면 `user` 를 빼고 한 번 더」처럼 문구를 보지 않는 규칙은 다른 까닭의 400(잘못된 모델 이름 등)에도 사람을 버리게 되어 고르지 않았다.

**늘 하나를 대는 까닭(시험에서 찾음):** 처음 판은 사람이 없는 호출에 아무것도 대지 않았다. 그러자 LUT-E-01 에서 한울의 폴더 색인(사람 없음)이 가나 윤가람의 것으로 셈해졌다. 따로 확인해 보니, 같은 키로 사람 A → B → 없음 → C → 없음 을 부르면 「없음」 두 번이 모두 A 였다. LiteLLM 이 키의 인증 캐시를 처음 채운 요청의 end user 를 캐시된 객체에 지니고, end user 가 없는 요청에 그대로 쓰는 것으로 보인다(`user_api_key_auth.py` 1152행은 캐시를 놓친 길에서만 다시 정한다). 그래서 Lite 는 사람이 없으면 `system`(키 모드의 SYSTEM 과 같은 낱말)을 대고, deepagents 는 꼬리표가 없는 요청에도 늘 `system` 을 댄다.

**고르지 않은 안:**
- 사람을 end user 대신 꼬리표 `user:<id>` 로: 다른 서비스를 흐리지 않는다. 하지만 요청(「사람은 user 필드로」)과 다르고, LiteLLM 의 Customer Usage · 사람별 예산을 못 쓴다. 사용자가 고르면 꼬리표를 만드는 한 곳만 바꾸면 된다.
- 사람이 없을 때 비워 두기: 위처럼 잘못 셈해진다.

### 3. 맥락은 하나다 — 이미 있는 요청 · 일 맥락을 넓힌다

새 저장소를 두지 않고, 이미 있는 맥락에 일 이름과 프로젝트를 더했다.
- 꼬리표는 그 맥락에서 한 곳이 만든다. 머리로 바꾸는 곳, deepagents metadata 로 바꾸는 곳은 그 결과를 쓴다.
- 영역 → 기능 표를 넓혔다(ontology → `process_map`, local-agents → `local_agent`, agenda, mail-out, todos · instances → `process` …). 많이 쓰는 화면이 `other` 로 뭉치지 않게 하려는 것이다.
- 일 이름 → 기능은 한 목록에만 둔다. 뒷일은 시작하는 곳에서 이름을 단다.
  - 서버가 시작할 때 일을 거는 자리: 메일 확인 · 분 시계 · 브라우저 · 스킬 · 마이닝 · 폴더 · 단계 다시 · 병목 · 팀원 물음 · 약속 · 드라이브 · PDF · 자가 점검 · 내 PC, 그리고 라우트 모듈이 거는 회의 · 팀 · 구매 지켜보기.
  - 그 사람의 일로 돌리는 자리: 메일 · 예약 작업 · 알림 답 · 팀원 답 · 브라우저 단계 · PC 화면 · 구매 요약 · 폴더 이어 하기 · PDF · 단계 화면 · 자리 비움.
  - 맥락은 그 안에서 만든 타이머 · 약속에 이어지므로 타이머 하나하나를 고치지 않아도 된다. 요청이 시작한 지도의 뒷일(다시 셈하기 · 갈림길 · 후보 · 다듬기 · 메일 이력)은 그 자리에서 감쌌다.
- 그 사람의 일로 돌리는 도우미에 꼬리표 인자를 더했다. 주지 않으면 바깥 맥락의 기능 · 일을 이어받는다.
- 브라우저 작업은 어디서 시작했든 기능이 `browser` 이고, 사람은 그 작업의 주인이다. 에이전트의 브라우저 도구로 시작한 작업은 맥락이 없기 때문이다.
- Lite 의 도구 서버(`/mcp/<서버>`)는 `agent_tool` 일과 그 서버의 기능으로 센다.

**고르지 않은 안:**
- 호출하는 곳마다 꼬리표 인자를 넘기기: 모델을 부르는 모듈이 80개가 넘어 빠뜨리기 쉽다.
- 호출 스택이나 말에서 기능을 짐작하기: 뜻을 규칙으로 짐작하지 않는다는 원칙과 어긋나고, 틀리기 쉽다.

### 4. 프로젝트 — 턴은 저만의 맥락에서 돌고, 방을 안 뒤에 표시한다

턴은 저만의 맥락에서 돈다. 방을 읽어 프로젝트이면 그 맥락에 프로젝트를 단다. 그러면 앞단 계획 · 판정 · 에이전트 요청 · 턴 뒤 계획 · 마일스톤 갱신이 이어받고, 턴을 시작한 요청(같은 요청의 다른 일)에는 번지지 않는다. 계획 · 마일스톤 갱신은 라우트에서도 불리므로, 그 모델 호출의 기본값이 프로젝트를 단다(시험이 넘기는 호출 함수는 그대로).

**고르지 않은 안:**
- `/api/threads/:id/…` 주소에서 방을 읽어 붙이기: 요청마다 DB 를 읽어야 한다.
- 턴 시작 전에 방을 따로 읽기: 턴이 이미 방을 읽는다.

### 5. 개인정보 — 꼴이 아니면 뺀다

기능 · 일은 소문자 낱말, 프로젝트 · 사람은 id 꼴, 회사는 회사 id 꼴만 보낸다. 다듬지 않고 뺀다. 그래서 「kim@corp.com」 은 사람 `system` 이 되고, 「메일 확인」 은 `other` 가 된다. 브라우저 단계의 주인을 주소로만 아는 경우(users 행이 없을 때)에도 주소가 나가지 않는다. 쉼표가 든 값은 머리에서 두 꼬리표로 갈라지므로 뺀다.

### 6. deepagents — 요청 metadata 로 받아, 그 요청 동안 만드는 모델의 머리로 싣는다

Lite 는 에이전트 요청 metadata 에 `llm_tags` · `llm_user` 를 넣는다. 모든 `/chat/stream` 요청이 한 도우미를 지나고, 시험이 이를 확인한다. deepagents 는 요청을 시작할 때(숨길 도구 목록을 읽는 자리) metadata 를 읽어 요청마다의 contextvar 에 두고, 요청이 끝나면 되돌린다. 모델은 요청마다 만들어지므로 `ChatOpenAI(default_headers=…)` 로 그 요청의 머리를 싣는다. 꼴이 아닌 값은 버린다. 꼬리표가 없는 요청(본판 업무 실행)은 꼬리표 없이 사람만 `system` 으로 댄다.

키 모드의 머리 X-LLM-Key · X-LLM-Tags 는 그대로 둔다. deepagents 가 사람 키를 쓰게 하는 일은 키 모드의 몫이라 이번 범위 밖이다. 그래서 키 모드에서는 deepagents 로 가는 `llm_tags` 에 `pool:extra` 가 없다. Lite 자신의 호출과 다른 점이다.

**고르지 않은 안:**
- X-LLM-Tags 머리를 deepagents 가 읽게: SDK 가 채팅 경로의 요청 머리를 executor 에 넘기지 않는다. 그리고 이미 쓰는 metadata 길(숨길 도구 · 허용 목록)이 있다.
- httpx 훅으로 호출 때마다 contextvar 를 읽기: 모델이 요청마다 만들어지므로 필요 없다.

### 7. 보는 법 — 화면은 만들지 않고 문서로 남긴다

운영 문서에 세 길을 적었다.
- LiteLLM 관리 화면: Usage › Tag Usage · Customer Usage, Logs 의 한 줄.
- 관리 API: `/tag/daily/activity` · `/customer/daily/activity`.
- SQL: `LiteLLM_DailyTagSpend`, `LiteLLM_SpendLogs.request_tags`, `LiteLLM_DailyEndUserSpend`.

여러 꼬리표를 함께 걸러 보면 LiteLLM 의 합계가 한 호출을 꼬리표 수만큼 센다(`tag_management_endpoints.py` 의 주석대로). 「한 회사 안에서 기능별」 같은 묶음은 SpendLogs SQL 로 본다. 키 모드의 월 사용량 읽기(회사 팀의 키에 묶인 `feature:%`)는 그대로 둔다. 키가 꺼진 운영에서는 회사 팀이 없어 0 이고, 키 모드에서는 그대로 맞다.

## 그림

```mermaid
classDiagram
  class usage_js {
    <<module>>
    AsyncLocalStorage store
    withUsage(ctx, fn)
    setUsage(ctx)
    featureOf(path)
    JOBS
    jobOf(kind, ctx)
    asJob(kind, fn, ctx)
    forProject(id, fn)
    labels() tags, user
    usageHeaders(labels, tags)
  }
  class lang_js {
    <<module>>
    asUser(userId, fn, labels)
  }
  class llm_js {
    <<module>>
    post(payload) user, x-litellm-tags, x-litellm-end-user-id
    learn() noUser
  }
  class llmKeys_js {
    <<module>>
    current(pool) tags = labels + pool:extra
    bodyTags(auth) metadata.tags
  }
  class agentMeta_js {
    <<module>>
    labelMeta() llm_tags, llm_user
    agentMetadata(own, extra)
  }
  class agent_js {
    <<module>>
    runTurn() withUsage(empty)
    handleTurn() setUsage(project)
  }
  class usage_tags_py {
    <<module deepagents>>
    labels_from_metadata(metadata)
    set_llm_labels(tags, user)
    llm_label_headers()
  }
  class model_py {
    <<module deepagents>>
    _build_model() ChatOpenAI default_headers
  }
  class LiteLLM_SpendLogs {
    <<table LiteLLM>>
    request_tags jsonb
    end_user
    spend
    total_tokens
  }
  class LiteLLM_DailyTagSpend {
    <<table LiteLLM>>
    tag
    date
    api_key
    model
    prompt_tokens
    completion_tokens
    spend
    api_requests
  }
  class LiteLLM_DailyEndUserSpend {
    <<table LiteLLM>>
    end_user_id
    date
    spend
  }
  lang_js --> usage_js : withUsage
  agent_js --> usage_js : withUsage · setUsage
  llm_js --> usage_js : labels · usageHeaders
  llmKeys_js --> usage_js : labels
  llm_js --> llmKeys_js : send · bodyTags
  agentMeta_js --> usage_js : labels
  agent_js --> agentMeta_js : metadata
  usage_tags_py <.. agentMeta_js : metadata.llm_tags · llm_user
  model_py --> usage_tags_py : llm_label_headers
  llm_js ..> LiteLLM_SpendLogs : 호출마다
  model_py ..> LiteLLM_SpendLogs : 호출마다
  LiteLLM_SpendLogs ..> LiteLLM_DailyTagSpend : 꼬리표마다 더함
  LiteLLM_SpendLogs ..> LiteLLM_DailyEndUserSpend : 사람마다 더함
```

```mermaid
sequenceDiagram
  participant T as 분 시계 (asJob schedule_run)
  participant M as 예약 작업 실행
  participant U as usage 맥락
  participant L as llm.js post
  participant D as deepagents
  participant X as LiteLLM
  T->>M: 그 분의 예약 작업
  M->>U: asUser(주인, fn, jobOf('schedule_run'))
  Note over U: feature:mission · job:schedule_run · tenant · 사람
  M->>L: 앞단 판정
  L->>X: 머리 x-litellm-tags · x-litellm-end-user-id, 본문 user
  alt 끝점이 user 필드를 거절(400)
    X-->>L: Unrecognized request argument supplied: user
    L->>X: user 없이 다시(머리는 그대로), 그 모델은 그 뒤로 빼고
  end
  alt PRO_LLM_KEYS=litellm
    L->>X: 같은 꼬리표를 본문 metadata.tags 에도(예산 확인)
  end
  M->>D: /chat/stream metadata.llm_tags · llm_user
  alt 이 metadata 를 아는 deepagents
    D->>X: 모델 호출마다 같은 머리
  else 예전 deepagents
    D->>X: 꼬리표 없음(User-Agent 만)
  end
  opt 끝점이 LiteLLM 이 아님(OpenAI · 게이트웨이)
    Note over L,X: 머리는 무시되고 호출은 그대로 — 집계는 없음
  end
  X-->>X: SpendLogs(request_tags · end_user), DailyTagSpend 꼬리표마다, DailyEndUserSpend
```

배포 변화 없음 — 새 서비스 · 파드 · 환경 변수 없음. Lite 서버와 deepagents 가 같은 LiteLLM 에 머리 두 개를 더 보낼 뿐이다.

## 여러 사용자 · 여러 대일 때

- 맥락은 요청 · 일마다 있다(Lite 의 AsyncLocalStorage, deepagents 의 contextvar). 그래서 서버 여러 대와 동시 요청이 섞이지 않는다(UT-03, DA-UT-01 의 동시 요청). 공유 상태는 없다.
- 모으기는 LiteLLM(DB)이 한다. `LiteLLM_DailyTagSpend` 는 꼬리표 × 날짜 × 키 × 모델마다 한 줄이다. 하루 줄 수는 고정 낱말 수(수십)에 그 날 쓰인 프로젝트 수만큼 더 늘어, 하루 수백 줄 수준이다. 사용 기록(`LiteLLM_SpendLogs`)은 호출마다 한 줄인데, 이는 전과 같다. 보관 기간은 LiteLLM 설정을 따른다.
- 비용은 호출마다 머리 두 줄이다. 키 모드에서만 LiteLLM 이 본문 꼬리표의 예산을 캐시 → DB 로 찾는다(이미 그랬다).
- 작업 파드(PDF 쪽 읽기)도 같은 맥락 규칙으로 꼬리표를 단다.

## Risks / Trade-offs

- [공유 키에서 사람별 보기가 흐려짐] 운영은 `process-gpt` 키 하나를 Lite · deepagents · 다른 서비스가 같이 쓴다. 사람을 대지 않는 다른 서비스의 호출은 그 키가 처음 본 사람(이제는 Lite 의 한 사람일 수 있음)으로 셈해질 수 있다. 꼬리표 · 비용 합계에는 영향이 없다. → Lite 와 deepagents 는 늘 사람을 댄다. 운영 문서에 적었다. Lite 전용 가상 키(`PRO_LLM_API_KEY`)를 주거나 사람을 꼬리표로 바꾸는 것은 **사용자 결정**이다.
- [꼬리표 수가 늘어남] 프로젝트가 많으면 일별 꼬리표 줄이 는다. → 하루 수백 줄 수준이라 지켜보기만 한다. 줄이려면 프로젝트 꼬리표만 SpendLogs 로 보는 길이 있다.
- [꼬리표 없는 호출이 남음] 대화 나누기 라우터 · 문서 편집 서버 · 지도의 문서 읽기 프로그램 · Process GPT 본판 서비스. → 범위 밖이다. 운영 문서에 적었고, 필요하면 같은 머리를 다는 후속 change 로 한다.
- [끝점이 `user` 를 거절] → 그 모델은 `user` 없이 다시 보내고 기억한다(UT-05). 사람은 머리로 남는다.
- [키 모드의 꼬리표가 늘어남] 키 모드에서 본문 꼬리표가 `feature:` 하나에서 job · project · tenant 까지 늘어, LiteLLM 의 꼬리표 예산 확인이 꼬리표마다 캐시 → DB(꼬리표 테이블 한 번의 묶음 조회)를 본다. → 운영은 키 모드가 꺼져 있다. 켤 때 예산 확인 지연을 재고, 필요하면 키 모드 본문에는 `feature:` · `pool:` 만 두고 나머지는 머리로만 보낸다.
- [대기열을 지나는 일은 프로젝트를 잇지 않음] 그림 PDF 쪽 읽기처럼 작업 파드가 하는 일은 회사 · 사람 · 일 이름만 일거리 행에서 되살린다. → 범위 밖(스펙에 적음). 필요하면 일거리 행에 프로젝트를 담는다.
- [LiteLLM 의 꼬리표 설정] `enable_tag_filtering` 을 켜면 꼬리표가 모델 고르기에 쓰이고, `reject_clientside_metadata_tags` 를 켜면 키 모드의 본문 꼬리표가 거절된다. → 운영은 둘 다 꺼져 있다(Context). 운영 문서에 적었다.
- [웹소켓 · LISTEN 으로 들어오는 일] 그 연결을 만든 맥락을 이어받는다. → 대부분 서버가 시작할 때 일 이름으로 감싼 자리에서 만들어진다. 아닌 것은 `other` 로 셈해진다.

## 결과

- Lite 의 모델 호출과 Lite 가 맡긴 deepagents 의 호출이 기능 · 일 · 프로젝트 · 회사 꼬리표와 사람을 단다. 배포 뒤 운영 LiteLLM 관리 화면 Usage › Tag Usage 에서 `feature:` · `job:` · `project:` 를 걸러 하루 단위 토큰 · 비용을 본다.
- 시험
  - Lite 단위 UT-01~07.
  - 실제 LiteLLM v1.82.3 과 함께 돌린 LUT-E-01. 회사 둘 · 사람 셋 · 일 셋 · 프로젝트 하나 · deepagents 한 번을 돌려, 꼬리표별 · 사람별 집계와 관리 API 를 되읽었다. 관리 화면 사진도 남겼다.
  - deepagents DA-UT-01(4).
- 지켜볼 것
  - 배포 다음 날 운영의 `LiteLLM_DailyTagSpend` 에서 `feature:other` 비율이 높은지 본다. 높으면 영역 표나 일 이름을 더한다.
  - 공유 키 결정(위)도 지켜본다.
