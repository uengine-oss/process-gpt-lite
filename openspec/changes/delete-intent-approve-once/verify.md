# 검증: delete-intent-approve-once (2026-12-10 08:47 · 단계 A+B)

## 요약
proposal, design, tasks, record 와 스펙 델타 넷(agent-browser · scheduled-login-consent · guardrails · scheduled-task-run-and-telegram)을 읽고, 원래 스펙 · 열린 change edge-step-condition · 바뀐 코드와 맞대 보았다. 지난 검증(08:41)의 ❌ 「승인 기억이 무엇을 덮는지 문서마다 다름」은 이제 하나로 맞다. 스펙 · design 은 「내 항목 지우기에만」이고, 코드는 `readOwnRemoval` · `ownRemoval` 로 거른다(`server/lib/browser.js:3930-3938`, 시험 DIA-U-20). 이번에 새로 찾은 것 가운데 가장 큰 것은 이것이다. 승인 기억이 있으면 「다른 항목」 보기가 빠진다. 그래서 예약 할 일의 범주(「2개월 넘은 노트」) 밖 노트도 기억이 덮는데, design Risks 는 이 경우를 막는다고 적고 있다(⚠️). 그 밖은 문서 손질과 작은 동시성 · 오류 문구 문제다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 판단 차례(차단 → 의도 → 승인 기억 → 묻기)와 회사가 직접 정한 「묻기」의 안 A(처음 한 번 묻기, 그 뒤는 기억, 결정 원장에 한 줄)가 proposal · design · 세 스펙에서 같다 | proposal 「What Changes」, design 결정 1, agent-browser ADDED 「되돌릴 수 없는 일은 처음 한 번만 묻는다」, guardrails DIA-U-16 | ✅ | — |
| A1-2 | 승인 기억은 「내 항목 지우기」에만 쓴다. 해지 · 계정은 덮지 않는다. design Non-Goals, 스펙 ADDED, 코드가 이제 같은 말을 한다(지난 ❌ 해소) | design 결정 2 「기억은 내 항목 지우기에만」, agent-browser ADDED 첫 항목 · DIA-U-08 · DIA-U-20, `browser.js:3930-3938` | ✅ | — |
| A1-3 | 승인 기억이 제시되면 「다른 항목」 보기를 빼도록 되어 있다. 그래서 예약의 할 일이 「2개월 넘은 노트」여도, 기억이 생긴 뒤에는 3일 된 노트까지 카드 없이 지울 수 있다. design Risks 는 「`other_item` · `outside` 0.15 이상이면 카드」로 막는다고 적었는데, 기억이 있으면 그 말이 맞지 않는다. 「기억이 넓다」는 Risks 에 적혀 있지만, 두 Risks 줄이 서로 다른 말을 한다 | agent-browser MODIFIED 「사람이 시킨 일에 포함된 동작…」(보기 「다른 항목」의 「승인 기억이 제시되면 이 보기는 제시하지 않는다」), design Risks 1 · 2, scheduled-login-consent F-DIA-02 | ⚠️ | Risks 1 에 「기억이 있으면 범주 밖 내 항목도 덮는다」를 적고, 예약 카드 문구(「이 예약에서는 지우기를…」)가 그 넓이를 보이게 한다. 아니면 동의받은 실행에서는 `by_schedule` 이 있을 때 「다른 항목」을 남긴다 |
| A1-4 | proposal 이 아직 없는 파일 `trace.md` 를 가리킨다. 범위도 「같은 프로젝트 · 같은 사이트」로 적어, design · 스펙의 「사람 × 회사 × 호스트」와 다르다 | proposal 「해석한 의도」 · What Changes 3 | ⚠️ | `record.md` 「조사」로 고치고 범위 문구를 design 에 맞춘다 |
| A1-5 | design 머리말은 「구현함」이고 record 에 18/18 · 128/128 이 있다. 그런데 tasks.md 는 0.1 말고는 모두 `[ ]` 다 | design 머리말, tasks.md, record.md 「진행」 | ⚠️ | tasks 체크를 실제에 맞춘다 |
| A1-6 | 시나리오 「작업의 사이트 밖 · 회사 가드레일」의 THEN 은 「의도 판정을 묻지 않고」다. 본문은 승인에서 온 보기(확인 · 기억)가 있으면 묻는다. AND 는 기억만 풀어 주고 확인은 풀어 주지 않는다 | agent-browser MODIFIED 「사람이 시킨 일에 포함된 동작…」 시나리오 | ⚠️ | THEN 을 「승인에서 온 보기가 없으면」으로 좁힌다 |
| A2-1 | 다음을 모두 시나리오로 다룬다: 처음 · 의도 · 범주 말 · 같은 작업 · 승인한 곳마다 범위 · 거두기 · 지문 바뀜 · 취소(기억 안 남음) · 기한 · 앞단 모델 없음 · SQL 전 · 남의 요청 · 다른 회사 · 예전 예약 · 계정이 필요 없는 예약 · 확인 창 · 모델 approve | DIA-U-01~20, SLC-U-14~16, DIA-U-14 · 15 | ✅ | — |
| A2-2 | 같은 예약의 두 실행이 동시에 첫 지우기 카드를 띄우는 경우(두 카드에서 기억이 두 번 생김)는 시나리오가 없다. 결과는 무해하다(같은 질문은 하나로 읽음) | design 결정 2 「줄 상한」 | ⚠️ | 한 줄을 적거나 그대로 둔다 |
| A3-1 | 서버가 확인하는 것: `remember` 는 서버가 체크를 띄운 카드에만 받는다. 회사는 요청마다 구분된다. 주인이 아니면 404 다. 결정 원장에 한 줄을 남긴다 | `server/index.js:1392`, `browserAllows.js:48`, `scheduleLogins.js:392-394`, agent-browser ADDED 「서버가 확인한다」 | ✅ | — |
| A3-2 | `GET` · `DELETE /api/browser/allows` 가 실패하면 DB 오류 문구(`e.message`)를 그대로 돌려준다(지난 ⚠️ 그대로) | `server/index.js:1402,1407` | ⚠️ | 정해진 문구로 바꾸고, 원문은 서버 로그에만 남긴다 |
| A3-3 | 예약 기억 `rememberAllow` 는 배열을 읽고 다시 쓴다. 조건은 동의 id · 상태뿐이라, 동시에 승인하면 한 줄을 잃을 수 있다. design 결정 9 의 「동시 쓰기에도 잃지 않는다」는 사람 기억에만 맞는 말이다 | `scheduleLogins.js:381-387`, design 결정 9 | ⚠️ | jsonb 덧붙이기로 바꾸거나, 한계로 적는다 |
| A3-4 | 사람 기억 열은 모든 회사 · 호스트를 합쳐 60줄까지만 남는다(`ROW_MAX`). 그래서 다른 회사 · 호스트의 새 줄이 어느 호스트의 기억을 소리 없이 밀어낼 수 있다. 스펙에는 「범위마다 여섯 줄」만 적혀 있다 | `browserAllows.js:16,30-31`, agent-browser ADDED 「저장과 읽기」 | ⚠️ | 전체 상한과 그 결과(다시 처음처럼 묻는다)를 스펙 · design 에 적는다 |
| A3-5 | 예전 예약의 판단 표시(`loginChecked`)를 코드는 먼저 조건부로 남기고, 실패하면 되돌린다. 두 서버가 함께 묻지 않게 하는 올바른 길이다. 그런데 스펙 · design 7 은 「판단 뒤 표시」로 읽힌다(지난 ⚠️ 그대로) | `scheduleLogins.js:347-356`, scheduled-login-consent ADDED, design 결정 7 | ⚠️ | 문서를 코드에 맞춘다(먼저 표시 · 판정이 오지 않으면 되돌림) |
| A3-6 | 한 · 영 문구(`readOnlyHowOf`)와 휴대폰 390 · 밤 · 영어 시나리오가 있다. 새 환경 변수는 없다 | `agentBrowser.js:279`, DIA-U-17, F-SLC-01, design 결정 10 | ✅ | — |
| A4-1 | MODIFIED 가 원래 요구의 시나리오를 빠짐없이 옮겼다. agent-browser 네 요구의 시나리오 제목이 원래 스펙과 하나씩 맞는다. 「승인은 기억하지 않는다」(원래 `agent-browser/spec.md:352`)와 12-09 「그때마다」는 D-1210-01 근거와 함께 바뀌었다 | `openspec/specs/agent-browser/spec.md:321-609` ↔ 델타, `openspec/specs/guardrails`, `openspec/specs/scheduled-login-consent` | ✅ | — |
| A4-2 | 원래 시나리오 「삭제는 승인을 기다린다 (F-SLC-03 · SLC-I-02)」가 DIA-I-01 로 바뀌었다. 그런데 `server/test/scheduleLogins.browser.e2e.mjs` 의 SLC-I-01 · 02 는 할 일에 「지운다」가 있는 실행에서 카드를 기대한다. 지금은 동의에 `work` 와 앞단 모델이 없어 그대로 통과하는 것으로 보이지만, 시험 이름과 새 계약이 어긋난다. tasks 4.1 의 이웃 시험 목록에도 없다 | `scheduleLogins.browser.e2e.mjs:147-196`, scheduled-login-consent F-DIA-02 | ⚠️ | 시험 이름 · 할 일 글을 「지우기를 말하지 않는 할 일」로 고치고 tasks 4.1 에 넣는다 |
| A4-3 | 습관 요구는 「다른 항목 · 회사가 직접 「묻기」로 정한 갈래는 습관이 있어도 카드」다. 승인 기억은 직접 정한 「묻기」를 넘고 「다른 항목」도 뺀다. design 결정 2 에 위임 판단으로 적혀 있다 | `openspec/specs/agent-browser/spec.md:619` ↔ design 결정 1 · 2 | ⚠️ | 습관 요구에 「승인 기억은 D-1210-01 로 다르다」 한 줄을 둔다 |
| A4-4 | 가드레일 「시험해 보기는 문과 같은 답」은 직접 정한 「묻기」를 「승인 필요」로 답한다. 실제 문은 기억으로 지나갈 수 있다 | guardrails MODIFIED 「정책 엔진의 항목이다」 | ⚠️ | 「시험해 보기는 사람의 승인 기억을 보지 않는다」를 적는다 |
| A4-5 | browser-handoff 「기다리는 작업은 한 곳에서 답한다」는 작업 카드의 단추를 「승인 · 취소」로만 적는다. 「다음부터 묻지 않기」 체크와 `remember` 필드는 agent-browser 델타에만 있다 | `openspec/specs/browser-handoff/spec.md:24` | ⚠️ | browser-handoff 쪽에 체크를 참조하는 한 줄을 둔다(같은 주소, 필드 하나 더함) |
| A5-1 | edge-step-condition 은 edge-condition-run · edge-step-condition 스펙만 바꾼다. 겹치는 스펙 · 화면 · API 가 없다 | `openspec/changes/edge-step-condition/specs/*` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 판정 단계를 만들지 않는다. 지금의 의도 판정(`judgeAction`)에 보기 둘(`by_schedule` · `by_approval`)을 더하고, 「내 항목 지우기」 질문도 같은 `judgeAction` 으로 묻는다. 예전 예약 판단은 `afterSchedule` 를, 원장은 `recordAudit` 를 다시 쓴다 | `browser.js:995,3900`, `scheduleLogins.js:349` | ✅ | — |
| B1-2 | 새 모듈 `browserAllows.js` 와 `pro_profile.browser_allows` 를 만들었다. 습관(#221)과 합치지 않은 까닭(거두는 곳 · 바로 듣는지 · 메인 채팅 · 예약)은 위임 판단으로 적혀 있다 | design 결정 2 「습관과 합치지 않는 까닭」 | ⚠️ | 그대로 둔다(위임 판단) |
| B2-1 | `consentFloor` 가 `explicit` 표시를 회사 것만 넘긴다. 그래서 확인 창 이중 카드가 없어지고, 동의 실행의 지우기 바닥은 「처음 한 번」으로 남는다. `POST /api/choices/:id` 의 원래 계약에는 `remember` 만 더한다 | design 결정 4 · 5, `index.js:1390-1396` | ✅ | — |
| B2-2 | 기억 상태가 셋으로 나뉜다(작업 메모리 `task.allows`, 예약 `state.login.allow`, `pro_profile.browser_allows`). 범위마다 쓰는 곳과 읽는 곳이 design 결정 2 · 스펙 「범위」에 하나씩 정해져 있다. 「지금 실행」만 두 곳에 쓴다 | design 결정 2, agent-browser ADDED 「범위」 | ✅ | — |
| B3-1 | 사람 말을 정규식으로 읽던 `wantsRunNow` 를 걷어 냈고, 시험이 이것을 확인한다. 범주 말 · 내 항목 지우기도 모델이 판정한다. `browserAllows.js` 의 정규식은 호스트 모양 · DB 오류 형식을 읽는 것이라 구조 규칙이다 | `scheduleIntent.js:3`, `agent.js:1169`, `mobile-review-1121.test.js:46-51`, `browserAllows.js:19-20` | ✅ | — |
| B3-2 | 다음이 다 있다: sequenceDiagram · classDiagram · 배포 flowchart, 여러 사용자 · 여러 대 절(한 서버 메모리의 `task.allows` 한계 포함), SQL 081(여러 번 돌려도 같음)과 되돌리기, 새 환경 변수 없음 | design 결정 9 · 10, Migration Plan | ✅ | — |
| B3-3 | sequenceDiagram 에 「내 항목 지우기」 판정(`readOwnRemoval`, 카드 전에 한 번)이 없다. 지금 코드에 있는 흐름인데 그림에서 빠졌다 | design 결정 1 그림 ↔ 결정 2 「기억은 내 항목 지우기에만」 · `browser.js:3933-3936` | ⚠️ | 「덮지 않음」 갈래에 J 로 가는 한 줄을 더한다 |
| B3-4 | 라우터 평가는 1차에서 24/26 이었다. 사례를 고쳐 26/26 이 되었고, 원래 문장의 결과는 남지 않았다(지난 ⚠️ 그대로) | record.md 「진행」 라우터 평가 | ⚠️ | 원래 문장의 결과와 고친 까닭을 결과 파일에 함께 남긴다 |
| B4-1 | 요구와 design 이 하나씩 맞는다: 판단 차례 · 기억 범위 · 내 항목 지우기 · 확인 창 · 모델 approve · 예전 예약 · 지금 실행 · 안내 · 원장 ↔ design 결정 1–8 | design 결정 1–8 ↔ 델타 | ✅ | — |
| B4-2 | DIA-U-17~20(기억 목록 · 앞단 모델 없음 · 다른 갈래 차단 · 내 항목 지우기에만)이 「판단 차례와 승인 기억」이 아니라 「브라우저 모델이 스스로 승인 카드를 띄우지 않는다」 아래에 붙어 있다(지난 ⚠️ 그대로) | agent-browser ADDED 두 요구 | ⚠️ | 네 시나리오를 앞 요구로 옮긴다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 08:47 · 단계 all · 모델 opus · 126초 · docs=ba3621e061bfca71 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
