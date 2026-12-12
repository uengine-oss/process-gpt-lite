# 검증 — multi-select-messages (2026-12-12 21:48 · 단계 A+B)

## 요약
proposal, 스펙 델타 5개, design.md, 그리고 직전 verify.md(21:44)를 읽었다. 기존 스펙 `file-multi-select` · `chat-to-project` · `answer-share` · `project-thread-delete` · `project-room` · `handover-intent` 와 견줬다. 서버 코드도 읽었다: `pickedWords.js` · `projectTitle.js` · `routes/team.js` · `index.js` · `team/assist.js`.
- 직전 ❌ 두 개는 고쳐졌다. 첫 말로 이름 짓기는 이제 주인의 말만 읽는다(`projectTitle.js:79`). `naming` 에는 60초 임대가 생겼다(`projectTitle.js:76-83`).
- 새 ❌ 하나: 파일 없이 글만, 메모를 붙여 팀원에게 공유하면 문제가 생긴다. 그 줄에 넘겨받기 표시(`intent: 'handover'`)가 붙지 않는다. 그래서 「이렇게 할까요?」 카드는 뜨지 않고 팀 어시스트가 그 메모를 읽는다. 이는 `handover-intent` 「공유 메모에는 팀 어시스트 카드 대신 이 카드가 뜬다」와 부딪친다.
- 직전 「물을 것」(함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가기)은 아직 답이 없다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 글 · 파일을 섞어 고르고 대화 차례대로 한 맥락으로 넘긴다는 목적이 proposal · 스펙 · 설계에서 같다 | proposal 「What Changes」 ↔ `file-multi-select` 「고른 글과 파일은 대화 차례대로 한 맥락으로 넘어간다」 ↔ design 결정 4 | ✅ | — |
| A1-2 | 「이름은 주인만 바꾼다」와 「첫 말로 이름 짓기」가 이제 맞는다. 첫 말로 이름 짓기도 주인의 말로 한정됐다(스펙 · 설계 · 코드 모두) | `chat-to-project` ADDED 둘째 항목, `project-room` ADDED, `projectTitle.js:79` | ✅ | — |
| A1-3 | proposal 에는 첫 맥락이 아직 「원칙 · 첫 메시지」로 적혀 있다. PO 피드백 두 기능(첫 말로 이름 짓기 · 이름 바꾸기)도 proposal 의 What Changes 에 없다. 까닭은 design 「Context」 · 결정 6 에 있다 | proposal 22행, design 22행 · 결정 6 | ⚠️ | proposal 에 「첫 문서(「고른 맥락」)」와 PO 피드백 2건을 더한다 |
| A2-1 | 요구마다 시나리오가 있다. 빈 상태(글만 · 비공개만), 권한 없음(남의 글 404), 두 번(같은 묶음 · `already`), 동시(이어받기 `taken`), 실패(지워진 글 `gone`), 취소(이름 바꾸기)를 모두 다룬다 | F-MSM-01~09, MSM-I-01~06, MSM-U-02 | ✅ | — |
| A2-2 | 팀원 공유 문서의 제목(`titleOf(words)`)을 고르는 글 목록이 대화 차례로 정렬되지 않은 ids 차례다. 그래서 「사람이 쓴 첫 글」이 대화의 첫 글이 아닐 수 있다(직전 지적 그대로) | `routes/team.js:99`, `pickedWords.js:130-133` | ⚠️ | `titleOf` 에 `inOrder` 로 정렬한 글을 넘긴다 |
| A2-3 | 글만, 메모를 붙여 공유하면 그 줄에 `context.intent:'handover'` 가 없다. `HI.afterShare` 도 파일이 있을 때만 부른다. 그래서 받는 사람에게 「이렇게 할까요?」 카드가 뜨지 않고, 팀 어시스트가 그 메모를 읽는다. 스펙 델타와 설계에는 이 경우가 없다 | `routes/team.js:113-117`, `team/assist.js:217` | ❌ | 글 묶음 메시지에도 표시를 달고 `afterShare` 를 부른다. 또는 스펙에 예외로 적고 까닭을 둔다(아래 A4-2) |
| A3-1 | 권한: 글마다 방을 읽을 수 있는지 서버가 다시 확인하고, 비공개 글은 그 사람만 다룬다. 이름 바꾸기는 서버에서 주인만 허용한다(403 · 404) | `pickedWords.js:74-93`, `projectTitle.js:36-46` | ✅ | — |
| A3-2 | 이름을 바꾸면 주인에게만 `thread` 사건이 간다. 그래서 함께하는 사람의 목록이 바로 바뀌지 않는다. 메신저의 프로젝트 대화방 이름도 `roomFor → sync` 때에야 따라간다(직전 지적 그대로) | `projectTitle.js:29-31,55`, `projectRoom.js:9-11` | ⚠️ | 함께하는 사람에게도 사건을 보내고 `projectRoom.sync` 를 부른다 |
| A3-3 | 팀원 공유는 ids 를 40개까지 받는다. 스펙의 20개 상한은 프로젝트 쪽 요청에만 걸린다. 공유 쪽 상한은 스펙에 없다(직전 지적 그대로) | `routes/team.js:91`, `file-multi-select` 「묶음 동작은 서버가 …」 | ⚠️ | 20으로 맞추거나 스펙에 「공유는 40」을 적는다 |
| A3-4 | 설정 · 문서 · 다국어 · 휴대폰: `PRO_FILE_SEND_MAX_FILES` 의 뜻을 넓힌 것이 설치 문서에 있다. 한 · 영 프롬프트가 있다. 360 · 390 · 밤 테마 시나리오가 있다 | design 293행, `skills/chat-to-project/prompts/title-from-words(-en).md` | ✅ | — |
| A4-1 | MODIFIED 델타(`file-multi-select` 8개, `chat-to-project` · `answer-share` · `project-thread-delete` 각 1개)는 원래 요구 본문과 시나리오를 빠짐없이 옮겼다 | `openspec/specs/file-multi-select/spec.md` 등과 대조 | ✅ | — |
| A4-2 | `handover-intent` 「공유 메모에는 팀 어시스트 카드 대신 이 카드가 뜬다」(`POST /team/share` 가 메모와 함께 쓴 줄에는 팀 어시스트 카드를 만들지 않음, SHALL NOT)와 부딪친다. 글만 보낸 공유 줄이 여기에 걸린다 | `openspec/specs/handover-intent/spec.md:118-119` | ❌ | (A2-3 과 같은 고침) |
| A4-3 | `project-thread-delete` 「프로젝트는 주인만 지우고…」 끝 문장 「내 프로젝트의 메뉴는 그대로 「삭제」다」가 이제 「이름 바꾸기 · 삭제」와 맞지 않는다(직전 지적 그대로) | `project-thread-delete/spec.md:35` | ⚠️ | 그 요구도 MODIFIED 로 옮겨 문장을 고친다 |
| A4-4 | `answer-share` 「방이나 팀원을 골라…」의 알림 「AI 답」과 「고른 글」의 차이는 델타에 적혀 있다(`bundle`). 사람의 메시지를 400 으로 막는 답 공유 길과는 다른 길이라고 밝혔다 | `file-multi-select` ADDED 둘째 요구 「팀원에게 공유」 | ✅ | — |
| A5 | 열린 다른 change 는 없다 | `openspec/changes/*/proposal.md` 는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 썼다. 고르기 틀(`fileSelect.js` · `FileSelectBar.vue`), 확인 카드(`chatProject.offer/make`), 방 읽기 권한(`projectMembers.projectFor`), 경로 정리(`hidePaths.cleanShared`), 메신저 답 꼴(`kind:'answer'`), 작업본 이름(`threadFolders.retitleProject`), 「아직 임시 이름일 때만」 갱신(`index.js:744` 과 같은 꼴), 스킬 `chat-to-project` | `pickedWords.js:13-16`, `projectTitle.js:91-93` | ✅ | — |
| B1-2 | 이름 짓기 프롬프트가 스킬 파일과 `projectTitle.js` 의 `PROMPT` 상수 두 곳에 있다. 스킬 읽기도 `chatProject.promptOf` 를 쓰지 않고 따로 구현했다(직전 지적 그대로) | `projectTitle.js:61-70,93`, `chatProject.js:53` | ⚠️ | `promptOf` 를 export 해 스킬 하나만 원천으로 둔다 |
| B1-3 | 본판(`services/frontend`)에 메시지 여러 개 고르기가 없음을 확인했다고 적혀 있다 | design Context 21행 | ✅ | — |
| B2-1 | 기다림 상태는 방 칩의 `titleAuto` 한 곳에서만 다룬다. 이름 바꾸기는 그것을 `off` 로 끈다. 두 길 모두 조건부 한 문장이다 | `projectTitle.js:53-54,81-83,106` | ✅ | — |
| B2-2 | 답 하나로 프로젝트를 만드는 길이 둘이다(「첫 문서」 · 「고른 맥락」). 의도한 차이로 적혀 있다 | design 결정 4 마지막 항목 | ⚠️ | — (위임 판단) |
| B3-1 | 사람 말의 뜻은 모델이 읽는다(`title-from-words`). 새 코드의 정규식은 제어 문자 · 빈칸 · UUID · Markdown 기호 · 파일 이름 금지 글자 같은 구조만 다룬다 | `projectTitle.js:17,23`, `pickedWords.js:19,39,67,76` | ✅ | — |
| B3-2 | 소유는 임대로 한다: `waiting → naming` 을 한 문장으로 잡고, 잡은 시각을 둔다. 60초가 지나면 다시 잡는다. 상태는 DB 에, 모델 호출은 프로젝트당 3번까지다 | `projectTitle.js:76-83`, design 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B3-3 | 설계 형식이 갖춰져 있다: classDiagram, sequenceDiagram 3개(alt/opt), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」. 한 서버 안에서만 카드가 하나라는 한계는 Risks 에 적혀 있다 | design 115-303행 | ✅ | — |
| B4-1 | 구조 그림(classDiagram)과 「결과」의 새 모듈 목록에 `server/lib/projectTitle.js` · `ProjectRenameSheet.vue` · `PATCH /threads/:id` 가 없다. 결정 6 과 흐름 그림 3에만 있다 | design 119-177행 · 307행 | ⚠️ | 구조 그림과 결과에 이름 짓기 · 바꾸기 모듈을 더한다 |
| B4-2 | 설계의 팀원 공유 흐름(결정 5 · 그림 2)은 「파일이 없으면 메모가 글 묶음에 붙는다」고만 적는다. 그때 넘겨받기 카드와 팀 어시스트가 어떻게 되는지는 정하지 않았다(A2-3 의 원인) | design 87행 · 241행 | ⚠️ | A2-3 을 고칠 때 설계에도 적는다 |
| B4-3 | 설계가 요구를 덮는다: 글의 꼴 · 진입 · 누르기 · Shift 범위 · 문서 꼴 · 카드 · 만들기 · 보내기 · 공유 · 내려받기, 그리고 이름 짓기와 이름 바꾸기 | design 결정 1~6 ↔ 델타 5개 | ✅ | — |

## 고칠 것
1. **글만 보낸 공유의 메모가 넘겨받기 카드 대신 팀 어시스트로 간다**(A2-3 · A4-2): `routes/team.js:113` 에서 파일이 없으면 메모가 붙은 글 묶음 메시지(`kind:'answer'`)에 `context.intent:'handover'` 가 없다. `routes/team.js:117` 의 `HI.afterShare` 도 파일이 있을 때만 부른다. 그래서 `handover-intent` 「공유 메모에는 팀 어시스트 카드 대신 이 카드가 뜬다」를 어긴다. 고치는 길은 둘 중 하나다:
   - `readNote` 일 때 글 묶음 줄에도 표시를 달고, `afterShare` 를 글 묶음으로도 부른다(`files` 대신 문서 제목).
   - 이 경우를 예외로 정하고 `file-multi-select` 델타 · design 결정 5 에 까닭과 함께 적는다.

   어느 쪽이든 시나리오 하나를 더한다(글만 · 메모 → 카드 한 장, 팀 어시스트 없음).

## 사람에게 물을 것
1. **함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지**(직전 검증부터 미결): 지금 구현에서는 참여자가 주인이나 다른 팀원의 글을 가져갈 수 있다. 쓴 사람 이름과 함께 자기 다른 프로젝트나 제3의 팀원에게 보내고, 쓴 사람에게는 알림이 가지 않는다(design 「결과」 309행 — 「그동안 허용」). 2026-12-11 결정은 파일에 대한 것이었다.
   - (가) 파일과 같게 허용한다(지금 구현).
   - (나) 남의 프로젝트에서는 AI 답과 내 글만 가져가고, 다른 사람의 글은 `skipped` 로 뺀다.
   - (다) 허용하되 그 방에 「…님이 글 N개를 가져갔어요」를 남기거나 쓴 사람에게 알린다.

판정: 고칠 것 1 · 물을 것 1

<!-- spec-check · 2026-12-12 21:48 · 단계 all · 모델 opus · 1093초 · docs=49d971e444184892 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
