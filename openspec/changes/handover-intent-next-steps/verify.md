# 검증 — handover-intent-next-steps (2026-12-10 11:16 · 단계 A+B)

## 요약
proposal · 스펙 델타 · design · tasks · record, 그리고 1차 검증(verify.md)을 읽었습니다. 1차 검증의 고칠 것 3개는 문서에 반영됐습니다. 코드는 `team/assist.js` · `routes/teamAssist.js` · `routes/team.js` · `folders/handover.js` · `privateStore.js` · `store.js` 와 SQL 024 · 082, 이미 만든 `skills/handover-intent/*` 와 대조했습니다.

새로 고칠 것은 세 가지입니다.
- **공유 줄을 넓게 뺌:** 공유 줄(kind share)은 `POST /team/share` 만 만드는 것이 아닙니다. 방 메시지에 산출물을 붙여 보내면(그룹 방 포함) 같은 kind 가 됩니다. 이것을 모두 팀 어시스트에서 빼면, 어떤 카드도 뜨지 않는 경우가 생깁니다.
- **두 번째 답 경로:** 기존 `/team/suggestions/:id/start` · `dismiss` 가 Handover 행을 그대로 받습니다.
- **스킬 문서가 스펙과 반대:** 이미 쓴 스킬 문서(SKILL.md)가 고친 스펙과 다른 말을 합니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 1차 A1-1(읽는 단위) 해소 | spec 「넘겨받은 일에는 …」(받는 사람마다 따로 읽음) · 「읽기는 상한 안에서 …」(받는 사람마다 한 번씩 상한에 듦) · design 결정 7 이 같은 말을 한다 | ✅ | — |
| A1-2 | proposal ↔ 델타 일치 | 세 곳 · 네/고치기/아니요/물어보기 · 팀 어시스트 대신 · 원장 · 스킬 · 꺼짐/상한이 요구 10개와 맞는다. 문구(「에이전트가 작업하는 중」 · 작업본 줄 「서버 에이전트가 …」)도 정리됐다 | ✅ | — |
| A1-3 | 「공유가 아닌 방 메시지」의 경계가 애매함 | spec 「공유 메모에는 팀 어시스트 카드 대신 이 카드가 뜬다」는 「공유 줄은 팀 어시스트를 거치지 않는다」고 하지만, 카드를 띄우는 것은 「메모와 함께 받은 공유(1:1 대화방)」뿐이다. 그런데 방 메시지에 내 산출물을 붙여 보내도 공유가 된다(`messenger-file-mention` 「메신저 대화에 놓으면 … 내 산출물은 공유가 된다」, `routes/team.js:268` kind 'share', 그룹 방 포함) | ❌ | 「팀 어시스트가 읽지 않는 공유 줄」을 「이 카드가 판정한 공유 줄」(1:1 · `POST /team/share`)로 좁혀 요구와 design 결정 3 에 적는다. 아니면 방 메시지 첨부 경로도 이 판정에 잇는다 |
| A2-1 | 흐름 덮기 | 빈 글 · 부탁 아님(F-HIN-13), 실패(F-HIN-14), 두 번 누름(F-HIN-33), 권한 없음(F-HIN-70), 꺼짐 · 상한(F-HIN-100), 애매함 · 물어보기(F-HIN-60), 고치기 · 아니요(F-HIN-40/50), 끝난 · 남의 것이 된 일 409(「네를 누르면 …」) | ✅ | — |
| A2-2 | 폴더 「네」 실패 뒤 「다시 시도」 시나리오 없음 | 「네를 누르면 …」 본문에는 작업본을 다른 곳이 가지면 「작업하지 못했어요 · 다시 시도」라고 있지만, 시나리오가 없다 | ⚠️ | F-HIN-31 에 AND 한 줄을 더한다 |
| A3-1 | 원장 `subject` 칸 | SQL 024 의 `subject` 는 「사람이 읽는 한 줄」인데, 스펙 · design 결정 6 은 facts · result 만 정한다. 이 칸에 원문 · 파일 이름이 들어가면 「… 준 사람의 글은 남지 않는다」를 어긴다 | ⚠️ | design 결정 6 에 subject 에 무엇을 쓰는지(예: 넘긴 곳과 일의 이름만) 적는다 |
| A3-2 | 상한을 세는 방식의 경쟁 | design 결정 7: 원장 줄 수로 센다. 그런데 줄은 읽기가 끝난 뒤 쓴다. 그래서 동시에 들어온 읽기(예: 여러 명에게 한 공유)는 상한을 넘을 수 있다 | ⚠️ | 읽기 전에 「읽는 중」 줄을 먼저 쓰거나, 넘치는 정도를 허용한다고 「여러 사용자 · 여러 대」 절에 적는다 |
| A3-3 | 상한에 걸렸을 때 화면 안내 없음 | config rules 는 「상한에 걸리면 … 화면에 알린다」고 하지만, 이 change 는 서버 기록 한 줄만 남긴다 | ⚠️ | 무거운 자원이 아닌 제안이라 카드가 없을 뿐이라는 까닭을 「위임 판단」으로 적는다 |
| A3-4 | 휴대폰 · 밤 · 영어 · 설정 | 「휴대폰 · 밤 화면 · 영어 …」 F-HIN-110 이 있다. 새 환경 변수는 없고 값은 `rules.json` 에 둔다 | ✅ | — |
| A4-1 | `project-room` 과 충돌 없음 | 「프로젝트 폴더 안의 폴더 하나를 참여자에게 맡긴다」 · 「맡기기의 단계와 사건이 프로젝트 안에 남는다」 · 「맡기기의 흐름은 … 원천」: 사건 · 지도에 더하는 것이 없다. `chat-artifacts` 「폴더를 끌어다 멘션해서 맡긴다」 · 「사람을 끌어다 놓아 …」도 같은 맡기기로 이어진다 | ✅ | — |
| A4-2 | `variation-seats` · `handover-recording` | 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」: 작업본 자리 규칙을 그대로 쓴다. 「팀 공유를 검토 단계로 남긴다」: 공유 기록(`recordShare`)은 바뀌지 않는다 | ✅ | — |
| A4-3 | MODIFIED 없음 | proposal 「Modified Capabilities: 없음」에 까닭이 있다. `messenger-file-mention` 의 「AI 에게 한 메시지는 … 다시 카드로 만들지 않는다」와 부딪치지 않는다 | ✅ | — |
| A5 | 열린 change 와 겹침 | `edge-step-condition` 에는 `pro_room_suggestions` · 맡기기 · 공유 · 인계가 없다(Grep 0건) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 계승할 부품 | `turnPlan` 의 읽기 모양 · `followups`(content.for) · `skillPack` · `team/assist.js` `offer`/`start`(조건부 update) · `runAs` · `folders/handover.js runReceiver` · 원장(SQL 024)을 다시 쓴다. 테이블은 열 하나(SQL 082)만 더한다 | ✅ | — |
| B1-2 | 비공개 카드 구조를 다시 씀(1차 B1-2 해소) | `store.js:25,74` 가 `privateSeenBy` 를 쓴다. `privateOwnerOf`(`privateStore.js:79–85`)를 넓혀도, `fileCards.js:43` · `mailAttachments` 처럼 키를 쓰는 곳은 `private?.key` 를 따로 확인하므로 영향이 없다 | ✅ | 단위 시험(design Risks)대로 간다 |
| B2-1 | 기존 제안 경로가 Handover 행의 두 번째 답 경로가 됨 | `routes/teamAssist.js:82–83` `/team/suggestions/:id/start` · `dismiss` 는 `A.own`(방 사람인지만 확인)과 audience 만 본다. 이 길로 work Handover 행을 시작하면 다음이 모두 빠진다: 409 검사(공유 거둠 · 변형 반영), 원장 결과, 단계 · 알아들은 것(`runAs` 는 `s.title` 과 방 줄만 넘긴다). 또 `runAs` 의 `tick` 은 assist-status 를 방 사람 모두에게 보내는데(37행), design 결정 2 는 「받는 사람에게만」이라고 하면서 `runAs` 를 어떻게 바꿀지 적지 않았다 | ❌ | design 결정 2/3 에 적는다. (1) 기존 start/dismiss 는 work Handover 행을 거절한다(409 또는 새 경로로 보냄). (2) `runAs` 가 Handover 행이면 진행 줄을 받는 사람에게만 보내고, 지시에 understood · steps · 준 사람 글을 붙인다 |
| B2-2 | 폴더 「네」의 실행 차이 | `runReceiver` 는 지금 `user: from` · DONE · 에이전트 이메일로 담는다(174 · 178 · 183행). design 결정 4 가 받는 사람 계정 · IN_PROGRESS · 받는 사람 이름으로 바꾼다고 적었다 | ✅ | 함수를 둘로 나누지 말고 인자로 다르게 한다 |
| B2-3 | 결과 공유가 다시 카드를 만들지 않음 | `runAs` 결과는 `S.grant` + agent 줄(64–70행)이라 공유 경로를 타지 않는다 | ✅ | — |
| B3-1 | 뜻을 코드로 정하지 않음 | `read-intent.md` 가 request · certainty · ask 를 모델에 맡긴다. 공유 줄은 구조(kind)로 뺀다. 아직 `handoverIntent.js` 가 없어 바뀐 코드에서 정규식을 확인할 수 없다. 기존 `assist.js` 낱말 규칙은 「범위 밖」에 까닭이 있다 | ⚠️ | 구현 뒤 다시 Grep 한다 |
| B3-2 | 이미 쓴 스킬 문서가 스펙과 반대로 말함 | `skills/handover-intent/SKILL.md:18` 「받는 사람의 언어마다 한 번」, `:20` 「띄운 카드가 `maxPerHour` 개면」(회사 상한이 없음). 스펙 · design 결정 7 은 받는 사람마다 따로 읽고, 읽은 횟수로 사람별 · 회사별(`maxPerHourCompany`) 상한을 센다. 이 문서는 회사가 읽고 고쳐 쓰는 것이다 | ❌ | SKILL.md 두 줄을 스펙과 같게 고친다 |
| B3-3 | 권한을 서버가 확인 · 여러 대 | 답 경로의 확인 순서(404 → 403 → 409 → 조건부 갱신), 받는 사람에게만 view/알림, DB 상한, 메모리 상한을 믿지 않음 · 서버 장애가 적혀 있다(B2-1 은 따로) | ✅ | — |
| B3-4 | design 형식 | ADR 머리말 · 결정마다 「선택하지 않은 안」 · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 대 절이 있다. classDiagram 에는 아직 없는 `handoverIntent.js` · `workAsReceiver` 가 있다 | ⚠️ | 구현 뒤 4.1 에서 실제 이름으로 맞춘다 |
| B3-5 | SQL 번호 · 문서 | `server/sql/082_handover_intents.sql` 은 두 번 돌려도 안전하다. 081 은 열린 가지가 쓴다고 적혀 있다. 새 환경 변수는 없다 | ✅ | — |
| B4-1 | 요구와 설계가 맞음 | 요구 10개가 결정 1–7 · 그림 · tasks 1.x–3.x 에 대응한다. 「물어보기」 조건부 `asked` · 되돌리기, 원장 상태(executed/rejected)가 적혀 있다 | ✅ | — |
| B4-2 | 단계 길이 | 프롬프트는 단계를 「40자 안쪽」으로 쓰게 하고, 스펙 · 결정 1 은 120자에서 자른다. 서로 어긋나지는 않는다 | ✅ | — |

## 고칠 것
1. **(A1-3) 팀 어시스트에서 빼는 범위가 너무 넓습니다.** 「공유 줄은 팀 어시스트를 거치지 않는다」가 kind share 전체를 뺍니다. 그러면 방 메시지에 산출물을 붙여 보낸 부탁(그룹 방 포함, `routes/team.js:268`)은 팀 어시스트 카드도 이 카드도 받지 못합니다. 빼는 범위를 이 판정이 읽은 공유 줄(1:1 · `POST /team/share`)로 좁혀 요구와 design 결정 3 에 적어야 합니다.
2. **(B2-1) 기존 제안 경로로 Handover 행을 시작 · 닫을 수 있습니다.** `/team/suggestions/:id/start` · `dismiss` 를 거치면 409 검사 · 원장 · 단계 없이 시작됩니다. 또 `runAs` 의 진행 줄이 준 사람에게도 갑니다. 기존 경로가 Handover 행을 거절하게 하고, `runAs` 를 Handover 행에 맞게 바꾸는 방법(받는 사람에게만 보내는 진행 줄, 지시에 붙는 단계)을 design 에 적어야 합니다.
3. **(B3-2) 스킬 문서가 스펙과 반대로 말합니다.** `skills/handover-intent/SKILL.md` 가 「언어마다 한 번 읽기」 · 「띄운 카드 수로 상한」이라고 씁니다. 받는 사람마다 따로 읽기 · 읽은 횟수로 사람별 · 회사별 상한을 세는 스펙에 맞게 고쳐야 합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 3 · 물을 것 0

<!-- spec-check · 2026-12-10 11:16 · 단계 all · 모델 opus · 5478초 · docs=ccf95423f35712e7 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
