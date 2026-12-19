# 강력 알람 — 시험과 증거

세기 판정 · 저장 · 칩 · 웹 푸시는 가짜 판정과 가짜 저장으로 서버 단위 시험(모델 · DB 없음)을 돌린다. 실제 모델(회사 게이트웨이)과 실제 앱은 에뮬레이터(Android 14)에서 한 번 확인했다. 주가는 시연용 가상 값이다(시세 연동 없음). 에뮬레이터의 개발 서버 · 웹 띄우는 순서는 회귀 카탈로그 §126(`e2e/README.md`)에 있다.

## 실행

```bash
cd server && node --test test/alarms.test.js test/androidAlarm.test.js             # AL-U 8 · AA-U 5 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/notifyFeed.integration.test.js test/scheduleTicker.integration.test.js test/homeCards.integration.test.js   # 알림 행 · 루틴 실행 · Home 카드 회귀(개발 DB)
```

## 스펙 시나리오 ↔ 시험

| 시나리오 | 시험 |
|---|---|
| 강력 루틴이 변화를 찾으면 강력 알람 알림 행 | AN-E-06(실제 개발 서버) · AL-U LEVELS · alarmOf |
| 시험 실행은 울리지 않는다 | (코드 검토 — 페이지의 「지금 한 번 실행」은 알림 행을 쓰지 않음) |
| 남의 루틴 세기는 못 바꾼다 | AL-U setAlarm(내 루틴만 · 다른 값 400) |
| 「강력한 알람으로」라고 말했다 | AL-U decideAlarm · afterSchedule, AN-E-03(실제 모델) |
| 놓치면 손해가 큰데 세기를 말하지 않았다 | AL-U levelOf · afterSchedule, AN-E-04(실제 모델) |
| 생활 알림은 묻지 않는다 | AL-U afterSchedule(보통이면 칩 없음), AN-E-05(실제 모델) |
| 판정을 받지 못하면 보통 | AL-U decideAlarm(판정 없음 · 오류 · 엉뚱한 답) |
| (요구사항) 기준은 스킬 `alarm-level` | AL-U 스킬 alarm-level(기준 · 질문 · 보기 세 개, 판정 입력에 사람의 말과 루틴) |
| 루틴 결과가 잠긴 휴대폰을 울린다 | AN-E-06 |
| 받음을 누르면 멈추고 서버에도 처리된다 | AN-E-02 · AN-E-06, AA-U syncAcked |
| 다시 알림 | AN-J `AlarmPolicyTest` snoozeAndRest |
| 시험 알람 | 같은 길(`alarm_strong` 행 → 다리 → 울림 → 받음)은 AN-E-06 · AN-E-02. 웹 설정의 단추 자체와 1분 세 번 한도(429)는 아직 자동 시험 없음 |
| (요구사항) 앱 밖에서는 저절로 사라지지 않게 | AL-U 웹 푸시(`requireInteraction` · 태그 `pgl-alarm-<id>`) |

## 결과 (2026-12-05)

- AL-U 8/8 · AA-U 5/5 통과
- 실제 모델(회사 게이트웨이, 에뮬레이터 앱 안에서): 「…받을 때까지 울리는 강력한 알람으로 알려줘. 10분마다 확인해 줘」 → 「강력 알람 · 받을 때까지 울려요」 · `state.alarm = strong`, 「내가 가진 테슬라 주식이 10% 넘게 떨어지면 알려줘」 → 「강력 알람으로 할까요?」 → 「강력 알람으로」 → 저장, 「매일 아침 8시에 오늘 날씨 알려줘」 → 세기 칩 없음
- 강력 루틴 결과의 `alarm_strong` 행 → 앱이 잠금 화면 위로 울림(`USAGE_ALARM`) → 「받음」 두 번 → 두 행 모두 서버에서 `is_checked`

## 다시 돌림 (2026-12-05 오후, main 병합 뒤 — #209 · #211)

- 서버 단위 `alarms` · `androidAlarm` · `i18n-dictionary` 16/16 통과. 판정 모듈이 바뀐 main(#211)의 `judge-schema` · `browserIntent`, 이 PR 이 고친 `lib/missions.js` · `lib/notify.js` 를 불러오는 `convOf` · `fixes2` · `instanceContext` 까지 함께 74/74 통과
- 통합(개발 DB) `notifyFeed` · `scheduleTicker` · `homeCards` 9/9 통과

## 알림 급함 등급 — 아주 긴급 · 보통 · 참고 (change `notification-urgency-levels`, 2026-12-19)

```bash
cd server && node --test test/noticeLevels.test.js test/alarms.test.js test/androidAlarm.test.js test/awareness*.test.js test/i18n-dictionary.test.js   # NL-U · AL-U · AA-U
cd e2e && PGPT_URL=http://localhost:5245 API_URL=http://localhost:8845 PGPT_TENANT=urg-e2e npx playwright test tests/feature/notice-levels.spec.js --project=feature   # NL-F
```

| 시나리오 | 시험 |
|---|---|
| NL-F-01a Home 카드의 등급 | NL-F-01a · b · c(`nl-f-01-home-levels.png`) — 강력 알람 카드 「강력 알람」 · 「받음」, 「상황」 카드 「아주 긴급」 꼬리표 · 「받음」 없음, 참고 「참고」, 보통 꼬리표 없음 · NL-E-02(`../../android-app/e2e/results/nl-e-02-home-cards-levels.png`) |
| NL-U 만든 쪽이 정한 등급이 남는다 | NL-U keepLevel · levelsOf · withLevels · 테이블 없을 때(5분 뒤 다시) · notifyUser(등급 행 먼저 · 건너뛰면 · 실패하면 지움) · 루틴 · 단서의 등급 |
| NL-U 웹 푸시는 등급을 따른다 | NL-U pushable(참고 · 급함 낮은 단서는 빠짐) · pushPayloads(아주 긴급 `requireInteraction`) |
| NL-F-02 루틴 화면에서 등급을 고른다 | NL-F-02(`nl-f-02-routine-level.png`) · AL-U setAlarm |
| 「알림 없이 기록만」 | NL-U afterSchedule(가짜 판정이 참고 → `state.alarm = info` · 「참고 알림」 칩) · AL-U levelOf(`infoMin`) |
| NL-F-01b 아주 긴급 카드(강력 알람 종류가 아닌 것) | NL-F-01a · b · c(「받음」 → 서버에서 `is_checked`) · AA-U raisePending(`level: strong`) |
| 루틴 결과가 잠긴 휴대폰을 울린다 | NL-E-00(아주 긴급 루틴의 알림 → 알람 화면 · 「받음」, `../../android-app/e2e/results/nl-e-00-urgent-alarm-screen.png`) |

### 결과 (2026-12-19)

- 서버 단위 30/30(`noticeLevels` 8 · `alarms` · `androidAlarm` · `awareness` · `i18n-dictionary`). 로컬 DB 에서 `notifyUser` 를 직접 불러 등급 행이 먼저 · 건너뛰면 지움 · 남는 등급 행 0 을 확인.
- NL-F 2/2 통과(23초, BFF :8845 `PRO_NOTIFY_FEED=1` · 웹 :5245 · 회사 `urg-e2e`).
- 운영 SQL 093: 로컬 DB 에 두 번 돌리고 검증 SQL(`server/sql/verify/093_notice_levels.sql`) 통과.

### 말로 정한 등급이 그대로 (피드백 재작업 · 2026-12-19 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을 긴급 등으로 말로 설정하면 그렇게 설정되어야한다」)

```bash
cd server && node --test test/noticeLevels.test.js test/alarms.test.js                                   # NL-S-01~04 · setAlarm(프로세스 예약 400)
cd server && NODE_PATH=<word-extractor 가 있는 node_modules> node --test test/alarmSpoken.test.js        # NL-S-05~07 라우터 도구의 꼴 · 인자
cd e2e && npx playwright test --project=feature tests/feature/notice-levels-spoken.spec.js             # F-NL-S-01~04 (자기 스택 · 가짜 라우터)
cd server && NODE_PATH=<…> node eval/alarmSpoken/live.mjs <env 파일> [runs] [--judge]                    # 실제 라우터 모델 — 오케스트레이터가 돌림
```

| 시나리오 | 시험 |
|---|---|
| F-NL-S-01 새 루틴을 만들며 「긴급으로」라고 말했다 | F-NL-S-01(`nl-s-01-said-urgent.png` — 판정 0번 · 묻기 칩 없음 · `state.alarm = strong`) · NL-S-02 |
| F-NL-S-02 이미 있는 루틴의 세기를 말로 바꾼다 | F-NL-S-02(`nl-s-02-changed-info.png` · 루틴 화면 참고) · NL-S-04 |
| F-NL-S-03 스킬의 주기 임무도 말로 — 프로세스 예약은 세기가 없다 | F-NL-S-03(`nl-s-03-mission-urgent.png` — 임무 strong · 프로세스 예약은 말로도 API 로도 바뀌지 않음, 루틴 이름의 「채널」이 커넥터 지름길로 새지 않음) · NL-S-04 · AL-U setAlarm |
| 바꿀 루틴을 찾지 못했다 | F-NL-S-04 |
| 프로세스 예약의 세기는 API 로도 바꾸지 못한다 | F-NL-S-03 · AL-U setAlarm |
| NL-S 실제 라우터 모델이 말의 세기를 읽는다 | `server/eval/alarmSpoken`(사례 17 — 새 루틴 · 스킬 임무에 말함 7 · 말하지 않음 2 · 바꿈 4 · 바꾸기 아님 2, 한국어 · 영어) — 결과 `results/alarm-spoken-eval.json`(오케스트레이터가 실제 모델로 돌린 뒤) |

#### 결과 (2026-12-19 피드백 재작업)

- 서버 단위 34/34(`noticeLevels` 12 · `alarms` · `androidAlarm` · `awareness` · `i18n-dictionary`) + `alarmSpoken` 3/3.
- F-NL-S-01~04 4/4(18초, 자기 스택 — 회사 `notice-spoken-e2e`, 라우터 자리는 정해진 답을 주는 시험용 대역).
- 첫 실행에서 F-NL-S-03 이 찾은 것: 「경제 채널 요약은 긴급으로 바꿔 줘」가 라우터에 가지 않고 커넥터 지름길(서비스 이름 — 「채널」)로 에이전트에게 갔다. 말에 그 사람의 루틴 이름이 들어 있으면 그 지름길 · 문서 지름길을 건너뛰게 고침.
- 실제 라우터 모델 평가(오케스트레이터, 회사 게이트웨이): 6회차 통과 — 60/60 · 이미 있는 예약을 잘못 바꿈 0 · FALLBACK 0(origin/main 의 라우터 36/48 · FALLBACK 15). 회차별 26/34 → 28/34 → 47/51 → 48/51 → 54/60 → 60/60, 결과 `results/alarm-spoken-eval.json` · `alarm-spoken-eval-baseline.json`(회차별 `-r1`~`-r5`). 바꾸기 전 곁의 판정 점수 — 새 일 0.00~0.11, 진짜 바꾸기 0.99~1.00(문턱 0.8). 최장 응답 약 32초(이론상 최악 ≈ 60초).

