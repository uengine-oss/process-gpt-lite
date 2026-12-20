# 기록 — android-release-publish

2026-12-19. 안드로이드 공개 릴리스 도구를 만들었다 — `scripts/android-release.sh`(정식 키 서명 빌드 · 지문 확인 · `dist/android/` · `--publish` 초안), 시험 `scripts/android-release.test.sh`, 설명서 `docs/android-app/release.md`, 설계 노트 `docs/android-app/design.md` 2026-12-19 절. `android/app/build.gradle.kts` 와 판 번호는 건드리지 않았다. 결정의 까닭은 [design.md](design.md).

## 쓰는 법

```bash
scripts/android-release.sh                                  # clean assembleRelease(lint 포함) → 지문 확인 → dist/android/
scripts/android-release.sh --skip-lint                      # #307 병합 전에만(-x lintVitalRelease)
scripts/android-release.sh --publish --changes 바뀐-점.md   # + gh release create android-v<판> --draft (공개는 사람이)
scripts/android-release.sh --verify <apk>                   # 빌드 없이 지문만
```

서명 설정은 기본 `~/.config/process-gpt-lite-android/signing.properties`(600), `ANDROID_SIGNING_PROPERTIES` 로 바꾼다. 결과는 `dist/android/ProcessGPT-Lite-android-<판>.apk` · `.apk.sha256` · `release-notes-<판>.md`(git 무시 — `.gitignore` 의 `dist/` · `*.apk`).

## 실제 빌드(정식 키, 지금 main)

환경: origin/main 6c0b84a4(#308 병합 뒤 — #299 · #307 아직 없음) · Gradle 8.7(1회용 데몬) · AGP 8.5.2 · JDK 17(`/opt/homebrew/opt/openjdk@17`) · NDK 27.2.12479018 · CMake 3.22.1. `android/local.properties` 는 `process-gpt-lite-android-context-app-links/android/local.properties` 를 복사(git 무시, 커밋 안 함). 모두 `~/.claude/tools/lite/reclock.sh run …` 으로 감쌌다. `--publish` 는 쓰지 않았고 GitHub 에는 아무것도 만들지 않았다.

| 명령 | 결과 |
|---|---|
| `scripts/android-release.sh`(lint 포함, 기본) | **실패(예상대로)** · `BUILD FAILED in 2m 46s` · `:app:generateReleaseLintVitalReportModel` 에서 「Declare task ':app:copyAwarenessSkill' as an input …」(implicit dependency) — #307 이 고치는 결함. 종료 코드 1, `dist/` 에 아무것도 넣지 않음 |
| `scripts/android-release.sh --skip-lint` | **성공** · `BUILD SUCCESSFUL in 3m 8s` · `✔ 서명 지문 일치: DC:F0:83:75:8B:C6:EC:F4:7D:DC:34:49:53:3E:28:17:F6:10:C2:FB:F0:F9:8E:32:98:1C:2C:21:3A:7C:2F:EC` |
| 같은 명령, 최종 스크립트(릴리스 본문 윤문 뒤 — 커밋하는 판) | **성공** · `BUILD SUCCESSFUL in 1m 57s` · 같은 지문 일치 · 실행 전후 스크립트 sha256 같음 |

만든 것(최종 실행): `dist/android/ProcessGPT-Lite-android-0.3.0.apk`(8.8 MB, versionName 0.3.0 — #299 병합 전이라) · `.sha256`(`c087c35fc714697bf0eb19e2d41cb9760d8977a5a272455c76d2e1144b85f919`, `shasum -a 256 -c` OK) · `release-notes-0.3.0.md`. 올리지 않았다. 첫 실행 APK 의 sha256 은 `176aae65…` 로 달랐다 — 빌드가 바이트 단위로 재현되지 않으므로 릴리스 본문의 sha256 은 올리는 그 파일의 것이어야 한다(스크립트가 같은 실행에서 함께 만든다).

스크립트와 따로 확인(`apksigner verify -v --print-certs`): Verifies · v2 서명(v1 없음 — minSdk 26) · 서명자 1 · `CN=Process GPT Lite, O=uEngine Solutions, C=KR` · RSA 4096 · SHA384withRSA · 유효 2026-12-19 ~ 2054-05-06(`--print-certs-pem` → `keytool -printcert`). 설명서 표에 적었다.

비밀번호: 세 빌드 로그(lint 포함 · --skip-lint 두 번)에 가린 자리(`****`) 0 — Gradle 이 값을 찍지 않았다. 로그 첫머리 「single-use Daemon process will be forked … Daemon will be stopped at the end of the build」. 빌드 뒤 남은 Gradle · Kotlin 데몬은 다른 작업 트리(`process-gpt-lite-android-server-select-screen`)의 것 둘뿐이었고, 그 환경에 `ORG_GRADLE_PROJECT_android.injected` 는 0(값은 찍지 않고 개수만 셈). 비밀번호 값은 이 작업에서 한 번도 열어 보지 않았다(스크립트만 읽음).

## 셸 시험

`scripts/android-release.test.sh`(bats 없음 — 셸). 정식 키 · 비밀번호를 쓰지 않고, 실행마다 새로 만든 버림 키(PKCS12)와 가짜 비밀번호만 쓴다. GitHub 은 가짜 `gh` 로 막는다.

| 시험 | 보는 것 |
|---|---|
| AR-T01 | 설정 파일 없음 → 실패, 빌드 안 함 |
| AR-T02 | `keyPassword` 빠짐 → 빠진 키 이름만 말하고 실패, 비밀번호 안 찍음, Gradle 안 돔 |
| AR-T03 | 설정 파일 권한 644 → 실패 |
| AR-T04 | 버림 키로 서명한 작은 APK(aapt2 · apksigner) → `--verify` 가 「서명 지문이 다릅니다」 종료 코드 3 |
| AR-T05 | 정식 키 APK(`dist/android/`) → `--verify` 지문 일치 |
| AR-T06 | 스크립트 상수 `EXPECTED_CERT_SHA256` = `docs/android-app/release.md` |
| AR-T07 | `--publish` · gh 로그인 안 됨 → 빌드 전에 실패, `release create` 부름 없음 |
| AR-T08 | 모르는 인자 · `--publish` 없는 `--changes` · `--verify` 와 `--publish` → 종료 코드 2 |
| AR-T10 | 설정 파일 읽기 = `java.util.Properties`(주석 · `=` `:` 공백 구분자 · 줄 이음 · 이스케이프 · `\u` · 빈 값 — 7개 키) |
| AR-T09(`FULL=1`) | 버림 키로 실제 서명 빌드(`--skip-lint`) → 지문이 달라 종료 코드 3, 가짜 비밀번호가 출력 · 빌드 중 명령줄(0.5초마다 `ps` 표본) · 끝난 뒤 남은 프로세스의 환경(`ps -E`) · 빌드 폴더(`app/build` · `.cxx` · `.gradle`) · 그사이 바뀐 Gradle 데몬 기록 어디에도 없음, `dist/android/` 그대로 |

결과: `FULL=1` 10/10 통과(AR-T09 의 빌드 중 `ps` 표본 가운데 gradle 줄 707 — 가짜 비밀번호 0). 최종 스크립트로 빠른 시험을 다시 돌려 9/9(AR-T09 건너뜀). AR-T09 는 릴리스 본문 문구를 고치기 전 판으로 돌았다 — 그 뒤 바뀐 것은 본문 `echo` 문구뿐이다.

## 글

릴리스 본문 틀(스크립트 안 `echo` 줄)은 만든 `release-notes-0.3.0.md` 를 codex `gpt-6-astra` 로 윤문한 뒤 바뀐 문장을 틀에 옮겼다(조사 · 「입력」 · 「해당 앱」 · 마지막 문단에 「대소문자와 콜론은 무시하고 비교」). 화면 문구(「이 출처 허용」 · 「세부정보 더보기 › 무시하고 설치」 등) · 코드 · 지문은 그대로.

## 스펙 · 영상

- 스펙 델타 없음 — 운영 도구(앱 동작 · 화면 변화 없음).
- 영상 없음 — 화면 변화가 없는 운영 도구(내부 도구 예외). 빌드 전후 결과는 위 표로 남김.

## 남은 일(오케스트레이터)

- #299(판 0.3.1) · #307(lint) 병합 뒤 main 에서 `scripts/android-release.sh`(lint 포함) → 휴대폰 설치 확인 → `--publish --changes …` 로 초안 → 사람이 공개 → 홈페이지 링크(`releases/download/android-v0.3.1/ProcessGPT-Lite-android-0.3.1.apk`).
- 키 백업 두 곳(설명서 「백업 원칙」) — 이 change 는 백업하지 않았다.
- Google 개발자 확인 제도의 한국 적용 여부 확인(설명서 「사용자에게 알릴 것」).
- 검증 생략 · 2026-12-19 08:47 · 운영 도구 · 스펙 델타 없음

## 검수 요청

- 검수 요청 · 2026-12-19 08:47
