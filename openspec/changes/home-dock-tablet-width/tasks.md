# 작업 — home-dock-tablet-width

즉시 구현하는 change다(계획 검토가 아님). 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목은 체크했다.

## 1. 원인

- [x] 1.1 수정 전 코드(origin/main 38b2f37b)로 사용자 화면(가로 태블릿 1000 · 문서 없음 · 대화 열림)을 재현했다. Home 단추는 켜져 있었지만 `HomeDock`은 DOM에 없었고(0개), 흐릿한 띠는 머리줄 유리 뒤로 비친 채팅 메시지였다.
- [x] 1.2 원인은 추정(`folded` · 머리줄 뒤로 밀린 `over`)과 달랐다. 휴대폰(창 ≤ 760)과 넓은 화면(페이지 > 1000) 사이 폭에는 Home을 표시하는 규칙이 없었다. `dockShown`은 넓은 화면을, `mobileHome`은 휴대폰을 조건으로 삼았고, `leftKind`가 `null`이라 `leftColumnPlace`까지 도달하지 않았다.
- [x] 1.3 같은 표시 누락이 발생하는 다른 화면을 점검했다. 세로 태블릿 768, 메신저를 붙인 PC(페이지 868), 문서 창을 연 768 · 1000에서도 Home이 보이지 않았다. 프로젝트 · 프로세스 목록도 같은 폭에서 보이지 않는다(범위 밖, design.md에 기록).

## 2. 수정(스펙 `home-dock`의 네 Requirement)

- [x] 2.1 `src/leftColumn.js`: 두 기준 폭(`PHONE_W` · `WIDE_W`, `isPhone` · `isWide`)을 옮겼다. `leftColumnPlace`에 `phone`을 추가해 넓지 않은 페이지의 Home을 `over`로 배치한다. 초깃값을 정하는 `homeAtStart`를 추가했다.
- [x] 2.2 `src/viewport.js`: `narrow` · `wideLayout`이 같은 함수를 사용한다(값은 그대로).
- [x] 2.3 `src/views/MainView.vue`: `leftKind`는 휴대폰일 때만 `null`이다. `dockShown`에서 넓은 화면 조건을 뺐다. 패널 · 바깥 누르기 · Esc에는 기존 구현을 그대로 사용한다.
- [x] 2.4 `src/stores/app.js`: `dockOpen`의 초깃값을 `homeAtStart`로 정했다. 태블릿 폭에서는 닫아 둔다.
- [x] 2.5 `src/components/HomeDock.vue`: 채팅 위 패널의 당겨서 새로고침 표시를 패널 상단(18px)으로 옮겼다. `TopBar.vue`는 주석만 바꿨다.

## 3. 시험

- [x] 3.1 단위 시험 `server/test/homeDockPlace.test.js` HW-U-01~08: 폭별 배치, 320~2400의 모든 폭, 문서 옆 배치, 패널 폭, 메신저 PC, 경계, 목록 유지, 초깃값. 기존 `docLayout.test.js`도 함께 실행했다.
- [x] 3.2 Playwright `e2e/tests/feature/home-dock-width.spec.js` F-HW-01~06(자체 스택). 수정 전 코드에서 여섯 시험이 모두 실패하는 것을 확인했다.
- [x] 3.3 관련 기존 시험을 다시 실행했다. doc-layout F-DL, chat-thread-list F-CT, conversations F-CV, home-dismiss, chat-artifacts F-AS, 화면 스모크, app-window, messenger-dock, compact-composer, office-close-always-visible, stack-plan-share-menu.
- [x] 3.4 `vite build`
- [x] 3.5 화면 사진을 직접 열어 확인했다. PC 1280 · 1600, 가로 태블릿 1000, 세로 태블릿 768, 휴대폰 360 · 390, 밤 테마, 문서 옆, 메신저 PC.

## 4. 문서

- [x] 4.1 스펙 델타 `home-dock`(새 capability, `openspec validate home-dock-tablet-width`)
- [x] 4.2 design.md(ADR · Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 4.3 카탈로그 §145, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [ ] 5.1 데모(가나정밀 · 윤가람): 가로 태블릿에서 수정 전(빈 화면)과 수정 후(Home 패널 · 세 가지 닫기 방법)를 보여 준다. 이어서 세로 태블릿, 휴대폰, PC를 보여 준다.
- [ ] 5.2 구현 설명: 문제를 재현한 슬라이드 → 원인(두 기준 폭 사이의 규칙 누락) → 규칙 → 폭별 배치 → 시험 결과

## 6. 사람이 확인할 것

- [ ] 6.1 실제 가로 태블릿에서 Home 단추를 누르면 채팅 위에 Home이 보이고 세 가지 방법으로 닫을 수 있는지
- [ ] 6.2 태블릿 폭에서 앱을 열 때 Home을 닫아 두는 것(design.md 결정 3)이 적절한지
- [ ] 6.3 프로젝트 · 프로세스 목록의 동일한 표시 누락을 별도 change로 수정할지
