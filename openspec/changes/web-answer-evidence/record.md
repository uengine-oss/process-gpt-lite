# 기록 — web-answer-evidence

내장 브라우저로 웹을 조사한 답이 글과 목록뿐이라 평면적으로 보이던 것을, 한눈에 보는 요약 · 항목 카드(화면 일부 사진 · 값 · 근거 한 줄 · 출처 링크) · 참고 자료로 표시하도록 했다. 맛집뿐 아니라 브라우저로 조사한 모든 답에 같은 규칙을 적용한다(「일반화하여 작업해야함」). 답 안의 「11~20시」 · 「4~5분」 같은 범위 표시가 취소선으로 표시되던 결함도 고쳤다.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/254 (feat/web-answer-evidence, 초안 → 검수 요청)
- 요청: 2026-12-09 PC 화면 녹화(39초) + 「일반화하여 작업해야함.」 자세한 내용은 `proposal.md`.
- 원인: 브라우저 에이전트는 화면(가게 사진 · 메뉴판 · 평점)을 보고 있었지만, 남길 곳은 `note`(글)뿐이었고 어떤 페이지를 열었는지도 모아 두지 않았다. 답을 쓰는 에이전트(deepagents)는 글로 된 결과만 받았고, 답 메시지에도 카드를 붙일 곳이 없었다. 물결표는 marked(GFM)가 `~하나~`도 취소선으로 해석했다. 자세한 내용은 `design.md`의 Context.

## 근거를 모으는 방식 — 누가 무엇을 고르나

- **고르는 것은 모델.** 브라우저 에이전트의 새 도구 `keep_evidence`로 현재 화면의 페이지에서 답의 근거가 되는 항목을 남긴다(이름 · 값 · 근거 한 줄 · 그 항목이 보이는 화면 영역 — 번호가 붙은 요소 `i` 또는 화면 비율 `box`). 같은 페이지의 여러 항목을 한 번에 남기며, 한 작업에 6개까지. 「조사형인지」 · 「무엇이 근거인지」를 판별하는 정규식 · 낱말 목록은 코드에 없다 — 시스템 지시 한 줄이 「찾기 · 비교 · 추천 · 확인하는 목표라면」 남기라고 할 뿐이다.
- **서버가 하는 일은 세 가지.** ① 출처 = 해당 항목을 남길 때 화면에 있던 페이지(모델은 주소를 주지 않음) ② 해당 부분을 현재 화면에서 잘라 작은 JPEG로 만듦(최대 960×420 · 화면의 40% · 90KB, 작은 요소는 주변까지 포함해 320×160으로 키움) ③ 값마다 해당 페이지의 글에 같은 글자가 있는지 대조(뜻이 아니라 글자 — 없으면 지우지 않고 「출처에 없음」으로 표시).
- 같은 페이지에서 같은 이름의 항목을 다시 남기면 앞의 항목을 바꾼다(실제 모델 1회차에서 같은 항목을 세 번 남긴 것을 보고 추가함).
- 사용자 PC의 브라우저(데스크톱 앱)에서 실행되는 작업은 그림 없이 값 · 출처만 남긴다.

## 답의 모양

- 답 글 = 에이전트가 쓴 한눈에 보는 요약. 결과에는 그림을 제외한 근거가 들어가고(`evidence` · `sources`), 「카드가 값 · 그림 · 링크를 보여 주니 요약부터 짧게, 출처에 없는 값은 사실처럼 쓰지 말 것」이라는 `evidence_note`가 함께 전달된다.
- 그 결과를 받은 턴의 답 메시지에 `content.evidence = { items, sources }`가 붙고, 화면(`EvidenceCards.vue`)은 답 글 아래에 「근거 · N개 · M곳에서」 · 카드 · 「참고 자료」를 표시한다. 카드 사진을 누르면 앱의 사진 보기에서 크게 표시(Esc로 닫힘). PC는 두 장씩, 560px 미만(휴대폰)은 한 장씩. 밝은 테마 · 밤 테마.
- 근거를 남기지 않은 브라우저 답은 지금처럼 글로 표시. 그림은 답 메시지 안에만 표시 — 대화의 산출물 목록 · 파일 카드에는 들어가지 않는다. 카드는 답 하나에 8개, 그림은 합계 약 480KB.

## 출처 원칙

- 카드의 출처와 참고 자료는 작업 중 실제로 화면에 띄운 웹 페이지만 포함(서버가 매 턴 기록하며, 근거가 나온 페이지부터 8개까지).
- 화면에 없던 값: 카드에서 「출처에 없음」으로 표시하고 에이전트에게도 알린다. 빼지 않는 이유 — 그림 속에만 있는 값(메뉴판이 그림인 가게)은 글에서 보이지 않을 수 있고, 사람이 사진과 대조할 수 있다(design 결정 3).

## 범위 표시

- `src/markdownCjk.js`의 `doubleTildeOnly` — marked의 `del` 토크나이저를 덮어써서 `~~`로 시작할 때만 취소선 적용. `safeMarkdown`(답 · 문서 미리 보기 등 16곳)과 `gradeKit.js`(공개 등급 화면)에 적용된다. 메신저 · Home 알림은 Markdown을 표시하지 않아 바꿀 것이 없다.

## 수정 전 재현

이 change의 Playwright 시험을 수정 전 코드(origin/main 5804c1ee의 작업 트리 사본)에서 그대로 실행했다.

| 시험 | 수정 전 결과 |
|---|---|
| F-WAE-01 | 실패 — 답 글 「… 평일 1120시에만 열고 걸어서 45분이에요 …」(「11~20시 … 4~5분」 사이가 `<del>`), 카드 없음 |
| F-WAE-04 | 실패 — `[data-test="evidence-card"]` 기대 3 · 실제 0(글만 표시) |
| F-WAE-06 | 실패 — `<p>평일 11<del>20시에만 열고, 걸어서 4</del>5분이에요. 월~금 · <del>지난 메뉴</del></p>` |

출력: `openspec/specs/web-answer-evidence/e2e/results/wae-before-1209.txt`, 화면: `wae-00-before-lunch-pc.png` · `wae-00-before-compare-pc.png`.

## 시간 · 비용

같은 조사(「경복궁이랑 창덕궁 중에 어디를 먼저 가 볼지 … 비교해 줘」 → 한국어 위키백과)를 실제 모델에서 근거 기능을 켠 상태와 끈 상태로 실행해 작업 기록(`pro_run_journal`의 end 줄)을 비교했다(F-WAE-07, `openspec/specs/web-answer-evidence/e2e/results/f-wae-07-measure.json`). 모델 호출은 브라우저 에이전트의 호출만 집계(계획 · 판정 호출 제외).

| 실행 | 시간 | 동작 | 모델 호출 | `keep_evidence` | 근거 · 사진 | 출처에 없음 |
|---|---|---|---|---|---|---|
| 켬 1 · v1 최초 구현 | 84.3초 | 9 | 10 | 4 | 4 · 3(44×28 · 312×29) | 9 |
| 켬 2 · v2 교체 · 확대 · 값 한 조각 | 68.0초 | 10 | 11 | 3 | 4 · 0 | 0 |
| 켬 3 · v3 그림 영역 설명 | 160.7초 | 35 | 36 | **19** | 2 · 0 | 0 |
| 켬 4 · v3 | 107.6초 | 14 | 15 | 4 | 6 · 2 | 0 |
| 켬 5 · v4 한 페이지당 세 번 · 새 항목만 진척으로 인정 · 8px | 50.8초 | 6 | 7 | 2 | 6 · 2 | 6 |
| 켬 6 · v4 | 101.0초 | 14 | 15 | 3 | 2 · 2 | 0 |
| 끔 1 | 48.9초 | 5 | 6 | — | — | — |
| 끔 2 | 75.3초 | 14 | 15 | — | — | — |
| 끔 3 | 40.7초 | 7 | 8 | — | — | — |

- 현재 버전(v4) 평균: 켬 75.9초 · 동작 10 · 모델 호출 11, 끔 55.0초 · 8.7 · 9.7. 근거를 남기는 호출 한 번은 대략 동작 한 번에 해당한다(모델 5~8초 — 화면 사진과 스냅숏을 다시 보냄). 같은 조사도 모델이 선택한 경로(검색어 오타로 「창득궁」 · 「창카궁」을 연 실행)에 따라 40~100초로 달라져, 실행 횟수가 적은 이번 측정은 대략적인 규모를 보여 준다.
- 측정에서 확인한 점과 수정한 점: 1회차는 링크 · 제목 같은 작은 요소를 골라 44×28 그림이 나왔다 → 작은 요소는 주변까지 포함해 320×160으로 확대. 1회차는 「출처에 없음」을 고치려고 같은 항목을 세 번 남겼다 → 같은 페이지 · 같은 이름의 항목은 교체하고, 값은 페이지 글의 한 조각씩 남기도록 설명. 2회차는 그림 없이 남겼다 → 그림 영역을 지정하도록 설명. 3회차는 그 설명을 추가한 뒤 그림이 나오지 않는다는 이유로(위키백과의 글자 링크는 높이 17px — 당시 최소 기준인 24px에 걸림) 같은 페이지에서 19번 반복 호출했다 → 한 페이지당 세 번까지 · 새 항목이 있을 때만 진척으로 인정 · 최소 8px.
- 5회차는 정보상자의 값 여섯 개를 「출처에 없음」으로 표시했다. 같은 페이지를 다시 열어 대조하면 모두 「있음」이다. 원인(당시 페이지 전체 글을 읽지 못했는지)은 확인하지 못했다. 그래서 전체 글을 읽지 못하면 보이는 글을 한 번 더 읽게 하고, 작업 기록의 `evidence` 줄에 대조한 글의 길이(`page_chars`) · 찾지 못한 수를 남기게 했다.
- 참고 자료는 열었던 페이지를 모두 보여 주므로, 오타로 연 「창득궁」 · 「창카궁」 문서도 그대로 남았다(사진 `f-wae-07-live-on-pc.png`).

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/webEvidence.test.js` WAE-U01~12(자르기 영역 · 값 대조 · 참고 자료 · 답 하나당 한 번 · 반복해서 남기기 · 물결표 · 실제 Chromium으로 자르기) | 12/12 |
| Playwright `e2e/tests/feature/web-answer-evidence.spec.js` F-WAE-01~06(자체 스택 9181~ · 5581~, PC 1280 · 휴대폰 390 · 밝은 테마 · 밤 테마) | 6/6(마지막 실행 19.1초). 수정 전 코드에서는 F-WAE-01 · 04 · 06 실패(위) |
| 실제 모델 `web-answer-evidence-live.spec.js` F-WAE-07(회사 게이트웨이, 한국어 위키백과) | 켬 6번 · 끔 3번 모두 끝까지 실행(위 「시간 · 비용」) |
| `openspec validate web-answer-evidence --strict` · Mermaid 2/2(`check_mermaid.mjs`) · `vite build` | 통과 |

화면 시험 사진(`openspec/specs/web-answer-evidence/e2e/results/`): `f-wae-01-pc-light.png`(PC 밝은 테마 · 요약과 카드) · `f-wae-01-pc-cards.png` · `f-wae-02-pc-viewer.png`(사진 크게 보기) · `f-wae-03-phone-dark.png` · `f-wae-03-phone-dark-refs.png` · `f-wae-03-phone-light.png` · `f-wae-03-phone-light-refs.png`(휴대폰 390) · `f-wae-04-pc-dark.png` · `f-wae-04-phone-light.png`(두 제품 비교) · `f-wae-05-pc-plain.png`(근거 없는 답은 글만 표시) · `f-wae-07-live-on-pc.png` · `f-wae-07-live-off-pc.png`(실제 모델) · 수정 전 `wae-00-before-lunch-pc.png` · `wae-00-before-compare-pc.png`.

회귀:
- Playwright(자체 스택): `agent-browser` 20/20 · `browser-intent` 13/13 · `browser-download-names` 5/5 · `browser-restart` 4/4 · `safe-html` 7/7. 개발 스택(:5180 · :8787)을 쓰는 `browser-dock` · `browser-stall` · `browser-vault-wall` · `browser-where`는 이 작업 트리의 BFF · Vite를 별도로 띄워 실행(9251 · 5651, `PGPT_URL` · `API_URL` · `PGPT_TENANT`): 3/3 · 4/4 · 4/4 · 5/5.
- `browser-queue-answers` 1/8 — F-BQ-02가 「task-queue 카드가 안 보임」으로 실패했고, 뒤의 6개는 직렬 실행이라 실행되지 않았다. 수정 전 코드(origin/main 5804c1ee 사본)에서도 같은 지점에서 같은 출력으로 실패한다.
- 이 회귀 시험들은 실제 모델 측정 후 `keep_evidence` 내부를 수정하기 전에 실행했다(같은 항목 교체 · 한 페이지당 세 번 · 8px · 보이는 글 한 번 더 읽기) — 해당 변경은 `keep_evidence`를 호출하지 않는 시험에 영향을 주지 않는다. F-WAE-01~06은 교체 · 세 번 · 8px 변경 후에, 데모 녹화는 마지막 변경(보이는 글 한 번 더 읽기)까지 반영한 뒤 다시 실행했다.
- 서버 단위 시험 전체(`node --test --test-concurrency=1 --test-timeout=180000 --test-force-exit test/*.test.js`, `NODE_PATH`로 `word-extractor`): 3360개 중 통과 3234 · 실패 44 · 취소 6 · 건너뜀 76. 불러올 때 실패하는 파일 10개와 FFO-L3 · PM-I-23 · 「근거: 주인은 …」 · 「스킬 시험 단계 …」 · 「에이전트 연결 …」 · 「정리된 메일 …」은 앞선 기록(browser-download-names)에 적힌 기존 실패와 같다. `agentBrowser.integration`의 AB-I 25개 · `browser-queue-answers` BQ-R-14i~16i · `planSites` PS-U-04 · `agenda-review.integration` RV-I-11 · `projectPlan.integration` PP-I-30은 고치기 전 코드(origin/main 5804c1ee 사본)에서 같은 파일을 실행해도 같은 이름으로 실패한다 — 개발 DB에 회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」이 「묻기」로 남아 있어, 에이전트가 시작한 작업이 시작 전에 확인을 요청하는 카드에서 멈춘다(AB-I-01 · PS-U-04의 출력). PMS-I-07 · PP-I-01 · PP-I-08은 전체 실행에서만 180초 시간 초과가 발생했고, 따로 실행하면 통과한다(`projectMilestones` · `projectPlan` 47/48, 남은 하나는 위의 PP-I-30). 이 변경으로 새로 생긴 실패는 없다.

## 실제 사용한 것 · 대역

- 실제: 이 브랜치의 Lite 서버와 화면, 서버 브라우저(Chromium)의 화면 자르기 · 출처 · 값 대조, 개발 DB, F-WAE-07의 브라우저 에이전트 · 판정(회사 게이트웨이의 실제 모델 · 한국어 위키백과).
- 대역: 에이전트 서비스(deepagents) — 실제 `/mcp/browser`를 호출하고 정해 둔 요약으로 답한다. F-WAE-01~06의 모델 · 판정 — 근거로 남길 항목을 정해 둔 순서대로 호출한다. 시험 사이트(가나지도 · 가나몰)는 가상의 사이트.

## 겹치는 부분

- `git merge-tree`(12-09): #248 craft-intent-by-judge와는 `server/lib/agent.js`가 자동 병합되고 `e2e/README.md`만 충돌, #252 zip-as-folder와는 `CHANGELOG.md` · `src/i18n/ko-en.json`, #250 mining-admin-project-cases와는 `CHANGELOG.md` · `e2e/README.md` · `src/i18n/ko-en.json`, #253 pile-lower-more-room과는 `e2e/README.md`가 충돌한다. 모두 같은 위치에 추가한 글이라 둘 다 남기면 된다. #251 graph-engineering-demo와는 충돌 없음.
- 카탈로그 번호는 §159(§154 craft-intent · §155 mining-admin이 먼저 배정되어 있음).

## 영상

- 데모(대역 — 지도 「가나지도」 · 쇼핑몰 「가나몰」은 가상의 사이트이며, 에이전트 서비스(deepagents)와 모델 · 판정은 정해 둔 순서로 동작하는 대역. Lite 서버 두 벌 · 화면 · 서버 브라우저(Chromium)의 자르기 · 출처 · 값 대조 · 카드 · 개발 DB는 실제이며, 마지막 장면만 실제 모델의 위키백과 조사 기록): https://youtu.be/uF8gdlolY-0 (1:10, 일부 공개). 같은 요청인 「가나정밀 사무실 근처에 점심 먹을 만한 곳 추천해 줘」를 수정 전 코드(origin/main 5804c1ee)와 수정 후 코드에 보냈다 — 수정 전에는 글만 표시 · 「11~20시 … 4~5분」 사이에 취소선, 수정 후에는 요약 아래 카드 4장 · 「출처에 없음」 · 참고 자료 2곳 · 사진 크게 보기. 이어서 두 제품 비교(카드 3장), 휴대폰 390(밤 테마), 실제 모델 결과와 켬 · 끔 시간.
- 구현 설명: https://youtu.be/05NBfjevtVw (2:39, 일부 공개). 녹화에 나타난 문제(그림으로 다시 표현), 원인, 구성(변경된 파일 · 흐름), 누가 무엇을 정하는지, 새로 정한 사항 · 설계와 달라진 점, 화면 시험 사진(PC 수정 전 · 후, 휴대폰 · 비교 · 크게 보기), 실제 모델 측정, 시험 · 확인하지 않은 사항.
- 스펙 증거: `openspec/specs/web-answer-evidence/e2e/results/web-evidence-demo-ko-frame-01~07.webp`(01 수정 전 취소선 · 02 카드 · 03 「출처에 없음」과 참고 자료 · 04 사진 크게 보기 · 05 두 제품 비교 · 06 휴대폰 밤 테마 · 07 실제 모델 결과)
- 데모 버전(rec/run.json): Lite 수정 후 8a02a349(+ 작업 중 변경) · 수정 전 5804c1ee · 포트 9201/5611 · 9221/5631 · 대역 9206 · 9207 · 9227 · 사이트 9208 · 수정 전 답의 `<del>` 1 · 근거 0 / 수정 후 점심 근거 4 · 비교 3 · 휴대폰 화면 넘침 없음 · 페이지 오류 0 · 계정 `pro-rt-web-evidence-a@uengine.org`의 행과 auth 삭제(남은 항목 0)
- 원본 폴더: `pgpt-pro/demo/product/web-evidence-demo-ko/` · `pgpt-pro/demo/product/web-evidence-explain-ko/` · `pgpt-pro/demo/explain/`(slug `web-evidence-ko`)
- 제작 파일 삭제 · 2026-12-09 21:04 · 지운 곳 6곳 · 약 550MB — 두 편 모두 올리고 oEmbed 200을 확인한 뒤(「## 영상」 커밋 4613a197 push 뒤) 삭제했다(드라이브로 옮기지 않음): `pgpt-pro/demo/product/web-evidence-demo-ko/` · `pgpt-pro/demo/product/web-evidence-explain-ko/` · `pgpt-pro/demo/explain/`의 `diagrams/web-evidence-ko-*.html` · `extra/web-evidence-ko-*.png` · `narration/web-evidence-ko/` · `preview/web-evidence-ko/` · `out/00-web-evidence-ko.*` · `out/segments/web-evidence-ko/` · `scripts/web-evidence-ko.json`(총 138MB), 녹화용 고정 빌드 · 자르기 시험 사본(scratchpad 26MB), 임시 브라우저 프로필(36MB), 고치기 전 코드의 작업 트리(352MB, `git worktree remove`). git이 추적하는 시험 사진 · 장면 · 기록은 남겼다.


## 검증 후 반영(2026-12-09)

독립 검증(`verify.md`, 21:19)에서 나온 수정 사항 3개 · 질문 사항 1개를 반영했다.
- 질문 사항 → 사용자 결정 (가): 근거 수집은 기본 켬, 회사가 `PRO_BROWSER_EVIDENCE=0`으로 끈다(design 결정 7).
- 설정 문서: `server/.env.example` · `install/.env.example`(`BROWSER_EVIDENCE=1`) · `install/docker-compose.yml` · `install/README.md` 「브라우저 작업 — 조사한 답의 근거 카드」 표. 홈페이지 튜토리얼 설치 장의 표(한 · 영)는 별도 가지 `publish/web-answer-evidence`(uengine-new.github.io, 900d956 — main 아님)에 넣고 `deploy.json`에 적었다.
- design.md 「여러 사용자 · 여러 대」 · 「배포 변화 없음」 · 「결과」: 근거를 답에 붙이기 전의 상태가 앱 서버 메모리(`tasks` Map)에만 있어 서버가 다시 시작되거나 여러 대이면 잃게 되는 한계와 확장할 때 바꿀 점(작업 카드 행 · 작업 기록에 근거와 「건넨 턴」을 두고 한 번만 가져옴)을 적었다.
- 검증의 주의 사항(⚠️)도 함께 수정했다: 근거 그림은 답에 붙인 뒤나 작업 종료 15분 뒤 서버 메모리에서 지운다(`EVIDENCE_PIC_MS`, WAE-U09에 단언 추가) · 완료된 작업의 근거만 답에 붙는다 · 스펙에 90KB 초과 · 대체 글 · 본판 채팅 작업 제외 · 링크 미리보기 관련 줄을 추가하고, 스펙 델타의 파일 경로는 화면 이름으로 바꿨다.
- origin/main(#248 · #252 · #253 · #255 등)을 이 가지에 병합했다(rebase 없이 병합 커밋). CHANGELOG · 영어 사전은 양쪽을 남기고, `e2e/README.md`는 main 판에 §159를 덧붙였다.

- 검수 요청의 archive 미리 보기가 본 스펙 `markdown-rendering` 의 구조 문제로 멈췄다 — 「## 시험」 절이 요구사항 사이에 있어 그 뒤의 요구 「API 응답은 해당 주소에서 실행되는 페이지로 열리지 않는다」가 「## Requirements」 밖에 있었다(origin/main 그대로의 문제). 요구 글은 바꾸지 않고 「## 시험」 절만 문서 끝으로 옮겼다(`openspec validate markdown-rendering --strict` 통과).

## 사람이 확인할 사항

- 운영 환경의 실제 deepagents가 `evidence_note`에 따라 짧은 요약을 쓰는지, 실제 지도 사이트(카카오맵 등 — 지도가 그림인 곳)에서 카드가 어떻게 보이는지.
- 늘어난 조사 시간 · 모델 호출이 허용할 만한지(위 「시간 · 비용」) — 그렇지 않으면 운영 환경에서 `PRO_BROWSER_EVIDENCE=0`.
- 사용자 PC 브라우저(데스크톱 앱)에서 실행되는 작업의 그림(현재는 없음 — 데스크톱 연산 추가 필요).
- 개발 DB 에 회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」이 「묻기」로 남아 있다(어느 시험이 남겼는지는 모름). 그 때문에 `agentBrowser.integration` · `planSites` 등 기존 시험이 origin/main 에서도 실패한다. 이 변경과는 무관하지만 정리가 필요하다.

## 승인

- 2026-12-09T20:35:33+09:00 · proposal · PO · 검토자
- 2026-12-09T20:35:33+09:00 · spec · 비즈니스 · 검토자
- 2026-12-09T20:35:33+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-09 21:19 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 계획 검토로 멈춤 (verify.md)
- 검증 · 2026-12-09 21:38 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-09 21:42 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-09 21:44
