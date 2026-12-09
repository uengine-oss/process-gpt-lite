# 검증 — delete-intent-approve-once (2026-12-10 08:41 · 단계 A+B)

## 요약
읽은 것: proposal · design · tasks · record, 스펙 델타 넷(agent-browser · scheduled-login-consent · guardrails · scheduled-task-run-and-telegram), 원래 스펙, 열린 change edge-step-condition. 구현된 코드(`server/lib/browserAllows.js` · `browser.js` · `scheduleLogins.js` · `agentBrowser.js` · `index.js` · SQL 081)도 맞대 보았다.

- 판단 차례 · 범위 · 서버 확인 · 낱말 규칙 걷어 내기는 문서와 코드가 맞는다.
- 꼭 고칠 것은 하나다. **승인 기억이 무엇을 덮는지가 문서마다 다르다.** design 은 「지우기에만」이라고 하는데, 스펙은 「해지 · 구독 취소도 기억에 들 수 있다」고 한다. 코드는 되돌릴 수 없는 일 갈래 전체에 「내 항목 지우기」 체크를 띄운다.
- 그 밖은 문서가 구현을 따라가지 못한 것과 작은 동시성 · 보관 문제다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 판단 차례(차단 → 의도 → 승인 기억 → 묻기)와 회사가 직접 정한 「묻기」의 안 A(처음 한 번 묻기, 그 뒤는 기억, 결정 원장에 한 줄)가 proposal · design · 세 스펙에서 같다 | proposal 「What Changes」, design 결정 1, agent-browser ADDED 「되돌릴 수 없는 일은 처음 한 번만 묻는다」, guardrails MODIFIED · DIA-U-16 | ✅ | — |
| A1-2 | 승인 기억이 무엇을 덮는지가 서로 다르다. ① design Non-Goals · 결정 2 는 「승인 기억은 지우기에만」이다. ② 스펙 ADDED 는 「해지 · 구독 취소도 이 갈래라 기억에 들 수 있다」다. ③ 코드는 첫 판정의 되돌릴 수 없는 일이 0.15 이상이면 해지 · 계정 설정 카드에도 「<호스트>의 내 항목 지우기는 다음부터 묻지 않기」를 띄운다(`browser.js:3916-3918`). 의도 판정을 묻지 않는 카드(회사 직접 「묻기」이고 승인에서 온 보기가 없을 때)에서는 「비밀번호 변경」에도 체크가 붙는다. 이것은 DIA-U-08(「계정 카드에는 체크가 없다」)과도 어긋난다 | design Non-Goals · 결정 2, agent-browser ADDED 「「지우기」는 첫 판정의 되돌릴 수 없는 일 갈래다」 · DIA-U-08 | ❌ | 「지우기에만」(사용자 원문 · Non-Goal)으로 맞춘다. 체크는 의도 판정이 계정 · 해지가 아니라고 답한 카드에만 띄운다. 넣기로 한다면 카드 문구 · 시나리오 · Non-Goal 을 함께 고친다 |
| A1-3 | proposal 이 없는 파일 `trace.md` 를 가리킨다(실제는 `record.md`). 범위도 「같은 프로젝트 · 사이트」라고 적어, design · 스펙의 「사람 × 회사 × 호스트」와 다르다 | proposal 「해석한 의도」 · What Changes 3 | ⚠️ | proposal 문구를 design 에 맞춘다 |
| A1-4 | design 머리말은 「구현함」이고 코드 · record(18/18 · 128/128)도 있다. 그런데 tasks.md 는 0.1 말고는 모두 `[ ]` 다 | design 머리말, tasks.md, record.md:37-38 | ⚠️ | tasks 체크를 실제에 맞춘다 |
| A1-5 | 시나리오 「작업의 사이트 밖 · 회사 가드레일」의 THEN 은 「의도 판정을 묻지 않고」다. 그런데 본문은 승인에서 온 보기(확인 · 기억)가 있으면 묻는다고 한다. AND 는 기억만 풀어 주고 확인은 풀어 주지 않는다 | agent-browser MODIFIED 「사람이 시킨 일에 포함된 동작은…」 | ⚠️ | THEN 을 「승인에서 온 보기가 없으면」으로 좁힌다 |
| A2-1 | 다음을 모두 시나리오로 다룬다: 처음 · 의도 · 같은 작업 · 승인한 곳마다 범위 · 거두기 · 지문 바뀜 · 취소(기억 안 남음) · 기한 · 앞단 모델 없음 · SQL 전 · 남의 요청 · 다른 회사 · 예전 예약 · 계정이 필요 없는 예약 | DIA-U-01~19, SLC-U-15 · 16, DIA-U-14 · 15 | ✅ | — |
| A2-2 | 원래 시나리오 「삭제는 승인을 기다린다 (F-SLC-03 · SLC-I-02)」가 빠지고 DIA-I-01 로 바뀌었다. 옛 시험 id 를 아직 쓰는 곳이 있는지는 확인 못 함 | `openspec/specs/scheduled-login-consent/spec.md:154` ↔ 델타 「처음 한 번만 묻는다」 | ⚠️ | SLC-I-02 를 대체했다고 적거나, 시험 id 를 정리한다 |
| A3-1 | 서버가 확인하는 것: `remember` 는 서버가 체크를 띄운 카드에만 받는다(`index.js:1392`). 회사는 요청마다 구분된다(`config.js:32` 의 tenantStore, `browserAllows.js:48`). 주인만 받고 다른 사람에게는 404 다(`scheduleLogins.js:393`). 결정 원장에도 한 줄을 남긴다(`browser.js:3862`) | 위 경로, agent-browser ADDED 「서버가 확인한다」 | ✅ | — |
| A3-2 | 기억 한 줄에 카드 질문(노트 제목 같은 사람의 글, 300자)이 기한 없이 남는다. `pro_profile` 에는 회사 · 호스트를 다 합쳐 60줄까지 남는다 | `browserAllows.js:16,27`, agent-browser ADDED 「저장과 읽기」 | ⚠️ | 보관 기간을 적거나, 질문을 줄여 남긴다 |
| A3-3 | 예약 기억 `rememberAllow` 는 배열을 읽고 다시 쓴다. 조건은 동의 id · 상태뿐이다. 그래서 같은 예약의 두 작업이 동시에 승인하면 한 줄을 잃을 수 있다. design 결정 9 의 「동시 쓰기에도 잃지 않는다」는 사람 기억에만 맞는 말이다 | `scheduleLogins.js:385-387`, design 결정 9 | ⚠️ | jsonb 덧붙이기로 바꾸거나, 한계로 적는다 |
| A3-4 | 예전 예약의 판단 표시(`loginChecked`)를 코드는 먼저 조건부로 남기고 실패하면 되돌린다. 이것은 두 서버가 함께 묻는 것을 막는 올바른 길이다. 그런데 스펙 · design 7 은 「판정 뒤에 표시」라고 적어 다르다 | `scheduleLogins.js:347-356`, scheduled-login-consent ADDED, design 결정 7 | ⚠️ | 문서를 코드에 맞춘다(먼저 표시 · 실패하면 되돌림) |
| A3-5 | `GET /api/browser/allows` 가 실패하면 DB 오류 문구를 그대로 돌려준다 | `server/index.js:1402` | ⚠️ | 정해진 문구로 바꾸고, 원문은 서버 로그에만 남긴다 |
| A3-6 | 한 · 영 문구(`readOnlyHowOf`), 휴대폰 390 · 밤 · 영어 화면 시나리오가 있다. 새 환경 변수는 없다 | `agentBrowser.js:279`, DIA-U-17, design 결정 10 | ✅ | — |
| A4-1 | MODIFIED 가 원래 요구를 빠짐없이 옮겼다(동의 · 만들 때 묻기 · 동의 실행 · 로그인 풀림 알림 · 설정 칸 · 가드레일 표). 「기억하지 않는다」 · 12-09 「그때마다」는 근거와 함께 바뀌었다 | `openspec/specs/scheduled-login-consent/spec.md`, `openspec/specs/guardrails/spec.md:6-24` ↔ 델타 | ✅ | — |
| A4-2 | 습관 요구는 「직접 정한 「묻기」 갈래는 습관이 있어도 카드를 띄운다」인데, 승인 기억은 같은 경우를 건너뛴다. design 결정 2 에 위임 판단으로 적혀 있다 | `openspec/specs/agent-browser/spec.md:619` ↔ design 결정 1 · 2 | ⚠️ | 습관 요구에 「승인 기억은 D-1210-01 로 다르다」 한 줄을 둔다 |
| A4-3 | 가드레일 「시험해 보기는 문과 같은 답을 준다」는 직접 정한 「묻기」를 「승인 필요」로 답한다. 실제 문은 기억으로 그냥 지나갈 수 있다 | guardrails MODIFIED 「정책 엔진의 항목」 | ⚠️ | 「시험해 보기는 사람의 승인 기억을 보지 않는다」를 적는다 |
| A5-1 | edge-step-condition 은 edge-condition-run · edge-step-condition 스펙만 바꾼다. 겹치는 스펙 · 화면 · API 가 없다 | `openspec/changes/edge-step-condition/specs/*` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 판정 단계를 만들지 않는다. 지금의 의도 판정에 보기 둘(`by_schedule` · `by_approval`)을 더한다. 예전 예약 판단은 `afterSchedule` 를, 원장은 `recordAudit` 를 다시 쓴다 | `browser.js:1206-1231,3862`, `scheduleLogins.js:349` | ✅ | — |
| B1-2 | 새 모듈 `browserAllows.js` 와 `pro_profile.browser_allows` 를 만들었다. 습관(#221)과 합치지 않은 까닭은 위임 판단으로 적혀 있다(거두는 곳 · 바로 듣는지 · 메인 채팅 · 예약) | design 결정 2 「습관과 합치지 않는 까닭」, `sql/076_browser_where.sql` 과 같은 꼴 | ⚠️ | 그대로 둔다(위임 판단) |
| B2-1 | `consentFloor` 가 `explicit` 표시를 회사 것만 넘긴다. 그래서 확인 창 이중 카드가 없어지고, 동의 실행의 지우기 바닥은 「처음 한 번」으로 남는다. `POST /api/choices/:id` 의 원래 계약에는 `remember` 만 더한다 | design 결정 4 · 5, `index.js:1389-1397` | ✅ | — |
| B2-2 | 승인 기억이 관리자가 직접 정한 「묻기」를 넘어간다. 사용자가 고른 안 A 이고, 원장 줄과 화면 안내가 있다 | design 결정 1, `browser.js:3862`, guardrails DIA-U-16 | ✅ | — |
| B3-1 | 사람 말을 정규식으로 읽던 `wantsRunNow` 를 걷어 냈다. 시험이 이것을 확인한다. 범주 말도 모델이 판정한다. `/chose: (승인\|Approve)\./`(`browser.js:3686`)는 서버 자신의 재개 줄 형식을 읽는 것이라 구조 규칙이다 | `scheduleIntent.js:3`, `agent.js:1169`, `mobile-review-1121.test.js:46-51` | ✅ | — |
| B3-2 | 다음이 다 있다: sequenceDiagram · classDiagram · 배포 flowchart, 여러 사용자 · 여러 대 절, SQL 081(여러 번 돌려도 같음)과 되돌리기, 새 환경 변수 없음 | design 결정 9 · 10, Migration Plan | ✅ | — |
| B3-3 | 라우터 평가는 1차에서 24/26 이었다. 「사례를 실제처럼 고쳐」 26/26 이 되었다. 평가 문장을 바꿔 통과시킨 것이라, 원래 문장의 결과가 남지 않았다 | record.md:37 | ⚠️ | 원래 문장의 결과와 고친 까닭을 결과 파일에 함께 남긴다 |
| B4-1 | 요구와 design 이 하나씩 맞는다: 판단 차례 · 기억 범위 · 확인 창 · 모델 approve · 예전 예약 · 지금 실행 · 안내 · 원장 ↔ design 결정 1–8. 설정 화면 이름도 「설정 › 계정(내 컴퓨터의 에이전트 · 브라우저 작업 아래)」로 하나가 되었다 | design 결정 1–8 ↔ 델타 | ✅ | — |
| B4-2 | DIA-U-17 · 18 · 19(기억 목록 · 앞단 모델 없음 · 다른 갈래 차단)가 「판단 차례와 승인 기억」이 아니라 「브라우저 모델이 스스로 승인 카드를 띄우지 않는다」 아래에 붙어 있다 | agent-browser ADDED 두 요구 | ⚠️ | 세 시나리오를 앞 요구로 옮긴다 |

## 고칠 것
1. **A1-2** 승인 기억이 무엇을 덮는지를 하나로 맞춘다. 지금은 design 이 「지우기에만」, 스펙이 「해지 · 구독 취소도 든다」, 코드가 「되돌릴 수 없는 일 갈래 전체에 『내 항목 지우기』 체크」다. 「지우기에만」으로 맞추고, 의도 판정이 돌지 않은 카드(회사 직접 「묻기」의 첫 카드 등)에서 계정 · 해지 동작에 체크가 붙지 않게 한다(DIA-U-08 과 맞춤).

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-10 08:41 · 단계 all · 모델 opus · 147초 · docs=dbee1969ca674388 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
