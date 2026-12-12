# 검증 — multi-select-messages (2026-12-12 21:44 · 단계 A+B)

## 요약
proposal, 스펙 델타 5개(`file-multi-select` · `chat-to-project` · `answer-share` · `project-room` · `project-thread-delete`), design.md, tasks.md, 직전 verify.md(20:41)를 읽었다. 이번에는 PO 피드백으로 새로 들어온 두 기능을 주로 봤다. 하나는 첫 말로 이름 짓기(`server/lib/projectTitle.js fromFirstWords`, `index.js:910`, `chatProject.js:693-701`)이고, 다른 하나는 이름 바꾸기(`PATCH /api/threads/:id`, `ProjectRenameSheet.vue` · `ProjectList.vue` · `RoomTrash.vue` · `ArtifactStack.vue`)다. 둘 다 기존 스펙 `project-room` 과 맞춰 봤다.
- 새 ❌는 2개다.
  - 함께하는 사람이 보낸 첫 말로도 주인의 프로젝트 이름이 바뀐다. 이름 바꾸기는 주인만 하고, 「함께하는 사람의 말은 주인의 말이 아니다」라는 규칙과도 부딪친다.
  - 이름 짓기의 `naming` 표시에는 임대(시간 제한)가 없다. 그래서 서버가 중간에 죽으면 그 상태에서 영영 풀리지 않는다.
- 직전 「물을 것」(함께하는 프로젝트에서 남이 쓴 글을 밖으로 가져가기)은 아직 정해지지 않았다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 글 · 파일을 섞어 고른 뒤 대화 차례의 한 맥락으로 묶어 넘기는 목적이 proposal · 스펙 · 설계에서 같다 | proposal「What Changes」 ↔ `file-multi-select`「고른 글과 파일은 대화 차례대로 한 맥락으로 넘어간다」 ↔ design 결정 4 | ✅ | — |
| A1-2 | proposal 에는 아직 첫 맥락이 「원칙 · 첫 메시지」로 적혀 있다(설계는 「고른 맥락」 문서이고, 까닭이 Context 에 있음). PO 피드백 두 기능(첫 말로 이름 짓기 · 이름 바꾸기)은 proposal 의 What Changes 에 없다 | proposal 22행, design 결정 6 | ⚠️ | proposal 에 「첫 문서」와 PO 피드백 2건을 더한다 |
| A1-3 | 「프로젝트 이름은 주인만 바꾼다」(`project-room` ADDED)와 「그 방에 사람이 말을 보내면 그 말로 이름을 짓는다」(`chat-to-project` ADDED)가 부딪친다. 함께하는 사람의 첫 말로도 이름이 바뀐다. 코드도 보낸 사람이 누구인지 보지 않는다 | `index.js:910`(`t.kind === 'project'` 만 확인), `projectTitle.js:74-108` | ❌ | 「주인(또는 보낸 사람이 없는 말)의 말」로 한정하고 스펙에 적는다 |
| A2-1 | 이름 짓기 시나리오는 인사 → 의도, 세 번 뒤 `kept`, 주인이 먼저 바꾼 경우, 카드에서 이름을 적은 경우를 다룬다. 이름 바꾸기 시나리오는 취소 · 빈 이름 · 403 · 404 · 다듬기를 다룬다 | F-MSM-08 · MSM-I-05 · F-MSM-09 · MSM-I-06 | ✅ | — |
| A2-2 | 팀원 공유 문서의 제목을 고를 때 글을 대화 차례로 정렬하기 전에 `titleOf` 를 부른다. `wordsFor` 에 `order by` 가 없어서, 「사람이 쓴 첫 글」이 대화 차례의 첫 글이 아닐 수 있다(직전 지적 그대로) | `routes/team.js:99`, `pickedWords.js:78` | ⚠️ | `titleOf` 에 `inOrder` 로 정렬한 글을 넘긴다 |
| A2-3 | 내 PC 에이전트로 보낸 말이나 진행 중인 작업을 이끄는 말(steer)은 첫 말로 세지 않는다. 그 전에 `return` 하기 때문이다. 스펙에는 이 예외가 적혀 있지 않다 | `index.js:892-903` 뒤의 910행 | ⚠️ | 위임 판단으로 적거나 호출 자리를 앞으로 옮긴다 |
| A3-1 | 권한: 글마다 방을 읽을 수 있는지 다시 확인하고 비공개 글은 뺀다. 이름 바꾸기는 서버에서 주인만 허용한다(403 `not_owner`, 볼 수 없으면 404). 휴지통에 있는 프로젝트는 `kind='project'` 가 아니어서 404 다 | `pickedWords.js wordsFor`, `projectTitle.js:36-49` | ✅ | — |
| A3-2 | 이름을 바꾸면 주인에게만 `thread` 사건이 간다. 그래서 함께하는 사람의 목록에는 바로 반영되지 않는다. 메신저의 프로젝트 대화방 이름도 방을 열 때(`roomFor → sync`)에야 바뀐다. 기존 스펙은 「프로젝트 이름을 바꾸면 목록의 이름도 바뀐다」고 정한다 | `projectTitle.js:28-31,55`, `projectRoom.js:9-11`, `project-room`「프로젝트 대화방…」 PM-I-23 | ⚠️ | 함께하는 사람에게도 사건을 보내고, `projectRoom.sync(id,{create:false})` 를 부른다 |
| A3-3 | 팀원 공유 경로는 ids 를 40개까지 받는다. 스펙은 한 요청 20개다(직전 지적 그대로) | `routes/team.js:91` | ⚠️ | 20으로 맞추거나 스펙에 적는다 |
| A3-4 | 설정 문서와 한 · 영 사전에 반영돼 있다(`PRO_FILE_SEND_MAX_FILES` 의 뜻을 넓힘, 「프로젝트 이름 바꾸기」 문구) | `install/README.md`, `src/i18n/ko-en.json` | ✅ | — |
| A4-1 | `project-thread-delete` MODIFIED 는 원래 요구를 빠짐없이 옮겼고 「이름 바꾸기」 한 문장을 더했다. F-PD-01 도 고쳤다. 다만 같은 스펙 「프로젝트는 주인만 지우고…」 끝 문장 「내 프로젝트의 메뉴는 그대로 「삭제」다」는 이제 맞지 않는다 | `openspec/specs/project-thread-delete/spec.md:17,35` | ⚠️ | 그 문장을 「「이름 바꾸기」 · 「삭제」」로 고치는 MODIFIED 를 더한다 |
| A4-2 | 이름 짓기가 함께하는 사람의 말에도 움직이는 것은 `project-room`「함께하는 사람의 말은 주인의 말이 아니다」(계획 · 규칙은 주인의 말로만)와 같은 취지로 보면 충돌이다 | `project-room/spec.md:482-483` | ❌ | (A1-3 과 같은 고침) |
| A4-3 | `answer-share` 의 「같은 회사 팀원에게만, 답의 글만」 · 「글 복사는 정리한 글」과 상호 참조가 없다(직전 지적 그대로) | `answer-share` 해당 요구 | ⚠️ | 「고른 글 묶음 · 사람 글 메뉴는 예외」 한 줄을 넣는다 |
| A5 | 열린 다른 change 는 없다 | `openspec/changes/*/proposal.md` 는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 다시 쓴 것: 고르기 틀, `chatProject.offer/make`, `projectMembers.projectFor`, `threadFolders.retitleProject`, 「아직 임시 이름일 때만」 갱신(`index.js:744` 과 같은 꼴), 스킬 `chat-to-project` 의 `prompts/title-from-words(-en).md`, `RoomTrash.vue` 의 줄 메뉴 | `projectTitle.js`, `skills/chat-to-project/prompts/` | ✅ | — |
| B1-2 | 프롬프트가 스킬 파일과 `projectTitle.js` 의 `PROMPT` 상수, 두 곳에 있다. `chatProject.promptOf` 를 쓰지 않고 같은 일을 다시 구현했다. 첫 줄 뽑기도 화면과 서버에 여러 벌이다(직전 지적) | `projectTitle.js:61-70,88`, `chatProject.js:53` | ⚠️ | 스킬 하나만 원천으로 두고 `promptOf` 를 export 해서 쓴다 |
| B2-1 | 기다림 표시를 방의 칩 하나(`titleAuto`)에 두고 상태 전환을 한 문장으로 잡는다. 이름 바꾸기가 그 표시를 `off` 로 바꾼다. 둘이 같은 상태를 서로 일관되게 다룬다 | `projectTitle.js:53,77,101` | ✅ | — |
| B2-2 | 답 하나로 프로젝트를 만드는 길이 둘이다(「첫 문서」와 「고른 맥락」). 의도한 차이로 적혀 있다 | design 결정 4 | ⚠️ | — (위임 판단) |
| B3-1 | 사람 말의 뜻은 모델이 읽는다(`title-from-words`). 코드의 정규식은 제어 문자 · 빈칸 · UUID 같은 구조만 다룬다 | `projectTitle.js:17,23` | ✅ | — |
| B3-2 | 소유를 임대로 하지 않았다. `waiting → naming` 으로 잡은 뒤 모델을 기다리는 동안 서버가 죽거나 재배포되면 `naming` 이 영원히 남는다. 잡은 시각도, 시간이 지나면 다시 잡는 길도 없다 | `projectTitle.js:77-105` | ❌ | `naming` 에 시각(`at`)을 두고, 일정 시간(예: 모델 제한 15초의 몇 배)이 지난 `naming` 은 다시 잡을 수 있게 한다 |
| B3-3 | 설계 형식: classDiagram, sequenceDiagram 3개(alt/opt 포함), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」(이름 짓기의 비용 · 동시성 포함)가 모두 있다 | design 「그림」 · 287-295행 | ✅ | — |
| B3-4 | 비용: 모든 프로젝트 메시지마다 칩 UPDATE 를 한 번 한다(방 id 조건). 모델은 프로젝트당 많아야 3번, 600자까지 부른다 | `projectTitle.js:77`, design 292행 | ✅ | — |
| B4-1 | 설계가 요구를 덮는다: 이름 바꾸기의 두 진입점, 주인만, 40자, 작업본 이름, 기다림을 끄기. 첫 말 이름 짓기의 세 번 · 주인 이름 우선 · 카드에서 적은 이름 제외 | design 결정 6 ↔ `chatProject.js:696-701`, `projectTitle.js` | ✅ | — |
| B4-2 | 설계와 스펙 모두 이름 짓기를 「사람이 말을 보내면」이라고만 적고, 누구의 말인지 정하지 않았다(A1-3 의 원인) | design 결정 6 · 흐름 그림 3 | ⚠️ | A1-3 을 고칠 때 설계에도 「주인의 말」로 적는다 |

## 고칠 것
1. **함께하는 사람의 말로 주인의 프로젝트 이름이 바뀜**(A1-3 · A4-2): `index.js:910` 에서 보낸 사람이 주인일 때(`String(t.user_id) === String(req.user.id)`)만 `fromFirstWords` 를 부른다. `chat-to-project`「고른 것으로 만든 프로젝트의 이름은 그 방의 첫 말로 다시 짓는다」와 design 결정 6 에 「주인의 말」을 적고, MSM-I-05 에 함께하는 사람의 말 사례를 더한다.
2. **`naming` 표시에 임대가 없음**(B3-2): 잡은 시각을 남긴다. 시간이 지난 `naming` 은 다음 말이 `waiting` 처럼 다시 잡게 한다(또는 다시 `waiting` 으로 되돌린다). 스펙에 「이름을 짓다 멈추면 다음 말이 이어서 읽는다」 한 줄과 시나리오를 더한다.

## 사람에게 물을 것
1. **함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지**: 직전 검증에서 올렸고 아직 답이 없다. design 「결과」에는 「그동안 허용」으로 적혀 있다. 지금은 참여자가 주인이나 다른 팀원의 글을 쓴 사람 이름과 함께 자기 다른 프로젝트나 제3의 팀원에게 보낼 수 있고, 쓴 사람에게는 알림이 가지 않는다. 2026-12-11 결정은 파일에 대한 것이었다.
   - (가) 파일과 같게 허용한다(지금 구현).
   - (나) 남의 프로젝트에서는 AI 답과 내 글만 가져가고, 다른 사람의 글은 `skipped` 로 뺀다.
   - (다) 허용하되, 그 방에 「…님이 글 N개를 가져갔어요」를 남기거나 쓴 사람에게 알린다.

판정: 고칠 것 2 · 물을 것 1

<!-- spec-check · 2026-12-12 21:44 · 단계 all · 모델 opus · 155초 · docs=70f9cb30f7c27c6c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
