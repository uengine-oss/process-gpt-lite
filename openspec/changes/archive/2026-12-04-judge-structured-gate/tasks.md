## 1. 답의 형식

- [x] 1.1 모델 호출에 답의 JSON 스키마(`response_format json_schema`, strict)를 담는 옵션 — 거절하는 끝점에는 `json_object`로 한 번 더 요청, 다음부터는 처음부터 적용 — JS-U-02 · 03(`server/test/judge-schema.test.js`)
- [x] 1.2 판정: 빠른 모델이 아닌 모델에는 스키마로 요청(보기별 확률이면 모든 보기 필수 · 한 개 고르기면 보기 이름만), 결과는 지금처럼 검사 — JS-U-01 · 05
- [x] 1.3 운영 프록시에서 받은 claude-sonnet-5-5의 실제 답 84개를 사례로 사용(가상으로 만든 NotebookLM 화면) — 동작 36/36 · 화면 12/12, 의도 질문에서 잘못 진행한 경우 0 — JS-U-04(`gate-schema-cases.json`)

## 2. 동작 판정의 순서

- [x] 2.1 동작 판정 · 둘째 질문: 앞단 모델(보기별 확률, 8초) → 빠른 모델에 한 번 질문(예전 방식) → 세 번째 질문 없음 — BI-U-28 · 29 · 30 · 33
- [x] 2.2 선택 방법 `PRO_EFFECT_JUDGE_MODEL`(비움 · fast · 모델 이름), 앞단 모델이 따로 없으면 예전 방식 유지 — BI-U-31
- [x] 2.3 보기별 확률을 사용하는 첫 판정과 현재 규칙(낮은 확률 · 차단) — BI-U-32
- [x] 2.4 화면 판정도 앞단 모델에 먼저 질문 — JS-U-06
- [x] 2.5 현재 코드를 그대로 사용해 실제 모델로 측정(`server/test/browser-gate.live.mjs`): 새 방식 30/30 · 중앙값 2.3초 · 최대 8.2초, 예전 방식 15/15 · 중앙값 6.4초 · 최대 17.3초

## 3. 기록 · 화면 · 회귀

- [x] 3.1 작업 기록 동작 줄 `gate`(ms · model · fallback), `effect` 행 `judge_model` · `judge_ms` · `judge_fallback`, 작업 기록 화면 「동작 판정 2.3s · <모델>」 · 「빠른 모델이 받침」
- [x] 3.2 Playwright F-AB-16 · 17(PC · 휴대폰 390), F-AB-14는 두 모델 모두 답하지 않는 경우로 기대값 수정, 카탈로그 §122

## 4. 문서

- [x] 4.1 스펙 `agent-browser`, 이 변경의 design.md(ADR), 설계 노트 `docs/agent-browser/design.md` 2026-12-04(오후) 절, CHANGELOG
