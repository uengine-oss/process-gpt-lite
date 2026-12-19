# 검증 — notification-urgency-levels (2026-12-19 18:49 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(strong-alarm · android-app), design, tasks를 읽었습니다. 관련 기존 스펙 strong-alarm · android-app · mobile-push · turn-plan · guardrails도 함께 봤습니다. 서버(`noticeLevels.js` · `notify.js` · `alarms.js` · `agent.js` · `missions.js`), 웹(`androidAlarm.js`), 앱(`Notices.kt` · `MainActivity` · `AwarenessService`), SQL 093도 직접 확인했습니다. MODIFIED 델타는 원래 요구와 시나리오를 빠짐없이 옮겼습니다. 권한(자기 루틴 · 프로세스 예약 400) · 테넌트 분리 · 「뜻은 모델이」 원칙도 코드에서 지켜집니다. 가장 큰 지적은 네 가지입니다. ① guardrails 스펙의 「서비스 이름이 든 말은 곧바로 에이전트로」 지름길에 예외가 생겼는데, 그 스펙은 고치지 않았습니다. ② 「기록만」 시나리오가 새 MUST NOT 규칙과 다른 길(판정 모델)을 적고 있습니다. ③ 실제 모델 평가의 합격 기준(NL-S)을 아직 다시 재지 않았습니다. ④ 앱의 보통 알림이 대화방 메시지를 방마다 묶지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 일치 | proposal 「Capabilities」(strong-alarm 추가 1 · 수정 3, android-app 추가 1 · 수정 3)가 델타와 같음. 「일정」 등급은 「구현에서 정한 것」에서 보통으로 정함 | ✅ | — |
| A1-2 | 「기록만」 시나리오와 새 규칙 | strong-alarm 「세기는 모델이 사람 말에서 읽고…」 — 「사람이 말로 정한 등급이 이긴다 … 판정 모델에 묻지 않으며(MUST NOT)」. 그런데 시나리오 「「알림 없이 기록만」」은 사람이 분명히 말했는데도 「판정 모델이 참고를 0.7 이상으로 고른다」고 적음(「강력한 알람으로」 시나리오도 길이 적혀 있지 않음) | ⚠️ | 두 시나리오의 WHEN에 「라우터가 등급 인자를 넘기지 않은 때(두 번째 길)」를 적거나, 기대 결과를 「판정 없이 인자로」로 고치기 |
| A1-3 | 아주 긴급 카드의 「받음」 · 「상황」 카드 예외 | strong-alarm 추가 요구 · 「강력 알람은 받을 때까지 울리고…」 둘째 문단 · NL-F-01a가 같은 말을 함 | ✅ | — |
| A1-4 | 방해 금지 중 「알림만」 = 「소리 나는 알림」 | android-app 추가 요구. `Notices.kt`의 채널은 IMPORTANCE_HIGH이고 방해 금지를 뚫는 설정이 없음. 방해 금지 중에는 소리가 나지 않을 수 있음 | ⚠️ 확인 못 함 | 에뮬레이터에서 방해 금지를 켜고 확인한 뒤 문구를 「알림 하나」로 바꿀지 정하기 |
| A2-1 | 실패 · 빈 상태 · 권한 · 찾지 못함 | 테이블 없음 → 보통(NL-U), 판정 실패 → 보통, 남의 루틴 404, 프로세스 예약 400, 「어느 예약 작업인지 찾지 못했어요」 시나리오가 모두 있음 | ✅ | — |
| A2-2 | 두 번 · 동시에 | 같은 알림은 한 번만(`raiseAlarm` answered, `notifyNotice` seen · 300개 기억), 같은 단서는 카드 하나 | ✅ | — |
| A2-3 | 방해 금지 「알림만」으로 바뀐 아주 긴급의 그 뒤 | android-app 「웹과 앱은 다리로…」 「notified」 — 방해 금지가 끝난 뒤 다시 울리는지, 「받음」이 서버로 가는지 적혀 있지 않음(코드는 `first(id)`로 다시 울리지 않음) | ⚠️ | 「방해 금지가 끝나도 다시 울리지 않음 · Home 카드의 「받음」으로 치움」을 한 줄로 적기 |
| A2-4 | 다른 기기에서 처리한 보통 알림이 휴대폰 알림 창에 남음 | android-app 추가 요구 「범위 밖 — … 후속」 | ⚠️ | 이유가 적혀 있으므로 그대로 둠 |
| A3-1 | 권한 · 보안 | SQL 093: RLS를 켜고 anon · authenticated 권한을 거둠. `setAlarm`은 `user_id` · `process_id is null`로 확인하고, API는 `ownSchedule`로 서버가 확인함 | ✅ | — |
| A3-2 | 여러 회사 · 여러 대 | `pro_notice_levels.tenant_id`, `levelsOf`가 tenant로 거름. 상태는 DB에 있고, 프로세스 메모리 `missingAt`은 테이블이 있는지 기억해 두는 값일 뿐임 | ✅ | — |
| A3-3 | 저장 공간 · 정리 | 알림 행이 지워져도 등급 행은 남음 — design Risks 「후속 change 후보 `notice-levels-cleanup`」 | ⚠️ | 후속 change를 보드에 올리기 |
| A3-4 | 운영 설정 · 문서 | 새 환경 변수 없음(`ROUTER_RETRY_TOKENS`는 코드 상수). deploy.json에 SQL 093과 검증 SQL이 있음 | ✅ | — |
| A3-5 | 다국어 | 칩 · 안내를 `L()`로 한국어 · 영어 둘 다 씀(`alarms.js` chipFor · changeAlarm, `agent.js` 찾지 못함) | ✅ | — |
| A3-6 | 공개 저장소 | proposal에 요청 녹화의 Google Drive 링크가 있음. record.md에 「Qwen3-TTS(안치윤 복제)」라는 사람 이름이 있음. 실제 인물 · 녹화 내용인지 확인 못 함 | ⚠️ 확인 못 함 | 링크를 공개해도 되는지, 이름이 실명인지 확인하고, 실명이면 빼기 |
| A4-1 | MODIFIED가 원래 요구를 옮겼는지 | strong-alarm 수정 3개 · android-app 수정 3개를 `openspec/specs/*/spec.md`와 대조함. 원래 문장 · 시나리오가 모두 남아 있고, 바뀐 것(스위치 → 「알림 등급」, 스킬 주기 임무도 판정, 등급 셋)은 뜻이 있는 변경임 | ✅ | — |
| A4-2 | guardrails 지름길과 겹침 | guardrails 「관리자는 채팅으로도 가드레일을 바꾼다」 셋째 문단: 「연결된 서비스 이름이 들어간 메시지는 곧바로 에이전트로 간다」. 이 change(strong-alarm 수정 「세기는 모델이…」 · `agent.js` `namedTask`)는 사람의 루틴 이름이 든 말이면 그 지름길을 건너뜀. 같은 지름길을 두 스펙이 다르게 정함 | ⚠️ | guardrails 또는 turn-plan의 지름길 문장에 「그 사람의 예약 작업 이름이 든 말은 라우터로(스펙 strong-alarm)」를 더하는 MODIFIED를 넣기 |
| A4-3 | 라우터 두 번째 물음의 상한 · 잘린 답 | turn-plan 「처리 방법 판단이 실패하거나 늦어도 요청은 에이전트가 맡는다」 — 잘린 답을 「라우터 실패」로 둬도 결과(에이전트 · 바로 답)는 그 요구와 같음 | ✅ | — |
| A4-4 | mobile-push · strong-alarm Purpose 문장 | mobile-push Purpose 「행이 생기면 … 푸시를 보낸다」(참고는 이제 빠짐), strong-alarm Purpose 「새 테이블 · SQL 은 없다」 — tasks 9에 「아카이브할 때 고치기」로 적혀 있음 | ⚠️ | 아카이브 PR에서 꼭 고치기 |
| A4-5 | 앱 보통 알림과 mobile-push 「대화방 메시지는 방마다 알림 하나로 묶는다」 | `androidAlarm.js` notifyPending은 `chat` 행도 보통으로 하나씩 넘기고, `Notices.kt` post는 알림 id마다 따로 띄움. 앱에서는 대화방 메시지가 메시지마다 하나씩 뜸(웹 푸시 요구와 다르게 동작함) | ⚠️ | android-app 추가 요구에 「대화방 알림은 방마다 하나(같은 태그)」를 적거나, 지금은 범위 밖이라고 밝히기 |
| A5 | 열린 다른 change | `openspec/changes/*` 중 archive를 빼면 이 change 하나뿐(Glob) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 씀 | 아주 긴급 = `AlarmService.raise`, `Alarm.parse`. 루틴 찾기 = 기존 `scheduleIntent.js` pickSchedule. 판정 = `judge.js` · `skillPack`. 알림 쓰기 = 기존 `notifyUser`. 세기 저장 = 기존 `pro_schedules.state.alarm` | ✅ | — |
| B1-2 | 새 테이블 `pro_notice_levels` | process-gpt `notifications`에 등급 열이 없어 옆에 둠. 고르지 않은 안(열 더하기 · type 섞기 · url)과 나중에 옮길 길(`levelsOf` 한 곳)이 design 결정 1에 있음. 본판에서 직접 확인하지는 못함 | ✅ | — |
| B1-3 | 앱 알림 놓는 곳이 둘 | `Notices.kt` NoticeNotifier와 `AwarenessService` notifyClue가 따로 Builder · 채널을 둠. 뜻(일반 알림 · 상황 단서)이 달라 두 번째 구현으로 보지는 않음 | ✅ | — |
| B2-1 | 아주 긴급을 나타내는 곳이 둘 | `alarm_strong` 종류와 `level='urgent'` 행. design 결정 1에 까닭과 후속(본판 열로 모으기)이 적혀 있음. 그런데 「읽는 곳은 `withLevels` 한 곳」이라는 말과 달리, `notify.js` pushable · pushPayloads도 따로 등급을 읽음 | ⚠️ | design 문장을 「목록은 `withLevels`, 푸시는 `pushable`」로 바로잡거나, 한 함수로 모으기 |
| B2-2 | 「상황」 카드를 두 번 알리지 않음 | `androidAlarm.js` fromPhone(종류 `awareness` — 구조로 가림)이 raisePending · notifyPending 둘 다에서 빠짐. 앱 `decideNotice`는 urgent를 「bad」로 돌려줌 | ✅ | — |
| B2-3 | 등급 행을 먼저 쓰고, 실패하면 지움 | `notify.js` notifyUser: keepLevel → insert → 실패하거나 건너뛰면 dropLevel. 피드가 등급 없이 읽는 틈이 없음 | ✅ | — |
| B3-1 | 뜻을 코드로 읽지 않음 | 세기는 라우터 인자(`saidLevel` = 값 대조) 또는 판정 모델 · 스킬 `alarm-level`(judge.md에 「말한 등급이 이긴다」)이 정함. 서버는 알림 제목 · 본문을 읽지 않음. `pickSchedule`의 `includes`는 사람이 붙인 예약 이름(식별자)을 찾을 뿐이고, 결과는 지름길을 건너뛰어 모델(라우터)에게 보내는 쪽이라 원칙에 맞음 | ✅ | — |
| B3-2 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · 결정마다 「선택하지 않은 안」 · classDiagram · sequenceDiagram 둘 · 배포 flowchart · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음. 다만 결정 번호가 1·2·3·4·6·5 순서임 | ⚠️ | 결정 5와 6의 순서를 바로잡기(사소함) |
| B3-3 | 여러 사용자 · 여러 대 · 상한 | 등급 상태는 DB, 사람별 선택 · 알린 id 기억은 휴대폰에 있음. 아주 긴급이 몰리는 것은 만드는 쪽(루틴 = 사람의 선택, 단서 = `server.maxPerHour`)이 막음. 피드 한 번에 사람마다 질의 하나(30개 이하)가 더해짐 | ✅ | — |
| B3-4 | 권한을 서버가 확인 | 예약 화면에서 「알림 등급」을 감추는 것과 별도로 API가 프로세스 예약을 400으로 막음(`setAlarm` · `index.js` 1308) | ✅ | — |
| B4-1 | 요구 ↔ 설계 ↔ 코드 | 「하나뿐인 루틴」으로 고르지 않음(`only:false`), 프로세스 예약 안내, 스킬 주기 임무의 등급(`missions.js` 425–430), 웹 푸시 `requireInteraction`(`notify.js` 346), 참고는 푸시하지 않음(pushable)이 모두 요구와 맞음 | ✅ | — |
| B4-2 | 실제 모델 평가의 합격 기준 | 스펙 시나리오 「NL-S 실제 라우터 모델이 말의 세기를 읽는다」 — 「main이 맞힌 사례를 틀리는 일 0」. design 「결과」: 2회차 뒤 고친 것은 「아직 실제 모델로 다시 재지 않았다」. tasks 15는 아직 체크되지 않음 | ⚠️ | 3회차(사례마다 3회, `--baseline` 함께)를 돌려 사례별로 비교한 결과를 남긴 뒤 병합하기 |
| B4-3 | 설계에만 있는 일 | 라우터 두 번째 물음의 토큰 상한(4,000)과 잘린 답의 처리는 등급 기능 밖의 라우터 동작 변경임. design 결정 6에 까닭(평가 로그)이 적혀 있음 | ⚠️ | turn-plan 스펙에 반영할지 아카이브할 때 정하기(관찰할 수 있는 결과는 지금과 같음) |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 18:49 · 단계 all · 모델 opus · 206초 · docs=e1ddf16492cc7dd3 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
