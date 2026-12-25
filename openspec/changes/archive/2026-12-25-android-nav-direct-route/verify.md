# 검증 — android-nav-direct-route (2026-12-19 12:33 · 단계 A+B)

## 요약
이번 change 의 proposal, 스펙 델타 2개(`context-app-links` ADDED 6 · MODIFIED 4, `android-app` MODIFIED 1), design · tasks 를 읽었다. 함께 읽은 것은 다음과 같다: 바탕이 되는 열린 change `android-context-app-links` 의 델타, 메인 스펙 `agenda-reminders`, 그리고 코드(`route.js` · `place.js` · `store.js` · `routes/agenda.js` · `mapKeys.js` · `companyKeys.js` · `PlaceButton.vue`). 12:30 검증의 ❌(지금 쓰이는 검색어의 결과를 지우는지에 대한 모순)는 델타와 코드(`keep`)에서 「지금 쓰이는 검색어의 결과만 남긴다」로 맞춰졌다. 새로 나온 ❌는 없다. 가장 큰 주의 사항은 사람별 상한이다. 상한이 서버 메모리에만 있고 회사별 상한은 없다. 그리고 design 이 상한의 근거로 든 「검색어 제한」은 답을 바꾸는 횟수에 한도가 없어 상한 구실을 하지 못한다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 찾기 결과를 지우는 범위 | 「바로 길 안내의 찾기는 약속과 검색어마다 한 번이다」 · 「고른 곳은 그 사람 · 그 장소 글에 기억한다」가 모두 「지금 쓰이는 검색어의 결과만 남기고, 그것은 지우지 않는다」로 맞다. `route.js` `keep` 도 같다 | ✅ | — |
| A1-2 | proposal ↔ 델타 | 다음이 모두 ADDED 요구에 들어 있다: 키 셋, 회사마다 자기 키, 처음 한 번 알림 · 끄기, 분명하면 바로 · 애매하면 후보 3개, 고른 것 기억, 사용자 결정 Q1 · Q2 | ✅ | — |
| A1-3 | 검색 열기로 돌아갈 때 티맵 · 카카오내비 | 「바로 길 안내는…」은 안내 문구가 나오는 경우를 「(없음 · 카카오가 안 됨)」으로만 적는다. 그런데 `PlaceButton.vue` `search()` 는 「끄고 검색으로 열기」 · 「여기 없어요」 · 시간당 상한 · 기다림 초과 · SQL 088 전에도 같은 안내를 보인다 | ⚠️ | 「검색 열기로 돌아가는 모든 경우」로 넓혀 적는다 |
| A2-1 | 실패 · 권한 · 동시 · 다시 | 다음마다 시나리오가 있다: 키 없음, 앱 키 없음(`route_app_off`), 꺼 둠, 알림 전(`route_untold`), `not_this_place`, `bad_pick`, 카카오 401 · 시간 초과, 두 서버 동시, 맡은 서버 멈춤, 옛 앱, 찾는 중 패널이 바뀜 | ✅ | — |
| A2-2 | 관리자가 키를 지운 뒤 · 「계속」 저장 실패 | `DELETE /api/agenda/map-keys/:which` 뒤의 동작(「매번 묻기처럼」)에 시나리오가 없다. 「계속」의 `routeTold` 저장이 실패하면 검색 열기로 가는데(`goOn` → 409), 이것도 적혀 있지 않다 | ⚠️ | 「티맵 키를 지운 뒤 티맵을 고른 사람이 누른다」 시나리오와, 저장 실패 시 검색 열기라는 한 줄을 더한다 |
| A3-1 | 사람별 · 회사별 상한 | 1단계 `route.perHour` 는 「한 서버 프로세스에서」 센다(`route.js` `looks` Map). 회사별 카카오 상한은 없다. design 「여러 사용자 · 여러 대일 때」는 「실제 상한은 검색어 제한이 정함」을 근거로 든다. 그러나 「이 곳으로 안내」로 답을 바꿀 때마다 새 검색어가 되어(`routeFor` 의 `answered`), 한 사람이 회사 키로 「서버 수 × 30회/시간」까지 아무 글이나 찾을 수 있다 | ⚠️ | design 에 위임 판단으로 적혀 있다. 다만 근거 문장을 바로잡고, 회사 쿼터(100,000건/일)를 다 쓰는 위험을 Risks 에 적는다. 공유 저장소(Redis · DB)로 옮길지 다시 판단한다 |
| A3-2 | 비밀값 · 개인정보 | REST 키는 서버 머리글에만 쓰고 경고 로그에는 상태 숫자만 남는다(`searchPlaces`). 앱 키는 티맵 · 카카오내비를 누른 응답에만 담긴다(Q1). 위치는 보내지 않는다. 알림은 서버가 `route_untold` 로 지킨다. 티맵 키가 브라우저 방문 기록에 남는다는 것도 밝혔다 | ✅ | — |
| A3-3 | 운영 설정 · 다국어 · 휴대폰 | `server/.env.example:466-468` 에 `PRO_AGENDA_ROUTE` · `PRO_KAKAO_LOCAL_URL` 가 기본값과 함께 있다. SKILL.md 에 `route` 절이 있다. 390px · 밤 · 영어 요구와 F-RT 결과가 있다 | ✅ | — |
| A3-4 | 스펙에 파일 이름 | 「바로 길 안내는…」 3단계에 `prompts/route.md` · `rules.json` 이 적혀 있다. `config.yaml` rules.specs 는 「파일 경로를 쓰지 않는다」고 한다(#299 는 「스킬의 프롬프트와 규칙」으로 썼다) | ⚠️ | 「약속 알림 스킬의 질문 글과 규칙(`route`)」으로 바꾼다 |
| A4-1 | MODIFIED 를 빠짐없이 옮겼는가 | #299 델타의 「가는 곳이 있는 약속에는…」 · 「장소가 분명하지 않으면…」 · 「길 안내 앱은 사람이 고른다」 · 「길 안내는 약속의 글을…」과 `android-app` 「앱은 정해 둔 길 안내 앱만 연다」의 본문 · 시나리오가 모두 남아 있다. 「티맵 · 카카오내비는 범위 밖」 문장만 바뀌었다 | ✅ | — |
| A4-2 | `agenda-reminders` 「사람마다 약속 알림을 켜고 끄며…」의 「다른 값은 받지 않는다」 | `PUT /api/agenda/prefs` 에 `route` · `routeTold` 가 더해진다(`store.js` `saveRoute`). 「길 안내 앱은 사람이 고른다」는 `nav` 만 「더해지는 값」이라고 밝히고 이 둘은 밝히지 않는다 | ⚠️ | 그 문장에 `route` · `routeTold` 도 더해지는 값이라고 적는다 |
| A5-1 | 열린 change `android-context-app-links` 와 겹침 | 메인 `openspec/specs/` 에 `context-app-links` 가 없다. `android-app` 의 그 요구도 #299 의 ADDED 다. 그래서 MODIFIED 의 기준이 아직 메인에 없다. design 머리말 · Risks 에 「#299 다음에 병합 · archive 뒤 기준」이 적혀 있다 | ⚠️ | archive 순서를 지킨다(#299 → 이 change). 순서가 바뀌면 archive 가 실패한다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 회사 키 보관 | `server/lib/companyKeys.js` 를 `background/service.js` 와 `mapKeys.js` 가 함께 쓴다. 보관함 · 회사 몫 주체도 다시 쓴다 | ✅ | — |
| B1-2 | 판정 · 맡기 · 답 · 설정 | 다음을 다시 쓴다: `weigh.js` `weighOptions`, `place_nav`(SQL 088)와 조건부 update 맡기, `place.js` `answerPlace` 의 `pick` 갈래, `placeMissing`, `pro_profile.agenda` jsonb 병합. 카카오 · 지오코딩 구현은 이것 하나뿐이다(`dapi.kakao` Grep 결과: `route.js` · 시험 · `.env.example`) | ✅ | — |
| B1-3 | 앱 다리 | `NavApps.kt` 의 허용 목록 · 순수 함수에 `openRoute` 를 더했다. 두 번째 열기 경로가 없다 | ✅ | — |
| B2-1 | 키 읽기 캐시(30초) | 지운 키를 다른 서버가 30초 동안 쓸 수 있다. design Risks 에 적혀 있다 | ⚠️ | 위임 판단으로 둔다 |
| B2-2 | 상태를 두는 곳 | 결과 · 맡음 · 고른 곳은 `place_nav`, 켜고 끔 · 알림 본 때는 `pro_profile.agenda` 에 둔다. 겹치는 곳이 없고, 쓰기는 그 키만 바꾼다(`keep` · `release` · `saveRoute`) | ✅ | — |
| B2-3 | 서버가 권한을 확인 | `routes/agenda.js:113-116` 이 `team.isAdmin` 으로 403 을 낸다. `routeFor` 는 서버에서 알림 · 끔 · 앱 키 · 보이는 약속 · 검색어 출처를 확인한다. `saveNav` 는 `tmap` · `kakaonavi` 를 받을 수 있는 앱 목록으로 거른다 | ✅ | — |
| B3-1 | 뜻을 코드로 읽는가 | `decideRoute` 는 수치에 기준값만 적용한다. 정규식은 공백 정리와 키 꼴뿐이다. `shortCat` 는 카카오 분류의 `>` 구분(형식)만 본다 | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram · 배포 flowchart · 「여러 사용자 · 여러 대일 때」 · 고르지 않은 안이 있다. 다만 다음이 빠졌다: `templates/design.md` 의 **Goals / Non-Goals** 절, 머리말의 D-MMDD-NN, proposal 의 Capabilities · Impact 절 | ⚠️ | Goals / Non-Goals 를 더한다(proposal 「범위 밖」을 옮겨도 된다) |
| B3-3 | 시퀀스의 실패 길 | 「다른 서버가 맡음 → 기다림 · 시간 초과」와 「카카오 오류 → 맡음 풀고 저장 안 함」이 그림에 없다. search 갈래 하나로만 보인다 | ⚠️ | `alt` 로 두 길을 더 그린다 |
| B3-4 | 공개 저장소 | 키 해시 · 인증서 지문은 공개 인증서에서 나온 값이다. 키 저장소와 비밀번호는 열지 않았다고 적혀 있다. 키 값은 문서에 없다 | ✅ | — |
| B4-1 | 설계 ↔ 요구 | 결정 1~8 이 ADDED 6 · MODIFIED 5 와 하나씩 맞고, 코드 흐름(`routeFor` 의 확인 순서, `PlaceButton` 의 알림 → 찾기)도 같다 | ✅ | — |
| B4-2 | 미확인 규격을 SHALL 로 적음 | `android-app` 델타가 「다른 키가 오면 다시 초기화」를 요구로 적는다. design 은 실행 중 다시 초기화하는 것과, 같은 패키지를 여러 카카오 앱에 등록하는 것을 「미확인 — 사람 몫」으로 둔다. AN-E · 실제 키 시험(tasks 4.5 · 4.7)은 끝나지 않았다 | ⚠️ | 실제 키로 확인한 결과를 record 에 남긴다. 안 되면 요구를 고친다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 12:33 · 단계 all · 모델 opus · 138초 · docs=916a53a2090598f0 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
