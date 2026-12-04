## 1. 프로젝트의 턴 → 단계 기록

- [x] 1.1 `lib/projectMining.js` — `shouldRecord`(턴의 구조로 판단) · `didWork` · `turnEvents`(완료한 단계만, 파일은 형식만 — `fileRef`, 점 뒤가 영문 · 숫자 1~8자일 때만)
- [x] 1.2 출처 선택: `sourceAllowed`(CHECK 정의 읽기) · `sourceFor` · 23514 발생 시 표시 방식으로 다시 기록
- [x] 1.3 행의 구조 `rowOf`: 세 라벨 = 단계 이름, `instruction` 없음, 사유 「프로젝트에서 한 일」, 표시는 id만(`thread · msg · said · kind · step · by`), 보낸 쪽 · 받는 쪽은 해당 사용자의 에이전트(`agentOf` — 사용자는 `by`)
- [x] 1.4 이 건에만 해당하는 낱말: `privateWordsOf`(회사 구성원 · 고객 이름 + 제목 · 파일 이름에서 모델이 이름으로 판별한 낱말 — `askNames` · `namesAmong`, 프로젝트마다 한 번, 임계값 0.5, 판별 실패 시 모두) · `privateTerms`(마지막 음절을 뺀 형태) · `privateIn`(띄어쓰기를 뺀 형태, 영문은 낱말 전체) · `cleanOf` · `scrubSteps`(해당 낱말이 포함된 단계는 통째로 버리고 파일은 기록하는 마지막 단계에 추가)
- [x] 1.5 답변마다 한 번 · 답변 순서: trigger `<답 id>:<번호>` · 이전 답변 뒤에서 시작(`retime`) · 건별 잠금(`inLock` — 전용 연결 · 하나의 트랜잭션 · `pg_advisory_xact_lock`, 15초를 넘으면 503) 안에서 `writeEvents`(행마다 savepoint)
- [x] 1.6 `lib/agent.js` — 최종 점검 뒤 `recordTurnSoon`(답변은 기다리지 않음, 실패하면 60초 뒤 한 번 더 시도)
- [x] 1.7 `lib/turnPlan.js` — 프로젝트의 앞단 계획에 단계 이름을 회사의 일 이름으로 짓도록 하는 한 줄 추가

## 2. 지도 셈 · 근거 · 묶기

- [x] 2.1 `build.js` — 출처 「프로젝트」, 「프로젝트 N건」(`e.thread || e.case`), 파일 형식에서 결과물 종류 판별, 프로젝트 행도 부탁이면 받는 쪽 기준, 수행자는 `deepagents:<사람>`
- [x] 2.2 `evidence.js` — 프로젝트 행은 소유자에게만 단계 · 사람 · 요청 문장 표시(`projectRequests`가 프로젝트 메시지에서 읽음), 다른 사람에게는 날짜 · 출처만 표시
- [x] 2.3 `history.js` · `streams.caseCatalog`에서 프로젝트 행 제외, `mining/service.js`의 메일 건 비율 · 대기 · `/discover`에서 프로젝트 건 제외
- [x] 2.4 `service.js` — 현재 지도에 `markFresh` 적용 · `stats.js` — 띠 이름 「프로젝트에서」

## 3. 「새로 발견」

- [x] 3.1 `lib/ontology/fresh.js` — `markFresh`(현재는 제안 상태, 14일 전 유효 시각에는 제안 상태가 아님, 루틴 제외) · `freshKey`
- [x] 3.2 `components/ontology/fresh.js` — 기기에 저장한 「본 것」(`onto.seen.<user id>`, 300개) · `isNew`
- [x] 3.3 `ProcessMapView.vue` — 칩 「새로 발견」 · 상단 「새로 발견 N」 · 계정 확인 뒤 읽기(`readSeenOf`)

## 4. 말로 지도에 보내기

- [x] 4.1 라우터 도구 `send_to_process_map` — 프로젝트 대화에서만 제공(`routerToolOffered` · `routeTurn`의 `inProject`), 직접 적은 말만 대상
- [x] 4.2 `sendByWords` — 제목은 모델에게 전달하지 않음, 재료는 「이 프로젝트」 · 이름이 포함된 단계는 제외하고 해당 요청은 「요청 n」만 유지 · 최근 60줄(`projectTurns` · `materialOf` · `wordsOf`), 사람의 말은 이름이 없을 때만 전달, 전송 가능 여부는 모델 호출 전에 확인(`proposeCheck`), 같은 방에서 잇달아 보내면 한 줄 안내
- [x] 4.3 `planLeaks` — 새 프로세스의 이름 · 설명 · 시작 · 단계 · 역할 · 조건의 글에 이 건에만 해당하는 낱말이 있으면 추가하지 않고 카드에 해당 낱말 표시
- [x] 4.4 `editmap.proposeNew` · `proposeGate` — 고정 키 하나 · 띠 `project` · 제안 단계, 관리자가 내린 상태는 409, 채택 · 관찰은 409, 하루 5번 초과 시 429(다시 보내기 포함), 사용자별 잠금을 확보한 하나의 트랜잭션에서 횟수 계산 · 추가 · 변경 기록과 장부 작성(`ledger(run)`은 실패를 숨기지 않음)
- [x] 4.5 `OntoEditCard.vue` — 「프로젝트에서 보냄」 카드, 「새로 발견에서 보기」 · 「지도에서 보기」, 거절 시 사유 표시(가린 낱말이 포함된 문구)

## 5. 채택 전에는 움직이지 않음

- [x] 5.1 `events.js` — `inertProcess` · `notStartable`(보낸 제안 · 관찰) · `listableOf` · `candidatesOf`(동작하지 않는 프로세스 제외)
- [x] 5.2 `run.startCase` 409 · `timers.fireTimer` 건너뜀 · 채팅의 보기 · 목록은 `listableOf` 사용, 시작 시 사유 한 줄과 「지도에서 보기」 표시 · 메일 자동 시작(`mailFlow.routeMailCards`)은 409를 건너뜀

## 6. 번역 · 시험 · 문서

- [x] 6.1 화면 문구 한국어 + `src/i18n/ko-en.json` 영어, 서버 문구 `L()`
- [x] 6.2 단위 MN-U-01…38 (`server/test/projectMining.test.js`)
- [x] 6.3 통합 MN-I-01…15 (`server/test/projectMining.integration.test.js` — 개발 DB · 그래프 대역 · 가짜 모델)
- [x] 6.4 화면 F-PJM-01 · 02 (`e2e/tests/feature/project-mining.spec.js`, PC · 휴대폰 390), 증거 사진 `openspec/specs/mining-suggestion/e2e/results/pjm0*.png`
- [x] 6.5 회귀(파일 전체) — `ontology-*` 37개 · `mining-*` 5개 파일, mailFlow.integration · agentTurn.integration, chatProcessMap · turnPlan · agentTools · i18n-dictionary · process-run-fixes
- [x] 6.6 스펙 `handover-recording` · `mining-suggestion`, 카탈로그 `e2e/README.md` §120, 설계 노트 `docs/process-map/design.md`, `CHANGELOG.md`
- [x] 6.7 독립 검토 두 번 · 확인 검토 한 번 · 다시 확인한 검토 한 번 · 마지막 확인 한 번 반영(`case_count`는 위임 판단)
- [x] 6.8 이름 판별 프롬프트를 실제 모델(로컬 `.env`의 fast 모델)로 실행하고 설계에 기록(최초 프롬프트 한 번, 조각 번호 · `name`을 쓰는 새 프롬프트 한 번)

## 7. 다시 확인한 검토 뒤

- [x] 7.1 메일 마이닝의 대체 문구: `mail.js`의 `openCase`는 `d.customer || null`, `MiningView.vue`는 값이 비어 있으면 「고객」 표시, `privateWordsOf`는 이미 저장된 「고객」 · 「Customer」를 걸러 냄(`isStandIn`) — MN-U-30 · MN-I-13
- [x] 7.2 낱말 안의 이름: `askNames`는 조각 `{i, text}` → `{i, p, name}`, `name`은 해당 조각 안에 있을 때만 인정, 없으면 마지막 음절을 뺀 형태 사용 — MN-U-31
- [x] 7.3 NFC: `wordsIn` · `squash` · `privateIn` · 판별 조각 · 캐시 키 — MN-U-32
- [x] 7.4 프롬프트를 `skills/process-discovery/prompts/private-names.md`로 이동(`prompt('private-names')`), 스킬 목록에 한 줄 추가 — MN-U-33
- [x] 7.5 `namedTexts`: 기록할 단계 이름(판별 실패 시 503 → 재시도), 전송할 단계 · 요청 · 사람의 말과 계획의 글(`planTexts`, 판별 실패 시 전송하지 않음) — MN-U-34 · MN-I-11 · MN-I-13
- [x] 7.6 `proposeNew`는 변경 기록 · 장부 뒤에 그래프 기록, 재전송의 `retired`는 그 뒤 같은 트랜잭션에서 장부 행에 추가 · `graphNow`는 `clock_timestamp()` 사용 — MN-I-14

## 8. 마지막 확인 뒤

- [x] 8.1 `privateWordsOf`는 `{terms, read}` 반환 — 제목 · 파일 이름 판별 실패 시 기록은 단계를 걸러 내기 전에 503 반환(나중에 한 번 더 시도), 전송은 「확인하지 못해」 카드 표시(「보낼 만한 일이 없어요」 아님) — MN-U-35 · MN-I-15
- [x] 8.2 `ledger`는 `returning id`, 재전송의 `retired`는 해당 id로 찾아 수정 — MN-U-36 · MN-I-14
- [x] 8.3 `latestTurns`(`MATERIAL_LINES` 60): 전송 시 재료에 포함될 최근 줄만 읽어 재료 구성 — MN-U-37
- [x] 8.4 판별 캐시: 해시 키 · 값 0 · 1 · 이름, 프로젝트마다 300조각 · 500 프로젝트, 가장 오래 사용하지 않은 것부터 삭제 — MN-U-38
- [x] 8.5 대체 문구 상수 `mining/recorder.js`의 `CUSTOMER_STAND_IN`을 `mail.js` · `projectMining.isStandIn`이 함께 사용 — MN-U-38
