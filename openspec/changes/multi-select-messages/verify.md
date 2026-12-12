# 검증 — multi-select-messages (2026-12-12 22:10 · 단계 A+B)

## 요약
proposal, 스펙 델타 5개, design.md, tasks.md, 직전 verify.md(21:48)를 읽었다. 기존 스펙과 견준 것은 `file-multi-select` · `chat-to-project` · `answer-share` · `project-thread-delete` · `project-room` · `handover-intent` 이다. 서버 코드는 `pickedWords.js` · `projectTitle.js` · `routes/team.js` · `index.js` · `chatProject.js` 와 화면의 `fileSelectRules.js` 를 읽었다.
- 직전 ❌(글만 보낸 공유의 메모가 팀 어시스트로 감)는 고쳐졌다. 이제 `routes/team.js:114` 가 표시를 달고, `:118` 의 `afterShare` 가 문서 제목을 자료로 넘긴다. 새 ❌ 는 없다.
- 사람이 정할 일은 하나 남았다. 함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지다. 아직 답이 없다.
- 그 밖의 ⚠️ 는 직전과 같다. 함께하는 사람에게 이름 바뀜이 바로 가지 않는 것, 공유 상한 40개, 기존 스펙 문장 하나, 그림에 빠진 모듈 등이다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 글과 파일을 섞어 고르고, 대화 차례대로 한 맥락으로 넘긴다. 목적이 proposal · 스펙 · 설계에서 같다 | proposal 「What Changes」 ↔ `file-multi-select` 「고른 글과 파일은 대화 차례대로 한 맥락으로 넘어간다」 ↔ design 결정 4 | ✅ | — |
| A1-2 | 이름을 둘러싼 규칙 셋이 서로 맞는다. 첫 말로 이름 짓기는 주인의 말만 읽는다. 카드에서 이름을 고쳐 만들었으면 기다리지 않는다. 주인이 이름을 바꾸면 기다림이 꺼진다 | `chat-to-project` ADDED, `project-room` ADDED, `projectTitle.js:79` · `:53-54`, `chatProject.js:696-700` | ✅ | — |
| A1-3 | proposal 에는 첫 맥락이 아직 「원칙 · 첫 메시지」로 적혀 있다. PO 피드백 두 기능(이름 짓기 · 이름 바꾸기)도 proposal 에 없다. 까닭은 design 에만 있다 | proposal 22행, design 22행 · 결정 6 | ⚠️ | proposal 에 「첫 문서(「고른 맥락」)」와 PO 피드백 2건을 더한다 |
| A2-1 | 요구마다 시나리오가 있다. 빈 상태 · 권한 없음 · 두 번 · 동시 · 지워진 글 · 취소를 모두 다룬다. 글만 + 메모 → 넘겨받기 표시도 F-MSM-06 에 더해졌다 | F-MSM-01~09, MSM-I-01~03 · 05 · 06, MSM-U-02 | ✅ | — |
| A2-2 | tasks 는 「시험 ID 는 스펙 델타의 시나리오와 같다」고 한다. 그런데 MSM-U-01 · MSM-I-04 · MSM-U-03 은 델타에 시나리오가 없다 | `tasks.md` 1.1 · 2.4 · 3.2 | ⚠️ | 델타에 시나리오 셋을 더하거나 tasks 의 말을 고친다 |
| A2-3 | 팀원 공유 문서의 제목을 정하는 글 목록이 대화 차례가 아니라 ids 차례다. 그래서 「사람이 쓴 첫 글」이 대화의 첫 글이 아닐 수 있다(직전 지적 그대로) | `routes/team.js:99` `PW.titleOf(words)`, `pickedWords.js:130-133` | ⚠️ | `titleOf` 에 `inOrder` 로 정렬한 글을 넘긴다 |
| A2-4 | 주인의 말이 내 PC 에이전트(로컬 CLI)나 steer 길로 가면 `fromFirstWords` 앞에서 돌아간다. 스펙은 「그 방에 주인이 말을 보내면」이라고만 한다 | `index.js:892-903` → `:910` | ⚠️ | 두 길에서도 부르거나, 스펙에 「서버 에이전트로 보낸 말」로 좁혀 적는다 |
| A3-1 | 권한은 서버가 확인한다. 글마다 방을 읽을 수 있는지 다시 보고, 비공개 글은 그 사람만 다룬다. 이름 바꾸기는 주인만 할 수 있다(403 · 404) | `pickedWords.js:74-93`, `projectTitle.js:36-46` | ✅ | — |
| A3-2 | 이름을 바꾸면 `thread` 사건이 주인에게만 간다. 함께하는 사람의 목록은 다시 열 때까지 옛 이름이다(직전 지적 그대로) | `projectTitle.js:29-31,55,111` | ⚠️ | 프로젝트 사람들에게도 사건을 보낸다 |
| A3-3 | 팀원 공유는 ids 를 40개까지 받고 넘으면 말없이 자른다. 스펙의 20개 상한은 프로젝트 쪽 요청에만 걸린다 | `routes/team.js:91`, `file-multi-select` 「묶음 동작은 서버가 …」 | ⚠️ | 20으로 맞추거나 스펙에 공유 상한을 적는다 |
| A3-4 | 작업본 이름 바꾸기(`retitleProject`)가 실패해도 경고만 남는다. 그러면 목록과 작업본 이름이 어긋날 수 있다. 스펙은 「함께 바뀐다」고만 한다 | `projectTitle.js:52,109` | ⚠️ | 실패 때의 동작(나중에 다시 함 · 어긋남 허용)을 design 에 적는다 |
| A3-5 | 문서 · 다국어 · 휴대폰 · 여러 대가 갖춰져 있다. `PRO_FILE_SEND_MAX_FILES` 의 넓힌 뜻이 문서에 있다. 한 · 영 프롬프트, 360 · 390 · 밤 테마 시나리오가 있다. 이름 짓기는 DB 임대(60초)로 소유를 정한다 | `install/README.md:143`, `skills/chat-to-project/prompts/title-from-words(-en).md`, `projectTitle.js:76-83` | ✅ | — |
| A4-1 | MODIFIED 델타는 원래 본문과 시나리오를 빠짐없이 옮겼다(`file-multi-select` 8, `chat-to-project` · `answer-share` · `project-thread-delete` 각 1) | 각 `openspec/specs/*/spec.md` 와 대조 | ✅ | — |
| A4-2 | `project-thread-delete` 「프로젝트는 주인만 지우고…」 끝 문장 「내 프로젝트의 메뉴는 그대로 「삭제」다」가 새 메뉴(「이름 바꾸기 · 삭제」)와 어긋나 읽힌다 | `openspec/specs/project-thread-delete/spec.md:35` | ⚠️ | 그 요구도 MODIFIED 로 옮겨 문장을 고친다 |
| A4-3 | `handover-intent` 를 넓혔는데 그 스펙에는 델타가 없다. 넓힌 것은 둘이다. 「넘긴 자료의 개요 … 공유한 파일 이름」이 이제 글만이면 문서 제목이다. 메모가 붙은 공유 줄이 `kind 'answer'` 일 수도 있다 | `handover-intent` 「준 사람의 뜻은 모델이 판단하고…」 · 「공유 메모에는 팀 어시스트 카드 대신…」 | ⚠️ | `handover-intent` MODIFIED 델타를 더하거나 두 요구에 한 줄을 넣는다 |
| A4-4 | 사람이 쓴 글의 「글 복사」는 서버 정리 없이 화면 그대로 복사한다. 반면 `answer-share` 「「다른 앱으로 보내기」는…」에는 「「글 복사」는 서버가 정리한 글만 복사」라고 적혀 있다. 그 요구는 답에 한정되고 까닭은 design 결정 2에 있다 | `answer-share` 해당 요구, design 결정 2 | ⚠️ | `answer-share` 델타에 「사람이 쓴 글의 「글 복사」는 보이는 그대로」라는 예외를 적는다 |
| A4-5 | 메신저 알림 「AI 답」과 「고른 글」이 다르다는 것, 그리고 답 공유 길(사람 글 400)과 다른 길이라는 것이 델타에 밝혀져 있다 | `file-multi-select` ADDED 둘째 요구 「팀원에게 공유」 | ✅ | — |
| A5 | 열린 다른 change 는 없다 | `openspec/changes/*/proposal.md` 는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 썼다: 고르기 틀, 확인 카드(`chatProject.offer/make`), 방 읽기 권한(`projectMembers.projectFor`), 경로 정리(`hidePaths.cleanShared`), 문서 올리기(`office.publishBuffer`), 메신저 답 꼴(`kind:'answer'`), 넘겨받기 읽기(`HI.afterShare`), 작업본 이름(`retitleProject`). 본판에 메시지 고르기가 없다는 확인도 적혀 있다 | `pickedWords.js:13-16,109`, `routes/team.js:114-118`, design Context 21행 | ✅ | — |
| B1-2 | 이름 짓기 프롬프트가 스킬 파일과 `PROMPT` 상수 두 곳에 있다. 스킬을 읽는 데도 `chatProject.promptOf` 를 쓰지 않고 따로 구현했다(직전 지적 그대로) | `projectTitle.js:61-70,93`, `chatProject.js:53` | ⚠️ | `promptOf` 를 export 해 원천을 스킬 하나로 둔다 |
| B1-3 | 모델로 프로젝트 이름을 짓는 길이 이미 있다(`POST /api/threads` — 인라인 프롬프트, 「아직 임시 이름일 때만」). design 은 이 길을 언급하지 않는다. 읽는 입력과 시점이 달라 두 번째 구현은 아니지만, 다듬기(`cleanTitle` · `projectDraftTitle`)가 따로 있다 | `index.js:738-759`, `projectTitle.js:22-26` | ⚠️ | design 에 관계를 적고, 다듬기 · 갱신 길을 하나로 모을지 검토한다 |
| B2-1 | 기다림 상태는 방 칩의 `titleAuto` 한 곳에서만 다룬다. 이름 바꾸기 · 이름 짓기 모두 조건부 한 문장이라 주인의 이름을 덮지 않는다 | `projectTitle.js:53-54,81-83,106` | ✅ | — |
| B2-2 | 답 하나로 프로젝트를 만드는 길이 둘이다(「첫 문서」 · 「고른 맥락」). design 에 의도한 차이로 적혀 있다 | design 결정 4 마지막 항목 | ⚠️ | — (위임 판단) |
| B3-1 | 사람 말의 뜻은 모델이 읽는다(`title-from-words`). 새 코드의 정규식은 구조만 다룬다: 제어 문자 · 빈칸 · UUID · Markdown 기호 · 파일 이름 금지 글자. 글의 꼴도 행의 role · kind 로 정한다 | `projectTitle.js:17,23`, `pickedWords.js:25-29,39,67`, `src/fileSelectRules.js:11-14` | ✅ | — |
| B3-2 | 여러 대 원칙을 지킨다. 상태는 DB · 저장소에 있고, 이름 짓기는 임대 60초로 소유를 정하며, 모델 호출은 프로젝트당 3번까지다. 다만 열린 카드가 하나라는 보장은 한 서버 안에서만이다(파일 고르기에서 물려받은 한계). Risks 에 적혀 있다 | design 「여러 사용자 · 여러 대일 때」 · Risks | ⚠️ | — (기존 한계, 문서화됨) |
| B3-3 | 형식을 갖췄다: classDiagram, sequenceDiagram 3개(alt/opt), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」. 새 환경 변수는 없다 | design 115-295행 | ✅ | — |
| B4-1 | 구조 그림과 「결과」의 모듈 목록에 이름 짓기 · 이름 바꾸기 쪽이 없다(`projectTitle.js` · `ProjectRenameSheet.vue` · `RoomTrash.vue` 줄 메뉴 · `PATCH /threads/:id`). 결정 6 과 흐름 그림 3에만 있다 | design 119-177행 · 307행 | ⚠️ | classDiagram 과 「결과」에 더한다 |
| B4-2 | 설계가 요구를 덮는다. 글의 꼴 · 진입 · 누르기 · Shift 범위 · 문서 꼴 · 카드 · 만들기 · 보내기 · 공유(글만 + 메모 → 넘겨받기) · 내려받기 · 이름 짓기 · 이름 바꾸기가 다 있다 | design 결정 1~6 ↔ 델타 5개 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. **함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지**(직전 검증부터 미결): 지금 구현에서는 참여자가 주인이나 다른 팀원이 쓴 글을 쓴 사람 이름과 함께 가져갈 수 있다. 가져가는 곳은 자기 다른 프로젝트 또는 제3의 팀원이고, 쓴 사람에게는 알림이 가지 않는다. 근거는 `pickedWords.js:89`, design 「결과」 309행(「그동안 허용」)이다. 2026-12-11 결정(남의 프로젝트도 내려받기 수준으로 허용)은 파일에 대한 것이었다.
   - (가) 파일과 같게 허용한다(지금 구현).
   - (나) 남의 프로젝트에서는 AI 답과 내 글만 가져가고, 다른 사람의 글은 `skipped` 로 뺀다.
   - (다) 허용하되, 그 방에 「…님이 글 N개를 가져갔어요」를 남기거나 쓴 사람에게 알린다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-12 22:10 · 단계 all · 모델 opus · 198초 · docs=7082418d93a0fc0e · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
