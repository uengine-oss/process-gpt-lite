# 작업 — mining-admin-project-cases

승인 요청 A-1207-08(PO 「승인」 = B)을 바로 구현하는 change다. 스펙 델타와 design.md는 구현한 실제 내용에 맞춰 썼다. 끝낸 항목은 체크한다.

2 · 3 · 4절의 첫 판 · 둘째 판 코드와 시험(따로 된 「마이닝」 화면 · 프로젝트 흐름 읽기 · 그 단위 · 통합 시험)은 7절(지도에 흡수)에서 지웠다 — 그 항목은 기록으로 남긴다. 지금의 시험은 7.5 · 8.3이다.

## 1. 조사

- [x] 1.1 관리자 「마이닝」 화면(`views/MiningView.vue` · `routes/mining.js` · `lib/mining/service.js`)이 메일 건만 다루는 곳 확인 — `scanPatterns`의 `isProjectCase` 거르기(12-04)
- [x] 1.2 「새로 발견」의 데이터 길 확인 — 기록(`projectMining.js` · `ontology/handoverSource.js`) → 지도 셈(`build.js` `loadEvents` · `rebuild`) → 그래프의 `Process` · `fresh.js`. 프로세스에 건 id가 없음 → 「바로잡기」의 건 고르기 규칙(`refine.js` `caseSequences`)을 쓰기로
- [x] 1.3 design.md 「기존 기능 · 이번에 더한 것」 표

## 2. 서버(첫 판 — 2.2 · 2.3은 7.3에서 지움)

- [x] 2.1 `build.js` `loadEvents({ ask: false })` — 이미 맞춘 이름만, 모델에 묻지 않음(기본값 그대로)
- [x] 2.2 `lib/mining/projectFlows.js` — `projectCases` · `placeOf` · `mainVariant` · `stepCards` · `flowsOf`(순수) + `projectFlows` · `projectFlow`
- [x] 2.3 `routes/mining.js` — `GET /mining/project-flows` · `GET /mining/project-flows/:key`(관리자만, 없으면 404)

## 3. 화면(첫 판 · 둘째 판 — 3.1 · 3.2 · 3.4 · 3.5는 7.4에서 지움)

- [x] 3.1 `src/components/mining/sources.js` — 원천 필터(기본 둘 다 · 사람마다 기기에 · 마지막 하나는 켜 둠) · 한 목록 · 숫자
- [x] 3.2 `MiningView.vue` — 필터 줄 · 원천 표시 · 「새로 발견」 · 켠 원천만 센 숫자 · 확인 필요는 메일이 켜져 있을 때만 · 프로젝트 흐름 화면(단계 카드 · 건 · 「프로세스 탭에서 보기」)
- [x] 3.3 길 `/mining/project/:key`(`main.js`), 영어 사전(`ko-en.json`)
- [x] 3.4 (12-09 피드백 「어디서 볼 수 있나」) 들어가는 곳: 「프로세스」 탭 지도 제목 아래 「프로세스 마이닝 ›」 · 프로세스 목록 머리 「프로세스 마이닝 →」, `/mining`에서 위 탭 「프로세스」 켜짐
- [x] 3.5 (12-09 PO 검수 「관리자만 나오는건 아니다」) 보기는 구성원 누구나(목록 · 하나 · 문), 정하는 단추와 경로는 관리자만, 남의 메일 건(`caseFor`) · 프로젝트 건(`caseView` · `ownersOf`)은 지도의 근거와 같은 규칙으로 가림. origin/main 병합(충돌 — e2e/README.md 는 main 판에 §155 를 붙임)

## 4. 시험(첫 판 · 둘째 판 — 4.1 · 4.2의 시험 파일은 7.5에서 지움)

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

## 7. 지도에 흡수(12-09 저녁 PO 둘째 검수 「마이닝은 기존 프로세스 지도 내에 있는 기능에 중복 … 거기에 흡수」 — D-1209-03)

- [x] 7.1 검수 요청 거둠 · PR 초안으로
- [x] 7.2 겹침 조사 — 「마이닝」 화면 대 「프로세스」 탭 12항목 표, 엔진(process-miner 따로 돎 · 지도 셈) 사실 — design.md 결정 9
- [x] 7.3 서버: `lib/ontology/procSources.js` · `GET /ontology/process-sources`(원천별 숫자 — 숫자뿐 · 구성원), 화면만 쓰던 `/mining/*` 경로 · `projectFlows.js` · `caseFor` · `runFor` 지움, `GET /mining/suggestions`는 관리자만(이 change 전과 같음), 새 추천 알림은 지도로 · 「새 사례」 알림은 보내지 않음
- [x] 7.4 화면: `MiningView.vue` · `FlowStep.vue` · `mining/sources.js` 지움, 원천 필터를 지도 머리로(`ontology/sourceFilter.js` · `ProcessMapView.vue`), 「프로세스 마이닝」 문 없앰(`ProcessMapView` · `RoutineList` · `TopBar` 되돌림), 옛 주소 옮김(`main.js`) · 「새 프로세스」 패널이 추천을 재료로 열림(`OntoCreatePanel` `initial`) · 알림 카드
- [x] 7.5 시험: 단위 MAP-U-01~08 · 통합 MAP-I-01~04(`mapSources*.test.js`) · Playwright F-MAP-01~05(지도 안 · 옛 주소 · 문 없음), 흡수 전 코드에서 F-MAP-01 실패 기록, F-MN-01 · 01b 고침(돌리지 않음 — 공용 개발 서버), 그 화면을 몰던 agent 시험 6개 걷어 냄 · 카탈로그 §13c · §155
- [x] 7.6 스펙 델타 · proposal · CHANGELOG
- [ ] 7.6b 결정 기록 D-1209-03 · 튜토리얼 20장(한 · 영) — 계획 승인(plan-approved) 뒤
- [ ] 7.7 데모 · 구현 설명 영상 다시(일부 공개) · 제작 파일 삭제 · record.md(옛판) — 계획 승인 뒤
- [ ] 7.8 PR ready · 검수 요청 — 계획 승인 뒤

## 8. 독립 검증(verify.md 21:00 — 고칠 것 5 · 물을 것 1) 반영

- [x] 8.1 origin/main 합침(CHANGELOG 양쪽 · e2e/README 는 main 판에 §155 · §13c 줄 끼움 · 영어 사전 양쪽)
- [x] 8.2 물을 것 → 사용자 답 「(가)」: 이미 정식 등록된 흐름은 메일 받기만 이어지고, 고치기 · 보류는 지도로 들여온 뒤 — design 결정 4 · 스펙 MODIFIED 「분기의 모든 흐름은 업무 조건을 가진다」
- [x] 8.3 원천 숫자가 「바로잡기」의 단계 읽기 · 건 고르기를 함께 쓰고 문턱은 `rules.refine.minInside` 에서, 회사별로 마지막 셈 동안 잠깐 둠(같은 셈이면 한 번 읽음) — 단위 MAP-U-01~09 · 통합 MAP-I-01~04 · F-MAP-01~05 다시
- [x] 8.4 스펙: MODIFIED 「반복 업무 찾기 주기와 수동 실행」 · 「이미 있는 추천인지 가리기」 · 「새 추천의 이름·설명과 알림」 · 「업무 범주 판단과 저장」 · 「분기의 모든 흐름은 업무 조건을 가진다」 · 「새로 찾은 프로세스는 「새로 발견」으로 보인다」, `project-room` · `process-map-formal` MODIFIED, ADDED 에 실패 · 빈 상태 · 캐시 시나리오와 「칩의 건 수와 다를 수 있다」, REMOVED 까닭의 파일 경로 걷어 냄
- [x] 8.5 design.md: Context 에 「지도는 주기적으로 모으지 않는다」, Goals / Non-Goals, 결정마다 고르지 않은 안, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」(상한 · 캐시), 시퀀스의 실패 · 캐시 길, 후속(엔진 합치기)
- [x] 8.6 `spec-check.sh` 다시
- [x] 8.7 2회차 검증(고칠 것 2 · 물을 것 1) — 사용자 답 「Lite 는 기본이 온톨로지칼 디비가 필수다 … 설정하지 않는 경우는 어쩔 수 없이 Off」: 지도가 없는 설치에서는 주기 찾기 · 추천 알림 끔(`scanOn`), 「프로세스」 탭 목록에 한 줄 안내, 분기 조건 요구의 「정식 등록 · 관리자의 말」 문장 정리 — MAP-U-10 · F-MAP-05
- [ ] 8.8 (후속) 설치 문서에 Ontological 필수 적기 — 이 change 밖
- [x] 8.9 3회차 검증(고칠 것 1 — 빈 지도 · 셈하는 중의 추천 링크): 오케스트레이터 위임 판단 3번 안 — 그래도 「＋ 새 프로세스」를 열고 추천을 골라 둠, 셈은 「셈하는 중…」으로 이어짐 — 시나리오 · F-MAP-05(빈 지도 · 셈하는 중) · design 결정 3(고르지 않은 안 ① · ②)

## 9. 계획 승인(plan-approved 12-10 00:04) 뒤 마무리

- [x] 9.1 origin/main 합침(새로 들어온 것 없음 — 294e3fc4 그대로, edge-step-condition 은 아직 main 에 없음)
- [x] 9.2 남은 ⚠️: RENAMED 「반복 업무 찾기 주기와 수동 실행」 → 「반복 업무를 주기적으로 찾는다」, 없어진 추천을 열면 빈 패널, 링크로 연 흐름은 원천을 꺼도 보임, CHANGELOG 업그레이드 안내(Lite 는 Ontological DB 필수) — F-MAP-02 · 05
- [ ] 9.3 결정 기록 D-1209-03 · 튜토리얼 20장(한 · 영) · 데모 · 설명 영상 · PR ready · 검수 요청
