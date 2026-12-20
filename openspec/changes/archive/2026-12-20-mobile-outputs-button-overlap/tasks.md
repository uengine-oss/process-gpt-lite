## 1. 재현

- [x] 1.1 F-MOO-02 · 03 고치기 전 코드의 실제 Lite 화면(휴대폰 390, 맨 아래 「내 PC」 실행 카드, 자판 올림)에서 묶음이 카드 아래쪽을 가리는지 확인(`MOO_BEFORE=1`, 사진 `moo-00-before-*`)

## 2. 고침

- [x] 2.1 「좁으면 입력창을 가리지 않는 더미」 자판이 올라와 있어도 목록이 묶음 몫의 공간을 그대로 둔다(묶음 자리는 pile-lower-more-room 결정 그대로)

## 3. 시험 · 회귀

- [x] 3.1 MOO-U-01 단위 시험, AS-U-05b · PLR-U-04 의 자판 줄을 새 규칙으로(`server/test/chatArtifacts.test.js`)
- [x] 3.2 F-MOO-01 · 02 · 03 실제 Lite 화면 Playwright(`e2e/tests/feature/mobile-outputs-overlap.spec.js`) — 채팅 밝은 · 밤 · 프로젝트 방, 자판 올림 · 내림, 회귀 카탈로그(`e2e/README.md`)에 추가
- [x] 3.3 F-PLR-06 을 새 규칙으로 고치고 pile-lower-more-room · compact-composer · chat-artifacts 회귀

## 4. 문서

- [x] 4.1 스펙 델타 `specs/chat-artifacts/spec.md`(MODIFIED)와 `design.md` 를 구현에 맞춰 작성
- [x] 4.2 spec-check 독립 검증
