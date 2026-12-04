## 1. 계획의 사이트 · 이어 가기(PR #196)

- [x] 1.1 계획의 브라우저 스킬 호스트를 사람이 말한 사이트로 인정, 계획에만 있으면 해당 범위에 머물기 — PS-U-01…08(`server/test/planSites.test.js`)
- [x] 1.2 이어 가기는 `siteDecision`으로 다시 정하고, 카드에 처음 말(`said`)을 남긴다 — AB-I-33, BQ-R-14i
- [x] 1.3 동작 판정의 두 번째 시도는 앞단 모델, 카드 이름은 첫 줄 — F-AB-10 · 11, 카탈로그 §108

## 2. 「다시시도」는 에이전트에게(PR #205, 결정 6)

- [x] 2.1 `retryRoute` · `retryNote` · `retryTurn`, 로그인에 막힌 작업만 — RA-U-01…07(`server/test/retryToAgent.test.js`), BQ-R-15i · 16i
- [x] 2.2 그 사람의 계정 도구로 읽을 수 있는 파일을 읽기만 하는 작업은 409 — F-RA-01 · 02, 카탈로그 §115

## 3. 의도 판정 · 한 곳에서 답하기(PR #206, 결정 7 · 8 · 9)

- [x] 3.1 의도 판정(근거 · 보기 · 고른 답 · 거절), 판정이 오지 않은 동작은 의도 판정으로 처리, `PRO_JUDGE_OTHER_MAX_TOKENS`, `unread_why` — BI-U-01…25, AB-I-34 · 35
- [x] 3.2 작업 카드에서 답하기 — F-AB-13 · 14 · 15, 카탈로그 §116

## 4. 문서

- [x] 4.1 스펙, 설계 노트 `docs/agent-browser/design.md` 2026-12-03 절 셋, 이 변경의 design.md
