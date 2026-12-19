# 검증 — notification-urgency-levels (2026-12-19 11:54 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(strong-alarm · android-app) · design · tasks를 읽었습니다. 기존 `strong-alarm` · `android-app` · `mobile-push` 스펙과 실제 코드(`server/lib/noticeLevels.js` · `notify.js` · `alarms.js` · `awareness.js` · `src/androidAlarm.js` · `server/sql/093_notice_levels.sql`)도 함께 대조했습니다. 꼭 고쳐야 하는 모순이나 원칙 위반은 없습니다. 다만 고치면 좋은 점이 셋 있습니다.
- `mobile-push` Purpose의 「행이 생기면 푸시」가 아직 남아 있습니다. 아카이브 때 고치기로 미뤄 둔 상태입니다.
- 「아주 긴급」이 두 곳(종류 `alarm_strong` · `pro_notice_levels`)에 저장되고, 그 값을 읽는 코드도 여러 곳에 있습니다.
- 앱이 닫혀 있으면 아무 알림도 오지 않습니다(FCM 없음).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타의 등급 정의 · 기본값 · 판정 주체 | proposal 「What Changes」 · strong-alarm ADDED 「알림마다 급함 등급이 있고, 만든 쪽이 정한다」 — 기본값 보통, 판정은 모델 · 스킬이 함 | ✅ | — |
| A1 | 방해 금지 모드의 기본값과 상황 단서 울림의 기본값 | strong-alarm MODIFIED 「강력 알람은 받을 때까지 울리고…」(기본 울림) ↔ android-app ADDED(「그래도 울리기」 기본 · 상황 단서는 「알림만」 기본) | ✅ | — |
| A1 | 「사람마다 등급별 설정」(proposal)과 「이 휴대폰에만 남는다」(android-app ADDED)가 다름 | design 결정 5에 까닭이 적혀 있음 | ⚠️ | proposal 문구를 「휴대폰마다」로 맞추기 |
| A2 | 실패 · 빈 상태 · 두 번 · 옛 앱 흐름 | 테이블이 없으면 모두 보통 · 5분 뒤 다시 찾음 · 같은 알림은 한 번만(알린 id 300개 기억) · `notifyNotice`가 없는 옛 앱 · 아주 긴급을 `notifyNotice`로 주면 「bad」 · 남의 루틴이면 404 · 잘못된 값이면 400 — 모두 시나리오가 있음 | ✅ | — |
| A2 | 다른 기기에서 처리한 보통 · 참고 알림이 휴대폰 알림 창에 남음, 앱이 닫혀 있으면 보통 알림도 오지 않음 | android-app ADDED 「범위 밖 — 후속」 · design Non-Goals · Risks | ⚠️ | 위임 판단으로 적혀 있어 그대로 둠(FCM 후속) |
| A3 | 권한 · 보안 | `pro_notice_levels`는 RLS를 켜고 anon · authenticated 권한을 모두 거둠(093). 읽기는 회사(tenant)로 거름. 알림 id는 서버가 만드는 UUID(`notify.js:250`) | ✅ | — |
| A3 | 저장 공간 · 정리: 알림 행이 지워져도 등급 행이 남음 | design Risks · tasks 9 「`notice-levels-cleanup` 후속」 | ⚠️ | 후속 change 후보로 등록해 두기 |
| A3 | 운영 설정 · 다국어 | 새 환경 변수 없음. 판정 문턱 `infoMin`은 `rules.json`에 있음. `values/` · `values-ko/strings.xml`, `src/i18n/ko-en.json`에 문구 있음 | ✅ | — |
| A3 | 상황 단서 등급 「아주 긴급」을 남용할 수 있는지 | 단서는 자기 계정에만 카드가 되고, 한 시간 상한 `server.maxPerHour`가 그대로 걸림(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| A4 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼는지 | strong-alarm 3개 · android-app 3개를 원문과 대조함. 원래 문장과 시나리오가 모두 있고, 「새 테이블 · SQL 없음」만 뜻대로 빠짐 | ✅ | — |
| A4 | `mobile-push` Purpose 「행이 생성되면 … 푸시를 보낸다」 ↔ 참고 등급은 푸시하지 않음 | `openspec/specs/mobile-push/spec.md:8` · design Risks · tasks 9(미완료) | ⚠️ | 아카이브 때 Purpose 고치기를 꼭 할 것(Requirement끼리는 부딪치지 않음) |
| A4 | `strong-alarm` Purpose 「새 테이블 · SQL 은 없다」 | `openspec/specs/strong-alarm/spec.md:8` · tasks 9 | ⚠️ | 위와 같이 아카이브 때 고치기 |
| A4 | android-app 「설정 화면은 강력 알람에 필요한 것을 보인다」와 새 「알림 등급」 절 | 더하기만 하는 관계라 부딪치지 않음 | ✅ | — |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*/proposal.md`는 이 change 하나뿐 | ✅ | design Risks에 적힌 열린 PR들과의 병합 충돌은 PR 단계에서 확인 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 이미 있는 것을 다시 씀 | 아주 긴급은 기존 `raiseAlarm` · 강력 알람 서비스 그대로. 웹 푸시는 기존 피드(`notify.js` feedOnce · `requireInteraction`). 판정은 기존 스킬 `alarm-level`에 `option-info.md` 하나 더함. 단서 급함은 휴대폰 모델의 기존 값 | ✅ | — |
| B1 | 새 테이블 `pro_notice_levels` | `server/sql`에 비슷한 Lite 테이블 없음. 본판 `notifications`에 등급 열이 없다는 확인과 「고르지 않은 안」이 design 결정 1에 있음 | ✅ | — |
| B2 | 「아주 긴급」을 두 곳(종류 `alarm_strong` · `level='urgent'` 행)에 둠. design은 「읽는 곳은 `withLevels` 한 곳」이라 함 | 실제로는 `notify.js:346`(푸시), `src/androidAlarm.js:24`(`ringsHere`)도 따로 판정함. 또 `missions.js:272`는 `alarm_strong`에도 `level:'urgent'`를 넘겨 쓸데없는 행이 생김 | ⚠️ | design 문구를 실제대로 고치거나, 판정을 한 함수로 모으기 |
| B2 | 「상황」 카드와 휴대폰 알림의 이중 알림 | 페이지는 「상황」 카드를 어느 다리로도 넘기지 않음(`fromPhone` — 종류로 가르는 구조 규칙) | ✅ | — |
| B3 | 사람 말의 뜻을 정규식 · 낱말로 읽지 않는가 | 등급은 루틴 상태값 · 휴대폰 모델의 `urgency` · 판정 모델의 확률로만 정함(`alarms.js:68-72` · `awareness.js:41`). 제목 · 본문을 읽는 코드는 없음 | ✅ | — |
| B3 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · 결정마다 「선택하지 않은 안」 · classDiagram · sequenceDiagram(테이블 없음 · 옛 앱 갈래) · 배포 flowchart · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음 | ✅ | — |
| B3 | 여러 대 | 등급은 DB에 둠. 프로세스 메모리에는 「테이블 없음」 캐시(`missingAt`)만 있고 5분 뒤 다시 확인해 정합성에 영향 없음 | ✅ | — |
| B3 | 스펙 규칙(구현 세부를 쓰지 않음) | strong-alarm ADDED 본문에 「운영 SQL 093」 같은 운영 세부가 들어감 | ⚠️ | 스펙에서는 「등급 저장소」로만 적고 093은 design에 두기 |
| B4 | 설계와 요구의 일치 | design 결정 1~5가 ADDED · MODIFIED 요구에 하나씩 대응함. tasks 1~8이 각 요구와 시나리오에 연결됨. tasks 9(아카이브 때 Purpose 고치기)는 아직 열려 있음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 11:54 · 단계 all · 모델 opus · 114초 · docs=8b680829b6ade7d8 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
