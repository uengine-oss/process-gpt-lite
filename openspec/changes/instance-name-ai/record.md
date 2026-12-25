# 기록 — instance-name-ai

## 요청 · 첨부

- 2026-12-25 13:56 PO 채팅(화면 기록 2026-12-25 13:37 과 함께)
  - 받아쓰기: 「프로세스 제목들이 뭔가 의미있는 이름들로 남아야 하는데 … uuid 는 의미로 구분이 안된다. 이름을 구분될 수 있는 명칭을 작명하는 AI 단계가 있어야 하는데. completion 이나 어딘가 그런게 있나?」
  - 화면 기록의 내용: 보드 카드와 업무 화면의 건 이름이 uuid 로 보여 서로 구분되지 않는다.
  - 해석은 proposal.md 에 있다.
- 함께 가는 change: process-gpt-completion `instance-semantic-naming`. 이름 짓기 한 단계, 이름 언어, `/generate-name` 의 `generated`, 되채우기 계획을 맡는다.

## 피드백

- 2026-12-25 16:13 spec-check 4회차 판정 통과. 남은 ⚠️ 가운데 B4-3 을 고쳤다.
  - B4-3: 대화방 제목 update 에 「읽은 제목과 아직 같을 때만」 조건을 붙였다. 읽은 뒤 사람이나 다른 서버가 바꾼 제목은 덮지 않는다(IN-U-07). design 「여러 대일 때」의 「조건이 붙은 update 하나」와 코드가 같아졌다.
  - 나머지 ⚠️(A1-2 메일 카드 이름의 때 · A2-2 시나리오 예 · A3-2 운영 모델 확인 · B1-2 · B3-2 · B3-3 · B4-2 옛 제목 없는 지도 건 · B4-4 목록 맞추기)는 검수 때 PO 에게 함께 알린다.
- 2026-12-25 16:08 spec-check 3회차에서 고칠 것 1 이 나와 처리했다.
  - B4-1: 지도 건이 끝났다는 알림(`mapengine.js` `completeCase`)이 요청 제목이나 「건」 대신 화면 이름을 쓴다. 엔진이 지은 이름을 쓰고, 제목 없는 건은 「<프로세스> · <시작 시각>」을 쓴다. 언어는 받는 사람(시작한 사람)이 저장한 언어다(IN-I-06, 스펙 시나리오 「지도 건이 끝났다는 알림」).
  - 지도에서 옮기기 · 되감기가 돌려주는 `instName` 도 같은 화면 이름으로 바꿨다.
- 2026-12-25 15:07 spec-check 2회차에서 고칠 것 2 가 나와 모두 처리했다.
  - B4-1: 메일 흐름(잇기 · 같은 스레드 · 카드의 연결된 건 · 이을 수 있는 건 목록)도 화면 이름을 쓴다. 그래서 대화방 제목 · 「메일이 이어졌어요」 알림 · 카드에 uuid 가 없다.
  - B4-2: 표시 이름 없이 주소만 있는 보낸 사람은 고객 값도 그 주소다. 이때는 고객 값을 이름 짓기에 보내지 않는다(IN-I-04).
  - 함께 고친 ⚠️:
    - 지도 건 자리 표시의 저장 예외와 언어가 굳는 점을 스펙에 적었다(A1-1).
    - 요청 없이 시작한 건의 언어를 적었다(A2-2).
    - 실제 completion 결과를 「시험」에 적었다(A3-2 · B2-2).
    - `docs/mail-work-folder/design.md` 를 고쳤다(A4-3).
    - 회사 사이의 영향을 적었다(B3-2).
    - 시험 결과를 고쳐 적었다(B3-3).
    - 남긴 곳 목록에 AI 활동 · 개선 분석 · 마이닝 대화방을 더했다(B4-3 · B1-2).
- 2026-12-25 14:46 spec-check(verify.md)에서 고칠 것 4 가 나와 모두 처리했다.
  - A1-1: 「저장하지 않는다」는 건 이름 칸에 대한 말로 좁혔다. 건 대화방의 자리 표시 제목은 이름이 생기면 그 이름으로 바꾼다(design D6, IN-U-07 · IN-I-04 · 05).
  - A4-1: `mail-work-folder` 를 MODIFIED 델타로 고쳤다. 폴더 이름은 만들 때의 화면 이름이고, 그 뒤에는 바꾸지 않는다. 잇기로 받은 옛 이름도 같은 화면 이름을 거친다(D7, mailWork 「잇기: 아직 이름이 없는 일」).
  - B4-1: 에이전트 멈춤 알림(받는 사람의 언어), 채팅의 건 목록 · 할 일 목록, 건 화면 · 업무 화면이 만드는 대화방 제목, 회의 자료, 공유 받기, 지도 건 화면의 모델 문맥도 화면 이름을 쓴다. 남긴 곳(작업실 · 로컬 에이전트 · 폴더 줄 꼬리표 · 메일 카드)은 design D3 에 까닭을 적었다.
  - B4-2: 완료 알림 · 대화방 제목 · 목록 · 내 할 일이 정의의 이름 형식을 함께 읽는다(IN-U-03).
- 함께 고친 ⚠️:
  - A1-2: uuid 금지에 이름 형식 예외를 적었다.
  - A2-2: 제목 없는 지도 건의 자리 표시를 「프로세스 · 시작 시각」으로 했다(IN-U-08).
  - A2-3: 화면마다 언제 바뀌는지 적었다. BPM 감시의 비교 값에 이름을 넣었다.
  - A3-1: 보낸 사람 주소를 이름 짓기에 보내지 않는다. completion 프롬프트가 연락처와 민감한 정보를 뺀다.
  - B3-2: 지도 건 이름 짓기는 서버마다 한꺼번에 넷까지다(IN-U-08).
  - B3-3: proposal 을 화면 · API 수준으로 고치고 Capabilities · Impact 를 더했다. tasks.md 는 갈래 A 라 없다(이 기록의 「한 일」이 대신한다).
  - A5: 「다른 가지의 후속 change」로 고쳤다.
  - B1: 두 저장소의 같은 비교 예를 Risks 에 적었다.
  - B2-2: 실제 completion 확인은 데모에서 로컬 모델로 한다.

## 결정 · 번호

- 갈래 A 로 갔다. 곧바로 구현하고, 스펙 · 설계는 구현 뒤에 역으로 썼다. PO 요청이라 proposal 승인은 없다.
- 가지는 origin/main fc48226a(#327 병합)에서 갈라졌다.
- 결정은 design.md D1~D7 에 적었고, 별도 D-MMDD-NN 은 없다.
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
  - 보낸 사람 주소는 보내지 않는다.
  - 제목 없는 요청의 자리 표시는 「프로세스 · 시작 시각」이다.
- **건 대화방 제목** `retitleThreads`: 자리 표시 제목만 엔진의 이름으로 바꾼다. 부르는 곳은 세 군데다.
  - BPM 감시(이름이 바뀔 때)
  - 건 화면 · 업무 화면을 열 때
  - 지도 건 이름이 들어갈 때
- **그 밖의 화면 이름**: `stepRetry.js`(멈춤 알림) · `agent.js` · `Message.vue`(채팅의 건 목록) · `meetings/materials.js` · `ShareArrival.vue` · `ontology/caseView.js` · `mailWork.js`(작업 폴더 이름).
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

- 단위 `server/test/instanceName.test.js` IN-U-01~08: 8/8 통과.
  - 기계적인 이름
  - 화면 이름(두 언어 · 이름 형식)
  - 이름 짓기 단계 부르기
  - 지도 건 이름 넣기
  - engine.js 가 이름을 바꾸지 않음
  - 대화방 제목 바꾸기
  - 상한 · 제목 없는 지도 건
- 서버 · DB `server/test/instanceName.integration.test.js` IN-I-01~06: 6/6 통과.
  - 보드
  - 업무 화면 · 목록 · 할 일
  - 시작의 이름 언어
  - 지도 건: 이름 짓기 · 대화방 제목 · 주소만 있는 보낸 사람은 빼고 보냄
  - BPM 건의 대화방
  - 지도 건의 끝남 알림: 화면 이름 · 받는 사람의 언어(3회차)
- 3회차 뒤 다시 돈 시험(모두 통과): `instanceName` · `map-case-view` · `ontology-casebpmn` · `ontology-flowtime` · `chatProcessMap` · `mailFlow.integration` · `stepUi.integration` · `mailWork.integration` 72/72
- `mailWork.integration` 「잇기: 아직 이름이 없는 일」을 더했다. 폴더 이름 · 대화방 제목 · 카드에 uuid 가 없다.
- 함께 돈 DB 시험(모두 통과, 개발 DB · 그래프 대역 · 엔진 대역)
  - `boards.integration` 7 · `work.integration` 12 · `mailFlow.integration` 13 · `mailWork.integration` 11
  - `stepUi.integration` 5 · `case-control-authz.integration` 4
- 함께 돈 단위 시험(모두 통과)
  - `map-case-view` · `ontology-mapengine` · `work-rules` · `boards-rules` · `lang-*` · `i18n-dictionary` · `meeting*` · `fixes2`(멈춤 알림)
  - `ontology-casebpmn` · `ontology-editmap` · `ontology-flowtime` · `ontology-taskdef`
- 이 change 와 상관없이 origin/main 에서도 실패하는 시험이 하나 있다. `process-run-fixes` 의 「에이전트 연결: 일시 실패는 다시 시도하고…」이며, 대역 응답에 `text()` 가 없어서 실패한다. origin/main fc48226a 를 따로 꺼내 돌려 같은 실패를 확인했다.
- 화면 Playwright `e2e/tests/feature/instance-name.spec.js` F-IN-01~05: 5/5 통과(자기 스택 · 엔진 대역).
  - 함께 돈 `process-board-workitem.spec.js` F-WI-01~09 · `process-board.spec.js` F-PB-01~06 과 합쳐 20/20 통과(3.0분, 검증 1회차를 고친 뒤 다시 돌림).
  - 사진은 `e2e/in01~in05-*.png` 다. PC 1280 은 밝게 · 영어, 휴대폰 390 은 어둡게 찍었다.
- `vite build` 통과.
- 실제 completion 확인(검증 B2-2 · A3-2)
  - completion 작업 트리(`feat/instance-semantic-naming`)의 `POST /generate-name` 만 띄우고, 이 맥의 로컬 Ollama `qwen2.5-coder:7b` 로 돌렸다(운영 모델 아님).
  - 한국어 「영업 관리(가상)」 → 「영업 관리(가상) · 가나정밀 40대」(`generated: true`), 영어 → 「영업 관리(가상) · Gana Precision MES inquiry」.
  - 전화번호 · 이메일이 든 견적 메일 본문 → 「견적 요청 처리 · 전시장 조명 24개」 · 「Quote request · Showroom lights」. 연락처는 이름에 들어가지 않았다.
  - 이름 형식 「QT-<%=instance.instanceId%>」는 이 7B 모델이 따르지 않았다. 답은 「견적 요청 · 금형 40벌」이었다. 형식을 따르는지는 운영 모델로 다시 봐야 한다.

## 영상

- 데모: https://youtu.be/97dcQw-aZC8 · 2:21 · 실제 Lite 화면(f6292f79 빌드) · 옛 이름 세 건이 「영업 관리(가상) · 시작 시각」으로 · 업무 화면 건 이름 줄 · 「＋ 신청」 뒤 시작 시각 → 지은 이름(새로 고침 없이) · 영어 화면 신청은 영어 이름 · 휴대폰 390 밤 테마 — 대역: 단계 진행은 fakeCompletion · 그래프는 메모리 대역 · 이름 짓기는 completion 작업 트리의 실제 /generate-name 을 로컬 Ollama qwen2.5-coder 7B 로(운영 모델 아님) · 화면 · Lite 서버 · 개발 DB 는 실제 · 이름은 가상 · 일부 공개
- 구현 설명: https://youtu.be/HUZgQ-2ZIus · 3:11 · 원인 넷과 로컬 수 · 구성 · 판단 순서 · 이름 언어 · 고르지 않은 안 · 실제 화면 · 돌린 시험과 돌리지 않은 시험 · 되채우기는 계획만 — completion instance-semantic-naming 과 함께 한 편 · 화면 사진은 e2e 시험 사진(사진 속 새 이름은 시험의 이름 짓기 대역) · 일부 공개
- 제작 파일 삭제 · 2026-12-25 16:00 · 지운 곳 10곳 · 244.7 MB

## 검증

## 영상 요청

- 영상 · 2026-12-25 14:48 · 만드는 중 · 에이전트가 녹화
- 검증 · 2026-12-25 14:46 · 단계 A+B · 고칠 것 4 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 15:07 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 15:18 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 16:09 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-25 16:19
