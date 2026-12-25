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

## 2026-12-16 — 상시 상황인식 (change 보드 `android-always-on-awareness`, PO 요청)

**무엇을 왜**: 「라이트버전의 안드로이드앱을 … 상시 상황인식이 가능한 앱으로」 — VAD → 온디바이스 STT → 경량 LLM 3단계 트리거, 클라우드 없이. 결정의 까닭 · 고르지 않은 안 · 그림 · 판단 모델 실측은 ADR `openspec/changes/android-always-on-awareness/design.md`(병합 때 archive 로) 와 `research/judge-models.md`.

**구성 요소와 흐름**
- 네이티브 `app/src/main/cpp`: whisper.cpp 1.9.6(Silero VAD · Whisper) + llama.cpp b13372 를 ggml 하나로 `libpgpt_ondevice.so`(arm64, dotprod · fp16 — `OnDevice.cpuOk` 가 먼저 본다). 소스는 빌드 때 고정 태그 + SHA-256 으로 받는다.
- 앱 `awareness/`: `AwarenessService`(microphone 포그라운드 — 받기 · 일 · 내려받기 스레드, 켜짐 알림) ← `AwarenessPolicy`(LIVE · DEFER · PAUSE) · `Segmenter` · `SpeechQueue`(휴대폰 파일) · `Conversation` · `Judge`(두 걸음, `clue` 자리 확률) · `ModelStore`(내려받기 · SHA-256) · `AwarenessStore` · `AwarenessRules`(스킬). 설정은 `SetupActivity` 의 「상시 상황인식」 절, 다시 켜짐 · 앱 업데이트는 `AlarmReceiver`.
- 다리 · 서버: 페이지(`src/androidAwareness.js`)가 `pendingClues` → `POST /api/awareness/clues` → `cluesSent`, 회사 기준 `GET /api/awareness/skill` → `setAwarenessSkill`. 서버 `lib/awareness.js` 가 단서마다 `notifications`(종류 `awareness`) 하나, Home 「상황」 카드.
- 스킬 `skills/awareness-clue` — 기준 · 항목 프롬프트, 문턱 · VAD · 배터리 · 상한 · 모델 목록. APK 에는 빌드 때 복사(변형마다 `copy<Variant>AwarenessSkill` — 생성 자산 폴더로 등록해 자산 병합 · lint 가 저절로 뒤에 선다, change `android-release-lint-order`).

**빌드**: NDK r27(27.2.12479018) · CMake 3.22.1 이 필요하다 — `android/local.properties` 에 `ndk.dir` · `cmake.dir`(또는 SDK 의 `ndk/27.2.12479018` · `cmake/3.22.1`). 첫 빌드는 소스를 받고 ggml 을 컴파일하느라 몇 분 걸린다. 디버그 빌드에만 WAV 를 마이크 대신 넣는 수신기(`src/debug`)가 있다.

**함정**: whisper.cpp 의 스트리밍 VAD 는 LSTM 상태를 처음에 비우지 않는다 — 열자마자 `whisper_vad_reset_state`. 앱 프로세스에서는 비우지 않으면 어떤 소리에도 같은 확률이 나온다(단독 실행 파일에서는 메모리가 0 이라 드러나지 않음).

## 2026-12-19 — 공개 릴리스 도구 (change 보드 `android-release-publish`, PO 요청)

**무엇을 왜**: 「만든 안드로이드 앱 다운로드 링크를 우리 웹사이트에도」 — 정식 키(저장소 밖 `~/.config/process-gpt-lite-android/`)로 서명한 APK 를 GitHub 릴리스 `android-v<판>` 으로 낸다. 같은 키로 계속 서명해야 업데이트가 된다. 키 위치 · 백업 원칙 · 지문 · 릴리스 순서 · 사용자 안내는 [release.md](release.md), 결정의 까닭 · 고르지 않은 안은 ADR `openspec/changes/android-release-publish/design.md`(병합 때 archive 로).

**구성**: `scripts/android-release.sh` — 설정 파일을 파이썬 도우미가 읽어 AGP injected signing 을 Gradle 자식의 환경 변수로만 넘기고(명령줄 · 임시 파일 없음, `--no-daemon` · Kotlin in-process), `clean assembleRelease`(lint 포함, `--skip-lint` 는 임시) → `apksigner` 지문 = 상수 확인 → `dist/android/`(APK · sha256 · 릴리스 본문) → `--publish` 면 초안. 시험 `scripts/android-release.test.sh`(`FULL=1` 이면 버림 키로 실제 빌드). `build.gradle.kts` 는 그대로 — 디버그 · 일상 빌드는 여전히 디버그 키다.
