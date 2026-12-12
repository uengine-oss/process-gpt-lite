# 검증 — knowledge-types (2026-12-12 22:48 · 단계 A+B)

## 요약
proposal · design · 델타 스펙 18개를 읽었습니다. 그중 최근 고친 folder-refs · champion-folders · skill-lifecycle 의 MODIFIED 는 원래 요구와 한 줄씩 맞대어 봤습니다. 바뀐 서버 코드(`refs.js` · `threadFolders.js` · `service.js` · `skills.js` · `knowledgeType.js`)도 찾아 읽었습니다.
가장 중요한 지적은 「지식에서 온 스킬은 참조 자리를 지식처럼 둔다」입니다. 스펙(folder-refs MODIFIED · knowledge-types)은 이렇게 정했지만 `refs.js mayCompose` 는 관리형만 받아, 편집자가 참조를 더하거나 이름을 바꾸거나 빼면 400 이 납니다. 또 design 결정 4 의 한 문장(「새로 붙이기 · 새 참조 원본 되기 · 새 작업본 열기는 스킬의 지금 규칙 그대로(이 change 밖)」)이 같은 결정의 「바뀐 뒤」 문단 · 스펙과 거꾸로 말합니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 스펙: 유형 셋 · 판정 순서 · 탭 순서 · 「템플릿」→「업무 키트」 | proposal 「What Changes」 ↔ knowledge-types 「새 지식을 등록하면 파일 구조로 유형을 정한다」 · 「지식 목록의 탭은…」 · 「「템플릿」이라고 부르던 것은…」 | ✅ | — |
| A1-2 | 「지식에서 온 스킬」과 「처음부터 스킬」의 쓰기 규칙 | knowledge-types 「스킬 항목의 main이 반영 밖의 경로로 바뀔 때…」 ↔ 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」 ↔ skill-lifecycle 「스킬 주인은 후보 여럿에서…」 MODIFIED | ✅ | 세 곳이 같은 말(편집자 이상 반영 · main 쓰기)을 합니다 |
| A1-3 | 참조 자리를 「두는」 쪽 | folder-refs MODIFIED 「참조 자리는…」은 「참조 자리를 둘 수 있는 폴더는 관리형 폴더(와 지식에서 온 스킬)뿐」이라고 함. 같은 스펙 「참조는 구성하는 폴더의 편집자가…」는 「편집자는 자리 이름을 바꾸거나 참조를 뺄 수 있다」. 그런데 design 결정 4 「쓰는 곳은 그대로」는 「새 참조 원본 되기 … 규칙은 스킬 항목의 지금 규칙 그대로(이 change 밖)」 | ❌ | B4-1 과 함께 고칩니다 |
| A2-1 | 실패 · 빈 상태 · 동시 · 두 번 | KT-I-02(같은 이름) · KT-I-03(동시 색인) · KT-I-11(자리 없음 · 미룸) · KT-I-13(사) · 「업무 키트」 탭 빈 문구 · 미리 보기 닫기 | ✅ | — |
| A2-2 | 권한 없음 | KT-I-07 · KT-I-13(가) · KT-I-14(403) · KT-I-17(공개 범위 403) · SA-I-02 | ✅ | — |
| A2-3 | 지식에서 온 스킬에서 참조 자리 더하기 · 이름 바꾸기 · 빼기 | 시나리오 없음(KT-I-18 은 「이미 있는 참조 자리 그대로」만 확인) | ⚠️ | 편집자가 지식에서 온 스킬에 참조를 더하거나 빼는 시나리오 하나를 넣으세요 |
| A3-1 | 여러 대 · 한 번만 | design 「여러 사용자 · 여러 서버 환경」 — `type_auto` 행 잠금 · 이어받기, PK 로 이름 경합 | ✅ | — |
| A3-2 | 사람별 동시 상한이 서버 메모리라 「서버 수 × 2」까지 늘어남, 회사별 상한 없음 | design 「무게와 상한」(skill-upload-company-cap 후속으로 까닭 적음) | ⚠️ | 위임 판단으로 적혀 있습니다. 후속 change 를 이어서 챙기세요 |
| A3-3 | 구성원 사본의 저장 공간 | design 결정 14 · Risks(20개 상한 · 빠지면 지움 · 10분 정리) | ⚠️ | 적혀 있습니다. 정리 틀의 시험 결과를 record 에 남기면 좋습니다 |
| A3-4 | 새 환경 변수 | `PRO_TYPE_STALE_MS` — `server/.env.example` · `install/README.md` 에 있음 | ✅ | — |
| A3-5 | 휴대폰 · 밤 화면 · 영어 | F-KT-04 · F-KT-05 · F-KT-06 · F-KT-09 · F-KT-10 | ✅ | — |
| A4-1 | MODIFIED 를 빠짐없이 옮겼나 — folder-refs 두 요구 | `openspec/specs/folder-refs/spec.md` 19 · 37행과 대조: 바뀐 곳은 「지식에서 온 스킬」 구절뿐이고 시나리오도 모두 옮김 | ✅ | — |
| A4-2 | MODIFIED 를 빠짐없이 옮겼나 — champion-folders 「컴퓨터의 폴더를 끌어다 놓아 올린다」 | 원문 그대로이고 「지식에서 온 스킬은 … 받는다」 한 문장만 더함 | ✅ | — |
| A4-3 | MODIFIED 를 빠짐없이 옮겼나 — skill-lifecycle 「스킬 주인은…」 | `skill-lifecycle/spec.md:157` 과 대조: 본문 · 시나리오 셋이 같고, SFL-U-08 WHEN 만 넓힘 | ✅ | — |
| A4-4 | 「검토자」 범위가 「반영할 수 있는 사람」과 갈라짐 | skill-lifecycle 「작업자가 fork 로 만든 결과물은 … 검토자에게 보인다」(검토자 = 작성자 · 담당자), 「메인 스킬에 개선 후보가 저절로 모인다」(처음 알림: 작성자 · 담당자)는 그대로. 반영은 지식에서 온 스킬의 편집자도 함 | ⚠️ | 편집자가 반영은 하지만 결과물 요청 · 후보 알림은 받지 않습니다. 의도라면 design 에 한 줄 적고, 아니면 두 요구도 MODIFIED 로 고치세요 |
| A4-5 | fork 합치기의 계기(반영 밖 main 이동) | skill-lifecycle 「메인이 바뀌면 fork 에 메인을 합치고…」(계기: 반영) ↔ knowledge-types 요구 | ⚠️ | design 결정 8 · tasks 6.2 에 「아카이브할 때 옮김」으로 적혀 있습니다 |
| A4-6 | 메신저 놓기 후보 | messenger-drop-folder 「후보는 … 스킬 폴더는 후보가 아니다」 ↔ knowledge-types 「지식이 하던 일을 모두 그대로」 | ⚠️ | 확인 못 함. 지식에서 온 스킬이 후보가 되는지 정해서 적으세요 |
| A5-1 | 열린 다른 change | `openspec/changes/*` 가운데 archive 밖에는 knowledge-types 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 글롭 비교 · 스킬 이름 · 정리 틀 · 사본 · 지정 | `knowledgeType.js:26` 이 `kit.js matchGlob · isSkillMd` 를 씀. 정리 틀은 `pcTools startSweeper` 와 같은 틀, `skills.materialize` · `templates.js` 를 다시 씀 | ✅ | — |
| B1-2 | 화면 판정 함수가 서버와 따로 있음 | `src/knowledgeType.js`(design 결정 2: `globRe` 를 넓힐 수 없으면 작은 함수, KT-U-02 로 같은 결과인지 시험) | ⚠️ | 까닭과 같은 결과 시험이 있습니다. 사례 파일 `knowledge-types-cases.json` 을 같이 쓰는 것을 유지하세요 |
| B1-3 | 「지식에서 온 스킬」 판정을 한 곳에서 | `service.js:90 fromKnowledge` · `:92 writesAsKnowledge` 를 `fileRefs` · `filing` · `refs` · `threadFolders` · `mailAttachments` · `materials` · `lanes` 가 씀 | ✅ | — |
| B2-1 | 상태를 한 곳에서 다룸 | 유형 = `kind` + `settings`, 공개 범위 「구성원」은 `settings.skill_audience`(공개 범위 표 값 그대로 — 결정 14 하위 호환) | ✅ | — |
| B2-2 | 「기존 계약 그대로」 — 대화 · 프로젝트 · 참조 원본 · 레인 · 작업본 | `refs.js:26 KEEPS_SLOTS` · `:424` · `threadFolders.js:156` · `lanes.js:285` | ✅ | — |
| B3-1 | design 형식 | classDiagram · sequenceDiagram 넷 · 「배포」(새 서비스 · SQL 없음) · 「여러 사용자 · 여러 서버 환경」 절 있음 | ✅ | — |
| B3-2 | 사람 말의 뜻을 코드로 읽는가 | `skills.js:303 said.includes('/<이름>')` 은 부르는 꼴(구조)만 봄. 스킬 고르기는 모델이 함(`memberSkillsNote`) | ✅ | — |
| B3-3 | 낱말로 고르는 기존 `privateSkillFor` 를 계속 부름 | `agent.js:1259` — design 결정 14 에 「넓히지 않고 그대로, PR #6 이 바꿈」으로 적음 | ⚠️ | 위임 판단으로 적혀 있습니다. PR #6 과 이어서 챙기세요 |
| B3-4 | 권한을 서버가 확인 | `POST /folders/:slug/type` 행 잠금 · 조건 다시 보기, `assertMainWrite` · `canMerge` 한 곳 | ✅ | — |
| B4-1 | 지식에서 온 스킬이 참조 자리를 두는 일 | `refs.js:408-411 mayCompose` 가 `folder.kind !== 'managed'` 면 400. `add` · `rename` · `remove` 가 모두 이 함수를 거침. 스펙(folder-refs MODIFIED · knowledge-types 「지식이 하던 일을 모두 그대로」)과 어긋남 | ❌ | `mayCompose` 를 `S.writesAsKnowledge(folder)` 로 넓히고, A2-3 의 시나리오로 시험하세요 |
| B4-2 | design 결정 4 안에서 앞뒤가 다름 | design.md 117행 「새로 붙이기 · 새 참조 원본 되기 · 새 작업본 열기의 규칙은 스킬 항목의 지금 규칙 그대로다(이 change 밖)」 ↔ 120행 「지식에서 온 스킬은 지식이 하던 일을 모두 그대로 — 붙이기 · 작업본 열기 · 참조 원본 되기」 · 코드 `threadFolders.js:156` · `refs.js:424` | ❌ | 117행 문장을 「처음부터 스킬인 항목은 지금 규칙, 지식에서 온 스킬은 120행대로」로 고치세요 |
| B4-3 | 나머지 요구 ↔ 설계 | 결정 1–14 · API 표 · 구현 위치가 knowledge-types 요구 11개와 MODIFIED 와 맞음 | ✅ | — |

## 고칠 것
1. **B4-1 · A1-3:** `server/lib/folders/refs.js:408-411` 의 `mayCompose` 는 관리형만 받습니다. 그래서 지식에서 온 스킬의 편집자가 참조를 더하거나 이름을 바꾸거나 빼면 400 이 납니다. folder-refs MODIFIED 「참조 자리를 둘 수 있는 폴더는 … (와 지식에서 온 스킬)」 · 「편집자는 자리 이름을 바꾸거나 참조를 뺄 수 있다」, 그리고 knowledge-types 「지식이 하던 일을 모두 그대로」와 맞추세요(`writesAsKnowledge`). 시험 시나리오도 하나 더하세요.
2. **B4-2:** design.md 결정 4 「쓰는 곳은 그대로」의 마지막 문장(「새로 붙이기 · 새 참조 원본 되기 · 새 작업본 열기의 규칙은 스킬 항목의 지금 규칙 그대로다(이 change 밖)」)은 같은 결정의 「바뀐 뒤」 문단 · 스펙 · 코드와 거꾸로 말합니다. 처음부터 스킬인 항목에만 해당하도록 고치세요.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 22:48 · 단계 all · 모델 opus · 122초 · docs=5ae1063ed0bb1ff6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
