# ADR: 드라이브 동기화는 누른 차례를 끝까지 지켜보고 결과를 알리며, Google 동의 왕복 뒤에는 누르던 동작을 이어서 한다

- 상태: 제안 · 2026-12-14 (구현 · 시험 끝 — 검수 요청)
- 결정 기록: 위임 판단(proposal 「확인할 것」 · 요청자 PO — proposal 승인 없이 곧바로 구현, 12-11 규칙) — 결정마다 아래
- 스펙: `openspec/specs/project-drive-sync` 「동기화를 누르면 그 차례가 끝날 때까지 지켜보고, 결과를 분명히 알린다」 · 「Google 동의 화면을 다녀오면 누르던 동작을 이어서 한다」(새 요구), 「프로젝트 주인이 산출물 상자에서 구글 드라이브 동기화를 켠다」 · 「일정에 따라 저절로 맞추고, 뒤처지면 띠에 보이며, 「지금 동기화」로 바로 맞춘다」(바뀜)
- 설계 노트: 이 문서 · 기능 원본 `openspec/changes/archive/2026-12-10-artifacts-drive-sync/design.md` · 동의 왕복 `openspec/changes/archive/2026-12-11-drive-sync-consent-scope/design.md`
- PR: uengine-oss/process-gpt-lite (검수 요청 때 — record.md)
- 작업 보드: change `lite/drive-sync-done-feedback`

## Context

- 2026-12-14 PO 휴대폰 사진(`request-screenshot.jpg`): 프로젝트 화면 위에 「Google을 연결했어요.」 알림, 산출물 상자의 띠는 켜기 전 「구글 드라이브와 동기화」 그대로. 요청 원문 「성공적으로 동기화가 되었다면 뭔가 표시가 되어야 하는데.. 안 되니 동기화 버튼을 계속 누르게 되는」.
- 재현(이 작업 트리 · 가짜 Google, 구현 전 코드 읽기와 F-DSC-01 의 옛 단계로 확인): 「동기화 켜기」 → 서버 409 `drive_upload_scope` → 확인 창 → `connectWithCare` 가 `location.href` 로 Google 동의 화면에 간다. 돌아오는 주소는 경로뿐이다(검토 대상 `server/lib/googleAccount.js` backPath — query 를 받지 않는 것은 보안상 정한 것). 그래서 돌아온 화면은 새로 읽힌 페이지이고, 무엇을 누르던 중이었는지 아무도 모른다. 휴대폰에서는 산출물 상자도 닫힌 채라 띠조차 보이지 않는다. 사람이 상자를 다시 열면 켜기 전 띠가 그대로다 — **추정 ①(켜기가 이어지지 않음)이 맞다.** 상태 읽기가 늦어서가 아니다(켜기 요청 자체가 한 번도 성공하지 않았다).
- 켜기 · 지금 동기화가 성공해도 결과는 띠의 작은 글(「드라이브 · 방금 맞춤」 — 일꾼이 집어 가 끝나야 바뀜)과 시트 안 한 줄(「동기화를 켰어요. … 올리는 중이에요」 — 누른 순간의 말)뿐이었다. 차례가 끝났을 때 알려 주는 것은 없었다. 서버도 차례가 무엇을 했는지(몇 개를 올렸는지) 남기지 않았다(로그 한 줄뿐) — **추정 ②도 맞다.**
- 바뀐 것이 없을 때 누른 「지금 동기화」는 차례가 「같음」으로 끝나며 `synced_at` 을 바꾸지 않아, 띠가 「3시간 전 맞춤」처럼 누르기 전과 같았다 — 누른 결과가 안 보이는 또 하나의 경우.
- Lite 의 다른 완료 알림: 입력창 위 한 줄(`app.notice`, tone `ok` — 프로젝트 이름 바꾸기 · 대화 옮기기 · 파일 보내기, 9초 뒤 저절로 사라짐). 「모두 내려받기」는 상자 머리 아래 한 줄이다.

## Goals / Non-Goals

**Goals:**
- 동의 왕복 뒤 누르던 동작이 저절로 이어지거나, 못 이으면 다음 할 일(단추)이 같은 자리에 보인다.
- 누른 차례가 끝나면 성공 · 멈춤이 분명히 보인다(몇 개를 올렸는지, 드라이브 폴더로 가는 길). 맞추는 중에는 진행이 보이고 다시 누를 수 없다.
- 휴대폰 390 · PC 1280 모두.

**Non-Goals:**
- 동기화 방식(폴더 구조 · 아카이브 · 충돌 처리), Google 권한 범위 · 동의 화면 설계(drive-sync-consent-scope) — proposal 범위 밖.
- 일정에 따른 저절로 맞추기(누가 누르지 않은 차례)를 알림으로 알리기 — 누른 사람이 없으므로 띠만 바뀐다.
- 새 테이블 · SQL 이주 · 운영 설정(없음 — 아래 결정 3).

## 재사용

- 동의 왕복: 기존 `connectWithCare`(확인 창) · `connectAsLogin`(이 브라우저, 같은 화면으로 돌아옴) · `GoogleBack.vue`(돌아온 화면의 알림) 그대로. 돌아오는 주소 규칙(경로뿐)도 그대로.
- 완료 알림: 기존 입력창 위 알림(`app.notice`, tone `ok`)을 그대로 쓰고, 「어디서 보나」 링크 하나만 받게 넓혔다(다른 알림은 링크가 없으면 전과 같다).
- 멈춘 까닭 · 고칠 단추: 기존 서버 문구(`stopOf`)와 시트의 고치기 단추 그대로.
- 진행: 기존 상태의 `phase` · `progress`(임대를 쥔 일꾼이 박동마다 적는 x/y)와 띠 글 「맞추는 중 · x/y」 그대로. 시트에 막대만 더했다.
- 상자 열기: 「마일스톤 보기」가 상자를 여는 것과 같은 방식(상자 · 목록이 신호를 보고 연다).
- 시험: 가짜 Google(`server/test/fixtures/fake-google.mjs` — 동의 화면 · 드라이브)과 자기 스택(`e2e/lib/localStack.js`), F-DSC · F-ADS 의 도우미를 그대로 따랐다. 가짜 드라이브에는 올리기를 늦추는 손잡이(`slowMs`) 하나만 더했다.

## Decisions

### 1. 누르던 동작은 그 탭의 sessionStorage 에 적고, 돌아온 화면의 띠가 한 번 꺼내 다시 요청한다

동의 화면으로 떠나기 직전 {프로젝트 · 동작(켜기 · 지금 동기화 · 새 폴더로 다시 시작) · 켤 때 고른 아카이브 허락 · 떠나게 한 까닭 코드 · 시각}을 이 탭의 sessionStorage 에 적는다. 돌아온 화면의 `GoogleBack.vue` 가 「돌아왔다」(연결됨 또는 오류 코드)를 덧적으면, 그 프로젝트의 산출물 상자(휴대폰 · 좁은 화면 — 더미의 상자를 연다, 넓은 화면 — 접힌 목록을 편다)가 열리고 띠가 한 번 꺼내(꺼내면 지움) 시트를 열고 같은 요청을 다시 보낸다. 15분이 지났거나, 다른 프로젝트이거나, 「돌아왔다」가 없으면 쓰지 않는다.

- 동의 화면의 답(`google=connected` · `google_error=<code>`) 없이 앱 화면이 다시 열리면(동의 화면에서 뒤로 가기 · 브라우저 캐시에서 되살아난 화면) 아직 「돌아왔다」가 없는 기억을 버린다. 뒤에 다른 일로 Google 을 연결해 「돌아왔다」가 적혀도 그만둔 동기화가 이어지지 않게 하려는 것이다(spec-check 2차 ⚠️, F-DSD-05). 주소의 query 는 이름만 보는 구조 값이다.
- sessionStorage 를 쓸 수 없으면(사생활 보호 모드 등) 기억하지 않고 이어 하지 않는다 — 돌아온 시트에는 전처럼 단추가 있다.

- 무엇을 할지는 여전히 서버가 정한다. 다시 보내는 요청은 사람이 단추를 다시 누른 것과 똑같다(권한 · 상태 검사 그대로). 이미 켜져 있으면 켜지 않는다.
- 돌아오는 순서(띠가 먼저 생기나, `GoogleBack` 이 먼저 적나)에 기대지 않도록 기억은 반응형 값이고, 띠는 「이 프로젝트에 꺼낼 것이 생겼다」를 지켜본다.

**선택하지 않은 안:** 돌아오는 주소에 `?drive=on` 같은 query 를 싣기 — 서버의 돌아오는 주소 규칙(경로만, 열린 리디렉트 · 주입 방지)을 넓혀야 해서 권한 설계를 건드린다(범위 밖). **선택하지 않은 안:** 서버에 「이어 할 동작」 행을 두기 — 사람 · 탭마다의 일시적인 화면 흐름을 DB 에 두면 정리할 것이 늘고, 다른 기기 · 다른 탭에서 엉뚱하게 이어질 수 있다. 같은 탭의 왕복은 sessionStorage 가 정확히 그 범위다. **선택하지 않은 안:** 돌아오면 시트만 열고 「이제 동기화 켜기를 누르세요」라고 쓰기 — 한 번 더 누르게 하는 것이 요청의 불편 그 자체다. 이어서 하고, 못 이을 때만 단추를 보인다(결정 2).

### 2. 이어 한 동작이 같은 까닭으로 다시 거절되면 저절로 다시 떠나지 않는다

동의 화면에서 거절했거나 Drive 권한 칸을 끄고 허용하면, 돌아와 이어 한 켜기가 다시 409 `drive_upload_scope` 다. 이때 다시 동의 화면으로 보내면 끝없는 왕복이 된다. 기억에 적은 「떠나게 한 까닭 코드」와 같으면 시트에 서버가 말한 까닭과 그 단추(「Drive 에 올리기 허용」 · 「Google 연결(로그인한 계정으로)」)를 보이고 멈춘다. 다른 까닭이면(기본 연결이 없어 연결하고 왔더니 이제 Drive 올리기 권한이 필요) 확인 창을 거쳐 한 번 더 간다 — Google 이 drive.file 과 YouTube 읽기를 한 동의에 받지 않아 두 번의 동의가 필요한 경우(drive-sync-consent-scope 결정 2)도 끝까지 이어진다.

같은 단추는 확인 창에서 「취소」했을 때도 보인다(전에는 까닭 문구만 있고 그 문구가 가리키는 「Drive 에 올리기 허용」 단추가 켜기 전 시트에는 없었다).

**선택하지 않은 안:** 왕복 횟수를 세어 두 번까지 — 같은 까닭의 거절은 사람이 다시 동의 화면에서 무언가를 바꾸기 전에는 바뀌지 않으므로 한 번이면 충분하고, 횟수는 까닭보다 덜 정확하다.

### 3. 차례가 끝났다는 판단은 서버 상태로만 하고, 서버는 그 차례가 한 일을 상태에 적는다

누른 요청의 응답은 이미 그 차례가 줄에 들어간 상태(`phase` 준비 중 · 차례)다. 화면은 그 프로젝트의 상태를 2초마다 읽어 `phase` 가 쉼(idle)으로 돌아오면 끝으로 본다. 멈춤이면 `stop`, 아니면 서버가 적은 `last` 로 말한다. 누른 답이 이미 쉼이면(줄에 넣은 차례가 없음 — 다른 탭에서 이미 켬) 지켜본 차례가 없으니 앞선 `last` 를 이 누름의 결과로 알리지 않는다(spec-check 3차 ⚠️, F-DSD-05).

- 서버: 한 차례가 끝날 때(보냄 · 상한에 걸려 이어짐 · 바뀐 것 없음) 동기화 행의 `progress` jsonb 에 `last = {at, sent, trashed, more, same?}` 를 덧붙인다. 상한에 걸린 차례(`more`)는 다음 차례가 더해서 사람이 누른 한 번을 한 결과로 말한다. 멈추면(setStop) 그 차례는 끝난 것이라 `last.more` 를 내린다 — 한참 뒤 다시 누른 차례가 멈춘 차례의 수를 더하지 않는다(spec-check 1차 ⚠️ 반영, DS-I-27). 상태(GET)는 `last` 와 드라이브에 있는 프로젝트 파일 수 `onDrive` 를 돌려주고, 시트의 「드라이브에 있는 파일 N개」가 그것을 보인다(이름 · 계정 · 토큰 없음).
- 이를 위해 임대 박동(`beat`)이 `progress` 를 통째로 바꾸던 것을 **덧씌우기**로 바꿨다. 박동은 `phase · done · total` 만 쓰므로 다른 열쇠(`last`, 멈춤 때 적는 `nowAccount`)가 다음 차례 시작에 지워지지 않는다. 풀 때(`release`)는 전처럼 `phase · done · total` 만 뺀다. `nowAccount` 는 성공한 차례가 지우는 것(clearStop)이 그대로라 남아도 멈춤 까닭이 `other_account` 일 때만 읽힌다.
- 띠 · 시트의 「N분 전 맞춤」은 `synced_at` 과 `checked_at` 가운데 늦은 쪽이다. 띠가 「맞춤」(ok)일 때는 앞선 파일이 없다는 뜻이라 `checked_at` 에 드라이브가 같음을 확인한 것이다 — 바뀐 것 없이 누른 「지금 동기화」도 끝나면 「방금 맞춤」.
- 새 열 · 새 테이블이 없다(jsonb 안의 열쇠) → SQL 이주 · 운영 SQL 없음.

**선택하지 않은 안:** 화면이 진행 x/y 를 기억해 끝났을 때의 y 로 「N개」를 말하기 — 박동이 5초마다라 짧은 차례(파일 몇 개)는 진행이 한 번도 보이지 않고, 상한에 걸려 여러 차례가 되면 틀린 수가 된다. **선택하지 않은 안:** `pro_drive_syncs` 에 `last_sent` 같은 열 추가 — 운영 SQL 이 필요하고, 화면에만 쓰는 값이다. **선택하지 않은 안:** 차례가 끝나면 서버가 알림(notifications)을 보내기 — 누른 사람이 화면에 있는 동안의 확인이 요청이고, 알림함에 쌓이면 일정에 따른 차례와 구분이 어렵다(Non-Goal).

### 4. 결과는 Lite 의 다른 완료 알림 자리(입력창 위 한 줄)와 시트 · 띠 세 곳에 같은 말로

- 입력창 위 알림: 「드라이브에 파일 N개를 올렸어요」(올린 것이 없고 휴지통만 — 「드라이브에서 파일 N개를 휴지통으로 옮겼어요」, 둘 다 없음 — 「드라이브와 이미 맞아요」) + 켠 사람에게만 「드라이브에서 열기」. 멈춤은 경고 색 「드라이브 동기화를 마치지 못했어요 — <까닭>」. 시트 · 상자를 닫아도 보인다.
- 시트: 같은 한 줄을 체크 표시와 함께(성공 색 테두리), 맞추는 중에는 「맞추는 중 · x/y」와 진행 막대.
- 띠: 맞춤 상태는 체크 표시(전에는 구름), 누른 차례가 끝난 뒤 1분 동안 성공 색으로 밝다. 맞추는 중에는 도는 아이콘, 스크린 리더에 글이 바뀔 때마다 읽힌다(`role=status`).
- 지켜보기는 띠 컴포넌트가 아니라 모듈(검토 대상 `src/driveSyncRun.js`)이 한다 — 휴대폰에서 상자를 닫으면 띠가 사라져도 끝을 놓치지 않는다. 지켜보는 동안 띠는 따로 읽지 않고 그 답을 받는다(같은 주소를 두 번 읽지 않음).

**선택하지 않은 안:** 띠 글 자체를 「드라이브에 파일 N개를 올렸어요」로 1분간 바꾸기 — 띠는 서버 상태를 한 줄로 말하는 자리(스펙 「띠는 서버가 계산한 상태를 보여 준다」)이고, 기존 시험 · 사람이 아는 「드라이브 · 방금 맞춤」을 흔든다. 결과 문장은 알림 · 시트에 두고 띠는 색 · 체크로 성공을 보인다. **선택하지 않은 안:** 새 전역 토스트 컴포넌트 — 이미 있는 완료 알림 자리와 겹치는 두 번째 자리가 된다.

### 5. 다시 누름 막기는 서버 상태 + 누른 차례 둘 다로

맞추는 중(`phase` 가 쉼이 아님)이거나 이 화면이 지켜보는 차례가 아직 끝나지 않았으면 시트의 「지금 동기화」 · 「새 폴더로 다시 시작」을 막고, 띠의 「지금 동기화」는 맞추는 중 상태라 보이지 않는다. 서버 쪽 「이미 기다리거나 맞추는 중이면 새 일을 더하지 않는다」(DS-I-05)는 그대로라, 다른 기기에서 눌러도 차례는 하나다. 동의 화면으로 떠나는 동안에는 단추의 「켜는 중…」을 풀지 않는다(떠나는 사이 두 번 눌러 두 번 왕복하지 않게).

## 그림

### 구조

```mermaid
classDiagram
  class DriveSyncBand["components/DriveSyncBand.vue"] {
    <<component>>
    +act(what, path, opts) bool
    +toGoogle(code, what)
    +pickUp()
    +connectFor()
    band · matchedAt · run · needs
  }
  class DriveSyncResume["src/driveSyncResume.js"] {
    <<module>>
    +remember(thread, act, opts)
    +cameBack(how)
    +waiting(thread) bool
    +take(thread) record
    resume : ref · sessionStorage
  }
  class DriveSyncRun["src/driveSyncRun.js"] {
    <<module>>
    +follow(threadId, act, view)
    +runOf(threadId)
    +resultText(view)
    runs : reactive
  }
  class GoogleBack["components/GoogleBack.vue"] {
    <<component>>
    돌아온 주소의 google · google_error → cameBack
  }
  class GoogleConnect["src/googleConnect.js"] {
    <<module>>
    +connectWithCare(scopes, always) bool
  }
  class Boxes["ArtifactStack.vue · ArtifactList.vue"] {
    <<component>>
    waiting(project) 이면 상자 열기 · 목록 펴기
  }
  class ChatColumn["components/ChatColumn.vue"] {
    <<component>>
    app.notice : text · tone · link
  }
  class DriveSyncLib["server/lib/driveSync.js"] {
    <<module>>
    +status() view : last · onDrive
    +turnOn() · requestNow() · restart()
    +syncOne() writes progress.last
    +lastOf(r, counts) last
    +beat() progress 덧씌우기
  }
  class Syncs["pro_drive_syncs"] {
    <<table>>
    progress jsonb : phase · done · total · last · nowAccount
    synced_at · checked_at · requested_at · lease_until
  }
  DriveSyncBand --> DriveSyncResume : remember · take
  DriveSyncBand --> DriveSyncRun : follow
  DriveSyncBand --> GoogleConnect : 확인 창 → 동의 화면
  GoogleBack --> DriveSyncResume : cameBack
  Boxes --> DriveSyncResume : waiting
  DriveSyncRun --> ChatColumn : app.notice
  DriveSyncRun --> DriveSyncLib : 상태 GET 2초마다
  DriveSyncBand --> DriveSyncLib : 켜기 · 지금 동기화 POST
  DriveSyncLib --> Syncs : progress.last · checked_at
```

### 흐름 — 연결 왕복 뒤 켜기가 이어지고, 끝나면 알린다

```mermaid
sequenceDiagram
  actor P as 주인(휴대폰)
  participant B as 띠 · 시트
  participant R as driveSyncResume (sessionStorage)
  participant G as Google 동의 화면
  participant GB as GoogleBack
  participant S as Lite 서버
  participant W as 동기화 일꾼
  P->>B: 「동기화 켜기」
  B->>S: POST /threads/:id/drive-sync
  S-->>B: 409 drive_upload_scope
  B->>R: remember(프로젝트, on, archive, drive_upload_scope)
  B->>P: 확인 창(Drive 에 올리기 허용?)
  alt 취소
    B->>R: forget
    B-->>P: 까닭 + 「Drive 에 올리기 허용」 단추
  else 확인
    B->>G: 동의 화면으로(이 탭)
    G->>GB: 같은 프로젝트 경로 ?google=connected (또는 google_error)
    GB->>R: cameBack(connected | error:<code>)
    Note over B: 상자가 열리고 띠가 take → 시트 열기
    B->>S: POST /threads/:id/drive-sync (같은 요청)
    alt 같은 까닭으로 다시 409 (거절하고 돌아옴)
      S-->>B: 409 drive_upload_scope
      B-->>P: 까닭 + 「Drive 에 올리기 허용」 — 저절로 다시 떠나지 않음
    else 켜짐
      S-->>B: 상태 phase=preparing
      B->>B: follow(차례)
      loop 2초마다, phase 가 쉼이 될 때까지
        B->>S: GET /threads/:id/drive-sync
        W->>S: 임대 · 박동(progress x/y) · 올리기
      end
      alt 멈춤(stop)
        B-->>P: 띠 · 시트에 까닭 + 고칠 단추, 입력창 위 「드라이브 동기화를 마치지 못했어요 — …」
      else 성공(last)
        B-->>P: 시트 · 입력창 위 「드라이브에 파일 N개를 올렸어요」 + 「드라이브에서 열기」, 띠 체크 「드라이브 · 방금 맞춤」
      end
    end
  end
```

### 흐름 — 일꾼이 차례의 결과를 적는다

```mermaid
sequenceDiagram
  participant W as 동기화 일꾼(임대를 쥔 서버)
  participant D as pro_drive_syncs
  participant DR as Google Drive
  W->>D: beat: progress = progress || {phase, done:0, total:0}
  alt 바뀐 것 없음
    W->>D: requested_at=null, checked_at=now, progress.last={sent:0, same:true}
  else 보낼 것이 있음
    W->>DR: 폴더 · 올리기 · 휴지통(차례 상한까지)
    W->>D: beat(5초마다): progress.done/total
    alt 상한에 걸림(more)
      W->>D: requested_at 유지, progress.last={sent, more:true}
      Note over W,D: 다음 차례가 last 에 더한다
    else 끝
      W->>D: synced_at · checked_at=now, requested_at=null, progress.last={sent(합), trashed}
    end
  end
  opt 연결 · 권한 문제
    W->>D: stop_code · stop_message, requested_at=null, last.more=false (수는 그대로)
  end
  W->>D: release: progress - phase - done - total
```

### 배포

배포 변화 없음 — 화면 모듈 둘과 서버 lib 의 jsonb 열쇠 하나다. 새 서비스 · 파드 · 환경 변수 · SQL 이주 없음.

## 여러 사용자 · 여러 대일 때

- 상태를 두는 곳: 차례의 결과(`last`)는 동기화 행의 jsonb 에 — 어느 앱 서버가 상태를 읽어도 같다. 누르던 동작의 기억은 사람의 브라우저 탭(sessionStorage)에만 있고 서버 · 파드에는 없다. 지켜보기(2초 읽기)도 그 브라우저가 한다.
- 소유 · 임대: 바뀌지 않음 — 한 프로젝트는 임대를 쥔 한 서버만 맞추고, 결과도 그 서버가 같은 행에 적는다. 박동이 덧씌우기라 임대를 넘겨받은 서버가 `last` 를 지우지 않는다(상한에 걸린 차례를 다른 서버가 이어도 합이 맞다 — DS-I-27 · DS-I-08).
- 상한과 줄: 바뀌지 않음(서버당 · 회사당 동시 차례, 「차례를 기다려요 · 앞에 N개」). 지켜보기는 누른 사람의 화면에서만, 그 프로젝트 하나를 2초마다, 15분까지 — 사람 수만큼 GET 이 늘지만 누른 사람만이고 차례가 끝나면 멈춘다. 상태 GET 은 전에도 맞추는 중엔 2.5초마다 읽었다(띠의 원래 읽기를 지켜보는 동안 쉬게 해 늘지 않음).
- 여러 사람이 같은 프로젝트에서 누르면: 서버는 차례 하나(DS-I-05). 각자의 화면이 그 차례를 지켜보고 같은 결과를 각자에게 말한다(링크는 켠 사람에게만).
- 파드 장애: 일꾼이 죽으면 임대가 풀리고 다른 서버가 이어 맞춘다 — 화면은 `phase` 가 쉼이 될 때까지 기다리므로 이어진 차례가 끝날 때 말한다. 15분 안에 끝나지 않으면 더 지켜보지 않는다(띠는 서버 상태 그대로).

## Risks / Trade-offs

- [같은 탭이 아닌 곳으로 돌아옴(휴대폰 방식 연결 → 설정 화면, 다른 탭)] → 이어 하지 않는다(기억에 「돌아왔다」가 없거나 다른 프로젝트). 15분 뒤 저절로 버린다. 그때는 전과 같이 띠를 다시 누르면 된다.
- [박동 덧씌우기로 `progress` 에 열쇠가 남음] → 남는 열쇠는 `last`(의도) · `nowAccount`(멈춤 까닭이 `other_account` 일 때만 읽음, 성공하면 지움). 「새 폴더로 다시 시작」은 전처럼 `progress` 를 비운다.
- [완료 알림이 9초 뒤 사라짐] → 시트에는 1분, 띠의 성공 색도 1분, 띠의 체크 · 「N분 전 맞춤」은 계속.
- [넓은 화면에서 더미 상자가 열려 있으면 입력창 위 알림 오른쪽 끝을 가릴 수 있음(F-DSD-02 사진)] → 링크는 보인다. 다른 완료 알림과 같은 자리라 따로 옮기지 않았다.
- [진행 x/y 는 박동(5초)마다라 작은 차례는 「맞추는 중」만 보임] → 막대는 x/y 가 없으면 기다림 표시로 움직인다.

## 결과

- 무엇이 달라졌나: 동의 왕복 뒤 켜기 · 지금 동기화 · 새 폴더로 다시 시작이 저절로 이어진다(거절하고 오면 까닭과 단추). 누른 차례가 끝나면 입력창 위 · 시트 · 띠에 성공(올린 수 · 드라이브에서 열기) 또는 멈춤(까닭 · 고칠 단추)이 보인다. 맞추는 중에는 x/y 와 막대, 다시 누를 수 없음.
- 시험: DS-U-08 · DS-I-27(서버, 멈춘 뒤 다시 누른 차례 포함), F-DSD-01~05(휴대폰 390 · PC 1280 · 밤 — 확인 창 취소 · 다른 프로젝트 · 15분 지난 기억 포함), F-DSC-01(왕복 뒤 이어짐으로 고침), F-ADS-02(함께하는 사람의 알림 · 링크 없음).
- 지켜볼 것: 운영에서 같은 사람이 짧은 사이에 「동기화 켜기」를 되풀이하는지(BFF 로그 `[drive-sync] on` 과 409 수), 동의 왕복 뒤 켜기까지 이어진 비율.
