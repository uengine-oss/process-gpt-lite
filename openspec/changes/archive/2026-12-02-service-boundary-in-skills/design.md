# ADR: 같은 서비스의 범위는 브라우저 스킬의 호스트로 정하고, 스킬이 없으면 모델이 실제 작업이 이루어지는 호스트를 답한다

- 상태: 채택 · 2026-12-02
- 결정 기록: D-1202-18
- 스펙: `openspec/specs/agent-browser` 「에이전트가 시작한 작업은 사람이 말한 사이트를 정해 둔다」 · 시나리오 「같은 서비스의 다른 호스트」 · 「같은 회사의 다른 서비스」
- 설계 노트: `docs/agent-browser/design.md` (2026-12-02 「같은 서비스의 범위」 절)
- PR: uengine-oss/process-gpt-lite#195
- 관련 ADR: `../2026-12-02-site-reading-signin/design.md`

## Context

에이전트가 시작한 브라우저 작업은 그 턴에 사람이 쓴 말이 가리키는 사이트에서만 사람의 계정으로 일한다. 사이트는 호스트 이름을 그대로 비교한다. 하위 호스트는 다른 사이트로 본다(`google.com`을 정해도 `mail.google.com`은 아니다). 그런데 서비스 하나가 여러 호스트를 쓰는 경우가 있다. YouTube는 시청 화면이 `youtube.com`이고 영상을 올리는 곳은 `studio.youtube.com`이다. 드라이브의 문서는 `docs.google.com`에서 열린다. 반대로 한 회사의 여러 서비스가 같은 상위 도메인을 쓰기도 한다(`mail.google.com` · `drive.google.com` · `gemini.google.com`).

사용자가 물었다(2026-12-02): 「여러 서비스이지만 다른 서비스로 보이는 것과 같은 서비스 내인 거는 어떻게 구분할까요? 일반적인 LLM 밑에서 알려진 사이트들에 대해서 할 거니? 아니면은 브라우저 스킬 안에 뭔가 그런 매핑 관계를 둘 거니?」 → 「그렇게 하고」(아래 결정 1 · 2).

실제 빠른 모델(frentis-ai-model)에 사례 12개를 읽게 했다(`server/test/site-reading-cases.json`). 모델은 바꾸기 전에도 「유튭에 올려줘」를 `youtube.com` · `studio.youtube.com`, 「드라이브에 넣어줘」를 `drive.google.com` · `docs.google.com`, 「지메일」을 `mail.google.com`으로 읽었다(11/11). 판단 대상 사례에서는 정확도 문제가 없었다.

## Goals / Non-Goals

**Goals:**
- 어느 호스트가 같은 서비스에 속하는지(= 내 계정을 어디까지 쓰는지)는 모델이 그때그때 짐작하게 하지 않고, 사람이 검토해 저장소에 둔 데이터로 정한다.
- 같은 회사의 다른 서비스가 하나의 상위 도메인으로 함께 열리지 않게 한다.
- 자주 쓰는 Google 서비스에는 사이트 이용 요령을 함께 둔다(올리기 순서, 막히는 화면).

**Non-Goals:**
- 사이트 이름이 없는 말(「이 영상 올려줘」)을 사이트를 가리키는 말로 볼지는 여기서 결정하지 않는다(사용자 결정 대기 — 지금 모델은 바꾸기 전과 같이 YouTube로 읽는다).
- 모든 사이트에 스킬을 만들지는 않는다.

## Decisions

### 1. 같은 서비스의 범위는 브라우저 스킬의 `hosts`가 정한다

스킬의 `metadata.hosts`가 한 서비스의 범위를 정한다. 사이트 읽기가 스킬을 고르면 그 호스트가 모두 사람이 말한 사이트가 된다. 이 동작은 원래 있었다(NotebookLM). 이번에 YouTube(`studio.youtube.com`, `youtube.com`) · Google 드라이브(`drive.google.com`, `docs.google.com`) · Gemini(`gemini.google.com`) 스킬을 추가했다. 스킬마다 로그인 호스트(`sign_in: accounts.google.com`)와 해당 사이트의 이용 요령을 적었다. 스킬끼리는 같은 호스트를 갖지 않는다(시험으로 확인한다). 검토 대상: `skills/youtube-studio` · `skills/google-drive` · `skills/gemini`, `server/test/browserSkillHosts.test.js`.

**선택하지 않은 안:**
- 등록 도메인으로 묶기(`*.google.com` = 한 서비스) — 드라이브라고 말했는데 Gmail까지 내 계정으로 열린다. naver.com · kakao.com · microsoft.com도 마찬가지다.
- 코드 안에 서비스별 호스트 목록 두기 — 의미를 코드의 목록으로 정하지 않는다는 원칙에 맞지 않고, 사이트 이용 요령과 따로 관리하게 된다.

### 2. 스킬이 없으면 사이트 읽기가 「그 일이 실제로 일어나는 호스트」를 답한다

사이트 읽기 질문에 한 줄을 추가했다. 그 사이트의 스킬이 있으면 스킬을 답하고, 없으면 실제 작업이 이루어지는 호스트를 답한다. 여러 서비스가 함께 쓰는 상위 도메인은 답하지 않는다. 이름 목록은 두지 않는다(모델의 일반 지식). 모델이 틀리면 내 계정으로 접근할 수 있는 범위를 넓히지 않고, 말하지 않은 사이트로 보아 카드로 묻는다. 검토 대상: `server/lib/agentBrowser.js` 사이트 읽기.

**선택하지 않은 안:**
- LLM 지식에만 맡기기(스킬 없이) — 지금은 올바르게 읽지만(측정), 모델이 바뀌면 경계가 알림 없이 바뀐다. 보안 경계를 검토할 수 없다.

### 3. 독립 검토에서 발견한 문제(같은 날 반영)

- **규칙이 있는 방의 링크와 해당 서비스(높음).** 규칙이 이번 메시지에 적용될 때 링크의 호스트만 이번 말의 사이트에서 뺐다. 그래서 문서 링크가 드라이브 스킬로 읽히면 `drive.google.com`이 남았고, 링크를 읽는 작업이 그 사람의 작업이 되어 규칙의 사이트에 머물지도 않았다. 이제 링크가 속한 스킬의 호스트를 모두 뺀다. 규칙이 적용된 턴의 사이트는 「이번 말의 사이트 ∪ 규칙의 사이트」로 정한다. YouTube 스킬에는 `youtu.be`를 넣었다.
- **세 개로 줄이기(중간).** 여러 스킬의 호스트를 한꺼번에 셋으로 줄여 NotebookLM의 시작 주소가 빠지곤 했다. 이제 스킬의 호스트는 스킬마다 모두 유지한다.
- **다른 사람의 문서가 열리는 호스트(중간).** `docs.google.com`에는 누구나 공유한 문서와 설문이 열린다. 이를 스킬의 `shared_content`로 명시했다. 그곳이 사람이 말한 사이트여도 작업의 파일은 하나씩 카드를 거쳐 올린다. 설문 제출은 「보내기」이므로 예전처럼 카드를 띄운다.
- **YouTube 스킬의 본문(낮음).** 채널이 둘 이상이면 묻고, 아동용 여부는 사람이 말하지 않았으면 묻는다. 사람을 대신해 하는 법적 표시이기 때문이다.

### 4. 확인 검토에서 발견한 문제(같은 날 반영)

- **스킬에 없는 호스트의 링크(중간).** `m.youtube.com` · `music.youtube.com` · `forms.gle` 같은 링크는 스킬의 호스트와 정확히 같지 않아 결정 3의 장치를 빠져나갔다. 그래서 스킬 호스트의 하위 호스트도 그 서비스로 본다. 또 규칙이 적용되고 링크가 있는 턴에서는 그 사람의 작업으로 실행되는 모든 작업이 그 턴의 사이트에 머물도록 했다(`forms.gle`을 열 때는 카드를 띄움).
- **설문 제목으로 카드를 건너뛰기(중간).** 올리기 판정은 페이지 이름을 「올릴 곳」으로 해석한다. 그래서 「Google 드라이브」라는 제목의 설문에 파일이 카드 없이 올라갈 수 있었다. `shared_content` 호스트에서는 판정하지 않고 항상 카드를 띄운다.
- **남아 있던 세 개 제한(낮음).** 규칙의 사이트 · 카드로 묻는 사이트 · 승인한 작업의 사이트에서도 스킬의 호스트 수를 제한하지 않는다.
- 안전한 쪽으로 실패하는 남은 경우: 규칙이 적용된 방에서 링크의 서비스와 같은 서비스를 말로도 가리키면, 그 서비스는 이번 말의 사이트로 인정되지 않는다(읽기만 하거나 카드로 묻는다).

## 그림

### 구조

```mermaid
classDiagram
  direction LR
  class SKILL["skills/이름/SKILL.md"] {
    <<data>>
    metadata.runs_in = browser
    metadata.hosts
    metadata.sign_in
    metadata.shared_content
    metadata.start_url
  }
  class browserSkills["lib/browserSkills.js"] {
    <<module>>
    +browserSkills() BrowserSkill[]
    +browserSkill(name) BrowserSkill
    +hostsOf(list, startUrl) hosts
  }
  class BrowserSkill {
    <<type>>
    name
    hosts
    signIn
    sharedContent
    startUrl
  }
  class agentBrowser["lib/agentBrowser.js"] {
    <<module>>
    +namedSites(said, skills) hosts
    +siteDecision(said, rule, sk) sites, confine, linkConfine
    +cleanSites(list, max) hosts
    +linkHostsOf(text) hosts
  }
  class browser["lib/browser.js"] {
    <<module>>
    +onNamedSite(host, sites) bool
    +uploadAllowed(s, task, file) bool
    +effectGate(s, task, action) answer
  }
  class hostTest["test/browserSkillHosts.test.js"] {
    <<test>>
    SH-U-01 스킬마다 한 서비스
    SH-U-02 스킬끼리 호스트가 겹치지 않음
    SH-U-05 shared_content 는 카드
  }
  SKILL ..> browserSkills : 읽음(60초 캐시)
  browserSkills --> BrowserSkill : 만든다
  agentBrowser --> browserSkills : 스킬 목록 · 호스트
  agentBrowser --> browser : task.sites · uploadSites · sharedHosts
  hostTest ..> SKILL : 실제 skills 폴더를 검사
```

브라우저 스킬과 그 범위 — 이번에 추가한 셋과 기존 NotebookLM(저장소의 `skills/*/SKILL.md`):

```mermaid
classDiagram
  direction LR
  class youtube_studio["youtube-studio"] {
    <<browser skill>>
    hosts studio.youtube.com, youtube.com, youtu.be
  }
  class google_drive["google-drive"] {
    <<browser skill>>
    hosts drive.google.com, docs.google.com
    shared_content docs.google.com
  }
  class gemini["gemini"] {
    <<browser skill>>
    hosts gemini.google.com
  }
  class notebooklm["notebooklm"] {
    <<browser skill>>
    hosts notebooklm.google.com, notebook.google.com
  }
  class signin["accounts.google.com"] {
    <<sign-in host>>
    일하는 사이트가 아니라 로그인할 때만
  }
  youtube_studio ..> signin : sign_in
  google_drive ..> signin : sign_in
  gemini ..> signin : sign_in
  notebooklm ..> signin : sign_in
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  participant P as 사람
  participant AB as Lite 서버 agentBrowser
  participant SK as browserSkills
  participant M as 빠른 모델 (LiteLLM)
  participant B as browser (작업)
  P->>AB: 「유튭에 올려줘」 (이번 말)
  AB->>SK: 스킬 목록(이름 · 호스트)
  AB->>M: 사이트 읽기 — 스킬이 있으면 스킬, 없으면 그 일이 실제로 일어나는 호스트
  alt 스킬을 골랐다
    M-->>AB: skills = youtube-studio
    Note over AB: 그 스킬의 hosts 를 모두<br/>사람이 말한 사이트로
  else 스킬이 없다
    M-->>AB: sites = 일이 일어나는 호스트(상위 이름은 답하지 않음)
  end
  opt 방 규칙이 이번 메시지에 적용되고 링크가 있다
    Note over AB: 링크의 호스트와 그 링크가 속한 스킬의 호스트<br/>(하위 이름 포함)를 이번 말의 사이트에서 뺀다<br/>linkConfine = 이번 턴의 사이트 + 로그인 호스트
  end
  AB->>B: task.sites, sharedHosts, uploadSites
  alt 다른 호스트(mail.google.com 등)
    B->>P: 말하지 않은 사이트 — 카드로 묻는다
  else shared_content 호스트(docs.google.com)
    B->>P: 파일은 하나씩 카드를 거쳐 올린다
  end
```

### 배포

배포 변화 없음. 스킬은 서버 이미지에 포함된 저장소 파일(`skills/`)이고, 사이트 읽기는 기존에 쓰던 빠른 모델 · 앞단 모델에 묻는다.

## 여러 사용자 · 여러 대일 때

- 스킬은 이미지에 포함된 저장소 파일이다. 서버가 몇 대든 같은 경계를 쓴다. 회사별로 다른 경계가 필요하면 회사의 스킬 폴더로 옮길 수 있다(지금은 서버 하나의 폴더).
- 사이트 읽기는 턴마다 한 번이다(빠른 모델, 두 번째는 앞단 모델). 스킬이 늘면 질문에 담기는 스킬 목록이 길어진다. 스킬이 수십 개를 넘으면 목록을 줄이는 방법(사람의 말과 관련이 높은 스킬만)을 다시 정한다.

## Risks / Trade-offs

- [스킬의 `hosts` 범위를 잘못 넓게 적는다] → 시험으로 상위 도메인(`google.com` · `naver.com`)과 스킬 사이의 중복을 막는다. 스킬 변경은 PR 검토를 거친다.
- [스킬이 없는 서비스의 별도 호스트를 모델이 모른다] → 그 호스트의 동작은 말하지 않은 사이트에서 하는 것으로 보아 카드로 묻는다. 자주 쓰면 스킬을 추가한다.

## 결과

- 실제 모델 사례(`site-reading-cases.json`): 바꾸기 전 11/11, 바꾼 뒤 33/33(3회) — 정확도는 같고, 경계는 검토한 데이터로 고정되었다. 결과 `openspec/specs/agent-browser/e2e/results/site-reading-live-1202-*.txt`.
- 시험: SH-U-01…04, F-AB-09(한 스킬의 두 호스트에서 카드 없이), 카탈로그 §107.
- 운영에서는 작업 기록의 `sites` 수와 작업 카드의 「이 작업이 할 수 있는 곳」으로 확인한다.
