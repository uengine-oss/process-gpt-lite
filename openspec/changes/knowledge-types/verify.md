# 검증 — knowledge-types (2026-12-10 09:36 · 단계 A+B)

## 요약
proposal · 스펙 델타 4개(knowledge-types ADDED 7, folder-skills MODIFIED 3, template-folders MODIFIED 5, chat-to-project MODIFIED 1) · design · tasks를 읽었습니다. main 스펙 원문과 서버 · 화면 코드(`kit.js`, `skillOffer.js`, `templates.js`, `gitImport.js`, `pcTools.js`, `folderDrop.js`)도 함께 대조했습니다. MODIFIED 델타는 원문을 빠짐없이 옮겼고, 논리 모순이나 원칙 위반은 없습니다. 가장 큰 쟁점은 사업 판단이 필요한 두 가지입니다. ① 나중에 오는 길에서 스킬이 되면 원천 지식을 모든 구성원의 목록에서 숨길지. ② 맨 위 `CLAUDE.md`·`AGENTS.md` 하나만 있어도 업무 키트로 볼지.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 판정 차례 · 신호 · 탭 순서 | proposal 「What Changes」·「위임 판단」 ↔ knowledge-types 「새 지식을 등록하면 파일 구조로 유형…」 KT-U-01, 「지식 목록의 탭은…」 | ✅ | — |
| A1-2 | front matter가 맞지 않을 때의 문구가 요구마다 조금 다름 | R1 「고치기 전에는 스킬로 등록하지 않는다」 ↔ R2 「이름만 쓸 수 없는 경우(`bad_name`)에는 다른 이름을 적으면 등록할 수 있다」 | ⚠️ | R1에 `bad_name` 예외를 한 구절 더한다 |
| A1-3 | 키트 안의 스킬을 묻지 않는 규칙이 세 곳에서 같은 결론 | knowledge-types R2 · 「업무 키트는 구성을…」 · folder-skills MODIFIED 「폴더를 그냥 올려도…」 · 「올리기 전 미리 보기…」 | ✅ | — |
| A2-1 | 취소 · 실패 · 빈 상태 · 동시 처리 · 멈춘 처리 · 권한 없음 · 자리가 찼을 때 | 미리 보기 닫기(R2), 등록 실패 → 지식(KT-I-02), 업무 키트 빈 상태(R5), KT-I-03, 10분 이어받기, KT-I-07(403·400), KT-I-11 | ✅ | — |
| A2-2 | 유형 바꾸기 요구에 숨은 원천 400이 빠짐 | knowledge-types 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」에 400 대상이 「작업 폴더 · 프로젝트 자체 지식 · 연결형」만 있음. 숨은 원천 400은 R3 · template-folders 델타에만 있음 | ⚠️ | 이 요구의 400 목록에 「숨은 원천」을 더하고, 시나리오 KT-I-07에 한 줄 더한다 |
| A3-1 | 권한 · 개인정보 | 「지식 목록에도 두기」 · `typeKept` · 유형 바꾸기는 서버가 403으로 막음. 원천 띠는 스킬을 볼 수 있는 사람에게만 스킬 이름을 줌(R3 「원천 띠와 개인정보」, KT-I-04) | ✅ | — |
| A3-2 | 여러 대에서의 사람별 「올리는 중」 자리 | 자리가 서버 메모리에 있어 한 사람이 「서버 수 × 2」까지 쓸 수 있음. design 「여러 사용자 · 여러 서버 환경」에 한계와 Redis 임대로 바꾸는 시점이 적혀 있음 | ⚠️ | 위임 판단으로 기록되어 있음. skill-size-no-limit와 같은 때 바꾼다 |
| A3-3 | 회사별 상한 없음 | design 「무게와 상한」: 후속 skill-upload-company-cap에서 정한다고 까닭을 적음 | ⚠️ | 후속 change 이름을 tasks에도 남긴다 |
| A3-4 | 다국어 · 휴대폰 · 밤 화면 | F-KT-04 · 05 · 06(390 · 밤 · 영어), tasks 4.8 | ✅ | — |
| A4-1 | MODIFIED 원문을 빠짐없이 옮겼는지 | main `folder-skills` 요구 셋, `template-folders` 요구 다섯(시나리오 F-TF-01 · 02 · 05 · F-CP-02 · F-TM-01~03 · TM-I-01~03)과 대조. 빠진 문장 없이 낱말만 바뀌고 예외가 더해짐 | ✅ | — |
| A4-2 | 다른 스펙의 계약을 MODIFIED 없이 예외로만 덮음 | `folder-from-github`: 「폴더 목록의 그 행에는 「GitHub」 꼬리표」. `champion-folders`: 「채팅으로 폴더 업로드 제안」. knowledge-types R3 「다른 스펙과의 관계」에 예외로 적었지만 두 스펙에는 델타가 없음 | ⚠️ | 두 스펙에 「스킬의 원천은 목록에서 빠진다(스펙 knowledge-types)」를 짧은 MODIFIED로 더하거나, 아카이브할 때 교차 참조를 넣는다 |
| A4-3 | 선행 change가 이 작업 트리에 없음 | skill-size-no-limit · folders-to-knowledge 모두 `openspec/changes/`와 archive에 없음(다른 가지). design 「열린 change와의 겹침」, tasks 0.1 · 0.2에 다시 옮기는 절차가 있음 | ⚠️ | 구현 전에 tasks 0.2를 지킨다 |
| A5-1 | 열린 change와의 겹침 | 열린 change는 `edge-step-condition`뿐이고, 폴더 · 지식 · 스킬 · 템플릿 낱말이 하나도 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 함수를 다시 씀 | 등록은 `server/lib/folders/skillOffer.js:263 registerFrom`, 키트 지정은 `server/lib/folders/templates.js:78 templateSettings`, 글롭은 `server/lib/folders/kit.js:38 matchGlob`, `isSkillMd`(`kit.js:54`), 규칙 전달은 `GET /folders/upload-rules`(`routes/folders.js:119`) | ✅ | — |
| B1-2 | 화면 쪽 글롭 판정이 두 번째 구현이 될 위험 | `src/folderDrop.js:90 globRe`는 앵커와 대소문자 규칙이 다름. design 결정 2는 「넓혀 쓰거나 matchGlob을 옮긴 작은 함수」라 하고, 같은 답 시험 KT-U-02로 맞춤(`skillFind.js`·FSK-U-08과 같은 방식) | ⚠️ | 먼저 `globRe`를 옵션으로 넓히는 길을 택하고, 새 함수를 두면 까닭을 design에 남긴다 |
| B1-3 | 규칙 데이터 파일을 하나 더 둠 | 새 `knowledge-types.json`. `kit-places.json`은 데스크톱 사본과 같아야 하는 계약(CH-U-08) 때문에 건드리지 않는다고 까닭을 적음 | ✅ | — |
| B1-4 | 10분 정리 절차를 새로 만들지 않음 | `server/lib/localAgents/pcTools.js:164 startSweeper`(10분, `PRO_BACKGROUND=0`이면 꺼짐)를 다시 씀 | ✅ | — |
| B2-1 | 스킬과 원천을 잇는 기록이 두 곳에 있음 | 원천 쪽 `settings.skill_source`, 스킬 쪽 「출처 기록」(folder-skills). 목록 조건이 「그 스킬 폴더가 있을 때만」이라 어긋나도 스스로 회복함(design 결정 5) | ⚠️ | 이어받을 때 두 기록을 맞추는 순서를 시험 KT-I-03에 넣는다 |
| B2-2 | 업무 키트와 템플릿 지정을 한 상태로 둠 | design 결정 3: 새 칸 없이 `settings.template` = 업무 키트. 두 개념이 어긋날 여지를 없앰 | ✅ | — |
| B2-3 | 서버의 숨은 원천 400이 작업 목록에 없음 | 지금 `templateSettings`는 managed · work · project만 거절함(`templates.js:80-82`). tasks 3.6은 「`template` 바꾸기 권한은 지금 그대로」 | ⚠️ | tasks 3.6에 「숨은 원천이면 400」을 더한다 |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | 판정은 파일 이름 · 위치 글롭뿐이고, 고르지 않은 안 (가)에 까닭이 있음. 구현 전이라 바뀐 코드는 없음 | ✅ | — |
| B3-2 | design 형식 | ADR 머리말, classDiagram, sequenceDiagram 셋(주 흐름 · GitHub · 실패와 다른 길), 「배포 변화 없음」, 「여러 사용자 · 여러 서버 환경」 절, 결정마다 고르지 않은 안이 모두 있음 | ✅ | — |
| B3-3 | 새 환경 변수 · 비밀값 · 실명 | 새 환경 변수 없음(`PRO_FOLDERS_IMPORT_PARALLEL`은 이미 있음, `gitImport.js:60`). 등장 인물과 회사는 기존 스펙의 가상 인물 | ✅ | — |
| B3-4 | 그림에 「새로」 표시(아직 없는 코드) | config 규칙은 「지금 코드에 있는 것만 그린다」. design 「결과」에서 구현 뒤 tasks 6.1로 맞춘다고 밝힘 | ⚠️ | 구현 뒤 그림을 고친다 |
| B4-1 | 요구가 설계와 일치하는지 | R1→결정 1·2, R2→결정 4, R3→결정 4·5·「여러 사용자」, R4(키트 띠)→결정 6·7, R5(탭)→결정 10, R6→결정 8, R7(제안)→결정 9. API 표에 `typeKept` · `sourceListed` · `suggest` · `types`가 있음 | ✅ | — |
| B4-2 | 설계가 요구에 없는 일을 하는지 | 「GitHub 받기 자리를 적용이 끝날 때까지 붙잡기」는 KT-I-11 시나리오가 뒷받침함 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. **파일이 나중에 오는 길(GitHub 동기화 · 내 PC)에서 스킬이 되면, 원천 지식을 모든 구성원의 목록에서 숨길지** — 목록 조건이 사람이 아니라 지식에 걸리므로, 구성원으로 더해진 다른 사람도 목록에서 그 지식을 잃습니다. 공유 범위와 쓰기 편함 사이의 판단입니다.
   - 안 A(design 기본): 숨기고, 「지식 목록에도 두기」로 되돌린다.
   - 안 B: 숨기지 않고 묻는 단계만 없앤다. 지식과 스킬이 둘 다 보인다.
   - 안 C: 소유자에게만 숨기고 다른 구성원에게는 보인다.
   - 함께 정할 것: 사용자가 겪은 「skill-slide-msaschool」처럼 이미 있는 것도 같은 규칙으로 할지.
2. **업무 키트로 보는 문턱** — 맨 위 `CLAUDE.md` · `AGENTS.md` 하나만 있는 흔한 코드 저장소도 모두 업무 키트가 됩니다. 사용자 원문은 「점 클로드에 에이전트 선언이 쫙 되어 있는」 경우였습니다.
   - 안 A(design 기본): `CLAUDE.md` · `AGENTS.md` 하나만 있어도 업무 키트.
   - 안 B: `.claude/agents` · `skills` · `commands`(와 Codex 스킬 자리)가 있을 때만 업무 키트. 지침 파일만 있으면 지식.

판정: 고칠 것 0 · 물을 것 2

<!-- spec-check · 2026-12-10 09:36 · 단계 all · 모델 opus · 116초 · docs=45872215fc3eb90d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
