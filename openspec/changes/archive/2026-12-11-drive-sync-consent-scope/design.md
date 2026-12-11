# ADR: Google 이 함께 받지 않는 drive.file 과 YouTube 읽기를 한 동의에 묻지 않는다 — 「Drive 에 올리기 허용」은 따로 된 연결로 받는다

- 상태: 제안 · 2026-12-11 (구현 · 시험 끝 — 검수 요청)
- 결정 기록: 위임 판단(proposal 「확인할 것 · 위임 판단」, PO proposal 승인 2026-12-11) — 결정마다 아래
- 스펙: `openspec/specs/google-connect` 「Google 이 함께 받지 않는 권한은 한 동의 화면에 묻지 않는다」(새 요구) · 「에이전트는 사용자 자신의 Google Drive에 파일을 올리고 폴더를 만든다」(바뀜), `openspec/specs/project-drive-sync` 「프로젝트 주인이 산출물 상자에서 구글 드라이브 동기화를 켠다」(바뀜)
- 설계 노트: 이 문서 · 탐침 기록 `research/google-scope-probe.md`
- PR: (구현 뒤)
- 작업 보드: change `lite/drive-sync-consent-scope` (재작업 — 앞 change `lite/artifacts-drive-sync`)

## Context

- 2026-12-11 사용자 휴대폰 녹화: 프로젝트 산출물 「구글 드라이브와 동기화」 → 「동기화 켜기」 → 409 `drive_upload_scope` → 「Drive 에 올리기 허용」 확인 → Google 「액세스 차단됨: 승인 오류 — This request contains scopes that cannot be requested together: [drive.file, youtube.readonly] · 400 invalid_request」. 동기화를 켤 수 없다.
- 동의 주소는 서버가 만든다(검토 대상 `server/lib/mail.js`). 기본 연결 범위(`GOOGLE_SCOPES`)에 2026-11-30 부터 `drive.file` 이 들어갔고, 그 전부터 `youtube.readonly` 가 있었다. 「Drive 에 올리기 허용」은 기본 범위 전체에 `drive.file` 을 한 번 더 붙이고 `include_granted_scopes=true` 로 묻는다. 시트 쓰기 허용도 같은 방식이다.
- 같은 날 실제 동의 화면에서 조합을 바꿔 확인했다(`research/google-scope-probe.md`, 운영 회사 클라이언트 · 등록된 리디렉션 주소 그대로, 동의 단추는 누르지 않음).
  - `drive.file` + `youtube.readonly` 가 한 요청에 있으면 차단된다. 중복은 원인이 아니다.
  - `include_granted_scopes=true` 면 요청에 `drive.file` 만 있어도 차단된다. 그 계정이 앞서 허용한 `youtube.readonly` 를 Google 이 합친다.
  - `openid email drive.file` 만(include_granted_scopes 없이), 기본 범위에서 `drive.file` 만 뺀 것, 시트 쓰기와 YouTube 는 모두 동의 화면이 열린다.
  - 같은 클라이언트에서 조합만 바꾸면 열리므로 **회사 OAuth 클라이언트 · 동의 화면 설정 문제가 아니다.** 운영 설정 변경은 필요 없다.
- 결과적으로 11-30 부터 **새로 연결하는 모든 사람의 기본 연결도 같은 이유로 막힌다**(기본 범위에 두 범위가 함께 있음). 녹화는 그 가운데 드라이브 동기화에서 드러난 것이다.
- Google 공식 문서에는 이 제한이 없다. 2026-09 말부터 여러 오픈소스가 같은 400 을 보고했고 해법도 같다(따로 동의 · `include_granted_scopes` 끄기 — 탐침 기록 끝).
- 연결은 사람마다 보관함 항목 하나(`oauth` · 사이트 `google`)에 토큰 하나로 있다. 메일 · 일정 · 시트 · Drive 읽기 · YouTube 대체 경로 · Drive 쓰기가 모두 이 토큰을 쓴다.

## Goals / Non-Goals

**Goals:**
- 「Drive 에 올리기 허용」과 새 Google 연결이 Google 승인 오류 없이 동의 화면에 닿는다. 녹화의 흐름(옛 연결 → 동기화 켜기)이 끝까지 간다.
- 메일 · 일정 · Drive 읽기 · YouTube 읽기 · 시트 쓰기 같은 기존 연결 기능은 줄지 않는다(proposal).
- 같은 조합을 다시 넣으면 회귀 시험이 잡는다.

**Non-Goals:**
- 동기화의 다른 동작(올리기 · 아카이브 · 유예 뒤 지우기) — proposal 범위 밖.
- 운영 OAuth 클라이언트 · Google Cloud 콘솔 변경(필요 없음 — 위 Context).
- 이미 저장된 연결을 옮기는 일. 보관함의 기존 항목은 그대로 둔다.

## 재사용

- 동의 시작 · 콜백 · 상태 쿠키 · 돌아올 화면 · 정해진 오류 코드: 기존 Google 연결 경로 그대로(`POST /api/auth/google/connect` · `/api/auth/google/callback`, 검토 대상 `server/routes/googleConnect.js` · `server/lib/googleConnect.js` · `server/lib/googleAccount.js`). 새 오류 코드는 없다.
- 동의 결과 판정 · 저장 · 계정 비교: 기존 `consentResult` · `saveGoogleConsent` · `otherAccount`(검토 대상 `server/lib/sheetPanels/gsheet.js`)에 「Drive 올리기 연결」 갈래만 더한다.
- 토큰 갱신: 기존 `googleAccessToken` 의 갱신(그 토큰을 낸 클라이언트로) 그대로, 보관함 사이트만 받게 넓힌다.
- 화면: 「Drive 에 올리기 허용」 단추 · 확인 창(`connectWithCare({scopes:['drive_upload']})`)은 그대로. 동기화 띠 · 채팅 칩 · 설정 카드 모두 바뀌지 않는다.
- 보관함 봉투 암호화 · 감사 기록: 새 항목도 같은 `putItem` 으로.
- 가짜 Google(`server/test/fixtures/fake-google.mjs`): 동의 화면 · 토큰 · 드라이브를 그대로 쓰고, Google 의 이 거절 규칙만 더한다.

## Decisions

### 1. 기본 연결에서 `drive.file` 을 뺀다(11-30 전 범위로)

기본 연결은 Gmail 읽기 · 메일 초안 · 캘린더 · Drive 읽기 · YouTube 읽기를 묻는다. 탐침 E · F 로 이 조합이 열리는 것을 확인했다. 11-30 전까지 운영에서 쓰던 조합이다.

**선택하지 않은 안:** YouTube 읽기를 기본 연결에서 빼고 `drive.file` 을 남김 — 새 연결 한 번으로 올리기까지 되지만, YouTube 읽기가 새 연결에서 빠져 「기존 연결 기능은 줄지 않게」(proposal)에 어긋난다. 옛 연결의 YouTube 를 살리려면 Gmail · Drive 읽기까지 가진 옛 토큰을 YouTube 용으로 하나 더 보관해야 해 권한이 넓은 토큰이 늘어난다.
**선택하지 않은 안:** YouTube 읽기를 아예 없앰 — 기능 축소.

### 2. 「Drive 에 올리기 허용」은 `openid email drive.file` 만 묻는 따로 된 동의이고, 받은 연결은 보관함에 따로 둔다

- 요청은 탐침 G 와 같다. Drive 쓰기만 가진 토큰이라 권한이 가장 좁다.
- 받은 토큰은 그 사람의 보관함에 기본 연결과 다른 항목(`oauth` · 사이트 `google-drive-file` — 기본 사이트 이름 뒤에 붙인다)으로 둔다. 기본 연결은 건드리지 않으므로 메일함 · 일정 · YouTube · 시트 쓰기는 그대로다.
- 기본 연결과 같은 계정일 때만 받는다. 다른 계정이면 기존 코드 `consent_other_account` 로 돌려보내고 아무것도 저장하지 않는다.
- 기본 연결을 다른 계정으로 옮겨도 Drive 올리기 항목은 지우지 않고 **쓰지 않는다**(쓰기 토큰은 기본 연결과 같은 계정일 때만 꺼낸다 — 다른 계정의 드라이브에 쓰지 않는다). 처음 계정으로 돌아오면 다시 쓰여, 동기화의 「그 계정으로 다시 연결 → 다음 차례에 이어서」(DS-I-07)가 그대로다. 새 계정으로 허용하면 항목이 그 계정 것으로 바뀐다.
- Drive 올리기 토큰의 갱신을 Google 이 `invalid_grant`(거두어짐 · 만료 — OAuth 오류 코드)로 거절하면 항목을 지우고 `drive_upload_scope` 로 알린다. 기본 연결의 만료(`google_expired`)와 섞지 않아, 띠 · 채팅이 고칠 수 있는 단추(「Drive 에 올리기 허용」)를 보인다. 그 밖의 갱신 실패(네트워크 등)는 기본 연결과 같이 다음 차례에 다시 해 본다.
- 동의 시작은 기본 연결이 있을 때만(없으면 409 `google_not_connected`), 다른 추가 권한과 함께 묻지 않고(400), 이 브라우저 · 휴대폰 방식에서만(서버 브라우저 연결 카드는 기본 연결만 — 400).
- 기본 연결이 없으면 Drive 올리기 항목만으로는 연결로 보지 않는다(`connected` 거짓).
- `upload`(상태 · 권한 판정)는 「기본 연결에 `drive.file` 이 있음」 또는 「같은 계정의 Drive 올리기 항목에 `drive.file` 이 있음」이다. 이 판정과 실제 쓰기 토큰은 한 함수(`uploadVia`, 검토 대상 `server/lib/mail.js`)를 같이 써서 언제나 같은 답을 내고, 계정 비교는 기존 계정 비교(`server/lib/googleAccount.js`)를 다시 쓴다.
- 동의는 기본 연결처럼 오프라인 갱신(`access_type=offline` · `prompt=consent`)으로 묻는다 — 갱신 토큰이 없으면 한 시간 뒤 쓰기가 멈춘다.
- 저장은 기존 동의 저장 경로에서 「메일 권한을 빼면 거절」(`consent_dropped_mail`) 검사 **앞에서** 갈라진다. 이 동의는 Gmail 을 묻지 않고 기본 연결을 건드리지 않기 때문이다. 다시 허용하면 항목을 새 토큰으로 바꾼다(같은 계정의 앞 갱신 토큰은 새 것이 없을 때만 이어 쓴다 — 기본 연결과 같은 규칙).
- 항목은 설정 › 보관함에 「google-drive-file · 연결」로 따로 보이고 사람이 지울 수 있다(보관함 목록은 종류 · 사이트를 거르지 않는다). 지우면 `upload` 가 거짓이 되어 단추가 다시 보인다.

**선택하지 않은 안:** Drive 올리기 동의에 기본 범위를 다 넣고(YouTube 만 빼고) 기본 토큰을 바꿔 끼움 — 새 토큰에는 YouTube 가 없어 YouTube 읽기를 잃는다(탐침 D 는 열리지만 결과 토큰이 좁아진다). `include_granted_scopes` 로 살리려 하면 탐침 D2 처럼 차단된다.
**선택하지 않은 안:** 기본 토큰 하나에 다 모으기 위해 Google 에 매번 두 동의를 연달아 받기 — Google 은 동의마다 토큰을 따로 주므로 결국 두 토큰이다.

### 3. 어떤 동의에도 `include_granted_scopes` 를 쓰지 않고, 이미 있는 추가 권한은 직접 넣는다

탐침 D2 · H 처럼 이 값이 앞서 허용한 YouTube 를 합쳐 거절을 부른다. 대신 기본 연결을 다시 묻는 동의(다시 연결 · 시트 쓰기 허용)는, 동의 화면이 지금 연결된 계정을 먼저 제안할 때(= 같은 계정으로 다시 묻는 것) 그 연결에 있는 추가 권한(시트 쓰기)을 요청에 직접 넣어 잃지 않게 한다(탐침 N). 연결을 다른 계정으로 옮기는 동의(「로그인 계정으로 다시 연결」)에는 이전 계정의 추가 권한을 넣지 않는다 — 새 범위를 묻지 않는 전체 연결이라는 기존 계약(google-connect 「Google 연결은 로그인한 계정으로 한 번에 …」)을 지킨다. Drive 올리기는 따로 된 항목이라 같은 계정으로 다시 연결해도 남는다.

**선택하지 않은 안:** 시트 쓰기 동의만 `include_granted_scopes` 를 유지 — Drive 올리기를 허용한 사람은 그 계정에 `drive.file` 이 허용돼 있어, 시트 쓰기 동의에 합쳐지면 YouTube 와 함께 차단된다.

### 4. Drive 에 쓰는 곳은 「Drive 올리기 토큰」, 동기화의 읽기는 기본 연결의 Drive 읽기로

- 쓰기(에이전트의 `drive_upload` · `drive_create_folder`, 동기화의 폴더 만들기 · 올리기 · 내용 바꾸기 · 휴지통으로)는 「Drive 올리기 토큰」을 쓴다: 기본 연결에 `drive.file` 이 있으면(옛 결합 토큰 · 시험) 그것, 아니면 같은 계정의 Drive 올리기 항목. 둘 다 없으면 기존 코드 `drive_upload_scope` 로 멈춘다(화면은 이미 「Drive 에 올리기 허용」을 보여 준다).
- 동기화의 읽기(대조 · 아카이브 뒤 열기 · 되살리기)와 계정 확인은 지금처럼 기본 연결의 `drive.readonly` 로 한다. 사람이 드라이브 폴더에 손으로 넣은 파일까지 보는 지금 동작(앞 change 결정 11)을 지킨다. 기본 연결에 Drive 읽기가 없으면 Drive 올리기 토큰으로 Lite 가 만든 파일만 읽는다(앞 change 결정 11 과 같은 결과).
- 「지금 연결된 계정이 동기화를 시작한 계정과 다름」(`other_account`)은 기본 연결의 계정으로 먼저 판정한다. Drive 올리기 항목이 지워진 뒤에도 이 까닭이 그대로 보이게 하기 위해서다.

**선택하지 않은 안:** 동기화의 읽기까지 Drive 올리기 토큰으로 — 드라이브 폴더에 사람이 넣은 파일이 대조 · 되살리기에서 보이지 않게 되어 앞 change 의 동작이 바뀐다.

### 5. 회귀는 가짜 Google 이 같은 규칙으로 거절하게 해서 잡는다

가짜 Google 의 동의 화면이 요청 범위(+ `include_granted_scopes=true` 면 그 계정이 그 클라이언트에 앞서 허용한 범위)에 `drive.file` 과 YouTube 범위가 함께 있으면 Google 과 같은 문구의 400 화면을 보여 준다. 가짜 토큰은 받은 범위를 기억해, `drive.file` 없는 토큰의 Drive 쓰기는 Google 처럼 403(범위 부족)으로 거절한다. 실제 Google 확인은 공용 Chrome 탐침(계정 · 브라우저가 필요해 정기 시험에는 넣지 않음)으로 구현 뒤 한 번 더 하고 기록한다.

**선택하지 않은 안:** 범위 문자열만 단위 시험 — 앞 change 가 그렇게 해서 「동의가 열리는지」를 놓쳤다. 문자열 시험은 두되, 흐름 시험이 거절 규칙을 가진 가짜 Google 을 지나가게 한다.

### 6. 운영 설정은 바꾸지 않는다

원인이 Lite 의 동의 주소라 운영 OAuth 클라이언트 · 동의 화면 범위 등록 · k8s · SQL 변경이 없다. 새 보관함 항목은 기존 테이블의 행 하나다(스키마 변경 없음).

## 그림

### 구조

```mermaid
classDiagram
  class Mail["lib/mail.js"] {
    <<module>>
    GOOGLE_SCOPES : openid email profile gmail.readonly calendar.events gmail.compose drive.readonly youtube.readonly
    EXTRA_SCOPES : sheets · drive_upload
    OWN_GRANT : drive_upload → openid email drive.file
    +consentScopes(connectMail, extra, held) scopes
    +heldExtras(scope) names
    +googleAuthUrl(state, client, redirectUri, connectMail, extra, held) url
    +driveUploadSite() "google-drive-file"
    +googleAccessToken(userId) 기본 토큰
    +uploadVia(userId, main) 'main' | 'upload' | null — 상태와 쓰기 토큰이 같이 쓰는 한 규칙
    +driveFileToken(userId) Drive 쓰기 토큰
    +driveReadToken(userId) Drive 읽기 토큰
    -tokenOf(userId, site, lost) 갱신 · invalid_grant 면 항목 지움
  }
  class Consent["lib/sheetPanels/gsheet.js"] {
    <<module>>
    +grantOf(userId) connected·email·upload(uploadVia)…
    +heldFor(userId, hint) 같은 계정이면 시트 쓰기
    +consentResult(granted, extra)
    +saveGoogleConsent(userId, tok, me, extra) drive_upload 는 메일 검사 앞에서 갈라짐
  }
  class Route["routes/googleConnect.js"] {
    <<router>>
    POST /api/auth/google/connect : drive_upload 는 혼자 · here/phone · 기본 연결 있을 때
    GET /api/auth/google/callback
  }
  class Google["lib/google.js"] {
    <<module>>
    +driveCreateFolder · driveUpload · driveTrash (쓰기 → driveFileToken)
    +driveMeta · driveChildren · driveBytes (읽기)
  }
  class DriveSync["lib/driveSync.js"] {
    <<module>>
    deps.token = driveFileToken
    deps.readToken = driveReadToken
    -connection(r, write) G·token·read
    -writeToken(userId) 409 drive_upload_scope
  }
  class DriveWrite["lib/driveWrite.js"] {
    <<module>>
    drive_upload · drive_create_folder
    -refused(e) drive_upload_scope → 「Drive 에 올리기 허용」 칩
  }
  class FakeGoogle["test/fixtures/fake-google.mjs"] {
    <<test>>
    +refusedTogether(scopes) Google 의 거절 규칙
    grants · tokenScopes · revoke(rt)
  }
  class MainItem["pro_vault_items (oauth · google)"] {
    <<table row>>
    username · refresh_token · scope(drive.file 없음) · client_id · tenant
  }
  class UploadItem["pro_vault_items (oauth · google-drive-file)"] {
    <<table row>>
    username(=기본 연결 계정) · refresh_token · scope(openid email drive.file) · client_id · tenant
  }
  Route --> Mail : 동의 주소(held = 기본 연결의 추가 권한)
  Route --> Consent : 콜백 → 저장
  Consent --> MainItem : 기본 동의 저장
  Consent --> UploadItem : drive_upload 동의 저장(같은 계정만)
  Mail --> MainItem : googleAccessToken · driveReadToken
  Mail --> UploadItem : uploadVia · driveFileToken(기본에 drive.file 없을 때)
  Consent --> Mail : grantOf 의 upload = uploadVia
  Google --> Mail : 쓰기 기본값 driveFileToken
  DriveWrite --> Google
  DriveSync --> Google : 쓰기 token · 읽기 readToken
  FakeGoogle ..> Mail : 시험이 같은 규칙으로 잰다
```

### 흐름 — 옛 연결의 주인이 동기화를 켠다(녹화의 흐름)

```mermaid
sequenceDiagram
  participant P as 주인(휴대폰)
  participant W as Lite 화면(동기화 띠 · 시트)
  participant S as Lite 서버
  participant G as Google
  participant V as 보관함
  P->>W: 「동기화 켜기」
  W->>S: POST /api/threads/:id/drive-sync
  S->>V: 기본 연결 · Drive 올리기 항목 읽기(grantOf)
  S-->>W: 409 drive_upload_scope
  W->>P: 「Drive 에 올리기 허용」 → 확인 창(연결된 계정 안내)
  P->>W: 확인
  W->>S: POST /api/auth/google/connect {mode:'here', scopes:['drive_upload'], back}
  S-->>W: url (scope = openid email drive.file, include_granted_scopes 없음, login_hint = 연결된 계정)
  W->>G: 동의 화면으로 이동
  alt 같은 계정으로 허용
    G->>S: /api/auth/google/callback?code&state
    S->>G: 코드 교환 · userinfo
    S->>V: Drive 올리기 항목 저장(기본 연결은 그대로)
    S-->>W: 프로젝트 화면으로 (?google=connected)
    P->>W: 「동기화 켜기」
    W->>S: POST /api/threads/:id/drive-sync
    S->>V: driveFileToken · driveReadToken
    S->>G: 폴더 만들기 · 올리기(drive.file 토큰)
    S-->>W: 띠 「드라이브 · 방금 맞춤」
  else 다른 계정으로 허용
    S-->>W: ?google_error=consent_other_account (아무것도 저장 안 함)
  else 허용하지 않음 · drive.file 을 빼고 허용
    S-->>W: ?google_error=denied | consent_no_drive_upload
  else (고치기 전) drive.file 과 youtube.readonly 를 함께 · include_granted_scopes=true
    G-->>P: 「액세스 차단됨: 승인 오류」 400 invalid_request — Lite 로 돌아오지 않음
  end
```

### 흐름 — 기본 연결을 다시 묻는 동의

```mermaid
sequenceDiagram
  participant P as 사람
  participant S as Lite 서버
  participant G as Google
  participant V as 보관함
  P->>S: 「Google 연결」 · 「다시 연결」 · 「로그인 계정으로 다시 연결」 · 「시트 쓰기 허용」
  S->>V: 기본 연결의 추가 권한(시트 쓰기)이 있나
  S-->>P: url (기본 범위 + 요청한 추가 + 이미 있는 추가, drive.file · include_granted_scopes 없음)
  P->>G: 동의
  G->>S: 콜백
  S->>V: 기본 연결 저장
  opt 계정이 바뀜
    Note over S,V: Drive 올리기 항목은 두되 계정이 다르니 쓰지 않음(upload 거짓)
  end
```

### 배포

배포 변화 없음(새 서비스 · 작업자 · 환경 변수 없음, 운영 OAuth 설정 변경 없음).

## 여러 사용자 · 여러 대일 때

- 상태를 두는 곳: 두 연결 모두 그 사람의 보관함(DB, 봉투 암호화)이다. 어느 서버가 읽어도 같다. 동의를 기다리는 상태는 지금처럼 서버 메모리의 상태 · 쿠키(10~15분, 한 번만)다 — 이번에 바꾸지 않는다(gateway 뒤 Lite 는 한 파드, 늘릴 때는 기존 Google 연결 스펙의 한계와 같다).
- 회사 경계: 항목에 회사(tenant) · 클라이언트를 함께 두고, 갱신은 그 토큰을 낸 클라이언트로 한다(기본 연결과 같다).
- 상한: 사람마다 Google 갱신 토큰이 하나 더 생긴다. Google 의 한도(클라이언트 · 계정마다 100개)에 비해 작다. 무거운 자원은 쓰지 않는다.

## Risks / Trade-offs

- **새로 연결하는 사람은 올리기에 동의가 한 번 더 필요하다.** 11-30 의도(한 번에 올리기까지)보다 한 단계 늘지만, 지금은 그 한 번의 연결 자체가 막혀 있다. 단추는 필요한 곳(채팅 칩 · 동기화 시트 · 설정)에 이미 있다.
- **Google 이 다른 조합을 더 막을 수 있다.** 문서에 없는 규칙이다. 탐침 스크립트 방법을 기록에 남기고, 가짜 Google 규칙은 한 곳에 모아 고치기 쉽게 둔다.
- **토큰이 둘이다.** 사람이 Google 계정 설정에서 Lite 의 접근을 지우면 둘 다 끊긴다 — 기존 만료 안내(`google_expired`)와 같다. 보관함에서 기본 연결만 지우면 Drive 올리기 항목은 남지만 연결로 보지 않고 쓰지 않는다.
- 이미 저장된 옛 연결(YouTube 있고 drive.file 없음)은 손대지 않는다. 그 사람이 「Drive 에 올리기 허용」을 누를 때 따로 된 항목이 생긴다.
- **기본 연결에 `drive.file` 이 함께 든 「옛 결합 토큰」**은 실제로는 만들어질 수 없었다(11-30 부터 기본 범위에 둘이 함께 있었지만 Google 이 그 요청을 거절). 시험 데이터 · 다른 경로로 생긴 것이 있으면 그대로 쓰고, 그 사람이 기본 연결을 다시 하면 새 토큰에는 `drive.file` 이 없어 `upload` 가 거짓이 된다 — 「Drive 에 올리기 허용」 한 번으로 돌아온다.
- 보관함에서 기본 연결만 지우거나 다른 계정으로 옮기면 Drive 올리기 항목은 남지만 쓰지 않는다(연결로 보지 않음). 같은 계정으로 다시 연결하면 다시 쓴다. 쓰지 않는 갱신 토큰이 보관함에 남을 수 있지만, 그 사람의 보관함 항목으로 보이고 지울 수 있다. 연쇄 삭제를 걸지 않는 것은 보관함이 항목마다 독립이라는 기존 계약을 바꾸지 않고, 계정을 돌아올 때 다시 허용하지 않아도 되게 하기 위해서다.

## 결과

- **원인**: Google 은 `drive.file` 과 `youtube.readonly` 를 한 동의 요청에 받지 않는다(`include_granted_scopes=true` 로 앞서 허용한 YouTube 가 합쳐져도 같다). 11-30 부터 기본 연결과 「Drive 에 올리기 허용」이 둘을 함께 물었다. 중복 범위 · 회사 OAuth 클라이언트 설정은 원인이 아니다 — 운영 설정 변경 없음.
- **실제 Google 확인(고친 뒤)**: 고친 코드가 만든 주소 3개(기본 연결 · Drive 올리기 · 시트 쓰기)를 운영 클라이언트 · 같은 계정으로 열어 모두 승인 오류 없이 동의 화면 · 계정 선택이 나왔다(`research/google-scope-probe.md` 「고친 뒤」, 동의 단추는 누르지 않음).
- **시험**: 단위 116/116(`googleConsentScopes` 5 — 실제 탐침 사례 17개를 가짜 규칙이 그대로 맞힘, `server/test/google-scope-cases.json` — 와 이웃 단위) · 통합 52/52(`googleConnectSso` 10 — GS-I-10 새로, `driveSync` 7 — DS-I-26 새로, sheetPanels · mailFollow · mailCard) · Playwright F-DSC-01~02 · F-ADS-01~07 8/8. 화면 사진 `e2e/f-dsc-*.png`.
- **설계와 다르게 한 것**: 없음. 구현 중 더한 것 두 가지 — (1) 기존 SSO 통합 시험 GS-I-07 · 09 가 main 에서도 가짜 Google 의 Drive 환경(앞 change 가 더함)으로 실패하고 있어 그 파일의 Drive 를 자기 대역으로 돌렸다. (2) 드라이브 동기화 e2e 의 지어낸 사람이 다른 작업 트리의 보관함 키로 남아 있으면 실패해, 시작 때 그 사람의 보관함 행을 비우게 했다.
