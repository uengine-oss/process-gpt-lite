# 검증 — multi-select-messages (2026-12-12 20:41 · 단계 A+B)

## 요약
proposal, 스펙 델타 3개(`file-multi-select` · `chat-to-project` · `answer-share`), design.md, tasks.md, 직전 verify.md(20:30)를 읽었다. 기존 스펙도 읽고 바뀐 코드(`server/lib/pickedWords.js` · `fileSend.js` · `routes/team.js` · `team/messenger.js` · `src/fileSelectRules.js` · `src/stores/team.js`)와 견줬다.
- 직전 검증의 ❌는 반영됐다. 「배포 변화 없음」 줄과 alt/opt 다른 길이 들어갔다. 주의 항목 대부분도 반영됐다: 알림 「고른 글」, 글만 보낼 때 자리를 잡지 않음, 끝나는 조건에 글, 설정 문서, 비공개 글 문구, 본판 확인, record·tasks.
- 새 ❌는 없다. 직전 「물을 것」은 design 에 「오케스트레이터에게 올렸고 그동안 허용」으로 적혀 있지만 아직 정해지지 않았다. 함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지다. 그래서 그대로 남긴다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 목적이 proposal · 스펙 · 설계에서 일치함(글 · 파일을 섞어 고름 → 대화 차례의 한 맥락 → 새 프로젝트 · 보내기 · 공유) | proposal「What Changes」 ↔ `file-multi-select`「고른 글과 파일은 대화 차례대로 한 맥락으로 넘어간다」 ↔ design 결정 4 | ✅ | — |
| A1-2 | proposal 22행은 첫 맥락을 「원칙 · 첫 메시지」라 하고, 스펙 · 설계는 「고른 맥락」 문서(파일 카드)라 함. design Context 에 까닭이 적혀 있음 | proposal 22행, design Context 마지막 항목 | ⚠️ | proposal 의 「첫 메시지」를 「첫 문서(「고른 맥락」)」로 맞춘다 |
| A1-3 | 비공개 글만 골랐을 때의 400 문구가 두 스펙과 코드에서 같음 | `chat-to-project` 카드가 놓일 곳, `file-multi-select` 읽기 규칙, `fileSend.js:202` | ✅ | — |
| A2-1 | 시나리오가 들어가기, 섞어 고르기, Shift · Enter, 묶음 동작 셋, 권한 · 비공개, 다시 보내기, 이어받기, 지워진 글, 내려받기, 12,000자 자르기, 글만 보낼 때를 덮음 | F-MSM-01~07, MSM-I-01~03, MSM-U-02 | ✅ | — |
| A2-2 | 팀원 공유의 문서 제목이 「사람이 쓴 첫 글」을 대화 차례가 아니라 **요청 ids 차례**로 고름. 화면이 고른 차례로 보내면 스펙과 다른 제목이 될 수 있음 | `routes/team.js:93,99`(`titleOf(words)` 를 정렬 전에 부름). 새 프로젝트 쪽은 정렬 뒤에 부름(`fileSend.js:209,219`) | ⚠️ | `titleOf` 에 `inOrder` 로 정렬한 글을 넘긴다 |
| A3-1 | 권한: 서버가 글마다 방 읽기를 다시 확인함(`projectFor` 는 수락한 참여자만). 남의 글은 이름 · 수에 나오지 않음. 비공개 글은 프로젝트 · 공유로 가지 않음. 로그에는 수만 남김 | `pickedWords.js wordsFor`, `projectMembers.js:162-177`, `routes/team.js:93` | ✅ | — |
| A3-2 | 설정 문서가 「고른 것(파일과 글)의 수」로 바뀜 | `install/README.md:143` | ✅ | — |
| A3-3 | 팀원 공유의 ids 상한은 40이고, 스펙의 「한 요청 20개까지」와 다름(공유 경로에는 문서 크기 상한도 없음) | `routes/team.js:91`, `file-multi-select`「고른 글과 파일은…」 비용 항목 | ⚠️ | 공유 경로의 상한을 스펙에 적거나 20 으로 맞춘다(문서 크기는 위임 판단으로 적혀 있음) |
| A4-1 | MODIFIED 델타 7개(`file-multi-select`)와 `chat-to-project` · `answer-share` 수정 1개씩이 원래 요구를 빠짐없이 옮김. 끝나는 조건과 사라진 항목도 「고른 것(글 · 파일)」으로 넓힘 | `openspec/specs/file-multi-select/spec.md` 29-98행과 대조 | ✅ | — |
| A4-2 | `answer-share`「같은 회사 팀원에게만, 답의 글만 보낸다」(사람의 메시지면 400)와는 다른 길이라고 델타 쪽에만 적혀 있음. 원래 스펙 쪽에는 상호 참조가 없음 | `answer-share` 73행, `file-multi-select` 델타 「팀원에게 공유」 항목 | ⚠️ | `answer-share` 그 요구에 「고른 글 묶음(스펙 `file-multi-select`)은 이 규칙이 아니다」 한 줄을 MODIFIED 로 더한다 |
| A4-3 | `answer-share`「다른 앱으로 보내기…」는 「글 복사」가 서버가 정리한 글만 복사한다고 정함. 사람 글 메뉴의 「글 복사」는 화면 원문을 그대로 복사함(팀원 글 포함). 까닭은 design 결정 2 에 있음 | `answer-share` 97행, design 결정 2 | ⚠️ | 그 요구가 「답」에만 해당한다는 범위를 `answer-share` 델타에 적는다 |
| A5 | 열린 다른 change 없음 | `openspec/changes/*/proposal.md` 는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 것을 다시 씀: 고르기 틀, `chatProject.offer/make`, `office.publishBuffer`, `hidePaths.cleanShared`, `projectMembers.projectFor`, `privateStore`, 메신저 kind `answer`(+`bundle`), `AnswerShareSheet.vue`. 본판에 같은 기능이 없음을 확인했다는 기록도 있음 | `pickedWords.js` import, design 결정 1 · 5 · Context | ✅ | — |
| B1-2 | 첫 줄 뽑기가 세 벌임: 서버 `pickedWords.firstLine`, 화면 `stores/team.js:493` `line`, `fileSelectRules.pickedText`. 파일 이름 정리도 `pickedWords.docName` 과 `answerShare.docName` 두 벌(design 에 「꼴이 달라 따로 둠」으로 적혀 있음) | 각 파일 | ⚠️ | 화면 쪽은 `fileSelectRules` 하나로 모은다 |
| B2-1 | 메신저 kind `answer` 를 `bundle` 표시로 가르고, 알림 · 표시는 「고른 글」로 부름 | `messenger.js:321,408,455` | ✅ | — |
| B2-2 | 답 하나로 프로젝트를 만드는 길이 둘(「첫 문서」 · 「고른 맥락」)이 됨. 의도한 차이라고 design 에 적혀 있음 | design 결정 4 마지막에서 두 번째 항목 | ⚠️ | — (위임 판단으로 적혀 있음) |
| B3-1 | 사람 말의 뜻을 코드로 읽지 않음. 글인지는 행의 꼴(role · kind · stopped · note)로 판단하고, 첫 줄은 Markdown 기호만 뺌. 이름은 모델이 짓고, 모델이 없을 때만 첫 줄을 씀 | `pickedWords.js isWordsRow · firstLine`, `fileSelectRules.js isWords` | ✅ | — |
| B3-2 | 설계 형식: classDiagram, sequenceDiagram 2개(alt/opt 에 404 · 400 · 409 taken · 문서 못 넣음 · 403), 「배포 변화 없음」 줄, 「여러 사용자 · 여러 대일 때」 절이 있음 | design 「그림」 · 247행 | ✅ | — |
| B3-3 | 여러 대: 카드 · 문서 · 사본은 DB · 저장소에 둠. 다시 넣지 않는지는 DB 의 `filesKey` · `bundle` 로 봄. 차례 · 분당 상한은 서버마다 메모리(기존 `file-multi-select` 와 같고 문서에 적혀 있음) | design 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B4-1 | 설계가 요구를 덮음. 글만 보낼 때 자리를 잡지 않는 것도 코드와 맞음 | design 결정 5, `fileSend.js:254` | ✅ | — |
| B4-2 | 문서 둘째 줄에 스펙에 없는 「<from>에서 」 앞머리를 붙일 수 있음 | `pickedWords.js:56` contextDoc `from` | ⚠️ | 쓰는 곳이 있으면 스펙의 문서 꼴에 적고, 없으면 뺀다 |

## 고칠 것
없음

## 사람에게 물을 것
1. **함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지**(직전 검증에서 올렸고 아직 답이 없음. design 「결과」에 「그동안 허용」으로 적혀 있음). 지금은 참여자가 주인이나 다른 팀원의 글을 쓴 사람 이름과 함께 자기 다른 프로젝트나 제3의 팀원에게 보낼 수 있다. 쓴 사람에게는 알림도 기록도 남지 않는다. 2026-12-11 결정은 파일에 대한 것이었다.
   - (가) 파일과 같게 허용한다(지금 구현).
   - (나) 남의 프로젝트에서는 AI 답과 내 글만 가져가고, 다른 사람의 글은 `skipped` 로 뺀다.
   - (다) 허용하되, 그 방에 「…님이 글 N개를 가져갔어요」 기록을 남기거나 쓴 사람에게 알린다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-12 20:41 · 단계 all · 모델 opus · 76초 · docs=3e0fbdaff808c484 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
