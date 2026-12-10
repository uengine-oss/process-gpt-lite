# 검증 — agent-memory-from-runs (2026-12-10 22:51 · 단계 A+B)

## 요약
proposal, 델타(`local-agents` MODIFIED 2 · ADDED 4), design, tasks를 읽고 기존 스펙(`local-agents` 원문, `room-rules`, `away-auto-reply`)과 코드(knowhow · decide · taskdef · policy/pdp · catalog · pcTools · projectNote · projectPrinciple · chat · run.js)에 맞대어 봤습니다. 22:48 검증의 ❌(`local.learn` 이 시나리오 정책으로 분류되는 문제)는 고쳐졌습니다. design 결정 6에 제외 목록에 넣는다는 내용이 있고, AMR-U-20과 tasks 2.1 완료 기준도 생겼습니다. 새 ❌는 없습니다. 남은 것은 ⚠️ 몇 개입니다. 「배운 것」이 서버 단계 실행의 2,000자 자르기에 잘릴 수 있는 점, 임대 2분의 근거가 실제 판정 함수와 다른 점, 그래프에 쓰는 두 번째 길(`addLesson`)입니다. 물을 것 두 개(Q1 · Q2)는 아직 답이 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 넷(①~④)과 델타 ADDED 넷 · MODIFIED 둘이 서로 맞음. 정책 기본값 켬, 읽지 못하면 닫힌 쪽, 원칙 도구는 정책 밖이라는 내용이 proposal · spec · design 모두에서 같음 | proposal 「What Changes」 · 「위임 판단」 ↔ spec.md · design 결정 2 · 6 | ✅ | — |
| A1 | 「앞 줄을 바꾸는」 후보는 반영 직전 다시 읽기가 실패하면 「새 줄로 넣는다」. 사람은 「그 줄을 바꿈」을 눌렀는데 옛 줄과 새 줄이 함께 남는다. 「판정을 받지 못한 경우는 보장 밖」이라는 단서가 있어 모순까지는 아님 | ADDED 「일의 「배운 것」은 겹치지 않고…」 「반영 직전 다시 읽기」 | ⚠️ | 바꿀 줄이 아직 그대로 있으면 그 줄을 바꾸고, 없으면 409 `moved` 로 정해 적기 |
| A1 | 「한 턴 3개」는 CLI 길에만 있고 `room-rules` 의 서버 에이전트 길에는 없음. 그런데 proposal ①은 「규칙은 room-rules 와 같다」고 함 | ADDED 「채팅의 내 PC 실행도 같은 도구로…」 ↔ `room-rules` 「원칙에 넣을지는 일하는 에이전트가 그 턴에서 판단한다」 | ⚠️ | CLI 길에만 둔 상한임을 위임 판단으로 까닭과 함께 적기 |
| A2 | 시나리오가 갖춰짐: 같은 뜻 · 바꿈 · 가득 참 · 동시 반영(다른 후보 · 같은 후보) · 바꿀 줄 바뀜 · 반영 도중 서버 멈춤 · 판정 실패 · 403 · 같은 호출 두 번 · 이전 판 앱 · 정책 끔 · 정책 읽기 실패 · `PRO_SCENARIOS=off` | spec.md AMR-U-01~20, F-AMR-01 · 02 | ✅ | — |
| A2 | 빈 상태: 「배운 것」이 0줄일 때 겹침 판정(보기 「새것」 하나)을 건너뛰는지 정해져 있지 않음 | ADDED 「겹침 판정」 | ⚠️ | 0줄이면 판정 없이 「새것」으로 둔다는 한 줄과 시나리오 더하기 |
| A3 | 「배운 것」 한 줄의 글자 수 상한이 없음(입력 2,000자 · 기억 1,200자까지 후보가 됨). 서버 doc-draft 단계는 `instruction` 을 2,000자에서 자름. 정의 끝에 붙는 「## 배운 것」과 교훈 안내가 잘려 서버 실행에 닿지 않을 수 있음. tasks 4.1의 네 길에도 이 길이 없음 | `server/lib/ontology/run.js:552` · `server/lib/localAgents/knowhow.js:28,75` ↔ ADDED 「「배운 것」은 앞선 실행의 교훈으로 준다」 · AMR-U-07 | ⚠️ | 반영하는 줄에 글자 수 상한을 두거나, 자를 때 「배운 것」 절을 지키라는 요구 · 시험을 더하기. tasks 4.1에 doc-draft 길 넣기 |
| A3 | 권한은 모두 서버가 확인함(반영은 담당자 · 관리자 403, 원칙은 주인만, 정책은 관리자). 원장에는 개수만 남기고, 정책을 읽지 못하면 닫힌 쪽. `PRO_LOCAL_LESSONS_MAX` 는 기본값 · 범위와 함께 문서에 적음(tasks 8.1). 390px · 밤 테마 · 영어도 다룸 | ADDED 넷 · tasks 6.3 · 8.1 | ✅ | — |
| A4 | MODIFIED 두 요구가 원문을 빠짐없이 옮김. 바뀐 곳은 셋뿐: 정책 · 겹침 연결, 여섯 번째 도구 · 열쇠 범위(「…제안만 할 수 있다」를 넓힘), LA-PP-01의 「다섯 도구」→「앱의 도구」 | `openspec/specs/local-agents/spec.md:97` · `:608` ↔ 델타 | ✅ | — |
| A4 | 원칙 판단 기준은 `room-rules` 를 인용만 함(위임 판단). 넣지 않는 실행(메인 채팅 · 함께하는 사람 · 넘겨받은 일)은 `room-rules` 「…서버가 만든 턴 · 예약 · 루틴 · 습관…은 넣지 않고」와 맞음. 내 PC 채팅 실행을 시작하는 곳은 사람의 입력창(`server/index.js:871`)과 넘기기(`handoff.js`)뿐이라는 것도 확인함 | `room-rules` spec 220~231행 · `server/lib/localAgents/chat.js:308-347` | ✅ | — |
| A4 | 「기록 · 허용 정책은 일치할 때만 허용」 방식이 `away-auto-reply` 「설정 › 정책에 동작 `context.away_reply` 의 정책 둘…」과 같음. 차이: 그쪽은 처음 들어갈 때 꺼짐이고 이쪽은 켬. 까닭(지금 동작 유지)이 적혀 있음 | `openspec/specs/away-auto-reply/spec.md:181` ↔ ADDED 「내 PC 실행에서 배운 것을 모을지…」 | ✅ | — |
| A5 | `edge-step-condition` 도 `server/lib/ontology/run.js` 를 고치지만, 그쪽은 스냅샷 · 간선(procGraph · withRequirements)이고 이쪽은 넘기는 글. 스펙은 겹치지 않고, design 머리말에 병합 순서 확인이 적혀 있음 | `openspec/changes/edge-step-condition/proposal.md:32` · tasks 3.4 ↔ design 머리말 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 이미 있는 것을 다시 씀: 판정 `decide.js` choose, 정책 `policy/catalog.js` · `pdp.js` · `pro_policy_decisions`(away-reply 방식), 열쇠 `pcTools.js` mintToken · access, 원칙 `projectNote.js` addPrinciple, 도구 설명 `projectPrinciple.js` toolDef. 새 테이블 · SQL 없음 | 각 경로에서 함수가 있는 것을 확인함 | ✅ | — |
| B1 | 새 `addLesson`(직접 cypher)이 `saveDefinition` 과 따로 쓰는 두 번째 길이 됨. `saveDefinition` 은 `skills` · `checkpoints` · `outputs` · `autonomy` 도 함께 고치는데, 새 길은 이를 놓칠 수 있음(`foldOne` 은 checkpoints 만 다시 씀) | `server/lib/ontology/taskdef.js:361-372` · `:397-408` | ⚠️ | `saveDefinition` 에 「읽은 글이 그대로일 때만」 선택 인자를 더해 한 길로 두기 |
| B2 | 후보 임대 2분의 근거 「다시 읽기 최대 8초 × 3」이 실제 함수와 다름. `choose` 는 확률을 못 얻으면 JSON 으로 다시 묻고 30초까지 기다리므로, 한 번에 약 38초 · 세 번이면 약 114초로 임대에 거의 닿음. 줄이 사라지지는 않지만(비교 후 쓰기) 두 서버가 함께 「반영 중」일 수 있음 | `server/lib/decide.js:95`(`jsonTimeoutMs = 30000`) ↔ design 결정 3-1 | ⚠️ | 다시 읽기에 `jsonTimeoutMs` 를 짧게 넘기거나, 임대를 실제 최악 시간에 맞추기 |
| B2 | 정책 분류 문제는 고쳐짐: `isScenarioPolicy` 제외 목록에 `local.learn` 을 넣고, 이미 있는 회사에도 카탈로그 새 항목이 들어감(`policiesOf`) | `server/lib/policy/pdp.js:26-44` ↔ design 결정 6 · AMR-U-20 | ✅ | — |
| B2 | 후보 잡기 · 마무리를 맡은 id 로 조건부 갱신해, 지금 코드의 「상태 확인 뒤 쓰기」 경합을 고침. 같은 상태를 두 곳에서 다루지 않음. 지도 화면의 직접 저장이 이기는 점은 Risks 에 적혀 있음 | `knowhow.js` decide · design 결정 3 · Risks | ✅ | — |
| B3 | 그림 형식을 지킴: classDiagram 둘, 실패 길이 들어간 sequenceDiagram 둘, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절. 뜻은 모델 판정이고 낱말 · 정규식 · 유사도 · 임베딩 문턱은 MUST NOT. 제목 줄 · 도구 이름(`isPrincipleTool`) 확인은 구조 확인 | design 「그림」 · 결정 3 · 5, `projectPrinciple.js:42` | ✅ | — |
| B3 | 원칙 쓰기의 차례(호출 한 번 · 한 턴 3개 · 안내 한 번)가 한 서버 메모리의 방 단위 줄에 기댐. 한 대 운영이라는 사실과, 늘릴 때 advisory lock 으로 옮긴다는 점이 위임 판단으로 적혀 있음 | `server/lib/projectNote.js:506-514` · design 「여러 사용자」 · Risks | ⚠️ | 늘릴 때 할 일을 작업 보드에 남기기 |
| B3 | 판정 도중 서버가 멈추면 그 실행의 후보를 잃음(지금과 같음). Risks 에 받아들인다고 적혀 있고, 이어받기는 나중 일로 둠 | design 「파드 장애(판정 도중)」 | ⚠️ | 유실 지표를 「지켜볼 것」에 더하기 |
| B4 | 요구마다 tasks 가 이어짐: 2.x 정책, 3.x 겹침 · 반영, 4.1 교훈 안내, 5.x 원칙 도구, 6.x 화면, 7.x 시험(평가 세트 AMR-E-01 포함), 8.1 설정 문서. 설계가 요구에 없는 일을 하지 않음 | tasks.md ↔ spec.md | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. (proposal Q1) 내 PC **채팅** 실행에도 회사 스킬을 줄까요?
   - 안 A: 이번에는 빼고 따로 change 로 한다(문서의 추천).
   - 안 B: 이번 change 에 넣어, 원칙 도구와 함께 채팅 실행에도 회사 스킬을 준다. 범위와 PC 로 가는 회사 자료가 늘어납니다.
2. (proposal Q2) Lite 밖에서 사람이 직접 돌린 CLI 세션도 모을까요?
   - 안 A: 모으지 않는다. Lite 가 시작한 실행에서만 배운다(문서의 추천).
   - 안 B: 훅 · OTLP 로 모은다. 사람 PC 의 수집 범위와 동의 절차를 새로 정해야 합니다.

판정: 고칠 것 0 · 물을 것 2

<!-- spec-check · 2026-12-10 22:51 · 단계 all · 모델 opus · 131초 · docs=809d87c206f49651 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
