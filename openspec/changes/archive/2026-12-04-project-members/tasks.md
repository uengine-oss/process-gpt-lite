## 1. 데이터

- [x] 1.1 `server/sql/077_project_members.sql` 작성 — `pro_project_members`(상태 다섯 · `folder_grants`) · 색인 · RLS · `pro_folder_members` 트리거(초대 자체의 변경은 `pgl.project_grant`로 건너뜀), 멱등. 로컬 공용 개발 DB에 적용
- [x] 1.2 테이블이 없는 서버: 42P01을 1분간 캐시하고 참여자 없음으로 처리 · 초대 503 `not_ready`

## 2. 서버

- [x] 2.1 `lib/projectMembers.js` — `projectFor` · `turnThread` · `memberConversation` · 초대 · 수락(초대 행 잠금, 410 `void`, 403 `off_team`) · 거절 · 나가기 · 내보내기(`removed`) · `leaveTeam` · `inviteByWords` · `membersNote` · `roomPeople`
- [x] 2.2 `routes/projectMembers.js` — 사람 목록 · 초대 · 응답 · 내보내기, 이 프로젝트의 사람이 아니면 동일한 404
- [x] 2.3 `lib/projectAudience.js` · `lib/store.js` — 받는 사람 · `content.by` · `emitToRoom` · `memberView`
- [x] 2.4 `lib/agent.js` — 턴이 사용하는 방은 `turnThread`로 조회. 다음 작업 수행:
  - 해당 방에서만 대화에 접근(`ownsConversation`의 방 · `closedToChat` — 핀 · 열린 문서 · 라우터 · 기존에 사용하던 대화)
  - 방을 열 수 없으면 기록하지 않기
  - 프로젝트 방이 이동할 때 기존 대화 남기기(`keepOrigin`)
  - 멈추기는 자기 턴만 허용, 주인은 방의 어느 턴이든 허용
  - 다른 사람의 말 표시(`senderOf` · `toLlmHistory`)
  - `pinned` · `attached`를 `<사람>:<방>`으로 저장
- [x] 2.5 주인의 말만 반영: `projectNote.ownLine` · 계획 · 계획의 사이트(`planSitesOf`) · 방 판정 · 규칙은 주인의 턴에만 적용, 습관 카드는 `content.for`, 브라우저 작업의 요청 · 파일은 `content.by`로 구분
- [x] 2.6 폴더 권한: `grantFor` · `grantsFolders` · `revokeFor`, 수락 · 나감 · 제외 · 팀에서 제외를 한 트랜잭션으로 처리
- [x] 2.7 팀에서 내보내면 즉시 반영(`team.removeMember` → `leaveTeam`), 제외된 사람의 예약은 그 사람의 채팅으로 전달(`missions.reportTo`)
- [x] 2.8 함께하는 사람의 작업은 그 사람의 계정으로 처리(`mailOut.propose` · `driveWrite` · `gmailFiles` · `GET /threads/:id/turn`)
- [x] 2.9 초대 알림: 확실히 응답했거나 사용할 수 없을 때만 읽음 처리
- [x] 2.10 대화 옮기기: 함께 쓰는 프로젝트는 `confirm_members`에 참여자 포함, 되돌리기는 방의 누구의 턴이든 종료 대기
- [x] 2.11 말로 초대: 라우터 도구 `invite_to_project`, 이름은 팀원 목록과 구조적으로 대조

## 3. 화면

- [x] 3.1 `ProjectMembers.vue`:
  - 상단의 얼굴들 · 「+N」 · 「초대」
  - 사람 시트: 내보내기 · 초대 취소 · 나가기, 한 번 더 눌러 확인
- [x] 3.2 `ProjectInviteSheet.vue`: 메신저의 사람 선택 화면을 사용한다. 지난 대화 · 산출물이 보인다는 안내와 폴더 권한 · 제외된 사람에 대한 안내 문구를 넣는다
- [x] 3.3 홈 초대 카드(「수락」 · 「거절」, 보이는 내용 안내), 목록의 「<주인>님의 프로젝트」, 다른 사람의 말(왼쪽, 얼굴 · 이름), 계획은 읽기만 허용(「원칙은 프로젝트 주인만 고쳐요 · 읽기만 할 수 있어요」)
- [x] 3.4 답변의 공유 시트 「이 프로젝트에 사람 초대」, 대화 옮기기 시트의 함께 쓰는 사람 안내
- [x] 3.5 `src/i18n/ko-en.json` 영어

## 4. 시험 · 문서

- [x] 4.1 단위 PM-U-01…08 (`server/test/projectMembers.test.js`)
- [x] 4.2 통합 PM-I-01…12 (`server/test/projectMembers.integration.test.js`, 로컬 Supabase — 테이블 없음은 실제 42P01)
- [x] 4.3 Playwright F-PM-01…06 (`e2e/tests/feature/project-members.spec.js`, 증거 `openspec/specs/project-room/e2e/results/f-pm-*.png`)
- [x] 4.4 회귀 카탈로그 `e2e/README.md` §119
- [x] 4.5 스펙 `openspec/specs/project-room/spec.md` 「프로젝트를 여럿이」, 설계 노트 `docs/project-members/design.md`, `CHANGELOG.md`
- [x] 4.6 독립 검토 두 차례 및 검토 결과에 따른 수정

## 5. 운영

- [ ] 5.1 운영 Supabase에 SQL 077 적용 (병합 · 배포 시 리드가 수행)
