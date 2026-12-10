# 검증 — my-pc-handoff (2026-12-10 10:17 · 단계 A+B)

## 요약
**봤으며 이번에도 꼭 고칠 것(❌)은 없습니다.**
- **읽은 것:**
  - 변경 문서: proposal, 델타(`local-agents` ADDED 1 · MODIFIED 2), design, tasks, record, 직전 verify(10:14)
  - 기존 스펙: `local-agents` 원문
  - 코드: `handoff.js` · `agent.js` my_pc · `PcHandoffCard.vue`
  - 열린 change: `edge-step-condition`
- **10:14 이후 풀린 것:** 직전 ⚠️ 가운데 다섯이 풀렸습니다.
  - 시킨 지우기에도 「실행 전에 묻기」가 걸린다는 점
  - 프로젝트 방의 답을 방 사람들도 본다는 점
  - 카드 수 세기 쿼리에 색인이 없는 점(한계로 적음)
  - `starting` 에 멈춘 카드(한계로 적음)
  - 구현 뒤 추가된 상태 `failed` 를 카드 요구에 적은 점
- **남은 ⚠️:**
  - 그림이 코드와 조금 어긋납니다.
  - PC 가 여러 대일 때 보이는 이름이 정해지지 않았습니다.
  - 상한 상수가 두 곳에 있습니다.
  - `failed` 시나리오가 없습니다.
  - 프로젝트 방의 다른 사람에게도 카드 버튼이 보입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal · 델타 · design 이 같은 말을 합니다. 원인(라우터에 PC 도구 없음), 읽기 자동 · 바꾸기 카드, 차단 단계 뺌, 꺼짐 대기 | proposal 「What Changes」, design 「Context」 · 결정 4 | ✅ | — |
| A1-2 | 시킨 지우기와 「실행 전에 묻기」가 이제 맞습니다. 델타는 「읽기와 직접 시킨 지우기도 … 카드로」이고, `decide` 는 `step==='go' && ask` 이면 카드입니다 | 델타 「실행 전에 묻기」, `server/lib/localAgents/handoff.js:76-84` | ✅ | — |
| A1-3 | 「실행 카드 · 터미널 · 대화는 그 사람만, 답은 방 사람들도 본다」로 까닭과 결과가 맞습니다 | 델타 「답」 · 「실행」, design 「한계 · 위험」 | ✅ | — |
| A2-1 | 시나리오 13개가 다룹니다: 주 흐름, 서버 일, 꺼짐, 실행 전에 묻기, 바꾸기 · 그만두기 · 409, 404 · 기한 · PC 없음 · 10장, 지우기, 비밀, 이어 넘기기, 고른 에이전트, 다시 보내기, 도구 없음 | 델타 시나리오 | ✅ | — |
| A2-2 | 「누른 뒤 넘기지 못하면 「내 PC 에 맡기지 못했어요 — <까닭>」」는 요구에만 있고 시나리오가 없습니다 | 델타 「카드의 답」, `handoff.js:197-201` | ⚠️ | 카드 시나리오에 `failed` AND 한 줄을 더합니다 |
| A2-3 | 프로젝트 방에서 카드(`pc_handoff`)는 방 메시지로 모두에게 갑니다(`emitToRoom`). `PcHandoffCard.vue` 는 받은 사람을 가리지 않아, 다른 사람에게도 「내 PC 에서 하기」 버튼이 보입니다. 누르면 서버가 404 로 막으니 권한 문제는 아닙니다 | `handoff.js:166,207`, `src/components/PcHandoffCard.vue`, 델타 「카드의 답」 | ⚠️ | 다른 사람에게는 버튼 없이 상태만 보인다고 델타에 적고 화면을 맞춥니다 |
| A3-1 | 서버가 권한을 확인합니다. 받은 사람만(404), 방에 못 들어가면 404(`turnThread`), 한 번만(조건부 update · 409). 새 환경 변수는 없습니다. 휴대폰 · 밤 테마 · 영어는 F-MPH 가 봅니다 | `handoff.js:176-187` | ✅ | — |
| A3-2 | 카드 수 세기에 색인이 없는 점, `starting` 에 멈춘 카드가 design 「한계 · 위험」에 까닭과 함께 적혀 있습니다 | design 「한계 · 위험」, `handoff.js:163` | ⚠️ | 위임 판단으로 둡니다 |
| A3-3 | 서버가 여러 대이면 PC 켜짐을 서버 메모리의 링크로 봅니다. 한계와 고칠 방법이 적혀 있습니다 | design 「여러 사람 · 여러 대」 | ⚠️ | 범위 밖(로컬 에이전트 전체의 일) |
| A4-1 | MODIFIED 「채팅에서 고르는 에이전트」는 원문을 빠짐없이 옮겼습니다. 더한 것은 셋입니다: 「기본」도 넘길 수 있음, 실행 전에 묻기 면제를 사람이 고른 메시지로 좁힘, 「다시 기본」 괄호 | 델타 ↔ `openspec/specs/local-agents/spec.md:442-520` | ✅ | — |
| A4-2 | MODIFIED 「프로젝트 방의 계획과 규칙은 「내 PC」의 CLI에도 전달된다」는 범위만 좁혔고, 나머지 원문은 그대로입니다 | `local-agents/spec.md:522` | ✅ | — |
| A4-3 | `guardrails` 스펙은 브라우저 에이전트만 정하므로 「회사 가드레일은 쓰지 않는다」와 부딪치지 않습니다 | design 결정 4 | ✅ | — |
| A5-1 | `edge-step-condition` 은 `local-agents` · `agent.js` · 라우터에 닿지 않습니다 | `openspec/changes/edge-step-condition/**` Grep 0건 | ✅ | — |
| A5-2 | `delete-intent-approve-once` 는 main 에 없습니다. 승인 기억은 그 change 가 들어온 뒤 맞춘다고 적혀 있습니다 | design Non-Goals, record 「겹침」 | ⚠️ | 병합 순서를 지킵니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 넘기기는 기존 채팅 실행을 그대로 씁니다: `chat.js` send, job kind `chat`, jobs 큐 · steer · 꺼짐 대기, relay, LocalRunCard. 가리기는 폴더 올리기의 `SHAPES` 를, 「본인 말인가」는 `guardrailChat.ownWords` 를 다시 씁니다 | `handoff.js:156`, `agent.js:1496-1497` | ✅ | — |
| B1-2 | 카드 상한 10을 `pcTools.js` 의 `PENDING_MAX` 에서 가져오지 않고, 같은 값을 따로 정했습니다 | `handoff.js:29`, design 결정 6 | ⚠️ | 상수를 한 곳에서 가져옵니다 |
| B2-1 | 넘기기 세션 `…#pc` 는 사람이 고른 세션 · 프로젝트 변형 자리와 따로이고, 늘 개인 폴더에서 돕니다 | design 결정 2, `handoff.js:151` | ✅ | — |
| B2-2 | PC 가 둘 이상 켜져 있을 때, 카드와 첫 말의 PC 이름은 `devices[0]` 입니다. 실제 실행은 jobs.route 가 고른 PC 로 갑니다. 델타 「어느 CLI · 어느 PC」는 여러 대를 정하지 않았습니다 | `handoff.js:59` | ⚠️ | job 을 그 PC 로 묶습니다. 아니면 여러 대일 때 이름을 어떻게 보이는지 델타에 적습니다 |
| B3-1 | 낱말 규칙이 없습니다. 넘길지 · 효과 · 비밀 파일 · 시킨 지우기는 라우터 모델의 인자로 정합니다. 정규식은 UUID · 제어 문자 · 공백 · 키 형식뿐이고, 모두 구조로 알 수 있는 것입니다 | `handoff.js:30,33-34`, `agent.js:1645-1646` | ✅ | — |
| B3-2 | design 형식을 지켰습니다: ADR 머리말, 「고르지 않은 안」, classDiagram, sequenceDiagram(카드 · 꺼짐 · 시간 초과), 「배포 변화 없음」, 「여러 사람 · 여러 대」. 상태는 DB 에 두고, 사람별 상한이 있습니다 | design 「구조」 · 「흐름」 · 「배포」 | ✅ | — |
| B3-3 | 머리말 「결정 기록」에 D-MMDD-NN 번호가 없습니다(본문 결정 4 에만 D-1210-01 이 있습니다) | design 머리말, `openspec/config.yaml:33` | ⚠️ | 머리말에 D 번호를 적습니다 |
| B4-1 | 요구가 결정 1~11 에 다 있고, 코드에도 있습니다: pcFor · routerHint · decide · offer · confirm · noPc · 가리기 · 답 표시 | design 「결과」, `handoff.js`, `agent.js:1286,1492-1507` | ✅ | — |
| B4-2 | 그림이 구현과 어긋납니다. classDiagram 의 `pro_messages` 상태에 `starting` · `failed` 가 없습니다(결정 6 · 「설계와 달라진 것」에는 있습니다). 가리기 화살표는 `handoff_js --> secrets_js` 인데, 코드에서는 `chat.js` · `relay.js` 가 부릅니다. 헌법은 「지금 코드에 있는 것만 그린다」고 합니다 | design 「구조」 | ⚠️ | 상태와 화살표를 코드에 맞춥니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 10:17 · 단계 all · 모델 opus · 65초 · docs=a3a546e0cc90105a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
