# ADR: 고르기 대상에 글(AI 답 · 사람이 쓴 글)을 넣고, 고른 글과 파일은 대화 차례대로 「고른 맥락」 문서 하나로 넘긴다

- 상태: 채택 · 2026-12-12 (구현 · 시험 끝, 검수 요청)
- 결정 기록: 별도 기록 없음. 대시보드(PO)에서 온 요청이라 proposal 승인 없이 곧바로 구현했다(2026-12-11 사용자 결정 — 기본은 곧바로 구현, 스펙 · 설계는 구현 뒤 역으로). 아래 결정은 proposal 의 위임 판단 둘(내려받기는 파일만 · 메시지 길게 누르기는 지금 메뉴에 「여러 개 고르기」를 더함)과 구현자의 위임 판단이다.
- 스펙: `openspec/specs/file-multi-select`(추가 2 · 수정 8), `openspec/specs/chat-to-project` 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」(수정 — 글이 섞인 카드) · 「고른 것으로 만든 프로젝트의 이름은 그 방의 첫 말로 다시 짓는다」(추가 — PO 피드백), `openspec/specs/answer-share` 「답의 행동은 답의 메시지 메뉴에 있고, 답 아래에는 단추가 없다」(수정 — 메뉴 항목 · 사람이 쓴 글의 메뉴), `openspec/specs/project-room` 「프로젝트 이름은 주인이 산출물 상자와 목록의 줄 메뉴에서 고친다」(추가 — PO 피드백), `openspec/specs/project-thread-delete` 「프로젝트와 대화의 줄에서 「삭제」를 고를 수 있다」(수정 — 메뉴에 「이름 바꾸기」)
- 고치는 change: `lite/file-multi-select`(2026-12-12 병합 #275) — 같은 요청의 재작업
- PR: uengine-oss/process-gpt-lite 가지 `feat/multi-select-messages`
- 작업 보드: change `lite/multi-select-messages`

## Context

2026-12-12 19:27 대시보드(PO): 「멀티셀렉트에는 파일이외에 생성된 글, 내가 쓴글 모두가 대상이 된다. 그걸 통으로 컨텍스트로 넘겨서 프로젝트를 만들거나 전달할 수 있는 것이다」. 같은 날 병합한 파일 여러 개 고르기(`file-multi-select`)는 파일 카드만 골랐다(그 설계의 Non-Goals 에 「메시지(답 · 글) 여러 개 고르기」가 있었다).

코드로 확인한 것(origin/main ea73a098):

- **고르기의 틀은 이미 있다**: 한 페이지의 고른 상태(`src/fileSelect.js` — 고르기 · 빼기 · Shift 범위 · 뒤로 가기), 순수 규칙(`src/fileSelectRules.js`), 띠와 묶음 메뉴(`FileSelectBar.vue`), 체크 표시(`PickMark.vue`), 서버의 사본 넣기 · 한도 · 차례(`server/lib/fileSend.js`), 확인 카드(`server/lib/chatProject.js` offer · make, `via: 'files'`).
- **답에는 메시지 메뉴가 있고, 사람의 글에는 없다**: 답(글 답 · 문서 답)은 길게 누르기 · 오른쪽 클릭 · 「⋯」로 `AnswerShareSheet.vue` 를 연다(스펙 `answer-share`). 사람이 쓴 말풍선에는 아무 손짓도 없어 휴대폰의 글 선택이 열린다.
- **프로젝트의 에이전트가 읽는 것**: 프로젝트 턴은 원칙(계획)과 그 방의 최근 결과물(파일 카드 목록 — `lib/roomOutputs.js`)을 받는다. 방에 새로 넣은 메시지는 에이전트 대화 기록(deepagents 가 대화마다 쥔 것)에 들어가지 않는다. 답의 「프로젝트로 시작」이 답을 「첫 문서」(Markdown 파일 카드)로 넣는 까닭이 이것이다.
- **팀원에게 글을 보내는 길**: 답 공유가 메신저에 `kind: 'answer'` 메시지(제목 · 글 · 12,000자)로 보내고, 받는 사람은 답 카드(`AnswerRefCard.vue`)로 본다. 파일 공유(`/team/share`)는 파일만 받는다(`myFiles` 가 파일이 아닌 id 를 404 로 막음).
- **글의 읽기 권한**: 파일은 「열기」 규칙(`fileCards.js` cardsFor). 글은 그 방을 읽는 규칙 — 방 주인, 또는 참여를 수락한 프로젝트 방(`projectMembers.js` projectFor) — 이고, 그 사람만 보는 비공개 글(`content.private`)이 있다.
- **Process GPT 본판**: 본판 화면(`services/frontend`)에는 채팅 메시지를 여러 개 고르는 기능이 없다(고르기 상태 · 고른 메시지 목록을 찾아봄). 다시 쓸 것은 Lite 안의 파일 고르기와 답 공유다.
- proposal 은 새 프로젝트의 첫 맥락을 「원칙 · 첫 메시지」라고 했다. 위의 까닭(에이전트는 방에 넣은 메시지를 기억하지 않음)으로 「첫 메시지」를 **첫 문서(「고른 맥락」)** 로 구현했다 — 방에서 처음 보이는 것이 그 문서이고, 원칙이 그것을 가리킨다(결정 4).

## Goals / Non-Goals

**Goals:**
- 휴대폰 · PC 에서 AI 답(글 · 문서)과 사람이 쓴 글을 파일과 섞어 고르기 — 들어가는 길 · 누르기 · 범위 · 키보드는 파일과 같게.
- 묶음 동작 셋(새 프로젝트로 · 프로젝트로 보내기 · 팀원에게 공유)이 고른 글과 파일을 **대화 차례대로 한 맥락**으로 넘기기(글은 쓴 그대로 · 누가 썼는지, 파일은 지금처럼 사본).
- 새 프로젝트면 그 맥락이 첫 맥락(원칙 · 첫 문서).
- 권한은 서버가 글마다 「그 방을 읽을 수 있나」로 다시 확인. 비공개 글은 남이 보는 곳으로 가지 않음.

**Non-Goals:**
- 다른 대화방(메신저)의 메시지 고르기, 여러 방에 걸친 고르기(proposal 범위 밖).
- 글 내려받기(위임 판단 — 결정 4).
- 고른 글을 프로젝트 지식(git)에 커밋하기(파일 사본과 같은 까닭 — `file-multi-select` 결정 5).
- 사람이 쓴 글의 메뉴에 「프로젝트로 시작」 · 「대화방에 보내기」(답 메뉴의 항목들). 한 글로 하려면 여러 개 고르기에서 하나만 골라 띠를 쓴다.

## Decisions

### 1. 글은 고르기의 같은 틀에 「고를 수 있는 것」으로 더한다

고른 상태 · 띠 · 묶음 메뉴 · 뒤로 가기 · 화면 열쇠는 그대로 두고, 「고를 수 있는 것」을 `isCard`(파일) 에서 `isPickable`(파일 또는 글)로 넓혔다. 글의 꼴은 순수 규칙 하나(`isWords` — 답: 에이전트의 text · doc, 사람: text, 글이 있고 멈춤 · 메모가 아닌 것)이고, 서버(`lib/pickedWords.js` isWordsRow)도 같은 꼴을 읽는다. 사례 JSON(`server/test/multi-select-messages-cases.json`)을 화면 규칙과 서버 규칙이 같이 돈다.

**선택하지 않은 안:** 글 전용 두 번째 고르기 상태 — 파일과 섞을 수 없고, 띠 · 뒤로 가기를 두 벌 둔다.

### 2. 들어가는 길: 메시지 메뉴에 「여러 개 고르기」, 사람이 쓴 글에도 메뉴를 준다

proposal 의 위임 판단대로 답을 길게 누르면 지금 답 메뉴가 열리고, 그 메뉴의 「프로젝트로 시작」 다음에 「여러 개 고르기」가 있다(파일 메뉴와 같은 자리). 사람이 쓴 글에는 메뉴가 없었으므로 같은 시트(`AnswerShareSheet.vue`)를 「메시지」 꼴(`mine`)로 열어 「여러 개 고르기」 · 「글 선택」 · 「글 복사」만 둔다 — 길게 누르기가 앱 전체에서 「메뉴」인 원칙(`file-multi-select` 결정 1)을 사람의 글에도 맞춘 것이고, 휴대폰 자체의 글 선택은 메뉴의 「글 선택」으로 옮겨 간다(답과 같음). 「글 복사」는 서버의 정리(경로 · 주소 빼기)를 거치지 않고 화면에 보이는 그대로를 복사한다 — 사람의 말풍선은 원문을 그대로 보여 주고(답처럼 Markdown 을 그리지 않음), 복사는 그 사람의 기기 안에서 끝난다. 함께하는 프로젝트의 팀원 글도 그 사람이 지금 읽고 있는 글이라 같게 둔다(글 선택으로 복사하는 것과 같다). PC 는 말풍선에 포인터를 올리면 모서리에 빈 동그라미(답은 왼쪽 위, 사람의 글은 오른쪽 위 — 말풍선이 화면 가장자리에 붙은 쪽)가 보이고 누르면 곧바로 고르기다. 동그라미는 말풍선 안 글을 가리지 않도록 모서리에 반쯤 걸친다.

**선택하지 않은 안:**
- 메시지 행 왼쪽에 늘 체크 칸(텔레그램 데스크톱의 고르기 모드): 고르기 중 모든 행이 밀려 레이아웃이 흔들리고, 파일 카드의 체크(카드 안 왼쪽)와 자리가 달라진다.
- 말풍선 안 왼쪽 가운데(파일 카드와 같은 자리): 글 첫머리를 가린다.
- 사람이 쓴 글은 길게 누르기를 그대로 두고 「⋯」만: 휴대폰에는 「⋯」가 보이지 않아(스펙 `answer-share` — 화면 낭독기용) 들어갈 길이 없다.

### 3. 고르는 중의 누르기: 글의 어디를 눌러도 고르고, 링크는 열지 않는다

글은 마크다운이라 링크 · 링크 미리 보기 · 근거 카드가 들어 있다. 고르는 중에는 행(`.hbox`)의 캡처 단계에서 누르기를 받아 고르거나 빼고 기본 동작을 막는다(링크가 새 창으로 가지 않음). 「⋯」와 문서 답의 펼치기 단추만 제 일을 한다(`data-pick-keep`). 키보드는 고르는 중에만 말풍선을 `role="button"` · `tabindex="0"` · `aria-pressed` 로 만들어 Enter · Space 로 고르고 뺀다. Shift 범위는 둘 다 산출물 목록에 있으면 그 순서(파일 고르기와 같음), 아니면 페이지에 보이는 행의 차례(DOM 의 `.row[data-id]`)로 — 대화 필터 · 주제가 걸린 화면에서 보이지 않는 메시지가 끼지 않는다.

### 4. 「고른 맥락」 문서: 글은 대화 차례대로 Markdown 문서 하나

고른 글을 넘기는 꼴로 세 안을 견줬다.

| 안 | 새 프로젝트의 에이전트가 읽나 | 화면 | 팀원 공유 | 고른 안 |
|---|---|---|---|---|
| (가) 글마다 그 방에 메시지로 다시 넣기 | 아니요 — 에이전트 대화 기록에 들어가지 않음 | 남의 말이 내 말풍선처럼 보임 | 메시지 N개 | |
| (나) 글 묶음 메시지 하나(에이전트 글) | 아니요 | 말풍선 하나 | 답 카드 하나 | |
| (다) 「고른 맥락」 Markdown 문서 하나(파일 카드) | **예** — 방의 결과물 목록에 들어가고 원칙이 가리킴 | 파일 카드 하나(열면 편집기) | 같은 글을 답 카드 하나로 | ✓ |

(다)를 골랐다. 답의 「프로젝트로 시작」이 답을 「첫 문서」로 넣는 것과 같은 길(저장소에 새 객체 · 프로젝트 방의 파일 카드)이고, 프로젝트 방의 에이전트는 턴마다 방의 최근 결과물 목록을 받으며(`lib/roomOutputs.js`), 원칙의 「정한 것」에 고정된 출처 한 줄(「출처: 채팅에서 고른 글 N개 · 파일 M개 — 프로젝트 방의 「고른 맥락」 문서」)이 그 문서를 가리킨다. 문서의 꼴:

```
# 고른 맥락 · <사람이 쓴 첫 글의 첫 줄>
고른 글 N개 · 파일 M개 — 대화에 나온 차례대로예요. 글은 쓴 그대로예요. 파일은 이 프로젝트에 사본으로 있어요.
---
**윤가람**
<쓴 그대로>
---
**AI**
<쓴 그대로>
---
📎 **파일** · 견적서_가나정밀.md
```

- 차례는 메시지의 시각이다(파일과 글을 함께 정렬). 고른 차례(누른 차례)는 우연이라 맥락의 차례가 아니다.
- 쓴 사람: 답은 「AI」, 사람의 글은 그 줄을 쓴 사람(`content.by` — 함께하는 프로젝트), 없으면 방 주인의 이름(그 줄은 다른 사람이 들어오기 전에 쓴 것 — `lib/agent.js` senderOf 와 같은 규칙).
- 쓴 그대로: 바꾸는 것은 작업 공간 경로와 서명 · 저장소 주소를 파일 이름으로 바꾸는 것뿐이다(답을 대화방에 공유할 때의 `cleanShared` — 다른 사람이 읽는 곳으로 가므로). 답 속 제목(`#`)도 그대로 둔다.
- 팀원 공유는 같은 문서의 글을 메신저의 `kind: 'answer'` 메시지 하나(제목 「고른 맥락 · …」, `kind: 'doc'`, 12,000자 · 잘림 표시)로 먼저 보내고, 파일은 지금의 파일 공유(받는 사람마다의 허가)로 그 뒤에 보낸다. 메모는 파일 공유에 붙고(넘겨받기 의도 읽기가 그 메시지를 본다), 파일이 없으면 글 묶음에 붙어 그 메시지가 넘겨받기 표시를 달고 같은 의도 읽기(`handoverIntent.afterShare` — 자료는 문서 제목)로 간다 — 팀 어시스트 카드가 뜨지 않게(검증 22:04).
- 내려받기는 파일만 받는다(proposal 위임 판단). 글은 맥락을 넘기는 동작에서만 쓰인다. 섞였으면 알림에 「· 글은 빼고 파일만 받아요」, 글만이면 단추가 까닭과 함께 꺼진다.
- 문서 둘째 줄의 파일 안내는 받는 곳에 맞춘다: 프로젝트 방은 「파일은 이 프로젝트에 사본으로 있어요.」, 팀원 공유는 「파일은 이 메시지 다음에 따로 보내요.」. 팀원 공유의 메시지는 메신저의 답 꼴(`kind: 'answer'`)을 다시 쓰되 `bundle` 표시를 달아, 메신저는 「고른 글 공유」, 알림은 「…님이 고른 글 「…」을 공유했어요」라고 부른다 — 사람이 쓴 글이 들어 있으므로 「AI 답」이라 부르지 않는다(검증 A2-2).
- 문서 크기에는 따로 상한을 두지 않았다(위임 판단): 한 요청이 20개까지이고 글은 대화에 이미 있는 크기다. 바이트를 읽는 일(사본)도 아니어서 서버 메모리 한도와 상관없다.
- 답 하나로 프로젝트를 만드는 길은 둘이 된다 — 답 메뉴의 「프로젝트로 시작」(그 답이 「첫 문서」, 답 그대로의 Markdown)과 여러 개 고르기로 하나만 고른 「새 프로젝트로」(「고른 맥락」 문서). 의도한 차이다: 앞의 것은 그 답 하나가 일의 출발점일 때, 뒤의 것은 고른 것들을 맥락으로 묶을 때다. 앞의 길은 바꾸지 않았다(스펙 `chat-to-project`).
- 파일 이름은 답의 첫 문서(`answerShare.docName`)와 같은 글자를 빼되(파일 이름에 못 쓰는 글자) 꼴이 달라(「고른 맥락 · …」) 함수는 따로 두었다.

**선택하지 않은 안:** (가) · (나) — 위 표. 글을 원칙(계획)에 직접 넣기: 원칙은 목적 200자 · 항목 120자의 짧은 꼴이라 원문을 담을 수 없고, 사람이 고치는 자리라 원문이 섞이면 원칙이 흐려진다.

### 5. 카드 · 만들기 · 보내기의 서버 흐름은 파일의 것을 넓힌다

- `POST /api/files/project-offer` · `POST /api/files/to-project` 의 `ids` 는 파일과 글을 섞어 받는다(한 요청 20개 — 기존 `PRO_FILE_SEND_MAX_FILES` 가 고른 것 전체를 센다. 글은 바이트 한도와 차례(사본 넣기 자리)를 쓰지 않는다). 서버는 ids 를 파일(`cardsFor`)과 글(`pickedWords.wordsFor`)로 나눠 각각의 규칙으로 읽는다.
- 카드(`chatProject.offer`, `via: 'files'` 그대로): `source.words`(대화 차례 · 쓴 사람 · 첫 줄)를 더하고, 모델은 「가장 최근 파일의 대화 줄」 대신 고른 글(한 글 600자까지)과 파일 이름을 읽는다. 모델이 답하지 않으면 사람이 쓴 첫 글의 첫 줄이 이름이다. 같은 묶음의 열린 카드 열쇠(`filesKey`)는 파일과 글 id 전체로 만든다.
- 만들기(`chatProject.make`): 원칙 → (답의 첫 문서) → **「고른 맥락」 문서** → 파일 사본. 문서는 이어받기에 대비해 방에 이미 있으면 다시 넣지 않고, 올린 뒤 카드 넣기 직전에 claim 을 새로 고친다(step — 이어받힌 「만들기」는 카드를 넣지 못함). 문서를 넣지 못해도(지워진 글만 남음 등) 프로젝트는 만들어지고 카드가 까닭을 말한다.
- 보내기(`fileSend.toProject`): 칩(「채팅에서 글 N개 · 파일 M개를 가져왔어요」, 칩은 대화 차례로 첫 것을 가리킴) → 문서 → 사본. 같은 글을 그 프로젝트에 문서로 보낸 적이 있으면(문서 카드의 `bundle.items`) 「이미 있어요」로 센다. 사본 넣기 자리(`turn` — 한 사람 하나 · 서버 동시 수)는 파일이 있을 때만 잡는다: 글만 보내면 `busy` 로 거절되지 않는다(검증 B4-2). 비공개 글뿐인 카드 요청은 400 「비공개 글은 프로젝트로 보낼 수 없어요.」.
- 팀원 공유(`routes/team.js /team/share`): `messageIds` 를 글과 파일로 나눠, 글이 있으면 받는 사람마다 1:1 방에 글 묶음 메시지를 먼저 보내고, 파일이 있으면 지금처럼 보낸다(파일이 없으면 브랜치 · 허가 · 마이닝 기록을 건너뜀).

### 6. PO 피드백(2026-12-12 20:01): 고른 것으로 만든 프로젝트의 이름 · 이름 바꾸기

> 「그리고 프로젝트를 시작한 후 생성된 프로젝트의 제목이 엉뚱한데 이유가 전달할때 프로젝트 의도를 준적이 없어서 그런데.. 새로운 프로젝트로 옮겨와서 이어지는 멘트를 기반으로 제목으로 작성. 그리고 프로젝트 제목은 산출물 버튼 누르면 수정할 수 있어야함. 혹은 왼편에 제목 목록에 나올때 길게 누르면 수정 가능하거나 (pc에선??)」

**이름을 그 방의 첫 말로**: 고른 것으로 만든 카드의 이름은 고른 것만 보고 지은 것이라(모델이 없으면 첫 글의 첫 줄) 사람의 의도를 모른다. 그래서 「만들기」 때 그 프로젝트 방의 「채팅에서 이어 온 프로젝트예요」 칩에 기다림 표시(`titleAuto: {state: 'waiting', from: <임시 이름>, picked: [고른 것 줄]}`)를 남긴다. 그 방에 주인이 말을 보내면(`POST /threads/:id/messages` — 에이전트 턴과 나란히, 기다리지 않음. 함께하는 사람의 말은 읽지 않는다 — 이름은 주인만 고치므로, 검증 21:44) `lib/projectTitle.js fromFirstWords` 가 그 표시를 한 문장으로 잡고(`waiting → naming` 과 잡은 시각, 두 말 · 두 서버에서 한 번만, 1분 넘게 `naming` 인 것은 서버가 사라진 것으로 보고 다음 말이 다시 잡음 — 임대) 모델에게 묻는다: 그 말이 이 프로젝트로 무엇을 하려는지 드러내면 이름, 아니면 빈 이름. 뜻은 모델이 읽는다(스킬 `chat-to-project` 의 `title-from-words` — 회사가 고쳐 씀). 빈 이름이면 다음 말을 읽고(세 번까지, 그 뒤 `kept`), 이름이 오면 **아직 임시 이름일 때만** 바꾼다(`update … where title = 임시 이름` — 주인이 그사이 바꿨으면 그대로). 바뀐 이름은 목록 · 방(`thread` 사건) · 지식 작업본(`retitleProject`)에 함께 간다.
- 위임 판단: 사람이 카드에서 이름을 직접 고쳐 만들었으면 그 이름이 사람의 의도이므로 기다리지 않는다. 기다림 표시를 카드(채팅의 메시지)가 아니라 프로젝트 방의 칩에 둔 까닭: 방의 메시지가 올 때마다 찾으므로 방 id 로 찾을 수 있어야 한다(카드로 찾으면 프로젝트 메시지마다 전체 메시지를 훑는다).
- 고르지 않은 안: 「만들기」 전에 카드에서 의도를 먼저 묻기 — 한 단계가 늘고, 사람은 방에 들어가 이어서 말하는 것이 자연스럽다(PO 의 말 그대로). 첫 턴의 에이전트 답에서 이름 짓기 — 에이전트가 없거나 늦으면 이름이 늦고, 답은 사람의 의도가 아니다.

**이름 바꾸기**: 이름을 바꾸는 길이 없었다(모델이 처음 지은 이름뿐). `PATCH /api/threads/:id {title}`(`lib/projectTitle.js rename`) — 주인만(지우기와 같은 규칙: 함께하는 사람 403, 볼 수 없는 것 404), 한 줄 · 40자로 다듬고, 지식 작업본 이름도 함께, 기다리던 첫 말 이름 짓기는 끈다. 화면은 창 하나(`ProjectRenameSheet.vue`)를 두 곳에서 연다: 「산출물 · 원칙」 상자 맨 위의 이름 줄(「이름 바꾸기」), 목록 줄 메뉴(`RoomTrash.vue` 의 줄 메뉴 — 휴대폰 길게 누르기 · PC 오른쪽 단추 · 「…」, 「삭제」 앞). 함께하는 사람에게는 두 곳 모두 이름만 보이고 단추가 없다.
- 고르지 않은 안: 목록 줄을 그 자리에서 고치기(인라인 편집) — 휴대폰 길게 누르기는 이미 메뉴이고, 줄 안의 입력은 손가락으로 다루기 어렵다. 방 머리의 이름을 눌러 고치기 — 방 머리에는 이름 줄이 없다(목록과 상자가 이름을 보인다).

## 그림

### 구조

```mermaid
classDiagram
  class FileSelectRules["src/fileSelectRules.js"] {
    <<pure>>
    isCard · isWords · isPickable
    canProject · canShare · canDownload(파일만)
    abilities(words · files) · pickedText
  }
  class FileSelect["src/fileSelect.js"] {
    <<reactive module>>
    startPick · togglePick(Shift: 산출물 순서 | 행 차례)
    pressFile · holdFile · moreFile · pressWords
  }
  class Message["components/Message.vue"] {
    답 · 문서 답 · 사람의 글: data-pick-host · aria-pressed · PickMark(모서리)
    사람의 글: v-hold · ⋯ → 메시지 메뉴(mine)
  }
  class AnswerShareSheet["components/AnswerShareSheet.vue"] {
    답 메뉴 + 여러 개 고르기
    mine: 여러 개 고르기 · 글 선택 · 글 복사
  }
  class FileSelectBar["components/FileSelectBar.vue"] {
    고른 글 · 파일 N개 · 내려받기는 파일만
  }
  class FileToProjectSheet["components/FileToProjectSheet.vue"]
  class ProjectOfferCard["components/ProjectOfferCard.vue"] {
    가져갈 글 · 글 N개(고른 맥락 문서) 담음
  }
  class TeamStore["stores/team.js startShare"] {
    글 + 파일 → 공유 창
  }
  class PickedWords["server/lib/pickedWords.js"] {
    isWordsRow · wordsFor(방 읽기 규칙)
    contextDoc · intoProject · shareText · wordsBrought
  }
  class FileSend["server/lib/fileSend.js"] {
    offerFiles · toProject(글 + 파일)
  }
  class ChatProject["server/lib/chatProject.js"] {
    offer(files.words) · make(문서 → 사본) · planOf(출처 고정)
  }
  class TeamRoute["server/routes/team.js /team/share"] {
    글 묶음(kind answer) → 파일 공유
  }
  Message --> FileSelect
  Message --> AnswerShareSheet
  AnswerShareSheet --> FileSelect
  FileSelect --> FileSelectRules
  FileSelectBar --> FileSelectRules
  FileSelectBar --> FileToProjectSheet
  FileSelectBar --> TeamStore
  FileSelectBar --> FileSend : project-offer
  FileToProjectSheet --> FileSend : to-project
  TeamStore --> TeamRoute
  FileSend --> PickedWords
  FileSend --> ChatProject
  ChatProject --> PickedWords
  TeamRoute --> PickedWords
```

### 흐름 — 글과 파일로 새 프로젝트

```mermaid
sequenceDiagram
  participant P as 사람(휴대폰)
  participant M as 답 메뉴
  participant B as 고르기 띠
  participant S as Lite 서버
  participant DB as pro_messages · 저장소
  P->>M: 답 길게 누르기 → 「여러 개 고르기」
  M->>B: startPick(답)
  P->>B: 내 글 · 파일 · 문서 답 누르기(고름)
  P->>B: 「새 프로젝트로」
  B->>S: POST /api/files/project-offer {ids(글 + 파일), threadId}
  S->>DB: 파일: cardsFor(열기 규칙) · 글: wordsFor(방 읽기 규칙) · 비공개 뺌
  S->>S: 모델 초안(고른 글 — 대화 차례 · 쓴 사람 — 와 파일 이름)
  S->>DB: project_offer(source.words · source.files · filesKey)
  alt 읽을 수 있는 것이 하나도 없음(남의 방 · 없는 id)
    S-->>B: 404 — 고르기는 그대로, 띠에 까닭
  else 모두 비공개
    S-->>B: 400 「비공개 글(파일)은 프로젝트로 보낼 수 없어요.」
  else 같은 묶음의 카드가 열려 있음
    S-->>B: {offer(그 카드)}
  else
    S-->>B: {offer, skipped(private)}
  end
  P->>S: 「만들기」
  S->>DB: 프로젝트 · 원칙(출처: 고른 글 N개 · 파일 M개 — 「고른 맥락」 문서, 고정)
  opt 방에 문서가 아직 없음(이어받은 만들기면 건너뜀)
    S->>DB: 글 다시 읽기(지워진 글은 gone 으로 뺌) · 대화 차례로 문서 → 저장소
    S->>DB: step(claim) · 방에 문서 카드(bundle)
  end
  loop 파일마다
    S->>DB: 사본 · step · 방에 파일 카드(fromChat)
  end
  alt 다른 「만들기」가 claim 을 가져감
    S-->>P: 409 taken — 넣던 문서 · 사본은 넣지 않음
  else 문서를 넣지 못함(글이 모두 지워짐 등)
    S-->>P: 프로젝트는 만들어짐 · 카드에 뺀 글과 까닭
  else
    S-->>P: 카드 「글 3개(「고른 맥락」 문서) · 파일 1개를 담았어요」
  end
```

### 흐름 — 팀원에게 공유

```mermaid
sequenceDiagram
  participant P as 사람(PC)
  participant W as 팀원에게 공유 창
  participant S as Lite 서버
  participant R as 1:1 대화방
  P->>W: 띠의 「팀원에게 공유」(글 2 · 파일 1)
  W->>S: POST /api/team/share {to, messageIds(글 + 파일), note}
  S->>S: 글 = wordsFor(비공개 뺌) · 파일 = myFiles(남은 id)
  alt 받는 사람이 팀원이 아님 · 자기 자신
    S-->>W: 403 · 400 — 아무것도 보내지 않음
  else 보낼 글도 파일도 없음
    S-->>W: 400 「공유할 산출물을 골라 주세요」
  else
    loop 받는 사람마다
      opt 글이 있음
        S->>R: kind 'answer'(bundle) — 「고른 맥락 · …」(글 · 파일 줄, 대화 차례) · 파일이 없으면 메모
      end
      opt 파일이 있음
        S->>R: kind 'share' — 파일 허가 · 메모
      end
    end
    S-->>W: {sent}
  end
```

### 흐름 — 그 방의 첫 말로 이름 짓기 · 이름 바꾸기

```mermaid
sequenceDiagram
  participant P as 사람
  participant S as Lite 서버
  participant M as 모델
  participant DB as pro_threads · 방 칩
  P->>S: 「만들기」(카드 이름 그대로)
  S->>DB: 프로젝트(임시 이름) · 방 칩 titleAuto=waiting
  P->>S: POST /threads/:id/messages 「안녕하세요」
  S->>DB: 칩 waiting → naming (한 문장, 한 번만)
  S->>M: 임시 이름 · 고른 것 · 처음 한 말
  alt 의도가 없음 · 답이 없음
    M-->>S: {title: ""}
    S->>DB: waiting(3번째면 kept) — 이름 그대로
  else 의도가 있음
    M-->>S: {title: "가나정밀 시제품 공개 준비"}
    alt 아직 임시 이름
      S->>DB: 이름 바꿈 · 작업본 이름 · 칩 done
      S-->>P: thread 사건 — 목록 · 방의 이름
    else 주인이 그사이 바꿈
      S->>DB: 칩 off — 주인의 이름 그대로
    end
  end
  P->>S: PATCH /threads/:id {title} (상자 · 목록 메뉴)
  alt 함께하는 사람
    S-->>P: 403 not_owner
  else 볼 수 없음 · 채팅 · 빈 이름
    S-->>P: 404 · 400
  else 주인
    S->>DB: 이름 · 작업본 이름 · 기다리던 칩 off
    S-->>P: {thread} · 「프로젝트 이름을 「…」로 바꿨어요」
  end
```

## 여러 사용자 · 여러 대일 때

- **상태**: 고른 상태는 페이지 메모리뿐(`file-multi-select` 결정 3과 같음). 카드 · 문서 · 사본 · 칩은 데이터베이스와 저장소에 있어 어느 앱 서버가 받아도 같다.
- **겹침 막기**: 같은 묶음의 열린 카드는 데이터베이스의 `filesKey`(글 id 포함)로 찾는다. 만들기의 문서는 방에 `bundle` 카드가 있으면 다시 넣지 않는다(이어받기 — 앱 서버가 달라도 같은 행을 본다). 보내기의 「이미 있어요」도 그 프로젝트 방의 문서 카드에서 읽는다.
- **비용**: 글은 바이트를 읽지 않는다(데이터베이스의 글 · 문서 하나 올리기). 한 요청 20개 상한 안에서 문서 크기는 글 길이의 합이다(답 하나가 수만 자여도 Markdown 몇백 KB). 사본 넣기의 서버 자리 · 사람별 차례는 파일에만 쓴다. 모델 호출은 카드 하나에 지금과 같은 수(초안 · 템플릿 판정)이고, 읽는 글은 한 글 600자로 잘라 입력이 커지지 않는다.
- **이름 짓기의 비용 · 동시성**: 모델 질문은 고른 것으로 만든 프로젝트 하나에 많아야 세 번(말 600자 · 고른 것 20줄까지). 기다림 표시는 그 방의 칩에 있어 방 id 로 찾고, `waiting → naming` 을 한 문장으로 잡아 두 말 · 두 서버가 동시에 와도 한 번만 묻는다. 이름은 「아직 임시 이름일 때만」 바꾸는 한 문장이라 주인의 이름을 덮지 않는다.
- **새 서비스 · 설정**: 없다. 운영 SQL 도 없다(문서 카드는 기존 `pro_messages` 의 `content.bundle`). 기존 설정 `PRO_FILE_SEND_MAX_FILES` 의 뜻만 「고른 것(파일과 글)의 수」로 넓혔다(`server/.env.example` · `install/README.md`).

배포 변화 없음(새 서비스 · 파드 · 외부 의존 · 환경 변수 없음. 앱 서버와 화면의 코드만 바뀐다).

## Risks / Trade-offs

- **사람이 쓴 글의 길게 누르기가 바뀜**: 휴대폰에서 내 말풍선을 길게 누르면 이제 브라우저의 글 선택 대신 메뉴가 열린다(답과 같음). 일부만 복사하려면 메뉴의 「글 선택」을 한 번 더 누른다.
- **PC 에서 말풍선마다 동그라미**: 포인터를 올린 말풍선에만 보인다(파일 카드와 같음). 고르는 중에는 모든 글에 빈 동그라미가 보여 화면이 잠시 붐빈다.
- **에이전트가 문서를 열어 읽어야 한다**: 원칙이 가리키고 결과물 목록에 있지만, 에이전트가 그 문서를 열지 않으면 첫 턴에 맥락을 놓칠 수 있다. 다음 단계로 프로젝트의 첫 턴에 문서의 요약을 덧붙이는 길이 있다(이번 범위 밖 — 실제 모델 시험 없음).
- **다른 방의 글**: 한 방 안에서만 고른다. 대화 필터가 걸린 채팅 화면에서는 그 대화에 보이는 글만 고를 수 있다(보이지 않는 것은 고르지 않음).
- **두 서버의 동시 카드**: 파일 카드와 같다(한 서버 안에서만 하나 — `file-multi-select` 설계).

## 결과

- 구현: 위 구조 그대로. 새 서버 모듈 `server/lib/pickedWords.js`, 고친 곳 `fileSend.js` · `chatProject.js` · `routes/team.js` · `team/shares.js`(created_at 함께 읽음), 화면 `fileSelectRules.js` · `fileSelect.js` · `Message.vue` · `AnswerShareSheet.vue` · `PickMark.vue` · `FileSelectBar.vue` · `FileToProjectSheet.vue` · `ProjectOfferCard.vue` · `SharePicker.vue` · `stores/team.js` · 한 · 영 사전. 파일 메뉴의 보조 글은 「이 파일을 고르고, 다른 파일이나 글을 눌러 더 골라요」.
- 시험: `server/test/pickedWords.test.js` MSM-U-01~02 · MSM-I-01~04(개발 DB · 저장소), 화면 `e2e/tests/feature/multi-select-messages.spec.js` F-MSM-01~07(휴대폰 360 · 390 밝은 · 밤, PC 1280), 회귀 `fileSend.test.js` · `answerShareProject.integration.test.js` · `file-multi-select.spec.js` — 결과는 `record.md`, 할 일과 시험 ID 는 `tasks.md`.
- 검증(spec-check 20:30)의 고칠 것 1(그림의 다른 길 · 배포 줄)과 주의(알림 「고른 글」, 글만 보낼 때 자리, 끝나는 조건 · 사라진 글, 설정 문서, 비공개 글 문구, 칩이 가리키는 곳, 본판 확인)를 반영했다. 물을 것 1(함께하는 프로젝트의 남의 글을 밖으로 가져가기)은 오케스트레이터에게 올렸고, 그동안은 파일과 같게(허용) 둔다.
