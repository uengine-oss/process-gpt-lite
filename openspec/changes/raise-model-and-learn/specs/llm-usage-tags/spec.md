## MODIFIED Requirements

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

### Requirement: 에이전트(deepagents)에 맡긴 일도 같은 꼬리표로 센다
시스템은 Lite 가 회사 에이전트(deepagents `/chat/stream` — 채팅 턴, 예약 작업의 스킬, 공유 폴더의 실행)에 일을 맡길 때 그 요청의 꼬리표(사람의 `user:` 꼬리표 포함)를 요청 `metadata` 의 `llm_tags`(목록)로 넘겨야 한다(SHALL). deepagents 는 그 요청 동안 하는 모델 호출(루트 · 서브에이전트 · 팀 고르기)의 머리 `x-litellm-tags` 에 그대로 실어야 한다(SHALL).
- deepagents 는 꼴이 아닌 꼬리표(`feature` · `job` · `project` · `tenant` · `user` · `run` 밖의 이름, 쉼표 · 공백 · `@` 가 든 값)를 버린다.
- 올린 실행과 배운 방식을 전달한 실행에는 `run:<실행 id>` 를 하나 더 단다. 그 실행에 든 비용을 모으는 데만 쓰고, 다른 실행과 Lite 서버가 직접 하는 모델 호출에는 달지 않는다(꼬리표별 하루 집계가 실행 수만큼 늘기 때문이다).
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
