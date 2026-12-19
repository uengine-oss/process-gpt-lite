# 검증 — notification-urgency-levels (2026-12-19 19:21 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(`strong-alarm`, `android-app`) · design · tasks를 기존 스펙과 대조했습니다. 변경된 코드(`server/lib/agent.js` 라우터 · `server/sql/093_notice_levels.sql` · 안드로이드 `Notices.kt`)도 함께 봤습니다. 모순 · 원칙 위반 · 꼭 필요한데 빠진 것은 찾지 못했습니다.

가장 중요한 지적은 두 가지입니다.
- design 「결과」 절이 3회차 평가 이전 상태로 남아 있습니다.
- 스펙 NL-S의 합격 기준(main이 맞힌 사례를 틀리는 일 0)이 지금 코드(`settleAlarmTool` 이후)로는 아직 재지 않았습니다(tasks 17 미완).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 등급 정의와 앱 동작이 서로 맞음 | strong-alarm 델타 「알림마다 급함 등급…」 ↔ 「강력 알람은 받을 때까지 울리고…」 ↔ android-app 델타 「안드로이드 앱은 급함 등급대로…」: 방해 금지 기본은 울림, 「상황」 카드는 어느 다리로도 넘기지 않음, `notifyNotice`에 아주 긴급을 주면 「bad」 — 세 곳이 같은 말을 함 | ✅ | — |
| A1-2 | proposal ↔ 델타 | proposal 「구현에서 정한 것」 · 「피드백 재작업」이 델타의 「말로 정한 등급이 이긴다」 · `set_schedule_alarm` · 상황 단서 기본 「알림만」과 같음. 모아 보기는 두 곳 모두 후속 | ✅ | — |
| A1-3 | 아카이브 전까지 기존 Purpose와 어긋남 | `strong-alarm` Purpose 「새 테이블 · SQL 은 없다」와 SQL 093이 어긋남. tasks 9 · design Risks에 「아카이브할 때 고친다」고 적혀 있음 | ⚠️ | 아카이브 PR에서 꼭 반영 |
| A2-1 | 흐름 — 권한 없음 · 잘못된 값 · 프로세스 예약 | 「루틴마다 알림 세기가 있다」: 남의 루틴 404 · 다른 값 400 · 프로세스 예약 400. 「세기는 모델이…」: 루틴을 찾지 못한 경우 · 새 일을 등급 바꾸기로 잘못 읽은 경우(F-NL-S-05) 시나리오 있음 | ✅ | — |
| A2-2 | 같은 일을 두 번 | 같은 알림은 한 번만 넘김(알린 id 기억), 「상황」 카드는 다리로 다시 넘기지 않음, 같은 단서 카드는 하나 | ✅ | — |
| A2-3 | 실패 · 빈 상태 | 등급 테이블이 없으면 모두 보통으로 읽고 5분마다 다시 찾음. 판정 실패 시 보통 · 말 없음. 옛 앱(`notifyNotice` 없음)은 예전과 같음 | ✅ | — |
| A2-4 | 시나리오 번호가 빠짐 | 「바꿀 루틴을 찾지 못했다」에 F-NL-S-04 번호가 없음(design 「결과」는 F-NL-S-01~04를 듦) | ⚠️ | 시나리오 제목에 F-NL-S-04 붙이기 |
| A2-5 | 말로 정한 등급의 실제 모델 합격 기준 | 「세기는 모델이…」 시나리오 NL-S: 「main이 맞힌 사례를 틀리는 일 0」. 3회차는 47/51(main 33/39)인데 사례별 회귀 여부를 확인하지 못함. `settleAlarmTool` 이후 4회차(tasks 17)는 아직 안 함 | ⚠️ | 4회차 결과로 회귀 0을 확인한 뒤 병합 |
| A3-1 | 권한 · 보안 | SQL 093: RLS 켬, anon/authenticated 권한 회수, 회사(tenant_id) 칸 있음. 서버가 소유를 확인함(`changeAlarm` · `listSchedules(userId)`) | ✅ | — |
| A3-2 | 여러 사용자 · 여러 대 | 등급은 DB에 있고 회사별로 나뉨. 사람별 선택은 휴대폰에 있음. 아주 긴급이 몰리는 것은 기존 `server.maxPerHour`로 막음(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| A3-3 | 저장 공간 · 정리 | 알림 행이 지워져도 `pro_notice_levels` 행이 남음 → 후속 `notice-levels-cleanup`(위임 판단, design Risks) | ⚠️ | 후속 change로 등록 |
| A3-4 | 운영 설정 · 문서 | 새 환경 변수 없음(`ROUTER_RETRY_TOKENS`는 `server/lib/agent.js:1743`의 상수). SQL 093과 검증 SQL은 deploy.json에 있음 | ✅ | — |
| A3-5 | 다국어 | 칩 · 오류 문구를 한국어 · 영어로 냄(`L(...)`, `agent.js:1570,1573`). 평가 사례도 한국어 · 영어 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는지 | strong-alarm 수정 3개 · android-app 수정 3개 모두 기존 시나리오를 그대로 두고 덧붙임. 바뀐 점(「강력 알람」 스위치 → 「알림 등급」, `strong`도 `urgent`로 받음, 스킬 주기 임무도 판정함)은 본문에 근거와 함께 적혀 있음 | ✅ | — |
| A4-2 | mobile-push와의 관계 | `mobile-push` 「AI가 사람의 답을…」(`ai_ask`는 늘 푸시) — 이 change는 `ai_ask`에 등급을 주지 않으므로 부딪치지 않음. Purpose 「행이 생기면 푸시」는 아카이브 때 고침(tasks 9) | ⚠️ | 아카이브 때 Purpose에 「참고는 푸시하지 않음」 반영 |
| A5-1 | 열린 다른 change | `openspec/changes/*`에 이 change뿐(archive 제외). design Risks에 열린 PR(#299 · #307 등)과 병합 충돌 · SQL 번호를 피한 것을 적음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 강력 알람 재사용 | 아주 긴급 = 기존 `raiseAlarm` · `AlarmService` 그대로(결정 3). 등급 판정은 기존 스킬 `alarm-level`에 보기만 더함(`skills/alarm-level/prompts/option-info.md`) | ✅ | — |
| B1-2 | 루틴 찾기 재사용 | `set_schedule_alarm` 대비책이 기존 `pickSchedule` · `recentScheduleIds`(`server/lib/scheduleIntent.js:29`)를 씀. 라우터 다시 읽기도 기존 `routeTurn`에 `only`만 더함 | ✅ | — |
| B1-3 | 새 테이블 `pro_notice_levels` | 본판 `notifications`에 등급 칸이 없고, 그 테이블은 process-gpt 저장소 소유(결정 1 「고르지 않은 안」). 읽는 곳을 `levelsOf` · `withLevels` 한 곳으로 모아 나중에 옮기기 쉬움 | ✅ | — |
| B1-4 | 안드로이드 알림 | `Notices.kt` `NoticeNotifier`는 새 채널(소리 있음 · 조용함)을 씀. `AlarmService` · `AwarenessService`의 알림과 하는 일이 다름 | ✅ | — |
| B2-1 | 아주 긴급을 두 곳에서 나타냄 | `alarm_strong` 종류와 `level='urgent'`가 함께 씀. 읽는 곳은 `withLevels` 하나, 통합은 후속(결정 1) | ⚠️ | 위임 판단으로 적혀 있음 — 후속 유지 |
| B2-2 | 기존 다리 계약 | `raiseAlarm`에 넘기는 `level`은 옛 앱이 아는 `strong`. `notifyNotice`가 없는 옛 앱은 예전과 같음(android-app 「웹과 앱은 다리로…」) | ✅ | — |
| B3-1 | 뜻을 코드로 읽지 않음 | 세기는 라우터 모델(`schedule_task.alarm` · `set_schedule_alarm`)과 판정 모델(스킬)이 정함. `scheduleByArg`(`agent.js:1854`)는 id · 이름이 꼭 같은지만 비교하는 구조 비교 | ✅ | — |
| B3-2 | 말 안의 루틴 이름 찾기 | 지름길을 건너뛸 때 `namedTask`(`agent.js:1272`)가 `pickSchedule`의 `includes`로 사람 말 안에서 루틴 이름을 찾음. 뜻이 아니라 사람이 지은 이름을 찾는 일이고 기존 함수를 다시 씀 | ⚠️ | 「이름 찾기 — 뜻 읽기 아님」을 위임 판단으로 design에 분명히 적기 |
| B3-3 | design 형식 | 머리말 · Context · Goals · 결정마다 「선택하지 않은 안」 · classDiagram · sequenceDiagram 2개 · 배포 그림 · 여러 사용자 절 · Risks · 결과가 다 있음. 결정 순서가 1·2·3·4·6·5임 | ⚠️ | 결정 번호를 순서대로 놓기 |
| B3-4 | 서버가 권한을 확인 | 화면의 「알림 등급」과 별개로 `POST /api/schedules/:id/alarm`와 `changeAlarm`이 소유를 확인함 | ✅ | — |
| B4-1 | 요구 ↔ 설계 대응 | 델타의 요구 7개가 결정 1~6과 그림의 모듈(`noticeLevels` · `alarms` · `Router` · `NoticePolicy`)에 모두 대응함 | ✅ | — |
| B4-2 | design 안에서 말이 어긋남 | 결정 6 첫 묶음은 「루틴 찾는 법은 `run_schedule_now`와 같되(이름 · …)」라고 하고, 3회차 묶음과 코드(`agent.js:1566`)는 「말 안의 이름으로 고르지 않음 — 뺐다」라고 함 | ⚠️ | 첫 묶음을 지금 동작(라우터 인자가 꼭 같을 때만 · 아니면 이 대화의 루틴)으로 고치기 |
| B4-3 | 「결과」 절이 오래됨 | design 「결과」에 r1 · r2만 있고 「2회차 뒤 고친 것은 아직 다시 재지 않았다」로 남음. 그런데 tasks 15는 완료이고 r3 파일 · 결정 6의 3회차(47/51) 서술이 있음 | ⚠️ | 「결과」에 r3와 4회차 대기를 반영 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 19:21 · 단계 all · 모델 opus · 111초 · docs=fd68d77b718a327f · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
