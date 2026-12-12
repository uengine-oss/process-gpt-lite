# 검증 — knowledge-types (2026-12-12 18:07 · 단계 A+B)

## 요약
proposal, 스펙 델타(`knowledge-types` 요구 11개와 MODIFIED 열다섯 곳), design 2판, tasks, record, 직전 verify(18:02)를 읽었습니다. 코드는 `server/lib/folders/knowledgeType.js`를 대조했습니다. 직전 ❌인 A1-2(프로젝트 연결은 뗄 수 없어 「그 사람이 뗄 때까지」를 지킬 수 없음)는 고쳐졌습니다. 스펙 「등록한 뒤에도…」, KT-I-13 (카), design 결정 4 표, 코드 `knowledgeType.js:171`이 모두 같은 말을 합니다.

남은 것은 물을 것 하나입니다. 다른 사람의 대화·프로젝트에 붙은 지식을 「막을지, 대신 뗄지」는 아직 사용자 답이 없습니다. 스펙·design은 (가) 「막는다」로 정해 두었고, design도 이 판단을 record.md 「물을 것」으로 넘겨 두었습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 말이 같음: 유형 셋, 판정 순서(키트 > 스킬 > 지식), 바꾸는 방향, 탭 순서, 「템플릿」 → 「업무 키트」 | proposal 「What Changes」 · `knowledge-types` 「새 지식을 등록하면…」 · 「등록한 뒤에도…」 | ✅ | — |
| A1-2 | (직전 ❌) 프로젝트 연결이 있으면 「그 프로젝트가 이 지식에서 일하는 동안에는 바꿀 수 없다」로 정함. 「먼저 떼어 주세요」라고 하지 않는다는 시나리오도 더해짐 | `knowledge-types` 「등록한 뒤에도…」 · KT-I-13 (카) · `knowledgeType.js:171` | ✅ | — |
| A1-3 | FSK-I-01 「다른 사람의 스킬 목록에는 없다」를 그대로 옮김. 그런데 새 요구는 구성원에게 「비공개 — 작성자만 실행」 스킬도 보인다고 함(직전 ⚠️ 그대로) | `specs/folder-skills/spec.md:84` ↔ `knowledge-types` 「지식 목록의 탭은…」 | ⚠️ | 「구성원이 아닌 다른 사람의 목록에는 없다」로 좁힘 |
| A2-1 | 요구마다 시나리오가 있음. 두 번·동시(KT-I-03 · 「두 사람이 동시에…」), 상한(KT-I-11), 빈 상태(키트 탭 빈 문구), 실패(KT-I-02 · F-KT-08), 권한 없음(KT-I-07 · 13 · 14 · 17), 취소(미리 보기 닫기)를 다룸 | `knowledge-types` 전체 | ✅ | — |
| A2-2 | 거절할 때 볼 수 없는 자리는 수로만 보임(KT-I-13 (차)). 코드도 맞음 | `knowledgeType.js:87–126` · `:138` | ✅ | — |
| A3-1 | 여러 대·상한: 「올리는 중」 자리가 서버 메모리에 있음(한 사람이 「서버 수 × 2」까지). 회사별 상한도 없음. 까닭과 후속 change가 design에 있으나 tasks 8.4는 아직 열려 있음 | design 「무게와 상한」 · tasks 8.4 | ⚠️ | 위임 판단으로 기록돼 있음. 8.4를 작업 보드에 꼭 남김 |
| A3-2 | 저장 공간: 「구성원」 스킬의 사본이 쓴 구성원마다 생김. 지우는 규칙은 있으나 상한은 없음 | design 결정 14 · Risks | ⚠️ | 위임 판단(후속에서 회사별 상한)으로 기록돼 있음 |
| A3-3 | 휴대폰 390 · 밤 화면 · 영어(F-KT-04 · 05 · 06 · 09)를 다룸. `PRO_TYPE_STALE_MS`는 기본값과 함께 문서에 있음. 권한은 서버가 확인함(403 · 400 · 409) | design 「배포」 · `server/.env.example` · `install/README.md` | ✅ | — |
| A4-1 | MODIFIED 개수가 design 머리말과 맞음. `skill-lifecycle` 두 요구는 원문 줄과 시나리오를 모두 옮기고 fork 조건만 넓힘 | `specs/skill-lifecycle/spec.md` · design 머리말 | ✅ | — |
| A4-2 | `folder-edit-save` · `champion-folders`의 편집자 main 쓰기는 MODIFIED로 고치지 않고 `knowledge-types`에 예외로만 적음. 그런데 tasks 6.2b는 `skill-lifecycle` 계기 한 구절만 옮긴다고 함. design 166행은 「tasks 6.2」라고 잘못 가리킴 | `knowledge-types` 「스킬 항목의 main이 반영 밖의 경로로…」 · tasks.md:54 | ⚠️ | 6.2b에 두 스펙의 스킬 예외 한 구절을 더하고, design이 가리키는 번호를 6.2b로 고침 |
| A4-3 | MODIFIED 요구 제목에 「템플릿 폴더」가 남음(델타가 맞물리려면 제목을 그대로 둬야 함). 6.2b는 Purpose 문단만 다룸 | `specs/process-map-formal/spec.md` 「레인마다 … 템플릿 폴더를 정한다」 | ⚠️ | 아카이브 때 제목도 바꿀지 6.2b에 적음 |
| A5-1 | `edge-step-condition`은 ADDED 스펙 둘(`edge-condition-run` · `edge-step-condition`)만 있어 스펙은 겹치지 않음. 다만 같은 단계 패널(`ProcessMapView.vue`)을 고침 | `edge-step-condition/design.md` · `process-map-formal` 「단계 패널은 설정을 먼저…」 | ⚠️ | 나중에 병합하는 쪽이 단계 패널 문구 충돌을 확인함 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 유형을 새 칸 없이 `kind` · `settings` · `pro_skill_visibility` 한 줄로 나타냄. 스킬 장치(`canMerge` · `materialize` · `skillForks`)와 키트 지정(`templates.js`)을 그대로 다시 씀 | design 결정 1 · 4 | ✅ | — |
| B1-2 | 화면에 `matchGlob` 사본이 따로 있음. `src/folderDrop.js globRe`를 쓰지 않은 까닭이 「결과」에 없음. KT-U-02가 같은 사례 파일로 두 쪽을 지킴 | `src/knowledgeType.js` · design 결정 2 | ⚠️ | 까닭을 「결과」에 한 줄 남김 |
| B2-1 | main에 바로 쓰는 경로를 `assertMainWrite`(canMerge) 한 곳으로 좁힘. 「구성원」은 `visibility='private'`에 `settings.skill_audience`를 더하는 식이라, 롤링 배포 중 옛 서버가 더 넓게 읽지 않음 | design 결정 6 · 14 | ✅ | — |
| B2-2 | design API 표는 「대화에서 넣기」가 스킬이면 403이라고 함. 스펙은 「누구에게나 400, 지금 그대로」라고 함(직전 ⚠️ 그대로) | design.md:421 ↔ `knowledge-types` 「스킬 항목의 main…」 | ⚠️ | design 표에서 빼거나 400으로 고침 |
| B3-1 | 판정은 파일 이름·위치만 봄. 바뀐 코드의 `includes`는 유형 값·경로·상태 비교뿐이고, 사람 말을 읽지 않음. 「구성원」 스킬은 이름·설명 목록을 모델에 주고 모델이 고름 | `knowledgeType.js:74` · `:153` · `:420` · design 결정 14 | ✅ | — |
| B3-2 | 기존 `privateSkillFor`(낱말 읽기)가 지식에서 바꾼 스킬에도 닿음. design은 넓히지 않고 PR #6이 바꾼다고 적음 | design 결정 14 | ⚠️ | 위임 판단으로 기록돼 있음. PR #6을 추적함 |
| B3-3 | 무거운 일(사본 만들기 · GitHub 가져오기)이 앱 서버에서 돎. 작업 파드로 옮길 때 함께 옮긴다고 적음 | design 「무게와 상한」 | ⚠️ | 위임 판단으로 기록돼 있음 |
| B3-4 | 형식: classDiagram, sequenceDiagram 4개, 「배포 방식은 바뀌지 않는다」, 여러 사용자·여러 대 절을 모두 갖춤. 다만 결정 번호가 `D-1210-NN` 그대로이고, 결정 13이 14 뒤에 있음 | design.md 머리말 · 189–218행 | ⚠️ | 번호를 매기고 순서를 바로잡음 |
| B4-1 | 결정 1–14가 요구 11개와 MODIFIED에 대응함. 직전 ⚠️ B4-2(볼 수 있는 자리 · 대신 떼지 않음)가 design 결정 4의 표와 「거절에 보이는 자리」에 들어감 | design.md:111 · :116 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. 지식이 다른 사람의 대화에 붙어 있거나 어떤 프로젝트가 그 지식에서 일하고 있을 때, 소유자의 「유형을 스킬로 바꾸기」를 어떻게 할까요? record.md 「물을 것(12-12)」에 답이 아직 없습니다. 스펙과 코드는 (가)로 구현되어 있고, design 결정 4도 이 판단을 사람에게 넘겼습니다. 다른 사람의 작업에 영향을 주는 권한 판단입니다.
   - (가) 지금대로 막습니다. 대화는 주인이 뗄 때까지 409이고, 일하는 프로젝트가 있으면 그동안 바꿀 수 없다고 알립니다.
   - (나) 대화 연결은 소유자가 확인한 뒤 시스템이 떼고, 그 사람들에게 알립니다. 프로젝트 연결만 막습니다.
   - (다) 「모두 떼고 바꾸기」를 한 번 더 확인받은 뒤 프로젝트 연결까지 떼고 바꿉니다. 프로젝트는 그 지식의 작업 공간을 잃습니다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-12 18:07 · 단계 all · 모델 opus · 55초 · docs=98f6182186b57862 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
