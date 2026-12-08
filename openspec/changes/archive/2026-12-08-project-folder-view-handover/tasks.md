## 1. 12-07 계획 · 구현 · 추가 범위(완료 — 자세한 내용은 record.md 「한 일」 · 「커밋」)

- [x] 1.1 폴더 보기 · 이 폴더 맡기기 · 받기 · 거절 · 거두기 · 사건(SQL 079)
- [x] 1.2 전체를 꺼낸 작업본 + 맡은 폴더만 담기 + 병합할 때 범위 검사 · 범위 밖 변경 되돌리기(D-1207-25)
- [x] 1.3 끌어다 맡기기 · 폴더 링크 · 「사람」 줄 · 사람 끌기 · 지도 원천 `project_handover`(D-1207-26~29)
- [x] 1.4 시험(단위 · 통합 I01~I12 · Playwright F-PFH-E01~E10) · 영상 · 튜토리얼

## 2. 12-08 피드백 — 범위 밖까지 병합(「범위밖의 수정도 원하는 경우 병합할 수 있어야」)

- [x] 2.1 서버: 병합 요청은 범위 밖이 있어도 받고, 방 카드 · 하위 방 줄 · 주인 알림 · 사건 `requested`에 범위 밖 수와 경로를 붙인다(`server/lib/projectForks.js` request)
- [x] 2.2 서버: 병합 `includeOutOfScope: true`(불리언 참 그대로만)일 때만 범위 검사를 넘긴다 · 권한 `mergeOutside` = 주인(아니면 403) · 폴더 속성 파일은 409 `scope_never` · 검토 응답에 `outsideNever`(`server/lib/projectForks.js` · `server/routes/projectForks.js`)
- [x] 2.3 서버: 범위 밖까지 병합한 사실을 방 병합 카드 · 하위 방 줄 · 만든 사람 알림 · 사건 `merged`(`data.outside`, 수행자 = 병합한 사람)에 남긴다 · 일반 포크는 그대로
- [x] 2.4 화면: 요청 창 보내기를 켠 채 범위 밖 목록 안내 · 검토 창 「병합」 비활성 + 「범위 밖까지 병합…」 → 확인 상자(경로 전부 · 취소) → 「범위 밖까지 병합」 · 방 요청 카드에 「맡은 폴더 「<경로>/」 밖 변경 N개」(`src/components/ForkReviewSheet.vue` · `Message.vue` · `ForkBar.vue`)
- [x] 2.5 단위 F-PFH-04 · F-PFH-08, 통합 I05 · I11 · I13, 기존 I01~I12 · F-PF 통합 회귀(`server/test/projectHandovers*.test.js` · `projectForks.integration.test.js`)
- [x] 2.6 Playwright F-PFH-E03(보내기 켜짐) · E11(PC 1280) · E12(휴대폰 390 밤), 기존 E01~E10 회귀(`e2e/tests/feature/project-folder-handover.spec.js`)
- [x] 2.7 스펙 델타(project-room 「맡은 폴더 밖의 변경은 기본으로 병합하지 않고, 병합하는 사람이 고르면 함께 병합한다」 · F-PFH-30~33 · 사건 · 지도 원천 문장) · design 「2026-12-08」 절(바뀐 Q2 · 그림) · e2e/README §140 · record.md
- [x] 2.8 데모 · 구현 설명 영상에 「범위 밖까지 병합」 장면을 더해 다시 만들기 · 유튜브 일부 공개(데모 0bA7xVlCNso · 설명 ou5E7ukX4BQ) · record.md 「영상」
- [ ] 2.9 (후보 — 이번에 넣지 않음) 「범위 안만 병합(범위 밖 제외)」
