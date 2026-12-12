# 검증 — knowledge-types (2026-12-12 19:27 · 단계 A+B)

## 요약
proposal, 스펙 델타(`knowledge-types` ADDED 요구 11개와 MODIFIED 열다섯 곳), design 2판, tasks, record, 직전 verify(18:07)를 읽었습니다. 아래 코드는 직접 열어 대조했습니다.
- `knowledgeType.js`
- `skills.js assertMainWrite`와 그것을 부르는 곳: `service.js` upload · saveOfficeEdit, `trash.js`, `gitImport.js`
- `gitSync.js:63`, `sources.js:59`, `localAgents/devices.js:92–97`, `chatFolders.js:64`

18:07 뒤의 커밋 둘(496f2c19 · 8b66b675)은 기록과 카탈로그 절 번호만 바꿨습니다. 그래서 요구와 설계의 내용은 그대로입니다. ❌는 없습니다. 가장 중요한 것은 아직 답이 없는 물을 것 하나입니다. 다른 사람의 대화나 프로젝트에 붙은 지식을 소유자가 스킬로 바꾸려 할 때 「막을지, 대신 뗄지」입니다(record.md 「물을 것(12-12)」).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 말이 같습니다: 유형 셋, 판정 순서(키트 > 스킬 > 지식), 바꾸는 방향과 막는 방향(키트 ↔ 스킬은 409), 탭 순서, 「템플릿」 → 「업무 키트」 | proposal 「What Changes」 · `knowledge-types` 「새 지식을 등록하면…」 · 「등록한 뒤에도…」 | ✅ | — |
| A1-2 | 프로젝트 연결이 있을 때 「바꿀 수 없다」는 말이 세 곳에서 같고, 「먼저 떼어 주세요」라고 하지 않습니다 | `knowledge-types` 「등록한 뒤에도…」 · KT-I-13 (카) · design 결정 4 표 | ✅ | — |
| A1-3 | `folder-skills` 델타는 「비공개 스킬은 … 다른 사람의 스킬 목록에는 없다」를 그대로 옮겼습니다. 그런데 새 요구는 구성원의 「스킬」 탭에 「비공개 — 작성자만 실행」 스킬도 보인다고 합니다(직전 ⚠️ 그대로) | `specs/folder-skills/spec.md:84` ↔ `knowledge-types` 「지식 목록의 탭은…」 | ⚠️ | 「구성원이 아닌 다른 사람의 목록에는 없다」로 좁힙니다 |
| A2-1 | 요구마다 시나리오가 있습니다. 동시 요청(KT-I-03 · 「두 사람이 동시에…」), 자리가 찼을 때(KT-I-11), 빈 상태(키트 탭 빈 문구), 실패(KT-I-02 · F-KT-08), 권한 없음(KT-I-07 · 13 · 14 · 17), 취소(미리 보기 닫기), 중단 뒤 이어받기(10분)를 다룹니다 | `knowledge-types` 전체 | ✅ | — |
| A2-2 | 거절할 때 볼 수 없는 자리는 수로만 알리고 이름을 내지 않습니다(개인정보) | `knowledge-types` 「거절할 때 보여 주는 자리」 · KT-I-13 (차) | ✅ | — |
| A3-1 | 「올리는 중」 자리는 서버 메모리에 있어, 한 사람이 「서버 수 × 2」까지 쓸 수 있습니다. 회사별 상한도 없습니다. 까닭과 후속 change(skill-upload-company-cap)가 적혀 있습니다 | design 「무게와 상한」 · tasks 8.4 · record 「후속 후보」 | ⚠️ | 위임 판단으로 기록돼 있습니다. 작업 보드에 등록됐는지 확인합니다 |
| A3-2 | 「구성원」 스킬의 사본이 쓴 구성원마다 생깁니다. 지우는 규칙은 있지만 상한은 없습니다 | design 결정 14 · Risks | ⚠️ | 위임 판단(후속에서 회사별 상한)으로 기록돼 있습니다 |
| A3-3 | 권한은 서버가 확인합니다(403 · 400 · 409, 직접 쓰는 경로 전부). 새 설정 `PRO_TYPE_STALE_MS`는 기본값과 함께 `server/.env.example` · `install/README.md`에 있습니다. 휴대폰 390 · 밤 화면 · 영어는 F-KT-04 · 05 · 06 · 09가 다룹니다 | design 「배포」 · grep 결과 | ✅ | — |
| A4-1 | MODIFIED 개수(15곳)가 design 머리말 · tasks 0.2와 맞습니다. `skill-lifecycle` 두 요구는 fork 조건만 넓혔습니다. `folder-skills` 「폴더 탭에서도 「＋ 스킬 추가」」(지식 · 스킬 탭)는 design 「＋ 스킬 추가는 키트 탭에 두지 않음」과 부딪치지 않습니다 | `openspec/specs/folder-skills/spec.md:253–255` · design 「앞서 들어간 change」 | ✅ | — |
| A4-2 | `folder-edit-save` · `champion-folders`의 편집자 main 쓰기는 MODIFIED로 고치지 않고 `knowledge-types`에 예외로만 적었습니다. tasks 6.2b는 `skill-lifecycle` 한 구절만 옮긴다고 합니다. design:166은 「tasks 6.2」를 가리키는데, 맞는 번호는 6.2b입니다 | `knowledge-types` 「스킬 항목의 main이…」 · tasks.md:54 · design.md:166 | ⚠️ | 6.2b에 두 스펙의 스킬 예외 한 구절을 더하고, 가리키는 번호를 고칩니다 |
| A4-3 | MODIFIED 요구 제목에 「템플릿 폴더」가 남았습니다. 델타가 맞물리려면 제목을 그대로 둬야 합니다. 6.2b는 Purpose 문단만 다룹니다 | `process-map-formal` 델타 제목 | ⚠️ | 아카이브 때 제목도 바꿀지 6.2b에 적습니다 |
| A5-1 | 열린 다른 change가 없습니다(`openspec/changes/*/proposal.md`는 이 change뿐입니다) | Glob 결과 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 유형을 새 칸 없이 `kind` · `settings` · `pro_skill_visibility` 한 줄로 나타냅니다. 기존 장치를 그대로 다시 씁니다: `canMerge` · `materialize` · `skillForks` · `templates.js` · `kit.js matchGlob`. 화면의 `isSkillMd`도 `src/skillFind.js`의 것을 다시 씁니다 | design 결정 1 · 2 · 4 · record 「구현」 | ✅ | — |
| B1-2 | 화면에 glob 비교 사본이 따로 있습니다. `src/folderDrop.js globRe`를 쓰지 않은 까닭이 「결과」에 없습니다. KT-U-02가 같은 사례 파일로 두 쪽을 지킵니다 | `src/knowledgeType.js` · design 결정 2 · tasks 2.2 | ⚠️ | 까닭을 「결과」에 한 줄 남깁니다 |
| B2-1 | 직접 쓰는 경로를 한 곳의 확인(`assertMainWrite` = `canMerge`)으로 좁혔습니다(upload · 편집기 저장 · 휴지통 · 가져오기). 받기는 `gitSync.js:63`, 내 PC 밀어 넣기는 `sources.js:59` · `devices.js:97`이 `canMerge`로 확인합니다. 「구성원」은 `private` + `settings.skill_audience`라서 롤링 배포 중 옛 서버가 더 넓게 읽지 않습니다 | `skills.js:70` · `service.js:403` · `:740` · `trash.js:613` · `:773` · `gitImport.js:662` | ✅ | — |
| B2-2 | design API 표와 tasks 4.5는 「대화에서 넣기」가 스킬이면 403이라고 합니다. 스펙과 코드는 스킬이 넣는 대상이 아니라고 합니다(`chatFolders.js:64` `kind='managed'`만, 누구에게나 400)(직전 ⚠️ 그대로) | design.md:421 · tasks.md:38 ↔ `knowledge-types` 「스킬 항목의 main…」 | ⚠️ | design 표와 tasks에서 빼거나 「400(대상 아님)」으로 고칩니다 |
| B3-1 | 판정은 파일 이름과 위치만 봅니다. 바뀐 코드의 `includes`는 유형 값 · 경로의 `/` · 상태 비교뿐이고, 사람 말을 읽지 않습니다. 「구성원」 스킬은 이름 · 설명 목록을 모델에 주고 모델이 고릅니다 | `knowledgeType.js:74` · `:153` · `:420` · `:436` · `:462` · design 결정 14 | ✅ | — |
| B3-2 | 기존 `privateSkillFor`(낱말 읽기)가 지식에서 바꾼 스킬에도 닿습니다. design은 이 change에서 넓히지 않고 PR #6이 바꾼다고 적었습니다 | design 결정 14 「스킬을 고르는 방법」 | ⚠️ | 위임 판단으로 기록돼 있습니다. PR #6을 추적합니다 |
| B3-3 | 무거운 일(사본 만들기 · GitHub 가져오기)이 앱 서버에서 돕니다. 작업 파드로 옮길 때 함께 옮긴다고 적었습니다 | design 「무게와 상한」 | ⚠️ | 위임 판단으로 기록돼 있습니다 |
| B3-4 | 형식 요소(classDiagram, sequenceDiagram 4개, 「배포 방식은 바뀌지 않는다」, 「여러 사용자 · 여러 서버 환경」 절)는 모두 있습니다. 다만 결정 번호가 `D-1210-NN` 그대로이고, 결정 13이 14 뒤에 있습니다 | design.md 머리말 · 196–218행 · 469행~ | ⚠️ | 번호를 매기고 순서를 바로잡습니다 |
| B4-1 | 결정 1–14가 요구 11개와 MODIFIED에 대응합니다. 「거절에 보이는 자리」와 「대신 떼지 않음」이 design 결정 4 표와 스펙에서 같습니다. tasks 3.x–5.x가 요구와 시나리오 ID로 이어집니다 | design.md:111 · :116 · tasks.md | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. 지식이 다른 사람의 대화에 붙어 있거나 어떤 프로젝트가 그 지식에서 일하고 있을 때, 소유자의 「유형을 스킬로 바꾸기」를 어떻게 할까요?
   - record.md 「물을 것(12-12)」에 답이 아직 없습니다. design 결정 4도 이 판단을 사람에게 넘겼습니다(design.md:111).
   - 스펙과 코드는 지금 (가)로 되어 있습니다.
   - 다른 사람의 작업을 끊을지 정하는 일이라 권한 판단이 필요합니다.

   고를 수 있는 안:
   - (가) 지금대로 막습니다. 대화는 그 주인이 뗄 때까지 409입니다. 일하는 프로젝트가 있으면 그동안 바꿀 수 없다고 알립니다.
   - (나) 대화 연결은 소유자가 확인한 뒤 시스템이 떼고, 그 사람들에게 알립니다. 프로젝트 연결만 막습니다.
   - (다) 「모두 떼고 바꾸기」를 한 번 더 확인받은 뒤 프로젝트 연결까지 떼고 바꿉니다. 프로젝트는 그 지식의 작업 공간을 잃습니다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-12 19:27 · 단계 all · 모델 opus · 89초 · docs=ceedded592e1e6d2 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
