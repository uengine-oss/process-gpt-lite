# 검증: carry-on-not-stall (2026-12-12 20:21 · 단계 A+B)

## 요약
proposal · 스펙 델타 세 개(browser-handoff · agent-browser · turn-plan) · design · tasks를 읽었습니다. 관련 기존 스펙(guardrails, agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」)과 바뀐 코드(`server/lib/carryOn.js` · `browser.js` · `browserQueue.js` · `agentBrowser.js` · `turnPlan.js`)도 대조했습니다. MODIFIED 델타는 원래 요구를 빠짐없이 옮겼고, 그림과 여러 대일 때 절도 갖췄습니다.

가장 중요한 지적은 세 가지입니다.
- **영속 승인 기억:** 입력창의 「그래」를 모델이 승인으로 읽으면 `다음부터 묻지 않기`가 기본으로 켜진 채 저장됩니다. 그러면 그 사람 × 호스트의 지우기 승인 기억이 남는데, 이 계약 변경이 agent-browser · guardrails 스펙에 반영되지 않았습니다.
- **정규식으로 읽는 뜻:** 입력창 승인을 허용할지 정할 때 사람의 목표를 정규식(`asksToBuy`)으로 읽습니다. 그런데 design은 「구조로만 정한다」고 적었습니다.
- **설명서에 없는 환경 변수:** 새 환경 변수 두 개가 설명서에 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 델타끼리의 일관성 | browser-handoff 「기다리는 작업에 입력창으로 답한다」(결제 · 계정은 누름만, 그 밖의 승인은 0.85), 「작업에 주는 말은 그 작업으로 간다」(누름만 받는 카드의 응답), agent-browser 「에이전트의 턴이 먼저 끝나면…」(toTask 제외 · 다른 턴 뒤 재확인)이 design 결정 1·2·5와 같은 말을 함 | ✅ | — |
| A1-2 | proposal 위임 판단과 시나리오의 어긋남 | proposal 「확인할 것 · 위임 판단」은 「그래」로 이미 동의했으니 다시 묻지 않는다고 적음. browser-handoff ADDED 「지울 노트북을 맥락으로 고른다」의 AND는 「처음 하는 지우기라 승인 카드로 한 번 묻는다」로 결과를 못 박음. 기존 agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」 2단계(의도가 분명히 시키면 카드 없이)는 이 결과를 의도 판정에 맡김 | ⚠️ | 시나리오를 「의도 판정이 그 지우기를 시켰다고 읽지 않으면 승인 카드로 한 번 묻는다」로 고치고, proposal 문구를 design 결정 3에 맞추기 |
| A2-1 | 관찰 가능한 결과 · 시나리오 | ADDED 요구에 고름 · 사람이 고르겠다고 함 · 판정 없음 시나리오가 있음. MODIFIED에 승인 · 취소 · 기준 미달 · 결제 잠금 · 다른 턴 진행 중 · toTask 시나리오가 있음 | ✅ | — |
| A2-2 | 빠진 흐름: 스킬이 꺼진 경우 | ADDED 본문에 「꺼져 있음」은 있으나 시나리오가 없음(`skills/carry-on/rules.json` enabled) | ⚠️ | 「회사가 carry-on을 끄면 예전처럼 보기 카드」 시나리오 한 줄 추가 |
| A2-3 | 같은 일을 두 번 · 동시에 | 기존 「질문 번호」 규칙이 MODIFIED에 그대로 남음. 코드도 `answerWaiting`에서 `seq`를 대조함 | ✅ | — |
| A3-1 | 권한: 채팅 승인이 영속 기억을 남김 | browser-handoff MODIFIED 3문단 「다음부터 묻지 않기는 카드에 보이던 그대로(기본은 켜짐) 따른다」. 코드는 `browser.js answerWaiting`의 `a.remember` → `answerMeta.remember=true`. 자유 문장을 모델이 0.85로 읽은 결과가 그 사람 × 호스트의 지우기 승인 기억(DB)이 됨 | ⚠️ | 「사람에게 물을 것」 1 참조. 결정 원장에 「채팅으로 승인」 출처가 남는지도 스펙에 적기 |
| A3-2 | 여러 대 | agent-browser MODIFIED가 「이어 하기 기다림은 그 서버의 메모리 · 재시작하면 없음」을 밝힘. 입력창 승인이 다른 서버에 닿을 때의 길은 design 「여러 사용자 · 여러 대일 때」에 있음 | ✅ | — |
| A3-3 | 운영 설정 · 문서 | `PRO_QUEUE_APPROVE_BAR`(0.85) · `PRO_HANDBACK_BUSY_MS`(15분)가 `server/.env.example` · `install/.env.example` · `install/docker-compose.yml` 어디에도 없음 | ❌ | 기본값과 함께 설명서에 적기 |
| A4-1 | MODIFIED가 원문을 다 옮겼는가 | turn-plan 두 요구, browser-handoff 두 요구, agent-browser 요구 모두 원문 문단 · 시나리오를 그대로 두고 덧붙이거나 바꿈. 「그 방에 다른 턴이 진행 중이다」 삭제는 의도된 변경임 | ✅ | — |
| A4-2 | 기존 계약과 충돌: 승인 기억 | agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」는 기억을 「서버가 그 카드를 띄웠고 답이 `remember: true`일 때만」, 주소 `POST /api/choices/:id {value, remember}`로 남긴다고 정함. guardrails 「묻기」 설명도 「사람이 승인 카드에서 … 둔 채 승인한」이라고 적음. 이 change는 사람이 누르지 않은 채팅 답에도 기억을 남기는데, 두 스펙에 델타가 없음 | ❌ | agent-browser(필요하면 guardrails도) MODIFIED 델타를 더해 채팅 승인 때 기억을 남기는 조건을 명시하기 |
| A4-3 | 스펙에 내부 필드명 | turn-plan MODIFIED에 계획 모델 JSON의 내부 필드 `asks`가 나옴(공개 API 필드가 아님. config rules.specs 「내부 … 이름을 쓰지 않는다」) | ⚠️ | 스펙에서는 「묻기만 하는 단계 표시」로만 적고 필드명은 design에 두기 |
| A5-1 | 열린 다른 change | `openspec/changes/*`에 이 change만 있음 | ✅ | — |
| A5-2 | design이 말하는 router-short-answers | design Risks 4번째 항목이 「같은 날 열린 change」라 했지만 이 작업 트리에는 없음 | ⚠️ | 확인 못 함. 다른 가지에 있으면 병합 순서를 tasks에 적기 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 재사용 | `server/lib/carryOn.js`는 기존 `lib/judge.js` · `lib/skillPack.js`를 쓰고, 스킬 묶음은 `skill-refine-request` · `handover-intent`와 같은 방식임 | ✅ | — |
| B1-2 | 승인 답 경로 재사용 | 기존 `browserQueue.js` 판정에 보기를 더하고(`typedApproval` · `waitPick`), 기존 `browser.js answerWaiting`을 넓힘. 두 번째 구현이 아님 | ✅ | — |
| B1-3 | 이어 하기 | 기존 `agentBrowser.js handback`의 조건만 고침(`content.toTask`) | ✅ | — |
| B2-1 | 상태를 두는 곳 | `content.toTask`는 메시지 행(DB)에 둠. 이어 하기 기다림(`turns.unsettled` · setTimeout)은 서버 메모리이며 design이 한계를 밝힘 | ⚠️ | 다른 앱 서버에서 도는 턴은 `turns.unsettled`에 보이지 않는다는 점을 design에 한 줄 더하기 |
| B2-2 | 승인 기억과 책임이 겹침 | 기억 저장의 근거가 「카드의 `remember: true` 응답」(A4-2)과 「채팅 답 + 카드 기본값」 두 곳이 됨 | ⚠️ | A4-2 델타로 한 계약으로 묶기 |
| B3-1 | 뜻을 정규식으로 읽음 | `server/lib/browser.js:4338` `typable = !card && !asksToBuy(task.goal) && …`. `asksToBuy`(browser.js:867)는 목표 글을 정규식으로 읽어 「사려는 일」인지 정함. 이 change가 새로 쓰는 자리인데, design 결정 1과 코드 주석은 「말이 아니라 구조로 정한다」고 적음 | ❌ | 이미 있는 모델 판정(동작 판정의 payment 무게 · 의도 판정의 money)만으로 정하기. 막는 쪽(닫힌 쪽) 재사용으로 남기려면 design에 「위임 판단」으로 까닭을 적고 「구조로」 문장을 고치기 |
| B3-2 | design 형식 | classDiagram · sequenceDiagram 두 개(주 흐름 · 다른 길), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」, Risks, 결과가 있음 | ✅ | — |
| B3-3 | ADR 머리말 | 「결정 기록: 없음」(config context는 D-MMDD-NN을 요구) | ⚠️ | 결정 번호를 매기거나 「위임 판단 — proposal」로 명시하기 |
| B3-4 | 새 판정 코드의 뜻 판단 | `carryOn.js`는 낱말 대조 없이 judge 확률로만 고름. `turnPlan.js`의 `asks`도 모델이 표시하고 서버는 구조로 거름 | ✅ | — |
| B4-1 | 요구 ↔ 설계 | 결정 1~6이 스펙 요구(입력창 승인 · 잠긴 카드 응답 · 맥락 고르기 · asks 제외 · 이어 하기 · 단계 줄 · 실패 한 줄)와 하나씩 맞고, tasks 2.1~2.5가 각 요구에 연결됨. 「어떻게 할지 정하는 중」(turnPlan.js:208)과 「작업을 이어서 하지 못했어요」(agent.js:552)도 구현됨 | ✅ | — |
| B4-2 | 남은 작업 | tasks 4.2 spec-check와 4.3 영상이 미완료 | ⚠️ | 병합 전에 마치기 |

## 고칠 것
1. **환경 변수 문서화:** 새 환경 변수 `PRO_QUEUE_APPROVE_BAR`(기본 0.85)와 `PRO_HANDBACK_BUSY_MS`(기본 15분)를 기본값과 함께 설명서(`server/.env.example` · `install/.env.example` 또는 `install/docker-compose.yml`)에 적는다. (A3-3)
2. **승인 기억 계약의 델타:** 입력창 답으로 승인할 때 「다음부터 묻지 않기」 기억이 남는 계약 변경을 agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」(필요하면 guardrails 「묻기」 설명도)에 MODIFIED 델타로 반영한다. 지금 스펙은 기억을 「카드의 `remember: true` 응답」으로만 남기게 정해 두었다. (A4-2)
3. **정규식으로 가르는 입력창 승인:** 입력창 승인을 허용할지(`typable`)를 목표 글의 정규식(`asksToBuy`)으로 가르는 새 사용을 없애고 모델 판정의 구조 값으로 정한다. 막는 쪽 재사용으로 남긴다면 design에 위임 판단과 까닭을 적고 「구조로만 정한다」는 문장을 바로잡는다. (B3-1)

## 사람에게 물을 것
1. **채팅 「그래」로 한 지우기 승인도 영속 승인 기억(그 사람 × 호스트, 다음 작업까지)을 남길까요?** 모델이 자유 문장을 0.85 이상으로 읽은 결과가 오래 남는 권한이 되는 것이라, 권한 정책 판단이 필요합니다.
   - 안 A(지금 구현): 카드에 보이던 대로 기본으로 켜져 기억합니다. 다음부터는 묻지 않아 덜 멈춥니다.
   - 안 B: 채팅 승인은 이번 동작(같은 작업 안)만 덮고, 영속 기억은 카드에서 눌렀을 때만 남깁니다. 오독의 영향이 작아집니다.
   - 안 C: 채팅 승인으로 기억할 때마다 결정 원장에 「채팅으로 승인 · 기억」을 남기고, 사람에게 거두기 링크를 보여 줍니다.

판정: 고칠 것 3 · 물을 것 1

<!-- spec-check · 2026-12-12 20:21 · 단계 all · 모델 opus · 164초 · docs=44bed8176dc0f7d5 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
