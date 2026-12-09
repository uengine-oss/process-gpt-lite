# 시험과 증거 — 정식 프로세스

## 단위 시험 (DB · 그래프 · 모델 없음)

```bash
cd server && ~/.claude/tools/lite/reclock.sh run pf -- node --test --experimental-test-module-mocks --test-timeout=120000 \
  test/ontology-lanes.test.js test/localAgents.test.js test/ontology-taskdef.test.js test/ontology-mapengine.test.js \
  test/ontology-classic.test.js test/ontology-simulate.test.js test/ontology-procbpmn.test.js test/ontology-formalview.test.js \
  test/ontology-flowbpmn.test.js test/ontology-flowtime.test.js
cd desktop && node --test test/templates.test.js
```

시험 수(파일에서 집계): 서버 129개, 데스크톱 3개. 2026-11-29 검토 반영 전 결과는 서버 108/108, 데스크톱 2/2였다. 2회차 검토 반영 뒤 서버 시험은 모두 통과했다(아래 「2회차 검토 반영 결과」).

- 레인(`lib/ontology/lanes.js`, 트랙 A): 저장할 값(모드 · 이름 · 1순위 제한 · 대기 시간 · 폴더), 이력 테이블의 「가장 늦은 행」, 읽는 순서(일 정의 → 프로세스 → 회사 → 없음), 단계 구조(`stepPlan`), 회사 기본값(`companyLanes`, 프로세스 `*`)을 확인한다. 검토 반영: 모드 없는 레인은 mode를 비워 두고, 채택한 프로세스의 사람 단계는 초안을 먼저 받는다(`laneFor` · `effectiveModeOf` · `laneModes`). 레인 입력에서는 「기다리기」의 분 단위 값, 「사람」에서 에이전트 · 기다리기 제거, 점과 공백뿐인 폴더 이름, 영어 문구를 확인한다. 2회차: 「단계가 스스로 고른 「사람」」 — set_runner person · 이 일만의 사람은 채택한 프로세스에서도 사람으로 실행된다(`personSaid` · `planFallback`). 새 프로세스 행에서 정한 「사람」 위의 set_runner도 적용한다(`runnerSaid`). `taskDefinition`의 `runnerOwn`도 확인한다
- 에이전트 선택(`localAgents/agents.js pickAgent` — 검토 반영: `fallback` · `waitOn`), 템플릿 폴더의 디렉터리 이름(`templateDir` · `badTemplateLabel`), 다시 대기열에 들어간 실행의 템플릿 폴더 목록(DB 시험)을 확인한다. 2회차: SQL 069 전의 DB(`q()` 대역이 `sent_templates`를 언급한 문장에 42703 반환 — 그 열 없이 다시 보내 대기열 · 데스크톱으로 가고 알림은 한 번만 남기며, 다른 오류는 그대로)를 확인한다. 완료 기준 · 체크리스트를 저장한 뒤 다시 읽기와 단계 설정 필터링(`taskdef.js` — 검토 반영: `#` · 따옴표 · 콜론 · 맨 앞의 대시가 든 머리말을 저장하고 다시 읽기), 고정 뒤 이전 갈래 처리(`mapengine.js`)도 확인한다
- Classic 옮기기(`classic.js`, 트랙 B, CL-01~12 — CL-10 대기열 항목(요청한 사람 · again) · CL-10b 요청 id(항목 · 결과 · `resultsFor`) · CL-11 재료 참조 · CL-12 영어 모드의 서버 문구), 시뮬레이션(`simulate.js`, SIM-01~12 — SIM-10 실행할 에이전트가 없을 때 · SIM-11 관리자가 아닌 사람의 보기 · SIM-12 영어 모드), BPMN 보기(`procbpmn.js`, BP-01~05 — BP-01은 에이전트 목록이 비어 있으면 업무 에이전트 사용 · effectiveMode)를 확인한다
- 화면의 순수 함수(`src/components/ontology/formal.js`, 트랙 C — `ontology-formalview.test.js` 23개: 검토 반영으로 재료 보내기 · 단계 패널의 「누가」(`stepRunner`) · 「사람」 레인의 에이전트 순서 · Classic 옮기기 결과(`classicOutcome` · `classicNote`)를 확인한다. 2회차에는 이 요청의 결과만 보기 · 밀려난 결과(gone) · 채택 전 점검의 요청 본문(`simBody` · `ADOPT_SIM`) · 단계의 레인(`laneOfTask`)을 확인한다)
- (2026-11-30) BPMN 위의 병목 보기(`src/components/ontology/flowBpmn.js` — `ontology-flowbpmn.test.js` 9개): 지도의 색 · 꼬리표 · 흔한 길(`flowHeat` — 지도에서 쓰던 방식 그대로, 고쳐 보기의 「6 → 1」 · 「→ 에이전트」 포함), 일 → BPMN 요소 id 연결, 흔한 길 → 시퀀스 흐름 연결(`routeFlows` · `pathFlows` — 게이트웨이를 지나 양 끝을 기준으로 찾음, 갈림길에서는 선택한 갈래만, AND 갈림에서는 두 갈래와 합류, 시작 · 끝), 표시할 요소(`flowOnBpmn` — fl-bott · heat · agent · calm, fl-path · fl-cool, 단계 아래에 꼬리표 + 보통 시간 표시, 멀리서는 꼬리표만 표시), 휴대폰의 단계 단추(`stepChip`)를 확인한다. 「사람 · 에이전트마다」(`flowtime.js resourcesOf` — `ontology-flowtime.test.js` 1개): 사람 · 에이전트별로 들어온 수 · 넘긴 수 · 지금 할 일 · 넘긴 것의 보통 시간을 확인하고, 맡은 사람이 없는 행은 제외한다
- 데스크톱 실행기의 템플릿 폴더 배치(`desktop/src/runner/templates.js` — 검토 반영: 점과 공백뿐인 이름은 `template-<폴더 id 앞 8자리>`로 정하고, `.pgl-templates/` 바로 아래 한 폴더에만 복사)를 확인한다

## 통합 시험 (로컬 Supabase 실제 DB, 회사 그래프는 메모리 대역 `server/test/fixtures/fakeGraph.mjs`)

```bash
cd server && ~/.claude/tools/lite/reclock.sh run pf -- node --test --experimental-test-module-mocks --test-concurrency=1 --test-timeout=240000 \
  test/ontology-lanes.e2e.mjs test/localAgents-lanes.e2e.mjs test/ontology-classic.e2e.mjs test/ontology-simulate.e2e.mjs
```

- `ontology-lanes.e2e.mjs` LN-I-01~11: 누구나 조회하고 관리자만 변경하는지, 이력에 한 행씩 추가하고 결정 원장에 기록하는지, 거절 처리(1순위 deepagents · 모르는 이름 · 관리 폴더 아님 · 저장하는 관리자가 읽을 수 없는 폴더 · 점과 공백뿐인 폴더 이름 · 분 없는 「기다리기」), 새 건의 레인 고정과 진행 중인 건 유지, 건 작업 폴더의 템플릿 참조, 완료 기준을 충족하지 못하면 초안으로 넘기는지, 스냅샷 계약의 레인을 확인한다. 검토 반영: LN-I-08 모드 없는 레인(effectiveMode · `effectiveFor`), LN-I-09 레인의 담당자(에이전트만 일하는 역할과 스냅샷 건도 설정의 담당자에게 넘기고, 찾지 못하면 주인에게 까닭과 함께 넘김), LN-I-10 완료 기준 판단에 생성된 파일도 사용한다. 2회차: LN-I-11 다른 관리자가 둔 폴더(저장하는 관리자가 구성원이 아님)가 있는 레인도 저장되고 이름이 남는지 확인한다. 새로 더한 폴더는 여전히 확인하며, 비운 뒤에는 모두 새로 더한 것으로 본다
- `localAgents-lanes.e2e.mjs` LA-L-01~08: Codex만 설치된 기기 · 기기 없음 · deepagents로 넘기기, prepare의 templates[] · 읽기 토큰 · 프롬프트, 작업 토큰의 읽기 권한(검토 반영: 내주었거나 실행 중인 작업만 허용 — 끝남 · 실패 · 취소 · 넘김 · 다시 기다림은 거절)을 확인한다. 검토 반영: LA-L-05 목록의 어느 것도 실행할 수 없고 기다리지 않으면 레인의 담당자가 직접 처리하는지, LA-L-06 기다리는 레인은 데스크톱을 기다린 뒤 담당자에게 전달하는지, LA-L-07 생성된 파일(이름 · 크기 · 작은 글 파일의 앞부분), LA-L-08 점뿐인 폴더 이름의 프롬프트 경로를 확인한다. 2회차: LA-L-05 담당자가 그 단계의 주인이면 메인 대화 카드 없이 인스턴스 대화로 알리고, 주인이 아닌 담당자에게는 카드를 보여 준다
- `ontology-classic.e2e.mjs` CI-01~19: 두 번 적용해도 하나만 생성하고 미리 보기에서는 쓰지 않는지, 다른 회사는 그대로 유지하는지, 관리자만 적용하는지, 「정의가 바뀜」, 지운 프로세스 복원, 회사당 작업 하나, 다음 적용에서 멈춘 작업을 넘겨받아 이어 가는지, 50개씩 처리하는지 확인한다. 검토 반영: CI-07 대기열은 모두 합쳐 1,000개까지 허용한다(넘으면 400, 버리는 것 없음). CI-08 다른 관리자의 작업에 추가된 정의도 요청한 사람의 이름으로 처리하며, 맥박이 멎은 작업은 하나의 서버만 넘겨받아 처리 중이던 정의부터 진행한다. CI-09 바뀐 정의를 다시 고르면 같은 프로세스를 현재 정의대로 바꾼다. CI-10 새 프로세스의 시각은 DB의 시각을 쓴다. CI-11 목록 검색 · 쪽 나누기, CI-12 서버의 재료 다시 읽기(마이닝 추천은 관리자만 · 메일은 내 것만 · 문서는 그 절차 · Classic은 재료 아님 · 5개까지)를 확인한다. CI-13 자동으로 올릴 때 서버도 같은 점검을 수행한다(409). CI-14 빠진 단계 중 말로 만들었고 건이 없으며 다른 프로세스에 없는 일만 지도에서 내린다. 2회차: CI-09 「새 프로세스」 기록은 이전 것을 그대로 두고 다시 옮긴 기록을 더한다(그 뒤 시각). 다시 옮기기 전에 고정한 건(`mapTimeOf` → `procGraph` validAt)과 그때의 BPMN은 이전 흐름을 쓰며, 「다듬기」 목록의 「앞선 정의」를 확인한다. CI-15 맥박이 행을 찾지 못하면 임대를 잃고 맥박을 멈춘다. CI-16 `holdItem`(임자 · 첫 항목)을 확인하며, 다른 서버가 넘겨받은 뒤에는 이전 실행이 다음 정의를 옮기지 않고 결과도 쓰지 않는다. CI-17 맥박은 뛰는데 한 정의를 HOLD_SEC 넘게 처리 중인 작업은 GET에서 넘겨받아 그 정의를 실패(stuck)로 두고 나머지를 이어 간다. 처리 시간이 짧은 작업은 그대로 둔다. CI-18 요청 id(대기열 항목 · 결과)를 확인하며, 앞선 요청에서 같은 정의를 처리하다 실패한 결과는 이 요청의 결과로 보지 않는다. CI-19 단계 패널에서 담당자 컴퓨터의 CLI를 고르면 그 프로세스의 누가도 맞춘다(한 행, 같으면 더하지 않음). 자동 프로세스에서 「사람」으로 고른 단계는 사람으로 실행된다(`effectiveFor` · 시뮬레이션)
- `ontology-simulate.e2e.mjs` SE-01~05: 시뮬레이션에서 행 수 · 그래프 쓰기 수 유지, BPMN 보기에서 `proc_def` · `form_def` 행 수 유지, 레인 · 꺼진 컴퓨터 · 없는 폴더 처리(검토 반영: 관리자에게는 사람별 정보가 보이고, 관리자가 아닌 정하윤에게는 같은 진행 순서에서 해당 정보만 빠짐), 없는 프로세스 처리 · 관리자가 아닌 사람의 접근을 확인한다. 검토 반영: SE-05 단계 설정(`?proc=`)의 응답 · 레인 목록의 effectiveMode

시험 수(파일에서 집계): 44개(LN-I 11 · LA-L 8 · CI 19 · SE 6). 2026-11-29 검토 반영 전 결과는 22/22였다.

## 실제 엔진 확인 (직접 실행하는 점검 — CI에는 없음)

`server/scripts/check-formal-graph.mjs`는 이 스펙에서 새로 쓰거나 바꾼 Cypher를 제품의 라우트를 통해 실제 Ontological 엔진에서 실행한다. 회사 그래프는 제품의 쓰기 경로로만 채운다. DB는 이 컴퓨터의 Supabase를 쓴다(새 회사 하나를 만들고, 끝나면 그 회사의 행과 그래프를 모두 지움). 모델은 부르지 않는다. `--parity`는 같은 순서를 메모리 대역(`test/fixtures/fakeGraph.mjs`)으로 한 번 더 실행해 묶음별 응답을 비교한다.

```bash
cd server && PRO_ONTOLOGY_BOLT_URL=bolt://127.0.0.1:7687 PRO_ONTOLOGY_USER=… PRO_ONTOLOGY_PASSWORD=… PRO_ONTOLOGY_INSTALL=bolt \
  node scripts/check-formal-graph.mjs --parity --rounds 5 --note '<image · database>' --out ../openspec/specs/process-map-formal/e2e/results/real-engine.txt
```

`PRO_ONTOLOGY_BOLT_URL`이 없으면 아무것도 실행하지 않고 종료 코드 2로 끝난다. DB 주소가 이 컴퓨터를 가리키지 않아도 종료 코드 2로 끝난다. 결과에는 비밀 정보(암호 · 주소의 계정)나 실제 사람 이름을 남기지 않는다.

묶음 15개: schema(Task.done · 옛 그래프 올리기) · material · material.suggestion · classic.list+plan · classic.apply · classic.reapply · settings · lanes · bpmn · simulate · adopt · classic.again(바뀐 정의를 다시 옮기기 — 2회차: 「새 프로세스」 기록 2개(이전 것 그대로) · 다시 옮기기 전 시각의 BPMN은 이전 흐름) · remove+re-move · clock-ahead(서버의 시계가 한 시간 앞섬) · map-screen(지도 화면의 시간). 대역(`fakeGraph.mjs`)은 2회차부터 엔진처럼 유효 시각을 갖는다. 쓰기의 validFrom부터 노드 · 관계가 존재한다. SET이 값을 바꾸면 이전 값은 그 시각까지의 값으로 남고, `readGraph({validAt})`가 해당 시각의 그래프를 반환한다.

2026-11-29 결과(`results/real-engine.txt`): 15/15 통과. 엔진은 운영 이미지 `ghcr.io/uengine-oss/ontological-outside:b7587c7`(og-outside-bolt 0.1.0, arm64에서 linux/amd64 에뮬레이션), DB는 `supabase/postgres:15.8.1.060`이다. 설치 SQL은 superuser가 아닌 postgres로 실행했고, TLS는 껐다(운영은 require). 대역과 비교한 14개 묶음은 모두 같았다(schema는 엔진에서만 실행). 그 밖에 확인한 내용:
- ORDER BY 없는 `MATCH (t:Task) RETURN t`의 행 순서는 엔진과 대역이 세 번 가운데 두 번 달랐다. 엔진은 저장 순서로 반환하고, 그 순서는 쓰기마다 바뀐다. 그래서 레인 목록 · 지운 일 목록 · 레인 고정 해시는 흐름 순서나 이름 순서로 다시 정렬한다.
- 엔진은 MATCH마다 DB의 현재 시각을 기준으로 읽는다. 지도에 새 프로세스를 만들고 지울 때 남기는 시각은 DB의 시각을 쓴다(clock-ahead 묶음). 이번 실행에서 엔진 DB와 Lite DB의 시각 차이는 0 ms였다(운영에서는 둘이 같은 Supabase를 사용).
- 지도 화면(상태 + 지도 + BPMN + 레인) p50 176 ms · 최대 182 ms, 시뮬레이션 p50 143 ms(5회).

## 화면 시험 (Playwright, `e2e/tests/feature/process-formal.spec.js`)

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run pf -- npx playwright test --project=feature tests/feature/process-formal.spec.js
```

시험에서 스택을 직접 띄운다(`e2e/lib/localStack.js startStack({ graph: true })`). BFF(:9141, 테넌트 `pf-formal-e2e`, `PRO_BACKGROUND=0`), 로컬 Supabase, Vite(:5541)는 실제 서버다. 빈 포트는 `PF_API` · `PF_WEB`에서부터 찾는다(기본 9141 · 5541). 로컬에는 Ontological이 없어 회사 그래프만 BFF 안의 대역(`server/test/fixtures/graphBoot.mjs`)이 맡는다. 시험에서는 제어 포트 :9146으로 그래프의 쓰기 수와 상태를 읽는다. 모델은 대역 :9147을 쓴다. 문서 읽기 프롬프트(PDF2BPMN)에는 「출장비 정산」 절차를, 이름 맞추기에는 빈 응답을 반환한다. F-PO-32의 데스크톱은 데스크톱 앱의 실행기(`desktop/src/runner`)를 그대로 쓰고, CLI는 가짜(`desktop/test/fixtures/fake-cli.js`)를 쓴다. `desktop/node_modules`가 필요하다(다른 작업 트리처럼 링크해도 된다).

회사 · 사람은 지어낸 것이다: 한빛정밀(주) — 관리자 김도현, 영업 정하윤, 재무 오세린, 대표 문태경. Classic 정의는 「견적 요청 처리」(`server/test/fixtures/classicQuote.mjs` — 1천만 원 이상이면 재무 검토)와 「납품 검수」, 템플릿 폴더는 「견적 템플릿」 · 「회사 규정」이다. 찍은 화면은 `results/`(1280×860 · 390×844, 가로 휴대폰 915×412 · 844×390)에 있다.

시험 수: 20개(F-PO-24~38과 검토 반영 F-PO-25b · 26b · 28a · 30b · 37b). F-PO-38(2026-12-04 「기존의 히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더 멋있었어..」)은 F-PO-33과 같은 건을 사용해 지도 · BPMN 탭 · 휴대폰의 열이 개선 화면의 열지도처럼 등고선 같은 색 띠로 표시되는지 확인한다. 띠의 단계(`data-level`)와 색(stop)을 확인하고, 화면 픽셀(스크린샷을 페이지 안에서 풀어 읽음)로 병목 상자 안쪽 · 둘레가 따뜻한 색인지도 확인한다. 2026-12-04 밤 Docker 복구 후 F-PO-33 · F-PO-38을 자체 스택(실제 BFF · 로컬 Supabase · Vite)으로 실행해 2/2 통과했다(`f-po-33-38-1204.txt`, 결과 화면 `1280-38-map-heat-contour.png` · `1280-38-bpmn-heat-contour.png` · `390-38-bpmn-heat-contour.png`, F-PO-33의 `1280-33-*` · `390-33-*`도 등고선 색 띠가 표시된 화면으로 다시 촬영했다). 처음 실행에서 F-PO-38은 시험 자체의 문제로 두 번 실패했다. BPMN 상자 안의 픽셀을 상자 왼쪽 위에서 읽었는데 그 위치에는 사용자 작업의 사람 표시(bpmn-js가 그리는 어두운 아이콘)가 있었고, 휴대폰에서는 `scrollIntoViewIfNeeded`가 단계 단추를 열려 있는 병목 보기 시트 아래에 둔 채 시트의 픽셀을 읽었다. 상자 안의 픽셀은 왼쪽 아래에서 읽고, 휴대폰에서는 F-PO-33처럼 레인 목록을 시트 위로 올린 뒤(단추가 시트 위에 보이는지 확인) 읽도록 고쳤다(기능 변경 없음). 이전 회차에 BFF 없이 생성한 확인 화면 `results/1280-38-heat-contour-standalone.png`는 남겨 둔다. F-PO-37b(2026-12-03 독립 검토 반영)는 손가락으로 쓰는 화면을 412×915에서 915×412로 돌려도 레인 목록이 그대로 남는지(다시 만들지 않음), 그 사이에 그림 위 배지가 그려지지 않는지 확인한다. 1280×860으로 넓히면 레인마다 배지가 하나씩 보이는지, 태블릿(1280×800)에서 칸에 입력하는 중 창이 1280×500으로 낮아져도 배치가 그대로인지, 입력을 마치면 레인 목록으로 바뀌는지도 확인한다. 마우스로 쓰는 1280×540 창은 데스크톱 배치여야 한다. 검토 전 코드에서는 돌릴 때 목록을 다시 만들고(`data-keep` 사라짐), 키보드가 올라온 동안 목록으로 바뀌어 시험에 실패한다. 2026-12-03 검토 반영 뒤 결과: 19/19 통과. F-PO-37(2026-12-03 「가로 모드에서 bpmn 설정시에는 여전히 스크롤 안됨」)은 915×412 · 844×390 · 915×340(주소 창이 보이는 브라우저)에서 손가락 끌기(Chromium의 터치 스크롤 동작)로 BPMN 탭의 레인 목록을 밀어 맨 아래 레인과 마지막 단계를 연다. 단계 패널 · 레인 시트 · 시뮬레이션 · 채택 전 점검, 전체 화면의 레인 시트도 마지막 단추까지 밀어 본다. 고치기 전 코드에서는 첫 확인(레인 목록 없음)에서 실패한다. 2026-12-03 결과: 18/18 통과(`results/e2e.txt`). F-PO-36(2026-12-01 08:45 녹화 — 휴대폰 가로)은 915×412에서 지도 · BPMN 화면이 스크롤되어 지도 칸이 화면 가득 보이는지, 1280×860에서는 그대로 한 화면에 보이는지 확인한다. F-PO-35(2026-11-30 두 탭의 전체 화면 · 시뮬레이션)는 지도 탭의 시뮬레이션과 BPMN 탭의 전체 화면을 확인한다. F-PO-34(2026-11-30 체크포인트 하나)는 사람 단계의 체크포인트를 실제 BFF로 확인한다. F-PO-33(2026-11-30 BPMN 위의 병목 보기)은 「견적 요청 처리」에 지도 건 17개와 할 일 67개를 넣고 시작한다. 걸린 시간은 근무 시간으로 재므로, 지난 평일의 근무 시간에 해당하도록 넣는다. 2026-11-30 결과: 16/16 통과. 2026-11-29 검토 반영 전 결과는 9/9 통과다(`results/e2e.txt`). 2회차: F-PO-28에 채택 전 점검의 요청 본문을 확인하는 단계를 추가했다(한 걸음씩 보기에서 금액 · 꺼 둔 컴퓨터를 바꾼 뒤에도 `{mode:'adopted', typical:false}`). 점검한 뒤 지도가 바뀐 경우를 확인하는 단계도 추가했다(견적서 작성의 완료 기준을 비움 → 서버 409 「n개 → n+1개」 → 화면이 다시 점검하고 확인을 비움 → 다시 확인해 채택). F-PO-30b는 「새 프로세스」 기록 2개가 이전과 같은지 확인한다.

| 스펙 시나리오 | 시험 |
|---|---|
| 미리 보고 옮긴다 | F-PO-30(미리 보기 · 옮기지 못하는 것 · 「제안」 단계 안내 · 옮긴 흐름) · CI-01 · CL-01~05 |
| 두 번 옮겨도 프로세스는 하나다 | F-PO-30(화면에서 「옮김」 항목 선택 차단 · 서버에 다시 보내도 프로세스 1 · 연결 1 · 원래 정의 유지) · CI-01 |
| 관리자가 아닌 사람이 접근한다 | CI-03 |
| 옮긴 뒤 정의가 바뀌었다 | CI-04 · CL-06 · F-PO-30b(「정의가 바뀜」 항목을 고를 수 있음 · 「고르면 지금 정의대로 다시 옮겨요」) |
| 바뀐 정의를 다시 고르고 정의별 결과를 본다 | F-PO-30b(다시 옮김 안내 · 결과 「다시 옮김」 · 「찾지 못함」 · 결과가 화면 안에 보임 · 「지도에서 보기」 · 실제로 옮긴 것만 세는 안내 · 프로세스 1 · 연결 1 · 「새 프로세스」 기록 2 — 이전 것 그대로) · formalview 「Classic 옮기기 결과」 |
| 다시 옮겨도 같은 프로세스다 | CI-09(다시 옮김 · 같은 키 · 「새 프로세스」 기록은 가장 최근 것이 현재 흐름이고 이전 것은 그 전 시각을 위해 남음 · 다시 옮기기 전에 고정한 건과 그때의 BPMN은 이전 흐름 · 「다듬기」의 「앞선 정의」 · 연결 1 · 정해 둔 레인 유지 · 원장 한 행 · 한 번 더 적용하면 「이미 옮김」) · 실제 엔진 classic.again(again 없이는 「정의가 바뀜」 · 쓰기 없음, 이름 · 단계 교체, 시작 일 「요청 접수」, 「자동」 · 채택한 사람 유지, BPMN · 시뮬레이션) · CI-14(빠진 단계 중 말로 만들었고 건이 없으며 다른 프로세스에 없는 일만 지도에서 제거, 건이 있거나 다른 프로세스에 있는 일은 유지, 연결은 남김) · 단위 `retiredOf` |
| 앞선 요청의 결과는 이번 결과가 아니다 | CI-18(요청 id · 앞선 요청의 실패는 이번 결과가 아님) · CL-10b · formalview 「이 요청의 것만」(밀려난 결과는 기다리지 않음 · 「결과가 너무 많아 일부만 남았어요」) — 화면 시험 없음 |
| 다른 회사는 그대로다 | CI-02 |
| BPMN 탭을 누른다 | F-PO-24(`view=bpmn` · 레인 · 사람 배지 · 「스냅샷」 없음 · 글자 높이 11px 이상) · BP-01~05 |
| 보기만 해서는 정의가 늘지 않는다 | F-PO-24 · SE-02 |
| 휴대폰에서 연다(BPMN) | F-PO-31 |
| 병목 보기를 연 채 BPMN 탭으로 간다 | F-PO-33(API: 견적서 작성이 병목 · 할 일 6 이상 · 자료 조사는 에이전트 구간 · 실행 기록 등급 · 흔한 길은 요청 접수 → 자료 조사 → 견적서 작성 · 화면: `cs-fl-bott` · `cs-fl-agent` · `cs-fl-heat` · 「병목 · 할 일 6」 · 「보통」 꼬리표 · 풍선 도움말 · 요청 접수 → 자료 조사 흐름 `cs-fl-path`의 굵기 3px 이상 · 범례 · 같은 패널 유지(`data-keep`) · 탭을 바꿔도 다시 계산하지 않음) · 단위 `flowOnBpmn` · `pathFlows` |
| 색을 표시한 단계를 누른다 | F-PO-33(단계 패널 「견적서 작성」 · `cs-fl-bott` + `cs-picked`) |
| 고쳐 본다(BPMN) | F-PO-33(「AI 초안 먼저」 → BPMN 꼬리표에 「→」 표시 · 지도로 돌아가도 같은 패널 유지 · 지도 꼬리표에 「→」 표시) · 단위 「고쳐 보기의 결과」 |
| 시뮬레이션과 함께 쓴다 | F-PO-33(시뮬레이션 색만 표시 · `cs-fl-*` · 꼬리표 · 범례 0 → 닫으면 다시 표시) |
| 지도 탭에서 시뮬레이션한다 | F-PO-35(지도 탭 유지 · `mk-simrun`/`mk-simwait` · `mk-simdone` · `mk-simnext` · 꺼 둘 컴퓨터의 사람 · BPMN 탭으로 전환해도 패널 유지 `cs-running`/`cs-waiting`) · 단위 「시뮬레이션 칠하기」(`simTaskMarks`) |
| 휴대폰을 돌리거나 화면 키보드가 올라온다 | F-PO-37b(412×915 → 915×412: `onto-bpmn-lanes[data-keep]` 1 · 그 사이 추가된 `bpmn-badge` 0 · `bpmn-clipped` 0 · 단계 6개 모두 그림 칸 안, 1280×860: 목록 0 · 레인마다 보이는 배지 1, 1280×800 → 「시작 일」에 초점 → 1280×500: 목록 0 · 배지 그대로 → 초점을 빼면 목록, 마우스 1280×540: 목록 0 · 배지 1 · `.bt`에 `compact` 없음) |
| 가로로 돌린 휴대폰에서 BPMN을 설정한다 | F-PO-37(915×412 · 844×390 · 915×340: 레인 목록 4줄 · `bpmn-clipped` 0 · 단계 6개 모두 그림 칸 안 · 그림 칸의 아래 끝 ≤ 지도 칸의 아래 끝 · 손가락으로 밀어 「대표 승인」 → 단계 패널 · 「대표」 레인 시트(`onto-lane-save` · 마지막 단추는 `onto-lane-proc-folders` 안) · 시뮬레이션 · 채택 전 점검 · 전체 화면의 레인 시트, 패널마다 마지막 단추가 보이고 화면을 끝까지 내리면 닫기 단추와 함께 보임 · 1280×860은 `onto-bpmn-lanes` 0 · 그림 위 배지) |
| 휴대폰을 가로로 돌린다 | F-PO-36(지도 · BPMN 두 탭: 제목 위에서 밀면 `.content`의 scrollTop 증가, 끝까지 내리면 지도 칸 아래 끝 ≤ 412 · 높이 ≥ 300 · 가로 넘침 없음, 1280×860은 scrollHeight ≤ clientHeight) |
| BPMN 탭에서 전체 화면으로 본다 | F-PO-35(「크게 보기」 0 · 그림 너비 1240 초과 · 높이 700 초과 · 단추 「나가기」 · Esc로 종료 · BPMN 탭의 「시뮬레이션」 실행 시 BPMN 탭 유지) |
| 휴대폰에서 본다(병목 보기) | F-PO-33(단계 단추 `data-mark`의 bott · agent · 「병목 · 할 일 6」 · 그림 아래 범례 · 가로 넘침 없음 · 목록을 시트 위로 올려 볼 수 있음) · 단위 `stepChip` |
| F-PO-38 병목을 등고선 같은 색 띠로 본다 | F-PO-38(지도: `onto-heat-glow` 견적서 작성 `data-level` 4 · 빨간 중심부 stop 6개 · 고객 회신 0 · 띠는 일 아래에 표시 · 픽셀: 견적서 작성 상자 안쪽 · 아래쪽 둘레가 따뜻한 색, 요청 접수 상자 안쪽이 밝음 · 범례 견본 초록 → 빨강, BPMN: `bpmn-heat-glow` 같은 stop · `pgl-heat` 층이 단계 아래 · `cs-fl-bott` + `heat-glow` · 꼬리표 그대로 · 픽셀: 상자 안쪽 · 위쪽 둘레가 따뜻한 색 · 시뮬레이션 중 띠 0 → 닫으면 다시 표시, 휴대폰 390: 단추 `data-heat` 4 · 0, 배경 `radial-gradient` 빨강 · 초록, 가로 넘침 없음) · 단위 `heat-glow.test.js`(754d135c `gradient()`와 같은 CSS) · `ontology-flowbpmn.test.js` 「열(glow)」 |
| 사람 · 에이전트별로 본다 | F-PO-33(API: 관리자에게는 정하윤의 할 일 6 · 업무 에이전트의 자료 조사 표시 · 관리자가 아닌 정하윤에게는 에이전트 행과 사람 수만 표시, 화면: 패널에 정하윤 표시) · 단위 `resourcesOf` |
| 영업 레인을 AI 초안 먼저로 설정한다 | F-PO-25(레인 시트 저장 → BPMN 배지 · 지도 보기 단계 패널의 「일하는 방법」 · 템플릿 폴더에 반영) · LN-I-02 |
| deepagents를 1순위에 둔다 | LN-I-03 · 단위 「저장할 값」 · formalview 「우선순위」 |
| 서버가 저장을 거절하는 레인 | LN-I-03(읽을 수 없는 폴더 · 점과 공백뿐인 이름 · 분 없는 기다리기) · LN-I-08(「사람」은 에이전트 · 기다리기 제거) · 단위 「레인 입력」 |
| 다른 관리자가 둔 폴더가 있는 레인을 저장한다 | LN-I-11 |
| 회사 기본값을 설정한다 | F-PO-25(`/ontology/processes/*/lanes` GET · PUT · 비우기 · 관리자가 아니면 403) · 단위 「회사 기본(프로세스 *)」 |
| 프로세스 안에서 회사 기본을 따르는 레인을 연다 | F-PO-25b(「이 프로세스」로 시작 · 지우기 단추 없음 · 분 없는 기다리기는 저장 차단 · 회사 기본은 확인 뒤에만 변경 · 그만두면 유지 · 이 프로세스로 저장 · 「사람」은 에이전트 없이 저장 · 이 프로세스 설정만 지움) · F-PO-31(휴대폰에서 확인 안내가 넘치지 않음) · formalview 「「사람」 레인은 에이전트 순서를 보이지 않는다」 |
| 진행 중인 건은 그대로다 | LN-I-04 |
| Codex만 설치된 컴퓨터에서 실행한다 · 담당자 컴퓨터가 없다 | LA-L-01 · LA-L-02 · 단위 「pickAgent 표」 |
| 목록의 어느 것도 실행할 수 없다 | LA-L-05(로컬 일 · 업무 에이전트 실행 없음 · local_pick.then person · 초안 없이 담당자에게 전달 · 카드 제공) · 단위 「pickAgent 표」(fallback) · SIM-10 |
| 기다리는 레인에서 끝내 실행되지 못한다 | LA-L-06(기다릴 CLI는 컴퓨터에 설치된 Codex · server_agent person · 시간이 지나면 담당자에게 전달 · 카드 문구) · 단위 「pickAgent 표」(waitOn) |
| 데스크톱 단계에 견적 템플릿을 제공한다 | F-PO-32(실제 BFF + 데스크톱 실행기 · 책임 단계의 「진행」 · `.pgl-templates/견적 템플릿/` 읽기 전용 · 지시에 경로 표시 · 「회사 규정」 제외) · LA-L-03 · `desktop/test/templates.test.js` |
| 읽을 수 없게 된다 | LA-L-04(구성원에서 빠지면 거절 · 끝남 · 실패 · 취소 · 넘김 · 다시 기다림이면 거절) |
| 폴더 이름이 점과 공백뿐이다 | LA-L-08 · `desktop/test/templates.test.js` 「점 · 빈칸뿐인 이름」 · 단위 「템플릿 폴더 자리 이름」 |
| 다시 시도한 작업 | 단위 「다시 줄을 선 실행」(`localAgents.test.js`, DB 필요) |
| 견적서 작성 단계 패널을 연다 | F-PO-26(위에서 아래로 표시하는 순서 · 체크포인트 한 칸 · 접힌 두 칸) |
| 체크포인트를 저장한다 | F-PO-26(「저장했어요」 유지 · 머리말 `checkpoints` 다섯 줄 · `done` 없음 · 본문 유지) · 단위 「체크포인트 왕복」 |
| 흐름 정보를 펼쳐 둔다 | F-PO-26 · formalview 「접어 둔 칸」 |
| 기호가 있는 체크포인트 | 단위 「머리말 왕복」(`ontology-taskdef.test.js`) |
| 레인이 정하는 단계의 「누가」 | F-PO-26b(「레인에서 정해요」 · 단추 비활성화 · 레인 시트 열기 · 이 일만 「AI 끝까지」 · 고친 기록 set_runner 한 행 · 레인 따르기) · SE-05 · formalview 「단계 패널의 「누가」」 · formalview 「단계의 레인」(역할 없는 일 · 고친 역할) |
| 자동 프로세스에서 단계를 「사람」으로 정한다 | CI-19(`effectiveFor` person · 시뮬레이션 person) · 단위 「단계가 스스로 고른 「사람」」 — 화면 시험 없음 |
| 이 일만 정한 단계에서 담당자 컴퓨터의 CLI를 고른다 | CI-19(aligned · 고친 기록 한 행 · 같은 설정이면 더하지 않음) — 화면 시험 없음 |
| 옛 정의를 읽는다 | 단위 「R14 옛 정의」(`ontology-taskdef.test.js`) · SE-01(옮긴 정의에 옛 done을 둔 채 시뮬레이션) · SIM-01 |
| 옛 정의를 한 번에 합친다 | SE-06(작업 행 하나 · 쓰기 세 번 · 다시 실행해도 같은 결과 · 사람이 저장한 정의는 덮어쓰지 않음 · 다른 회사는 그대로 유지 · 관리자만 실행) · 실제 엔진 묶음 fold(`--fake`로 확인) |
| 옛 화면이 완료 기준을 보낸다 | SE-05 · F-PO-26(재무 검토에 done으로 전송) · 단위 「옛 화면의 done」 · 실제 엔진 묶음 settings |
| 합친 목록이 20개를 넘는다 | 단위 「PI-06」 · formalview 「체크포인트 목록」(화면 증거 없음) |
| 에이전트가 체크포인트를 충족하지 못한다 | LN-I-06(`checkpointCheck` 하나 · 대화의 ✓ · ✗ 목록) |
| 목록을 하나로 합치기 전에 시작한 건 | LN-I-06(옛 단계 기록 — 네 항목으로 판단) · LA-L-03(CLI 지시에 한 칸) · 단위 `ontology-checkpoints.test.js` |
| 모든 단계를 에이전트가 하는 역할 | LN-I-09(지도 건 · 스냅샷 건 · 설정의 담당자 · 찾지 못하면 주인에게 넘기고 까닭 no_case · several 기록) |
| CLI가 만든 파일로 체크포인트를 판단한다 | LN-I-10 · LA-L-07 |
| 사람이 모두 체크해야 제출할 수 있다 | F-PO-34(실제 BFF · 초안이 충족한 항목은 체크 · 충족하지 못한 항목은 알림 · 체크하지 않은 항목이 남으면 요청을 보내지 않고 제출을 막음 · 모두 체크하면 `checkpointsChecked`와 함께 제출 · 서버는 제출을 막지 않음 · 390에서 가로 넘침 없음) · 단위 「R16」 · formalview 「제출 화면의 체크포인트」 |
| 1,200만 원과 500만 원으로 실행한다 | F-PO-27(경로 · Claude Code · 정하윤 · 체크포인트 · 템플릿 폴더 · BPMN 색 표시) · SE-01 · SIM-01 · SIM-02 |
| 담당자 컴퓨터를 꺼 둔다 | F-PO-27(업무 에이전트 · 「Claude Code 건너뜀」 · 「Codex 건너뜀」) · SIM-03 · SE-03(관리자가 아닌 정하윤에게는 까닭 · 읽기 권한 · 폴더 경고를 표시하지 않음) · SIM-11 |
| 실행할 에이전트가 없다 | SIM-10(담당자가 직접 처리 · 45분 기다림 · 빈 목록은 업무 에이전트 사용 · 실행과 같은 fallback) · SIM-12(영어 모드) · BP-01(「돌릴 에이전트 없음」 배지 없음) |
| 아무것도 쓰지 않는다 | F-PO-27(6개 테이블의 행 수 · 그래프 쓰기 수 유지) · SE-01 |
| 경고를 보고 자동으로 설정한다 | F-PO-28(경고 묶음 · 확인 전에는 누르기 차단 · 「자동」 · 결정 원장 facts의 까닭 · 경고 수) · SIM-05 · formalview 「채택 전 점검」 |
| 「운영 › 이 프로세스의 단계」에서 「자동」을 누른다 | F-PO-28a(바로 바꾸지 않고 채택 전 점검 · 누른 단계 표시 · 확인 전 차단 · 단계 · 원장 유지 · 확인 없는 요청은 409) |
| 점검한 뒤 경고가 늘었다 | CI-13(확인 없으면 409 · 화면에서 본 것보다 많으면 409 · 거절되면 단계 유지 · 원장에는 서버가 센 수 기록 · 확인 정보 없는 요청은 점검 없음) · F-PO-28(409 뒤 화면이 다시 점검 · 확인 비움 · 다시 확인해 채택) |
| 시뮬레이션을 바꿔 본 뒤 채택한다 | F-PO-28(한 걸음씩 보기의 금액 · 꺼 둔 컴퓨터를 바꾼 뒤 점검 요청 본문 확인 · 409 뒤 다시 점검) · formalview 「시뮬레이션 요청」 |
| 문서를 첨부해 만든다 | F-PO-29(왼쪽의 폭 380px 이상 패널 · 초점 · 문서 → 「문서 절차 · 출장비 정산」 · 미리 보기 · 지도에 넣기) · CL-09 |
| 마이닝 추천 하나를 재료로 넣는다 | CI-12(관리자가 아니면 403 · 관리자는 모델 없이 해당 단계 사용) · 실제 엔진 material.suggestion(403 · 단계 순서 · 적용 → 「제안」 3단계) · CL-09 |
| 서버가 재료를 다시 읽는다 | CI-12(내 메일만 사용 · 다른 사람은 404 · 문서는 그 절차 사용 · Classic은 400 · 6개는 400) · CL-11 · formalview 「새 프로세스 패널의 보내기」 · 「새 프로세스의 재료」(5개까지) |
| 서버 두 대에서 처리한다 | LN-I-04(레인은 DB에서 읽음 — 서버 메모리에 상태 없음) · 설계상 보장(다른 서버로 시험하지 않음) |
| 두 관리자가 동시에 옮긴다 | CI-06 · CI-08(요청한 사람의 이름으로 옮기고 연결 · 고친 기록 · 원장에 그 사람을 남김) |
| 옮기던 서버가 사라진다 | CI-06(다음 적용에서 넘겨받음 · 작업 하나) · CI-08(세 화면이 동시에 조회해도 하나만 넘겨받음 · 처리 중이던 정의부터 진행) · CI-15 · CI-16(이전 실행이 임대를 잃으면 멈춤) — 한 BFF 안에서 같은 작업 행으로 시험(두 서버는 아님) |
| 정의 하나를 옮기다 멈췄다 | CI-17 |
| 대기열이 가득 찼다 | CI-07 |
| 서버의 시계가 앞서 간다 | CI-10(대역 그래프 — 남긴 시각이 DB 시각) · 실제 엔진 clock-ahead(프로세스 · 소속 2 · 일 정의 초안이 남음 · 남긴 시각이 DB 시각) |
| (운영 반영) 069 전의 DB에서도 로컬 CLI 단계가 데스크톱으로 간다 | `localAgents.test.js` 「069 전의 DB」 |

## 화면 캡처

| 파일 | 내용 |
|---|---|
| `1280-24-bpmn-tab.png` | BPMN 탭 — 레인 · 사람 배지 · 읽을 수 있는 단계 이름 · 「끌거나 스크롤해서 나머지를 봐요」 |
| `1280-25-lane-sheet.png` | 영업 레인 시트 — AI 초안 먼저 · 우선순위 · 템플릿 폴더 선택 |
| `1280-25-map-step-panel.png` | 지도 보기 단계 패널의 「일하는 방법」에 반영된 같은 레인 설정 |
| `1280-25b-lane-company-confirm.png` | 프로세스 안의 「대표」 레인 시트에서 「회사 전체」로 저장하기 전의 확인 |
| `1280-26-step-panel.png` | 체크포인트(완료 기준 — 한 칸) 저장 · 접힌 원문 · 펼친 흐름 정보 |
| `1280-26b-runner-from-lane.png` · `1280-26b-runner-own.png` | 단계 패널의 「누가」 — 레인에서 정해요(바꿀 수 없음) · 이 일만 「AI 끝까지」 |
| `1280-27-simulation.png` · `1280-27-simulation-offline.png` | 시뮬레이션(1,200만 원) · 정하윤 컴퓨터 꺼짐 → 업무 에이전트 |
| `1280-28-adopt-check.png` · `1280-28-adopted.png` | 채택 전 점검(경고 확인) · 「자동」으로 바뀐 뒤 |
| `1280-28b-adopt-recheck.png` | 점검한 뒤 지도가 바뀌어 서버가 거절한 뒤 — 다시 실행한 점검 · 서버의 안내 · 비워진 확인 |
| `1280-28a-ladder-check.png` | 「운영 › 이 프로세스의 단계」의 「자동」 → 채택 전 점검(누른 단계 표시) |
| `1280-29-create-panel.png` · `1280-29-create-preview.png` | 새 프로세스 패널의 문서 재료 · 미리 보기 |
| `1280-30-classic-preview.png` · `1280-30-classic-applied.png` | Classic 「납품 검수」 미리 보기 · 옮긴 뒤 |
| `1280-30b-classic-results.png` | 바뀐 정의를 다시 옮긴 뒤 정의별 결과(다시 옮김 · 찾지 못함) |
| `390-31-bpmn-lanes.png` · `390-31-lane-sheet.png` · `390-31-step-panel.png` | 휴대폰 — 레인 목록 · 레인 시트 · 단계 패널 |
| `390-31-lane-company-confirm.png` | 휴대폰 — 회사 기본으로 저장하기 전의 확인 |
| `1280-33-bpmn-flow.png` | 병목 보기를 연 상태의 BPMN — 병목(견적서 작성) · 할 일 · 에이전트 구간의 색, 단계 아래 꼬리표(「병목 · 할 일 6」 · 「보통 4.8시간」), 굵게 표시한 흔한 길, 그림 위 범례, 열린 병목 보기 패널 |
| `1280-33-bpmn-flow-plan.png` | 고쳐 보기에서 「AI 초안 먼저」를 적용한 뒤의 BPMN 꼬리표 「병목 · 할 일 6 → 3.9」 |
| `1280-33-bpmn-flow-sim.png` | 시뮬레이션이 색을 표시하는 동안 — 시뮬레이션 색만 표시(병목 보기의 색 · 꼬리표 · 범례 없음) |
| `390-33-bpmn-flow.png` | 휴대폰 — 레인 목록의 단계 단추마다 같은 색과 꼬리표 표시, 그림 아래 범례, 병목 보기 시트 위로 올린 목록 |
| `1280-34-person-checkpoints.png` · `390-34-person-checkpoints.png` | 사람 단계의 할 일 카드 — 체크포인트(완료 기준) 세 줄, 초안이 채운 것은 체크, 에이전트가 채우지 못한 것 알림, 하나 남아 「체크포인트 1개를 아직 체크하지 않았어요」로 제출을 막음 |
| `1280-35-map-simulation.png` · `1280-35-bpmn-fullscreen.png` | 지도 탭의 시뮬레이션(지도의 일 위에 지난 단계 · 현재 단계 · 남은 경로) · BPMN 탭의 전체 화면 |

## 손가락으로 BPMN 끌기 (`e2e/tests/feature/bpmn-touch.spec.js` F-BTP-01~09 · `server/test/bpmn-touch.test.js` BTP-U-01~08 — change `bpmn-touch-pan`)

자체 스택(회사 `btp-e2e` · 지어낸 가나정밀 「설계 변경 요청 처리」 레인 2 · 단계 9), 손가락은 Chromium 터치 흉내(CDP `Input.dispatchTouchEvent`). 출력: `btp-unit.txt` · `btp-e2e-after.txt`(9/9) · `btp-e2e-before.txt`(고치기 전 origin/main af18f11c — F-BTP-01 · 03 · 04 실패) · `btp-neighbours.txt`(F-PO-24~38 20/20 · F-BA-01~04 4/4) · `btp-09-map-tab-check.txt`.

| 파일 | 내용 |
|---|---|
| `btp-00-before-1000.png` | 고치기 전 — 태블릿 1000, 「끌거나 스크롤해서 나머지를 봐요」, 옆으로 끌어도 그대로 |
| `btp-01-1000-start.png` · `btp-01-1000-dragged.png` | 고친 뒤 — 「손가락으로 끌어 나머지를 봐요」 · 옆으로 끌어 「고객 통보」까지 |
| `btp-02-1000-scrolled.png` | 1000×580 — 그림 위에서 위아래로 끌면 화면이 스크롤(그림 그대로) |
| `btp-03-390-dragged.png` | 휴대폰 390 — 작은 그림을 옆으로 끈 뒤 |
| `btp-04-1000-full-pinched.png` · `btp-04-1000-full-fit.png` | 전체 화면 — 두 손가락으로 확대 · 「맞춤」으로 흐름 전체 |
| `btp-05-1000-step-tap.png` · `btp-05-1000-full-step-tap.png` | 누르기는 그대로 — 단계 패널(보통 보기 · 전체 화면) |
| `btp-06-390-full-pinched.png` | 휴대폰 전체 화면 — 두 손가락으로 확대한 뒤 끈 화면 |
| `btp-07-1280-mouse.png` | 마우스 1280 — 「끌거나 스크롤해서 나머지를 봐요」, 마우스로 끈 뒤 |
| `btp-08-1000-dark-dragged.png` | 밤 테마 — 끈 뒤 |
| `btp-09-1000-map-tab.png` | (확인만) 「지도」 탭 — 손가락으로 옆으로 민 뒤(scrollLeft 0 → 245) |

## 남은 것
- BFF 두 대로는 시험하지 않았다. 작업 넘겨받기는 한 BFF 안에서 같은 작업 행으로 확인했다(CI-06 · CI-08).
- 2회차에 더한 것 가운데 「이 요청의 결과만 · 밀려난 결과」, 「자동 프로세스에서 「사람」」, 「CLI 를 고르면 누가도 맞춤」, 「역할 없는 일의 레인」은 화면 시험이 없다(순수 함수 · 통합 시험만).
- 대기열이 「막 시작한 작업」 때문에 가득 찬 것처럼 보이는 경합(N7)은 시험으로 만들지 않았다. 조건만 바꿨다.

## 2회차 검토 반영 결과 (2026-11-29)

- 서버: `test/ontology-*.test.js` · `localAgents.test.js` · 통합 4개 파일을 한 번에 실행해 389개 가운데 388개 통과. 실패 1개는 이 기능과 관계없는 `ontology-evidence.test.js`(공용 시연 회사의 데이터를 읽음).
- `scripts/check-formal-graph.mjs --fake`: 14개 묶음 모두 통과(classic.again 23/23).
- 화면(Playwright `process-formal.spec.js`): 13/13.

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
