# 검증 — project-start-pick-types (2026-12-13 08:39 · 단계 A+B)

## 요약
proposal, design 3판, 스펙 델타 5개와 각 원문 스펙(knowledge-types · project-room · template-folders · folder-refs · skill-lifecycle)을 대조했습니다. 바뀐 코드도 읽었습니다: `threadFolders.js` · `projectFolder.js` · `index.js`의 POST /api/threads · `projectForks.js` · `service.js roleOf` · `stores/app.js` · `FolderAttach.vue` · `projectPick.js`.

모순이나 원칙 위반(❌)은 찾지 못했습니다. 남은 것은 모두 ⚠️입니다. 그중 중요한 것은 셋입니다.
- 예전 `{folder: 키트}` 요청에서 키트를 깔지 못하면 그 실패가 삼켜져, 연결 없는 방이 남습니다.
- 수정하지 않은 folder-refs 「잠긴 자리」 요구에 남은 「원본 이름 비노출」 문장이, 참조 자리 이름 = 원본 이름이라는 위임 판단과 겉보기에 어긋납니다.
- 방 목록을 낼 때 `sourcesFor`가 참조마다 DB를 따로 묻습니다. 그런데 design은 「한 질의로 모은다」고만 적었습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하는가 | proposal 「What Changes」 · PO 결정과 knowledge-types ADDED 「새 프로젝트의 「작업할 지식」에서 업무 키트 하나와 지식 · 스킬 여럿을 고른다」가 같다: 키트 하나 = 바탕, 지식 · 스킬 여럿 = 참조, 결과물은 프로젝트에만 | ✅ | — |
| A1-2 | template-folders 수정 요구 안의 문장 조건 | template-folders 「템플릿으로 시작하면 그 프로젝트만의 작업 공간이 생긴다」: 「작업 공간을 만들지 않는다」 바로 뒤에 「프로젝트가 만들어지는 순간 … 작업 공간이 생기고」가 조건 없이 이어진다 | ⚠️ | 뒤 문장 앞에 「「이 키트로 일 시작」 · 채팅 확인 카드로 시작하면」을 붙이기 |
| A1-3 | 예전 `{folder: 키트}` 요청에서 깔기 실패 | 델타는 「업무 키트는 바탕으로 받는다」와 「깔지 못하면 프로젝트를 만들지 않는다」를 함께 정한다. 그런데 `index.js:753`의 `.catch(→null)`이 `linkPicked→linkStart`의 409 `kit_seed`를 삼켜 연결 없는 방이 남는다(나중에 `ensureFor`가 빈 자체 지식을 만든다) | ⚠️ | 새 길(`index.js:743-748`)처럼 방을 지우고 409를 돌려주기. 아니면 스펙에 예외로 적기 |
| A2-1 | 빠진 흐름 | 「실패할 때」(스킬 목록 실패 · 항목 생성 실패 · 권한 · 휴지통 · 20개 넘음 · 깔기 실패), 「두 번 골라도 항목은 하나」, 「완료/닫기」, 시나리오 PSP-I-03 · PSP-I-05 | ✅ | — |
| A2-2 | 참조 자리 하나를 못 만들 때 | 스펙은 「나머지로 시작하고 기록에 남긴다」고 한다. 실제로는 `threadFolders.js:207`의 서버 로그에만 남아 사람은 모른다 | ⚠️ | 방에 「고른 참조 N개를 더하지 못했어요」 한 줄 알리기 |
| A3-1 | 서버의 권한 확인 | `projectPicks`(`threadFolders.js:168-185`): 키트는 runner + `isTemplate`, 지식은 viewer, 스킬은 runner + `runAccess`(`folderFrom`). 방을 만들기 전에 거절한다(`index.js:733-735`) | ✅ | — |
| A3-2 | 깔린 키트 파일을 키트 구성원이 아닌 참여자도 읽음 | proposal 위임 판단 · design 결정 5에 까닭이 있고, 숨기는 일은 후속 change로 미뤘다 | ⚠️ | PR 검토 때 PO가 확인 |
| A3-3 | 키트 깔기의 크기 · 시간 · 사람별 상한 | design 「여러 사용자 · 여러 대일 때」에는 「키트가 아주 크면 첫 응답이 그만큼 늦는다」뿐이다. `seedFromKit`은 앱 서버의 `os.tmpdir()`에 통째로 푼다 | ⚠️ | 크기 · 파일 수 상한과 409를 두기. 아니면 상한을 두지 않는 까닭을 위임 판단으로 적기 |
| A3-4 | 다국어 · 접근성 | `FolderAttach.vue:78,95,102`의 `aria-label`이 한국어로 고정됐다. 서버 거절 문구는 `stores/app.js:1128`에서 한글이 있을 때만 보이므로, 영어 화면에서는 까닭 대신 한국어 일반 문구가 나온다(「까닭을 알린다」와 어긋남) | ⚠️ | `L()`로 감싸기. 거절은 `e.status < 500`이면 서버 문구를 그대로 쓰기 |
| A4-1 | MODIFIED 델타가 원문을 빠짐없이 옮겼는가 | project-room 「프로젝트마다 프로젝트 폴더가 하나 있다」, template-folders 두 요구, folder-refs 두 요구, skill-lifecycle 「메인 스킬에 개선 후보가 저절로 모인다」, knowledge-types 두 요구를 원문과 대조했다. 시나리오까지 옮겼고 바뀐 곳만 다르다 | ✅ | — |
| A4-2 | 참조 자리 이름 = 원본 이름 | folder-refs 델타 · design 10-1에 위임 판단으로 적혀 있다. 수정하지 않은 folder-refs 「원본을 볼 수 없는 구성원에게는 잠긴 자리와 「접근 요청」을 보여 준다」에는 「원본 폴더의 … 이름 … 어디에도 나오지 않는다」가 그대로 있다 | ⚠️ | 그 요구에 「자리 이름표는 더한 사람이 붙인 것이라 원본 이름과 같을 수 있다」를 MODIFIED로 더하기 |
| A4-3 | 「포크하기」를 숨기는 조건 | project-room 「프로젝트 방에서 「포크하기」로 …」의 「업무 키트로 시작한 프로젝트에서는 보여 주지 않는다」가 바탕 프로젝트에도 걸리는 것처럼 읽힌다. 코드 `projectForks.js:105,260`은 바탕 프로젝트를 자체 지식으로 보고 포크를 허용한다 | ⚠️ | 그 문장을 「작업 공간에서 일하는 프로젝트」로 좁히는 MODIFIED |
| A4-4 | 이름 표의 칩 낱말 | knowledge-types 「「템플릿」이라고 부르던 것은 모두 「업무 키트」라고 부른다」 표(298행)에 「칩은 「· 업무 키트로 시작」」이 남아 있다. 새 칩은 「· 바탕」이다 | ⚠️ | 표의 칩 칸을 고치거나 지우기 |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*`(archive 제외)에는 이 change 하나뿐이다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 쓰는가 | `GET /folders` + `GET /folders/skills`를 합친다. 그대로 쓰는 것: `REFS.add/resolve` · `PF.createFor` · `ensureSkillFolder` · `skillMention` · `work.startChatWork` · `RUN_SETTINGS` · `frontRuns` · `TPL.outputsOf`. 아이콘과 공개 범위 말은 `knowledgeType.js` 한 곳에 둔다 | ✅ | — |
| B1-2 | 「git archive로 꺼내기」가 네 곳 | `projectFolder.js:259`와 `skills.js:187,343,503`이 같은 일을 한다. `skills.js` 쪽은 아직 파이프라서 git 실패가 숨는다 | ⚠️ | 파일로 먼저 받는 도우미 하나로 모으기 |
| B2-1 | 같은 상태를 두 곳에서 다루는가 | 연결은 `pro_thread_folders` 한 줄, 참조는 `pro_folder_refs`, 출처는 `settings.kit`. 연결을 여럿 두는 안을 버린 까닭이 결정 3에 있다 | ✅ | — |
| B2-2 | 스킬을 참조 원본으로 허용하는 범위 | 구성하는 지식이 프로젝트 자체 지식(`S.projectOf`)일 때만 푼다. folder-refs 델타와 맞다 | ✅ | — |
| B3-1 | design 형식 | classDiagram, sequenceDiagram 둘, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절이 다 있다 | ✅ | — |
| B3-2 | 실패 흐름 그림 | 주 흐름의 alt에는 403 · 400만 있다. 409 `kit_seed` 갈래(방 · 자체 지식 지움)가 없다 | ⚠️ | alt 갈래 하나 더하기 |
| B3-3 | 무거운 일 · 상한 | 키트 깔기(`git archive` · `cp` · 커밋)를 앱 서버가 요청 안에서 한다. 사람별 · 회사별 상한이 없다 | ⚠️ | A3-3과 같이 처리 |
| B3-4 | 뜻을 정규식 · 낱말로 읽는가 | 바뀐 서버 코드는 역할 · 종류 · 경로 목록 · 커밋 해시 · UUID 꼴처럼 구조만 본다. 고침 요청의 뜻은 모델 판정(`skillMention` · `folderFor` · `readFolderEdit`)이 정한다. `app.js:1128`의 한글 검사는 뜻이 아니라 문자 종류를 본다(A3-4) | ✅ | — |
| B3-5 | 여러 테넌트 · 새 환경 변수 · 공개 저장소 | `sourcesOf`는 `tenant_id`로 거르고, 권한은 읽을 때마다 DB로 본다. 새 설정 값이 없다. 시나리오의 사람 · 회사 이름은 지어낸 것이다 | ✅ | — |
| B4-1 | 「띠의 참조 목록은 한 질의로」라는 design의 말 | `withFolders`의 `sourcesOf`는 한 질의다. 그런데 이어서 `sourcesFor`(`threadFolders.js:236-243`)가 방마다 · 참조마다 `folderBySlug` + `roleOf`(스킬은 질의 셋)를 부른다. 참조 20개짜리 방이 여럿이면 목록 한 번에 수백 번 묻는다 | ⚠️ | design에 사실대로 적기. 아니면 원본 id를 모아 권한을 한 번에 묻기 |
| B4-2 | 요구와 설계가 하나씩 대응하는가 | 결정 1~12가 하나씩 대응한다: 고르기 창 · 칩 · 띠(`sourcesFor` 잠금) · 바탕 · runsOff · 참조 · progressive disclosure · 권한 · 예전 `folder` 요청. 「내 PC」 범위는 결정 5와 Risks, `localAgents/chat.js folderFor`가 같은 말을 한다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 08:39 · 단계 all · 모델 opus · 141초 · docs=5135d521dc1d8ca8 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
