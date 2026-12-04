# 시험과 증거 — sheet-panels

실행(모델 없이 가짜 Google Sheets API 사용 — `server/test/fixtures/fake-sheets.mjs`, 주소는 `PRO_GOOGLE_SHEETS_URL`):

```bash
cd server && node --test test/sheetPanels.test.js                                          # 단위: 링크 · 머리글 → 폼 · 새 행 검사 · 열기 경로 · 동의 범위
cd server && node --test --test-concurrency=1 test/sheetPanels.integration.test.js           # 실제 DB · Express 라우트 · 가짜 Sheets API
cd e2e && RT_REPORT=feature npx playwright test --project=feature tests/feature/sheet-panels.spec.js --workers=1   # 공용 녹화 잠금 안에서 실행 · F-SP-01~03
```

가짜 시트는 2026-11-29에 보고된 작업 요청 시트와 같은 구조다. 「요청」 탭의 머리글은 25열(A–Y)이다. 사람이 쓰는 칸은 A–F와 R–S다. 자동 칸 G–Q · T–Y는 보호 범위로 지정되어 있고, V–Y는 숨긴 열이다. D · E · F · H · S는 체크박스다. 사람 이름은 지어낸 것이다.

| 스펙 시나리오 | 시험 |
|---|---|
| 작업 요청 시트로 만든다 | 통합 「시트 링크로 「새 패널 만들기」 …」, F-SP-01 (`results/f-sp-01-summary.png` · `f-sp-01-form.png`) |
| 모델이 보호된 자동 칸을 입력 칸으로 판단한다 | 단위 「머리글 → 폼 …」, 통합 「시트 링크로 …」(G를 입력 칸으로 응답하는 모델) |
| 다른 탭을 지정한다 | 통합 「모델이 다른 탭을 말하면 …」 |
| 자기 시트인데 연결의 범위가 좁다 | 통합 「시트 주인이 자기 시트를: …」(연결 기록의 범위 부족과 Google이 응답한 범위 부족을 모두 확인한다. 어떤 이유로 거절하더라도 「비공개」라고 하지 않는다) |
| Google 연결이 없다 · 시트를 볼 권한이 없다 | 통합 「Google 연결이 없거나 시트를 볼 권한이 없으면 …」(읽기 범위가 없거나 시트가 없는 경우도 포함한다) |
| 요약과 최근 행 · 짧은 시간 안에 다시 읽는다 | 통합 「읽기: …」, F-SP-01 |
| 폼으로 한 행을 쓴다 | 통합 「쓰기: …」, F-SP-02 (`results/f-sp-02-added.png`) |
| 입력 칸이 아닌 열에 쓰려고 한다 | 단위 「새 행 검사 …」, 통합 「쓰기: …」 |
| 다른 사람이 남의 패널로 읽거나 쓴다 | 통합 「다른 사람은 남의 패널로 …」 |
| 쓰기 권한 없이 쓴다 · 시트 쓰기를 허용한다 | 통합 「쓰기: …」(403 `sheet_write_scope` → 범위를 추가한 뒤 쓰기에 성공한다), 단위 「시트 쓰기 동의 …」 |
| 패널을 연다 · Lite의 xlsx는 지금처럼 열린다 | F-SP-03(제목 · 표시 · 메뉴 · 패널 안 단추 · 채팅 칩의 다섯 경로 모두 `docs.google.com`을 연다. 이음오피스 · Drive 사본 요청은 없다), 단위 「여는 길 …」 |
| 상한에 걸린다 | 통합 「상한: …」 |
| 볼 수는 있지만 고칠 수 없는 시트 · Excel 파일 | 통합 「보기 권한만 있는 시트에 적기: …」 |
| 패널별 보관 · 바이트 상한 · 너무 큰 응답 | 통합 「보관은 패널마다 …」 |
| 쓰기 동의가 다른 계정 · Gmail 을 뺀 채 돌아온다 · 적는 순간 오고 있던 읽기 | 통합 「「시트 쓰기 허용」 동의: 다른 계정 …」 · 「읽는 도중에 행을 적으면 …」 |
| 수정하는 모델과 채팅 기록에 시트의 글이 전달되지 않음 · 시트 패널의 CSP · 쓰기 동의 시 계정 제안과 Gmail 처리 | 단위 「「패널 수정하기」의 모델과 …」 · 「「시트 쓰기 허용」 동의 …」 · 「패널 코드 …」, 통합 「「시트 쓰기 허용」은 연결된 …」 |
| 머리글이 바뀌면 쓰지 않는다 | 통합 「머리글이 바뀌면 …」 |
| 연결된 계정이 로그인 계정과 다르다(404 · 403 → `sheet_other_account`, 이미 만든 패널의 읽기도, 같은 계정이면 그대로) | `googleAccount.test.js` GS-04 · GS-06(패널 단추), `googleConnectSso.integration.test.js` GS-I-01 · GS-I-02 |
| Sheets API 가 꺼져 있다(회사 관리자의 Google Cloud 설정 · 다시 연결 단추 없음) | `googleAccount.test.js` GS-04 · GS-06, `googleConnectSso.integration.test.js` GS-I-03(가짜 Sheets 의 `apiOff`) |
| 「시트 쓰기 허용」은 지금 연결된 계정을 먼저 · 다른 계정(로그인 계정이어도)으로 돌아오면 연결 · 메일함 그대로 | `googleAccount.test.js` GS-01, `googleConnectSso.integration.test.js` GS-I-04 |
