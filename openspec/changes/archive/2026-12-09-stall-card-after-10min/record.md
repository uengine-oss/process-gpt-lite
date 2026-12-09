# 기록 — stall-card-after-10min

## 바꾼 것

- **기준**: 「기다리는 중 · … 다시 시도 · 그만두기」 카드는 움직임이 없는 시간이 `PRO_BROWSER_STALL_MS`(기본 600000 = 10분)에 이르러야 뜬다. 기존 기준은 20초였다. 값이 비어 있거나 숫자가 아니거나 1000보다 작으면 기본값을 쓴다. 카드가 뜨기 전에도 진행 알약 · 경과 시간은 계속 표시되고, 작업 카드의 ×로 언제든 멈출 수 있다. 화면의 `after` 기본값도 20에서 600으로 맞췄다.
- **기다리기 한도가 먼저 끝날 때**(확인 결과): 수정 전에는 「(5분까지)」 기다리기가 끝나도 작업이 실패나 조치 필요 상태로 바뀌지 않고, 「still waiting after 5 minutes」가 모델에 전달된다. 모델은 대개 같은 문구를 다시 기다린다. 감시는 단계마다 시간을 처음부터 세므로, 기준만 10분으로 바꾸면 5분짜리 기다리기를 반복하는 작업에는 카드가 끝내 뜨지 않는다(작업 전체 대기 시간 60분을 다 쓸 때까지). 그동안 작업을 멈출 방법은 ×뿐이다.
- **메운 것**: 같은 문구를 바로 다시 기다리면 처음 기다리기 시작한 시점부터 시간을 이어서 센다. 카드에는 「「생성 중」 사라지기 (5분 더)」라고 쓴다. 두 기다리기 사이의 단계(읽기 · 판정 · 사진 · 모델)도 같은 대기로 보므로, 이미 뜬 카드는 사라졌다가 다시 뜨지 않는다. 페이지를 움직이거나 사람에게 묻는 동작이 끼어들거나, 다른 문구를 기다리거나, 「다시 시도」를 누르면 처음부터 센다(design 결정 2).

바꾼 파일: `server/lib/browserSteps.js`(`stallMsOf` · `STALL_DEFAULT_MS` · `beat(kind, what, at)`), `server/lib/browser.js`(`waitForPage`의 `task.waitRun`, `phase()`, `WAIT_KEEPS`, 보관함 로그인 · 로그인 기다리기 · 사람에게 묻기 · 다시 시도와 지시로 멈춘 턴에서 비움), `src/components/TaskCard.vue`(`after` 기본 600), `server/.env.example`, `install/docker-compose.yml`, `install/README.md`, 튜토리얼 설치 장(한 · 영 — 홈페이지 가지 `publish/stall-card-after-10min`), `CHANGELOG.md`, `e2e/README.md` §151 · §43 한 줄, 시험 `server/test/browserSteps.test.js` · `server/test/browser-stall.test.js` · `e2e/tests/feature/stall-card-after-10min.spec.js`.

## 시험 · 결과

2026-12-09, 이 작업 트리에서 확인했다. 결과 파일과 사진은 `openspec/specs/browser-handoff/e2e/results/`에 있다.

- 단위 `browserSteps.test.js` 16/16 — SC10-U-01(기본 10분 · 환경 변수 · 잘못된 값), SC10-U-02(가짜 시계로 20초 · 1분 14초 · 5분 · 9분 59초에는 알리지 않고 10분에 한 번), SC10-U-03(5분 기다리기를 반복해도 처음부터 이어 세어 10분, 이어지는 기다리기에서도 카드 유지, 다시 시도 뒤에는 처음부터). 「기본 한도」 시험의 `stallMs <= 30000`은 뺐다.
- 통합 `browser-stall.test.js` 16/16(진짜 Chromium · 대본 모델 · DB) — SC10-I-01(2.4초 기다리기를 반복하면 기준 4초에 「(2초 더)」, 작업이 끝날 때까지 같은 카드 · 멈춤 1번), SC10-I-02(스크롤이 끼어들면 처음부터 — 카드 없음), SC10-I-03(두 기다리기 사이 모델 차례에 뜬 카드의 「다시 시도」 → 카드가 사라지고 다음 기다리기는 처음부터, 멈춤 1번) · `stall10-unit.txt`.
- 화면 F-SC10-01~03 3/3(자기 스택, BFF `PRO_BROWSER_STALL_MS=30000` — 시험이라 기준을 30초로 줄임) · `stall10-e2e.txt`. 사진은 직접 열어 확인했다: `stall10-01-before-1280.png`(20초 — 알약만, 카드 · 독 테두리 없음), `stall10-01-card-1280.png`(31초 — 카드 · 독 호박색 테두리), `stall10-02-card-390.png` · `stall10-02-retried-390.png`(다시 시도 뒤 카드 없음) · `stall10-02-done-390.png`, `stall10-03-chain-390-dark.png`(「(12초 더)」 31초, 밤 테마).
- 수정 전 코드(origin/main a8b9f232): F-SC10-01은 「21초에 카드가 떴다」는 이유로, F-SC10-03은 카드가 끝내 뜨지 않아 실패했다 · `stall10-before.txt` · `stall10-03-before-main-390-dark.png`.
- 이웃 회귀(`stall10-regress.txt`): F-BW-01~04 4/4(자기 스택), `browser-long-work` 17/17, `browser-wait-busy` 8/8. `browser-local` 23개는 이 작업 트리의 `desktop/`에 Electron이 없어 건너뛰었다. `npx vite build` 통과, `openspec validate --strict` 통과, `check_mermaid` 2/2.
- 시험하지 않은 것: 실제 NotebookLM에서 10분 넘게 걸리는 생성(시험 사이트로 대신함), 사람 PC의 브라우저(데스크톱 앱)에서 같은 기다리기.

## 영상

- 데모: https://youtu.be/xwW1n_izFdo (일부 공개, 1:13) — 가나정밀 윤가람(가상)이 프로젝트 방 「가나정밀 분기 보고」에서 노트 스튜디오(지어낸 시험용 사이트)의 오디오 오버뷰 생성을 요청한다. 고치기 전 코드(origin/main a8b9f232의 서버 · 화면)는 「오디오 오버뷰 생성 중」이 사라지기를 기다리기 시작한 지 약 20초(19.7초) 만에 「기다리는 중 · 「오디오 오버뷰 생성 중」 사라지기 (5분까지)」 카드를 띄운다. 고친 코드(이 가지, 기준은 기본값 10분 그대로)는 진행 알약만 보여 주다가, 5분 한도가 지나 같은 문구가 사라지기를 다시 기다릴 때도 처음부터 경과한 시간을 계속 세어 600.5초에 「… (5분 더) 10분 0초」 카드를 띄운다. 생성이 끝나면 카드가 사라지고 작업이 끝난다. 10분의 대기 시간은 빠르게 재생했다. 서버 두 벌 · 화면(빌드본 vite preview) · Chromium · 개발 DB는 실제이며, 모델 · 판정 · 사이트는 시연용 대역이다(나레이션 첫 절과 영상 설명에 밝힘). 데모 계정 `pro-rt-stall-10min-a@uengine.org`과 회사 `stall-10min-demo`의 행은 녹화를 마친 뒤 지웠다(남은 수 0).
- 구현 설명: https://youtu.be/rWjtu9o7fM8 (일부 공개, 3:17) — 문제(사용자 화면을 그림으로 다시 그림) · 원인(감시는 걸음마다 처음부터 · 기다리기 자체 한도 · 기준만 바꾸면 카드가 끝내 안 뜸) · 구성(바뀐 파일) · 판단 순서(이어 세는 것 · 처음부터 세는 것) · 새로 정한 것 · 실제 화면(F-SC10 사진) · 시험 결과와 시험하지 않은 항목. 대역 없음(그림 · 시험 사진만).
- 데모 장면 사진: `openspec/specs/browser-handoff/e2e/results/stall-10min-demo-ko-frame-01~04.webp`(고치기 전 20초 카드 · 고친 뒤 알약만 · 10분 카드 「(5분 더)」 · 끝).
- 제작 파일(데모 · 설명 폴더, explain 의 stall-10min-ko 파일, 녹화용 사본 · 빌드)은 업로드와 링크를 확인한 뒤 지웠다(video-brief 8번).

## 검수 요청 전에 고친 것

- archive 미리 보기(review-request.sh)가 본 스펙 `openspec/specs/browser-handoff/spec.md`의 기존 요구사항 「서버가 다시 시작돼도 기다리던 작업 카드는 정직하게 「끊김」으로 보이고 「다시 하기」로 이어진다」에서 멈췄다(`Requirement must contain SHALL or MUST keyword` — 첫 단락이 배경 설명이고 SHALL 은 둘째 단락에 있음, 이 change 밖의 기존 문제). 그 요구사항의 첫 단락 앞에 SHALL 문장 하나를 더했다(내용은 바꾸지 않음). `openspec validate browser-handoff --type spec --strict` 통과.

## 운영

k8s 매니페스트는 바꾸지 않는다. 값을 설정하지 않으면 기본 10분이다. 변경하려면 서버 Deployment에 `PRO_BROWSER_STALL_MS`를 설정한다.

## 검수 요청

- 검수 요청 · 2026-12-09 09:58
