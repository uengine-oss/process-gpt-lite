# ADR: 폴더를 그냥 올려도 스킬을 알아보고 묻는다 — 다른 스킬을 부르면 그 스킬도 챙기고, 「설정 › 스킬」에 「＋ 스킬 추가」

- 상태: 제안 · 2026-12-09
- 결정 기록: 오케스트레이터가 맡긴 판단(묻는 시점 · 묻는 대상 · 비공개 기본값 · SKILL.md가 없을 때의 안내)은 아래 결정 1 · 2 · 4 · 6에, 구현하면서 새로 정한 사항은 결정 3 · 5 · 7 · 8 · 9에 적었다.
- 스펙: `folder-skills`(새 capability)
- 설계 노트: 이 문서
- 작업 보드: change `folder-as-skill`

## Context

**2026-12-09 18:25** 사용자(채팅): 「스킬을 등록하는방법? 폴더 추가할때 스킬이라고명시해주면 스킬로 등록? 되면 되는거 아닐지.. 지금 어떻게 추가할 수 있는지.. UI 가 안보여...」
이어서: 「폴더에 그냥 등록하면 분석해서 스킬이 포함된 경우 "스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나... ?? 그리고 스킬내에 다른 스킬을 언급한 스킬인 경우 해당 스킬을 가져오도록 유도해야 하지 않을까?」

수정 전(origin/main 5804c1ee)에는 스킬을 추가하는 모든 경로가 대화를 통해서였다.

- 채팅 「○○ 스킬 만들어줘」 → `SkillDraftCard.vue` → 저장(`/api/skill-drafts/:id/save` → `skills.saveDraftPrivate`).
- 데스크톱 앱의 내 PC 에이전트 → `lib/localAgents/pcTools.js proposeSkill` → 카드 「스킬을 등록할까요?」 → `register` → `saveDraftPrivate` · `share`.
- 온톨로지 「방법」 → `routes/ontology.js makeSkill`(관리자).
- 「설정 › 스킬」(`SkillList.vue`)에는 목록 · 예약 · 삭제 기능만 있었고, 안내도 「채팅에서 "○○ 스킬 만들어줘"로 추가돼요」 한 줄뿐이었다(`fsk-00-before-settings-skills-1280.png`). 목록에는 deepagents에 설치된 회사 스킬만 표시되어 내 비공개 스킬은 보이지 않았다.

스킬은 이미 폴더 형태다(`kind='skill'` 공유 폴더 — `lib/folders/skills.js`: 비공개 → 공유하면 설치, 수정은 변형 → 반영 요청). 그런데 화면의 폴더 올리기 경로로는 스킬을 만들 수 없었다.

## Goals / Non-Goals

**Goals:**
- 일반 폴더로 올려도 `SKILL.md`가 있으면 알아차리고 묻는다(핵심 흐름). 동기화로 새 `SKILL.md`가 들어와도 묻는다.
- 등록하려는 스킬이 다른 스킬을 부르면(모델이 판단) 그 스킬의 위치를 알리고 가져오는 방법을 보여 준다.
- 미리 보기에서 「스킬로 등록」을 미리 선택할 수 있다. 「설정 › 스킬 › ＋ 스킬 추가」(폴더 · ZIP · 채팅).
- 같은 이름의 스킬은 덮어쓰지 않는다. 기존 검사(제외 · 비밀 · 크기)를 그대로 거치고, 실행되는 파일을 알린다.
- 올린 스킬이 실행에서 실제로 쓰인다(비공개 → 내 실행, 공유 → 회사 실행).

**Non-Goals:**
- 이 기능 전에 올려 둔 폴더를 한꺼번에 살펴보고 묻기 — 대신 폴더 메뉴 ⋯ › 「스킬로 등록」으로 언제든 찾을 수 있음(결정 6).
- 실행 중 빠진 스킬 때문에 막혔을 때 그 자리에서 가져오기. Cursor rules · AGENTS.md 변환. 마켓플레이스.
- 서버 측 ZIP 보기(zip-as-folder #252) — 이 기능에서는 올리기 전에 브라우저에서 푼다.

## Decisions

### 1. 묻는 시점 = 색인이 main에서 「처음 보는」 `SKILL.md`를 발견했을 때 (위임 판단)
`indexer.reindex`는 main이 바뀔 때마다 실행된다(폴더 올리기 · 파일 올리기 · 내 PC 폴더 동기화 · GitHub 가져오기 · 동기화 · 이음오피스 저장 · 반영). 이 시점에 이미 「바로 앞 색인의 파일 목록(`pro_folder_files`)」이 있으므로, 그 목록에 없던 경로 중 이름이 `SKILL.md`인 것을 「새 스킬」로 본다. 따라서 입력 경로마다 묻는 시점을 따로 정할 필요가 없다.
- 기존 `SKILL.md`를 수정한 경우에는 묻지 않는다. 이 기능 전에 올려 둔 폴더도 묻지 않는다(그 폴더의 `SKILL.md`는 이미 색인에 있다).
- 일반 폴더(`kind='managed'`)에 대해서만 묻는다. 프로젝트 자체 폴더 · 스킬 폴더 · 연결형 폴더는 묻지 않는다.

### 2. 묻는 대상 = 그 `SKILL.md`를 올린 사람(편집 권한이 있을 때), 아니면 폴더를 만든 사람 (위임 판단)
대화 카드는 한 사람에게만 전달한다. 그 `SKILL.md`를 마지막으로 수정한 커밋의 작성자 이메일로 해당 회사의 사용자를 찾고, 편집 권한이 있으면 그 사람의 채팅(`mainThread`)에 카드를 표시한다. 그렇지 않으면 폴더를 만든 사람의 채팅에 표시한다. 폴더 화면의 띠는 편집 권한이 있는 사람이라면 누구나 볼 수 있다. 보기 권한만 있는 사람은 등록할 수 없다(라우트가 `editor`를 요구한다 — 403).
- 카드는 폴더마다 하나다. 아직 응답을 기다리는 카드가 있으면 새로 만들지 않고 기존 카드를 갱신한다. 응답이 끝나면(묻는 목록이 비면) 「등록함」 · 「나중에」 · 「묻지 않음」으로 바뀐다.
- 알림은 기존 체계를 그대로 쓴다. 새 대화 카드 종류(`skill_offer`, `addMessage`)와 `emit(user, 'folders')`를 사용한다. 새 알림 테이블은 만들지 않았다.

### 3. 등록 = 선택한 하위 폴더의 파일로 새 스킬 폴더 생성 — 원래 폴더는 그대로, 생성 함수는 하나
원래 폴더의 하위 폴더를 「스킬로 바꾸는」 대신, 그 파일을 추출해(`lsTree` + `cat-file`) 새 스킬 폴더를 만든다. 원래 폴더는 일반 폴더로 남는다. 스킬 폴더에는 `settings.from = {slug, name, dir}`로 출처를 남긴다.
- 생성은 기존 함수가 담당한다. 파일 검사는 `pcTools.checkSkillFiles`(내 PC 에이전트의 스킬 제안에서 분리해 함께 사용)가 하고, 생성은 `skills.saveDraftPrivate`(채팅 「스킬 만들어줘」와 같은 경로), 공유는 `skills.share`(deepagents 설치)가 한다. 같은 기능을 중복 구현하지 않았다.
- 실패하면 이름을 예약해 둔 `pro_skill_visibility` 행을 지운다(`pcTools.register`와 같은 정리 방식).

### 4. 기본은 비공개 — 「회사에 공유」를 함께 선택하면 기존 공유 경로로 설치 (위임 판단)
비공개 스킬은 등록한 사람의 실행에서만 읽는 사본(`/workspace/.pro-skills/<사람>/<이름>`)에 둔다. 회사에 공유하면 deepagents 설치를 거쳐 회사의 설치 위치에 둔다. 공유에 실패하면 비공개로 남기고, 이유와 「스킬 폴더에서 다시 공유」를 안내한다. 반영 권한(작성자 + 그 스킬을 쓰는 에이전트의 담당자)은 바꾸지 않았다.

### 5. 다른 스킬을 부르는지는 모델이 판단한다 — 구조를 나타내는 상대 경로만 구조로 해석
`skillDeps.depsOf`는 `SKILL.md` 본문(12 KB까지)과 후보 이름 · 설명(같은 폴더 · 같은 묶음의 스킬, 내가 볼 수 있는 회사 스킬 · 내 스킬, 자기 자신 제외)을 빠른 모델에 전달하고, JSON `{calls:[{name, why}]}`을 받는다(`chatJson`, 온도 0, `reasoning_effort` low, 20초). 사람이 쓴 글을 정규식 · 낱말 목록으로 해석하는 코드는 없다. 다만 `../x/SKILL.md` 상대 경로는 파일 구조를 나타내므로 구조를 기준으로 찾고 모델의 답과 합친다.
- 응답의 이름을 후보와 대조한다(대소문자 · `-` · `_` · 공백 무시). 대조 결과는 세 가지다. 같은 폴더 · 같은 묶음에 있으면 `here`, 회사 스킬 · 내 스킬에 있으면 `have`(`company` · `mine`), 어디에도 없으면 `missing`이다.
- 판단에 실패하면(모델 오류 · 시간 초과 · `calls`가 없는 답) `unknown`(「확인 못 함」)으로 처리한다. 등록은 막지 않고, 구조를 기준으로 찾은 결과는 그대로 보여 준다.
- 빠진 스킬은 등록할 때 스킬 폴더의 `settings.needs`에 남긴다. 목록(`listSkills`)에서는 그중 아직 없는 것만 세어 「필요한 스킬 N개 없음」을 표시한다. 나중에 그 이름의 스킬이 생기면 표시가 자동으로 사라진다.
- `missing`의 세 가지 경로는 기존 흐름으로 이어진다. 「내 PC 에서 가져오기」는 채팅 입력창에 내 PC 에이전트에게 할 말을 넣고(→ `pcTools.proposeSkill` 카드), 「폴더 · ZIP 올리기」는 설정 › 스킬의 「＋ 스킬 추가」 메뉴를 열고, 「채팅으로 만들기」는 「「○○」 스킬 만들어줘 — 하는 일: 」을 넣는다.

### 6. 「스킬로 등록」은 SKILL.md가 있을 때만 — 없으면 「SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들기」 (위임 판단)
스킬 여부는 파일 이름(`SKILL.md`, 대소문자 · 끝의 점 · 공백 무시)과 front matter 형식만으로 판단한다. 서버(`skillOffer.frontOf` → `summarizeSkill`)와 화면(`skillFind.frontOf` → 화면의 front matter 파서 `frontMatter.js`)이 같은 규칙으로 읽고, 단위 시험(FSK-U-02)에서 두 결과를 비교한다.
- front matter가 없거나 닫히지 않으면 `no_front`, description이 없으면 `no_description`이다(에이전트가 언제 써야 할지 알 수 없다). name과 폴더 이름 모두 스킬 이름으로 쓸 수 없으면 `bad_name`(다른 이름을 입력하면 된다), 300개 · 8 MB를 넘으면 `too_big`이다.
- 이 기능 전에 올린 폴더도 폴더 메뉴 ⋯ › 「스킬로 등록」에서 언제든 해당 폴더의 모든 `SKILL.md`를 볼 수 있다(`?all=1`). 「나중에」 · 「묻지 않기」를 선택한 뒤에도 마찬가지다.

### 7. 미리 보기에서 선택한 것은 올린 뒤 묻지 않는다 — 맨 위에 `SKILL.md`가 있는 새 폴더는 스킬 폴더 하나만 생성
- 폴더 목록에 놓은 새 폴더의 맨 위에 `SKILL.md`가 있으면 그 폴더 자체가 스킬이다. 일반 폴더를 함께 만들면 같은 파일이 두 곳에 생기므로, 「스킬로 등록」을 켠 채 누르면 스킬 폴더 하나만 만든다(`/folders/skills/import`).
- 일반 폴더의 파일 칸에 놓았거나 하위 스킬(`.claude/skills/*`)인 경우에는 평소처럼 폴더를 올린다. 체크한 하위 폴더는 올리기 전에 `skill-offer/expect`로 알려 두고(10분 동안 묻지 않음), 올린 뒤 `skill-offer/register`로 바로 등록한다. 체크하지 않은 것은 결정 1에 따라 묻는다.

### 8. 같은 이름의 스킬은 덮어쓰지 않는다 — 반영 권한이 있으면 「새 내용으로 바꾸기」를 변형으로 처리
서버가 판단한다. 이름이 이미 있으면(회사 스킬이든 누구의 비공개 스킬이든 — `skills.visibility`) 409 `name_taken`과 `canReplace`(그 스킬에 반영 권한이 있는지 — `skills.canMerge`)를 반환한다. 바꾸기(`replace`)는 반영 권한이 있는 사람만 할 수 있고, 다른 사람에게는 403을 반환한다.
- 바꾸기는 main에 쓰지 않는다. 새 파일만으로 구성한 트리(임시 인덱스 — 작업 사본은 수정하지 않음)를 커밋 하나로 만들어 그 스킬의 새 변형(`var/u/<사람>/replace-…`, 반영 대기)에 둔다. 사용자는 변형 화면에서 변경 사항을 확인하고, 기존 반영 절차(병합 전 검증 · `afterMerge`로 실행 사본 동기화)를 거친다.
- 화면에서는 내가 볼 수 있는 이름이면 미리 「같은 이름의 스킬이 이미 있어요 — 덮어쓰지 않아요」와 다른 이름 입력란을 보여 주고 체크를 풀어 둔다. 다른 사람의 비공개 스킬처럼 볼 수 없는 이름은 서버의 409 응답으로 알게 된다.

### 9. ZIP은 브라우저에서 푼다 — 풀기 전에 한도 확인, 새 의존성 없이
「＋ 스킬 추가 › ZIP 고르기」는 휴대폰에서도 사용할 수 있어야 하고, 서버에는 선택한 스킬만 보내야 한다. 그래서 브라우저에서 푼다(`src/skillZip.js`). 프런트 의존성에 jszip이 없어, 기존 `pako`(TIFF 보기에 쓰는 inflate)로 ZIP 중앙 디렉터리를 직접 읽었다.
- 풀기 전에 확인한다. 폴더 밖 경로(절대 · 드라이브 · `..` · `.`)는 풀지 않는다(`unsafe`). 항목 하나 50 MB · 전체 50 MB · 항목 2,000개를 넘거나, 압축률이 200배를 넘는 1 MB 이상 항목(ZIP 폭탄)이면 풀지 않는다. 압축을 푼 크기가 목록에 표시된 크기와 다르면 읽지 못한 것으로 본다. 잠긴 항목 · stored/deflate 이외의 압축 · ZIP64는 읽지 않는다. `__MACOSX` · `.DS_Store`는 파일로 보지 않는다. UTF-8 표시가 없는 이름은 UTF-8로 읽어 보고, 읽을 수 없으면 cp949(Windows 한국어 「압축 폴더」)로 읽는다.
- 압축을 푼 결과는 폴더 끌어다 놓기와 같은 형식(`walk()`)이므로 미리 보기의 검사(제외 · 비밀 · 열쇠 모양 · 크기)를 그대로 거친다. 서버도 받은 파일을 다시 검사한다(`checkSkillFiles`).

## 구조

```mermaid
classDiagram
  direction LR
  class indexer_js {
    reindex(folder)
    새 SKILL.md 경로 → noticeAdded
  }
  class skillOffer_js {
    isSkillMd(rel) · frontOf(text) · skillsOf(entries, read)
    noticeAdded(folder, added) → 묻는 목록 · 카드
    offerView(folder, user, role, all)
    registerFrom(folder, user, dir, name, share, replace)
    importSkill(user, files, name, share, replace)
    dismiss(folder, never) · expect(folder, dirs)
    createSkill() · replaceWith() → 변형
  }
  class skillDeps_js {
    linkedSkills(md) 구조
    askModel(md, self, candidates) 모델
    classify(calls, here, have)
    depsOf() → state ok|unknown, calls
  }
  class pcTools_js {
    checkSkillFiles(list) 경로 · 크기 · 비밀 · 열쇠
    proposeSkill() 내 PC 에이전트
  }
  class skills_js {
    saveDraftPrivate(user, dir, name)
    share(folder, user, jwt)
    canMerge · visibility · listSkills(+needs)
  }
  class routes_folders_js {
    POST /folders/skills/import (PGLB1)
    POST /folders/skills/deps
    GET /folders/:slug/skill-offer
    POST …/skill-offer/deps · register · dismiss · expect
  }
  class FolderDropSheet_vue {
    스킬 절 · 미리 체크 · 회사에 공유
    skill 모드(설정 › 스킬)
  }
  class SkillOfferPanel_vue {
    띠 · 카드 공용
    등록 · 나중에 · 묻지 않기
  }
  class SkillDeps_vue {
    here · have · missing + 길 셋
  }
  class SkillList_vue {
    ＋ 스킬 추가(폴더 · ZIP · 채팅)
    내 스킬 · 필요한 스킬 N개 없음
  }
  class skillFind_js {
    skillsIn(plan.up) · filesOf
  }
  class skillZip_js {
    readZip(file) pako · 한도 · 경로
  }
  indexer_js --> skillOffer_js
  routes_folders_js --> skillOffer_js
  routes_folders_js --> skillDeps_js
  skillOffer_js --> pcTools_js
  skillOffer_js --> skills_js
  skillDeps_js ..> skillOffer_js : norm
  FolderDropSheet_vue --> skillFind_js
  FolderDropSheet_vue --> SkillDeps_vue
  SkillOfferPanel_vue --> SkillDeps_vue
  SkillList_vue --> FolderDropSheet_vue
  SkillList_vue --> skillZip_js
```

| 파일 | 변경 사항 |
|---|---|
| `server/lib/folders/skillOffer.js` (새) | 찾기 · 질문 상태(`settings.skill_offer`) · 카드 · 등록(하위 폴더 · 페이지) · 같은 이름 처리(409/403 · 변형) |
| `server/lib/folders/skillDeps.js` (새) | 부르는 스킬 판단(모델 + 상대 경로) · 분류 · 「확인 못 함」 |
| `server/lib/folders/indexer.js` | `reindex`에서 처음 발견한 `SKILL.md` → `noticeAdded` |
| `server/lib/folders/skills.js` | `listSkills`에 `needs` 추가(아직 없는 것만) |
| `server/lib/localAgents/pcTools.js` | 파일 검사를 `checkSkillFiles`로 분리해 함께 사용(동작 유지) |
| `server/routes/folders.js` | 라우트 7개(아래) |
| `src/skillFind.js` · `src/skillZip.js` (새) | 미리 보기에서 스킬 찾기 · ZIP 풀기(순수 함수) |
| `src/components/folders/FolderDropSheet.vue` | 「스킬」 영역 · 스킬 모드 · 맨 위 스킬은 스킬 폴더 하나만 생성 · 올린 뒤 등록 |
| `src/components/folders/SkillOfferPanel.vue` (새) · `SkillOfferCard.vue` (새) · `SkillDeps.vue` (새) | 띠 · 카드 · 부르는 스킬 |
| `src/components/folders/FolderDetail.vue` | 띠, 메뉴 ⋯ › 「스킬로 등록」, 올린 뒤 알림 |
| `src/components/folders/FolderList.vue` | 새 폴더를 놓아 스킬 폴더 하나만 생성된 경우 → 해당 스킬 폴더로 이동 |
| `src/components/SkillList.vue` | 「＋ 스킬 추가」 메뉴 · 안내 · 내 비공개 스킬 · 「필요한 스킬 N개 없음」 |
| `src/components/Message.vue` · `src/foldersApi.js` · `src/i18n/ko-en.json` | 카드 종류 · API · 영어 |

### API

| 경로 | 권한 | 기능 |
|---|---|---|
| `POST /api/folders/skills/import` | 로그인 | 페이지에서 보낸 스킬 하나(PGLB1 본문 — 폴더 올리기와 같은 형식, 300개 · 8 MB 한도 내에서 수신하며 읽음). meta `{name, share, replace, needs}` → `{slug, name, visibility}` · `{replaced, slug, variation}` · 409 `name_taken`(+`canReplace`) · 403 · 400 · 413 · 422 |
| `POST /api/folders/skills/deps` | 로그인 | `{md, name, here}` → `{state, calls:[{name, why, state, where}]}` |
| `GET /api/folders/:slug/skill-offer[?all=1]` | 보기 | 등록 여부를 묻는 스킬(또는 전체) · 같은 이름 · 등록 여부 · `canRegister` |
| `POST /api/folders/:slug/skill-offer/deps` | 편집 | `{dir}` → 해당 스킬이 부르는 스킬 |
| `POST /api/folders/:slug/skill-offer/register` | 편집 | `{dir, name, share, replace, needs}` → 하위 폴더 하나를 스킬로 등록 |
| `POST /api/folders/:slug/skill-offer/dismiss` | 편집 | `{never}` — 「나중에」 · 「이 폴더는 묻지 않기」 |
| `POST /api/folders/:slug/skill-offer/expect` | 편집 | `{dirs}` — 미리 보기에서 선택한 항목(올린 뒤 묻지 않음) |

`/folders/skills/*`는 `/folders/:slug` 라우트보다 앞에 둔다(「skills」는 어떤 폴더의 slug도 아니다). JSON 본문의 전체 한도(2 MB)를 넘는 스킬 파일은 PGLB1 본문으로 받는다.

## 흐름 — 일반 폴더로 올리면 묻고, 둘을 선택해 등록한다

```mermaid
sequenceDiagram
  autonumber
  actor 윤가람
  participant 시트 as FolderDropSheet
  participant BFF as routes/folders.js
  participant IDX as indexer.reindex
  participant SO as skillOffer
  participant DEP as skillDeps
  participant LLM as 빠른 모델
  participant SK as skills.js
  participant DA as deepagents
  윤가람->>시트: 「영업 자료」 끌어다 놓기(.claude/skills 셋)
  시트->>시트: skillsIn(plan.up) — 이름 · front matter
  시트-->>윤가람: 스킬 3개 · 체크 없음 · 「올린 뒤 물어볼게요」
  윤가람->>BFF: 올리기(POST files/batch, PGLB1)
  BFF->>IDX: reindexSoon
  IDX->>SO: noticeAdded(처음 보는 SKILL.md 셋)
  SO->>SO: settings.skill_offer.pending += 셋
  SO-->>윤가람: 채팅 카드 skill_offer · emit folders
  윤가람->>BFF: GET skill-offer
  BFF-->>윤가람: 띠 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」
  윤가람->>BFF: POST skill-offer/deps {dir}
  BFF->>DEP: depsOf(md, 후보)
  DEP->>LLM: SKILL.md + 후보 이름
  LLM-->>DEP: {calls:[단가표-찾기]}
  DEP-->>윤가람: here · have · missing(+길 셋)
  윤가람->>BFF: POST skill-offer/register {dir, share}
  BFF->>SO: registerFrom
  SO->>SO: 파일 꺼내기 · checkSkillFiles
  SO->>SK: saveDraftPrivate(→ 내 사본)
  SO->>SK: share
  SK->>DA: /skills/upload
  SO-->>윤가람: 등록 · 회사에 공유함(원래 폴더 그대로)
  윤가람->>BFF: POST skill-offer/dismiss (남은 하나 「나중에」)
  SO-->>윤가람: 카드 「나중에」
```

## 시험

- 단위 `server/test/folderSkill.test.js` FSK-U-01~06(찾기 · 서버 = 화면 · 판단 결과 처리 · 「확인 못 함」 · 모델 입력 · ZIP).
- 통합 `server/test/folderSkill.integration.test.js` FSK-I-01~07(DB · 실제 git · 대역 deepagents: 비공개 · 공유 · 같은 이름 · 감지 · 등록 · 묻지 않기 · 동기화 · 미리 선택 · 서버 재검사).
- Playwright `e2e/tests/feature/folder-skill.spec.js` F-FSK-00(수정 전)~09(자체 스택 · 대역 모델 · 대역 deepagents).
- 판단 평가 `server/eval/skillDeps/measure.mjs`(실제 모델, 16가지 × 3).

## Risks / Trade-offs

- **도구 이름 = 스킬 이름**: 평가에서 `gmail_send 도구`를 같은 이름의 스킬(`gmail-send`)로 해석한 경우가 3번 중 3번 나왔다(N-02). 이름이 같아 사람에게도 모호하다. 「이미 있음」으로만 표시하고 등록은 막지 않으므로 영향은 작다.
- **묻는 대상은 한 명**: 카드는 올린 사람(또는 만든 사람)에게만 전달한다. 다른 편집자는 폴더 화면의 띠에서 확인한다.
- **10분 동안 묻지 않음**: 미리 보기에서 선택한 하위 폴더는 10분 동안 묻지 않는다. 그사이 등록에 실패해도(예: 같은 이름) 묻지 않으므로 폴더 메뉴의 「스킬로 등록」에서 다시 등록해야 한다. 미리 보기에서는 실패를 그 자리에서 알린다.
- **이 기능 전에 올린 폴더**: 자동으로 묻지 않는다. 폴더 메뉴 ⋯ › 「스킬로 등록」에서 찾는다. 폴더를 열 때 한 번 살펴보는 것은 후속 후보로 남긴다.
- **겹치는 파일**: zip-as-folder(#252)와 `server/routes/folders.js` · `src/i18n/ko-en.json` · `CHANGELOG.md`가 겹친다. 서로 다른 위치에 추가한 내용이므로 양쪽을 모두 남기면 된다(record.md 「겹침」).
