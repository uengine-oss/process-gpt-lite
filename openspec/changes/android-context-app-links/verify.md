# 검증 — android-context-app-links (2026-12-16 22:29 · 단계 A+B)

## 요약
proposal, 스펙 델타 두 개(새 능력 `context-app-links`, `android-app` ADDED), design, tasks, 직전 verify.md를 읽었습니다. 이것을 기존 스펙 `agenda-reminders` · `android-app` 그리고 코드(`server/lib/agenda/{store,trip,remind}.js`, `src/androidAlarm.js`)와 대조했습니다.

직전 검증의 ⚠️ 가운데 다섯 가지는 반영되었습니다.
- 응답 `nav` 에는 보는 사람 자신의 답만 담는다.
- 회사가 끄면 「지도에서 보기」도 없다.
- 영어 문구가 더해졌다.
- 아카이브 때 agenda-reminders 에 한 줄을 더한다.
- `place.claimMin` 이 스펙에 명시되었다.

새 ❌는 없습니다. 남은 것은 1차에 넣을 앱의 범위(Q1)를 사람이 정하는 일과 ⚠️ 몇 가지입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 모델 입력 · 409/503 순서 · 단추 조건 | context-app-links 「장소는 모델이…」와 「검색어로만 건넨다」가 같은 세 입력을 적음. 꺼짐 409가 SQL 전 503보다 먼저. 빈 장소면 단추 없음, SQL 전이면 늘 묻는 단추 — 서로 맞음 | ✅ | — |
| A1-2 | 여러 서버의 화면 갱신 | 「여러 서버 · 여러 사람이어도…」가 판단한 서버의 화면과 다른 서버의 화면을 나눠 적음. design 결정 3과 일치 | ✅ | — |
| A1-3 | 카카오맵 `p` 생략 대체안과 다리 계약 | design Risks: 「안 되면 카카오맵 선택도 웹 지도 URL로 연다」. android-app 「앱은 정해 둔 길 안내 앱만 연다」: `kakaomap` 은 카카오맵 검색 링크만 연다. tasks 5.1은 결과를 record.md 에 남긴다고만 적음 | ⚠️ | tasks 5.1에 「대체안을 쓰면 android-app 델타의 `openNav` kakaomap 동작과 AN-J 시험도 고친다」를 더함 |
| A1-4 | 요청은 티맵 · 카카오내비를 이름으로 듦, 스펙은 `naver` · `kakaomap` · `system` · `ask` 만 | proposal 「범위가 크게 달라지면 사용자에게 묻는다」, design 열린 질문 Q1, tasks 0.4 미완 | ⚠️ | 물을 것 1 |
| A2-1 | 실패 · 빈 상태 · 권한 없음 · 동시 · 두 번 | 모델 실패(10분 · 세 번), 빈 장소, 남의 약속 404, 400 세 가지, `missing` · `bad`, 옛 앱, 같은 사람이 동시에 보낸 답, 두 서버, 꺼짐, SQL 전 — 시나리오가 있음 | ✅ | — |
| A2-2 | 「매번 묻기」와 「어디인지 모름」이 겹칠 때 | 「길 안내 앱은 사람이 고른다」와 「장소가 분명하지 않으면…」 모두 누를 때 시트를 띄움. 두 시트의 순서가 스펙에 없음. design 시퀀스에는 앱 시트가 먼저 | ⚠️ | 시나리오 한 줄로 순서를 정함(구현자 위임 판단으로 적어도 됨) |
| A2-3 | 「안내할 곳 없어요」 되돌리기 없음 | design Risks에 까닭이 있음 | ⚠️ | 그대로 둬도 됨 |
| A3-1 | 개인정보 · 남의 답 | 「장소가 분명하지 않으면…」: 응답 `nav` 에 보는 사람의 답만 담고, 판단 원본(확률 · 모델)은 내보내지 않음(MUST NOT). 모델에는 세 입력뿐, 좌표 · 위치 없음 | ✅ | — |
| A3-2 | 보안 · 서버 권한 확인 | android-app 델타: 허용 목록, `intent:` 거부, 인코딩, 새 위험 권한 없음, `<queries>` 최소. 남의 약속은 서버가 404 | ✅ | — |
| A3-3 | 상한 · 시간 제한 · 설정 문서 | `place.judges` · `tries` · `retryMin` · `timeoutMs` · `claimMin`. `PRO_AGENDA_PLACE` 는 tasks 2.5에서 `.env.example` 에 기본값과 함께 적음 | ✅ | — |
| A3-4 | 휴대폰 · 다국어 | 「휴대폰 · 낮과 밤 · 영어 화면」에 390px · 1280px · 영어 문구 전체가 있음 | ✅ | — |
| A4-1 | agenda-reminders 설정 값 | agenda-reminders 「사람마다 약속 알림을 켜고 끄며…」는 「다른 값은 받지 않는다」고 함. context-app-links 는 MODIFIED 없이 `nav` 를 더함. 까닭은 proposal(milestone-trip-reminders와 겹침 피하기)에 있고, 아카이브 때 한 줄을 더하는 일은 tasks 5.4b에 있음 | ⚠️ | 그대로(아카이브 때 꼭 반영) |
| A4-2 | 보이는 범위 · SQL 전 틀 | agenda-reminders 「약속은 그 약속의 사람에게만 보인다」(404), 「SQL 067을 아직 실행하지 않은…」과 같은 틀 | ✅ | — |
| A4-3 | android-app 델타 | ADDED만 있음. 「안드로이드 앱은 Lite 웹을 감싼다」(다른 사이트는 브라우저로 — 「웹 지도로」도 이 길), 「웹과 앱은 다리로 알람을 주고받는다」와 부딪치지 않음 | ✅ | — |
| A5-1 | 열린 다른 change | `openspec/changes/*` 에는 이 change만 있음. milestone-trip-reminders · always-on-awareness와의 파일 · SQL 번호 겹침은 design Risks와 tasks 4.3에 적혀 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 · URL 숨기기 · SQL 전 대기 재사용 | `server/lib/decide.js` · `judge.js`, `server/lib/agenda/remind.js:80` `hideUrls`, `server/lib/agenda/store.js:43` `notYet` 틀 | ✅ | — |
| B1-2 | 확률 → JSON 대체와 프로세스당 상한 | `server/lib/agenda/trip.js:42` · `trip.js:405` `judges` 를 함께 쓰는 함수로 뺌(결정 3, tasks 2.2) — 두 번째 구현이 아님 | ✅ | — |
| B1-3 | 다리 감지 · 임대 꼴 재사용 | `src/androidAlarm.js:9` `bridgeOf` 는 지금 export 되지 않음(재사용하려면 export 필요). 임대는 `store.js:300` `calendar.adding` 의 조건부 update와 같은 꼴 | ✅ | 구현 때 `bridgeOf` export |
| B1-4 | 지도 링크 기존 구현 | openspec 밖에 `nmap://` · `kakaomap://` · `map.kakao.com` · `geo:0` · `openNav` 가 없음(Grep). 세 카드가 단추 하나를 함께 씀(결정 8) | ✅ | — |
| B2-1 | `pro_profile.agenda` 덮어쓰기 | `store.js:330` `set agenda = $2` → 결정 5에서 병합과 `jsonb_set` 으로 바꿈. tasks 1.6에서 두 방향 시험 | ✅ | — |
| B2-2 | 열 없음이 목록을 비우는 문제 · 한 칸에 두 쓰기 | `store.js:39` `LATE_COLUMNS` 에 넣지 않고 따로 읽음(결정 7). 경로별 `jsonb_set`(tasks 1.4 · 1.6c) | ✅ | — |
| B2-3 | 본판 `notifications` 테이블 | 칸을 더하지 않음. `url` 이 약속 하나와 맞을 때만 단추를 보임(결정 8) | ✅ | — |
| B3-1 | 뜻을 코드로 읽지 않음 | 장소의 뜻은 모델이 판단하고 서버는 기준값만 적용함. 낱말 목록을 버린 까닭이 결정 3에 있음. URL · 100자 · 줄바꿈은 구조 규칙. 바뀐 제품 코드는 아직 없음 | ✅ | 구현 뒤 다시 Grep |
| B3-2 | design 형식 · 여러 대 | ADR 머리말, 결정마다 「고르지 않은 안」, classDiagram, sequenceDiagram 둘, 배포 flowchart, 「여러 사용자 · 여러 대일 때」(상태 · 임대 · 상한 · 비용 · 회사), Risks, 결과 | ✅ | — |
| B3-3 | 공개 저장소 · 비밀값 · 설정 문서 | 가상 인물과 `evil.example` 만 씀. 키 · 비밀값 없음. 새 환경 변수는 `.env.example` 에 적음(tasks 2.5) | ✅ | — |
| B4-1 | 요구 ↔ 설계 · 시험 대응 | 스펙 요구가 결정 1~8, 그림, tasks 1.x · 5.x와 이어짐 | ✅ | — |
| B4-2 | 설계에만 있는 일 | 2차 아이디어(#5~#17)는 Non-Goals와 Q1로 분리됨. 규칙 키(tasks 2.2)가 스펙의 기준값 이름과 맞음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. **1차에 넣을 길 안내 앱의 범위**(design 「열린 질문」 Q1, tasks 0.4 미완)
   - 요청은 티맵 · 카카오내비를 이름으로 들었지만 초안은 둘을 뺐습니다.
   - 어느 안이냐에 따라 키 발급 · 비용 · 개인정보 흐름이 달라집니다.

   고를 수 있는 안:
   - (가) 네이버 지도 · 카카오맵 · 휴대폰에 맡기기만 넣습니다. 공식 규격이고 키 · 비용이 들지 않습니다. 대신 바로 길 안내가 아니라 검색 결과가 열립니다.
   - (나) (가)에 더해, 티맵을 공식 문서가 없는 링크로 「실험」 표시와 함께 넣습니다.
   - (다) (가)에 더해, 장소를 좌표로 바꿔 바로 길 안내를 합니다(카카오 로컬 키, 카카오내비 SDK 앱 등록). 이 경우 두 가지를 함께 정해야 합니다.
     - 키를 운영 공용으로 둘지, 회사별로 둘지
     - 장소 글이 카카오로 나간다는 것을 사용자에게 알릴지

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-16 22:29 · 단계 all · 모델 opus · 58초 · docs=cb4a710114d5460a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
