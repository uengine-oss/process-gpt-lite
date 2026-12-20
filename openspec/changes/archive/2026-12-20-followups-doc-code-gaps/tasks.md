## 1. 정규식 뜻 판단 → 모델 판단
- [x] 1.1 `lib/followups.js` 의 `RULE_WORDS` · `maybeRule` · `CLASSES[].word` · 낱말 `pickClass` 를 없애고 `judge.js` 로 읽는 `isRuleSaid` · `pickClass`(낮은 추론 · 토큰 600)로 바꿈
- [x] 1.2 평가 사례 `server/eval/followupsClass/cases.json`(개발 · 확인, 지어낸 말) · 측정 `live.mjs`(env 경로 인자, 점수만 출력) · 기존 `scripts/eval-followups.mjs` 의 explicit 줄을 `isRuleSaid` 로 맞춤

## 2. 문서 ↔ 코드
- [x] 2.1 스펙 `followup-habits` 새로 씀(코드 그대로), 없는 설계 문서(design-v0.2 · v0.3) 참조 정리
- [x] 2.2 원칙 기록 개수 — 코드를 스펙(지금 것 + 20개 = 21행)에 맞춤(`rowsKept`)

## 3. 지운 습관 흔적 · 공개 끔
- [x] 3.1 `removeHabit` 이 행을 `removed` 흔적으로 남김, 다시 배우지 않음 · 직접 말하면 복귀 · 100개 한도, 목록 · 지도 셈 · 방법 후보에서 제외
- [x] 3.2 `habit_publish off` 이면 지도 셈 · 예약 사건이 그래프에 쓰지 않고 이전 셈이 쓴 것은 물러남
- [x] 3.3 운영 SQL 필요 여부 판단 — 불필요(기존 칸 값, 그래프는 다음 셈이 정리)

## 4. 시험
- [x] 4.1 단위 `followups.test.js` · `followups-doc-gaps.test.js`, 통합 `followups-doc-gaps.integration.test.js`
- [x] 4.2 회귀: followups · room-rules · agenda · projectNote · ontology 단위

## 5. 문서
- [x] 5.1 스펙 델타 · design.md
- [ ] 5.2 spec-check · 영상 · 검수 요청
