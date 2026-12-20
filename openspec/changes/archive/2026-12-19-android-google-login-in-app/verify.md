# 검증 — android-google-login-in-app (2026-12-19 09:35 · 단계 A+B)

## 요약
proposal · 델타 3개(android-app ADDED 2 · google-connect MODIFIED 1 · install-nudge MODIFIED 2) · design · tasks를 기존 스펙 3개, 새 코드(`src/appSignIn.js`, `LinkActivity.kt`, `MainActivity.kt`, Manifest)와 맞춰 읽었습니다. 꼭 고쳐야 하는 모순이나 원칙 위반은 없습니다. 고치면 좋은 것은 세 가지입니다.
- 「앱에서 열기」 표시(`pgl-android-app`)에 만료가 없어서, 앱을 지운 뒤에도 「앱 설치」 카드가 계속 막힙니다.
- design 머리말에 결정 기록 형식(D-MMDD-NN)이 없습니다.
- 몇몇 실패 흐름이 Risks에만 있고 시나리오가 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 키 보관 30분(탭)과 15분(앱)이 서로 다름 | android-app ADDED 「앱의 Google 로그인은 휴대폰 브라우저에서 하고 앱으로 돌아온다」에 「실제로 쓸 수 있는 시간은 15분」이라고 적혀 있음 | ✅ | — |
| A1 | proposal What Changes의 「앱이 깔린 안드로이드 Chrome이면」과 결정 5의 「앱이 거쳐 간 브라우저만」 | proposal 「구현에서 정한 것」에 위임 판단으로 좁혔다고 적혀 있음 | ⚠️ | What Changes 줄도 결정 5에 맞게 고치면 덜 헷갈림 |
| A1 | proposal 「확인할 것」(App Links · Supabase Redirect URLs를 운영에)과 「구현에서 정한 것」(쓰지 않음) | proposal 28행과 31행 | ⚠️ | 28행에 「→ 쓰지 않기로 함(결정 2)」을 덧붙임 |
| A2 | 취소 · 두 번 누름 · 실패 · 15분 지남 · 다른 곳에서 보낸 주소 · 옛 앱 | 시나리오 AG-E-03 · AG-J · AG-E-04, 본문 「보관 칸은 하나」 · 「옛 앱」 | ✅ | — |
| A2 | https가 아닌 서버, 브라우저가 intent://를 막아 단추를 눌러야 하는 경우, 탭 사이에 앱 프로세스가 죽는 경우 | 앞의 둘은 본문에만 있고, 마지막은 design Risks에만 있음. 셋 다 시나리오가 없음 | ⚠️ | 적어도 https가 아닌 서버의 시나리오를 더함(AppSignIn.vue에 이미 구현됨) |
| A2 | 앱을 지운 뒤에도 `pgl-android-app` 표시가 남음 | `src/appSignIn.js` markAppHere · appInsteadOfInstall은 표시에 만료가 없고, `until`(✕)도 무시함 | ⚠️ | 표시에 기한(예: 30일, 앱이 넘길 때마다 갱신)을 두거나, 남는다는 것을 스펙에 적음. 지금은 앱을 지운 사람에게 install-nudge 카드가 영영 뜨지 않음 |
| A3 | 보안: 토큰이 주소 · 기록 · 서버 로그에 남지 않음. 패키지를 고정한 intent. 열리지 않는 것은 무시함. 「앱 주소」는 경로만 받고 서버가 같을 때만 엶 | design 결정 2 · 3 · 5. `LinkActivity.kt:27-29`. `MainActivity.kt:118` inApp은 `//`를 막음 | ✅ | — |
| A3 | 다국어 | `src/i18n/ko-en.json`에 새 문구가 들어감 | ✅ | — |
| A3 | 운영 설정 · 환경 변수 | 새 환경 변수 없음. 운영 설정도 바꾸지 않음(design 「배포」) | ✅ | — |
| A4 | google-connect MODIFIED 「로그인 완료 화면은 그 창에서 시작한 로그인만 받는다」 | 원래 본문과 두 시나리오를 빠짐없이 옮기고 Android 문단만 덧붙임 | ✅ | 마지막 문장 「웹과 데스크톱 앱 창」에 Android 브라우저 탭을 더해도 됨 |
| A4 | install-nudge MODIFIED 두 요구 | 원래 본문과 시나리오를 모두 옮김. 래퍼 표시를 `pgpt-lite-android/`까지 넓혀 android-app 「안드로이드 앱은 Lite 웹을 감싼다」(UA `pgpt-lite-android/`)와 서로 맞지 않던 것도 풀림 | ✅ | — |
| A4 | install-nudge Purpose의 「Android 래퍼 앱은 배포된 적이 없으므로」 | `openspec/specs/install-nudge/spec.md:4`. 이 change는 배포된 APK를 전제로 함 | ⚠️ | 아카이브할 때 Purpose 문장을 손봄 |
| A4 | android-app 「안드로이드 앱은 Lite 웹을 감싼다」의 「앱이 더하는 것」 목록과 「웹과 앱은 다리로…」의 다리 함수 목록에 Custom Tab 로그인 · `pgptlite` 스킴 · `signInOutside`가 없음 | ADDED 요구에만 정의됨. 서로 부딪치지는 않음 | ⚠️ | 목록에 한 줄씩 참조를 더함(선택) |
| A4 | 「앱은 로그인 토큰을 따로 갖지 않는다」 | ADDED 요구에 「MUST NOT 보관」이라고 적혀 있고, LinkActivity는 extra로 넘기기만 함 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)는 이것 하나뿐. 같은 안드로이드 파일을 고치는 열린 PR은 design Risks에 적혀 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 로그인 시작 표시 · Google로 가는 판단을 다시 씀 | `src/signInNonce.js` startSignIn을 다시 씀. `googleStart`는 `LoginView.vue:57`과 `AppSignIn.vue:21`이 나눠 씀(새로 둘을 만들지 않음) | ✅ | — |
| B1 | 「앱에서 열기」의 브라우저 판별 | `src/installEnv.js` detect를 다시 씀(`appSignIn.js:108` ownAndroidBrowser) | ✅ | — |
| B1 | intent:// 주소를 만드는 곳이 둘 | `src/appSignIn.js:88` intentOf와 `src/installEnv.js:188`(Chrome intent). 가는 곳은 다르지만 꼴이 같음 | ⚠️ | 나중에 intent 주소를 만드는 함수 하나로 합쳐도 됨(지금은 같은 일의 두 번째 구현이라고 보기 어려움) |
| B1 | 앱이 돌아온 세션을 넣는 길 | Lite 자신의 `/auth/done?n=#세션`을 다시 써서 웹의 검사를 그대로 탐(결정 4). WebView에 직접 넣는 안은 버림 | ✅ | — |
| B2 | 서버 · API · DB 계약 | 바뀌지 않음(proposal Impact · design 「배포」). 「Google 로그인 상태」는 탭(시작 표시)과 앱의 키 보관소가 각각 다른 것만 가짐 | ✅ | — |
| B2 | 「앱 설치」 카드와 「앱에서 열기」가 같은 화면에 겹치는 문제 | install-nudge MODIFIED · `appInsteadOfInstall`로 한쪽만 보임. 포털 앱의 창은 예외로 둠 | ✅ | — |
| B3 | 낱말 · 정규식으로 뜻을 읽는 코드 | `appSignIn.js`의 정규식은 SPKI base64url 꼴(`SPKI`)과 `#` 떼기뿐이라 구조 판정임. LinkActivity는 host · 쿼리 이름만 봄 | ✅ | — |
| B3 | 여러 사용자 · 여러 회사 · 여러 대 | design 「여러 사용자 · 여러 대일 때」 절이 있음. 서버에 새 상태가 없고, 키는 휴대폰에만 있으며, 다른 서버의 세션은 그 서버의 `/auth/done`이 거절함. `lib/googleConnect.js`가 메모리 · 한 대 기준인 것은 원래 그랬다고 밝힘 | ✅ | — |
| B3 | 권한을 서버가 확인함 | 세션 검사는 서버(`/api/me` 403, 토큰 검증)와 기존 `/auth/done`이 함. 앱 · 화면은 감추기만 하지 않음 | ✅ | — |
| B3 | 공개 저장소 정보 | 서명 지문은 `DC:F0:83:75…2F:EC`로 줄여 적음. 녹화 파일 이름 · 날짜만 있고 사람 이름 · 이메일은 없음 | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram 2개 · 「배포 변화 없음」 · 고르지 않은 안이 다 있음. 머리말 「결정 기록」은 D-MMDD-NN이 아니라 「change 보드」 | ⚠️ | `config.yaml:33` 형식대로 결정 기록 ID를 달거나 「없음(PO 채팅)」으로 명시 |
| B4 | 요구와 설계의 일치 | ADDED 2 · MODIFIED 3이 결정 1~5와 그림의 모듈(LoginView · AppSignIn · AuthDone · OpenInApp · LinkActivity · SignInHandoff)에 하나씩 대응함. tasks 1~7이 시험 ID로 이어짐 | ✅ | — |
| B4 | 패키지 고정 `org.uengine.pgptpro` | `android/app/build.gradle.kts:10`과 같음(applicationIdSuffix · flavor 없음) | ✅ | 나중에 디버그 접미사를 붙이면 `ANDROID_PACKAGE`도 함께 바꿔야 한다고 design Risks에 한 줄 적어 둠 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 09:35 · 단계 all · 모델 opus · 100초 · docs=af981c9c298ee771 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
