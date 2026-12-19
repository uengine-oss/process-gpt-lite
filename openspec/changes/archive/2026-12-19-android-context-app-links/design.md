# ADR: 약속 장소는 모델이 판단하고, 길 안내는 Android 앱이 정해 둔 지도 앱의 공식 검색 링크로만 연다

- 상태: 채택 · 2026-12-17 (계획 검토 2026-12-16 → spec · design 승인 2026-12-17 07:16 → 구현. 이 문서는 구현에 맞춰 고친 판)
- 결정 기록: 사용자 결정 2026-12-17 — 1차 길 안내 앱은 네이버 지도 · 카카오맵 · 휴대폰에 맡기기(Q1 (가), record.md 「사용자 결정」). 나머지 결정 1~9 는 구현자의 위임 판단(승인됨)
- 스펙: `openspec/specs/context-app-links`(새 능력 — 「가는 곳이 있는 약속에는 「길 안내」가 있다」 외), `openspec/specs/android-app` 「앱은 정해 둔 길 안내 앱만 연다」
- 설계 노트: 이 문서
- PR: 검수 요청 때 만든다(가지 `feat/android-context-app-links`)
- 작업 보드: change `android-context-app-links`

## Context

요청(proposal)은 두 갈래다. ① 출장지 · 약속처럼 Lite 가 이미 아는 일에서 휴대폰의 다른 앱으로 넘어갈 수 있는 아이디어를 폭넓게 내고, ② 그중 가치가 큰 것을 Android 앱에 구현한다. 아래는 구현 전 조사로 확인한 것이다.

**Android 앱(스펙 `android-app` · `strong-alarm`, 검토 대상 `android/`)**
- 앱은 서버의 Lite 웹을 WebView 로 감싸고 웹이 못 하는 것만 더한다. 페이지와는 `window.AndroidBridge`(강력 알람의 `raiseAlarm` · `takeAcked` · `alarmSupport` · `openAlarmSettings`)로 주고받는다. 앱은 로그인 토큰을 따로 갖지 않는다.
- 링크 처리는 「다른 호스트의 http(s) 주소는 `ACTION_VIEW` 로 브라우저에」 하나뿐이다. `nmap:` · `kakaomap:` · `geo:` · `intent:` · `tel:` 같은 앱 링크는 처리하지 않아 WebView 가 오류 화면을 낸다.
- `targetSdk` 34 인데 매니페스트에 `<queries>` 가 없다. Android 11(API 30) 이상을 대상으로 하면 다른 앱이 설치됐는지 볼 수 없다([패키지 공개 범위](https://developer.android.com/training/package-visibility/declaring)).
- FCM 이 없어 앱은 휴대폰 시스템 알림을 서버에서 받지 못한다(스펙 `android-app` Purpose — 범위 밖). Home 의 알림 카드가 앱 안에서 보이는 알림이다.

**약속 · 출장(스펙 `agenda-reminders`, 검토 대상 `server/lib/agenda/`)**
- 약속(`pro_agenda_items`)의 장소는 모델이 읽은 자유 글 하나(`location`)다. 좌표 · 주소 구조는 없다. 사람의 위치는 프로필의 대략적인 위치(`pro_profile.place · lat · lon`, D-AG-27)뿐이다.
- Home 은 `GET /api/agenda` 로 「다가오는 약속」(7일) · 「출장 준비」 카드를 받는다. 약속 알림은 `notifications` 행(type `agenda` · `agenda_trip`)이며 `url` 은 약속을 정한 메시지 · 메일(출장 준비는 `/pro/agenda/<약속>/trip`)이다.
- 출장 판단은 「모델이 보기마다 확률 → 서버는 기준값」(D-AG-26), 「약속 읽기와 떼어 뒤에서, 서버 프로세스마다 셋까지」(D-AG-35), 「SQL 실행 전엔 부분마다 한 번 경고하고 10분 대기」(D-AG-31 · 38) 방식이 이미 있다. 이번 장소 판단은 이 틀을 그대로 쓴다.
- 메일 약속의 글 속 주소는 알림에서 도메인만 보인다(D-AG-17 · 24). 다른 사람이 쓴 글이기 때문이다.

**딥링크 규격(웹 조사, 2026-12-16)** — 「근거」 절의 표. 요점은 셋이다.
1. 공식 문서가 있는 「장소 검색」 링크는 좌표 없이 글만으로 된다: 네이버 지도 `nmap://search?query=…&appname=…`, 카카오맵 `kakaomap://search?q=…`, Android `geo:0,0?q=…`.
2. 「바로 길 안내」 링크는 모두 좌표가 필요하다: 네이버 지도 `/navigation` · `/route/*`(`dlat` · `dlng` 필수), 카카오맵 `route`(`ep` 좌표, 이름 칸 없음), 카카오내비 SDK(`Location(name, x, y)` + 네이티브 앱 키), 티맵(공식 문서 없음, 커뮤니티 보고 `goalx` · `goaly`).
3. 티맵은 공식 URL Scheme 문서를 찾지 못했다. 공식 경로는 TMAP SDK(`TMapTapi.invokeRoute`, 앱 키 인증 뒤)이고, `tmap://route?…` · `tmap://search?name=…` 은 커뮤니티 보고뿐이다(Android 에서의 `search?name` 은 보고조차 없음).

**함께 열린 change(같은 영역)**
- `lite/android-always-on-awareness`(같은 날 접수, 초안 전): 같은 `MainActivity` · 매니페스트를 바꾼다. 이 change 는 다리 함수 셋과 `<queries>` 만 더하고, 서비스 · 권한은 건드리지 않는다. 그쪽이 약속 후보를 만들면 이 change 의 「길 안내」가 그대로 붙는다.
- `lite/milestone-trip-reminders`(구현 · 승인 끝, 미병합): 같은 `AgendaCard.vue` · `TripCard.vue` · 스펙 `agenda-reminders` 를 바꾼다. 이 change 는 `agenda-reminders` 스펙을 고치지 않고 새 능력 `context-app-links` 에 적으며, 카드에는 단추 컴포넌트 하나만 끼운다. 프로젝트 마일스톤의 출장은 장소 칸이 없어(목적지가 제목에 있음) 1차에서는 단추가 없다.
- `lite/agenda-trip-prep` · `lite/android-strong-alarm`: 보관된 change. 판단 틀 · 다리 방식을 다시 쓴다.

## 상황별 앱 연결 아이디어 비교표

가치 · 난이도는 이 저장소 기준의 판단이다. 「딥링크 방식」의 확인 상태는 「근거」 표를 따른다(공식 = 그 앱 · 플랫폼의 공식 문서, 확인 못 함 = 공식 문서를 찾지 못했거나 커뮤니티 보고뿐).

| # | 상황(Lite 가 아는 단서) | 연결할 앱 · 동작 | 가치 | 난이도 | 딥링크 방식 · 확인 상태 | 앱이 없을 때 | 1차 |
|---|---|---|---|---|---|---|---|
| 1 | 약속 · 출장 장소가 지도에서 찾을 수 있는 곳 | 네이버 지도 — 장소 검색 → 사람이 골라 길찾기 | 높음 | 낮음 | `nmap://search?query=&appname=` — 공식 | Play 스토어(공식 안내) · 다른 앱 | ✅ |
| 2 | 〃 | 카카오맵 — 장소 검색 | 높음 | 낮음 | `kakaomap://search?q=` — 공식(`p` 생략 가능 여부는 문서에 없음, 확인 필요) | 공식 웹 지도(지도 URL) · Play 스토어 | ✅ |
| 3 | 〃 | 「휴대폰에 맡기기」 — 지도 보기 검색 | 중 | 낮음 | `geo:0,0?q=` — Android 공식. 카카오맵은 `geo:` 지원을 문서에 적음, 네이버 지도 · 티맵의 `geo:` 처리는 확인 못 함 | 처리할 앱이 없으면 단추에서 안내 | ✅ |
| 4 | 앱 밖(PC · 휴대폰 브라우저 · 옛 앱) | 카카오 지도 웹 「지도에서 보기」 | 중 | 낮음 | `https://map.kakao.com/link/search/<검색어>` — 공식(PC · 모바일 웹 자동) | (웹) | ✅ |
| 5 | 〃 바로 길 안내(검색 단계 없이) | 티맵 | 높음 | 중~높음 | 공식 URL Scheme 문서 없음. 공식은 TMAP SDK(앱 키). 커뮤니티: `tmap://route?goalname&goalx&goaly`(좌표 필요) · `tmap://search?name=`(iOS 보고만) — 확인 못 함 | Play 스토어 | ❓ 물을 것 |
| 6 | 〃 | 카카오내비 | 높음 | 중 | Kakao SDK `NaviClient.navigateIntent` + 네이티브 앱 키 · 좌표(WGS84) — 공식. SDK 2.8.4부터 미설치 시 웹 길안내 없음 | 설치 페이지 | ❓ 물을 것 |
| 7 | 〃 | 네이버 지도 내비 바로(`nmap://navigation?dlat&dlng&dname`) · 카카오맵 길찾기(`route?ep=`) | 높음 | 중 | 공식이나 좌표 필수 → 장소 → 좌표 변환(카카오 로컬 키워드 검색 REST, 키 필요). 카카오맵 Android 의 `sp` 없는 `route` 는 도착지가 안 잡힌다는 2026-07 버그 보고가 있음 | — | 2차(물을 것과 함께) |
| 8 | 장소 근처 주차 | 지도 앱 주차장 검색 | 중 | 중 | 좌표 중심 검색이 필요(#7 뒤) | — | 2차 |
| 9 | 출장 준비 — 기차 | 코레일+(`com.korail.talk`) · SRT(`kr.co.srail.newapp`) 앱 열기 | 중 | 낮음(앱 첫 화면) / 높음(구간 · 날짜 채우기) | 화면 지정 딥링크의 공개 문서 확인 못 함. 패키지로 앱 첫 화면 열기만 가능 | 웹 예매 | 2차 |
| 10 | 출장 준비 — 숙소 | 숙소 앱 · 웹 | 중 | 높음 | 공개 딥링크 문서 확인 못 함. 이미 「숙소 알아봐 줘」(읽기 전용 알아보기)가 있음 | 웹 | 2차(알아보기 결과의 링크로) |
| 11 | 약속 상대에게 연락(늦어요 · 도착) | 전화 `tel:` (`ACTION_DIAL`) · 문자 | 중 | 중 | Android 공식. 번호와 「누구의 번호인지」 읽기는 모델 판단이 필요 | — | 2차 |
| 12 | Google 을 연결하지 않은 사람의 약속 | 휴대폰 캘린더에 넣기(`ACTION_INSERT` · `CalendarContract`) | 중 | 낮음 | Android 공식 | 기존 「캘린더에 추가」(Google) | 2차(쉬움) |
| 13 | 온라인 약속 | 회의 앱(Zoom · Meet · Teams) | 중 | 없음 | 이미 됨 — 카드의 참여 주소가 `ACTION_VIEW` 로 열리면 Android 가 그 앱으로 넘김 | 브라우저 | 이미 있음 |
| 14 | 이동 수단이 택시 | 카카오 T | 중 | 중 | 공개 딥링크 문서 확인 못 함 | — | 2차(조사) |
| 15 | 휴대폰 Chrome · 설치형 웹 앱 | 같은 지도 앱을 `intent://…;package=…;S.browser_fallback_url=…;end` 로 | 중 | 낮음~중 | Chrome 공식(사람의 누름에서만 열림) | 대체 주소 | 2차 |
| 16 | 잠금 화면 · 알림 창에서 바로 | 휴대폰 알림의 「길 안내」 동작 단추 | 높음 | 높음 | 앱에 FCM 이 없음 · 웹 푸시의 동작은 웹 주소만 | — | 2차(FCM 뒤) |
| 17 | 상시 상황인식이 찾은 약속 후보 | 같은 「길 안내」 | 중 | 낮음 | 그 change 가 약속을 만들면 저절로 | — | 그 change 뒤 |
| 18 | 출발할 때 알림(이동 시간) | 내비 · 교통 | 높음 | 높음 | 경로 시간 · 실시간 교통이 필요 | — | 범위 밖(proposal) |

1차는 #1~#4 다: 공식 문서가 있는 「글로 찾기」 링크만 쓰고, 키 · 계정 등록 · 비용이 들지 않으며, 장소를 좌표로 바꾸는 추측이 없다. #5~#7(바로 길 안내)은 범위 · 비용 · 권한이 달라져 「열린 질문」으로 묻는다.

## Goals / Non-Goals

**Goals:**
- 장소가 분명한 약속 · 출장 카드와 약속 알림 카드에서 한 번 눌러 고른 지도 앱을 그 장소의 검색 결과로 연다.
- 장소의 뜻(찾아 갈 곳 · 온라인 · 어디인지 모름)은 모델이 판단하고, 서버는 기준값만 적용한다. 모르면 링크를 만들지 않고 묻는다.
- 앱은 정해 둔 앱을 정해 둔 꼴로만 연다. 페이지(서버)가 임의의 앱 · 화면을 열게 하지 않는다.
- 여러 서버 · 여러 사람에서 판단은 약속의 장소 글마다 한 번, 상태는 데이터베이스에.

**Non-Goals:**
- iOS. 지도 앱 안의 길 안내 자체. 실시간 교통 · 출발 시각 예측(proposal 범위 밖).
- 장소 → 좌표 변환(지오코딩), 티맵 · 카카오내비 바로 길 안내 — 「열린 질문」 Q1 의 답에 따라 2차.
- 비교표의 2차 아이디어(#7~#17) 구현.
- 프로젝트 마일스톤 출장(제목에만 목적지가 있음)의 단추 — milestone-trip-reminders 병합 뒤 따로.

## Decisions

### 1. 1차는 「글로 찾아 사람이 고르는」 길 안내다 — 좌표로 바꾸지 않는다

「길 안내」는 고른 지도 앱을 약속 장소 글의 **검색 결과**로 연다. 사람은 검색 결과에서 맞는 곳을 고르고 그 앱에서 길찾기를 누른다(한 번 더 누름). 공식 문서가 있는 세 앱 링크(#1~#3)는 모두 글만으로 검색을 받는다. 장소 글은 「강남역 11번 출구 앞 한우정」처럼 사람이 쓴 말이라 같은 이름의 가게 · 지점이 여럿일 수 있는데, 검색 결과를 사람이 보고 고르면 엉뚱한 곳으로 안내할 일이 없다.

**고르지 않은 안:**
- 장소 → 좌표 변환 API(카카오 로컬 키워드 검색 등)로 첫 결과의 좌표를 넣어 바로 길 안내 — 외부 API 키 발급과 쿼터, 장소 글이 Lite 서버에서 지도 회사로 나가는 새 개인정보 흐름이 생기고, 첫 결과를 자동으로 고르면 같은 이름의 다른 지점으로 안내할 수 있다(확인 단계를 넣으면 결국 사람이 고르는 것과 같다). 범위 · 비용이 달라지므로 Q1 로 묻는다.
- 모델에게 좌표나 주소를 만들게 하기 — 지어낸 좌표를 막을 수 없다.

### 2. 앱 링크는 Android 앱이 허용 목록으로 만들고, 페이지는 「앱 id · 검색어」만 건넨다

다리에 `navApps()` · `openNav({app, query})` · `openNavStore(id)` 를 더한다. 앱 안에 세 앱(`naver` · `kakaomap` · `system`)의 패키지와 링크 꼴을 두고, 검색어를 인코딩해 링크를 스스로 만든다. 열기 전에 그 앱이 있는지 보고(`<queries>` 에 두 패키지와 `geo:` 보기만 적음), 없거나 열지 못하면 아무것도 열지 않고 「missing」을 돌려준다. 이 판단은 JVM 단위 시험(강력 알람의 `AlarmPolicy` 처럼 안드로이드 없이 도는 순수 함수)으로 덮는다.

**고르지 않은 안:**
- 페이지가 `intent://` · `nmap://` 링크를 만들고 WebView 의 링크 처리에서 `Intent.parseUri` 로 여는 방식 — 페이지가 건넨 `intent:` 의 component · selector 로 앱의 내보내지 않은 화면(알람 화면 등)까지 열 수 있는 잘 알려진 위험이 있고, 허용 목록을 두 곳(웹 · 앱)에 둬야 한다. 다리는 받는 값을 앱 id 와 검색어로 좁힌다.
- 모든 앱 스킴을 그대로 넘기기 — 위와 같은 까닭.
- `QUERY_ALL_PACKAGES` — Play 정책상 이 용도에 맞지 않고 필요 이상이다(패키지 공개 범위 문서).

### 3. 장소의 뜻은 모델이 판단하고, 약속의 장소 글마다 한 번, 결과는 약속에 저장한다

판정 모델에 세 보기(찾아 갈 곳 · 가는 곳 없음 · 어디인지 모름)의 확률을 묻는다. 출장 판단(D-AG-26)과 같이 첫 글자 확률(`oddsOf`)을 먼저, 안 되면 보기마다 JSON(`judge` `all`)을 쓴다. 서버는 `place.goMin` · `place.noneMin`(기본 0.6)만 적용한다. 「첫 글자 확률 → 안 되면 JSON」 대체와 「서버 프로세스마다 동시에 몇 개까지」 상한은 출장 판단(검토 대상 `server/lib/agenda/trip.js` 의 출장 판단 · `judges` 상한)에 이미 있으므로, 그 둘을 약속 판단이 함께 쓰는 작은 함수로 빼서 출장 판단과 장소 판단이 같이 쓴다(같은 일을 하는 두 번째 구현을 만들지 않음 — 독립 검증 B1-3). 질문 글은 약속 알림 스킬의 프롬프트(`prompts/place.md`), 기준값은 `rules.json` 의 `place` 에 둔다. 모델에는 셋만 보낸다: 제목, 장소 글(둘 다 글 속 주소는 기존 `hideUrls` 로 「(링크: 도메인)」), 참여 주소의 유무(주소 자체는 보내지 않음). 메모 · 원문 · 참여자 · 좌표는 보내지 않는다. 제목은 같은 판정 모델이 약속을 읽을 때 이미 본 글이라 새로 나가는 정보가 아니다. 스펙의 두 요구(「장소는 모델이…」 · 「길 안내는 … 검색어로만…」)가 이 셋을 같은 말로 적는다.

판단은 Home 이 약속을 보일 때(「다가오는 약속」과 「출장 준비」 목록을 만들 때) 판단이 없거나(장소 글이 바뀐) 약속에 대해 뒤에서 시작한다. Home 의 응답은 기다리지 않고, 끝나면 그 약속을 볼 수 있는 사람 모두(방 약속은 참여자, 메일 약속은 주인 — 기존 보이는 범위)에게 `agenda` 사건을 보낸다. 사건 통로(`server/lib/bus.js`)는 그 서버 프로세스에 붙은 연결로만 가므로, 판단한 서버에 붙은 화면은 그 자리에서 바뀌고 다른 서버에 붙은 화면은 다음에 Home 을 읽을 때 바뀐다. 기존 약속 알림의 `agenda` 사건도 같은 한계다. 그동안 그 화면의 단추는 묻는 단추로 동작하므로 틀린 링크가 생기지 않는다. 서버 사이 사건 전달(Redis 등)은 이 change 의 범위가 아니다 — 필요해지면 모든 사건에 함께 적용할 일이다. 결과는 약속 행의 새 열(`place` jsonb)에 「판단한 장소 글 · 결과 · 확률 · 모델」로 저장하고, 장소 글이 그대로면 다시 판단하지 않는다.

**고르지 않은 안:**
- 낱말 · 정규식(「온라인」 · 「Zoom」 · 「회의실」 목록) — 저장소 원칙 위반(사람 말의 뜻을 코드로 읽지 않는다). 「강남 위워크 (온라인 병행)」 같은 글을 가르지 못한다.
- 약속 읽기 모델의 답에 칸을 더하기 — 약속 읽기는 이 기능의 핵심 경로라 프롬프트를 바꾸면 회귀 위험이 크고, 이미 저장된 약속에는 소급되지 않는다.
- 약속을 읽을 때마다(`afterOps`) 판단 — 아무도 Home 에서 보지 않을 약속(지난 약속 · 7일 밖)까지 판단해 비용이 는다. 출장 판단과 달리 이 판단은 화면을 위한 것이라 볼 때 하면 된다(출장 카드는 7일 밖도 보이므로 출장 카드가 보일 때도 판단한다).
- 단추를 누를 때마다 판단 — 누를 때 1~2초 기다리고, 휴대폰 Chrome 은 사람의 누름에서 떨어진 시점의 앱 열기를 막는다(Chrome intent 문서). 같은 장소를 사람마다 · 누를 때마다 다시 판단해 비용도 는다.
- 서버 메모리에 결과를 두기 — 서버가 여럿이면 서버마다 다시 판단하고, 재시작하면 사라진다(설계 원칙: 상태는 공유 저장소에).

### 4. 모르면 묻는다 — 단추는 두되 누를 때 묻고, 답은 그 사람 · 그 장소 글에만 쓴다

「어디인지 모름」 · 판단 없음 · 판단 실패인 약속의 단추는 누르면 「어디로 안내할까요?」를 보인다. 입력 칸에는 장소 글을 그대로 넣는다(추측해 채우지 않음). 「이 곳으로 안내」는 같은 누름으로 앱을 열고 그 글을 그 사람의 답으로 저장한다(누름과 열기가 한 번이라 저장이 늦어도 열기는 막히지 않는다). 답은 `place_nav.people[<사람>]` 에 「답한 때의 장소 글」과 함께 두고, 약속의 장소 글이 바뀌면 쓰지 않는다. 「안내할 곳 없어요」도 같은 자리에 둔다.

**고르지 않은 안:**
- 묻는 약속마다 카드에 질문을 미리 띄우기 — 사무실 회의실 약속(「3층 회의실」)처럼 안내가 필요 없는 약속마다 질문이 쌓여 Home 이 시끄럽다. 길 안내를 원하는 사람만 누를 때 답하면 된다.
- 답을 약속 전체(방 사람 모두)에 쓰기 — 한 사람의 말이 다른 사람의 안내를 바꾼다. 「이건 아니에요」를 누른 사람에게만 적용하는 것(D-AG-05)과 같은 까닭이다.
- 모델이 고친 검색어(「대전 가람연수원 대강당」 → 「가람연수원」)를 쓰기 — 모델 호출이 한 번 더 들고, 사람이 보지 않은 글로 검색하게 된다. 1차는 장소 글 그대로 쓰고 검색 적중률을 시험(PL-M)으로 잰다.

### 5. 길 안내 앱은 사람마다 서버에, 설치 여부는 누를 때 그 기기에서 본다

고른 앱은 약속 알림 설정과 같은 자리(`pro_profile.agenda` jsonb 의 `nav`)에 둔다. 새 열이 필요 없고, 다른 기기에서도 같다. 지금 약속 알림 설정 저장은 `agenda` 칸을 `{on, leadMin}` 으로 통째로 바꾸고 보내지 않은 알림을 거둔 뒤 다시 잡는다. 그래서 (1) 약속 알림 설정 저장은 `nav` 를 지우지 않도록 jsonb 병합(`agenda || {on, leadMin}`)으로 바꾸고, (2) `nav` 만 바꾸는 저장은 `jsonb_set` 으로 그 키만 쓰고 알림을 거두거나 다시 잡지 않는다. 스펙 「두 설정은 서로 지우지 않는다」와 tasks 1.6 이 두 방향을 모두 시험한다. 기기마다 다른 「설치됐는가」는 누를 때 다리(`navApps()`)로 본다. 고른 앱이 그 기기에 없으면 열지 않고 「설치」 · 「다른 앱으로」 · 「웹 지도로」(결정 6 의 카카오 지도 웹 — proposal 의 「없으면 웹 지도 대체」)를 보인다.

**고르지 않은 안:**
- 앱 설정(SharedPreferences)에만 두기 — 기기를 바꾸면 다시 고르고, 웹(앱 밖)은 그 값을 모른다.
- 처음부터 하나를 기본으로 정하기(예: 네이버 지도) — 사람마다 쓰는 내비가 달라, 처음 한 번 묻고 기억하는 편이 덜 거슬린다.

### 6. 앱 밖에서는 카카오 지도 웹 「지도에서 보기」를 연다

다리가 없는 곳(PC · 휴대폰 브라우저 · 설치형 웹 앱 · 데스크톱 앱 · 옛 Android 앱)은 같은 판단 · 같은 묻기로 「지도에서 보기」를 보이고, 카카오 지도 웹의 공식 「지도 URL」(`/link/search/<검색어>` — PC · 모바일 웹 자동)을 새 창으로 연다.

**고르지 않은 안:**
- Google 지도 URL — 공식 URL 이지만 한국에서는 아직 자동차 · 도보 길찾기가 안 된다(2026-11~12 언론 보도, 공식 도움말로는 확인 못 함). 장소 검색만이면 쓸 수는 있으나 국내 장소 검색의 질도 확인하지 않았다.
- 네이버 지도 웹 주소 — 공식 문서에서 웹 검색 주소 꼴을 찾지 못했다.
- 휴대폰 Chrome 의 `intent://` — 웹에 두 번째 링크 생성기가 필요하다. 2차(#15).

### 7. 저장은 새 열 하나(SQL 088)이고, SQL 전에는 「약속 알림」처럼 조용히 기다린다

`pro_agenda_items` 에 `place_nav jsonb not null default '{}'` 를 더한다(번호 088 확정 — `server/sql/088_agenda_place.sql` · 확인 쿼리 `server/sql/verify/088_agenda_place.sql` · change 의 `deploy.json`). 열 이름을 `place` 로 하지 않은 것은 `pro_profile.place`(평소 있는 곳)와 열 없음 오류(42703)의 열 이름으로 헷갈리지 않게 하려는 것이다. 칸의 모양은 `{judged: {loc, state, p, by, model, at}, judging: <맡은 때>, retry: {loc, tries, next}, people: {<사람>: {loc, query | none, at}}}` 이다.

SQL 전에 대한 두 가지(독립 검증 B2-2 · B2-3 을 구현에서 확인한 것):
- 약속은 원래 `i.*` 로 읽으므로 이 열을 이름으로 부르는 읽기가 없다. 열이 없으면 `placeNav` 가 빈 값이 되어 단추는 묻는 단추가 되고, 「다가오는 약속」 · 「출장 준비」 목록은 비지 않는다(시험 PL-NS-01 — 개발 DB 에 088 을 돌리기 전에 실제로 확인). 처음 설계의 「따로 읽기」는 필요 없었다.
- 열 없음(42703 — `place_nav` 만)은 판단을 맡는 쓰기와 답 저장에서만 난다. 「place」 부분으로 경고를 한 번 남기고(067 의 경고와 따로) 10분 동안 판단을 쉰다. 판단 모델은 맡기(쓰기) 뒤에 부르므로 SQL 전에는 모델을 부르지 않는다. 답 저장은 503 `place_off`.
- 판단 결과와 사람별 답은 한 칸에 있으므로, 모든 쓰기는 지금 행의 값에 그 키만 `||` 로 더하거나 뺀다(맡기 · 결과 · 다시 묻기 · 답). 칸 전체를 읽어 고쳐 쓰지 않는다(시험 PL-I-04 — 답 쓰기와 판단 쓰기를 동시에).

**고르지 않은 안:**
- `created_by_model` jsonb 에 끼워 넣기 — 「약속을 읽은 모델의 기록」과 「장소 판단 · 사람의 답」이 한 칸에 섞인다.
- 사람별 답을 새 테이블에 — 판단과 답이 늘 같은 약속 행과 함께 쓰이고 함께 지워져야 한다(약속이 지워지면 함께 사라짐). `calendar` jsonb 가 이미 사람별 칸을 같은 방식으로 둔다.

### 8. 단추는 컴포넌트 하나로 세 카드에 끼운다

「다가오는 약속」 · 「출장 준비」 · 알림 카드는 같은 단추 컴포넌트(`src/components/PlaceButton.vue`)와 페이지 모듈(`src/navLink.js` — 다리 유무, 이 휴대폰에 있는 앱, 웹 지도 주소, 알림 → 약속 찾기)을 쓴다. 「어느 앱으로 열까요?」 · 「어디로 안내할까요?」 · 「…이 이 휴대폰에 없어요」는 떠 있는 창이 아니라 그 카드 안에 펼쳐진다(휴대폰에서 다른 카드를 가리지 않음). 다리를 찾는 일은 새로 만들지 않고 강력 알람의 기존 감지(`src/androidAlarm.js` 의 다리 찾기 — 시험에서 가짜 다리를 넘기는 방식 포함)를 함께 쓴다. 「길 안내를 열 수 있는가」는 그 다리에 `openNav` 가 있는지로만 본다(옛 0.2.0 앱은 다리는 있어도 `openNav` 가 없다). 알림 카드는 알림의 `url` 이 「다가오는 약속」 목록의 약속 `source.url` 과 같은 것이 **하나**일 때만 단추를 보인다(같은 메시지에서 정한 약속이 둘이면 보이지 않음). `agenda_trip` 알림은 `url` 의 약속 id 를 쓴다. 알림 행에 새 칸을 더하지 않는다(`notifications` 는 Process GPT 본판의 테이블).

**고르지 않은 안:**
- 알림 `url` 에 약속 id 를 붙이기 — 알림 카드의 「열기」는 그 `url` 을 끝까지 정확히 맞춰 메시지 · 메일을 열고, 푸시(`public/sw.js`)도 같은 `url` 을 페이지에 넘기므로 기존 열기를 깨뜨릴 수 있다.
- 카드마다 단추를 따로 만들기 — 같은 일을 하는 구현이 셋이 된다.

### 9. 티맵 · 카카오내비 · 바로 길 안내는 1차에 넣지 않는다(사용자 결정 2026-12-17)

티맵은 공식 URL Scheme 문서가 없고(공식은 앱 키가 필요한 SDK), 커뮤니티의 `tmap://` 꼴은 좌표가 필요하거나(`route`) Android 에서 확인된 적이 없다(`search?name=`). 카카오내비는 공식 SDK 가 있지만 카카오 디벨로퍼스 앱 등록(네이티브 앱 키 · 키 해시)과 좌표가 필요하다. 계획 검토에서 이것을 Q1 로 물었고, 사용자는 (가) — 공식 규격이 있고 키 · 비용이 없는 네이버 지도 · 카카오맵 · 휴대폰에 맡기기만 — 를 골랐다. 서버는 길 안내 앱 값으로 이 셋과 「매번 묻기」만 받고(`tmap` 은 400), 앱의 허용 목록도 이 셋뿐이다. 「휴대폰에 맡기기」(`geo:`)로 휴대폰에 있는 다른 지도 앱을 고를 수는 있으나, 티맵이 `geo:` 를 받는지는 확인하지 못했다.

**고르지 않은 안:** (나) 티맵을 문서 없는 꼴로 「실험」 표시와 함께, (다) 장소 → 좌표 변환 키를 두고 바로 길 안내 · 티맵 · 카카오내비 — 둘 다 사용자 결정으로 2차(비교표 #5~#7).

## 근거 — 딥링크 규격 조사(2026-12-16)

패키지 이름은 Google Play 의 앱 화면 제목으로 확인했다(2026-12-16).

| 앱 | 패키지 | 1차에 쓸 꼴 | 근거 | 확인 상태 |
|---|---|---|---|---|
| 네이버 지도 | `com.nhn.android.nmap` | `nmap://search?query={검색어}&appname=org.uengine.pgptpro` | [NAVER Cloud 「지도 앱 연동 URL Scheme」](https://guide-gov.ncloud-docs.com/docs/naveropenapiv3-maps-url-scheme-url-scheme): `appname` 필수(Android 는 applicationId), `/search` 는 `query` 만 필수, 미설치면 `market://details?id=com.nhn.android.nmap`, 앱 안 WebView 는 `shouldOverrideUrlLoading` 에서 직접 처리하라고 안내 | 공식 · 실기기 미확인 |
| 카카오맵 | `net.daum.android.map` | `kakaomap://search?q={검색어}` | [Kakao 지도 Android v2 URL Scheme](https://apis.map.kakao.com/android_v2/docs/api-guide/urlscheme/): 앱 6.0.0+, 예시 `kakaomap://search?q=맛집&p=37.3952,127.11044`(「지정된 좌표 중심으로 검색」), 미설치면 「동일 기능의 모바일웹스킴」, `geo:` 지원 예시 | 공식 · `p` 생략 시 동작은 문서에 없음 → 실기기 확인(안 되면 카카오맵은 #4 웹 지도로) |
| 카카오 지도 웹 | — | `https://map.kakao.com/link/search/{검색어}` | [Kakao 지도 Web API 가이드 「지도 URL」](https://apis.map.kakao.com/web/guide/): 「사용자의 환경에 따라 PC 버전 … 또는 모바일웹 … 으로 자동 연결」 | 공식 |
| 휴대폰 지도 앱 | (시스템) | `geo:0,0?q={검색어}` | [Android 공통 인텐트 — Show a location on a map](https://developer.android.com/guide/components/intents-common), [Google Maps intents](https://developer.android.com/guide/components/google-maps-intents) | 공식 · 네이버 지도 · 티맵의 `geo:` 처리는 확인 못 함 |
| 티맵 | `com.skt.tmap.ku` | 1차 없음 | 공식 URL Scheme 문서를 찾지 못함. SK open API 포럼: `TMapTapi.invokeRoute` 는 앱 키 인증 뒤에만 동작. 커뮤니티: `tmap://route?goalname=&goalx=(경도)&goaly=(위도)`, `tmap://search?name=`(iOS 사용자 보고) | 확인 못 함 |
| 카카오내비 | `com.locnall.KimGiSa` | 1차 없음 | [카카오내비 Android](https://developers.kakao.com/docs/ko/kakaonavi/android): `NaviClient.instance.navigateIntent(Location(이름, x, y), NaviOption(coordType = WGS84))`, 네이티브 앱 키 등록, `isKakaoNaviInstalled`, SDK 2.8.4 부터 미설치 시 웹 길안내 없음. [이해하기](https://developers.kakao.com/docs/ko/kakaonavi/common): 월 · 일 쿼터 | 공식(SDK · 키 필요) |
| 구글 지도 | `com.google.android.apps.maps` | 1차 없음 | [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)(키 없이, 앱 있으면 앱), `google.navigation:q=` 는 글 주소도 받음(Google Maps intents) | 공식 · 한국 길찾기 제약은 언론 보도로만 확인 |
| Chrome `intent:` | — | 2차 | [Android Intents with Chrome](https://developer.chrome.com/docs/android/intents): `S.browser_fallback_url`, 사람의 누름 없이는 열지 않음, BROWSABLE 만 | 공식 |
| 패키지 공개 범위 | — | `<queries>` | [Declaring package visibility needs](https://developer.android.com/training/package-visibility/declaring): API 30 이상 대상이면 `<package>` · `<intent>` 로 적음 | 공식 |
| 코레일+ · SRT | `com.korail.talk` · `kr.co.srail.newapp` | 2차 | Google Play 화면 제목으로 패키지 확인. 화면 지정 딥링크 공개 문서는 찾지 못함 | 확인 못 함 |

## 그림

지금 코드에 있는 것이다(구현 뒤 다시 그림).

### 구조

```mermaid
classDiagram
  class AgendaPlace["lib/agenda/place.js"] {
    <<module>>
    +placeRules(skill) rules
    +placeOn(rules) bool
    +placeState(item) text
    +placeOptions() go_none_unclear
    +judgePlace(item, deps) weights
    +decidePlace(p, rules) go_none_ask
    +searchWords(text) query
    +navOf(item, userId, rules) nav
    +owed(item, rules, now) bool
    +owePlaces(items, opts) job
    -claim(item, rules) bool
    -judgeOne(item, opts)
    +answerPlace(viewer, itemId, body) nav
    +placeMissing(e) bool
    +placeAbsent() bool
  }
  class Weigh["lib/agenda/weigh.js"] {
    <<module>>
    +weighOptions(state, question, options) weights
    +limiter() run_track_idle
  }
  class AgendaStore["lib/agenda/store.js"] {
    <<module>>
    +itemOf(row) item_placeNav
    +upcoming(viewer, place) views
    +viewOf(item, viewer, place) view_nav
    +prefsOf(userId) on_leadMin_nav
    +savePrefs(viewer, prefs)
    +saveNav(viewer, nav)
  }
  class AgendaTrip["lib/agenda/trip.js"] {
    <<module>>
    +judgeTrip(item) weights
    +tripsOf(viewer, place) cards
    +tripView(item, t, place) card_nav
  }
  class Routes["routes/agenda.js"] {
    <<module>>
    +GET agenda() items_trips_prefs
    +POST place(id) nav
    +GET_PUT prefs() nav
  }
  class Decide["lib/decide.js"] {
    <<module>>
    +oddsOf(state, question, options)
  }
  class Judge["lib/judge.js"] {
    <<module>>
    +judge(state, question, options, all)
  }
  class Bus["lib/bus.js"] {
    <<module>>
    +emit(userId, agenda)
  }
  class NavLink["src/navLink.js"] {
    <<module>>
    +canOpenApps(bridge) bool
    +navApps(bridge) apps
    +openApp(app, query, bridge) outcome
    +openStore(app, bridge)
    +webMapUrl(query) url
    +planOfNotice(n, items, trips) plan
  }
  class PlaceButton["src/components/PlaceButton.vue"] {
    <<component>>
    +press()
    +here()
    +nowhere()
    +pick(id)
  }
  class Cards["AgendaCard · TripCard · NotificationCard · AgendaSettings"] {
    <<component>>
  }
  class Bridge["MainActivity.Bridge"] {
    <<android>>
    +navApps() json
    +openNav(json) opened_missing_bad
    +openNavStore(id)
  }
  class NavApps["NavApps.kt"] {
    <<android>>
    +KNOWN naver_kakaomap_system
    +check(json) Ask
    +linkFor(app, query, appId) uri
    +storeLinks(id) uris
  }
  class NavLauncher["NavLauncher.kt"] {
    <<android>>
    +installed(ctx) json
    +open(activity, ask) outcome
    +openStore(activity, id) outcome
  }
  class Items["pro_agenda_items"] {
    <<table>>
    id uuid
    location text
    place_nav jsonb
  }
  class Profile["pro_profile"] {
    <<table>>
    agenda jsonb
  }
  Routes --> AgendaStore
  Routes --> AgendaTrip
  Routes --> AgendaPlace : 답 저장
  AgendaStore --> AgendaPlace : navOf · owePlaces
  AgendaTrip --> AgendaPlace : navOf · owePlaces
  AgendaTrip --> Weigh
  AgendaPlace --> Weigh
  Weigh --> Decide : 첫 글자 확률
  Weigh --> Judge : JSON 대체
  AgendaPlace --> Items : place_nav 키별 쓰기
  AgendaPlace --> Bus : agenda 사건
  AgendaStore --> Profile : agenda.nav
  Cards --> PlaceButton
  PlaceButton --> NavLink
  NavLink --> Bridge : 앱 안
  Bridge --> NavApps : 허용 목록 · 링크 꼴
  Bridge --> NavLauncher : 열기
```

### 흐름 — 판단과 길 안내

```mermaid
sequenceDiagram
  participant P as 사람(Android 앱)
  participant W as Lite 웹(PlaceButton · navLink)
  participant S as Lite 서버(routes/agenda · place)
  participant D as PostgreSQL
  participant M as 판정 모델
  participant A as 앱 다리(Bridge · NavApps)
  participant X as 지도 앱
  P->>W: Home 열기
  W->>S: GET /api/agenda
  S->>D: 약속 · place 읽기
  S-->>W: items[].nav (go · ask · 없음), prefs.nav
  opt 판단이 없거나 장소 글이 바뀐 약속
    S->>D: 맡기 — place_nav.judging(조건부 update: 이 장소 글을 이미 판단했거나 2분 안에 다른 서버가 맡았으면 건너뜀)
    S->>M: 제목 · 장소 글 · 참여 주소 유무 → 세 보기 확률
    alt 받음
      S->>D: place_nav.judged (장소 글 · 결과 · 확률) — 그 키만 (judging · retry 는 뺌)
      S-->>W: 볼 수 있는 사람 모두에게 agenda 사건(이 서버에 붙은 화면만) → 카드가 그 자리에서 바뀜
    else 못 받음
      S->>D: place_nav.retry (tries +1, next = 10분 뒤) — 카드는 묻는 단추
    end
  end
  P->>W: 「길 안내」 누름
  opt prefs.nav = ask(처음)
    W-->>P: 「어느 앱으로 열까요?」 시트(navApps 로 설치 표시)
    P->>W: 앱 고름 → PUT /api/agenda/prefs {nav}(「다음부터 이 앱으로」일 때)
  end
  alt nav = go 또는 내 답 있음
    W->>A: navApps() · openNav({app, query})
    alt 고른 앱이 있음
      A->>X: 공식 꼴의 검색 링크(앱이 만듦)
      A-->>W: opened
    else 없음
      A-->>W: missing → 「없어요」 · 설치 · 다른 앱으로 · 웹 지도로
    end
  else nav = ask
    W-->>P: 「어디로 안내할까요?」(장소 글 채움)
    P->>W: 「이 곳으로 안내」
    W->>A: openNav({app, query: 입력한 글})
    W->>S: POST /api/agenda/:id/place {query}
    S->>D: place_nav.people[나] = {장소 글, 답} — 그 키만
  end
```

### 흐름 — 앱 밖 · SQL 전

```mermaid
sequenceDiagram
  participant P as 사람(PC · 브라우저 · 옛 앱)
  participant W as Lite 웹
  participant S as Lite 서버
  participant K as 카카오 지도 웹
  P->>W: 「지도에서 보기」 누름
  alt nav = go 또는 내 답 있음
    W->>K: 새 창 /link/search/{검색어}
  else nav = ask
    W-->>P: 「어디로 안내할까요?」
    P->>W: 「이 곳으로 안내」
    W->>K: 새 창 /link/search/{입력한 글}
    W->>S: POST /api/agenda/:id/place
    alt place 열 없음(SQL 전)
      S-->>W: 503 place_off — 저장 안 함(열기는 이미 함) · 경고 한 번
    end
  end
```

### 배포

```mermaid
flowchart LR
  subgraph Phone["휴대폰"]
    App["Lite Android 앱 0.3.0<br/>WebView + Bridge · NavApps"]
    Naver["네이버 지도"]
    Kakao["카카오맵"]
    Geo["geo: 처리 지도 앱"]
  end
  subgraph Lite["Lite 서버(기존)"]
    Api["routes/agenda.js"]
    Place["lib/agenda/place.js"]
  end
  subgraph Model["판정 모델(기존 — context-router · LiteLLM)"]
    Odds["첫 글자 확률 / JSON"]
  end
  subgraph Db["Supabase PostgreSQL(기존)"]
    Col["pro_agenda_items.place_nav (SQL 088)"]
  end
  subgraph Web["카카오 지도 웹(앱 밖)"]
    Link["map.kakao.com/link/search"]
  end
  App -->|GET /api/agenda| Api
  Api --> Place
  Place --> Odds
  Place --> Col
  App -->|openNav| Naver
  App -->|openNav| Kakao
  App -->|openNav| Geo
  App -.->|앱 밖 · 옛 앱| Link
```

새 서비스 · 파드는 없다. 바뀌는 것: SQL 088 한 줄(새 열 — deploy.json), 끄는 스위치 `PRO_AGENDA_PLACE=0`(기본 켬 — `server/.env.example` 에 적음), APK 0.3.0, 휴대폰의 지도 앱과 카카오 지도 웹이라는 바깥 의존.

## 여러 사용자 · 여러 대일 때

- **상태**: 판단 결과 · 사람별 답은 `pro_agenda_items.place_nav`, 길 안내 앱은 `pro_profile.agenda.nav` — 모두 데이터베이스. 어느 서버가 받아도 같은 단추다. 서버 메모리에는 「지금 판단 중인 개수」만 둔다.
- **화면 갱신의 한계**: 판단 뒤의 `agenda` 사건은 그 서버에 붙은 연결로만 간다(기존 사건 통로가 프로세스 안). 다른 서버에 붙은 화면은 다음 Home 읽기에서 바뀌고, 그 사이 단추는 묻는 단추로 동작한다. 서버 사이 사건 전달은 모든 사건에 걸린 별도 일이다.
- **소유(임대)**: 판단을 시작하는 서버가 `place_nav.judging` 에 시각을 조건부 update 로 먼저 적는다(`calendar` 의 「추가 중」 5분 규칙과 같은 방식). 다른 서버는 그 표시가 2분 안이면 건너뛴다. 맡은 서버가 멈추면 2분 뒤 다른 서버가 이어받는다. 한 번의 판단 전체는 `place.timeoutMs` 의 두 배(16초)와 「임대 − 10초」 가운데 짧은 쪽(최소 1초)으로 끊고(그 뒤에 온 답은 버림 — 판정 서버 → 모델의 두 단계가 길어져도), 그래서 늘 임대보다 짧다 — 살아 있는 판단을 두 번 하지 않는다(독립 검증 B4-1 뒤 더함, 시험 PL-U-10).
- **상한과 줄**: 서버 프로세스마다 동시에 스킬 규칙 `place.judges`(3)개(출장 판단과 같은 `weigh.js` 의 limiter 를 따로 하나). 넘는 약속은 다음에 Home 을 볼 때 한다(따로 줄을 두지 않음 — 볼 때 다시 고르므로 잃는 일이 없다). 장소 글마다 실패는 `place.tries`(3)번, 다음 시도는 `place.retryMin`(10분) 뒤.
- **비용의 상한**: 모델 호출은 「약속의 장소 글 하나에 한 번(실패 시 세 번까지)」. 같은 방의 사람이 몇 명이든, 몇 번 Home 을 열든 늘지 않는다. Home 한 번이 판단 대상으로 내놓는 약속은 「다가오는 약속」 30개까지 + 그 사람의 열린 「출장 준비」 카드 수이고, 그 가운데 실제로 동시에 판단하는 것은 프로세스마다 셋이다.
- **늘고 줄 때**: 무거운 일이 없다(모델 호출 한 번, 브라우저 · CLI 없음). 작업 파드를 쓰지 않는다. 서버를 늘려도 판단은 임대로 한 번이다.
- **기기**: 「설치됐는가」는 누를 때 그 기기에서 본다(서버에 두지 않음). 같은 사람의 여러 기기는 같은 길 안내 앱 설정을 쓴다.
- **회사**: 판단 · 답 · 설정은 약속 · 프로필의 회사 범위를 따른다. 회사마다 스킬 규칙으로 기준값을 바꾸거나 끈다.

## Risks / Trade-offs

- [장소 글 그대로의 검색 적중이 낮을 수 있음(「강남역 11번 출구 앞 한우정」)] → 지도 앱이 결과를 보여 주고 사람이 고른다. 시험 PL-M 에서 실제 약속 장소 글 20개의 네이버 · 카카오 검색 적중을 재고, 낮으면 2차에 「모델이 다듬은 검색어(화면에 보여 줌)」나 좌표 변환을 검토한다.
- [카카오맵 `search` 가 `p` 없이 동작하는지 문서에 없음] → 구현 때 실기기(또는 앱을 깐 에뮬레이터)로 확인하고 record.md 에 남긴다. 안 되면 카카오맵 선택도 공식 웹 지도 URL 로 연다(앱이 있으면 그 화면에서 앱으로 넘어갈 수 있음).
- [지도 앱이 업데이트로 스킴을 바꿈] → 「opened」인데 검색이 안 되는 경우는 앱이 알 수 없다. 공식 문서의 꼴만 쓰고, 앱의 허용 목록은 앱 버전과 함께 고친다. 「휴대폰에 맡기기」(Android 공식)가 늘 남는다.
- [메일 약속의 장소 글은 바깥 사람이 쓴 말이다] → 지도 앱의 검색어로만 쓰이고(결과는 사람이 고름), 글 속 주소는 빼며, 앱 · 화면은 앱이 정한 것만 열린다. 모델 판단은 링크 · 글을 만들지 않고 세 보기의 확률만 낸다.
- [always-on-awareness 와 같은 파일(`MainActivity` · 매니페스트)을 동시에 고침] → 다리 함수 셋 · `<queries>` 만 더하는 작은 변경으로 두고, 먼저 병합되는 쪽 기준으로 다시 맞춘다.
- [milestone-trip-reminders 와 같은 카드] → 카드에는 컴포넌트 하나만 끼운다(그 change 가 먼저 병합되면 main 을 합칠 때 AgendaCard · TripCard 충돌을 푼다). SQL 번호는 열린 change 사이에 나눠 088 로 확정(2026-12-17 — 089 milestone-trip-reminders · 090 model-retry-skill-learning). 그 change 의 `agenda-reminders` 델타와 겹치지 않도록 이 change 는 새 능력에만 적는다.
- [묻는 약속의 「안내할 곳 없어요」를 잘못 누름] → 그 약속 · 그 장소 글에만 적용되고 장소가 바뀌면 다시 묻는다. 1차에는 되돌리기 단추가 없다(같은 약속의 남은 날이 짧음).
- [Google 을 고를 수 없음] → 한국에서는 길찾기가 아직 안 된다는 보도(공식 미확인)가 있어 1차 선택지에서 뺐다. 「휴대폰에 맡기기」로 구글 지도도 열 수 있다.

## 정한 것(계획 검토 뒤)

- **Q1 1차 길 안내 앱 — (가)**(사용자 2026-12-17): 네이버 지도 · 카카오맵 · 휴대폰에 맡기기. 티맵 · 카카오내비 · 좌표 변환 · 바로 길 안내는 2차(결정 9).

## 결과

2026-12-17 구현 · 시험(증거 `e2e/README.md` · `e2e/results/`):
- 서버 단위 PL-U-01~10 10/10(사례 `server/test/agenda-place-cases.json` 10건 — 경계 0.6 · 0.59), 페이지 모듈 PL-W-01~05 5/5.
- 개발 DB: SQL 088 전 PL-NS-01 1/1(모델을 부르지 않음 · 목록 그대로 · 답 저장 503), 088 을 두 번 적용하고 확인 쿼리 통과, 088 뒤 PL-I-01~06 6/6(두 서버 한 번 판단 · 2분 이어받기 · 세 번 다시 · 답과 판단이 서로 지우지 않음 · 설정 두 방향 · Home 이 기다리지 않음).
- 출장 판단을 `weigh.js` 로 옮긴 뒤 `agenda-trip.test.js` 12/12. 약속 단위 묶음은 부하 평균 235 에서 10초 fetch 시간 초과 둘(AG-NS-03 · PL-U-08)이 있었고, PL-U-08 은 부하가 낮을 때 세 번 모두 통과.
- 앱 AN-J 14/14(NavAppsTest 5), 디버그 APK 0.3.0.
- 실제 Lite 화면(이 작업 트리로 띄운 BFF · Vite, 장소 판단은 가짜 모델의 첫 글자 확률) Playwright F-PL-01~05 5/5 — 1280 · 390 낮 · 밤 · 영어, Android 앱의 다리는 가짜.
- 에뮬레이터 AN-E(실제 앱 0.3.0 · WebView, 작업 트리 BFF + 빌드한 웹): 이 휴대폰에 있는 앱 `navApps` = 네이버 지도(시험용 대역 — 같은 패키지 이름) · 휴대폰에 맡기기(Google 지도) 있음, 카카오맵 없음 → 「어느 앱으로 열까요?」 → 네이버 지도: 대역이 받은 링크 `nmap://search?query=%EA%B0%95…&appname=org.uengine.pgptpro`(로그) → 알림 카드에서 묻지 않고 바로 → 휴대폰에 맡기기: 실제 Google 지도가 `geo:0,0?q=대전역` 검색 결과로(사람이 고를 목록) → 카카오맵: 「카카오맵이 이 휴대폰에 없어요」 · 설치 · 다른 앱으로 · 웹 지도로 → `openNav({app:'tmap'})` 은 bad.
- 하지 않은 것: PL-M(실제 판정 모델 정확도 — 이 작업 트리의 서버 설정은 모델 401, 회사 게이트웨이 설정으로 돌릴 일), 실제 네이버 지도 · 카카오맵 앱에서의 열림(에뮬레이터에 두 앱이 없음 — 실기기 확인 남음), 카카오맵 검색에서 `p` 를 빼도 되는지(같은 까닭).
- 지켜볼 것: 장소 글 그대로의 지도 검색 적중(Google 지도는 지어낸 「대전 가람연수원」을 다른 곳으로 잡았다 — 사람이 결과에서 고르는 설계의 까닭), 판단을 받지 못한 약속의 묻는 단추 비율.
