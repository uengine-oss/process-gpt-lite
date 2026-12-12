# 검증 — knowledge-types (2026-12-12 23:00 · 단계 A+B)

## 요약
proposal, design(결정 1~14와 결과), 델타 18개를 읽었습니다(knowledge-types ADDED 11개, MODIFIED 17개 스펙). 관련 기존 스펙(skill-lifecycle · folder-skills · folder-github-sync)과 바뀐 코드(`skills.js` · `knowledgeType.js` · `src/knowledgeType.js`)도 대조했습니다.

22:54 검증의 고칠 것 둘은 고쳐졌습니다.
- 배포 그림이 생겼습니다.
- 구성원 사본은 이제 쓸 때 맞추고, 원자적으로 바꿉니다.

물을 것(놓기와 GitHub · 내 PC 경로의 차이)은 사용자 답 12-12 「지식이었던 적이 없는 스킬은 지금 규칙」으로 정해졌습니다. 남은 것은 모두 ⚠️ 입니다. 가장 큰 것은 다음 둘입니다.
- 같은 사람의 두 턴이 동시에 사본을 만들 때 임시 폴더가 남습니다.
- folder-skills 「같은 이름의 스킬은 덮어쓰지 않는다」의 반영 권한 문구가 이 change와 맞지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 | proposal 「What Changes」 · 「확인할 것」 ↔ knowledge-types 「한 항목의 유형」 · 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」 · 「반영 밖의 경로」 | ✅ | 판정 차례, 소유자 · 작성자 권한, 「쓰는 곳은 조건이 아님」, (나) 결정이 서로 맞습니다 |
| A1-2 | 같은 스킬 폴더인데 등록 길마다 규칙이 다름 | 「끌어다 놓아…」(처음부터 스킬 · 비공개) ↔ 「파일이 나중에 들어오는 등록…」(지식에서 온 스킬 · 「구성원」), design 결정 6 「범위(사용자 답 12-12)」 | ✅ | 사용자 답으로 정해졌고 까닭이 적혀 있습니다 |
| A1-3 | 되돌렸다가 다시 바꾸면 규칙이 바뀜 | 결정 5(처음부터 스킬인 항목도 되돌릴 수 있음) + 결정 4 · 6 `from_knowledge` | ⚠️ | 처음부터 스킬인 항목이 「되돌리기 → 스킬로 바꾸기」를 거치면 편집자도 main에 쓰게 됩니다. 작성자 · 소유자만 할 수 있어 권한 빈틈은 아닙니다. design Risks에 한 줄 적기 |
| A2-1 | 시나리오와 빠진 흐름 | KT-I-03(동시 색인) · KT-I-11(자리 참) · KT-I-13(거절 · 동시) · KT-I-14 · KT-I-17 · F-KT-08, 「업무 키트」 탭 빈 상태, 미리 보기 닫기 | ✅ | 취소 · 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시가 모두 있습니다 |
| A2-2 | 유형 바꾸기 요구에 크기 한도 거절이 없음 | design 결정 4 표 · API 표(413) ↔ knowledge-types 「등록한 뒤에도…」 조건 목록(413 없음, 「파일이 나중에…」의 한도 줄에만 있음) | ⚠️ | 조건 목록에 「스킬 등록 한도를 넘으면 413」을 더하기 |
| A2-3 | 회사에 공유한 「지식에서 온 스킬」은 지울 길이 없음 | 결정 5(회사 공유는 되돌리지 않음) + 「항목 휴지통 대신 지식으로 되돌리기」 | ⚠️ | 범위 밖으로 까닭이 적혀 있습니다(회사 설치 해제 경로 없음). 후속 change로 |
| A3-1 | 서버가 권한을 확인함 | `knowledgeType.js:156 · 192 · 222 · 236`(owner_only · author_only 403), `routes/folders.js:514`(skillAudience), 결정 6 `assertMainWrite` | ✅ | — |
| A3-2 | 사본 정리 | `service.js:375 pruneMemberCopies`(구성원 변경), `routes/folders.js:514`(비공개로), `skills.js:364`(되돌리기), `knowledgeType.js:422`(10분 정리) | ✅ | 결정 14 「구성원에서 빠지면 지움」과 맞습니다 |
| A3-3 | 같은 사람의 사본을 동시에 만들 때 | `skills.js:193-197 copyTo` — 두 턴이 같은 자리에 동시에 쓰면 뒤쪽 `rename(stage, target)`이 실패합니다(대상이 비어 있지 않음). 그 턴은 그 스킬을 빼고 진행하고, `.new-*` 폴더는 지워지지 않습니다 | ⚠️ | 실패할 때 stage를 지우기, 또는 10분 정리 틀이 남은 `.new-*` · `.old-*`를 치우기. design 여러 대 절에 한 줄 적기 |
| A3-4 | 턴마다 드는 비용과 상한 | `memberSkillsNote` — 턴마다 스킬 20개까지 `runAccess` · `canMerge` · `runSettingsOf`(git ls-tree · cat-file)를 앱 서버에서 돌립니다. 회사별 상한은 후속 change(skill-upload-company-cap)로 넘겼습니다 | ⚠️ | 복사는 main이 바뀔 때만 하지만 git 읽기는 턴마다 합니다. `member_copies`에 실행 설정 결과를 같은 main 커밋 기준으로 적어 두면 턴마다 읽지 않아도 됩니다 |
| A3-5 | 환경 변수 · 다국어 · 휴대폰 | `PRO_TYPE_STALE_MS` → `server/.env.example` · `install/README.md`. F-KT-04 · 06 · 09 · 10(390 · 밤 화면 · 영어) | ✅ | — |
| A4-1 | folder-skills 「같은 이름의 스킬은 덮어쓰지 않는다」 | base 139~141줄은 반영 권한을 「작성자 · 담당자」로만 적습니다. 지식에서 온 스킬은 편집자 이상도 반영 권한이 있습니다(skill-lifecycle MODIFIED) | ⚠️ | 22:54 지적이 그대로 남아 있습니다. MODIFIED로 넣어 「반영 권한이 있는 사람(스펙 `knowledge-types`)」으로 고치기 |
| A4-2 | skill-lifecycle 「메인이 바뀌면 fork 에 메인을 합치고…」 | 계기가 「반영」뿐인데, knowledge-types가 「반영 밖의 경로」를 계기로 더합니다. tasks 6.2b(미완)가 아카이브 때 옮깁니다 | ⚠️ | 까닭이 적혀 있습니다. 아카이브 때 꼭 옮기기 |
| A4-3 | MODIFIED가 원문을 빠짐없이 옮겼나 | skill-lifecycle 세 요구(base 13 · 53 · 158줄)와 folder-github-sync 「받기」(base 63~75줄)를 델타와 하나씩 대조 | ✅ | 바뀐 문장 말고는 원문 그대로입니다 |
| A4-4 | 사본 맞추기 문구 | folder-github-sync MODIFIED 「실행이 읽는 그 스킬의 사본을 `main`에 맞추고」 ↔ knowledge-types 「구성원 사본은 쓸 때」 | ⚠️ | 「작성자 사본 · 회사 설치본(구성원 사본은 쓸 때)」로 맞추기 |
| A5-1 | 열린 다른 change | `openspec/changes/*`(archive 제외)에는 knowledge-types뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 씀 | `kit.js matchGlob` · `isSkillMd`, `templates.js`(키트 지정), `skills.js materialize` · `canMerge` · `copyTo`, `startSweeper` 틀. 새 테이블 · 칸 · 서비스 없음(결정 1 · 9) | ✅ | — |
| B1-2 | 화면 쪽 glob 비교가 두 벌 | `src/knowledgeType.js:22 matchGlob` ↔ `src/folderDrop.js:90 globRe`. 결정 2는 「globRe를 먼저 확인」이라고만 하고 결과가 없습니다. KT-U-02(같은 답 시험)는 있습니다 | ⚠️ | 「결과」 절에 globRe를 쓰지 못한 까닭을 한 줄 적기 |
| B2-1 | 같은 `kind`에 규칙 두 벌 | 결정 6 — `from_knowledge`의 판단은 `service.js fromKnowledge` · `writesAsKnowledge` 한 곳 | ✅ | — |
| B2-2 | 기존 계약 | 결정 6 · API 표(`canMerge` 403) ↔ folder-github-sync · champion-folders · folder-refs MODIFIED | ✅ | 예외를 각 스펙에 MODIFIED로 옮겼습니다 |
| B3-1 | design 형식 | classDiagram · sequenceDiagram 넷(실패 · 거절 포함) · 배포 flowchart · 「여러 사용자 · 여러 서버 환경」 절 | ✅ | — |
| B3-2 | 배포 그림의 subgraph | config `rules.design`(「파드 · 서비스 · 외부 시스템마다 subgraph」) ↔ design 「배포」 flowchart(subgraph 없음) | ⚠️ | BFF 파드 · DB · 홈페이지를 subgraph로 묶기 |
| B3-3 | 사람 말을 코드로 읽지 않음 | `knowledgeType.js` — `includes`는 경로 `/` · 상태값만 봅니다. `memberSkillsNote`의 `said.includes('/'+name)`은 `/이름` 꼴(구조)만 봅니다. 스킬은 모델이 고릅니다 | ✅ | — |
| B3-4 | 기존 낱말 읽기가 남음 | `privateSkillFor`(작성자 비공개 스킬을 낱말로 고름)는 이 change가 넓히지 않고 PR #6으로 넘깁니다(결정 14) | ⚠️ | 까닭이 적혀 있습니다. PR #6을 따라가기 |
| B3-5 | 메모리 자리 · 임대 | design 「무게와 상한」 — 「올리는 중」 자리는 서버 메모리라 「서버 수 × 2」, 늘릴 때 Redis 임대 | ⚠️ | 한계와 확장 방법이 적혀 있습니다(config 원칙 충족) |
| B3-6 | 공개 저장소 · 이름 | 시나리오 인물 · 회사는 가상이고, 비밀값은 없습니다 | ✅ | — |
| B4-1 | 설계와 요구의 일치 | 결정 3 ↔ 「파일이 나중에…」, 결정 4 · 5 ↔ 「유형 바꾸기」, 결정 6 ↔ 「반영 밖의 경로」, 결정 14 ↔ 「공개 범위 「구성원」」, API 표 ↔ 거절 코드 | ✅ | 결정 13이 14 뒤에 있는 차례만 바로잡기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-12 23:00 · 단계 all · 모델 opus · 117초 · docs=61898397e018f12a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
