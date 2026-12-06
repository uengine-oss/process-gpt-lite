## 1. 서버

- [x] 1.1 `lib/projectRoom.js` — 프로젝트 대화방 찾기 · 만들기 · 참여자 맞추기(`sync`, 프로젝트마다 advisory lock), 탭의 방 조회(`roomFor`), 순수 규칙(`plan` · `roomName`)
- [x] 1.2 `lib/projectMembers.js` — 사람이 바뀌는 모든 곳(`tellRoom`)에서 대화방 참여자 맞추기, 「초대」 위치 안내(`INVITE_WHERE_KO` · `retryInvite` · `membersNote`)
- [x] 1.3 `lib/team/messenger.js` — 종류가 `project`인 방: 열 때 프로젝트 접근 권한 확인(`memberThread`), 단체방 초대 · 이름 바꾸기 거절, 목록 이름에 프로젝트 제목 사용, `users` · `participant` 내보내기
- [x] 1.4 `routes/projectMembers.js` — `GET /threads/:id/room`

## 2. 화면

- [x] 2.1 `src/projectRoomTab.js` — 화면의 프로젝트 · 칩 · 칩 되돌리기 · 자동으로 열기 규칙
- [x] 2.2 `stores/team.js` — `projectRooms` · `loadProjectRoom` · `openProjectRoom`, 「메시지」 단추로 열면 프로젝트 대화방 표시, `room` 이벤트의 `gone` 처리
- [x] 2.3 `Messenger.vue` · `RoomSettings.vue` — 「프로젝트 대화방」 칩과 목록, 「프로젝트」 표시, 방의 「초대」는 프로젝트 초대로 연결, 설정 안내
- [x] 2.4 `ProjectMembers.vue` — 방 위의 줄에서 「산출물 · 원칙」 상자 안의 「사람」 영역으로 이동(얼굴 다섯 · 「초대」 · 「대화방」 · 안내)
- [x] 2.5 `ArtifactList.vue` · `ArtifactStack.vue` · `MainView.vue` · `src/artifactScope.js` — 프로젝트 방에는 파일이 없어도 상자 표시, 더미 이름은 「원칙 · 사람」, 방 위의 사람 목록 줄 제거
- [x] 2.6 영문 사전(`src/i18n/ko-en.json`)

## 3. 시험

- [x] 3.1 단위 PM-U-09 · PM-U-10 · PM-U-11 (`server/test/projectRoom.test.js`)
- [x] 3.2 통합 PM-I-23 · PM-I-24 (`server/test/projectRoom.integration.test.js`), PM-I-01~22 정리 과정에 대화방 삭제 추가
- [x] 3.3 E2E F-PM-01 · 04 · 06 · 07 수정, F-PM-08 · F-PM-09 추가 (`e2e/tests/feature/project-members.spec.js`)

## 4. 문서

- [x] 4.1 스펙 `project-room` · `chat-artifacts`, 설계 노트 2026-12-05 절, 회귀 카탈로그, 변경 기록
