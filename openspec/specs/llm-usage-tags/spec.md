# llm-usage-tags Specification

## Purpose
TBD - created by archiving change llm-usage-tags. Update Purpose after archive.
## Requirements
### Requirement: 모든 모델 호출은 기능 · 일 · 프로젝트 · 회사 · 사람 꼬리표를 달고 LiteLLM 에 간다
시스템은 Lite 서버가 직접 하는 모든 모델 호출(채팅 · 판정 · JSON 답 · 첫 토큰 확률 · 스트림, 메시지 번역, 받아쓰기, 회의 통역의 음성 · 실시간 번역)에 사용량 꼬리표를 실어 보내야 한다(SHALL). 근거는 2026-12-13 사용자의 말이다: 「각 기능별, 워크별로 어떤 것이 얼마큼 토큰을 사용했는지 확인할 방법이 있나? 예를 들어 메일 확인, 예약작업, 프로젝트별」 · 「litellm 에 던질때 뭔가 키를 줘서 미터링되게」.
- 꼬리표:
  - `feature:<영역>` — 늘 하나. 사람의 요청이면 그 요청 주소 `/api/<영역>/…` 의 영역이 정하는 기능, 뒷일이면 그 일의 기능, 모르면 `other` 다.
  - `job:<일 종류>` — 사람이 지금 부르지 않은 일일 때.
  - `project:<id>` — 프로젝트 방 안의 일일 때.
  - `tenant:<회사 id>` — 회사 id 가 아래의 꼴일 때 늘.
  - `user:<사람 id>` — 늘 하나. 누구의 것도 아닌 일이면 `user:system` 이다(아래 「사람은 LiteLLM 의 end user 가 아니라 user 꼬리표로 센다」).
  - 영역 → 기능, 일 → 기능의 표는 운영 문서 「모델 사용량 꼬리표」의 목록이 기준이다.
- 보내는 길은 요청 머리 `x-litellm-tags`(쉼표로 이은 꼬리표) 하나다. 본문은 그대로 둔다 — 꼬리표도 OpenAI 호환 `user` 필드도 넣지 않는다. LiteLLM 이 아닌 OpenAI 호환 끝점(OpenAI 자체, 회사 게이트웨이)은 모르는 머리를 무시하고, OpenAI 는 본문 `metadata` 에 목록을 받지 않는다. 그래서 `user` 필드를 받지 않는 엄격한 끝점에서도 호출이 한 번에 간다.
- 켜고 끄는 설정은 없다. `PRO_LLM_KEYS` 를 켜지 않아도 붙는다. `PRO_LLM_KEYS=litellm` 이면 같은 꼬리표(그 호출이 회사의 추가 사용량으로 가면 `pool:extra` 까지)가 본문 `metadata.tags` 에도 들어간다 — LiteLLM 이 기능별 예산을 본문에서만 확인하기 때문이다. 이때 머리의 꼬리표도 본문과 같고, 호출은 그 모드대로 사람 · 회사별 키로 간다.
- 범위 밖: 임베딩(판정 서버의 것 — LiteLLM 을 거치지 않음), Lite 가 띄우는 다른 프로그램(지도의 문서 읽기)이 스스로 하는 호출, 다른 서비스(대화 나누기 라우터 · 문서 편집 서버)의 호출.
- LiteLLM 에 꼬리표로 경로를 고르는 설정(`enable_tag_filtering`)이나 요청이 준 꼬리표를 거절하는 설정(`reject_clientside_metadata_tags` — 본문 꼬리표만 거절)을 켠 설치에서는 꼬리표가 모델 고르기에 쓰이거나 키 모드의 호출이 거절될 수 있다. 운영 문서가 이를 알린다.
- 보는 법(LiteLLM 관리 화면 · 관리 API · SQL)은 운영 문서에 있다.

#### Scenario: UT-01 사람의 요청에서 한 호출
- **GIVEN** 회사 기본값(`PRO_TENANT_ID`)의 서버, `PRO_LLM_KEYS` 꺼짐, 모델 끝점은 받은 요청을 적어 두는 흉내 서버다
- **WHEN** 사람 `8f0c2a8e-…` 의 `/api/threads/abc/messages` 요청 중에 모델을 한 번 부른다
- **THEN** 요청 머리 `x-litellm-tags` 는 `feature:chat,tenant:<회사 id>,user:8f0c2a8e-…` 다
- **AND** 본문에는 `user` 도 `metadata` 도 없고, `x-litellm-end-user-id` 머리도 없다
- **AND** `/api/ontology/…` 는 `process_map`, `/api/local-agents/…` 는 `local_agent`, `/api/agenda` 는 `agenda`, `/api/mail-out/…` 는 `mail`, 목록에 없는 영역은 `other` 다

#### Scenario: UT-05 user 필드를 받지 않는 끝점
- **GIVEN** 본문에 `user` 가 있으면 400 「Unrecognized request argument supplied: user」로 답하는 끝점
- **WHEN** 사람의 채팅 요청 중에 그 모델을 부른다
- **THEN** 요청은 한 번만 가고(다시 보내지 않음) 답을 받는다
- **AND** 그 요청의 본문에 `user` 가 없고, 꼬리표는 `feature:chat,tenant:<회사 id>,user:<그 사람 id>` 다

#### Scenario: UT-06 PRO_LLM_KEYS=litellm 의 회사 추가 사용량 호출
- **GIVEN** `PRO_LLM_KEYS=litellm` 과 `PRO_LLM_KEY_SECRET` 이 있다
- **WHEN** 사람의 메일 확인 일 중에 추가 사용량 키를 만든다
- **THEN** 그 키의 꼬리표는 `feature:mail,job:mail_poll,tenant:<회사 id>,user:<그 사람 id>,pool:extra` 이고 본문 `metadata.tags` 와 머리 `x-litellm-tags` 가 같다
- **AND** 그 키는 그 사람의 것이다(그 모드의 사람별 키)

### Requirement: 사람이 지금 부르지 않은 일은 일 이름(job)과 그 일의 기능으로 센다
시스템은 타이머 · 대기열 · 작업 파드처럼 사람이 지금 부르지 않은 일이 하는 모델 호출에 그 일의 이름(`job:<일 종류>`)과 그 일이 속한 기능(`feature:`)을 달아야 한다(SHALL). 그 일이 사람의 것이면(그 사람의 메일함 · 예약 작업 · 물음) 그 사람의 `user:` 꼬리표를, 아니면 `user:system` 을 단다.
- 일 이름은 한 목록의 정해진 낱말만 쓴다: `mail_poll` · `mail_draft`(mail), `schedule_run`(mission), `away_reply` · `ask_teammate` · `team_feed`(team), `push_answer` · `pdf_pages` · `video_read`(chat), `browser_step`(browser), `local_agent_step` · `pc_screen_read`(local_agent), `learn_way`(skill — 배우기 한 번과 상위 방식 살펴보기, 스펙 `learned-ways`), `mining_scan` · `skill_step`(mining), `map_step` · `map_build` · `map_conditions` · `map_candidates` · `map_refine` · `map_mail_history`(process_map), `step_retry` · `step_ui` · `purchase_brief` · `company_data` · `step_draft`(process), `constraint_sweep`(improve), `agenda_tick` · `agenda_rooms`(agenda), `drive_sync` · `folder_index` · `folder_steps`(knowledge), `meeting_sweep`(meeting), `transcribe_check`(speech), `agent_tool`(회사 에이전트가 Lite 의 도구 서버 `/mcp/<서버>` 를 부른 것 — 기능은 그 도구 서버의 것: team · speech · knowledge · panel_app · improve · mail).
- 이름은 그 일이 시작하는 곳에서 단다(서버가 시작할 때 일을 거는 자리, 그 사람의 일로 돌리는 자리). 그 일이 건 타이머와 그 안에서 그 사람의 일로 돌리는 것은 이름을 이어받는다. 안쪽에서 다른 일 이름을 달면 안쪽 이름이 이긴다.
- 브라우저 작업은 어디서 시작했든(채팅 턴 · 예약 작업 · 에이전트의 브라우저 도구) 그 모델 호출의 기능이 `browser` 이고 사람은 그 작업의 주인이며, 시작한 일의 일 이름 · 프로젝트는 이어받는다.

#### Scenario: UT-02 메일 확인 · 예약 작업 · 타이머 · 도구 서버
- **GIVEN** 같은 흉내 모델 끝점
- **WHEN** 사람 없이 메일 확인 일로 한 번, 그 사람의 예약 작업 일로 한 번, 약속 알림 일이 건 타이머 안에서 한 번, 메일 확인 일 안에서 그 사람의 일로(일 이름 없이) 한 번, 지식 도구 서버 호출로 한 번 부른다
- **THEN** 꼬리표는 차례로 `feature:mail,job:mail_poll,…,user:system` · `feature:mission,job:schedule_run,…,user:<그 사람 id>` · `feature:agenda,job:agenda_tick,…,user:system` · `feature:mail,job:mail_poll,…,user:<그 사람 id>` · `feature:knowledge,job:agent_tool,…,user:system` 이고, 모두 `tenant:<회사 id>` 를 지닌다
- **AND** 어느 요청에도 `user` 필드와 `x-litellm-end-user-id` 머리가 없다

#### Scenario: UT-07 일 이름은 한 목록에서만
- **GIVEN** 서버 코드 전부(시험 · SQL 제외)
- **WHEN** 서버가 일 이름을 다는 자리에 쓴 이름을 모은다
- **THEN** 모두 일 이름 목록에 있다
- **AND** `mail_poll` · `schedule_run` · `folder_index` · `map_step` · `mining_scan` · `away_reply` · `ask_teammate` · `browser_step` · `pdf_pages` · `agent_tool` 을 다는 곳이 있다

### Requirement: 프로젝트 방 안의 일은 그 프로젝트 꼬리표를 단다
시스템은 프로젝트 방 안에서 일어나는 모델 호출에 `project:<그 방의 id>` 를 달아야 한다(SHALL). 그 방의 턴(앞단 계획 · 판정 · 라우터 · 그 턴이 맡긴 에이전트의 호출 · 턴이 끝난 뒤의 계획 · 마일스톤 · 목표 갱신)과, 어디서 부르든 그 프로젝트의 계획 · 마일스톤 갱신 · 목표(질문 · 초안 · 갱신 · 스킬 추천) 호출이 여기에 든다. 대기열을 지나 다른 작업 파드가 하는 일(그림 PDF 쪽 읽기)은 회사 · 사람 · 일 이름만 잇고 프로젝트는 잇지 않는다. 턴은 저만의 맥락에서 돈다. 그래서 방이 프로젝트임을 안 뒤 단 프로젝트 꼬리표가 그 턴을 시작한 요청 · 일의 다른 호출로 번지지 않는다.

#### Scenario: UT-03 프로젝트 방의 턴과 그 밖
- **GIVEN** 사람의 채팅 요청
- **WHEN** 그 안에서 프로젝트 `0a1b2c3d-…` 방의 턴으로 한 번, 턴 밖에서 한 번, 그 프로젝트의 계획 갱신으로 한 번 부르고, 그 프로젝트의 턴에서 에이전트 요청을 만든다
- **THEN** 턴 안 · 계획 갱신의 꼬리표는 `feature:chat,project:0a1b2c3d-…,tenant:<회사 id>,user:<그 사람 id>`, 턴 밖은 `feature:chat,tenant:<회사 id>,user:<그 사람 id>` 다
- **AND** 에이전트 요청 `metadata.llm_tags` 가 같은 꼬리표이고, 사람은 그 꼬리표 안에만 있다(따로 된 사람 필드 없음)

### Requirement: 꼬리표에는 id 와 정해진 낱말만 간다
시스템은 꼬리표 값에 id 와 정해진 낱말만 보내야 한다(SHALL). 이름 · 메일 주소 · 제목 · 메시지의 말은 보내지 않는다(이 저장소는 공개이고, LiteLLM 은 호출마다 꼬리표를 남긴다). 값의 꼴은 이렇다.
- 기능 · 일: 소문자 낱말(`[a-z][a-z0-9_]*`, 40자까지)
- 프로젝트 · 사람 · 실행: id(영문 · 숫자 · `-`, 64자까지)
- 회사: 회사 id 꼴

꼴이 아닌 값은 다듬지 않고 뺀다 — 「kim@corp.com」 을 「kim_corp.com」 으로 보내지 않는다. 사람이 꼴이 아니면 `user:system`, 기능이 꼴이 아니면 `other` 다. 쉼표가 든 값은 꼬리표가 되지 않는다(`x-litellm-tags` 는 쉼표로 나뉜다).

#### Scenario: UT-04 주소 · 한글 낱말 · 쉼표
- **GIVEN** 사람 값이 `kim@corp.com`, 기능이 `메일 확인`, 일이 `Mail Poll!`, 프로젝트가 `견적서 초안` 인 일
- **WHEN** 모델을 부른다
- **THEN** 꼬리표는 `feature:other,tenant:<회사 id>,user:system` 뿐이다
- **AND** 머리와 본문 어디에도 `kim` · `corp` · `견적` · `메일 확인` 이 없다
- **AND** 프로젝트가 `a,b` 이거나 사람이 `x,y` 이면 프로젝트 꼬리표가 없고 사람은 `user:system` 이다

### Requirement: 사람은 LiteLLM 의 end user 가 아니라 user 꼬리표로 센다
시스템은 사람을 `user:<id>` 꼬리표로만 보내고, LiteLLM 의 end user(OpenAI 호환 `user` 필드, `x-litellm-end-user-id` · `x-litellm-customer-id` 머리)는 대지 않아야 한다(SHALL). 근거는 2026-12-13 사용자 결정(채팅)이다. 운영은 LiteLLM 가상 키 하나를 Lite · deepagents · 다른 Process GPT 서비스가 같이 쓴다. 그런데 LiteLLM v1.82.3 은 end user 를 대지 않은 호출에 그 키의 인증 캐시가 처음 본 end user 를 붙인다(같은 날 시험: 사람 A → B → 없음 → C → 없음 이면 「없음」 두 번이 모두 A). Lite 가 end user 를 대면, end user 를 대지 않는 다른 서비스의 호출이 Lite 의 한 사람 것으로 셈해진다. 꼬리표는 그 호출에만 붙는다. 사람별 사용량은 LiteLLM 의 꼬리표 집계에서 `user:` 꼬리표로 본다(LiteLLM 의 end user 화면 · end user 예산은 쓰지 않는다).

#### Scenario: LUT-E-01 실제 LiteLLM 이 꼬리표 · 사람별로 모은다
- **GIVEN** 이 시험만의 LiteLLM v1.82.3(Docker, 자체 Postgres)에 모델 하나(토큰 단가 있음, 뒤는 토큰 수를 답하는 흉내 서버)가 있고, Lite 는 가상 키로 부른다(운영처럼 `PRO_LLM_KEYS` 꺼짐). 회사는 둘(가나 · 한울)이다
- **WHEN** Lite 가 가나 윤가람의 채팅 요청 2번, 가나 윤가람의 프로젝트 방 턴 1번(그 턴이 맡긴 deepagents 의 모델 호출 1번), 가나 한지수 · 서도윤의 메일 확인 각 1번, 한울 한지수의 예약 작업 2번, 한울의 폴더 색인(사람 없음) 1번, 주소를 사람으로 · 한글을 기능으로 준 호출 1번을 부르고, LiteLLM 이 기록을 쓸 때까지 기다린다
- **THEN** LiteLLM 의 일별 꼬리표 집계(`LiteLLM_DailyTagSpend`)에서 `feature:chat` 4 · `feature:mail` 2 · `feature:mission` 2 · `feature:knowledge` 1 · `feature:other` 1 · `job:mail_poll` 2 · `job:schedule_run` 2 · `job:folder_index` 1 · `project:0a1b2c3d-…` 2 · `tenant:gana` 7 · `tenant:hanul` 3 호출이고, 모두 토큰 · 비용이 0 보다 크다
- **AND** 사람별로는 `user:<윤가람>` 4 · `user:<한지수>` 3 · `user:<서도윤>` 1 · `user:system` 2 호출이다
- **AND** 관리 API `GET /tag/daily/activity?tags=job:mail_poll,job:schedule_run` 이 4 호출을 준다
- **AND** 사용 기록(`LiteLLM_SpendLogs`)의 `end_user` 는 모두 비어 있고, 사람별 end user 집계(`LiteLLM_DailyEndUserSpend`)에는 줄이 없다
- **AND** 기록 어디에도 `@` · 이름 · 한글 낱말이 없다

### Requirement: 에이전트(deepagents)에 맡긴 일도 같은 꼬리표로 센다
시스템은 Lite 가 회사 에이전트(deepagents `/chat/stream` — 채팅 턴, 예약 작업의 스킬, 공유 폴더의 실행)에 일을 맡길 때 그 요청의 꼬리표(사람의 `user:` 꼬리표 포함)를 요청 `metadata` 의 `llm_tags`(목록)로 넘겨야 한다(SHALL). deepagents 는 그 요청 동안 하는 모델 호출(루트 · 서브에이전트 · 팀 고르기)의 머리 `x-litellm-tags` 에 그대로 실어야 한다(SHALL).
- deepagents 는 꼴이 아닌 꼬리표(`feature` · `job` · `project` · `tenant` · `user` · `run` 밖의 이름, 쉼표 · 공백 · `@` 가 든 값)를 버린다.
- 올린 실행과 배운 방식을 전달한 실행에는 `run:<실행 id>` 를 하나 더 단다. 그 실행에 든 비용을 모으는 데만 쓰고, 다른 실행에는 달지 않는다(꼬리표별 하루 집계가 실행 수만큼 늘기 때문이다). Lite 서버가 직접 하는 모델 호출에는 배우기 한 번(`job:learn_way`, 스펙 `learned-ways`)에만 단다. 배우기 한 번에 든 비용을 알기 위해서다.
- deepagents 도 LiteLLM 의 end user 는 대지 않는다.
- 요청이 꼬리표를 주지 않으면(Process GPT 본판의 업무 실행) 머리도 없다.
- 요청이 끝나면 되돌려 다른 요청과 섞이지 않는다.
- 이 metadata 를 모르는 예전 deepagents 는 그것을 무시한다. 그때 그 에이전트의 호출에는 꼬리표가 없고, Lite 자신의 호출은 그대로 꼬리표를 단다.

#### Scenario: DA-UT-01 deepagents 가 metadata 의 꼬리표를 모델 머리로
- **GIVEN** deepagents
- **WHEN** metadata `{"llm_tags": ["feature:chat", "job:schedule_run", "project:<id>", "tenant:uengine", "user:<사람 id>", "feature:chat", "name:김철수", "feature:메일", "project:a,b", "tenant:kim@corp.com", "user:kim@corp.com"]}` 인 요청으로 모델을 만든다
- **THEN** 꼬리표는 `feature:chat` · `job:schedule_run` · `project:<id>` · `tenant:uengine` · `user:<사람 id>` 다섯이고, 모델 호출의 머리 `x-litellm-tags` 는 그것을 쉼표로 이은 것이다
- **AND** `x-litellm-end-user-id` 머리는 없다
- **AND** 동시에 도는 두 요청의 머리가 서로 섞이지 않는다. 꼬리표가 없는 요청의 모델에는 머리가 없다

#### Scenario: DA-UT-02 실행 하나의 비용
- **WHEN** 올린 실행 하나가 모델을 네 번 부른다
- **THEN** 네 호출이 모두 같은 `run:<실행 id>` 를 달고, 동시에 도는 다른 실행의 호출에는 그 꼬리표가 없다

#### Scenario: DA-UT-03 배운 방식을 전달한 실행
- **WHEN** 배운 방식의 안내를 붙인 실행이 모델을 부른다
- **THEN** 그 실행의 호출은 모두 같은 `run:<실행 id>` 를 달고, 배운 방식의 이름은 꼬리표에 없다
- **AND** 전달할 배운 방식이 없는 보통 실행에는 `run` 꼬리표가 없다

#### Scenario: DA-UT-04 배우기 한 번의 비용
- **WHEN** 배우기 한 번이 Lite 서버에서 모델을 열두 번 부른다
- **THEN** 열두 호출이 모두 `job:learn_way` 와 같은 `run:<id>` 를 달고, 배운 방식과 사례의 글은 꼬리표에 없다

