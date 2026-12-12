# 기록
- 검증 · 2026-12-12 20:01 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 20:31 · 단계 A+B · 통과 (verify.md)

## 영상
- 데모: https://youtu.be/Y_0Q2C5xaZI (일부 공개, 1:05) — 휴대폰 390 · 밤 테마. 주간 회의 요약이 있는 대화에서 윤가람(가상)이 「안녕?」 → 계획 카드 · 「에이전트」 없이 바로 답(1.4초), 「이거 PDF 로」 → 계획 카드에 「에이전트」와 세 단계 → 에이전트의 답, 「고마워!」 · 「방금 뭐 만들었지?」 → 앞의 대화를 짚어 바로 답. 녹화 스크립트가 40ms 마다 화면을 보아 짧은 대화 동안 계획 단계 · 「에이전트」가 한 번도 안 보였음을 확인했다.
  - 대역: 앞단 계획 · 라우터 · 에이전트는 시험(F-RSA)과 같은 대역이다 — 어떤 말에 바로 답할지는 대역이 정해 둔 대로 답했다. 나레이션 첫 절과 영상 설명에 밝혔다. Lite 서버 · 화면(이 작업 트리) · 개발 DB 는 실제다.
- 구현 설명: https://youtu.be/J3xQmyhKsyo (일부 공개, 2:25) — 문제(캡처를 그림으로 다시 그림) · 원인(라우터는 도구 아니면 DELEGATE · 계획이 먼저 옴) · 구성도(바뀐 파일 두 개 + 끄는 스위치) · 판단 순서(뜻은 모델, 코드는 구조만) · 새로 정한 것과 검증에서 고친 것 · 실제 화면(F-RSA 사진) · 시험과 시험하지 않은 것(실제 모델 판정 정확도).
- 데모 장면 사진: `openspec/changes/router-short-answers/e2e/results/router-short-answers-demo-ko-frame-01~04.webp`(인사에 바로 답 · 일은 계획 카드와 에이전트 · 단계 진행 · 이 대화에 대한 물음), 화면 시험 사진은 `f-rsa-*.png`.
- 녹화 중 찾은 결함: 없음. 관찰: 데스크톱 페이지가 막 열려 Home 패널 요청이 몰린 순간에는 공유 개발 DB 가 바빠 턴의 앞 단계가 수 초 늦었다(F-RSA-04 — 페이지가 자리 잡은 뒤 0.8초). 같은 시간대에 공유 개발 DB 가 메모리 부족으로 두 번 복구 모드에 들어갔다(이 change 와 무관).
- 제작 파일 삭제 · 2026-12-12 20:43 · 지운 곳 25곳 · 약 53 MB (pgpt-pro/demo/product/router-short-answers-demo-ko · router-short-answers-explain-ko, demo/explain 의 diagrams · extra · narration · preview · out · scripts 의 router-short-answers-ko, 업로드 화면 사진 6장, /tmp 의 나레이션 초안 · Playwright 산출물 · trace)
