# NotebookLM 조사 문서 속 주소를 비서가 직접 소스로 — 작업 기록

2026-12-19 23:14 휴대폰 녹화(1분 31초)의 지적을 기준으로 구현했다. 녹화 원본 · 장면 사진은 change 첨부(드라이브 「작업 요청 첨부/notebooklm-sources-from-project-docs」)에만 두고 저장소에는 넣지 않았다.

## 원인

- 브라우저 작업(서버 Chromium · 내 PC 브라우저)이 프로젝트 파일에 닿는 길은 바이트를 페이지의 파일 칸에 넘기는 것뿐이었다. 길은 셋이다: 작업의 파일 · `pick_file` · `save_pdf` → 서버 사본 → `attach_file`. 파일의 글을 읽어 모델에 주는 도구는 없었다. 그래서 「보고서 속 URL 을 넣어」라는 말에 모델은 사람에게 붙여넣기를 부탁했다.
- 계획 쪽에서는 `browser_task` 설명이 이 대화의 파일을 「올리기 위해서만」 `files`로 주라고 했다. NotebookLM 스킬도 링크와 파일만 알았다. 그래서 에이전트는 조사 보고서 MD를 올릴 파일로 넘겼다(첫 잘못). 바로잡는 말은 기다리던 브라우저 작업으로 갔지만, 그 작업은 문서를 읽을 수 없었다.
- 내 PC CLI(Claude Code · Codex)가 데스크톱 앱 MCP로 모는 브라우저는 CLI가 PC에서 파일을 직접 읽으므로 해당하지 않는다.

## 고친 것

- 브라우저 작업의 도구 `read_links`: 서버가 이 대화의 문서를 그 사람으로 읽는다. 링크 · `<주소>` · 참조 정의 · 각주 · 표의 칸 · 본문 주소를 형태로 찾고 각 주소의 자리를 붙인다. 어떤 주소가 일에 필요한지와 이름은 모델이 번호로 고르고, 그 결과를 작업에 준다. 문서는 올리지 않는다.
- 사람에게 「문서에 있을 수 있는 내용(주소 · 목록 · 글)을 붙여 넣어 달라」고 묻기 전에, 그 작업이 아직 문서를 보지 않았으면 판정으로 한 번 막고 `read_links`를 먼저 하게 한다.
- `browser_task` 설명과 NotebookLM 스킬: 문서 속 주소가 필요한 일은 문서를 `files`에 넣지 않고 목표에 적는다. 파일과 주소 가운데서는 사람의 말 → 사람의 방식 → 문서의 성격 순으로 고른다. 문서에서 읽은 주소가 들어가지 않으면 건너뛰고 끝에 알린다.

## 맞물리는 change

- `lite/person-habits-across-projects`(다른 에이전트 진행 중): 「말이 없으면 사람의 습관」에 쓰는 자료(`[내가 다른 프로젝트에서 쓰는 방식]`, 다른 프로젝트의 브라우저 습관)는 그 change가 만든다. 이 change는 그 자료를 읽는 순서만 도구 설명 · 스킬에 적었다. 코드 의존은 없다.
- 같은 파일은 `server/lib/browser.js` 하나다. 그 change는 `leaveGate`의 출처 문구를 고치고, 이 change는 도구 목록 · 첫 메시지 · 한 일 줄 · 도구 실행 · `need_user` 앞 확인 · 새 함수를 고친다. 서로 다른 덩어리다. 그 가지는 건드리지 않았다.
- `lite/browser-downloaded-file-followup`(검수 대기, 미병합): `pick_file`을 바꾼다. 이 change는 `pick_file`을 고치지 않고 그 옆에 새 함수를 두었다. 그 change가 병합되면 「이번 실행이 막 만든 파일」도 `read_links` 후보에 넣을 수 있다(이번 범위 밖).

## 로컬 검증
- 검증 · 2026-12-19 23:50 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 23:54 · 단계 A+B · 통과 (verify.md)

- 단위 시험 `server/test/fileLinks.test.js` FL-01~FL-10 — 10건 통과(2026-12-19 23:58, 판정 · 모델은 대역 함수). 기존 `browser-pdf-upload` 9 · `browser-queue-review` 6 · `officeOpen` 11 · `agentBrowserGuard` 8 도 통과. `browser-files` BQ-F-06 의 출처 영문 기대값 실패와 `webEvidence`(이 맥에 `marked` 없음)는 이 change 와 무관하게 main 에서도 같다(이 change 는 `browserFiles.js` 를 고치지 않음).
- 실제 Lite 화면 시험 `e2e/tests/feature/notebooklm-sources-from-project-docs.spec.js`(세계 `e2e/lib/notebookSourcesWorld.js` — 데모와 같음): 이 작업 트리의 BFF + Vite, 윤가람(가상)의 채팅에 AI 가 만든 「03_표준비교_조사보고서.md」 카드(작업 공간의 실제 파일) → 「앞서 조사한 보고서에 나온 교재들을 NotebookLM 에 하나씩 넣어서 학습 노트북 만들어 줘」 → 대역 deepagents 가 `/mcp/browser` browser_task(목표에 보고서 이름, files 없음) → BFF 의 실제 Chromium 이 대역 NotebookLM(127.0.0.1)에서 작업.
  - 대역 브라우저 모델은 녹화처럼 먼저 need_user 로 붙여넣기를 부탁 → 서버 판정(대역)이 막고 「read_links 먼저」 → read_links 가 보고서를 실제로 읽어 후보를 찾음(표 · 본문 · 각주 · 코드 · 그림 자리가 모델 입력에 있음을 단언) → 대역 고르기 모델이 교재 6개 → 하나씩 「웹사이트」로 넣음 → 사내 강의 노트(edu.gana.example)는 「가져올 수 없음」 → 건너뜀 → 5개 들어감 → 작업 done · 한 일에 「「03_표준비교_조사보고서.md」에서 주소 6개 읽기」, need_user 는 한 일에 없음 → 에이전트 답에 건너뛴 주소. 채팅에 choice 카드 0, 「붙여넣어 주시면」 0.
  - 결과: 2026-12-20 F-NLS-01(PC 1280 밝은) · F-NLS-02(휴대폰 390 밤) 2건 통과(29.7초, `reclock.sh run nls`). 사진 `openspec/specs/browser-handoff/e2e/results/nls01-1-reading.png` ~ `nls01-3-done.png`, `nls02-*.png` — 직접 열어 봄(넘침 · 가림 없음).
  - 시험 환경: 이 작업 트리의 `server/node_modules`(→ pgpt-pro)에 `word-extractor` 등이 없어, 시험 · 녹화 중에만 `NODE_PATH` 로 의존성을 갖춘 다른 설치를 더했다(커밋에 없음).
- 하지 않은 것: 실제 NotebookLM · 실제 deepagents · 내 PC 브라우저 화면(같은 서버 도구지만 화면 시험은 서버 Chromium 만) · 실제 모델 평가(`server/eval/fileLinks/measure.mjs` — 오케스트레이터가 실행: `cd server && FL_EVAL_ENV=<.env> node eval/fileLinks/measure.mjs --n 3`).
- 검증 · 2026-12-20 00:06 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(대역 — 에이전트(deepagents) · NotebookLM 화면 · 브라우저 모델 · 주소 고르기 모델 · 판정은 시험용, 화면 · 서버 · 서버 Chromium · DB · 보고서 읽기 · 주소 찾기 · 붙여넣기 질문 막기는 실제 코드, 실제 NotebookLM 에는 넣지 않음): https://youtu.be/5YuAiZO2ghQ (1:15, 일부 공개, 가로 1920×1080). 로그인한 실제 Lite 채팅에 AI 가 만든 「03_표준비교_조사보고서.md」 → 「앞서 조사한 보고서에 나온 교재들을 NotebookLM 에 하나씩 넣어서 학습 노트북 만들어 줘」 → 계획 카드 · 작업 카드 → 펼친 작업 화면에서 대역 NotebookLM 에 교재가 하나씩 들어가고 사내 강의 노트는 「가져올 수 없음」 → 에이전트 답에 넣은 교재 5개와 건너뛴 주소. 나레이션은 로컬 Qwen3-TTS(목소리 복제).
- 구현 설명: https://youtu.be/-chY-To8GDU (2:20, 일부 공개). 문제(녹화를 슬라이드로) → 원인 두 갈래 → 구성 → 판단 순서 → 보고서에서 주소를 찾는 모양 → 새로 정한 것 · 독립 검토에서 고친 것 → 실제 화면(F-NLS-01 사진) → 시험 · 하지 않은 것 → 검수 포인트. 나레이션은 로컬 Qwen3-TTS.
- 원본 폴더: `pgpt-pro/demo/product/notebooklm-sources-from-project-docs-demo-ko/`(record.mjs — 세계는 시험과 같은 `e2e/lib/notebookSourcesWorld.js`, 화면은 `vite build` → `vite preview` 고정, rec.mjs 는 .env 를 읽어 쓰지 않음) · `pgpt-pro/demo/explain/`(slug `nls-ko`).
- 장면 사진: `openspec/specs/browser-handoff/e2e/results/notebooklm-sources-from-project-docs-demo-ko-frame-01~04.webp`(요청 · 읽기 · 건너뜀 · 답), 시험 사진은 `nls0*-*.png`.
- 데모 판(rec/run.json): 대역 NotebookLM 이 받은 주소 6개(문서 순서, edu.gana.example 만 실패) · 브라우저 동작 need_user(서버가 막음) → read_links → 소스 추가 · 웹사이트 · 입력 · 삽입 반복 → finish · choice 카드 0. 데모 계정 행은 지웠다.
- 검증 · 2026-12-20 00:17 · 단계 A+B · 통과 (verify.md)

- 제작 파일 삭제 · 2026-12-20 00:21 · 지운 곳 10곳 · 약 87MB — `pgpt-pro/demo/product/notebooklm-sources-from-project-docs-demo-ko/`(녹화 · 편집 · 나레이션 · 최종본), `pgpt-pro/demo/explain/` 의 `diagrams/nls-ko-*.html` · `extra/nls-ko-*.png` · `narration/nls-ko/` · `preview/nls-ko/` · `out/00-nls-ko.*` · `scripts/nls-ko.json`, 녹화용 빌드 · 업로드 기록 사본(scratch), 이 작업 트리의 시험 보고 폴더(`e2e/reports`, git 제외), 임시 브라우저 프로필. 두 링크 모두 oEmbed 200 · 일부 공개를 확인하고 링크를 push 한 뒤 지웠다. git 이 추적하는 시험 사진 · 장면 사진은 남겼다.

## 검수 요청

- 검수 요청 · 2026-12-20 00:21
