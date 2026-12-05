## 1. 서버 (lib/roomTrash.js · routes/roomTrash.js)

- [x] 1.1 프로젝트 휴지통: kind project ↔ project_trash 한 문장 + 휴지통 방의 표시, 두 번 누르기 already — RT-I-01 · 02
- [x] 1.2 막기: 답을 쓰는 중 busy · 브라우저 작업 busy_task · 예약 작업 scheduled(멈춘 것은 통과) · 남의 것 404 — RT-01 · RT-I-03
- [x] 1.3 대화 휴지통: 행을 <사람>/trash 로 · 메시지를 휴지통 방으로(한 문장, 쓸어 담기), 되돌리기는 따로 묶어 채팅으로(늦은 행 합치기) — RT-I-04 · 05
- [x] 1.4 대화 막기: standing · busy(대화를 모르는 턴 포함) · busy_task · 남의 것 404 — RT-02 · RT-I-06
- [x] 1.5 영구 삭제는 휴지통에 있는 것만 · 프로젝트는 cascade + 주제 행 · 표시, 대화는 행 + 메시지 — RT-I-07
- [x] 1.6 옮겨 온 대화는 영구 삭제 전에 채팅으로(returnMoved) — RT-I-09
- [x] 1.7 GET /trash(최근 것부터, 대화는 메시지 수) · 라우트 — RT-03 · RT-I-08
- [x] 1.8 휴지통 프로젝트에 말 보내기 409 trashed — F-PD-02
- [x] 1.9 검색(lib/search.js)은 휴지통 방 · 휴지통 프로젝트의 메시지를 찾지 않음 — RT-I-10

## 2. 화면 (RoomTrash.vue · ProjectList.vue · ThreadList.vue · stores/app.js)

- [x] 2.1 줄의 「…」(포인터) · 오른쪽 단추 · 길게 누르기 → 메뉴(휴대폰은 아래 시트) — F-PD-01 · 03 · 05
- [x] 2.2 확인 창(무엇이 어디로) · 까닭 보이기 — F-PD-01 · 04
- [x] 2.3 아래 알림 「되돌리기」 6초 — F-PD-01 · 03
- [x] 2.4 휴지통 시트(최근 것부터 · 되돌리기 · 영구 삭제 확인) — F-PD-02 · 05
- [x] 2.5 열어 둔 프로젝트 · 걸러 본 대화가 지워지면 첫 화면으로, 다른 화면은 실시간 이벤트로 — F-PD-02
- [x] 2.6 영어 사전(ko-en.json) 16 · 15 줄
- [x] 2.7 대화 목록의 길게 누르기 · 오른쪽 단추가 메뉴로 — F-TM-08 · 09 고침

## 3. 시험 · 문서

- [x] 3.1 단위 RT-01~05
- [x] 3.2 통합 RT-I-01~10(개발 DB)
- [x] 3.3 Playwright F-PD-01~05(자기 스택 · 모델 없음), F-TM 회귀
- [x] 3.4 스펙 `project-thread-delete`(새로) · `thread-to-project`(고침), 이 ADR(그림 3개, check_mermaid 3/3), 설계 노트, 회귀 카탈로그 §124, 변경 기록
