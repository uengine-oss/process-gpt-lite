# 작업 — web-answer-evidence

브리프를 받아 바로 구현한 change 다. 스펙 델타와 design.md 는 구현에 맞춰 함께 썼다. 끝낸 항목에 표시했다.

## 1. 원인과 재현

- [x] 1.1 녹화의 흐름 확인: 에이전트(deepagents)가 `browser_task` 로 카카오맵을 읽고 결과(글 — summary · notes · page_text)로 답을 썼다. Lite 의 브라우저 턴(`postBrowserResult`)도 글뿐이다
- [x] 1.2 브라우저 에이전트는 매 턴 화면 사진과 번호 붙은 요소를 받지만, 남길 자리는 `note`(글)뿐 · 연 페이지를 모아 두지 않음
- [x] 1.3 물결표: marked GFM 의 `del` 이 `~하나~` 도 취소선으로 읽음(「11~20시 … 4~5분」 사이가 `<del>`), 렌더러는 `safeMarkdown.js` · `gradeKit.js`, 메신저 · Home 알림은 Markdown 을 그리지 않음
- [x] 1.4 고치기 전 코드(origin/main 5804c1ee 사본)에서 F-WAE-01~06 재현 — 답은 글뿐, 범위가 취소선(record.md)

## 2. 근거 모으기(서버)

- [x] 2.1 `server/lib/webEvidence.js` — 항목 다듬기(cleanItem) · 자를 영역(clipOf) · 값 대조(seenOn) · 연 페이지(visit) · 참고 자료(sourcesOf) · 에이전트용 모양(toAgent · AGENT_NOTE) · 답 하나에 모으기(forAnswer) · 끄기(evidenceOn)
- [x] 2.2 `browser.js` — `keep_evidence` 도구(한 번에 같은 페이지의 여러 항목, 6개까지), 시스템 지시 한 줄(EVIDENCE_RULE), `toolsOf(task)`(PRO_BROWSER_EVIDENCE=0 이면 빼기), 매 턴 연 페이지 기록, keepEvidence(출처 = 지금 페이지 · 값 대조 · 자르기 · 메모 한 줄 · 작업 기록 `evidence`), 결과에 evidence · sources, 진척으로 셈, 실행 기록 한 줄
- [x] 2.3 `browserServer.js` PageDriver.clipShot — 요소 상자 또는 화면 비율 → JPEG(비밀 칸 칠함, 90KB 넘으면 품질 낮춰 한 번 더)
- [x] 2.4 `agentBrowser.js` — resultShape 에 evidence(그림 없이) · sources · evidence_note(본판 채팅 작업은 빼기), markDelivered 에 deliveredAt, evidenceOfTurn(그 턴의 답에 한 번만)
- [x] 2.5 `agent.js` — 에이전트 턴의 최종 답과 Lite 브라우저 턴의 결과 메시지에 `content.evidence`(묻는 · 멈춘 · 대체된 답 제외)
- [x] 2.6 실제 모델 측정에서 본 것 고침: 같은 페이지 · 같은 이름은 바꾸기, 한 페이지 세 번까지, 새 항목이 있을 때만 진척, 작은 요소는 둘레까지 320×160, 값은 페이지 글 한 조각씩 · 그림 영역을 주라는 설명

## 3. 답 모양(화면)

- [x] 3.1 `src/components/EvidenceCards.vue` — 「근거 · N개 · M곳에서」 · 카드(그림 → 사진 보기 · 이름 · 값 · 「출처에 없음」 · 근거 한 줄 · 출처 링크) · 참고 자료, PC 두 장씩 · 560px 아래 한 장씩, 밝은 · 밤 테마 변수
- [x] 3.2 `Message.vue` — 글 답 아래(링크 미리보기 대신) · 문서 카드 아래

## 4. 범위 표시

- [x] 4.1 `src/markdownCjk.js` doubleTildeOnly(`~~` 만 취소선) — installCjkMarkdown 이 함께 넣음(safeMarkdown 두 인스턴스 · 전역 marked), `gradeKit.js` 에도

## 5. 시험

- [x] 5.1 단위 `server/test/webEvidence.test.js` WAE-U01~11(진짜 Chromium 으로 자르기 U11 포함)
- [x] 5.2 시험 사이트 `server/test/fixtures/places.mjs`(가나지도 · 가나몰 — 지어낸 가게 · 제품, 그림은 SVG)
- [x] 5.3 Playwright `e2e/tests/feature/web-answer-evidence.spec.js` F-WAE-01~06(PC 1280 · 휴대폰 390 · 밝은 · 밤)
- [x] 5.4 고치기 전 코드에서 같은 시험의 실패 기록
- [x] 5.5 실제 모델 1회(위키백과) F-WAE-07 — 근거 켬 · 끔 두 번, 시간 · 동작 · 모델 호출 비교
- [x] 5.6 회귀: 서버 단위 시험 전체, 브라우저 이웃 Playwright(agent-browser · browser-*), safe-html, `vite build`

## 6. 문서

- [x] 6.1 스펙 델타 `web-answer-evidence`(새) · `markdown-rendering`(`openspec validate web-answer-evidence --strict`)
- [x] 6.2 design.md(ADR, Mermaid 클래스 · 시퀀스, `check_mermaid.mjs`)
- [x] 6.3 카탈로그 §159, `openspec/specs/web-answer-evidence/e2e/README.md`
- [x] 6.4 CHANGELOG
- [x] 6.5 한국어 문서 윤문(codex astra)
- [x] 6.6 데모 · 구현 설명 영상(일부 공개) → record.md 「영상」

## 7. 사람이 확인할 것

- [ ] 7.1 운영의 실제 deepagents 가 `evidence_note` 대로 짧은 요약을 쓰는지, 실제 지도 사이트(카카오맵 등)에서 근거 카드가 어떻게 보이는지
- [ ] 7.2 근거 모으기로 늘어난 조사 시간 · 비용이 괜찮은지(record.md 「시간 · 비용」) — 아니면 운영에서 `PRO_BROWSER_EVIDENCE=0`
- [ ] 7.3 #248(craft-intent-by-judge)과 겹치는 파일은 먼저 병합된 쪽에 맞춰 병합
