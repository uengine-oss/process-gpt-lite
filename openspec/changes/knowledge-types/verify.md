# 검증 — knowledge-types (2026-12-12 22:51 · 단계 A+B)

## 요약
proposal · design · knowledge-types 델타와 지난 검증(22:48)에서 고칠 것 둘을 다시 봤습니다. `refs.js mayCompose` 는 이제 `writesAsKnowledge` 로 판단하고, design 결정 4 의 문장도 고쳐져 둘 다 풀렸습니다. 그 뒤 「지식에서 온 스킬은 지식이 하던 일을 모두 그대로 한다」는 약속이 서버 경로에서 지켜지는지 `kind !== 'managed'` 를 Grep 해 확인했습니다.

새로 찾은 문제는 셋이고, 세 서버 경로가 아직 관리형만 받습니다:
- 폴더째 올리기: `routes/folders.js:634`
- 서버 작업실 열기: `routes/folders.js:740`
- PC 작업본 열기: `routes/folders.js:767`

화면(`FolderDetail.vue:137 writesMain`)은 이 단추와 놓기 칸을 보여 주지만, 누르면 서버가 400 을 돌려줍니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 스펙: 유형 셋 · 판정 순서 · 탭 순서 · 「템플릿」→「업무 키트」 | proposal 「What Changes」 ↔ knowledge-types 「새 지식을 등록하면 파일 구조로 유형을 정한다」 · 「지식 목록의 탭은…」 · 「「템플릿」이라고 부르던 것은…」 | ✅ | — |
| A1-2 | 참조 자리를 두는 쪽(지난 ❌) | folder-refs MODIFIED · design 결정 4 「쓰는 곳은 그대로」(처음부터 스킬은 지금 규칙, 지식에서 온 스킬은 지식처럼) · 「바뀐 뒤」가 같은 말을 함 | ✅ | — |
| A1-3 | 지식에서 온 스킬 ↔ 처음부터 스킬의 쓰기 규칙 | knowledge-types 「스킬 항목의 main이 반영 밖의 경로로 바뀔 때…」 ↔ skill-lifecycle 「스킬 주인은 후보 여럿에서…」 MODIFIED(90 · 108행) | ✅ | — |
| A2-1 | 실패 · 빈 상태 · 동시 · 두 번 · 권한 없음 | KT-I-02 · KT-I-03 · KT-I-11 · KT-I-13 · KT-I-14 · KT-I-17 · SA-I-02 · 「업무 키트」 탭 빈 문구 | ✅ | — |
| A2-2 | 지식에서 온 스킬에서 작업본 새로 열기 · 폴더째 올리기 | KT-I-18 은 이미 열린 PC 작업본만, SA-I-02 는 파일 하나 올리기만 확인함. 새 작업실 · PC 작업본 열기와 폴더 놓기 시나리오가 없음(그래서 B4-1 이 시험에 걸리지 않음) | ⚠️ | KT-I-18 이나 SA-I-02 에 「서하린이 새 변형을 작업실 · PC 에서 연다 · 폴더를 놓는다」를 더하세요 |
| A2-3 | 지식에서 온 스킬에서 참조 자리 더하기 | KT-I-18 마지막 AND(「정하윤이 이 항목 안에 … 참조 자리를 더한다」) | ✅ | — |
| A3-1 | 여러 대 · 한 번만 · 이어받기 | design 「여러 사용자 · 여러 서버 환경」(`type_auto` 행 잠금 · PK 경합) | ✅ | — |
| A3-2 | 사람별 상한이 서버 메모리에 있어 서버 수 × 2 까지 늘어남. 회사별 상한 없음 | design 「무게와 상한」(후속 skill-upload-company-cap) | ⚠️ | 위임 판단으로 적혀 있습니다. 후속 change 를 챙기세요 |
| A3-3 | 구성원 사본의 저장 공간 | design 결정 14 · Risks(20개 · 빠지면 지움 · 10분 정리) | ⚠️ | 적혀 있습니다 |
| A3-4 | 새 환경 변수 | `PRO_TYPE_STALE_MS` — design 「배포」에 따르면 `.env.example` · `install/README.md` 에 있음 | ✅ | — |
| A3-5 | 휴대폰 · 밤 화면 · 영어 | F-KT-04 · 05 · 06 · 09 · 10 | ✅ | — |
| A4-1 | MODIFIED 를 빠짐없이 옮겼나 | folder-refs · champion-folders · skill-lifecycle — 바뀐 곳은 「지식에서 온 스킬」 구절뿐(22:48 대조 뒤 바뀐 곳은 그 구절) | ✅ | — |
| A4-2 | 검토자 범위와 반영 권한이 갈라짐 | skill-lifecycle 「작업자가 fork 로 만든 결과물은 … 검토자에게 보인다」 · 「메인 스킬에 개선 후보가 저절로 모인다」(작성자 · 담당자)는 그대로. 반영은 편집자도 함 | ⚠️ | 의도라면 design 에 한 줄 적으세요. 아니면 두 요구도 MODIFIED 로 고치세요 |
| A4-3 | fork 합치기의 계기 | skill-lifecycle 「메인이 바뀌면 fork 에 메인을 합치고…」 ↔ knowledge-types 요구 | ⚠️ | design 결정 8 · tasks 6.2 에 「아카이브할 때 옮김」이 적혀 있습니다 |
| A4-4 | 메신저 정리 후보 | messenger-drop-folder 「후보는 … 스킬 폴더는 후보가 아니다」. `filing.js:223` 후보는 `kind='managed'` 만 보지만, `filing.js:429` 정리하기는 `writesAsKnowledge` 를 받음 | ⚠️ | 지식에서 온 스킬이 후보인지 정해 design 에 적으세요(지금 동작: 후보는 아니지만 정리할 수는 있음) |
| A5-1 | 열린 다른 change | `openspec/changes/*` 중 archive 밖에는 knowledge-types 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 글롭 · 스킬 이름 · 정리 틀 · 사본 · 지정을 다시 씀 | `knowledgeType.js` 가 `kit.js matchGlob · isSkillMd`, `skills.materialize`, `templates.js`, `startSweeper` 틀을 씀 | ✅ | — |
| B1-2 | 화면 판정 함수가 서버와 따로 있음 | `src/knowledgeType.js` — design 결정 2 에 까닭이 있고, KT-U-02 가 같은 사례 파일을 씀 | ⚠️ | 사례 파일을 같이 쓰는 것을 유지하세요 |
| B1-3 | 「지식에서 온 스킬」 판정이 한 곳에 있음 | `service.js:90 fromKnowledge` · `:92 writesAsKnowledge`. `refs.js:410` · `threadFolders.js:156` · `fileRefs.js` · `filing.js` · `materials.js` · `lanes.js:285` 이 이 판정을 씀 | ✅ | — |
| B2-1 | 상태를 한 곳에서 다룸 | 유형 = `kind` + `settings`, 「구성원」 = `settings.skill_audience`(결정 14 하위 호환) | ✅ | — |
| B2-2 | 처음부터 스킬인 항목의 기존 막음은 그대로 | `threadFolders.js:156` · `refs.js:425` · `trash.js:84` · `routes/folders.js:981-1003 canMerge` | ✅ | — |
| B3-1 | design 형식 | classDiagram · sequenceDiagram 넷 · 「배포」(새 서비스 · SQL 없음) · 「여러 사용자 · 여러 서버 환경」 절이 있음 | ✅ | — |
| B3-2 | 사람 말의 뜻을 코드로 읽는가 | 판정은 파일 이름 · 구조로만 함(결정 2). 「구성원」 스킬은 모델이 고름(`memberSkillsNote`) | ✅ | — |
| B3-3 | 낱말로 고르는 기존 `privateSkillFor` 가 남음 | design 결정 14 에 「넓히지 않음, PR #6 이 바꿈」으로 적혀 있음 | ⚠️ | 위임 판단으로 적혀 있습니다 |
| B3-4 | 권한을 서버가 확인 | `POST /folders/:slug/type` 이 행 잠금 뒤 조건을 다시 봄. `assertMainWrite` · `canMerge` 가 한 곳에 있음 | ✅ | — |
| B4-1 | 지식에서 온 스킬의 작업본 열기 | `routes/folders.js:740 openHere` · `:767 openOnDevice` 가 `folder.kind !== 'managed'` 면 400. 그런데 스펙 knowledge-types 「등록한 뒤에도…」(「작업본(서버 작업실 · PC) 열기」를 그대로 함) · design 결정 4 「바뀐 뒤」 · 화면 `FolderDetail.vue:698` 작업실 단추(`writesMain`)는 열 수 있다고 함. 작업본 자리를 서버에서 PC 로 옮기는 일도 막힘 | ❌ | 두 확인을 `S.writesAsKnowledge(folder)` 로 넓히고, A2-2 시나리오로 시험하세요 |
| B4-2 | 지식에서 온 스킬의 폴더째 올리기 | `routes/folders.js:634` 의 `/files/batch` 가 `folder.kind !== 'managed'` 면 400. `service.js:550 uploadMany` 는 `writesAsKnowledge` 로 넓혔지만 경로 쪽 확인이 먼저 막음. champion-folders MODIFIED · design 결정 6 「폴더째 올리기(`service.js uploadMany`) … 넓혔다」 · 화면 놓기 칸(`FolderDetail.vue:898`)과 어긋남 | ❌ | 경로의 확인을 `S.writesAsKnowledge(folder)` 로 바꾸세요(서비스와 같은 판정 한 곳) |
| B4-3 | 나머지 요구 ↔ 설계 | 결정 1–14 · API 표 · 구현 위치가 knowledge-types 요구 11개 · MODIFIED 와 맞음. 내 PC git 확인은 `devices.js:10 SERVED` | ✅ | — |

## 고칠 것
1. **B4-1:** 서버 작업실 열기(`server/routes/folders.js:740` `openHere`)와 PC 작업본 열기(`:767` `openOnDevice`)는 아직 관리형만 받습니다. 그래서 지식에서 온 스킬에서 작업본을 열면 400 이 납니다. knowledge-types 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」(작업본 열기는 지식처럼), design 결정 4 「바뀐 뒤」, 화면의 작업실 단추와 맞추세요(`S.writesAsKnowledge`). 시험 시나리오도 하나 더하세요(A2-2).
2. **B4-2:** 폴더째 올리기 경로(`server/routes/folders.js:634`, `POST /folders/:slug/files/batch`)도 아직 관리형만 받습니다. 그래서 `service.js uploadMany` 를 넓힌 것이 쓰이지 않습니다. champion-folders MODIFIED · design 결정 6 · 화면 놓기 칸과 맞추세요(`S.writesAsKnowledge`).

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 22:51 · 단계 all · 모델 opus · 85초 · docs=5c0a407482461f80 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
