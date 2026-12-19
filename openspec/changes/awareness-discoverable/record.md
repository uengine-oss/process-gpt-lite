# 기록
- 검증 · 2026-12-19 10:15 · 단계 A+B · 통과 (verify.md)

## 구현 · 시험(2026-12-19)

- 원인: 상시 상황인식은 「설정 › 계정 › 연결 › 이 기기의 알림 › 상시 상황인식 설정」 단추 하나로만 열렸고, 켠 뒤 상태는 Android 상단 알림에만 있었다 — Lite 화면 어디에도 없었다. 그 녹화의 Lite 는 Google 로그인 탓에 Chrome 에 있어 앱 다리가 없어 그 단추조차 보이지 않았다(그것은 change `android-google-login-in-app` #311 이 고침).
- 고친 것: 앱 다리의 상태(`awarenessSupport` — state · reason · 이번에 더한 detail)를 Lite 가 읽어(`src/awarenessStatus.js`, 화면이 보일 때 4초마다) — 휴대폰 메뉴 맨 위 「상시 상황인식」 줄(상태 · 누르면 앱 설정), 아바타의 작은 점(듣는 중 · 모델 받는 중 · 쉬는 중), Home 카드(처음 로그인한 뒤 한 번 「켜 볼까요?」 — 사람마다 · 켜진 동안 상태 · 「설정 · 최근 단서」 · 「상황」 카드가 생기는 때). 짧은 말은 앱이 준 코드로만 고름(낱말을 읽지 않음). 앱 밖에서는 아무것도 없음.
- 시험: AD-U 3/3(+ AW-U 5/5), AD-F-01~03 3/3, 앱 JVM 48/48, 에뮬레이터 AD-E-01(로그인 → 묻기 → 켜러 가기 → 켜기 · 동의 · 마이크 → Lite 에 「모델 받는 중」 · 점 · 메뉴 줄). 함께 돌린 AW-F-02 통과 · AW-F-01 은 공유 개발 DB 의 다른 회사 시험 계정 탓 422(환경).
- spec-check: 1회차 통과(verify.md).
- 같은 파일을 고치는 열린 PR(#299 · #307 · #311 · #312 · android-nav-direct-route · android-release-publish · 같은 녹화의 notification-urgency-levels) — 판 번호는 건드리지 않음. 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 함.

## 영상

- 데모(0:53 · 일부 공개 · uEngine): https://youtu.be/U7KMHyzO_38 — 이 작업 트리의 디버그 APK 를 에뮬레이터(AVD `pgpt-signin`, Android 14)에서, 이 작업 트리의 BFF(:8844) · `vite build` 웹(:5244)에 붙여 `adb shell screenrecord` 로 찍었다. 앱에서 처음 로그인(이메일 코드) → Home 「상시 상황인식을 켜 볼까요?」 → 「켜러 가기」 → 앱 설정 → 켜기 · 동의 · 마이크 → Lite 로 돌아와 Home 카드 「모델 받는 중」 · 아바타 점 → 휴대폰 메뉴 맨 위 줄 → 앱 설정. 가로 16:9(휴대폰은 가로 틀 안), 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음. 사람(윤가람) · 날씨 자리(가나시)는 지어낸 것.
- 구현 설명(1:39 · 일부 공개 · uEngine): https://youtu.be/akKdoTL_0nk — 문제 · 원인 · 구성(앱 다리 재사용 · 새로 만듦/고침/그대로) · 흐름 · 정한 것과 고르지 않은 안 · 시험 결과.
- 사진: `openspec/specs/android-app/e2e/results/awareness-discoverable-demo-ko-frame-01~04.webp`(최종본 — 묻기 · 켜기 · Home 상태 · 메뉴 줄), 시험 사진 `ad-e-*.png` · `ad-f-*.png`.
- 제작 파일 삭제 · 2026-12-19 11:59 · 29곳 · 76MB (`pgpt-pro/demo/product/awareness-discoverable-demo-ko` 폴더 전체 — 녹화 두 번(날씨 자리를 지어낸 도시로 다시 찍음) · 합성 · 나레이션 · 최종본 · record.mjs · 대본, `pgpt-pro/demo/explain/` 의 `awareness-discoverable-explain-ko` 도해 · 그림 · 나레이션 · 미리 보기 · 최종본 4 · 대본, 업로드 목록, /tmp 의 녹화용 웹 빌드 · 시험 APK · 프레임)

## 검수 요청

- 검수 요청 · 2026-12-19 11:58
