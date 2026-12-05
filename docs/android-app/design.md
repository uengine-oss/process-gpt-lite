# 안드로이드 앱 — 설계 노트

결정의 까닭 · 고르지 않은 안 · 그림은 OpenSpec 변경 `openspec/changes/archive/2026-12-05-android-strong-alarm/design.md`(ADR, PR #219 에서 아카이브)에 있다. 이 노트는 날짜별로 무엇을 바꿨는지만 적는다.

## 2026-12-05 — 설정을 데스크톱 방식으로, 강력 알람 (작업 보드 M-1205-02)

**무엇을 왜**: 「웹을 포장한 안드로이드 앱 … 설정부는 일렉트론 버전을 참고 … 받을때까지 울리는 알람 … 말로 강력한 알람이라고 언급하거나 되물어서」. `android/` 뼈대를 키웠다.

**구성 요소와 흐름**
- 설정: `SetupActivity` + `ServerAddress`(데스크톱 `desktop/src/server.js` 를 옮김 — 같은 시험 사례) + `Prefs.recent`.
- 강력 알람(앱): `AlarmService`(소리 · 진동 · 전체 화면 알림) → `AlarmActivity`(잠금 화면 위) → 받음 · 다시. `AlarmReceiver` 가 다시 알림 · 다시 켜짐을 맡고, `AlarmStore` 가 울리는 것 · 받은 것 · 안 보낸 받음을 기억한다.
- 다리: 페이지(`src/androidAlarm.js`)가 Home 알림 중 `alarm_strong` 을 `AndroidBridge.raiseAlarm` 으로 넘기고, 받음은 `takeAcked` → `POST /api/notifications/:id/dismiss`.
- 서버: `lib/alarms.js`(세기 저장 · 판정 · 칩), `lib/missions.js`(강력 루틴 결과 → `alarm_strong` 행), 스킬 `skills/alarm-level`.

**고른 것과 버린 것**: 첫 판은 페이지 다리로 전한다(FCM 은 Firebase · 서명이 필요해 다음 단계). 세기는 `state.alarm`(새 테이블 없음). 세기는 판정 모델이 스킬의 기준으로 읽는다(낱말 규칙 없음). 받음은 로그인한 페이지가 서버에 알린다(앱은 토큰을 갖지 않음). 결정 기록은 작업 보드 M-1205-02 의 설계 판단.

**시험**: `android` JVM `ServerAddressTest` · `AlarmPolicyTest`, 서버 `test/alarms.test.js`(AL-U) · `test/androidAlarm.test.js`, 에뮬레이터 확인(카탈로그 §126, 스펙 증거 `openspec/specs/android-app/e2e/README.md` · `openspec/specs/strong-alarm/e2e/README.md`).

**빌드**: `cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`(디버그 서명 — 배포용 아님). `android/local.properties` 에 `sdk.dir` 를 둔다(커밋하지 않음).
