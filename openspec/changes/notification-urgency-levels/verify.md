# 검증: notification-urgency-levels (2026-12-19 18:29 · 단계 A+B)

## 요약
proposal · 델타 둘(strong-alarm · android-app) · design · tasks를 읽었습니다. 기존 `strong-alarm` · `android-app` · `mobile-push` 스펙과 견주었고, 서버 코드(`noticeLevels.js` · `notify.js` · `alarms.js` · `agent.js` · `scheduleIntent.js`), `src/androidAlarm.js`, 안드로이드 `Notices.kt`, SQL 093도 확인했습니다. 모순이나 원칙 위반(❌)은 찾지 못했습니다. 가장 큰 지적은 세 가지입니다:
- 「참고는 푸시하지 않음」은 `mobile-push` 계약을 바꾸는데, 그 스펙은 고치지 않고 아카이브 때로 미뤄 두었습니다.
- 실제 라우터 모델 평가 결과는 1회차(26/34)만 저장소에 있습니다.
- 같은 등급이 「강력 알람」 · 「아주 긴급」 두 이름으로 보입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함: 세 등급, 만든 쪽이 정함, 말한 등급이 이김, 상황 단서 울림은 사람이 켤 때만 | proposal 「구현에서 정한 것」 · 「피드백 재작업」 ↔ strong-alarm 「알림마다 급함 등급이 있고, 만든 쪽이 정한다」 · 「세기는 모델이 사람 말에서 읽고, 애매하면 묻는다」 | ✅ | — |
| A1 | 방해 금지 예외가 기본값까지 두 스펙에서 같음(아주 긴급은 기본 「그래도 울리기」) | strong-alarm MODIFIED 「강력 알람은 받을 때까지 울리고…」 ↔ android-app ADDED 「안드로이드 앱은 급함 등급대로 알리고…」 | ✅ | — |
| A1 | 같은 등급의 이름이 둘임. 말로 정하면 칩이 「강력 알람 · 받을 때까지 울려요」, 말로 바꾸면 「아주 긴급으로 바꿨어요」. Home 꼬리표도 종류에 따라 「강력 알람」 · 「아주 긴급」으로 갈림 | strong-alarm F-NL-S-01 · F-NL-S-02 · NL-F-01a, `server/lib/alarms.js` chipFor | ⚠️ | 이름을 하나로 맞추거나, 옛 이름을 둔 까닭을 위임 판단으로 적기 |
| A1 | PO는 「아주 긴급 = 전화처럼 울림」을 요청했는데, 상황 단서의 아주 긴급은 기본이 「알림만」 | proposal 「구현에서 정한 것」(위임 판단 · spec-check 1회차), design 결정 4 | ⚠️ | 위임 판단으로 적혀 있음. 검수 때 PO에게 알리기 |
| A2 | 요구마다 시나리오가 있음: 찾지 못함 · 남의 루틴 404 · 잘못된 값 400 · 프로세스 예약 400 · 판정 실패 → 보통 · 테이블 없음 → 보통 · 두 번 알리지 않음(seen) · 옛 앱 | strong-alarm 「바꿀 루틴을 찾지 못했다」 · 「프로세스 예약의 세기는 API 로도 바꾸지 못한다」, android-app NL-J · NL-F-01c | ✅ | — |
| A2 | 휴대폰 알림 허용(Android 13 POST_NOTIFICATIONS)을 거부했을 때 보통 · 참고 알림이 어떻게 되는지 정한 문장이 없음 | android-app ADDED 「안드로이드 앱은 급함 등급대로…」 | ⚠️ | 「알림 허용이 없으면 Home 목록에만」 같은 한 줄과 시나리오 |
| A2 | 다른 기기에서 처리한 보통 · 참고 알림이 이 휴대폰 알림 창에 남음, 앱이 닫혀 있으면 오지 않음 | android-app ADDED(범위 밖 명시), design Risks | ⚠️ | 범위 밖으로 까닭과 함께 적혀 있음. 후속(FCM) |
| A3 | 권한은 서버가 확인함: 자기 루틴만(`user_id` 조건 · 404), 등급 테이블은 RLS 켬 · anon/authenticated 권한 회수 · 회사로 나눔 | `server/lib/alarms.js` setAlarm, `server/sql/093_notice_levels.sql`, `noticeLevels.js` levelsOf(tenant_id) | ✅ | — |
| A3 | 저장 공간: 알림 행이 지워져도 `pro_notice_levels` 행이 남음(정리 없음) | design Risks(후속 `notice-levels-cleanup`), tasks 9 | ⚠️ | 위임 판단으로 적혀 있음. 후속 change를 보드에 올리기 |
| A3 | 다국어: 칩 · 문구가 한국어 · 영어 둘 다 있음. 새 환경 변수 없음(`infoMin`은 스킬 rules.json) | `alarms.js` L(...), design 「배포」 | ✅ | — |
| A4 | MODIFIED 델타가 원래 요구를 빠짐없이 옮김. 「강력 알람」 스위치 → 「알림 등급」, `{level}`에 urgent · info 추가, 옛 값 strong도 받음. 원래 시나리오 모두 남음 | strong-alarm 「루틴마다 알림 세기가 있다」 · 「세기는 모델이…」 · 「강력 알람은 받을 때까지…」, android-app 「웹과 앱은 다리로…」 · 「상황 판단은…」 · 「단서만 Lite 에 올라가…」 | ✅ | — |
| A4 | 「스킬 · 프로세스를 돌리는 루틴에는 묻지 않는다」가 「프로세스를 시작하는 루틴에는 묻지 않는다(스킬 주기 임무는 루틴과 같다)」로 바뀜. 뜻이 달라진 수정 | strong-alarm 「세기는 모델이 사람 말에서 읽고, 애매하면 묻는다」 | ✅ | design 결정 6에 까닭이 있음 |
| A4 | 「참고는 웹 푸시하지 않음」 · 「아주 긴급은 requireInteraction」은 푸시 계약을 바꾸는데, `mobile-push` 스펙은 MODIFIED하지 않고 strong-alarm에 적음. `mobile-push` Purpose는 「행이 생기면 알림 피드가 기기로 푸시를 보낸다」 | `openspec/specs/mobile-push/spec.md` Purpose, strong-alarm ADDED NL-U, tasks 9(아카이브 때 Purpose 고침) | ⚠️ | 아카이브 때로 미룬 일로 적혀 있음. 할 수 있으면 지금 mobile-push 델타에 한 줄 더하기 |
| A4 | 스펙 본문에 `pro_schedules.state.alarm` · 「운영 SQL 093」 같은 구현 세부가 있음(config rules.specs) | strong-alarm ADDED · MODIFIED 1 | ⚠️ | 앞의 것은 기존 스펙에도 있음. SQL 번호는 design으로 옮기는 것을 고려 |
| A5 | 열린 다른 change 없음(`openspec/changes/*`에는 이 change만 있음). design에 열린 PR(#299 · #307 등)과 병합 충돌 가능성이 적혀 있음 | Glob `openspec/changes/*/proposal.md`, design Risks | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 기존 것을 다시 씀: 아주 긴급은 기존 강력 알람(`raiseAlarm` · AlarmService), 루틴 찾기는 기존 `pickSchedule` · `recentScheduleIds`, 판정은 기존 `judge` · 스킬 `alarm-level`, 웹 푸시는 기존 feedOnce · pushRows | `server/lib/scheduleIntent.js:29`, `server/lib/agent.js:1555`, `server/lib/notify.js:299-346` | ✅ | — |
| B1 | 본판 `notifications`에 등급 열이 없어서 Lite 테이블을 새로 만든 까닭과 나중에 옮길 길이 적혀 있음 | design 결정 1 | ✅ | — |
| B1 | 등급 이름(strong ↔ urgent)을 바꾸는 작은 함수가 여러 곳에 흩어져 있음: `urgencyOf`, `saidLevel`, `alarmOf`, `setAlarm` 안의 keep | `server/lib/noticeLevels.js:14`, `server/lib/alarms.js:34,42,62` | ⚠️ | 한 곳(noticeLevels)의 함수로 모으기 |
| B1 | 앱의 보통 · 참고 알림 채널(`NoticeNotifier`)이 AlarmService · AwarenessService 채널과 따로 있음. 쓰임새(소리 · 조용히)가 달라서 두 번째 구현으로 보지 않음 | `android/.../Notices.kt:88`, `AlarmService.kt:177`, `AwarenessService.kt:75` | ✅ | — |
| B2 | 아주 긴급이 두 곳(`alarm_strong` 종류와 `level='urgent'`)으로 나타남. 읽는 곳은 `withLevels` 하나이고, 옛 앱 · 옛 웹과 맞물리게 하려는 까닭과 후속이 적혀 있음 | design 결정 1, `noticeLevels.js:58` | ⚠️ | 위임 판단으로 적혀 있음 |
| B2 | 「상황」 카드는 어느 다리로도 넘기지 않음(종류로 가림). 한 단서가 두 번 알려지는 길이 없음 | `src/androidAlarm.js:22-45`, design 결정 4 | ✅ | — |
| B2 | 루틴 이름이 말에 들어 있으면 커넥터 · 문서 지름길을 건너뛰고 라우터로 감. 기존 라우팅 결과가 바뀜(이름 4자 이상 · 부분 일치) | `server/lib/agent.js:1269-1274` | ⚠️ | 회귀 시나리오(이름에 서비스 이름이 든 루틴 + 커넥터를 쓰라는 말)를 하나 더하기 |
| B3 | 말의 뜻(세기)은 라우터 모델 · 판정 모델이 읽음. 서버 코드에는 세기를 정하는 정규식 · 낱말 목록이 없음. 루틴 찾기의 `includes`는 기존 이름 일치(뜻 읽기가 아님)이고 design에 그렇게 적혀 있음 | `alarms.js` decideAlarm · saidLevel(정해진 enum만), `scheduleIntent.js:33` | ✅ | — |
| B3 | design 형식을 지킴: classDiagram · sequenceDiagram 둘(주 흐름 · 테이블 없음 · 옛 앱 · 프로세스 예약), 배포 그림, 「여러 사용자 · 여러 대」 절, 결정마다 「선택하지 않은 안」. 결정 번호가 6 → 5 순서로 놓인 것은 겉모습 문제 | design.md | ✅ | — |
| B3 | 여러 대: 등급은 DB에 있고 회사로 나뉨, 등급 행을 알림 행보다 먼저 씀(피드가 등급 없이 읽는 틈 없음). 「테이블 없음」만 파드 메모리에 두고 5분마다 다시 찾음 | `noticeLevels.js:19-35`, `notify.js:249-265` | ✅ | — |
| B3 | 공개 저장소: 고객 · 사람 이름 · 비밀값 없음. 첨부 링크는 요청 원문의 Drive 링크 | proposal 「요청」 | ✅ | — |
| B4 | 요구와 설계가 맞음. 요구마다 design 결정과 구현 위치가 있음(등급 저장 1, 만든 쪽 2, 다리 3, 상황 4, 설정 5, 말로 정함 6) | design Decisions ↔ 델타 ADDED · MODIFIED | ✅ | — |
| B4 | 시나리오 「NL-S 실제 라우터 모델이 말의 세기를 읽는다」(예약을 에이전트에게 넘기는 일이 늘지 않음, 기준선 견주기)의 근거가 없음. design이 적은 결과 `alarm-spoken-eval.json`은 없고 `alarm-spoken-eval-r1.json`(1회차, design 기준 26/34)만 있음 | `openspec/specs/strong-alarm/e2e/results/`, design 「결과」 | ⚠️ | 오케스트레이터의 최종 평가와 `--baseline` 결과를 넣은 뒤 검수 닫기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 18:29 · 단계 all · 모델 opus · 127초 · docs=e45d5a8ef86ed7cd · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
