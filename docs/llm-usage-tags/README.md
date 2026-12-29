# 모델 사용량 꼬리표 — 기능 · 일 · 프로젝트 · 회사 · 사람별 토큰과 비용 보기

Process GPT Lite 는 모델을 부를 때마다 그 호출이 **어디에 쓰였는지**를 꼬리표로 붙여 LiteLLM 에 보냅니다. LiteLLM 은 꼬리표마다 토큰과 비용을 하루 단위로 모으므로, 「메일 확인에 얼마」, 「예약 작업에 얼마」, 「이 프로젝트에 얼마」를 볼 수 있습니다. (change `llm-usage-tags`, 2026-12-13)

- 따로 켤 설정은 없습니다. `PRO_LLM_KEYS` 를 켜지 않아도 늘 붙습니다.
- 꼬리표에는 id 와 정해진 낱말만 들어갑니다. 이름 · 메일 주소 · 제목 · 메시지 내용은 들어가지 않습니다.
- LiteLLM 이 아닌 OpenAI 호환 서버(OpenAI 자체, 회사 게이트웨이)에 붙어 있어도 문제없습니다. 꼬리표는 요청 머리(header)로 가므로 그런 서버는 무시합니다.

## 무엇이 붙나

| 꼬리표 | 값 | 예 |
|---|---|---|
| `feature:<영역>` | 호출이 속한 기능. 사람의 요청이면 주소의 영역(`/api/<영역>/…`)에서, 뒷일이면 그 일의 기능에서 정합니다. 모르면 `other` | `feature:chat` · `feature:mail` |
| `job:<일 종류>` | 사람이 지금 부르지 않은 일(타이머 · 대기열 · 작업 파드)의 종류. 사람의 요청에는 없습니다 | `job:mail_poll` · `job:schedule_run` |
| `project:<id>` | 프로젝트 방 안의 일이면 그 방의 id. 그 방의 턴, 에이전트의 호출, 계획 · 마일스톤 갱신에 붙습니다 | `project:0a1b2c3d-…` |
| `tenant:<id>` | 회사(테넌트) id | `tenant:uengine` |
| `user:<id>` | 호출이 누구의 것인지. 사람 id(`pro_profile.user_id`), 누구의 것도 아닌 회사의 일(과 사람 id 꼴이 아닌 값)은 `user:system` | `user:8f0c2a8e-…` · `user:system` |

사람은 LiteLLM 의 end user 가 아니라 꼬리표입니다(아래 「왜 end user 가 아닌가」).

`feature` 값: `chat` · `browser` · `mail` · `mission`(예약 작업) · `team`(메신저 · 자리 비움 · 팀원에게 묻기) · `meeting` · `speech`(받아쓰기) · `process`(정식 프로세스 · 업무 단계) · `process_map`(회사 프로세스 지도) · `mining` · `improve` · `knowledge`(공유 폴더 · 지식) · `panel_app` · `skill` · `workroom` · `office_doc` · `craft` · `context` · `agenda` · `local_agent`(내 PC 에이전트) · `strategy` · `policy` · `other`

`job` 값:

| job | 무슨 일 | feature |
|---|---|---|
| `mail_poll` | 메일함 확인(주기 · 연결 직후)과 그 안에서 만든 초안 · 카드 | mail |
| `mail_draft` | 서버가 다시 시작한 뒤 이어서 만드는 한글 초안 | mail |
| `schedule_run` | 예약 작업(미션) 실행 — 그 에이전트 호출 포함 | mission |
| `job_match` | 정기 작업이 팀원의 것과 같은 일인지 견주기(한 사람 하루 10번 · 회사 하루 200번까지) | mission |
| `job_share_check` | 정기 작업을 공유하기 전에 개인 자료를 읽는 일인지 보기 | mission |
| `away_reply` | 자리 비움 대신 답 | team |
| `ask_teammate` | 팀원에게 물은 것의 답을 돌려받기 · 하루 지난 물음 알리기 | team |
| `team_feed` | 대화방 새 글 지켜보기(팀 도움) | team |
| `push_answer` | 알림의 답 단추로 이어 가는 턴 | chat |
| `pdf_pages` | 그림으로 된 PDF 쪽 읽기(작업 파드 포함) | chat |
| `video_read` | 첨부 영상 읽기(작업 파드 포함) | chat |
| `goals_draft` | 프로젝트 「목표 정하기」의 첫 읽기와 정리 | chat |
| `browser_step` | 브라우저가 하는 프로세스 단계 | browser |
| `local_agent_step` · `pc_screen_read` | 내 PC 에이전트 단계 · PC 화면 읽기 판정 | local_agent |
| `learn_way` | 올린 답에서 배우기 한 번(초안 만들기 · 저장하며 다시 확인) · 상위 방식 살펴보기 | skill |
| `mining_scan` · `skill_step` | 메일 마이닝 · 스킬 단계 | mining |
| `map_step` · `map_build` · `map_conditions` · `map_candidates` · `map_refine` · `map_mail_history` | 프로세스 지도의 단계 실행 · 다시 셈하기 · 갈림길 조건 · AI 후보 · 다듬기 · 메일 이력 읽기 | process_map |
| `step_retry` · `step_ui` · `purchase_brief` | 멈춘 단계 다시 · 단계 화면 만들기 · 구매 결정 요약 | process |
| `company_data` | 끝난 단계의 값을 회사 테이블로 옮기기 · 정의가 바뀐 것 살피기 | process |
| `data_read` | 글을 읽어야 답할 수 있는 물음에 건의 글 읽기(줄에 선 일) | process |
| `step_draft` | 단계가 열릴 때 파일 초안 쓰기 | process |
| `constraint_sweep` | 끝난 인스턴스의 병목 점검 | improve |
| `agenda_tick` · `agenda_rooms` | 약속 알림 · 대화방의 약속 읽기 | agenda |
| `drive_sync` · `folder_index` · `folder_steps` | 드라이브 맞추기 · 폴더 색인 · 폴더 작업 이어 하기 | knowledge |
| `meeting_sweep` | 끝난 회의 정리(회의록) | meeting |
| `transcribe_check` | 받아쓰기 모델 자가 점검 | speech |
| `agent_tool` | 회사 에이전트가 Lite 의 도구 서버(`/mcp/…`)를 불렀을 때 — feature 는 그 도구 서버의 것 | (도구 서버) |

이름 목록은 코드 한 곳(`server/lib/usage.js` `AREAS` · `JOBS`)에만 있고, 시험(`UT-07`)이 코드에서 쓰는 job 이름이 모두 목록에 있는지 확인합니다.

## 어떻게 붙나

```mermaid
flowchart LR
  R["사람의 요청<br/>/api/&lt;영역&gt;/…"] -->|"feature · user"| S["lib/usage.js<br/>(요청 · 일마다 한 맥락)"]
  J["뒷일 시작점<br/>asJob · asUser(…, jobOf)"] -->|"feature · job"| S
  T["프로젝트 방의 턴<br/>runTurn → setUsage"] -->|project| S
  S --> L["lib/llm.js 등 모든 모델 호출<br/>머리 x-litellm-tags"]
  S --> M["deepagents 요청 metadata<br/>llm_tags"]
  M --> D["deepagents 모델<br/>(같은 머리)"]
  L --> X[("LiteLLM<br/>SpendLogs.request_tags · DailyTagSpend")]
  D --> X
```

- Lite 서버: 머리 `x-litellm-tags`(쉼표로 이은 꼬리표 — 사람도 `user:` 꼬리표로). 본문은 건드리지 않습니다(OpenAI 호환 `user` 필드 · `x-litellm-end-user-id` 머리를 보내지 않음).
- deepagents: Lite 가 일을 맡길 때 요청 metadata 의 `llm_tags` 로 넘기고, deepagents 가 그 요청 동안 만드는 모델에 같은 머리를 붙입니다(`core/llm/usage_tags.py`).
- `PRO_LLM_KEYS=litellm` 일 때는 같은 꼬리표가 본문 `metadata.tags` 에도 들어갑니다(LiteLLM 이 기능별 예산을 본문에서만 확인하기 때문).

## 보는 법

### 1) LiteLLM 관리 화면

운영: `https://<회사>.process-gpt.io/litellm/ui` (관리자 로그인 — 운영 LiteLLM 관리 계정은 운영 런북).

- **Usage → 위의 「Global Usage」를 「Tag Usage」로** → 「Filter by tag」에 꼬리표를 고릅니다.
  - 기능별: `feature:chat` · `feature:mail` · `feature:mission` … 을 함께 고르면 「Spend Per Tag」가 기능별 비용 · 요청 수 · 토큰을 줄 세웁니다.
  - 일별: `job:mail_poll` · `job:schedule_run` …
  - 프로젝트별: `project:<id>` (프로젝트 id 는 Lite 주소 `/projects/<id>`)
  - 회사별: `tenant:<id>`
  - 사람별: `user:<id>` · `user:system`(회사의 일)
  - 「Select Time Range」로 기간을 바꿉니다.
- 사람별은 「Customer Usage」(LiteLLM 의 end user)가 아니라 위 Tag Usage 의 `user:` 꼬리표로 봅니다 — Lite 는 end user 를 대지 않습니다.
- **Logs → 한 줄을 누르면** 그 호출의 Tags(feature · job · project · tenant · User-Agent)가 보입니다.

여러 꼬리표를 함께 고르면 위 「Total」은 한 호출을 꼬리표 수만큼 셉니다(LiteLLM 이 꼬리표마다 따로 모으기 때문). 겹치지 않는 꼬리표끼리(예: `job:*`끼리) 고르거나 아래 SQL 로 묶어 보세요.

### 2) 관리 API

```bash
# 꼬리표별 하루 단위 토큰 · 비용 (LiteLLM 관리 키)
curl -s "$LITELLM/tag/daily/activity?tags=job:mail_poll,job:schedule_run&start_date=2026-12-13&end_date=2026-12-14" \
  -H "Authorization: Bearer $LITELLM_ADMIN_KEY"
# 사람별 — user: 꼬리표
curl -s "$LITELLM/tag/daily/activity?tags=user:<id>,user:system&start_date=2026-12-13&end_date=2026-12-14" \
  -H "Authorization: Bearer $LITELLM_ADMIN_KEY"
```

응답의 `results[].breakdown.entities` 가 꼬리표별 `metrics`(spend · prompt_tokens · completion_tokens · api_requests)입니다.

### 3) SQL (LiteLLM 의 테이블 — 운영은 같은 Postgres 의 `litellm` 스키마)

```sql
-- 꼬리표별(하루 단위로 모인 테이블): 기능 · 일 · 프로젝트 · 회사
select tag, sum(api_requests) calls, sum(prompt_tokens) prompt, sum(completion_tokens) completion, round(sum(spend)::numeric, 4) usd
  from litellm."LiteLLM_DailyTagSpend"
 where date >= '2026-12-13' and (tag like 'feature:%' or tag like 'job:%')
 group by tag order by usd desc;

-- 묶어 보기(호출마다의 기록): 한 회사 안에서 기능별 — 꼬리표 두 개를 함께 거를 때는 SpendLogs
select t feature, count(*) calls, sum(total_tokens) tokens, round(sum(spend)::numeric, 4) usd
  from litellm."LiteLLM_SpendLogs" s, jsonb_array_elements_text(s.request_tags) t
 where s.request_tags ? 'tenant:uengine' and t like 'feature:%' and s."startTime" >= now() - interval '1 day'
 group by t order by usd desc;

-- 한 프로젝트 안에서 사람별
select t person, count(*), round(sum(spend)::numeric, 4) usd
  from litellm."LiteLLM_SpendLogs" s, jsonb_array_elements_text(s.request_tags) t
 where s.request_tags ? 'project:<id>' and t like 'user:%' group by 1 order by 3 desc;

-- 사람별(하루 단위)
select tag, sum(api_requests), round(sum(spend)::numeric, 4) usd from litellm."LiteLLM_DailyTagSpend"
 where date >= '2026-12-13' and tag like 'user:%' group by 1 order by 3 desc;
```

사람 id 를 이름으로 바꾸려면 Lite 의 `pro_profile`(user_id → name)을 붙입니다(`replace(tag, 'user:', '')`) — 이름은 LiteLLM 에 가지 않습니다.

## 왜 end user 가 아닌가

LiteLLM 에는 사람별로 모으는 end user(`user` 필드 · `x-litellm-end-user-id` 머리 → Customer Usage)가 따로 있지만, Lite 는 쓰지 않습니다(2026-12-13 사용자 결정 — 채팅).

- LiteLLM v1.82.3 은 end user 를 대지 않은 호출에 **그 키의 인증 캐시가 처음 본 end user** 를 붙입니다. 시험 LUT-E-01 과 따로 돌린 확인: 같은 키로 사람 A → B → 없음 → C → 없음 이면 「없음」 두 번이 모두 A 로 남았습니다.
- 운영은 가상 키 `process-gpt` 하나를 Lite · deepagents · 다른 Process GPT 서비스가 같이 씁니다. Lite 가 end user 를 대기 시작하면, end user 를 대지 않는 다른 서비스의 호출이 Customer Usage 에서 Lite 의 한 사람 것으로 셈해집니다.
- 꼬리표는 그 호출에만 붙으므로 섞이지 않습니다. 대신 LiteLLM 의 Customer Usage 화면 · 사람별 예산(end user budget)은 쓰지 않습니다.
- 고르지 않은 안: Lite 전용 가상 키를 따로 두고 end user 를 쓰기(운영 키가 늘어남), end user 를 그대로 두고 사람별 보기를 참고용으로만 쓰기.

## 알아 둘 것

- 꼬리표가 생기는 것은 이 판(PR)이 배포된 뒤의 호출부터입니다. 그 전 기록에는 `User-Agent: node`(Lite) · `User-Agent: OpenAI/Python`(deepagents)만 있습니다.
- 사용 기록(`LiteLLM_SpendLogs` — 호출마다 꼬리표, 사람 id 는 `user:` 꼬리표로)은 LiteLLM 의 보관 설정(`general_settings.maximum_spend_logs_retention_period`, 없으면 지우지 않음)을 따릅니다. 일별 집계 테이블은 날짜별 합계라 보관 설정과 상관없이 남습니다.
- `LiteLLM_DailyTagSpend` 는 (꼬리표, 날짜, 키, 모델, …)마다 한 줄입니다. 프로젝트 · 사람이 많으면 그 날 쓰인 프로젝트 · 사람 수만큼 줄이 늘어납니다(하루 수백 줄 수준).
- 운영 LiteLLM 에는 꼬리표로 모델을 고르는 설정(`enable_tag_filtering`)이 없습니다 — 꼬리표는 경로를 바꾸지 않습니다. 켜게 되면 Lite 의 꼬리표와 겹치지 않는 이름을 쓰세요. 요청이 준 꼬리표를 거절하는 설정(`reject_clientside_metadata_tags`)을 켜면 `PRO_LLM_KEYS=litellm` 의 본문 꼬리표가 거절됩니다(머리의 꼬리표는 그 설정이 보지 않습니다).
- 그림 PDF 쪽 읽기처럼 작업 파드가 하는 일은 회사 · 사람 · 일 이름만 잇고 프로젝트 꼬리표는 없습니다.
- deepagents 에 Lite 를 거치지 않고 들어온 일(Process GPT 본판의 업무 실행)은 꼬리표가 없습니다.
- `PRO_LLM_KEYS=litellm`(사람 · 회사별 키 — 한도 집행) 모드는 그대로입니다. 그 모드의 사람별 사용량은 사람의 키로 셉니다.
- context-router(대화 나누기)와 office-host 같은 다른 서비스가 직접 부르는 모델 호출에는 아직 꼬리표가 없습니다.

## 시험

- 단위: `cd server && node --test test/llm-usage-tags.test.js` (UT-01~07)
- LiteLLM 과 함께: `cd server && bash test/llm-usage-tags.litellm.sh` — 이 시험만의 LiteLLM v1.82.3(Docker)을 띄워 Lite 의 코드로 부르고, 꼬리표 · 사람(`user:`)별 집계를 되읽고 end user 가 비어 있는지 봅니다(LUT-E-01). `DEEPAGENTS=<deepagents 작업 트리>` 를 주면 deepagents 의 모델 호출도 함께.
