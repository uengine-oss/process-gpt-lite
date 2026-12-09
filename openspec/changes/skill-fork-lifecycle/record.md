# 기록 — skill-fork-lifecycle

## 요청

- 2026-12-09 20:52 · 채팅(change 보드 folder-as-skill 피드백) · 원문은 proposal.md 「요청」. 채팅에서 현황을 답한 뒤 사용자가 「새 change 로 바로 구현」을 골랐다.

## 진행

- 2026-12-09 · 조사: origin/main(32c1abc3) 의 스킬 고치기 · 반영 요청 · 일괄 반영 · 판정 경로를 읽었다(proposal 「Why」 표).
- 2026-12-09 · 절차 바뀜(사용자 12-09, 오케스트레이터 전달): 구현 전에 스펙 델타 · design 초안을 쓰고 `spec-check.sh` 독립 검증을 받는다. 통과해야 구현한다.
- 2026-12-09 · 스펙 델타(`specs/skill-lifecycle/spec.md`) · design.md 초안 · tasks.md 작성. proposal 「확인할 것 · 위임 판단」에 범위 판단 4개를 더했다.

## 겹침 · 병합 순서

- 열린 PR #256(folder-as-skill): `skills.js` · `routes/folders.js` · `FolderDetail.vue` · `ko-en.json` 이 겹친다. 그 가지 코드는 가져오지 않는다. 먼저 병합되면 main 을 합친다(rebase 하지 않음).
- 열린 PR #248(craft-intent-by-judge): 판정 모듈이 아직 main 에 없다. 그래서 같은 꼴을 따로 만들지 않고 `judge.js` 를 바로 쓴다.
- e2e 카탈로그 번호: 열린 PR 들이 §154~§160 을 쓰므로 이 변경은 §161 을 쓴다. SQL 번호: main 의 마지막 번호가 079 이고, 열린 PR 에 080 이 없어 080 을 쓴다.
- 검증 · 2026-12-09 21:07 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 계획 검토로 멈춤 (verify.md)
