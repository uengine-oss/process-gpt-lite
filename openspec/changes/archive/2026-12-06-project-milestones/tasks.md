## 1. 서버 · 스킬

- [x] 1.1 스킬 `skills/project-milestones`(SKILL.md · rules.json · prompts fill · update · say 한국어 · 영어)
- [x] 1.2 `server/lib/projectMilestones.js` — 날짜 형식 · 상태 · 목록 형식 · 모델 답 → ops · ops 적용 · 바뀐 것 · 되돌리기(순수), 저장(방 메시지 note 행 · 기록 20행), 채우기 · 턴 뒤 고치기 · 말로 고치기, 패널의 읽기 · 더하기 · 빼기 · 되돌리기
- [x] 1.3 `server/routes/projectMilestones.js` — GET · POST · DELETE · revert, `server/index.js` 에 연결
- [x] 1.4 프로젝트를 만들 때 채우기(`lib/chatProject.js` make — 시작 카드 · 시작 메일)
- [x] 1.5 앞단 계획의 `dates`(`lib/turnPlan.js`), 턴 뒤 고치기와 말로 고치기(`lib/agent.js`), 방 판정 보기 `milestone`(`lib/roomRules.js` · `skills/project-plan/rules.json`)
- [x] 1.6 원칙 쪽 조회를 `projectNote` 행으로 좁힘(`lib/projectNote.js`)

## 2. 화면

- [x] 2.1 날짜 표기 · 상태 · 접기를 위한 순수 함수(`src/milestones.js`)
- [x] 2.2 `ProjectMilestones.vue` — 오른쪽 목록과 산출물 상자, 「+ 더하기」 · ✕ · 되돌리기 · 근거로 가기 · 채우는 중
- [x] 2.3 칩 「마일스톤에 넣었어요 · 되돌리기 · 마일스톤 보기」(Message.vue), 저장소 · 소식(`stores/app.js` · `api.js` EVENT_TYPES), 달력 아이콘
- [x] 2.4 영어 화면 사전(`src/i18n/ko-en.json`)

## 3. 시험

- [x] 3.1 단위 PMS-U-01~09
- [x] 3.2 통합 PMS-I-01~08(실제 DB · 실제 턴 · 대역 모델 · 판정 · deepagents)
- [x] 3.3 Playwright F-PMS-01~10(PC 1280 · 휴대폰 390 · 밤 테마), 카탈로그(e2e/README.md)
- [x] 3.4 관련 회귀(방 판정 보기 목록 · 원칙의 최근 행을 읽는 시험 수정)

## 4. 문서 · 영상

- [x] 4.1 proposal(해석한 의도 · 범위 밖 · 위임 판단), spec delta(project-room), design.md(ADR · 그림 셋)
- [x] 4.2 CHANGELOG
- [x] 4.3 영상 두 편(시연 · 구현 설명), 유튜브 일부 공개, record.md — 데모 https://youtu.be/NkGnDMDrtOM · 구현 설명 https://youtu.be/fRoj9-hB3ak
