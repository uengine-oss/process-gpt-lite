# ADR: 휴대폰 자판이 올라와 있어도 목록은 산출물 묶음 몫의 공간을 둔다

- 상태: 제안 · 2026-12-17
- 결정 기록: 없음 — 결함 수정(사용자 2026-12-17 채팅 「change 로 만들어 고칠 것」). PR #122 검토의 「자판이 올라와 있는 동안은 공간을 두지 않는다」를 이 change가 바꾼다
- 스펙: `openspec/specs/chat-artifacts` 「좁으면 입력창을 가리지 않는 더미」(MODIFIED)
- 설계 노트: 이 문서에 포함 · 앞선 결정 `openspec/changes/archive/2026-12-09-pile-lower-more-room/design.md`
- PR: 검수 전, 미등록
- 작업 보드: lite/mobile-outputs-button-overlap

## Context
2026-12-17 lite/local-agent-followup-progress 영상을 녹화하던 중 문제가 드러났다. 휴대폰 대화 화면에 떠 있는 「산출물」 단추(산출물 묶음, `ArtifactStack`)가 「내 PC」 실행 카드의 아래쪽을 가렸다.

pile-lower-more-room에서 묶음은 입력 상자 바로 위 오른쪽 구석에 두기로 했다(결정 1 · 5). 목록은 마지막 카드 아래에 묶음 몫의 공간(`pileRoom` = 묶음 아래 끝 + 크기 + 32px, 목록에서는 + 12px)을 둔다. 그래서 맨 아래 카드는 묶음 위에서 끝난다(지킬 것 2, 2026-11-28 사례). 예외가 하나 있었다. 화면 자판이 올라와 있는 동안에는 이 공간을 0으로 했다(PR #122 검토 — 채팅 영역이 짧고 글을 쓰는 중). 그동안 맨 아래 카드의 오른쪽 아래는 묶음 밑에 깔렸다.

재현(고치기 전 코드, 실제 Lite 화면, Playwright F-MOO-02 · 03, `MOO_BEFORE=1`):
- 휴대폰 390×844 채팅(산출물 2)과 프로젝트 방(산출물 3, 「산출물 · 원칙」)을 열었다. 맨 아래에는 실행 중인 「내 PC」 실행 카드가 있다.
- 입력창을 눌러 자판을 올리고(보이는 높이 844 → 520) 글을 썼다. 목록이 비우는 높이는 `--aside-room` 0px, 목록 아래 여백은 130px였다. 카드의 아래 끝은 390px, 묶음의 위 끝(파일 수 배지)은 354px였다. 카드의 아래쪽 36px(「이어서 말하려면 …」 줄의 오른쪽 끝과 카드 모서리)가 묶음 밑에 깔렸다(`moo-00-before-02-chat-keyboard-light.png` · `moo-00-before-03-room-keyboard.png`).
- 자판이 내려가 있을 때는 고치기 전에도 문제가 없었다(F-MOO-01 통과: 카드 662 · 묶음 680).

녹화의 장면(followup-progress 데모 · F-BFP-04 사진)에서는 목록이 맨 아래가 아닌 자리에 있었다. 이때 떠 있는 묶음 아래로 대화가 지나가는 것은 pile-lower의 결정 그대로다(「범위 밖에서 찾은 것」 참고).

## Goals / Non-Goals

**Goals:**
- 휴대폰 · 좁은 화면에서 목록을 맨 아래까지 내렸을 때, 자판이 올라와 있든 내려가 있든 맨 아래 카드(실행 카드 · 확인 카드 등)의 아래 끝과 단추가 묶음에 가려지지 않는다.
- pile-lower-more-room의 묶음 자리 결정(입력 상자 바로 위 10px, 오른쪽 구석, 진행 알약 · 받아쓰기 줄 · 알림 규칙)을 그대로 지킨다.

**Non-Goals:**
- 묶음을 입력 상자 옆으로 옮기거나 크기를 바꾸는 일(pile-lower 결정 5에서 고르지 않은 안).
- 목록을 맨 아래가 아닌 곳까지 올려 읽을 때, 떠 있는 묶음 아래로 대화가 지나가는 것. 떠 있는 단추가 늘 그렇다.
- 넓은 화면(입력창 옆 `beside`)과 오른쪽 목록 칸.

## Decisions

### 1. 자판이 올라와 있어도 목록은 묶음 몫의 공간을 그대로 둔다
`pileRoom`(검토 대상 `src/artifactScope.js`)에서 자판 예외를 뺐다. 묶음이 입력창 위(`above`)에 떠 있으면 자판과 상관없이 `묶음 아래 끝 + 크기 + 32px`를 돌려준다. `MainView`는 더 이상 `keyboardUp`을 넘기지 않는다. 묶음의 자리 자체는 바뀌지 않는다. 묶음은 자판이 올라와도 입력 상자 바로 위에 있고, 목록이 맨 아래에 붙어 있었다면 자판이 오르내려도 맨 아래에 머문다. 공간이 바뀌지 않으므로 맨 아래 대화가 자판 때문에 묶음 높이만큼 오르내리지도 않는다.

- 대가: 자판이 올라와 있는 동안 대화가 보이는 높이가 52px(목록 아래 여백 130 → 182px) 줄어든다. 측정(F-MOO-02, 보이는 높이 520)에서 목록 안쪽 높이는 294 → 242px가 된다. 실제 휴대폰에서는 자판이 보이는 영역만 줄이기도 한다(안드로이드 Chrome). 이때는 목록이 짧아지지 않으므로 이 대가도 없다.

**선택하지 않은 안:** 자판이 올라와 있는 동안 묶음을 숨긴다 — 목록 높이를 잃지 않는다. 하지만 자판 판정(`keyboardUp` — 보이는 높이가 18% 넘게 줄면 자판으로 본다)이 잘못 켜지면 묶음이 이유 없이 사라진다. 펼친 상자 · 끌기 · 메뉴 상태와 숨김이 엇갈리는 경우도 새로 생긴다. pile-lower가 지킨 「턴과 함께 오가는 줄이 묶음을 움직이지 않게」처럼 묶음이 한자리에 있는 쪽을 골랐다.

**선택하지 않은 안:** 자판이 올라와 있을 때만 묶음을 입력 상자 옆으로 옮긴다 — 글 칸이 56px 좁아진다(pile-lower 결정 5의 측정). 자판이 오르내릴 때마다 묶음과 입력창 모양이 바뀐다.

### 2. 시험은 실제 실행 카드 모양으로, 자판은 보이는 높이로 흉내 낸다
서버가 쓰는 `local_run` 카드 모양(`lib/localAgents/chat.js` `cardOf` — 실행 중 · 끝내기 기다림)을 DB에 넣었다. 실제 PC 앱이나 CLI는 쓰지 않는다. 화면 자판은 Playwright에 없으므로 F-PLR-06과 같이 보이는 높이를 줄인다(입력창에 초점이 있는 동안 높이가 줄면 `keyboardUp`). 판정은 카드의 아래 끝 ≤ 묶음 위 끝(배지 포함)이다. 카드의 오른쪽 아래 끝 · 「끝내기」의 가운데에서 `elementFromPoint`가 묶음이 아닌지도 함께 본다.

## 그림

### 구조

```mermaid
classDiagram
  class artifactScope_js["src/artifactScope.js (고침)"] {
    +pilePlace(gutter, footTop, boxTop, rowH, noticeH, small, width) mode·size·right·bottom·clear
    +pileRoom(place) number  ⟵ 자판 예외 없음
    PILE_EXTRA = 32
  }
  class MainView["MainView.vue (고침)"] {
    +pileAt(foot)
    +pileRoomAt(foot) = pileRoom(pileAt(foot))
  }
  class ChatColumn["ChatColumn.vue (그대로)"] {
    +measureFoot() foot
    asideRoom → --aside-room
    .msgs padding-bottom = max(130, foot+18, aside-room+12)
  }
  class viewport_js["src/viewport.js (그대로)"] {
    keyboardUp
  }
  class ArtifactStack["ArtifactStack.vue (그대로)"] {
    place
  }
  ChatColumn --> MainView : asideRoom(foot)
  MainView --> artifactScope_js : pilePlace · pileRoom
  MainView --> ArtifactStack : place
  viewport_js ..> MainView : (더는 pileRoom 에 쓰지 않음)
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람(휴대폰)
  participant V as viewport.js
  participant CC as ChatColumn
  participant M as MainView
  participant A as artifactScope
  P->>CC: 입력창을 누름 → 자판이 올라와 보이는 높이 844 → 520
  V-->>V: keyboardUp = true
  CC->>CC: measureFoot() (열 높이 바뀜 → 맨 아래 유지)
  CC->>M: asideRoom(foot)
  M->>A: pileRoom(pilePlace(foot))
  alt 고친 뒤
    A-->>M: 170 (자판과 상관없음)
    M-->>CC: --aside-room 170px → 목록 아래 여백 182px
    Note over CC: 맨 아래 실행 카드의 끝 338 < 묶음 위 끝 354 — 가리지 않음
  else 고치기 전
    A-->>M: 0 (keyboard)
    M-->>CC: --aside-room 0px → 목록 아래 여백 130px
    Note over CC: 카드의 끝 390 > 묶음 위 끝 354 — 아래쪽 36px 가 묶음 밑
  end
  P->>CC: 자판을 내림
  CC->>M: asideRoom(foot) — 고친 뒤에는 그대로 170
```

배포 변화 없음 — 화면 코드 한 줄의 규칙만 바뀐다. 서버 · SQL · 환경 변수는 그대로다.

## 여러 사용자 · 여러 대일 때
화면 안의 배치 규칙이라 상태 · 서버 · 상한과 무관하다. 사람마다, 기기마다 같은 규칙으로 계산한다.

## Risks / Trade-offs
- 자판이 올라와 있는 동안 대화가 52px 덜 보인다(결정 1의 대가). 보이는 영역만 줄이는 브라우저에서는 대가가 없다.
- 맨 아래가 아닌 곳까지 올려 읽을 때 묶음 아래로 카드가 지나가는 것은 그대로다. 녹화 장면은 이 경우였다. 맨 아래로 내리면 카드 전체가 묶음 위에 보인다.

## 범위 밖에서 찾은 것
- 녹화 장면(followup-progress 데모 · F-BFP-04 사진)에서는 목록이 맨 아래가 아닌 자리에 있었다. 그 change(#298)는 이 change를 만드는 사이에 main에 병합됐다. 그래서 이 가지에 main을 합친 뒤 실제 화면에서 다시 확인했다(F-MOO-04). 맨 아래에 붙어 있던 채팅에서 실행 카드에 추가 요청을 보내면 카드가 그 말풍선 아래로 옮겨진다. 이때도 목록은 맨 아래에 머물고, 카드의 아래 끝(662)은 묶음(680)보다 위에 있었다. 위로 올려 읽는 동안 묶음 아래로 카드가 지나가는 것은 떠 있는 단추의 원래 동작이므로 바꾸지 않았다.

## 결과
- 단위: chatArtifacts 20/20(MOO-U-01 추가, AS-U-05b · PLR-U-04의 자판 줄 수정).
- 화면(Playwright, 자기 스택): F-MOO-01~04 4/4 통과(04는 main 병합 뒤 추가 요청으로 카드가 옮겨지는 흐름). 고치기 전 코드에서는 F-MOO-02 · 03이 「카드 아래 끝 390 > 묶음 위 끝 354」로 실패했다.
- pile-lower 회귀 F-PLR-01~07 7/7(F-PLR-06은 새 규칙 — 공간 그대로 · 맨 아래 카드가 묶음 위), compact-composer 10/10(F-CC-05는 origin/main에서도 같은 실패라 제외).
