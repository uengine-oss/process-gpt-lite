# ADR — 안드로이드 공개 릴리스는 저장소 밖 정식 키로 서명하고, 지문을 확인한 APK 만 내보낸다

- 상태: 구현 · 2026-12-19
- 결정 기록: 사용자 결정(proposal 「요청」) — 공개 다운로드 · 정식 릴리스 키 새로 만듦 · 판은 #299 병합 뒤 main 으로. 아래 1~6 은 구현자 위임 판단
- 스펙: 없음(운영 도구 — 앱 동작 · 화면 변화 없음, 스펙 델타 없음)
- 설명서: `docs/android-app/release.md`(키 위치 · 백업 원칙 · 지문 · 릴리스 순서 · 사용자 안내), 설계 노트 `docs/android-app/design.md` 2026-12-19 절
- PR: [#309](https://github.com/uengine-oss/process-gpt-lite/pull/309)
- 작업 보드: lite/android-release-publish

## Context

지금까지 APK 는 `build.gradle.kts` 의 release 빌드 유형이 디버그 서명(`signingConfigs.getByName("debug")`)을 써서, 빌드한 맥마다 다른 디버그 키로 서명됐다. 공개 다운로드는 한 키로 계속 서명해야 설치된 앱이 업데이트를 받는다. 오케스트레이터가 정식 키를 `~/.config/process-gpt-lite-android/release.jks`(PKCS12, alias `pgpt-lite`)에, 비밀번호를 같은 폴더 `signing.properties`(600)에 만들었다. 데스크톱은 같은 저장소의 GitHub 릴리스 `desktop-v<판>` 으로 내보낸다.

## Goals / Non-Goals

- 한 명령으로: 정식 키 서명 `clean assembleRelease`(lint 포함) → 지문 확인 → `dist/android/ProcessGPT-Lite-android-<판>.apk` · `.sha256` · 릴리스 본문. `--publish` 면 GitHub 릴리스 **초안**.
- 비밀번호가 명령줄 · ps · 로그 · 저장소 · 남는 파일에 나오지 않는다.
- `build.gradle.kts` 와 판 번호는 건드리지 않는다(열린 PR #299 가 판을 올림). 디버그 · 일상 빌드는 그대로 디버그 키.
- 범위 밖: Play 스토어, 앱 안 자동 업데이트, 공개 전환(사람이 GitHub 에서), 홈페이지 반영(오케스트레이터).

## Decisions

### 1. 서명은 AGP injected signing 을 Gradle 자식 프로세스의 환경 변수로만 넘긴다

`android.injected.signing.store.file · store.password · key.alias · key.password`(+ 선택 `store.type`)는 AGP 가 빌드 유형의 서명 설정 대신 쓰는 Gradle 속성이다(Android Studio 의 「Generate Signed APK」가 쓰는 길). Gradle 은 `ORG_GRADLE_PROJECT_<이름>` 환경 변수를 같은 속성으로 읽는다. 이름에 점이 있어 bash 의 `export` 로는 만들 수 없으므로, 스크립트 안의 작은 파이썬 도우미가 설정 파일을 읽어 `gradlew` 를 자식으로 띄울 때 그 자식의 환경에만 넣는다. 셸 스크립트는 비밀번호를 변수 · 인자 · 파일에 두지 않는다(그래서 `bash -x` 로 돌려도 보이지 않는다).

설정 파일은 `java.util.Properties.load` 와 같은 규칙으로 읽는다(주석 `#` `!` · 구분자 `=` `:` 공백 · 줄 이음 · `\` 이스케이프 · `\uXXXX`). 까다로운 사례 파일로 자바의 `Properties` 결과와 같음을 확인했다(record.md). 오류 문구는 빠진 키 이름 · 경로만 말하고 값은 말하지 않는다.

**고르지 않은 안**
- `-Pandroid.injected.signing.store.password=…` — 명령줄이라 빌드 내내 `ps` 에 보인다.
- 임시 `gradle.properties` · 임시 init 스크립트에 값 쓰기 — 600 으로 만들고 지워도, 빌드가 죽거나 맥이 꺼지면 비밀이 디스크에 남는다. 지금 방식은 임시 파일이 하나도 없다.
- `build.gradle.kts` 가 설정 파일을 읽어 release 서명 설정을 만들기 — 빌드 파일이 바뀌고(proposal: 건드리지 않음), 키가 있는 맥에서는 누가 `assembleRelease` 를 돌려도 정식 키로 서명돼 「확인 안 한 APK」가 생긴다.
- 고정 init 스크립트에서 `androidComponents.finalizeDsl` 로 서명 설정을 바꾸기 — 비밀이 환경에도 없어 좋지만 AGP DSL 에 더 기대고, AGP 가 공식으로 내놓은 주입 경로(injected)를 두고 같은 일을 다시 만드는 셈이다.

### 2. 끝난 뒤 그 환경을 품은 프로세스가 남지 않게 데몬을 쓰지 않는다

환경 변수는 자식 프로세스에게 물려진다. Gradle 데몬과 Kotlin 컴파일 데몬은 빌드가 끝나도 몇 시간 남으므로, `--no-daemon`(jvmargs 가 달라 1회용 데몬이 뜨지만 빌드와 함께 끝남)과 `-Pkotlin.compiler.execution.strategy=in-process` 로 둘 다 막는다. 빌드 중에는 같은 사용자의 `ps -E` 로 환경이 보이지만, 그 사용자는 600 설정 파일도 읽을 수 있으므로 더 넓어지지 않는다. 빌드 뒤 남은 프로세스의 환경에 비밀이 없는지는 시험 AR-T09 가 본다.

### 3. Gradle 출력은 도우미를 거쳐 나오고, 비밀번호가 보이면 가린 뒤 실패한다

AGP · Gradle 은 injected 비밀번호를 찍지 않지만, 플러그인 판이 바뀌어 찍게 되더라도 화면 · CI 로그에 남지 않게 한 겹 더 둔다. 가린 일이 있으면 종료 코드 4 로 멈춘다(무엇이 찍었는지 고칠 때까지 릴리스하지 않음). `--console=plain` 이라 줄 단위로 거른다.

### 4. 지문이 정식 키의 것이 아니면 내보내지 않는다

빌드 뒤 `apksigner verify --print-certs` 에서 서명자가 하나이고 그 인증서 SHA-256 이 스크립트 상수 `EXPECTED_CERT_SHA256` 과 같아야 `dist/` 로 복사한다. 다르면 기대 · 실제 지문을 보이고 종료 코드 3. 같은 상수가 설명서에도 있고 시험 AR-T06 이 둘을 견준다. 이 확인이 막는 것: 설정 파일이 다른 키(예: 백업을 잘못 되살린 키)를 가리킴, injected 서명이 먹지 않아 디버그 키로 서명됨, AGP 판이 바뀌어 주입 경로가 달라짐. `--verify <apk>` 는 빌드 없이 이 확인만 해, 올린 자산을 내려받아 다시 볼 때 쓴다.

판(versionName)은 `build.gradle.kts` 를 글자로 읽지 않고 AGP 가 남긴 `outputs/apk/release/output-metadata.json` 에서 읽는다 — 실제로 만든 APK 의 값이다.

### 5. `--publish` 는 초안만, 막을 것은 빌드 전에 본다

- 빌드 전: gh 로그인 · 추적 파일에 커밋 안 한 변경 없음 · 지금 커밋이 `origin/main` 에 있음. 오래 빌드한 뒤에 막히지 않고, 병합 안 된 가지에서 공개 판이 나가지 않는다.
- 빌드 · 지문 확인 뒤: `android-v<판>` 릴리스(초안 포함)가 이미 있으면 멈춘다 — 판을 안 올리고 다시 내는 실수를 막는다.
- `gh release create android-v<판> --draft --target <지금 커밋> --title "Process GPT Lite 안드로이드 <판>" --notes-file dist/android/release-notes-<판>.md` 에 APK · sha256 을 붙인다. 초안은 태그를 만들지 않으므로 `--target` 으로 공개 때 태그가 빌드한 커밋에 붙게 한다.
- 본문은 데스크톱 `desktop-v0.2.8` 꼴(소개 · 내려받기 표 · 바뀐 점 · 설치 안내)을 따르고 안드로이드에 맞게 「설치 방법(출처를 알 수 없는 앱 · Play 프로텍트)」 · 「이미 설치한 앱이 있다면(서명이 다른 판은 지우고 다시)」 · 「확인(지문 · sha256)」을 둔다. 「바뀐 점」은 스크립트가 지어내지 않고 `--changes <파일>` 로 받는다(없으면 그 절을 뺀다). 본문은 `--publish` 없이도 늘 `dist/android/` 에 만들어 미리 읽을 수 있다.

### 6. lint 는 기본으로 포함하고 `--skip-lint` 는 임시 탈출구로만 둔다

`assembleRelease` 는 `lintVitalRelease` 를 부른다. 2026-12-19 main 은 스킬 복사 작업 순서 결함으로 lint 단계에서 멈춘다(고침 #307). 그 사이에만 `--skip-lint`(`-x lintVitalRelease`)를 쓰고, 쓰면 화면에 알린다.

## 그림

```mermaid
flowchart TD
  props["~/.config/process-gpt-lite-android/<br/>signing.properties (600) · release.jks"]
  sh["scripts/android-release.sh<br/>(값을 읽지 않음)"]
  py["파이썬 도우미<br/>Properties 규칙으로 읽기"]
  gradle["./gradlew --no-daemon clean assembleRelease<br/>env ORG_GRADLE_PROJECT_android.injected.signing.*<br/>Kotlin in-process"]
  mask["출력 거르기<br/>비밀번호 → ****, 있으면 실패(4)"]
  meta["output-metadata.json<br/>APK 이름 · versionName"]
  verify{"apksigner verify --print-certs<br/>서명자 1 · SHA-256 = 상수?"}
  dist["dist/android/<br/>ProcessGPT-Lite-android-‹판›.apk · .sha256<br/>release-notes-‹판›.md"]
  stop["실패(3) — dist 에 넣지 않음"]
  draft["--publish: gh release create android-v‹판›<br/>--draft --target HEAD"]
  human["사람: 초안 확인 → 공개 · 홈페이지 링크"]
  sh -- "경로만" --> py
  props --> py
  py -- "자식 환경에만" --> gradle
  gradle --> mask --> meta --> verify
  verify -- "같음" --> dist --> draft --> human
  verify -- "다름" --> stop
```

## Risks / Trade-offs

- **키를 잃으면 업데이트 불가** — 가장 큰 위험. 설명서의 백업 원칙(두 곳 이상 · 비밀번호 따로 · 되살려 지문 확인)으로만 줄인다. 이 change 는 백업을 대신 하지 않는다.
- 빌드 중에는 같은 사용자의 프로세스가 환경 변수를 볼 수 있다(결정 2). 다른 사용자 · 로그 · 남는 파일로는 새지 않는다.
- 출력 가리기는 값이 그대로 나올 때만 잡는다(인코딩을 바꿔 찍으면 못 잡음) — 덧댄 안전망이지 주된 보호가 아니다.
- `--no-daemon` 이라 매번 Gradle 이 새로 뜬다(릴리스는 드물어 수십 초 차이는 받아들임).
- 디버그 서명 판을 깐 사람(테스트 배포)은 한 번 지우고 다시 설치해야 한다 — 릴리스 본문 · 설명서에 안내.
- Google 의 안드로이드 개발자 확인 제도가 한국에 적용되면 Play 밖 배포에도 개발자 등록이 필요할 수 있다 — 설명서에 공개 전 확인 항목으로 둠.
