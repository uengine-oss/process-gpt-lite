# 기록
- 검증 · 2026-12-20 16:30 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 16:33 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 16:35 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(대역 — 모델과 판정은 대본대로 답하는 대역, Gemini 대신 지어낸 시험 사이트 · 화면 · 서버 · 서버 브라우저 · 개발 DB 는 실제): https://youtu.be/0wJzbF5Jsrc (2:22, 일부 공개). 같은 요청(「AI 도우미 시험 사이트에서 도구 → 더보기 → Deep Research 켜 줘」)을 수정 전 코드(main 8b4b2402)와 수정 후 코드(90442697)로 나란히 실행했다. 수정 전에는 더보기를 누른 지 0.5초 뒤에 읽은 화면(Guided Learning만 표시)을 보고 「없다」고 답하며 끝냈고, 1.5초 늦게 뜬 Deep Research는 그 뒤에야 화면에 보였다. 수정 후에는 목록이 열린 것을 인식하고 1.34초 동안 14번 다시 읽어 Deep Research를 선택했다(작업 기록의 settle 줄). 독 카드 · 크게 보기에서 녹화 중 측정한 값: 수정 전 흐림 층 1개(24px · 30px) · 하늘 6초에 365 · 364번, 수정 후 0개 · 0번.
- 구현 설명: https://youtu.be/sIfC2RY4DC8 (3:03, 일부 공개). 문제(녹화 상황을 다시 그린 슬라이드) → 원인 세 가지 → 변경한 부분과 흐름 → 자리 잡기 시간표(0.2 · 1.3 · 3초) → 깜빡임 조건 → 나란히 한 번 더 물어보는 판단(3.5초) → 결정 사항 · 채택하지 않은 안 · 독립 검토 권고 → 화면 시험 사진(크게 보기 · 독 카드 전후) → 시험 결과와 시험하지 않은 항목(실제 Gemini · 120Hz 맥의 OS 프레임) → 맺음.
- 원본 폴더: `pgpt-pro/demo/product/browser-late-menu-flicker-demo-ko/` · `pgpt-pro/demo/explain/` (slug `browser-late-menu-flicker-ko`) · `pgpt-pro/demo/product/browser-late-menu-flicker-explain-ko/`
- 스펙 증거: `e2e/browser-late-menu-flicker-demo-frame-01~06.webp`(01 수정 전 독 카드 측정 · 02 늦게 뜬 Deep Research와 이미 끝난 작업 · 03 「없어 고르지 못했어요」 답변 · 04 수정 후 독 카드 0 · 0 · 05 「선택됨: Deep Research」 · 06 작업 기록의 settle 줄), 휴대폰 390 `e2e/demo-phone-390-card.webp` · `e2e/demo-phone-390-handoff.webp`(크게 보기 흐림 층 0), 화면 시험 사진 `e2e/bf-*.png` · `e2e/before/bf-*-before.png`(밤 테마)
- 시험(12-20 17:00 재실행, 결과는 임시 폴더에 저장 — 커밋된 증거는 그대로): U-BS-01~07 7/7 · AB-LM 5/5(300 · 800 · 1500 ms 선택 · 끝내 나타나지 않음 · 지시 문구) · F-BF-01~03 3/3(흐림 층 0 · 하늘 0 · 빈 프레임 0)
- 데모 판(rec/run.json): 포트 BFF 19520 · 화면 19525(vite build + preview) · 대역 19516 · 사이트 19518 · 페이지 오류 0 · 데모 계정 행 삭제 후 남은 행 0
- 녹화 중 발견한 점: 작업 기록의 settle 줄이 한국어 문구 없이 원문 그대로 표시된다(「settle · n=2 ms=1336 looks=14 still=true opened=true」 — `src/components/RunJournal.vue` LINES에 settle이 없음). 동작에는 영향이 없어 수정하지 않음.
- 제작 파일 삭제 · 2026-12-20 17:34 · 5곳 · 약 700MB (데모 폴더 `browser-late-menu-flicker-demo-ko/` 114MB · 설명 업로드 폴더 1.8MB · explain 의 slug 파일 diagrams · extra · narration · preview · out · scripts 28MB · 녹화용 작업 트리 `/tmp/blmf-base` 554MB · 임시 파일 2MB)

## 검수 요청

- 검수 요청 · 2026-12-20 17:35
