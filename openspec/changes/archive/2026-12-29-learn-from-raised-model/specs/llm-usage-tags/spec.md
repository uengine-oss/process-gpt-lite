## MODIFIED Requirements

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
