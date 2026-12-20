# 안드로이드 앱 공개 릴리스 도구(정식 키 서명 빌드 · 지문 확인 · GitHub 릴리스)

## 요청

> (채팅 2026-12-19) 「만든 안드로이드 앱 다운로드 링크를 우리 웹사이트에도 올려줘야지..」 — 사용자 결정: 서명은 정식 릴리스 키를 새로 만듦(오케스트레이터가 ~/.config/process-gpt-lite-android/ 에 만듦), 판은 #299 병합 뒤 main 으로 0.3.1.

- 받은 때: 2026-12-19 08:09 · 받은 곳: 채팅
- 요청자 역할: PO(proposal 승인 없이 곧바로 구현)
- 유형: 운영

## 해석한 의도
Lite 안드로이드 앱을 공개로 내려받게 한다 — 정식 키로 서명한 APK 를 GitHub 릴리스(`android-v<판>`, 데스크톱 `desktop-v…` 와 같은 방식)로 올리고 홈페이지에서 링크한다. 이 change 는 그 **릴리스 도구**(서명 빌드 스크립트 · 확인 · 문서)를 만든다. 실제 릴리스 · 홈페이지 반영은 #299 병합 뒤 오케스트레이터가 이 도구로 한다.

## Why
지금까지 APK 는 디버그 키로만 만들어 사람이 손으로 옮겼다. 공개 배포는 같은 키로 계속 서명해야 업데이트가 된다.

## What Changes
- `scripts/android-release.sh`: 서명 설정 파일(기본 `~/.config/process-gpt-lite-android/signing.properties`, 저장소 밖)을 읽어 Gradle injected signing 으로 `assembleRelease`(lint 포함) → 인증서 지문이 기대값과 같은지 확인 → `ProcessGPT-Lite-android-<판>.apk` 와 sha256 을 만든다. 비밀번호를 명령줄 · 로그에 남기지 않는다.
- (선택) `--publish` 로 `gh release create android-v<판>` 초안을 만든다(본문 · 자산). 공개 전환은 사람이 확인.
- `docs/android-app/release.md`: 키 위치 · 백업 원칙 · 지문 · 릴리스 순서 · 업데이트 시 주의(서명이 다르면 지우고 다시 설치).
- build.gradle.kts 는 판 번호를 건드리지 않는다.

## 범위 밖
Play 스토어. 앱 안 자동 업데이트.

## 확인할 것 · 위임 판단
- 키 파일 · 비밀번호는 저장소에 넣지 않는다(.gitignore 확인).
