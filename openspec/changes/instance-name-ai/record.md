# 기록 — instance-name-ai

## 요청 · 첨부

- 2026-12-25 13:56 PO 채팅(화면 기록 2026-12-25 13:37 과 함께)
  - 받아쓰기: 「프로세스 제목들이 뭔가 의미있는 이름들로 남아야 하는데 … uuid 는 의미로 구분이 안된다. 이름을 구분될 수 있는 명칭을 작명하는 AI 단계가 있어야 하는데. completion 이나 어딘가 그런게 있나?」
  - 화면 기록의 내용: 보드 카드와 업무 화면의 건 이름이 uuid 로 보여 서로 구분되지 않는다.
  - 해석은 proposal.md 에 있다.
- 함께 가는 change: process-gpt-completion `instance-semantic-naming`. 이름 짓기 한 단계, 이름 언어, `/generate-name` 의 `generated`, 되채우기 계획을 맡는다.

## 피드백

## 결정 · 번호

- 갈래 A 로 갔다. 곧바로 구현하고, 스펙 · 설계는 구현 뒤에 역으로 썼다. PO 요청이라 proposal 승인은 없다.
- 가지는 origin/main fc48226a(#327 병합)에서 갈라졌다.
- 결정은 design.md D1~D5 에 적었고, 별도 D-MMDD-NN 은 없다.
- 이름 짓기를 어디에 둘지는 네 안을 장단점과 함께 견줬다(design D1 표).
  - 채택: process-gpt completion 의 한 단계에 언어 인자를 넘긴다. process-gpt 를 먼저 계승하는 쪽이다.
- 운영 SQL · 설정은 없다(deploy.json 없음).
- 배포 순서는 completion 을 먼저 한다. Lite 만 먼저 나가면 영문판 이름이 한국어가 되고, 지도 건은 자리 표시 이름이 남는다(design 「배포」).

## 확인할 것의 답

- ① 엔진의 영문 이름 바꾸기 — `HANGUL` 정규식과 첫 짧은 값 고르기를 지웠다. 시작 때 `name_language` 만 넘긴다(D1).
- ② 지도 엔진의 건 이름 — completion `/generate-name` 을 부른다. 「AI 가 지었음」일 때만, 그리고 자리 표시 이름일 때만 바꾼다(D2).
- ③ 이름이 아직 없을 때 — 「<프로세스> · <시작 시각>」을 서버가 셈해서 보인다. 저장하지 않으며 id 는 보이지 않는다(D3).

## 한 일

- **`server/lib/instanceName.js`(새)**
  - `isMechanicalName`: 아는 값과 견준다.
  - `instanceLabel` · `labelOf` · `startLabel`: 화면 이름을 만든다.
  - `nameByEngine` · `nameInstance`: 엔진의 이름 짓기 단계를 부르고, 자리 표시 이름일 때만 넣는다.
- **`server/lib/engine.js`**
  - 영문 이름 바꾸기(`HANGUL` · `englishNames` · `englishName` · `keepEnglishName`)를 지웠다.
  - `/complete` 에 `name_language: lang()` 을 넣었다.
  - 시작 메시지 · 건 대화방 제목 · 「완료」 알림은 `labelOf` 를 쓴다.
- **`server/lib/ontology/mapengine.js`**: `startMapCase` 가 건을 만든 뒤 `nameInstance` 를 부르고, 기다리지 않는다. 이름이 들어가면 `process changed` 를 알린다.
- **보드 · 목록**
  - `server/lib/boards/service.js`: 카드 `title` 에 `labelOf(i, def)` 를 쓴다.
  - `server/lib/processes.js`
    - `getDefinition` 에 `namePattern` 을 더했다.
    - `listInstances` · `myTodos` · `getInstance` 에 `display_name` 을, `getTodo` 에 `instName` 을 더했다.
  - `server/lib/boards/work.js`: 대화방 · 멈춤 알림 · 질문의 건 이름에 `display_name` 을 쓴다.
- **화면**: `WorkPanel.vue` · `InstanceHeader.vue` · `RoutineList.vue` · `HomeTodoCard.vue` 가 `display_name` 을 먼저 쓴다.
- **엔진 대역 `e2e/lib/fakeCompletion.js`**
  - `/generate-name` 을 받는다. `naming` 을 주면 실제 completion 으로 넘기고, 없으면 대역이 답한다.
  - 시작 때 정의 이름을 자리 표시로 넣는다. 이름 언어 변수도 넣는다.
  - 이름 짓기는 엔진처럼 뒤따라 한다(`nameDelayMs`).

## 시험

- 단위 `server/test/instanceName.test.js` IN-U-01~06: 6/6 통과.
- 서버 · DB `server/test/instanceName.integration.test.js` IN-I-01~04: 4/4 통과.
  - 함께 돈 시험: `boards.integration` 7 · `work.integration` 12 · `mailFlow.integration` 13. 모두 36/36 통과(개발 DB · 그래프 대역 · 엔진 대역).
- 함께 돈 단위 · DB 시험(모두 통과)
  - `map-case-view` 8 · `ontology-casebpmn` 8 · `ontology-editmap` 16 · `ontology-flowtime` 15 · `ontology-mapengine` 20 · `ontology-taskdef` 10
  - `stepUi.integration` 5 · `work-rules` 9 · `boards-rules` 6 · `case-control-authz.integration` 4 · `lang-*` 21 · `i18n-dictionary` 3
- 화면 Playwright `e2e/tests/feature/instance-name.spec.js` F-IN-01~05: 5/5 통과(자기 스택 · 엔진 대역).
  - 함께 돈 `process-board-workitem.spec.js` F-WI-01~09 · `process-board.spec.js` F-PB-01~06 과 합쳐 20/20 통과.
  - 사진은 `e2e/in01~in05-*.png` 다. PC 1280 은 밝게 · 영어, 휴대폰 390 은 어둡게 찍었다.

## 영상

## 검증
