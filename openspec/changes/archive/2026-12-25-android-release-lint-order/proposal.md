# 안드로이드 릴리스 빌드가 lint 단계에서 멈추는 것 고침(스킬 복사 작업 순서)

## 요청

> (채팅 2026-12-19 · 테스트용 APK 를 만들다 발견) process-gpt-lite 안드로이드 앱 `./gradlew assembleRelease` 가 실패한다: 「Declare task ':app:copyAwarenessSkill' as an input of ':app:generateReleaseLintVitalReportModel'」(Gradle 8.7 implicit dependency). 상시 상황인식(#301)이 더한 스킬 복사 작업과 릴리스 lint vital 작업의 순서 · 입력 선언이 빠졌다. 이번 테스트 빌드는 lintVital 을 빼고(-x) 만들었다.

- 받은 때: 2026-12-19 00:33 · 받은 곳: 채팅
- 요청자 역할: PO(proposal 승인 없이 곧바로 구현)
- 유형: 결함 수정

## 해석한 의도
안드로이드 앱 릴리스 빌드(`assembleRelease`)가 lint 를 빼지 않고 그대로 성공해야 한다.

## Why
릴리스 APK 를 만들 때마다 lint 검사를 빼야 하면 배포판 품질 검사가 빠지고, CI 나 다른 사람의 빌드가 같은 곳에서 멈춘다.

## What Changes
- `android/app/build.gradle.kts` 에서 `copyAwarenessSkill` 이 만드는 자산 폴더를 그 작업의 출력으로 선언하고, 자산 · lint 작업이 그것을 입력(또는 dependsOn)으로 받게 한다.
- `assembleRelease`(lint 포함) · `assembleDebug` · `testDebugUnitTest` 가 깨끗한 상태에서 성공하는지 확인한다.

## 범위 밖
앱 기능 변경.

## 확인할 것 · 위임 판단
- 내부 빌드 고침이라 사용자 화면 변화가 없다 — 영상은 구현 설명 대신 record 에 빌드 전후 로그만 남긴다(내부 도구 예외).
