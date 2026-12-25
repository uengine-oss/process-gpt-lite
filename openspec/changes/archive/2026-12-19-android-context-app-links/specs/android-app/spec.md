## ADDED Requirements

### Requirement: 앱은 정해 둔 길 안내 앱만 연다
Android 앱은 페이지에 `window.AndroidBridge` 의 `navApps()` · `openNav(json)` · `openNavStore(id)` 를 주어야 한다(SHALL). 앱이 여는 길 안내 앱은 앱 안에 정해 둔 셋뿐이다: `naver`(네이버 지도), `kakaomap`(카카오맵), `system`(Android 의 지도 보기 — 휴대폰이 처리할 지도 앱을 고르거나 묻는다).

- `navApps()` 는 셋마다 이 휴대폰에서 열 수 있는지를 JSON 배열(`[{"id":"naver","installed":true}, …]`)로 돌려준다. `system` 은 지도 보기를 처리할 앱이 하나라도 있으면 `installed: true` 다.
- `openNav({app, query})` 는 앱 id 와 검색어만 받는다. 앱은 각 앱의 공식 문서가 정한 꼴로 링크를 스스로 만든다: 네이버 지도는 장소 검색(호출한 앱 이름으로 이 앱의 applicationId 를 붙임), 카카오맵은 검색, `system` 은 지도 보기의 장소 검색. 검색어는 링크에 들어갈 때 인코딩되어 검색어의 일부로만 쓰인다. 결과는 「opened」 · 「missing」(그 앱이 없거나 열지 못함 — 아무것도 열지 않음) · 「bad」(모르는 앱 id · 빈 검색어 · 100자를 넘는 검색어 · 잘못된 JSON) 가운데 하나다.
- `openNavStore(id)` 는 그 앱의 Play 스토어 화면을 열고 「opened」를 돌려준다(Play 스토어 앱이 없으면 Play 스토어 웹 주소). `system` 이나 모르는 id 면 아무것도 열지 않고 「bad」, 스토어도 브라우저도 열지 못하면 「missing」이다.
- 페이지가 건넨 주소 · `intent:` 링크 · 패키지 이름을 그대로 열지 않는다(MUST NOT). 이 기능으로 앱 안의 다른 화면(알람 화면 · 설정 화면)이 열리지 않는다.
- 이 기능 때문에 위치 권한이나 새 위험 권한을 묻지 않는다(MUST NOT). 다른 앱이 있는지 볼 수 있는 범위는 위 두 패키지, 지도 보기를 처리하는 앱, 그 둘의 Play 스토어 화면(스토어 앱 · 스토어 웹 주소)으로만 매니페스트에 적는다.
- 티맵 · 카카오내비는 이 목록에 없다(1차 범위 밖 — 2026-12-17 사용자 결정).
- 다리는 WebView 의 자기 스레드에서 불리므로, 열 수 있는지는 그 자리에서 판단해 돌려주고 앱 열기 자체는 화면 스레드에서 한다.

이 다리가 있는 앱의 버전은 0.3.0 이상이다. 다리가 없는 옛 앱에서는 페이지가 Android 앱 밖과 같이 「지도에서 보기」를 쓴다.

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
