# 검증 — followups-doc-code-gaps (2026-12-20 16:57 · 단계 A+B)

## 요약
읽은 문서는 proposal, 델타 둘(새 스펙 `followup-habits`, `project-room` MODIFIED), design, tasks입니다. 바뀐 코드 `followups.js` · `build.js` · `timers.js` · `service.js` · `ways.js` · `projectNote.js` · `agent.js` · `routes/followups.js`도 직접 확인했습니다. 다섯 곳의 차이는 코드와 스펙에서 맞춰졌습니다. 앞선 검증의 ❌(상시 지시 문턱 0.5 대 0.8)는 design 결정 1에서 0.8로 고쳐졌습니다.

남은 것은 모두 ⚠️입니다. 가장 중요한 것은 셋입니다. 첫째, 지도 셈에서 습관이 하나도 남지 않으면 이전 역할 루틴이 물러나지 않습니다. 둘째, `habit_publish` 를 읽다가 실패하면 `threshold` 로 열린 채 동작합니다. 셋째, 상시 지시 판정의 실제 모델 평가를 아직 돌리지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 델타 · design | proposal의 다섯 항목이 design의 표(1~5) · 델타와 하나씩 맞음. 「스펙 쪽 기본」(21행)과 「기본은 쓰지 않음」(off)도 그대로 따름 | ✅ | — |
| A1 | 상시 지시 문턱 | design 결정 1 · 스펙 「직접 말한 습관은 바로 기억한다」 · `followups.js:102` `HABIT.ruleBar` 가 모두 0.8. `pickClass` 만 0.5 | ✅ | — |
| A1 | 「한 번 읽는 데 8초까지」 | 스펙 「말의 뜻은 모델이 읽는다」는 8초. `judge.js:121·130·136` 은 같은 `timeoutMs` 를 판정 서버와 대신 묻는 LLM에 따로 줌. 그래서 판정 서버가 매달리면 최악 약 16초 | ⚠️ | 스펙을 「서버 8초 + 모델 8초」로 고치거나, 두 번째 시도에 남은 시간만 주기 |
| A2 | 시나리오 | 새 스펙의 요구 6개에 모두 시나리오가 있음. 권한 없음(404) · 지운 뒤 남은 카드 · 100개 한도 · 모델이 못 읽음 · 다른 사람의 「응」 · off에서 물러남까지 있음 | ✅ | — |
| A2 | 지운 습관의 「회사에 공유할까요」 카드 | `removeHabit` 은 `followup` 카드만 닫음(`followups.js:402`). `answerShare` 는 흔적을 걸러내지 않고 읽음(`ways.js:48`). 다만 후보 목록에서는 빠짐(`ways.js:81`). design 결정 4에 「그대로」라고 적혀 있음 | ⚠️ | 지울 때 `habit-share` 대기 카드도 닫으면 깔끔함 |
| A2 | 직접 말해 되살린 흔적의 묻는 말 | `readRule` 으로 되살리면 `ask` 가 null로 남아 미리 정한 문장으로 물음(`followups.js:373`). 카드 「네」 길(`recordPair` explicit, `:161`)은 `ask` 를 다시 만듦 | ⚠️ | 두 길을 맞추거나 「위임 판단」으로 적기 |
| A3 | 지연 · 비용 | 메인 채팅의 모든 말이 에이전트 전에 판정을 한 번 더 기다림(`agent.js:961-988`). design 결정 1 「대가」에 적혀 있음 | ⚠️ | 배포 뒤 판정 시간 · 비용을 지켜보기 |
| A3 | 개인정보(흔적에 남는 말 원문) | 지운 습관의 `action` 원문이 사람마다 100개까지 남고, 완전히 지우는 길은 없음. design 「대가」와 화면 안내에 적혀 있고, 브라우저 `habit_off` 와 같은 선례임 | ⚠️ | 운영 · 개인정보 문서에 보존 범위를 한 줄 적기 |
| A3 | 여러 사용자 · 회사, 설정 | 행은 `tenant_id` × `user_id`. 흔적 정리는 그 사람 몫만 함(`:405`). 새 환경 변수 없음(`PRO_FOLLOWUP_MIN_SEEN` 은 이미 `server/.env.example:360`). 지우기 · 켜기는 서버가 `user_id` 로 확인함(`routes/followups.js:15-16`) | ✅ | — |
| A3 | 품질 측정 | proposal 「What Changes」는 실제 모델 평가로 잰다고 함. 그런데 record.md는 「모델 평가는 아직」, tasks 5.2는 미완료. 하한(규칙 90%, 잘못 규칙 0건)을 뒷받침할 결과가 없음 | ⚠️ | 병합 전에 `server/eval/followupsClass/live.mjs` 결과를 e2e/results에 남기기 |
| A4 | MODIFIED가 원래 요구를 다 옮겼는가 | `project-room` 의 두 요구 「중간에 바꾼 방향은 계획의 바뀐 기록으로 남는다」 · 「계획은 안전하게 쓰이고 안전하게 고쳐진다」. 본문과 기존 시나리오(1개 · 5개)를 모두 옮기고 「20개」만 「지금 것과 그 앞의 20개」로 바꿈. 같은 스펙 「프로젝트 계획」(273행)의 「그 앞의 20개가 이력」과도 맞음 | ✅ | — |
| A4 | `room-rules` 와의 관계 | `room-rules` 목적(정규식 · 하드코드 금지)과 「프로젝트 방의 상시 지시는 습관보다 방 판정이 먼저 읽는다」가 가리키던 `followup-habits` 가 이제 있음. 새 스펙도 그 요구를 인용함 | ✅ | — |
| A4 | 범위 밖으로 둔 같은 차이 | `project-room` 마일스톤 목록(782행 「그 앞의 행 20개」)과 코드의 차이가 남음. design 결정 3 · 범위 밖에 적혀 있음 | ⚠️ | 뒤따를 change로 등록 |
| A4 | 스펙에 파일 경로 · 함수 이름 | 새 스펙에 `server/lib/followups.js` · `judge.js` · `FollowupCard.vue` · `oddsOf` 가 들어 있음. `config.yaml` rules.specs 위반이지만 기존 스펙 20개도 같은 꼴임 | ⚠️ | 아카이브 전에 관찰 가능한 말로 바꾸면 좋음 |
| A5 | 열린 다른 change | `openspec/changes/*` 에 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 판정 도우미 재사용 | `judged()` 는 기존 `judge.js judge()` 를 감쌀 뿐. 같은 일 판정은 기존 `oddsOf`, 설정은 `service.js habitSettings()` 한 곳에서 읽음 | ✅ | — |
| B1 | 흔적 저장 | 새 테이블 · 새 칸 없이 기존 `pro_followups.state` 를 씀. 한도 100은 브라우저 `habit_off` 와 맞춤. 다른 안은 design 결정 4 「고르지 않은 안」에 적혀 있음 | ✅ | — |
| B2 | 읽는 곳마다 흔적 빼기 | `state <> 'removed'` 가 들어간 곳: `listHabits` · `ofClass` · `routineOffer` · `habitOf` · 다시 묻지 않기 · `setHabit` · `build.js:317` · `ways.js:81` | ✅ | — |
| B2 | off에서 물러남 | `retireHabitRoutines` 는 범위가 `role:` 인 길만 `gone` 으로 바꿈. `writeTimers([])` 는 `source='timer'` 만 다룸. 회사 타이머(`source told`, 범위 회사, `timers.js:162`)는 남음 | ✅ | — |
| B2 | 마지막 습관을 지우면 지도에 남음 | `habitRoutines` 는 행 · 규칙 · 예약이 없거나 루틴이 0개면 먼저 끝남(`build.js:331`, `:339`). 이때 물러날 길을 고르지 않고 `tasks` 도 주지 않음. 그래서 회사의 마지막 습관을 지우면 이전 역할 루틴이 그래프에 남음. 스펙 「지운 습관은 … 회사 지도 셈 … 에서 빠진다」의 경계 경우 | ⚠️ | 비었을 때도 `retireHabitRoutines` 를 부르고 `tasks: []` 를 돌려주기. 원래 있던 구조라면 「범위 밖」으로 적기 |
| B2 | 설정을 못 읽으면 열린 채로 | `habitSettings()` 는 오류가 나면 `threshold` 를 돌려줌(`service.js:164-165`). `timers.js:98` 은 `.catch(() => false)`. off인 회사도 설정 읽기가 실패한 순간에는 그래프에 쓸 수 있음 | ⚠️ | 지도 셈 · 예약 길에서는 설정을 못 읽으면 쓰지 않기(닫힌 채로) |
| B3 | 뜻을 정규식 · 낱말로 읽는 코드 | `RULE_WORDS` · `maybeRule` · `CLASSES[].word` 가 없어짐. 남은 정규식은 모두 구조를 봄: `sameWords`(띄어쓰기 · 문장 부호), `classOf`(확장자), `askClause` 의 끝 「?」, UUID 형식(`followups.js:59,123,325,391,397`) | ✅ | — |
| B3 | 여러 대 · 상태 | 상태는 Postgres에만 있고 모델 읽기는 무상태. 지도 셈의 중복 방지(`running`)는 원래 있던 서버 메모리라 여러 대면 겹칠 수 있음. design 「여러 사용자 · 여러 대」 절에 적혀 있음 | ⚠️ | 원래 있던 구조라 범위 밖 |
| B3 | design 형식 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 절은 있음. 그러나 sequenceDiagram은 지도 셈 하나뿐이고, 주 흐름(상시 지시 · 배움 · 실패 길)은 flowchart임. 결정 2 · 3 · 5에는 「고르지 않은 안」이 없음(`config.yaml` design 규칙) | ⚠️ | 배움 · 상시 지시의 sequenceDiagram(시간 초과 길 포함)을 더하고, 결정마다 「고르지 않은 안」 한 줄 넣기 |
| B3 | 공개 저장소 | 사례 · 평가 파일에 이메일 · 비밀값 없음. 사례는 지어낸 말이고, 남은 옛 참조(`pgpt-pro_followup-habits`)는 CHANGELOG · 지난 e2e 기록뿐 | ✅ | — |
| B4 | 설계와 요구의 일치 | 21행(`projectNote.js:405` `rowsKept`, 정리와 기록 목록 둘 다) · 흔적 · 다시 배우지 않음 · 직접 말하면 복귀 · 404 · 카드 닫기 · off에서 쓰지 않음(`build.js:312`, `timers.js:98`)이 스펙 요구와 하나씩 맞음 | ✅ | — |
| B4 | design 머리말 | 머리말 「스펙」 줄은 `project-room`(ADDED …)인데 델타는 MODIFIED 두 요구임. 결과 절의 통합 시험은 「5건」, record.md는 「6」 | ⚠️ | 머리말을 MODIFIED로, 시험 수를 하나로 맞추기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 16:57 · 단계 all · 모델 opus · 146초 · docs=feeecb2b9a8e3a62 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
