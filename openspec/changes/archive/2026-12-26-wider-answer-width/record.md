# 기록
- 검증 · 2026-12-26 18:57 · 단계 A+B · 통과 (verify.md)

## 시험
- 새 시험 `e2e/tests/feature/wider-answer-width.spec.js`(F-WAW-01~05): 고친 코드 10건 통과. F-WAW-01~04 의 7건은 고치기 전 코드(2159ee03)에서 PC 5건 실패(오른쪽 끝이 입력창보다 88px 안쪽), 휴대폰 2건 통과. F-WAW-05(문서 답 카드가 되는 두 답이 끝나는 순간의 폭 · 1512 · 800 · 휴대폰 390)는 카드를 넓히기 전 코드에서 3건 모두 실패.
- 기존 시험: context-menu-actions 6 · plan-guard 7 · project-members 9 · turn-plan 12 · chat-link-contrast 5 · search-result-jump 8 · tablet-longpress-menus 4 · web-answer-evidence 6 통과. 단위 linkColors 6 통과. 빌드 성공.
- 문서 답 카드를 넓힌 뒤 다시 돌린 것: tablet-longpress-menus 4 · chat-link-contrast 5 · turn-plan 12 · web-answer-evidence 6 통과, 빌드 성공. context-menu-actions 는 첫 실행에서 1건 실패(5 실행 안 됨), 코드를 바꾸지 않고 다시 돌린 두 번은 6건 모두 통과. 실패 화면에서는 시험이 답을 가운데로 옮긴 뒤 대화가 맨 아래로 내려가 있었다. 같은 때 영상 렌더가 돌고 있어 느려진 탓으로 보지만 확인한 원인은 아니다. plan-guard · project-members · search-result-jump · 단위 linkColors 는 다시 돌리지 않았다.
- main 을 합친 뒤 새 시험 10건과 빌드를 다시 돌려 통과.
- 끝까지 못 돌린 것: multi-select-messages(1 실패 · 8 실행 안 됨) · project-fork-thread(1 실패 · 4 실행 안 됨) · answer-share-project(4 통과 · 1 실패 · 8 실행 안 됨). 공용 개발 DB 에 `pro_projects` 테이블이 없어 프로젝트 만들기가 실패한다. 앞의 두 파일은 고치기 전 코드에서도 같은 오류로 멈춘다. answer-share-project 는 서버 기록에서 같은 오류를 확인했고 고치기 전 코드로는 돌리지 않았다.
- 422px · 424px 폭에 기대는 기존 시험은 없어 고친 기존 시험이 없다.
- 사진: 고친 뒤 `e2e/results/f-waw-*.png`, 고치기 전 `e2e/results/before/f-waw-*.png`(같은 예시 대화 · 창 1512 낮/밤 · 휴대폰 390 낮/밤)

## 후속(독립 검증의 권고 포함)
- 문서 답 카드(`# 제목` 답 · 600자가 넘고 목록이 네 줄 이상인 답)도 칸 전체로 넓혔다. 처음에는 범위 밖으로 두었다가 바꿨다(해결됨).
- 만드는 중에 문서 답이 될지 가리는 조건은 화면(`ChatColumn.vue` 의 `draftIsDoc`)과 서버(`server/lib/agent.js`)에 따로 있다. 하나를 바꾸면 다른 하나도 바꾼다. 서버 쪽에는 아직 이 주석이 없다.
- 긴 목록 답을 도중에 멈추면 서버가 문서 답으로 바꾸지 않아, 줄이 짧은 답은 멈춘 순간 내용 폭으로 줄 수 있다(코드로 본 것, 화면에서는 확인하지 않음).
- 1024px 창에서 스크롤 중에는 넓어진 답의 오른쪽 끝이 산출물 더미 밑에 놓일 수 있다. 맨 아래에서는 비켜난다.
- 문서를 옆에 연 화면은 같은 규칙(옆 자리 40px 미만)을 쓰는 800px 창으로 대신 확인했다.
- 옆 자리가 112~131px 인 창에서 답의 가운데가 산출물 더미 높이에 오면 「⋯」와 더미가 겹칠 수 있다(계산값, 화면에서는 확인하지 않음).

## 영상

- 데모(실제 앱 화면 · 대화 글은 미리 넣은 예시 · 모델은 부르지 않음): https://youtu.be/biq4sUGHzhA (1:12, 일부 공개)
- 구현 설명: https://youtu.be/FtSrO2bDwig (1:46, 일부 공개) · 이전 버전: https://youtu.be/V2_Rtg_lXgY
- 제작 파일 삭제 · 2026-12-26 19:16 · 19곳 · 70MB
- 제작 파일 삭제 · 2026-12-26 19:35 · 22곳 · 62MB (구현 설명 새 판)
- 검증 · 2026-12-26 19:24 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-26 19:35
