# 검증 — project-start-pick-types (2026-12-13 08:33 · 단계 A+B)

## 요약
proposal, design(3판), 스펙 델타 5개와 그 원문 스펙, 앞 회차 verify.md(08:30)를 읽었습니다. 바뀐 코드도 봤습니다: `threadFolders.js` · `projectFolder.js` · `index.js` POST /api/threads · `localAgents/chat.js` · `FolderAttach.vue`.

앞 회차 지적 가운데 두 가지는 반영됐습니다.
- **실행 설정(A3-1):** `mayEditKit` · `leaveOffRuns` · `runsOff` 로 처리했습니다.
- **참조 자리 이름(물을 것):** 위임 판단으로 정했습니다.

**가장 중요한 지적: 앞 회차의 ❌ 「바탕 프로젝트의 「내 PC」 CLI」는 아직 그대로입니다.**
- design 결정 5 는 「「내 PC」 실행은 프로젝트 자체 지식에서 일하지 않는다」고 인정합니다.
- 그런데 같은 문서 「Risks」(design.md:274)에는 아직 「깔린 키트의 `.claude` 는 CLI 가 스스로 읽는다」가 남아 있습니다.
- template-folders 「프로젝트의 「내 PC」 CLI 도 작업 공간에서 일한다」도 범위를 좁히지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 하는가 | 두 문서 모두 「키트 하나 = 바탕, 지식 · 스킬 여럿 = 참조, 결과물은 프로젝트에만, 권한은 지금과 같다」로 같음. 대상: proposal 「What Changes」 · PO 결정과 knowledge-types 추가 요구 | ✅ | — |
| A1-2 | template-folders 수정 요구 안의 문장 충돌(앞 회차부터 남음) | template-folders 「템플릿으로 시작하면 그 프로젝트만의 작업 공간이 생긴다」: 「새 프로젝트에서 고르면 작업 공간을 만들지 않는다」 바로 뒤에 「프로젝트가 만들어지는 순간 … 작업 공간이 생기고」가 조건 없이 이어짐 | ⚠️ | 뒤 문장 앞에 「「이 키트로 일 시작」 · 채팅 확인 카드로 시작하면」을 붙이기 |
| A1-3 | 예전 `{folder: 키트}` 요청에서 키트를 깔지 못할 때(앞 회차부터 남음) | knowledge-types 추가 요구는 「업무 키트는 바탕으로 받는다」와 「깔지 못하면 프로젝트를 만들지 않는다」를 함께 정함. 그런데 `linkPicked` 가 `linkStart` 로 가서 409 `kit_seed` 를 던지면, `index.js:753` 의 `.catch(→null)` 이 그것을 삼켜 지식 없는 방이 남음 | ⚠️ | 새 길(`index.js:743-748`)처럼 방을 지우고 409를 돌려주기. 아니면 스펙에 예외로 적기 |
| A2-1 | 흐름: 권한 없음 · 20개 넘음 · 깔기 실패 · 스킬 목록 실패 · 두 번 고름 | knowledge-types 「실패할 때」, PSP-I-03 · PSP-I-05, 「아직 아무도 열지 않은 설치 스킬」(두 번 골라도 항목은 하나) | ✅ | — |
| A2-2 | 참조 자리 하나를 못 만들 때(앞 회차부터 남음) | 스펙은 「나머지로 시작하고 기록에 남긴다」고 적었지만, 실제로는 서버 로그(`threadFolders.js:207`)에만 남고 사람은 모름 | ⚠️ | 방에 「고른 참조 N개를 더하지 못했어요」 한 줄 알리기 |
| A3-1 | 깔린 키트의 실행 설정(앞 회차 지적 → 반영) | `projectFolder.js:229-269`: 키트 편집 이상이 아니면 `RUN_SETTINGS` 파일을 빼고 `runsOff` 를 남김. knowledge-types 추가 요구와 PSP-I-05 시나리오가 있음 | ✅ | — |
| A3-2 | 키트 깔기의 크기 · 시간 상한(앞 회차부터 남음) | design 「여러 사용자 · 여러 대일 때」에는 「키트가 아주 크면 첫 응답이 그만큼 늦는다」뿐. 상한이 없고, 상한을 두지 않는 까닭도 없음 | ⚠️ | 크기 · 파일 수 상한과 409를 두기. 아니면 위임 판단으로 까닭을 적기 |
| A3-3 | 다국어 · 접근성(앞 회차부터 남음) | `FolderAttach.vue:78,95,102` 의 `aria-label`(「… 빼기」 · 「프로젝트 지식 고르기」 · 「유형」)이 한국어로 고정돼 있음 | ⚠️ | `L()` 로 감싸기 |
| A3-4 | 깔린 키트 파일을 키트 구성원이 아닌 참여자도 읽음 | proposal 위임 판단 · design 결정 5 에 까닭이 있고, 후속 change 로 미룸 | ⚠️ | PR 검토 때 PO가 확인 |
| A3-5 | 권한을 서버가 확인하는가 | `projectPicks`(`threadFolders.js:168-185`)가 키트 runner + `isTemplate`, 지식 viewer, 스킬 runner(+runAccess)를 봄. 거절되면 방을 만들기 전에 끝남(`index.js:733-735`) | ✅ | — |
| A4-1 | MODIFIED 델타가 원문을 빠짐없이 옮겼는가 | project-room · template-folders · folder-refs 두 요구 · skill-lifecycle · knowledge-types 두 요구의 시나리오까지 옮겼고, 바뀐 곳만 다름 | ✅ | — |
| A4-2 | 참조 자리 이름 = 원본 이름 | folder-refs 델타와 design 10-1 에 위임 판단으로 적힘. 그런데 수정하지 않은 folder-refs 「원본을 볼 수 없는 구성원에게는 잠긴 자리…」에는 「원본 폴더의 … 이름 … 어디에도 나오지 않는다」가 그대로 있음 | ⚠️ | 그 요구에 「자리 이름표는 더한 사람이 붙인 것이라 원본 이름과 같을 수 있다」는 한 줄을 더하는 MODIFIED 넣기 |
| A4-3 | 「내 PC」 CLI 요구와 부딪침(앞 회차 ❌, 고쳐지지 않음) | 원문: template-folders 「프로젝트의 「내 PC」 CLI 도 작업 공간에서 일한다」(업무 키트에서 시작한 프로젝트의 CLI는 키트 파일이 든 작업 폴더에서 일하고, 결과물은 그 프로젝트에 남음, F-TF-08). 이 요구는 수정되지 않았음. 실제로 바탕 프로젝트는 `chat.js:159,182` 에서 `personalWhere` 로 가서 키트 파일이 없고 결과물도 프로젝트 지식에 남지 않음. knowledge-types 델타 17행은 「안내」만 범위 밖으로 적었음 | ❌ | template-folders MODIFIED로 「새 프로젝트 화면에서 바탕으로 깐 프로젝트」를 빼거나 범위 밖으로 적기. 아니면 CLI를 프로젝트 지식에서 돌리기 |
| A4-4 | 「포크하기」를 숨기는 조건(앞 회차부터 남음) | project-room 「업무 키트로 시작한 프로젝트에서는 보여 주지 않는다」가 바탕 프로젝트에도 걸리는 것처럼 읽힘 | ⚠️ | 「작업 공간에서 일하는 프로젝트」로 좁히기 |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*` 에는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 쓰는가 | `GET /folders` · `GET /folders/skills` 를 합침. `TYPE_ICON` · `audienceOf` 는 한 곳에 있음. `REFS.add/resolve` · `PF.createFor` · `ensureSkillFolder` · `skillMention` · `work.startChatWork` 를 그대로 씀. `RUN_SETTINGS` · `frontRuns` 도 그대로 씀(`projectFolder.js:233-234`) | ✅ | — |
| B1-2 | 「git archive로 꺼내기」가 네 곳(앞 회차부터 남음) | `projectFolder.js:259` 와 `skills.js:187,343,503` 이 같은 일을 함. `skills.js` 쪽은 아직 파이프라서 git 실패가 숨음 | ⚠️ | 파일로 먼저 받는 도우미 하나로 모으기 |
| B2-1 | 같은 상태를 두 곳에서 다루는가 | 연결은 `pro_thread_folders` 한 줄, 참조는 `pro_folder_refs`, 출처는 `settings.kit`. 연결을 여럿 두는 안을 버린 까닭이 결정 3 에 있음 | ✅ | — |
| B2-2 | 스킬을 참조 원본으로 허용하는 범위 | 프로젝트 자체 지식(`S.projectOf`)으로만 좁힘. folder-refs 델타와 맞음 | ✅ | — |
| B3-1 | design 형식 | classDiagram · sequenceDiagram 둘 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 절이 다 있음 | ✅ | — |
| B3-2 | 실패 흐름 그림(앞 회차부터 남음) | 주 흐름의 alt 에 403 · 400 만 있음. 409 `kit_seed`(방 · 자체 지식 지움) 갈래가 없음 | ⚠️ | alt 갈래 하나 더하기 |
| B3-3 | 무거운 일 · 상한 | 키트 깔기(`git archive` · 커밋)를 앱 서버가 요청 안에서 함. 사람별 · 회사별 상한이 없음 | ⚠️ | A3-2 와 같이 처리 |
| B3-4 | 뜻을 정규식 · 낱말로 읽는가 | 바뀐 코드는 역할 · 경로 목록 · 커밋 형식처럼 구조만 봄. 고침 요청의 뜻은 모델 판정(`skillMention` · `folderFor` · `readFolderEdit`)이 정함 | ✅ | — |
| B3-5 | 새 환경 변수 · 공개 저장소 | 새 설정 값이 없음. 시나리오의 사람 · 회사 이름은 지어낸 것 | ✅ | — |
| B4-1 | design 안의 「내 PC」 설명이 서로 다르고 코드와도 다름 | design.md:88(결정 5): 「「내 PC」 실행은 프로젝트 자체 지식에서 일하지 않는다」. design.md:274(Risks): 「깔린 키트의 `.claude` 는 CLI 가 스스로 읽는다 · 참조 자리 안내는 지금처럼 있고」. 코드는 `chat.js:182` 로 개인 폴더에서 돎 | ❌ | Risks 문장을 「바탕 프로젝트의 「내 PC」 실행은 개인 폴더에서 돌아 키트 · 참조 · 결과물 자리가 없다 — 후속」으로 고치기(A4-3 과 함께) |
| B4-2 | 요구와 설계가 하나씩 대응하는가 | 고르기 창 · 칩 · 띠(`sourcesFor` 잠금) · 바탕 · runsOff · 참조 · progressive disclosure · 권한 · 예전 `folder` 요청이 결정 1~12 에 하나씩 대응함. tasks 3.2c · 3.4 는 아직 열려 있음 | ✅ | — |

## 고칠 것
1. **A4-3 · B4-1: 업무 키트를 바탕으로 깐 프로젝트의 「내 PC」 CLI (앞 회차에서 넘어옴).** 그 실행은 개인 폴더에서 돕니다(`chat.js:159,182`). 그래서 깔린 키트 · 참조 자리 · 결과물 자리가 없습니다.
   - 이는 design「Risks」(design.md:274)와 다릅니다.
   - 수정되지 않은 template-folders 「프로젝트의 「내 PC」 CLI 도 작업 공간에서 일한다」와도 부딪칩니다.
   - 둘 중 하나로 맞춰야 합니다.
     - (a) CLI를 프로젝트 지식에서 돌리고, `runsOff` 를 읽어 실행 설정을 끄기.
     - (b) template-folders MODIFIED와 knowledge-types 범위 밖에 「바탕 프로젝트의 「내 PC」 실행은 이번 범위 밖」이라고 적고, Risks 문장을 사실대로 고치기.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-13 08:33 · 단계 all · 모델 opus · 90초 · docs=f10c285e865fb414 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
