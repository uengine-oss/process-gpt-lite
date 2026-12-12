# 검증 — knowledge-types (2026-12-12 17:57 · 단계 A+B)

## 요약
proposal · 스펙 델타 16곳 · design(2판, 구현 결과 포함) · tasks를 읽었습니다. 관련 기존 스펙(`folder-skills` · `folder-github-sync` · `skill-lifecycle` · `folder-edit-save` · `champion-folders`)과 구현 코드(`server/lib/folders/knowledgeType.js` · `skills.js` · `service.js`)도 대조했습니다. 앞선 검증의 ❌ 2건(`PRO_TYPE_STALE_MS` 문서화, 화면의 `isSkillMd` 중복)은 고쳐져 있습니다.

가장 중요한 지적은 유형을 스킬로 바꿀 때의 「붙은 곳」(`attached`) 거절입니다. 이 거절이 다른 사람의 대화 제목을 소유자에게 그대로 보여 줍니다. 또 소유자가 뗄 수 없는 연결(다른 사람의 대화, 프로젝트 모드 연결)이 있으면 바꾸기가 영영 막히는데, 이때 어떻게 하는지 정해져 있지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 함. 유형 셋, 판정 순서(키트 > 스킬 > 지식), 유형 바꾸기 방향, 탭 차례, 「템플릿」 → 「업무 키트」가 서로 맞음 | proposal 「What Changes」 · `knowledge-types` 「새 지식을 등록하면…」 · 「등록한 뒤에도…」 | ✅ | — |
| A1-2 | 미리 보기 경로는 판정 순서, 나중에 오는 경로는 「사람이 고른 유형이 판정 순서보다 앞선다」. 경로마다 범위를 나눠 적어서 서로 부딪치지 않음 | `knowledge-types` 「파일이 나중에 들어오는 등록은…」 | ✅ | — |
| A1-3 | 기존 시나리오 FSK-I-01 「비공개 스킬은 … 다른 사람의 스킬 목록에는 없다」를 이번 MODIFIED에 그대로 옮김. 그런데 새 요구는 「내가 구성원인 스킬 항목(비공개 — 작성자만 실행)도 스킬 탭에 보인다」. 구성원이 있는 비공개 스킬에서 두 문장이 부딪침 | `folder-skills` 델타 84행 · `knowledge-types` 「지식 목록의 탭은…」 | ⚠️ | FSK-I-01 문구를 「구성원이 아닌 다른 사람의 목록에는 없다」로 좁힘 |
| A2-1 | 요구마다 관찰 가능한 결과와 시나리오가 있음. 두 번 · 동시(KT-I-03 · 「두 사람이 동시에…」), 상한(KT-I-11), 빈 상태(키트 탭 빈 문구), 실패(KT-I-02 · F-KT-08), 권한 없음(KT-I-07 · KT-I-13 · KT-I-14 · KT-I-17)을 다룸 | `knowledge-types` 전체 | ✅ | — |
| A2-2 | 409 `attached`가 「먼저 떼어 주세요」라고만 함. 그런데 소유자가 직접 뗄 수 없는 연결이 있음. 다른 사람의 대화에 붙은 연결(떼기는 그 대화 주인만 함 — `threadFolders.js detach`), 그리고 프로젝트 모드 연결(「프로젝트의 지식은 뗄 수 없어요」 — 같은 파일 205행). 메일 일이 스스로 붙인 연결(`mailWork.js` 196행)도 있음. 이 경우 바꾸기가 영영 막히는데, 그 흐름이 정해져 있지 않음 | `knowledge-types` 「등록한 뒤에도…」 · KT-I-13 (자) · `server/lib/folders/knowledgeType.js attachedTo` | ❌ | 소유자가 뗄 수 없는 연결이 있을 때의 동작과 문구를 정함(아래 물을 것) |
| A3-1 | 개인정보: 409 `attached`의 `places`가 그 지식이 붙은 **모든 사람의** 대화 제목을 담음(`pro_threads.title`, 사람 구분 없음). 그래서 소유자가 다른 사람의 대화 제목을 봄. `referenced`도 소유자가 볼 권한이 없는 지식의 이름 · 주소를 돌려줌 | `knowledgeType.js` 87–105행 | ❌ | 요청한 사람이 볼 수 있는 대화 · 지식만 이름을 보이고, 나머지는 「다른 사람의 대화 N개」처럼 수로만 보임. 스펙 KT-I-13에 이 경우의 시나리오를 더함 |
| A3-2 | 여러 대 · 상한: 「올리는 중」 자리와 받기 자리가 서버 메모리에 있어서, 한 사람의 동시 적용이 「서버 수 × 2」까지 늘 수 있음. 회사별 상한도 없음. design이 까닭과 후속 change(`skill-upload-company-cap`, Redis 임대로 바꿈)를 적어 둠 | design 「여러 사용자 · 여러 서버 환경」 무게와 상한 | ⚠️ | 위임 판단으로 기록돼 있음. tasks 8.4의 후속 change 후보를 꼭 남김 |
| A3-3 | 휴대폰 390 · 밤 화면 · 영어(F-KT-04 · 05 · 06 · 09)와 설정 문서(`PRO_TYPE_STALE_MS` — `server/.env.example:151` · `install/README.md:191`)가 있음 | spec · 문서 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮김. 예: `folder-github-sync` 「GitHub 에서 받기…」는 원문 6줄과 시나리오 3개를 모두 옮기고, 스킬 조건 · 후속 처리 · KT-I-15만 더함 | `openspec/specs/folder-github-sync/spec.md` 63행 ↔ 델타 | ✅ | — |
| A4-2 | 스킬 항목에서 편집자의 main 쓰기를 막는 일을 `folder-edit-save` 「폴더의 편집자가 연 문서는 편집 상태로…」 · `champion-folders` 「올린 스냅숏은 폴더의 main이 되고…」에 MODIFIED로 하지 않음. `knowledge-types` 안에 「예외」로만 적음. 아카이브 뒤에는 두 스펙이 다른 말을 함. design 결정 6에 까닭이 있음 | `knowledge-types` 「스킬 항목의 main이 반영 밖의 경로로…」 | ⚠️ | 아카이브할 때(tasks 6.2b) 두 요구에 스킬 예외 한 구절을 옮김. `skill-lifecycle` 「메인이 바뀌면 fork 에…」의 계기도 같음 |
| A5-1 | 열린 change `edge-step-condition`은 새 스펙 둘만 만들고, `process-map-formal` · 「템플릿」 낱말은 건드리지 않음. 같은 화면 파일(`ProcessMapView.vue` 단계 패널)을 둘 다 고칠 수는 있으나, 스펙끼리는 겹치지 않음 | `openspec/changes/edge-step-condition/proposal.md` · design 82행 | ✅ | 병합 순서에 따라 화면 문구 충돌만 확인 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 유형을 새 칸 없이 `kind` · `settings` · `pro_skill_visibility` 한 줄로 나타냄. 스킬 장치(`canMerge` · `materialize` · `skillForks`)를 그대로 다시 씀. 「이건 스킬인가」 판정을 두 벌로 만들지 않음 | design 결정 1 · `server/lib/folders/skills.js` | ✅ | — |
| B1-2 | 서버 판정은 `kit.js`의 `matchGlob` · `isSkillMd`를 다시 씀. 화면도 `skillFind.js`의 `isSkillMd`를 가져다 씀(앞선 ❌가 고쳐짐) | `server/lib/folders/knowledgeType.js:26` · `src/knowledgeType.js:37` | ✅ | — |
| B1-3 | 화면에 `matchGlob`을 옮겨 둔 사본이 따로 있음(`src/knowledgeType.js:22`). design이 「`globRe` 확장이 안 되면 옮긴다」고 적었고, KT-U-02가 서버와 같은 사례 파일로 두 쪽이 같은지 지킴 | design 결정 2 | ⚠️ | `globRe`를 왜 쓸 수 없었는지 「결과」에 한 줄 남김 |
| B2-1 | main에 바로 쓰는 경로를 `assertMainWrite` 한 곳으로 좁힘. 올리기 · 편집기 저장 · 휴지통 되살리기 · GitHub 받기 · 출처 확인에 실제로 적용돼 있음 | `service.js:403` · `:740` · `trash.js:613` · `:773` · `gitImport.js:662` · `sources.js` | ✅ | — |
| B2-2 | 이어 붙임: 「비공개」 공개 범위의 기존 뜻(작성자만)을 바꾸지 않으려고 `visibility='private'`는 그대로 두고 `settings.skill_audience`를 더함. 롤링 배포 중 옛 서버가 이 스킬을 더 넓게 읽을 위험을 막은 근거가 있음 | design 결정 14 | ✅ | — |
| B3-1 | 사람 말을 읽는 코드: 새 `memberSkillsNote`는 이름 · 설명 목록을 모델에 주고, 고르는 것은 모델에 맡김. `/<이름>`만 구조로 봄 | `skills.js:269–300` | ✅ | — |
| B3-2 | 기존 `privateSkillFor`는 `/스킬\|skill/i` 낱말과 이름 포함 여부로 스킬을 고름. 이 change로 지식에서 바꾼 스킬도 작성자의 비공개 줄이 되어 이 낱말 읽기의 대상이 늘어남. design은 「이 change에서 넓히지 않고 열린 PR #6이 바꾼다」고 적음 | `skills.js:387–395` · design 결정 14 | ⚠️ | 위임 판단으로 기록돼 있음. PR #6 병합을 후속으로 추적 |
| B3-3 | 무거운 일(git archive를 써서 비공개 · 구성원 사본 만들기, GitHub 가져오기)이 앱 서버에서 돎. design은 「가져오기를 작업 파드로 옮길 때 함께 옮긴다」고 적음 | design 무게와 상한 | ⚠️ | 위임 판단으로 기록돼 있음 |
| B3-4 | 형식: classDiagram · sequenceDiagram 4개 · 「배포 방식은 바뀌지 않는다」 · 여러 사용자 · 여러 대 절 · 결정마다 「고르지 않은 안」을 모두 갖춤. 다만 결정 기록 번호가 `D-1210-NN` 자리표시 그대로이고, 결정 13이 14 뒤에 있음 | design.md 머리말 · 194–216행 | ⚠️ | 번호를 실제로 매기고 결정 순서를 바로잡음 |
| B4-1 | 설계와 요구가 맞음. 결정 1–14가 `knowledge-types` 요구 11개와 MODIFIED에 대응함 | design 결정 · 스펙 | ✅ | — |
| B4-2 | design API 표는 「대화에서 넣기」도 스킬이면 `canMerge` 403이라고 적음. 스펙은 「지금도 관리형 지식에만 넣으므로 누구에게나 400, 지금 그대로」라고 적음 | design 419행 ↔ `knowledge-types` 「스킬 항목의 main…」 | ⚠️ | design 표에서 「대화에서 넣기」를 빼거나 400으로 고침 |

## 고칠 것
1. (A3-1) 409 `attached` · `referenced`가 소유자에게 다른 사람의 대화 제목, 그리고 볼 권한이 없는 지식의 이름 · 주소를 돌려줍니다(`server/lib/folders/knowledgeType.js` `attachedTo` · `readBy`). 요청한 사람이 볼 수 있는 것만 이름으로 보이고, 나머지는 수로만 알리게 고칩니다. 스펙 KT-I-13에 그 시나리오를 더합니다.
2. (A2-2) 소유자가 직접 뗄 수 없는 연결(다른 사람의 대화, 프로젝트 모드 연결, 메일 일이 붙인 연결)이 있을 때 「유형을 스킬로 바꾸기」가 어떻게 되는지 스펙에 없습니다. 지금은 영영 409입니다. 아래 물을 것의 답에 따라 요구와 시나리오를 더합니다.

## 사람에게 물을 것
1. 지식이 다른 사람의 대화나 프로젝트(작업 지식)에 붙어 있을 때, 소유자의 「유형을 스킬로 바꾸기」를 어떻게 할까요? 다른 사람의 작업에 영향을 주는 권한 문제라서 사람이 정해야 합니다.
   - (가) 막는다: 그 사람들이 뗄 때까지 409를 내고, 「다른 사람의 대화 N개 · 프로젝트 N개」만 알린다. 프로젝트 연결이면 사실상 바꿀 수 없다.
   - (나) 소유자가 바꾸면 다른 사람의 대화 연결은 시스템이 떼고, 그 사람들에게 알린다. 프로젝트 연결만 계속 막는다.
   - (다) 소유자에게 「모두 떼고 바꾸기」 확인을 한 번 더 받은 뒤 떼고 바꾼다. 프로젝트 연결도 포함한다.

판정: 고칠 것 2 · 물을 것 1

<!-- spec-check · 2026-12-12 17:57 · 단계 all · 모델 opus · 147초 · docs=ebc4acdc202ce921 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
