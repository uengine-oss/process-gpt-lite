# 검증 — project-start-pick-types (2026-12-13 06:36 · 단계 A+B)

## 요약
proposal, 스펙 델타(knowledge-types 추가 1 · 수정 2, skill-lifecycle 수정 1), design.md, tasks.md를 읽었습니다. 기존 스펙 `knowledge-types` · `skill-lifecycle` · `template-folders`와 대조했고, 코드(`threadFolders.js` · `projectPick.js` · `skillForks.js` · `localAgents/chat.js`)와 통합 시험도 확인했습니다.

- **지난 검증의 ⚠️ A2-2는 고쳐졌습니다.** 「비공개」 스킬 프로젝트에서 다른 구성원의 턴이 어떤 권한으로 도는지가 이제 정해져 있습니다.
  - 스펙: 델타의 권한 줄 「프로젝트에 함께하는 사람의 턴도 같은 규칙」
  - 코드: `folderOpenTo`가 `runAccess`를 확인합니다(`threadFolders.js:279`).
  - 「내 PC」: `localAgents/chat.js:165`가 같은 `folderOpenTo`를 거칩니다.
- **❌는 없습니다.**
- **남은 것:** 스킬로 시작한 프로젝트의 결과물이 어디에 남는지는 아직 사람의 답이 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 함 | proposal 「What Changes」와 델타 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」를 대조. 목록 · 아이콘 · 유형 고르기 · 같은 연결 · 권한 · 범위 밖이 같음 | ✅ | — |
| A1-2 | 같은 상황에 같은 결과 | 「비공개」로 둔 처음부터 스킬인 항목: 새로 시작하면 403(PSP-I-03). 남의 그 스킬 프로젝트에 구성원으로 들어가도 턴이 열리지 않음(델타 권한 셋째 줄). 둘이 같은 문(`runAccess`)을 씀 | ✅ | — |
| A1-3 | proposal이 델타보다 좁음 | proposal에는 개선 후보 「프로젝트에서」(skill-lifecycle 델타), 함께하는 사람의 턴 규칙, SKILL.md 안내가 없음. 델타와 design 결정 6 · 9에 위임 판단으로 적혀 있음 | ⚠️ | proposal 「What Changes」에 한 줄씩 더하면 좋음 |
| A2-1 | 주 흐름 · 빈 상태 · 권한 없음 · 두 번 고르기 · 실패 | 델타 「유형 고르기」(빈 유형 문구), 「두 번 골라도 항목은 하나」, 「실패할 때」(스킬 목록 실패 · 열기 실패 · 서버 거절). 시나리오는 F-PSP-01~04, PSP-I-02~05 | ✅ | — |
| A2-2 | 함께하는 사람의 턴 | 델타 권한 줄 「프로젝트에 함께하는 사람의 턴도 같은 규칙」. PSP-I-03 AND. 통합 시험 `projectStartPick.integration.test.js:207,218` | ✅ | — |
| A3-1 | 다국어 · 휴대폰 · 밤 화면 · 서버 권한 확인 | 델타의 영어 라벨, 390에서 넘치지 않음, 「서버에서도 확인한다」. i18n에 「작업할 수 있는 스킬이 없어요.」 등이 있음(`ko-en.json:2586-2587`). 서버 문구는 `L()`로 두 말 | ✅ | — |
| A3-2 | 공개 저장소의 녹화 링크 | proposal 「첨부」의 Google Drive 주소. 녹화에 실제 데이터가 있는지는 확인 못 함(지난번과 같은 지적) | ⚠️ | 링크의 공개 범위를 확인하거나 링크를 빼기 |
| A3-3 | 여러 사용자 · 상한 | 새 상태가 없고 무거운 일도 늘지 않음. 그래서 상한 · 「준비 중」 시나리오는 해당 없음(config rules.specs). design 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| A4-1 | MODIFIED 「지식 목록의 탭은 …」 | `knowledge-types/spec.md:179-194`와 대조. 「유형 표시」 한 줄만 바뀌었고 나머지와 F-KT-06은 그대로 옮김 | ✅ | — |
| A4-2 | MODIFIED 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」 | `knowledge-types/spec.md:196-244`와 대조. 203행에 「다만 새 프로젝트의 항목으로 고르는 일은 한다」만 더해졌고 시나리오 6개는 그대로 | ✅ | — |
| A4-3 | MODIFIED 「메인 스킬에 개선 후보가 저절로 모인다」 | `skill-lifecycle`과 대조. 종류 「프로젝트에서」와 PSP-I-04만 더해짐. 「처음부터 스킬인 항목은 반영 권한만」(`knowledge-types:138`) 및 「변형으로 낸다」와도 맞음 | ✅ | — |
| A4-4 | 업무 키트 연결이 기존과 같음 | `template-folders` F-TF-05(칩 「업무 키트로 시작」 · 작업 공간 막대)와 F-PSP-02가 같음 | ✅ | — |
| A4-5 | 「내 PC」 CLI의 SKILL.md 안내 | `local-agents` 「프로젝트 방의 계획과 규칙은 「내 PC」의 CLI에도 전달된다」와 다름. 델타와 design Risks에 「서버 턴만」이라고 까닭과 함께 적혀 있음 | ⚠️ | 후속 change로 둠(위임 판단) |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*`(archive 제외)에 다른 change 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 연결 · 권한 · 항목 만들기를 다시 씀 | `TF.projectFolder`/`folderFrom`/`linkProject`, `SK.runAccess`, `SK.ensureSkillFolder`, `TPL.makeWorkspace`를 그대로 씀. `kindOf`는 한 줄만 더함(`skillForks.js:256-257`). 새 API · 새 테이블 없음 | ✅ | — |
| B1-2 | 아이콘과 공개 범위 말을 한 곳에 둠 | `projectPick.js:8`이 `knowledgeType.js`의 `TYPE_ICON` · `audienceOf` · `audienceWord`를 읽음(결정 7 · 10) | ✅ | — |
| B2-1 | 기존 계약과 충돌 없음 | 채팅 붙이기의 400 유지(`threadFolders.js:161`). 프로젝트 변형은 `skill_fork`가 아님. 반영은 `canMerge` · `afterMerge` 그대로. 「내 PC」는 `folderOpenTo`를 함께 씀(`localAgents/chat.js:165`) | ✅ | — |
| B2-2 | 화면 판정과 서버 판정이 두 곳에 있음 | 화면은 `skillMayWork`(`projectPick.js:19`), 서버는 `access` + `runAccess`. design 결정 2에 「화면이 서버보다 넓은 경우는 없다」와 시험 근거가 적혀 있음 | ⚠️ | 그대로 두어도 됨 |
| B3-1 | design 형식 | 머리말, Context, Goals/Non-Goals, Decisions(고르지 않은 안), classDiagram, sequenceDiagram 둘(실패 길 포함), 「배포 변화 없음」, 여러 사용자 · 여러 대일 때, Risks, 결과가 모두 있음. 다만 결정 기록이 `D-1213-NN` 자리표시 그대로이고, 결정 9의 종류 이름 「원래 지식에서」가 스펙의 「원래 폴더에서」와 다름 | ⚠️ | 번호를 채우고 낱말을 스펙에 맞추기 |
| B3-2 | 사람 말의 뜻을 코드로 읽는지 | `skillNote`는 `folder.kind`만 봄. `projectPick.js`는 유형 · 역할 필드로만 거름. `folderFrom`의 정규식(`threadFolders.js:156`)은 UUID 꼴만 구분하므로 구조 판정임 | ✅ | — |
| B3-3 | 여러 사용자 · 여러 대 | 새 상태 없음. `runAccess`는 매 요청 DB에서 확인. 동시에 여는 경우는 기존 `ensureSkillFolder`와 같음. 무거운 일 없음 | ✅ | — |
| B3-4 | 새 설정 값 · 서버 권한 | 환경 변수 없음. 권한은 서버가 확인함(`folderFrom:167` 403, `folderOpenTo:279`) | ✅ | — |
| B4-1 | 설계와 요구가 맞음 | 델타의 다음 항목이 design 결정 1~10과 그림에 하나씩 대응함: 목록 · 아이콘 · 유형 고르기 · 칩 · 같은 연결 · 설치 스킬 열기 · 권한(함께하는 사람의 턴 포함) · SKILL.md 안내 · 지식 막대 「스킬」 · 「프로젝트에서」 · 실패 흐름 | ✅ | — |
| B4-2 | tasks 연결과 남은 일 | tasks 1.1~1.7이 시나리오 ID와 연결됨. 3.2(영상)와 3.3(PR)은 아직 하지 않음 | ⚠️ | 병합 전에 끝내기 |

## 고칠 것
없음

## 사람에게 물을 것
1. **스킬로 시작한 프로젝트의 결과물은 어디에 남아야 하나요?** 지난 두 번의 검증에서 물었고, design 「결과」에 「오케스트레이터에게 넘김, 답이 오기 전까지 (가)」로 적혀 있습니다. 아직 답이 없습니다.
   - 지금 설계에서는 결과물이 스킬 항목의 프로젝트 변형에 쌓입니다.
   - 그래서 「반영」하면 결과물이 스킬 저장소로 들어갑니다. 반영 권한이 없는 사람의 반영 요청은 작성자의 개선 후보 「프로젝트에서」로 갑니다.
   - 고를 수 있는 안:
     - (가) 지금 설계대로 둡니다. 반영할 때 사람이 결과물과 스킬 변경을 골라냅니다.
     - (나) 결과물은 프로젝트 자체 지식에 두고, 스킬은 일하는 방법으로만 읽습니다. 연결이 둘이 되므로 「같은 항목 · 같은 연결」에 예외가 생깁니다.
     - (다) 지금처럼 하되, 반영과 후보에서는 스킬 파일만 고를 수 있게 합니다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-13 06:36 · 단계 all · 모델 opus · 96초 · docs=50c0361a692e9cca · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
