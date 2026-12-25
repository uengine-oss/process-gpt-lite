# 작업 — android-nav-direct-route

갈래 A(곧바로 구현, 스펙 · 설계는 구현 뒤 역으로). #299(android-context-app-links) 위에 있다 — #299 다음에 병합.

## 0. 조사

- [x] 0.1 티맵 · 카카오내비 좌표 길 안내의 공식 규격 · SDK · 키 요구(웹 조사 + 직접 대조) — design 「근거」, 미확인 표시
- [x] 0.2 회사별 키로 되는 길(실행할 때 넣는 키 · URL) 확인 → 한계(휴대폰에 건네지는 앱 키 · 카카오내비 등록)를 물음 → 사용자 결정 Q1 (가) · Q2 (가)(design 「회사별 키의 한계와 정한 것」)
- [x] 0.3 기존 구현 조사 — 1차 장소 판단 · 맡기 · 답(place.js), weigh.js, 회사 비밀값(googleClient.js · vault.js), 다리 · NavApps, SQL 번호(필요 없음)

## 1. 서버

- [x] 1.1 회사 지도 키(`lib/mapKeys.js`) — 보관함 회사 몫 · 쓰기만 · 30초 캐시 · 관리자 경로 `/agenda/map-keys`
- [x] 1.2 카카오 로컬 검색 · 「1번이 맞나」 판단(첫 글자 확률 → JSON) · 기준값(스킬 `route`) — `lib/agenda/route.js`
- [x] 1.3 약속 · 검색어마다 한 번(`place_nav.routing` 맡기 → `routes` 결과, 기다리기 · 이어받기 · 상한), 실패는 저장 안 함
- [x] 1.4 `POST /agenda/:id/route` — 409 route_off · route_mine_off · route_app_off, 앱 키는 티맵 · 카카오내비 누름에만
- [x] 1.5 고른 곳 `answerPlace {pick}` — 서버가 찾아 둔 후보에서만(400 bad_pick), Home `nav.dest`
- [x] 1.6 사람의 설정 `route` · `routeTold`(saveRoute), 티맵 · 카카오내비 nav 는 키가 있을 때만
- [x] 1.7 `.env.example` `PRO_AGENDA_ROUTE` · `PRO_KAKAO_LOCAL_URL`, SKILL.md 9절

## 2. 웹

- [x] 2.1 PlaceButton — 처음 한 번 알림(계속 · 끄고 검색으로), 찾는 중, 「어느 곳인가요?」, 티맵 · 카카오내비, 검색 열기로 돌아감
- [x] 2.2 설정 › 계정 › 연결 「바로 길 안내」 줄 · 길 안내 앱 선택지, 설정 › 시스템 설정 「지도 키 · 바로 길 안내」(관리자 — 카카오내비 등록: 패키지 이름 · 정식 앱 키 해시 · 디버그 안내)
- [x] 2.3 영어 사전

## 3. Android 앱(0.3.2)

- [x] 3.1 `openRoute` · `navKeyHash` 다리, 허용 목록 · 값 검사 · 공식 꼴 링크는 순수 함수(NavApps), 카카오내비는 공식 SDK(KakaoNavi)
- [x] 3.2 매니페스트 `<queries>`(티맵 · 카카오내비 · apis.openapi.sk.com), SDK 의 카카오톡 패키지 빼기, 새 권한 없음

## 4. 시험

- [x] 4.1 RT-U 서버 단위 · RT-W 페이지 모듈 · 약속 단위 회귀
- [x] 4.2 RT-I 실제 DB(두 서버 · 기다리기 · 이어받기 · 고른 곳 · 카카오 오류 · 회사 키 보관함 · 설정)
- [x] 4.3 AN-J NavAppsTest(바로 길 안내 3)
- [x] 4.4 F-RT Playwright(1280 · 390 · 밤 · 영어) 5/5
- [ ] 4.5 AN-E 에뮬레이터 — 다섯 번 시도, 과부하 · 잠금 대기로 끝내지 못함(record 「에뮬레이터 시험」). 실제 앱 흐름은 데모 녹화로
- [x] 4.6 RT-M 실제 모델 정확도 11/12(오케스트레이터 · 회사 게이트웨이, 틀린 곳으로 바로 연 것 0)
- [ ] 4.7 실제 키 · 실제 앱(사람 몫): 카카오 REST 키로 실제 검색, 실제 티맵 · 카카오내비 · 네이버 지도 · 카카오맵에서 열림, 카카오내비 등록(패키지 · 키 해시), 실행 중 키 바꾸기

## 5. 문서 · 검수

- [x] 5.1 스펙 델타(context-app-links ADDED 6 · MODIFIED 4, android-app MODIFIED 1) · design.md
- [x] 5.2 spec-check → 고치기(09:03 고칠 것 3 → 09:26 0)
- [x] 5.3 영상 두 편(데모 i6jbc3bxtss · 구현 설명 V9oVOHa45fY), 제작 파일 삭제
- [x] 5.4 push → PR(#299 다음에 병합) — review-request 는 #299 archive 뒤(record 「검수 요청 · PR」)
