# 시험과 증거 — android-context-app-links (길 안내)

스펙 델타 `specs/context-app-links` · `specs/android-app`. 서버 규칙은 모델 · DB 없이, DB 동작은 개발 DB(:54322)에서 SQL 088 전후로, 화면은 이 작업 트리로 띄운 실제 Lite(Playwright — 가짜 모델이 장소 판단의 첫 글자 확률만 답함), 앱은 JVM 시험과 에뮬레이터(AVD `harkalarm-test` 읽기 전용 인스턴스 · Android 14)에서 확인했다. 사람 · 곳은 지어낸 것이다.

```bash
cd server && node --test test/agenda-place.test.js test/navLink.test.js                     # PL-U-01~11 · PL-W-01~05 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/agenda-place.integration.test.js           # 088 전 PL-NS-01, 088 뒤 PL-I-01~06 (개발 DB, 회사 agenda-place-it)
cd server && AGENDA_PLACE_EVAL=1 node --test test/agenda-place-eval.test.js                  # PL-M 실제 판정 모델(서버 설정의 게이트웨이) — 아직 못 돌림
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug                    # AN-J NavAppsTest 5 (+ 기존 9)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/context-app-links.spec.js   # F-PL-01~05
# AN-E: pgpt-pro/demo/product/context-app-links-demo-ko/stack.mjs(작업 트리 BFF :9041 · 빌드한 웹 :5441) + android.mjs(adb · WebView DevTools)
```

## 시나리오 ↔ 증거 (`results/`)

| 스펙 시나리오 | 시험 | 증거 |
|---|---|---|
| 강남역 스타벅스 약속에서 길 안내 | F-PL-02 · AN-E(네이버 지도 대역이 받은 링크) | `f-pl-02-phone.png` · `an-e-02-naver-standin.png` · `an-e.txt` |
| 온라인 회의에는 단추가 없다 | F-PL-01 · PL-U-01 · AN-E | `f-pl-01-desk.png` |
| 1시간 뒤 알림 카드에서 길 안내 | F-PL-04 · PL-W-05 · AN-E | `f-pl-04-phone-notices.png` · `an-e-03-notice.png` |
| 출장 준비 카드에서 길 안내 | F-PL-04 · AN-E(휴대폰에 맡기기 → Google 지도) | `f-pl-04-phone-trip.png` · `an-e-04-geo-maps.png` |
| 다른 사람의 약속 | PL-I-04 | `integration-after-088.txt` |
| 판단 사례 | PL-U-01(`server/test/agenda-place-cases.json` 10건) · PL-M(남음) | — |
| 장소가 바뀌면 다시 판단한다 | PL-U-05 · PL-I-04 | `integration-after-088.txt` |
| 모델이 없어도 Home 은 기다리지 않는다 | PL-I-03 · PL-I-06 | `integration-after-088.txt` |
| 회사가 길 안내를 껐다 | PL-U-05 · PL-U-08 · PL-U-09 | — |
| 본사 7층 대회의실 | F-PL-01 · PL-I-04 | `f-pl-01-desk-ask.png` |
| 안내할 곳 없어요 · 장소가 바뀌면 답을 다시 받는다 · 받지 않는 답 | PL-U-05 · PL-I-04 | `integration-after-088.txt` |
| 처음 누르면 고르고 기억한다 | F-PL-02 · AN-E | `f-pl-02-phone-pick.png` · `an-e-01-pick.png` |
| 고른 앱이 이 휴대폰에 없다 | F-PL-03 · AN-E | `f-pl-03-phone-dark-missing.png` · `an-e-05-missing.png` |
| 정해진 값만 받는다 · 두 설정은 서로 지우지 않는다 | PL-U-08 · PL-I-05 · F-PL-03 | `f-pl-03-phone-dark-settings.png` |
| PC 에서 지도에서 보기 · 길 안내를 모르는 옛 앱 | F-PL-01 · PL-W-01 | `f-pl-01-desk.png` |
| 메일 약속의 장소에 주소가 섞여 있다 | PL-U-02 · PL-U-04 | — |
| SQL 실행 전에 배포된 서버 | PL-NS-01(088 전 실제 DB) · PL-U-07 | `integration-before-088.txt` · `sql-088-dev.txt` |
| 두 서버가 동시에 같은 약속을 본다 · 판단하던 서버가 멈춘다 | PL-I-01 · PL-I-02 · PL-U-10(판단 시간 상한) · PL-U-11(프로세스당 상한 · 줄 없음) | `integration-after-088.txt` |
| 영어를 고른 김서연 | F-PL-05 | `f-pl-05-phone-dark-en.png` |
| (android-app) 네이버 지도가 있는 휴대폰 · 없는 앱 · 정해 두지 않은 앱 · 검색어 속 글자 | AN-J NavAppsTest · AN-E | `an-e.txt` |
