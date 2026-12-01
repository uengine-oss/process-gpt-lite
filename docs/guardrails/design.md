# 브라우저 에이전트의 가드레일 — 설계 노트

스펙: `openspec/specs/guardrails`(새로), `openspec/specs/agent-browser`(「… 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 사람의 승인 카드를 거친다」를 고침). 시험 증거: `openspec/specs/guardrails/e2e/README.md`. 카탈로그 `e2e/README.md` 102절.

---

## 2026-12-02 — 가드레일 항목 · 설정 화면 · 채팅 · 증거

### 무엇을 왜

사용자가 휴대폰에서 「이 영상을 내 유튭 계정에 올려줘」라고 시켰는데, 에이전트가 시작한 브라우저 작업이 studio.youtube.com 의 「동영상 업로드」에서 다시 승인 카드를 띄웠다. 사용자: 「올릴때 또 물어본다.. 이것도 가드레일짓인가? 이러면 못쓴다.」 이어서: 「이유가 가드레일에 막히는 매카니즘인가? 조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」.

그 카드는 가드레일 때문이었다. 에이전트가 시작한 작업은 동작마다 판정을 받고(`lib/browser.js` effectGate), 판정이 흐리면 「무엇을 하는지 확실하지 않아」 카드를 띄운다. PR #187 이 둘째 질문(「사람의 말이 이 동작을 시키는가」)으로 이 경우를 줄였지만, 무엇을 묻고 무엇을 묻지 않을지는 여전히 코드가 정했다. 회사가 정할 수 있는 것은 갈래 세 개(결제 · 보내기 · 되돌릴 수 없는 일)의 「묻기」 · 「자동」 뿐이었고, 바꾼 기록도 없었다.

이번에 한 일:

1. 가드레일 항목 여덟 개를 정책 엔진의 정책으로 둔다. 항목마다 결정(허용 · 기록 · 묻기 · 차단)과 사이트 범위. 기본값은 오늘의 동작이다.
2. 설정 › 정책·가드레일 맨 위에 「브라우저 에이전트」 묶음 — 항목 · 지금 결정 · 사이트 · 바꾸기(관리자) · 변경 기록.
3. 관리자가 채팅으로 말하면 확인 카드 — 「바꾸기」를 눌러야 바뀐다.
4. 바꿀 때마다 증거 한 줄(`pro_guardrail_changes`) — 누가 · 언제 · 전 → 후 · 어디서 · 지시한 말 그대로 · 채팅 메시지.

### 구성과 흐름

```
설정 화면 (GuardrailGroup.vue) ── PUT /api/guardrails/:id ──┐
채팅: 관리자의 말 → 라우터 change_guardrail                   │
      → 확인 카드 (GuardrailCard.vue, content.guardrail)       │
      → 「바꾸기」 POST /api/guardrails/confirm ────────────────┤
                                                              ▼
                       lib/policy/guardrails.js setGuardrail — 정책 행 + 증거 행 (한 문장)
                                                              │
pro_policies (browser.approval 정책 여덟 개) ◀───────────────┘
      │  30초 기억 · 바꾸면 바로 다시 읽음 (lib/browserApprovals.js approvalPolicy — 사이트마다)
      ▼
lib/browser.js  effectGate (동작마다) · leaveGate (규칙의 사이트 밖) · 시작 전 askFirst
lib/agentBrowser.js  startTask (내 계정으로 하는 작업)
      │ 「기록」 → pro_policy_decisions 에 한 줄 (recordAudit)
```

- `server/lib/policy/guardrails.js` — 항목 목록(ITEMS: key · 정책 id · 기본값 · 바닥), 사이트 정리(cleanHost · cleanSites · onSites), 사이트 범위의 결정(decisionAt: 범위 안이면 설정, 밖이면 카탈로그 기본값), 바꾸기(setGuardrail), 증거(recordChange · changesOf · evidenceOn).
- `server/lib/policy/catalog.js` — 새 정책 다섯 개(`browser-asked-work` · `browser-ask-publish` · `browser-ask-unclear` · `browser-leave-rule-sites` · `browser-as-person`)와 고친 `browser-ask-send`(게시가 빠짐).
- `server/lib/policy/pdp.js` — 정책의 `sites`(decisionAt), 브라우저 항목은 제목 · 설명을 늘 카탈로그에서, 게시 항목을 처음 넣을 때 보내기 행을 따른다.
- `server/lib/browserApprovals.js` — 항목 여덟 개의 모드(auto · audit · ask · deny)를 사이트마다(approvalPolicy `{host}`), 예전 스위치(setApproval)도 증거를 남김, 기록 한 줄(recordAudit).
- `server/lib/browser.js` — 판정 보기에 「게시」를 따로(EFFECT_OPTIONS), 키마다의 모드(keyModes), effectDecision · effectClass 를 항목으로, 「확실하지 않은 동작」 항목, 「기록」 한 줄, leaveGate 의 항목, 작업 시작 전에 한 번 묻기(askFirst).
- `server/lib/agentBrowser.js` — 내 계정으로 하는 작업(asPersonMode, 작업의 사이트들 가운데 가장 엄격한 것): 묻기 → askFirst, 차단 → 읽기만 + 에이전트에게 까닭(GUIDE.guarded).
- `server/lib/guardrailChat.js` — 확인 카드(offer · settle · askAdmin)와 「가드레일을 바꾸는 말인가」 판정(guardrailAsked).
- `server/lib/agent.js` — 라우터 도구 `change_guardrail`, 지름길(연결된 서비스 · 방의 계획 · 규칙) 앞에서 관리자의 말만 판정.
- `server/routes/guardrails.js` — 주소 다섯 개. `server/routes/agentic.js` — 예전 켜기 · 끄기도 증거.
- `src/components/GuardrailGroup.vue` · `GuardrailCard.vue` · `PolicyCenter.vue` · `BrowserApprovalAdmin.vue`(안내 줄로) · `SettingsSheet.vue`(정책·가드레일 탭은 늘) · `ChatColumn.vue`(`?m=` 로 메시지 찾기) · `Message.vue`.
- `server/sql/075_guardrail_changes.sql` — 증거 테이블.

### 고른 것과 까닭

- **새 체계를 만들지 않고 정책 엔진에.** 이미 「정책·가드레일」 화면, 결정 넷, 결정 원장, 시험해 보기가 있다. 브라우저 갈래 세 개도 이미 거기 정책이었다. 항목은 같은 `browser.approval` 정책이고, 사실에 `host` 를 더했다. 「시험해 보기」가 문과 같은 답을 준다.
- **사이트 범위의 밖은 기본값.** 「유튜브에 올리는 건 묻지 말고」를 그대로 적을 수 있어야 한다: 「게시」를 studio.youtube.com 에서만 허용. 범위 밖을 무엇으로 할지는 고를 수 있게 하지 않았다(카탈로그 기본값). 한 항목에 사이트마다 다른 결정 여러 개는 아직 없다(열린 질문).
- **범위는 그 사이트와 그 아래 주소.** `youtube.com` 은 `studio.youtube.com` 을 포함한다. 채팅에서 모델이 「유튜브」를 `youtube.com` 으로 적어도 뜻대로 된다. 사람이 말한 사이트(`agent-browser`)는 정확한 이름만 세는데, 그것은 판정이 어디서 사람의 말을 믿을지의 문제이고, 이것은 관리자가 일부러 넓힌 범위다. 카드에 사이트를 그대로 보여 준다.
- **게시를 보내기에서 떼었다.** 「메시지 · 메일 보내기」와 「게시 · 공개 범위 바꾸기」를 따로 정하려면 판정이 둘을 가려야 한다. 판정 보기에 `publish` 를 더했다(모델이 읽는다). 게시 항목의 행이 없는 회사는 보내기 설정을 따르게 해서, 보내기를 「자동」으로 둔 회사가 갑자기 게시에서 카드를 받지 않게 했다.
- **「사람이 시킨 동작」 = 말한 사이트의 `own` · `asked`.** 사람이 말한 사이트에서 판정이 자기 작업 공간의 일(올리기 · 저장 · 입력) 또는 사람이 말한 동작으로 읽으면 이 항목을 따른다. 말하지 않은 사이트의 「만들기」는 예전처럼 그냥 하고, 말하지 않은 사이트에 입력하기는 예전처럼 묻는다(항목이 아니다). 묻기 · 차단이면 둘째 질문도 하지 않는다(「그렇다」가 나와도 묻게 해 두었으니).
- **「확실하지 않은 동작」은 판정이 온 것만.** 판정이 오지 않은 동작은 아무것도 모르는 것이라 늘 묻는다. 둘째 질문이 「아니다」라고 한 동작도 묻는다. 묻는 갈래로 기운 판정은 그 갈래의 항목을 따른다.
- **바닥.** 돈이 실제로 나가는 동작은 결제 항목과 상관없이 묻는다(예전부터). 결제 · 되돌릴 수 없는 일을 묻기 아래로 내리는 것은 예전 스위치가 이미 허용했기 때문에 막지 않고, 화면에서는 「알고 바꿉니다」 체크, 채팅에서는 「바꾸기」를 두 번, 서버는 `confirmFloor` 없이는 409.
- **내 계정으로 하는 작업.** 「묻기」는 작업이 아무 페이지도 열기 전에(시작 페이지를 미리 여는 것도 하지 않고) 작업 카드에서 한 번 묻는다. 「취소」면 아무것도 열지 않고 취소로 끝난다. 「차단」은 사람이 없는 실행처럼 로그인 없이 읽기만 한다. 사이트가 여럿이면 가장 엄격한 것을 따른다.
- **증거는 정책과 한 문장으로.** `with up as (insert … pro_policies …) insert into pro_guardrail_changes … select … from up` — 정책만 바뀌고 증거가 없거나, 증거만 있고 정책이 그대로인 일이 없다. 증거 테이블이 없으면 가드레일 항목을 바꾸지 않는다(「바꾼 사람 · 시각 · 지시한 말을 증거로 남길 수 있어야 바꿀 수 있어요」). 예전 스위치는 테이블이 없으면 예전처럼(운영을 SQL 보다 먼저 배포해도 그대로 돌게).
- **지시한 말은 관리자와 본인만.** 관리자의 채팅에서 나온 말이라, 회사 사람은 누가 · 언제 · 무엇을 바꿨는지와 「채팅에서 지시했어요」까지만 본다. 메시지 링크는 말한 사람에게만(다른 사람은 그 채팅을 열 수 없다).
- **채팅의 말은 모델이 읽는다.** 라우터(모델)가 도구와 그 인수(항목 · 결정 · 사이트)를 고른다. 그런데 라우터 앞에 지름길이 있다: 연결된 서비스 이름(유튜브 · 구글 …)이 든 메시지는 곧바로 에이전트로 간다 — 「유튜브에 올리는 건 묻지 말고」가 정확히 그 길로 갔다(F-GR-03 의 첫 실행). 그래서 관리자의 메시지가 그 지름길이나 프로젝트 방의 「계획」 · 「규칙」으로 가려 할 때만 판정에 「이 메시지가 회사의 브라우저 가드레일을 바꾸는가」를 묻고(0.7), 그렇다면 라우터로 보낸다. 모든 메시지에 묻지 않으려고 관리자 · 그 지름길로 좁혔다. 낱말 목록은 더하지 않았다.
- **관리자가 아니면 한 줄과 「관리자에게 부탁하기」.** 바꾸지 않고, 누르면 관리자에게 알림(그 말 그대로, 설정의 그 항목으로 가는 링크).
- **정책·가드레일 탭은 늘.** 운영은 데모 시나리오를 끈다(`PRO_SCENARIOS=off`). 그때 이 탭이 숨어 있었다. 브라우저 항목과 팀 맥락 정책은 시나리오와 상관없으니 탭을 늘 보이고, 시나리오의 정책만 빠진다. 승인함 탭은 그대로 시나리오에 딸린다.
- **테이블 이름.** 처음에는 `pro_policy_changes` 로 했다가 로컬 DB 에 다른 실험(process-gpt-lite-skills)의 같은 이름 테이블이 있어 `pro_guardrail_changes` 로 했다.

### 시험

- 단위(`server/test/guardrails.test.js`, 14개): 항목 · 기본값 · 바닥, 사이트 정리와 범위, 문(올리기 · 게시 · 사람이 시킨 동작 묻기/차단 · 확실하지 않은 동작 허용/차단/판정 없음/「아니다」 · 결제 바닥 · 규칙의 사이트 밖), 내 계정으로 하는 작업(startTask), 정책 엔진의 사이트 범위, 화면에서 바꾸기와 증거 · 바닥 409, 테이블이 없을 때 503, 채팅 카드 → 바꾸기 → 증거(말 · 방 · 메시지 · 카드) · 관리자 아님 · 부탁하기 · 지은 말, 「기록」 한 줄, 주소(403 · 지시한 말 가리기 · 예전 스위치의 증거).
- 기존 시험 고침: 보내기 카드 문구(게시가 빠짐), 판정 보기 목록, 회사 설정의 모양(여덟 항목), allow_audit → audit.
- 통합(`agentBrowser.integration.test.js` AB-I-31, 실제 Chromium · 가짜 모델): 내 계정으로 하는 작업이 묻기면 시작 전 카드 — 「취소」면 시작 페이지도 열지 않음, 「승인」이면 그대로.
- 화면(`e2e/tests/feature/guardrails.spec.js` F-GR-01~04, 자기 스택 · 가짜 모델): 1280 · 390 · 어두운 화면, 채팅 카드 → 바꾸기 → 변경 기록 → 메시지.

### 운영

- `server/sql/075_guardrail_changes.sql` 을 운영 DB 에 돌리기 전에는 가드레일 항목을 바꿀 수 없다(화면 · 채팅이 그렇게 말한다). 문은 기본값으로 동작한다(오늘과 같음).
- 배포 뒤 처음 정책·가드레일을 여는 회사에 새 정책 다섯 개가 들어간다(게시는 그 회사의 보내기 설정을 따라).
