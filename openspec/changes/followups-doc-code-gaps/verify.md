# 검증: followups-doc-code-gaps (2026-12-20 16:08 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(새 `followup-habits` ADDED, `project-room` MODIFIED 2건) · design · tasks를 읽었습니다. 바뀐 코드(`server/lib/followups.js`, `ontology/build.js`, `ontology/timers.js`, `projectNote.js`, `FollowupList.vue`)도 함께 확인했습니다. 원칙을 어기거나 기존 스펙과 부딪치는 곳은 찾지 못했습니다. 주의할 점은 다섯 가지입니다.
- design 머리말은 project-room을 「ADDED」라고 적었는데, 실제 델타는 MODIFIED입니다.
- 상시 지시 읽기가 메인 채팅의 모든 말 앞에서 모델을 한 번 더 부르고, 그 응답을 기다립니다.
- 스펙의 「8초」는 판정 서버와 LLM에 각각 걸리는 한도라서, 최악이면 8초를 넘습니다.
- 회사 설정을 읽다 실패하면 기본값 `threshold`로 처리합니다. 실패해도 그래프에 쓰는 쪽으로 열린 구조입니다.
- 지운 습관에도 사람이 한 말이 원문 그대로 남습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 다섯 항목과 스펙 델타의 대응 | proposal 「해석한 의도」 1~5 ↔ followup-habits 「말의 뜻은 모델이 읽는다」 · 「…지운 습관은 다시 배우지 않는다」 · 「개인 습관을 회사 지도에 쓰는 것은 회사 설정을 따른다」, project-room 「중간에 바꾼 방향…」 | ✅ | — |
| A1 | design 머리말과 델타 종류가 다름 | design.md:5 「project-room(ADDED 「프로젝트 원칙의 기록은 지금 것과 그 앞의 20개만 남는다」)」 ↔ 델타는 `## MODIFIED` 2건이고 그런 이름의 요구는 없음 | ⚠️ | design 머리말을 「MODIFIED 「중간에 바꾼 방향은…」 · 「계획은 안전하게…」」로 고친다 |
| A1 | 「한 번 읽는 데 8초까지」와 실제 대기 시간 | followup-habits 「말의 뜻은 모델이 읽는다」 ↔ `server/lib/judge.js:121,127-136`: `timeoutMs`가 판정 서버와 LLM에 각각 걸려 최대 약 16초 | ⚠️ | 스펙을 「판정 서버 · 모델 각 8초」로 고치거나, 두 단계를 합한 한도를 둔다 |
| A1 | proposal 5의 「또는 스펙을 실제대로」가 열려 있던 부분 | design 결정 5에서 「쓰지 않음」으로 정함. 스펙도 같음 | ✅ | — |
| A2 | 요구마다 시나리오가 있음 | followup-habits 요구 6개 모두 Scenario 있음. 지운 뒤 남은 카드 · 자동 루틴 · 한도 · 404 · 다른 사람의 「응」 포함 | ✅ | — |
| A2 | 모델이 없거나 시간 초과일 때 | 「…시간 초과 · 오류 · 모델이 없는 경우는 상시 지시가 아닌 것으로 본다」, 결과물 둘일 때는 첫째 종류 | ✅ | — |
| A2 | 지우기와 배우기가 동시에 일어날 때 | `removeHabit`과 `recordPair`가 같은 행을 동시에 다루는 경우의 시나리오 없음. 코드는 `state <> 'removed'` 조건 update라 대체로 안전함 | ⚠️ | 여러 대 절에 한 줄 적으면 충분 |
| A3 | 성능: 메인 채팅의 모든 말에 모델 호출이 하나 늘어남 | `server/lib/agent.js:986-988` `habitTold()` → `isRuleSaid` → `judge()`. 에이전트 앞에서 막히는 길이고, design 「대가」에 적혀 있음 | ⚠️ | 운영 지연(p50/p95)을 재서 기록한다. 필요하면 에이전트 시작과 나란히 읽는 안을 다음 change로 |
| A3 | 개인정보: 지운 습관 흔적에 원문 `action`이 남음 | followup-habits 「…지운 습관은 다시 배우지 않는다」, design 결정 4 「대가」, 화면 안내 `FollowupList.vue:23`. PO 승인 항목(proposal 4) | ⚠️ | 계정을 지울 때 `pro_followups` 흔적도 지워지는지 확인 못 함. 확인해서 스펙에 한 줄 적는다 |
| A3 | 권한: 남의 습관 · 지운 습관은 404, 서버가 확인함 | `followups.js:391,398` `user_id=$2 and state <> 'removed'`, `habitOf:304` | ✅ | — |
| A3 | 설정 · 문서 | 새 환경 변수 없음. `PRO_FOLLOWUP_MIN_SEEN`은 `server/.env.example:360`에 이미 있음. 영어 문구는 `src/i18n/ko-en.json:243` | ✅ | — |
| A4 | room-rules가 가리키던 스펙이 이제 있음 | room-rules 「프로젝트 방의 상시 지시는 습관보다 방 판정이 먼저 읽는다」(spec `followup-habits`) ↔ 새 「직접 말한 습관은 바로 기억한다」가 그 요구를 역참조함 | ✅ | — |
| A4 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | project-room 원본 359-366 · 384-418과 델타를 대조함. 바뀐 곳은 「20개」→「지금 것과 그 앞의 20개, 21행」, 시나리오 1개 추가, 마지막 bullet 문구뿐이고 나머지 bullet · 시나리오는 그대로 | ✅ | — |
| A4 | 「프로젝트 계획」 요구와 개수가 맞는가 | project-room 「프로젝트 계획 — …」 「가장 최근 행이 계획이고, 그 앞의 20개가 이력」과 일치 | ✅ | — |
| A4 | 브라우저 습관의 되돌린 줄과 한도가 같은가 | project-room PP-U-23 「되돌린 습관은 사이트와 글로 100개까지」, agent-browser 「설정 › 습관」 ↔ `REMOVED_KEEP = 100` | ✅ | — |
| A4 | 마일스톤 목록에도 같은 개수 차이가 남음 | `projectMilestones.js:42,583`. design 「범위 밖」에 까닭과 함께 적힘 | ⚠️ | 후속 change로 등록 |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md`에는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 판정을 새로 만들지 않고 기존 `judge.js`를 다시 씀 | `followups.js:39-45` `judged()` → `judge({tokens:600})`. `oddsOf`(decide.js)도 그대로 씀 | ✅ | — |
| B1 | 흔적용 새 테이블 · 칸 없이 기존 `state`에 값만 더함 | `pro_followups.state`, `followups.js:398`. design 결정 4 「고르지 않은 안」 | ✅ | — |
| B1 | 회사 설정은 읽는 곳이 하나 | `service.js:163 habitSettings()` ← `build.js:297 habitPublishOff()` ← `timers.js:98` | ✅ | — |
| B2 | 회사 자체의 타이머 · 흐름에서 나온 일은 건드리지 않음 | `staleRoutineTriggers`는 `scope` `role:`만 다룸(`build.js:303`). `writeTimers`는 `source='timer'`만 다룸(`timers.js:84`). 회사 타이머는 `source:'told', scope:'company'`(`timers.js:162`) | ✅ | — |
| B2 | 설정을 읽다 실패하면 `threshold`로 처리함 | `service.js:164` `.catch(() => [])` → `mode: 'threshold'`. `off`인 회사도 DB 오류가 나면 그래프에 쓰는 쪽. 다만 같은 셈의 습관 읽기도 `.catch(() => [])`라 실제로 쓰일 가능성은 낮음 | ⚠️ | `habitPublishOff`만큼은 읽기에 실패하면 `off`로 보게(닫힌 쪽으로) 한다 |
| B2 | 지운 습관이 다른 길로 되살아나지 않는가 | `autoRoutine`→`recordPair`가 null을 돌려줌(`:251-253`). `routineOffer`는 카드로만 묻고 「네」일 때 `explicit:true`(`:264`). `ways.js:81` `f.state <> 'removed'`. 지울 때 대기 카드를 닫음(`:401-402`) | ✅ | — |
| B3 | 사람 말의 뜻을 정규식 · 낱말로 읽는 코드가 없음 | `RULE_WORDS` · `maybeRule` · `CLASSES[].word` 모두 사라짐(Grep 결과 0건). 남은 정규식은 `sameWords`(공백 · 부호를 지우는 신원 대조), `/\?$/`(모델 출력의 형식 검사), UUID 검사, 확장자 `classOf`. 모두 구조 판단 | ✅ | — |
| B3 | 여러 사용자 · 여러 회사 · 여러 대 | 상태는 Postgres 행(회사 × 사람)에만 있음. 메모리 `started` Map은 시간 재기 임시 값. 지도 셈 `running`은 서버 한 대 안에서만 잠그는 점이 design 「여러 사용자 · 여러 대일 때」에 적혀 있음(기존 한계) | ⚠️ | 지도 셈의 여러 대 잠금은 기존 한계. 늘릴 때의 방법(DB 임대)을 한 줄 더하면 좋음 |
| B3 | design 형식 | ADR 머리말 · Decisions마다 「고르지 않은 안」 · classDiagram · 「배포 변화 없음」 · 여러 대 절이 있음. sequenceDiagram은 지도 셈 하나뿐이고, 주 흐름(상시 지시 · 배우기)과 실패 길은 flowchart로만 그림 | ⚠️ | config.yaml:34대로 주 흐름과 실패 길(시간 초과 → 지시 아님, 흔적 → null)을 sequenceDiagram으로 더한다 |
| B4 | 설계와 요구가 일치함 | 결정 1~5 ↔ 스펙 요구가 하나씩 대응함. 코드도 같음(`isRuleSaid:97`, `pickClass:51`, `removeHabit:395`, `habitRoutines:312`, `syncSchedule:98`, `rowsKept:405`) | ✅ | — |
| B4 | 시험 · 작업이 남음 | design 「하지 않은 시험」: off에서 실제 그래프를 다시 세는 흐름은 시험하지 않음. tasks 5.2(spec-check · 영상 · 검수 요청)는 아직 체크 안 됨. 모델 평가 점수(규칙 90% · 종류 85%) 결과는 문서에 없음 | ⚠️ | 오케스트레이터가 평가를 돌린 뒤 점수를 design 「결과」에 적는다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 16:08 · 단계 all · 모델 opus · 127초 · docs=3bdbdbbe5caabf43 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
