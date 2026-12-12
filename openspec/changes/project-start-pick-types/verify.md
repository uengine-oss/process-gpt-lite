# 검증 — project-start-pick-types (2026-12-13 08:01 · 단계 A+B)

## 요약
proposal, 스펙 델타 4개(knowledge-types · skill-lifecycle · template-folders · folder-refs), design, tasks를 읽었습니다. 관련 기존 스펙과 바뀐 서버 코드(`threadFolders.js` · `refs.js` · `service.js` · `skills.js` · `projectPick.js`)도 대조했습니다. 고른 스킬 · 업무 키트를 「읽는 원본」으로 두는 2판은 사용자 결정과 기존 모듈 재사용에 맞습니다. 다만 고칠 것이 하나 있습니다. 프로젝트 연결 정보의 `sources` 에는 원본 slug와 이름이 실리는데, 이것이 읽을 권한을 따지지 않고 방의 모든 사람에게 갑니다. 이는 `folder-refs` 의 「원본을 못 읽는 사람에게는 slug를 보이지 않는다」 약속(RF-E-05)과 부딪칩니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 함 | proposal 「사용자 결정(2026-12-13)」 ↔ knowledge-types ADDED 「…지식 · 스킬 · 업무 키트를 고른다」의 「스킬 · 업무 키트는 읽는 원본이다」 ↔ design 결정 3 · 6-1 | ✅ | — |
| A1-2 | 「처음부터 스킬인 항목은 참조 원본이 될 수 없다」의 예외가 세 곳에서 같음 | knowledge-types MODIFIED 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」(「다만 새 프로젝트의 …에서 고를 수 있다」) · folder-refs MODIFIED 「참조는 구성하는 폴더의 편집자가…」 시나리오 · `refs.js:427`(`S.projectOf(folder)`일 때만 풂) | ✅ | — |
| A1-3 | 사용자 말은 「지식이나 스킬이나 워크키트」 모두를 말하는데, 지식을 고른 프로젝트는 지금처럼 변형에서 일함 | proposal 「위임 판단(같은 날 — 범위)」 · design 「Risks」 첫 항목 | ⚠️ | 위임 판단으로 까닭이 적혀 있음. 후속 change에서 사용자가 정하도록 보고만 하면 됨 |
| A2-1 | 주 흐름 · 빈 상태 · 실패 · 권한 없음 · 두 번 고르기 시나리오 | knowledge-types ADDED 「실패할 때」 · 「유형 고르기」(빈 문구) · PSP-I-03 · PSP-I-04(두 번 골라도 항목 하나) · F-PSP-01~04 | ✅ | — |
| A2-2 | 참조 자리를 못 만들면 경고만 남기고 프로젝트는 고른 스킬 없이 시작됨. 사용자는 이를 알 수 없음 | design 결정 3의 2번(「자리를 못 만들면(드묾) 경고만」) · `threadFolders.js:166`(`.catch(console.warn)`). 스펙 「실패할 때」에는 이 경우가 없음 | ⚠️ | 스펙 「실패할 때」에 이 경우의 결과를 적기. 예: 띠가 없고 방에 「스킬을 연결하지 못했어요」 안내 |
| A3-1 | 다국어 · 휴대폰 · 밤 화면 · 태블릿 터치 | ADDED 「유형 고르기」(영어 · 휴대폰 단추 줄) · F-PSP-02(390, 단추 높이 30px 이상) · F-PSP-03(영어) | ✅ | — |
| A3-2 | 권한을 서버에서도 확인함 | ADDED 「권한은 지금과 같다」(직접 요청하면 403, 프로젝트 · 연결이 생기지 않음) · PSP-I-03 · `folderFrom(..., {project:true})` + `runAccess`(design 결정 2) | ✅ | — |
| A3-3 | 「내 PC」 CLI 실행에는 일하는 방법 안내가 없고, 키트의 `.claude` 가 작업 폴더에 펼쳐지지 않음 | ADDED 「이 안내는 서버 에이전트의 턴에 붙는다」 · design 「Risks」 3·4번째 항목 | ⚠️ | 범위 밖으로 까닭이 적혀 있음. 그대로 두어도 됨 |
| A3-4 | 아무도 열지 않은 설치 스킬을 두 사람이 동시에 처음 고를 때 | `skills.js:110-134` `ensureSkillFolder` — 이름으로 찾은 뒤 insert하며 유일 제약을 확인하지 않음(이 change 전부터 있던 코드) | ⚠️ | 확인 못 함. 이 change가 새로 낸 문제는 아니지만 입구가 하나 늘었으니 PSP-I-04에 동시 요청 사례를 더하면 좋음 |
| A4-1 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼는가 | 다섯 요구 모두 원문 + 추가 문장 꼴이고 시나리오도 모두 옮겨짐: `specs/knowledge-types` 「지식 목록의 탭은…」 · 「등록한 뒤에도…」, `skill-lifecycle` 「메인 스킬에 개선 후보가 저절로 모인다」, `template-folders` 「템플릿으로 시작하면…」, `folder-refs` 「참조는 구성하는 폴더의 편집자가…」 | ✅ | — |
| A4-2 | 고르기 목록의 지식 줄에서 유형 낱말 「지식」이 빠지고 역할 표시로 바뀜 | 기존 「지식 목록의 탭은…」(「지식 고르기 목록에는 유형 낱말(「지식」 · 「업무 키트」)」) → 델타(아이콘 + 스킬 · 업무 키트 낱말만) · ADDED 「지식 줄에는 내 역할」 | ✅ | 의도된 변경이고 서로 맞음 |
| A4-3 | 원본을 못 읽는 프로젝트 구성원에게도 원본 slug와 이름이 「읽는 원본 띠」로 보임 | `folder-refs` 「참조는 구성하는 폴더의 편집자가…」(자리 이름은 모든 구성원에게 보이므로 기본값은 「참조 N」) · RF-E-05(「윤도하가 받는 자리 목록 … 원본의 slug가 하나도 없다」) · 「읽을 때마다 보는 사람의 원본 권한을 확인한다」 ↔ ADDED 「프로젝트 위에는 … 읽는 원본 띠 … 이름」(권한 조건 없음) · `threadFolders.js:116-131,171-183`(`payloadOf` 와 `sourcesOf` 에 보는 사람이 없고 `slug` · `label` 을 실음) · `announce` → `emitToRoom` 으로 방 전체에 보냄 | ❌ | 띠와 `sources` 를 보는 사람의 원본 권한으로 거르기(원본을 못 읽으면 slug를 빼고 「볼 수 없는 참조」로 보이기). 스펙 ADDED의 띠 항목과 F-PSP 시나리오에 이 조건을 적기 |
| A4-4 | `template-folders` 의 두 입구(고르기 창은 참조, 「이 키트로 일 시작」 · 채팅 카드는 작업 공간)가 모양이 다름 | template-folders MODIFIED · 「채팅에서 프로젝트로 올릴 때…」(바뀌지 않음) · design 결정 5 · 「Risks」 | ⚠️ | 위임 판단(후속)으로 적혀 있음 |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*/proposal.md` 에는 이 change뿐임 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 프로젝트 자체 지식 · 참조 자리 · 항목 만들기 · 고침 경로를 모두 기존 것으로 씀 | `TF.linkPicked` → `PF.createFor` · `REFS.add`(`threadFolders.js:158-169`), `F.openSkill` → `ensureSkillFolder`, 고침은 `skillMention` · `work.startChatWork` · `SF.candidates` | ✅ | — |
| B1-2 | 목록은 새 GET 없이 기존 두 목록을 합침. 아이콘 · 공개 범위 말은 한 곳에 둠 | design 결정 1 · 7 · 10, `src/projectPick.js`(`isKit` 재사용), `src/knowledgeType.js` `TYPE_ICON` · `audienceWord` | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다루지 않음. 연결은 `pro_thread_folders` 한 줄, 읽기는 `pro_folder_refs` | design 결정 3 「고르지 않은 안」의 3번째 · `refs.js:444` | ✅ | — |
| B2-2 | 권한 판단이 `S.roleOf` 의 스킬 규칙(작성자 · 담당자 · 회사 공유 runner)과 같음 | `service.js:93-108` · `refs.js:423` · `sourceNote` 도 `roleOf` 로 거름(`threadFolders.js:191-194`) | ✅ | 띠에만 이 거르기가 없음 — A4-3 |
| B3-1 | 설계 형식: classDiagram · sequenceDiagram 둘 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 | design.md 「그림」 · 「여러 사용자 · 여러 대일 때」(새 상태 없음, `sourcesOf` 한 질의, 캐시 없음) | ✅ | — |
| B3-2 | 사람 말의 뜻을 코드로 읽지 않음 | 고침 판단은 모델 읽기(`skillMention` · `readFolderEdit` = 스킬 `folder-edit-request`). 새 코드의 `includes` · `test` 는 역할 · UUID 같은 구조만 봄(`projectPick.js:22,30` · `threadFolders.js:216`). 판단은 원본 종류로만 함(design 결정 6) | ✅ | — |
| B3-3 | 새 환경 변수 · 비밀값 · 실제 이름 | 배포 · 설정 변화 없음. 시나리오 인물은 가상 이름 | ✅ | — |
| B4-1 | 요구와 설계가 서로 맞음(권한 · 고르기 · 띠 · 안내 · 개선 후보 「프로젝트에서」) | design 결정 2 · 3 · 6 · 8 · 9 ↔ ADDED 각 항목 · skill-lifecycle 「프로젝트에서」 · `skillForks.js:258` · `work.js:151` | ✅ | — |
| B4-2 | 참조 자리 만들기 실패를 설계는 경고만으로 처리하는데, 요구에는 이 경우가 없음 | design 결정 3의 2번 ↔ ADDED 「실패할 때」 | ⚠️ | A2-2와 같이 고치기 |

## 고칠 것
1. (A4-3) 「읽는 원본 띠」와 연결 정보의 `sources`(slug · 자리 이름)가 원본을 읽을 수 없는 프로젝트 구성원에게도 그대로 보내집니다. 이는 `folder-refs` 의 RF-E-05와 「읽을 때마다 보는 사람의 원본 권한을 확인한다」에 맞지 않습니다. 두 가지를 고쳐야 합니다.
   - 띠와 `sources` 를 보는 사람의 원본 권한으로 걸러, 원본을 못 읽는 사람에게는 slug 없이 「볼 수 없는 참조」로 보이게 합니다.
   - 스펙 ADDED의 띠 항목에 이 조건과 시나리오를 더합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-13 08:01 · 단계 all · 모델 opus · 116초 · docs=1b2aa9d8063b9dac · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
