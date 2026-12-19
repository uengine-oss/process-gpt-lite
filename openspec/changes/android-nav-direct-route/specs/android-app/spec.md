## MODIFIED Requirements

### Requirement: 앱은 정해 둔 길 안내 앱만 연다
Android 앱은 페이지에 `window.AndroidBridge` 의 `navApps()` · `openNav(json)` · `openNavStore(id)` 와, 바로 길 안내(스펙 `context-app-links` 「바로 길 안내는 장소 글을 카카오 검색으로 찾아 그곳으로 연다」)의 `openRoute(json)` · `navKeyHash()` 를 주어야 한다(SHALL). 앱이 검색으로 여는 길 안내 앱은 앱 안에 정해 둔 셋뿐이다: `naver`(네이버 지도), `kakaomap`(카카오맵), `system`(Android 의 지도 보기 — 휴대폰이 처리할 지도 앱을 고르거나 묻는다). 바로 길 안내로 여는 앱은 그 셋과 `tmap`(티맵) · `kakaonavi`(카카오내비)다 — 티맵 · 카카오내비는 바로 길 안내로만 열린다(2026-12-19 대시보드 피드백 「티맵과 바로길안내도 진행해」, change android-nav-direct-route).

- `navApps()` 는 다섯마다 이 휴대폰에서 열 수 있는지를 JSON 배열(`[{"id":"naver","installed":true}, …]`)로 돌려준다. `system` 은 지도 보기를 처리할 앱이 하나라도 있으면 `installed: true`, 티맵 · 카카오내비는 그 패키지가 있으면 `true` 다.
- `openNav({app, query})` 는 앱 id 와 검색어만 받는다. 앱은 각 앱의 공식 문서가 정한 꼴로 링크를 스스로 만든다: 네이버 지도는 장소 검색(호출한 앱 이름으로 이 앱의 applicationId 를 붙임), 카카오맵은 검색, `system` 은 지도 보기의 장소 검색. 검색어는 링크에 들어갈 때 인코딩되어 검색어의 일부로만 쓰인다. 결과는 「opened」 · 「missing」(그 앱이 없거나 열지 못함 — 아무것도 열지 않음) · 「bad」(모르는 앱 id · 티맵 · 카카오내비 · 빈 검색어 · 100자를 넘는 검색어 · 잘못된 JSON) 가운데 하나다.
- `openRoute({app, name, lat, lon, id?, key?})` 는 앱 id, 곳 이름(1~100자), 좌표(WGS84 — 위도 −90~90 · 경도 −180~180), 카카오 곳 id(숫자만, 아니면 쓰지 않음), 티맵 · 카카오내비의 앱 키(그 둘에는 꼭 있어야 하고 영문 · 숫자 · `_-.` 8~200자, 다른 앱에 건넨 키는 버림)만 받는다. 앱은 공식 꼴로 스스로 연다:
  - 네이버 지도 — NAVER Cloud 「지도 앱 연동 URL Scheme」의 내비게이션 `nmap://navigation?dlat=&dlng=&dname=&appname=<이 앱의 applicationId>`(출발지는 휴대폰의 현재 위치 — 네이버 지도가 정함)
  - 카카오맵 — Kakao 지도 Android 「URL Scheme」의 장소 보기 `kakaomap://place?id=<카카오 곳 id>`, id 가 없으면 좌표 보기 `kakaomap://look?p=<위도>,<경도>`(출발지 없는 `route` 는 문서에 없어 쓰지 않음 — 길찾기는 카카오맵 화면에서 한 번 더)
  - 휴대폰에 맡기기 — Android 공통 인텐트 `geo:0,0?q=<위도>,<경도>(<이름>)`
  - 티맵 — TMAP API 「길안내」 앱 연동 `https://apis.openapi.sk.com/tmap/app/routes?appKey=<키>&goalname=&goalx=<경도>&goaly=<위도>&referrer=<applicationId>` 를 브라우저로 연다(티맵이 이 휴대폰에 없으면 열지 않고 「missing」)
  - 카카오내비 — 링크가 아니라 공식 카카오 SDK(`v2-navi`)의 `NaviClient.navigateIntent(Location(이름, 경도, 위도), NaviOption(coordType = WGS84))`. SDK 는 건네받은 네이티브 앱 키로 그 자리에서 초기화하고(다른 키가 오면 다시), 카카오내비가 없으면 「missing」.
  결과는 「opened」 · 「missing」 · 「bad」(위에 맞지 않는 값) 가운데 하나다. 이름 · 키는 인코딩되어 그 값으로만 쓰인다(「a&goalx=1」은 도착지를 바꾸지 못한다).
- `navKeyHash()` 는 카카오가 읽는 이 앱의 키 해시를 돌려준다(회사가 자기 카카오 앱에 등록하도록 시스템 설정 화면에 보임).
- `openNavStore(id)` 는 그 앱의 Play 스토어 화면을 열고 「opened」를 돌려준다(Play 스토어 앱이 없으면 Play 스토어 웹 주소). 티맵 · 카카오내비도 된다. `system` 이나 모르는 id 면 아무것도 열지 않고 「bad」, 스토어도 브라우저도 열지 못하면 「missing」이다.
- 페이지가 건넨 주소 · `intent:` 링크 · 패키지 이름을 그대로 열지 않는다(MUST NOT). 이 기능으로 앱 안의 다른 화면(알람 화면 · 설정 화면)이 열리지 않는다. 앱은 건네받은 앱 키를 저장하지 않는다(카카오 SDK 의 메모리 밖).
- 이 기능 때문에 위치 권한이나 새 위험 권한을 묻지 않는다(MUST NOT). 다른 앱이 있는지 볼 수 있는 범위는 매니페스트에 이것만 적는다: 네이버 지도 · 카카오맵 · 티맵 · 카카오내비 패키지, 지도 보기를 처리하는 앱, 그 앱들의 Play 스토어 화면(스토어 앱 · 스토어 웹 주소), 티맵 앱 연동 주소(`apis.openapi.sk.com`)를 여는 브라우저. 카카오 SDK 가 더하는 것 가운데 카카오내비 계열(U+ 카카오내비)과 https 보기는 두고, 이 앱이 쓰지 않는 카카오톡 패키지는 뺀다.
- 다리는 WebView 의 자기 스레드에서 불리므로, 열 수 있는지는 그 자리에서 판단해 돌려주고 앱 열기 자체는 화면 스레드에서 한다.

이 다리가 있는 앱의 버전은 0.3.0 이상이고, `openRoute` · `navKeyHash` 는 0.3.2 이상이다. 다리가 없는 옛 앱에서는 페이지가 Android 앱 밖과 같이 「지도에서 보기」를 쓰고, `openRoute` 가 없는 앱(0.3.0 · 0.3.1)에서는 1차의 검색 열기를 쓴다.

#### Scenario: 네이버 지도가 있는 휴대폰
- **GIVEN** 휴대폰에 네이버 지도가 있다
- **WHEN** 페이지가 `openNav({"app":"naver","query":"강남역 스타벅스"})` 를 부른다
- **THEN** 네이버 지도가 「강남역 스타벅스」 검색 결과로 열리고 「opened」를 돌려준다

#### Scenario: 없는 앱
- **GIVEN** 휴대폰에 카카오맵이 없다
- **WHEN** 페이지가 `navApps()` 를 부르고, 이어서 `openNav({"app":"kakaomap","query":"역삼역"})` 를 부른다
- **THEN** `navApps()` 의 `kakaomap` 은 `installed: false` 이고, `openNav` 는 아무것도 열지 않고 「missing」을 돌려준다

#### Scenario: 정해 두지 않은 앱이나 주소는 열지 않는다
- **WHEN** 페이지가 `openNav({"app":"intent://x#Intent;component=org.uengine.pgptpro/.AlarmActivity;end","query":"a"})` · `openNav({"app":"tmap","query":"a"})` · 빈 검색어 · 101자 검색어로 부른다
- **THEN** 넷 모두 「bad」이고 아무 화면도 열리지 않는다

#### Scenario: 검색어 속 글자는 검색어로만
- **WHEN** 페이지가 `openNav({"app":"naver","query":"역삼역&appname=evil"})` 를 부른다
- **THEN** 네이버 지도의 검색어는 「역삼역&appname=evil」 전체이고, 호출한 앱 이름은 이 앱의 applicationId 그대로다

#### Scenario: 티맵으로 바로 길 안내
- **GIVEN** 휴대폰에 티맵이 있다
- **WHEN** 페이지가 `openRoute({"app":"tmap","name":"스타벅스 강남역점","lat":37.4979502,"lon":127.0276368,"key":"<회사 티맵 키>"})` 를 부른다
- **THEN** 앱은 `https://apis.openapi.sk.com/tmap/app/routes?appKey=<키>&goalname=스타벅스%20강남역점&goalx=127.0276368&goaly=37.4979502&referrer=org.uengine.pgptpro` 를 열고 「opened」를 돌려준다
- **AND** 키가 없거나 키 꼴이 아니면 「bad」이고 아무것도 열지 않는다

#### Scenario: 카카오내비로 바로 길 안내
- **GIVEN** 휴대폰에 카카오내비가 있다
- **WHEN** 페이지가 `openRoute({"app":"kakaonavi","name":"스타벅스 강남역점","lat":37.4979502,"lon":127.0276368,"key":"<회사 네이티브 앱 키>"})` 를 부른다
- **THEN** 앱은 카카오 SDK 를 그 키로 초기화하고 카카오내비를 스타벅스 강남역점(WGS84) 길 안내로 연다
- **AND** 카카오내비가 없으면 아무것도 열지 않고 「missing」이다

#### Scenario: 네이버 지도로 바로 길 안내
- **WHEN** 페이지가 `openRoute({"app":"naver","name":"스타벅스 강남역점","lat":37.4979502,"lon":127.0276368,"id":"1001","key":"x1234567"})` 를 부른다
- **THEN** 네이버 지도가 `nmap://navigation?dlat=37.4979502&dlng=127.0276368&dname=스타벅스%20강남역점&appname=org.uengine.pgptpro` 로 열리고, 건넨 키는 쓰이지 않는다
