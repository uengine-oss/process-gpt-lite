## 1. 조사

- [x] 1.1 멈추는 자리를 코드와 개발 환경 재현으로 찾아 목록으로 남긴다 — `research/stall-points.md`(S1~S11), 고치기 전 재현 `research/before.txt` · `before-p01.txt` · `handback-before.txt`

## 2. 구현

- [x] 2.1 승인 카드를 입력창의 동의 · 거절로 답하기(결제 · 계정 · 보관함 · 로그인 · 사람 확인은 누름만) — browser-handoff 「기다리는 작업에 입력창으로 답한다」, CO-U-01~03 · CO-I-01~03 · F-CO-01~03
- [x] 2.2 누름만 받는 카드에 준 말의 답 「작업 카드에서 눌러 주세요」 · 이어 가기 실패의 한 줄 — browser-handoff 「작업에 주는 말은 그 작업으로 간다」, CO-I-03 · F-CO-03
- [x] 2.3 맥락이 정한 고르기(스킬 `carry-on`) · 작업 카드 「맥락으로 골랐어요」 — browser-handoff ADDED, CO-U-04 · 05 · CO-I-01 · 04 · F-CO-01
- [x] 2.4 앞단 계획에서 묻기만 하는 단계(asks) 빼기 · 「어떻게 할지 정하는 중」 — turn-plan MODIFIED 2, CO-U-06 · CO-P-01
- [x] 2.5 이어 하기: 그 작업에 간 말은 세지 않기 · 다른 턴 뒤 한 번 더 — agent-browser MODIFIED, CO-U-08 · 09

## 3. 시험 · 회귀

- [x] 3.1 단위 `server/test/carryOn.test.js`, 통합 `server/test/carry-on.test.js`, e2e `e2e/tests/feature/carry-on-not-stall.spec.js`, 카탈로그 §181
- [x] 3.2 실제 모델 평가 스크립트 · 사례 `server/eval/carryOn/`(돌리는 것은 오케스트레이터)

## 4. 문서 · 검증 · 영상

- [x] 4.1 스펙 델타 · design.md(구현 뒤)
- [x] 4.2 spec-check — 1차 고칠 것 3(환경 변수 설명 · 채팅 승인의 기억 계약 · 정규식 사용) 반영, 물을 것 1(채팅 승인의 기억 범위)은 보고
- [ ] 4.3 데모 · 구현 설명 영상, record.md 「영상」

## 5. 합치기

- [ ] 5.1 `router-short-answers`(다른 작업 트리)와 합칠 때: 「그래」 같은 짧은 말은 기다리는 · 끝난 작업 판정이 라우터보다 먼저 돈다는 순서를 확인(먼저 병합된 쪽을 따라 다른 쪽이 main 을 합침)
