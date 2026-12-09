# 기록 — scheduled-login-consent

## 요청

- 2026-12-09 21:30 · 채팅(휴대폰 화면 사진) · 원문은 proposal.md 「요청」. 채팅에서 까닭을 설명한 뒤 사용자가 「예약마다 동의(추천)」를 골랐다.

## 진행

- 2026-12-09 · 조사: origin/main(294e3fc4)의 사람 있음 판정, 예약 지금 실행 경로, 사람이 없는 작업의 임시 브라우저 · 보관함 · 메일 코드, 동작 판정 · 승인 카드 · 임대, 강력 알람의 판정 틀을 읽었다(design 「Context」).
- 2026-12-09 · 스펙 델타(새 능력 `scheduled-login-consent`, MODIFIED `agent-browser` · `scheduled-task-run-and-telegram` · `guardrails`) · design.md 초안 · tasks.md 작성. proposal 에 Capabilities · Impact · 위임 판단 7개를 더했다. `openspec validate --strict` 통과.

## 겹침 · 병합 순서

- 열린 PR #254(web-answer-evidence): `agent.js` · `agentBrowser.js` · `browser.js` 가 겹친다. 그 가지 코드는 가져오지 않는다. 먼저 병합되면 main 을 합친다(rebase 하지 않음).
- 열린 PR #256(folder-as-skill): `server/.env.example` · `install/README.md` 가 겹친다(다른 줄).
- skill-fork-lifecycle(작업 트리, 계획 검토 중): SQL 080 · e2e §161 을 쓴다. 이 변경은 새 SQL 이 없고 e2e 카탈로그는 §162 를 쓴다.
- 검증 · 2026-12-09 21:48 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 계획 검토로 멈춤 (verify.md)
