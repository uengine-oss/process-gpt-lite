# 멈춘 브라우저 작업을 사람에게 넘기고 다시 받기

로그인 폼은 구조로도 보관함, 「이 PC에서 보기」 뒤 「계속하기」, 에이전트 실행의 멈추기는 몇 초 안에, 같은 할 일이 오래 가면 알림, 내 PC CLI 를 골라 둔 방의 「다시해봐」는 그 작업으로 (스펙 `browser-handoff` 변경 4 · 추가 1, `local-agents` 변경 1, `turn-plan` 추가 2, `agent-browser` 변경 1, 변경 `openspec/changes/browser-stuck-handoff`(ADR `design.md`))

근거: 2026-12-14 채팅(PO) · 녹화 — Lite 데스크톱 앱(내 PC 브라우저, 게이트웨이 모델)에서 가나정밀 로그인 화면이 보관함을 열지 못하고 「화면 내리기」 다섯 번 끝에 「같은 화면에서 멈춤」, 「이 PC에서 보기」로 사람이 해 준 뒤 돌려줄 단추가 없고 입력창 위에는 「login.gana.example에서 이어서 하는 중」, 「다시해봐」는 고른 「Claude Code · 내 PC」로 가서 「브라우저 도구가 없어요」, 프로젝트 방의 실행은 첫 할 일 「링크 내용 확인」에서 47분을 돌았고 「멈추기」는 「■ 멈추는 중」으로 한참 남았다.

```bash
cd server && node --test test/browser-stuck-handoff.test.js                 # BSH-U-01~04 (빈 응답과 지연을 재현한 모델 대역, 네트워크 · DB · 브라우저 없음)
cd server && node --test test/browser-stuck-handoff.local.test.js           # BSH-I-01~03 (진짜 데스크톱 앱(Electron) 브라우저 · 판정 서버 · 대본 모델 · DB)
cd server && node --test test/browser-vault.test.js                         # 보관함 5 (벽 판정 대역 추가)
cd server && node --test --test-name-pattern=BQ-R-17i test/browser-queue-answers.test.js   # 「Claude Code · 내 PC」를 골라 둔 방의 「다시해봐」
cd server && node --test --test-concurrency=1 test/turnStop.integration.test.js test/turnLongStep.test.js test/turnLongStep.integration.test.js test/agentBrowserStop.test.js   # TS-I-01~03 · LS-U-01~06 · LS-I-01 · 기다림 깨우기
cd e2e && PGPT_URL=http://127.0.0.1:5273 API_URL=http://127.0.0.1:8873 npx playwright test --project=feature tests/feature/browser-stuck-handoff.spec.js   # F-BSH-01 · 02 (고정 카드)
cd e2e && npx playwright test --project=feature tests/feature/turn-stop-long-step.spec.js   # F-BSH-03 · 04 (자기 스택 8938~ · 5338~, 흉내 모델 8936 · 흉내 deepagents 8937 — /chat/stop 20초), BSH_BEFORE=1 이면 고치기 전 코드에서 재기만
```

| 기능 요건 | 근거 | 시험 | 단계 | |
|---|---|---|---|---|
| 로그인 폼(계정 칸 + 비밀번호 칸 — 양식 표시이거나 요소 셋 안)에서 판정이 답하지 않으면(빈 답 · 생각만 · 시간 넘김) 로그인 벽 `via structure`, 판정 기록에 `structure` | 녹화 20:13 | BSH-U-01 | 단위 | ✅ |
| 자신 없는 답(0.7 미만)도 구조로, 확실한 답은 판정 그대로(ok → 벽 아님, 사람 확인 → captcha), 로그인 벽을 찾지 않는 작업은 구조로 정하지 않음 | design 결정 1 | BSH-U-02 | 단위 | ✅ |
| 비밀번호 칸만(PIN) · 계정 칸만(첫 단계) · 멀리 떨어진 검색 칸은 로그인 폼 아님, 예시 사이트처럼 이름 없는 아이디 칸 + 비밀번호는 로그인 폼 | 오탐 방지 | BSH-U-03 | 단위 | ✅ |
| 로그인 폼에서 두 번 그대로면 「같은 화면」(다섯 번) 전에 로그인 흐름 | design 결정 2 | BSH-U-04 · BSH-I-02 | 단위 · 통합 | ✅ |
| 진짜 데스크톱 브라우저 · 저장된 로그인 없음 · 판정 서버가 답하지 않음 → 모델 호출 없이 보관함 요청 카드 · 「직접 로그인」 | 녹화 20:13 | BSH-I-01 | 통합 | ✅ |
| 확실한 ok 인데 로그인 폼이 그대로 → 보관함으로 로그인(사이트마다 한 번, 비밀번호는 모델로 가지 않음), 「같은 화면에서 멈춤」 없음 | design 결정 2 | BSH-I-02 | 통합 | ✅ |
| 「이 PC에서 보기」 → 데스크톱 `shown` → 카드 `pcShown` → 「계속하기 · 이 PC에서 보기 · 멈추기」, 창을 숨겨도 「…에서 이어서 하는 중」 없음, 「계속하기」로 끝, `pcShown` 지움 | 녹화 20:20 | BSH-I-01 · F-BSH-01 | 통합 · feature | ✅ |
| (되짚기) `moved` 훅의 거르기를 빼면 BSH-I-01 이 「localhost에서 이어서 하는 중」으로 실패 | 회귀 방지 | BSH-I-01 | 통합 | ✅ |
| PC 의 「같은 화면에서 멈춤」 문구는 「이 PC에서 보기 → 계속하기」(「직접 제어」 아님), 넘겨받은 뒤 모델은 「사람이 둔 그대로 — 이어서」를 들음 | 녹화 20:13 | BSH-I-03 | 통합 | ✅ |
| 휴대폰 카드: 창을 보이기 전 「직접 확인 · 이 PC에서 보기 · 멈추기」, 보인 뒤 「계속하기」가 첫 단추(강조) → `/api/browser/resume` · PC 로그인 화면 「직접 로그인 · 로그인 정보 저장 · 이 PC에서 보기 · 멈추기」가 넘치지 않음 | 녹화 20:20 | F-BSH-01 · 02 | feature | ✅ |
| 「Claude Code · 내 PC」를 골라 둔 방의 「다시해봐」 → 판정 한 번으로 멈춘 작업이 이어 감(CLI 부르지 않음), 「아니」 · 「마치고 다음 일」은 CLI 로, 작업이 없는 방은 판정 없음 | 녹화 20:13 | BQ-R-17i | 통합 | ✅ |
| 실행의 멈추기: 응답 바로 · 「멈추는 중」 바로 · deepagents 가 늦어도 1.5초에 흐름 끊기 · 기다림 깨우기 · 이 턴과 앞 턴의 작업 멈춤(사람의 카드는 그대로) · `turn.end` 는 폴더 일 전에 | 녹화 19:52 | TS-I-01~03 · AB 멈추기 | 통합 | ✅ |
| 화면: deepagents `/chat/stop` 이 20초여도 요청 응답 78ms · 「멈추는 중」(알약 · ■)은 끝날 때까지 다른 단계로 덮이지 않음 · 「멈췄어요」 2.0초 — 고치기 전 20.1초 · 28.6초 | 녹화 19:52 | F-BSH-04 | feature | ✅ |
| 같은 할 일이 기준 넘게 진행 중 — 소식 · 같은 목록이 계속 와도 알림 한 번(진행 중이 된 때부터), 다음 할 일이면 거둠, 할 일이 없으면 계획 첫 단계, 끝 · 멈추는 중이면 없음 | 녹화 19:52 47분 | LS-U-01~06 · LS-I-01 | 단위 · 통합 | ✅ |
| 화면(휴대폰 390): 알약 호박색 점 · 진행 상황 「「링크 내용 확인」 단계가 4초 넘게 이어지고 있어요」 · 지난 시간이 늘어남 · 「멈추기」, 다음 할 일이면 사라지고 새로 셈, 알림의 「멈추기」로 멈춤 | 녹화 19:52 47분 | F-BSH-03 | feature | ✅ |
| 같은 할 일이 오래 가면 저절로 멈추기 | proposal 「확인할 것」 | — (PO 에게 물음) | — | ✗ |
| 실제 판정 모델 · 실제 쇼핑몰 · 실제 deepagents 의 멈추기로 끝까지 | — | — | — | ✗ |

[통합 시험과 회귀 결과](../openspec/changes/browser-stuck-handoff/record.md#회귀)
