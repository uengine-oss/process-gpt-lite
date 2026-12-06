# 안드로이드 앱 — Lite 웹을 감싸고, 서버는 데스크톱 앱처럼 고르며, 강력 알람을 울린다

## Purpose
2026-12-05 작업 보드 M-1205-02 요청: 「프로세스.지피티 라이트의 웹을 포장한 안드로이드 앱을 만들자. 설정부는 일렉트론 버전을 참고한다. 특이할 점은 강력알람 기능을 탑재하여 받을때까지 울리는 알람을 설정할 수 있다. 주로 주식 급락 상황등을 예시로 들 수 있고 말로 강력한 알람이라고 언급하거나 되물어서 상황별 알람의 수준을 정할 수 있도록 유도해준다」.

그때까지 저장소의 안드로이드 앱은 첫 공개 때의 뼈대였다. 서버 주소 칸 하나와 접근 암호 칸만 있었고, 주소는 `https://` 를 붙이는 것 말고는 읽지 않았다. 그 사이 데스크톱 앱은 회사 이름만 넣어도 회사의 Lite 로 가고, 복사한 페이지 주소를 줄이고, 연결 전에 그 주소에 Lite 가 있는지 확인하도록 다듬어졌다.

이 스펙은 안드로이드 앱이 Lite 웹을 감싸는 방법(화면 · 로그인 · 채팅 · 루틴은 모두 서버의 웹, 앱은 웹이 못 하는 것만 더한다), 데스크톱 앱과 같은 규칙으로 서버를 고르는 설정 화면, 강력 알람에 필요한 휴대폰 설정, 웹과 앱이 알람을 주고받는 다리를 정한다. 루틴의 알림 세기와 받을 때까지 울리는 동작 자체는 스펙 `strong-alarm` 이 정한다. 앱을 닫아 둔 휴대폰을 서버가 깨우는 푸시(FCM), 서명 · 스토어 등록은 범위 밖이다(남은 일).

설계(ADR)는 `openspec/changes/archive/2026-12-05-android-strong-alarm/design.md`, 시험과 증거는 `e2e/README.md`(이 폴더)와 회귀 카탈로그 §126 에 있다.

## Requirements

### Requirement: 안드로이드 앱은 Lite 웹을 감싼다
Android 앱(「Process GPT Lite」, `android/`)은 고른 서버의 Lite 웹을 화면 가득 보여야 한다(SHALL). 화면 · 로그인 · 채팅 · 루틴은 모두 서버의 웹이고, 앱은 웹이 못 하는 것만 더한다: 파일 올리기, 마이크 · 카메라(페이지가 물을 때만), 뒤로 가기(웹 기록), 맨 위에서 당겨 새로 고침, 서버 앞 접근 암호, 다른 사이트 링크는 브라우저로, `window.AndroidBridge`. 앱의 User-Agent 끝에는 `pgpt-lite-android/<버전>` 이 붙는다. 처음 켜면 Android 13 이상에서 알림 허용을 한 번 묻는다.

#### Scenario: 처음 켜면 서버 고르기
- **WHEN** 서버를 고른 적 없는 앱을 켠다
- **THEN** 「서버 고르기」 화면이 보이고, 연결하면 그 서버의 웹(로그인 화면)이 보인다

### Requirement: 서버는 데스크톱 앱과 같은 규칙으로 고른다
앱의 설정은 데스크톱 앱(`desktop/src/server.js`)과 같은 입력을 같은 서버로 읽어야 한다(SHALL): 회사 이름만(「acme」 → `https://acme.process-gpt.io`), 반쯤 친 스킴(「https//」 · 「http;//」 · 「https:/」), 빈칸, 주소창에서 복사한 페이지 주소(…/lite/chat/c/… → …/lite), `.process-gpt` 만, `localhost` · 사내 IP · `.local` 은 http. 계정이 든 주소 · http(s) 아닌 주소는 받지 않는다. 맨 회사 도메인이면 `/lite` 도 시도하며, `/api/config` 에 Lite 의 표시가 있어야 저장한다. 실패하면 「주소를 넣어 주세요」 · 「서버에 연결하지 못했어요」 · 「접근 암호가 필요하거나 맞지 않아요」(암호 칸을 펼침) · 「해당 주소에서 Process GPT Lite를 찾지 못했어요」로 나눠 말한다. 최근 서버 5개를 칩으로 보이고, 저장한 서버가 있으면 「취소」로 돌아간다. 앱 아이콘을 길게 누르면 「서버 · 알람 설정」이 있다. 시험(`ServerAddressTest`)은 데스크톱 시험의 사례를 그대로 쓴다.

#### Scenario: 회사 이름만 넣어도 회사의 Lite 로
- **WHEN** 설정에 「acme」를 넣고 「연결」을 누른다
- **THEN** 앱은 `https://acme.process-gpt.io/api/config` 다음 `https://acme.process-gpt.io/lite/api/config` 를 묻고, Lite 가 답한 `https://acme.process-gpt.io/lite` 를 저장해 연다

#### Scenario: Lite 가 아닌 주소
- **WHEN** Lite 가 아닌 웹 서버 주소를 넣고 「연결」을 누른다
- **THEN** 저장하지 않고 「해당 주소에서 Process GPT Lite를 찾지 못했어요」를 보인다

### Requirement: 설정 화면은 강력 알람에 필요한 것을 보인다
설정 화면의 「강력 알람」 절은 알림 허용 · 잠금 화면 위 알람 화면 · 정확한 시각 알람 · 배터리 제한 없음(권장)을 ✓ 로 보여야 하고(SHALL), 안 된 것에는 그 시스템 설정을 여는 「켜기」를 둔다. 「다시 알림」 시간(3 · 5 · 10분)을 고르고, 「시험 알람 (5초 뒤)」으로 서버 없이 이 휴대폰에서 알람을 울려 본다(그 시험의 받음은 서버에 보내지 않는다). 웹의 「앱 알람 설정 열기」(`AndroidBridge.openAlarmSettings`)는 이 절로 바로 연다.

#### Scenario: 시험 알람이 잠금 화면 위로
- **WHEN** 「시험 알람 (5초 뒤)」을 누르고 화면을 잠근다
- **THEN** 5초 뒤 화면이 켜지며 잠금 화면 위에 「강력 알람 시험」이 뜨고 알람 소리가 나며, 「받음」을 누르면 멈춘다

### Requirement: 웹과 앱은 다리로 알람을 주고받는다
앱은 페이지에 `window.AndroidBridge` 의 `raiseAlarm(json)` · `takeAcked()` · `alarmSupport()` · `openAlarmSettings()` 를 주어야 한다(SHALL). 페이지(`src/androidAlarm.js`)는 Home 의 알림을 읽을 때마다 `alarm_strong` 알림을 한 페이지에서 한 번 `raiseAlarm({id, title, text, url, level})` 으로 넘긴다. 앱은 id 가 없거나 강력이 아니면 「bad」, 이미 받았으면 「answered」, 울리는 중이면 「ringing」, 새로 울리면 「ring」을 돌려준다. 알람 화면에서 여는 곳은 웹 앱 안의 경로뿐이다(다른 사이트 주소는 버림). 「받음」한 id 는 앱에 쌓였다가 `takeAcked()` 로 한 번씩 넘어가고, 페이지는 앞으로 올 때 · 앱이 `pgl:alarm-acked` 를 보낼 때 · 알림을 읽기 전에 그 id 들을 서버에 치우기로 보낸다. 앱은 로그인 토큰을 따로 갖지 않는다.

#### Scenario: 같은 알림은 한 번만 울린다
- **WHEN** 페이지가 같은 `alarm_strong` 알림을 두 번 넘긴다(다시 읽기 · 새로 고침)
- **THEN** 앱은 처음에만 울리고, 이미 받은 알림이면 「answered」를 돌려주며 울리지 않는다
