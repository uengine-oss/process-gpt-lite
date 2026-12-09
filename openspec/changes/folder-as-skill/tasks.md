# 작업 — folder-as-skill

처음에는 바로 구현했고, 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 독립 검증(verify.md, 수정 사항 6 · 질문 사항 2) 뒤 계획 검토 단계로 되돌렸고, 수정 사항과 사용자 결정 3개를 8절에 반영했다. 완료한 항목은 표시했다.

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

- [x] 4.1 단위 `server/test/folderSkill.test.js` FSK-U-01~08 8/8
- [x] 4.2 통합 `server/test/folderSkill.integration.test.js` FSK-I-01~14 13/13(개발 DB · git · 대역 deepagents, FSK-I-04 · 05는 하나의 시험으로 진행)
- [x] 4.3 Playwright `e2e/tests/feature/folder-skill.spec.js` F-FSK-01~13 13/13 · F-FSK-00(수정 전) 1/1
- [x] 4.4 관련 시험: 서버 145/146(FFO-L3은 `cfb` 개발 의존성 누락 — 이번 변경과 무관) · folder-drop 10/10 · champion-folders 7/7 · pc-proposals 5/5 · template-folders 7/7 · `npx vite build`
- [x] 4.5 판단 평가 `server/eval/skillDeps`(16가지 × 3, 실제 모델) 44/48
- [x] 4.6 화면 사진을 직접 열어 확인했다(PC 1280 · 휴대폰 390 · 밤 테마)
- [x] 4.7 에이전트 확인: 비공개 → 내 채팅 실행이 내 사본을 읽음(F-FSK-01), 공유 → 다른 사람의 실행이 설치본을 읽음(F-FSK-09). 대역 에이전트임을 record.md에 명시했다

## 5. 문서

- [x] 5.1 스펙 델타 `folder-skills`(새 capability) — `openspec validate folder-as-skill --strict`
- [x] 5.2 design.md(ADR · 구조 · API · 흐름 · 실패와 대체 경로 · 여러 사용자 · 여러 서버 환경 · 배포 변경 없음 · 결과, Mermaid 클래스 1 · 시퀀스 3 — `check_mermaid.mjs` 4/4)
- [x] 5.3 카탈로그 §160 · CHANGELOG · `server/.env.example` · `install/README.md` · `install/docker-compose.yml`(`SKILL_DEPS_TIMEOUT_MS`)
- [x] 5.4 한국어 문장 윤문(codex astra)

## 6. 영상

- [x] 6.1 데모(가나정밀 · 윤가람): 「견적서-쓰기」 스킬 폴더를 그냥 끌어다 놓기 → 질문 띠 → 부르는 스킬 안내 → 등록 · 회사에 공유 → 채팅에서 사용, 「설정 › 스킬 › ＋ 스킬 추가」
- [x] 6.2 구현 설명: 문제 → 수정 전 → 구조 · 판단 순서 → 새로 정한 사항 → 실제 화면 → 시험 · 평가 → 맺음

## 7. 후속 후보

- [ ] 7.1 이 기능 전에 올린 폴더를 처음 열 때 한 번 살펴보고 묻기(현재는 폴더 메뉴 ⋯ › 「스킬로 등록」)
- [ ] 7.2 실행 중 빠진 스킬 때문에 막혔을 때 그 자리에서 가져오기
- [ ] 7.3 서버의 ZIP 보기(zip-as-folder #252)가 병합되면 폴더 안의 ZIP 파일에도 「스킬로 등록」 제공, 브라우저 ZIP 풀기의 경로 검사 · 폭탄 한도를 서버 측과 같은 값으로 맞추기
- [ ] 7.4 호출하는 스킬 판단의 호출 횟수를 앱 서버별 집계에서 공유 저장소 집계로 전환(앱 서버를 늘릴 때)
- [ ] 7.5 여러 개선 후보를 모아 보는 목록(skill-fork-lifecycle change)

## 8. 독립 검증 반영(verify.md 12-09 20:58)과 사용자 결정

- [x] 8.1 (A1-1 · 사용자 결정 3) 열린 카드는 폴더마다 하나. 다른 사람이 새로 올리면 기존 카드는 「다른 사람에게 넘김」으로 닫고, 새로 올린 사람에게 카드 하나 전달 — FSK-I-10 · F-FSK-11
- [x] 8.2 (B1-2) 스킬 이름 · 이름 대조 · `SKILL.md` 판단을 서버 한 곳으로 통합 — 사본 셋 삭제, FSK-U-08
- [x] 8.3 (B2-1) 질문 상태를 폴더 행 잠금(`for update`) 트랜잭션 안에서 변경, 카드 생성 · 넘기기도 그 안에서 처리 — FSK-I-13(각각 다른 연결의 동시 요청)
- [x] 8.4 (B3-1) 오류 문구 정규식을 삭제하고 상태 · 코드(409 · 유일성 위반)로만 판단
- [x] 8.5 (B3-3) 스펙 델타에서 함수 이름 · 내부 경로 · 설정 필드 · 평가 파일 경로를 동작을 설명하는 표현으로 변경
- [x] 8.6 (B3-4) design.md에 ADR 머리말(D-1209-NN · PR) · 결정별로 선택하지 않은 안 · 여러 사용자 · 여러 서버 환경 · 배포 변경 없음 · 결과 · 실패와 대체 경로 시퀀스 추가
- [x] 8.7 (A4-1 · 사용자 결정 1) 「회사에 공유」는 한 번 더 확인(내 PC 에이전트 카드와 같은 문구), 서버는 확인 표시가 없으면 409 `company_confirm` · `runs_confirm` 반환 — FSK-I-02 · F-FSK-02 · 03 · 10
- [x] 8.8 (B2-2 · 사용자 결정 2) 원래 폴더에서 등록한 위치가 바뀌면 해당 스킬에 개선 후보(변형 + 반영 요청 + 반영 권한자 알림) 생성, 원본마다 열린 후보 하나를 갱신하고 반영 뒤에는 새로 생성 — FSK-I-11 · F-FSK-12
- [x] 8.9 (⚠️ A1-3) 시나리오 ID 중복 정리(FSK-I-07 · FSK-I-08 분리)
- [x] 8.10 (⚠️ A2-2) 공유 실패 → 내 스킬로 유지하고 이유 · 다시 공유하는 방법 안내 — FSK-I-09
- [x] 8.11 (⚠️ A2-3) 질문 중 `SKILL.md` 삭제 → 목록에서 제외하고, 모두 제외되면 카드 「빠짐」 표시 — FSK-I-12. 폴더가 휴지통에 있거나 권한이 없으면 띠 · 카드에 「이 폴더를 열 수 없어요」 표시
- [x] 8.12 (⚠️ A3-1) 호출하는 스킬 판단의 모델 호출 상한(한 사람 1분 20번 · 한 회사 1분 200번, 앱 서버마다) — FSK-U-07
- [x] 8.13 (⚠️ A3-2) 질문 대상은 업로드 요청자를 우선하고, 커밋 작성자 이메일은 해당 사용자가 편집자일 때만 사용
- [x] 8.14 (⚠️ A1-2 · B1-3 · B1-4 · B4-1) proposal의 ZIP 범위 축소, #252 뒤 ZIP 한도 조정은 후속 작업(7.3)으로 분류, kit 발견과의 관계와 10분간 질문 보류 시간을 design · 스펙에 기록

## 9. 계획 승인(12-10) 뒤 마무리

- [x] 9.1 origin/main 합치기(rebase 없이) — CHANGELOG · 시험 카탈로그 · 영어 사전에서 zip-as-folder(#252) 항목과 함께 유지
- [x] 9.2 (B2-2) 결과에 따라 카드를 닫는 작업을 폴더 행 잠금 안으로 옮김 — FSK-I-13(같은 사람의 「나중에」와 새 알림이 동시에 와도 띠와 카드가 일치함)
- [x] 9.3 (B4-2) 보기 권한만 있는 사람에게는 묻는 목록 조회에 「묻는 중 아님」 반환 — FSK-I-07 · F-FSK-04
- [x] 9.4 (A3-2) 띠 · 카드 응답의 「같은 이름」에는 그 사람이 볼 수 있는 이름만 표시하고, 다른 사람의 비공개 이름은 등록할 때 409 응답으로만 알림 — FSK-I-14
- [x] 9.5 (A1-3) proposal의 「폴더를 열 때 한 번 묻기」를 후속 작업 7.1로 확정
- [x] 9.6 (A3-1 · B2-3) 모델 호출 상한의 서버별 집계와 후보 알림이 두 번 갈 가능성을 design Risks · record에 기록
- [x] 9.7 (다시 검증 ⚠️ A1-2 · A1-3 · A2-2 · B3-3 · B4-2) 폴더를 만든 사람도 편집자일 때만 카드를 보내고, 해당하는 사람이 아무도 없으면 띠만 표시 · `SKILL.md` 판단 문구를 design과 맞춤 · 후보를 만들지 못하면 알리지 않음(위임 판단) · 스펙의 파일 이름 · 「origin/main」 문구 · tasks 시험 수
- [x] 9.8 영상 두 편 새로 촬영(두 번 확인 · 넘겨주기 · 자동 개선 후보), 이전 버전 표시 — 데모 DDNwe6OMd-I · 구현 설명 6UwS4V7kgg8
- [x] 9.9 (녹화 중 발견) 1280×720에서 스킬이 여러 개인 띠의 「등록」이 화면 밖으로 밀림 → 띠 높이 제한 · 띠 내부 스크롤 — F-FSK-13
