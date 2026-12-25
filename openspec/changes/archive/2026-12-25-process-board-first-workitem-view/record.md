# 기록 — process-board-first-workitem-view

## 요청 · 첨부

- 2026-12-25 08:22 PO 휴대폰 화면 녹화(6:44, 글 없음) — Lite 「프로세스」 탭 · 보드 · 인스턴스 화면을 펜으로 짚으며 말로 검토. 받아쓰기 · 해석은 proposal.md.
- 녹화 속 건: 보드엔 「비용 분석」 367일째, 인스턴스 화면엔 다음 「비용 초과 여부 확인」이 시작 안 됨 · 보드 카드의 「process.description」 · 인스턴스 화면 3~4초 빈 화면.

## 피드백

- 2026-12-25 대시보드 · PO — 「우리 소프트웨어 공장 UI 처럼 한 워크아이템을 열면 기존 단계의 산출물들이 탭으로 열려서 쉽게 검토가능하게 하고 승인, 피드백보내기, 버림 등을 할 수 있거나 질문 던지기 등의 액션이 있으면 되겠음..」
  - 처리: 업무 화면을 change 보드의 카드 자세히처럼 바꿈(design D8). 탭 = 「지금」(지시 · 초안 · 보낸 피드백 · 완료 기준 · 출력) + 앞 단계마다 산출물 탭(최근 것부터, 양식의 칸 이름 · 파일). 단추 줄 = 승인(양식의 보기 · 체크포인트 · 기존 엔진 제출) · 피드백 보내기(에이전트 단계는 Classic 에이전트 피드백 `FB_REQUESTED` 로 작업자가 다시 씀, 없으면 대화의 모델) · 질문하기(답만 · 재작업 아님) · 버림(확인 · 까닭 → Classic 인스턴스 삭제 + 열린 할 일 취소, 관리자 · 그 단계를 맡은 사람만). 체크포인트 · 대화는 탭 안 · 아래에 그대로. 앞 단계 재작업(Classic `/rework-complete`)은 넣지 않고 「PO 가 고를 것」으로(design Risks). F-WI-02 · 04 · 05 · 07, WI-I-09~11.

## 결정 · 번호

- 갈래 A(곧바로 구현 · 설계는 구현 뒤 역으로). PO 요청이라 proposal 승인 없음. 「확인할 것」은 상식적인 추천안으로 정해 design 「위임 판단」에 까닭과 함께 적음.
- 가지는 origin/main 16cc43f0 에서 갈라짐.
- 운영 SQL `server/sql/094_instance_projects.sql`(+ verify) — 개발 DB 에만 적용했다. 운영에는 이 change 의 Accept(deploy.json)가 적용한다.
- 지도 프로세스의 보드 · 칸반 ↔ BPMN 열지도는 후속 change `lite/process-board-map-bpmn`(PO 12-25 피드백, 「운영에 반영해」로 이 change 는 지금 범위). 이 change 는 지도가 돌리는 건을 업무 화면에서 인스턴스 화면으로 보낸다(D12).
- 프로젝트 묶음은 나누지 않고 이 change 에서 끝까지 했다(테이블 하나 · 시작 때 묶기 · 손으로 묶기 · 거르기 · 프로젝트 화면 칩).
- 보는 규칙은 바꾸지 않았다(묶었다고 볼 사람이 늘지 않음) — PO 가 고를 것 1.

## 한 일

- **「프로세스」 탭 = 보드 목록**(`/boards`): 진행 중 많은 순 → 최근 움직임 → 정의 순서, 카드마다 「진행 중 N건 · 내 차례 M건」 · 「최근 움직임 N 전」, 머리에 「진행 중인 건 목록 →」 · 「프로세스 지도 →」(Ontological 회사만).
- **설명 자리표시**: `process.description` 은 빈 것으로 보고 shortDescription 으로(`processes.describe`).
- **지금 단계 업무 화면** `/routines/<건>/work?step=`: `GET /api/work/<건>` 한 번으로 인스턴스 + 단계, `WorkPanel` 머리(단계 · 역할 · 담당 · N째 · 「건 전체 보기 →」 · 프로젝트) · 탭(지금 + 앞 단계 산출물) · 단추 줄(승인 · 피드백 보내기 · 질문하기 · 버림), 아래는 그 건의 대화(내 차례면 출력 고치기). 보드의 열린 카드는 이 화면으로, 끝난 카드는 건 전체 화면으로. 인스턴스 화면 머리에 「지금 단계 업무 화면 →」.
- **멈춘 건**: 엔진의 칸 · 정의의 화살표로 읽은 까닭 11가지, 「다시 진행」(엔진에 같은 값 다시 제출 — `engine.resubmitTodo`) · 「다시 시도」(기존) · 「관리자에게 알리기」(Home 카드 한 번).
- **빈 화면 3~4초**: 서버 읽기 한꺼번에(`getInstance` 양식 · `/instances/:id`), 첫 읽기 전부터 「프로세스 여는 중…」, 건 읽기를 boot 와 나란히(`app.prefetch`), 두 번째부터 boot 는 바로.
- **건 ↔ 프로젝트**: `pro_instance_projects`(094), 시작 때 묶기(`linkStarted`) · 업무 화면 「프로젝트에 묶기」 · `?project=` 거르기 · 보드 「모든 프로젝트」 · 프로젝트 화면 「프로세스 N건 · 보드 →」(`ProjectProcesses`).
- 파일: 서버 `server/lib/boards/work.js` · `workRules.js` · `projects.js`(새), `rules.js` · `service.js` · `processes.js` · `engine.js` · `routes/boards.js` · `routes/process.js`, 화면 `src/components/board/WorkPanel.vue` · `ProjectProcesses.vue` · `workBridge.js`(새), `BoardView` · `MainView` · `TopBar` · `InstanceHeader` · `RequestSheet` · `FormCard`(`bare`) · `stores/app.js` · `main.js`, 영어 사전.
- **시연 예제** `server/scripts/costReviewDemo.mjs`: 「클라우드 비용 점검(가상)」(점검 요청 → 비용 수집(에이전트) → 비용 분석(에이전트) → 갈림길 「기준 초과」 → 담당자 확인(에이전트 초안 · 사람이 냄 · 승인 / 다시 분석) → 팀 공유)과 가상 건 7개(내 차례 · 녹화의 멈춘 건 · 에이전트 하는 중 · 기다림 · 멈춤 · 남의 차례 · 끝남). 개발 · 시연 회사에만 넣는다.

## 시험

- 단위 `server/test/work-rules.test.js` WR-U-01~09 · `boards-rules.test.js` PB-U-01~06 — 15/15.
- 서버 · DB `server/test/work.integration.test.js` WI-I-01~12 — 12/12(개발 DB · 엔진 제출 대역 · 모델 대역 — 버린 건 읽기만 · 병렬 두 단계 · 프로젝트 옮기기 · 사람이 내는 제출의 서버 확인 포함), `boards.integration.test.js` PB-I-01~07 7/7.
- 함께 쓰게 된 기존 코드의 시험 `instanceContext` · `process-run-fixes` · `stepUi.integration` · `ontology-declines` · `templateMark` 25건 중 24 통과. 실패 1건(「에이전트 연결: 일시 실패는 다시 시도…」 `res.text is not a function`, `lib/agent.js`)은 main 에서도 실패하던 것(process-kanban-sales-example 기록)으로 이 가지와 무관.
- i18n 사전 `node --test test/i18n-dictionary.test.js` 3/3. `vite build` 통과.
- 화면 Playwright `process-board-workitem.spec.js` F-WI-01~09 9/9 · `process-board.spec.js` F-PB-01~06 6/6(F-PB-04 는 새 흐름 — 카드 → 업무 화면 → 건 전체 보기). 사진 `e2e/wi01~wi09-*.png`(PC 1280 밝게 · 어둡게 · 영어, 휴대폰 390 어둡게).
- 탭 기본이 바뀌어 고친 기존 화면 시험: `top-tabs` F-NAV-01~04 · `header-tabs` F-HTO-00~07 · `left-list-width` F-LLT-01~08 통과, `mining-admin-project-cases` F-MAP-05 통과. `process-ontology` F-PO-18 · 22 는 이 맥에 셈한 회사 지도(Ontological)가 없어 건너뜀(시험 자체의 skip), `home-dismiss` F-HD-01~03 은 시험 로그인 서비스가 이 스택에 없어(로그인 404) 돌리지 못함 — 둘 다 고친 줄은 「탭 → 보드 목록의 링크」 한 줄.
- 같은 DB 를 보는 개발자의 deepagents 작업자가 시험의 가상 에이전트 단계를 가져가 F-WI-07 이 한 번 흔들렸다 → 예제가 `agent_orch` 를 바꿔 넣을 수 있게(`seedCostInstances(…, { orch })`), 시험은 `cost-demo-agent`.
- 영상 녹화 뒤 고친 것(11:00~11:20): 앞 단계 탭이 5초 다시 읽기에 돌아가던 것 · 승인 뒤 확인 줄이 사라지던 것(위 「## 영상」), 검증 ⚠️ 가운데 버림을 한 문장으로(건 지움 + 할 일 취소가 함께, 두 번 버리면 409 `discarded` — A3-2), 프로젝트 옮기기 · 풀기를 확인한 묶음이 그대로일 때만(409 `moved` — B2-2), 업무 화면 머리에서 역할과 같은 담당 이름 겹침. `process-board.spec.js` F-PB-02(보드 거르기를 잇달아 바꿈)가 두 번 잇달아 실패 — 앞 거르기의 답이 늦게 와 뒤 거르기를 덮음(`BoardView.loadBoard` 에 마지막 읽기만 쓰게) → 6/6. 다시 돌린 결과: 서버 33/33(WR-U · PB-U · WI-I · PB-I), F-WI-01~09 9/9, F-PB-01~06 6/6, i18n 3/3, `vite build` 통과.
- main 합친 뒤(11:25) · 검증 3회차 뒤(11:40): 지도의 스냅샷 정의로 도는 건을 지도 건으로(WI-I-12), 취소된 단계에는 「다시 진행」 없음(WR-U-03 · 04). 화면 회귀 `top-tabs` · `header-tabs` · `left-list-width` · `process-board` · `process-board-workitem` 35건 중 34 통과(F-WI-09 하나가 11분 걸린 부하 속에서 끝난 건의 인스턴스 화면을 20초 안에 못 엶) → 고친 뒤 `process-board-workitem` · `process-board` 15/15(F-WI-09 포함), 서버 37/37(WR-U · PB-U · WI-I-01~12 · PB-I · i18n), `vite build` 통과. 다시 찍힌 다른 스펙의 사진(top-tabs · left-list-width)은 흐름이 같아 되돌림.
- F-PFV-02 를 origin/main 그대로(임시 작업 트리)에서 돌려도 같은 곳(「다시 셈하기 → 새로 발견」 180초)에서 실패 — 이 가지와 무관한 마이닝 환경 문제. 고친 「탭 → 보드 → 지도」 줄은 이 가지에서 지나간다.
- 독립 검증(spec-check) 1회차 고칠 것 5(버린 건 · `top-tabs` 충돌 · design 형식 · 프로젝트 옮기기 확인 · 병렬 단계), 2회차 고칠 것 2(다른 스펙의 「탭 → 지도」 문구 · 승인 제출의 서버 확인) — 모두 고침(design D9~D11 · 「위임 판단」).

## 영상

- 데모(한국어 · 휴대폰 390 · 3:13 · 일부 공개): https://youtu.be/aSybU5B3T0g — 「프로세스」 탭 → 보드 목록 → 「클라우드 비용 점검(가상)」 보드 → 「담당자 확인」 카드 → 업무 화면의 탭(지금 · 비용 분석 · 비용 수집 · 점검 요청) · 질문하기 · 피드백 보내기 → 에이전트가 다시 쓴 초안 → 승인 → 팀 공유, 관리자가 멈춰 있는 건에서 「다시 진행」, 「버림」(확인 · 까닭), 어두운 화면에서 「프로젝트에 묶기」. 작업 트리의 코드를 빌드해 띄운 자체 스택(회사 `pb-workitem-demo`), 가상의 회사 「가나클라우드(가상)」. 대역: 엔진은 completion 대역(`e2e/lib/fakeCompletion.js`), 질문에는 미리 정한 답을 돌려주는 작은 서버가 답하고, 피드백 뒤 에이전트가 다시 쓰는 초안은 녹화 스크립트가 `todolist.draft` 에 넣음. 화면 · BFF · 개발 DB 는 실제. 원본 폴더 `pgpt-pro/demo/product/process-board-first-workitem-view-demo-ko/`, 장면 사진 `e2e/process-board-first-workitem-view-demo-ko-frame-01~05.webp`.
- 구현 설명: https://youtu.be/72NcenRM8vA (한국어 · 3:22 · 일부 공개) — 문제(녹화 상황을 다시 그린 슬라이드) → 원인 → 구성도 → 멈춘 까닭을 읽는 순서 → 업무 화면 · 단추 · 프로젝트 → 새로 정한 것 · 검증을 거쳐 고친 것 → 실제 화면(휴대폰 390 어둡게 · PC 1280) → 시험 · 시험하지 않은 것 → PO 가 고를 것 셋. 원본 폴더 `pgpt-pro/demo/explain/`(`scripts/process-board-first-workitem-view.json`).
- 데모 녹화 중에 찾은 결함 두 가지를 고쳤다. ① 건이 도는 동안 화면이 5초마다 건을 다시 읽을 때 앞 단계 탭이 「지금」으로 돌아감(`WorkPanel` 의 watch — F-WI-02 에 6.5초 기다림을 더함). ② 승인 뒤 「「승인」으로 냈어요」가 다시 읽히자마자 사라짐(그 줄을 단추 줄 위로 옮김 — F-WI-05). 데모는 ①을 고친 뒤에 찍었고, ②는 고치기 전이라 영상에서는 승인 뒤 다음 단계 화면과 보드의 「팀 공유」 열이 바로 보인다.
- 제작 파일 삭제 · 2026-12-25 11:22 · 12곳 · 약 247MB(데모 폴더 · 데모 빌드 /tmp · 설명 영상의 diagrams · extra · narration · preview · out · segments · scripts · 올린 폴더 · 슬라이드 캐시 6장 · /tmp 초안)

## 검증

- 검증 · 2026-12-25 09:44 · 단계 A+B · 고칠 것 5 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 09:58 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 11:26 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md) — 고칠 것 B4-1(지도의 스냅샷 정의로 도는 건) 고침: design D12 · WI-I-12, ⚠️ B4-2(취소된 단계의 「다시 진행」) 도 고침

## 영상 요청

- 영상 요청 · 2026-12-25 10:20 · PO · (글 없음)

## 피드백

- 2026-12-25T11:28:10+09:00 — 운영에 반영해.
- 2026-12-25T11:28:06+09:00 — (채팅 · 화면 사진: 지도 프로세스를 열면 「이 프로세스에는 아직 정의가 없어요 — 보드는 Process GPT 프로세스 정의의 건을 … 지도에서 만들어 지도에서 실행하는 프로세스의 건은 지도의 「지켜보기」와 인스턴스 화면에서 봐요」) 온톨로지 (프로세스 지도) 프로세스도 보드를 만들 수 있음. (사실 보드는 만들어지는게 아니라, 그 정의를 읽어서 곧바로 UI 가만들어지는거지... (별도 보드를 위한 메타데이터 등등의 동기화 할 필요가 없었어야 함) . 그리고 보드 뷰에서도 BPMN 으로 보기하고 교차시킬 수 있음 (프로세스 뷰에서는 각 타스크 아이콘에 몇건이 걸려있는지 히트맵 뷰가 보이고, 태스크를 클릭하면 해당 건에 걸린 액티비티들이 보이도록 하면 됨. 칸반보드와 BPMN 전환할 수 있도록
  - 처리(2026-12-25): 후속 change lite/process-board-map-bpmn 으로 넘김(PO 「운영에 반영해」 — 이 change 는 지금 범위로 반영). 이 change 에서는 지도가 돌리는 건(스냅샷 정의 `onto_…` 포함)을 지도 건으로 보아 업무 화면 대신 인스턴스 화면으로 보냄(design D12). 보드는 지금도 저장한 것 없이 볼 때마다 정의 · 엔진 상태로 그림(보드만의 메타데이터 · 동기화 없음).
- 검증 · 2026-12-25 11:45 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-25 11:49
