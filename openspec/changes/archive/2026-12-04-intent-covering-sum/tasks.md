## 1. 글 뒤의 JSON 읽기

- [x] 1.1 `jsonAtEnd` · `jsonBody`: 그대로 → 울타리 하나 → 맨 끝의 JSON, 한 번만 파싱 — JF-U-08 · 09(`server/test/llm-json-fence.test.js`, 사례 `json-prose-cases.json`)
- [x] 1.2 `chat`: JSON을 요청한 답에 `jsonBody` 적용, 토큰 한도에서 잘린 답은 울타리만 벗긴다 — JF-U-10

## 2. 사람이 시킨 쪽은 합으로

- [x] 2.1 `intentGoes`: 포함되는 쪽 합 0.7 이상 · 포함되지 않는 쪽 합 0.15 미만 — BI-U-08
- [x] 2.2 운영 프록시에서 받은 실제 답 다섯 개(가상 데이터로 질문)를 사례로 사용 — BI-U-26(`intent-prose-cases.json`)

## 3. 독립 검토 반영

- [x] 3.1 `allOf` 합 1.05 초과는 판정으로 인정하지 않음(백분율 제외), `INTENT_TOP_FLOOR` 0.4, `coveredBy`의 고른 답, `judgeAction`의 「no option」 — BI-U-27
- [x] 3.2 앞의 글에 다른 JSON · 울타리가 있으면 읽지 않음 — JF-U-08

## 4. 기록 · 화면 · 회귀

- [x] 4.1 작업 기록 `covered_p`, 작업 기록 화면의 「합」
- [x] 4.2 F-AB-14의 가짜 앞단 모델도 글 + JSON으로 답한다, F-AB-13 · 14 · 15 화면 다시 촬영, 카탈로그 §118

## 5. 문서

- [x] 5.1 스펙 `agent-browser` 시나리오, 설계 노트 `docs/agent-browser/design.md` 2026-12-04 절, 이 변경의 design.md
