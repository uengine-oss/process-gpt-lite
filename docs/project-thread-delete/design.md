# 프로젝트 · 대화 지우기 — 설계 노트

스펙 `openspec/specs/project-thread-delete` · ADR `openspec/changes/archive/2026-12-05-project-thread-delete/design.md` · 회귀 카탈로그 §125 · 작업 보드 M-1205-01.

## 2026-12-05 — 처음 만듦

### 무엇을 왜
요청(작업 보드): 「프로젝트나 채팅 쓰레드를 삭제할 방법? Hark.com 가서 ui모방」. 그때 Lite에는 프로젝트도, 판단 모델이 나눈 채팅의 대화도 지울 방법이 없었다. Hark의 흐름(줄의 「…」 · 길게 누르기 → 빨간 「삭제」 → 확인 창 → 「되돌리기」)을 우리 디자인으로 다시 만들었다. Hark는 로그인해야 목록이 보여 첫 화면만 확인했다. 흐름은 사내 Hark UI 분석 문서와 흔한 모바일 앱 패턴을 참고했다.

### 구성 요소와 흐름
- 서버 `server/lib/roomTrash.js`: 프로젝트는 `pro_threads.kind`를 `project` ↔ `project_trash`로 바꾸고, 사람마다 하나 있는 휴지통 방(`kind='trash'`)에 표시(`trash_mark`)를 남긴다. 대화는 `context_threads` 행을 `<사람>/trash` 열쇠로, 메시지를 휴지통 방으로 옮긴다(`content.trashed`). 두 경우 모두 행을 확보하는 문장 하나로 옮긴다. 되돌리기는 거꾸로 하되, 대화의 메시지는 `aside`로 묶어 채팅으로 되돌려 다른 대화를 함께 가져오지 않는다. 영구 삭제는 휴지통에 있는 항목만 대상으로 하고, 프로젝트를 지우기 전에 옮겨 온 대화를 채팅으로 돌린다(`returnMoved`).
- 라우트 `server/routes/roomTrash.js`: `POST /threads/:id/trash · restore`, `DELETE /threads/:id`, `POST /conversations/:cid/trash · restore`, `DELETE /conversations/:cid`, `GET /trash`. `index.js`는 휴지통 프로젝트에 말을 보내면 409 `trashed`로 답한다.
- 화면: `RoomTrash.vue` 하나가 행 메뉴 · 확인 창 · 「되돌리기」 알림 · 휴지통 시트를 그린다(스토어 `trashMenu` · `trashAsk` · `trashUndo` · `trashOpen`). `ProjectList.vue` · `ThreadList.vue`는 줄의 「…」 · `v-hold`(길게 누르기 · 오른쪽 단추) · 「휴지통」 단추만 더했다. 문구 규칙은 `src/roomTrash.js`(단위 시험 RT-05).
- 실시간 이벤트: `thread.trashed` · `thread.restored` · `conversation.trashed` · `conversation.restored` · `trash` → `app.onTrashed`.

### 고른 것과 버린 것(작업 보드 결정 · 위임 판단)
1. 지우기 = 휴지통(되돌릴 수 있음), 새 테이블 · 열 없음 — 운영 SQL 없이 내보낼 수 있다. 버린 안: `status` 열에 표시(턴마다 덮어씀), 새 열 `trashed_at`(운영 SQL, 모든 프로젝트 질의에 조건 추가).
2. 지울 수 있는 사람은 본인뿐. 결과가 계속 쓰이는 곳(답을 쓰는 중 · 브라우저 작업 · 예약 작업, 예약 작업 · 브리프 대화)은 409로 거절한다. 버린 안: 지우면서 예약 작업도 멈추기(사람이 모르는 사이에 꺼짐).
3. Hark 흐름을 따른다: 줄의 메뉴 → 확인 창 → 6초 「되돌리기」 알림 + 휴지통. 자동 비우기는 이번에 넣지 않았다. 버린 안: 밀어서 지우기(휴대폰의 가로 스크롤 · 뒤로 가기 몸짓과 겹침).
4. 대화 목록의 길게 누르기 · 오른쪽 단추는 이제 행의 메뉴를 연다(「프로젝트로 옮기기」 · 「삭제」). 폴더 단추는 지금처럼 바로 옮기기 창을 연다.
5. 프로젝트를 영구 삭제할 때 옮겨 온 대화는 채팅으로 돌린다 — 스펙 `thread-to-project`에 미리 적혀 있던 약속이다.

### 시험
- 단위 `server/test/roomTrash.test.js` RT-01~05, 통합 `server/test/roomTrash.integration.test.js` RT-I-01~10, Playwright `e2e/tests/feature/project-thread-delete.spec.js` F-PD-01~05, `thread-to-project.spec.js` F-TM-08 · 09 고침.

### 남은 것
- 자동 비우기(30일): 지운 시각은 이미 있다(프로젝트 표시의 `at`, 대화 행의 `updated_at`).
- 필터링한 대화의 막대(「다른 대화 ▾」)와 프로젝트 안 주제 줄에서 지우기.
- 휴지통에 있는 프로젝트로 옮겨 온 대화에 따로 묶여 오는 줄(메일)은 채팅으로 간다 — ADR Risks.
- 실기기(iOS · Android) 길게 누르기 확인.

## 2026-12-06 — 함께하는 프로젝트는 주인만 지운다

### 무엇을 왜
main 에 프로젝트 함께 쓰기(#216)가 들어오면서, 다른 사람이 주인이고 내가 함께하는 프로젝트도 내 목록에 「…님의 프로젝트」 표와 함께 보이게 되었다. 그 줄에도 메뉴와 「삭제」가 나왔지만, 서버(`lib/roomTrash.js`)는 본인 프로젝트만 지우므로 함께하는 사람이 누르면 「찾을 수 없음」 오류가 났다.

### 고른 것과 버린 것(위임 판단 — 오케스트레이터가 사용자에게 알림)
- 프로젝트는 주인만 지운다. 함께하는 사람의 줄에는 「삭제」가 없고, 같은 메뉴에 「프로젝트에서 나가기」 하나가 있다(`ProjectList.vue` 가 `p.member` 이면 `trashMenu.leave`). 확인 창은 지우기와 같은 `RoomTrash.vue` 의 것을 `mode: 'leave'` 로 쓰고(문구 `src/roomTrash.js` `leaveText` · `leftText`), 나가기는 #216 의 사람 시트가 쓰는 `app.removeProjectMember(id, 나)` 그대로다. 새 서버 API 는 없다.
- 휴지통으로 가는 것이 아니므로 「되돌리기」 알림 대신 입력창 위에 「「이름」 프로젝트에서 나왔어요」를 보인다. 열어 둔 프로젝트였으면 `/projects` 로 간다(사람 시트의 나가기와 같음).
- 버린 안: 함께하는 사람의 줄에는 메뉴를 아예 두지 않기 — #216 에 나가기 길이 이미 있어, 같은 자리에서 고를 수 있게 했다. 함께하는 사람이 「삭제」를 누르면 서버가 주인의 프로젝트를 지우게 하기 — 주인의 것을 남이 지우는 일이라 버렸다.

### 시험
- 단위 RT-06, Playwright F-PD-06(390 길게 누르기 · 1280 「…」 · 오른쪽 단추 · 키보드 · 내 프로젝트는 그대로 「삭제」 · 나가기 → `left`, 주인에게는 그대로).
