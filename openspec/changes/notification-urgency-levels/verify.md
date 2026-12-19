# 검증 — notification-urgency-levels (2026-12-19 18:01 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(`strong-alarm`, `android-app`), design, tasks를 읽었습니다. 기존 스펙 `strong-alarm`, `android-app`, `mobile-push`, `scheduled-task-run-and-telegram`, `phone-home-and-routine`과 대조했고, 바뀐 코드(`server/lib/noticeLevels.js`, `alarms.js`, `notify.js`, `agent.js`, `index.js:1308`, SQL 093, `android/.../Notices.kt`)도 확인했습니다.

17:51 검증에서 나온 고칠 것 2개는 고쳐졌습니다.
- ADDED 요구에 「라우터가 먼저, 사람이 말하지 않았을 때만 판정」이 들어갔습니다.
- 시나리오에서 파일 경로가 빠졌습니다.

그때 ⚠️였던 두 가지도 고쳐졌습니다.
- 프로세스 예약에 등급을 바꾸면 400을 돌려줍니다.
- 「하나뿐인 루틴」으로는 고르지 않습니다(`only:false`).

새로 찾은 것은 ⚠️ 수준뿐입니다. 가장 큰 것은 둘입니다.
- 회사가 `notifyUrgency` 를 낮추면, 「참고」나 「보통」 단서에도 휴대폰 알림이 사람의 등급 설정과 상관없이 뜹니다.
- 「세기는 모델이 …」 요구의 문단끼리 보기 개수가 다르게 적혀 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 누가 등급을 정하는지가 ADDED와 MODIFIED에서 같음: 라우터가 먼저 정하고, 사람이 말하지 않았을 때만 판정 모델이 정함 | 델타 `strong-alarm` ADDED 「알림마다 급함 등급이 있고, 만든 쪽이 정한다」 첫 항목 ↔ MODIFIED 「세기는 모델이 사람 말에서 읽고, 애매하면 묻는다」 셋째 문단 | ✅ | — |
| A1-2 | proposal과 델타가 맞음: 세 등급, 기본은 보통, 웹은 표시만, iOS는 범위 밖, 수정 요구 수(각 추가 1 · 수정 3) | proposal 「What Changes」 · 「Capabilities」 | ✅ | — |
| A1-3 | 판정 보기 개수가 문단끼리 다름: 첫 문단은 「강력 · 묻기 · 보통」 셋, 둘째 문단은 「참고」를 더해 넷 | MODIFIED 「세기는 모델이 …」 첫 문단과 둘째 문단 | ⚠️ | 첫 문단의 보기 목록을 넷으로 합치기 |
| A1-4 | 회사가 `notifyUrgency` 를 low나 normal로 낮추면, 참고·보통 단서도 휴대폰 알림으로 뜸. 사람이 고른 「참고 = 목록에만」, 「보통 = 조용히」를 따르지 않음 | `android-app` ADDED 「상시 상황인식의 단서」 항목 ↔ 같은 요구의 「참고: 목록에만(기본)」 | ⚠️ | 단서 알림에도 등급별 선택을 적용할지, 회사 기준이 이기는지 한 줄로 정하기 |
| A1-5 | 칩 문구가 섞임: 만들 때는 「강력 알람 · …」, 말로 바꿀 때는 「아주 긴급으로 바꿨어요 · …」 | MODIFIED 「세기는 모델이 …」, `server/lib/alarms.js` `chipFor` | ⚠️ | 모순은 아님. 용어를 하나로 맞출지 정하기 |
| A2-1 | 등급마다 결과와 시나리오가 있음. 프로세스 예약은 400, 루틴을 찾지 못했을 때, 등급 저장소가 없을 때, 옛 앱일 때도 있음 | NL-F-01a/b/c, NL-U×3, NL-J, NL-E-01/02, F-NL-S-01~03, 「바꿀 루틴을 찾지 못했다」, 「프로세스 예약의 세기는 API 로도 바꾸지 못한다」 | ✅ | — |
| A2-2 | 방해 금지 중 「알림만」으로 「notified」된 아주 긴급 알림을 방해 금지가 끝난 뒤 다시 울리는지 정해져 있지 않음 | `android-app` MODIFIED 「웹과 앱은 다리로 알람을 주고받는다」(「notified」) | ⚠️ | 다시 넘어오면 무엇을 돌려주는지(「answered」? 「seen」?) 한 줄 더하기 |
| A2-3 | `notifyNotice` 알림을 눌러 여는 곳을 앱 안 경로로 제한한다는 말이 스펙에 없음. 알람 화면에만 적혀 있음. 코드는 제한함 | `android-app` ADDED 「알림을 누르면 그 알림의 자리(앱 안 경로)」, `Notices.kt:39`(`/` 로 시작하고 `//` 가 아닌 것만) | ⚠️ | 「다른 사이트 주소는 버림」을 ADDED에도 적기 |
| A3-1 | 등급 저장소가 회사(tenant)로 나뉘고 서버만 읽고 씀(RLS 켬, anon·authenticated 권한 없음) | `server/sql/093_notice_levels.sql`, `noticeLevels.js` `levelsOf(… tenant_id=$1)` | ✅ | — |
| A3-2 | 알림 행이 지워져도 등급 행은 남고, 정리하는 길이 없음 | design Risks, 후속 `notice-levels-cleanup` | ⚠️ | 후속 change로 적혀 있음(위임 판단) |
| A3-3 | 앱이 닫혀 있으면 보통 알림이 오지 않음. 다른 기기에서 처리해도 휴대폰 알림이 남음 | design Non-Goals, `android-app` ADDED(범위 밖, FCM은 후속) | ⚠️ | 까닭과 함께 범위 밖으로 적혀 있음 |
| A3-4 | 다국어: 칩과 안내를 한국어·영어 둘 다 냄 | `alarms.js` `chipFor` · `changeAlarm`, `agent.js:1561/1564` `L(…)` | ✅ | — |
| A3-5 | 공개 저장소의 proposal에 녹화 Google Drive 링크가 들어감 | proposal 「요청」 첨부 | ⚠️ | 확인 못 함. 녹화 내용과 공유 범위를 확인하기 |
| A4-1 | MODIFIED 6개가 원래 요구와 시나리오를 빠짐없이 옮김 | `openspec/specs/strong-alarm/spec.md` 세 요구, `openspec/specs/android-app/spec.md` 「웹과 앱은 다리로 …」·「상황 판단은 …」·「단서만 Lite 에 …」와 한 줄씩 대조 | ✅ | — |
| A4-2 | 기존 Purpose와 어긋남: 「새 테이블 · SQL 은 없다」, 「행이 생기면 푸시」 | `strong-alarm` Purpose, `mobile-push` Purpose, tasks 9 `[ ]` | ⚠️ | 아카이브할 때 꼭 고치기(적혀 있음) |
| A4-3 | 등급을 바꿀 루틴을 찾는 규칙이 「지금 한 번 실행」과 같음(이름, 방금 다룬 작업). 다른 점은 「하나뿐」을 쓰지 않는 것뿐 | `scheduled-task-run-and-telegram` 「이미 있는 예약 작업을 지금 한 번 실행한다」 | ✅ | — |
| A4-4 | 「루틴 화면」이 다른 스펙에서는 프로세스 인스턴스 화면을 뜻함 | `phone-home-and-routine` 「루틴 화면은 …」 ↔ `strong-alarm` 「루틴 화면의 「알림 등급」」(원래 스펙부터 쓰던 말) | ⚠️ | 이미 있던 용어 겹침. 「예약된 작업 화면」으로 바꿀지는 후속 |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*`(archive 제외)에 이 change뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 아주 긴급은 기존 강력 알람을 그대로 씀: `raiseAlarm`, `alarm_strong`, dismiss, `requireInteraction` | design 결정 3, `notify.js:295` | ✅ | — |
| B1-2 | 등급 쓰기는 기존 `notifyUser` 한 곳에 붙이고, 웹 푸시는 기존 피드(`pushable`)에 붙임 | `notify.js:249`, `:299` | ✅ | — |
| B1-3 | 판정은 기존 스킬 `alarm-level` 을 넓혀 씀(`option-info.md`, `infoMin`). 루틴 찾기는 `pickSchedule` · `recentScheduleIds` 를 그대로 씀 | `skills/alarm-level/prompts/option-info.md`, `agent.js:1558-1560`, `scheduleIntent.js:29` | ✅ | — |
| B1-4 | 본판 `notifications` 에 등급 열이 없어 옆에 `pro_notice_levels` 를 새로 만듦 | design 결정 1, 「선택하지 않은 안」 | ⚠️ | 위임 판단으로 적혀 있음. 본판에 열이 생기면 그 열로 옮기는 일은 후속 |
| B1-5 | 앱에서 알림을 띄우는 곳이 셋으로 나뉨: 새 `NoticeNotifier`, 기존 단서 알림, 기존 알람 서비스 | `Notices.kt:113`, `AwarenessService.kt:537`, `AlarmService.kt` | ⚠️ | 채널과 할 일이 달라 두 번째 구현은 아님. 나중에 단서 알림도 `NoticeNotifier` 로 모을지 검토 |
| B2-1 | 아주 긴급을 나타내는 곳이 둘(`alarm_strong` 종류, `level='urgent'`). 읽는 곳은 `withLevels` 하나 | design 결정 1 셋째 문단, `noticeLevels.js:58` | ⚠️ | 까닭(옛 앱과 맞물림)과 후속이 적혀 있음 |
| B2-2 | 「상황」 카드는 휴대폰에서만 알리고 페이지는 어느 다리로도 넘기지 않음. 두 번 알리는 길이 없음 | design 결정 4, `src/androidAlarm.js` `fromPhone` | ✅ | — |
| B2-3 | 프로세스 예약의 등급을 REST API와 라우터 도구가 똑같이 거절함 | `alarms.js` `setAlarm`(`process_id is null`, 아니면 400), `changeAlarm` | ✅ | — |
| B3-1 | 뜻을 정규식·낱말로 읽는 새 코드 없음 | `noticeLevels.js`(종류와 값만 봄), `alarms.js` `saidLevel`(도구 인자를 옮길 뿐) | ✅ | — |
| B3-2 | 새 관문 `namedTask` 가 사람 말에 루틴 이름이 들어 있는지(`includes`)를 보고, 기존 정규식 지름길(`DOC_REQUEST`, `RECURRING`, 「브라우저」 등)을 막음 | `agent.js:1273`, `:1361`, `:1388` | ⚠️ | 이름(식별자) 맞추기라 원칙 위반은 아님. 다만 정규식 지름길 위에 예외를 더 쌓는 꼴이므로, 그 지름길들을 모델 판정으로 옮기는 일을 후속으로 남기기 |
| B3-3 | design 형식: ADR 머리말, classDiagram, sequenceDiagram 둘(실패·다른 길 포함), 배포 flowchart, 여러 사용자·여러 대 절, 「선택하지 않은 안」이 다 있음 | `design.md` | ✅ | 결정 번호 순서(…4, 6, 5)만 바로잡기 |
| B3-4 | 여러 대·여러 회사: 상태는 DB에 있음. 테이블이 없을 때의 캐시(`missingAt`)는 파드마다 두고 5분 뒤 다시 찾아도 결과가 같음. 새 환경 변수 없음. 알림 id는 새 UUID라 `dropLevel` 이 남의 행을 지울 일이 없음 | `noticeLevels.js:19-21`, `notify.js:250` | ✅ | — |
| B3-5 | 권한은 서버가 확인함: 남의 루틴은 404, `user_id` 로 범위를 좁힘 | `index.js:1311` `ownSchedule`, `setAlarm` 의 `where user_id=$2` | ✅ | — |
| B4-1 | 요구와 설계가 맞음: 등급 저장, 웹 푸시, 앱의 할 일, 말로 정한 등급, 프로세스 예약 400, 「하나뿐」 안 씀 | design 결정 1~6 ↔ 델타 두 개 | ✅ | — |
| B4-2 | 단서 알림이 회사 기준(`notifyUrgency`)과 사람의 등급 선택 가운데 무엇을 따르는지 설계에 없음(A1-4와 같은 빈틈) | design 결정 4 「급함이 회사 기준 이상이면 휴대폰은 늘 바로 알림」 | ⚠️ | A1-4와 함께 정하기 |
| B4-3 | 진행 상태: 피드백 재작업의 스펙·design 고침, spec-check, 영상, 검수 요청이 남음 | tasks 14 `[ ]` | ⚠️ | 이 검증 뒤 마무리하기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 18:01 · 단계 all · 모델 opus · 179초 · docs=45aaf33bc1ed31e0 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
