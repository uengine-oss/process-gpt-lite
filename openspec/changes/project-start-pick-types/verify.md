# 검증 — project-start-pick-types (2026-12-13 08:35 · 단계 A+B)

## 요약
읽은 문서는 proposal, design 3판, 스펙 델타 5개(knowledge-types · project-room · template-folders · folder-refs · skill-lifecycle)와 각 원문 스펙, 그리고 직전 verify.md(08:33)입니다. 바뀐 코드도 봤습니다: `threadFolders.js` · `projectFolder.js` · `index.js` POST /api/threads · `projectForks.js` · `FolderAttach.vue` · `stores/app.js`.

**직전 회차의 ❌ 「바탕 프로젝트의 「내 PC」 CLI」는 이번에 해결됐습니다.** 고친 곳은 셋입니다.
- template-folders 「프로젝트의 「내 PC」 CLI 도 작업 공간에서 일한다」의 MODIFIED가 대상을 좁혔습니다.
- knowledge-types 「범위 밖」에 그 실행을 적었습니다.
- design 「Risks」(design.md:274)를 사실대로 고쳤습니다.

남은 것은 ⚠️ 뿐입니다. 위임 판단 두 가지(키트 파일을 참여자에게 공개 · 참조 자리 이름 = 원본 이름), 문장 조건 누락, 예전 `{folder: 키트}` 요청에서 실패를 삼키는 문제, 상한 없음, 이름 표에 남은 옛 칩 낱말입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 하는가 | proposal 「What Changes」 · PO 결정과 knowledge-types 추가 요구 「새 프로젝트의 「작업할 지식」에서 업무 키트 하나와 지식 · 스킬 여럿을 고른다」가 같은 내용임: 키트 하나 = 바탕, 지식 · 스킬 여럿 = 참조, 결과물은 프로젝트에만, 권한은 지금과 같음 | ✅ | — |
| A1-2 | 「내 PC」 CLI 범위(직전 ❌ → 반영) | 세 문서가 같은 말을 함: template-folders 델타 「프로젝트의 「내 PC」 CLI 도 작업 공간에서 일한다」 끝 문장(바탕 프로젝트는 대상 아님), knowledge-types 「범위 밖」, design.md:274 「Risks」 | ✅ | — |
| A1-3 | template-folders 수정 요구 안의 문장 조건(앞 회차부터 남음) | template-folders 「템플릿으로 시작하면 그 프로젝트만의 작업 공간이 생긴다」: 「새 프로젝트에서 고르면 작업 공간을 만들지 않는다」 바로 뒤에 「프로젝트가 만들어지는 순간 … 작업 공간이 생기고」가 조건 없이 이어짐 | ⚠️ | 뒤 문장 앞에 「「이 키트로 일 시작」 · 채팅 확인 카드로 시작하면」을 붙이기 |
| A1-4 | 예전 `{folder: 키트}` 요청에서 깔기에 실패할 때(앞 회차부터 남음) | knowledge-types 추가 요구는 「업무 키트는 바탕으로 받는다」와 「깔지 못하면 프로젝트를 만들지 않는다」를 함께 정함. 그런데 `index.js:753` 의 `.catch(→null)` 이 `linkPicked→linkStart` 의 409 `kit_seed` 를 삼켜서 연결 없는 방이 남음 | ⚠️ | 새 길(`index.js:743-748`)처럼 방을 지우고 409를 돌려주기. 아니면 스펙에 예외로 적기 |
| A2-1 | 흐름: 권한 없음 · 20개 넘음 · 깔기 실패 · 스킬 목록 실패 · 두 번 고름 · 고른 것 없음 | knowledge-types 「실패할 때」, 시나리오 PSP-I-03 · PSP-I-05, 「아직 아무도 열지 않은 설치 스킬」(두 번 골라도 항목은 하나), 「완료」/「닫기」 | ✅ | — |
| A2-2 | 참조 자리 하나를 못 만들 때(앞 회차부터 남음) | 스펙은 「나머지로 시작하고 기록에 남긴다」고 정함. 실제로는 `threadFolders.js:207` 의 서버 로그에만 남아 사람은 모름 | ⚠️ | 방에 「고른 참조 N개를 더하지 못했어요」 한 줄 알리기 |
| A3-1 | 권한을 서버가 확인하는가 | `projectPicks`(`threadFolders.js:168-185`)가 확인함: 키트 runner + `isTemplate`, 지식 viewer, 스킬 runner. 거절되면 방을 만들기 전에 끝남(`index.js:733-735`) | ✅ | — |
| A3-2 | 깔린 키트 파일을 키트 구성원이 아닌 참여자도 읽음 | proposal 위임 판단 · design 결정 5 에 까닭이 있고 후속 change 로 미룸 | ⚠️ | PR 검토 때 PO가 확인 |
| A3-3 | 키트 깔기의 크기 · 시간 상한(앞 회차부터 남음) | design 「여러 사용자 · 여러 대일 때」에는 「키트가 아주 크면 첫 응답이 그만큼 늦는다」뿐. 상한도, 상한을 두지 않는 까닭도 없음 | ⚠️ | 크기 · 파일 수 상한과 409를 두기. 아니면 위임 판단으로 까닭을 적기 |
| A3-4 | 다국어 · 접근성(앞 회차부터 남음) | `FolderAttach.vue:78,95,102` 의 `aria-label`(「… 빼기」 · 「프로젝트 지식 고르기」 · 「유형」)이 한국어로 고정됨 | ⚠️ | `L()` 로 감싸기 |
| A4-1 | MODIFIED 델타가 원문을 빠짐없이 옮겼는가 | 다섯 스펙의 원문과 대조함: project-room · template-folders 두 요구 · folder-refs 두 요구 · skill-lifecycle · knowledge-types 두 요구. 시나리오까지 옮겼고 바뀐 곳만 다름 | ✅ | — |
| A4-2 | 참조 자리 이름 = 원본 이름 | folder-refs 델타 · design 10-1 에 위임 판단으로 적힘. 그런데 수정하지 않은 folder-refs 「원본을 볼 수 없는 구성원에게는 잠긴 자리와 「접근 요청」을 보여 준다」에는 「원본 폴더의 … 이름 … 어디에도 나오지 않는다」가 그대로 있음 | ⚠️ | 그 요구에 「자리 이름표는 더한 사람이 붙인 것이라 원본 이름과 같을 수 있다」는 한 줄을 MODIFIED 로 더하기 |
| A4-3 | 「포크하기」를 숨기는 조건(앞 회차부터 남음) | project-room 「프로젝트 방에서 「포크하기」로 …」의 「업무 키트로 시작한 프로젝트에서는 보여 주지 않는다」가 바탕 프로젝트에도 걸리는 것처럼 읽힘. 실제 코드 `projectForks.js:105-107` 은 바탕 프로젝트를 자체 지식으로 보고 포크를 허용함 | ⚠️ | 그 문장을 「작업 공간에서 일하는 프로젝트」로 좁히는 MODIFIED |
| A4-4 | 이름 표의 칩 낱말 | knowledge-types 「「템플릿」이라고 부르던 것은 모두 「업무 키트」라고 부른다」 표(298행)에 「칩은 「· 업무 키트로 시작」」이 남아 있음. 새 칩은 「· 바탕」 | ⚠️ | 표의 칩 칸을 「· 바탕」으로 고치거나 지우기 |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*` 에는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 쓰는가 | 목록은 `GET /folders` 와 `GET /folders/skills` 를 합침. 그대로 쓰는 것: `TYPE_ICON` · `audienceOf` 한 곳, `REFS.add/resolve` · `PF.createFor` · `ensureSkillFolder` · `skillMention` · `work.startChatWork` · `RUN_SETTINGS` · `frontRuns`. 「이 키트로 일 시작」은 별도 경로(`F.startProject`) 그대로 | ✅ | — |
| B1-2 | 「git archive로 꺼내기」가 네 곳(앞 회차부터 남음) | `projectFolder.js:259` 와 `skills.js:187,343,503` 이 같은 일을 함. `skills.js` 쪽은 아직 파이프라서 git 실패가 숨음 | ⚠️ | 파일로 먼저 받는 도우미 하나로 모으기 |
| B2-1 | 같은 상태를 두 곳에서 다루는가 | 연결은 `pro_thread_folders` 한 줄, 참조는 `pro_folder_refs`, 출처는 `settings.kit`. 연결을 여럿 두는 안을 버린 까닭이 결정 3 에 있음 | ✅ | — |
| B2-2 | 스킬을 참조 원본으로 허용하는 범위 | 프로젝트 자체 지식(`S.projectOf`)으로만 좁힘. folder-refs 델타와 맞음 | ✅ | — |
| B3-1 | design 형식 | classDiagram, sequenceDiagram 둘, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절이 다 있음 | ✅ | — |
| B3-2 | 실패 흐름 그림(앞 회차부터 남음) | 주 흐름의 alt 에 403 · 400 만 있음. 409 `kit_seed` 갈래(방 · 자체 지식 지움)가 없음 | ⚠️ | alt 갈래 하나 더하기 |
| B3-3 | 무거운 일 · 상한 | 키트 깔기(`git archive` · 커밋)를 앱 서버가 요청 안에서 함. 사람별 · 회사별 상한이 없음 | ⚠️ | A3-3 과 같이 처리 |
| B3-4 | 뜻을 정규식 · 낱말로 읽는가 | 바뀐 코드는 역할 · 종류 · 경로 목록 · 커밋처럼 구조만 봄. 고침 요청의 뜻은 모델 판정(`skillMention` · `folderFor` · `readFolderEdit`)이 정함 | ✅ | — |
| B3-5 | 여러 테넌트 · 새 환경 변수 · 공개 저장소 | `sourcesOf` 는 `tenant_id` 로 거름. 권한은 읽을 때마다 DB 로 봄. 새 설정 값이 없음. 시나리오의 사람 · 회사 이름은 지어낸 것 | ✅ | — |
| B4-1 | design 안의 「내 PC」 설명(직전 ❌ → 반영) | 결정 5(design.md:88)와 Risks(design.md:274)가 같은 말을 하고, 코드(`localAgents/chat.js folderFor` → `personalWhere`)와도 맞음 | ✅ | — |
| B4-2 | 요구와 설계가 하나씩 대응하는가 | 결정 1~12 에 하나씩 대응함: 고르기 창 · 칩 · 띠(`sourcesFor` 잠금) · 바탕 · runsOff · 참조 · progressive disclosure · 권한 · 예전 `folder` 요청. tasks 3.2c(영상) · 3.4 는 아직 열려 있음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 08:35 · 단계 all · 모델 opus · 113초 · docs=38cd0bc4a4f06e56 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
