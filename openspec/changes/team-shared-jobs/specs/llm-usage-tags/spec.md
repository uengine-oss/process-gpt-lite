# llm-usage-tags

## ADDED Requirements

### Requirement: 예약 작업 하나의 실행이 쓴 비용을 가려 낼 수 있다
「모든 모델 호출은 …」의 꼬리표 목록에 하나를 더한다. 시스템은 예약 작업의 실행 안에서 하는 모델 호출과 그 실행이 부른 에이전트의 호출에 `schedule:<예약 id>` 꼬리표를 더해야 한다(SHALL). 다른 꼬리표처럼 정해진 꼴의 id 만 보내고 이름이나 할 일은 보내지 않는다(MUST NOT). 예약의 실행이 아닌 호출에는 없다. 이 꼬리표와 실행의 시작 · 끝 시각으로 실행 한 번의 비용을 더한다. 사용 기록을 읽을 수 없는 설치에서는 비용을 알 수 없는 것으로 두고 0 으로 세지 않는다.

#### Scenario: TJ-E-05 정기 작업의 실행
- **WHEN** 정기 작업이 정해진 때 실행된다
- **THEN** 에이전트 호출의 꼬리표에 `schedule:<그 예약 id>` 와 `job:schedule_run` 이 있다
- **AND** 비슷한 일을 견주는 호출은 `job:job_match`, 공유해도 되는지 보는 호출은 `job:job_share_check` 를 단다

## MODIFIED Requirements

### Requirement: 사람이 지금 부르지 않은 일은 일 이름(job)과 그 일의 기능으로 센다
시스템은 타이머 · 대기열 · 작업 파드처럼 사람이 지금 부르지 않은 일이 하는 모델 호출에 그 일의 이름(`job:<일 종류>`)과 그 일이 속한 기능(`feature:`)을 달아야 한다(SHALL). 그 일이 사람의 것이면(그 사람의 메일함 · 예약 작업 · 물음) 그 사람의 `user:` 꼬리표를, 아니면 `user:system` 을 단다.
- 일 이름은 한 목록의 정해진 낱말만 쓴다: `mail_poll` · `mail_draft`(mail), `schedule_run` · `job_match` · `job_share_check`(mission), `away_reply` · `ask_teammate` · `team_feed`(team), `push_answer` · `pdf_pages` · `video_read`(chat), `browser_step`(browser), `local_agent_step` · `pc_screen_read`(local_agent), `mining_scan` · `skill_step`(mining), `map_step` · `map_build` · `map_conditions` · `map_candidates` · `map_refine` · `map_mail_history`(process_map), `step_retry` · `step_ui` · `purchase_brief` · `company_data` · `step_draft`(process), `constraint_sweep`(improve), `agenda_tick` · `agenda_rooms`(agenda), `drive_sync` · `folder_index` · `folder_steps`(knowledge), `meeting_sweep`(meeting), `transcribe_check`(speech), `agent_tool`(회사 에이전트가 Lite 의 도구 서버 `/mcp/<서버>` 를 부른 것 — 기능은 그 도구 서버의 것: team · speech · knowledge · panel_app · improve · mail).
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
