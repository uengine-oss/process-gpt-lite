## 1. 구현

- [x] 1.1 입력창 동의로 승인한 지우기도 그 사람 × 사이트의 승인 기억(via chat · id) — agent-browser MODIFIED 2, CAM-U-01 · CAM-I-01 · F-CAM-01
- [x] 1.2 작업 카드의 줄 「채팅 「<말>」로 승인 — 다음부터 묻지 않음 · 거두기」 · 저장 못 하면 「이 작업 안에서만」 — CAM-U-01 · F-CAM-01
- [x] 1.3 거두기 = 그 기억 하나(`DELETE /api/browser/allows/:id`) · 이 서버의 작업도 잊음 · 줄 「거뒀어요」 — CAM-U-03 · CAM-I-01 · F-CAM-01
- [x] 1.4 보내기 · 결제 · 계정 · 남의 것은 누름만 · 기억 없음 — CAM-U-02 · CAM-I-02 · F-CAM-02
- [x] 1.5 #282 평가 빗나감: 스킬 `carry-on` 질문(CH-01) · 계획의 asks/asked_for(PL-03) — CAM-U-04 · 05, `research/carryon-eval-misses.md`

## 2. 시험 · 문서 · 영상

- [x] 2.1 단위 `server/test/chatApprovalMemory.test.js`, 통합 `server/test/chat-approval-memory.test.js`, 화면 `e2e/tests/feature/chat-approval-memory.spec.js`, 카탈로그 §182
- [x] 2.2 스펙 델타 · design.md(구현 뒤)
- [x] 2.3 spec-check(고칠 것 고침 · 물을 것 1 은 오케스트레이터에)
- [x] 2.4 데모 · 구현 설명 영상(znXUVAR8TEk · UcZc4suwCpc)
