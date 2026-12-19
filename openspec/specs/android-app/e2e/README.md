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

## 상시 상황인식 (change `android-always-on-awareness`, 2026-12-16)

휴대폰 안의 판단(구간 나누기 · 계획 · 대화 묶기 · 판단 읽기 · 스킬 읽기)은 JVM 시험(AW-J), 서버와 페이지 다리는 단위 시험(AW-U, 모델 · DB 없음), 페이지 ↔ 서버 ↔ Home 카드는 가짜 `window.AndroidBridge` 로 Playwright(AW-F), 실제 앱 · 실제 모델(VAD · Whisper · LLM)은 에뮬레이터(Android 14, arm64, `pgpt` AVD 를 `-memory 8192` 로)에서 확인했다(AW-E). 한국어 대화는 맥의 음성(「Yuna」)으로 만든 16 kHz WAV 를 디버그 빌드의 수신기로 마이크 대신 넣었다.

```bash
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug     # AW-J 39 (+ 기존 AN-J 9), 디버그 APK (네이티브는 NDK r27 · CMake 3.22)
cd server && node --test test/awareness.test.js test/androidAwareness.test.js   # AW-U 11
# AW-F: 개발 서버 둘째 판(PRO_PORT=8797 PRO_BACKGROUND=0) + vite(--port 5197, PRO_API_TARGET=http://127.0.0.1:8797)
cd e2e && PGPT_URL=http://localhost:5197 API_URL=http://localhost:8797 npx playwright test tests/feature/android-awareness.spec.js --project=feature
# AW-E: adb install -r …/app-debug.apk → 설정 › 상시 상황인식 켜기 → (모델 내려받기) →
#   adb push clue.wav /sdcard/Android/data/org.uengine.pgptpro/files/
#   adb shell am broadcast -a org.uengine.pgptpro.awareness.FEED -n org.uengine.pgptpro/.awareness.AwarenessDebugReceiver --es wav clue.wav
#   통화: adb emu gsm call / accept / cancel · 배터리: dumpsys battery unplug · set level 15 / 5 · 열: cmd thermalservice override-status 3 / 2
```

| 시나리오 | 시험 |
|---|---|
| 처음 켤 때 동의를 받는다 | AW-E-01 (`results/aw-e-02-consent.png` · `aw-e-03-mic-permission.png`) |
| 켜진 동안 늘 보이고, 끄면 바로 멈춘다 | AW-E-01 (`aw-e-04-on.png` — 상태 표시줄의 마이크 표시, 서비스 `types=0x80`(microphone)) |
| 휴대폰 안의 모델을 돌릴 수 없는 휴대폰 | AW-J `WavTest.theLibraryNeedsDotProductAndHalfFloats` |
| 한국어 대화가 받아쓴 글이 된다 | AW-E-02 · AW-J `SegmenterTest` |
| 백업 · 기기 이전에도 들은 말 · 음성은 포함되지 않는다 | AW-J `BackupRulesTest`(2 — 매니페스트가 두 규칙 파일을 가리키고, 클라우드 백업 · 기기 이전 · 옛 자동 백업이 `files/awareness/` · `pgpt-awareness` 를 뺌) — 실제 백업 실행은 하지 않음 |
| 조용하거나 짧은 소리는 받아쓰지 않는다 | AW-J `SegmenterTest.aCoughIsNotSpeech` |
| 약속과 할 일이 있는 대화는 단서가 된다 | AW-E-02 (`aw-e-05-clue-headsup.png`) · 맥 실측 `changes/android-always-on-awareness/research/judge-models.md` · AW-J `JudgeTest` · `ConversationTest` |
| 텔레비전 소리는 단서가 아니다 | 맥 실측(같은 모델 · 문법 · 기준 글, 0.00) · AW-E-03 |
| 위험은 바로 알린다 | 맥 실측(1.00, high) · AW-J `AwarenessRulesTest`(notifies) |
| 앱을 열면 단서가 Home 카드로 | AW-F-02 (`aw-f-02-home-card.png`) · AW-U syncClues |
| 같은 단서는 카드 하나 | AW-F-01 · AW-U addClues |
| 다른 서버 · 다른 계정에는 넘기지 않는다 | AW-J `ClueBookTest`(4) · AW-U syncClues(로그인 전엔 묻지 않음 · 그 사람으로 묻고 알림) · AW-F-02(페이지가 로그인한 사람의 id 로 묻고 알림) |
| 꼴이 맞지 않는 회사 판은 쓰지 않는다 | AW-J `AwarenessRulesTest`(회사 판 · 범위 · 모델 항목 검사) — 저장 거절은 코드 검토(`putSkill`) |
| 끄면 내려받기도 멈추고, 다시 켜면 이어 받는다 | (코드 검토 — 내려받기의 멈춤 조건 · `.part` 이어 받기; 에뮬레이터 시험 없음) |
| 저장 공간이 모자라면 받지 않고 알린다 | (코드 검토 — 남은 공간 검사; 에뮬레이터 시험 없음) |
| 한 시간의 상한에 걸리면 휴대폰에서 기다린다 | AW-U addClues(maxPerRequest · maxPerHour → later) · syncClues(later 는 남음) |
| 「대화로 이어 가기」 | AW-F-02 (`aw-f-02-chat-draft.png`) |
| 처음 켜면 모델을 받는 동안 말소리를 모아 둔다 | AW-E-01 (`aw-e-04-on.png` 「모델 내려받는 중 · whisper-small-q5_1 6%」), AW-E-06(목록이 바뀌어 4B 를 받는 동안 「모델 내려받는 중 · qwen3-4b… 9% → 90%」), AW-E-07(마지막 빌드 — 4B 를 받는 동안 `clue.wav` 가 큐에 1개 「받아쓰기를 기다리는 말 1개」 `aw-e-11-models-waiting-speech.png`, 「끄기」 → 서비스 · 알림 사라짐) |
| 내용이 다른 모델 파일은 쓰지 않는다 | (코드 검토 — SHA-256 이 다르면 지움; 실기기 · 에뮬레이터 시험 없음) |
| 전화가 끝나면 다시 듣는다 | AW-E-04 (`aw-e-06-call-paused.png`) · AW-J `AwarenessPolicyTest.aCallPausesAndItComesBackAfter` |
| 앱이 업데이트된 뒤 | AW-E-05 (`aw-e-08-resume-notice.png`) |
| 「충전할 때만」은 충전할 때 한꺼번에 | AW-E-04 (`aw-e-07-charge-only-waiting.png`) · AW-J `AwarenessPolicyTest` |
| 배터리가 거의 없으면 쉬고, 충전하면 다시 | AW-E-04 · AW-J `AwarenessPolicyTest` |
| 뜨거우면 쉬고, 따뜻하면 미룬다 | AW-E-04 · AW-J `AwarenessPolicyTest` |
| (요구사항) 다른 앱이 마이크를 쓰는 동안 · 시스템이 끝낸 서비스 다시 시작 | 코드 검토만(에뮬레이터 시험 없음 — 남은 일) |

### 결과 (2026-12-16)

- AW-J 39/39 통과(+ 기존 AN-J 9/9 — spec-check 뒤 `ClueBookTest` 4 · `BackupRulesTest` 2 를 더함), `./gradlew assembleDebug` 통과(APK 3.2 MB → 15.4 MB, 네이티브 `libpgpt_ondevice.so` arm64).
- AW-U 11/11 통과(`awareness` 6 · `androidAwareness` 5), 함께 돌린 `androidAlarm` · `alarms` · `i18n-dictionary` 16/16.
- AW-F 2/2 통과(15초).
- AW-E-01: 동의 창 → 마이크 허용 → 서비스 microphone 포그라운드 · 상태 표시줄 마이크 표시, 앱이 Whisper small q5_1(190 MB) · LLM 을 Hugging Face 에서 내려받아 SHA-256 확인(`.ok`).
- AW-E-02: `clue.wav`(18.6초) → 구간 1개 17.2초 → 받아쓰기 5.0초 「김 과장님 내일 오후 3시에 본사 회의실에서 계약서 검토 회의를 하기로 했습니다. 그 전에 견적서를 수정해서 오늘 저녁 6시까지 메일로 보내주세요. 네 알겠습니다. 6시까지 꼭 보내드리겠습니다.」 → 대화가 조용해진 뒤 판단(그때 모델 Qwen2.5-1.5B, 9.7초) → 단서 · 「상황 · …」 알림. 이 실행 앞뒤로 VAD 가 어떤 소리에도 0.3487 을 낸 적이 있다 — 스트리밍 VAD 의 LSTM 상태를 처음에 비우지 않아 앱 프로세스의 메모리 찌꺼기로 포화된 것(새 프로세스의 단독 실행 파일 `vadtest` 는 맞았음). VAD 를 열자마자 비우게 고쳤다.
- AW-E-04: 전화 울림 · 통화 중 「통화 중이라 쉬어요」 → 끊으면 「듣는 중」, 배터리 15% 「배터리를 아끼는 중」 · 5% 「배터리가 거의 없어 쉬어요」 · 50% 「듣는 중」, 열 심각 「뜨거워 쉬어요」 · 보통 「따뜻해 받아쓰기를 미뤄요」 · 해제 「듣는 중」, 「충전할 때만」 + 충전기 뺌 → `chatter.wav` 가 큐에 1개(「기다리는 말 1개」) → 충전기 꽂음 → 받아쓰기 「오늘 점심은 뭐 먹을까요? 김치찌개 어때요? 좋아요. 그럼 12시에 내려가요.」.
- AW-E-05: 앱 업데이트(`adb install -r`) 뒤 「상시 상황인식을 다시 켤까요?」 → 누르면 다시 듣기.
- 판단 모델을 맥에서 다섯 대화로 잰 뒤(`research/judge-models.md`) 목록을 Qwen3-4B-Instruct-2507(메모리 ≥ 7 GB) · Qwen3-1.7B 로 바꾸고 판단을 두 걸음 · 확률로 바꿨다. AW-E-06: 앱이 바뀐 목록으로 옛 모델을 지우고 4B(2.5 GB)를 받음.
- AW-E-03(12-16 23:52~23:59, Qwen3-4B-Instruct-2507): `clue.wav` → 받아쓰기 4.3초 → 판단 22.4초 「true high 1.00」 → 항목 2개 14.3초 · 「상황 · 본사 회의실에서의 계약서 검토 회의」 알림, `tv.wav` → 판단 19.9초 「false low 0.00」(단서 없음), `fire.wav` → 판단 18.3초 「true high 1.00」 → 항목 1개 · 「상황 · …연기 발생 상황」 알림 (`aw-e-09-clues-4b.png` · `aw-e-10-settings-clues.png`).
- AW-E-07(12-17 00:14, 마지막 빌드 — 계획을 블록마다 읽던 시스템 질의를 1초 · 10초 캐시로 바꾼 뒤): 동의 → 켜짐 → Whisper 받음 · 4B 받는 중에 `clue.wav` → VAD 최고 확률 0.99999964 · 구간 1개 큐로 → 「끄기」 → 서비스 0 · 알림 없음. 시험 뒤 앱의 상시 상황인식 데이터(모델 · 단서 · 들은 말)를 지웠다.
- 하지 못한 것: 에뮬레이터 WebView 로 실제 서버에 로그인한 다리 → Home 카드(가짜 다리 AW-F-02 로 대신 — 앱이 넘기는 단서의 꼴은 AW-J `JudgeTest.theClueCarriesTheVerdictNotWhatWasHeard` 와 AW-U `checkClue` 가 같은 칸을 본다), 실기기 배터리 · 발열.

## 처음 화면 「서버 고르기」 — 모든 색을 화면이 정하고 Lite 로그인 화면처럼 (change `android-server-select-screen`, 2026-12-19)

어두운 테마의 휴대폰에서 주소 칸 글자가 보이지 않던 것(테마의 흰 글자 · 흰 상자)을 고치고, 첫 화면을 로그인 화면처럼 다시 그렸다. 「글자가 보인다」는 JVM 시험(AS-J)이 WCAG 대비로 재고, 실제 앱은 에뮬레이터(AVD `pgpt-signin`, Android 14, `cmd uimode night yes|no`)에서 본다(AS-E).

```bash
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug       # AS-J SetupLookTest 4 (+ 기존)
# AS-E: adb shell cmd uimode night yes → pm clear org.uengine.pgptpro → 앱 → 주소 칸에 localhost:5243 (adb reverse) → 연결 → 알림 허용
```

| 시나리오 | 시험 |
|---|---|
| AS-E-00 고치기 전 — 어두운 테마에서 주소 칸 글자가 보이지 않았다 | AS-E-00 (`as-e-00-before-dark-field-invisible.png`, main 의 APK) · AS-J `theOldFieldWasUnreadableInTheDarkTheme` |
| AS-E-01 어두운 테마에서도 주소가 보인다 | AS-E-01 (`as-e-01-dark-field-visible.png`) |
| AS-E-02 밝은 테마 · 가로 화면 | AS-E-02 (`as-e-02-light-field-visible.png` · `as-e-02-landscape-kept.png`) |
| AS-J 대비 | AS-J `SetupLookTest` 4 |
| AS-E-03 알림을 허용하면 강력 알람을 한 줄로 | AS-E-03 (`as-e-03-allow-then-one-line.png` · `as-e-03-settings-sections.png`) |

### 결과 (2026-12-19)

- AS-J 4/4(+ 기존 48/48), `./gradlew assembleDebug` 통과. 처음 고른 밝은 하늘(위 #6E8CC6)에서는 보조 글 대비가 3.75:1 이라 AS-J 가 걸려 하늘 위를 #8AA3D3 로 밝히고 보조 · 흐림 글을 85% · 80% 로 진하게 고쳤다.
- AS-E-00(main 의 APK, `cmd uimode night yes`): 주소 칸에 `localhost:5243` — 접근성 트리에는 있으나 화면은 빈 흰 칸(`as-e-00-before-dark-field-invisible.png`). 강력 알람 절이 첫 화면에 길게 이어짐.
- AS-E-01(어두운 테마): 밤하늘 바탕 · 밝은 글자 · 흰 커서로 주소가 보이고, 첫 화면에 강력 알람 · 상시 상황인식 절이 없음(`as-e-01-dark-field-visible.png`).
- AS-E-02(밝은 테마): `as-e-02-light-field-visible.png`. 가로로 돌리면 가운데 좁은 칸, 친 주소가 남음(`as-e-02-landscape-kept.png` — 첫 판은 돌리면 주소가 지워져 칸에 id 를 주어 고침).
- AS-E-03: 연결 → 로그인 화면 위 알림 허용 「허용」 → 「알림을 켰어요. 받을 때까지 울리는 강력 알람은 설정에서 시험해 볼 수 있어요.」(`as-e-03-allow-then-one-line.png` — 첫 문구는 두 줄에서 잘려 「…」로 끝나 줄임), 앱 안 「서버 · 알람 설정」 → 서버 칸 아래 강력 알람 · 상시 상황인식 절이 같은 모습(`as-e-03-settings-top.png` · `as-e-03-settings-sections.png`).
- 하지 못한 것: 실기기(삼성 One UI 의 글꼴 · 어두운 테마) 확인, 태블릿 실기기.

## 알림 급함 등급 — 앱 (change `notification-urgency-levels`, 2026-12-19)

이 작업 트리의 디버그 APK 를 에뮬레이터(AVD `pgpt-signin`, Android 14)에서, 이 작업 트리의 BFF(:8845, `PRO_NOTIFY_FEED=1`, 회사 `urg-e2e`)와 `vite build` 웹(:5245)에 붙여 돌렸다. 알림 행은 루틴 실행 대신 녹화 스크립트(`pgpt-pro/demo/product/notification-urgency-demo-ko/record.mjs`)가 서버와 같은 꼴로 넣었다(등급 행 먼저 · 아주 긴급 루틴은 `alarm_strong` 종류). 사람은 지어낸 이름(정하윤), 날씨 자리는 지어낸 도시(가나시).

```bash
cd android && ./gradlew testDebugUnitTest   # NL-J NoticePolicyTest 7 (+ 48)
```

| 시나리오 | 시험 |
|---|---|
| NL-J 등급마다 할 일 | NL-J `NoticePolicyTest` 7/7 — 아주 긴급 · 방해 금지 선택, 보통(앞에 있으면 없음 · 조용히), 참고(목록에만 · 조용한 알림도), `notifyNotice` 는 아주 긴급에 「bad」, 상황 단서는 「울리기」일 때만, 다리 꼴 |
| NL-E-01 설정의 「알림 등급」 | NL-E-01(`nl-e-01-settings-levels.png` — 아주 긴급 · 아주 긴급 · 상황 단서 · 보통 · 참고, 둘 중 하나씩, 기본값) |
| NL-E-02 앱이 뒤에 있을 때 보통 알림 | NL-E-02(`nl-e-02-normal-notification.png` — 「아침 일정 요약」 알림, 참고 「경쟁사 소식 모음」은 알림 없음 — `dumpsys notification` 에 없음), 앱으로 돌아오면 Home 카드(`nl-e-02-home-cards-levels.png`) |
| NL-F-01c 아주 긴급은 알람으로, 보통 · 참고는 notifyNotice 로, 「상황」은 넘기지 않음 | NL-F-01a · b · c(가짜 다리) · AA-U(`noticeLevels.test.js` 앱에 넘기기) · NL-E-00 · 02 |
| 위험은 바로 알린다(「울리기」) | NL-J `anUrgentClueRingsOnlyWhenThePersonTurnedItOn` — 에뮬레이터에서 단서를 만들어 울리는 것은 하지 않음(모델 판단이 필요 — 상시 상황인식 AW-E-03 의 길 그대로) |
| NL-U 급함 낮은 단서는 참고 — 푸시하지 않는다 | NL-U pushable · levelOfClue |

### 결과 (2026-12-19)

- NL-J 7/7(전체 JVM 55/55), `./gradlew assembleDebug` 통과.
- NL-E-00: 루틴의 「알림 등급」을 아주 긴급으로 → 그 루틴의 알림(`alarm_strong`) → 잠금 화면 위 알람 화면 · 「받음」(`nl-e-00-urgent-alarm-screen.png`) → Home 에서 사라짐(서버에서 처리됨).
- NL-E-02: 홈 버튼으로 앱을 뒤로 → 보통 알림 → 휴대폰 알림 「아침 일정 요약」(`nl-e-02-normal-notification.png`), 참고 알림 → 7초 뒤에도 알림 없음, 앱으로 돌아오면 「참고」 꼬리표 카드와 꼬리표 없는 보통 카드(`nl-e-02-home-cards-levels.png`).
- NL-E-01: 「서버 · 알람 설정」 › 「알림 등급」 네 줄(`nl-e-01-settings-levels.png`).
- 하지 못한 것: 앱이 닫혀 있을 때(FCM 없음 — 범위 밖), 실기기의 방해 금지 모드.
