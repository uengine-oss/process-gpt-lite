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
| 휴대폰에서 계획을 읽는다(「산출물 · 계획」 · 계획 카드 · 상자 안의 계획 · 긴 항목은 줄바꿈 · 「‹ 산출물 19」 · 「고치기 · 바뀐 기록」 → 계획 시트, 밝은 · 어두운) | F-SPL-01 · AS-U-07 · AS-U-08 |
| PC 1280 · 1600(입력창 옆 더미, 키보드 초점 이동, Esc, 1600 의 오른쪽 목록 맨 위 「프로젝트 계획」 → 시트, 밝은 · 어두운) | F-SPL-02 |
| 채팅의 더미는 그대로(「산출물」, 부채꼴, 계획 카드 없음 — 휴대폰 · PC) | F-SPL-03 · AS-U-07 |
| 영어 화면(「Outputs · Plan」 · 칸 이름 · 「Edit · History」, 이 기능의 말이 번역 사전에서 빠지지 않음) | F-SPL-04 |
| PC 에서 오른쪽 클릭(사람 아이콘 없음 · 「⋯」 · 「모두 공유」 그대로, 더미의 파일 · 소리 카드 · 묶은 카드 줄 · 1600 목록의 행 → 같은 메뉴 → 「팀원에게 공유」 창, 상자는 닫힘, Shift+F10 · 첫 항목 초점 · Esc 로 초점 돌아옴) | F-SPL-05 |
| 휴대폰에서 길게 누르기(사람 아이콘 없음, 글자 선택 · 파일 열림 없이 아래 시트의 메뉴 → 「팀원에게 공유」 창, 더미의 파일 · 소리 카드 · 묶은 카드 줄, 어두운 · 밝은) | F-SPL-06 |

예전 공유 단추를 누르던 시험은 메뉴로 바꿨다: F-AS-02(문서로 남기기 — 카드의 메뉴에 「팀원에게 공유」), F-AS-03(목록의 행 — 오른쪽 클릭), F-WF-01 · 02(묶은 카드 줄에 공유 단추 없음, 메뉴에 「팀원에게 공유」), F-PP-03(공유 창의 얼굴 — 카드의 메뉴로 엶), F-CM-02(주석만), 에이전트 시험 `share-worktree.spec.js`(카드를 오른쪽 클릭 → 「팀원에게 공유」, 이번에는 돌리지 않음 — 실제 모델 필요).

결과: `results/stack-plan-share-menu.txt`.
- 화면(`results/f-spl-*.png`)
  - `f-spl-01-phone-pile-<테마>.png` · `f-spl-01-phone-box-<테마>.png` · `f-spl-01-phone-plan-<테마>.png` · `f-spl-01-phone-plan-end-<테마>.png` · `f-spl-01-phone-sheet-<테마>.png`: 휴대폰의 접힌 더미(「산출물 · 계획」), 계획 카드와 격자, 상자 안의 계획(처음 · 끝), 「고치기 · 바뀐 기록」으로 연 시트
  - `f-spl-02-desk-pile-<테마>.png` · `f-spl-02-desk-box-<테마>.png` · `f-spl-02-desk-plan-<테마>.png` · `f-spl-02-wide-list-<테마>.png` · `f-spl-02-wide-sheet-<테마>.png`: PC 1280 의 더미 · 상자 · 계획(키보드 초점), 1600 의 목록 맨 위 계획 줄과 시트
  - `f-spl-03-chat-fan-<phone|desk>.png`: 채팅의 더미(「산출물」, 부채꼴)
  - `f-spl-04-phone-plan-english.png`: 영어 화면의 계획
  - `f-spl-05-desk-cards-no-icons.png` · `f-spl-05-desk-no-icons.png` · `f-spl-05-desk-tile-menu.png` · `f-spl-05-desk-picker.png` · `f-spl-05-wide-row-menu-dark.png`: PC 의 사람 아이콘 없는 카드 · 더미, 오른쪽 클릭 메뉴, 공유 창, 1600 목록 행의 메뉴(어두운)
  - `f-spl-06-phone-no-icons-<테마>.png` · `f-spl-06-phone-tile-menu-<테마>.png` · `f-spl-06-phone-picker-<테마>.png` · `f-spl-06-phone-card-picker-<card|row>-light.png`: 휴대폰의 사람 아이콘 없는 격자, 길게 누른 메뉴, 공유 창

결정:
- 계획은 탭이 아니라 파일 위의 카드로 두었다. 사용자는 「같이 볼 수 있을 것 같아」라고 했으므로, 펼치면 목적과 파일이 한 화면에 함께 보이고 카드를 누르면 같은 상자 안에서 계획 전체를 읽는다. 계획이 있으면 파일이 몇 개여도 상자로 펼친다(부채꼴에는 카드를 둘 자리가 없다).
- 상자 안의 계획은 읽기 전용이다. 시트의 한 줄 입력 칸은 휴대폰에서 긴 항목을 잘라 보여서 읽기 어렵다. 고치기 · 바뀐 기록 · 되돌리기는 예전처럼 계획 시트에서만 한다(「고치기 · 바뀐 기록」이 시트를 연다).
- 계획은 방의 계획 칩(`ProjectNote.vue`)이 읽어 둔 것을 `app.plans`로 함께 쓴다. 요청이 늘지 않고, 계획이 바뀌면(`projectNote` 이벤트) 칩과 더미가 함께 바뀐다.
- 파일이 없는 방에는 예전처럼 더미가 없다. 그런 방은 대화가 짧아 방 맨 위의 계획 칩이 보인다.
- 오른쪽 목록은 머리 「산출물 19」를 그대로 두고 그 아래에 계획 줄만 넣었다. 목록의 계획 줄은 시트를 바로 연다(넓은 화면에서는 시트가 가운데 대화 상자라 읽을 자리가 넉넉하다). 접은 띠에는 넣지 않았다.
- 공유: 「모두 공유」(글자 단추, 여러 파일을 한 번에)는 사람 아이콘이 아니므로 그대로 두었다. 문서 편집기 머리의 「공유」 단추(열린 문서 자체의 단추)도 그대로다. 메뉴는 채팅 카드의 메뉴(`FileCardMenu.vue`)를 그대로 써서, 더미 · 목록의 파일에도 「폴더에 정리」가 함께 나온다. 폴더 판정은 메뉴를 열 때 그 파일 하나만 묻는다(이미 판정이 있으면 묻지 않음).
- 키보드: 길게 누르기 · 오른쪽 클릭과 같은 지시자(`holdMenu.js`)가 이제 Shift+F10 · 메뉴 키도 받는다. 맥의 브라우저는 이 키에 메뉴를 열지 않아서 지시자가 직접 연다. 채팅 카드 · 대화 목록 · 대화 막대처럼 같은 지시자를 쓰는 곳도 이 키로 메뉴가 열린다.

시험하지 않은 것:
- 다른 사람의 프로젝트 방(계획을 읽을 수 없어 「산출물」 그대로 — AS-U-07 의 순수 규칙으로만 확인). 시험 화면에서는 남의 방을 열 수 없다.
- 프로젝트 안의 주제 화면(/projects/:id/t/:주제) — 같은 계획을 쓰는 것은 AS-U-07 로만 확인.
- 윈도의 메뉴 키(브라우저가 contextmenu 도 보낸다 — 한 번만 열리도록 막았지만 맥에서만 돌렸다).
