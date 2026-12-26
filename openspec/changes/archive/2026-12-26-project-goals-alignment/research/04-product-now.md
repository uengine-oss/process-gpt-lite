# 조사 4 — 지금 제품은 어떻게 되어 있나

## 프로젝트 패널
- 오른쪽 패널 `src/components/ArtifactList.vue`(PC) · 상자 `ArtifactStack.vue`(휴대폰 · 좁은 화면)에 「프로젝트 원칙」 · 「마일스톤」 · 「사람」 · 「산출물」이 있다. 접기는 `src/panelFolds.js`(순수 함수, 브라우저에 저장).
- 프로젝트 원칙: `server/lib/projectNote.js` · `src/components/ProjectNote.vue` · 스킬 `skills/project-plan/`. 목적 · 만들 것 · 쓰는 도구 · 지킬 것 · 정한 것.
- 마일스톤: `server/lib/projectMilestones.js` · `server/routes/projectMilestones.js` · `src/components/ProjectMilestones.vue` · 스킬 `skills/project-milestones/`.

## 저장 방식(둘이 같다)
- SQL 테이블 없이 방의 메시지 행 하나(`role system`, `kind note`, `content.projectNote` / `content.projectMilestones`). 가장 새 행이 지금 것이고 앞의 `keepRows` 개가 바뀐 기록이다. 채팅 목록 · 휴지통 · 대화 옮기기가 이미 건너뛴다.
- 바뀌면 방에 칩(「…에 넣었어요 · 되돌리기 · 보기」)과 사건(`emitToRoom`)이 간다 — 여러 사용자 · 여러 서버가 같은 DB 행을 읽는다.
- 뜻은 모델이 읽고(`chatJson`), 서버는 답의 꼴만 본다. 프롬프트 · 한도는 스킬 폴더(`skillPack` — 회사 사본이 먼저, 없으면 기본판).
- 근거는 `from: {messageId | mail, text}`. 사람이 정한 것은 `pinned` 로 모델이 손대지 않는다.
- 주인은 모두 고치고 함께하는 사람은 읽는다(마일스톤은 자기가 넣은 것만 고친다).
- 턴이 끝난 뒤 `lib/agent.js` 가 원칙 · 마일스톤 고치기를 같은 때 부른다(`PMS.afterTurn`).

## 스킬
- 회사 스킬은 폴더(`pro_folders.kind='skill'`) + `pro_skill_visibility`. 목록은 `server/lib/folders/skills.js listSkills(user)`.
- 바깥에서 받기는 이미 있다: 「GitHub 주소로 폴더 만들기」(`server/lib/folders/gitImport.js`, 스펙 `folder-from-github`) — github.com 만, https 만, 훅 · 서브모듈 · LFS 없음, 크기 · 파일 수 · 시간 한도, 비밀 파일은 빼고 알림. 받은 폴더는 「지식 유형」(`knowledgeType.js`)이 맨 위 SKILL.md 를 보고 스킬로 등록한다.
- 음성 · 영상은 `server/lib/speechFile.js` 가 글로 바꾼다. 방에 올린 받아쓰기는 메시지로 남는다.

## 그래서
- 목표도 **같은 방식**(메시지 행 `content.projectGoals`, 스킬 `skills/project-goals/`, 턴 뒤 갱신, 칩 · 되돌리기)으로 두면 따로 된 저장소가 생기지 않는다.
- 마일스톤과는 항목 id 로 잇는다(목표 → 마일스톤 id, 마일스톤마다 줄의 목표 단계).
- 바깥 스킬 가져오기는 새로 만들지 않고 「GitHub 주소로 폴더 만들기」 + 스킬 유형을 쓴다.
