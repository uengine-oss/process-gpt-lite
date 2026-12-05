# 안드로이드 앱 — 시험과 증거

앱의 판단(서버 주소 · 알람 받음 · 다시 알림)은 JVM 단위 시험, 페이지 쪽 다리는 서버의 단위 시험(모델 · DB 없음)으로 확인한다. 실제 앱은 에뮬레이터(Android 14, `pgpt` AVD)에서 한 번 확인했다. 에뮬레이터의 개발 서버 · 웹 띄우는 순서는 회귀 카탈로그 §126(`e2e/README.md`)에 있다.

## 실행

```bash
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug        # AN-J: ServerAddressTest 4 · AlarmPolicyTest 5, 디버그 APK
cd server && node --test test/androidAlarm.test.js                                 # AA-U 5 (모델 · DB 없음)
# 에뮬레이터(AN-E): adb install -r android/app/build/outputs/apk/debug/app-debug.apk, adb reverse tcp:<웹 포트> tcp:<웹 포트>
```

## 스펙 시나리오 ↔ 시험

| 시나리오 | 시험 |
|---|---|
| 처음 켜면 서버 고르기 | AN-E-01 |
| 회사 이름만 넣어도 회사의 Lite 로 | AN-J `ServerAddressTest` normalizeLikeTheDesktopApp · aBareCompanyDomainAlsoTriesLite · checkFindsLiteBehindTheGateway |
| Lite 가 아닌 주소 | AN-J `ServerAddressTest` checkSaysWhyItFailed(주소 없음 · 연결 안 됨 · 접근 암호 · Lite 아님) |
| 시험 알람이 잠금 화면 위로 | AN-E-02 |
| 같은 알림은 한 번만 울린다 | AN-J `AlarmPolicyTest` ringsOnlyForAStrongAlarmWithAnId · ringsUntilAnsweredAndNotTwice, AA-U raisePending |
| (요구사항) 알람 화면에서 여는 곳은 앱 안의 경로뿐 | AN-J `AlarmPolicyTest` neverOpensAnotherSiteFromTheLockScreen |
| (요구사항) 받음은 `takeAcked()` 로 넘어가 서버에 치우기로 | AA-U syncAcked · watchAcks, AN-E-06 |
| (요구사항) 「앱 알람 설정 열기」 | AA-U openAlarmSettings |

## 결과 (2026-12-05)

- AN-J 9/9 통과(`ServerAddressTest` 4 · `AlarmPolicyTest` 5), `./gradlew assembleDebug` 디버그 APK 빌드 통과
- AA-U 5/5 통과
- 에뮬레이터 AN-E-01 · 02 · 06: 처음 켜면 「서버 고르기」 → 연결하면 로그인 화면, 「시험 알람 (5초 뒤)」이 잠긴 화면을 켜며 알람 화면으로 뜨고 알람 스트림(`USAGE_ALARM`)에서 소리가 났으며 「받음」으로 멈춤, 강력 루틴 결과의 `alarm_strong` 행 둘을 「받음」 하자 두 행 모두 서버에서 `is_checked`

## 다시 돌림 (2026-12-05 오후, main 병합 뒤 — #209 · #211)

- AN-J 9/9 통과(`testDebugUnitTest --rerun`, JDK 17)
- 서버 단위 `alarms` · `androidAlarm` · `i18n-dictionary` 16/16 통과, `vite build` 통과
