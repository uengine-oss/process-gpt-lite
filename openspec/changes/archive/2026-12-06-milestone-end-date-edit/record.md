## 받은 요청

- 2026-12-07 03:56 · 대시보드 「새 요청」(휴대폰 화면 녹화 4분 10초, 글 없음). 오케스트레이터가 세 change로 나눴고, 이 change는 녹화의 2:38~4:05(마일스톤) 부분이다.
- 바로 구현하는 change다(계획 검토 아님). 스펙 델타와 design.md는 구현 후 실제 내용에 맞춰 작성했다.

## 결정 · 번호

- 결정 기록: D-1207-21(수정할 수 있는 사람 = 주인 + 추가한 사람, 함께하는 사람도 추가 가능) · D-1207-22(말로 수정하는 기능은 주인만 사용 가능) — 모두 위임 판단. process-gpt `docs/decisions/2026-12.md`, PR uengine-oss/process-gpt#41
- SQL: 없음. 저장은 지금처럼 방 메시지 행(`kind='note'`, `content.projectMilestones`)에 하며, 넣은 사람(`createdBy`) · 바꾼 사람(`change.who`)은 해당 JSON 안에 들어간다. `deploy.json`은 `{}` + 홈페이지 브랜치.

## 한 일

- **끝 날짜.** 패널 「+ 더하기」에 시작 · 끝(선택) 두 칸을 둔다. 끝이 시작보다 앞이면 입력을 막는다. 기간은 「12. 21.(월) ~ 12. 23.(수)」 형식으로 표시된다.
- **고치기.** 마일스톤 줄을 누르면 그 자리에서 고치기 화면이 열린다(이름 · 시작 · 끝 · 「지우기」 · 「말한 곳 보기」). 끝을 비우면 하루짜리가 된다. 변경 사항이 없으면 그대로 두고, 다른 항목과 같은 날 · 같은 이름이 되면 거절한다. 서버 경로는 `PATCH /threads/:id/milestones/:item`이다.
- **누가 고치나.** 고칠 수 있는 사람은 프로젝트 주인과 그 날짜를 넣은 사람이다. AI가 넣은 날짜는 주인만 고친다. 함께하는 사람(초대를 수락한 참여자)도 날짜를 넣을 수 있고, 자기가 넣은 것만 고치거나 지울 수 있다. 다른 사람의 날짜를 누르면 누가 넣었는지와 「고쳐 달라고 말하기」가 보이고, 이를 누르면 입력창에 주인에게 요청하는 말이 채워진다. 서버는 다른 사람의 항목을 고치거나 지우려 하면 403(`not_yours`)을 반환한다. 말로 고치는 기능(방 판정 `milestone`)은 지금처럼 주인만 쓴다.
- **방의 칩.** 패널에서 넣기 · 고치기 · 지우기를 할 때마다 방에 「누가 · 무엇을」 칩이 남는다(함께하는 사람이면 「○○ 님이 …」). 「되돌리기」는 주인과 해당 변경을 한 사람에게만 보이고, 서버도 같은 규칙으로 제한한다. 변경 기록 목록은 주인에게만 보인다.
- **독립 검토에서 고친 것(6).** 가득 찬 목록에서 함께하는 사람의 추가로 다른 사람의 날짜가 밀려나던 문제, 함께하는 사람이 먼저 넣으면 주인의 첫 채우기가 막히던 문제, 날짜 칸에 배열이 들어오면 500이던 문제, 403에 사유 코드가 없던 문제, 프로젝트 목록을 읽기 전에 「되돌리기」가 잠깐 보이던 문제, 영어 입력창 문구에서 연도가 날짜에 붙던 문제. 남은 두 가지(이름의 대소문자만 바꾸기 · 기록이 20개를 넘으면 밀려남)는 design.md 「위험」에 적었다.
- **녹화 속 이름.** 시험 고정 자료의 프로젝트 이름이 요청 녹화 속 교육 이름과 겹치지 않도록 「신입 교육」으로 바꿨다.

## 커밋

- `f56a0a9b` 마일스톤 끝 날짜 · 고치기 — 주인과 넣은 사람만, 함께하는 사람은 「고쳐 달라고 말하기」
- `2a79f57f` 문서(스펙 델타 · design.md · 카탈로그 §137 · CHANGELOG · 이 기록) · 시험용 고정 자료 이름 · 영상 장면

## 시험

- 단위 PMS-U-01~10 10/10, 통합 PMS-I-01~10 10/10(개발 DB, 가짜 판정 · 모델 · 에이전트), Playwright F-PME-01~07 7/7 · F-PMS-01~10 10/10(PC 1280 · 휴대폰 390, 낮 · 밤).
- 관련 화면 시험 7개 파일(`project-members` · `project-plan` · `project-fork-thread` · `mail-to-project` · `message-sender` · `project-milestones` · `milestone-edit`) 49/51. 실패 2개(`message-sender` F-MS-01 · 02)는 로그인 단계의 `TypeError: fetch failed`다. 이 파일의 시험은 자체 스택을 띄우지 않고 외부 API 주소(공용 :8787, 이번 작업에서 쓰지 않음)에 연결하므로 이 변경과 무관하다.
- 서버 전체 회귀: 341개 파일 3155/3164. 실패한 9개(`agentTurn.integration` · `folderFindOpen` · `legacyOffice` · `mailAttachments.integration` · `ontology-evidence` · `process-run-fixes` · `projectRoom.integration` · `review` · `scheduleTenant.integration`)는 main(24e6405c)에서도 동일하게 실패한다(실제 모델 키 · 공용 설치의 모듈 · 기존 안내 문구 등, 이 변경과 무관).
- `openspec validate milestone-end-date-edit --strict` 통과, Mermaid 그림 3/3.

## 영상

- 데모(대역 사용 — AI가 찾은 날짜 두 개는 데이터로 미리 입력함, 모델 · 판정 · 에이전트는 빈 대역이며 녹화 중 호출되지 않음. 화면 · 서버 · 개발 DB는 실제): https://youtu.be/6pCkMIcuhqw (2:17, 일부 공개)
- 구현 설명: https://youtu.be/pzAZyaL0Q9I (3:06, 일부 공개)
- 원본 폴더: `pgpt-pro/demo/product/milestone-edit-demo-ko/` · `pgpt-pro/demo/explain/`(slug `milestone-edit-ko`) · `pgpt-pro/demo/product/milestone-edit-explain-ko/`
- 스펙 증거: `openspec/specs/project-room/e2e/results/milestone-edit-demo-ko-frame-01~06.webp`, 화면 시험 사진 `f-pme-*.png`

## 튜토리얼 · 제품 페이지

- 홈페이지 작업 트리 `/private/tmp/claude-501/s/590119941416/scratchpad/site-milestone-end-date-edit`(브랜치 `feat/milestone-end-date-edit`, 커밋 96a0d90, push하지 않음) — 튜토리얼 13장 「따라 하기 7 — 프로젝트 마일스톤에 끝 날짜 넣고 고치기」(그림 6장 · 데모 영상 · 확인 문제 5개), 제품 소개 페이지(팀 협업 기능 카드 · 주제 목록 · 영상 링크 · 갤러리 카드). 영문판은 만들지 않았다.

## 운영 SQL

- 없음.

## 남은 것

- 이름의 대소문자만 바꾸면 같은 항목으로 판단해 그대로 둔다(design.md 위험).
- 마감 전 알림 · 완료 표시(proposal 「범위 밖」).
- 말로 고치는 기능에도 「넣은 사람만」 규칙을 적용할지(D-1207-22 — 함께하는 사람의 말이 실제로 쓰이는지 확인한 뒤).
- 홈페이지 push · 영문판.

## 검수 요청

- 검수 요청 · 2026-12-07 06:01
