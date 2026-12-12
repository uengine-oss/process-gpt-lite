# 검증 — router-short-answers (2026-12-12 20:01 · 단계 A+B)

## 요약
proposal · 스펙 델타(`turn-plan` ADDED 1 · MODIFIED 1) · design · tasks를 읽었습니다. 기존 `turn-plan` · `local-agents` · `project-room` · `mail-card-actions` · `chat-composer` 스펙과 바뀐 코드(`server/lib/agent.js` 의 reply · `replyOffered`, `server/lib/turnPlan.js` 의 `talk` · `held` · `answeredHere`)도 함께 대조했습니다.
- 뜻은 모델이 판단하고, 코드에는 구조 조건만 남아 있습니다. 실패하면 에이전트가 맡는 흐름도 기존 요구와 맞습니다.
- 다만 기존 요구 「완료된 답 위에 계획이 남고…」(SHALL)와 새 요구의 「답 위에 접힌 계획 줄은 없다」가 정면으로 부딪칩니다.
- design 에 꼭 있어야 하는 classDiagram 이 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 델타 일치 | proposal 「What Changes」(뜻으로 판단 · 애매하면 에이전트 · 「이거 PDF 로」 회귀) ↔ ADDED 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」 첫 두 항목 · 시나리오 둘 | ✅ | — |
| A1 | 언어 규칙이 애매함 | ADDED: 「사람이 쓴 말의 언어로 쓴다(한국어면 해요체, 영어 화면이면 영어)」. 영어 화면에서 한국어로 쓴 경우 규칙이 둘로 읽힙니다. 코드(`ARG_EN.answer`)는 영어 화면이면 늘 영어로 답합니다 | ⚠️ | 「영어 화면에서는 영어」처럼 우선순위를 한 문장으로 정하기(기존 「사람의 언어로 보여 주고…」와 맞추기) |
| A1 | talk 보류와 「4초 안에」 | MODIFIED 「메시지를 보내면 몇 초 안에…」: 4초 SHALL 과 talk 계획 보류(처리 방법 판단은 최대 6초)를 함께 둡니다. 예외 문장이 있어 모순은 아닙니다 | ✅ | — |
| A2 | 관찰 결과 · 시나리오 | ADDED 시나리오 7개: 인사 · 일 시키기 · 감사 · 프로젝트 원칙 · 파일 · 빈 답이나 늦음 · 영어 | ✅ | — |
| A2 | 잘못 답한 뒤 되살리는 길 | 일을 대화로 잘못 읽으면 그 일은 하지 않고 끝납니다. design 「비용」 절은 「사람이 다시 말하면 된다」라고 하고, 「더 자세히」 단추는 Non-Goal 입니다. 실제 모델 평가(잘못 답함 0)는 이 change 에서 돌리지 않았습니다(tasks 2.5) | ⚠️ | 평가 결과를 PR 전에 붙이기. 기준을 넘지 못하면 병합을 막는다고 tasks 에 적기 |
| A2 | 멈추기 · 같은 일을 두 번 | 기존 「처리를 시작하기 전에도 멈출 수 있다」가 그대로 적용됩니다(코드에서 reply 직전 `checkpoint`) | ✅ | — |
| A3 | 끄는 스위치 · 운영 설정 | 새 환경 변수가 없어 .env.example 도 손댈 필요가 없습니다. 다만 다른 앞단 기능에는 끄는 값(`PRO_FRONT_PLAN=off` · `PRO_PLAN_GUARD=off`)이 있는데, 이 기능은 잘못 답할 때 끌 방법이 없습니다 | ⚠️ | 「위임 판단: 끄는 스위치 없음, 까닭 …」을 design 에 적거나, 기본 on 인 스위치를 두고 문서에 적기 |
| A3 | 권한 · 개인정보 | 처리 방법 판단은 원래 읽던 맥락만 씁니다(공유 프로젝트의 이름표, 남의 비공개 카드 제외 — `project-room` PM-I-22). 시험 속 이름은 지어낸 것입니다 | ✅ | — |
| A3 | 휴대폰 · 영어 · 접근성 | F-RSA-01~05: 휴대폰 390 밤 · PC 1280 · 영어, 처리 주체 「바로 답」 / 「Answered here」 | ✅ | — |
| A4 | MODIFIED 가 원문을 다 옮겼는가 | `openspec/specs/turn-plan/spec.md` 「메시지를 보내면 몇 초 안에…」의 본문 6항목 · 시나리오 2개가 모두 남아 있고, 항목 1개 · 시나리오 1개가 더해졌습니다 | ✅ | — |
| A4 | 기존 SHALL 과 충돌 | `turn-plan` 「완료된 답 위에 계획이 남고, 각 단계의 결과가 보인다」: 「턴이 끝나면 … 「계획 N/M · 시간」 한 줄을 남겨야 한다(SHALL)」. 새 요구는 「답 위에 접힌 계획 줄은 없다」입니다. 예외 문장이 없습니다 | ❌ | 그 요구를 MODIFIED 로 넣어 「계획 없이 끝난 턴(바로 답 · 이어 간 턴의 계획 없음)은 줄을 남기지 않는다」를 더하기 |
| A4 | 용어 정의가 바뀜 | `turn-plan` Purpose: 「처리 방법 판단」은 「에이전트에게 맡길지, 다른 도구로 바로 처리할지 결정하는 모델 호출」입니다. 이제 직접 답도 합니다 | ⚠️ | 아카이브할 때 Purpose 의 정의를 고치기 |
| A4 | 다른 스펙과 맞는가 | `local-agents` 「채팅에서 고르는 에이전트」(내 PC 를 고르면 처리 방법 판단은 읽지 않음), `pcOffered` 와 같은 꼴의 제한, `mail-card-actions`(최근 메시지 맨 끝은 지금 메시지), `project-room`(최근 대화 8개 · 원칙 블록)과 부딪치지 않습니다 | ✅ | — |
| A4 | 스펙에 구현 용어가 들어감 | ADDED 에 「handback」, 시나리오에 「DELEGATE」(모델 출력 낱말)가 있습니다. config rules 「specs: 내부 … 이름을 쓰지 않는다」 | ⚠️ | 「되돌림」 · 「에이전트에게 맡긴다고 답한다」처럼 관찰 가능한 말로 바꾸기 |
| A5 | 열린 다른 change | `openspec/changes/*` 에는 이 change 하나뿐입니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 기존 길을 다시 썼는가 | 처리 방법 판단(`routeTurn`) · 도구 목록 · ack 자리 · `ackTag` · `noAgentTurn` · `TP.handler` · `turn.plan {none}`(`resume` 이 쓰던 화면 길)을 그대로 씁니다. 화면은 바꾸지 않았습니다 | ✅ | — |
| B1 | 같은 조건 판단이 또 생김 | `agent.js:1686` `replyOffered` 는 `typedBy`(1691) · `pcOffered`(1679)와 같은 플래그 묶음(composed · habit · handback · auto · accepted · again)을 다시 나열합니다 | ⚠️ | `typedBy(store)` 위에 파일 · 맥락 조건만 더하는 식으로 한 곳에 모으기 |
| B1 | Process GPT 본판도 찾아봤는가 | design 에는 이 저장소 조사만 있고, 본판에 이미 짧은 답 라우팅이 있는지 찾아본 흔적이 없습니다 | ⚠️ | 확인하지 못했습니다. 본판에서 찾아본 결과를 Context 에 한 줄 적기 |
| B2 | 처리 주체를 정하는 곳이 하나인가 | 앞단 계획의 `talk` 는 보여 주는 때만 정하고, 처리 주체는 늘 처리 방법 판단이 정합니다(design §3, `turnPlan.js:270` `held`). 두 모델이 다르게 읽어도 계획이 늦게 보일 뿐입니다 | ✅ | — |
| B2 | 기존 계약(실패 · 6초 · `toolWanted`) | `agent.js:1639-1656` 그대로이고, 빈 답이면 에이전트가 맡습니다(1320). 기존 「처리 방법 판단이 실패하거나 늦어도 요청은 에이전트가 맡는다」와 맞습니다 | ✅ | — |
| B3 | 뜻을 코드로 읽지 않는가 | 바뀐 코드에 남은 조건은 typed · files · context · 빈 문자열 같은 구조뿐이고, 뜻은 도구 설명과 `talk` 프롬프트로 모델이 판단합니다. 1313 의 `PANEL_WORDS` 는 이 change 와 상관없는 기존 코드입니다 | ✅ | — |
| B3 | design 형식 · 그림 | config.yaml rules.design 「classDiagram(구조)과 sequenceDiagram … 반드시 둔다」. 이 design 에는 sequenceDiagram 과 flowchart 만 있고 classDiagram 이 없습니다 | ❌ | `agent.js`(routeTurn · replyOffered · handleTurn) · `turnPlan.js`(view.held/answered · answeredHere · sendPlan · snapshot)를 `<<module>>` 로 그린 classDiagram 을 더하기 |
| B3 | design 의 나머지 절 · 머리말 | schema.yaml design: 「Risks / Trade-offs」 · 「결과」 절이 없고, 위험은 「비용」 안에 섞여 있습니다. 머리말에 결정 기록(D-MMDD-NN 또는 위임 판단) · PR 이 없고, 「배포 변화 없음」이라는 문구가 그대로 들어 있지 않습니다 | ⚠️ | 절 이름을 맞추고, 「배포 변화 없음」 한 줄과 머리말 항목을 더하기 |
| B3 | 여러 사용자 · 여러 대 | 턴 상태 `views` 는 한 서버의 메모리(Map)에 있습니다(`turnPlan.js:191`). `held` · `answered` 도 여기에 더해졌습니다. design 은 「원래 그 턴을 처리하는 서버의 것」이라고만 쓰고, 한 대로 운영한다는 한계와 늘릴 때(새로고침 `GET /api/threads/:id/turn` 이 다른 서버로 갈 때) 무엇이 바뀌는지는 적지 않았습니다 | ⚠️ | config.yaml 28행대로 「지금은 한 대 · 늘리면 …」을 기존 한계로 적기 |
| B4 | 요구 ↔ 설계 일치 | 주는 때(§2) · 계획 없음과 talk 보류(§3) · 표지 `front`(§4) · 실패(§5) · 맥락(§6)이 ADDED · MODIFIED 의 항목과 하나씩 맞습니다. 설계에만 있는 일은 없습니다 | ✅ | — |
| B4 | tasks ↔ 요구 연결 | tasks 2.1~2.3 은 시험 ID 만 적고 요구 · 시나리오와 짝짓지 않았습니다(rules.tasks 「각 작업은 어떤 Requirement 또는 Scenario를 검증하는지 연결한다」). 3.3 · 3.4 는 끝나지 않았습니다 | ⚠️ | RSA-U · RSA-I · F-RSA 를 시나리오 제목과 짝지어 적기 |

## 고칠 것
1. 기존 `turn-plan` 「완료된 답 위에 계획이 남고, 각 단계의 결과가 보인다」의 SHALL(답 위에 「계획 N/M · 시간」 줄)과 새 요구의 「답 위에 접힌 계획 줄은 없다」가 부딪칩니다. 그 요구를 MODIFIED 로 넣어 계획 없이 끝난 턴은 예외라고 적어야 합니다.
2. design.md 에 꼭 있어야 하는 Mermaid classDiagram(구조)이 없습니다. 바뀐 모듈 · 함수 · 상태를 그려 더해야 합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 20:01 · 단계 all · 모델 opus · 140초 · docs=1668252e7e23849a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
