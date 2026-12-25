# ADR: 바로 길 안내 — 장소 글은 회사 키로 카카오 검색에서 찾고, 모델은 1번이 맞는지만 판단하며, 앱은 공식 꼴로만 연다

- 상태: 채택 · 2026-12-19 (갈래 A — 곧바로 구현, 이 문서는 구현 뒤 역으로 씀)
- 결정 기록: 사용자 결정 2026-12-19(record.md 「요청」 — 회사마다 자기 키 · 처음 한 번 알림 · 분명하면 바로, 애매하면 후보 3개 중 고르기, 그리고 구현 뒤 물은 Q1 (가) 휴대폰용 키는 누름에만 · Q2 (가) 관리 화면 안내 — 「회사별 키의 한계와 정한 것」). 나머지는 구현자의 위임 판단
- 고치는 change: `lite/android-context-app-links`(#299, 미병합 — 이 가지는 그 가지 위에 있음. #299 다음에 병합)
- 스펙: `context-app-links` ADDED 6 · MODIFIED 4(「가는 곳이 있는 약속에는 「길 안내」가 있다」 · 「장소가 분명하지 않으면 링크를 만들지 않고 묻는다」 · 「길 안내 앱은 사람이 고른다」 · 「길 안내는 약속의 글을 검색어로만 건넨다」), `android-app` MODIFIED 1(「앱은 정해 둔 길 안내 앱만 연다」)
- 작업 보드: change `android-nav-direct-route` · 가지 `feat/android-nav-direct-route`

## Context

#299 는 「길 안내」를 네이버 지도 · 카카오맵 · 휴대폰에 맡기기의 **검색 열기**로만 냈다(design 결정 1 · 9, 사용자 결정 2026-12-17 Q1 (가)). 사람은 검색 결과에서 곳을 골라 길찾기를 한 번 더 눌러야 했고, 많이 쓰는 티맵은 공식 검색 규격이 없어 빠졌다. 2026-12-19 대시보드 피드백 「티맵과 바로길안내도 진행해」로 2차를 한다.

이미 있는 것(이 change 가 다시 쓰는 것):
- 장소 판단(`server/lib/agenda/place.js`) — 모델이 「찾아 갈 곳 · 가는 곳 없음 · 어디인지 모름」을 판단하고 `go` · `ask` 단추를 낸다. 판단 결과와 사람의 답은 `pro_agenda_items.place_nav`(SQL 088, jsonb)에 키별로 쓴다.
- 「첫 글자 확률 → JSON 대체」(`server/lib/agenda/weigh.js` `weighOptions`), DB 맡기(조건부 update) · 이어받기, 「SQL 전 조용히」(`placeMissing` · `placeAbsent`).
- 「어디로 안내할까요?」 답(`answerPlace` — `place_nav.people[<사람>]`), 사람마다의 길 안내 앱(`pro_profile.agenda.nav`).
- 회사 비밀값 저장 — 회사 Google OAuth 클라이언트(`server/lib/googleClient.js`): 보관함(`server/lib/vault.js`, 봉투 암호화)의 회사 몫 주체(`companySubject` — 테넌트 id 에서 만든 UUID), 관리자만, 쓰기만(다시 보이지 않음).
- 앱(`android/`): 다리 `navApps` · `openNav` · `openNavStore`, 허용 목록과 링크 생성은 순수 함수(`NavApps.kt`, JVM 시험), 매니페스트 `<queries>`. 판 0.3.1.

## 근거 — 좌표 길 안내 규격 조사(2026-12-19)

공식 = 그 업체 · 플랫폼의 개발자 문서. 미확인 = 공식 문서에서 찾지 못함.

| 앱 · 서비스 | 꼴 | 키 · 어디에 | 근거 | 상태 |
|---|---|---|---|---|
| 티맵 — 앱 연동 URL | `https://apis.openapi.sk.com/tmap/app/routes?appKey=&goalname=&goalx=(경도)&goaly=(위도)` (선택: `startx` · `starty` · `referrer` · `guideoption` 등) | SK open API 앱 키 — **주소 안에**(실행할 때 넣음) | [TMAP API 「길안내 (경로 요약으로 진입)」](https://tmapapi.tmapmobility.com/main.html#webv2/sample/webSample61): 「모바일에서 목적지 좌표를 가지고 Tmap을 실행하여 바로 길안내를 수행하는 기능」, `appKey` · `goalname` · `goalx` · `goaly` 필수 | 공식. 티맵이 없을 때의 동작 · 좌표계 이름은 문서에 없음(예시값은 WGS84 경위도) |
| 티맵 — Android SDK | `TMapTapi.setSKTMapAuthentication(키)` → `invokeRoute(이름, 경도, 위도)` · `invokeNavigate(…)` | 앱 키를 **실행할 때 문자열로** | [TMapTapi 문서](https://tmapapi.tmapmobility.com/main.html#android/docs/androidDoc.TMapTapi): 「1회 요청으로 앱을 실행하는 동안은 인증이 유효」, 패키지 공개 `<package android:name="com.skt.tmap.ku"/>` 필요 | 공식(jar 배포, V1.77 2025-07). 패키지 · 서명 등록 요구는 문서에 없음 |
| 티맵 — `tmap://route?goalname=&goalx=&goaly=` | 키 없음 | 커뮤니티 글 · 개인 블로그뿐 | 미확인(비공식) |
| 티맵 — 쿼터 | 「TMAP 연동」 Free 10,000건/일(앱 키 단위) | [SK open API 요금](https://openapi.sk.com/products/calc?svcSeq=4&menuSeq=5) | 공식 |
| 카카오내비 — Android SDK | `NaviClient.navigateIntent(Location(이름, x=경도, y=위도), NaviOption(coordType = WGS84))` | 네이티브 앱 키 — `KakaoSdk.init(context, 키)` **실행할 때 문자열로**. 그 카카오 앱에 Android 플랫폼(패키지 이름 + 키 해시) 등록 | [카카오내비 Android](https://developers.kakao.com/docs/ko/kakaonavi/android): 「네이티브 앱 키 정보 등록」, 출발지는 현재 위치만, SDK 2.8.4 부터 미설치면 설치 페이지. [앱 설정](https://developers.kakao.com/docs/ko/android/getting-started): 「Kakao SDK for Android는 키 해시가 등록된 네이티브 앱만 사용」 | 공식. 실행 중 다른 키로 다시 초기화 · 같은 패키지 이름을 여러 카카오 앱에 등록은 문서에 없음(미확인) |
| 카카오내비 — JavaScript SDK | `Kakao.Navi.start({name, x, y, coordType: 'wgs84'})` | JavaScript 키 + 「JavaScript SDK 도메인」 등록 | [카카오내비 JS](https://developers.kakao.com/docs/ko/kakaonavi/js) | 공식(회사마다 Lite 도메인 등록 필요 — 쓰지 않음) |
| 카카오내비 — SDK 없는 스킴 | `kakaonavi-sdk://navigate?…` (SDK 안에서 만드는 꼴) | — | 공개 문서 없음 | 미확인 — 쓰지 않음 |
| 카카오내비 — 쿼터 | 길 안내 30,000건/일(앱 단위) | [쿼터](https://developers.kakao.com/docs/ko/getting-started/quota) | 공식 |
| 카카오 로컬 키워드 검색 | `GET https://dapi.kakao.com/v2/local/search/keyword.json?query=&size=` → `documents[].id · place_name · category_name · road_address_name · address_name · x(경도) · y(위도)` | REST API 키 — 머리글 `Authorization: KakaoAK {키}`(서버에서) | [카카오맵 REST API](https://developers.kakao.com/docs/ko/kakaomap/rest-api): 키워드 검색. 「카카오맵」 사용 설정 ON 필요. 100,000건/일(첫 앱만 무료) | 공식 |
| 네이버 지도 — 내비게이션 | `nmap://navigation?dlat=&dlng=&dname=&appname=` | 없음(`appname` = applicationId) | [NAVER Cloud 「지도 앱 연동 URL Scheme」](https://guide-gov.ncloud-docs.com/docs/naveropenapiv3-maps-url-scheme-url-scheme): `slat` · `slng` 생략 시 「사용자의 현 위치 사용」 | 공식 |
| 카카오맵 — 장소 · 좌표 · 길찾기 | `kakaomap://place?id=` · `kakaomap://look?p=위도,경도` · `kakaomap://route?sp=&ep=&by=car` | 없음 | [Kakao 지도 Android URL Scheme](https://apis.map.kakao.com/android_v2/docs/api-guide/urlscheme/): 셋 다 있음. `route` 의 `sp` 생략 가능 여부는 문서에 없음(#299 조사 때 `sp` 없는 `route` 가 도착지를 못 잡는다는 2026-07 버그 보고) | 공식 · `sp` 생략 미확인 |
| 휴대폰 지도 앱 | `geo:0,0?q=위도,경도(이름)` | 없음 | [Android 공통 인텐트](https://developer.android.com/guide/components/intents-common) | 공식 |

## Decisions

### 1. 좌표는 서버가 회사 키로 카카오 로컬 검색에서 찾는다 — 모델은 좌표를 만들지 않는다

장소 글(또는 그 사람이 저장한 답)을 그대로 카카오 로컬 키워드 검색에 보내 후보(이름 · 주소 · 분류 · 좌표 · 카카오 곳 id)를 받는다. 카카오에 가는 것은 그 검색어 하나다(제목 · 메모 · 사람 · 위치 없음). 서버는 검색어가 지금의 장소 글이거나 그 사람이 지금의 장소 글에 저장한 답일 때만 받는다(그 밖은 400 `not_this_place` — 약속과 상관없는 글을 회사 키로 찾게 하지 않음, 독립 검증 A3-1). 그래서 「이 곳으로 안내」는 바로 길 안내가 있을 때 답을 먼저 저장한 뒤 찾는다(앱 안의 열기는 사람의 누름과 떨어져도 되므로 기다려도 됨). 키는 서버에서만 머리글로 쓴다(`server/lib/agenda/route.js` `searchPlaces`). Process GPT 본판 · 이 저장소에 장소 검색 · 지오코딩 구현은 없었다(`dapi.kakao` · `geocod` 검색 — 독립 검증 B1-3).

**고르지 않은 안:**
- 모델이 주소 · 좌표를 만들기 — 지어낸 좌표를 막을 수 없다(#299 결정 1 과 같은 까닭).
- 앱(휴대폰)이 카카오를 직접 부르기 — REST 키가 휴대폰에 가야 하고, 「한 번만 찾기」를 서버 사이에서 지킬 수 없다.
- 네이버 지오코딩 — 주소 꼴만 받아 「강남역 스타벅스」 같은 장소 이름을 못 찾는다. 키도 따로다.
- 사람의 위치(`pro_profile.lat · lon`)를 검색 중심(`x` · `y`)으로 — 검색은 좋아지지만 사람의 위치가 카카오로 가는 새 흐름이다. #299 스펙 「사람의 위치 · 좌표도 건네지 않고」를 지켜 쓰지 않았다(후보 셋 중 고르기가 그 몫을 한다).

### 2. 누를 때 찾는다 — 처음 한 번 알린 뒤에만 장소 글이 카카오로 간다

사용자 결정(처음 바로 길 안내를 쓸 때 한 번 알림)을 지키려고, 찾기는 Home 을 볼 때 뒤에서 하지 않고 **사람이 「길 안내」를 눌러 알림에서 「계속」한 뒤** 그 누름에서 한다(`POST /api/agenda/:id/route`). 알림은 화면만이 아니라 서버도 지킨다 — `routeTold` 가 없는 사람의 요청은 카카오에 묻기 전에 409 `route_untold`, 「계속」은 그 저장이 끝난 뒤 찾는다(독립 검증 A1-3 · B3-1). 다리의 앱 열기는 사람의 누름과 떨어져도 막히지 않으므로(Android 앱 안 — Chrome intent 의 제약이 없음) 1~3초 기다려도 된다. 찾은 결과는 약속 · 검색어마다 DB 에 남아 다음 누름(누구든)은 기다리지 않는다. Home 의 `nav.dest` 로 이미 찾은 곳을 주어 네이버 지도 · 카카오맵 · 휴대폰에 맡기기는 서버에 다시 묻지 않고 연다.

**고르지 않은 안:**
- Home 을 볼 때 뒤에서 미리 찾기(#299 장소 판단처럼) — 알림을 보기 전에 장소 글이 카카오로 가고, 누르지 않을 약속까지 쿼터 · 모델 비용을 쓴다.
- 알림 없이 회사 설정만으로 — 사용자 결정에 어긋난다.

### 3. 모델은 「검색 결과 1번이 그 곳인가」만 판단하고, 서버는 기준값만 적용한다

세 보기(첫 결과 · 후보 중 고름 · 없음)의 확률을 `weighOptions`(첫 글자 확률 → JSON)로 받는다. 모델에는 제목 · 검색어(주소는 도메인만) · 후보의 이름 · 분류 · 주소(처음 5개)만 보낸다. 서버 규칙(스킬 `agenda-reminders` 의 `rules.json` `route`, 질문 `prompts/route.md`): 첫 결과 ≥ `firstMin` 0.7 → 바로, 없음 ≥ `noneMin` 0.6 → 1차의 검색 열기, 그 밖 → 후보 3개 중 사람이 고름. 판단을 받지 못하면 고르기(추측하지 않음). `firstMin` 을 장소 판단(0.6)보다 높게 둔 것은 틀린 곳으로 바로 여는 것이 한 번 더 누르는 것보다 비싸기 때문이다(실제 모델 시험 RT-M 이 `wrongGo` 를 따로 센다).

**고르지 않은 안:**
- 늘 1번으로 — 「스타벅스」 같은 글이면 다른 지점으로 안내한다.
- 늘 고르기 — 분명한 곳에도 한 번 더 누르게 되어 「바로」의 뜻이 없다(사용자 결정: 분명하면 바로).
- 이름 · 주소 글자 맞추기(정규식 · 낱말) — 저장소 원칙 위반, 「한우정」과 「한우정 수원점」의 지역 차이를 못 가린다.

### 4. 결과는 약속 · 검색어마다 한 번 — `place_nav` 의 새 키, SQL 없음

`place_nav.routing[<검색어>]`(맡은 때)와 `place_nav.routes[<검색어>]`(`{state, cands, n, p, by, model, at}`)를 #299 의 맡기 방식(조건부 update)으로 쓴다. 다른 서버는 `routes` 가 생기기를 `waitMs`(12초)까지 0.4초마다 읽어 기다리고, 없으면 그 누름은 검색 열기다. 맡은 서버가 멈추면 `claimSec`(30초) 뒤 이어받는다. 한 번 전체는 `min(waitMs, claimSec − 5초)` 안에 끝낸다. 카카오가 안 된 결과는 저장하지 않는다(다음 누름이 다시). 모든 쓰기는 그 키만 `||` 로 바꾼다 — 판단 · 사람들의 답 · 지금 쓰이는 다른 검색어의 결과는 그대로이고, 더는 쓰이지 않는 검색어의 결과만 아래처럼 지운다.

남기는 결과는 지금 쓰이는 검색어(지금의 장소 글 · 사람들의 지금 답)의 것뿐이다 — 결과를 쓸 때 같은 update 안에서 그 밖의 키를 지운다(답을 바꾸면 옛 답의 결과가 쌓이지 않음, 독립 검증 B3-2). 사람마다 새 찾기는 서버 프로세스마다 한 시간에 `route.perHour`(30)번까지 — 넘으면 검색 열기(장소 판단의 `judges` 처럼 프로세스마다의 안전망, 실제 상한은 「장소 글이나 내 답만」이 정함).

열이 이미 jsonb(`place_nav`, SQL 088)라 **새 SQL 은 없다**(deploy.json 없음). 088 전의 DB 에서는 맡기에서 42703 이 나 `placeMissing` 이 한 번 경고하고 그 누름은 검색 열기다(#299 와 같은 경로).

**고르지 않은 안:** 새 테이블(검색 결과 캐시) — 약속과 함께 지워져야 하고 같은 행의 사람별 답과 함께 쓰인다. #299 결정 7 과 같은 까닭으로 같은 칸에 둔다. 서버 메모리 캐시 — 여러 서버 · 재시작에서 다시 찾는다.

### 5. 고른 곳은 1차 답의 자리에, 좌표는 서버의 것

「어느 곳인가요?」에서 고르면 `POST /api/agenda/:id/place {pick: <후보 id>, query}` — 1차 `answerPlace` 의 세 번째 갈래다. 서버는 그 검색어의 `routes` 후보에서 그 id 를 찾아 `people[<사람>].pick = {q, id, name, addr, lat, lon}` 로 쓴다. 페이지가 좌표를 보내지 않으므로 다른 좌표를 넣을 수 없다(없는 id 는 400 `bad_pick`). 장소 글이 바뀌면 1차 답처럼 쓰지 않는다. 같은 글로 다시 답해도 고른 곳은 남는다(「이 곳으로 안내」와 「어느 곳」이 한 누름에서 이어질 때의 순서 문제를 막음).

### 6. 회사 지도 키 — 보관함(쓰기만), REST 키는 서버 밖으로 나가지 않음, 앱 키는 누름에만

키 셋(`kakaoRest` · `tmap` · `kakaoNative`)을 `googleClient.js` 와 같은 회사 몫 보관함에 `apikey` 종류 · 키마다 한 site(`map-kakao-rest` 등)로 둔다(`server/lib/mapKeys.js`). 보관함에 회사 키를 두고 읽는 일(캐시 · 저장 · 지우기)은 Home 배경 사진 사이트 키(`server/lib/background/service.js` — Unsplash · Pexels)와 같은 일이라 `server/lib/companyKeys.js` 하나로 묶고 두 기능이 함께 쓴다(독립 검증 B1-1 — 같은 일을 하는 두 번째 구현을 만들지 않음, 배경 시험 5/5 · 22 그대로 통과). 화면(`MapKeysAdmin.vue`)은 키 셋 · 등록 안내가 달라 `BackgroundAdmin.vue` 와 따로 둔다. 관리 화면(`src/components/MapKeysAdmin.vue`, 설정 › 시스템 설정)은 「저장됨 · 날짜」만 보인다. 관리자 판정은 기존 `team.isAdmin`. 경로는 `routes/agenda.js` 의 `/agenda/map-keys`(새 서버 파일 · `server/index.js` 변경 없음).

- 카카오 REST 키: 서버의 카카오 요청 머리글에만. 응답 · 기록 · 오류 글에 없음(시험 RT-U-02 · 09 · RT-I-04 · 05 · F-RT-01 · 02).
- 티맵 · 카카오 네이티브 앱 키: **업체 규격이 휴대폰에서 쓰게 한 키**라(아래 「회사별 키의 한계와 정한 것」 Q1 (가) — 「API 응답에 키 금지」의 유일한 예외) 그 앱으로 누른 그 회사 사람의 `POST /api/agenda/:id/route` 응답에만 `key` 로 담는다. 페이지는 그 누름에서 다리로 건네고 저장하지 않는다(`PlaceButton.vue` 의 지역 변수). Home · 설정 · 다른 앱의 응답에는 없다(F-RT-02 가 모든 응답을 확인).

### 7. 앱은 앱마다 공식 꼴로 연다 — 티맵은 공식 URL, 카카오내비는 공식 SDK

`openRoute({app, name, lat, lon, id?, key?})`(`MainActivity` 다리 → `NavApps.checkRoute` → `NavLauncher.openRoute`). 허용 목록 · 값 검사 · 링크 생성은 순수 함수(`NavApps.kt`, JVM 시험 AN-J 8).
- 네이버 지도: `nmap://navigation`(현재 위치 → 도착지). 카카오맵: `kakaomap://place?id=`(찾은 곳의 장소 화면 — `sp` 없는 `route` 는 공식 문서에 없고 #299 조사의 버그 보고가 있어 쓰지 않음, 길찾기는 한 번 더). 휴대폰에 맡기기: `geo:0,0?q=위도,경도(이름)`.
- 티맵: 공식 앱 연동 URL 을 브라우저로(티맵 설치 확인 뒤). TMapTapi SDK(jar)를 넣지 않은 까닭 — 같은 앱 키를 휴대폰에서 쓰는 것은 같고, 저장소에 바이너리 jar 를 더하지 않으며, URL 은 키 · 도착지가 공식 문서 그대로다.
- 카카오내비: 공식 SDK `com.kakao.sdk:v2-navi:2.26.0`(카카오 저장소를 `com.kakao.sdk` 그룹으로만 settings 에 더함). 누를 때 그 키로 `KakaoSdk.init`, 키가 바뀌면 다시 하고 `NaviClient()` 를 새로 만든다(`NaviClient.instance` 는 처음 키를 붙잡음 — SDK 클래스를 열어 확인). SDK 안의 `kakaonavi-sdk://` 를 직접 만들지 않는다(공개 문서 없음).
- 매니페스트: 티맵 · 카카오내비 패키지, `apis.openapi.sk.com` 을 여는 브라우저를 더하고, SDK 가 더하는 카카오톡 패키지 셋은 `tools:node="remove"` 로 뺐다(U+ 카카오내비 · https 보기는 SDK 의 설치 확인 · 설치 페이지에 필요해 둠). 새 권한 없음(병합된 매니페스트 확인). 판 0.3.2(versionCode 5).

### 8. 알림 · 끄기는 사람마다, Android 앱 밖과 옛 앱은 1차 그대로

`pro_profile.agenda` 에 `route`(켜고 끔, 기본 켬) · `routeTold`(알림 본 때)를 jsonb 병합으로 둔다(`store.js` `saveRoute` — 약속 알림 설정 · 길 안내 앱을 지우지 않음). `prefs.route = {can, on, told, apps}`. 페이지는 `canRoute`(다리에 `openRoute` 가 있는가 — 0.3.2+)일 때만 바로 길 안내를 쓰고, 그 밖(PC · 브라우저 · 0.3.1 이하)은 1차의 검색 · 「지도에서 보기」 그대로다. 티맵 · 카카오내비를 골랐는데 이번 누름이 검색 열기로 돌아가야 하면(없음 · 카카오 오류) 「티맵은 정확한 곳을 찾았을 때만…」과 검색 앱 고르기를 보인다.

## 회사별 키의 한계와 정한 것(사용자 결정 2026-12-19)

- **티맵**: 회사마다 자기 키로 된다(URL 에 실행할 때 넣음). 대신 그 키가 **휴대폰에 건네지고**(누름의 응답 → 다리 → 브라우저 주소), 브라우저 방문 기록에 남는다. 그 키로 할 수 있는 일은 그 회사의 「TMAP 연동」 쿼터(무료 10,000건/일)를 쓰는 것이다. SDK 를 써도 키는 휴대폰에 있어야 한다 — 서버에만 두는 길은 공식 규격에 없다.
- **카카오내비**: 회사마다 자기 키로 되지만 **회사마다 자기 카카오 앱에 이 앱의 패키지 이름(`org.uengine.pgptpro`)과 배포 서명의 키 해시를 등록해야** 한다(공식). 앱의 서명 키를 바꾸면 모든 회사가 다시 등록해야 한다. 같은 패키지 이름을 여러 회사의 카카오 앱에 등록할 수 있는지, 실행 중 다른 키로 다시 초기화해도 되는지는 공식 문서에 없다(미확인 — 실제 키로 사람이 확인할 몫).
- **카카오 REST 키**: 서버에서만 쓴다. 회사의 카카오 앱에서 「카카오맵」 사용 설정을 켜야 하고, 무료 쿼터는 개발자 계정의 첫 앱만이다.

**Q1 (가) 이대로** — 「키를 화면 · 기록 · API 응답에 내보내지 않는다」의 예외는 휴대폰용 클라이언트 키 둘(티맵 앱 키 · 카카오 네이티브 앱 키)뿐이다. 업체 규격상 휴대폰이 쓰는 키라 그 앱으로 누른 그 회사 사람의 앱에 그 누름의 응답으로만 건네고, Home · 설정 · 관리 화면 응답에는 없으며, 앱은 저장하지 않는다(결정 6). 카카오 REST 키는 서버 밖으로 나가지 않는다. 스펙 「회사 지도 키는 관리자만…」이 이 예외를 적는다. 고르지 않은 안: (나) 티맵 · 카카오내비를 빼고 셋의 바로 길 안내만 — 키는 휴대폰에 가지 않지만 요청의 중심인 티맵이 다시 빠진다.

**Q2 (가) 관리 화면 안내** — 시스템 설정의 카카오 네이티브 앱 키 칸이 등록할 값을 보인다: 패키지 이름 `org.uengine.pgptpro`, 정식 릴리스 키의 키 해시 `7WJRjZs46H47hzf4ak5KWjCjIek=`(카카오 키 해시 = 서명 인증서 SHA-1 의 base64. 정식 키 인증서 SHA-256 `DC:F0:83:75:8B:C6:EC:F4:7D:DC:34:49:53:3E:28:17:F6:10:C2:FB:F0:F9:8E:32:98:1C:2C:21:3A:7C:2F:EC` — 정식 키로 서명한 APK `ProcessGPT-Lite-android-0.3.0.apk` 에 `apksigner verify --print-certs` 로 SHA-1 `ed62518d…a321e9` 를 읽어 만들었다. 키 저장소 · 비밀번호는 열지 않았다). 개발용(디버그) 앱은 서명 키가 달라 키 해시가 다르다 — Android 앱 안에서 이 화면을 열면 그 앱의 키 해시(`navKeyHash`)도 보이고, 정식 앱과 다르면 그렇게 말한다. 정식 서명 키를 바꾸면 이 값(`MapKeysAdmin.vue` `RELEASE_KEY_HASH`)도 함께 바꾼다. 고르지 않은 안: (나) 정식 서명 전까지 카카오내비 빼기 — 정식 키가 이미 있어 필요 없다.

## 그림

### 구조

```mermaid
classDiagram
  class Route["lib/agenda/route.js"] {
    <<module>>
    +routeRules(skill) rules
    +routeOn(rules, place) bool
    +routeInfo(prefs) can_on_told_apps
    +searchPlaces(words, key) cands
    +routeState(item, words, cands) text
    +judgeRoute(item, words, cands) weights
    +decideRoute(p, rules) go_pick_search
    +pressOf(found) press
    +lookUp(item, words) found
    +routeFor(viewer, id, query_app) press_key
  }
  class Place["lib/agenda/place.js"] {
    <<module>>
    +navOf(item, user) nav_dest
    +knownDest(pn, mine, words) dest
    +answerPlace(viewer, id, query_none_pick) nav
  }
  class Weigh["lib/agenda/weigh.js"] {
    <<module>>
    +weighOptions() weights
  }
  class CompanyKeys["lib/companyKeys.js"] {
    <<module>>
    +companyKey(site) key_savedAt
    +saveCompanyKey(site, key)
    +removeCompanyKey(site)
  }
  class MapKeys["lib/mapKeys.js"] {
    <<module>>
    +mapKey(which) key
    +mapKeysInfo() saved_savedAt
    +saveMapKeys(body, by)
    +removeMapKey(which, by)
  }
  class Vault["lib/vault.js · googleClient.companySubject"] {
    <<module>>
  }
  class Store["lib/agenda/store.js"] {
    <<module>>
    +prefsOf(user) nav_route_routeTold
    +saveNav(viewer, nav, apps)
    +saveRoute(viewer, route_told)
  }
  class Routes["routes/agenda.js"] {
    <<module>>
    +POST route(id)
    +POST place(id) pick
    +GET_PUT prefs() route
    +GET_PUT_DELETE map-keys() admin
  }
  class PlaceButton["src/components/PlaceButton.vue"] {
    <<component>>
    +find(app, query)
    +choose(cand)
    +goOn() searchOnly()
  }
  class Admin["MapKeysAdmin.vue · AgendaSettings.vue"] {
    <<component>>
  }
  class NavLink["src/navLink.js"] {
    <<module>>
    +canRoute(bridge) bool
    +openRoute(app, dest, key) outcome
  }
  class Bridge["MainActivity.Bridge"] {
    <<android>>
    +openRoute(json)
    +navKeyHash()
  }
  class NavApps["NavApps.kt"] {
    <<android>>
    +ROUTE five
    +checkRoute(json) Route
    +routeLinkFor(route, appId) uri
  }
  class KakaoNavi["KakaoNavi.kt"] {
    <<android>>
    +open(activity, route)
    +keyHash(ctx)
  }
  Routes --> Route
  Routes --> Place : pick
  Routes --> MapKeys : admin
  Routes --> Store
  Route --> Weigh
  Route --> MapKeys : kakaoRest · tmap · kakaoNative
  Route --> Place : searchWords · destOf · placeMissing
  MapKeys --> CompanyKeys
  CompanyKeys --> Vault
  PlaceButton --> NavLink
  Admin --> Routes
  NavLink --> Bridge
  Bridge --> NavApps
  Bridge --> KakaoNavi
```

### 흐름 — 처음 바로 길 안내

```mermaid
sequenceDiagram
  participant P as 사람(Android 앱 0.3.2)
  participant W as Lite 웹(PlaceButton)
  participant S as Lite 서버(route.js)
  participant D as PostgreSQL(place_nav)
  participant K as 카카오 로컬
  participant M as 판정 모델
  participant A as 앱 다리(NavApps · KakaoNavi)
  participant X as 티맵 · 카카오내비 · 지도 앱
  P->>W: 「길 안내」 → (앱 고름)
  opt prefs.route.told 없음
    W-->>P: 「바로 길 안내」 알림(아직 아무것도 보내지 않음)
    alt 계속
      P->>W: 계속 → PUT prefs {routeTold}
    else 끄고 검색으로 열기
      P->>W: PUT prefs {route: false} → openNav(검색어) — 1차
    end
  end
  W->>S: POST /agenda/:id/route {query, app}
  alt 내가 고른 곳 · 찾아 둔 결과
    S->>D: 읽기만
  else 처음
    S->>D: 맡기 routing[검색어](조건부 update)
    S->>K: 검색어 하나(머리글: 회사 키)
    K-->>S: 후보(이름 · 주소 · 분류 · 좌표 · id)
    S->>M: 제목 · 검색어 · 후보 → 첫 결과 · 후보 중 · 없음
    S->>D: routes[검색어] = 결과(그 키만)
  end
  S-->>W: go {dest} · pick {cands} · search (+ 티맵 · 카카오내비면 key)
  alt go
    W->>A: openRoute {app, name, lat, lon, id, key}
    A->>X: 공식 꼴(nmap navigation · kakaomap place · geo · TMAP 앱 연동 URL · 카카오 SDK)
  else pick
    W-->>P: 「어느 곳인가요?」 셋
    P->>W: 하나 고름
    W->>S: POST /agenda/:id/place {pick, query} → people[나].pick
    W->>A: openRoute(고른 곳)
  else search
    W->>A: openNav {app, query} — 1차
  end
```

### 배포

```mermaid
flowchart LR
  subgraph Phone["휴대폰"]
    App["Lite Android 앱 0.3.2<br/>Bridge · NavApps · KakaoNavi(카카오 SDK)"]
    Tmap["티맵"]
    KNavi["카카오내비"]
    Maps["네이버 지도 · 카카오맵 · geo"]
    Browser["브라우저"]
  end
  subgraph Lite["Lite 서버(기존)"]
    Api["routes/agenda.js"]
    RouteJs["lib/agenda/route.js"]
    Keys["lib/mapKeys.js"]
  end
  subgraph Db["Supabase PostgreSQL(기존)"]
    Col["pro_agenda_items.place_nav<br/>routes · routing · people.pick"]
    VaultT["pro_vault_items(회사 몫)"]
    Prof["pro_profile.agenda<br/>route · routeTold"]
  end
  Kakao["카카오 로컬 API"]
  Model["판정 모델(기존)"]
  SK["SK open API<br/>tmap/app/routes"]
  App -->|POST route| Api
  Api --> RouteJs
  RouteJs --> Keys --> VaultT
  RouteJs -->|검색어 · KakaoAK| Kakao
  RouteJs --> Model
  RouteJs --> Col
  Api --> Prof
  App --> Maps
  App --> KNavi
  App --> Browser --> SK --> Tmap
```

새 서비스 · 파드 · SQL 없음. 바뀌는 것: 서버 코드 · 스킬 규칙(`route`) · 웹 · APK 0.3.2(카카오 SDK 의존성 +, APK 9.9MB), 끄는 스위치 `PRO_AGENDA_ROUTE=0`(`server/.env.example`), 바깥 의존(카카오 로컬 API · SK open API · 카카오 SDK — 회사 키가 있을 때만).

## 여러 사용자 · 여러 대일 때

- **상태**: 찾은 결과 · 맡음 · 고른 곳은 `place_nav`, 켜고 끔 · 알림 본 때는 `pro_profile.agenda`, 회사 키는 보관함 — 모두 DB. 서버 메모리에는 키 읽기 캐시(30초, 저장 · 지우기에서 바로 잊음)만. 회사 키를 바꾼 뒤 다른 서버는 30초 안에 새 키를 읽는다.
- **소유(임대)**: 약속 · 검색어마다 `routing[<검색어>]` 를 조건부 update 로 먼저 쓴 서버 하나가 찾는다. 기다리는 서버는 0.4초마다 읽기(12초까지) — 누름 하나당 최대 30번 가벼운 select.
- **비용의 상한**: 카카오 검색 · 모델 판단은 약속 · 검색어마다 한 번(성공한 것만 저장 — 카카오 오류는 다음 누름에서 다시). 검색어는 그 약속의 장소 글이나 사람의 저장한 답뿐이라, 약속 하나의 찾기는 「1 + 답을 바꾼 횟수」를 넘지 않고, 사람마다 프로세스마다 한 시간 30번의 안전망이 있다(서버 메모리라 서버가 N 대면 N×30 — 실제 상한은 검색어 제한이 정하고, 이 숫자는 같은 서버에서 되풀이되는 누름을 막는 안전망이다. 공유 저장소로 옮길 만큼의 위험은 아니라고 봤다 — 독립 검증 A3-1). 사람이 몇 명이 누르든, 같은 글을 몇 번 누르든 늘지 않는다. 고른 곳 · 분명한 곳은 Home 의 `dest` 로 서버에 다시 묻지 않는다. 카카오 오류가 이어지면 누를 때마다 다시 묻는다(그 사람의 한 시간 상한까지).
- **늘고 줄 때**: 무거운 일 없음(HTTP 하나 · 모델 호출 하나, 12초 상한). 작업 파드 불필요.
- **회사**: 키 · 결과 · 설정 모두 회사 범위. 회사마다 스킬 규칙으로 기준값을 바꾸거나 끈다.

## Risks / Trade-offs

- [앱 키가 휴대폰에 감] → 업체 규격상 피할 수 없다. 누름에만 · 그 앱에만 · 저장 안 함(사용자 결정 Q1 (가)).
- [카카오내비 등록 부담 · 서명 키] → 관리 화면이 패키지 이름과 정식 앱의 키 해시를 보이고, 디버그 앱은 다르다고 안내한다(사용자 결정 Q2 (가)). 서명 키를 바꾸면 회사들이 다시 등록해야 한다.
- [카카오맵은 「바로」가 아님] → 공식 문서에 출발지 없는 길찾기가 없어 장소 화면까지만 — 길찾기 한 번 더. 실기기에서 `route?ep=` 가 되면 바꿀 수 있다(사람 몫).
- [같은 이름의 다른 지점으로 바로 감] → `firstMin` 0.7, 판단 없으면 고르기, RT-M 의 `wrongGo` 를 지켜본다.
- [카카오 쿼터 · 장애] → 검색 열기로 돌아감(누름은 막히지 않음).
- [관리자가 지운 키가 다른 서버에서 30초 동안 쓰임] → 키 읽기 캐시(30초)의 한계. 지운 서버는 바로 잊는다. 급히 막아야 하면 업체 콘솔에서 키를 끊는다(독립 검증 B2-2).
- [#299 가 아직 병합 전] → 이 가지는 #299 위에 있다. #299 다음에 병합(PR 본문). 스펙 MODIFIED 는 #299 archive 뒤의 메인 스펙 기준.

## 결과

2026-12-19 구현 · 시험(증거 `e2e/README.md` · `e2e/results/`):
- 서버 단위 RT-U-01~11 · 페이지 모듈 RT-W-01~03 · 약속 단위 회귀 묶음 107/107(`unit.txt`). 부하 평균 84~197 일 때는 10초 fetch 시간 초과가 몇 개 났고 부하가 내려간 뒤 모두 통과.
- 실제 DB RT-I-01~06 6/6 + 1차 PL-I-01~06 6/6(`integration.txt`) — 두 서버 한 번 찾기 · 기다리기 · 30초 이어받기 · 고른 곳은 나에게만 · 옛 답의 결과 정리 · 카카오 거절/시간 초과는 저장 안 함(경고에 키 없음) · 회사 키는 보관함에 평문 없음 · 응답에 값 없음 · 알림 전 거절.
- 앱 JVM 56/56(NavAppsTest 8), 디버그 APK 0.3.2. 병합된 매니페스트에 새 권한 없음 · 카카오톡 패키지 빠짐 확인.
- 실제 Lite 화면 Playwright F-RT-01~05(`playwright-f-rt.txt`, 1280 · 390 · 밤 · 영어). 카카오 로컬 · 판정 모델 · Android 다리는 대역.
- **RT-M 실제 판정 모델**(회사 게이트웨이, 오케스트레이터): 11/12, 모두 첫 토큰 확률, 틀린 곳으로 바로 연 것 0(`route-model-eval.json`). 경계 사례: 후보가 모두 다른 이름인 「가나정밀 본사」가 검색 열기 대신 고르기(없음 0.424 < 0.6)였다 — 사람이 후보를 보고 「여기 없어요 · 검색으로 열기」를 누르는 안전한 쪽이라 기준값은 그대로 둔다.
- 에뮬레이터 AN-E(실제 앱 0.3.2 + 같은 패키지 이름의 대역 앱): 다섯 번 시도했으나 공용 잠금 대기 · 에뮬레이터 과부하(System UI 응답 없음)로 끝내지 못했다(record 「에뮬레이터 시험」). 실제 앱 흐름은 데모 영상 녹화로 확인하고, 링크 꼴은 AN-J 가 공식 꼴과 글자 그대로 맞춘다.
- 하지 않은 것(사람 몫): 실제 카카오 REST 키 검색, 실제 티맵 · 카카오내비 · 네이버 지도 · 카카오맵 앱, 카카오내비 등록(정식 키 해시) 뒤 실제 실행, 실행 중 키 바꾸기.
