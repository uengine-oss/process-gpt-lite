## Why

2026-12-05 작업 보드 M-1205-02 요청: 「프로세스.지피티 라이트의 웹을 포장한 안드로이드 앱을 만들자. 설정부는 일렉트론 버전을 참고한다. 특이할 점은 강력알람 기능을 탑재하여 받을때까지 울리는 알람을 설정할 수 있다. 주로 주식 급락 상황등을 예시로 들 수 있고 말로 강력한 알람이라고 언급하거나 되물어서 상황별 알람의 수준을 정할 수 있도록 유도해준다」.

저장소의 `android/` 는 첫 공개 때의 뼈대(서버 주소 칸 하나)였고, 루틴 알림은 휴대폰 알림 한 번으로 끝났다. 주식 급락 · 서버 장애처럼 놓치면 손해가 큰 알림은 사람이 받을 때까지 울려야 한다.

## What Changes

- **안드로이드 앱 설정(데스크톱 방식)**: 서버 고르기를 데스크톱 앱의 규칙(`ServerAddress.kt` ← `desktop/src/server.js`)으로 바꾼다 — 회사 이름만 · 반쯤 친 스킴 · 복사한 페이지 주소, `/api/config` 확인, 최근 서버, 접근 암호. 앱 이름 「Process GPT Lite」, 0.2.0.
- **강력 알람(앱)**: `AlarmService`(포그라운드 서비스 · 알람 스트림 소리 · 진동 · 전체 화면 알림), `AlarmActivity`(잠금 화면 위 · 「받음」 · 「N분 뒤 다시」), `AlarmReceiver`(다시 알림 · 다시 켜짐), `AlarmStore` · `AlarmPolicy` · `AlarmSetup`(필요한 권한 보기). 설정에 강력 알람 절(필요한 것 · 다시 알림 시간 · 5초 뒤 시험 알람).
- **웹 ↔ 앱 다리**: `AndroidBridge.raiseAlarm` · `takeAcked` · `alarmSupport` · `openAlarmSettings`, 웹 `src/androidAlarm.js`(알림을 읽을 때 넘기기 · 받음을 서버 치우기로).
- **루틴의 알림 세기(서버)**: `pro_schedules.state.alarm`, 강력 루틴의 결과는 `alarm_strong` 알림 행, `POST /api/schedules/:id/alarm`, `POST /api/alarms/test`. 브라우저 푸시는 `requireInteraction`.
- **세기 정하기(모델 판단)**: 스킬 `skills/alarm-level` + `lib/judge.js`. 루틴을 만든 뒤 강력 · 묻기 · 보통을 판정해 칩(강력이면 「강력 알람 · 받을 때까지 울려요」, 묻기면 「강력 알람으로 할까요?」 단추 둘). 루틴 화면에 「강력 알람」 스위치.

## Capabilities

### New Capabilities
- `android-app`: 안드로이드 앱 — 웹 감싸기, 데스크톱 방식 서버 고르기, 강력 알람 설정 절, 웹 ↔ 앱 다리.
- `strong-alarm`: 루틴의 알림 세기 — 모델이 읽는 세기 · 되묻기, 받을 때까지 울림, 받음의 서버 반영.

### Modified Capabilities
- 없음

## Impact

- 앱: `android/app/src/main/java/org/uengine/pgptpro/*`(새 7개 · 고침 3개), 매니페스트 권한(알림 · 전체 화면 · 포그라운드 서비스 · 정확한 알람 · 진동 · 깨우기 · 부팅), JVM 시험 `android/app/src/test`.
- 서버: `lib/alarms.js`(새), `lib/missions.js` · `lib/agent.js` · `lib/notify.js` · `index.js`, 스킬 `skills/alarm-level`.
- 웹: `src/androidAlarm.js`(새), `stores/app.js` · `Message.vue` · `MissionList.vue` · `NotificationCard.vue` · `NotifyCard.vue` · `browserNotify.js` · `i18n/ko-en.json`.
- 저장: `pro_schedules.state.alarm`(기존 jsonb) · `notifications.type = 'alarm_strong'`. 새 테이블 · SQL · 환경 변수 없음. 서버 배포 구성 변화 없음.
- 남은 일: FCM(앱이 꺼져 있을 때 깨우기), 서명 · 릴리스, 대화로 세기 바꾸기(「그 알림 강력하게」).
