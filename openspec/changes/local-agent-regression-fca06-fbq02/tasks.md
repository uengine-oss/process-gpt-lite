## 원인 찾기
- [x] 1.1 지금 main(ce0ee2d3)에서 F-CA · F-BQ 를 실제 Lite 화면으로 돌려 실패 그대로 남기기 — F-CA 11/11 통과(조용할 때), F-BQ-02 실패(대기 카드 없음) · F-BQ-03~08 돌지 못함
- [x] 1.2 F-BQ-02 를 `git bisect --first-parent` 로 좁히기(별도 작업 트리 /tmp/fca-bisect) — 4d26d708 통과 → 1e1b16a1(#154 browser-parallel-tabs) 실패, 1e1b16a1 + `PRO_BROWSER_PARALLEL=1` 통과
- [x] 1.3 F-CA-06 을 합친 커밋 6f32132f 와 main 에서 되풀이 — 6f32132f 에서 재현(「세션을 닫았어요」), 원인은 시험 PC 의 턴 뒤 60초 기다림과 바쁜 맥의 F-CA-04 · 05 시간(72초)
- [x] 1.4 #154 의 스펙 · 설계(`docs/browser-parallel-tabs.md`)로 의도한 변경인지 확인 — 의도함(자리가 있으면 대기 카드 없이 바로 시작)

## 고치기(시험)
- [x] 2.1 F-BQ-01~08 스택을 상한 1(`PRO_BROWSER_PARALLEL=1`)로, 가짜 사이트는 스택이 직접 허용(`PRO_BROWSER_PRIVATE_ALLOW=127.0.0.1,localhost` — F-BQ-04~08 이 허용 없는 맥에서 막히던 것, 505761cb 에서도 같음)
- [x] 2.2 F-BQ-09 — 기본 상한(3)으로 다시 띄워 기다리는 작업 옆에서 새 작업이 바로 시작하는 것(1280 · 390)
- [x] 2.3 F-CA 시험 PC 의 턴 뒤 기다림 10분 · F-CA-06 시작에서 실행이 켜져 있는지 확인
- [x] 2.4 목록 열기가 사라지는 중인 목록을 열린 것으로 보지 않게
- [x] 2.5 카탈로그(e2e/README.md 38절 · 56절)에 원인과 바꾼 것

## 검증
- [x] 3.1 F-CA-01~15 · F-BQ-01~09 실제 화면 전체 통과 — F-CA 11/11 · F-BQ 9/9(각각 한 번에)
- [x] 3.2 관련 단위 · 통합 시험 — browser-queue-answers(상한 1) 24/24 · browser-parallel-tabs 17/17 · chatAgentPick 2/2 · conversation(턴 뒤 기다림) 9/9
- [x] 3.3 스펙 델타 · design.md · spec-check(1회차 고칠 것 1 → 고쳐 통과)
- [x] 3.4 영상 두 편 — 데모 x_UN6awQ62U · 구현 설명 7qvCefN_2ks(원인 추적 과정)
- [ ] 3.5 검수 요청 · PR
