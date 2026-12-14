# ADR: 사람이 보여 준 브라우저 방법을 배워 다음엔 스스로 — 「이 PC에서 보기」 창의 손길 · 그 사람의 습관 · 다음 작업의 계획

- 상태: 채택(구현 뒤 역으로 씀) · 2026-12-14
- 결정 기록: D-1214-61 ~ D-1214-68(아래 결정 1~8 — 구현자 위임 판단, PO 요청은 채팅에서 곧바로 구현)
- PR: https://github.com/uengine-oss/process-gpt-lite/pull/291
- 요청: 프로덕트 오너, 채팅 · 화면 녹화 20:20(44초). 「내가 하는 방법을 보여주면, 이걸 기억하고 이후에 학습을 하는지 모르겠어요. 그런 루프가 없다면 그걸 만들어줘야 자동으로 학습을 하겠지.」
- 스펙: `openspec/specs/agent-browser`
  - ADDED 「프로젝트 밖에서 보여 준 브라우저 단계는 그 사람의 브라우저 습관으로 남는다」
  - ADDED 「「이 PC에서 보기」 창에서 사람이 손으로 누른 단계도 보여 준 단계로 남는다」
  - ADDED 「다음 브라우저 작업은 그 사이트의 습관을 「어떻게」의 자료로 읽는다」
  - MODIFIED 「사람이 한 번 보여 준 브라우저 단계는 프로젝트 원칙의 「브라우저 습관」으로 남는다」
  - MODIFIED 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」(습관과 겹침 줄이 그 사람의 습관까지)
  - `project-room`: MODIFIED 「프로젝트 계획 — 이 프로젝트의 모든 대화가 먼저 읽는다」(PP-U-22의 괄호 한 곳)
  - `run-journal`: MODIFIED 「브라우저 작업의 경과가 남는다」
- 고치는 change: `archive/2026-12-04-browser-habits`. 같은 요청을 넓힌 재작업이다. 결정 1~13은 그대로 두고, 결정 9(「습관은 의도 판정과 시트에서만 읽는다」)만 바꾼다.
- 함께 진행하는 change: lite/browser-stuck-handoff. 멈춤 카드 · 로그인 금고 감지 · 「계속하기」 · 멈추기 · 「다시해봐」는 그쪽이 맡는다. 이 change는 손길 기록 · 습관 판정 · 저장 · 적용만 맡는다. 같은 파일(`lib/browser.js` · `desktop/src/browser/host.js`)은 함수 단위로만 고쳤다.

## Context — 「기억하나?」에 대한 답

**이 change 전**에는 다음과 같았다.
- 배우는 것: 프로젝트 방에서 카드로 승인한 동작과, 서버 브라우저에서 카드의 「직접 제어」로 누른 단추뿐이었다.
- 배우지 않는 것:
  - 녹화의 상황인 「이 PC에서 보기」 창. 사람의 PC 브라우저가 누른 요소를 알려 주지 않았다.
  - 채팅 탭의 작업. 프로젝트가 아니면 모델을 부르지도 않았다.
- 배운 습관을 읽는 곳: 다음 작업의 의도 판정(`by_habit` — 카드를 덮을지)뿐이었다. 작업 모델은 습관을 몰랐다. 그래서 같은 데서 또 막혀 사람에게 다시 물었다.

**이 change 뒤**에는 다음과 같다.
- 손길 기록: 「이 PC에서 보기」 창과 「직접 제어」의 손길을 단계마다 화면 전후와 함께 작업 기록에 남긴다. 로그인 · 비밀 입력 · 입력한 글자는 빠진다.
- 배우기: 작업이 끝나면 같은 판정(앞단 모델 0.7)으로 습관을 고른다. 프로젝트 방이면 프로젝트 원칙에, 그 밖이면 그 사람의 사이트별 습관에 남긴다.
- 쓰기: 다음 같은 사이트 작업의 계획 · 작업 모델 · 의도 판정이 그 습관을 읽어, 묻지 않고 그 길로 간다.
- 그대로인 것: 결제 · 보내기 · 공유 · 게시 · 장보기는 습관이 있어도 카드를 띄운다.

## Goals / Non-Goals

Goals
- 사람이 손을 빌려준 단계(「직접 제어」 · 「이 PC에서 보기」 창)를 단계마다 남기고, 작업이 끝나면 습관인지 판정해 남긴다 — 프로젝트 방이 아니어도.
- 다음 같은 사이트 작업이 그 습관으로 「묻지 않고 그 길로」 간다(작업 모델이 길을 알고, 의도 판정이 카드를 덮는다).
- 사람이 보고 되돌릴 수 있다(칩 · 설정 › 습관).

Non-Goals
- 로그인 · 비밀값의 손길을 배우기(금고가 맡는다), 결제 · 보내기 · 공유 · 게시 · 장보기를 습관으로 건너뛰기(지금 규칙 그대로).
- 멈춘 작업 이어 받기 · 로그인 감지 · 「계속하기」(lite/browser-stuck-handoff).
- 화면 그림 스냅숏(결정 5), 운영 SQL · 새 테이블.

## 그림

구조(지금 코드에 있는 것만):

```mermaid
classDiagram
    class host_js["desktop host.js (PC 브라우저)"] {
      +input-event mouseDown → hand(tab, x, y)
      +selfPress / ownPress (±2px · 1.5초)
      +op pressedAt(x, y)
      caps.handSteps
    }
    class pageScripts["desktop pageScripts.js"] {
      PRESSED_AT_JS = DESCRIBE_JS(noEditable) + SIGN_IN_JS + pageTitle
    }
    class RemoteDriver["lib/browserRemote.js RemoteDriver"] {
      +onEvent(kind 'hand') → on.hand
      +pressedAt(x, y) (caps.handSteps 일 때만)
    }
    class browser["lib/browser.js"] {
      +noteShown(직접 제어) / noteHand(이 PC)
      +keepStep · closeStep (화면 전후)
      +habitsHere(project + own)
      +habitNote(task, hosts)
      task.shownSteps · ownHabits · projectHabits
    }
    class browserHabits["lib/browserHabits.js"] {
      +candidatesOf(task) (then · via)
      +learnHabits(task) scope project | own
    }
    class browserHabitsOwn["lib/browserHabitsOwn.js"] {
      +addHabit · habitsFor · habitList · list · takeBack
      compare-and-set ×6
    }
    class browserAllows["lib/browserAllows.js"] {
      +remember (cls irreversible 만 자름)
    }
    class projectNote["lib/projectNote.js"] {
      +habitsFor · addHabit (프로젝트 원칙)
    }
    class profile["pro_profile.browser_allows (jsonb)"] {
      cls irreversible · habit · habit_off
    }
    class journal["pro_run_journal"] {
      kind hand · habit
    }
    class ui["Message.vue 칩 · BrowserHabits.vue · RunJournal.vue"]
    host_js --> pageScripts : 같은 사본
    host_js ..> RemoteDriver : browser-event hand
    RemoteDriver --> browser : on.hand → noteHand
    browser --> journal : hand 행
    browser --> browserHabits : 작업 끝(done)
    browserHabits --> projectNote : 프로젝트 방
    browserHabits --> browserHabitsOwn : 그 밖의 방
    browserHabits --> journal : habit 행
    browserHabitsOwn --> profile
    browserAllows --> profile
    ui --> browserHabitsOwn : GET · DELETE /api/browser/habits
```

주 흐름과 다른 길:

```mermaid
sequenceDiagram
    autonumber
    participant P as 사람
    participant PC as 데스크톱 앱(PC 브라우저)
    participant S as Lite 서버(lib/browser.js)
    participant H as lib/browserHabits.js
    participant M as 앞단 모델(lib/judge.js)
    participant DB as pro_profile.browser_allows / 프로젝트 원칙
    participant J as 작업 기록(run journal)

    S->>P: 작업이 사람의 손을 기다림(need_user · stuck)
    P->>PC: 「이 PC에서 보기」 창에서 단추를 누름
    Note over PC: mouseDown(왼쪽)만 들음 — 키 입력은 듣지 않음<br/>에이전트 · 직접 제어의 누르기(±2px · 1.5초)는 뺌
    PC->>PC: PRESSED_AT_JS(서버와 같은 스크립트) — 이름 · 칸 · 비밀 칸 · 로그인 화면 · 제목
    alt 로그인 화면 · 칸 · 비밀 칸 · 이름 없음 · 쉬는 중 · 숨긴 창
        PC--xS: 보내지 않음
    else 그 밖
        PC->>S: browser-event kind:'hand' {el, at(가린 주소)}
        S->>S: noteHand — showingHand · signInHost · 칸 · 비밀로 다시 거름, via 'pc'
        S->>J: 앞 단계의 hand 행(요소 · 사이트 · 앞 경로 · 바뀐 경로)
    end
    P->>S: 답 · 제어 돌려주기 → closeStep(마지막 단계의 「뒤 화면」)
    S->>S: 작업 완료(done)
    S->>H: learnHabits(task)
    H->>DB: 방이 그 사람의 프로젝트인가? (모델 부르기 전)
    H->>M: 첫 판정으로 거른 뒤 「습관인가?」(경계 줄 사이 JSON · then 포함)
    M-->>H: habit 0.9 + 한 줄
    alt 프로젝트 방
        H->>DB: 프로젝트 원칙 habits에 넣기 + 칩 「프로젝트 원칙에 습관으로 남겼어요」
    else 그 밖의 방
        H->>DB: browser_allows에 cls 'habit' (compare-and-set) + 칩 「배웠어요: … · 되돌리기 · 보기」
    end
    H->>J: habit 행(어떻게 · 사이트 · 판정 · 저장 · 범위)
    Note over S: 다음 작업(같은 사이트)
    S->>DB: habitList(그 사람) · 프로젝트 habits
    S->>S: habitNote → 계획 · 작업 모델에 「How the person did steps on this site before」
    S->>M: 의도 판정 — by_habit(그 사람의 · 프로젝트의 습관)
    M-->>S: by_habit 0.9 → 카드 없이(covered_by: habit)
    Note over H,DB: 다른 길 — 칸 · 프로필 행 없음: habitsFor null → 모델을 부르지 않음<br/>쓰기 6번 실패(busy) → 넣지 않음 · 칩 없음 · habit 행에 까닭<br/>첫 판정이 장보기 · 결제 · 보내기 쪽이거나 오지 않음 → 후보에서 막힘(barred)
```

배포: **배포 변화 없음**(새 서비스 · 파드 · 환경 설정 · 운영 SQL 없음) — 데스크톱 앱 새 판만 필요하다(아래 「배포」).

## 결정

### 결정 1 (D-1214-61) — 그 사람의 습관은 `pro_profile.browser_allows`의 다른 갈래로 둔다(새 테이블 · SQL 없음)

- 무엇을: 「그 사람 × 회사 × 사이트」 단위의 브라우저 기억 칸이 이미 있다(sql/081, 운영 적용 끝). 지우기 승인 기억 `lib/browserAllows.js`이 쓰는 칸이다. 이 칸에 `cls: 'habit'`(그리고 되돌린 줄 `habit_off`) 항목을 둔다. 모듈은 `lib/browserHabitsOwn.js`이다.
- 서로 밀어내지 않게:
  - `browserAllows.js`는 원래 `cls 'irreversible'`만 읽는다.
  - 이번에 고친 것은 하나다. `remember`가 60줄을 넘겨 자를 때, 자기 갈래만 세고 다른 갈래는 그대로 둔다. 전에는 칸 전체를 잘라 습관이 밀려날 수 있었다.
- 까닭:
  - 운영 SQL · deploy.json이 필요 없다.
  - 사람별 · 회사별(`tenant`)로 나뉘어 있다.
  - 지우기 승인 기억과 같은 「사이트별 개인 브라우저 기억」이다.
- 고르지 않은 안:
  - (가) 새 테이블 `pro_browser_habits`: 줄마다 행이 생겨 동시성은 쉽다. 하지만 운영 SQL · 배포 순서 · RLS가 필요하다. 사람마다 60줄 상한이면 jsonb 한 칸으로 충분하다.
  - (나) 개인 지식 · 메모(`pro_profile` 메모나 지식 문서): 글로 섞여 사이트로 맞추기 어렵다. 다른 프롬프트가 읽는 글에 섞이면 결정 9의 위험이 되살아난다.
  - (다) 프로젝트 원칙에 억지로 넣기: 채팅 탭에는 프로젝트가 없다.

### 결정 2 (D-1214-62) — 여러 대 · 여러 작업: 한 문장 compare-and-set, 다시 읽기 최대 6번

- 무엇을: 쓰기마다 `update … where browser_allows is not distinct from <읽은 값>`을 한 문장으로 보낸다. 값이 달라졌으면 10~50ms 뒤 다시 읽는다.
- 까닭:
  - 한 사람의 작업 넷이 함께 끝나도 줄을 잃지 않는다(BHO-U-04).
  - 상태는 DB에만 있고 서버 메모리에 두지 않는다. 앱 서버가 여러 대여도 같다.
- 고르지 않은 안: 지우기 승인 기억처럼 「덧붙이기만 하는 한 문장」. 습관은 같은 줄 검사 · 되돌린 줄 검사 · 사이트마다 6줄 자르기를 함께 해야 한다. 그 일을 SQL 한 문장으로 하면 읽기 어렵다.

### 결정 3 (D-1214-63) — 프로젝트가 아닌 방은 그 사람의 습관으로(같은 판정 · 같은 거름)

- 무엇을: `learnHabits`는 먼저 방이 그 사람의 프로젝트인지 본다(모델을 부르기 전). 프로젝트가 아니면 그 사람의 습관과 되돌린 줄을 읽고, 질문 · 보기만 「그 사람의 습관」으로 바꿔(`OWN_QUESTION` · `OWN_OPTIONS`) 같은 판정을 한다.
- 거름(`habitBarred` · `habitOffer` · `signInHost` · 0.7)은 그대로다.
- 다른 사람이 공유한 프로젝트 방도 「그 사람의 프로젝트가 아닌 방」이다. 남의 프로젝트 원칙은 바꾸지 않고, 손길은 그 사람의 것으로 남는다.
- 범위:
  - 그 사람의 습관은 어느 방에서든 그 사이트의 작업이 읽는다.
  - 프로젝트 방에서는 프로젝트의 습관과 합친다(같은 줄은 한 번, 최대 12줄).
  - 의도 판정의 질문은 어느 쪽의 습관인지 말한다.

### 결정 4 (D-1214-64) — 「이 PC에서 보기」 창의 손길은 데스크톱이 「누른 요소」만 보낸다

- 무엇을:
  - Electron `webContents`의 `input-event`에서 왼쪽 `mouseDown`만 듣는다. 조건은 작업이 바쁘고(`busy`) 창이 보이며(`shown`) 그 탭이 앞에 있는 것이다.
  - 누른 자리의 요소를 PC가 가진 사본 스크립트로 읽는다. `PRESSED_AT_JS` = 서버와 같은 `DESCRIBE_JS`(편집기의 글 빼기 `noEditable`) + `SIGN_IN_JS` + 페이지 제목이다.
  - `browser-event kind:'hand'`로 보낸다.
  - 키 입력(`keyDown` · `char` · `before-input-event`)은 아예 듣지 않는다. desktop 시험이 코드에서 확인한다.
- 걸러 보내지 않는 것: 로그인 화면(페이지 구조) · 입력 칸 · 비밀 칸 · 이름 없는 요소.
- 에이전트 자신의 누르기 빼기: 서버가 보낸 누르기와 「직접 제어」의 누르기도 Electron에는 같은 `mouseDown`으로 들어온다. 그래서 `mouse()`가 보낸 `mousePressed` 자리를 1.5초 동안 적어 두고, ±2px 안의 누르기는 사람의 것이 아니라고 본다(`selfPress` · `ownPress`).
- 서버도 다시 거른다(`noteHand`): `showingHand`(로그인 · 사람 확인 · 금고 · 고르기 · 승인 기다림이 아님) · `signInHost` · 칸 · 비밀 칸 · 이름 없음. 데스크톱을 믿지 않는 두 겹이다.
- 「직접 제어」(PC로 도는 작업)는 서버가 누르기를 보내기 전에 PC에 그 자리의 요소를 묻는다(`pressedAt` op). 서버 브라우저의 `PageDriver.pressedAt`과 같은 일이다.
- 옛 데스크톱: `caps.handSteps`가 없으면 묻지 않는다. 아무것도 남지 않으며 예전과 같다.
- 고르지 않은 안:
  - (가) PC 창의 화면 그림을 보내기. 개인 정보(이름 · 주소 · 장바구니 · 카드 끝자리)가 그대로 담긴다. 서버의 「비밀 칸 칠하기」도 PC의 실제 창에는 보장하지 못한다.
  - (나) 주소 바뀜만 보내기. 무엇을 눌렀는지 모르면 습관 한 줄을 쓸 수 없다.
  - (다) DOM 이벤트를 페이지에 심기. 페이지 스크립트가 흉내 낼 수 있고, 사이트의 CSP에 막힌다. `input-event`는 브라우저 바깥(Electron 메인)에서 온다.

### 결정 5 (D-1214-65) — 「화면 전후」는 그림이 아니라 제목 · 경로로

- 무엇을: 단계마다 그때의 페이지(제목 · 주소의 경로 — 쿼리 빼고)를 둔다. 다음 단계가 오거나 기다림이 끝나면(`closeStep`) 그 페이지가 무엇이 되었는지 붙인다.
- 판정 질문: 경계 줄 사이 JSON에 `then`(바뀐 제목 · 바뀐 경로)으로 들어간다. 「⋮」 뒤에 메뉴가 열렸는지, 「삭제」 뒤에 목록으로 돌아갔는지를 모델이 읽는다.
- 작업 기록: `hand` 행에는 요소 이름 · 사이트 · 앞 경로 · 바뀐 경로만 남긴다. 제목 · 둘레 글 · 쿼리는 남기지 않는다. 작업 기록 스펙의 「페이지 본문을 남기지 않는다」와 같다.
- 까닭: 「스냅숏」을 그림으로 남기면, 작업 기록(주인만 읽음 · 정해진 기간 보관)에 사람의 PC 화면이 쌓인다. 판정에 필요한 것은 「무엇이 바뀌었나」이다.
- 남는 질문: PO가 그림 스냅숏을 원하면 따로 정한다(아래 「물을 것」).

### 결정 6 (D-1214-66) — 다음 작업은 습관을 「어떻게」의 자료로 읽는다(결정 9를 바꿈)

- 무엇을: `habitNote(task, hosts)`는 작업이 일하는 사이트(시작 주소 · 말이 가리킨 사이트)의 습관을 JSON 한 줄로 만든다. 이것을 작업의 계획(단계 나누기)과 작업 모델에 목표 뒤의 자료로 넣는다.
- 머리말:
  - 이전 작업에서 사람이 손으로 하거나 승인한 것이다.
  - 그 사이트에서 한 단계를 하는 방법의 힌트이며, 목표의 일부가 아니다.
  - 목표보다 더 하게 하지 않고, 사기 · 결제 · 보내기 · 공유 · 게시를 시키지 않는다.
- 넣지 않는 곳: 사람이 없는 작업 · 동의로 도는 작업 · 로그인 사이트 · 다른 사이트.
- 까닭: 의도 판정만 읽으면, 막힌 자리에서 작업 모델이 또 사람에게 묻는다(녹화의 문제). 「다음엔 스스로」가 되려면 작업 모델이 길을 알아야 한다.
- 결정 9의 위험(페이지 글이 쓴 습관이 다른 에이전트의 지시가 됨)을 막는 장치:
  - (1) 계획의 글(`noteText` — 에이전트 · 턴 계획 · 방 규칙 · 로컬 에이전트가 읽음)에는 여전히 넣지 않는다. PP-U-22 그대로다.
  - (2) 그 사이트의 브라우저 작업에만 넣는다.
  - (3) 습관 줄은 앞단 모델이 사람이 한 일에서만 쓴 것이다. 페이지 글은 경계 줄 안에 있다(결정 8 그대로).
  - (4) 모든 동작은 예전처럼 판정을 받는다. 보내기 · 공유 · 게시 · 장보기 · 결제는 습관이 덮지 못한다(`habitOffer`).

### 결정 7 (D-1214-67) — 칩과 설정 화면

- 칩: 프로젝트 방의 칩(「프로젝트 원칙에 습관으로 남겼어요」)과 나란히 「배웠어요: <사이트> — <습관>」 · 「되돌리기」 · 「보기」를 둔다. 스타일은 같은 칩(`.chip.planchg`)을 다시 쓴다.
- 「보기」: 설정 › 습관(`/settings/habits`)의 「브라우저 습관」 목록을 연다. 사이트별로 보이며, 줄마다 어떻게 · 지우기가 있다. 이미 있는 설정 시트의 「습관」 쪽(후속 습관 목록) 위에 붙였다.
- 되돌리기 · 지우기: 그 줄을 빼고 되돌린 줄로 남긴다. 다시 배우지 않는다.
- 공유 프로젝트 방(spec-check 1회차 A3-2): 칩에 누구의 습관인지(`who`)를 넣는다. 그 방의 다른 사람에게도 칩의 글은 보이지만(그 작업의 카드가 보이는 것과 같은 범위), 「되돌리기」 · 「보기」는 그 사람에게만 그린다.
- 서버: `DELETE /api/browser/habits/:id`는 그 사람의 것만 지운다(아니면 404). `chipId`가 오면 그 칩의 `habitLearned.id`가 지운 줄일 때만 칩에 「되돌림」을 표시한다. 권한은 화면이 아니라 서버가 확인한다.

### 결정 8 (D-1214-68) — 작업 기록에 판정마다 한 행

- `habit` 행: 어떻게 · 사이트 · 판정 · 확률 · 저장 여부 · 범위(project/own) · `via: pc`. 습관 줄과 페이지 글은 넣지 않는다.
- 쓰임: 「왜 배우지 않았나」(sign-in · barred · 0.7 미만 · already · undone)를 주인이 작업 카드의 「작업 기록」에서 본다. 화면 문구는 `RunJournal.vue`의 `LINES.hand` · `LINES.habit`이다.

## 다시 쓴 것(재사용)

| 쓰임 | 다시 쓴 모듈 |
|---|---|
| 후보 · 거름 · 판정 · 한 줄 | `lib/browserHabits.js` `candidatesOf` · `habitState` · `learnHabits` (browser-habits) |
| 첫 판정 · 막기 | `lib/browser.js` `readEffect` · `habitBarred` · `habitOffer` · `signInHost` · `showingHand` |
| 요소 읽기 | `lib/browserSteps.js` `DESCRIBE_JS` · `SIGN_IN_JS`, `lib/browserServer.js` `PRESS_AT` — 데스크톱은 같은 사본(같음은 `browserDriver` 시험이 확인) |
| 저장 칸 | `pro_profile.browser_allows`(sql/081) — `lib/browserAllows.js`와 같은 칸 |
| 판정 호출 | `lib/judge.js`(앞단 모델 · JSON 스키마 · 0.7) |
| 데스크톱 링크 | `lib/browserRemote.js` `RemoteDriver`(onEvent · quiet), `desktop/src/browser/protocol.js` OPS |
| 작업 기록 | `lib/runJournal.js` `note` · `RunJournal.vue` |
| 칩 · 설정 | `Message.vue`의 칩 줄(`.chip.planchg`) · `SettingsSheet.vue` 습관 쪽 |

Process GPT 본판에는 브라우저 작업의 사람 손길을 배우는 구현이 없다. 그래서 본판에서 계승할 것은 없다.

## 개인정보 · 보안

- PC 밖으로 나가지 않는 것: 키 입력 · 칸의 값 · 편집기의 글 · 비밀 칸 · 로그인 화면의 어떤 손길. 데스크톱 코드는 그것들을 듣거나 읽지도 않는다.
- 주소: 데스크톱이 가린 주소(로그인 토큰 · 서명 가림)만 온다. 작업 기록에는 경로만 남고 쿼리는 남지 않는다.
- 화면 그림은 남기지 않는다(결정 5).
- 판정에 보내는 페이지 글: 이번 호출만의 경계 줄 사이 JSON이며, 제어 문자 · 경계 흉내는 뺀다(browser-habits 그대로).
- 습관은 그 사람 · 그 회사의 것이다. 다른 사람은 읽거나 지울 수 없다(404). 다른 회사 항목은 읽지 않는다.
- 둘레 글 · 페이지 제목: 판정 호출(앞단 모델)에 한 번 쓰이고 작업 객체에만 있다가 작업과 함께 사라진다. 저장되는 것은 모델이 쓴 습관 한 줄(사람이 한 일에서만, 항목은 성질로 — 이름 · 주소 · 입력한 글 없음)과 작업 기록의 요소 이름 · 경로뿐이다.
- 공개 저장소: 시험 · 문서의 사이트 · 사람 이름은 모두 지어낸 것이다(notes.example · shop.example · 노트 사이트).

## 여러 사용자 · 여러 대

- 상태는 DB(`pro_profile` 한 행)에만 있다. 작업 중의 손길은 그 작업 객체에 있다. 작업은 원래 한 서버가 맡는다.
- 쓰기는 compare-and-set(결정 2)이다.
- 상한: 사이트마다 6 · 사람마다 60 · 되돌린 줄 100이다. 판정은 작업당 후보 4 · 기다림당 단계 `HABIT_KEEP`이다.
- 데스크톱 이벤트는 기존 링크(허브)로 온다. 새 포트 · 새 연결은 없다.

## 배포

- 운영 SQL · 설정: 없다(deploy.json 없음). sql/081은 이미 운영에 있다. 칸이 없는 서버는 아무것도 남기지 않는다.
- 데스크톱 앱: **새 판이 필요하다**(코드 표기 0.2.14 — `caps.handSteps` · `pressedAt` op · `input-event`). 옛 판은 예전처럼 PC 창의 손길을 남기지 않는다. 서버는 옛 판과 함께 돌아간다.
- 환경 변수: 새 것이 없다.

## 시험

| 무엇 | 시험 |
|---|---|
| 판정 · 그 사람의 습관 · 이 PC · 화면 전후 · 기록 | BH-U-01…12 |
| 저장(DB) | BHO-U-01…05 |
| 손길 · 화면 전후 · `by_habit` · `habitNote` | BI-U-43 · 44 · 45 |
| 실제 Electron 데스크톱 · 옛 데스크톱 | browserDriver 2개 |
| 데스크톱 링크부터 다음 작업까지 | browser-local 「이 PC에서 보기: …」 |
| 데스크톱 코드 | desktop browser.test 「손으로 누른 것을 읽는 스크립트…」 |
| 화면 | F-AB-20(PC · 휴대폰 390) |
| 회귀 | F-AB-13…19 · PP-U-22 · 23 · 지우기 승인 기억 묶음 |

## Risks / Trade-offs

- 습관이 작업 모델의 「어떻게」가 되므로, 잘못 배운 줄은 다음 작업을 잘못된 길로 이끈다 → 모든 동작은 판정을 그대로 받고, 칩 · 설정에서 한 번에 되돌린다. 되돌린 줄은 다시 배우지 않는다.
- 같은 칸을 지우기 승인 기억과 나눠 쓴다 → 갈래(`cls`)로 서로 읽지도 · 자르지도 · 지우지도 않는다(BHO-U-03). 사람마다 60줄 · 100줄 상한으로 칸이 커지지 않는다.
- 데스크톱이 사람의 누르기를 서버로 보낸다 → 누른 요소의 이름 · 성질 · 둘레 글만, 사람이 손을 빌려주는 동안에만. 키 입력은 듣지도 않는다. 서버가 같은 규칙으로 다시 거른다.
- 화면 그림 대신 제목 · 경로 → 판정이 그림만 보이는 변화(같은 제목 · 같은 경로에서 바뀐 목록)는 모른다. 그때는 「뒤 화면」 없이 누른 것만 읽는다.
- 공유 프로젝트 방의 칩은 그 방의 다른 사람에게도 글이 보인다(작업 카드와 같은 범위) → 되돌리기 · 보기는 그 사람에게만, 서버도 그 사람의 것만 지운다.
- 녹화의 상황(쇼핑몰 장바구니 · 구매)은 장보기 쪽이라 지금 규칙으로는 배우지 않는다(아래 물을 것 3).

## 결과

- 「기억하나?」: 이제 기억한다 — 「이 PC에서 보기」 창 · 「직접 제어」로 보여 준 길이 그 사람(또는 프로젝트)의 사이트별 습관이 되고, 다음 작업이 묻지 않고 그 길로 간다(F-AB-20).
- 운영 SQL 없음, 데스크톱 새 판 필요, 실제 모델로 효과 재기는 남음(tasks 5.5 · 5.6).

## 물을 것(범위 · 권한 · 비용)

1. 「화면 전후 스냅숏」을 그림으로도 남길까?
   - 지금: 제목 · 경로만 남긴다(결정 5). 그림은 사람의 PC 화면(개인 정보)을 작업 기록에 쌓는다. 남긴다면 비밀 칸 칠하기 · 보관 기간 · 누가 보는지를 정해야 한다.
2. PC 창의 손길(누른 요소 이름 · 둘레 글)을 서버로 보내는 것.
   - 지금: 사람이 손을 빌려주는 동안에만 보내고, 로그인 · 입력은 빠진다.
   - 끄는 설정(데스크톱 「손길 알리기 끄기」)이 필요하면 다음 판에 넣는다.
3. 녹화의 상황(쇼핑몰 장바구니 · 구매하기 · 옵션 고르기)을 배울까?
   - (가) 지금대로(기본): 첫 판정이 장보기 · 결제 쪽으로 기운 손길은 후보에서 빠진다 — PO 가 보여 준 바로 그 길은 배우지 않고 매번 묻는다. 가장 안전하다.
   - (나) 장보기 쪽 손길도 「어떻게」의 힌트(작업 모델이 읽는 자료)로만 배운다 — 카드는 지금처럼 매번 뜨고 습관이 덮지 않는다. 묻는 일은 줄지만 구매 흐름의 길을 모델에 알려 주는 위험을 받아들여야 한다.
   - (다) 장바구니 담기까지만 힌트로 배우고, 구매하기 · 결제 단계는 빼 둔다 — 두 안의 중간.
