## 1. 프로젝트의 턴 → 단계 기록

- [x] 1.1 `lib/projectMining.js` — `shouldRecord`(턴의 구조로 가림) · `didWork` · `turnEvents`(끝낸 단계만, 파일은 형식만 — `fileRef`, 점 뒤가 영문 · 숫자 1~8자일 때만)
- [x] 1.2 출처 고르기: `sourceAllowed`(CHECK 정의 읽기) · `sourceFor` · 23514면 표시 방식으로 다시 쓰기
- [x] 1.3 행의 모양 `rowOf`: 세 라벨 = 단계 이름, `instruction` 없음, 까닭 「프로젝트에서 한 일」, 표시는 id만(`thread · msg · said · kind · step · by`), 보낸 쪽 · 받는 쪽은 그 사람의 에이전트(`agentOf` — 사람은 `by`)
- [x] 1.4 이 건만의 낱말: `privateWordsOf`(회사 사람 · 고객 이름 + 제목 · 파일 이름에서 모델이 이름으로 읽은 낱말 — `askNames` · `namesAmong`, 프로젝트마다 한 번, 문턱 0.5, 읽지 못하면 모두) · `privateTerms`(마지막 음절 뺀 꼴) · `privateIn`(띄어쓰기 뺀 꼴, 영문은 낱말 전체) · `cleanOf` · `scrubSteps`(든 단계는 통째로 버리고 파일은 쓰는 마지막 단계로)
- [x] 1.5 답마다 한 번 · 답의 차례: trigger `<답 id>:<번호>` · 앞 답 뒤에서 시작(`retime`) · 건마다 잠금(`inLock` — 자기 연결 · 한 트랜잭션 · `pg_advisory_xact_lock`, 15초 넘으면 503) 안에서 `writeEvents`(행마다 savepoint)
- [x] 1.6 `lib/agent.js` — 끝 점검 뒤 `recordTurnSoon`(답은 기다리지 않음, 실패하면 60초 뒤 한 번 더)
- [x] 1.7 `lib/turnPlan.js` — 프로젝트의 앞단 계획에 단계 이름은 회사의 일 이름으로 짓는다는 한 줄

## 2. 지도 셈 · 근거 · 묶기

- [x] 2.1 `build.js` — 출처 「프로젝트」, 「프로젝트 N건」(`e.thread || e.case`), 파일 형식에서 결과물 종류, 프로젝트 행도 부탁이면 받는 쪽, 수행자는 `deepagents:<사람>`
- [x] 2.2 `evidence.js` — 프로젝트 줄은 주인에게만 단계 · 사람 · 요청 문장(`projectRequests` 가 프로젝트의 메시지에서 읽음), 다른 사람에게는 날짜 · 출처만
- [x] 2.3 `history.js` · `streams.caseCatalog` 에서 프로젝트 행 빼기, `mining/service.js` 의 메일 건 비율 · 기다리기 · `/discover` 에서 프로젝트 건 빼기
- [x] 2.4 `service.js` — 지금의 지도에 `markFresh` · `stats.js` — 띠 이름 「프로젝트에서」

## 3. 「새로 발견」

- [x] 3.1 `lib/ontology/fresh.js` — `markFresh`(지금 제안, 14일 전 유효 시각엔 아님, 루틴 제외) · `freshKey`
- [x] 3.2 `components/ontology/fresh.js` — 기기에 둔 「본 것」(`onto.seen.<user id>`, 300개) · `isNew`
- [x] 3.3 `ProcessMapView.vue` — 칩 「새로 발견」 · 머리 「새로 발견 N」 · 계정을 안 뒤에 읽기(`readSeenOf`)

## 4. 말로 지도에 보내기

- [x] 4.1 라우터 도구 `send_to_process_map` — 프로젝트 대화에서만(`routerToolOffered` · `routeTurn` 의 `inProject`), 직접 적은 말만
- [x] 4.2 `sendByWords` — 제목은 모델에게 주지 않음, 재료는 「이 프로젝트」 · 이름이 든 단계는 빼고 든 요청은 「요청 n」만 · 최근 60줄(`projectTurns` · `materialOf` · `wordsOf`), 사람의 말은 이름이 없을 때만, 보낼 수 있는지는 모델보다 먼저(`proposeCheck`), 같은 방에서 잇달아 보내면 한 줄 안내
- [x] 4.3 `planLeaks` — 새 프로세스의 이름 · 설명 · 시작 · 단계 · 역할 · 조건의 글에 이 건만의 낱말이 있으면 넣지 않고 카드에 그 낱말
- [x] 4.4 `editmap.proposeNew` · `proposeGate` — 고정 키 하나 · 띠 `project` · 제안 단계, 관리자가 내린 것 409, 채택 · 관찰 409, 하루 5번(다시 보내기 포함) 429, 사람마다 잠금의 한 트랜잭션에서 세고 넣고 고친 기록 · 장부에(`ledger(run)` 은 실패를 숨기지 않음)
- [x] 4.5 `OntoEditCard.vue` — 「프로젝트에서 보냄」 카드, 「새로 발견에서 보기」 · 「지도에서 보기」, 거절이면 그 까닭(가린 낱말이 든 문구)

## 5. 채택 전에는 움직이지 않음

- [x] 5.1 `events.js` — `inertProcess` · `notStartable`(보낸 제안 · 관찰) · `listableOf` · `candidatesOf`(움직이지 않는 것 뺌)
- [x] 5.2 `run.startCase` 409 · `timers.fireTimer` 건너뜀 · 채팅의 보기 · 목록은 `listableOf`, 시작은 까닭 한 줄과 「지도에서 보기」 · 메일 자동 시작(`mailFlow.routeMailCards`)은 409를 건너뜀

## 6. 번역 · 시험 · 문서

- [x] 6.1 화면 글 한국어 + `src/i18n/ko-en.json` 영어, 서버 문구 `L()`
- [x] 6.2 단위 MN-U-01…38 (`server/test/projectMining.test.js`)
- [x] 6.3 통합 MN-I-01…15 (`server/test/projectMining.integration.test.js` — 개발 DB · 그래프 대역 · 가짜 모델)
- [x] 6.4 화면 F-PJM-01 · 02 (`e2e/tests/feature/project-mining.spec.js`, PC · 휴대폰 390), 증거 사진 `openspec/specs/mining-suggestion/e2e/results/pjm0*.png`
- [x] 6.5 회귀(파일 전체) — `ontology-*` 37개 · `mining-*` 5개 파일, mailFlow.integration · agentTurn.integration, chatProcessMap · turnPlan · agentTools · i18n-dictionary · process-run-fixes
- [x] 6.6 스펙 `handover-recording` · `mining-suggestion`, 카탈로그 `e2e/README.md` §120, 설계 노트 `docs/process-map/design.md`, `CHANGELOG.md`
- [x] 6.7 독립 검토 두 번 · 확인 검토 한 번 · 다시 확인한 검토 한 번 · 마지막 확인 한 번 반영(`case_count` 는 위임 판단)
- [x] 6.8 이름 읽기 프롬프트를 실제 모델(로컬 `.env` 의 fast 모델)로 돌려 설계에 남김(처음 프롬프트 한 번, 조각 번호 · `name` 의 새 프롬프트 한 번)

## 7. 다시 확인한 검토 뒤

- [x] 7.1 메일 마이닝의 자리 글: `mail.js` `openCase` 는 `d.customer || null`, `MiningView.vue` 는 비었을 때 「고객」, `privateWordsOf` 는 이미 쌓인 「고객」 · 「Customer」를 거름(`isStandIn`) — MN-U-30 · MN-I-13
- [x] 7.2 낱말 안의 이름: `askNames` 는 조각 `{i, text}` → `{i, p, name}`, `name` 은 그 조각 안에 있을 때만, 없으면 마지막 음절을 뺀 꼴 — MN-U-31
- [x] 7.3 NFC: `wordsIn` · `squash` · `privateIn` · 읽기의 조각 · 기억의 키 — MN-U-32
- [x] 7.4 프롬프트를 `skills/process-discovery/prompts/private-names.md` 로(`prompt('private-names')`), 스킬 목록에 한 줄 — MN-U-33
- [x] 7.5 `namedTexts`: 기록의 단계 이름(읽지 못하면 503 → 다시), 보내기의 단계 · 요청 · 사람의 말과 계획의 글(`planTexts`, 읽지 못하면 보내지 않음) — MN-U-34 · MN-I-11 · MN-I-13
- [x] 7.6 `proposeNew` 는 고친 기록 · 장부 뒤에 그래프, 다시 보내기의 `retired` 는 그 뒤 같은 트랜잭션에서 장부 줄에 · `graphNow` 는 `clock_timestamp()` — MN-I-14

## 8. 마지막 확인 뒤

- [x] 8.1 `privateWordsOf` 는 `{terms, read}` — 제목 · 파일 이름을 읽지 못하면 기록은 단계를 거르기 전에 503(나중에 한 번 더), 보내기는 「확인하지 못해」 카드(「보낼 만한 일이 없어요」 아님) — MN-U-35 · MN-I-15
- [x] 8.2 `ledger` 는 `returning id`, 다시 보내기의 `retired` 는 그 id 로 고침 — MN-U-36 · MN-I-14
- [x] 8.3 `latestTurns`(`MATERIAL_LINES` 60): 보내기는 재료에 들 최근 줄만 읽고 그것으로 재료를 만듦 — MN-U-37
- [x] 8.4 읽기의 기억: 해시 키 · 값 0 · 1 · 이름, 프로젝트마다 300조각 · 500 프로젝트, 가장 오래 안 쓴 것부터 — MN-U-38
- [x] 8.5 자리 글 상수 `mining/recorder.js` `CUSTOMER_STAND_IN` 을 `mail.js` · `projectMining.isStandIn` 이 함께 씀 — MN-U-38
