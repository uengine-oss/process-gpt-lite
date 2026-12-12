# 검증 — knowledge-types (2026-12-12 21:48 · 단계 A+B)

## 요약
proposal · design · 델타 스펙 16곳(요구 61개), 관련 기존 스펙(`folder-skills` · `skill-lifecycle` · `folder-github-sync` · `template-folders`), 바뀐 코드(`knowledgeType.js` · `src/knowledgeType.js` · `skills.js` · `threadFolders.js` · `service.js`)를 읽었습니다. 고쳐야 할 모순이나 원칙 위반(❌)은 없습니다. 사람이 정해야 할 것이 하나 있습니다. 사용자의 12-12 원칙 「유형이 바뀌어도 영향이 없어야 한다」와 설계 결정 6이 부딪칩니다. 결정 6은 12-12보다 먼저 내린 위임 판단입니다. 지식이 스킬로 바뀌면 편집자 구성원의 main 쓰기가 막히고, 대화에서 그 지식에 파일을 넣는 일도 막힙니다. 나머지 지적은 문서에 까닭이 적혀 있거나 가벼운 것(⚠️)입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타의 핵심 결정(한 항목 · 키트 신호 · 낱말 전부 · 공개 범위 「구성원」) | proposal 「What Changes」 ↔ `knowledge-types` 첫 요구 · 둘째 요구 · 「스킬의 공개 범위 「구성원」」 · 마지막 요구 | ✅ | — |
| A1-2 | 「영향이 없어야 한다」(12-12)와 스킬이 된 뒤 바뀌는 것이 충돌 | `knowledge-types` 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」는 「바뀐 뒤에도 바뀌기 전과 똑같이 동작한다」고 하지만, 같은 요구가 편집자의 main 쓰기(편집기 저장 · 파일 올리기 · 받기)를 막는다. 「스킬 항목의 main이 반영 밖의 경로로…」에서는 붙은 대화에서 `chat-folder-put` 넣기가 400이 된다 | ⚠️ | 「사람에게 물을 것」 1 |
| A1-3 | 시나리오 번호가 비어 있음 — 지운 거절 사례의 흔적 | `knowledge-types` KT-I-13 (가)(나)(다)(라)(사): (마)(바)가 없음 | ⚠️ | 번호를 다시 매긴다 |
| A2-1 | 실패 · 동시 · 두 번 · 빈 상태 흐름 | KT-I-03(한 번만) · KT-I-11(자리 없음) · KT-I-02(이름 겹침) · KT-I-13(사)(동시) · 「업무 키트」 탭 빈 문구 · 미리 보기 닫기 | ✅ | — |
| A2-2 | 유형 바꾸기의 크기 한도(413)가 요구에 없음 | design 결정 4 표 「크기가 스킬 등록 한도 안이다 — 413」, API 표에 413이 있다. `knowledge-types` 「등록한 뒤에도…」의 조건 목록과 KT-I-13에는 없다(첫 내용 요구의 「한도」에만 있음) | ⚠️ | 조건 목록에 「한 번의 폴더 올리기 한도 안(413)」과 시나리오 한 줄을 더한다 |
| A2-3 | 권한 없음 | KT-I-07 · KT-I-13(가) · KT-I-14 · KT-I-17 · KT-I-04(403) | ✅ | — |
| A3-1 | 여러 대 · 한 번만 적용 · 이어받기 | design 「여러 사용자 · 여러 서버 환경」, `type_auto` 행 잠금, KT-I-03 · KT-I-08 | ✅ | — |
| A3-2 | 사람별 「올리는 중」 자리가 서버 메모리에 있음 — 임대 원칙과 다름 | design 「무게와 상한」: 「서버 수 × 2까지 늘 수 있다 … Redis 임대로 바꾼다(폴더 올리기와 같은 한계)」 | ⚠️ | 위임 판단으로 적혀 있음. 후속 change 이름을 남긴다 |
| A3-3 | 회사별 상한 없음 · 가져오기와 적용이 앱 서버에서 돎 | design 같은 절: 「skill-upload-company-cap에서 함께」, 「작업 파드로 옮길 때 함께 옮긴다」 | ⚠️ | 위임 판단으로 적혀 있음 |
| A3-4 | 구성원 사본의 저장 공간 · 정리 | design 결정 14 · Risks, `service.js:366-369` `pruneMemberCopies` + 10분 정리 틀 | ⚠️ | 상한은 후속으로 적혀 있음 |
| A3-5 | 개인정보(제안은 소유자에게만) · 다국어 · 휴대폰 · 밤 화면 | `knowledge-types` F-KT-07(편집자에게 안 보임) · F-KT-06 · F-KT-09(390 · 영어) | ✅ | — |
| A3-6 | 새 환경 변수 문서 | `PRO_TYPE_STALE_MS`: `server/.env.example:153` · `install/README.md:213` | ✅ | — |
| A4-1 | MODIFIED가 원문을 빠짐없이 옮겼는가 | `folder-github-sync` 「받기」: 원문 5줄 + 스킬 예외 두 곳. `skill-lifecycle` 두 요구: 원문 13 · 53 · 54행이 유지되고 조건만 넓어짐 | ✅ | — |
| A4-2 | `folder-skills` 한도 요구의 「같은 한도를 쓰는 경로」 목록에 유형 바꾸기가 없음 | `openspec/specs/folder-skills/spec.md:166`(이 요구는 MODIFIED 대상이 아님) | ⚠️ | A2-2와 함께 한 구절을 더한다(MODIFIED 또는 `knowledge-types` 쪽 문장) |
| A4-3 | 「스킬은 새로 붙이지 않는다」가 기존 규칙과 맞음 | `server/lib/folders/threadFolders.js:155` 「스킬은 붙일 수 없어요」, design 결정 4 「쓰는 곳은 그대로」 | ✅ | — |
| A4-4 | `folder-edit-save` · `champion-folders`의 편집자 main 쓰기를 델타 없이 예외로만 적음 | `knowledge-types` 「스킬 항목의 main이 반영 밖의 경로로…」가 요구 제목을 들어 예외를 적음 | ⚠️ | 아카이브할 때 두 스펙에 상호 참조 한 줄을 남긴다(tasks 6.2에 더한다) |
| A5-1 | 열린 다른 change | `openspec/changes/` 아래 열린 change는 knowledge-types 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 장치를 다시 씀: `kind='skill'` · `pro_skill_visibility` · `materialize` · `skillForks` · `templates.setTemplate` · `startSweeper` 틀 · `isSkillMd` | design 결정 1 · 8 · 9, `src/knowledgeType.js:37`이 `skillFind.js`의 `isSkillMd`를 가져다 씀 | ✅ | — |
| B1-2 | 글롭 비교가 두 벌 — 화면이 `kit.js matchGlob`을 옮겨 둠 | `src/knowledgeType.js:22` `matchGlob`(서버 `kit.js`와 같은 읽기), 같음은 KT-U-02 · `knowledgeTypeSame.test.js`로 지킴 | ⚠️ | design 결정 2에 「globRe 확장이 안 되어 옮김」이라는 확인 결과를 한 줄 적는다 |
| B2-1 | 유형 상태가 한 곳(`kind`)에만 있음 — 두 번째 판정 없음 | design 결정 1의 고르지 않은 안 (나) · (다) | ✅ | — |
| B2-2 | 단건 읽기(`GET /folders/:slug`)가 멈춘 적용을 이어받음 — 읽기 요청이 쓰기와 사본 복사를 일으킴 | design 「첫 내용 적용(한 번만)」 | ⚠️ | 열기 경로에서는 작업만 차지하고 실제 적용은 비동기로 한다는 점을 design에 적는다(응답 지연 · 상한) |
| B3-1 | 사람 말의 뜻을 낱말로 읽는 코드 | `server/lib/folders/skills.js:390` `privateSkillFor`의 `/스킬\|skill/i` + 이름 포함 검사(이전부터 있던 코드). 이 change는 넓히지 않고 PR #6에 맡긴다고 적음(design 결정 14). 새 `memberSkillsNote`(`skills.js:296`)는 `/<이름>` 꼴만 보고 고르는 일은 모델에 맡김 | ⚠️ | 위임으로 적혀 있음. PR #6이 병합되기 전 「구성원」 스킬이 이 경로를 타지 않는지 확인하는 시험을 하나 둔다 |
| B3-2 | 바뀐 판정 코드에 낱말 규칙 없음 | `server/lib/folders/knowledgeType.js`의 `includes`는 경로 · 상태 값만 봄(74 · 93 · 354 · 370 · 396행) | ✅ | — |
| B3-3 | design 형식(classDiagram · sequenceDiagram 4개 · 배포 · 여러 사용자 절) · 서버 권한 확인 | design 「그림」 · 「배포」 · 「여러 사용자 · 여러 서버 환경」, `POST /folders/:slug/type` 403 · `assertMainWrite` | ✅ | 결정 13 · 14의 차례만 바로잡는다 |
| B3-4 | 공개 저장소에 실제 사람 · 비밀값 | 시나리오 인물은 가상 이름. 「skill-slide-msaschool」은 사용자 사례의 지식 이름 | ✅ | — |
| B4-1 | 요구 ↔ 설계 대응(판정 · 첫 내용 · 바꾸기 · 되돌리기 · 제안 · 「구성원」 · 낱말) | design 결정 2~14 ↔ `knowledge-types` 요구 11개 | ✅ | — |
| B4-2 | 413 한도는 설계에만 있음 | A2-2와 같음 | ⚠️ | A2-2 |

## 고칠 것
없음

## 사람에게 물을 것
1. **스킬로 바뀐 지식에서 편집자 구성원의 main 쓰기**: 12-12의 「유형이 바뀌어도 영향이 없어야 한다」를 쓰는 곳(대화 · 참조 · 레인 · 작업본)에만 적용할지, 구성원 권한에도 적용할지 정해야 합니다. 지금 설계(결정 6, 12-12보다 먼저 내린 위임 판단)에서는 지식이 스킬로 바뀌는 순간 다음이 막힙니다.
   - 편집자의 편집기 저장 · 파일 올리기 · GitHub 받기 · 내 PC 올리기는 403이 되고, 변형으로만 낼 수 있습니다.
   - 붙은 대화에서 그 지식에 파일을 넣는 일은 400이 됩니다.

   고를 수 있는 안:
   - (가) 지금 설계대로 둔다. 스킬 main은 실행이 읽는 내용이므로 반영 권한이 있는 사람만 바꾸고, 확인 창에 이 차이를 알린다.
   - (나) 지식에서 바뀐 스킬은 편집자의 main 쓰기를 그대로 두고, 쓴 뒤 사본 맞추기 · fork 합치기만 한다. 실행 내용을 편집자가 바로 바꿀 수 있게 됩니다.
   - (다) 바꾸는 순간 편집자 구성원이 있으면 확인 창에서 「편집자를 반영 권한자로 올리기 / 변형으로만 내게 하기」를 소유자가 고르게 한다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-12 21:48 · 단계 all · 모델 opus · 1063초 · docs=0702312cd5a90f09 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
