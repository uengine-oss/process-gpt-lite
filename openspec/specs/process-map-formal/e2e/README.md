# 시험과 증거 — 정식 프로세스

## 단위 시험 (DB · 그래프 · 모델 없음)

```bash
cd server && ~/.claude/tools/lite/reclock.sh run pf -- node --test --experimental-test-module-mocks --test-timeout=120000 \
  test/ontology-lanes.test.js test/localAgents.test.js test/ontology-taskdef.test.js test/ontology-mapengine.test.js \
  test/ontology-classic.test.js test/ontology-simulate.test.js test/ontology-procbpmn.test.js test/ontology-formalview.test.js
cd desktop && node --test test/templates.test.js
```

2026-11-29 결과: 서버 108/108, 데스크톱 2/2.

- 레인(`lib/ontology/lanes.js`, 트랙 A): 저장할 값(모드 · 이름 · 1순위 제한 · 대기 시간 · 폴더), 이력 테이블의 「가장 늦은 행」, 읽는 순서(일 정의 → 프로세스 → 회사 → 없음), 단계 구조(`stepPlan`), 회사 기본값(`companyLanes`, 프로세스 `*`)
- 에이전트 선택(`localAgents/agents.js pickAgent`), 완료 기준 · 체크리스트 저장 후 다시 읽기와 단계 설정 필터링(`taskdef.js`), 고정 뒤 앞 갈래 처리(`mapengine.js`)
- Classic 옮기기(`classic.js`, 트랙 B, CL-01~09), 시뮬레이션(`simulate.js`, SIM-01~09), BPMN 보기(`procbpmn.js`, BP-01~05)
- 화면의 순수 함수(`src/components/ontology/formal.js`, 트랙 C — `ontology-formalview.test.js` 17개)
- 데스크톱 실행기의 템플릿 폴더 배치(`desktop/src/runner/templates.js`)

## 통합 시험 (로컬 Supabase 실제 DB, 회사 그래프는 메모리 대역 `server/test/fixtures/fakeGraph.mjs`)

```bash
cd server && ~/.claude/tools/lite/reclock.sh run pf -- node --test --experimental-test-module-mocks --test-concurrency=1 --test-timeout=240000 \
  test/ontology-lanes.e2e.mjs test/localAgents-lanes.e2e.mjs test/ontology-classic.e2e.mjs test/ontology-simulate.e2e.mjs
```

- `ontology-lanes.e2e.mjs` LN-I-01~07: 누구나 조회하고 관리자만 변경, 이력에 한 행씩 추가 · 결정 원장 기록, 거절 처리(1순위 deepagents · 모르는 이름 · 관리 폴더 아님), 새 건의 레인 고정 · 진행 중인 건 유지, 건 작업 폴더의 템플릿 참조, 완료 기준을 충족하지 못하면 초안으로 전달, 스냅샷 계약의 레인
- `localAgents-lanes.e2e.mjs` LA-L-01~04: Codex만 설치된 기기 · 기기 없음 · deepagents로 넘기기, prepare의 templates[] · 읽기 토큰 · 프롬프트, 작업 토큰의 읽기 권한
- `ontology-classic.e2e.mjs` CI-01~06: 두 번 적용해도 하나만 생성 · 미리 보기에서는 쓰기 없음, 다른 회사 유지, 관리자만 적용, 「정의가 바뀜」, 지운 프로세스 복원, 회사당 작업 하나 · 멈춘 작업 처리 · 50개씩 처리
- `ontology-simulate.e2e.mjs` SE-01~04: 시뮬레이션에서 행 수 · 그래프 쓰기 수 유지, BPMN 보기에서 `proc_def` · `form_def` 행 수 유지, 레인 · 꺼진 컴퓨터 · 없는 폴더 처리, 없는 프로세스 처리 · 관리자가 아닌 사람의 접근

2026-11-29 결과: 22/22.

## 화면 시험 (Playwright, `e2e/tests/feature/process-formal.spec.js`)

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run pf -- npx playwright test --project=feature tests/feature/process-formal.spec.js
```

시험이 직접 스택을 띄운다(`e2e/lib/localStack.js startStack({ graph: true })`). BFF(:9141, 테넌트 `pf-formal-e2e`, `PRO_BACKGROUND=0`), 로컬 Supabase, Vite(:5541)는 실제 서버다. 로컬에는 Ontological이 없어 회사 그래프만 BFF 안의 대역(`server/test/fixtures/graphBoot.mjs`)이 맡는다. 시험은 제어 포트 :9146으로 그래프의 쓰기 수와 상태를 읽는다. 모델은 대역 :9147이다. 문서 읽기 프롬프트(PDF2BPMN)에는 「출장비 정산」 절차를, 이름 맞추기에는 빈 응답을 반환한다. F-PO-32의 데스크톱은 데스크톱 앱의 실행기(`desktop/src/runner`)를 그대로 쓰고, CLI는 가짜(`desktop/test/fixtures/fake-cli.js`)를 쓴다. `desktop/node_modules`가 필요하다(다른 작업 트리처럼 링크해도 된다).

회사 · 사람은 지어낸 것이다: 한빛정밀(주) — 관리자 김도현, 영업 정하윤, 재무 오세린, 대표 문태경. Classic 정의는 「견적 요청 처리」(`server/test/fixtures/classicQuote.mjs` — 1천만 원 이상이면 재무 검토)와 「납품 검수」, 템플릿 폴더는 「견적 템플릿」 · 「회사 규정」이다. 찍은 화면은 `results/`(1280×860 · 390×844)에 있다.

2026-11-29 결과: 9/9 통과(`results/e2e.txt`).

| 스펙 시나리오 | 시험 |
|---|---|
| 미리 보고 옮긴다 | F-PO-30(미리 보기 · 옮기지 못하는 것 · 「제안」 단계 안내 · 옮긴 흐름) · CI-01 · CL-01~05 |
| 두 번 옮겨도 프로세스는 하나다 | F-PO-30(화면에서 「옮김」 항목 선택 차단 · 서버에 다시 보내도 프로세스 1 · 연결 1 · 원래 정의 유지) · CI-01 |
| 관리자가 아닌 사람이 접근한다 | CI-03 |
| 옮긴 뒤 정의가 바뀌었다 | CI-04 · CL-06 |
| 다른 회사는 그대로다 | CI-02 |
| BPMN 탭을 누른다 | F-PO-24(`view=bpmn` · 레인 · 사람 배지 · 「스냅샷」 없음 · 글자 높이 11px 이상) · BP-01~05 |
| 보기만 해서는 정의가 늘지 않는다 | F-PO-24 · SE-02 |
| 휴대폰에서 연다(BPMN) | F-PO-31 |
| 영업 레인을 AI 초안 먼저로 설정한다 | F-PO-25(레인 시트 저장 → BPMN 배지 · 지도 보기 단계 패널의 「일하는 방법」 · 템플릿 폴더에 반영) · LN-I-02 |
| deepagents를 1순위에 둔다 | LN-I-03 · 단위 「저장할 값」 · formalview 「우선순위」 |
| 회사 기본값을 설정한다 | F-PO-25(`/ontology/processes/*/lanes` GET · PUT · 비우기 · 관리자가 아니면 403) · 단위 「회사 기본(프로세스 *)」 |
| 진행 중인 건은 그대로다 | LN-I-04 |
| Codex만 설치된 컴퓨터에서 실행한다 · 담당자 컴퓨터가 없다 | LA-L-01 · LA-L-02 · 단위 「pickAgent 표」 |
| 데스크톱 단계에 견적 템플릿을 제공한다 | F-PO-32(실제 BFF + 데스크톱 실행기 · 책임 단계의 「진행」 · `.pgl-templates/견적 템플릿/` 읽기 전용 · 지시에 경로 표시 · 「회사 규정」 제외) · LA-L-03 · `desktop/test/templates.test.js` |
| 읽을 수 없게 된다 | LA-L-04 |
| 견적서 작성 단계 패널을 연다 | F-PO-26(위에서 아래로 표시하는 순서 · 접힌 두 칸) |
| 완료 기준을 저장한다 | F-PO-26(「저장했어요」 유지 · 머리말만 변경 · 본문 유지) · 단위 「완료 기준 · 체크리스트 왕복」 |
| 흐름 정보를 펼쳐 둔다 | F-PO-26 · formalview 「접어 둔 칸」 |
| 에이전트가 완료 기준을 충족하지 못한다 | LN-I-06 |
| 사람이 제출한다 | formalview 「제출 화면의 완료 기준」(화면 증거: 트랙 C의 목업 화면 `1280-19/20-todo-done*`, 실제 서버를 사용하는 화면 시험은 아직 없음) |
| 1,200만 원과 500만 원으로 실행한다 | F-PO-27(경로 · Claude Code · 정하윤 · 완료 기준 · 템플릿 폴더 · BPMN 색 표시) · SE-01 · SIM-01 · SIM-02 |
| 담당자 컴퓨터를 꺼 둔다 | F-PO-27(업무 에이전트 · 「Claude Code 건너뜀」 · 「Codex 건너뜀」) · SIM-03 · SE-03 |
| 아무것도 쓰지 않는다 | F-PO-27(6개 테이블의 행 수 · 그래프 쓰기 수 유지) · SE-01 |
| 경고를 보고 자동으로 설정한다 | F-PO-28(경고 묶음 · 확인 전에는 누르기 차단 · 「자동」 · 결정 원장 facts의 까닭 · 경고 수) · SIM-05 · formalview 「채택 전 점검」 |
| 문서를 첨부해 만든다 | F-PO-29(왼쪽의 폭 380px 이상 패널 · 초점 · 문서 → 「문서 절차 · 출장비 정산」 · 미리 보기 · 지도에 넣기) · CL-09 |
| 서버 두 대에서 처리한다 | LN-I-04(레인은 DB에서 읽음 — 서버 메모리에 상태 없음) · 설계상 보장(다른 서버로 시험하지 않음) |
| 두 관리자가 동시에 옮긴다 | CI-06 |

## 화면 캡처

| 파일 | 내용 |
|---|---|
| `1280-24-bpmn-tab.png` | BPMN 탭 — 레인 · 사람 배지 · 읽을 수 있는 단계 이름 · 「끌거나 스크롤해서 나머지를 봐요」 |
| `1280-25-lane-sheet.png` | 영업 레인 시트 — AI 초안 먼저 · 우선순위 · 템플릿 폴더 선택 |
| `1280-25-map-step-panel.png` | 지도 보기 단계 패널의 「일하는 방법」에 반영된 같은 레인 설정 |
| `1280-26-step-panel.png` | 완료 기준 저장 · 접힌 원문 · 펼친 흐름 정보 |
| `1280-27-simulation.png` · `1280-27-simulation-offline.png` | 시뮬레이션(1,200만 원) · 정하윤 컴퓨터 꺼짐 → 업무 에이전트 |
| `1280-28-adopt-check.png` · `1280-28-adopted.png` | 채택 전 점검(경고 확인) · 「자동」으로 바뀐 뒤 |
| `1280-29-create-panel.png` · `1280-29-create-preview.png` | 새 프로세스 패널의 문서 재료 · 미리 보기 |
| `1280-30-classic-preview.png` · `1280-30-classic-applied.png` | Classic 「납품 검수」 미리 보기 · 옮긴 뒤 |
| `390-31-bpmn-lanes.png` · `390-31-lane-sheet.png` · `390-31-step-panel.png` | 휴대폰 — 레인 목록 · 레인 시트 · 단계 패널 |

## 시연용 초기 데이터 (녹화 도구용, 로컬 개발 DB에서만)

```bash
cd server && node scripts/formal-demo.mjs            # 테넌트 pf-demo: 한빛정밀(주) 네 사람 · Classic 「견적 요청 처리」 · 「납품 검수」 · 템플릿 폴더 2개 · 끌어다 놓을 「출장비 정산 규정.md」
cd server && node scripts/formal-demo.mjs --reset    # 시연 기록(레인 · 연결 · 작업 · 원장 · 건 · 할 일 · 폴더)을 지우고 초기 상태로 복원
# BFF(그래프 대역) + 화면
cd server && PRO_TENANT_ID=pf-demo PRO_TENANT_HOSTS= PRO_PORT=9141 PRO_BACKGROUND=0 PRO_ONTOLOGY_WORKER=0 \
  PRO_ONTOLOGY_BOLT_URL=bolt://stand-in.invalid:7687 PRO_FAKE_GRAPH_PORT=9146 node --experimental-test-module-mocks test/fixtures/graphBoot.mjs
PRO_API_TARGET=http://127.0.0.1:9141 npx vite --port 5541 --strictPort   # → http://127.0.0.1:5541/process-map, pro-demo-pf-kim@uengine.org · 000000
```

씨앗은 DB 주소가 이 기기(127.0.0.1 · localhost)가 아니면 멈춘다. 같은 명령을 다시 돌려도 사람 · 정의 · 폴더는 그대로다. 회사 지도는 씨앗이 만들지 않는다. 녹화에서 「Classic 정의」로 옮기는 장면부터 시작하며, 대역 그래프는 메모리에 있어 BFF 를 다시 띄우면 빈다.
