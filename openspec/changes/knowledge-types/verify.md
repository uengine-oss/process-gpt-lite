# 검증 — knowledge-types (2026-12-12 22:44 · 단계 A+B)

## 요약
proposal · design(2판 + 12-12 결정) · 델타 16곳(요구 63개)을 읽고, 관련 기존 스펙(`folder-refs` · `champion-folders` · `messenger-drop-folder` · `skill-lifecycle` · `folder-skills` · `variation-seats` · `template-folders`)과 바뀐 코드(`service.js` · `refs.js` · `skills.js` · `knowledgeType.js` · `filing.js` · `src/knowledgeType.js`)를 대조했다.

가장 큰 문제는 하나다. 12-12 결정 (나)로 「지식에서 온 스킬」은 지식이 하던 일을 그대로 한다(참조 원본 되기 · 참조 자리 갖기 · 폴더째 올리기). 그런데 이를 금지하는 기존 스펙 `folder-refs`와 `champion-folders`의 요구는 MODIFIED하지 않았다. 코드는 이미 허용하므로 스펙과 구현이 어긋난다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타의 핵심 모델(한 항목 · 유형만 다름 · 판정 차례 키트 > 스킬 > 지식) | proposal 「What Changes」 ↔ `knowledge-types` 「지식 · 스킬 · 업무 키트는 한 항목의 유형이다」 · 「새 지식을 등록하면 파일 구조로 유형을 정한다」 | ✅ | — |
| A1-2 | 「처음부터 스킬인 항목은 지금 규칙 그대로」라는 말이 실제와 다르다 | design Context 표(「파일 하나 올리기는 편집자 이상이면 지금도 된다」) ↔ 결정 6 · `knowledge-types` 「스킬 항목의 main이 반영 밖의 경로로…」(편집자 403 `skill_main`). classDiagram은 `assertMainWrite`를 「새로 만듦」으로 적었다 | ⚠️ | 기존 스킬 항목의 편집자도 바로 올리기를 잃는 동작 변화다. 「지금 규칙」 대신 「이 change가 좁힘」으로 적는다 |
| A1-3 | 「유형을 스킬로 바꾸기」 조건 목록에 크기 한도가 없다 | `knowledge-types` 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」의 조건 ↔ design 결정 4 표(413) · API 표 | ⚠️ | 요구 조건에 「스킬 등록 한도 안(413)」을 더한다 |
| A2-1 | 취소 · 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시 | 미리 보기 닫기 · 실패 처리, 「아직 업무 키트가 없어요」, 403/409 표, KT-I-03(한 번만) · KT-I-13(사)(동시) · KT-I-11(자리 없음) | ✅ | — |
| A2-2 | 거절 시 아무것도 바뀌지 않음, 되돌리기 거절 | KT-I-13 「AND 거절된 경우…」, KT-I-14 | ✅ | — |
| A3-1 | 권한은 서버가 확인 | 「등록한 뒤에도…」(「화면뿐 아니라 서버에서도」), 「구성원」 실행 확인은 매 실행 DB | ✅ | — |
| A3-2 | 회사별 상한 · 작업 파드 | design 「여러 사용자 · 여러 서버」 「무게와 상한」 — 회사별 상한은 후속 skill-upload-company-cap에 위임. 적용은 앱 서버에서 하고, 사람별 자리는 서버 메모리라 「서버 수 × 2」까지 늘 수 있음 | ⚠️ | 위임 판단으로 적혀 있다. 후속 change 이름을 tasks에도 남긴다 |
| A3-3 | 저장 공간(구성원 사본) · 정리 · 다국어 · 휴대폰 | 「스킬의 공개 범위 「구성원」」(사본 지우기 · 10분 정리), F-KT-04/06/09(390 · 밤 · 영어) | ✅ | — |
| A4-1 | `folder-refs`와 충돌 — 지식에서 온 스킬이 참조 원본이 되고 참조 자리를 가진다 | `folder-refs` 「참조 자리는 다른 폴더 · 하위 폴더 · 파일 하나를 가리키기만 한다」(「스킬 폴더는 원본이 될 수 없다」 · 「참조 자리를 둘 수 있는 폴더는 관리형 폴더뿐」) · 「참조는 구성하는 폴더의 편집자가…」(스킬 폴더 거절) ↔ `knowledge-types` 「등록한 뒤에도…」(「다른 지식의 참조 원본 되기」) · KT-I-18. 코드 `refs.js:424`는 이미 허용 | ❌ | `folder-refs`의 두 요구를 MODIFIED로 델타에 넣는다(지식에서 온 스킬 예외) |
| A4-2 | `champion-folders`와 충돌 — 폴더째 올리기 | `champion-folders` 「컴퓨터의 폴더를 끌어다 놓아 올린다」(「관리형 폴더만 받는다(연결형 · 스킬 폴더 등은 400)」) ↔ `knowledge-types` 「스킬 항목의 main이…」(지식에서 온 스킬은 폴더째 올리기 됨) · `service.js:550` `writesAsKnowledge` | ❌ | 해당 요구를 MODIFIED로 델타에 넣는다 |
| A4-3 | `messenger-drop-folder`와 어긋남 — 정리 후보 | 「대화 · 메일로 들어온 문서에 판정 모델이 고른 폴더를 권한다」(「스킬 폴더는 후보가 아니다」) — `filing.js:223` 후보는 `kind='managed'`만, `filing.js:429` 정리는 지식에서 온 스킬도 받음 | ⚠️ | 「지식이 하던 일 모두 그대로」라면 후보에도 넣고 스펙을 MODIFIED한다. 아니면 「정리 후보에서는 빠짐」을 `knowledge-types`의 「달라지는 것」에 적는다 |
| A4-4 | `skill-lifecycle` fork 합치기 계기를 아카이브 때로 미룸 | design 결정 8 · tasks 6.2b(검증 A4-2) | ⚠️ | 위임 판단으로 적혀 있음 — 아카이브 때 꼭 옮긴다 |
| A4-5 | MODIFIED 원문 보존 | `skill-lifecycle` 3개(fork 조건 · 읽는 사람 · 반영 권한), `folder-skills` 「선택한 하위 폴더만…」 · 「원래 폴더가 바뀌면…」을 기존 원문과 대조 — 시나리오 · 항목 빠짐 없음 | ✅ | — |
| A4-6 | `folder-edit-save` 등에 대한 예외를 MODIFIED 없이 새 스펙에서 선언 | `knowledge-types` 「스킬 항목의 main이…」 마지막에서 둘째 항목(「…처음부터 스킬인 항목에서의 예외다」) | ⚠️ | 명시적 교차 참조가 있다. 아카이브 때 각 스펙에 한 구절씩 옮기는 일을 tasks 6.2b에 더한다 |
| A5-1 | 열린 다른 change | `openspec/changes/*` — knowledge-types 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장 구조 재사용(새 칸 · 테이블 없음) | 결정 1 · 9 — `kind` · `settings` · `pro_skill_visibility.folder_id`. 스킬 장치는 `kind='skill'` 하나만 본다 | ✅ | — |
| B1-2 | 판정 · 자리 · 사본 재사용 | `knowledgeType.js:26` `kit.js matchGlob` · `isSkillMd`, `:28` `sending.js takeSlot`, `SK.materialize`, `templates.js` 지정 기록 | ✅ | — |
| B1-3 | 화면 쪽 글롭 비교가 두 번째 구현 | `src/knowledgeType.js:22` `matchGlob` 복사본. design 결정 2는 「`globRe` 확장 가능 여부 먼저 확인」이라 했는데 그 결과가 적혀 있지 않다. KT-U-02 공통 사례로 같은 결과인지 시험함 | ⚠️ | `src/folderDrop.js globRe`로 할 수 없었던 까닭을 design 「결과」에 한 줄 남긴다 |
| B2-1 | 공개 범위를 두 곳에서 나타냄 | `pro_skill_visibility.visibility='private'` + `settings.skill_audience='members'`(결정 14) | ⚠️ | 롤링 배포 하위 호환이라는 까닭이 적혀 있다(위임 판단). 「구성원」 판정을 읽는 곳을 `runAccess` 한 곳으로 유지한다 |
| B2-2 | 레인 키트 계약과 어긋남 | `template-folders` MODIFIED 「…레인…관리형 공유 폴더(지식)」 ↔ `ontology/lanes.js:285`(`writesAsKnowledge` — 스킬 항목도 받음, 오류 문구는 「관리형만」) | ⚠️ | 스킬 유형 항목이 레인에 있을 때 「레인 키트」 표시를 하는지 요구에 적고, 오류 문구를 맞춘다 |
| B2-3 | 스킬이 아니던 항목의 판단을 한 곳에 둠 | `service.js:90/92` `fromKnowledge` · `writesAsKnowledge`를 `refs` · `threadFolders` · `fileRefs` · `filing` · `materials` · `mailAttachments`가 함께 씀. 다만 `storageCopies.js:87`은 같은 식을 손으로 다시 씀(주석에 까닭) | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽지 않음 | `skills.js memberSkillsNote` — 목록 · 설명을 실행 안내에 넣고 모델이 고름. `/<이름>`만 구조로 봄(`:303`). `privateSkillFor` 낱말 읽기는 넓히지 않음(PR #6에 위임) | ✅ | (작은 것) `said.includes('/'+name)`은 `/회의록`이 `/회의록-정리`에도 맞는다. 경계(공백 · 끝)까지 본다 |
| B3-2 | 여러 대 · 상태 위치 · 한 번만 | design 「여러 사용자 · 여러 서버 환경」 — 행 잠금 + `type_auto` running 임대(10분 이어받기), PK로 이름 경합, `index_state.head`를 DB에 둠 | ✅ | — |
| B3-3 | 새 환경 변수 문서 | `PRO_TYPE_STALE_MS` — `server/.env.example` · `install/README.md`에 있음 | ✅ | — |
| B3-4 | design 형식 | classDiagram · sequenceDiagram 4개 · 「여러 사용자」 절 있음. 배포는 「배포 방식은 바뀌지 않는다」인데 새 환경 설정이 하나 있다(config rules 34는 환경 설정 변화면 flowchart를 요구). 본문에 파일 경로가 많다(config rules 20) | ⚠️ | 「배포 변화 없음 — 기본값 있는 설정 하나만 더함」으로 명시하거나 작은 flowchart를 둔다 |
| B3-5 | 공개 저장소 정보 | 사람 · 회사 이름은 저장소 공통 가상 인물(윤가람 · 정하윤 · 가나정밀). 비밀값 없음 | ✅ | — |
| B4-1 | 요구 ↔ 설계 대응 | 11개 ADDED 요구가 결정 1~14 · API 표 · 구현 위치에 모두 대응함 | ✅ | — |
| B4-2 | 설계 머리말 개수가 델타와 다름 | design 머리말 「`skill-lifecycle`(MODIFIED 2)」 · 「`thread-to-project` 3」 ↔ 실제 델타 3 · 4, 결정 10 「41개」 ↔ 낱말 바꾸기 11곳 합 42 | ⚠️ | 개수를 실제와 맞춘다 |

## 고칠 것
1. `folder-refs`의 「참조 자리는 다른 폴더 · 하위 폴더 · 파일 하나를 가리키기만 한다」와 「참조는 구성하는 폴더의 편집자가 원본을 읽을 수 있을 때 더한다」를 MODIFIED 델타로 넣는다. 「스킬 폴더는 원본이 될 수 없다」 · 「참조 자리는 관리형 폴더뿐」에 「지식에서 온 스킬은 지식처럼」 예외를 더한다. 지금은 `knowledge-types` · `refs.js:424`와 정면으로 어긋난다.
2. `champion-folders`의 「컴퓨터의 폴더를 끌어다 놓아 올린다」(「관리형 폴더만 받는다(연결형 · 스킬 폴더 등은 400)」)를 MODIFIED 델타로 넣는다. 지식에서 온 스킬은 폴더째 올리기를 받는다는 점을 반영한다(`service.js:550`).

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 22:44 · 단계 all · 모델 opus · 185초 · docs=4fbdffa28aada3c4 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
