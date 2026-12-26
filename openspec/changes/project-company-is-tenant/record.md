# 기록 — project-company-is-tenant

## 요청

- 2026-12-26 19:24 PO, 채팅. 원문은 proposal.md. 결함 수정이라 곧바로 구현하고 스펙 · 설계는 뒤에 실제대로 적었다.
- PR: https://github.com/uengine-oss/process-gpt-lite/pull/337

## 시험

실제 Postgres(새로 띄운 것, SQL 전부 적용)와 실제 앱 화면으로 돌렸다. 공유 DB 는 바꾸지 않았다.

| 시험 | 결과 |
|---|---|
| `projectOldFirstChange.integration` PCT-I-01~07 (새 시험) | 7/7 |
| `projectStore` 단위 · 통합 | 5/5 · 9/10 (PST-I-02 는 고치기 전 코드에서도 실패) |
| `projectNoteStore` · `projectMilestoneStore` · `projectGoalStore` 통합 | 9/9 · 9/9 · 16/16 |
| `projectGoals` 단위 · 통합 | 13/13 · 10/10 |
| `projectMilestones` 단위 · 통합 | 11/11 · 10/10 |
| `projectNote` · `chatAgents` · `myPcHandoff` · `personWays` | 18/18 · 22/22 · 14/14 · 6/6 |
| 화면 F-PGO-15 (PC · 390 폭) | 2/2 |
| 화면 F-PGO-01~14 (있던 시험) | 14/14 |
| 화면 마일스톤 고치기 · 마일스톤 · 원칙 (F-PME · F-PMS · F-PP) | 31/31 |
| `projectMembers` 단위 · 통합 | 8/8 · 21/22 (PM-I-19 는 고치기 전 코드에서도 실패) |

- 고치기 전 코드에서도 똑같이 실패하는 것: `planSites` PS-U-03 · PS-U-07. `conversationMove` TM-I-04 는 두 코드 모두에서 때때로 실패한다.
- 끝까지 돌리지 못한 것: `projectPlan.integration` 은 세 시험이 통과한 뒤 멈춘다. 고치기 전 코드도 같은 자리에서 멈춘다.

## 사진

- 처음 연 화면: `openspec/specs/project-goals/e2e/results/f-pgo-15-pc-before.png` · `f-pgo-15-phone-before.png`
- 고친 뒤: `f-pgo-15-pc-after.png` · `f-pgo-15-phone-after.png`
- 원칙: `f-pgo-15-pc-plan.png` · `f-pgo-15-phone-plan.png`
- 검증 · 2026-12-26 19:45 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 운영 데이터로는 확인하지 않았다.

## 독립 검증

- spec-check 1회(verify.md): 고칠 것 3 · 물을 것 0. 셋 모두 고쳤다 — 옛 프로젝트를 열 때는 목표를 찾지 않는다는 규칙, 관리자가 회사를 정하는 규칙, design.md 의 그림. 권고 가운데 모델이 실패해도 회사는 정해진 채 남는다는 것과 방 목록에는 남는다는 것도 스펙에 적었다. 다시 돌리지는 않았다.

## 영상

- 데모: https://youtu.be/kyqT-DHT8PE (1:20, 일부 공개)
- 구현 설명: https://youtu.be/i5aiyGEvRhs (1:57, 일부 공개)
- 실제 앱 화면을 녹화했다. 모델 · 판정 서버 · 에이전트의 답은 대역이고, 회사 · 사람 이름은 지어낸 것이다.
- 제작 파일 삭제 · 2026-12-26 20:00 · 데모 폴더 1곳과 구현 설명 자료 6곳 · 68MB
- 검증 생략 · 2026-12-26 20:00 · 독립 검증은 지시대로 한 번만 돌렸고, 고칠 것 셋은 모두 고쳤다

## 검수 요청

- 검수 요청 · 2026-12-26 20:00
