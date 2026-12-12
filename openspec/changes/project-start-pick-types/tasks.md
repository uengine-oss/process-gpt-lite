# 작업 — project-start-pick-types

대시보드(PO)에서 온 change 다(갈래 A — 곧바로 구현, 스펙 · 설계는 구현 뒤에). 선행 `knowledge-types`(#271)를 병합한 뒤 그 위에서 만들었다.

## 1. 구현(스펙 `knowledge-types` 「새 프로젝트의 「작업할 지식」에서 업무 키트 하나와 지식 · 스킬 여럿을 고른다」)

- [x] 1.1 한 목록 · 유형 고르기 · 칩의 말(순수 함수) — 완료 기준: PSP-U-01~04 · 06
- [x] 1.2 「작업할 지식」 화면: 유형 고르기 · 줄마다 유형 아이콘 · 칩의 유형 · 항목 없는 설치 스킬은 고를 때 항목을 만듦 — 완료 기준: F-PSP-01~03
- [x] 1.3 서버: 처음부터 스킬인 항목도 새 프로젝트의 항목으로(쓸 수 있는 사람만), 채팅 붙이기는 그대로 — 완료 기준: PSP-I-03
- [x] 1.3b 사용자 답 12-13: 고른 스킬 · 업무 키트는 읽는 원본 — 프로젝트 자체 지식 + 참조 자리, 결과물은 프로젝트 지식에만, 고쳐 달라고 할 때만 그 사람의 변형 · 반영 요청 — 완료 기준: PSP-I-02 · 04 · 05 · 06 · F-PSP-01~03 · F-TF-05
- [x] 1.4 스킬 목록에 구성원 역할 · 지식에서 온 표시 — 완료 기준: PSP-I-01 · F-PSP-02 · 03(볼 수 없는 항목이 목록에 없음)
- [x] 1.5 턴의 「이 프로젝트가 읽는 일하는 방법」 · 읽는 원본 띠 — 완료 기준: PSP-I-02 · 05 · F-PSP-01 · 02 · 03
- [x] 1.6 아이콘 · 공개 범위 말을 한 곳에서(유형 고르기 · 「스킬」 탭과 같음) — 완료 기준: PSP-U-04 · 05
- [x] 1.7 개선 후보 종류 「프로젝트에서」 — 프로젝트 방의 고침 요청(짧은 변형) — 완료 기준: PSP-I-04 · 06

## 2. 시험 · 회귀

- [x] 2.1 단위 `server/test/projectStartPick.test.js` PSP-U-01~06
- [x] 2.2 통합 `server/test/projectStartPick.integration.test.js` PSP-I-00~06(개발 DB · git · 저장소)
- [x] 2.3 Playwright `e2e/tests/feature/project-start-pick-types.spec.js` F-PSP-01~04(자체 스택 · 태블릿 가로 · 휴대폰 밝은 · 밤 · PC · 영어), 사진 `e2e/results/`
- [x] 2.4 이웃 시험: knowledge-types · skill-audience · template-folders · thread-folders · project-folder · knowledge-naming · i18n · `vite build`
- [x] 2.5 `e2e/README.md` 카탈로그 187절

## 3. 마무리

- [x] 3.1 스펙 델타 · design.md 를 실제에 맞춤 → spec-check
- [x] 3.2 영상 두 편(데모 · 구현 설명) → record.md 「영상」(1판)
- [x] 3.2b 3판 구현: 업무 키트 하나(바탕) · 지식 · 스킬 여럿(참조 · 짧은 목록) — 완료 기준: PSP-U-07 · PSP-I-02 · 04 · 05 · F-PSP-01~03 · F-TF-05
- [x] 3.2c 3판 영상 다시(고르기 창이 바뀜) — 데모 fMEe6KKkCgA · 설명 6SqHHKGqwFY
- [x] 3.3 커밋 · `git merge origin/main` · push · PR #287 · review-request(1판)
- [ ] 3.4 3판: spec-check · merge origin/main · push · review-request
