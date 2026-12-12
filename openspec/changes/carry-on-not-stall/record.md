# 기록 — carry-on-not-stall

## 요청

- 2026-12-12 19:27 · 대시보드 · 검토자(PO) · 원문은 proposal.md 「요청」. 유형: 결함 수정. 갈래 A(곧바로 구현, 스펙 · 설계는 구현 뒤).

## 조사

- origin/main `ea73a098` 기준. 근거는 코드와 개발 환경의 재현뿐(운영 대화는 보지 않음). 목록은 `research/stall-points.md`.
- 고치기 전 코드의 스냅숏 작업 트리(`/tmp/co-before`, 이 change 의 proposal 커밋)에서 `server/test/carry-on.test.js` 와 이어 하기 탐침을 돌렸다 — `research/before.txt` · `before-p01.txt` · `handback-before.txt`.
  - 「그래」 → 「…그대로 전했어요. 그 말대로 이어서 해요.」, 8초 뒤 승인 카드 `pending`, 작업 카드 `needs_input · approve · 받은 지시: 그래`(S1 · S2).
  - 「어느 노트북을 지울까요?」 보기 카드(S3). 판정 1.2초씩일 때 「요청을 읽는 중」 4.1초(S6). 이어 하기 `wrote` · `busy`(S7 · S8).

## 겹침

- 같은 날 열린 `router-short-answers`(짧은 말을 앞단 라우터가 바로 답하기)가 `server/lib/turnPlan.js` 를 고친다(이 change 와 다른 곳: 앞단 호출 뒤 · 새 함수). 「그래」 같은 말은 작업 판정이 라우터보다 먼저 돈다는 순서를 그쪽도 지켜야 한다 — design.md 「Risks」.
- e2e 카탈로그는 §180.

## 진행

- 2026-12-12 · 조사(S1~S11) · 고치기 전 재현.
- 2026-12-12 · 구현: 승인 카드의 입력창 답(0.85, 결제 · 계정 · 보관함 · 로그인 · 사람 확인 제외) · 누름만 받는 카드의 답 문구 · 맥락이 정한 고르기(스킬 `carry-on`) · 앞단 계획의 asks · 「어떻게 할지 정하는 중」 · 이어 하기(toTask · 다른 턴 뒤 한 번 더) · 이어 가기 실패의 한 줄 · 작업 카드 「맥락으로 골랐어요」 · 한영 사전.
- 2026-12-12 · 스펙 델타(browser-handoff ADDED 1 · MODIFIED 2, agent-browser MODIFIED 1, turn-plan MODIFIED 2) · design.md · `openspec validate --strict` 통과.

## 시험

- (아래에 채움)

## 승인

## 결정

- (위임 판단, proposal) 지우기는 처음 한 번 묻고 승인 뒤엔 막지 않는다 — 처음 한 번의 승인 카드는 그대로 두고, 그 답을 입력창으로도 받게 했다. 결제 · 계정 승인은 2026-11-25 결정대로 누름만.
- 검증 · 2026-12-12 20:21 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
