# 작업 — my-pc-handoff

채팅 요청이다(계획 검토 없음). 순서: 초안 → spec-check → 구현 → 다시 spec-check. 끝낸 항목은 체크한다.

## 1. 조사 · 초안

- [x] 1.1 원인 — 「기본」으로 간 길(대화마다의 선택 · 「기본으로 다시 보내기」 · 알리지 않은 CLI), 라우터에 PC 도구 없음, PC 꺼짐은 원인 아님(design 「Context」)
- [x] 1.2 스펙 델타 `local-agents` ADDED · design.md 초안 · `openspec validate --strict`
- [x] 1.3 spec-check(구현 전) — 1차 고칠 것 3 · 물을 것 2, 2차(08:44) 고칠 것 1 · 물을 것 2 → 물을 것의 답을 기다리며 구현하지 않음

## 2. 서버

- [ ] 2.1 `server/lib/localAgents/handoff.js` — pcFor · routerHint · decide(읽기 · 바꾸기 · 지우기) · handOff · start · confirm
- [ ] 2.2 번들 프롬프트 `skills/process-discovery/prompts/local-handoff.md`
- [ ] 2.3 `lib/agent.js` — ROUTER_TOOLS `my_pc` · routerToolOffered({pc}) · routeTurn 의 PC 한 줄 · TOOL_OPTIONS · 처리기 · noPc
- [ ] 2.4 `chat.js` — answer 의 device · handoff 표시, cardOf 의 handoff
- [ ] 2.5 `server/routes/localAgents.js` — POST /local-agents/handoffs/:msgId · `server/index.js` noPc 전달

## 3. 화면

- [ ] 3.1 `PcHandoffCard.vue` · Message.vue(kind pc_handoff, 넘긴 답의 표시)
- [ ] 3.2 LocalRunCard 「기본으로 다시 보내기」 → noPc, stores/app.js 전달
- [ ] 3.3 i18n 사전 · `vite build`

## 4. 시험

- [ ] 4.1 단위 `server/test/myPcHandoff.test.js` MPH-U-NN
- [ ] 4.2 통합 `server/test/myPcHandoff.e2e.mjs` MPH-I-NN(실제 BFF · 데스크톱 러너 · 가짜 CLI · 가짜 라우터)
- [ ] 4.3 Playwright `e2e/tests/feature/my-pc-handoff.spec.js` F-MPH-NN(390 · 1280 · 밤), 고치기 전 코드의 답 기록
- [ ] 4.4 이웃 시험 — local-agents · pc-proposals · composer-plus-menu · 라우터 · desktop

## 5. 스펙 · 기록 · 영상

- [ ] 5.1 스펙 델타 · design 을 구현에 맞추기, spec-check(구현 뒤)
- [ ] 5.2 CHANGELOG · e2e/README §165 · record.md
- [ ] 5.3 데모 · 구현 설명 영상(일부 공개)
- [ ] 5.4 초안 PR → 영상 · 기록 push 뒤 ready → review-request
