# 기록 — android-release-lint-order

2026-12-19. `android/app/build.gradle.kts` 의 상시 상황인식 스킬 복사를 변형마다 생성 자산 폴더로 등록했다(`copyDebugAwarenessSkill` · `copyReleaseAwarenessSkill` → `variant.sources.assets.addGeneratedSourceDirectory`). 손으로 붙인 `dependsOn` 과 옛 `sourceSets` 경로를 지웠다. 판 번호(versionCode 3 · versionName 0.3.0)는 그대로 — 열린 PR #299 가 바꾼다. 원인과 고친 방식은 [design.md](design.md).

## 빌드 전후

환경: Gradle 8.7 · AGP 8.5.2 · JDK 17(`/opt/homebrew/opt/openjdk@17`) · NDK 27.2.12479018 · CMake 3.22.1(`android/local.properties` 는 git 무시 파일, 커밋 안 함). 모두 `./gradlew clean` 뒤 `reclock.sh run …` 으로 감싸 돌렸다.

| 명령 | 고치기 전(origin/main ce0ee2d3) | 고친 뒤 |
|---|---|---|
| `assembleRelease`(lint vital 포함) | **실패** · 1분 20초 · 42 작업 | 성공 · 1분 24초 · 53 작업 |
| `assembleDebug` | — | 성공 · 57초 · 40 작업 |
| `testDebugUnitTest` | — | 성공 · 시험 48건(10 묶음) · 실패 0 · 오류 0 · 건너뜀 0 |

고치기 전 실패 문구(요지):

```
> Task :app:generateReleaseLintVitalReportModel FAILED
A problem was found with the configuration of task ':app:generateReleaseLintVitalReportModel' (type 'LintModelWriterTask').
  - Gradle detected a problem with the following location: '…/android/app/build/generated/awareness-skill'.
    Reason: Task ':app:generateReleaseLintVitalReportModel' uses this output of task ':app:copyAwarenessSkill'
    without declaring an explicit or implicit dependency. …
    https://docs.gradle.org/8.7/userguide/validation_problems.html#implicit_dependency
BUILD FAILED in 1m 20s
```

고친 뒤 릴리스 작업 순서(로그의 `> Task` 줄): `copyReleaseAwarenessSkill` → `mergeReleaseAssets` → `generateReleaseLintVitalReportModel` → `lintVitalAnalyzeRelease` → `lintVitalReportRelease` → `lintVitalRelease` → `assembleRelease`. 네 로그 모두 「implicit dependency」 · 「Declare task」 문구 0건. 남은 경고는 원래 있던 `[CXX5106] NDK was located by using ndk.dir property`(local.properties 의 ndk.dir — 이번 범위 밖) 하나다.

## APK 안 확인

`unzip -l` — 릴리스 · 디버그 APK 둘 다 같은 자리에 들어 있다.

```
lib/arm64-v8a/libpgpt_ondevice.so          (릴리스 5,727,200 · 디버그 5,725,392 바이트)
assets/awareness/ggml-silero-v6.2.0.bin    885,098
assets/awareness/skill/SKILL.md            5,125
assets/awareness/skill/prompts/items.md    764
assets/awareness/skill/prompts/judge.md    2,015
assets/awareness/skill/rules.json          2,499
```

릴리스 APK 에서 꺼낸 `assets/awareness/skill/*` 네 파일은 저장소 `skills/awareness-clue` 의 같은 파일과 `diff` 로 같다. 앱이 읽는 경로(`AwarenessStore` 의 `awareness/skill/rules.json` · `awareness/skill/prompts/<이름>`)는 바뀌지 않았다.

## 스펙 · 문서

- 스펙 델타 없음 — 사용자 동작 변화가 없는 빌드 스크립트 고침.
- `docs/android-app/design.md` 「상시 상황인식」 절의 작업 이름 한 줄을 `copy<Variant>AwarenessSkill` 로 고쳤다.

## 영상

영상 없음 — 내부 빌드 고침(화면 변화 없음).

## 남은 확인

- 실제 휴대폰 설치 · 실행은 하지 않았다(APK 안 스킬 파일이 앱이 읽는 자리에 원본과 같은 내용으로 들어 있음만 확인).
- CI 에는 안드로이드 빌드가 없다(`.github/workflows` 4개 중 gradle 호출 없음 — `android` 낱말은 러너 디스크 비우기 줄뿐).
- 검증 생략 · 2026-12-19 00:52 · 스펙 델타 없는 빌드 스크립트 고침

## 검수 요청

- 검수 요청 · 2026-12-19 00:52
