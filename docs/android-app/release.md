# 안드로이드 앱 — 공개 릴리스

Lite 안드로이드 앱(`org.uengine.pgptpro`)은 Play 스토어 없이 GitHub 릴리스 `android-v<판>`(저장소 `uengine-oss/process-gpt-lite`, 데스크톱의 `desktop-v…` 와 같은 곳)에서 내려받는다. 홈페이지는 그 릴리스의 APK 를 링크한다. 빌드 · 확인 · 초안은 `scripts/android-release.sh` 가 한다(change `android-release-publish`).

## 서명 키

| 무엇 | 어디 · 값 |
|---|---|
| 키 저장소 | `~/.config/process-gpt-lite-android/release.jks` — PKCS12, 별칭(alias) `pgpt-lite`, 2026-12-19 오케스트레이터 맥에서 만듦 |
| 비밀번호 | 같은 폴더 `signing.properties`(권한 600) — 키 `storeFile` · `storePassword` · `keyAlias` · `keyPassword`(선택 `storeType`), java properties 꼴 |
| 인증서 SHA-256(지문) | `DC:F0:83:75:8B:C6:EC:F4:7D:DC:34:49:53:3E:28:17:F6:10:C2:FB:F0:F9:8E:32:98:1C:2C:21:3A:7C:2F:EC` |
| 인증서 | `CN=Process GPT Lite, O=uEngine Solutions, C=KR` · RSA 4096 · SHA384withRSA · 2026-12-19 ~ 2054-05-06(첫 서명 APK 에서 읽음) |

- 지문은 `scripts/android-release.sh` 의 상수 `EXPECTED_CERT_SHA256` 와 같다(`scripts/android-release.test.sh` AR-T06 이 견준다). 키를 바꾸지 않는 한 둘 다 바꾸지 않는다.
- 키 · 비밀번호는 저장소에 넣지 않는다. 저장소 `.gitignore` 가 `*.jks` · `*.keystore` · `*.p12` · `*.apk` · `dist/` 를 막지만, 처음부터 저장소 밖(`~/.config/…`)에 둔다. 다른 곳에 둘 때는 `ANDROID_SIGNING_PROPERTIES=<경로>` 로 스크립트에 알린다.
- 비밀번호를 화면 · 로그 · 채팅 · 명령줄 인자에 남기지 않는다. 스크립트는 설정 파일을 직접 읽어 Gradle 자식 프로세스의 환경 변수(`ORG_GRADLE_PROJECT_android.injected.signing.*` — AGP injected signing)로만 넘기고, Gradle 출력에 값이 나오면 가린 뒤 실패한다. Gradle 데몬(`--no-daemon`)과 Kotlin 데몬(`kotlin.compiler.execution.strategy=in-process`)을 쓰지 않아, 빌드가 끝난 뒤 그 환경을 품은 프로세스가 남지 않는다.

### 백업 원칙 — 잃으면 업데이트를 못 낸다

안드로이드는 설치된 앱과 서명이 같은 APK 만 업데이트로 받는다. 이 키를 잃으면 같은 앱(`org.uengine.pgptpro`)의 새 판을 낼 수 없고, 모든 사용자가 앱을 지우고(앱에 저장된 설정이 지워짐) 새 키의 앱을 다시 설치해야 한다. Play 스토어가 아니라 키를 맡아 줄 곳도 없다.

- `release.jks` 와 `signing.properties` 를 **두 곳 이상**에 둔다 — 비밀번호 관리자(파일 첨부) · 암호화한 외장 저장소처럼 이 맥이 없어져도 남는 곳. 비밀번호는 키 파일과 다른 곳에도 적어 둔다.
- 공유 드라이브 · 메일 · 채팅 · 저장소에 평문으로 올리지 않는다.
- 백업을 만든 뒤 한 번 되살려 본다: 백업 사본을 가리키는 설정 파일로 `ANDROID_SIGNING_PROPERTIES=<백업 설정> scripts/android-release.sh --skip-lint` 를 돌리면 지문 확인까지 간다(결과 APK 는 올리지 않음).
- 키가 새어 나갔으면 누구나 「업데이트」로 보이는 APK 를 만들 수 있다. 새 릴리스를 멈추고, APK 서명 v3 키 회전(`apksigner rotate` → 이전 키와 새 키의 계보로 서명)을 검토한 뒤 홈페이지 · 릴리스 본문으로 알린다.

## 릴리스 순서

1. **판 올리기** — `android/app/build.gradle.kts` 의 `versionName` 과 `versionCode` 를 PR 로 올려 main 에 병합한다. `versionCode` 가 설치된 앱보다 커야 업데이트로 설치된다. 스크립트는 판 번호를 건드리지 않는다.
2. **빌드 · 확인** — main 을 받은 작업 트리에서(JDK 17, `android/local.properties` 에 `sdk.dir` · `ndk.dir` · `cmake.dir` — 커밋하지 않음):
   ```bash
   scripts/android-release.sh
   ```
   `./gradlew --no-daemon clean assembleRelease`(lint vital 포함) → `apksigner verify --print-certs` 의 인증서 SHA-256 이 위 지문과 같은지 확인(다르면 종료 코드 3 으로 실패, dist 에 넣지 않음) → `dist/android/` 에:
   - `ProcessGPT-Lite-android-<판>.apk` · `ProcessGPT-Lite-android-<판>.apk.sha256`(`shasum -a 256 -c` 로 확인되는 꼴)
   - `release-notes-<판>.md` — 릴리스 본문(설치 방법 · 이전 판 안내 · 지문 · sha256)

   판은 AGP 가 남긴 `android/app/build/outputs/apk/release/output-metadata.json` 의 `versionName` 이다.
3. **휴대폰에서 확인** — 새로 설치 · 이전 공개 판 위에 업데이트 둘 다. 서버 주소 넣기 · 로그인 · 알림까지 본다.
4. **초안** — 「바뀐 점」을 마크다운 목록으로 적은 파일과 함께:
   ```bash
   scripts/android-release.sh --publish --changes <바뀐-점.md>
   ```
   빌드 전에 gh 로그인 · 커밋 안 한 변경 없음 · 지금 커밋이 origin/main 에 있음을 보고, 빌드 · 확인 뒤 `android-v<판>` 릴리스가 (초안이라도) 이미 있으면 멈춘다. 그다음 `gh release create android-v<판> --draft --target <지금 커밋> --title "Process GPT Lite 안드로이드 <판>" --notes-file dist/android/release-notes-<판>.md` 로 APK · sha256 을 붙인 **초안**만 만든다.
5. **공개** — GitHub 에서 초안의 본문 · 자산(내려받아 `apksigner verify --print-certs` 로 지문 한 번 더)을 보고 사람이 공개로 바꾼다. 스크립트는 공개하지 않는다.
6. **홈페이지** — 내려받기 링크는 판을 적은 주소 `https://github.com/uengine-oss/process-gpt-lite/releases/download/android-v<판>/ProcessGPT-Lite-android-<판>.apk` 로 바꾼다. 같은 저장소에 데스크톱 릴리스도 있어 `releases/latest` 는 안드로이드 판을 가리킨다는 보장이 없다.

`scripts/android-release.sh --verify <apk>` 는 빌드 없이 그 APK 의 지문만 본다 — 올린 자산을 내려받아 다시 확인할 때 쓴다(`apksigner` 는 지문을 소문자 · 콜론 없이 찍는다 — 스크립트가 맞춰 견준다).

### lint

기본은 lint vital 을 포함한다(`assembleRelease` 가 `lintVitalRelease` 를 부름). 2026-12-19 main 은 상시 상황인식의 스킬 복사 작업과 lint 모델 작업의 순서 선언이 빠져 lint 단계에서 멈춘다(「Declare task ':app:copyAwarenessSkill' as an input of ':app:generateReleaseLintVitalReportModel'」 — 고침 PR #307, change `android-release-lint-order`). 그것이 병합되기 전에만 `--skip-lint`(`-x lintVitalRelease`)를 쓴다.

## 사용자에게 알릴 것

- **출처를 알 수 없는 앱** — 브라우저(또는 파일 앱)로 APK 를 열면 「출처를 알 수 없는 앱」 설치를 막는다는 안내가 나온다. 「설정」 → 그 앱의 「이 출처 허용」을 켜고 돌아와 「설치」. 설치 뒤 다시 꺼도 된다.
- **서명이 다른 판을 깐 사람** — 지금까지 사람 손으로 옮긴 APK 는 디버그 키(빌드한 맥마다 다름)로 서명했다. 그 앱 위에는 공개 판이 설치되지 않는다(「앱이 설치되지 않았습니다」 · 「기존 패키지와 충돌」). 그 앱을 지우고 다시 설치한다 — 앱에 저장된 설정(서버 주소 · 상시 상황인식 설정 · 내려받은 모델)이 지워지므로 서버 주소부터 다시 넣는다. 한 번 공개 판으로 옮긴 뒤에는 공개 판끼리 업데이트된다.
- **Play 프로텍트** — Play 스토어 밖 앱이라 설치할 때 「앱 검사」를 권하거나 「알 수 없는 개발자」 · 「안전하지 않은 앱이 차단됨」 경고가 나올 수 있다. 릴리스 본문의 지문을 확인했으면 「앱 검사」 또는 「세부정보 더보기 › 무시하고 설치」. 이 앱은 마이크(상시 상황인식) · 카메라 · 전체 화면 알림(강력 알람) · 정확한 알람 · 부팅 뒤 다시 켜짐 권한을 쓰므로 검사에서 이것들이 안내될 수 있다.
- **Google 개발자 확인** — Google 이 예고한 안드로이드 「개발자 확인(developer verification)」이 적용되는 나라 · 시기에는, 등록하지 않은 개발자가 서명한 APK 를 인증 기기에 설치하지 못할 수 있다. 공개 전에 한국 적용 여부를 확인하고, 적용되면 이 서명 키로 개발자 등록을 한다(키는 그대로).

## 시험

`bash scripts/android-release.test.sh` — 빌드 없는 AR-T01~08(설정 파일 없음 · 값 빠짐 · 권한 644 → 실패, 다른 키로 서명한 APK → 지문 다름(종료 코드 3), 정식 키 APK 지문 일치, 지문 상수 = 이 문서, `--publish` 사전 확인이 빌드 전에 막음, 인자 오류). `FULL=1` 이면 AR-T09: 그때그때 만든 버림 키 · 가짜 비밀번호로 실제 서명 빌드를 해서, 지문이 달라 실패하고 그 비밀번호가 출력 · 빌드 중 명령줄 · 끝난 뒤 남은 프로세스의 환경 · 빌드 폴더 · Gradle 데몬 기록 어디에도 없는지 본다. 정식 키 · 비밀번호는 시험에 쓰지 않는다.
