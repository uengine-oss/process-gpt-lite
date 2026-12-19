# 검증 — android-server-select-screen (2026-12-19 10:01 · 단계 A+B)

## 요약
proposal · 스펙 델타(추가 1 · 수정 1) · design · tasks와 기존 `android-app` 스펙을 대조했습니다. 변경된 안드로이드 코드(`SetupLook.kt` · `SetupActivity.kt` · `MainActivity.kt` · strings · `SetupLookTest.kt`)도 직접 확인했습니다. 화면 하나와 휴대폰 안에서만 일어나는 변경이라 서버 · 여러 대 · 권한 경계에는 영향이 없습니다. MODIFIED 델타는 원래 요구의 본문과 시나리오를 빠짐없이 옮겼습니다. 막는 문제는 없고, 시나리오와 그림의 작은 차이와 다른 브랜치와의 병합 충돌 위험만 주의로 남깁니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함 | proposal 「구현에서 정한 것」(원인 · 강력 알람은 Toast와 설정으로) = 델타 ADDED 요구 · MODIFIED 요구. 「Capabilities: 추가 1 · 수정 1」도 맞음 | ✅ | — |
| A1 | AS-E-00 「고치기 전」 시나리오의 THEN(흰 칸에 흰 글자)이 같은 요구의 SHALL(글자가 보인다)과 반대 결과 | 델타 ADDED 「처음 화면 「서버 고르기」는 …」 · Scenario AS-E-00 | ⚠️ | 같은 꼴이 기존 스펙 9곳(chat-artifacts 등)에 있어 관례로 봅니다. 다만 WHEN 에 「이 change 전의 앱」이 적혀 있어 지금 앱으로는 확인할 수 없는 시나리오입니다. 회귀 근거로만 쓴다는 것을 표시하면 좋습니다 |
| A1 | 알림 허용을 묻는 때 | 기존 「안드로이드 앱은 Lite 웹을 감싼다」(처음 켜면 Android 13 이상에서 한 번 묻는다) ↔ 델타 AS-E-03(서버에 연결한 뒤 묻는다). 코드상 `MainActivity` 는 서버가 있을 때만 묻습니다 | ✅ | 모순은 아닙니다. 「처음 켜면」을 「서버에 연결한 뒤」로 맞추면 더 분명해집니다 |
| A2 | 관찰할 수 있는 결과와 시나리오 | AS-E-01(어두운 테마) · AS-E-02(밝은 테마 · 가로) · AS-J(대비 수치) · AS-E-03(허용 → 한 줄) | ✅ | — |
| A2 | 빠진 흐름: 알림 허용 거절 | MODIFIED 본문에 「허용하지 않으면 아무 말도 하지 않는다」가 있지만 시나리오는 없음 | ⚠️ | 거절 시나리오 한 줄을 더하면 좋습니다 |
| A2 | 빠진 흐름: 화면을 돌려도 친 주소가 남음 | design 목표 · 결과(「돌려도 주소 남음」)에는 있으나 AS-E-02의 THEN에는 없음 | ⚠️ | AS-E-02의 THEN에 「친 주소가 그대로」를 넣으면 좋습니다 |
| A3 | 다국어 | `values/strings.xml` · `values-ko/strings.xml` 둘 다에 `alarm_after_allow` 와 setup_* 가 있음 | ✅ | — |
| A3 | 접근성: 큰 글꼴 | 「잘리지 않고」(AS-E-03)와 칸 높이 52dp가 시스템 글꼴 크기를 키웠을 때도 지켜지는지 요구 · 시험에 없음 | ⚠️ | 글꼴 크기를 크게 했을 때의 확인을 위임 판단으로 적으면 좋습니다 |
| A3 | 보안 · 여러 사용자 · 운영 설정 | 서버 · 웹 · 환경 변수 변화가 없음(proposal Impact, design 「배포」) | ✅ | — |
| A4 | MODIFIED가 원래 요구를 빠짐없이 옮김 | 기존 「설정 화면은 강력 알람에 필요한 것을 보인다」의 본문과 Scenario 「시험 알람이 잠금 화면 위로」가 델타에 그대로 있음 | ✅ | — |
| A4 | 기존 「상시 상황인식은 사람이 켜고 끄며, 켜진 동안 늘 보인다」(설정 화면에 「상시 상황인식」 절이 있어야 한다) | 델타 ADDED 요구가 첫 화면에서는 이 절을 뺌. 원래 요구가 「서버 · 알람 설정」을 말하므로 충돌은 아님 | ⚠️ | 원래 요구에 「처음 화면에는 없음」을 더하거나 ADDED 요구에서 이 요구를 가리키면 좋습니다 |
| A4 | 기존 「서버는 데스크톱 앱과 같은 규칙으로 고른다」 | 고르는 규칙은 그대로라고 proposal 「범위 밖」 · design Non-Goals에 적힘. 코드도 `ServerAddress.check` 를 그대로 씀 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)는 이 change 하나. 다만 design Risks에 같은 파일을 고치는 다른 브랜치 PR 7개가 적혀 있음 | ⚠️ | 병합 순서와 충돌 정리는 design에 이미 적혀 있습니다. 병합할 때 다시 확인하면 됩니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 서버 확인 로직 재사용 | `SetupActivity.kt:326` 이 `ServerAddress.check` 를 그대로 부름. 새로 만든 두 번째 구현은 없음 | ✅ | — |
| B1 | 색 모음 `SetupLook` 를 새로 둠 | 네이티브 화면의 색을 한 곳에 모은 것으로, 안드로이드 쪽에 같은 일을 하는 모듈이 없음. 웹의 `LoginView.vue` 는 네이티브에서 다시 쓸 수 없다는 까닭이 design 결정 3에 있음 | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다룸 | 「처음 화면인가」는 `prefs.serverUrl` 하나로 정함(`MainActivity.kt:73`, `SetupActivity.kt:100`) | ✅ | — |
| B2 | 앱의 다른 네이티브 화면이 여전히 테마 색에 기댐 | `MainActivity.kt:243-246` 의 오류 화면은 바탕 #F4F4F1과 기본 `Button` 을 씀. 어두운 테마에서 이번 결함과 같은 종류가 생길 수 있음 | ⚠️ | 이 change의 범위 밖입니다. 남은 일로 적어 두면 좋습니다 |
| B3 | 뜻을 정규식 · 낱말로 읽는 코드 | 변경된 코드에 없음. 실패 문구는 `ServerAddress.Reason` 열거로 고름(`SetupActivity.kt:336-338`) | ✅ | — |
| B3 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions(결정마다 고르지 않은 안) · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음 | ✅ | — |
| B3 | 머리말 「결정 기록」 | 스키마(`schema.yaml:103`)는 D-MMDD-NN을, 없으면 작업 보드의 위임 판단을 요구함. 이 문서에는 「change 보드」만 적힘 | ⚠️ | 결정 번호를 적거나 「없음 — 보드 위임 판단」으로 적으면 좋습니다 |
| B3 | 그림이 지금 코드와 맞음 | classDiagram의 `SetupLookTest` 는 메서드 3개인데 코드에는 4개(`theOldFieldWasUnreadableInTheDarkTheme`). 스테레오타입(`<<module>>` 등)도 없음 | ⚠️ | 빠진 메서드와 스테레오타입을 더하면 좋습니다 |
| B4 | 설계와 요구가 맞음 | 결정 1·2 ↔ 대비 요구(AS-J), 결정 3 ↔ 로그인 화면 모습 · 좁은 칸, 결정 4 ↔ MODIFIED 요구(첫 화면에서 빼고 Toast로). 코드 `SetupActivity.kt:147,176`(firstRun이면 두 절을 붙이지 않음)과 `MainActivity.kt:133-135` 가 맞음 | ✅ | — |
| B4 | 커서 색이 Android 10 이상에서만 정해짐 | `SetupActivity.kt:378`(SDK ≥ 29). 요구는 커서도 「화면이 정해야 한다(MUST)」라고 함 | ⚠️ | Android 9 이하에서는 테마의 강조색을 쓴다는 것을 요구나 design에 위임 판단으로 적으면 좋습니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 10:01 · 단계 all · 모델 opus · 75초 · docs=dee068901cbee371 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
