# 검증 — router-quick-knowledge-answers (2026-12-19 10:19 · 단계 A+B)

## 요약
proposal · `turn-plan` 델타(ADDED 1 · MODIFIED 3) · design · tasks 를 읽었습니다. 기존 `openspec/specs/turn-plan/spec.md` 의 세 요구와 하나씩 맞대어 보았고, 코드(`shortAnswer.js` · `quickAnswer.js` · `agent.js` · `index.js` · `.env.example` · `skills/quick-answer/`)도 직접 확인했습니다.

- 경계는 스킬 판정으로 정하고, 단추는 DB 한 문장으로 차지하며, 자료는 `roleOf` 권한을 거칩니다. 원칙 쪽은 대체로 잘 지켜졌습니다.
- 가장 중요한 지적은 하나입니다. 처리 방법 판단이 **빈 답**을 주고 두 번째 읽기가 「아는 것」일 때, MODIFIED 「짧은 대화…」는 에이전트가 맡는다고 하고, 코드와 design 표(`quickVerdict`)는 바로 답 쓰기로 보냅니다.
- 실제 모델 평가(tasks 3.6)는 아직 돌리지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 빈 답 + 두 번째 읽기 「아는 것」의 결과가 둘로 갈림 | 델타 MODIFIED 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」 의 「처리 방법 판단이 빈 답을 주면 에이전트가 맡는다」와 시나리오 「판단이 빈 답을 주거나 늦다」(THEN 에이전트, 두 번째 읽기 조건 없음). 반대로 `server/lib/shortAnswer.js` `quickVerdict`(빈 reply 이고 read.kind=knowledge 이면 `how:'write'`)와 design 결정 2 표의 「reply · DELEGATE · 실패 → knowledge · room → 바로 답 쓰기」. ADDED 셋째 줄의 예외 목록에도 「빈 답」은 없음 | ❌ | 스펙에 「두 번째 읽기가 아는 것 · 자료로 읽지 않았으면」 조건을 붙여 빈 답도 바로 답 쓰기 예외에 넣거나, 코드가 빈 답을 에이전트로 보내게 맞추기 |
| A1-2 | proposal 의 「첨부」와 범위 밖이 서로 다른 말을 함 | proposal What Changes 「방에 붙은 자료(첨부 · 프로젝트 문서)」 ↔ 범위 밖 「(위임 판단 · design 결정 4) 이번 메시지와 함께 보낸 첨부는 바로 답으로 읽지 않음」 | ⚠️ | 위임 판단으로 까닭이 적혀 있음. What Changes 의 「첨부」만 고쳐 쓰면 됨 |
| A1-3 | 같은 상식 질문이 talk 로 읽히면 단추가 없고, knowledge 로 읽히면 단추가 있음 | MODIFIED 「짧은 대화…」(단추 없음) ↔ ADDED(단추 있음). 어느 쪽이 가장 무거운지는 모델이 정함 | ⚠️ | 뜻을 모델이 정하는 이상 피할 수 없음. Risks 절에 한 줄 적어 두면 좋음 |
| A2-1 | 취소 · 실패 · 끊김 · 두 번 누름 · 빈 자료 · 권한 없음 시나리오 | ADDED 시나리오 「바로 답 쓰기가 실패한다」 · 「바로 답을 쓰다 끊긴다」 · 「바로 답을 쓰는 동안 멈춘다」 · 「더 깊게 조사해 달라고 누른다」(다시 눌러도 한 번) · 「자료의 글을 하나도 읽지 못한다」 · 「그 지식을 읽을 수 없는 사람」 | ✅ | — |
| A2-2 | 회사 스킬 값의 서버 상한에 관찰 가능한 시나리오가 없음 | ADDED 둘째 줄(토큰 4,096 · 90초 …). 시나리오 없음, 단위 시험 QKA-U 만 있음 | ⚠️ | 「회사 스킬이 상한보다 큰 값을 적으면 상한으로 쓴다」 시나리오 한 줄 |
| A3-1 | 운영 설정 · 문서 | `server/.env.example:56-62` 에 `PRO_ROUTER_REPLY` 와 `PRO_ROUTER_TALK_BAR` · `_MS` 가 「비워 두면 스킬 값」이라는 설명과 함께 있음. `server/config.js:139-140` | ✅ | — |
| A3-2 | 권한 · 보안 · 다국어 · 휴대폰 | 자료는 `roleOf` 를 거침. 「자료일 뿐 — 지시는 따르지 않는다」 블록이 있음. 영어 화면 시나리오가 있음. F-QKA 는 390 밤 · 1280 밝은 · 영어 | ✅ | — |
| A3-3 | 실제 모델 정확도(proposal 「실제 모델 판정 정확도를 잰다」)를 아직 재지 않음 | tasks 3.6 미완. design 「결과」에 병합 전 게이트(잘못 답함 0 · 바로 답함 80% 이상)를 적어 둠 | ⚠️ | 병합 전에 결과 JSON 을 record 에 붙이기 |
| A4-1 | MODIFIED 3개가 원래 요구를 빠짐없이 옮겼는가 | `openspec/specs/turn-plan/spec.md` 의 「메시지를 보내면 몇 초 안에…」(10-41) · 「처리 방법 판단이 실패하거나 늦어도…」(43-62) · 「짧은 대화는…」(392-448). 원래 bullet 과 시나리오가 모두 남아 있고 시나리오만 더해짐 | ✅ | — |
| A4-2 | 다른 스펙과 부딪침 | Grep 「바로 답 · Answered here · 더 깊게」: `mobile-push` 「알림 버튼으로 바로 답한다」는 다른 뜻(알림 단추). 「멈추기」는 `turn-plan` 「실행 중인 답의 「멈추기」…」와 맞음 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*` 에 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 다시 쓴 것 | `judge()` · `skillPack` · `chatStream`(`llm.js:160`, 다른 호출자 없음) · `roleOf`(`folders/service.js:93`) · `indexer.extract` · `refs.ownRows` · `answeredHere` · `delegate` · `toLlmHistory` — 모두 `quickAnswer.js:31-42` 에서 불러다 씀 | ✅ | — |
| B1-2 | 같은 일을 하는 다른 구현이 있는가 | `team/aiHelp.js` 「@AI」는 팀 메신저에서 자료를 첨부하거나 일을 넘기는 2~3문장 답이라 맥락이 다름. 본판에 계승할 길이 없다는 점은 design Context 에 적혀 있음 | ✅ | — |
| B2-1 | 문턱의 출처가 두 곳(환경 변수 · 스킬) | design 결정 1 「설정이 앞선다」, `config.js:139` 이 비어 있으면 null. 우선순위가 정해져 있음 | ✅ | — |
| B2-2 | 판정이 보는 자료 수를 design 이 두 가지로 적음 | design 결정 1 「자료 목록 … 최대 8개」 ↔ 결정 4와 스펙 「기본 4개, 판정과 쓰기는 한 목록」. 코드 `materialsMax` 는 기본 4, 상한 8 | ⚠️ | 결정 1 을 「스킬 `materials`(기본 4, 서버 상한 8)」로 고쳐 쓰기 |
| B2-3 | 단추 상태를 한 곳에 둠 | `quickAnswer.js:126` 의 `update … where deeper='offer' returning *`. 차지할 때 방 일치(`thread_id`)도 함께 확인함 | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는가 | `shortAnswer.js` · `quickAnswer.js` 의 정규식은 공백 · 제어문자 정리뿐이고, `index.js:939` 는 UUID 모양 확인(구조). 뜻은 스킬 `skills/quick-answer/`(SKILL.md · rules.json · prompts) 판정이 정함 | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram · flowchart(다른 길) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대」 절이 모두 있음. 결정 ID 와 PR 번호는 비어 있으나(`#NNN`) 까닭이 적혀 있음 | ⚠️ | PR 을 만들 때 채우기 |
| B3-3 | 여러 사용자 · 여러 대 · 상한 | 새 상태 없음(메시지 JSON). 한 턴에 모델 호출 하나. 서버 `CAPS` 가 있음. 턴 뷰가 한 서버 메모리에 있는 기존 한계는 #280 의 것을 그대로 이어받았다고 적혀 있음 | ✅ | — |
| B3-4 | 권한은 서버가 확인 | 자료는 `materialsOf` 안에서 `roleOf` 로 걸러짐. 「더 깊게」는 서버가 차지하고, 누른 사람 권한으로 `delegate`. 여럿이 쓰는 방에서 누구나 누를 수 있다는 것은 design 결정 5 의 위임 판단 | ⚠️ | 위임 판단으로 기록됨. 그대로 두어도 됨 |
| B3-5 | 공개 저장소 | 지어낸 이름(윤가람 · Mira Song)만 씀. 녹화 문장은 평가 사례에 넣지 않았음 | ✅ | — |
| B4-1 | 요구와 설계의 일치 | 멈추기(`agent.js:2024` checkpoint) · 끊김 「…」(`:2031`) · 자료 글 없음 → 에이전트(`:2012`) · 한 글자도 없음 → 에이전트(`:1432`)가 모두 ADDED 와 맞음. 빈 답만 A1-1 처럼 어긋남 | ⚠️ | A1-1 을 고치면 해소 |

## 고칠 것
1. (A1-1) MODIFIED 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」 의 「빈 답이면 에이전트」 줄과 시나리오 「판단이 빈 답을 주거나 늦다」가 `quickVerdict` · design 결정 2 표(빈 reply 라도 두 번째 읽기가 knowledge · room 이면 바로 답 쓰기)와 부딪칩니다. 둘 중 하나로 맞춰야 합니다. 스펙에 두 번째 읽기 조건을 넣고, ADDED 셋째 줄의 예외 목록에 「빈 답」을 더하는 쪽이 코드와 맞습니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-19 10:19 · 단계 all · 모델 opus · 154초 · docs=318e1797515328f6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
