## MODIFIED Requirements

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
