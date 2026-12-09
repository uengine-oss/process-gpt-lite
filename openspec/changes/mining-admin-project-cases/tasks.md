# 작업 — mining-admin-project-cases

승인 요청 A-1207-08(PO 「승인」 = B)을 바로 구현하는 change다. 스펙 델타와 design.md는 구현한 실제 내용에 맞춰 썼다. 끝낸 항목은 체크한다.

## 1. 조사

- [x] 1.1 관리자 「마이닝」 화면(`views/MiningView.vue` · `routes/mining.js` · `lib/mining/service.js`)이 메일 건만 다루는 곳 확인 — `scanPatterns`의 `isProjectCase` 거르기(12-04)
- [x] 1.2 「새로 발견」의 데이터 길 확인 — 기록(`projectMining.js` · `ontology/handoverSource.js`) → 지도 셈(`build.js` `loadEvents` · `rebuild`) → 그래프의 `Process` · `fresh.js`. 프로세스에 건 id가 없음 → 「바로잡기」의 건 고르기 규칙(`refine.js` `caseSequences`)을 쓰기로
- [x] 1.3 design.md 「기존 기능 · 이번에 더한 것」 표

## 2. 서버

- [x] 2.1 `build.js` `loadEvents({ ask: false })` — 이미 맞춘 이름만, 모델에 묻지 않음(기본값 그대로)
- [x] 2.2 `lib/mining/projectFlows.js` — `projectCases` · `placeOf` · `mainVariant` · `stepCards` · `flowsOf`(순수) + `projectFlows` · `projectFlow`
- [x] 2.3 `routes/mining.js` — `GET /mining/project-flows` · `GET /mining/project-flows/:key`(관리자만, 없으면 404)

## 3. 화면

- [x] 3.1 `src/components/mining/sources.js` — 원천 필터(기본 둘 다 · 사람마다 기기에 · 마지막 하나는 켜 둠) · 한 목록 · 숫자
- [x] 3.2 `MiningView.vue` — 필터 줄 · 원천 표시 · 「새로 발견」 · 켠 원천만 센 숫자 · 확인 필요는 메일이 켜져 있을 때만 · 프로젝트 흐름 화면(단계 카드 · 건 · 「프로세스 탭에서 보기」)
- [x] 3.3 길 `/mining/project/:key`(`main.js`), 영어 사전(`ko-en.json`)
- [x] 3.4 (12-09 피드백 「어디서 볼 수 있나」) 들어가는 곳: 「프로세스」 탭 지도 제목 아래 「프로세스 마이닝 ›」 · 프로세스 목록 머리 「프로세스 마이닝 →」, `/mining`에서 위 탭 「프로세스」 켜짐
- [x] 3.5 (12-09 PO 검수 「관리자만 나오는건 아니다」) 보기는 구성원 누구나(목록 · 하나 · 문), 정하는 단추와 경로는 관리자만, 남의 메일 건(`caseFor`) · 프로젝트 건(`caseView` · `ownersOf`)은 지도의 근거와 같은 규칙으로 가림. origin/main 병합(충돌 — e2e/README.md 는 main 판에 §155 를 붙임)

## 4. 시험

- [x] 4.1 단위 MAP-U-01~08(`miningProjectFlows.test.js`)
- [x] 4.2 통합 MAP-I-01~05(`miningProjectFlows.integration.test.js` — 실제 DB · 실제 지도 셈 · 실제 경로, 구성원 보기 · 가림 · 관리자만 정하기), F-MN-01 · 01b 를 새 규칙으로
- [x] 4.3 Playwright F-MAP-01~05(PC 1280 · 휴대폰 390 밤 · 구성원 화면 · 「프로세스」 탭에서 들어가기), 사진을 직접 열어 확인
- [x] 4.4 고치기 전 코드(origin/main)에서 F-MAP-01 실패 기록
- [x] 4.5 이웃 회귀(마이닝 · 프로젝트 마이닝 · 영어 사전) · `vite build`
- [x] 4.6 카탈로그 `e2e/README.md` §155

## 5. 문서 · 결정

- [x] 5.1 스펙 델타(`openspec validate mining-admin-project-cases --strict`) · design.md(Mermaid `check_mermaid.mjs`) · CHANGELOG
- [x] 5.2 결정 기록 D-1209-01(process-gpt `docs/decisions/2026-12.md`, D-1207-24를 넓힘)
- [x] 5.3 튜토리얼 20장(마이닝) 원천 필터 설명 — 홈페이지 가지 `publish/mining-admin-project-cases`, `deploy.json`

## 6. 영상 · PR

- [x] 6.1 커밋 · push · 초안 PR
- [x] 6.2 데모 · 구현 설명 영상(일부 공개) · record.md 「## 영상」 · 제작 파일 삭제
- [x] 6.3 PR ready · 검수 요청
