# 검증 — notification-urgency-levels (2026-12-19 19:47 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(strong-alarm, android-app) · design · tasks를 읽었습니다. 기존 스펙(strong-alarm, android-app, mobile-push)과 바뀐 코드도 함께 봤습니다(`server/lib/{noticeLevels,notify,alarms,agent}.js`, `server/sql/093_notice_levels.sql`, `src/androidAlarm.js`, `Notices.kt`). MODIFIED 델타는 원래 요구와 시나리오를 빠짐없이 옮겼고, 권한은 서버가 확인합니다. 테넌트 분리와 「뜻은 모델이 읽음」도 대체로 지킵니다. 모순이나 원칙 위반은 찾지 못했습니다. 다만 고치면 좋은 것이 있습니다. 결정 6의 구조적 방어(`settleAlarmTool` · `confirmChange`)가 sequence 그림에 없고, design 「결과」 절이 3·4회차 이후 상태로 갱신되지 않았습니다. 아주 긴급을 읽는 곳이 문서와 달리 두 곳이고, 아카이브 때 고칠 기존 스펙 머리말 두 곳도 남아 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 등급 셋 · 만든 쪽이 정함 · 「상황」 카드 예외가 세 요구에서 같은 말을 함 | strong-alarm 델타 「알림마다 급함 등급이…」 · 「강력 알람은 받을 때까지…」 둘째 문단 · android-app 델타 「웹과 앱은 다리로…」 | ✅ | — |
| A1-2 | 말로 정한 등급의 메시지 두 개(「찾지 못했어요」 / 「확실하지 않아…」)가 언제 나오는지 요구 본문만으로는 헷갈림. 코드는 「짚이는 예약이 있었으면 확실하지 않아, 없으면 찾지 못했어요」로 나눔(`agent.js:1582-1585`, `settleAlarmTool` `unsure`) | strong-alarm 「세기는 모델이 사람 말에서 읽고…」 | ⚠️ | 요구 본문에 「가리킨 · 이 대화의 예약이 있었으면 '확실하지 않아', 없었으면 '찾지 못했어요'」 한 줄 더하기 |
| A1-3 | proposal 「웹 · 데스크톱은 같은 등급을 표시만」인데, 스펙은 웹 푸시 동작도 바꿈(참고는 푸시하지 않음, 아주 긴급은 `requireInteraction`) | proposal What Changes · strong-alarm 「알림마다…」 NL-U 웹 푸시 | ⚠️ | proposal에 「웹 푸시는 등급을 따름」 한 줄 더하기 |
| A1-4 | proposal의 Capabilities(추가 1 · 수정 3씩)가 델타와 맞음 | proposal Capabilities · 두 델타 | ✅ | — |
| A2-1 | 요구마다 관찰 가능한 결과와 시나리오가 있음. 권한 없음(404), 프로세스 예약(400), 판정 없음, 같은 알림 두 번, 옛 앱이 다 있음 | 두 델타의 시나리오들 | ✅ | — |
| A2-2 | 「곁의 판정이 오류 · 시간 초과면 바꾸지 않는다」는 요구 본문에만 있고 시나리오가 없음(F-NL-S-06은 「새 일」만 다룸) | strong-alarm 「세기는…」 | ⚠️ | 「판정을 받지 못하면 기존 루틴 그대로」 시나리오 하나 더하기 |
| A3-1 | 등급 행 정리: 알림 행이 지워져도 `pro_notice_levels` 행이 남음. 후속 `notice-levels-cleanup`으로 미룬다고 까닭과 함께 적음 | design Risks · tasks 9 | ⚠️ | 후속 change를 보드에 올리기 |
| A3-2 | 사람별 상한: 「그 밖의 만드는 쪽」이 아주 긴급을 주는 계약에는 상한이 없음. 「만드는 쪽이 막는다」고 위임함 | design 「여러 사용자 · 여러 대일 때」 · strong-alarm 「알림마다…」 둘째 문단 | ⚠️ | 다음 기능이 아주 긴급을 쓸 때 상한을 요구로 두도록 그 계약 문장에 적기 |
| A3-3 | 보안: 등급 테이블은 RLS 켬 · anon/authenticated 권한 회수 · tenant 조건으로 읽음. 등급 바꾸기는 SQL의 `user_id` 조건으로 본인 것만 | `server/sql/093_notice_levels.sql` · `noticeLevels.js:49` · `alarms.js:47` | ✅ | — |
| A3-4 | 운영 설정: 새 환경 변수 없음(`ROUTER_RETRY_TOKENS`는 상수, 문턱은 스킬 `rules.json`). 테이블이 없어도 실패하지 않고 5분마다 다시 찾음 | `agent.js:1760` · `alarms.js:32` · design 결정 1 | ✅ | — |
| A3-5 | 말로 등급을 바꾸는 턴에 곁의 판정(4초, JSON 8초)과 라우터 다시 읽기(최대 20초)가 붙는데, 스펙에는 시간 한도가 없음 | strong-alarm 「세기는…」 · `alarms.js:32` | ⚠️ | 요구에 「판정 한도 안에 답이 없으면 바꾸지 않음」과 대략의 한도를 적기 |
| A4-1 | strong-alarm Purpose의 「새 테이블 · SQL 은 없다」가 이제 틀림(SQL 093). 아카이브 때 고친다고 적음 | `openspec/specs/strong-alarm/spec.md` Purpose · tasks 9 | ⚠️ | 아카이브 PR에서 꼭 고치기 |
| A4-2 | mobile-push Purpose의 「행이 생성되면 … 푸시를 보낸다」가 참고 등급과 어긋남. 요구 본문은 이를 약속하지 않으며, 아카이브 때 고친다고 적음 | `openspec/specs/mobile-push/spec.md` Purpose · tasks 9 | ⚠️ | 아카이브 PR에서 고치기 |
| A4-3 | android-app 「처음 화면 「서버 고르기」는…」은 설정 절을 「「강력 알람」 · 「상시 상황인식」 두 절」로 나열함. 새 「알림 등급」 절은 그 목록에도, 「처음 화면에는 없다」에도 빠짐(tasks 10은 「설정에서만」이라고 함) | `openspec/specs/android-app/spec.md:173` · android-app 델타 NL-E-01 | ⚠️ | 델타 NL-E-01이나 그 요구에 「처음 화면에는 없다」 더하기 |
| A4-4 | MODIFIED 델타가 원래 요구의 본문과 시나리오를 모두 옮김(루틴 세기 · 세기 판정 · 받을 때까지 울림 · 다리 · 상황 판단 · 단서 카드) | 기존 strong-alarm · android-app 대조 | ✅ | — |
| A5-1 | 열린 다른 change 없음(`openspec/changes/*`에 이 change만 있음) | Glob 결과 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 아주 긴급은 기존 강력 알람(`raiseAlarm` · `AlarmService`)을 그대로 씀. 곁의 판정은 기존 `lib/decide.js choose`를 씀 | design 결정 3 · `alarms.js:134` | ✅ | — |
| B1-2 | 본판 `notifications`에 등급 열이 없음을 확인하고 새 테이블을 둠. Lite SQL에 비슷한 테이블 없음(`priority`는 `024_agentic_bpm.sql`의 다른 뜻) | design 결정 1 · `server/sql` Grep | ✅ | — |
| B1-3 | `scheduleByArg`(id · 앞 8자 · 이름이 꼭 같음)가 `run_schedule_now`의 id 찾기(`agent.js:1565`)와 일부 겹침. 이름은 「꼭 같음」으로 뜻이 달라 두 번째 구현까지는 아님 | `agent.js:1875` · `:1565` | ⚠️ | id 찾기 부분을 한 함수로 모으기 |
| B1-4 | 이 대화의 예약 찾기는 기존 `pickSchedule`을 씀 | `agent.js:1439` · `scheduleIntent.js:29` | ✅ | — |
| B2-1 | 아주 긴급을 나타내는 곳이 둘(종류 `alarm_strong`과 등급 행). design은 「읽는 곳은 `withLevels` 한 곳」이라 하지만, 웹 푸시는 `pushable` · `notify.js:346`에서 따로 읽음 | design 결정 1 · `noticeLevels.js:58` · `notify.js:299,346` | ⚠️ | 푸시도 `withLevels`로 읽게 하거나, design 문장을 「목록 · 푸시 두 곳」으로 고치기 |
| B2-2 | 기존 계약을 지킴: 옛 앱에는 `level: strong`, 옛 이름 `strong`도 받음, `notifyNotice`가 없는 앱에는 넘기지 않음 | android-app 델타 「웹과 앱은 다리로…」 · `alarms.js:26` | ✅ | — |
| B3-1 | 이 change가 더한 서버 코드에서 사람 말의 뜻을 정규식 · 낱말로 읽는 곳 없음(`alarms.js` · `androidAlarm.js` Grep). 등급은 라우터 모델 · 스킬 판정 · 휴대폰 모델이 정함 | `alarms.js` · `src/androidAlarm.js` | ✅ | — |
| B3-2 | `namedTask`가 사람 말에 루틴 이름이 `includes`로 들어 있는지 보고, 커넥터 · 문서 지름길을 건너뜀. 사용자가 정한 이름(식별자) 찾기이고, 결과도 「모델 라우터로 보냄」뿐이라 위반은 아님. design에 「이름 찾기 — 뜻 읽기가 아님」 까닭이 있음 | `agent.js:1269-1274` · design 결정 6 | ⚠️ | 이름이 다른 이름 안에 든 경우(「주간 매출 정리」 ⊃ 「매출 정리」)에도 지름길만 막는다는 것을 주석과 design에 분명히 적기 |
| B3-3 | design 형식: classDiagram · sequenceDiagram 둘 · 배포 그림(+「새 서비스 · 파드 · 환경 변수 없음」) · 여러 사용자 · 여러 대 절이 다 있음. 결정 기록 번호는 「없음」으로 적음 | design 그림 · 머리말 | ✅ | — |
| B3-4 | 「말로 정한 등급」 sequence 그림에 3·4회차에서 더한 다른 길이 없음: 정확 일치 확인, 곁의 판정 `confirmChange`, 예약 도구만 두고 다시 읽기, 「확실하지 않아」. config는 「주 흐름과 실패 · 다른 길」을 그리라고 함 | design 「흐름 — 말로 정한 등급」 · config rules.design | ⚠️ | `settleAlarmTool` → `confirmChange` → `reask` 갈래를 alt로 더하기(classDiagram에는 이미 있음) |
| B3-5 | proposal에 내부 이름이 섞임(`set_schedule_alarm` · `notifyNotice` · `pro_notice_levels` · `server/eval/alarmSpoken`). config rules.proposal과 어긋남 | proposal 「피드백 재작업」 · 「구현에서 정한 것」 | ⚠️ | 화면 · API · 「알림 등급 바꾸기 도구」 수준으로 줄이기 |
| B3-6 | 여러 대: 등급은 DB에 두고 tenant로 나눔. 「테이블 없음」 기억은 파드마다 두지만 5분마다 다시 찾으므로 문제없음. 휴대폰의 선택과 알린 id는 그 휴대폰에만 있음 | design 「여러 사용자 · 여러 대일 때」 · `noticeLevels.js:19-23` | ✅ | — |
| B4-1 | 요구와 설계가 맞음: 등급 저장 · 목록 `level` · 웹 푸시 · 루틴 세기 셋 · 말로 정한 등급 · 다리 · 휴대폰 선택이 결정 1–6에 다 있음 | design Decisions · 두 델타 | ✅ | — |
| B4-2 | 스펙은 곁의 판정을 「첫 토큰 확률」이라고 함. 코드는 로그 확률이 없는 모델이면 모델이 쓴 JSON `confidence`로 바꿔 씀(design에는 적혀 있음) | strong-alarm 「세기는…」 · `alarms.js:145` | ⚠️ | 스펙에도 「로그 확률을 주지 않는 모델은 그 답의 확신」을 더하기 |
| B4-3 | design 「결과」가 낡음: 「2회차 뒤 고친 것은 아직 다시 재지 않았다」, 사례 17개, r1·r2 결과만 있음. 실제로는 3·4회차를 마쳤고 사례는 20개(tasks 15·17·18). 곁의 판정을 넣은 뒤의 5회차는 아직 안 함(tasks 19). 따라서 NL-S 합격 기준(잘못 바꿈 0)을 지금 코드가 지키는지 아직 증거가 없음 | design 「결과」 · tasks 19 | ⚠️ | 「결과」를 갱신하고, 5회차 결과로 NL-S 합격을 확인한 뒤 검수하기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 19:47 · 단계 all · 모델 opus · 202초 · docs=e7321c02da45bb44 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
