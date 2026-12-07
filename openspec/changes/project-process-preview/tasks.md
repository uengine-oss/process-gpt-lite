# 작업 — project-process-preview

바로 구현하는 change다(계획 검토 아님). 스펙 델타와 design.md는 구현 후 실제 내용에 맞춰 썼다. 같은 날 피드백을 두 번 받았다. 06:49에는 「거의 추가될게 없어야 맞음」에 따라 범위를 줄였고, 08:20에는 「여기서 만든 기능은 모두 불필요하니 버리고 … 기존 프로세스 탭에서 … 마이닝 할 대상으로」에 따라 만든 것을 모두 폐기하고 기존 마이닝에 연결하는 작업만 했다. 완료한 항목은 체크한다.

## 1. 첫 번째 · 두 번째 버전(08:20 피드백 이전, 모두 폐기)

- [x] 1.1 첫 번째 버전: 프로젝트 카드의 「찾아낸 흐름」(모델로 단계 묶기 · 흐름 저장 · 알림 칩 · 「틀로 저장」)
- [x] 1.2 두 번째 버전(06:49 피드백): 어댑터 `lib/projectFlow.js` · 경로 · `ProjectFlow.vue` 칸 · 보내기 연결만 남김
- [x] 1.3 08:20 피드백: 되돌리는 커밋 `5db371cc`로 이 change의 제품 코드를 main과 같게 되돌림(force-push · rebase 없음), 이전 시험 · 결과 사진도 삭제

## 2. 조사(08:20 이후)

- [x] 2.1 프로젝트 안의 일이 기존 마이닝 입력(`handover_events`)에 들어가는지 확인 — 에이전트 단계(`recordTurn`)는 이미 들어가며, 포크한 사람의 하위 방 턴도 해당 사람의 에이전트 단계로 포함됨. 위임 · 자발적 포크 · 병합 요청 · 병합과 이를 수행한 사람은 빠져 있음
- [x] 2.2 「프로세스」 탭의 계산(`build.js` `loadEvents` → `rebuild` → `writeState`) · 「새로 발견」(`fresh.js`)이 사람 단계를 회사 역할로 읽는지 확인 — 그대로 읽음
- [x] 2.3 design.md 「기존 마이닝 기능 · 이번에 더한 것」 표를 다시 작성(그대로 씀 · 넓힘 · 연결만 · 새로 만듦 · 쓰지 않음)

## 3. 최소 연결

- [x] 3.1 `projectMining.writeEvents` · `rowOf`가 사람 단계를 받도록 확장(`personOf`, 사건마다 `ev.who`)
- [x] 3.2 `forkEvents`(순수) · `askedOf`(맡긴 말과 그 사람) · `recordFork` · `recordForkSoon`(백그라운드 실행, 실패하면 한 번 더 시도)
- [x] 3.3 `projectForks` `create` · `request` · `afterMerge` 끝에 `recordForkSoon(...)` 한 줄씩 추가
- [x] 3.4 원천 구분: 표시 `kind: 'fork'`(포크 id · 한 사람) — 턴의 에이전트 단계 `step`과 구분, 트리거 `fork:<포크 id>:…`. 폴더 맡기기를 연결할 위치는 design.md에 기록

## 4. 시험 · 검토 · 회귀

- [x] 4.1 단위 MN-U-39 · 40(`projectMining.test.js`)
- [x] 4.2 통합 PFM-I-01~05(`projectForkMining.integration.test.js`) — 세 프로젝트에서 맡김 → 포크 → 작업 → 병합 요청 → 병합, `rebuild` → 「제안」 · 「새로 발견」, 단계 · 담당 · 수행자 확인
- [x] 4.3 시험 대역: `fakeGraph.mjs`가 지도 계산에 쓰는 문장을 받도록 확장, `graphBoot.mjs`는 `PRO_FAKE_GRAPH_VALID_READS=1`로 유효 시각 읽기
- [x] 4.4 Playwright F-PFV-01~03(PC 1280 관리자 · 휴대폰 390 밤 테마 참여자)
- [x] 4.5 독립 검토 · 수정 사항(record)
- [x] 4.6 카탈로그 §138 · 관련 화면 시험 · 서버 전체 회귀(기존 실패와 구분)

## 5. 문서 · 결정

- [x] 5.1 proposal 「피드백(12-07 08:20)」 원문 · What Changes, 스펙 델타(요구사항 첫 줄 SHALL, `openspec validate project-process-preview --strict`)
- [x] 5.2 design.md(ADR · Mermaid 클래스 · 시퀀스, `check_mermaid.mjs`) · CHANGELOG
- [x] 5.3 결정 D-1207-23 · 24를 새 방향에 맞춰 다시 작성하고 process-gpt PR #42 갱신

## 6. 영상 · 홈페이지 · PR

- [x] 6.1 이 시나리오를 그대로 녹화한 데모 영상 · 구현 설명 영상(일부 공개 · 알림 끔), 기존 두 편은 유지
- [x] 6.2 홈페이지 튜토리얼 20장 「따라 하기 6」을 새 흐름(프로젝트에서 한 일 → 「프로세스」 탭 「새로 발견」)으로 변경(push하지 않음)
- [x] 6.3 기능 브랜치 push(force 없음) · PR #233 본문 갱신(초안 아님) · `deploy.json` 확인
