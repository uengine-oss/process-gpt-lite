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
