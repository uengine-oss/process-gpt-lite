# 기록 — browser-download-names

브라우저 작업으로 받은 파일이 브라우저가 붙인 일반 이름(`download.pdf`)으로 저장되고, 오디오 카드 재생기의 「다운로드」로 받으면 저장소 키(UUID)가 파일 이름이 되던 결함이다.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/247 (feat/browser-download-names, 초안 → 검수 요청)
- 요청: 2026-12-09 09:30 채팅(휴대폰 녹화 37초). 자세한 내용은 `proposal.md`에 있다.
- 원인: 다운로드를 누르는 에이전트는 화면에서 항목 이름과 노트북 제목을 읽고 있었지만, `click` 도구에는 그 이름을 전달할 자리가 없었다. 브라우저가 붙인 이름에 확장자가 있으면 그대로 카드 이름이 됐다(12-01 규칙은 확장자 없는 `download`만 페이지 제목으로 바꿈). 오디오 재생기는 끝이 `<uuid>.m4a`인 저장소 주소를 사용했고, 저장소는 `download` 없는 요청에 `Content-Disposition`을 붙이지 않아 브라우저가 주소 끝부분을 파일 이름으로 썼다. 카드의 「내려받기」 단추는 이미 카드 이름으로 파일을 저장하고 있었다(#238). 자세한 내용은 `design.md`의 Context에 있다.

## 고치기 전 재현

이번 변경의 Playwright 시험을 고치기 전 코드(origin/main a8b9f232의 작업 트리 사본)에서 그대로 실행했다. 노트 스튜디오는 실제 NotebookLM 대신 만든 대역 사이트이며, 슬라이드는 `download.pdf`로, 오디오는 이름 없이 전달한다.

| 시험 | 고치기 전 결과 |
|---|---|
| F-BDN-01 · 02 (PC 1280 · 휴대폰 390) | 실패 — 카드 `["download.pdf", "가나정밀 공정 개선 노트 - 노트 스튜디오.m4a"]`(오디오는 탭 제목) |
| F-BDN-03 | 실패 — 01 · 02에서 만든 카드에 의존하는 시험이라 단독으로 실행하면 앞서 만든 카드가 없음 |
| F-BDN-04 | 실패 — 카드 이름은 같았지만 판정이 없었음 |
| F-BDN-05 | 실패 — 오디오 카드 재생기 「다운로드」로 저장된 이름 `9555bc68-6ee2-45bb-a78d-3a2bdbf5f9e0.m4a` |

출력 원문은 `openspec/specs/browser-handoff/e2e/results/bdn-before-1209.txt`에, 화면은 `bdn00-before-cards-1280.png` · `bdn00-before-cards-390.png`에 있다.

## 재생기의 다운로드가 따르는 것

Playwright(Chromium)로 브라우저 자체 재생기의 ⋮ › 「다운로드」를 실제로 누른 뒤(그림자 DOM을 CDP로 찾아 마우스 클릭 · 터치 탭) `download.suggestedFilename()`을 읽었다. 다른 출처에 있는 저장소 형식의 주소(끝 `<uuid>.m4a`)를 사용한 결과다.

| 재생 주소 | PC 1280 | 휴대폰 390 터치 |
|---|---|---|
| 그대로 | `<uuid>.m4a` | `<uuid>.m4a` |
| `title="<카드 이름>"`만 | `<uuid>.m4a` | `<uuid>.m4a` |
| `?download=<카드 이름>` | 카드 이름 | 카드 이름 |
| 둘 다 | 카드 이름 | 카드 이름 |

브라우저(휴대폰 모의 환경 포함)는 `Content-Disposition`을 따르며 `title`은 사용하지 않는다. 따라서 재생 주소에 `download=<카드 이름>`을 추가했다. 원문: `openspec/specs/file-download/e2e/results/bdn-player-download-names-1209.json`. 실기기 Android Chrome · iOS Safari에서는 확인하지 못했다.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/downloadNames.test.js` BDN-U-01~10 | 11/11 |
| 실제 모델 판정 `server/eval/downloadNames/measure.mjs` J-01~10 × 3(회사 게이트웨이의 빠른 모델) | 30/30 · 중앙값 1.2초 · 최대 2.7초(`bdn-judge-1209.json`) |
| Playwright `e2e/tests/feature/browser-download-names.spec.js` F-BDN-01~05(자체 스택 · 대역 노트 스튜디오 · 서버 브라우저는 실제 Chromium · 이음오피스 office-host · 모델과 deepagents는 대역) | 5/5. 고치기 전 코드에서는 5/5 실패(위) |
| `openspec validate browser-download-names --strict` · Mermaid 2/2 · `vite build` | 통과 |

화면 시험 캡처: `openspec/specs/browser-handoff/e2e/results/bdn01-1-cards-1280.png`(PC 카드) · `bdn02-1-cards-390.png`(휴대폰) · `bdn03-again-390-dark.png`(밤 · 「 (2)」) · `bdn04-own-name-1280.png`(사이트 고유 이름), `openspec/specs/file-download/e2e/results/bdn01-2-player-menu-1280.png` · `bdn02-2-player-menu-390.png`(재생기 메뉴) · `bdn01-3-pdf-downloaded-1280.png`(PDF 「내려받기」) · `bdn05-earlier-cards-1280.png`(고치기 전에 들어온 카드).

## 회귀

- 서버 단위 시험 전체(`node --test --test-concurrency=1 test/*.test.js`, `NODE_PATH`로 `word-extractor`): 3476개 중 통과 3369 · 실패 31 · 건너뜀 76. 실패 31개 중 15개는 `agentBrowser.integration`의 AB-I-04와 그 뒤의 연쇄 실패(`no stream #4`)였다. AB-I-04는 AB-I-01이 이미 「오디오 보고서.pdf」를 받은 방에서 같은 파일을 다시 받는 시험이며, 이번 변경으로 해당 카드 이름이 「오디오 보고서 (2).pdf」가 된다. 의도한 동작이므로 「 (2)」가 붙은 이름도 허용하도록 기대값을 수정했고, 이후 이 파일의 결과는 29/29다(origin/main에서도 29/29). 나머지 16개는 고치기 전 코드(origin/main a8b9f232)에서 같은 파일을 실행해도 동일한 이름의 시험이 실패한다: 불러올 때 실패하는 파일 10개(`backgroundColorStore` · `chatAgentPick` · `eventStream` · `legacyOffice` · `projectFolderRef` · `projectForkMining.integration` · `projectHandoverMining.integration` · `projectMining.integration` · `review` · `scheduleTenant.integration`), FFO-L3, PM-I-23, 「근거: 주인은 제목 · 원문을 …」, 「스킬 시험 단계(.skill-evals) …」(만료된 OpenAI 키), 「에이전트 연결: 일시 실패 …」, 「정리된 메일: 폴더의 사본 …」(개발 DB에 남은 같은 이름의 폴더). 이번 변경으로 새로 발생한 실패는 없다.
- Playwright 인접 시험 묶음(이 작업 트리에서 파일별로 실행 — 각 시험이 자체 스택을 띄움): `browser-download-names` 5/5 · `agent-browser` 20/20 · `file-download` 11/11 · `keep-file-name` 6/6 · `chat-media-preview` 8/11 · `mail-attachments` 7/15.
  - `chat-media-preview` F-MP-09 실패(F-MP-10 · 11은 직렬 실행이라 실행되지 않음): 화면이 요청한 주소에 「tiff」가 없어야 하는데, 이 PC의 공용 `node_modules` 경로(`…/process-gpt-lite-tiff/node_modules/…`)가 이 조건에 걸린다. origin/main에서도 같은 출력으로 실패한다.
  - `mail-attachments` F-MA-07 실패(뒤 7개는 실행되지 않음): 엑셀 편집기에 「통합 문서를 모두 로드했습니다」 대신 「…을(를) 스트리밍하는 중」이 표시된 상태에서 제한 시간이 지났다. origin/main에서도 같은 문구가 표시된 상태로 F-MA-08이 실패한다(편집기 로딩 시간에 따라 실패하는 시험이 달라짐). 이번 변경은 메일 · 이음오피스 코드를 수정하지 않는다.
  - 여섯 파일을 한 번에 실행한 회차에서는 F-AB-05(밤) · F-BDN-01 · F-FD-06(밤) · F-MP-01 · F-MA-01도 실패했지만, 파일별로 실행하면 통과한다(한 프로세스에서 여러 스택이 겹친 영향).
- `vite build` 통과.

## 실제로 사용한 것

- 실제: 이 브랜치의 Lite 서버와 화면, 서버 브라우저(실제 Chromium)의 내려받기, 개발 DB와 저장소, 이음오피스 PDF 편집기, 브라우저 자체 재생기의 ⋮ › 「다운로드」, 이름 판정에 사용한 실제 모델(J-01~10 · 데모).
- 대역: 노트 스튜디오(가상의 노트북 — `server/test/fixtures/noteStudio.mjs`), 브라우저 에이전트의 동작 · 계획 · 그 밖의 판정(클릭이 수행하는 작업 등), 에이전트 서비스(deepagents). 화면 시험의 이름 판정도 대역이며, 사이트 이름이 `download…`로 시작하면 에이전트 이름을 선택한다.

## stall-card-after-10min과 겹치는 곳

- `server/lib/browser.js`: stall-card(작업 트리 `process-gpt-lite-stall-card-after-10min`, 작업 중에는 PR이 없었고 지금은 #246)는 `WAIT` 뒤의 새 상수 · `drive`의 동작 분기 · `phase` · `waitForPage` · `vaultFirstOnWall` · `signInTurn` · `waitForUser`를 수정한다. 이번 변경은 import 두 줄, `TOOLS`의 `export` · click 줄 · required 목록, `keepDownload` · `keepDownloadFor`, `doAct`의 click(누르기 직전 한 줄), 작업 끝의 `downloadsKept` 대기만 수정한다. 수정한 줄이 맞닿는 곳은 없다(`WAIT` 뒤 삽입 부분과 `TOOLS` 사이에 변경되지 않은 줄 두 줄이 있음). 이번 변경은 `browserSteps.js` · `TaskCard.vue`를 수정하지 않는다.
- 실제 병합 확인(12-09, `git merge-tree`): #246(stall-card)과는 `server/lib/browser.js`가 저절로 합쳐지고 `e2e/README.md`만 충돌한다. #245(header-tabs)와는 `CHANGELOG.md` · `e2e/README.md`가 충돌한다. 두 곳 모두 같은 자리에 더한 글이라 모두 남기면 된다.
- `CHANGELOG.md` · `e2e/README.md`: §150 header-tabs · §151 stall-card · §152 이번 변경이 같은 위치(「### 수정」 맨 위, 카탈로그 끝, 「단계별 시험 수」)에 내용을 추가하므로 텍스트 충돌이 발생한다. 모두 유지하면 된다.

## 영상

- 데모(대역 — 노트 스튜디오는 실제 NotebookLM 대신 만든 시연용 사이트이며, 브라우저 에이전트의 동작 · 계획 · 그 밖의 판정과 에이전트 서비스(deepagents)는 대역. Lite 서버 두 벌 · 화면 · 서버 브라우저(Chromium) · 개발 DB · 저장소 · 브라우저의 내려받기는 실제이며, 파일 이름 판정에는 실제 모델(회사 게이트웨이의 빠른 모델)을 사용): https://youtu.be/TyiTTRuy9bA (1:22, 일부 공개). 같은 요청을 고치기 전 코드(origin/main a8b9f232)와 고친 코드에 각각 보냈다. 고치기 전에는 카드 이름이 「download.pdf」 · 「가나정밀 공정 개선 노트 - 노트 스튜디오.m4a」였고, 오디오 재생기 ⋮ › 「다운로드」로 저장된 이름은 `aced227a-….m4a`였다. 고친 뒤에는 카드 이름이 「가나정밀 공정 개선 노트 - 슬라이드 자료.pdf」 · 「… - 오디오 오버뷰.m4a」였고, 저장된 이름도 카드 이름과 같았다. 휴대폰 390(밤)에서 한 번 더 받으면 「… (2).pdf」 · 「… (2).m4a」가 됐고, 카드에도 「 (2)」가 표시됐으며, 탭해서 저장한 이름도 카드 이름과 같았다.
- 구현 설명: https://youtu.be/boxN25BWtIU (2:58, 일부 공개). 휴대폰 녹화에 나타난 문제(그림으로 재구성), 원인 세 가지, 구성(`lib/downloadNames.js`와 이를 사용하는 곳), 이름을 정하는 순서(이름은 에이전트가 짓고 모델이 선택), 결정한 사항과 예상과 달랐던 점, 재생기 「다운로드」 측정표, 시험 사진, 시험 표, 확인하지 않은 사항을 담았다.
- 스펙 증거: `openspec/specs/browser-handoff/e2e/results/download-names-demo-ko-frame-01~06.webp`(01 · 02는 고치기 전 카드와 UUID 저장 이름, 03 · 04는 고친 뒤 카드와 카드 이름으로 저장한 결과, 05 · 06은 휴대폰 밤 화면의 「 (2)」와 저장 이름)
- 데모 버전(rec/run.json): Lite 1b3efff1 · 고치기 전 a8b9f232 · 포트 9261/5661 · 9262/5662 · 대역 9266~9268 · 실제 판정 9269 · 실제 모델 판정 4번 모두 에이전트 이름 선택(0.98, 약 1초) · 저장된 이름 세 번 확인 · 페이지 오류 0 · 삭제 후 남은 행 0
- 제작 파일: 두 편 모두 업로드하고 링크(oEmbed 200)를 확인한 뒤 지웠다(video-brief 8번 — 드라이브로 옮기지 않음). `pgpt-pro/demo/product/download-names-demo-ko/` · `pgpt-pro/demo/product/download-names-explain-ko/` · `pgpt-pro/demo/explain/`의 `diagrams/download-names-ko-*.html` · `extra/download-names-ko-*.png` · `narration/download-names-ko/` · `preview/download-names-ko/` · `out/00-download-names-ko.*` · `scripts/download-names-ko.json` 합계 118MB, 녹화용 빌드 · 사본(scratchpad 17MB, vite build 6MB)과 고치기 전 코드의 작업 트리(431MB, `git worktree remove`). git이 추적하는 시험 사진 · 장면 · 기록은 남겼다.

## 사람이 확인할 것

- 운영 환경의 실제 NotebookLM 작업: 브라우저 에이전트가 「다운로드」를 누를 때 `file_name`을 전달하는지(작업 기록 `download_name` 줄의 `by` · `judged`), 카드 이름이 무엇인지 확인한다.
- 실기기 휴대폰(Android Chrome · iOS Safari)에서 오디오 카드 재생기의 「다운로드」로 저장되는 이름과 재생 여부를 확인한다.

## 검수 요청

- 검수 요청 · 2026-12-09 11:36
