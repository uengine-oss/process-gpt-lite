# 검증 — android-context-app-links (2026-12-17 08:53 · 단계 A+B)

## 요약
proposal, 스펙 델타 두 개(`context-app-links` 새 능력, `android-app` ADDED), design, tasks를 읽었습니다. 이것을 기존 `agenda-reminders` · `android-app` 스펙, 그리고 구현 코드(`server/lib/agenda/place.js` · `weigh.js` · `store.js`, `server/routes/agenda.js`, `src/navLink.js` · `PlaceButton.vue`, `NavApps.kt`, 매니페스트)와 맞춰 봤습니다. 지난 검증의 ❌(판단 시간을 임대 안에 맞추기)는 `place.js` 의 `budgetOf` · `judgeWithin` 로 고쳐졌습니다.

남은 ❌ 는 하나입니다. 스펙과 design 은 「서버 프로세스마다 3개까지만 판단하고 나머지는 다음에 Home 을 볼 때 한다(따로 줄을 두지 않음)」라고 합니다. 그런데 코드의 `limiter.run` 은 남은 판단을 프로세스 메모리에서 끝없이 기다리게 합니다. 그래서 Home 을 열 때마다 같은 약속이 다시 쌓일 수 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 스펙 델타가 같은 말을 하는가 | proposal 「Impact」 1차 범위(네이버 지도 · 카카오맵 · 휴대폰에 맡기기) ↔ context-app-links 「길 안내 앱은 사람이 고른다」 ↔ android-app 「앱은 정해 둔 길 안내 앱만 연다」 | ✅ | — |
| A1-2 | 바로 여는 단추 · 단추 없음 · 묻는 단추가 겹치지 않는가 | 「가는 곳이 있는 약속에는 「길 안내」가 있다」의 세 갈래 ↔ 「장소는 모델이 판단하고…」(go 먼저, 그다음 none, 나머지는 ask) | ✅ | — |
| A1-3 | 검색어 100자는 스펙에서 고정값인데, 회사 규칙으로 바꿀 수 있음 | 스펙 「…검색어로만 건넨다」(100자) ↔ `skills/agenda-reminders/rules.json` `place.queryChars` ↔ `NavApps.kt` `MAX_QUERY = 100` | ⚠️ | 회사가 100보다 크게 두면 서버는 답을 받지만 앱은 「bad」로 거절합니다. 규칙에서 빼거나, 서버가 100 이하로 줄여 쓰게 하세요(지난 검증에서도 지적한 것). |
| A1-4 | 067 전 + 잘못된 `nav` 값일 때 무엇을 먼저 돌려주는가 | 스펙 「길 안내 앱은 사람이 고른다」(067 전이면 503 `agenda_off`) ↔ `routes/agenda.js:78-80`(값 확인이 먼저라 400) | ⚠️ | 둘 다 거절이라 피해는 없습니다. 어느 쪽을 먼저 돌려줄지 스펙에 한 줄 적으세요. |
| A2-1 | 실패 · 권한 없음 · 같은 일을 두 번 · 동시에 · 꺼짐 | 「모델이 없어도 Home 은 기다리지 않는다」 · 「다른 사람의 약속」(404) · 「받지 않는 답」(400) · 「회사가 길 안내를 껐다」(409) · 「두 서버가 동시에 같은 약속을 본다」 · 「판단하던 서버가 멈춘다」 | ✅ | — |
| A2-2 | 「안내할 곳 없어요」를 되돌릴 수 없음 | design 「Risks」(위임 판단, 까닭 있음) | ⚠️ | 2차 후보로 남기세요. |
| A2-3 | 앱이 「bad」를 돌려줄 때 화면이 할 일이 스펙에 없음 | `PlaceButton.vue:51`(「이 곳으로는 열 수 없어요.」)은 구현됨 ↔ 스펙 「길 안내 앱은 사람이 고른다」에는 missing 때의 안내만 있음 | ⚠️ | 스펙에 한 줄과 영어 문구를 더하세요. |
| A3-1 | 개인정보 · 보안 | 「장소는 모델이…」(모델에는 셋만 감, 주소는 도메인만) · 「…검색어로만 건넨다」(위치 권한 없음) · `place.js:76-82` `placeState` | ✅ | — |
| A3-2 | 여러 서버 · 회사 · 설정 문서 | 「여러 서버 · 여러 사람이어도…」(DB 임대 2분) · `server/.env.example:465` `PRO_AGENDA_PLACE` · deploy.json SQL 088 | ✅ | — |
| A3-3 | 다른 서버에 붙은 화면에는 판단이 늦게 보임 | 스펙 「여러 서버…」 · design 「여러 사용자 · 여러 대일 때」(범위 밖으로 적힘, 까닭 있음) | ⚠️ | 위임 판단이므로 그대로 둬도 됩니다. |
| A3-4 | 영어 문구가 스펙과 다르고, 번역 열쇠를 다른 기능과 함께 씀 | 스펙 「휴대폰 · 낮과 밤 · 영어 화면」은 「Show on map」 ↔ `src/i18n/ko-en.json:4300` 「Show on the map」(프로세스 지도의 「지도에서 보기」와 같은 열쇠) | ⚠️ | 스펙 문구를 실제 번역에 맞추거나, 길 안내 쪽 열쇠를 따로 두세요. |
| A4-1 | `agenda-reminders` 설정 요구에 `nav` 가 더해짐 | agenda-reminders 「사람마다 약속 알림을 켜고 끄며…」(「다른 값은 받지 않는다」) ↔ context-app-links 「길 안내 앱은 사람이 고른다」(「더해지는 값」) · tasks 5.4b | ⚠️ | milestone-trip-reminders 와 겹치지 않으려고 미룬다는 까닭이 적혀 있습니다. 아카이브 때 5.4b 를 꼭 하세요. |
| A4-2 | 「다가오는 약속」 · SQL 067 전 동작과 부딪치는가 | agenda-reminders 「Home의 「다가오는 약속」」 · 「SQL 067을 아직 실행하지 않은…」 ↔ context-app-links 「장소 판단을 저장할 SQL 전에도…」(088 은 따로 다룸) | ✅ | — |
| A4-3 | android-app 기존 요구와의 관계 | 「안드로이드 앱은 Lite 웹을 감싼다」 · 「웹과 앱은 다리로 알람을 주고받는다」는 그대로, 새 요구는 ADDED, MODIFIED 없음 | ✅ | — |
| A5-1 | 열린 다른 change 와의 겹침 | `openspec/changes/` 에는 이 change 하나뿐입니다(Glob). 저장소 밖 change 와 같은 파일을 고치는 일은 design 「Risks」 · tasks 4.3 에 적혀 있습니다. | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판단 틀을 다시 쓰는가 | `server/lib/agenda/weigh.js` `weighOptions` · `limiter` 를 `trip.js:313` 과 `place.js:89,136` 이 함께 씀 | ✅ | — |
| B1-2 | 주소 감추기 · 다리 찾기 · 설정 저장 자리 · 임대 방식을 다시 쓰는가 | `remind.js` `hideUrls` · `dropUrls`, `src/androidAlarm.js` `bridgeOf`, `pro_profile.agenda` jsonb, `calendar` 칸과 같은 조건부 update | ✅ | — |
| B1-3 | 허용 목록이 세 곳에 있음 | `place.js:36` `NAV_CHOICES` · `navLink.js:10` `NAV_APPS` · `NavApps.kt:19` `KNOWN` | ⚠️ | 맡은 일이 달라 받아들일 만합니다. 다만 세 곳을 함께 고쳐야 한다는 점을 design 결정 2에 적으세요. |
| B2-1 | 한 칸의 판단과 답이 서로 지우는가 | `place.js:156,171,179,217`(모든 쓰기가 자기 키만 `||` / `-` 로 바꿈) · `store.js:338,355`(설정은 병합) | ✅ | — |
| B2-2 | 알림 행 · 알림 URL 계약을 건드리는가 | `navLink.js:53` `planOfNotice`(URL 이 같은 것이 하나일 때만 단추, `notifications` 에 새 칸 없음) | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는가 | `place.js` 의 정규식은 오류 속 열 이름 · 공백만 봄. `dropUrls` 는 URL 꼴, `navLink.js:56` 은 경로 꼴만 봄. 뜻은 `decidePlace` 가 확률에 기준값만 적용 | ✅ | — |
| B3-2 | design 형식(헌법) | classDiagram, sequenceDiagram 둘, 배포 flowchart, 「여러 사용자 · 여러 대일 때」, 결정마다 「고르지 않은 안」 | ✅ | — |
| B3-3 | 권한을 서버가 확인하는가 | `answerPlace` 의 `S.visible` → 404, `placeOn` → 409. `routes/agenda.js:78-80` 의 409 · 400. `NavApps.check` 는 intent · 패키지를 거절. 매니페스트는 `<queries>` 만 더하고 새 권한 없음 | ✅ | — |
| B4-1 | 판단 시간을 임대 안에 맞추기(지난 ❌) | 스펙 「여러 서버…」 ↔ `place.js:124-133` `budgetOf` · `judgeWithin`(2×timeoutMs 와 claimMin−10초 중 짧은 쪽) | ✅ | — |
| B4-2 | 프로세스당 상한을 넘은 판단이 메모리에 쌓임 | 스펙 「여러 서버…」(「나머지는 다음에 Home 을 볼 때 한다」) · design 「상한과 줄」(「따로 줄을 두지 않음」) ↔ `weigh.js:30-35` `run` 이 자리가 날 때까지 끝없이 기다림. `place.js:190-193` 은 아직 맡지 않은 약속을 Home 을 열 때마다 다시 넣음 | ❌ | 자리가 차 있으면(`judges.busy >= rules.judges`) 넣지 말고 건너뛰세요(다음 Home 에서 다시 고름). 아니면 기다릴 수 있는 수에 상한을 두고 같은 약속이 두 번 들어가지 않게 하고, 그에 맞춰 스펙 · design 문구를 고치세요. |
| B4-3 | 끝났다고 표시한 작업이 실제로는 안 됨 | tasks 5.1 `[x]`(「카카오맵 `p` 생략 확인」) ↔ design 「결과」의 「하지 않은 것」(에뮬레이터에 카카오맵이 없음) | ⚠️ | 5.1 을 확인한 부분과 남은 부분으로 나누고, 남은 부분은 체크를 푸세요. |
| B4-4 | 요구와 설계가 하나씩 이어지는가 | 스펙 요구 9개 ↔ design 결정 1~9 · tasks 1.1~1.8 · 2~5 | ✅ | — |

## 고칠 것
1. **B4-2** 스펙 「여러 서버 · 여러 사람이어도 장소 판단은 약속마다 한 번이다」는 「서버 프로세스마다 동시에 `place.judges` 개까지만 판단하고, 나머지는 다음에 Home 을 볼 때 한다」고 정합니다. design 도 「따로 줄을 두지 않음」이라고 적었습니다. 하지만 `weigh.js` 의 `limiter.run` 은 남은 판단을 프로세스 메모리에서 기다리게 하고, 그 수에 상한이 없습니다. `owePlaces` 는 아직 맡지 않은 약속을 Home 을 열 때마다 다시 넣기 때문에, 같은 약속이 여러 번 쌓일 수 있습니다. 자리가 없으면 건너뛰도록 고치거나, 기다리는 수의 상한과 중복 막기를 두고 스펙 · design 을 맞추세요.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-17 08:53 · 단계 all · 모델 opus · 104초 · docs=9a25b0c022b96074 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
