## 승인

- 2026-12-11T20:39:42+09:00 · proposal · PO · 검토자
- 검증 · 2026-12-11 20:57 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 계획 검토로 멈춤 (verify.md)
- 검증 · 2026-12-11 21:00 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-11 21:04 · 단계 A+B · 통과 (verify.md)

## 원인

- Google 은 `drive.file`(Lite 가 만든 파일만 다루는 Drive 권한)과 `youtube.readonly` 를 한 동의 요청에 받지 않는다 — 「액세스 차단됨: 승인 오류 · This request contains scopes that cannot be requested together」 400 invalid_request. `include_granted_scopes=true` 면 요청에 drive.file 만 있어도 그 계정이 앞서 허용한 youtube.readonly 가 합쳐져 같은 거절이다.
- 11-30(6117def8)부터 기본 연결 범위에 둘이 함께 있었고, 「Drive 에 올리기 허용」은 기본 범위 전체 + drive.file + include_granted_scopes=true 로 물었다. 새로 연결하는 사람도 같은 화면에 막혔다.
- 같은 범위의 중복 · 회사 OAuth 클라이언트 설정은 원인이 아니다(같은 운영 클라이언트에서 조합만 바꾸면 동의 화면이 열림). **운영 설정 · Google Cloud 콘솔 변경 없음.**
- 근거: 실제 동의 화면 탐침 14조합(`research/google-scope-probe.md`, 운영 Lite 에서 로그인한 사람이 「Drive 에 올리기 허용」을 누를 때와 같은 요청으로 받은 주소의 클라이언트 · 리디렉션 주소, 공용 Chrome 의 내 탭 하나, 동의 단추 누르지 않음, 로그인 화면 없음). Google 공식 문서에는 이 제한이 없고, 2026-09 말부터 오픈소스 여러 곳이 같은 400 을 보고했다.

## 결정(위임 판단)

- 기본 연결에서 drive.file 을 뺀다(11-30 전 범위 — YouTube 읽기를 지킴). 「Drive 에 올리기 허용」은 openid · email · drive.file 만 묻는 따로 된 동의, 보관함의 따로 된 항목(`google-drive-file`), 같은 계정일 때만 쓴다. 고르지 않은 안: YouTube 를 기본 연결에서 빼기(새 연결의 YouTube 읽기가 줄어 proposal 「기존 기능은 줄지 않게」에 어긋남).
- 어떤 동의에도 include_granted_scopes 를 쓰지 않고, 같은 계정으로 다시 물을 때 이미 있는 시트 쓰기를 직접 넣는다.
- Drive 쓰기는 Drive 올리기 토큰, 동기화 읽기 · 계정 확인은 기본 연결. Drive 올리기 연결의 갱신이 invalid_grant 면 항목을 지우고 drive_upload_scope(「Drive 에 올리기 허용」).

## 시험(2026-12-11, 이 작업 트리 · 개발 DB · 가짜 Google)

- 단위 `server/test/googleConsentScopes.test.js` 5/5 — 실제 탐침 사례 17개(`server/test/google-scope-cases.json`)를 가짜 Google 규칙이 그대로 맞힘 · 고친 주소 3개가 그 사례와 같음
- 이웃 단위(google · googleAccount · sheetPanels · driveWrite · driveSync · google-connect · youtube · gmailAttachments · mailFollow · driveSearch) — 새 단위와 합쳐 116/116
- 통합 52/52 — `googleConnectSso.integration` 10/10(GS-I-10 새로 · GS-I-07 · 09 는 main 에서도 실패하던 것을 고침) · `driveSync.integration` 7/7(DS-I-26 새로) · sheetPanels · mailFollow · mailCard 통합. `mailAttachments.integration` 2건(정리된 메일 · 팩스 TIFF)은 origin/main 에서도 같은 실패 — 무관.
- Playwright `e2e/tests/feature/drive-sync-consent.spec.js` F-DSC-01~02 + 기존 `drive-sync.spec.js` F-ADS-01~07 — 8/8
- 실제 Google(고친 뒤): 고친 코드가 만든 기본 연결 · Drive 올리기 · 시트 쓰기 주소 3개 모두 승인 오류 없이 동의 화면 · 계정 선택(`research/fixed-drive-upload-consent.png`, 계정 가림)

## 화면 사진

- `e2e/f-dsc-01-1-sheet-390.png` ~ `f-dsc-01-5-synced-390.png` — 휴대폰 390: 시트 → 동의 화면(오류 없음) → 돌아옴 → 켬 → 「드라이브 · 방금 맞춤」
- `e2e/f-dsc-02-1-old-request-blocked.png` — 고치기 전 요청은 가짜 Google 도 실제처럼 「액세스 차단됨: 승인 오류」
- `e2e/f-dsc-02-2` ~ `f-dsc-02-5` — PC 1280: 새로 연결하는 사람의 동의 화면 → 연결 → 「Drive 에 올리기 허용」 → 허용됨
- `research/probe-*.png` · `research/fixed-drive-upload-consent.png` — 실제 Google(계정 가림)

## 비고

- 구현 뒤 spec-check(21:22)의 고칠 것 1 — 「올리기 가능」 판정과 쓰기 토큰이 두 곳에 따로 — 을 한 함수(`uploadVia`)와 기존 계정 비교(`googleAccount.js sameAccount`)로 모으고 시험을 다시 돌렸다(단위 116 · 통합 52 · Playwright 8 통과).

- spec-check 는 세션의 `ANTHROPIC_API_KEY`(잔액 부족)로는 돌지 않아 `env -u ANTHROPIC_API_KEY` 로 로그인 계정을 써서 돌렸다.
- 첫 두 번의 spec-check 가 proposal.md 에 「계획 검토」 표시 줄을 넣었다(PO proposal 승인 · 오케스트레이터 지시로 문서만 고쳐 다시 검증 → 통과 뒤 구현). 표시 줄은 도구가 넣은 그대로 두었다.
- 검증 · 2026-12-11 21:22 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-11 21:27 · 단계 A+B · 통과 (verify.md)
