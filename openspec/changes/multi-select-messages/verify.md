# 검증 — multi-select-messages (2026-12-12 20:30 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개 · design.md 를 읽고 기존 스펙(`file-multi-select` · `chat-to-project` · `answer-share`, 그 밖에 길게 누르기를 다루는 스펙들)과 대조했다. 바뀐 서버 코드(`server/lib/pickedWords.js` · `fileSend.js` · `chatProject.js` · `routes/team.js`)도 직접 읽었다.
- 요구끼리 크게 부딪치는 곳은 없다. MODIFIED 델타는 원래 요구를 빠짐없이 옮겼다. 사람 말의 뜻을 정규식이나 낱말로 읽는 코드도 없다.
- **고쳐야 할 것(❌) 1개**: design.md 의 그림 형식이 저장소 스키마를 채우지 못한다. 「배포 변화 없음」 줄이 없고, 흐름 그림에 실패 · 다른 길(alt/opt)이 없다.
- **사람에게 물을 것 1개**: 함께 보는 프로젝트에서 남이 쓴 글을 이름과 함께 밖으로 가져가게 할지.
- 주의(⚠️) 중 눈에 띄는 것: 팀원 알림이 내 글 묶음도 「AI 답」으로 부른다. 설정 문서의 상한 설명도 그대로다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal · 스펙 · 설계의 목적이 일치함 | proposal「What Changes」 ↔ `file-multi-select`「고른 글과 파일은 대화 차례대로 한 맥락으로 넘어간다」 ↔ design 결정 4 | ✅ | — |
| A1-2 | proposal 은 첫 맥락을 「원칙 · 첫 메시지」라 하고, 스펙 · 설계는 「고른 맥락」 문서(파일 카드)라 함 | proposal 22행, `chat-to-project`「고른 파일로 시작하는 카드…」(글이 섞인 카드) | ⚠️ | proposal 의 「첫 메시지」를 「첫 문서(「고른 맥락」)」로 맞춘다 |
| A1-3 | 비공개 글만 골랐을 때 문구가 두 가지임: 스펙은 「비공개라 할 수 없어요」, 400 응답은 「비공개 파일은 프로젝트로 보낼 수 없어요.」(코드 `fileSend.js:202` 도 이 문구) | `file-multi-select` 읽기 규칙 ↔ `chat-to-project` 카드가 놓일 곳 | ⚠️ | 글만 있을 때 쓸 문구를 하나로 정해 두 스펙에 적는다 |
| A1-4 | 「원래 대화 열기」가 가리키는 곳이 다름: 새 프로젝트 칩은 「고른 글 가운데 첫 것」, 보내기 칩은 「고른 것 가운데 대화 차례로 첫 것」(파일일 수도 있음) | `chat-to-project` 마지막 항목 ↔ `file-multi-select`「고른 파일을 내 프로젝트로 보낸다」 | ⚠️ | 한 규칙으로 맞추거나 다른 까닭을 적는다 |
| A2-1 | 시나리오가 들어가기 · 섞어 고르기 · 묶음 동작 셋 · 권한 · 비공개 · 다시 보내기 · 이어받기 · 지워진 글 · 내려받기 · 12,000자 자르기를 덮음 | F-MSM-01~07, MSM-I-01~03, MSM-U-02 | ✅ | — |
| A2-2 | 팀원 공유의 알림 문구가 정해지지 않음. 실제로는 kind `answer` 알림 「…님이 AI 답 「고른 맥락 · …」을 공유했어요」가 가서, 사람 글만 보낸 묶음도 「AI 답」이 됨 | `server/lib/team/messenger.js:455-456`, `answer-share`「방이나 팀원을 골라…」의 알림 | ⚠️ | 글 묶음용 알림 문구(예: 「고른 글을 공유했어요」)를 스펙과 코드에 둔다 |
| A2-3 | 고르는 동안 고른 **글**이 지워진 경우가 빠짐. 끝나는 조건도 여전히 「고른 파일을 모두 뺄 때」 | `file-multi-select`「고르기는 닫기 · Esc · …끝난다」(수정 안 됨), 「고르기 상태에서는…」의 「고른 카드가 … 사라지면」 | ⚠️ | 「고른 것(글 · 파일)」으로 넓히는 MODIFIED 를 더한다 |
| A3-1 | 권한: 서버가 글마다 방 읽기 권한을 다시 확인함. 남의 글은 넣지도 세지도 이름을 말하지도 않음. 비공개 글은 보내지 않음. 로그에 글을 남기지 않음 | `pickedWords.js wordsFor`(`projectFor` 재사용), `fileSend.js:286` 로그는 수만 남김 | ✅ | — |
| A3-2 | 상한 `PRO_FILE_SEND_MAX_FILES` 가 이제 글까지 세는데, 설치 문서 · `.env.example` 은 아직 「파일 수」라고 설명함 | `install/README.md:143`, `server/.env.example:182-186` | ⚠️ | 「고른 것(파일과 글)의 수」로 설명을 고친다 |
| A3-3 | 「고른 맥락」 문서 크기에 상한이 없음(바이트 한도는 파일에만 적용, 20개 × 긴 답) | design「여러 사용자 · 여러 대일 때」 비용 항목 | ⚠️ | 문서 크기 상한이나 글 하나의 길이 상한을 두거나, 상한이 없다는 판단을 「위임 판단」으로 적는다 |
| A4-1 | MODIFIED 델타가 원래 요구를 빠짐없이 옮김(`file-multi-select` 7개, `chat-to-project`「고른 파일로 시작하는 카드…」, `answer-share`「답의 행동은 답의 메시지 메뉴에 있고…」) | `openspec/specs/*/spec.md` 와 한 줄씩 대조 | ✅ | — |
| A4-2 | `answer-share`「같은 회사 팀원에게만, 답의 글만 보낸다」는 「사람의 메시지이면 400」이라 함. 그런데 이 change 는 사람 글을 같은 kind `answer` 메시지로 팀원에게 보냄(엔드포인트는 다름) | `answer-share` 해당 요구, `routes/team.js:98-113` | ⚠️ | `answer-share` 쪽에 「고른 글 묶음(스펙 `file-multi-select`)은 예외」 같은 상호 참조를 둔다 |
| A4-3 | `answer-share`「다른 앱으로 보내기…」는 「글 복사」가 서버가 정리한 글만 복사한다고 정함. 사람 글의 메뉴는 원문을 그대로 복사함(함께 보는 프로젝트의 **팀원 글**까지) | `AnswerShareSheet.vue:102`, design 결정 2 의 까닭 | ⚠️ | 까닭은 적혀 있다. 다만 팀원 글은 「그 사람의 글」이 아니므로 정리한 글을 쓸지 다시 판단해 적는다 |
| A4-4 | 다른 스펙의 길게 누르기(`room-reactions` 내 말풍선 · `project-thread-delete` · `thread-to-project`)는 메신저 · 목록 · 막대 대상이라 채팅 말풍선과 겹치지 않음 | 각 spec.md 를 Grep | ✅ | — |
| A5 | 열린 다른 change 없음 | `openspec/changes/*` 에는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 것을 다시 씀: 고르기 상태 · 띠 · 묶음 메뉴, 확인 카드(`chatProject.offer/make`), 저장소 올리기(`office.js publishBuffer`), 경로 정리(`hidePaths.js cleanShared`), 방 권한(`projectMembers.projectFor`), 메신저 kind `answer`, `AnswerShareSheet.vue` | `pickedWords.js` import 들, design 결정 1 · 5 | ✅ | — |
| B1-2 | Process GPT 본판에 같은 기능이 있는지 design 에 기록이 없음 | design Context | ⚠️ | 확인 못 함 — 본판을 찾아봤는지 한 줄 적는다 |
| B1-3 | 파일 이름 정리가 두 벌임(`pickedWords.docName` 과 `answerShare.js:77`) | 두 파일 | ⚠️ | 공용 함수 하나로 모으는 것을 검토한다 |
| B2-1 | 답 하나로 프로젝트를 만드는 길이 둘이 됨: 답 메뉴 「프로젝트로 시작」(「첫 문서」)과 여러 개 고르기로 하나만 고름(「고른 맥락」 문서). 결과 문서의 꼴이 다름 | design 결정 4, Non-Goals 마지막 줄 | ⚠️ | 두 길의 차이를 의도한 것인지 design 에 적는다 |
| B2-2 | 메신저 kind `answer` 의 계약(「AI answer of my chat」)을 사람 글에도 씀 | `messenger.js:391` 주석, `routes/team.js:113` | ⚠️ | A2-2 와 같이 고친다(필드나 표시로 구분) |
| B3-1 | 사람 말의 뜻을 코드로 읽지 않음. 글인지 아닌지는 행의 꼴(role · kind · stopped · note)로, 첫 줄은 Markdown 기호만 빼서 얻음. 이름은 모델이 짓거나, 모델이 없으면 첫 줄을 씀 | `pickedWords.js isWordsRow · firstLine`, `fileSelectRules.js isWords` | ✅ | — |
| B3-2 | 여러 대: 카드 · 문서 · 사본은 DB 와 저장소에 있음. 다시 넣지 않는지는 DB 의 `bundle` · `filesKey` 로 봄. 차례 · 분당 상한은 서버마다 메모리(기존 `file-multi-select` 와 같고 문서에 적혀 있음) | design「여러 사용자 · 여러 대일 때」, `fileSend.js budget/turn` | ✅ | — |
| B3-3 | 그림 형식이 모자람. 「배포 변화 없음」 줄도 배포 그림도 없음(「새 서비스 · 설정: 없다」만 있음). sequenceDiagram 두 개에 실패 · 다른 길의 `alt`/`opt` 가 없음(409 `taken` · 404 · 비공개 뺌 · `busy` · 문서 넣기 실패) | `openspec/schemas/spec-driven-lite/schema.yaml` design 지시, `config.yaml` rules.design | ❌ | 「배포 변화 없음」 한 줄을 넣고, 두 흐름 그림에 alt/opt 를 더한다 |
| B3-4 | design 「결과」가 가리키는 `record.md` 가 change 폴더에 없음. `tasks.md` 도 없음 | Glob `openspec/changes/multi-select-messages/**` | ⚠️ | 시험 기록과 tasks.md(시험 ID 연결)를 더하거나 어디 있는지 적는다 |
| B3-5 | 스펙 시나리오 F-MSM-05 에 파일 경로(`server/test/multi-select-messages-cases.json`)가 있음 | `config.yaml` rules.specs「파일 경로 … 쓰지 않는다」 | ⚠️ | 「사례 묶음(글 · 파일, 글만, …)」처럼 경로 없이 적는다 |
| B4-1 | 설계가 요구를 덮음: 고르기 · 메뉴 · 문서 · 카드 · 보내기 · 공유 · 내려받기 · 권한 | design 결정 1~5 ↔ 델타 | ✅ | — |
| B4-2 | design 은 「사본 넣기 자리 · 사람별 차례는 파일에만」이라 하지만, 코드는 글만 보낼 때도 `turn()` 을 잡아 409 `busy` 가 날 수 있음 | design 결정 5 · 비용 항목, `fileSend.js:251` | ⚠️ | 코드를 design 에 맞추거나, design · 스펙에 글만 보낼 때의 `busy` 를 적는다 |

## 고칠 것
1. design.md 「그림」 절이 스키마를 지키도록 고친다. 「배포 변화 없음」 한 줄을 넣는다. 두 sequenceDiagram 에 실패 · 다른 길을 `alt`/`opt` 로 그린다: 이어받힌 만들기 409 `taken`, 읽을 수 없는 id 404, 비공개 글 뺌, 보내기 409 `busy`, 문서를 넣지 못했는데 프로젝트는 만들어진 경우.

## 사람에게 물을 것
1. **함께 보는 프로젝트에서 남이 쓴 글을 밖으로 가져가게 할지** — 지금 구현에서는 참여자가 주인이나 다른 팀원의 글을 골라, 쓴 사람 이름과 함께 자기 다른 프로젝트(그 프로젝트의 다른 사람도 봄)나 제3의 팀원에게 보낼 수 있다. 쓴 사람에게 알림도 기록도 남지 않는다. 2026-12-11 결정(「남의 프로젝트 파일도 내려받기와 같은 수준으로 가져갈 수 있다」)은 파일에 대한 것이었고, 글에도 같게 할지는 정해진 적이 없다.
   - (가) 파일과 같게 허용한다(지금 구현).
   - (나) 남의 프로젝트에서는 AI 답과 내 글만 가져가고, 다른 사람의 글은 뺀다(`skipped`).
   - (다) 허용하되, 그 프로젝트 방에 「…님이 글 N개를 가져갔어요」 기록이나 쓴 사람에게 알림을 남긴다.

판정: 고칠 것 1 · 물을 것 1

<!-- spec-check · 2026-12-12 20:30 · 단계 all · 모델 opus · 222초 · docs=e1a6c7794f2e7d55 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
