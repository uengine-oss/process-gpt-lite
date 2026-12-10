# 시험과 증거

## 순수 규칙 (데이터베이스 · 모델 없이)

```bash
cd server && node --test test/chatArtifacts.test.js
```

`src/artifactScope.js`의 규칙을 시험한다. 화면의 범위(전체 채팅 · 고른 대화 · 프로젝트 방 · 그 밖은 없음), 파일 순서(최근 순, 이름 없는 파일은 뺌), 찾기, 자리(목록 · 띠 · 더미 · 없음 — 채팅 칸 512px + 양옆 40px), 더미의 자리(입력창 옆 · 위, 「멈추기」 알약 위, 휴대폰은 48px), 접은 상태 기억을 다룬다.

| 스펙 시나리오 | 시험 |
|---|---|
| 전체 채팅의 13개 · 고른 대화와 프로젝트 방 | AS-U-01 · AS-U-02 |
| 찾기 | AS-U-03 |
| 1440px 화면 · 1600px 화면, 오른쪽에 붙은 메신저 · 열고 닫기(문서가 열리면 없음) | AS-U-04 |
| 1100px 화면 · 390px 휴대폰(더미의 자리) | AS-U-05 |
| 접고 새로 고침(기억 · 막힌 저장소) | AS-U-06 |

## 화면 시험 (Playwright, `e2e/tests/feature/chat-artifacts.spec.js`)

```bash
cd server && PRO_PORT=8885 PRO_BACKGROUND=0 PRO_ONTOLOGY_WORKER=0 PRO_LOCAL_AGENT_WORKER=0 PRO_PUBLIC_URL=http://localhost:5285 node index.js
PRO_API_TARGET=http://127.0.0.1:8885 npx vite --port 5285 --strictPort
cd e2e && PGPT_URL=http://localhost:5285 API_URL=http://127.0.0.1:8885 RT_WORKERS=1 \
  npx playwright test tests/feature/chat-artifacts.spec.js --project=feature
```

시험 계정은 `pro-rt-as-user` · `pro-rt-as-phone`(@uengine.org)이다. 시험마다 대화 맥락 시험과 같은 채팅을 지어 넣는다(`e2e/lib/chatseed.js` — 「출장 숙소」 파일 3개, 「유튜브 채널」 파일 10개). F-AS-02 는 파일 두 개를 만든 프로젝트 방을 하나 더 만들고, 시험이 끝나면 지운다. 문서를 열면 이음오피스 편집기(`/office/sheets/`)의 틀이 열리는지까지 본다. 편집기 서버가 없는 시험 스택에서는 그 틀 안에 오류 화면이 뜨지만 패널은 열린다. F-AS-05 는 이 브라우저에 「오른쪽에 붙인 메신저(400px)」를 기억시킨 뒤 메신저를 연다. F-AS-06 은 답을 쓰는 중인 상태(「멈추기」)를 화면의 저장소에 직접 만든다.

| 스펙 시나리오 | 시험 |
|---|---|
| 전체 채팅의 13개 · 1440px 화면 · 찾기 | F-AS-01 |
| 고른 대화와 프로젝트 방(루틴 · 새 프로젝트에는 없음) | F-AS-02 |
| 엑셀 · 열고 닫기 · 공유 단추 | F-AS-03 |
| 접고 새로 고침 · 띠의 표로 열기 · 펼치기 | F-AS-04 |
| 1600px 화면, 오른쪽에 붙은 메신저(더미 → Home 을 닫으면 목록, 모서리 시계) | F-AS-05 |
| 1100px 화면(입력창 위 · 「멈추기」 · 여러 줄 입력 · 격자 · 격자에서 열기) · 1280px 에서 입력창 옆 | F-AS-06 |
| 390px 휴대폰(작은 더미 · 부채꼴 · 전체 채팅 · Home 탭에는 없음) | F-AS-07 |
| 밤 테마 | F-AS-08 |

대화 맥락 시험(`e2e/tests/feature/conversations.spec.js`)의 F-CV-03 은 이제 전체 채팅에도 더미(13개)가 있는지 본다. F-CV-04 는 넓은 화면의 목록이 아니라 더미를 시험하도록 980px 화면에서 실행한다.

## 문서 옆의 왼쪽 칸 (`e2e/tests/feature/doc-layout.spec.js`, `server/test/docLayout.test.js`)

시나리오 「2000px 과 1600px 에서 프로젝트의 산출물을 연다」를 시험한다. 처음 보고된 화면은 운영 화면(약 2000px)으로, 프로젝트 목록 위에 채팅이 올라가 있었다. 고치기 전 코드로 F-DL-01 을 돌리면 2000px 에서 채팅(264–776px)과 목록(0–420px)이 겹쳐 실패한다. 순수 규칙(`src/leftColumn.js` — 나란히 · 접힘 · 채팅 위 · 없음, 경계 1972px · 1852px, 붙여 둔 메신저)은 `cd server && node --test test/docLayout.test.js` 로 시험한다(DL-U-01~05).

```bash
cd e2e && PGPT_URL=http://localhost:5283 API_URL=http://127.0.0.1:8883 RT_WORKERS=1 \
  npx playwright test tests/feature/doc-layout.spec.js --project=feature
```

시험 계정은 `pro-rt-dl-project` · `pro-rt-dl-routine` · `pro-rt-dl-chat` · `pro-rt-dl-threads`(@uengine.org)이다. 프로젝트 방 둘(하나에 「분기 매출.xlsx」 카드)과 클래식 루틴 하나(「회귀 강의 개설 · 가온아카데미」)를 지어 넣고, 시험이 끝나면 지운다. 시험마다 1280 · 1440 · 1600 · 2000px 에서 문서를 연다. 그때 문서 패널, 채팅 칸(위쪽 막대 아래부터 바닥까지), 입력창, 왼쪽 칸, 접힌 목록의 단추와 Home 단추 · 탭, 붙여 둔 메신저의 상자가 서로 겹치지 않는지 본다.

| 스펙 시나리오 · 요건 | 시험 |
|---|---|
| 프로젝트: 2000px 은 나란히, 1280 · 1440 · 1600px 은 접힘 + 「≡ 프로젝트」, 닫으면 목록 | F-DL-01 |
| 접힌 목록을 채팅 위에 펼침 · Esc · 바깥 · 단추로 접힘 · 다른 프로젝트를 고르면 접히고 문서는 그대로 · 창을 넓히면 나란히 · 데스크톱 앱에서도 Home 오른쪽 | F-DL-02 |
| 루틴 화면 | F-DL-03 |
| Home(문서를 열면 비킴, 다시 열면 나란히 또는 채팅 위, Esc · Home 단추로 닫힘) | F-DL-04 |
| 대화 목록(같은 규칙, 펼쳐서 대화를 고름, 밤 테마) | F-DL-05 |
| 붙여 둔 메신저: 오른쪽 · 왼쪽 열(2000px), 문서 패널 안(2000px), 오른쪽 1440 · 2600px | F-DL-06 |

화면: `results/f-dl-01-project-<폭>.png`, `f-dl-02a-list-over.png`(펼친 목록) · `f-dl-02b-picked.png`, `f-dl-03-routine-<폭>.png`, `f-dl-04-home-2000.png` · `f-dl-04-home-over-<폭>.png`, `f-dl-05-threads-<폭>.png`(밤 테마), `f-dl-06-messenger-<자리>-<폭>.png`. 결과 기록은 `results/doc-layout.txt`에 있다.

결정:
- 접힌 목록은 왼쪽 가장자리에 띠를 두지 않고 위쪽 막대의 Home 옆 단추로 다시 연다. 띠(64px)를 두면 1280px 에서 채팅이 352px 에서 288px 로 줄고, 오른쪽에 메신저를 붙인 1440px 창에서는 212px 까지 준다. 휴대폰 화면의 ≡(프로젝트 목록) 단추와 같은 모양이다.
- Home 은 접어 둘 단추를 따로 두지 않는다. 둥근 Home 단추가 곧 Home 을 여닫는 단추다. 자리가 없을 때 열면 채팅 위에 펼쳐지고, Esc 를 누르거나 바깥을 누르면 닫힌다.
- 문서 패널의 폭은 CSS(`--craft-side-w`: 창 · 붙여 둔 메신저의 열 · 패널 자리에 따라 바뀜)를 그대로 재서 쓴다. 숨긴 상자(`.doc-probe`)의 너비를 `ResizeObserver`로 잰다. 그래서 JS 에 같은 식을 두 벌 두지 않는다.

시험하지 않은 것:
- ArtCraft 앱을 옆에 연 경우(840px). 순수 규칙(1852px 경계)으로만 시험했다. 시험 스택에 ArtCraft 앱이 없다.
- 실제 이음오피스 편집기 서버로 문서가 그려지는 모습(패널 틀만 확인했다).

## 결과

- `results/unit.txt`: 순수 규칙 6/6
- `results/e2e.txt`: F-AS-01~08 8/8, 대화 맥락 F-CV-01~05 5/5
- 화면(`results/*.png`)
  - `f-as-01a-wide-light.png`: 밝은 테마(낮 하늘), 1440px, 전체 채팅의 목록(나온 대화가 붙음)
  - `f-as-02a-conversation.png` · `f-as-02b-project.png`: 고른 대화 · 프로젝트 방의 목록
  - `f-as-03a-document-open.png`: 문서가 열린 동안(목록 없음)
  - `f-as-04a-rail.png`: 접은 띠
  - `f-as-05a-docked-pile.png` · `f-as-05b-docked-list.png`: 오른쪽에 붙은 메신저와 더미 · 목록
  - `f-as-06a-medium-dark.png` · `f-as-06b-medium-grid.png`: 1100px, 밤 테마, 입력창 위 더미와 펼친 격자
  - `f-as-07a-phone.png` · `f-as-07b-phone-fan.png`: 390px 휴대폰의 작은 더미와 부채꼴
  - `f-as-08-wide-dark.png`: 밤 테마의 넓은 목록(행에 포인터)

결정:
- 목록 행에 「폴더에 정리」(FolderSuggest)는 넣지 않았다. 그 줄은 보이는 순간 판단 모델에게 폴더를 묻기 때문에, 파일이 많은 목록에서는 그 물음이 한꺼번에 나간다. 채팅의 파일 카드에는 그대로 있다. 행에는 「공유」만 있다. (2026-12-02: 행의 공유 단추는 없앴다. 행의 메뉴 — 오른쪽 클릭 — 에 열기 · 팀원에게 공유 · 폴더에 정리가 있고, 폴더 판정은 메뉴를 열 때 그 파일 하나만 묻는다. 아래 「더미의 프로젝트 계획 · 파일의 공유는 메뉴로」.)
- 문서가 열려 있으면 띠로 접지 않고 감춘다. 페이지 옆 문서 패널이 오른쪽을 차지하므로 띠를 둘 자리가 문서 패널과 겹친다.

시험하지 않은 것:
- 왼쪽에 붙인 메신저, 문서 패널에 붙인 메신저. 둘 다 페이지 폭을 줄이는 같은 길(`pageW`)을 쓰지만 화면으로는 오른쪽만 확인했다.
- 실제 이음오피스 편집기 서버로 문서가 그려지는 모습(시험 스택에는 편집기 서버가 없다).
- 영어 화면. 새 문구는 `src/i18n/ko-en.json`에 넣었다.

## 작업 폴더 · 버전, 한 턴의 많은 파일은 카드 하나 (2026-11-28)

요건 「한 턴의 결과물은 작업 폴더와 버전에」 · 「한 턴의 많은 파일은 카드 하나」 · 「목록은 작업 폴더 · 버전으로 묶고 같은 이름은 폴더로 가른다」의 시험이다.

순수 규칙과 판단(데이터베이스 · 브라우저 없이, 모델은 가짜):

```bash
cd server && node --test test/fileGroups.test.js     # FG-U-01~09 — src/fileGroups.js · src/artifactScope.js(같은 경로는 한 줄로 표시)
cd server && node --test test/workFolder.test.js     # WF-U-01~16 — server/lib/workFolder.js
cd server && node --test test/workFolderDocs.test.js # WD-U-01~03 — lib/office.js documentsOfRun의 탐색 깊이를 확인한다(시험 폴더의 deepagents 작업 공간). lib/provenance.js dropScaffolding에서 스크립트와 실행해 본 스크립트도 남는지 확인한다.
```

실제 턴(실제 데이터베이스, 가짜 모델 · 가짜 deepagents — fetch 를 바꿔 끼움, 데이터베이스가 없으면 건너뜀):

```bash
cd server && node --test --test-concurrency=1 test/workFolder.integration.test.js   # WF-I-01~09
```

화면(자체 스택: 회사 work-folders-ui의 BFF + Vite는 8941 · 5341부터 빈 포트를 사용하고, 가짜 모델 · 가짜 deepagents도 빈 포트를 사용한다. `RT_WF_API_PORT` · `RT_WF_WEB_PORT` · `RT_WF_LLM_PORT` · `RT_WF_AGENT_PORT`로 지정할 수 있다):

```bash
cd e2e && npx playwright test --project=feature tests/feature/work-folders.spec.js --workers=1
```

시험 사용자는 정하윤 · 한서윤(지어낸 이름)이다. 정하윤의 채팅에 해당하는 네 턴을 데이터베이스에 직접 넣는다. 첫 턴에는 녹화와 같은 구성의 21개 파일(맨 위 5개 + adr/ · curriculum/ · starter/ · starter/css/ · syllabus/, README.md 4개, curriculum.md 2개)이 있다. 이어서 커리큘럼/v1의 5개, 커리큘럼/v2의 6개, 회의메모 3개가 있다. constitution.md · adr/ADR-004.md · 커리큘럼/v2/README.md는 올려 둔 사본의 주소가 있어 이음오피스에서 열린다. 나머지는 작업실에서 열린다. 첫 턴의 spec.md는 검수에서 문제가 발견된 편집본이다. 한서윤은 실제 턴(F-WF-05 ~ F-WF-08)을 보낸다. F-WF-06에서 가짜 deepagents는 파일 하나를 이벤트 없이(스크립트가 쓴 것처럼) 깊은 하위 폴더에 쓴다. 시험이 끝나면 행 · 올린 파일 · deepagents 작업 공간의 해당 회사 폴더를 지운다.

| 스펙 시나리오 | 시험 |
|---|---|
| 새 일은 버전 1 · 「처음부터 다시」는 다음 버전, 앞 버전은 그대로 | WF-I-01 · WF-I-02 · F-WF-05 · WF-U-02 · WF-U-03 |
| 일부만 고치기는 그 자리에서 | WF-I-03 · WF-U-04 |
| 모델이 없거나 가벼운 한 번이면 예전처럼 | WF-I-04 · WF-U-09 |
| 공유 폴더에서 일하는 프로젝트(템플릿의 결과물 폴더) | WF-U-10 |
| 프로세스 폴더처럼 보이는 이름(PR #135 검토 1) | F-WF-06 · WF-I-06 · WF-U-13 |
| 스크립트가 하위 폴더 깊이 쓴 파일(PR #135 검토 2) · 공유 폴더 작업본은 두 단계 그대로(확인 검토 2) | F-WF-06 · WD-U-01 |
| 턴은 판단을 오래 기다리지 않는다 — 메시지가 올 때 계획을 기다리지 않고 바로 묻고(이해한 내용은 계획이 이미 있을 때만), 가벼운 계획이 오면 멈춤, 계획 블록 뒤 1.5초, 늦은 판단은 버림 · 계획 1.5초 · 모델 1 · 2.5초면 줄이 붙음(PR #135 검토 3 · 4 · 5, 확인 검토 1) | WF-I-07 · WF-I-05 · WF-U-11 · WF-U-12 · WF-I-01 · WF-I-04 |
| 템플릿 프로젝트: 모델이 보는 목록도 결과물 폴더 안(확인 검토 3) · 이름-2 … 이름-50 뒤엔 폴더 없음(확인 검토 5) · 질문은 「이 채팅 · 프로젝트의 모든 대화」(확인 검토 6) | WF-U-15 · WF-U-16 · WF-U-12 |
| 작업본 목록은 손으로 걷기(점 폴더 · node_modules 제외, 한도에서 멈춤 — PR #135 검토 6) · 이름 다듬기 · 모델에게는 JSON 이름(검토 9) | WF-U-14 · WF-U-07 · WF-U-08 |
| 21개를 만든 턴은 카드 하나 · 펼치고 접기 · 줄을 누르면 카드처럼 · 검수 표시 · 공유 단추 없음, 메뉴에 「팀원에게 공유」(검토 7 → 2026-12-02) | F-WF-01 · FG-U-02~05 |
| 휴대폰 390(밝은 · 어두운) | F-WF-02 |
| PC 1440 의 목록 · 옛 버전은 같은 대화 · 같은 자리의 새 버전 옆에서만 접힘(검토 8) | F-WF-03 · FG-U-08 |
| 휴대폰의 더미 격자(메시지가 바뀌어도 열린 채) | F-WF-04 |
| 작은 웹 페이지의 app.js는 표시한다(PR #135 시연에서 발견한 결함으로, 이전에는 문서가 하나라도 있으면 스크립트를 모두 제외했다). 스크립트로 만든 문서와 함께 있는 스크립트, 멈춘 턴의 스크립트, node_modules · __pycache__ · .venv · venv · .cache · .git · .pytest_cache · .next · .tmp · .scratch 안의 스크립트는 제외한다. 버전 바로 아래의 dist/ · build/ 안의 스크립트도 제외한다(.github/scripts · tools/build 안의 스크립트와 에이전트가 실행해 본 스크립트는 남는다 — PR #137 검토). | F-WF-07 · WF-I-08 · WD-U-02 · WD-U-03 |
| 그 자리에서 고친 파일은 한 번만 표시한다(PR #135 시연에서 발견한 결함으로, 더미의 v2에 module-2.md가 두 번 표시되었다). 채팅에는 카드 둘이 남고 이전 턴의 묶음 카드는 그대로 유지된다. 더미와 목록에는 한 번만 표시하고 개수도 한 번만 센다. 같은 대화에서 경로가 같은 카드만 한 파일로 본다(다른 대화의 /workspace/평면도.dxf는 따로 표시하고, \ · // · /./ 는 같은 경로로 본다 — PR #137 검토). | F-WF-08 · WF-I-09 · FG-U-09 |

F-WF-07 · F-WF-08은 PR #135 시연 녹화(`pgpt-pro/demo/product/work-folders-demo-ko`)에서 발견한 결함이다. 녹화 중 starter/app.js가 카드로 표시되지 않아 .md로 바꿨고, 3턴에서 고친 module-2.md가 더미의 v2에 두 번 보였다. 수정 전 코드로 실행하면 WF-I-08(app.js 없음) · WF-I-09(6 ≠ 5) · FG-U-09(7 ≠ 6)가 실패한다. 화면: `results/f-wf-07-live-app-js.png`(PC 1280, 「파일 4개 · 할-일-웹-페이지 · v1」 카드 안의 app.js), `f-wf-08-pc-revised-card.png`(이전 턴의 파일 5개 카드와 고친 module-2.md 카드), `f-wf-08-phone-pile.png`(휴대폰 390, 「채팅의 산출물 25개」 격자의 「모듈-과정 · v1」 파일 5개), `f-wf-08-list-1440.png`(PC 1440 목록의 「모듈-과정 v1」 파일 수 5). 결과 기록은 `results/work-folders-unit.txt` · `results/work-folders-e2e.txt`에 있다.

결정(F-WF-07): 스크립트 제외 여부는 확장자 목록이 아니라 「그 턴에 에이전트가 직접 쓰지 않은 파일이 있는가」를 기준으로 정한다. 그런 파일은 프로그램이 만든 것(폴더에서 찾은 문서, deepagents가 저장한 문서, 도구가 만든 문서)이며, 그 턴의 스크립트는 해당 파일을 만든 도구로 본다. 에이전트가 직접 쓴 파일(Markdown · HTML · CSS · 스크립트)만 있으면 스크립트도 결과물로 본다. 따라서 에이전트가 Markdown을 쓰면서 확인용 스크립트도 함께 쓴 턴에서는 그 스크립트도 카드 안에 한 줄로 표시된다. 파일을 빠뜨리는 것보다 줄 하나를 더 표시하는 쪽을 택했다. PR #137 검토에서 「report.md 옆에서 실행한 analyze.py 는 빼자」(셸 명령에 이름이 나온 스크립트를 빼는 안)를 검토했지만 받아들이지 않았다. 「엑셀 정리하는 파이썬 스크립트 만들어 줘」처럼 사람이 요청한 스크립트도 에이전트가 대개 한 번 돌려 본다. 따라서 그 안을 따르면 요청한 파일이 사라진다. 스크립트를 실행했는지는 보지 않는다.

F-WF-04 의 마지막 확인은 고치기 전의 더미로 돌리면 실패한다. 카드의 폴더 정리 제안이 저장되면 서버가 그 메시지를 다시 보내는데, 예전 더미는 그때마다 격자를 접었다.

같은 바꿈으로 기존 시험도 다시 돌렸다(모두 통과). 문서 네 개 이상이 한 턴에 이어 나오는 시험(file-download 의 docx · xlsx · pdf · dxf, 대화 맥락 시험의 영상 1 · 4 · 7 · 10.xlsx)은 이제 카드 하나 안의 줄로 보인다. 줄도 `[data-test="file-card"][data-file]` 과 `button.file` 을 가지므로 같은 선택자로 열린다.
- `e2e/tests/feature/file-download.spec.js` 11/11
- `e2e/tests/feature/context-menu-actions.spec.js` 6/6
- `e2e/tests/feature/chat-artifacts.spec.js` · `conversations.spec.js` 13/13
- (PR #135 확인 검토 뒤) `e2e/tests/feature/plan-guard.spec.js` 6/6 · `file-download.spec.js` 11/11, `server/test/planGuard.test.js` 13/13 · `turnPlan.test.js` 22/22, `turnPlan.integration.test.js` 8/8. (앞 회차에는 TP-I-01 하나가 origin/main 에서도 똑같이 실패했다 — 계획 상태 'asked' ≠ 'done', 이번 회차에서는 통과)

시험하지 않은 것:
- 실제 deepagents 에이전트가 그 한 줄대로 폴더에 쓰는지(가짜 deepagents 는 줄에 적힌 폴더에 쓴다).
- 실제 모델이 「다시 하기」 · 「일부 고치기」 · 「새 일」을 얼마나 맞게 가르는지(판단 정확도). 모델은 시험마다 가짜다.
- 공유 폴더 프로젝트의 실제 턴(작업본 목록을 디스크에서 읽는 길은 단위 시험(WF-U-12 · WF-U-14)에서만 확인했다).
- 휴대폰에서 묶은 카드 아래에 뜨는 「길게 누르면 …」 안내(시험 자료에서는 가장 새 카드가 묶지 않은 회의메모 카드다).
- 작업 폴더 안의 하위 폴더 이름. 에이전트가 하위 폴더 이름을 skills 로 지으면 `/skills/<이름>/` 경로 규칙 때문에 그 아래 파일이 카드가 되지 않는다. 줄은 첫 이름만 정한다.
- 영어 화면. 새 문구(「파일 {0}개 · 폴더 {1}개」 · 「{0}개 더 보기」 · 「모두 펼치기」 · 「모두 접기」 · 「맨 위」)는 `src/i18n/ko-en.json`에 넣었다.

## 더미의 프로젝트 계획 · 파일의 공유는 메뉴로 (2026-12-02)

요건 「프로젝트 방의 더미에는 계획도 있다」 · 「파일의 공유는 파일의 메뉴에 있다」의 시험이다. 근거는 2026-12-02 사용자의 휴대폰 사진(「이 프로젝트의 산출물 19개」)과 두 요청이다.

순수 규칙(데이터베이스 · 브라우저 없이):

```bash
cd server && node --test test/chatArtifacts.test.js   # AS-U-07 더미의 계획(프로젝트 방 · 그 주제, 읽을 수 없으면 없음, 「산출물 · 계획」) · AS-U-08 읽는 계획(시트의 순서, 빈 칸 · 빈 항목 빠짐, 스킬 이름표)
cd server && node --test test/i18n-dictionary.test.js
```

화면(자체 스택: 회사 stack-plan-ui 의 BFF + Vite, 9101 · 5501 부터 빈 포트. 모델 · 에이전트는 부르지 않는다 — 폴더 판정은 닿지 않는 주소라 메뉴에는 「폴더 고르기」만):

```bash
cd e2e && npx playwright test --project=feature tests/feature/stack-plan-share-menu.spec.js
```

시험 사용자는 정하윤 · 서하린 · 윤가람(지어낸 이름)이다. 정하윤의 프로젝트 방 「가나정밀 교육 과정」에 계획 행 둘(처음 채운 것 · 「계획에 넣었어요」 — 가장 새 것이 계획, 앞의 것이 기록)과 사진처럼 파일 19개(MD · XLS · PDF · PPT · AUD · TXT, 올린 사본의 주소가 있어 공유할 수 있음)를 넣는다. 한 턴의 파일이 이어 나오므로 채팅에서는 문서 18개가 묶은 카드 하나, 소리는 제 카드다. 정하윤의 채팅에는 파일 2개를 넣는다. 시험이 끝나면 행 · 올린 파일 · 사람을 지운다.

| 스펙 시나리오 | 시험 |
|---|---|
| 휴대폰에서 계획을 읽는다(「산출물 · 원칙」(12-04 전에는 「산출물 · 계획」) · 원칙 카드 · 상자 안의 계획 · 긴 항목은 줄바꿈 · 「‹ 산출물 19」 · 「고치기 · 바뀐 기록」 → 계획 시트, 밝은 · 어두운) | F-SPL-01 · AS-U-07 · AS-U-08 |
| PC 1280 · 1600(입력창 옆 더미, 키보드 초점 이동, 계획에서 Esc 는 파일로 · 파일에서 Esc 는 닫힘, 1600 의 오른쪽 목록 맨 위 「프로젝트 원칙」 → 시트, 밝은 · 어두운) | F-SPL-02 |
| 채팅의 더미는 그대로(「산출물」, 부채꼴, 계획 카드 없음 — 휴대폰 · PC) | F-SPL-03 · AS-U-07 |
| 영어 화면(「Outputs · Principles」 · 「Project principles」 · 칸 이름 · 「Edit · History」, 이 기능의 말이 번역 사전에서 빠지지 않음) | F-SPL-04 |
| PC 에서 오른쪽 클릭(사람 아이콘 없음 · 「⋯」 · 「모두 공유」 그대로, 더미의 파일 · 소리 카드 · 묶은 카드 줄 · 1600 목록의 행 → 같은 메뉴 → 「팀원에게 공유」 창, 상자는 닫힘, Shift+F10 · 첫 항목 초점 · Esc 로 초점 돌아옴, 그 뒤 브라우저의 contextmenu 는 막힘 · 메뉴 키는 contextmenu 로 한 번, 파일 · 행의 「⋯」, 같은 파일의 메뉴를 세 번 열어도 폴더 판정 요청 1개 이하) | F-SPL-05 |
| 휴대폰에서 길게 누르기(사람 아이콘 없음 · 「⋯」은 자리 없이, 글자 선택 · 파일 열림 없이 아래 시트의 메뉴 → 「팀원에게 공유」 창, 더미의 파일 · 소리 카드 · 묶은 카드 줄, 어두운 · 밝은) | F-SPL-06 |
| 휴대폰을 옆으로(844×390): 상자 · 「‹ 산출물 19」 · 「고치기 · 바뀐 기록」이 화면 안 | F-SPL-07 |
| (2026-12-04) 프로젝트 원칙은 산출물에 세지 않는다 — 1600: 「프로젝트 원칙」 무리(줄 하나 · 목적만) 아래 가는 줄을 긋고 「산출물 19」(파일만), 「프로젝트 계획」 글자 없음, 줄 → 「프로젝트 원칙」 시트 · 390: 더미 19 · 「산출물 · 원칙」 · 원칙 카드 아래 「이 프로젝트의 산출물 19개」, 밝은 · 어두운 | F-SPL-08 · AS-U-07 · AS-U-09 |

예전 공유 단추를 누르던 시험은 메뉴로 바꿨다: F-AS-02(문서로 남기기 — 카드의 메뉴에 「팀원에게 공유」), F-AS-03(목록의 행 — 오른쪽 클릭), F-WF-01 · 02(묶은 카드 줄에 공유 단추 없음, 메뉴에 「팀원에게 공유」), F-PP-03(공유 창의 얼굴 — 카드의 메뉴로 엶), F-CM-02(주석만), 에이전트 시험 `share-worktree.spec.js`(카드를 오른쪽 클릭 → 「팀원에게 공유」, 이번에는 돌리지 않음 — 실제 모델 필요).

결과: `results/stack-plan-share-menu.txt`.
- 화면(`results/f-spl-*.png`)
  - `f-spl-01-phone-pile-<테마>.png` · `f-spl-01-phone-box-<테마>.png` · `f-spl-01-phone-plan-<테마>.png` · `f-spl-01-phone-plan-end-<테마>.png` · `f-spl-01-phone-sheet-<테마>.png`: 휴대폰의 접힌 더미(「산출물 · 계획」), 계획 카드와 격자, 상자 안의 계획(처음 · 끝), 「고치기 · 바뀐 기록」으로 연 시트
  - `f-spl-02-desk-pile-<테마>.png` · `f-spl-02-desk-box-<테마>.png` · `f-spl-02-desk-plan-<테마>.png` · `f-spl-02-wide-list-<테마>.png` · `f-spl-02-wide-sheet-<테마>.png`: PC 1280 의 더미 · 상자 · 계획(키보드 초점), 1600 의 목록 맨 위 계획 줄과 시트
  - `f-spl-03-chat-fan-<phone|desk>.png`: 채팅의 더미(「산출물」, 부채꼴)
  - `f-spl-04-phone-plan-english.png`: 영어 화면의 계획
  - `f-spl-05-desk-cards-no-icons.png` · `f-spl-05-desk-no-icons.png` · `f-spl-05-desk-tile-menu.png` · `f-spl-05-desk-picker.png` · `f-spl-05-wide-row-menu-dark.png`: PC 의 사람 아이콘 없는 카드 · 더미, 오른쪽 클릭 메뉴, 공유 창, 1600 목록 행의 메뉴(어두운)
  - `f-spl-06-phone-no-icons-<테마>.png` · `f-spl-06-phone-tile-menu-<테마>.png` · `f-spl-06-phone-picker-<테마>.png` · `f-spl-06-phone-card-picker-<card|row>-light.png`: 휴대폰의 사람 아이콘 없는 격자, 길게 누른 메뉴, 공유 창
  - `f-spl-05-desk-tile-more.png`: 키보드 초점이 간 파일의 「⋯」(독립 검토 2)
  - `f-spl-07-landscape-box.png` · `f-spl-07-landscape-plan.png`: 옆으로 든 휴대폰(844×390)의 상자와 읽는 계획(독립 검토 6)
  - `f-spl-08-wide-principles-<테마>.png` · `f-spl-08-phone-pile-<테마>.png` · `f-spl-08-phone-box-<테마>.png`: (2026-12-04) 1600 목록의 「프로젝트 원칙」 무리와 그 아래 「산출물 19」, 390 의 더미 「산출물 · 원칙」과 상자의 원칙 카드 · 「이 프로젝트의 산출물 19개」

결정:
- 계획은 탭이 아니라 파일 위의 카드로 두었다. 사용자는 「같이 볼 수 있을 것 같아」라고 했으므로, 펼치면 목적과 파일이 한 화면에 함께 보이고 카드를 누르면 같은 상자 안에서 계획 전체를 읽는다. 계획이 있으면 파일이 몇 개여도 상자로 펼친다(부채꼴에는 카드를 둘 자리가 없다).
- 상자 안의 계획은 읽기 전용이다. 시트의 한 줄 입력 칸은 휴대폰에서 긴 항목을 잘라 보여서 읽기 어렵다. 고치기 · 바뀐 기록 · 되돌리기는 예전처럼 계획 시트에서만 한다(「고치기 · 바뀐 기록」이 시트를 연다).
- 계획은 방의 계획 칩(`ProjectNote.vue`)이 읽어 둔 것을 `app.plans`로 함께 쓴다. 요청이 늘지 않고, 계획이 바뀌면(`projectNote` 이벤트) 칩과 더미가 함께 바뀐다.
- 파일이 없는 방에는 예전처럼 더미가 없다. 그런 방은 대화가 짧아 방 맨 위의 계획 칩이 보인다.
- (2026-12-04 에 바꿈 — 아래 결정) 오른쪽 목록은 머리 「산출물 19」를 그대로 두고 그 아래에 계획 줄만 넣었다. 목록의 계획 줄은 시트를 바로 연다(넓은 화면에서는 시트가 가운데 대화 상자라 읽을 자리가 넉넉하다). 접은 띠에는 넣지 않았다.
- 공유: 「모두 공유」(글자 단추, 여러 파일을 한 번에)는 사람 아이콘이 아니므로 그대로 두었다. 문서 편집기 머리의 「공유」 단추(열린 문서 자체의 단추)도 그대로다. 메뉴는 채팅 카드의 메뉴(`FileCardMenu.vue`)를 그대로 써서, 더미 · 목록의 파일에도 「폴더에 정리」가 함께 나온다. 폴더 판정은 메뉴를 열 때 그 파일 하나만 묻는다(이미 판정이 있으면 묻지 않음).
- 키보드: 길게 누르기 · 오른쪽 클릭과 같은 지시자(`holdMenu.js`)가 이제 Shift+F10 도 받는다. 맥의 브라우저는 이 키에 메뉴를 열지 않아서 지시자가 직접 연다. 메뉴 키는 keydown 으로 열지 않는다 — 브라우저가 contextmenu 로 보내므로 오른쪽 클릭의 길로 한 번 열린다(독립 검토 1: 윈도의 Chromium 은 메뉴 키의 contextmenu 를 keyup 에 지금 초점이 있는 곳 — 이미 열린 메뉴 안 — 으로 보내서, keydown 으로 열면 브라우저 메뉴가 위에 떴다). Shift+F10 으로 연 뒤에 오는 contextmenu 하나는 문서 단계에서 막고, 막으면 바로(늦어도 1초 뒤) 풀린다. 채팅 카드 · 대화 목록 · 대화 막대처럼 같은 지시자를 쓰는 곳도 이 키로 메뉴가 열린다.
- 「⋯」(독립 검토 2): 사람 아이콘을 없애면서 더미의 파일 · 목록의 행에는 Tab 으로 닿는 이름 붙은 단추가 사라졌다. 채팅 카드와 같은 「⋯」을 두었다(포인터 · 키보드 초점에서만 보이고, 휴대폰은 자리 없이 닿기만). 파일 단추에는 `aria-keyshortcuts="Shift+F10"` 만 두고 `aria-haspopup` 은 두지 않았다 — 파일 단추를 누르면 메뉴가 아니라 파일이 열리므로, 메뉴를 연다고 알리면 틀린 말이 된다. 메뉴가 `role="dialog"` 안의 `role="menu"` 라 「⋯」에는 채팅 카드처럼 `aria-haspopup="dialog"` 를 둔다.
- 폴더 판정(독립 검토 4): 메뉴를 열 때마다 새로 묻지 않는다. 카드에 판정이 있으면 그것을 쓰고, 이 화면에서 받은 판정은 메뉴를 다시 열어도 다시 쓴다(화면을 새로 고치면 다시 물을 수 있다 — 서버가 카드에 남긴 판정이 쓸모없을 때만 모델이 다시 돈다).

- (2026-12-04) 사람에게 보이는 이름은 「프로젝트 원칙」이다(주인 녹화의 말 「산출물이라고 표현하기 보다는 프로젝트 원칙」). 넓은 화면 목록에서는 원칙을 맨 위 「프로젝트 원칙」 무리(줄 하나)로 따로 두고, 가는 줄 아래 「산출물 N」은 파일만 센다. 더미 이름은 파일이 있으면 「산출물 · 원칙」, 원칙만 있으면 「프로젝트 원칙」(`pileName(plan, n)`) — 파일이 없는 방에는 지금도 더미 · 목록이 없다. 상자의 원칙 카드 아래 글 「이 프로젝트의 산출물 N개」는 파일 수라 그대로 맞다. 모델에게 보내는 머리는 「[프로젝트 원칙(계획)]」이고, 내 PC 에이전트의 「넘겨준 내용」은 옛 머리 「[프로젝트 계획]」도 함께 읽는다. 근거와 버린 안은 `docs/chat-artifacts/design.md` 2026-12-04 절.

시험하지 않은 것:
- 다른 사람의 프로젝트 방(계획을 읽을 수 없어 「산출물」 그대로 — AS-U-07 의 순수 규칙으로만 확인). 시험 화면에서는 남의 방을 열 수 없다.
- 프로젝트 안의 주제 화면(/projects/:id/t/:주제) — 같은 계획을 쓰는 것은 AS-U-07 로만 확인.
- 윈도의 실제 메뉴 키 · Shift+F10. 맥에서 브라우저가 보낼 contextmenu 를 흉내 내어(메뉴 키는 그 파일에, Shift+F10 뒤에는 메뉴 안의 초점에) 확인했고, 윈도에서는 돌리지 않았다.
- 읽던 계획이 사라지는 경우(파일로 돌아감)와 계획 시트의 되돌리기 중에 방을 옮기는 경우 — 화면에서 만들 길이 없어 코드 검토로만 확인했다.

## 고친 파일과 새 판은 원래 파일 이름으로 (2026-12-08, 변경 `keep-file-name-on-edit`)

```bash
cd server && node --test test/keepFileName.test.js                                     # KN-U-01~06 (DB · 모델 없음)
cd server && node --test test/keepFileName.integration.test.js                         # KN-I-01~05 (개발 DB · 저장소, 라우터 · deepagents 대역)
cd e2e && npx playwright test --project=feature tests/feature/keep-file-name.spec.js    # F-KN-01~05 (RT_OFFICE_HOST_DIR)
```

`PGPT_ROOT`를 `services/`가 없는 시험 폴더로 설정해, 운영 환경처럼 에이전트의 작업 공간이 이 서버에 없어 첨부를 주소로 전달하는 상황을 강제한다. 맥락 라우터와 deepagents는 대역을 쓴다. 「naive」 대역은 12-08 운영에서 본 동작 그대로 주소 끝의 이름(`<uuid>.pdf`)으로 받아 그 이름으로 수정본을 저장하고, 「follow」 대역은 턴 본문에 안내된 저장 위치에 원래 이름으로 받는다.

| 스펙 시나리오 | 시험 |
|---|---|
| 공문을 첨부해 고쳐 달라고 한다(턴 본문에 이름, 주소, 저장 위치를 짝지어 안내하고 이름 규칙 제공) | F-KN-01 · KN-U-02 · KN-I-02 |
| 끝의 이름이 원래 이름인 주소, 작업 공간 경로, 지식 문서 | KN-U-02 |
| ArtCraft 도구에 저장소 주소를 전달한다 | KN-U-01 · KN-U-03 · KN-I-05 |
| 에이전트가 주소 끝의 이름으로 받아 고친 경우에도 확인(카드와 내려받은 파일의 이름, 바이트) | F-KN-01 · KN-I-01 |
| 다음 턴에 다시 고친다(같은 이름의 새 카드, `<uuid>_반영.pdf`) | F-KN-02 · KN-I-03 |
| 안내를 따르는 에이전트 | F-KN-03 · KN-I-02 |
| 이 대화에 없는 UUID | KN-I-04 · KN-U-04 |
| 휴대폰 390px 밝은 테마와 밤 테마 | F-KN-04 |

화면 캡처(`results/`): `kn01-1-card-original-name.png`(PC 1280, 결과 카드), `kn01-2-downloaded-original-name.png`(열고 「내려받기」 — 「내려받았어요 · 가나정밀 납품 공문.pdf」), `kn02-1-new-version-same-name.png`(다음 턴에 생성된 같은 이름의 새 카드), `kn04-phone-light-card.png` · `kn04-phone-light-downloaded.png` · `kn04-phone-dark-card.png` · `kn04-phone-dark-downloaded.png`(390px).

수정 전 코드(origin/main 426d0eb1)에서는 KN-I-01 · 02 · 03 · 05와 F-KN-01이 실패한다(카드 `01606b41-….pdf`, 턴 본문에 저장 위치 없음, ArtCraft `…/files/<uuid>.pdf`).

시험하지 않은 사항:
- 운영의 실제 에이전트(deepagents · 모델)가 저장 위치 안내를 따르는지 — 대역으로만 확인했다. 따르지 않아도 최종 보정 단계에서 카드 이름을 맞춘다(F-KN-01).
- 에이전트가 이름에서 키 UUID를 완전히 지우고 다른 이름을 붙인 경우 — 보정 대상에 포함하지 않는다(스펙 범위 밖, 에이전트가 정한 이름).

## 폴더 · 파일 메뉴의 「언급하기」 (2026-12-08, 변경 `folder-menu-mention`)

```bash
cd server && node --test test/folderView.test.js                                                        # F-FMM-50~53 (DB · 모델 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-menu-mention.spec.js    # F-FMM-01~08 (자체 스택)
```

자체 스택(`e2e/lib/localStack.js`, 회사 `folder-menu-mention`)에 가짜 모델과 가짜 deepagents를 붙인다. 가짜 에이전트는 「가나정밀 점검 자료 만들어 줘」를 받으면 프로젝트 폴더에 `설비점검/라인1/점검표.md` 등 파일 다섯 개를 폴더로 나눠 만든다. 등장하는 사람과 회사는 가상이다(윤가람 · 정하윤, 가나정밀).

| 스펙 시나리오 | 시험 |
|---|---|
| 태블릿 가로에서 길게 눌러 「언급하기」 | F-FMM-01 |
| 휴대폰에서 참여자가 「언급하기」 | F-FMM-02 |
| 컴퓨터의 오른쪽 클릭 · ⋯ · 오른쪽 목록 | F-FMM-03 · F-FMM-06 |
| 언급한 폴더 칩과 @사람을 함께 보낸다 | F-FMM-04 |
| 같은 폴더를 두 번 언급한다 | F-FMM-05 · F-FMM-50 |
| 메뉴가 열린 동안 방이 바뀌었다 | F-FMM-51 |
| 태블릿 가로에서 파일을 길게 눌러 「언급하기」 | F-FMM-07 |
| 컴퓨터에서 같은 파일을 여러 방법으로 넣어도 칩은 하나 | F-FMM-08 |
| 끌기와 같은 항목, 같은 파일은 하나 | F-FMM-52 · F-FMM-53 |

화면 사진(`results/`): `f-fmm-01-menu-tablet-1000.png` · `f-fmm-01-chip-tablet-1000.png`, `f-fmm-02-menu-phone-390.png` · `f-fmm-02-chip-phone-390.png`, `f-fmm-03-menu-dark-1280.png` · `f-fmm-03-chip-dark-1280.png`, `f-fmm-04-chip-person-tablet-1000.png` · `f-fmm-04-sheet-tablet-1000.png`, `f-fmm-05-one-chip-1280.png`, `f-fmm-06-list-chip-1680.png`, `f-fmm-07-file-menu-tablet-1000.png` · `f-fmm-07-file-chip-tablet-1000.png` · `f-fmm-07-file-sheet-tablet-1000.png`, `f-fmm-08-card-menu-1280.png` · `f-fmm-08-one-file-chip-1280.png`. 결과: `folder-menu-mention-unit.txt`(12/12) · `folder-menu-mention-e2e.txt`(8/8) · `folder-menu-mention-regress.txt`(이웃 묶음) · `folder-menu-mention-before.txt`(고치기 전 코드에서 F-FMM-01 실패).

시험하지 않은 사항:
- 실제 태블릿 기기(사파리 · 안드로이드 크롬)의 길게 누르기와 화면 자판 — Chromium 터치 에뮬레이션으로만 확인했다.
- 메뉴가 열린 동안 방이 바뀌는 경우 — 화면에서 재현할 방법이 없어 단위 F-FMM-51로만 확인했다.
- 읽기만 하는 작업본의 방에서 파일 메뉴에 「언급하기」가 표시되지 않는지 — 입력창 수(`app.composers`) 규칙만 있고 화면 시험은 없다.

## 산출물 「모두 내려받기」 · 파일 · 폴더 메뉴의 「내려받기」 (2026-12-10, 변경 `artifacts-download-all`)

```bash
cd server && node --test test/artifactsZip.test.js                                                      # ADA-U-01~06 · ADA-I-01~03 (개발 DB · 로컬 저장소)
cd e2e && ~/.claude/tools/lite/reclock.sh run ada -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifacts-download-all.spec.js   # F-ADA-01~07 (자체 스택)
```

자체 스택(`e2e/lib/localStack.js`, 회사 `artifacts-download-all`, 파일 하나 한도 `PRO_KEPT_FILE_MAX_MB=1`)에 가짜 모델과 가짜 deepagents를 붙인다. 가짜 에이전트는 「가나정밀 점검 자료 만들어 줘」를 받으면 프로젝트 폴더에 `설비점검/라인1/점검표.md` · `설비점검/라인2/점검표.md` 등 문서 다섯 개와 `현장 사진.png`를 만든다. 받은 zip 은 시험이 직접 풀어 경로 · 내용 · UTF-8 이름 표시를 확인한다. 등장하는 사람과 회사는 가상이다(윤가람 · 정하윤 · 문태오, 가나정밀).

| 스펙 시나리오 | 시험 |
|---|---|
| 휴대폰에서 「모두 내려받기」로 프로젝트 산출물 전체를 받는다 | F-ADA-01 · ADA-U-04 |
| 휴대폰에서 더미를 길게 눌러 모두 내려받는다 | F-ADA-02 |
| PC 에서 오른쪽 클릭 · 키보드 · 오른쪽 목록 | F-ADA-03 |
| 파일 하나 · 폴더 하나 내려받기 | F-ADA-04 · ADA-I-02 |
| 권한 밖 · 읽을 수 없는 파일 | F-ADA-05 · ADA-I-01 · ADA-I-02 · ADA-I-03 |
| 한도를 넘으면 까닭을 알린다 | F-ADA-06 · ADA-U-05 |
| 차례 · 같은 사람의 두 번째 요청 | F-ADA-07 · ADA-U-06 |
| 이름 규칙(file-download 와 같은 답) · 경로(폴더 보기와 같은 답) · 겹침 「(2)」 | ADA-U-01 · ADA-U-02 · ADA-U-03 |

화면 사진(`results/`): `f-ada-01-head-phone-390-light.png` · `-dark.png`(머리 줄), `f-ada-01-done-phone-390-light.png` · `-dark.png`(받은 뒤), `f-ada-02-pile-menu-phone-390.png`(더미 메뉴) · `f-ada-02-note-phone-390.png`(더미 옆 알림) · `f-ada-02-share-all-phone-390.png`(모두 공유 창이 화면 안), `f-ada-03-pile-menu-dark-1280.png` · `f-ada-03-note-dark-1280.png`, `f-ada-03-list-1680.png` · `f-ada-03-list-done-1680.png`, `f-ada-04-folder-menu-phone-390.png` · `f-ada-04-file-menu-phone-390.png` · `f-ada-04-card-menu-1280.png`, `f-ada-05-skipped-phone-390.png`, `f-ada-06-too-big-phone-390.png`, `f-ada-07-waiting-1280.png`. 고치기 전 코드의 실패는 `artifacts-download-all-before.txt`.

시험하지 않은 사항:
- 실제 휴대폰(안드로이드 Chrome · iOS Safari)과 데스크톱 앱(Electron)에서 파일로 저장되는지 — Chromium 의 다운로드 이벤트(새 창 없음)로만 확인했다. 저장 방법은 `file-download` 와 같은 blob + `<a download>` 이다.
- 200 MB 가까운 큰 zip 의 시간 · 메모리 — 한도 넘음(F-ADA-06)과 스트림 단위 시험만 했다.
- 서버가 실제로 바쁜 상태의 화면(F-ADA-07 은 첫 두 답을 네트워크에서 409 로 바꿔 흉내) — 서버의 409 busy · mine 은 ADA-U-06.
- 작업 공간에만 있는 카드 · 정리한 폴더에서 읽는 카드 · 휴지통 폴더의 카드를 zip 으로 받는 경우 — 읽는 곳을 고르는 규칙은 열기와 같지만 그 카드들로 만든 화면 시험은 없다.

## 태블릿 · PC의 산출물 상자는 머리 탭 줄까지 (2026-12-10, 변경 `artifact-popup-taller`)

```bash
cd server && node --test test/chatArtifacts.test.js     # APT-U-01~04 — 높이 · 열 · 넘침 · 창 단추 영역 계산
cd e2e && ~/.claude/tools/lite/reclock.sh run popup-taller -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifact-popup-taller.spec.js
```

| 시나리오 | 시험 |
|---|---|
| 태블릿 네 크기에서 21개가 스크롤 없이(1200×900 · 834×1194는 4열, 1024×768은 5열, 920×610은 6열) | F-APT-01 · APT-U-01 |
| 6열로도 넘치는 30개(920×610): 위 끝 8px · 넘친 만큼만 스크롤 · 「N개 · 모두 공유」 줄이 위에 붙음 | F-APT-02 · APT-U-02 |
| 5개: 부채꼴 · 내용 높이만큼의 상자 | F-APT-03 |
| 머리줄을 덮고, 손가락으로 누르면 상자만 닫힘 · 키보드로 고르면 그 화면 | F-APT-04 · 04b |
| 창 높이 · 내용이 바뀌면 다시 계산 | F-APT-05 · APT-U-03 |
| 프로젝트 방 · 대화 하나 화면 · PC 1280 · 1600 · 채팅 위 Home | F-APT-06 |
| 밤 테마 · 휴대폰 390 그대로 | F-APT-07 |
| 원칙을 읽는 화면 | F-APT-08 |
| 설치한 앱 · 데스크톱 앱의 창 단추 | F-APT-09 · APT-U-03 · 04 |
| 휴대폰을 옆으로 든 844×390 그대로 | F-APT-10 |

고치기 전 코드(origin/main dc8e519e)와 비교한 상자(산출물 21개):

| 화면 | 고치기 전: 높이 · 보이는 수 · 스크롤 | 고친 뒤: 높이 · 열 · 보이는 수 · 스크롤 |
|---|---|---|
| 1200×900 | 504px · 16개 · 있음 | 627px · 4열 · 21개 · 없음 |
| 1024×768 | 430px · 16개 · 있음 | 527px · 5열 · 21개 · 없음 |
| 920×610(녹화한 기기) | 342px · 12개(세 줄) · 있음 | 441px · 6열 · 21개 · 없음 |
| 834×1194 | 627px · 21개 · 없음 | 627px · 4열 · 21개 · 없음(그대로) |
| 휴대폰 390×844 | 473px · 폭 358 · 4열 | 같음 |

화면 사진(`results/`): `apt-01-{1200x900,1024x768,920x610,834x1194}.png`, `apt-02-920x610-top.png` · `apt-02-920x610-end.png` · `apt-02-{1200x900,834x1194}.png`, `apt-03-chat-fan.png` · `apt-03-room-5.png`, `apt-04-covers-bar.png` · `apt-04-closed.png`, `apt-05-1200x610.png` · `apt-05-more-files.png`, `apt-06-room-recent.png` · `apt-06-room-folders.png` · `apt-06-conv.png` · `apt-06-pc1280.png` · `apt-06-pc1600-list.png` · `apt-06-home-over-then-box.png`, `apt-07-dark-top.png` · `apt-07-dark-end.png` · `apt-07-phone.png`, `apt-08-plan.png` · `apt-08-plan-end.png`, `apt-09-{wco-right,desktop-left,wco-stack}.png`, `apt-10-sideways-chat.png` · `apt-10-sideways-plan.png`. 고치기 전 `apt-00-before-*`. 수치 `apt-*-metrics.json`, 출력 `apt-e2e.txt` · `apt-00-before-e2e.txt`.

시험하지 않은 사항:
- 실제 태블릿 기기(안드로이드 Chrome · iPad Safari)의 화면 자판 — 창 높이를 바꾸는 것(F-APT-05)과 보이는 영역의 위 끝 계산(APT-U-03)으로만 확인했다.
- 설치한 앱 · 데스크톱 앱의 실제 창 단추와 창 끌기 — `<html>` 표시와 CSS 변수로 흉내 내고, 끌기 영역은 계산된 스타일(`no-drag`)만 확인했다.

## 「모두 내려받기」 큰 묶음 — 서버가 임시 zip 을 만들고 브라우저가 서명 주소로 받는다 (2026-12-10, 변경 `download-all-large-fix`)

```bash
cd server && node --test test/artifactsZipJobs.test.js                                                  # DLF-U-01~08 · DLF-I-01 (개발 DB · 로컬 저장소 · HTTP)
cd e2e && ~/.claude/tools/lite/reclock.sh run dlf -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/download-all-large-fix.spec.js   # F-DLF-00~04 (자체 스택)
```

자체 스택(`e2e/lib/localStack.js`, 회사 `download-all-large-fix`)에 가짜 모델과 가짜 deepagents를 붙인다. 가짜 에이전트는 「가나정밀 교육 자료 만들어 줘」를 받으면 프로젝트 폴더에 문서 · 그림 · 자막 56개(폴더 여러 개)와 동영상 셋(무작위 바이트 45 · 45 · 44 MB)을 만들고 — 운영 사진의 「산출물 59개 · 동영상 셋」과 같은 규모 — 「영상 더 만들어」를 받으면 동영상 넷(각 45 MB)을 더한다(63개 · 314 MB). 받은 zip 은 시험이 풀어 파일마다 SHA-256 과 UTF-8 이름 표시를 확인한다. 페이지 메모리는 CDP `Runtime.getHeapUsage`(힙 + 배열 버퍼)로 잰다. 등장하는 사람과 회사는 가상이다(윤가람 · 정하윤 · 문태오, 가나정밀).

| 스펙 시나리오 | 시험 |
|---|---|
| 태블릿에서 동영상이 든 59개를 받는 도중 탭이 멈춰도 받아진다 | F-DLF-00 |
| 받는 도중 파일 하나가 사라져도 나머지는 받아진다 | F-DLF-01 · DLF-U-04 · DLF-I-01 |
| 휴대폰에서 수백 MB 를 받는다 | F-DLF-02 |
| 태블릿 · PC 에서 진행과 결과가 읽힌다 | F-DLF-03 |
| 서명 주소는 그 zip 하나만, 잠깐만 받는다 | F-DLF-04 · DLF-U-02 · DLF-I-01 |
| 여러 사람이 함께 받을 때 — 줄 · 임시 자리 · 정리 | DLF-U-06 · DLF-U-07 · DLF-U-08 |
| (수정) 권한 밖 · 읽을 수 없는 파일 · 한도 · 차례 | F-ADA-05 · 06 · 07 · DLF-U-03 · DLF-U-05 |

화면 사진(`results/`): `f-dlf-00-progress-tablet-1200.png` · `f-dlf-00-after-tablet-1200.png`(멈췄다 돌아온 뒤), `f-dlf-01-gone-phone-390.png`(「1개는 읽지 못해 뺐어요 · 지난주 메모.md」), `f-dlf-02-progress-phone-390-light.png` · `-dark.png` · `f-dlf-02-done-phone-390-light.png` · `-dark.png`, `f-dlf-03-progress-tablet-1200-dark.png` · `f-dlf-03-done-tablet-1200-dark.png` · `f-dlf-03-progress-pc-1280.png` · `f-dlf-03-done-pc-1280.png`. 고치기 전: `f-dlf-00-before-progress-tablet-1200.png` · `f-dlf-01-before-stuck-phone-390.png`, 기록 `download-all-large-fix-before.txt`.

시험하지 않은 사항:
- 실제 휴대폰 · 태블릿(안드로이드 Chrome 이 백그라운드 탭을 멈추거나 내릴 때, iOS Safari 의 `<a download>`)과 데스크톱 앱(Electron `will-download`) — Chromium 의 내려받기 이벤트로만 확인했다.
- 운영 경로(Cloudflare → process-gpt 게이트웨이 → Lite 웹 nginx)를 지나는 큰 내려받기와 이어 받기 — 설정만 읽었다(design.md 「운영 경로의 한도」).
- 서버가 여러 대일 때 — 지금 운영은 한 대다. 묶음 상태는 그 서버의 메모리, zip 은 그 서버의 임시 폴더에 있다(design.md 「여러 사용자 · 여러 대일 때」).
- 만료 시각이 지난 뒤의 410 은 화면 시험이 아니라 DLF-U-02 · DLF-I-01(시계를 앞당겨 정리)로 확인했다.
