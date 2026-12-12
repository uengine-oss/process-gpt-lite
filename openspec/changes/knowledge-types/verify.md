# 검증 — knowledge-types (2026-12-12 22:42 · 단계 A+B)

## 요약
이번에는 proposal, ADDED 11개, MODIFIED 델타 15곳, design 전체, 직전 verify(22:40), 기존 `skill-lifecycle` 원문을 읽었습니다. 바뀐 코드 중에서는 `skills.js canMerge`와 `service.js fromKnowledge`·`writesAsKnowledge`를 쓰는 곳을 확인했습니다. 22:40의 고칠 것 1은 고쳐졌습니다. `skill-lifecycle` 「스킬 주인은 후보 여럿에서 파일 단위로 골라 메인에 반영한다」가 MODIFIED로 원문을 빠짐없이 옮기며 지식에서 온 스킬의 편집자 이상을 더했고, 결정 8 표의 `canMerge` 줄도 고쳐졌습니다.
남은 ❌는 하나입니다. 같은 결정 8 표의 첫 줄이 「지식에서 바뀐 것과 처음부터 스킬로 만든 것은 구별하지 않는다」라고 적혀 있어, `from_knowledge`로 두 쪽을 가르는 결정 6과 부딪칩니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 편집자의 반영 권한, 스펙끼리 | `knowledge-types` 「스킬 항목의 main이 반영 밖의 경로로 바뀔 때…」, 「등록한 뒤에도…」, `skill-lifecycle` MODIFIED 「스킬 주인은 후보 여럿에서…」(SFL-U-08 포함)가 모두 「지식에서 온 스킬은 편집자 이상도 반영」으로 같습니다 | ✅ | — |
| A1-2 | proposal ↔ 델타 | proposal 「What Changes」의 내용이 ADDED 요구와 맞습니다. 대상은 세 유형과 판정 순서, 「쓰는 곳은 조건 아님」(12-12), 「편집자 main 쓰기」(12-12 (나)), 「템플릿」 낱말 전부입니다 | ✅ | — |
| A2-1 | 실패 · 동시 · 권한 없음 · 빈 상태 | 다음 시나리오가 있습니다. KT-I-13(403 · 409 · 400 · 동시 요청), KT-I-14(되돌리기 거절), KT-I-03 · KT-I-11(한 번만 적용 · 이어받기), 키트 빈 탭 문구 | ✅ | — |
| A2-2 | 작성자가 빠지거나 떠난 뒤 「지식으로 되돌리기」 | 「등록한 뒤에도…」에서 되돌리기는 작성자만 합니다. 22:32 · 22:40에 이어 지금도 proposal · design에 처리가 적혀 있지 않습니다 | ⚠️ | 위임 판단으로 한 줄 적습니다(소유자도 허용, 또는 범위 밖) |
| A2-3 | 회사에 공유한 지식에서 온 스킬은 지울 길이 없음 | 되돌리기는 409 `shared`이고, 스킬 항목은 휴지통으로 가지 않습니다(`folder-trash`). 다만 회사 공유 해제가 proposal 「범위 밖」에 적혀 있습니다 | ⚠️ | 「범위 밖」 문장에 「그래서 지울 수도 없다」를 덧붙입니다 |
| A3-1 | 서버 권한 확인 · 다국어 · 휴대폰 · 밤 화면 | 「등록한 뒤에도…」에 「서버에서도 확인」이 있고, F-KT-06 · F-KT-10에 390 · 밤 화면 · 영어가 있습니다 | ✅ | — |
| A3-2 | 여러 대 상한 | design 「여러 사용자 · 여러 서버 환경」: 「올리는 중」 자리가 서버 메모리라서 한 사람이 「서버 수 × 2」까지 쓸 수 있습니다. 회사별 상한은 후속 「skill-upload-company-cap」으로 미뤘고 까닭이 적혀 있습니다 | ⚠️ | 후속 change를 추적합니다 |
| A3-3 | 설정 문서 · 정리 | `PRO_TYPE_STALE_MS`가 `.env.example` · `install/README.md`에 있습니다(design 「배포」). 구성원 사본은 10분 정리 틀이 정리합니다 | ✅ | — |
| A4-1 | `skill-lifecycle` MODIFIED 옮김 | 원문 `openspec/specs/skill-lifecycle/spec.md:157-178`과 델타를 대조했습니다. 본문 다섯 줄과 시나리오 셋(F-SFL-05 · SFL-U-07 · SFL-U-08)이 모두 옮겨졌고, 반영 권한자 괄호와 SFL-U-08 WHEN만 넓혔습니다 | ✅ | — |
| A4-2 | `skill-lifecycle` 후보 알림 · 결과물 검토자 범위 | 「개선 후보 목록」의 후보 알림 대상과 「작업자가 fork 로 만든 결과물은…검토자에게 보인다」의 검토자는 여전히 「작성자 · 담당자」입니다. 그래서 지식에서 온 스킬의 편집자는 반영은 할 수 있어도 후보 알림을 받지 못하고 결과물도 못 봅니다. 모순은 아니지만 결정도 적혀 있지 않습니다 | ⚠️ | 의도라면 design 결정 6에 「검토자 · 알림은 작성자 · 담당자 그대로」를 위임 판단으로 적습니다 |
| A4-3 | fork 합치기 계기 · Purpose의 「템플릿」 | design 결정 8 · 10과 tasks 6.2에 「아카이브할 때 옮김」이 적혀 있습니다 | ⚠️ | 아카이브할 때 꼭 옮깁니다 |
| A4-4 | `folder-edit-save` · `champion-folders` | 두 스펙은 MODIFIED하지 않고, 「스킬 항목의 main이…」에서 「처음부터 스킬인 항목의 예외」로 인용합니다. 지식에서 온 스킬에는 그대로 적용된다고 밝혀 충돌이 없습니다 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md`는 knowledge-types 하나뿐입니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장 구조 재사용 | 결정 1: `pro_folders.kind` · `settings` · `pro_skill_visibility`를 그대로 씁니다. 새 칸 · SQL은 없습니다 | ✅ | — |
| B1-2 | 「지식에서 온 스킬」 판단을 한 곳에서 | `server/lib/folders/service.js:90-92`의 `fromKnowledge` · `writesAsKnowledge`를 `fileRefs.js` · `filing.js` · `refs.js` · `threadFolders.js` · `meetings/materials.js` · `ontology/lanes.js` · `mailAttachments.js`가 함께 씁니다. 같은 판정을 따로 만든 곳은 `storageCopies.js:87` 하나이고, 시험 대역 때문이라는 주석이 있습니다 | ⚠️ | `storageCopies.js`의 사본 판정은 KT 시험으로 같은 결과인지 지킵니다 |
| B1-3 | 글롭 비교 구현이 둘 | 화면 `src/knowledgeType.js`와 서버 `kit.js matchGlob`이 따로 있습니다. 결정 2에 까닭이 있고, KT-U-02가 공유 사례 파일로 같은 결과인지 시험합니다 | ⚠️ | — |
| B2-1 | 결정 8 표 첫 줄이 결정 6과 모순 | design 결정 8 「「스킬 폴더」(`kind='skill'`)」 줄은 「지식에서 바뀐 것과 처음부터 스킬로 만든 것은 구별하지 않는다」입니다. 결정 6 · 「Risks」는 `settings.from_knowledge`로 두 쪽을 가르고, 붙이기 · 참조 · main 쓰기 · 반영 권한이 다르다고 합니다. 구현(`service.js:90`)도 둘을 구별합니다 | ❌ | 그 줄을 「같은 행 · 같은 장치. 다만 지식에서 온 스킬은 `from_knowledge`로 지식의 일을 그대로 한다(결정 6)」로 고칩니다 |
| B2-2 | 결정 4 「바뀐 뒤」의 fork 사용자 | design 결정 4(120행)는 「비공개면 작성자, 회사에 공유했으면 회사 사람들」뿐이라 이 경로의 기본값인 「구성원」이 빠졌습니다. 스펙 「등록한 뒤에도…」와 결정 14에는 들어 있습니다 | ⚠️ | 「구성원이면 실행 이상 구성원」을 덧붙입니다 |
| B2-3 | main 쓰기 확인을 한 곳에서 | `skills.js:77 assertMainWrite` → `canMerge`(59-70) 한 곳입니다. 편집자 판정은 `roleOf`처럼 `principal_type='user'`를 봅니다 | ✅ | — |
| B3-1 | 사람 말을 코드로 읽는가 | 새로 쓴 `fromKnowledge` · `writesAsKnowledge` · `canMerge`는 행 · 역할만 봅니다. 기존 `privateSkillFor`의 낱말 읽기는 넓히지 않았고, 결정 14에 PR #6으로 미뤘다고 적혀 있습니다 | ⚠️ | PR #6을 추적합니다 |
| B3-2 | design 형식 | classDiagram 1개, sequenceDiagram 4개, 「배포 방식은 바뀌지 않는다」, 「여러 사용자 · 여러 서버 환경」 절이 있습니다 | ✅ | — |
| B3-3 | 여러 대 · 동시성 | 행 잠금 거래, 공개 범위 표 PK, `type_auto` pending → running과 10분 이어받기, DB의 `index_state.head`를 씁니다 | ✅ | — |
| B4-1 | 설계 ↔ 요구 대응 | 결정 6 · API 표(`POST …/github/pull` 등 「지식에서 온 스킬은 편집자 이상도 `canMerge`」)가 ADDED 「스킬 항목의 main이…」, `skill-lifecycle` MODIFIED와 맞습니다 | ✅ | — |
| B4-2 | 결정 번호 차례 | 결정 14가 결정 13 앞에 있습니다(22:32 · 22:40 지적 그대로) | ⚠️ | 차례만 바로잡습니다 |

## 고칠 것
1. (B2-1) design 결정 8 표의 「스킬 폴더」 줄은 「지식에서 바뀐 것과 처음부터 스킬로 만든 것은 구별하지 않는다」입니다. 그런데 결정 6 · Risks · 구현(`service.js fromKnowledge`)은 `settings.from_knowledge`로 두 쪽을 구별합니다. 결정 6에 맞게 그 줄을 고쳐야 합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-12 22:42 · 단계 all · 모델 opus · 71초 · docs=bf5e654209ccb1c4 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
