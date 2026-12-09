# 작업 — folder-as-skill

바로 구현하는 change다(계획 검토용이 아님). 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목은 표시했다.

## 1. 현재 상태 확인

- [x] 1.1 스킬을 추가하는 경로가 모두 대화뿐임을 확인했다(채팅 `SkillDraftCard` → `saveDraftPrivate`, 내 PC 에이전트 `pcTools.proposeSkill`, 온톨로지 `makeSkill`). 「설정 › 스킬」에는 추가 단추가 없다. 수정 전 코드(origin/main)에서 F-FSK-00으로 확인하고 사진을 남겼다(`fsk-00-before-settings-skills-1280.png`).
- [x] 1.2 기존 기능을 재사용할 부분을 찾았다. 스킬 폴더 생성은 `skills.saveDraftPrivate` · `share`, 파일 검사는 `pcTools.proposeSkill`의 검사, 폴더 올리기 미리 보기는 `FolderDropSheet` · `folderDrop.js`, `SKILL.md`의 front matter 읽기는 `summarizeSkill` · 화면의 `frontMatter.js`, 새 파일 감지는 `indexer.reindex`, 대화 카드는 `addMessage` · `mainThread`다.
- [x] 1.3 겹침: zip-as-folder(#252)와 `server/routes/folders.js` · `src/i18n/ko-en.json` · `CHANGELOG.md` · `install/README.md` · `install/docker-compose.yml` · `server/.env.example`이 겹친다(서로 다른 위치에 추가한 내용). 카탈로그 번호는 §160이다(§154 · 155 · 156 · 158 · 159는 열린 브랜치에서 사용 중).

## 2. 서버(스펙 `folder-skills`)

- [x] 2.1 `server/lib/folders/skillOffer.js`: 찾기(`isSkillMd` · `frontOf` · `skillsOf`), 질문 상태(`settings.skill_offer`: pending · registered · never · quiet · card), `noticeAdded`(카드 · emit), `offerView`, `registerFrom`, `importSkill`, `dismiss`, `expect`, 같은 이름 처리(409 `name_taken` + `canReplace` · 403 · 변형 `replaceWith`)
- [x] 2.2 `server/lib/folders/skillDeps.js`: `linkedSkills`(구조) · `askModel`(빠른 모델, JSON) · `classify`(here · have · missing) · `depsOf`(실패하면 `unknown`)
- [x] 2.3 `indexer.reindex`: 직전 색인에 없던 `SKILL.md` → `noticeAdded`
- [x] 2.4 파일 검사를 `pcTools.checkSkillFiles`로 분리해 함께 사용(`proposeSkill` 동작 유지 — `pcProposals` 13/13)
- [x] 2.5 `skills.listSkills`에 `needs` 추가(아직 없는 것만)
- [x] 2.6 라우트 7개(`/folders/skills/import` PGLB1 · `/folders/skills/deps` · `/folders/:slug/skill-offer` · `…/deps` · `…/register` · `…/dismiss` · `…/expect`), 거절 응답에 code · canReplace · paths를 포함한다

## 3. 화면

- [x] 3.1 `src/skillFind.js`(미리 보기에서 스킬 찾기 — 화면의 `frontMatter.js`로 읽음) · `src/skillZip.js`(ZIP 풀기 — `pako`, 한도 · 경로 · 폭탄 · cp949)
- [x] 3.2 `FolderDropSheet.vue`: 「스킬」 영역(미리 체크 · 스크립트 · 실행 설정 · 같은 이름 · 회사에 공유 · 부르는 스킬), 스킬 모드(설정 › 스킬), 맨 위 스킬은 스킬 폴더 하나만 생성, 올린 뒤 등록(`expect` → `register`)
- [x] 3.3 `SkillOfferPanel.vue`(띠 · 카드 공용) · `SkillOfferCard.vue`(대화 카드 `skill_offer`) · `SkillDeps.vue`(here · have · missing + 경로 세 가지)
- [x] 3.4 `FolderDetail.vue`: 띠, 메뉴 ⋯ › 「스킬로 등록」, 올린 뒤 알림 / `FolderList.vue`: 새 폴더를 놓아 스킬 폴더 하나만 생성되는 경우 처리
- [x] 3.5 `SkillList.vue`: 「＋ 스킬 추가」(폴더 고르기 — 선택 가능한 환경에서만 · ZIP 고르기 · 채팅으로 만들기), 안내, 내 비공개 스킬, 「필요한 스킬 N개 없음」, `?add=1`
- [x] 3.6 `Message.vue` 카드 종류, `foldersApi.js`, 영어 사전(`ko-en.json` 71개)

## 4. 시험

- [x] 4.1 단위 `server/test/folderSkill.test.js` FSK-U-01~06 6/6
- [x] 4.2 통합 `server/test/folderSkill.integration.test.js` FSK-I-01~07 7/7(개발 DB · git · 대역 deepagents)
- [x] 4.3 Playwright `e2e/tests/feature/folder-skill.spec.js` F-FSK-01~09 9/9 · F-FSK-00(수정 전) 1/1
- [x] 4.4 관련 시험: 서버 137/138(FFO-L3은 `cfb` 개발 의존성 누락 — 무관) · folder-drop 10/10 · champion-folders 7/7 · pc-proposals 5/5 · template-folders 7/7 · `npx vite build`
- [x] 4.5 판단 평가 `server/eval/skillDeps`(16가지 × 3, 실제 모델) 44/48
- [x] 4.6 화면 사진을 직접 열어 확인했다(PC 1280 · 휴대폰 390 · 밤 테마)
- [x] 4.7 에이전트 확인: 비공개 → 내 채팅 실행이 내 사본을 읽음(F-FSK-01), 공유 → 다른 사람의 실행이 설치본을 읽음(F-FSK-09). 대역 에이전트임을 record.md에 명시했다

## 5. 문서

- [x] 5.1 스펙 델타 `folder-skills`(새 capability) — `openspec validate folder-as-skill --strict`
- [x] 5.2 design.md(ADR · 구조 · API · 흐름, Mermaid 클래스 · 시퀀스 — `check_mermaid.mjs` 2/2)
- [x] 5.3 카탈로그 §160 · CHANGELOG · `server/.env.example` · `install/README.md` · `install/docker-compose.yml`(`SKILL_DEPS_TIMEOUT_MS`)
- [x] 5.4 한국어 문장 윤문(codex astra)

## 6. 영상

- [x] 6.1 데모(가나정밀 · 윤가람): 「견적서-쓰기」 스킬 폴더를 그냥 끌어다 놓기 → 질문 띠 → 부르는 스킬 안내 → 등록 · 회사에 공유 → 채팅에서 사용, 「설정 › 스킬 › ＋ 스킬 추가」
- [x] 6.2 구현 설명: 문제 → 수정 전 → 구조 · 판단 순서 → 새로 정한 사항 → 실제 화면 → 시험 · 평가 → 맺음

## 7. 후속 후보

- [ ] 7.1 이 기능 전에 올린 폴더를 처음 열 때 한 번 살펴보고 묻기(현재는 폴더 메뉴 ⋯ › 「스킬로 등록」)
- [ ] 7.2 실행 중 빠진 스킬 때문에 막혔을 때 그 자리에서 가져오기
- [ ] 7.3 서버의 ZIP 보기(zip-as-folder #252)가 병합되면 폴더 안의 ZIP 파일에도 「스킬로 등록」
