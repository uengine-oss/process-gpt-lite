# 검증 — android-context-app-links (2026-12-17 19:23 · 단계 A+B)

## 요약
proposal · 델타 두 개(context-app-links 새 능력, android-app ADDED) · design · tasks를 읽었습니다. 관련 기존 스펙(agenda-reminders, android-app)과 구현 코드(`server/lib/agenda/place.js` · `weigh.js` · `store.js`, `server/routes/agenda.js`, `src/navLink.js`, `AndroidManifest.xml`, 스킬 `agenda-reminders`)를 맞대어 봤습니다. 모순 · 원칙 위반(❌)은 찾지 못했습니다. 가장 큰 주의점은 기존 스펙 agenda-reminders 「사람마다 약속 알림을 켜고 끄며…」의 「다른 값은 받지 않는다」를 델타 없이 넓힌 것입니다. 아카이브 때 고치기로 tasks 5.4b에 적혀 있습니다. 그 밖에는 design 본문의 작은 어긋남 몇 가지입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙의 앱 범위 | proposal 「What Changes」는 국내 내비 앱 전반을 말합니다. 스펙 「길 안내 앱은 사람이 고른다」는 naver · kakaomap · system · ask만 받습니다. 줄어든 범위는 Impact와 design 결정 9에 사용자 결정(2026-12-17 Q1 (가))으로 적혀 있습니다 | ✅ | — |
| A1-2 | 「없으면 웹 지도 대체」 표현 | proposal 「What Changes」는 자동 대체처럼 읽힙니다. 스펙은 고른 앱이 없으면 아무것도 열지 않고 「설치 · 다른 앱으로 · 웹 지도로」 중에서 사람이 고르게 합니다. design 결정 5가 이를 proposal의 「웹 지도 대체」로 설명합니다 | ⚠️ | proposal 문구를 「고를 수 있게 웹 지도를 함께 보인다」로 맞추면 오해가 없습니다 |
| A1-3 | 단추 조건 서로 맞음 | 「가는 곳이 있는 약속에는…」의 세 갈래, 「장소는 모델이…」의 기준값, 「SQL 전에도…」의 「늘 묻는 단추」, 「여러 서버…」의 「판단 전 묻는 단추」가 서로 맞습니다 | ✅ | — |
| A1-4 | 주소만 있는 장소 글 | 구현 `navOf`는 URL을 빼면 검색어가 비므로 단추를 내지 않습니다. 스펙 「가는 곳이 있는…」의 단추 없음 조건에는 「장소 칸이 비어 있으면」만 있습니다 | ⚠️ | 「주소(URL)만 있는 장소 글」도 단추 없음에 한 줄 더하면 좋습니다 |
| A2-1 | 흐름 덮기 | 권한 없음(404), 꺼짐(409), SQL 전(503), 빈 글 · 101자 · URL만(400), 동시에 두 답(나중 것), 판단 실패 · 다시 시도 · 세 번 상한, 장소 바뀜 · 시각만 바뀜, 옛 앱, 앱 미설치가 모두 시나리오로 있습니다 | ✅ | — |
| A2-2 | 「안내할 곳 없어요」 되돌리기 | 스펙에는 되돌리는 길이 없습니다. design Risks에 「1차에는 되돌리기 단추가 없다」와 까닭이 적혀 있습니다 | ⚠️ | 스펙에 「장소 글이 바뀌기 전에는 되돌릴 수 없다」를 밝혀 두면 좋습니다 |
| A2-3 | 「다음부터 이 앱으로」 저장 실패 | `PUT /api/agenda/prefs {nav}`가 네트워크 · 서버 오류로 실패할 때의 결과(앱은 열리는지, 다음에 다시 묻는지)가 스펙에 없습니다 | ⚠️ | 「이번에는 열고, 저장되지 않으면 다음에 다시 묻는다」 같은 한 줄을 더하면 좋습니다 |
| A3-1 | 개인정보 · 보안 | 「장소는 모델이…」가 모델에 보내는 것을 셋으로 좁히고, 「길 안내는 … 검색어로만…」이 위치 권한 · 좌표를 막습니다. android-app 「앱은 정해 둔 길 안내 앱만 연다」가 `intent:` · 페이지가 준 주소를 막습니다. `GET /api/agenda`의 `nav`에서 다른 사람의 답과 판단 원본이 빠집니다 | ✅ | — |
| A3-2 | 여러 대 · 한도 · 운영 설정 | 「여러 서버 · 여러 사람이어도…」에 임대 2분, 판단 시간 상한, 프로세스마다 3개가 있습니다. `PRO_AGENDA_PLACE`는 `server/.env.example:465`에 기본값과 함께 적혀 있습니다 | ✅ | — |
| A3-3 | 회사별 · 사람별 상한 | 모델 호출은 「장소 글마다 한 번(최대 세 번)」과 프로세스마다 3개로 묶이지만 회사별 상한은 없습니다. design 「비용의 상한」이 Home 열기 횟수나 사람 수가 늘어도 호출이 늘지 않는다는 까닭을 적었습니다 | ⚠️ | 그대로 둬도 됩니다(위임 판단으로 적혀 있음) |
| A3-4 | 휴대폰 · 다국어 | 「휴대폰 · 낮과 밤 · 영어 화면」이 390px 낮 · 밤과 영어 문구를 정합니다. 접근성(읽어 주기 이름)은 기존 스펙들처럼 따로 정하지 않았습니다 | ✅ | — |
| A4-1 | agenda-reminders와의 계약 | agenda-reminders 「사람마다 약속 알림을 켜고 끄며…」는 「다른 값은 받지 않는다」고 합니다. 새 스펙 「길 안내 앱은 사람이 고른다」는 같은 `PUT /api/agenda/prefs`에 `nav`를 더합니다. 델타는 없고, tasks 5.4b(아카이브 때 한 줄 더함)와 proposal에 milestone-trip-reminders와 겹치지 않게 하려는 까닭이 적혀 있습니다 | ⚠️ | 아카이브 때 5.4b를 꼭 하세요. 하지 않으면 두 스펙이 서로 다른 말을 하게 됩니다 |
| A4-2 | 보이는 범위 | agenda-reminders 「약속은 그 약속의 사람에게만 보인다」(다른 사람의 약속은 404)를 새 스펙이 그대로 따릅니다(`answerPlace`가 기존 `visible` 사용) | ✅ | — |
| A4-3 | SQL 전 동작 | agenda-reminders 「SQL 067을 아직 실행하지 않은…」의 503 `agenda_off` 와 새 스펙의 088 전 503 `place_off`가 따로 정해져 있고 부딪치지 않습니다 | ✅ | — |
| A4-4 | android-app ADDED | 기존 「안드로이드 앱은 Lite 웹을 감싼다」와 「웹과 앱은 다리로 알람을 주고받는다」를 바꾸지 않고 다리 함수 셋을 더합니다. 기존 요구를 고치지 않으므로 MODIFIED로 옮길 것이 없습니다 | ✅ | — |
| A5-1 | 열린 change | `openspec/changes/`에 열린 다른 change가 없습니다. 다른 가지의 milestone-trip-reminders(같은 카드, agenda-reminders 델타)와 always-on-awareness(같은 MainActivity · 매니페스트)는 design Risks와 tasks 4.3 · 5.4b에 병합 순서로 적혀 있습니다 | ⚠️ | 병합 순서에 따라 다시 맞추면 됩니다(적혀 있음) |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 틀 재사용 | 첫 글자 확률 → JSON 대체를 `server/lib/agenda/weigh.js`의 `weighOptions`로 빼서 `trip.js:130`과 `place.js:90`이 함께 씁니다 | ✅ | — |
| B1-2 | 동시 판단 상한의 두 갈래 | design 결정 3은 「limiter 를 함께 쓴다」고 합니다. 그런데 `place.js:191-196`은 상한을 자기 `judging` Set으로 세고 limiter는 `track`만 씁니다. trip은 `judges.run`을 씁니다. 「기다리지 않고 버린다」는 뜻이 달라서 생긴 차이입니다 | ⚠️ | design 결정 3 문구를 「상한은 기다리지 않는 별도 셈, limiter는 추적만」으로 고치거나, limiter에 「자리 없으면 건너뛰기」 방식을 더해 하나로 합칩니다 |
| B1-3 | URL 숨기기 · 다리 찾기 · 보이는 범위 재사용 | `remind.js`의 `hideUrls` · `dropUrls`, `src/navLink.js:6`의 `androidAlarm.js` `bridgeOf`, `store.js`의 `visible`을 그대로 씁니다. 알림 테이블(본판 `notifications`)에는 칸을 더하지 않습니다 | ✅ | — |
| B2-1 | 설정 저장 계약 | `store.js:338`의 `savePrefs`를 jsonb 병합으로 바꾸고, `saveNav`(`store.js:352`)는 `nav` 키만 씁니다. 「두 설정은 서로 지우지 않는다」와 기존 「시작 전 알림을 바꾸면 옮긴다」가 함께 지켜집니다 | ✅ | — |
| B2-2 | 한 칸의 동시 쓰기 | `place_nav`의 모든 쓰기(`place.js:157` · `172` · `180` · `230`)가 키 단위 `\|\|`로 쓰고, 결과 쓰기는 `location=$4` 조건으로 늦게 온 판단을 막습니다 | ✅ | — |
| B2-3 | design 본문 열 이름 | design 결정 3은 「새 열(`place` jsonb)」, 결정 7과 코드는 `place_nav`입니다 | ⚠️ | 결정 3의 열 이름을 `place_nav`로 고치세요 |
| B2-4 | design 본문 `<queries>` 범위 | design 결정 2는 「두 패키지와 `geo:` 보기만」이라 합니다. 매니페스트(`AndroidManifest.xml:22-38`)와 android-app 스펙에는 `market:`과 `play.google.com`도 있습니다 | ⚠️ | 결정 2 문구를 스펙에 맞추세요 |
| B3-1 | 뜻을 코드로 읽지 않음 | 장소의 뜻은 `weighOptions` 확률과 `decidePlace` 기준값으로 정합니다. `place.js` · `navLink.js`의 정규식은 공백 정리와 URL 빼기(구조)뿐입니다 | ✅ | — |
| B3-2 | 회사가 고쳐 쓰는 판정 글 | 질문과 판단 기준은 `skills/agenda-reminders/prompts/place.md`, 기준값은 `rules.json`의 `place`에 있습니다. 보기 이름표 셋(`placeOptions`, `place.js:67`)은 코드에 있어 스펙의 「보기 설명 … 회사가 고쳐 쓸 수 있다」와 일부만 맞습니다. trip의 `tripOptions`도 같은 방식입니다 | ⚠️ | 스펙을 「보기의 판단 기준은 프롬프트에」로 좁히거나, 이름표를 스킬로 옮기세요 |
| B3-3 | 여러 대 · 임대 · 상태 | DB 조건부 update로 맡고(2분), 판단 시간이 늘 임대보다 짧습니다(`budgetOf`). 상태는 DB에만 두고, 진행 중 표시는 tenant 접두를 씁니다. design에 「여러 사용자 · 여러 대일 때」 절과 서버 사이 사건 전달의 한계가 적혀 있습니다 | ✅ | — |
| B3-4 | 서버 권한 확인 · 설정 문서 · 형식 | 404 · 409 · 400은 서버(`routes/agenda.js:74-84`, `answerPlace`)가 확인합니다. design에 classDiagram · sequenceDiagram 둘 · 배포 flowchart가 있고, 새 env는 `.env.example`에 있습니다. 공개 금지 정보는 보이지 않습니다(시나리오의 사람 이름은 기존 스펙과 같은 예시) | ✅ | — |
| B4-1 | 요구와 설계의 일치 | 요구마다 design 결정이 있습니다: 세 카드(결정 8), 묻기(결정 4), 앱 선택(결정 5), 앱 밖 웹 지도(결정 6), 검색어만 건넴(결정 2 · 3), SQL 전(결정 7), 여러 서버(「여러 사용자…」 절). design에만 있고 요구에 없는 일은 보이지 않습니다 | ✅ | — |
| B4-2 | 끄기의 순서 | 스펙은 「꺼져 있으면서 SQL 전이어도 409 먼저」라고 합니다. `answerPlace`는 `placeOn`을 먼저 보고 `placeAbsent` 503을 뒤에 봅니다. `PUT /prefs`도 409를 400보다 먼저 냅니다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-17 19:23 · 단계 all · 모델 opus · 137초 · docs=9a25b0c022b96074 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
