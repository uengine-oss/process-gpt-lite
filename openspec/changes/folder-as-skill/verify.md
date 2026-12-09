# 검증 — folder-as-skill (2026-12-09 20:58 · 단계 A+B)

## 요약
proposal · 스펙 델타(`folder-skills`, 새 capability) · design · tasks · record를 읽었습니다. 관련 기존 스펙(local-agents · champion-folders · project-room)과 이 change에서 바뀐 코드(`skillOffer.js` · `skillDeps.js` · `indexer.js` · `routes/folders.js`)도 확인했습니다.

가장 중요한 지적은 세 가지입니다.
- 질문 상태를 고칠 때 한 프로세스 안에서만 차례를 지킵니다(메모리 잠금). 앱 서버가 여러 대이면 상태가 덮어써지거나 카드가 두 장 생길 수 있습니다.
- design에 「여러 사용자 · 여러 대일 때」 절과 「배포 변화 없음」이 없습니다.
- 오류 문구를 정규식으로 읽어 뜻을 정합니다. 사용자 원칙 위반입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 카드 한 장 규칙과 받는 사람 바꾸기가 부딪침 | 스펙 「폴더를 그냥 올려도…묻는다」 본문: 「응답을 기다리는 카드가 있으면 새로 만들지 않고 기존 카드를 갱신」. 같은 요구의 시나리오 FSK-I-04 · 06: 「다음에는…카드는 그 파일을 올린 사람에게 전달」. 코드 `skillOffer.js` cardFor는 받는 사람이 다르면 새 카드를 만든다. closeCard는 마지막 카드만 닫으므로 처음 카드는 계속 「ask」로 남는다 | ❌ | 한 길로 정한다. 예: 받는 사람이 바뀌면 처음 카드를 「다른 사람에게 넘김」으로 닫는다. 이 규칙을 스펙 · 시나리오에 적는다 |
| A1-2 | proposal과 design의 ZIP 범위가 다름 | proposal What Changes 첫 항목: 「공유 폴더로 올리거나(… · ZIP)」. design Non-Goals: 「서버 측 ZIP 보기(#252)」는 범위 밖, tasks 7.3은 후속 | ⚠️ | proposal의 「ZIP」을 「＋ 스킬 추가 › ZIP 고르기(브라우저에서 풂)」로 좁혀 적는다 |
| A1-3 | 시나리오 ID 중복 | 스펙: 「FSK-I-07 미리 보기에서 선택한 것은 다시 묻지 않는다」와 「FSK-I-07 서버가 다시 검사한다」 | ⚠️ | 둘 중 하나의 번호를 바꾼다 |
| A1-4 | proposal과 스펙의 나머지 흐름 | 비공개가 기본, 같은 이름은 409/403 · 변형, SKILL.md가 없으면 막기, 「＋ 스킬 추가」 세 길이 서로 같다 | ✅ | — |
| A2-1 | 권한 없음 · 빈 상태 · 같은 이름 · 판단 실패 | 보기 권한만 있으면 403(F-FSK-04), SKILL.md 없음은 F-FSK-07, 같은 이름은 F-FSK-05 · FSK-I-03, 「확인 못 함」은 FSK-U-03~05에 시나리오가 있다 | ✅ | — |
| A2-2 | 「회사에 공유」 실패 흐름에 시나리오 없음 | design 결정 4: 「공유에 실패하면 비공개로 남기고…다시 공유 안내」. 스펙에는 이 결과(`shareError`) 시나리오가 없다 | ⚠️ | 「공유 실패 → 내 스킬로 남음 · 안내」 시나리오를 더한다 |
| A2-3 | 묻는 중에 SKILL.md가 지워지거나 폴더가 휴지통으로 간 경우 | `offerView`는 main에 없는 dir를 걸러 낸다. 이때 카드 상태와 pending 정리는 스펙에 없다 | ⚠️ | 이때 띠 · 카드에 무엇이 보이는지 한 줄로 정한다 |
| A3-1 | 부르는 스킬 판단(모델 호출)에 사람별 상한 없음 | `POST /folders/skills/deps`는 로그인만 확인하고, 요청마다 빠른 모델을 부른다(`routes/folders.js`, `skillDeps.askModel`). config.yaml 설계 원칙: 「사람별, 회사별, 전체 상한」 | ⚠️ | 사람별 호출 한도(예: 분당 N회)를 두거나, 두지 않는 까닭을 design에 「위임 판단」으로 적는다 |
| A3-2 | 카드 받는 사람을 커밋 작성자 이메일로 정함 | `skillOffer.putBy`가 `git log --format=%ae`로 같은 회사 사용자를 찾는다. GitHub 가져오기 · 동기화의 작성자 이메일은 올린 사람이 마음대로 적을 수 있다. 등록에는 편집 권한이 필요하므로 피해는 카드가 엉뚱한 사람에게 가는 정도다 | ⚠️ | 업로드 요청자(세션 사용자)를 먼저 쓰거나, 이 한계를 Risks에 적는다 |
| A3-3 | 설정 문서 · 다국어 · 휴대폰 · 임시 파일 정리 | `PRO_SKILL_DEPS_TIMEOUT_MS`가 `server/.env.example:176`, `install/README.md:130`, compose에 기본값 20000과 함께 있다. 영어 사전 71개, F-FSK-06 · 08(390 · 밤 화면), 임시 디렉터리는 `fs.rm`으로 지운다 | ✅ | — |
| A4-1 | 회사 스킬로 등록할 때의 안전장치가 local-agents와 다름 | local-agents 「채팅에서 내 PC의 스킬 · 폴더 등록 제안」: 「회사 스킬을 선택하면 실행 설정 유무와 관계없이 한 번 더 확인해야 등록된다. 서버도 확인 없는 요청은 409」. folder-skills는 「회사에 공유」 체크 한 번으로 설치한다. proposal은 「지금의 스킬 공유 규칙을 그대로 따른다」고 적었다 | ⚠️ | 아래 「사람에게 물을 것 1」 |
| A4-2 | 스킬 한도 · 검사가 기존 스펙과 같은지 | local-agents 같은 요구: 맨 위 `SKILL.md`, 300개 · 8 MB, git 제어 파일은 제외. folder-skills 「올리는 스킬은 기존 검사를 그대로 거치고…」와 같다 | ✅ | — |
| A4-3 | 프로젝트 폴더 · 챔피언 폴더 | project-room의 프로젝트 폴더(`.claude/skills/…`)는 묻지 않는다(코드 `settings.project` 제외, 결정 1). 챔피언 폴더는 일반 폴더라서 「지금 올리기」로 새 SKILL.md가 들어오면 묻는다. champion-folders 0단계 범위와 부딪치지 않는다 | ✅ | — |
| A4-4 | MODIFIED 델타 | 새 capability만 있다(ADDED). 「설정 › 스킬」을 정한 기존 스펙은 없다(Grep 결과 0) | ✅ | — |
| A5-1 | 열린 change와 겹침 | edge-step-condition은 온톨로지 간선 · 실행 엔진만 바꾼다. 같은 스펙 · 화면 · API가 없다. zip-as-folder(#252)는 openspec change가 아닌 PR이며, 겹치는 파일과 병합 순서가 record.md 「겹침」에 적혀 있다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 스킬 생성 · 검사 · 공유 · 변형 · 카드를 다시 씀 | `skills.saveDraftPrivate` · `share` · `canMerge` · `visibility`, `pcTools.checkSkillFiles`(분리해 함께 씀), `summarizeSkill`, `kit.frontRuns`, `S.createVariation`, `store.addMessage` · `mainThread`, `bus.emit` | ✅ | — |
| B1-2 | 똑같은 함수를 하나 더 만듦 | `skillOffer.js:42 skillName`이 `pcTools.js:95 skillName`과 한 글자도 다르지 않다. `skillOffer.js:316 norm`도 `skills.js:100 nameKey`와 같다(두 곳 모두 주석에서 같다고 밝힘). `indexer.js:153`의 SKILL.md 정규식도 `isSkillMd`를 다시 쓴 것이다 | ❌ | pcTools의 `skillName`, skills.js의 `nameKey`를 내보내 그것을 쓴다. indexer는 `isSkillMd`를 쓴다 |
| B1-3 | 브라우저 ZIP 해제기를 새로 만듦 | `src/skillZip.js`(pako로 중앙 디렉터리를 직접 읽음). 서버에는 이미 `jszip`이 있다(`server/package.json`). design 결정 9에 까닭(휴대폰, 고른 스킬만 보냄, 새 의존성 없음)이 적혀 있다 | ⚠️ | #252가 병합되면 경로 검사 · 폭탄 한도를 서버 쪽과 같은 값으로 맞출지 후속으로 적는다 |
| B1-4 | SKILL.md를 이미 찾는 kit 발견과 겹치는지 | `indexer.js:150 discoverKit`(플랫폼 자리의 스킬)과 `skillOffer.mainSkills`(어느 자리든 SKILL.md)를 따로 훑는다. 범위가 달라 같은 구현인지는 확인 못 함 | ⚠️ | design에 kit 발견과의 관계를 한 줄로 적는다 |
| B2-1 | 질문 상태를 메모리 잠금으로 차례 지킴 | `skillOffer.saveState`는 `S.serial`을 쓴다. 이것은 프로세스 메모리의 `Map`이다(`service.js:358`). 그 안에서 `pro_folders.settings.skill_offer`를 통째로 읽고 쓴다. 앱 서버가 둘이면 reindex · register · dismiss가 서로의 결과를 지우고, `st.card` 확인이 겹쳐 카드가 두 장 생길 수 있다. 저장소에는 이미 `pg_advisory` · `for update`를 쓰는 곳이 있다(`folders/trash.js` · `seats.js` 등) | ❌ | 행 잠금(`select … for update`), advisory lock, 또는 jsonb 경로 단위 원자 갱신으로 바꾼다 |
| B2-2 | 원래 폴더와 스킬 폴더에 같은 파일이 두 벌 생김 | 결정 3: 원래 폴더는 그대로, 스킬 폴더는 사본이다. 등록 뒤 원본 SKILL.md를 고쳐도 묻지 않는다(결정 1) | ⚠️ | 아래 「사람에게 물을 것 2」 |
| B3-1 | 오류 문구를 정규식으로 읽어 뜻을 정함 | `skillOffer.js:268` `/already exists\|이미 있어요/.test(e.message)`. 사용자 원칙: 「오류 문구의 뜻을 코드(정규식 …)로 정하지 않는다」. `skills.js:129`가 이미 `status 409`로 던진다 | ❌ | `e.status === 409` · `e.code === '23505'`처럼 구조로만 판단한다 |
| B3-2 | 부르는 스킬 판단은 모델, 상대 경로만 구조로 봄 | `skillDeps.js`: SYSTEM 프롬프트와 JSON 답. `linkedSkills`는 `../x/SKILL.md` 경로만 본다. 낱말 목록은 없다 | ✅ | — |
| B3-3 | 스펙에 구현 이름 · 경로가 들어감 | 스펙 「선택한 하위 폴더만 스킬 폴더가 되고…」: 「`saveDraftPrivate` · `share`」, `/workspace/.pro-skills/<사람>/<이름>`. 「다른 스킬을 부르는 스킬은…」: `server/eval/skillDeps/cases.json`. FSK-I-04 · 06: `settings.skill_offer.pending`. config.yaml rules.specs: 「내부 함수명 … 파일 경로 … 쓰지 않는다」 | ❌ | 관찰 가능한 말(「채팅의 스킬 만들기와 같은 경로」, 「등록한 사람의 실행만 읽는 사본」, 「묻는 목록」)로 바꾼다 |
| B3-4 | design 형식이 덜 갖춰짐 | config.yaml design 규칙과 context의 ADR 형식: 「여러 사용자 · 여러 대일 때」 절, 배포 그림 또는 「배포 변화 없음」, 「결과」, 머리말의 결정 기록 D-MMDD-NN · PR이 있어야 한다. design.md에는 넷 다 없다(Grep 「여러 대 · 배포 변화」 결과 0). sequenceDiagram도 주 흐름만 있고, 실패 · 다른 길(모델 실패 → unknown, 409 → 변형, 403)이 없다. 파일 변경표는 코드 인벤토리 형식에 가깝다 | ❌ | 빠진 절을 더한다(상태 위치 · 동시성 · 상한 · 앱 서버를 늘릴 때). 「배포 변화 없음」을 적는다. 실패 · 다른 길 시퀀스를 하나 더 그린다 |
| B3-5 | 권한을 서버가 확인함 | register · dismiss · expect · deps(폴더)는 `S.access(...,'editor')`로 확인한다. replace는 `canMerge`로 확인하고 아니면 403이다 | ✅ | — |
| B4-1 | 설계에만 있는 10분 동안 묻지 않음 | design 결정 7 · Risks: 미리 보기에서 고른 dir는 10분간 묻지 않으며, 그사이 등록이 실패해도 다시 묻지 않는다. 스펙 FSK-I-07은 「선택하지 않은 것만 묻는다」만 적었다 | ⚠️ | 스펙에 「올리기 직후 일정 시간」과 실패했을 때 폴더 메뉴로 다시 등록하는 길을 적는다 |
| B4-2 | 나머지 요구와 설계 결정 | 요구 9개는 결정 1~9, API 7개, 시험 ID에 모두 대응한다 | ✅ | — |

## 고칠 것
1. (A1-1) 「카드는 폴더마다 한 장 · 기존 카드를 갱신」과 「다음에는 새로 올린 사람에게 전달」이 부딪칩니다. 받는 사람이 바뀔 때 처음 카드를 어떻게 닫을지 정하고, 스펙과 코드를 맞춥니다.
2. (B1-2) `skillName` · `norm` · SKILL.md 정규식이 사본입니다. `pcTools.skillName`, `skills.nameKey`, `isSkillMd` 하나만 씁니다.
3. (B2-1) `settings.skill_offer`를 메모리 잠금(`S.serial`) 안에서 통째로 읽고 씁니다. 여러 앱 서버에서도 맞도록 DB 잠금이나 원자 갱신으로 바꿉니다.
4. (B3-1) `skillOffer.js:268`의 오류 문구 정규식을 지우고, status · code로만 판단합니다.
5. (B3-3) 스펙 델타에서 함수 이름 · 내부 경로 · 설정 필드 · 평가 파일 경로를 행위 말로 바꿉니다.
6. (B3-4) design.md에 「여러 사용자 · 여러 대일 때」, 「배포 변화 없음」, 「결과」, ADR 머리말(D-MMDD-NN · PR), 실패 · 다른 길 sequenceDiagram을 더합니다.

## 사람에게 물을 것
1. **폴더 · ZIP에서 「회사에 공유」할 때 한 번 더 확인할까요?** 내 PC 에이전트 제안 카드는 회사 스킬을 고르면 한 번 더 확인합니다(local-agents, 서버도 409). 이쪽은 체크 한 번으로 회사 모든 사람의 실행에 들어갑니다. 스크립트 · hooks가 든 스킬도 마찬가지입니다.
   - (가) local-agents처럼 한 번 더 확인한다(서버도 확인 표시가 없으면 거절).
   - (나) 사람이 직접 체크했으니 지금대로 둔다. local-agents의 확인은 모델이 고른 경우만 막는 장치로 본다.
   - (다) 스크립트 · 실행 설정이 있을 때만 한 번 더 확인한다.
2. **등록한 뒤 원래 폴더의 SKILL.md가 바뀌면 어떻게 할까요?** 지금은 사본이 둘 생기고, 원본을 고쳐도 아무 일도 없습니다. 이 문제는 record.md 피드백(스킬 라이프사이클 · 개선 후보 자동 수집)과도 이어집니다.
   - (가) 지금대로 둔다(따로 관리).
   - (나) 원본이 바뀌면 그 스킬에 「새 내용으로 바꾸기」 변형 후보를 자동으로 만들고, 반영 권한이 있는 사람에게 알린다.
   - (다) 원본 폴더 화면에 「등록한 스킬과 달라졌어요」만 보인다.

판정: 고칠 것 6 · 물을 것 2

<!-- spec-check · 2026-12-09 20:58 · 단계 all · 모델 opus · 173초 · docs=3b23c6a2fd24a219 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
