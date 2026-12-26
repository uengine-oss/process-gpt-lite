# 기록
- 검증 · 2026-12-26 18:57 · 단계 A+B · 통과 (verify.md)

## 시험
- 새 시험 `e2e/tests/feature/wider-answer-width.spec.js`(F-WAW-01~04): 고친 코드 7건 통과. 고치기 전 코드(2159ee03)에서는 PC 5건 실패(오른쪽 끝이 입력창보다 88px 안쪽), 휴대폰 2건 통과.
- 기존 시험: context-menu-actions 6 · plan-guard 7 · project-members 9 · turn-plan 12 · chat-link-contrast 5 · search-result-jump 8 · tablet-longpress-menus 4 · web-answer-evidence 6 통과. 단위 linkColors 6 통과. 빌드 성공.
- 끝까지 못 돌린 것: multi-select-messages(1 실패 · 8 실행 안 됨) · project-fork-thread(1 실패 · 4 실행 안 됨) · answer-share-project(4 통과 · 1 실패 · 8 실행 안 됨). 공용 개발 DB 에 `pro_projects` 테이블이 없어 프로젝트 만들기가 실패한다. 앞의 두 파일은 고치기 전 코드에서도 같은 오류로 멈춘다. answer-share-project 는 서버 기록에서 같은 오류를 확인했고 고치기 전 코드로는 돌리지 않았다.
- 422px · 424px 폭에 기대는 기존 시험은 없어 고친 기존 시험이 없다.
- 사진: 고친 뒤 `e2e/results/f-waw-*.png`, 고치기 전 `e2e/results/before/f-waw-*.png`(같은 예시 대화 · 창 1512 낮/밤 · 휴대폰 390 낮/밤)

## 후속(독립 검증의 권고 포함)
- **문서 답 카드는 424px 그대로다.** `# 제목`으로 시작하거나, 600자가 넘고 목록이 네 줄 이상인 긴 답은 끝나면 이 카드로 바뀐다. 뒤의 경우에는 만드는 중에 칸 전체이던 폭이 끝나면서 424px 로 줄어든다. 카드 폭은 이번 범위 밖이라 두었다. 넓힐지는 PO 가 정한다.
- 문서를 옆에 연 화면은 같은 규칙(옆 자리 40px 미만)을 쓰는 800px 창으로 대신 확인했다.
- 옆 자리가 112~131px 인 창에서 답의 가운데가 산출물 더미 높이에 오면 「⋯」와 더미가 겹칠 수 있다(계산값, 화면에서는 확인하지 않음).

## 영상

- 데모(실제 앱 화면 · 대화 글은 미리 넣은 예시 · 모델은 부르지 않음): https://youtu.be/biq4sUGHzhA (1:12, 일부 공개)
- 구현 설명: https://youtu.be/V2_Rtg_lXgY (1:42, 일부 공개)
- 제작 파일 삭제 · 2026-12-26 19:16 · 19곳 · 70MB

## 검수 요청

- 검수 요청 · 2026-12-26 19:16
