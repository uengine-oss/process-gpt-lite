# 시험과 증거 — google-connect

실행(모델 없이, 127.0.0.1 가짜 Google — `server/test/fixtures/fake-google.mjs`, 엔드포인트는 `PRO_GOOGLE_AUTH_URL` · `_TOKEN_URL` · `_USERINFO_URL` · `_GMAIL_URL`):

```bash
cd server && node --test test/google-connect.test.js test/google.test.js
cd server && node test/google-connect.e2e.mjs            # 설치형(+ 휴대폰 390 화면)
cd server && node test/google-connect-gateway.e2e.mjs    # 운영처럼: PRO_TENANT_FROM_HEADER=1, /lite 를 떼고 X-Tenant-Id 를 붙이는 가짜 게이트웨이
cd server && node --test test/driveSearch.test.js         # Drive 찾기 · 읽기: fetch 를 가짜로 바꾸고 보낸 주소를 본다(Google · DB 없음)
cd server && node --test test/googleAccount.test.js       # 로그인한 계정으로 한 번에: login_hint · 계정 비교 · 돌아올 곳 · 거절 문장 · 패널 단추(DB 없음) GS-01~07
cd server && node --test --test-concurrency=1 test/googleConnectSso.integration.test.js   # 같은 흐름을 실제 DB · 보관함 · 라우트 · 가짜 Google 로 GS-I-01~08(연결 · 콜백 라우트 routes/googleConnect.js 를 작은 앱에 붙여 HTTP 로)
```

e2e 는 끝에서 `process.exit` 를 하므로 성패는 출력의 ✔/✖ 줄로 본다.

| 스펙 시나리오 | 시험 |
|---|---|
| 관리자가 넣는다 / 관리자가 아니다 | `google-connect.e2e.mjs` 「회사 OAuth 클라이언트」, `google-connect.test.js` |
| 다른 회사 | `google-connect-gateway.e2e.mjs` 「운영처럼」, `google-connect.test.js` |
| Client ID 만 바꾼다 | `google-connect.test.js` 「회사 클라이언트」 |
| 휴대폰에서 연결 / 다른 브라우저 · 다른 상태 | `google-connect.e2e.mjs` 「휴대폰에서 연결」 |
| 다른 회사 주소 | `google-connect-gateway.e2e.mjs` 「휴대폰에서 연결」 |
| 저장된 Google 로그인으로 저절로 · 저장된 로그인이 없다 | `google-connect.e2e.mjs` 「보관함 먼저」 두 가지(대본 모델), 사진 `gc-vault-request-390.png` |
| 서버 브라우저에서 동의 | `google-connect.e2e.mjs` 「서버 브라우저에서 연결」, `google-connect-gateway.e2e.mjs` |
| Google 이 거절한다 | `google-connect.e2e.mjs` 「Google 이 서버 브라우저를 거절하면」 |
| Google 이 오류 화면으로 답한다 | `google-connect.e2e.mjs` 「Google 이 오류 화면(400)으로 답하면」, `browserWalls.test.js` 「사이트 오류 화면」, 실제 판정 모델 `results/live-wall-judge.txt` |
| 허용하지 않는다 · 바쁘다 · 시간이 지난다 | `google-connect.e2e.mjs` 「허용하지 않으면」 |
| 설치형 로그인은 그대로 | `google-connect.e2e.mjs` 「설치형 「Google로 계속하기」」 |
| 다른 곳에서 만든 링크 / 이미 로그인한 사람 | `e2e/tests/feature/auth-done.spec.js` F-AD-01~04, `server/test/urlTokens.test.js` BT-A-01 · 02 · 04, `google-connect.test.js` BT-A-03 — `results/auth-done-1127.txt` |
| 서버 브라우저로는 이 앱에 로그인하지 않는다 | `server/test/browserSignInGuard.test.js` BT-E-05 · BT-E-08 — `../../browser-handoff/e2e/results/sign-in-guard-url-mask-1127.txt` |
| 낱말이 이름과 내용에 나뉘어 있어도 찾는다 · 공유 드라이브와 공유받은 파일(찾는 범위) | `driveSearch.test.js` DS-01 |
| 모든 낱말이 든 파일이 없다 | `driveSearch.test.js` DS-02 |
| 아무것도 없다 | `driveSearch.test.js` DS-03 |
| 따옴표가 든 낱말 | `driveSearch.test.js` DS-04 |
| 공유 드라이브와 공유받은 파일(드라이브 · 소유자 · 폴더 이름) | `driveSearch.test.js` DS-05 |
| 슬라이드 파일을 읽는다 | `driveSearch.test.js` DS-06 (시험 안에서 jszip 으로 만든 .pptx) |
| 너무 크거나 글이 없다 | `driveSearch.test.js` DS-07 |
| Google 슬라이드 · 바로 가기 · 긴 글 | `driveSearch.test.js` DS-08 |
| (PR #133 검토 1) 내용에 낱말이 다 든 다른 문서가 제안서를 가리지 않는다 — 모두 · 하나라도 질의를 함께 하고 id 로 합쳐, 이름의 낱말 수 → 모든 낱말 순서 | `driveSearch.test.js` DS-09 (DS-01 · DS-02 도 두 질의를 함께 봄) |
| (PR #133 검토 2) 이름의 낱말 수를 Drive 처럼 센다(이름 낱말의 앞부분, 문장 부호에서 나눔) · 도구 설명에 조사 뺀 짧은 낱말 · 붙은 말 나누기 | `driveSearch.test.js` DS-10 |
| (PR #133 검토 3) 토큰은 한 번만 얻고, 드라이브 · 폴더 이름은 id 마다 한 번 · 다섯 개씩, 공유 드라이브 맨 위 파일은 폴더를 묻지 않는다 | `driveSearch.test.js` DS-11 |
| (PR #133 검토 4) 내려받기는 복사 없이 모으고, 60초 안에 끝나지 않으면 멈추고 알린다 | `driveSearch.test.js` DS-12 · DS-06 · DS-07 |
| (PR #133 검토 5) 큰따옴표를 지우고, 글자 · 숫자가 없는 토막은 낱말로 치지 않는다 | `driveSearch.test.js` DS-13 |
| (PR #133 검토 6) 글이 안 나온 PDF 는 스캔본이거나 PDF 글 꺼내기 도구(pdftotext)가 없을 수 있다고 알린다 | `driveSearch.test.js` DS-14 |
| 로그인한 계정으로 연결(`login_hint` = 로그인 주소, `drive.readonly` 있고 `spreadsheets` 없음, 같은 계정이면 경고 없음, 시작한 화면으로) | `googleAccount.test.js` GS-01 · GS-03, `googleConnectSso.integration.test.js` GS-I-01 · GS-I-05 |
| 다른 계정을 고른다(연결은 남기고 두 주소 · 다시 연결하면 사라짐) | `googleAccount.test.js` GS-02, `googleConnectSso.integration.test.js` GS-I-02 |
| 시트 쓰기만 더한다(지금 연결된 계정 먼저 · 다른 계정이면 로그인 계정이어도 연결 · 메일함 그대로, URL 에는 코드만) · 로그인 계정으로 다시 연결한다(메일함도 옮겨 감) · 앞 갱신 토큰은 같은 계정만 | `googleAccount.test.js` GS-01, `googleConnectSso.integration.test.js` GS-I-04 · GS-I-02 · GS-I-06 |
| 돌아온 주소에 다른 말이 붙어 있다(정해진 코드만 문장으로, 모르는 값은 아무것도) | `googleAccount.test.js` GS-03 · GS-07, `googleConnectSso.integration.test.js` GS-I-05 |
| Drive 의 파일이 보이지 않는다 · Drive API 가 꺼져 있다 · 연결 없이 Google 도구를 부른다 | `googleAccount.test.js` GS-05, `googleConnectSso.integration.test.js` GS-I-07 |
| 주소는 기록하지 않는다 | `googleConnectSso.integration.test.js` GS-I-08 · GS-I-02 · GS-I-05(URL) |

### 메일의 첨부 · 옛 Office 형식 (2026-12-03, M-1203-07)

```bash
cd server && node --test test/legacyOffice.test.js test/gmailAttachments.test.js   # LO-01…12 · GA-01…09 (Google · DB 없음, 견본은 test/fixtures/legacy)
cd server && node --test test/folderFindOpen.test.js                                  # FFO-L1 · L2 · L3 (로컬 DB)
cd e2e && ~/.claude/tools/lite/reclock.sh run mailatt -- env RT_WORKERS=1 \
  npx playwright test --project=feature tests/feature/gmail-attachments.spec.js        # F-GA-01…03 (BFF 8881 · Vite 5281, 가짜 Gmail · Drive · deepagents)
```

| 스펙 시나리오 | 시험 |
|---|---|
| 옛 Word · Excel · PowerPoint 파일을 읽는다 | `legacyOffice.test.js` LO-01 · 02 · 03 · 04 · 07, F-GA-01(Drive의 .doc, MCP) |
| 암호가 걸린 파일 | `legacyOffice.test.js` LO-05 · LO-07 |
| (설계) 망가진 파일 · 오래 걸리는 파일은 작업 스레드의 시간 한도 안에서 글 없음으로 | `legacyOffice.test.js` LO-06 |
| 구조가 망가진 옛 형식 파일 (독립 검토 12-03 — 거꾸로 이어진 체인 · 고리 · 두 번 쓰인 섹터 · 파일 밖, 32MB 초과, Word 조각 표) | `legacyOffice.test.js` LO-08 · LO-09 · LO-11, 재현 파일 `server/test/fixtures/legacy/crafted-ole.mjs` |
| 옛 형식 파일을 한꺼번에 많이 읽는다 | `legacyOffice.test.js` LO-10 |
| Word의 표가 터무니없이 큰 파일 (확인 검토 12-03) | `legacyOffice.test.js` LO-12 (`crafted-ole.mjs`의 `slowWord`) |
| 메일의 첨부 목록 | `gmailAttachments.test.js` GA-01, F-GA-01 |
| 옛 Word 계약서 첨부를 읽어 초안을 쓴다 | `gmailAttachments.test.js` GA-02, F-GA-01 · F-GA-02 → `results/shots/f-ga-02-answer-from-doc-attachment.png` |
| 너무 크거나 글이 없는 첨부 | `gmailAttachments.test.js` GA-03 · GA-04 |
| id가 바뀐 뒤의 큰 첨부 (본문 속 그림에 목록의 이름을 붙이지 않는 것 포함) | `gmailAttachments.test.js` GA-03 (`gmail_read`로 받은 id, 다음 읽기에서 바뀜) |
| 보낸 사람이 웹 페이지로 붙인 첨부를 받는다 | `gmailAttachments.test.js` GA-06 |
| 첨부를 파일로 이 대화에 받는다 | `gmailAttachments.test.js` GA-05 · GA-06, F-GA-03 → `results/shots/f-ga-03-private-file-card.png` |
| 받은 첨부는 결과물 카드가 되지 않는다 | `gmailAttachments.test.js` GA-05(그 턴의 넘겨받은 파일에 해시 · 경로) + `mailAttachments.test.js`의 `privateCandidate`(해시가 같으면 카드로 만들지 않음) |
| Lite 채팅이 아닌 대화 | `gmailAttachments.test.js` GA-06 |
| (요건) 도구 설명 · 결과가 브라우저 작업으로는 Google 파일을 열 수 없다고 알린다 | `gmailAttachments.test.js` GA-01 · GA-08, F-GA-01 |
| (설계) 이음오피스에서 고친 사본은 그 카드의 사본 옆에서만 받는다 | `gmailAttachments.test.js` GA-07(거절 쪽만 — 받는 쪽은 DB가 있어야 해서 화면 시험으로 미룸) |
| (설계) 받은 첨부의 비공개 사본은 그 사람의 것으로 받아쓰기 도구도 읽고, 다른 사람의 사본은 읽지 않는다 | `gmailAttachments.test.js` GA-09 |

결과: `results/gmail-attachments-1203.txt`.

F-GA-01의 MCP 결과는 `results/shots/f-ga-01-mcp.json`. 세 Playwright 시험과 GA · LO · FFO-L1은 origin/main에서는 실패한다(도구 · 모듈이 없음, 답에 조항이 나오지 않음, 폴더의 .doc은 binary).

결과(`results/`): 단위 8/8, Drive 찾기 · 읽기 14/14(`drive-search.txt`, PR #133 검토 반영 포함, 실제 Google 에는 묻지 않음), 설치형 e2e 10/10, 게이트웨이 e2e 3/3. 시험에서는 실제 Google 에 로그인하지 않았다. 운영(11-22) 첫 시도에서 Google 이 서버 브라우저에 400 오류 화면을 냈고, 배포 뒤 다시 열자 비밀번호 화면까지 정상으로 열렸다(원인 미확인) — 결정 D-1122-02.
