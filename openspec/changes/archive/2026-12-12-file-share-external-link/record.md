# 기록
- 검증 · 2026-12-11 22:11 · 단계 A+B · 고칠 것 4 · 물을 것 1 → 계획 검토로 멈춤 (verify.md)
- 검증 · 2026-12-12 06:14 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-12 06:19 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 06:23 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 06:32 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 사용자 결정
- 2026-12-12(오케스트레이터 전달): 링크로 처음 가입한 사람은 **(나) 링크 화면에서 파일을 처음 보기 전에 태어난 해만(만 14세 이상) 확인** — 「열어 본 사람」 기록은 확인한 뒤에만, 처음 안내의 규칙 · 문구를 다시 쓰고 이름 · 나머지 처음 안내는 앱 화면을 열 때. `PRO_SHARE_LINK_START_URL` 운영 값은 `https://www.process-gpt.io/`(기본은 빈 값 그대로, 운영 설정은 k8s — 이 change 에서 건드리지 않음). 데모는 바뀐 장면만 다시 찍는다.
- 2026-12-11(오케스트레이터 전달): 기본 길 A(곧바로 구현), 요청자 PO(proposal 승인 없음). 회사 밖 사람의 가입 길은 **(가) Google 로그인만** — 앱 안의 브라우저(카톡 등)는 `src/installEnv.js` 를 다시 써서 바깥 브라우저로. Process GPT 본판은 바꾸지 않음. 설계의 권한 · 테넌트 · 만료 · 서명 값 · 미리보기 결정은 그대로. `PRO_SHARE_LINK_START_URL` 은 기본값(빈 값)을 두고 문서에 적되 운영 값은 정하지 않음. 첫 검증의 고칠 것 4개는 구현자가 고침. 운영 SQL 085 는 파일과 시험만, 운영에서는 실행하지 않음(Accept 뒤 반영 절차).

## 운영 반영(Accept 때)
- 운영 SQL: `server/sql/085_share_links.sql` — 새 테이블 둘 + `pro_profile.birth_year`(더하기만 · 여러 번 돌려도 됨). 개발 DB(:54322)에만 적용했다.
- 운영 설정: PRO_SHARE_LINK_START_URL=https://www.process-gpt.io/ (k8s) → k8s PR uengine-oss/process-gpt-k8s#20(초안 — Accept 때 수집기가 병합)
- Accept 반영 목록은 `deploy.json`(운영 SQL 085 + 확인 질의 `server/sql/verify/085_share_links.sql` · k8s PR #20 · 배포 확인) — 오케스트레이터가 12-12 더함(확인 질의는 개발 DB 에서 통과 · 빠지면 raise 확인)

## 시험
2026-12-12, 이 작업 트리, 개발 DB · 로컬 저장소 · 로컬 인증(GoTrue), BFF 는 `NODE_PATH` 로 `word-extractor`. `server/sql/085_share_links.sql` 은 개발 DB 에만 두 번 실행(운영 실행 안 함).
- 단위 `server/test/shareLinks.test.js` FSL-U-01~04 4/4.
- 통합 `server/test/shareLinks.integration.test.js` FSL-I-01~13 13/13 — 회사 주소처럼(`PRO_TENANT_FROM_HEADER=1`) 실제 Express 경로 · 실제 로그인 토큰 · 서버 두 대.
- 화면 `e2e/tests/feature/file-share-external-link.spec.js` F-FSL-00~09 10/10(약 45초, 자체 스택 8941~ · 5341~, `PRO_TENANT_HOSTS=localhost=fsl-other-co`). 12-12 04시대 한 번은 맥 부하(load 200)로 개발 DB 연결이 끊겨 F-FSL-00 이 채팅을 불러오지 못했고, 부하가 내려간 뒤 다시 돌려 통과했다.
- 사진 `openspec/changes/file-share-external-link/e2e/results/`: `f-fsl-00-menu-phone-390-dark` · `f-fsl-00-menu-pc-1280` · `f-fsl-01-step-phone-390-dark` · `-light` · `f-fsl-02-copied-pc-1280` · `f-fsl-03-before-sign-in-phone-390-dark` · `f-fsl-03-kakaotalk-phone-390` · `f-fsl-04-login-phone-390` · `f-fsl-04-signed-up-view-phone-390` · `f-fsl-05-teammate-pdf-pc-1280-dark` · `f-fsl-06-gone-phone-390` · `f-fsl-07-viewers-phone-390` · `f-fsl-07-off-phone-390`(직접 열어 봄 — 넘침 · 가림 없음).
- 이웃 회귀(단위): `artifactsZip` · `artifactsZipJobs` · `download` · `downloadNames` · `installNudge` · `mediaLink` · `openPlan` · `people` · `sameNames` · `shareReceipts` · `tenant` · `variationSeats.review2~6` · `i18n-dictionary` · `shareOpened.integration` — 175개 중 실패 1(DLF-U-01 — origin/main 에서도 같은 실패, 이 변경과 무관: 가짜 읽기를 쓰는 시험이라 `openOf` 를 타지 않음).
- 이웃 화면: F-ADA-04 는 파일 메뉴의 앞 네 항목만 보므로(새 항목은 다섯째) 영향 없음을 코드로 확인. `vite build` 통과.
- 12-12 나이 확인 · origin/main 병합(#272 · #273 · #274) 뒤 다시: 단위 FSL-U-01~05 5/5 · 통합 FSL-I-01~14 14/14 · 이웃 단위(`i18n-dictionary` · `mediaLink` · `installNudge` · `artifactsZip`) 포함 50/50 · 화면 F-FSL-00~10 11/11(약 50초) · `vite build` 통과. 새 사진 `f-fsl-04-age-phone-390` · `f-fsl-10-under-age-phone-390`. BFF 는 `NODE_PATH=…/process-gpt-lite-mailatt/server/node_modules`. e2e/README 절 번호는 병합 때 178(#273 이 177).
- spec-check(구현 뒤): 06:14 통과 → 문서를 더 고친 뒤 06:19 고칠 것 1(내용 응답 캐시) → 고침 → 06:23 고칠 것 1(15분 주소와 긴 영상) · 물을 것 1 → 고침 → 06:32 고칠 것 0 · 물을 것 1(링크로 처음 가입한 사람의 처음 안내 · 나이 확인 생략 — design 결정 14) → 12-12 사용자 결정 (나)로 구현 → 고칠 것 2(design 겹침 · 시작 단추 운영 값 기록) 고침 → 통과.

## 영상
- 데모: https://youtu.be/2rBlMFyBKqk (일부 공개, 1:57 — 12-12 나이 확인 판) — 휴대폰 세 화면을 같은 시계로 찍었다. 가나정밀 정하윤(가상)이 채팅의 「가나정밀 견적서.png」를 길게 눌러 「다른 앱으로 보내기」 → 링크 단계(30일 · 로그인한 사람만) → 「카톡 · 문자 · SNS 로 보내기」. 받은 사람(하늘테크, 가상 주소 `taeo@hanultech.example`)이 카톡 안 브라우저로 열면 「Chrome 에서 열기」 안내, Chrome 으로 열면 로그인 전에는 보낸 사람 · 파일 이름만 → 「로그인하고 보기」 → 메일 코드(데모 코드)로 가입 → 「태어난 해가 언제인가요?」(만 14세 이상 — 처음 안내와 같은 규칙. 확인 전에는 「열어 본 사람」 기록이 없음을 녹화 스크립트가 DB 로 확인) → 견적서. 정하윤이 「열어 본 사람」 1명 · 1번을 보고 「링크 끄기」 → 받은 사람이 다시 열면 「이 링크는 꺼졌거나 기간이 끝났어요.」. 이전 버전: https://youtu.be/m_DGECQOZGI (1:46, 나이 확인 전)
  - 대역: 휴대폰의 시스템 공유 창은 녹화할 수 없어, 넘겨진 제목 · 글 · 링크를 보여 주는 대역 창(「휴대폰 공유 창(녹화용 대역)」)을 띄웠다. 나레이션과 영상 설명에 밝혔다. 모델 · 에이전트는 쓰지 않았다. Lite 서버 · 화면(이 작업 트리, origin/main 병합 뒤) · 개발 DB · 저장소 · 로컬 인증은 실제다. 카톡 안 브라우저는 카톡의 사용자 에이전트로 흉내 냈다.
- 구현 설명: https://youtu.be/HpCchfSV3Bk (일부 공개, 3:36 — 결정 14(나이 확인)는 담지 않았고 그대로 둔다) — 요청(녹화를 슬라이드로) · 사람이 정한 것 · 구성도 · 링크 값 · 다시 쓴 것 · 흐름 · 서버의 다시 확인 · 정한 것과 독립 검토에서 고친 것 · 저장 모양 · 실제 화면(F-FSL 사진) · 시험과 시험하지 않은 것.
- 데모 장면 사진: `openspec/changes/file-share-external-link/e2e/results/file-share-link-demo-ko-frame-01~06.webp`(공유 창 대역 · 로그인 전 · 태어난 해 · 견적서 · 열어 본 사람 · 끈 뒤 — 12-12 판으로 교체)
- 제작 파일 삭제 · 2026-12-12 06:37 · 10곳 · 87 MB (pgpt-pro/demo/product/file-share-link-demo-ko · file-share-link-explain-ko, demo/explain 의 narration · preview · diagrams · extra · out · scripts 의 file-share-link-ko, scratch 의 화면 빌드 · 나레이션 초안)

## 승인

- 2026-12-12T10:59:03+09:00 · spec · 비즈니스 · 검토자
- 2026-12-12T10:59:03+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-12 16:51 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 16:56 · 단계 A+B · 통과 (verify.md)
- 제작 파일 삭제 · 2026-12-12 16:59 · 2곳 · 49 MB (나이 확인 판 데모: pgpt-pro/demo/product/file-share-link-demo-ko, scratch 의 나레이션 초안)

## 검수 요청

- 검수 요청 · 2026-12-12 16:59
