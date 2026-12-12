# 검증 — knowledge-types (2026-12-12 17:52 · 단계 A+B)

## 요약
proposal · design · 스펙 델타 16곳(ADDED 11 · MODIFIED 50)과 tasks를 읽었습니다. 기존 스펙(`folder-skills` · `skill-lifecycle` · `folder-github-sync` · `knowledge-naming` · `local-agents` · `process-map-formal`), 열린 change `edge-step-condition`, 구현 코드(`knowledgeType.js` · `skills.js` · `devices.js` · `sources.js` · `src/knowledgeType.js`)와도 맞춰 봤습니다. 요구와 설계는 대체로 잘 맞고, 사용자 결정 · 위임 판단도 근거가 붙어 있습니다.
가장 중요한 지적은 둘입니다. 첫째, 새 환경 변수 `PRO_TYPE_STALE_MS`가 설명서에 없고, design은 「환경 설정이 없다」고 적었습니다. 둘째, 화면 쪽에 `isSkillMd`가 두 벌 생겼습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 함(세 유형 · 판정 순서 키트>스킬>지식 · 한 항목 모델 · 탭 순서 · 낱말 전부) | proposal 「What Changes」 ↔ knowledge-types 「새 지식을 등록하면 파일 구조로…」 · 「지식 · 스킬 · 업무 키트는 한 항목의 유형이다」 | ✅ | — |
| A1-2 | 「지식으로 두기」 결과가 경로마다 다름. GitHub의 「지식으로 두기」는 다시 제안하지 않음(KT-I-01 다섯째)인데, 놓기 미리 보기에서 「지식」을 고르면 나중에 제안이 다시 나옴(F-KT-08). 내 PC · 채팅 카드의 「지식」은 어느 쪽인지 정하지 않음. 코드는 `settingsFor`가 `via==='github'`일 때만 `type_kept`를 남김 | knowledge-types 「파일이 나중에 들어오는 등록은…」 · 「끌어다 놓아…」, `server/lib/folders/knowledgeType.js:78` | ⚠️ | 「판정과 다른 유형을 사람이 고르면 type_kept」 같은 한 규칙으로 맞추거나, 경로별 차이를 요구에 적는다 |
| A1-3 | 스킬로 바꿀 때 공개 범위가 「구성원」인 것(지식에서 바꿈)과 「비공개」인 것(처음부터 스킬)이 갈림 | knowledge-types 「스킬의 공개 범위 「구성원」」 둘째 줄 | ✅ | — |
| A2-1 | 바꾸기 · 되돌리기의 실패 흐름(권한 · 이름 겹침 · 참조 · 붙음 · 열린 작업본 · 동시 요청 · 휴지통)과 시나리오가 있음 | KT-I-13 · KT-I-14 · KT-I-07 · KT-I-03 | ✅ | — |
| A2-2 | 빈 상태 · 첫 내용 없음 · 자리 없음 · 멈춘 처리 이어받기를 정함 | 「업무 키트」 탭 빈 문구, KT-I-11 · KT-I-03 | ✅ | — |
| A2-3 | 바꾸기 조건은 열린 작업본 자리(`open_seats`)만 봄. 자리를 잃은 PC가 들고 있는 남은 작업본은 바뀐 뒤 돌려줄 길이 없음(`leftAccess`는 관리형만 받음) | design 결정 4 「작업본이 나가 있을 때」, `server/lib/localAgents/devices.js:160` | ⚠️ | 남은 작업본이 있는 항목도 막을지, 바뀐 뒤 「내 변형으로 돌려받기」를 허용할지 요구에 적는다(확인 못 함) |
| A3-1 | 권한을 서버가 확인함. 유형 바꾸기는 소유자, 되돌리기는 작성자, 공개 범위는 작성자, main 쓰기는 `canMerge`, 실행 · fork 접근은 실행할 때마다 DB로 확인 | `skills.js assertMainWrite` · `runAccess`, `routes/folders.js`, `sources.js:59`, `devices.js:97` | ✅ | — |
| A3-2 | 사람별 「올리는 중」 자리가 서버 메모리에 있어 한 사람의 상한이 「서버 수 × 2」까지 늘고, 회사별 상한이 없음. 한계와 후속(Redis 임대 · skill-upload-company-cap)은 적혀 있음 | design 「여러 사용자 · 여러 서버 환경」 무게와 상한, tasks 8.4 | ⚠️ | 위임 판단으로 적혀 있음. 후속 change를 작업 보드에 남겼는지 확인한다 |
| A3-3 | 무거운 일을 앱 서버에서 함. 가져오기 뒤 적용 · 실행용 사본 만들기(`git archive`), 구성원 사본은 채팅 턴 안에서 스킬 20개까지 만듦 | design 결정 14 「실행이 읽는 사본」, `skills.js memberSkillsNote` | ⚠️ | 가져오기를 작업 파드로 옮길 때 함께 옮긴다는 말은 있음. 턴 안 사본 만들기의 시간 · 크기 상한을 적는다 |
| A3-4 | 휴대폰 390 · 밤 화면 · 영어 시나리오가 있음 | F-KT-04 · F-KT-05 · F-KT-06 · F-KT-09 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮김(`folder-github-sync` 받기 · `skill-lifecycle` 두 요구 · `folder-skills` 다섯 요구 — 문단 · 시나리오 대조) | `openspec/specs/folder-github-sync/spec.md:63` · `skill-lifecycle/spec.md:6,50` | ✅ | — |
| A4-2 | `skill-lifecycle` 「메인이 바뀌면 fork 에 메인을 합치고…」의 계기(반영 밖의 main 이동)는 MODIFIED가 아니라 knowledge-types 요구에 두고, 아카이브할 때 옮기기로 함 | design 결정 8, tasks 6.2b | ⚠️ | 위임 판단으로 적혀 있음. 아카이브할 때 빠뜨리지 않는다 |
| A4-3 | `local-agents` 「다른 사람의 비공개 스킬은 받지 않는다」와 「구성원 스킬은 내 PC 실행에 전달하지 않음」이 서로 맞음 | `openspec/specs/local-agents/spec.md:86` ↔ knowledge-types 「스킬의 공개 범위」 실행 설정 줄 | ✅ | — |
| A4-4 | `process-map-formal` · `template-folders` MODIFIED의 요구 제목에 「템플릿 폴더」가 남음(제목은 MODIFIED로 못 바꿈). knowledge-types 스펙에 안쪽 이름(`var/t/…` · `TEMPLATE.md`)이 나옴(config rules specs) | process-map-formal 델타 「레인마다 … 템플릿 폴더를 정한다」 · 「레인의 템플릿 폴더를 단계에…」 | ⚠️ | 아카이브할 때 RENAMED나 Purpose 정리에 제목도 넣는다. 안쪽 이름은 「API 필드 · 경로는 그대로」 정도로 추상화한다 |
| A5-1 | `edge-step-condition`은 새 스펙만 더하고 `process-map-formal`은 MODIFIED하지 않아 스펙은 겹치지 않음. 다만 같은 화면(`ProcessMapView.vue` 단계 패널)의 코드를 둘 다 고침. `folders-to-knowledge`는 병합됨(e2e 결과만 남음) | `openspec/changes/edge-step-condition/design.md:82` | ⚠️ | 나중에 병합하는 쪽이 단계 패널 문구 · 배치를 다시 확인한다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 저장 구조 없이 기존 칸(`kind` · `settings.template` · `pro_skill_visibility`)과 기존 장치(`matchGlob` · `isSkillMd` · `frontOf` · `materialize` · `canMerge` · `startSweeper` 틀 · `takeSlot`)를 다시 씀 | design 결정 1 · 9, `knowledgeType.js:22-28` | ✅ | — |
| B1-2 | 화면에 `isSkillMd`가 두 벌 있음. 똑같은 함수가 이미 `src/skillFind.js:12`에 있는데 `src/knowledgeType.js:36`에 새로 만듦 | `src/skillFind.js:12` · `src/knowledgeType.js:36` | ❌ | `src/knowledgeType.js`가 `skillFind.js`의 것을 가져다 쓴다 |
| B1-3 | 화면의 `matchGlob` · `typeOf`가 서버와 같은 코드를 옮긴 사본임. design은 「`globRe` 확장을 먼저 검토」라고 했지만 검토 결과가 없음. 같은 결과는 KT-U-02 시험이 지킴 | design 결정 2, `src/knowledgeType.js:22,46` ↔ `server/lib/folders/knowledgeType.js:45` | ⚠️ | `globRe`를 왜 못 쓰는지 결과에 한 줄 적는다. 서버 시험이 이미 `src/knowledgeType.js`를 가져오므로 서버도 같은 파일을 쓸 수 있는지 검토한다 |
| B2-1 | 「스킬인가」 판정을 `kind='skill'` 하나로 둬서 두 번째 판정이 없음. 공개 범위는 옛 서버가 넓게 읽지 않도록 `private` + `skill_audience`로 나타냄 | design 결정 1 · 14, `skills.js audienceOf` | ✅ | — |
| B2-2 | main 쓰기 경로를 한 곳에서 확인함(올리기 · 지우기 · 되살리기 · 편집기 저장 · 받기 · 내 PC push). 작업본 토큰(`seatAccess` · `leftAccess`)은 관리형만 받아 design대로임 | `service.js:403,740` · `trash.js:613,773` · `gitImport.js:662` · `devices.js:92-97` | ✅ | — |
| B3-1 | 새 환경 변수 `PRO_TYPE_STALE_MS`(기본 10분)를 코드가 읽는데 `server/.env.example` · `install/.env.example`에 없음. design 「배포」는 「환경 설정이 없다」고 적음 | `server/lib/folders/knowledgeType.js:35` | ❌ | 기본값과 함께 `.env.example` · 설치 문서에 적고, design 배포 절을 고친다(시험 전용이면 그렇게 적는다) |
| B3-2 | 사람 말을 낱말로 읽지 않음. 구성원 스킬은 모델이 이름 · 설명으로 고르고, `/<이름>`은 구조로 앎. 다만 작성자 본인의 실행은 여전히 `privateSkillFor`의 `/스킬|skill/i` + 이름 includes에 기댐(KT-I-12 「정하윤의 실행이 이 스킬을 쓰고」도 이 길) | `skills.js:296` · `skills.js:390`, design 결정 14 | ⚠️ | 위임 판단(PR #6이 바꿈)으로 적혀 있음. PR #6 병합 전에는 지식에서 바꾼 스킬도 낱말 읽기 경로를 탄다는 점을 Risks에 적는다 |
| B3-3 | design 형식은 갖춤(classDiagram · sequenceDiagram 4개 · 「배포 방식은 바뀌지 않는다」 · 여러 사용자 · 여러 서버 절 · 고르지 않은 안). 결정 번호가 14 다음에 13으로 거꾸로 놓임 | design 「Decisions」 · 「그림」 | ⚠️ | 결정 13 · 14의 차례를 바로잡는다 |
| B4-1 | 요구마다 설계 결정이 있음(판정 2 · 3, 바꾸기 4 · 5, main 쓰기 6, 하위 스킬 7, 제안 12, 공개 범위 14, 낱말 10, 탭 13) | design 결정 1~14 ↔ knowledge-types 11 요구 | ✅ | — |
| B4-2 | 설계 API 표는 「대화에서 넣기」를 `canMerge`가 아니면 403이라고 하는데, 스펙은 「스킬 항목은 넣는 대상이 아니다(누구에게나 400)」 | design 「API」 표 마지막에서 셋째 줄 ↔ knowledge-types 「스킬 항목의 main이 반영 밖의 경로로…」 | ⚠️ | design 표를 스펙(400)에 맞춘다 |

## 고칠 것
1. 새 환경 변수 `PRO_TYPE_STALE_MS`(기본 10분)를 `server/.env.example` · `install/.env.example`(설치 문서)에 적고, design 「배포」의 「환경 설정이 없다」를 고친다 — `server/lib/folders/knowledgeType.js:35`.
2. 화면의 `isSkillMd`가 두 벌이다. `src/knowledgeType.js`가 `src/skillFind.js`의 `isSkillMd`를 가져다 쓰게 한다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 17:52 · 단계 all · 모델 opus · 211초 · docs=58dfae1de4d327c8 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
