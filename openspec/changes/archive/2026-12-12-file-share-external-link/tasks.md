# 작업 — file-share-external-link

대시보드(PO) 요청이다. 처음에는 스펙 델타 · design 초안을 먼저 쓰고 검증(12-11 22:11, 고칠 것 4 · 물을 것 1)에서 멈췄다. 사용자 결정(12-11 — 기본 길 A, 회사 밖 사람은 Google 로만)을 받아 구현했다. 끝낸 항목은 체크한다.

## 1. 서버
- [x] 1.1 `server/sql/085_share_links.sql` — `pro_share_links`(보낸 사람 × 카드 살아 있는 링크 하나 · 30일 · 끈 때) · `pro_share_link_views`(링크 × 연 사람: 처음 · 마지막 · 횟수 · 이름 · 주소), RLS 켬 · 정책 없음 · 권한 거둠, 개발 DB 에 두 번 실행(운영 실행 안 함)
- [x] 1.2 `server/lib/shareLinks.js` — 링크 값(id + 서명 192비트, 키 표지 따로), 만들기(팀 공유의 `myFiles` · 비공개 거절 · 끝난 행 끄기 · 90일 지난 행 지우기 · 한도 1분 20 · 살아 있는 500), 로그인 전 정보, 열기(연 기록 · 보낸 사람은 세지 않음 · 15분 서명 주소 둘), 끄기, 열어 본 사람, 종류(이름으로)
- [x] 1.3 `server/routes/shareLinks.js` — 경로 6개, 링크 화면 경로는 주소의 회사(`here`) · 토큰만 확인(`signedIn` — 팀 · 회사 사람 확인 없음), `no-store` · `no-referrer`, raw 는 Range 206 · 416 · 403 · 401 · 404
- [x] 1.4 이어 받기: `lib/artifactsZip.js` `openOf(src, size, range)` · `lib/folders/seats.js` `lazyFile(…, start)` — 저장소 Range · 작업 공간 파일 · git
- [x] 1.5 `/api/config` 에 `gateway` · `shareLinkStart`, 설정 `PRO_SHARE_LINK_START_URL`(기본 빈 값) — `server/.env.example` · `install/README.md`

## 2. 화면
- [x] 2.1 파일 메뉴 「다른 앱으로 보내기」(내려받기 다음 · 지식에 정리 앞, `canShare` 와 같은 조건) · 단계 `ShareLinkStep.vue`(공유 창 · 링크 복사 · 끄기 확인 · 새 링크 · 열어 본 사람)
- [x] 2.2 링크 화면 `/s/:token`(`ShareLinkView.vue` — 로그인 전 · 보기 · 꺼짐 · 파일 없음 · 앱 안 브라우저 → 바깥 브라우저 · 회사 주소의 Google 안내 · 「내 회사로 시작하기」)
- [x] 2.3 로그인 뒤 돌아오기: `src/shareLink.js`(이 창 30분) · `LoginView.vue` · `AuthDone.vue`(`/api/me` 없이 링크로)
- [x] 2.4 한영 사전(`src/i18n/ko-en.json`) · `node --test test/i18n-dictionary.test.js`

## 3. 시험 · 스펙 · 기록
- [x] 3.1 단위 `server/test/shareLinks.test.js` FSL-U-01~04
- [x] 3.2 통합 `server/test/shareLinks.integration.test.js` FSL-I-01~12(회사 주소처럼 · 실제 로그인 토큰 · 서버 두 대)
- [x] 3.3 Playwright `e2e/tests/feature/file-share-external-link.spec.js` F-FSL-00~09(휴대폰 390 밤 · 밝은, PC 1280, 카톡 안 브라우저, 다른 회사 주소) · 사진 `e2e/results/`
- [x] 3.4 이웃 회귀(단위) · `vite build`
- [x] 3.5 스펙 델타 `file-share-link`(ADDED 10) · `chat-artifacts`(MODIFIED 1), design.md 를 구현에 맞춤 · spec-check
- [x] 3.6 CHANGELOG · e2e/README 카탈로그 절
- [x] 3.7 영상 두 편(데모 m_DGECQOZGI · 구현 설명 HpCchfSV3Bk, 일부 공개) → record.md 「## 영상」 · 제작 파일 지움
- [ ] 3.8 PR · 검수 요청
