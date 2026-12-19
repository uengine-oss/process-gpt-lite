# ADR: 상시 상황인식을 찾기 쉽게 — 앱의 상태를 다리로 읽어 휴대폰 메뉴 · 아바타 · Home 에

- 상태: 제안 · 2026-12-19 (구현 · 시험 끝, 검수 대기)
- 결정 기록: change 보드 `awareness-discoverable`(대시보드 요청 · PO — 구현 뒤 역으로 스펙 · 설계. 위임 판단: 휴대폰 메뉴의 자리 · 상태를 보일 곳 · 한 번 묻기의 조건)
- 스펙: `openspec/specs/android-app` — 추가 「상시 상황인식은 앱 안의 Lite 화면에서 찾을 수 있고, 켜진 동안 늘 보인다」, 수정 「상시 상황인식은 사람이 켜고 끄며, 켜진 동안 늘 보인다」(다리에 `detail`)
- 설계 노트: 이 문서
- PR: (이 change 의 PR)
- 작업 보드: 없음(change 보드)

## Context

사용자는 휴대폰 녹화(2026-12-19, 0:54~1:20 · 2:18~2:27)에서 휴대폰 메뉴(공유와 허락 · 정책·가드레일 · … · 프로필)를 훑었지만 상시 상황인식을 찾지 못했다. 「켰는데 뭐 어떻게 하는데」 · 「지금 상시 … 하는 게 어딘가 뜨든지 해야 될 거 같은데 이거 안 나오네」라고 했다.

- 그때 상시 상황인식은 「설정 › 계정 › 연결 › 이 기기의 알림 › 상시 상황인식 설정」 단추 하나로만 열렸다. 켠 뒤 상태는 Android 상단 알림에만 있었고, Lite 화면에는 없었다.
- 같은 날 다른 change(`android-google-login-in-app`)가 밝힌 대로, 그 녹화의 Lite 는 Google 로그인 탓에 Chrome 에 있어 앱 다리가 없었다. 그래서 그 단추조차 보이지 않았다. 그 change 가 앱으로 돌아오게 고쳤고, 이 change 는 앱 안에서 찾기 쉽고 늘 보이게 한다.

## Goals / Non-Goals

**Goals:**
- 휴대폰 메뉴 맨 위에서 바로 찾는다(상태와 함께).
- 켜진 동안 Lite 화면 어디서나 보이는 작은 표시(아바타의 점), Home 에 상태와 「상황」 카드가 생기는 때.
- 앱에서 처음 로그인하면 한 번 켜 볼지 묻는다.
- 앱 쪽은 이미 있는 다리(awarenessSupport · openAwarenessSettings)를 다시 쓴다. 새 다리 함수는 만들지 않는다.

**Non-Goals:**
- 상황 판단 자체(범위 밖).
- 웹에서 상시 상황인식을 직접 켜고 끄기 — 동의 · 마이크 허용은 앱 화면이 맡는다(법적 주의를 읽게 하는 자리).

## Decisions

### 1. 앱의 상태는 이미 있는 다리로 읽고, 앱 알림의 한 줄만 더한다

`awarenessSupport()` 는 이미 `{awareness, supported, on, state, reason, pending, skill}` 를 준다(change `android-always-on-awareness`). 여기에 상단 알림이 보이는 그 한 줄 `detail` 만 더했다(예: 「모델 내려받는 중 · whisper-small-q5_1 6%」). 페이지(`src/awarenessStatus.js`)는 이것을 4초마다, 화면이 앞에 있을 때만 읽는다. 짧은 말은 `state` · `reason` 코드로만 정하고, 문장은 읽지 않고 그대로 옆에 보인다(뜻을 낱말로 읽지 않는다는 저장소 규칙).

**선택하지 않은 안:** 앱이 상태가 바뀔 때 페이지에 사건을 보내기(`pgl:awareness-state`) — 상태는 서비스가 여러 곳에서 바꾸므로 사건이 빠지기 쉽다. 페이지가 앞에 있을 때 4초마다 읽는 쪽이 단순하고, 읽기는 앱 안 저장소 하나를 읽는 일이라 가볍다. 서버를 거쳐 상태를 보이기 — 상태는 그 휴대폰의 것이고 서버에 둘 까닭이 없다.

### 2. 보일 곳 — 휴대폰 메뉴 맨 위 줄 · 아바타의 점 · Home 카드

- 휴대폰 메뉴(프로필 시트)의 줄 순서(공유와 허락 … 프로필)는 그대로 두고, 그 위에 따로 묶은 한 줄을 둔다. 기존 결정(휴대폰 메뉴 · 알약 메뉴)의 순서를 바꾸지 않으면서 맨 위에서 바로 보이게 하기 위해서다.
- 위 막대는 휴대폰에서 이미 가득하다(검색 · 알약 탭 · 아바타 — 모바일 알약 메뉴 결정). 새 단추 대신 아바타에 점 하나를 둔다. 아바타를 누르면 바로 위 줄이 나온다.
- Home 은 휴대폰에서 첫 탭이고, 「상황」 카드가 생기는 곳이다. 그래서 상태 · 한 줄 안내 · 한 번 묻기를 Home 카드 하나에 모은다.

**선택하지 않은 안:** 화면 위에 늘 떠 있는 알약 — 위 막대 · 입력창 · 카드 위를 가린다(데스크톱의 「로컬 에이전트 실행 중」 알약과 달리 휴대폰은 자리가 없다). 설정 › 계정 › 연결의 단추만 두기 — 사용자가 찾지 못한 그 자리다.

### 3. 한 번 묻기 — 사람마다, 휴대폰마다, 답하면 끝

앱 안 · 돌릴 수 있는 휴대폰 · 꺼짐일 때, 그 사람이 이 휴대폰에서 답하지 않았으면 Home 에 「상시 상황인식을 켜 볼까요?」를 보인다. 「켜러 가기」나 「괜찮아요」 어느 쪽이든 답으로 남긴다(localStorage, 사람 id 마다). 켜기 자체는 앱 화면에서 한다. 동의 창과 마이크 허용은 앱이 묻는다.

**선택하지 않은 안:** 서버에 답을 저장(모든 기기에서 한 번) — 휴대폰마다 돌릴 수 있는지가 다르고(CPU), 듣는 것은 그 휴대폰이다.

## 그림

### 구조

```mermaid
classDiagram
  class AwarenessSetup["android AwarenessSetup"] {
    support(c) JSONObject
    awareness supported on state reason detail pending skill
  }
  class Bridge["MainActivity.Bridge"] {
    awarenessSupport() String
    openAwarenessSettings()
  }
  class awarenessStatus["src/awarenessStatus.js"] {
    awareness (reactive)
    readAwareness(bridge) stateOf(a)
    watchAwareness(ms) offerHere(a, user) answerOffer(user, how)
  }
  class AwarenessCard["src/components/AwarenessCard.vue"] {
    offer · status
  }
  class SettingsSheet["src/components/SettingsSheet.vue"] {
    「상시 상황인식」 맨 위 줄
  }
  class TopBar["src/components/TopBar.vue"] {
    아바타의 점
  }
  class appStore["src/stores/app.js"] {
    loadNotifications() → watchClues · watchAwareness
  }
  Bridge --> AwarenessSetup
  awarenessStatus ..> Bridge : awarenessSupport()
  AwarenessCard --> awarenessStatus
  SettingsSheet --> awarenessStatus
  TopBar --> awarenessStatus
  appStore --> awarenessStatus
  AwarenessCard ..> Bridge : openAwarenessSettings()
  SettingsSheet ..> Bridge : openAwarenessSettings()
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as Lite 화면 (WebView)
  participant B as 앱 다리
  participant S as 앱 설정 · 상시 상황인식 서비스
  W->>B: awarenessSupport() (로그인 뒤, 그리고 4초마다 · 앞에 있을 때)
  B-->>W: {on:false, supported:true}
  W->>P: Home 「상시 상황인식을 켜 볼까요?」
  P->>W: 「켜러 가기」
  W->>B: openAwarenessSettings()
  B->>S: 설정 화면 → 동의 → 마이크 허용 → 켜짐
  S->>S: 모델 받기 (detail 「모델 내려받는 중 · …%」)
  P->>W: Lite 로 돌아옴
  W->>B: awarenessSupport()
  B-->>W: {on:true, state:'deferred', reason:'models', detail}
  W->>P: Home 「상시 상황인식 · 모델 받는 중」 · 아바타 주황 점 · 메뉴 맨 위 줄
  S->>S: 듣기 시작
  W->>B: awarenessSupport() (4초 뒤)
  B-->>W: {state:'listening'}
  W->>P: 「듣는 중」 · 초록 점 · (「상황」 카드가 없으면) 생기는 때 한 줄
  alt 앱 밖 · 상시 상황인식 없는 앱 판
    W->>W: 아무것도 보이지 않음
  end
```

### 배포

배포 변화 없음 — 웹 번들과 앱 판(APK)만 바뀐다. 서버 · 운영 설정은 그대로다.

## 여러 사용자 · 여러 대일 때

상태는 그 휴대폰 앱의 것이고, 서버에 새 상태 · 요청이 없다. 한 번 묻기의 답은 휴대폰마다 · 사람마다 localStorage 에 둔다. 같은 휴대폰을 여러 사람이 쓰면 각자 한 번씩 본다. 서버를 늘려도 영향이 없다.

## Risks / Trade-offs

- 4초마다 읽으므로 상태가 바뀐 뒤 최대 4초 늦게 보인다.
- `detail` 은 앱의 한국어 · 영어 문장 그대로다. 웹의 영어 모드에서도 앱 언어를 따른다.
- 이 change 전의 앱 판(다리에 `detail` 없음)에서도 짧은 말은 보이고 한 줄만 비어 있다.
- 같은 웹 파일(SettingsSheet · TopBar · HomeDock · i18n)과 안드로이드 파일을 고치는 다른 열린 change 가 있어, 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 한다.

## 결과

- 단위: `server/test/awarenessStatus.test.js` 3/3(읽기 · 짧은 말 · 한 번 묻기), `androidAwareness` 5/5 함께.
- 화면(Playwright, 실제 Lite 화면 · 가짜 다리): `e2e/tests/feature/awareness-discoverable.spec.js` AD-F-01~03, 회귀 `android-awareness.spec.js`.
- 에뮬레이터(실제 앱): AD-E-01 — `openspec/specs/android-app/e2e/README.md`.
