# 기록

2026-12-19 · 갈래 A(곧바로 구현 — 스펙 · 설계는 구현 뒤 역으로) · android-nav-direct-route · feat/android-nav-direct-route(origin/feat/android-context-app-links 위 — #299 다음에 병합)

요청자 역할이 PO 라 proposal 승인은 없다. 사용자 결정(2026-12-19 채팅): 키는 회사마다 자기 키(회사 관리자 설정, 없으면 1차 동작) · 장소 글을 카카오 검색에 보낸다는 것을 처음 바로 길 안내를 쓸 때 한 번 알리고 설정에서 끌 수 있게 · 분명하면 바로, 애매하면 후보 3개 중 고르기(고른 것은 그 사람 · 그 장소 글에 기억).

## 조사(근거)

- 공식 문서로 확인(design 「근거」 표):
  - 티맵 앱 연동 URL `https://apis.openapi.sk.com/tmap/app/routes?appKey=&goalname=&goalx=&goaly=` — 좌표로 바로 길 안내, 앱 키는 주소 안에(실행할 때). TMapTapi SDK 도 키를 실행할 때 문자열로 받는다.
  - 카카오내비 Android SDK `NaviClient.navigateIntent` — 네이티브 앱 키(`KakaoSdk.init`, 실행할 때 문자열) + 회사의 카카오 앱에 패키지 이름 · 키 해시 등록.
  - 카카오 로컬 키워드 검색(REST 키, 머리글 `KakaoAK`).
  - 네이버 지도 `nmap://navigation`(출발지 생략 = 현재 위치), 카카오맵 `place?id=` · `look?p=` · `route`.
- 미확인: `tmap://route`(커뮤니티 글뿐), 티맵 미설치 때 앱 연동 URL 의 동작, 카카오맵 `route` 의 `sp` 생략, 카카오 SDK 를 실행 중 다른 키로 다시 초기화하는 것, 같은 패키지 이름을 여러 회사의 카카오 앱에 등록하는 것, SDK 없는 `kakaonavi-sdk://` 스킴(공개 문서 없음 — SDK 클래스를 열어 꼴만 확인, 쓰지 않음).
- 회사별 키로 되는 길: 셋 다 실행할 때 키를 넣을 수 있다(앱에 박을 필요 없음). 한계는 티맵 · 카카오내비 키가 업체 규격상 **휴대폰에 건네져야** 한다는 것과 카카오내비의 회사별 등록(design 「회사별 키의 한계」).
- 조사는 웹 조사 에이전트(공식 문서 인용 · URL) + 구현자가 TMAP · 카카오맵 문서를 직접 다시 읽어 대조했다.

## 구현 (2026-12-19)

- 서버: `server/lib/agenda/route.js`(새로 — 카카오 검색 · 「1번이 맞나」 판단 · 기준값 · 약속과 검색어마다 한 번 맡기 · 누름의 답 · routeInfo), `server/lib/mapKeys.js`(새로 — 회사 지도 키, 보관함 회사 몫 · 쓰기만), `place.js`(navOf 의 `dest` · `knownDest` · `destOf`, `answerPlace {pick}`, `ROUTE_ONLY`), `store.js`(prefs 의 `route` · `routeTold` · 티맵 · 카카오내비 nav, `saveRoute`, `saveNav` 의 apps), `routes/agenda.js`(`POST /agenda/:id/route`, prefs 의 route, `GET · PUT /agenda/map-keys` · `DELETE /agenda/map-keys/:which` 관리자만). 스킬 `agenda-reminders` — `rules.json` `route` · `prompts/route.md` · SKILL.md 9절. `server/.env.example` 에 `PRO_AGENDA_ROUTE` · `PRO_KAKAO_LOCAL_URL`(시험용).
- SQL 없음 — `place_nav`(SQL 088, jsonb)의 새 키(`routes` · `routing` · `people[].pick`)와 `pro_profile.agenda` jsonb, 키는 기존 보관함 테이블. deploy.json 없음.
- 웹: `PlaceButton.vue`(알림 · 찾는 중 · 「어느 곳인가요?」 · 티맵 · 카카오내비), `navLink.js`(`canRoute` · `openRoute` · 앱 목록 다섯), `AgendaSettings.vue`(「바로 길 안내」 줄 · 티맵 · 카카오내비 선택지), `MapKeysAdmin.vue`(새로 — 설정 › 시스템 설정), 스토어 `findRoute` · `saveRoute`, 영어 사전 33줄.
- 안드로이드 0.3.2(versionCode 5): `NavApps.kt`(ROUTE 다섯 · `checkRoute` · `routeLinkFor` · `deg`), `NavLauncher.openRoute`, `KakaoNavi.kt`(새로 — 카카오 SDK), 다리 `openRoute` · `navKeyHash`, 매니페스트 `<queries>`(티맵 · 카카오내비 · `apis.openapi.sk.com` 브라우저, SDK 의 카카오톡 패키지 셋은 뺌), 의존성 `com.kakao.sdk:v2-navi:2.26.0`(카카오 저장소는 `com.kakao.sdk` 그룹만). 새 권한 없음(병합된 매니페스트 확인).

### 시험

- 서버 단위: `test/agenda-route.test.js` RT-U-01~10 10/10(사례 `agenda-route-cases.json` 9건 — 경계 0.7 · 0.69 · 0.6 · 0.59), 페이지 모듈 `test/navLink.test.js` RT-W-01~03 3/3, 약속 단위 묶음 106/106(`e2e/results/unit.txt` — 1차 PL-U · PL-W, 출장 판단 · 약속 알림 회귀, 영어 사전).
- 실제 DB(:54322): `test/agenda-route.integration.test.js` RT-I-01~06 6/6 + 1차 PL-I-01~06 6/6(`e2e/results/integration.txt`).
- 앱 JVM `./gradlew testDebugUnitTest`(JDK 17): 56/56(NavAppsTest 8 — 바로 길 안내 3 더함), `assembleDebug` 0.3.2.
- RT-M(실제 판정 모델): `test/agenda-route-eval.test.js` 12건을 만들었다 — `AGENDA_ROUTE_EVAL=1` 로 회사 게이트웨이에서 돌릴 일(오케스트레이터).

## 물을 것(오케스트레이터 → 사용자) — 아래 「사용자 결정 · 2026-12-19(구현 뒤 물은 것)」으로 답함

- Q1 티맵 · 카카오 네이티브 앱 키는 두 업체의 공식 규격이 휴대폰에서 쓰게 한 키라, 그 앱으로 「길 안내」를 누른 그 회사 사람의 Android 앱에 그 누름의 응답으로 건넨다(Home · 설정 · 다른 앱의 응답에는 없음, 앱은 저장하지 않음, 카카오 REST 키는 서버 밖으로 나가지 않음). 브리프의 「API 응답에 키를 내보내지 않는다」와 이 점만 다르다 — (가) 이대로(추천: 업체 규격 그대로, 새는 것은 그 회사의 TMAP · 카카오내비 쿼터뿐) / (나) 티맵 · 카카오내비를 빼고 네이버 지도 · 카카오맵 · 휴대폰에 맡기기의 바로 길 안내만(키가 휴대폰에 가지 않음, 대신 티맵이 다시 빠짐).
- Q2 카카오내비는 회사마다 자기 카카오 앱에 이 앱의 패키지 이름 · 배포 서명 키 해시를 등록해야 한다(서명 키가 바뀌면 모두 다시). 지금 APK 는 디버그 서명 — (가) 관리 화면 안내(패키지 이름 · 그 앱의 키 해시 표시)로 두고 정식 서명이 정해지면 알림 / (나) 카카오내비를 빼고 티맵만.
- 검증 · 2026-12-19 09:03 · 단계 A+B · 고칠 것 3 · 물을 것 2 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 사용자 결정 · 2026-12-19(구현 뒤 물은 것)

- Q1 **(가) 이대로** — 티맵 · 카카오 네이티브 앱 키는 누른 순간 그 사람 앱에만 건넴(저장 안 함), 카카오 REST 키는 서버 밖으로 나가지 않음. 「API 응답에 키 금지」의 예외(휴대폰용 클라이언트 키 둘)로 스펙 「회사 지도 키는 관리자만…」 · design 「회사별 키의 한계와 정한 것」에 적음.
- Q2 **(가) 관리 화면 안내** — 지도 키 관리 화면에 패키지 이름 `org.uengine.pgptpro` 와 정식 릴리스 키의 키 해시 `7WJRjZs46H47hzf4ak5KWjCjIek=`, 등록 방법, 디버그 판은 키 해시가 다르다는 안내(앱 안에서는 그 앱의 키 해시도). 키 해시는 정식 키로 서명한 APK(`process-gpt-lite-android-release-publish/dist/android/ProcessGPT-Lite-android-0.3.0.apk`)에 `apksigner verify --print-certs` — 인증서 SHA-256 이 받은 값 `DC:F0:83:…:2F:EC` 와 같음을 확인, SHA-1 `ed62518d9b38e87e3b8737f86a4e4a5a30a321e9` 의 base64. 키 저장소 · 비밀번호 파일은 열지 않음. 이 맥의 디버그 APK 키 해시는 다름(`r/j5oJ…nZE=`).

## 09:03 검증 뒤 고친 것

- ❌ A1-2 #299 「가는 곳이 있는 약속에는 「길 안내」가 있다」(검색으로만 · 길찾기를 시작하지 않음)와 반대 동작 → 그 요구를 MODIFIED 로 가져와 바로 길 안내 갈래를 적음. A4-3 「장소가 분명하지 않으면 링크를 만들지 않고 묻는다」도 MODIFIED(`{pick}` · 바로 길 안내면 답을 먼저 저장).
- ❌ A1-3 · B3-1 알림을 화면만 지킴 → 서버 `routeFor` 가 `routeTold` 없으면 카카오에 묻기 전에 409 `route_untold`, 「계속」은 저장을 기다린 뒤 찾음(RT-U-06 · RT-I-06).
- ❌ A3-1 · B3-2 사람별 상한 · 쌓이는 결과 → 검색어는 지금의 장소 글이나 그 사람이 저장한 답만(400 `not_this_place`), 바로 길 안내의 「이 곳으로 안내」는 답을 먼저 저장, 결과를 쓸 때 쓰이지 않는 검색어의 결과는 같은 update 에서 지움, 사람마다 프로세스마다 한 시간 `route.perHour`(30) 안전망(RT-U-06 · 11 · RT-I-03). design 「비용의 상한」을 사실대로 고침.
- ⚠️ A2-2 `route_app_off` · A2-3 088 전 검색 열기 · A2-4 찾는 중 바뀌면 열지 않음 · A3-4 영어 문구 — 스펙에 더함. B1-3 본판 · 이 저장소에 장소 검색 · 지오코딩 없음(design 결정 1). B2-2 지운 키 30초 캐시 — design Risks.
- 다시 돌림: 서버 단위 묶음 107/107(10:10, 부하 평균 50 — 그 전 부하 84~197 에서는 10초 fetch 시간 초과 5개가 났고 같은 파일만 다시 돌리면 28/28), RT-I 6/6 + PL-I 6/6, F-RT 5/5(`e2e/results/playwright-f-rt.txt`).
- 검증 · 2026-12-19 09:26 · 단계 A+B · 고칠 것 0 · 물을 것 2 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 10:10 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-19 10:10 · 단계 A+B · 통과 (verify.md). 남은 ⚠️ 가운데 A3-2(검색 열기로 돌아가는 누름에도 앱 키를 줌)는 고침 — 곳을 찾았거나 고를 때만 키를 담음(RT-U · RT-I 다시 통과).

## 실제 모델 「1번이 맞나」 정확도(RT-M) · 2026-12-19

- 오케스트레이터가 회사 게이트웨이 판정 모델로 `AGENDA_ROUTE_EVAL=1 node --test test/agenda-route-eval.test.js` 를 돌림(키는 출력 · 저장 안 함). **11/12 맞음**(바로 5 · 고르기 4 · 검색 열기 2), 모두 첫 토큰 확률(logprob), 틀린 곳으로 바로 연 것(`wrongGo`) 0. 결과: [e2e/results/route-model-eval.json](e2e/results/route-model-eval.json).
- 틀린 하나: 「가나정밀 본사」(후보가 모두 다른 이름) — 기대 검색 열기, 결과 고르기(첫 결과 0.095 · 고르기 0.481 · 없음 0.424, 없음 기준값 0.6 미만). 후보 셋을 보여 주고 「여기 없어요 · 검색으로 열기」가 있는 안전한 쪽 실패라 기준값은 그대로 둔다(오케스트레이터 판단 동의).


## 에뮬레이터 시험(AN-E) · 2026-12-19 — 끝내지 못함

- 준비: 실제 앱 0.3.2(디버그 APK), 같은 패키지 이름의 시험용 대역 앱 셋(티맵 `com.skt.tmap.ku` · 카카오내비 `com.locnall.KimGiSa` · 네이버 지도 `com.nhn.android.nmap` — 받은 링크를 보여 주고 로그에 남김, 배포하지 않음), AVD `harkalarm-test` 읽기 전용 인스턴스(포트 5560), 작업 트리 스택 + 가짜 카카오 · 가짜 모델, 웹은 `vite preview`.
- 공용 시험 잠금(reclock)을 약 2시간 기다린 뒤 다섯 번 돌렸다. 설치 · 판 0.3.2 확인 · 앱의 서버 주소 저장까지는 됐다. 막힌 곳:
  1. `adb shell run-as … sh -c …` 인자 이음(스크립트 결함 — 고침).
  2. Playwright `connectOverCDP` 가 WebView 와 맞지 않음(「Browser context management is not supported」) → 페이지의 DevTools 소켓을 직접 쓰게 고침.
  3. 개발 서버의 공개 관문이 `10.0.2.2` 를 401 로 막음(영상 에이전트가 알려 줌) → `vite preview` 로 고침.
  4. 마지막 회: 에뮬레이터가 과부하로 「System UI isn't responding」을 띄우고 Home 카드가 2분 안에 나타나지 않아 시간 초과(맥 부하 평균 50~200).
- 넘어감(오케스트레이터 지시 「너무 오래 막히면 그 사실을 적고 다음으로」). 실제 앱에서의 흐름은 영상 에이전트가 따로 띄운 에뮬레이터(포트 5562, 같은 앱 0.3.2 · 같은 대역 앱)에서 녹화한 데모로 확인한다(「## 영상」). 링크 꼴 자체는 AN-J(JVM) 8개가 공식 꼴과 글자 그대로 맞춰 본다.
- 검증 · 2026-12-19 12:26 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 독립 검증 뒤 공통 모듈 · 판 번호(12-19 오후)

- 검증(spec-check) · 디자인 결과를 채운 뒤 · 고칠 것 1(B1-1 — 회사 키 저장이 배경 사진 키와 같은 일을 다시 구현) → `server/lib/companyKeys.js` 로 묶어 `mapKeys.js` · `background/service.js` 가 함께 씀. 배경 시험(통합 5/5 · 단위 22 — `backgroundColorStore` 는 `--experimental-test-module-mocks` 로 11/11), RT-U 11 · RT-I 6 다시 통과.
- 녹화가 찾은 판 번호 불일치(다리의 `getAppVersion()` 이 0.3.1)를 고침 — `MainActivity.kt` `BuildConfigLite.VERSION` 을 0.3.2 로(앱 판 번호와 함께 바꿀 것을 주석에). JVM 56/56 · 디버그 APK 다시 빌드.

## 영상

- 데모(2:39 · 일부 공개 · uEngine): https://youtu.be/i6jbc3bxtss — 이 작업 트리로 띄운 실제 Lite(BFF :9031 · vite build로 고정한 웹 :5451)에 정하윤(가상, 가나정밀 관리자)으로 로그인해 녹화했다. PC 1280: 설정 › 시스템 설정 › 「지도 키 · 바로 길 안내」에 카카오 REST · 티맵 · 카카오 네이티브 키(지어낸 시험용 값)를 입력하고 저장 → 「저장됨 · 날짜」만 표시되고 페이지에는 키가 없다. 안드로이드: 에뮬레이터(AVD harkalarm-test 읽기 전용 인스턴스, Android 14)의 실제 Lite 앱 0.3.2 WebView — 자문단 모임 「길 안내」 → 「어느 앱으로 열까요?」에 티맵 · 카카오내비 표시 → 카카오내비 → 처음 한 번 「바로 길 안내」 알림 → 계속 → 카카오내비가 스타벅스 강남역점(WGS84)으로 연결 → 커피 미팅(「스타벅스」) → 네이버 지도 → 「어느 곳인가요?」에 후보 셋 → 스타벅스 선릉역점 → nmap://navigation → 다시 누르면 묻지 않고 바로 연결 → 설정 › 계정 › 연결 「바로 길 안내」 끔 · 켬, 길 안내 앱을 티맵으로 변경 → 티맵 공식 앱 연동 주소(apis.openapi.sk.com/tmap/app/routes)가 브라우저로 열림(시험용 키라 SK 서버가 거절). 가로 16:9(휴대폰은 가로 틀 안)이며, 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra로 다듬었다.
  - 대역: 카카오 로컬 검색과 판정 모델(첫 글자 확률)은 시험용 대역 서버(F-RT와 같은 것)가 응답했다 — 실제 카카오 키가 없다. 에뮬레이터에 없는 티맵 · 카카오내비 · 네이버 지도는 같은 패키지 이름의 시험용 대역 앱(받은 링크 표시 — 배포하지 않음, 영상용으로 앱마다 자기 스킴 하나만 받도록 다시 빌드)이다. 나레이션 첫 절과 설명란에 이를 밝혔다.
  - 녹화가 확인한 것(녹화 스크립트의 기록): 「계속」 전에는 카카오에 아무것도 가지 않았고, 카카오에는 「강남역 스타벅스」 · 「스타벅스」 두 검색어만 회사 키 머리글로 갔다. 카카오내비 대역은 `kakaonavi-sdk://navigate` 를 회사 네이티브 키와 도착지 스타벅스 강남역점(127.0276368, 37.4979502, wgs84)으로, 네이버 지도 대역은 `nmap://navigation?dlat=37.5045&dlng=127.0489&dname=스타벅스 선릉역점` 을 받았고, 다시 누를 때는 고르기 없이 같은 링크였다.
- 구현 설명(3:12 · 일부 공개 · uEngine): https://youtu.be/V9oVOHa45fY — 문제(1차는 검색만 · 티맵 누락, 슬라이드) · 딥링크 근거 조사(공식 · 미확인 표) · 회사별 키와 한계 · 구성도(바뀐 파일) · 판단 순서(검색어 제한 → 알림 확인 → 카카오 검색 → 모델의 1번 판단 → 기준값 0.7 · 0.6) · 한 번만 찾기(맡기 · 기다리기 · 이어받기) · 독립 검토에서 고친 내용 · 결정 사항과 설계에서 달라진 점을 정리한 표 · 실제 화면(F-RT 사진) · 시험 결과와 수행하지 않은 항목(실제 키 · 실제 내비 앱 · RT-M 실제 모델).
- 사진: `e2e/results/nav-direct-route-demo-ko-frame-01.webp` · `04~06.webp`(02 · 03 사진은 이름이 보여 뺐음. 최종본에서 추출 — 지도 키 저장됨 · 어느 앱으로(티맵 · 카카오내비) · 처음 한 번 알림 · 카카오내비 대역이 받은 도착지 · 어느 곳인가요 · 바로 길 안내 스위치).
- 녹화 중 찾은 것: (1) 앱 다리의 `getAppVersion()`이 0.3.1을 반환했다 — `MainActivity.kt`의 `BuildConfigLite.VERSION = "0.3.1"`이 versionName 0.3.2와 다르다(바로 길 안내는 다리에 `openRoute`가 있는지로 판단하므로 동작에는 지장이 없었다 — 구현자가 0.3.2 로 고침). (2) 시험용 대역 앱 셋이 모든 지도 스킴을 받아 카카오 SDK의 암시적 intent가 안드로이드 「연결 프로그램」 선택으로 이어졌다 — 실제 휴대폰에서는 카카오내비만 받으므로 시험 도구의 문제이다. (3) Playwright `connectOverCDP`는 Android WebView가 `Browser.setDownloadBehavior`를 거절해 연결하지 못했다 — 페이지 대상 WebSocket(raw CDP)으로 조작했다. (4) e2e의 Vite dev 서버는 public-gate가 Host 10.0.2.2를 401로 차단했다 — 녹화는 vite preview로 했다.
- 검증 · 2026-12-19 12:30 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 제작 파일 삭제 · 2026-12-19 12:35 · 42곳 · 150.8MB (파일 776개 — `pgpt-pro/demo/product/nav-direct-route-demo-ko` 폴더 전체(녹화 · 편집 · 나레이션 · 장면 · 최종본 · record.mjs · run.sh · hold.sh · compose.py), `pgpt-pro/demo/explain/` 의 `nav-direct-route-ko` 도해 5 · 그림 11 · 대본 · 나레이션 · 미리 보기 · 최종본 4, 슬라이드 캐시 7, /tmp 의 녹화용 웹 빌드 · 대역 앱 사본 · 로그 · 업로드 기록. 데모 계정 둘의 행은 녹화 끝에 지웠고, 에뮬레이터는 읽기 전용 인스턴스라 AVD 는 그대로)
- 검증 · 2026-12-19 12:33 · 단계 A+B · 통과 (verify.md)

## 검수 요청 · PR

- `review-request.sh` 는 지금 거절된다(2026-12-19 12:4x): archive 미리 보기에서 `android-app MODIFIED … 「앱은 정해 둔 길 안내 앱만 연다」 not found` — 이 change 의 MODIFIED 다섯은 #299(android-context-app-links)가 ADDED 하는 요구라, #299 가 main 에서 archive 된 뒤 이 가지가 main 을 합쳐야 통과한다(미리 보기를 건너뛰는 인자는 없음). 그래서 초안이 아닌 PR 로 검수 대기에 올린다 — PR 본문에 「#299 다음에 병합」. #299 병합 · archive 뒤 main 을 합치고 `review-request.sh` 를 다시 부른다.
- `server/node_modules` 링크는 원래(`pgpt-pro/server/node_modules`)로 되돌림 — 시험 동안 `word-extractor` 가 있는 다른 작업 트리를 잠깐 가리켰다.

