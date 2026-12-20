# 검증 — followups-doc-code-gaps (2026-12-20 16:55 · 단계 A+B)

## 요약
proposal · 델타 둘(새 스펙 `followup-habits`, `project-room` MODIFIED) · design · tasks를 읽었습니다. 바뀐 코드도 함께 봤습니다: `followups.js` · `build.js` · `timers.js` · `ways.js` · `projectNote.js` · `judge.js` · `FollowupList.vue`. 문서와 코드가 다른 다섯 곳은 코드와 스펙에서 대체로 맞춰졌습니다. 다만 design 결정 1에 적힌 상시 지시 문턱(0.5)이 스펙 · 코드(0.8)와 다릅니다. 문서와 코드의 차이를 고치는 change에 새 차이가 생긴 것이라 ❌ 하나로 셉니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 상시 지시 확신 문턱이 문서마다 다름 | design.md 결정 1은 「확신 0.5 이상일 때만 지시」. 스펙 `followup-habits` 「직접 말한 습관은 바로 기억한다」는 「확신 0.8 이상」. 코드 `followups.js:102`는 `HABIT.ruleBar` 0.8 | ❌ | design 결정 1을 0.8(`ruleBar`)로 고치고, 0.5는 `pickClass` 에만 쓴다고 적기 |
| A1 | proposal과 델타 | proposal의 다섯 항목(정규식 → 판정, 없는 스펙, 21행, 지운 흔적, 공개 끔)이 델타 · design 표와 하나씩 맞음. 「스펙 쪽 기본」 · 「기본은 쓰지 않음」도 그대로 따름 | ✅ | — |
| A1 | 기다리는 시간 「8초까지」 | 스펙 「말의 뜻은 모델이 읽는다」는 「한 번 읽는 데 8초까지」. 그런데 `judge.js:121`은 「for the server and the LLM each」, 129–136행은 판정 서버가 시간 초과되면 빠른 모델로 다시 물음. 그래서 최악은 약 16초 | ⚠️ | 스펙 · design에 「판정 서버 8초 + 대신 묻는 모델 8초」로 적거나, 두 번째 시도에 남은 시간만 주기 |
| A2 | 시나리오 | 새 스펙의 요구 6개에 모두 시나리오가 있음. 빈 상태 · 권한 없음(404) · 지운 습관에 남은 카드 · 100개 한도 · 다른 사람의 「응」 · 모델이 못 읽음까지 있음 | ✅ | — |
| A2 | 지운 습관의 「회사에 공유할까요」 카드 | `removeHabit` 은 `followup` 카드만 닫음(`followups.js:402`). `habit-share` 카드는 열린 채로 남고, `answerShare`(`ways.js:48`)는 지운 흔적도 읽어 공유 행을 만듦. 후보 목록(`waysFor:81`)에서는 빠지지만, 그래프의 `Way` 노드는 `syncWay` 가 불릴 때까지 남음 | ⚠️ | 지울 때 그 습관의 `habit-share` 대기 카드도 닫고 `syncWay` 를 부르기. 아니면 design에 「그대로 둔다」고 까닭과 함께 적기 |
| A2 | 직접 말해 되살린 흔적의 묻는 말 | 흔적은 `ask=null`. `readRule` 로 되살릴 때 `ask` 를 다시 만들지 않아(`followups.js:373`) 미리 정해 둔 문장(`fallbackClause`)으로 물음. 카드에서 받아 되살리는 길(`recordPair` explicit)은 다시 만듦 | ⚠️ | 두 길을 같게 맞추거나, 다르게 두는 까닭을 위임 판단으로 적기 |
| A3 | 지연 · 비용 | 메인 채팅의 모든 말에 판정이 한 번 더 붙음. 에이전트를 부르기 전에 차례로 기다림(`agent.js:961-988`). design 「대가」에 적혀 있음 | ⚠️ | `readAnswer` 와 나란히 돌리는 등 기다림을 줄일 방법 검토(위임 판단으로 남아 있음) |
| A3 | 개인정보 | 흔적에 사람이 한 말이 그대로 최대 100개 남음. 화면 안내 문구가 있고(`FollowupList.vue:23`, 영어 i18n 포함), design 결정 4 「대가」에 적혀 있음 | ⚠️ | 운영 문서에 보존 범위를 적으면 좋음 |
| A3 | 여러 사용자 · 회사 · 서버, 설정 | 행은 `tenant_id` × `user_id`. 흔적 정리는 그 사람 몫만 함. 새 환경 변수 없음(`PRO_FOLLOWUP_MIN_SEEN` 은 이미 `.env.example:360`) | ✅ | — |
| A4 | MODIFIED가 원래 요구를 다 옮겼는가 | `project-room` 「중간에 바꾼 방향…」 · 「계획은 안전하게…」의 본문 · 기존 시나리오(1개 · 5개)를 모두 옮기고, 「20개」만 「지금 것과 그 앞의 20개」로 바꿈. 같은 스펙 「프로젝트 계획」의 「그 앞의 20개가 이력」과도 맞음 | ✅ | — |
| A4 | 다른 스펙과의 관계 | `room-rules` 목적(정규식 · 하드코드로 뜻을 가리지 않음)과 「프로젝트 방의 상시 지시는…」이 가리키던 `followup-habits` 가 이제 있음. `agent-browser` 의 `habit_off`(100개)와 한도를 같게 둔 것은 인용으로 맞음 | ✅ | — |
| A4 | 범위 밖으로 둔 같은 차이 | `project-room` 「마일스톤은…」의 「그 앞의 행 20개」와 코드(지금 것 포함 20행)가 다름. design 결정 3 · 범위 밖에 적혀 있음 | ⚠️ | 뒤따를 일로 등록 |
| A5 | 열린 다른 change | `openspec/changes/*` 에 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 판정 도우미 재사용 | `judged()` 가 기존 `judge.js judge()` 를 감쌈(`tokens`, `timeoutMs`). 같은 말 판정(`sameHabit`)은 기존 `oddsOf` 를 그대로 씀 | ✅ | — |
| B1 | 흔적 저장 | 새 테이블 없이 기존 `pro_followups.state` 칸을 씀. 설정은 `service.js habitSettings()` 한 곳에서만 읽음(`build.js:297`, `timers.js:98`) | ✅ | — |
| B2 | 상태를 다루는 곳 · 책임 | `state <> 'removed'` 가 읽는 모든 곳에 들어감: 목록 · `ofClass` · `habitOf` · `setHabit` · 다시 묻지 않기 · `routineOffer` · `build.js:317` · `waysFor:81`. `answerShare` 만 빠졌는데, design에 「그대로」라고 적혀 있음(위 A2) | ✅ | — |
| B2 | `off` 의 물러남 | `retireHabitRoutines` 는 범위가 `role:` 인 길만 `gone` 으로 바꿈(회사 타이머는 남음). 실제 그래프로 다시 세는 시험은 「하지 않은 시험」으로 적혀 있음 | ⚠️ | 그래프 DB가 있는 통합 시험을 뒤에 추가 |
| B3 | 뜻을 정규식 · 낱말로 읽는 코드 | `RULE_WORDS` · `maybeRule` · `CLASSES[].word` 는 `server/lib` 에 남아 있지 않음. 남은 정규식은 `sameWords`(띄어쓰기 · 문장 부호), `classOf`(확장자), `askClause` 의 끝 「?」 형식 확인으로 모두 구조 판정 | ✅ | — |
| B3 | design 형식 | ADR 머리말 · 그림 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대」 절이 있음. 하지만 sequenceDiagram은 지도 셈 하나뿐이고 주 흐름(상시 지시 · 배움)은 flowchart임. 결정 2 · 3 · 5에는 「고르지 않은 안」이 없음(`config.yaml:33-34`) | ⚠️ | 배움 흐름의 sequenceDiagram을 더하고, 결정마다 「고르지 않은 안」 한 줄 넣기 |
| B3 | 여러 대 | 지도 셈의 중복 방지가 서버 메모리 `running` 이라 여러 대면 겹칠 수 있음. design에 「다음 셈이 바로잡는다」로 적혀 있음 | ⚠️ | 원래 있던 구조라 범위 밖. 그대로 둬도 됨 |
| B4 | 설계와 요구 | design 머리말은 `project-room`(ADDED)이라 했지만 델타는 MODIFIED | ⚠️ | 머리말을 MODIFIED로 고치기 |
| B4 | 나머지 | 21행(`projectNote.js:405` `rowsKept`) · 흔적 · 100개 한도 · `off` 에서 쓰지 않음(`timers.js:98`)이 스펙 요구와 하나씩 맞음 | ✅ | — |

## 고칠 것
1. design.md 결정 1의 「확신 0.5 이상일 때만 지시」를 스펙(「직접 말한 습관은 바로 기억한다」 0.8)과 코드(`HABIT.ruleBar` 0.8, `followups.js:102`)에 맞게 고칩니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-20 16:55 · 단계 all · 모델 opus · 123초 · docs=5fe2a37e9a7234f9 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
