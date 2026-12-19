# ADR: 안드로이드 앱의 첫 화면 「서버 고르기」 — 모든 색을 화면이 정하고(밝은 · 어두운), Lite 로그인 화면처럼, 강력 알람 안내는 뒤로

- 상태: 제안 · 2026-12-19 (구현 · 시험 끝, 검수 대기)
- 결정 기록: change 보드 `android-server-select-screen`(대시보드 요청 · PO — 구현 뒤 역으로 스펙 · 설계)
- 스펙: `openspec/specs/android-app` — 추가 「처음 화면 「서버 고르기」는 Lite 로그인 화면처럼 보이고, 밝은 · 어두운 테마 모두에서 글자가 보인다」, 수정 「설정 화면은 강력 알람에 필요한 것을 보인다」
- 설계 노트: 이 문서
- PR: (이 change 의 PR)
- 작업 보드: 없음(change 보드)

## Context

사용자가 휴대폰(삼성, 어두운 테마)에서 Lite 앱 0.3.1 시험판을 처음 켜고 「서버 고르기」 화면의 주소 칸에 주소를 쳤는데 글자가 보이지 않았다(녹화 0:05~0:20 「여기에 입력하는데 글자가 안 보입니다」). 같은 화면이 「너무 디자인이 …」하고 투박하다고도 했다.

- 원인: 앱의 테마는 `Theme.AppCompat.DayNight` 이다. 설정 화면은 바탕(#F4F4F1)과 주소 칸의 상자(흰색)를 코드로 정했지만, 칸의 **글자색 · 자리 표시 글 색은 테마에 맡겼다**. 휴대폰이 어두운 테마면 테마의 글자색은 흰색에 가깝다. 그래서 흰 상자에 흰 글자, 대비 1:1 이 되었다. 화면의 다른 글은 색을 코드로 정해 보였다. 커서는 테마의 강조색(주황)이라 보였다(녹화에서 커서만 보임).
- 재현(에뮬레이터, main 의 APK, `cmd uimode night yes`): 주소 칸에 `localhost:5243` 을 치면 접근성 트리에는 글이 있지만 화면에는 빈 칸이다(`openspec/specs/android-app/e2e/results/as-e-00-before-dark-field-invisible.png`).
- WebView 의 강제 어두운 모드와는 상관없다. 이 화면은 네이티브 화면(`SetupActivity`)이다.
- 첫 화면에 「강력 알람」 긴 설명과 권한 목록이 함께 있어, 서버를 고르기 전부터 화면이 길고 복잡했다.

## Goals / Non-Goals

**Goals:**
- 밝은 · 어두운 테마 어디서나 주소 칸 · 단추 · 모든 글이 보인다. 이것을 대비 수치로 시험한다.
- 첫 화면은 Lite 로그인 화면과 같은 인상이다(하늘 바탕 · 「process gpt」 글자 표시 · 둥근 칸 · 둥근 단추 · 가운데 정렬 · 좁은 칸).
- 강력 알람 설명은 첫 화면에서 빼고, 알림을 허용한 뒤 한 줄로 알리며, 앱 안의 「서버 · 알람 설정」에 둔다.
- 태블릿 · 가로 화면에서도 같은 모습이고, 돌려도 친 주소가 남는다.

**Non-Goals:**
- 서버를 고르는 규칙(회사 이름만 · `/api/config` 확인 · 최근 서버)은 그대로다(범위 밖).
- 화면을 WebView(웹 페이지)로 바꾸지 않는다.

## Decisions

### 1. 화면의 모든 색을 화면이 정한다 — 밝은 · 어두운 두 벌(SetupLook)

색을 한 곳(`SetupLook`)에 모아 밝은 · 어두운 두 벌로 둔다. 하늘 세 색, 글자 셋(진함 · 보조 · 흐림), 칸 상자 · 칸 글자 · 자리 표시 글 · 칸 테두리, 단추와 그 글자, 칩, 글자 표시의 「gpt」, 상태 표시줄이다. 화면의 어떤 글자도 테마의 기본 글자색을 쓰지 않는다. 주소 칸은 글자 · 자리 표시 글 · 커서(Android 10 이상) · 선택 색까지 정한다. 어느 쪽 벌을 쓸지는 휴대폰의 밤 모드(`uiMode`)로 정한다(Lite 웹이 하늘로 정하는 것과 달리 앱의 첫 화면은 아직 로그인 전이라 휴대폰을 따른다).

**선택하지 않은 안:** 테마를 `Theme.AppCompat.Light` 로 고정 — 글자는 보이지만 어두운 테마의 휴대폰에서 첫 화면만 눈부시게 밝다. 그리고 앞으로 코드로 만든 다른 뷰가 다시 테마 색에 기대면 같은 결함이 생긴다. `values-night` 자원으로 색을 나누기 — 이 화면은 뷰를 코드로 만들고 색을 코드에서 쓴다. 대비를 JVM 시험에서 재려면 색이 코드에 있는 편이 낫다.

### 2. 대비를 숫자로 시험한다(SetupLookTest)

「글자가 보인다」를 WCAG 2.x 대비로 잰다. 기준은 주소 칸 글자 · 단추 글자 7:1, 그 밖의 글자 4.5:1, 자리 표시 글 3:1 이다. 칸 상자는 반투명이라 하늘의 위 · 가운데 · 아래 세 색 위에 각각 겹친 색으로 잰다. 처음 고른 밝은 하늘(#6E8CC6)에서는 보조 글이 3.75:1 이라 시험이 걸렸다. 그래서 하늘 위를 밝게(#8AA3D3), 보조 · 흐림 글을 진하게(85% · 80%) 고쳤다. 고치기 전의 흰 상자 · 흰 글자(1:1)도 시험에 남겼다.

### 3. 로그인 화면의 모습을 네이티브로

로그인 화면(`src/views/LoginView.vue`)의 요소를 네이티브 뷰로 옮긴다. 「process gpt」는 시스템 세리프에 「gpt」만 흐린 기울임으로 했다. 웹은 Newsreader 를 쓰지만, 앱에 글꼴 파일을 넣지 않으려고 시스템 세리프를 골랐다. 칸은 높이 52dp · 둥근 24dp · 반투명 흰 상자 · 가운데 정렬이고, 단추는 둥근 26dp(밝은: 짙은 바탕, 어두운: 밝은 바탕 — 웹의 `:root[data-theme="dark"] .dark-btn` 과 같다)다. 내용 칸은 최대 428dp(여백 포함, 웹의 380px 칸)로 가운데에 둔다. 첫 화면은 세로 가운데에 놓고, 화면보다 길면 위에서부터 스크롤한다. 상태 표시줄 · 내비게이션 줄은 하늘의 위 · 아래 색으로 맞췄다.

**선택하지 않은 안:** 웹의 로그인 화면을 그대로 띄우기(서버 고르기를 웹 페이지로) — 서버를 고르기 전이라 띄울 서버가 없다. 앱에 페이지를 넣으면 글꼴 · 하늘 그림을 다시 묶어야 한다.

### 4. 강력 알람 안내는 첫 화면에서 빼고, 알림을 허용한 뒤 한 줄로

서버를 고른 적이 없으면(첫 화면) 「강력 알람」 · 「상시 상황인식」 절을 붙이지 않는다. 서버를 고른 뒤 앱 안에서 「서버 · 알람 설정」을 열면(웹의 「앱 알람 설정 열기」 · 「상시 상황인식 설정」, 앱 아이콘 길게 누르기) 두 절이 서버 칸 아래에 같은 모습으로 보인다. 처음 연결한 뒤 Android 13 이상이 묻는 알림 허용에서 「허용」을 누르면, 앱은 「알림을 켰어요. 받을 때까지 울리는 강력 알람은 설정에서 시험해 볼 수 있어요.」를 잠깐(Toast) 보인다. 처음 문구(「설정 › 계정 › 연결에서 …」)는 Android 의 Toast 가 두 줄에서 잘라 에뮬레이터에서 「…」로 끝났다. 그래서 줄였다.

**선택하지 않은 안:** 허용 뒤 창(다이얼로그)으로 설명 — 시스템 권한 창 바로 뒤에 창이 또 뜨면 사람이 막 시작한 로그인을 가린다. 첫 화면에 접어 둔 줄로 남기기 — 요청은 첫 화면에서 빼는 것이다.

## 그림

### 구조

```mermaid
classDiagram
  class SetupActivity {
    onCreate() — firstRun 이면 서버만
    wordmark() field() primary() ghost() pill()
    check() probe()
  }
  class SetupLook {
    of(night) SetupLook
    sky ink soft faint field fieldText fieldHint button buttonText
    over(top, under) contrast(a, b)
  }
  class MainActivity {
    askNotifications()
    askPost → 허용이면 Toast(alarm_after_allow)
  }
  class SetupLookTest {
    theFieldsTextIsReadableInBothThemes()
    theFieldsHintIsReadableInBothThemes()
    theButtonAndTheWordsOnTheSkyAreReadable()
  }
  SetupActivity --> SetupLook : 색
  SetupLookTest --> SetupLook : 대비
  MainActivity ..> SetupActivity : 서버 없으면 처음 화면
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant S as SetupActivity
  participant M as MainActivity
  participant W as Lite 웹(WebView)
  P->>S: 앱을 처음 켬 (서버 없음)
  S->>S: SetupLook.of(밤 모드?) · 서버 칸만
  P->>S: 주소 입력 → 「연결」
  S->>S: ServerAddress.check(/api/config)
  S->>M: 저장 → MainActivity
  M->>W: 로그인 화면
  M->>P: (Android 13+) 알림 허용?
  alt 허용
    M->>P: Toast 「알림을 켰어요. 강력 알람은 설정에서 …」
  else 거절
    M->>M: 아무 말 없음
  end
  P->>W: 설정 › 계정 › 연결 › 「앱 알람 설정 열기」
  W->>S: openAlarmSettings → 서버 칸 + 강력 알람 · 상시 상황인식 절
```

### 배포

배포 변화 없음 — 앱 판(APK)만 바뀐다. 서버 · 웹 · 운영 설정은 그대로다.

## 여러 사용자 · 여러 대일 때

휴대폰 한 대의 화면이다. 서버에 새 상태 · 요청이 없다. 서버를 늘려도 영향이 없다.

## Risks / Trade-offs

- 시스템 세리프는 휴대폰마다 다르다(삼성은 자체 글꼴). 웹의 Newsreader 와 똑같지는 않다.
- 첫 화면은 휴대폰의 밤 모드를 따르고, 로그인 뒤 Lite 웹은 하늘(시각)을 따른다. 밤 모드 휴대폰의 낮에는 어두운 첫 화면 → 밝은 웹이 될 수 있다.
- 같은 안드로이드 파일(MainActivity · SetupActivity · strings)을 고치는 열린 PR(#299 · #307 · android-nav-direct-route · android-release-publish · android-google-login-in-app · awareness-discoverable · notification-urgency-levels)이 있다. 판 번호는 건드리지 않았다. 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 한다.

## 결과

- 단위: 앱 JVM `SetupLookTest` 4/4(+ 기존 48/48).
- 에뮬레이터(Android 14, 실제 앱): AS-E-00(고치기 전 재현 — 어두운 테마에서 주소 칸 글자 안 보임) · AS-E-01(어두운 테마 — 보임, 강력 알람 절 없음) · AS-E-02(밝은 테마 · 가로 화면 — 가운데 좁은 칸, 돌려도 주소 남음) · AS-E-03(알림 허용 → 한 줄 · 「서버 · 알람 설정」의 두 절) — `openspec/specs/android-app/e2e/README.md`.
