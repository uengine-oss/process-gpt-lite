# 검증 — notification-urgency-levels (2026-12-19 20:33 · 단계 A+B)

## 요약
proposal · 델타 두 개(strong-alarm 추가 1 · 수정 3, android-app 추가 1 · 수정 3) · design · tasks를 읽었습니다. 기존 스펙 `strong-alarm` · `android-app` · `mobile-push` · `scheduled-task-run-and-telegram`과 맞대어 보았고, 코드(`server/lib/noticeLevels.js` · `alarms.js` · `agent.js` · `notify.js` · `scheduleIntent.js`, `src/androidAlarm.js`, `android/…/Notices.kt`, `server/sql/093_notice_levels.sql`)도 확인했습니다.

- MODIFIED 델타는 원래 요구와 시나리오를 빠짐없이 옮겼습니다.
- 뜻을 정규식 · 낱말로 읽는 새 코드는 없습니다.
- 권한은 서버가 확인합니다(`user_id`, tenant).
- ❌는 없습니다. 주의할 점은 다음과 같습니다.
  - design 안에 서로 맞지 않는 옛 문장이 남아 있습니다(「2회차 뒤 아직 재지 않았다」, 「run_schedule_now 와 같되」).
  - 결정 6의 sequenceDiagram에 「곁의 판정 · 다시 읽기」 길이 빠져 있습니다.
  - 프로세스 예약을 새로 만들며 말한 등급은 아무 말 없이 버려집니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 함 | proposal 「구현에서 정한 것」 · 「피드백 재작업」 ↔ strong-alarm 「알림마다 급함 등급이 있고…」 · 「세기는 모델이…」, android-app 「안드로이드 앱은 급함 등급대로…」. 기본값(아주 긴급 = 방해 금지도 울림, 상황 단서 = 알림만, 보통 = 소리, 참고 = 목록만)이 세 곳에서 같음 | ✅ | — |
| A1-2 | 「상황」 카드를 다루는 규칙이 하나로 맞음 | strong-alarm 「강력 알람은 받을 때까지…」 둘째 문단 · android-app 「웹과 앱은 다리로…」 · 「단서만 Lite 에…」가 모두 「어느 다리로도 넘기지 않음 · 받음 없음 · 꼬리표만」 | ✅ | — |
| A1-3 | 칩 문구에 두 이름이 섞임 | strong-alarm 「세기는 모델이…」: 새로 만들 때는 「강력 알람 · 받을 때까지 울려요」, 바꿀 때는 「아주 긴급으로 바꿨어요」. 루틴 화면은 「아주 긴급」 | ⚠️ | 옛 칩과 맞추려고 둔 것이면 그 까닭을 design 「위임 판단」에 한 줄 적기 |
| A2-1 | 실패 · 빈 상태 · 권한 · 두 번 | 테이블 없음 → 보통(NL-U), 판정 없음 → 보통, 남의 루틴 → 404, 다른 값 → 400, 프로세스 예약 → 400, 같은 알림 → 한 번(「같은 알림은 한 번만 울린다」 · `seen`), 바꿀 루틴을 찾지 못함 · 확실하지 않음 시나리오가 모두 있음 | ✅ | — |
| A2-2 | 프로세스 예약을 **새로 만들며** 등급을 말함 | 「세기는 모델이…」는 이미 있는 프로세스 예약만 「알림 등급이 따로 없어요」라고 말함. `agent.js:1548` `if (!proc)`이면 새 프로세스 예약에 말한 `alarm`은 아무 말 없이 버려짐 | ⚠️ | 「말한 등급이 이긴다」와 어긋나 보임. 같은 안내를 하든지, 「말하지 않음」으로 정했다고 시나리오로 적기 |
| A2-3 | 휴대폰 알림 권한(Android 13+)을 거절했을 때 보통 · 참고 | android-app 「안드로이드 앱은 급함 등급대로…」에 `notifyNotice`가 그때 무엇을 돌려주는지 없음 | ⚠️ | 돌려주는 값(`none` 등)과 화면 안내 여부를 한 줄 적기 |
| A3-1 | 저장 공간 · 정리 | `pro_notice_levels` 행은 알림 행이 지워져도 남음. design Risks와 tasks 9에 후속 `notice-levels-cleanup`으로 까닭과 함께 적힘 | ⚠️ | 위임 판단으로 받아들임. 후속 보드에 등록 |
| A3-2 | 응답 시간 | 말로 등급을 바꿀 때 최악 약 60초(첫 라우팅 26 + 판정 4 + 다시 읽기 30, design 「결과」). 스펙에는 시간 한도와 그동안 보이는 화면이 없음 | ⚠️ | 스펙에 「시간이 넘으면 바꾸지 않음」과 기다리는 동안의 표시를 적기 |
| A3-3 | 여러 대 · 운영 설정 · 다국어 · 개인정보 | 등급은 DB(tenant별), 사람별 선택은 휴대폰에. 새 환경 변수 없음(`ROUTER_RETRY_TOKENS` · `REASK`는 코드 상수). SQL 093은 RLS를 켜고 anon · authenticated 권한을 거둠. 안드로이드 `values` · `values-ko` 문자열 있음 | ✅ | — |
| A4-1 | MODIFIED 델타가 원문을 빠짐없이 옮김 | strong-alarm 3개, android-app 3개 모두 원래 본문과 시나리오를 그대로 두고 덧붙임(`openspec/specs/strong-alarm/spec.md:14-65`, `android-app/spec.md:47-122`과 대조) | ✅ | — |
| A4-2 | 다른 스펙의 머리말과 어긋남 | `strong-alarm` Purpose 「새 테이블 · SQL 은 없다」, `mobile-push` Purpose 「행이 생기면 … 푸시」 ↔ 참고는 푸시하지 않음. 요구 본문과는 부딪치지 않고, tasks 9 「아카이브할 때 고치기」에 적힘 | ⚠️ | 아카이브 PR에서 꼭 고치기. 웹 푸시 규칙의 주인이 `mobile-push`라면 그 스펙에도 한 줄 MODIFIED 두기 |
| A4-3 | 대상 예약을 고르는 다른 스펙과 맞음 | `scheduled-task-run-and-telegram` 「이미 있는 예약 작업을 지금 한 번 실행한다」 · 「…텔레그램으로도 보낸다」(어느 작업인지 모르면 묻기, 다른 작업에 임의로 켜지 않기)와 같은 방향 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에 이 change뿐. design의 열린 PR 목록은 병합 순서 문제일 뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 씀 | 아주 긴급 = 기존 강력 알람(`raiseAlarm` · `alarm_strong`). 곁의 판정 = `lib/decide.js choose`. 기준 = `skillPack('alarm-level')`. 이 대화의 예약 = `scheduleIntent.js pickSchedule`. 웹 푸시 = `notify.js` 피드(`pushable`). 본판 `notifications`에 등급 열이 없음을 확인한 뒤 새 테이블을 둠(design 결정 1) | ✅ | — |
| B1-2 | 예약 id 찾기가 두 곳 | `agent.js:1881 scheduleByArg`(이름 · id가 꼭 같을 때만)와 `agent.js:1562 run_schedule_now`의 id 앞자리 찾기가 겹침. 엄격함이 일부러 다름 | ⚠️ | `run_schedule_now`도 `scheduleByArg`를 먼저 쓰게 모으는 것을 후속으로 검토 |
| B2-1 | 아주 긴급을 나타내는 곳이 둘 | 종류 `alarm_strong`과 `pro_notice_levels.level='urgent'`. 읽는 곳은 `noticeLevels.withLevels` 한 곳이고, design 결정 1에 까닭과 후속이 적힘 | ⚠️ | 위임 판단으로 받아들임 |
| B2-2 | 기존 계약 유지 | `POST /api/schedules/:id/alarm`은 예전 `'strong'`도 받음. `raiseAlarm`의 `level`은 `strong`, 앱은 `urgent`도 받음. 옛 앱은 `notifyNotice`가 없으면 넘기지 않음. SQL 093이 없어도 실패하지 않음(`noticeLevels.js:23-35`) | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽지 않음 | 등급은 라우터 모델의 인자, 판정 모델, 휴대폰 모델의 급함에서 옴. `scheduleByArg`의 정규식은 라우터가 쓴 인자 꼴(「id 앞 8자리 이름」)만 나눔. `namedTask`(`agent.js:1272`)는 루틴 이름이 말에 들어 있는지(이름 찾기)로 지름길만 막고 판단은 라우터에 넘김. `craft-apps` 「앱 이름」과 같은 선례. 「상황」 카드는 종류(`type==='awareness'`)로 가림 | ✅ | — |
| B3-2 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · 결정마다 「고르지 않은 안」 · classDiagram · sequenceDiagram 두 개 · 배포 flowchart(APK · SQL) · 「여러 사용자 · 여러 대일 때」 · Risks · 결과가 모두 있음. 그림에 그린 이름이 코드에 있음(`Notices.kt decideClue/decideNotice/NoticeStore/NoticeNotifier`, `AwarenessService.raiseUrgent`, `androidAlarm.js fromPhone…`) | ✅ | — |
| B3-3 | 실패 · 다른 길 그림이 빠짐 | 결정 6의 sequenceDiagram에 `settleAlarmTool` → `confirmChange`(changeMin) → `reask`(schedule_task만) → 「확실하지 않아…」 길이 없음. 이 change에서 가장 중요한 안전 장치임 | ⚠️ | 결정 6 그림에 `alt` 둘 더하기: 판정이 「새 일」이거나 판정 없음일 때 다시 읽기, 그리고 이 대화의 예약일 때 |
| B3-4 | 여러 대 · 상태 | 테이블 없음 기억(`missingAt`)은 파드마다 따로 있지만 5분마다 다시 찾으므로 결과는 같음. 알린 id는 휴대폰에(300개). 상한은 만든 쪽의 상한(`server.maxPerHour`)을 그대로 씀 | ✅ | — |
| B4-1 | design 안의 옛 문장 | 결정 6: 「루틴을 찾는 법은 `run_schedule_now` 와 같되」 ↔ 3회차 뒤 「꼭 같을 때만 · 말 안의 이름으로 고르지 않음」. 「결과」: 「2회차 뒤 고친 것은 아직 실제 모델로 다시 재지 않았다」 ↔ 6회차 통과 표. 결정 번호도 1 · 2 · 3 · 4 · 6 · 5 차례임 | ⚠️ | 옛 문장을 지우거나 「(3회차에 바뀜)」 · 「(6회차에 잼)」으로 고치기. 결정 순서 바로잡기 |
| B4-2 | 요구와 설계가 맞음 | 스펙의 모든 요구(등급 저장 · 목록 `level` · 웹 푸시 · 다리 · 휴대폰 설정 · 말로 정한 등급 · 곁의 판정 · 프로세스 예약 400)가 design 결정 1~6과 tasks 1~21에 이어짐. 설계가 요구에 없는 일을 하지 않음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 20:33 · 단계 all · 모델 opus · 179초 · docs=15125213b8e9137d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
