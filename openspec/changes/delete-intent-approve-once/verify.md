# 검증 — delete-intent-approve-once (2026-12-10 08:04 · 단계 A+B)

## 요약
proposal · design · tasks 와 스펙 델타 넷(agent-browser · scheduled-login-consent · guardrails · scheduled-task-run-and-telegram)을 기존 스펙 · 관련 코드와 맞대 보았다. 관련 코드는 `server/lib/browser.js` · `agent.js` · `scheduleIntent.js` · `scheduleLogins.js` · `browserHabits.js` · `browserWhere.js` 다. 2차 검증(08:01)의 ❌ 두 개는 고쳐졌다. 하나는 「지금 실행」 문구로, 지금은 「`wantsRunNow` 를 걷어 내고 라우터 모델만 쓴다」로 맞춰져 있다. 다른 하나는 다른 갈래 「차단」의 조건으로, DIA-U-19 가 생겼다.

새로 걸린 ❌ 는 하나다. 채팅에서 시킨 「지금 실행」과 예약 시각에 도는 실행 사이에서, 한쪽의 승인 기억을 다른 쪽이 쓰는지가 정해져 있지 않다. 사용자가 실제로 겪은 길이 바로 이것이다(지금 실행에서 승인한 뒤 다음 달 예약 실행). 「회사가 직접 정한 「묻기」」에 대한 물음은 아직 답이 없다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 판단 차례(차단 → 의도 → 승인 기억 → 묻기)가 proposal · design · 스펙에서 같은 말을 한다 | proposal 「What Changes」, agent-browser ADDED 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」, design 결정 1 | ✅ | — |
| A1-2 | 2차 ❌ 반영: 「지금 실행」은 낱말 규칙을 걷어 내고 라우터 모델만 쓴다. proposal · tasks 3.2 · design 8 · 스펙 두 곳이 같은 말을 한다 | proposal 「지금 실행」, tasks 3.2, agent-browser MODIFIED 「사람이 있을 때만 …」, scheduled-task-run-and-telegram MODIFIED | ✅ | — |
| A1-3 | 2차 ❌ 반영: 다른 갈래가 「차단」이어도 승인에서 온 보기(확인 · 승인 기억)는 쓴다. 스펙 조건과 design 결정 1 이 맞고, DIA-U-19 가 생겼다. 다만 시나리오 「작업의 사이트 밖 · 회사 가드레일」의 THEN(「의도 판정을 묻지 않고」)은 결제 「차단」의 경우를 AND 에서 다시 풀어 주지 않아, 읽기에 따라 DIA-U-19 와 엇갈린다 | agent-browser MODIFIED 「사람이 시킨 일에 포함된 동작은 …」 첫 항목 · 시나리오 「작업의 사이트 밖 · 회사 가드레일」, ADDED DIA-U-19 | ⚠️ | 그 시나리오의 THEN 을 「승인에서 온 보기가 없으면 의도 판정을 묻지 않고」로 좁힌다 |
| A1-4 | proposal 은 조사 요약을 `trace.md` 라고 하는데, 그런 파일은 없다. design 은 `record.md` 「조사」를 가리킨다 | proposal 「해석한 의도」, design 머리말 | ⚠️ | proposal 을 `record.md` 로 고친다 |
| A2-1 | **「지금 실행」에서 받은 승인의 기억 범위가 정해지지 않았다.** 스펙은 범위를 「동의받은 예약 실행이면 그 예약, 그 밖에는 사람 × 회사 × 호스트」로 정한다. 그런데 채팅에서 시킨 지금 실행은 사람이 있는 실행이면서 그 예약의 실행이다. 그래서 거기서 「다음부터 묻지 않기」로 승인하면 사람 × 호스트에 남고, 다음 달 예약 실행(예약 범위만 읽음)은 다시 묻게 된다. 반대로 채팅 작업에서 한 승인도 예약 실행에는 듣지 않는다. 시나리오 DIA-U-05 는 승인한 곳을 밝히지 않은 채 「다음 날 채팅 작업이나 그 예약의 다음 실행 → 카드 없이」라고 써서, 두 범위가 서로 이어지는 것처럼 읽힌다. proposal 은 범위를 「같은 예약 또는 같은 프로젝트 · 같은 사이트」로 적었을 뿐 이 경우를 정하지 않았다 | agent-browser ADDED 「범위」 항목 · DIA-U-05, MODIFIED 「사람이 있을 때만 …」(「같은 범위의 승인 기억」), scheduled-task-run-and-telegram MODIFIED, design 결정 2 · 3 | ❌ | 지금 실행에서 받은 승인을 어디에 남길지(예약 · 사람 × 호스트 · 둘 다)와 동의받은 실행이 사람 × 호스트 기억을 읽는지를 정한다. 근거와 함께 「위임 판단」으로 적고, DIA-U-05 를 승인한 곳마다 시나리오로 나눈다 |
| A2-2 | 취소 · 기한 · 거두기 · 지문 바뀜 · 앞단 모델 없음 · SQL 전 빈 상태 · 남의 요청 · 다른 회사 · 두 번 답함을 모두 다룬다 | SLC-U-16 · 15 · 09, DIA-U-06 · 13 · 17 · 18 | ✅ | — |
| A2-3 | 해지 · 구독 취소도 기억에 들 수 있다고 적었다. 그런데 그 카드의 체크 문구는 「<호스트>의 내 항목 지우기는 다음부터 묻지 않기」이고, design Non-Goals 는 「승인 기억은 지우기에만」이라 서로 어긋난다. 해지 카드 시나리오도 없다 | agent-browser ADDED 「「지우기」는 첫 판정의 되돌릴 수 없는 일 갈래다」 · 「다음부터 묻지 않기」 항목, design Non-Goals | ⚠️ | 해지 · 소유권 옮기기를 기억에서 뺄지, 넣는다면 카드 문구를 어떻게 쓸지 정하고 시나리오를 하나 둔다 |
| A3-1 | 서버가 `remember` 를 확인한다. 범위마다 여섯 줄 상한, 회사마다 따로, 조건부 갱신 · jsonb 덧붙이기로 동시 쓰기를 다룬다. 여러 대에서 거두기가 남는 한계도 적혀 있다 | agent-browser ADDED 「서버가 확인한다」 · 「저장과 읽기」, design 결정 2 · 9 | ✅ | — |
| A3-2 | 기억 한 줄에 카드의 질문(노트 제목 같은 사람의 글)이 `pro_profile` 에 기한 없이 남는다(2차 ⚠️ 그대로) | agent-browser ADDED 「저장과 읽기」, design 결정 2 | ⚠️ | 보관 기간을 적거나, 질문을 줄여 담는다 |
| A4-1 | 기존 요구의 「승인은 기억하지 않는다」 · 「다섯 가지뿐」 · 낱말 규칙 「지금 실행」 시나리오, 그리고 scheduled-login-consent 의 「그때마다 승인 카드」 · 「낱말 규칙으로 고른 지금 실행」을 모두 MODIFIED/RENAMED 로 옮겼다 | `openspec/specs/agent-browser/spec.md:108,352,486`, `openspec/specs/scheduled-login-consent/spec.md:9,145,181` ↔ 델타 | ✅ | — |
| A4-2 | MODIFIED 요구가 원래 본문 항목과 시나리오를 빠짐없이 옮겼다. 옛 SLC-I-02 「삭제는 승인을 기다린다」는 「처음 한 번만 묻는다」로 바꿔 이었다 | scheduled-login-consent 기존 38–95 · 145–175행 ↔ 델타 | ✅ | — |
| A4-3 | 습관 요구는 「회사가 직접 「묻기」로 정한 갈래는 습관이 있어도 카드」라고 한다. 반면 승인 기억은 직접 정한 「묻기」도 건너뛴다. 나란한 두 장치가 같은 회사 설정에 다르게 답한다 | `openspec/specs/agent-browser/spec.md:619` 「사람이 한 번 보여 준 브라우저 단계는 …」 ↔ ADDED 「판단 차례와 승인 기억」 | ⚠️ | 아래 「물을 것」 1 의 답에 맞춰 한쪽으로 맞추거나, 다른 까닭을 design 에 적는다 |
| A5-1 | 열린 change edge-step-condition 은 edge-condition-run · edge-step-condition 스펙만 바꾼다. 겹치는 곳이 없다 | `openspec/changes/edge-step-condition/specs/*` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 판정 단계를 만들지 않는다. 지금의 의도 판정 보기(`by_habit` 와 같은 꼴)에 `by_schedule` · `by_approval` 을 더한다 | `server/lib/browser.js`(`approvedOnCard` · `consentFloor`), design 결정 1 | ✅ | — |
| B1-2 | 예전 예약의 동의는 예약을 만들 때의 판단(`afterSchedule` · `decideNeed` · `capOf`)을 다시 쓴다 | `server/lib/scheduleLogins.js:109,176,68`, design 결정 7 | ✅ | — |
| B1-3 | 사람 기억은 `pro_profile` 열을 더하는 꼴(`browser_where`, SQL 076)을 따른다. 습관(#221)과 합치지 않는 까닭은 「위임 판단」으로 적혀 있다 | `server/lib/browserWhere.js:31,53`, `server/lib/browserHabits.js`, design 결정 2 | ⚠️ | 위임 판단으로 적혀 있으니 그대로 둔다 |
| B2-1 | `consentFloor` 는 `explicit` 표시를 회사 것만 넘긴다. 그래서 확인 창 이중 카드의 원인(바닥과 회사가 같은 표시를 함께 냄)이 없어진다 | design 결정 4 · 5, agent-browser MODIFIED 「카드에서 승인한 동작의 바로 다음 확인 …」 | ✅ | — |
| B2-2 | 승인 카드 답 주소 `POST /api/choices/:id` 에 `remember` 를 더한다. 기존 계약(한 곳에서 답한다)은 그대로다 | `server/index.js:1378`, `openspec/specs/browser-handoff/spec.md:24` | ✅ | — |
| B3-1 | 사람 말을 정규식으로 읽는 `wantsRunNow` 를 걷어 낸다. 지금 코드에 있음을 확인했다. 범주 말(「2개월 넘은」)도 모델이 판정한다. 새로 생기는 낱말 · 날짜 규칙은 없다 | `server/lib/scheduleIntent.js:18`, `server/lib/agent.js:1171`, design 결정 1 · 8 | ✅ | — |
| B3-2 | 그림 형식(sequenceDiagram · classDiagram · 배포 flowchart), 여러 사용자 · 여러 대 절, 「새 환경 변수 없음」, SQL 081 운영 적용 절차가 다 있다 | design 결정 9 · 10, Migration Plan | ✅ | — |
| B3-3 | classDiagram 에 아직 없는 모듈(`browserAllows`, `BrowserAllows.vue`)이 있다. 「지금 코드에 있는 것만 그린다」 규칙에는 어긋나지만, 머리말에 「구현에 맞춰 다시 고친다」고 적혀 있다 | design 머리말, tasks 4.4 | ⚠️ | spec-check 2차에서 맞춘다 |
| B3-4 | 작업 줄(`task.allows`)은 그 작업이 도는 서버 메모리에만 있다. 거두기가 다른 앱 서버의 작업에는 바로 듣지 않으며, 이 한계가 적혀 있다 | design 결정 2 · 9 | ⚠️ | 한계로 적혀 있으니 그대로 둔다 |
| B4-1 | 요구(판단 차례 · 기억 · 확인 창 · 모델 approve · 예전 예약 · 지금 실행 · 안내)가 design 결정 1–8 과 하나씩 맞는다. 다만 A2-1 의 「지금 실행」 기억 범위는 design 에도 없다 | design 결정 1–8 ↔ 델타 | ✅ | (A2-1 에서 처리) |
| B4-2 | 시나리오 DIA-U-17(기억 목록 · 거두기) · DIA-U-18(앞단 모델 없음) · DIA-U-19(다른 갈래 차단)가 요구 「브라우저 모델이 스스로 승인 카드를 띄우지 않는다」 아래에 붙어 있다. 설정 이름도 「설정 › 브라우저 작업」과 「설정 › 내 컴퓨터의 에이전트(브라우저 작업)」로 섞여 있다 | agent-browser ADDED 두 요구의 시나리오 배치 | ⚠️ | 세 시나리오를 「판단 차례와 승인 기억」 요구 아래로 옮기고, 화면 이름을 하나로 맞춘다 |
| B4-3 | 회사가 직접 정한 「묻기」를 기억이 건너뛸 때 결정 원장에 줄을 남기는지 아직 정해지지 않았다 | design 결정 1 위임 판단, guardrails MODIFIED | ⚠️ | 아래 「물을 것」 1 과 함께 정한다 |

## 고칠 것
1. 채팅에서 시킨 「지금 실행」에서 받은 승인을 어느 범위(그 예약 · 사람 × 호스트 · 둘 다)에 남길지 정한다. 동의받은 예약 실행이 사람 × 호스트 기억을 읽는지도 정한다. 둘 다 근거와 함께 「위임 판단」으로 agent-browser 「범위」 항목 · design 결정 2 에 적는다. DIA-U-05 는 승인한 곳(채팅 작업 · 지금 실행 · 예약 실행)마다 결과가 보이게 나눈다(A2-1).

## 사람에게 물을 것
1. 회사 관리자가 「지우기 · 되돌릴 수 없는 일」을 직접 「묻기」로 정해 두었는데 사람이 한 번 「다음부터 묻지 않기」로 승인했다면, 그 뒤로는 묻지 않아도 될까? design 결정 1 이 이 답을 기다린다. 이대로 가면 관리자가 「언제나 묻기」를 고를 길이 없어진다. 지금의 습관 요구(직접 정한 「묻기」는 습관이 있어도 카드)와도 다르게 동작한다. 이 결정은 모든 회사에 걸린다.
   - 안 A: 문서대로 한다. 처음 한 번만 묻는다. 기억으로 건너뛸 때 결정 원장에 한 줄을 남긴다.
   - 안 B: 관리자가 직접 정한 「묻기」는 언제나 묻는다. 승인 기억은 기본값 「묻기」에서만 쓴다(습관과 같은 기준).
   - 안 C: 가드레일에 새 항목 「지우기 승인 기억 허용」(기본 허용)을 더해 회사가 고르게 한다.

판정: 고칠 것 1 · 물을 것 1

<!-- spec-check · 2026-12-10 08:04 · 단계 all · 모델 opus · 173초 · docs=92b4ac89efe3a79c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
