# 작업 — project-start-pick-types

대시보드(PO)에서 온 change 다(갈래 A — 곧바로 구현, 스펙 · 설계는 구현 뒤에). 선행 `knowledge-types`(#271)를 병합한 뒤 그 위에서 만들었다.

## 1. 구현(스펙 `knowledge-types` 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」)

- [x] 1.1 한 목록 · 유형 고르기 · 칩의 말(순수 함수) — 완료 기준: PSP-U-01~04 · 06
- [x] 1.2 「작업할 지식」 화면: 유형 고르기 · 줄마다 유형 아이콘 · 칩의 유형 · 항목 없는 설치 스킬은 고를 때 항목을 만듦 — 완료 기준: F-PSP-01~03
- [x] 1.3 서버: 처음부터 스킬인 항목도 새 프로젝트의 항목으로(쓸 수 있는 사람만), 채팅 붙이기는 그대로 — 완료 기준: PSP-I-02 · 03
- [x] 1.4 스킬 목록에 구성원 역할 · 지식에서 온 표시 — 완료 기준: PSP-I-01 · F-PSP-02 · 03(볼 수 없는 항목이 목록에 없음)
- [x] 1.5 스킬 프로젝트 턴의 SKILL.md 안내 · 지식 막대 「스킬」 표시 — 완료 기준: PSP-I-02 · 05 · F-PSP-01 · 03
- [x] 1.6 아이콘 · 공개 범위 말을 한 곳에서(유형 고르기 · 「스킬」 탭과 같음) — 완료 기준: PSP-U-04 · 05
- [x] 1.7 개선 후보 종류 「프로젝트에서」(스펙 `skill-lifecycle` 「메인 스킬에 개선 후보가 저절로 모인다」) — 완료 기준: PSP-I-04

## 2. 시험 · 회귀

- [x] 2.1 단위 `server/test/projectStartPick.test.js` PSP-U-01~06
- [x] 2.2 통합 `server/test/projectStartPick.integration.test.js` PSP-I-00~05(개발 DB · git · 저장소)
- [x] 2.3 Playwright `e2e/tests/feature/project-start-pick-types.spec.js` F-PSP-01~04(자체 스택 · 태블릿 가로 · 휴대폰 밝은 · 밤 · PC · 영어), 사진 `e2e/results/`
- [x] 2.4 이웃 시험: knowledge-types · skill-audience · template-folders · thread-folders · project-folder · knowledge-naming · i18n · `vite build`
- [x] 2.5 `e2e/README.md` 카탈로그 187절

## 3. 마무리

- [x] 3.1 스펙 델타 · design.md 를 실제에 맞춤 → spec-check
- [ ] 3.2 영상 두 편(데모 · 구현 설명) → record.md 「영상」
- [ ] 3.3 커밋 · `git merge origin/main` · push · PR · review-request
