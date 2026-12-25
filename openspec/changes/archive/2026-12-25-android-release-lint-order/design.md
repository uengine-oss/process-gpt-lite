# ADR — 상시 상황인식 스킬 복사를 변형마다 생성 자산으로 등록한다

- 상태: 구현 · 2026-12-19
- 결정 기록: 별도 번호 없음 — proposal 의 위임 판단 참조
- 스펙: 없음(사용자 동작 변화 없는 빌드 스크립트 고침 — 스펙 델타 없음)
- 설계 노트: 이 문서 · `docs/android-app/design.md` 「상시 상황인식」 절의 작업 이름
- PR: [#307](https://github.com/uengine-oss/process-gpt-lite/pull/307)
- 작업 보드: lite/android-release-lint-order

## Context

상시 상황인식(#301)은 저장소의 `skills/awareness-clue`(SKILL.md · rules.json · prompts/*.md)를 APK 의 `assets/awareness/skill` 로 넣으려고 `android/app/build.gradle.kts` 에 두 가지를 더했다.

1. `sourceSets["main"].assets.srcDir(build/generated/awareness-skill)` — 폴더 경로(문자열 provider)만 자산 소스로 걸었다. 그 폴더를 누가 만드는지는 알리지 않았다.
2. `copyAwarenessSkill`(Copy) 작업과 `tasks.matching { merge…Assets }.dependsOn(copyAwarenessSkill)` — 자산 병합 작업에만 손으로 순서를 붙였다.

자산 소스 폴더를 읽는 작업은 병합만이 아니다. 릴리스 빌드의 lint vital(`generateReleaseLintVitalReportModel` · `lintVitalAnalyzeRelease`)도 변형의 자산 폴더를 입력으로 읽는다. 이 작업들에는 순서가 없어서, Gradle 8.7 이 「다른 작업의 출력 폴더를 선언 없이 읽는다」(implicit dependency)로 빌드를 멈췄다. 디버그 빌드는 lint vital 을 돌리지 않아 드러나지 않았다.

## Goals / Non-Goals

`./gradlew assembleRelease` 가 lint 를 빼지 않고 깨끗한 상태에서 성공한다. APK 안의 자산 경로(`assets/awareness/skill/…`)와 네이티브 라이브러리는 그대로다. 판 번호(versionCode · versionName)와 앱 코드는 건드리지 않는다(열린 PR #299 가 판 번호를 바꾼다).

## Decisions

### 1. 변형마다 복사 작업을 두고 `variant.sources.assets.addGeneratedSourceDirectory` 로 등록한다

`androidComponents.onVariants` 에서 변형마다 `copy<Variant>AwarenessSkill`(예: `copyReleaseAwarenessSkill`)을 등록하고, 그 작업의 `@OutputDirectory` 를 `variant.sources.assets?.addGeneratedSourceDirectory(작업, CopyAwarenessSkill::outputDir)` 로 자산에 더한다. AGP 가 출력 폴더(`build/generated/assets/<작업 이름>` — 예: `copyReleaseAwarenessSkill/awareness/skill/…`)를 정하고, 이 폴더를 provider 로 넘기므로 자산 병합 · lint 모델 · lint 분석 등 자산을 읽는 모든 작업이 저절로 이 작업 뒤에 선다. 손으로 붙인 `dependsOn` 과 `sourceSets` 경로는 지운다.

작업 몸체는 작은 작업 클래스(`CopyAwarenessSkill`)다 — 입력은 스킬 파일 모음(`@InputFiles` · 상대 경로), 출력은 `DirectoryProperty`, 복사는 `FileSystemOperations.sync` 로 `awareness/skill/` 아래에 같은 구조로 둔다. AGP 의 `addGeneratedSourceDirectory` 는 출력이 `DirectoryProperty` 여야 하고(Copy 의 출력은 `File`), 등록할 때마다 그 작업의 출력 경로를 정해 주므로 작업 하나를 여러 변형이 함께 쓰면 마지막 변형의 경로만 남는다 — 그래서 변형마다 하나씩 둔다.

**고르지 않은 안**
- lint 작업에도 `dependsOn(copyAwarenessSkill)` 을 더하기 — 지금 실패만 막는다. 자산을 읽는 다른 작업(새 AGP 판의 작업 · 다른 lint 변형)이 생길 때마다 같은 결함이 다시 난다.
- `sourceSets["main"].assets.srcDir(copyAwarenessSkill)`(작업 provider 를 옛 sourceSets 에 넘기기) — 옛 API 는 작업 의존을 모든 소비 작업에 전파하는지 AGP 판마다 다르다. AGP 문서가 권하는 생성 소스 등록은 변형 API 다.
- 스킬을 `src/main/assets` 에 커밋해 두기 — 스킬 원본이 둘이 되어 「하나의 사본」 원칙(#301)을 깬다.

## 그림

```mermaid
flowchart LR
  skill["skills/awareness-clue"] --> copy["copy‹Variant›AwarenessSkill<br/>(@OutputDirectory)"]
  copy -- "addGeneratedSourceDirectory" --> assets["variant.sources.assets"]
  assets --> merge["merge‹Variant›Assets"]
  assets --> lintModel["generate‹Variant›LintVitalReportModel"]
  assets --> lintAnalyze["lintVitalAnalyze‹Variant›"]
  merge --> apk["APK assets/awareness/skill/*"]
```

## Risks / Trade-offs

- 작업 이름이 `copyAwarenessSkill` 하나에서 변형별 이름으로 바뀐다. 저장소 안에서 이 이름을 부르는 스크립트 · CI 는 없다(설계 노트의 한 줄만 고침).
- 디버그 · 릴리스가 각자 복사한다(파일 다섯 개 · 수 KB — 빌드 시간 차이 없음).
