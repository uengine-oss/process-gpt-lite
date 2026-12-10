# 검증 — knowledge-types (2026-12-10 12:55 · 단계 A+B)

## 요약
proposal, 스펙 델타 14곳(`knowledge-types` ADDED 11, `folder-skills` · `skill-lifecycle` · `folder-github-sync` · `template-folders` 등 MODIFIED), design 2판, tasks를 읽었습니다. 이를 main 스펙(`folder-skills` · `skill-lifecycle` · `folder-github-sync`)과 서버 코드(`skills.js` · `indexer.js` · `fileRefs.js` · `templates.js` · `agent.js`)에 맞대어 봤습니다.
- 앞 검증(12:52)에서 고치라고 한 「결정 4의 비공개」 · 「결정 8의 skill-lifecycle 델타 없음」은 고쳐졌습니다.
- 앞 검증의 ⚠️ 대부분은 아직 문서에 반영되지 않았습니다. `bad_name` 예외, FSK-I-01, 색인 진입 조건, 응답 코드, 「열두 곳/열세 곳」 등입니다.
- 가장 무거운 것은 B3-2입니다. 구성원 실행이 사람 말을 정규식 · `includes`로 읽는 `privateSkillFor` 위에 얹힙니다. 위임 판단(PR #6)으로 적혀 있어 ⚠️입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하는가 | proposal 「What Changes」 · 「확인할 것」(사용자 결정 셋, 「구성원」 안)이 `knowledge-types`의 다섯 요구와 맞습니다: 「한 항목의 유형이다」 · 「파일 구조로 유형을 정한다」 · 「등록한 뒤에도…」 · 「공개 범위 「구성원」」 · 「「템플릿」이라고 부르던 것은…」 | ✅ | — |
| A1-2 | front matter가 유효하지 않을 때 | 「새 지식을 등록하면…」은 「쓸 수 없는 이름 … 고치기 전에는 스킬로 만들지 않는다」고 합니다. 「끌어다 놓아…」는 `bad_name`이면 다른 이름으로 등록할 수 있다고 합니다(앞 검증 A1-3, 아직 그대로) | ⚠️ | 앞 요구에 `bad_name` 예외를 한 구절 더합니다 |
| A1-3 | 같은 내용인데 경로마다 공개 범위가 다름 | 놓기 · ZIP은 「비공개」로 시작하고, GitHub · 내 PC 첫 내용은 「구성원」으로 시작합니다(「공개 범위 「구성원」」 둘째 bullet). 스펙에 그렇게 적혀 있고, 새 항목은 구성원이 등록한 사람 하나뿐이라 실제 차이는 없습니다 | ✅ | — |
| A2-1 | 취소 · 실패 · 빈 상태 · 권한 · 동시 · 멈춤 · 자리 참 | 미리 보기 닫기, KT-I-02 · 03 · 07 · 11 · 13 · 14 · 17, 「업무 키트」 탭의 빈 상태 문구, 「한 번만」 · 「한도」 절이 있습니다 | ✅ | — |
| A2-2 | 빠진 구성원의 fork가 되돌리기를 막음 | KT-I-17은 빠진 구성원의 fork를 「지금 쓸 수 없어요」로 남깁니다. 「지식으로 되돌리기」는 그 fork가 있어도 `live_forks` 409입니다. 작성자가 남의 fork를 버리는 길은 정해져 있지 않습니다(앞 A2-2, 그대로) | ⚠️ | 작성자가 버리는 길을 정하거나, 쓸 수 없는 fork는 세지 않는다고 한 구절 적습니다 |
| A2-3 | 스킬이 되면 끊기는 다른 연결 | 「스킬이 된 뒤에는…」은 작업실 · 폴더째 올리기 · 참조만 듭니다. 코드에서는 메일 첨부 편집(`mailAttachments.js:245`)과 정리하기(`filing.js:427`)도 관리형에서만 됩니다 | ⚠️ | 확인 창의 「달라지는 것」과 design Context 표에 더합니다 |
| A3-1 | 권한을 서버가 확인하는가 | `/type` · `skillAudience`(작성자 외 403) · `typeKept` · `suggest`(소유자만), 그리고 실행마다 DB로 구성원 · 역할을 다시 확인합니다(결정 14) | ✅ | — |
| A3-2 | 여러 대 · 상한 | 「올리는 중」 자리는 서버 메모리에 있어 「서버 수 × 2」까지 늘 수 있습니다. 회사별 상한은 후속 「skill-upload-company-cap」으로 넘긴다고 design 「무게와 상한」에 위임 판단으로 적혀 있습니다 | ⚠️ | 그대로 둡니다(tasks 8.4) |
| A3-3 | 저장 공간 · 정리 | 구성원 사본은 쓴 사람에게만 만듭니다. 빠지거나 보기로 내려가거나 비공개가 되면 지우고, 놓친 것은 10분 정리 틀이 지웁니다 | ✅ | — |
| A3-4 | 다국어 · 휴대폰 · 설정 문서 | F-KT-04 · 05 · 06 · 09가 390 · 밤 화면 · 영어를 다룹니다. 새 환경 변수는 없습니다 | ✅ | — |
| A4-1 | MODIFIED가 원문을 빠짐없이 옮겼는가 | 줄마다 대조했습니다. `skill-lifecycle`(main :13 · :53)은 fork 조건 두 줄만 바뀌었습니다. `folder-skills` 「등록한 스킬은 실행에서 쓰인다」(main :244)는 「구성원」 구절만 더해졌습니다. `folder-github-sync` 받기(main :63)는 권한 괄호와 후속 처리 bullet만 더해졌습니다 | ✅ | — |
| A4-2 | 비공개 스킬이 보이는 범위 | `folder-skills` FSK-I-01은 아직 「다른 사람의 스킬 목록에는 없다」입니다. `knowledge-types` 「탭」 요구는 구성원에게 「비공개 — 작성자만 실행」으로 보인다고 합니다(앞 A4-2, 그대로) | ⚠️ | FSK-I-01을 「구성원이 아닌 다른 사람」으로 고칩니다 |
| A4-3 | 다른 스펙의 편집자 쓰기에 대한 예외 | 「스킬 항목의 main이 반영 밖의 경로로…」가 `folder-edit-save` · `champion-folders` · `chat-folder-put`을 좁힙니다. 그런데 tasks 6.2는 아카이브할 때 `skill-lifecycle`만 옮긴다고 적었습니다 | ⚠️ | tasks 6.2에 세 스펙도 한 구절씩 옮긴다고 적습니다 |
| A5-1 | 열린 change `edge-step-condition`과 겹침 | 그 폴더에서 skill · 스킬 · template · 템플릿을 Grep하면 0건입니다 | ✅ | — |
| A5-2 | 먼저 들어가야 할 change | skill-size-no-limit · folders-to-knowledge입니다. 이 작업 트리의 `openspec/changes`에는 없어 직접 대조하지 못했습니다(확인 못 함). 차례는 design 「열린 change와의 겹침」 · tasks 0.1 · 0.2에 있습니다 | ⚠️ | 구현 전에 tasks 0.2(원문 다시 옮기기 · spec-check)를 지킵니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 장치를 다시 쓰는가 | `kind='skill'` · `pro_skill_visibility` · `materialize` · `canMerge` · `visibility(name)`(`skills.js:46-61`) · `templates.js` 지정 · `kit.js matchGlob`을 다시 씁니다. 새 테이블 · 칸 · SQL은 없습니다(결정 1 · 9 · 14) | ✅ | — |
| B1-2 | 화면 판정 함수 | tasks 2.2는 `globRe`만 말합니다. `src/skillFind.js`의 맨 위 `SKILL.md` 찾기 · front matter 검사를 다시 쓴다는 말이 없습니다(앞 B1-2, 그대로) | ⚠️ | tasks 2.2에 `skillFind.js` 재사용을 적습니다 |
| B2-1 | design 안의 수가 서로 맞지 않음 | Context 끝(42행)은 「스펙 열두 곳」, tasks 0.2는 `skill-lifecycle`을 넣어 「열세 곳」입니다 | ⚠️ | design 42행을 열세 곳으로 고칩니다 |
| B2-2 | 색인 진입 조건 | `indexer.js:158`은 `kind === 'managed'`일 때만 `noticeAdded` · `noticeChanged`를 부릅니다. 그래서 하위 사본 후보(결정 4 끝)와 스킬 main 이동의 후속 처리(결정 6)가 스킬 항목에서 돌지 않습니다. tasks 3.4는 `skillOffer.js:186`만, 4.5는 진입 조건 없이 적었습니다 | ⚠️ | tasks 3.4 · 4.5에 「색인 진입 조건도 관리형 또는 스킬로(묻기는 건너뜀)」를 적습니다 |
| B2-3 | 편집기 저장 · 대화에서 넣기의 지금 동작 | 결정 6은 「`canMerge`로 좁힌다」고 합니다. 그런데 지금은 스킬 항목이면 누구에게나 막혀 있습니다: `fileRefs.js:332` 편집은 관리형만, `:493` 넣기는 400. 스펙은 「넣기 403」입니다 | ⚠️ | 작성자 · 담당자에게 새로 여는지 정하고, 응답 코드를 스펙과 맞춥니다 |
| B2-4 | 스킬 → 업무 키트의 응답 코드 | `template-folders` MODIFIED는 409인데 `templates.js:80`은 400입니다. tasks 3.1에 이 변경이 없습니다 | ⚠️ | tasks 3.1에 「`PATCH {template}` 스킬 → 409」를 적습니다 |
| B2-5 | 상태를 한 곳에 두는가 | 키트는 `settings.template`, 스킬은 `kind`, 공개 범위는 표 + `settings.skill_audience`, 진행은 `type_auto`에 둡니다. `members`를 표에 넣지 않은 까닭(옛 서버의 `materialize`가 비공개가 아니면 설치 폴더로 씀 — `skills.js:140`)이 맞습니다 | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는가 — 유형 판정 | 판정은 파일 이름 · 위치 글롭만 씁니다(결정 2). 사본 복구도 `skill_copy='stale'`과 정리 틀로 합니다 | ✅ | — |
| B3-2 | 구성원 실행의 스킬 고르기 | 결정 14는 `privateSkillFor`의 대상을 구성원 스킬로 넓힙니다. 이 함수(`skills.js:183-186`)는 `/스킬\|skill/i`와 `includes`로 사람 말을 읽습니다(`agent.js:1190`). KT-I-16은 이 길에 기댑니다. 열린 PR #6이 바꿀 자리라고 위임 판단으로 적혀 있으나, PR #6은 확인 못 함 | ⚠️ | 구현 차례에서 PR #6을 먼저 두거나, 넓히는 일을 PR #6의 구조화 필드에만 얹는다고 tasks에 적습니다 |
| B3-3 | design 형식 · 여러 대 | 다음이 모두 있습니다: ADR 머리말, 결정마다 「고르지 않은 안」, classDiagram, sequenceDiagram 넷, 「배포 방식은 바뀌지 않는다」, 여러 사용자 · 여러 서버 절(행 잠금 · `running` 임대 · 10분 이어받기 · 파드 장애) | ✅ | — |
| B3-4 | 그림의 「새로」 표시 · 결정 번호 · 앱 서버 안 작업 | 그림의 「새로」 표시는 config 「지금 코드에 있는 것만 그린다」와 어긋나고, `D-1210-NN`은 빈칸입니다. 첫 내용 적용은 앱 서버의 가져오기 작업 안에서 돕니다. 셋 다 「결과」 · 「무게와 상한」 절에 까닭이 적혀 있습니다 | ⚠️ | 구현 뒤 그림을 고치고 번호를 채웁니다(tasks 8.1) |
| B3-5 | 실명 · 비밀값 · 환경 변수 | 가상 인물만 씁니다. 새 비밀값과 환경 변수는 없습니다(`PRO_FOLDERS_IMPORT_PARALLEL`은 지금 있는 값) | ✅ | — |
| B4-1 | 「실행 설정 끄기」의 설계 | 결정 14는 「`template-folders`와 같은 장치」라고만 합니다. 그런데 그 요구(F-TF-08)는 PC CLI용입니다. 서버 에이전트가 읽는 구성원 사본에서 `hooks` · `allowed-tools`를 어떻게 끄는지는 확인 못 함(앞 B4-1, 그대로) | ⚠️ | 결정 14에 서버 실행 쪽 방법과 시험(KT-I-16)을 적습니다 |
| B4-2 | 구성원의 내 PC 실행 | 「구성원」 스킬이 구성원의 PC CLI에도 가는지 design · 스펙에 없습니다(`skill-lifecycle`은 내 PC 실행이 메인을 받는다고만 합니다) | ⚠️ | 이번 범위가 서버 실행뿐인지 한 줄로 적습니다 |
| B4-3 | 설계가 요구에 없는 일을 하는가 | `open_seats` · `referenced` · 413 · `skill_copy` · `skill_audience` · `type_kept`가 모두 KT-I-13 · 14 · 16 · 17, F-KT-07, 「한도」 절에 대응합니다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 12:55 · 단계 all · 모델 opus · 118초 · docs=4e3a9b268e49fd46 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
