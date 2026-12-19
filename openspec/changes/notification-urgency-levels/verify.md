# 검증 — notification-urgency-levels (2026-12-19 20:13 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(strong-alarm, android-app) · design · tasks · verify(19:47)를 읽었습니다. 기존 스펙 strong-alarm · android-app · mobile-push와 바뀐 코드도 함께 봤습니다(`server/lib/{agent,alarms,noticeLevels}.js`, `Notices.kt`, `AwarenessService.kt`, 평가 결과 r1~r5). MODIFIED 델타는 원래 요구를 빠짐없이 옮겼고 모순이나 원칙 위반은 없습니다. 가장 중요한 지적은 두 가지입니다. 5회차 뒤 고친 것(「id 앞 8자리 이름」 · REASK)은 아직 실제 모델로 다시 재지 않았습니다(tasks 21). 그리고 design 「결과」 절과 머리말이 2회차 상태에 멈춰 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 등급 셋 · 「만든 쪽이 정한다」 · 「상황」 카드 예외(꼬리표만 · 다리로 넘기지 않음 · 「받음」은 휴대폰에서 끝남)를 다섯 요구가 같은 말로 정함 | strong-alarm 「알림마다 급함 등급이…」 · 「강력 알람은 받을 때까지…」 · android-app 「웹과 앱은 다리로…」 · 「상황 판단은…」 · 「단서만 Lite 에…」 | ✅ | — |
| A1-2 | 방해 금지 기본값(아주 긴급 「그래도 울리기」 · 상황 단서 「알림만」)이 두 스펙과 design 결정 4 · 5에서 같음 | android-app ADDED · strong-alarm 「강력 알람은…」 둘째 문단 · design 결정 5 | ✅ | — |
| A1-3 | proposal은 「웹 · 데스크톱은 표시만」이라고 하는데, 스펙은 웹 푸시도 바꿈(참고는 푸시 안 함 · 아주 긴급은 `requireInteraction`) | proposal What Changes · strong-alarm NL-U 웹 푸시 | ⚠️ | proposal에 「웹 푸시는 등급을 따른다」 한 줄 더하기 |
| A1-4 | 「확실하지 않아…」와 「찾지 못했어요」 가운데 무엇이 나오는지 본문만으로는 헷갈림. 코드는 「가리킨 예약 · 이 대화의 예약이 있었으면 확실하지 않아, 없었으면 찾지 못함」(`agent.js:1905-1908`) | strong-alarm 「세기는 모델이 사람 말에서 읽고…」 | ⚠️ | 본문에 이 갈림을 한 줄로 적기 |
| A2-1 | 요구마다 관찰 가능한 결과와 시나리오가 있음: 남의 루틴 404, 잘못된 값 · 프로세스 예약 400, 판정 없음 → 보통, 같은 알림 두 번, 옛 앱, 테이블 없음 | 두 델타의 시나리오 | ✅ | — |
| A2-2 | 「곁의 판정이 오류 · 시간 초과면 기존 루틴을 바꾸지 않는다」는 본문에만 있고 시나리오가 없음(F-NL-S-06은 「새 일」만 다룸). 시나리오 번호 F-NL-S-04가 비어 있음 | strong-alarm 「세기는…」 | ⚠️ | 「판정을 받지 못하면 그대로」 시나리오 더하기 · 번호 정리 |
| A3-1 | 보안 · 테넌트: 등급 행에 `tenant_id` · RLS 켬 · anon/authenticated 권한 없음. 바꾸기는 본인 루틴만(API 404 · 라우터는 그 사람의 목록 안에서만) | design 「배포」 · strong-alarm 「루틴마다 알림 세기가 있다」 | ✅ | — |
| A3-2 | 등급 행 정리: 알림 행이 지워져도 `pro_notice_levels` 행이 남음. 후속 `notice-levels-cleanup`으로 미룬다고 까닭과 함께 적음 | design Risks · tasks 9 | ⚠️ | 후속 change를 보드에 올리기 |
| A3-3 | 「그 밖의 만드는 쪽이 아주 긴급을 주는」 계약에 사람별 상한이 없음. 「만드는 쪽이 막는다」고 위임함 | strong-alarm 「알림마다…」 둘째 문단 · design 「여러 사용자…」 | ⚠️ | 그 계약 문장에 「쓰는 기능이 사람별 상한을 둔다」 적기 |
| A3-4 | 말로 바꾸는 턴의 시간 한도(곁의 판정 4초 · 다시 읽기 30초)가 스펙에 없음 | strong-alarm 「세기는…」 · `agent.js:1761` | ⚠️ | 「한도 안에 답이 없으면 바꾸지 않음」과 대략의 한도를 본문에 적기 |
| A3-5 | 새 환경 변수 없음(`ROUTER_RETRY_TOKENS` · `ROUTER_REASK_MS`는 코드 상수, 문턱은 스킬 `rules.json`) | `agent.js:1757-1762` · design 「배포」 | ✅ | — |
| A4-1 | MODIFIED 델타 6개가 원래 본문과 시나리오를 모두 옮김. 바뀐 것(스킬 주기 임무도 판정 · 「강력 알람」 스위치 → 「알림 등급」)은 design 결정 6에 까닭이 있음 | `openspec/specs/strong-alarm/spec.md` · `openspec/specs/android-app/spec.md:47,82,101` 대조 | ✅ | — |
| A4-2 | strong-alarm Purpose의 「새 테이블 · SQL 은 없다」와 mobile-push Purpose의 「행이 생성되면 … 푸시」가 이제 틀림. mobile-push의 요구 본문은 이것을 약속하지 않으며, 아카이브 때 고친다고 적음 | strong-alarm · mobile-push Purpose · tasks 9 | ⚠️ | 아카이브 PR에서 꼭 고치기 |
| A4-3 | android-app 「처음 화면 「서버 고르기」…」의 설정 절 목록에 새 「알림 등급」 절이 없음 | `openspec/specs/android-app/spec.md:173` · 델타 NL-E-01 | ⚠️ | 델타에 「처음 화면에는 없다」 한 줄 더하기 |
| A5-1 | 열린 다른 change 없음 | `openspec/changes/*` Glob — 이 change만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 아주 긴급은 기존 강력 알람을 다시 씀. 상황 단서의 울림도 기존 `AlarmService.raise`를 씀. 곁의 판정은 기존 `lib/decide.js choose`, 이 대화의 예약 찾기는 기존 `pickSchedule`을 씀 | `AwarenessService.kt:522-528` · `agent.js:1436` · design 결정 3 · 6 | ✅ | — |
| B1-2 | 본판 `notifications`에 등급 열이 없음을 확인하고 옆 테이블을 둠. 읽는 곳을 한 곳에 모아 나중에 옮길 수 있게 함 | design 결정 1 | ✅ | — |
| B1-3 | `scheduleByArg`의 id 찾기가 `run_schedule_now`의 id 찾기와 일부 겹침(이름은 「꼭 같음」으로 뜻이 달라 두 번째 구현까지는 아님) | `agent.js:1881-1891` | ⚠️ | id 앞자리 찾기를 한 함수로 모으기 |
| B1-4 | 보통 · 참고 알림 채널(`Notices.kt`)을 상황 단서 채널과 따로 둠. 사람이 채널마다 소리를 조절할 수 있게 한 것으로, 겹치는 구현은 아님 | `Notices.kt:95-113` · `AwarenessService.kt:75-80` | ✅ | — |
| B2-1 | 아주 긴급을 나타내는 곳이 둘(`alarm_strong` 종류와 등급 행). design은 「읽는 곳은 `withLevels` 한 곳」이라 하지만 웹 푸시는 따로 읽음(19:47 검증과 같은 지적) | design 결정 1 · `notify.js` 푸시 경로 | ⚠️ | design 문장을 「목록 · 푸시 두 곳」으로 고치거나 한 함수로 모으기 |
| B2-2 | 기존 계약을 지킴: 옛 앱에는 `level: strong`, `strong`도 `urgent`로 받음, `notifyNotice`가 없는 앱에는 넘기지 않음, `notifyNotice`에 아주 긴급을 주면 「bad」 | android-app 「웹과 앱은 다리로…」 · `noticeLevels.js:14` | ✅ | — |
| B3-1 | 이 change가 더한 코드에 사람 말의 뜻을 정규식 · 낱말로 읽는 곳이 없음. `alarms.js` · `noticeLevels.js`의 `includes`는 등급 값 확인, `agent.js:1888`의 정규식은 라우터 인자 꼴(「id 이름」) 나누기, `urgency == "high"`는 모델이 낸 값 비교로 모두 구조임 | Grep `server/lib/{alarms,noticeLevels}.js` · `agent.js:1888` · `AwarenessService.kt:428` | ✅ | — |
| B3-2 | `namedTask`는 사람 말에 그 사람의 루틴 이름이 들어 있는지를 보고(`pickSchedule`) 기존 정규식 지름길을 건너뛰게 함. 식별자 찾기이고 결과도 「모델 라우터로 보냄」뿐이라 위반은 아님. design에 까닭이 있음 | `agent.js:1272-1274,1361,1388` · design 결정 6 | ⚠️ | 바로 옆의 기존 정규식 지름길(`DOC_REQUEST` 등)은 이 change 범위 밖이지만 원칙에 어긋나므로 후속 후보로 적기 |
| B3-3 | design 형식: classDiagram · sequenceDiagram 둘 · 배포 그림(「새 서비스 · 파드 · 환경 변수 없음」) · 여러 사용자 · 여러 대 절이 다 있음 | design 「그림」 · 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B3-4 | 「흐름 — 말로 정한 등급」 그림에 3~5회차에서 더한 안전한 길이 없음: 꼭 같은 예약 확인, 곁의 판정 `confirmChange`, 예약 도구만 두고 다시 읽기, 「확실하지 않아」. config rules.design은 「실패 · 다른 길」도 그리라고 함 | design 그림 · `openspec/config.yaml:59` | ⚠️ | `settleAlarmTool → confirmChange → reask → unsure` 갈래를 alt로 더하기 |
| B3-5 | proposal에 내부 이름이 섞임(`set_schedule_alarm` · `notifyNotice` · `raiseAlarm` · `pro_notice_levels` · `server/eval/alarmSpoken`) | proposal 「구현에서 정한 것」 · 「피드백 재작업」 · `openspec/config.yaml:40` | ⚠️ | 화면 · API · 「알림 등급 바꾸기 도구」 수준으로 줄이기 |
| B3-6 | 여러 대: 등급은 DB에 두고 tenant로 나눔. 「테이블 없음」 기억은 파드마다 두지만 5분마다 다시 찾음. 휴대폰의 선택과 알린 id는 그 휴대폰에만 있음 | design 결정 1 · 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B4-1 | 요구와 설계가 맞음: 등급 저장 · 목록 `level` · 웹 푸시 · 루틴 세기 셋 · 말로 정한 등급 · 다리 · 휴대폰 선택이 결정 1~6에 다 있음 | design Decisions · 두 델타 | ✅ | — |
| B4-2 | 스펙은 곁의 판정을 「첫 토큰 확률」이라고만 함. 코드와 design은 로그 확률이 없는 모델이면 JSON 답의 확신으로 대신함 | strong-alarm 「세기는…」 · design 결정 6 4회차 | ⚠️ | 스펙에도 대신 읽는 길을 한 줄 더하기 |
| B4-3 | design이 낡음: 「결과」는 「2회차 뒤 고친 것은 아직 다시 재지 않았다」 · 사례 17개 · r1/r2만 적음(실제로는 r3~r5 결과와 사례 20개가 있음). 머리말은 「구현 · 시험 끝」인데 tasks 21(6회차)이 열려 있음. r5에서 「노트 정리 … 다시 보통으로」 3/3이 실패했고 그 뒤 고친 것은 실제 모델로 다시 재지 않아, NL-S 합격 기준(바꾸기 사례에서 말한 세기 그대로)을 지금 코드가 지키는지 증거가 없음 | design 머리말 · 「결과」 · tasks 19 · 21 · `alarm-spoken-eval-r5.json`(54/60, wrongChanges 0) | ⚠️ | 「결과」와 머리말을 고치고, 6회차로 NL-S 합격을 확인한 뒤 검수하기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 20:13 · 단계 all · 모델 opus · 132초 · docs=c98c0898dd372202 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
