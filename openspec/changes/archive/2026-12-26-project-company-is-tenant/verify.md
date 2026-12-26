# 검증 — project-company-is-tenant (2026-12-26 19:45 · 단계 A+B)

## 요약
proposal · 델타 넷 · design · tasks · record를 기존 스펙, 저장 코드, 새 통합 시험 코드와 견주었다. 시험은 돌리지 않았다.
옛 프로젝트를 막지 않고 처음 고칠 때 옮기는 핵심 설계는 일관되고, 이미 있는 옮기기 함수를 다시 쓴다.
고칠 것은 셋이다. `project-goals`에 「처음 열 때 모델이 목표를 찾는다」가 남아 새 금지와 부딪치고, 관리자가 회사를 정하는 규칙이 델타에서 사라졌고, design.md에 필수 그림이 없다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 같은 요구 안에서 「목록이 없는 기존 프로젝트는 처음 열 때 채운다」와 「옛 프로젝트는 여는 것만으로 채우지 않는다」가 함께 있다. 「기존」과 「옛」의 구분이 없고 PMS-I-02의 GIVEN에도 조건이 없다. | 델타 `project-room` 「마일스톤은 대화와 프로젝트를 시작한 메일에서 AI 가 채우고 고친다」. 코드는 기록이 있을 때만 채운다(`server/lib/projectMilestones.js:634`). | ⚠️ | 처음 열 때 채우는 대상을 「프로젝트의 기록은 있고 목록이 없는 것」으로 적고 PMS-I-02에도 넣는다. |
| A1-2 | proposal은 흔적이 「모두 다른 한 테넌트」일 때만 다른 테넌트로 본다. 델타는 지금 테넌트가 없으면 흔적이 여럿이어도 404다. | proposal 「What Changes」 ↔ 델타 `project-record` 「테넌트 사이」, design 결정 2 | ⚠️ | proposal 문장을 델타에 맞춘다. |
| A2-1 | 보기, 처음 고치기, 도중 실패, 권한 없음, 동시, 두 테넌트 경쟁, 스크립트 앞뒤에 모두 관찰 가능한 결과가 있다. | 델타 `project-record` PCT-I-01~07, PST-I-05 | ✅ | — |
| A2-2 | 다른 테넌트의 것으로 보는 방에서 주인이 말로 마일스톤을 고칠 때의 결과가 없다. 옛 요구의 「까닭을 알리고 턴은 이어진다」를 지웠지만, 코드는 「프로젝트를 찾지 못했어요」를 방에 남기고 턴을 잇는다. | 옛 `project-room` 「사람은 방에서 말로, 패널에서 직접 마일스톤을 고친다」 ↔ `server/lib/projectMilestones.js:554-557` | ⚠️ | 이 경우의 시나리오를 한 줄 더한다. |
| A3-1 | 권한을 먼저 보고, 서버가 회사와 주인을 확인한다. 새 설정 값은 없고 설치 안내도 고쳤다. | 델타 PCT-I-04 · 05, `server/lib/projectStore.js:51-68`, `install/README.md:67-78` | ✅ | — |
| A3-2 | proposal은 다른 테넌트에서 「지금처럼 보이지 않는다」고 하지만, 주인의 프로젝트 목록 조회 한 곳은 회사로 거르지 않는다. 방은 목록에 남고 원칙 · 마일스톤 · 목표만 404가 될 수 있다. 화면까지는 확인 못 함. | proposal 「What Changes」, `server/index.js:738` | ⚠️ | 404의 범위가 방인지 세 기록인지 적고, 방이 보인다면 패널에 무엇이 보이는지도 적는다. |
| A4-1 | **기존 요구와 모순.** 기존 스펙은 「목표가 생기기 전부터 있던 프로젝트를 주인이 처음 열 때」 모델로 목표를 찾는다. 델타는 옛 프로젝트를 여는 것만으로 쓰거나 모델을 부르지 않는다(MUST NOT). 기존 요구는 델타에 없어 그대로 남는다. | `project-goals` 「대화 · 메일 · 받아쓴 글에서 목표를 찾으면 초안으로만 알린다」(「읽는 때」) ↔ 델타 `project-record` 「보기」. 코드는 델타 쪽이다(`server/lib/projectGoals.js:584-586`). | ❌ | 그 요구를 MODIFIED로 더해, 기록이 없는 옛 프로젝트는 열 때 찾지 않고 첫 고치기나 주인의 턴 뒤에 찾는다고 적는다. |
| A4-2 | **MODIFIED에서 규칙이 빠졌다.** 「관리자가 회사를 정해 주면 그때부터 고칠 수 있다. 주인이 그 회사에 있어야 한다」가 까닭 없이 사라졌다. design은 어느 테넌트에서도 고칠 수 없는 프로젝트의 유일한 길로 이것을 쓴다. | `project-record` 「기존 프로젝트의 회사는 확실할 때만 정하고, 아니면 읽기만 하게 둔다」 ↔ 델타, design 결정 3, `server/lib/projectBackfill.js:81-93` | ❌ | 관리자 지정 규칙과 시나리오를 델타에 되살린다. |
| A4-3 | 스크립트가 회사를 정하는 조건이 「어긋나지 않을 때만」으로 줄었다. 「주인이 어느 회사에도 없으면 흔적의 회사」 같은 세부가 빠졌다. | 같은 요구의 첫 항목, `server/lib/projectBackfill.js:58-65` | ⚠️ | 원래 문장을 옮긴다. |
| A4-4 | `agent-browser` 1개와 `project-room` 4개 요구는 이번에 바꾸는 문장 말고는 원래 내용과 시나리오를 옮겼다. | 델타와 `openspec/specs`의 같은 요구를 견줌 | ✅ | — |
| A5-1 | 열린 다른 change가 없다. | `openspec/changes/*/proposal.md`는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 모듈이나 테이블이 없다. 서버와 스크립트가 같은 `addRow` · `tracesSql` · `movePrinciples` · `moveOne`을 쓴다. | `server/lib/projectStore.js:33-99`, `server/lib/projectBackfill.js:7` | ✅ | — |
| B2-1 | 쓰기는 `withProject` 한 길이고, 읽는 쪽은 같은 회사 조건(`oursSql`)을 쓴다. 상태를 두 곳에서 고치지 않는다. | `server/lib/projectStore.js:38`, `projectMilestoneStore.js:40`, `projectNoteStore.js:30` | ✅ | — |
| B2-2 | 여러 테넌트에 있는 주인의 프로젝트는 처음 고친 테넌트로 굳고, 옮기는 화면은 범위 밖이다. 주인이 말만 해도 턴 뒤 AI가 굳힐 수 있다. | proposal 「위임 판단」 · 「범위 밖」, design 결정 5 | ⚠️ | 위임 판단에 「말한 것만으로도 정해질 수 있다」를 밝힌다. |
| B3-1 | **필수 그림이 없다.** flowchart 하나뿐이고 classDiagram, sequenceDiagram, 「배포 변화 없음」이 없다. | design.md 「어떻게 되나」 ↔ `openspec/config.yaml` rules.design, `openspec/schemas/spec-driven-lite/schema.yaml` 「그림」 | ❌ | 두 그림(실패와 404 길 포함)과 「배포 변화 없음」 한 줄을 더한다. |
| B3-2 | ADR의 Goals / Non-Goals, Risks / Trade-offs, 결과 절이 없다. proposal에도 Capabilities와 Impact가 없다. | design.md, proposal.md ↔ schema.yaml | ⚠️ | 짧게 채운다. |
| B3-3 | 잠금 순서, 동시 만들기, 메모리에 상태를 두지 않는 것이 적혀 있고 코드와 맞는다. 살펴본 저장 · 판정 코드에 사람 말의 뜻을 정규식으로 읽는 곳은 없다. | design 「여러 사용자 · 여러 서버」, `server/lib/projectStore.js:79-99` | ✅ | — |
| B4-1 | 델타는 실패하면 기록까지 모두 되돌린다고 한다. 턴 뒤 목표 찾기는 모델을 부르기 전에 다른 트랜잭션에서 기록을 만들고 옮긴다. 모델이 실패해도 회사는 정해진 채 남는다. design에 이 길이 없다. | 델타 「처음 고치기」 ↔ `server/lib/projectGoals.js:554-558` · `685-697` | ⚠️ | 모델이 답한 뒤 기록을 만들거나, 이 예외를 스펙과 design에 적는다. |
| B4-2 | 할 일 1.7 「독립 검증 1회 — verify.md」가 끝난 것으로 표시됐지만 파일이 없다. | tasks.md 1.7, change 폴더 | ⚠️ | 검증 결과를 저장한 뒤 표시한다. |

## 고칠 것
1. **A4-1** — `project-goals` 「대화 · 메일 · 받아쓴 글에서 목표를 찾으면 초안으로만 알린다」를 MODIFIED로 더해, 옛 프로젝트를 열 때는 모델을 부르지 않는다는 규칙과 맞춘다.
2. **A4-2** — 델타 `project-record`에 관리자가 회사를 정하는 규칙(주인이 그 회사에 있어야 함)과 시나리오를 되살린다.
3. **B3-1** — design.md에 classDiagram, sequenceDiagram, 「배포 변화 없음」을 더한다.

## 사람에게 물을 것
없음

판정: 고칠 것 3 · 물을 것 0

<!-- spec-check · 2026-12-26 19:45 · 단계 all · 모델 opus · 117초 · docs=f8a4c858a9d03430 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
