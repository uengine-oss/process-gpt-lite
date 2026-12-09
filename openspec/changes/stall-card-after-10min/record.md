# 기록 — stall-card-after-10min

## 바꾼 것

- **기준**: 「기다리는 중 · … 다시 시도 · 그만두기」 카드는 움직임이 없는 시간이 `PRO_BROWSER_STALL_MS`(기본 600000 = 10분)에 이르러야 뜬다. 지금까지는 20초였다. 값이 비었거나 숫자가 아니거나 1000보다 작으면 기본값을 쓴다. 카드가 뜨기 전에도 진행 알약 · 경과 시간은 그대로 보이고, 작업 카드의 ×로 언제든 멈출 수 있다. 화면의 `after` 기본값도 20에서 600으로 맞췄다.
- **기다리기 한도가 먼저 끝날 때**(확인 결과): 고치기 전에는 「(5분까지)」 기다리기가 끝나도 작업은 실패나 조치 필요로 가지 않고, 「still waiting after 5 minutes」가 모델에게 간다. 모델은 대개 같은 말을 다시 기다린다. 감시는 걸음마다 처음부터 세므로, 기준만 10분으로 바꾸면 5분짜리 기다리기를 거듭하는 작업에는 카드가 끝내 뜨지 않는다(작업 전체 기다림 60분을 다 쓸 때까지). 그동안 멈출 길은 ×뿐이다.
- **메운 것**: 같은 말을 바로 다시 기다리면 처음 기다리기 시작한 때부터 이어서 센다. 카드에는 「「생성 중」 사라지기 (5분 더)」라고 쓴다. 두 기다리기 사이의 단계(읽기 · 판정 · 사진 · 모델)도 그 기다림이라, 이미 뜬 카드는 사라졌다 다시 뜨지 않는다. 페이지를 움직이거나 사람에게 묻는 동작이 끼거나, 다른 말을 기다리거나, 「다시 시도」를 누르면 처음부터 센다(design 결정 2).

바꾼 파일: `server/lib/browserSteps.js`(`stallMsOf` · `STALL_DEFAULT_MS` · `beat(kind, what, at)`), `server/lib/browser.js`(`waitForPage` 의 `task.waitRun`, `phase()`, `WAIT_KEEPS`, 보관함 로그인 · 로그인 기다리기 · 사람에게 묻기에서 비움), `src/components/TaskCard.vue`(`after` 기본 600), `server/.env.example`, `install/docker-compose.yml`, `install/README.md`, 튜토리얼 설치 장(한 · 영 — 홈페이지 가지 `publish/stall-card-after-10min`), `CHANGELOG.md`, `e2e/README.md` §151 · §43 한 줄, 시험 `server/test/browserSteps.test.js` · `server/test/browser-stall.test.js` · `e2e/tests/feature/stall-card-after-10min.spec.js`.

## 시험 · 결과

2026-12-09, 이 작업 트리. 결과 파일과 사진은 `openspec/specs/browser-handoff/e2e/results/`에 있다.

- 단위 `browserSteps.test.js` 16/16 — SC10-U-01(기본 10분 · 환경 변수 · 잘못된 값), SC10-U-02(가짜 시계로 20초 · 1분 14초 · 5분 · 9분 59초에는 알리지 않고 10분에 한 번), SC10-U-03(5분 기다리기를 거듭해도 처음부터 이어 세어 10분, 이어지는 기다리기에서도 카드 그대로, 다시 시도 뒤엔 처음부터). 「기본 한도」 시험의 `stallMs <= 30000`은 뺐다.
- 통합 `browser-stall.test.js` 15/15(진짜 Chromium · 대본 모델 · DB) — SC10-I-01(2.4초 기다리기를 거듭하면 기준 4초에 「(2초 더)」, 작업이 끝날 때까지 같은 카드 · 멈춤 1번), SC10-I-02(스크롤이 끼면 처음부터 — 카드 없음) · `stall10-unit.txt`.
- 화면 F-SC10-01~03 3/3(자기 스택, BFF `PRO_BROWSER_STALL_MS=30000` — 시험이라 기준을 30초로 줄임) · `stall10-e2e.txt`. 사진은 직접 열어 확인했다: `stall10-01-before-1280.png`(20초 — 알약만, 카드 · 독 테두리 없음), `stall10-01-card-1280.png`(31초 — 카드 · 독 호박색 테두리), `stall10-02-card-390.png` · `stall10-02-retried-390.png`(다시 시도 뒤 카드 없음) · `stall10-02-done-390.png`, `stall10-03-chain-390-dark.png`(「(12초 더)」 30초, 밤 테마).
- 고치기 전 코드(origin/main a8b9f232): F-SC10-01은 「21초에 카드가 떴다」로, F-SC10-03은 카드가 끝내 뜨지 않아 실패했다 · `stall10-before.txt` · `stall10-03-before-main-390-dark.png`.
- 이웃 회귀(`stall10-regress.txt`): F-BW-01~04 4/4(자기 스택), `browser-long-work` 17/17, `browser-wait-busy` 8/8. `browser-local` 23개는 이 작업 트리 `desktop/`에 Electron이 없어 건너뛰었다. `npx vite build` 통과, `openspec validate --strict` 통과, `check_mermaid` 2/2.
- 시험하지 않은 것: 실제 NotebookLM에서 10분이 넘는 생성(시험 사이트로 대신함), 사람 PC의 브라우저(데스크톱 앱)에서 같은 기다리기.

## 운영

k8s 매니페스트는 바꾸지 않는다. 값을 두지 않으면 기본 10분이다. 바꾸려면 서버 Deployment에 `PRO_BROWSER_STALL_MS`를 둔다.
