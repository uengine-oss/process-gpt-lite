## 재현 · 원인
- [x] 1.1 녹화 읽기(받아쓰기 · 프레임)
- [x] 1.2 에이전트 루프에서 누른 뒤 0.5초 고정 대기 후 바로 읽는 것 확인(서버 · 내 PC 같은 루프)
- [x] 1.3 깜빡임 계측: 흐림 층 · 하늘 그린 수 · 그림 프레임 · 화면 캡처 빈 프레임
## 고침
- [x] 2.1 누른 뒤 자리 잡을 때까지 다시 읽기(settleLook) — 서버 쪽이라 데스크톱 새 판 없음
- [x] 2.2 시스템 지시: 없다고 하기 전에 다시 읽기 · 다시 열기 · 스크롤 · 더보기
- [x] 2.3 Gemini 스킬에 도구 → 더보기 → Deep Research 길
- [x] 2.4 동작 판단 나란히 한 번 더(hedgedRead)
- [x] 2.5 독 카드 · 크게 보기의 흐림 층 제거, 라이브 화면이 보이는 동안 하늘 멈춤
## 시험
- [x] 3.1 단위 U-BS-01~07(server/test/browserSettle.test.js)
- [x] 3.2 늦게 뜨는 메뉴 AB-LM-01~02(server/test/browser-late-menu.test.js, 바꾸기 전 3/3 실패 · 뒤 통과)
- [x] 3.3 깜빡임 F-BF-01~03(e2e/tests/feature/browser-preview-flicker.spec.js)
- [x] 3.4 기존 브라우저 시험 묶음
- [x] 3.5 스펙 델타 · design.md · spec-check
- [ ] 3.6 영상 두 편 · 검수 요청
- [ ] 3.7 운영 반영 뒤 실제 Gemini 에서 확인(PO) · 120 Hz 맥 깜빡임 확인
