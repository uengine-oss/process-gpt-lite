## 1. 안드로이드 앱 — 설정 (android/)

- [x] 1.1 `ServerAddress.kt` — 데스크톱 `server.js` 의 normalize · candidates · check 옮기기, 데스크톱 시험 사례 그대로 — `ServerAddressTest`(4)
- [x] 1.2 `SetupActivity` — 서버 고르기(회사 이름 안내 · 최근 서버 · 접근 암호 접기 · 실패 까닭 넷 · 취소), 강력 알람 절(필요한 것 · 다시 알림 시간 · 5초 뒤 시험)
- [x] 1.3 `Prefs` 최근 서버 · 알림 허용 물었는지, 앱 이름 「Process GPT Lite」 · 0.2.0, 한국어 · 영어 문구

## 2. 안드로이드 앱 — 강력 알람

- [x] 2.1 `Alarm` · `AlarmPolicy`(받은 것 · 울리는 것 다시 안 울림, 다시 알림 · 쉬기 시각, 앱 안 경로만) — `AlarmPolicyTest`(5)
- [x] 2.2 `AlarmService` — 포그라운드 서비스(mediaPlayback), 알람 스트림 소리 되풀이 · 음량 80% · 진동, 전체 화면 알림(받음 · N분 뒤 다시), 10분 무응답이면 쉬었다 다시
- [x] 2.3 `AlarmActivity` — 잠금 화면 위 · 화면 켬 · 뒤로 가기 막음 · 받음 · 다시 · 앱에서 보기
- [x] 2.4 `AlarmReceiver` · `AlarmStore` — setAlarmClock 깨우기(권한 없으면 덜 정확한 깨우기), 다시 켜짐 · 앱 바뀜 뒤 깨우기 다시 잡기, 받음 · 안 보낸 받음
- [x] 2.5 `MainActivity` 다리 — raiseAlarm · takeAcked · alarmSupport · openAlarmSettings, 앱으로 돌아오면 `pgl:alarm-acked`, 알람에서 연 경로
- [x] 2.6 디버그 빌드(`./gradlew assembleDebug`) · 에뮬레이터(Android 14)에서 시험 알람 · 실제 서버 알림으로 울리고 받음

## 3. 서버 · 웹

- [x] 3.1 `lib/alarms.js` — alarmOf · setAlarm · decideAlarm(judge) · afterSchedule · 시험 — AL-U(8)
- [x] 3.2 스킬 `skills/alarm-level` — 기준(judge.md) · 질문 · 보기 · rules.json, 회사 스킬 우선
- [x] 3.3 `lib/missions.js` 강력 루틴 결과 → `alarm_strong`, `lib/agent.js` 루틴 만든 뒤 판정(기다리지 않음)
- [x] 3.4 라우트 `POST /api/schedules/:id/alarm` · `POST /api/alarms/test`, 푸시 `requireInteraction`
- [x] 3.5 웹 `src/androidAlarm.js` · 알림 읽기 연결 · 묻기 칩 단추 · 강력 칩 · Home 카드 「받음」 · 웹 설정 「강력 알람 시험」 · 루틴 스위치 · 영문 사전 — androidAlarm 시험(5)
- [x] 3.6 실제 모델(회사 게이트웨이)로 세 경우 확인: 「강력한 알람으로」 → 강력, 「가진 주식 10% 떨어지면」 → 묻기, 「매일 아침 날씨」 → 보통

## 4. 문서

- [x] 4.1 스펙 델타 `android-app` · `strong-alarm`, 이 design.md(그림), 설계 노트 `docs/android-app/design.md`, 카탈로그 §126
- [x] 4.2 이 PR(#219)에서 아카이브 `openspec/changes/archive/2026-12-05-android-strong-alarm/` 로 옮기고 `openspec/specs/android-app` · `strong-alarm` 에 반영(스펙 증거 `e2e/README.md`), ADR 목록 `openspec/adr/README.md` 에 한 줄, 그림 `check_mermaid` 통과
