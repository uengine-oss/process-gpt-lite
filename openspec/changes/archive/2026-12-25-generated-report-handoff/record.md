## 구현과 시험
2026-12-22 · 녹화의 00:06~00:42 파일 선택 및 00:45~01:24 파일 열기 증상을 확인했다. 원본 시스템을 조작하지 않고 모의 저장소와 로컬 작업실에서 두 경로의 차이를 시험했다.

- Node 25.2.1에서 server/test/openPlan.test.js, generated-report-handoff.test.js, browser-pdf-upload.test.js 합계 22건 통과. 모의 HTTP 서버와 임시 파일만 사용했다.
- node-pty 모듈 미설치로 터미널 기능은 제외했다. 실제 외부 계정 업로드, 원본 복구, 실제 NotebookLM 동작, 배포는 검증하지 않았다. 녹화 당시 저장 실패의 원인은 미확인이다.

- Vite 빌드와 Chromium에서 합성 계정 및 모의 API로 카드 404 응답과 보관본 재시도 검증. 읽기 전용 Markdown iframe 요청까지 확인했다. 편집기 서버와 외부 사이트는 호출하지 않았다.
- 빌드한 dist 옆에서 e2e/check.py를 실행한다. 로컬 무음 기록은 e2e/demo.webm과 e2e/implementation.webm에 있다. 데모의 문서 본문은 모의 편집기 응답으로 비어 있다.

## 영상 요청

- 영상 요청 · 2026-12-23 10:11 · PO · 오류 있으면 고치고 영상떠
- 영상 · 2026-12-23 10:13 · 만드는 중 · 에이전트가 녹화

## 영상

- 데모(대역 — 모델과 보고서를 작성하는 에이전트 서비스는 대본대로 응답하는 대역, 화면 · Lite 서버 · 개발 DB · 저장소 · 이음오피스는 실제): https://youtu.be/NBYp66DOkq4 (2:11, 일부 공개). 같은 요청(「가나정밀 협력사 납기 지연 원인을 조사해서 보고서로 정리해 줘」)을 수정 전 코드(main d5e05d20)와 수정 후 코드(이 작업 트리)로 차례로 실행했다. 대역 에이전트는 턴이 끝나고 2.5초 뒤 보고서를 대화방 저장소에 올린다(다른 기계에서 일하는 에이전트와 같은 순서). 수정 전에는 카드 안내가 「작업실에서 열기」였고, 누르면 「이 실행의 작업 폴더를 찾지 못했어요.」만 표시됐다. 수정 후에는 「눌러서 열기」를 누르면 `open-file?preferRoom=1`이 200 · roomPreview · 서명 주소를 반환하고, 이음오피스가 「보기 전용」으로 표와 다음 할 일까지 보여 줬다. 문서를 연 뒤에도 카드의 url은 비어 있었다. 저장하지 않은 「납기 요약 한 장.md」를 열면 「파일을 열지 못했어요. 파일이 작업 공간에 더 이상 없어요.」라고 알렸고(앱 알림 창은 녹화에 잡히지 않아 같은 문구를 화면 위쪽에 옮겨 적음), 휴대폰 390에서도 같은 카드로 같은 보기 전용 문서를 열었다. NotebookLM 넘기기는 영상에 없으며 단위 시험으로만 확인했다.
- 구현 설명: https://youtu.be/R6LV6mspnXg (2:58, 일부 공개). 문제(녹화 상황을 재현한 슬라이드) → 원인(보고서를 작성한 서버와 여는 서버가 다르고 카드에는 경로만 남음) → 변경 사항(화면 세 파일 · 서버 네 파일 · NotebookLM 스킬) → 판단 순서(카드 주인 → 이 서버의 파일 → 대화방 저장소의 해당 경로 하나 → 5분 서명 주소 · 404와 503 구분) → 브라우저 넘기기와 스킬 순서 → 새로 정한 사항 · 채택하지 않은 안 · 설계와 다른 점 → 실제 화면 시험 사진 → 시험 결과와 시험하지 않은 항목 → 맺음.
- 원본 폴더: `pgpt-pro/demo/product/generated-report-handoff-demo-ko/` · `pgpt-pro/demo/explain/` (slug `generated-report-handoff-ko`)
- 스펙 증거: 화면 시험 사진 `e2e/grh-f01-pc-card.png` · `grh-f01-pc-workroom.png`(GR-01) · `grh-f02-pc-card.png` · `grh-f02-pc-readonly.png`(GR-02) · `grh-f03-pc-missing.png`(GR-03) · `grh-f04-phone-card.png` · `grh-f04-phone-readonly.png` · `grh-f04-phone-dark-card.png` · `grh-f04-phone-dark-readonly.png`(휴대폰 390 밝게 · 어둡게), 수정 전 코드 `e2e/before/grh-f02-pc-card-before.png`(「작업실에서 열기」) · `e2e/before/grh-f04-phone-workroom-before.png`(작업실 오류), 데모 장면 `e2e/generated-report-handoff-demo-frame-01~05.webp`(01 수정 전 카드 · 02 작업실 오류 · 03 수정 후 카드 · 04 보기 전용 문서 · 05 저장되지 않은 파일 알림) · `e2e/demo-phone-390-readonly.webp`
- 시험(12-23 11:15): 단위 `node --test` openPlan · generated-report-handoff · browser-pdf-upload 22/22. 화면 Playwright `e2e/tests/feature/generated-report-handoff.spec.js` F-GR-01~04 5/5(04는 밝게 · 어둡게 두 번) — 실제 Lite 화면 · 서버 · 개발 DB · 저장소 · 이음오피스 사용, 모델과 에이전트는 실행하지 않음. 같은 시험을 수정 전 코드(main)로 실행하면 F-GR-01~04 모두 실패(카드 안내 「작업실에서 열기」 · 문서가 열리지 않음 · 알림 없음). 관련 서버 시험 17개 파일 187/188 — 실패 1건(mailAttachments.integration 「정리된 메일 …」, 409 같은 이름의 지식 ‘급여대장’)은 개발 DB에 남은 데이터 때문이며 main에서도 동일하게 실패한다. 기존 `e2e/check.py`(모의 API 화면)는 이번 화면 시험으로 대체했다.
- 데모 판(rec/run.json): 포트 수정 전 BFF 8961 · 화면 5381(vite build + preview) · 수정 후 BFF 8971 · 화면 5391 · 이음오피스 5446 · 페이지 오류 0 · 데모 계정 행과 저장소 키 삭제 후 남은 행 0. 녹화 중 개발 DB가 recovery mode에 들어가 BFF 연결이 한 번 끊겨 다시 녹화했다(환경 문제).
- 녹화 중 발견한 점: 이번 변경 범위에서는 결함을 찾지 못했다(고친 코드 없음). 범위 밖으로 남긴 사항 — 보기 전용으로 연 마크다운에도 이음오피스의 편집 도구 모음과 AI 버튼이 보인다(편집을 시도하면 「보기 전용으로 열었어요」 안내, 기존 보기 전용 공통 동작). 밤 테마에서도 문서 편집기는 밝게 열린다(기존). 주소가 없는 .docx · .hwpx 등 다른 형식의 대화방 카드는 설계대로 여전히 작업실로 이동한다.
- 제작 파일 삭제 · 2026-12-23 11:31 · 6곳 · 약 734MB (데모 폴더 `generated-report-handoff-demo-ko/` 96MB · explain 의 slug 파일 diagrams · extra · narration · preview · out · scripts 26MB · 녹화용 작업 트리 `/tmp/grh-base` 568MB · 빌드 · 녹화 임시 폴더 `/tmp/grh-rec` 41MB · 시험 사진 임시 폴더 2MB · `e2e/reports` 1.5MB)
- 검증 · 2026-12-25 09:44 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:11 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 검증 반영 (2026-12-25)

- 기존 규칙과 부딪친 점: 검증이 NotebookLM 스킬의 「보고서 자체를 소스로」 절이 기존 `browser-handoff` 요구 「NotebookLM 스킬은 링크를 모아 둔 문서를 목록으로 만들어 하나씩 넣게 한다」와 어긋난다고 짚었다. 기존 규칙을 지키는 쪽으로 정했다(MODIFIED 없음 — design 결정 6). 까닭: 이 change는 결함 수정이고, 링크 · 파일 순서는 12-20 PO 요청으로 정해 F-NLS-01 · 02가 지키는 동작이며, 「보고서 파일 그대로」는 사람이 그렇게 말하면 이미 그 순서가 파일을 고른다. 스킬의 절은 「언제 아닌가」 뒤로 옮기고 「그 순서가 파일을 골랐을 때만」으로 좁혔다. 사람의 말을 코드로 대조하지 않는다.
- 1회차 고칠 것: 보관본을 열 때 바이트를 받지 않고 저장소 표에서 키 · 크기만 확인(50MB 413 · 서명 「없음」 404 · 장애 503), 브라우저 넘기기의 저장소 장애를 「없음」과 구분, `pick_file` 「파일 고르기」 카드를 따르게 함. design.md를 ADR 양식(Context · Goals · Decisions · 고르지 않은 안 · Mermaid 그림 · 배포 · 여러 사용자 · Risks · 결과)으로 다시 썼다. proposal에 Capabilities · Impact를 더했다.
- 2회차 고칠 것: ① 보기 전용 보관본은 사람이 카드를 누를 때(`preferRoom=1`)만 — 에이전트의 `office_open`은 예전처럼 편집기용 사본(`office-live-edit` 그대로, GRH-02b). ② 작업 공간이 없는 서버에서도 진행 중인 턴의 파일에는 앞 턴의 보관본을 쓰지 않음(GRH-04c). 경고로 받은 것 가운데 이 대화의 파일 읽기의 저장소 장애 안내(`chat-file-read` GRH-06)와 시험 번호 충돌(가드레일 F-GR)도 고쳤다.
- 3회차 고칠 것(10:25 검증): 보기 전용으로 연 보관본의 「내려받기」가 `preferRoom` 없이 카드를 다시 열어 공개 사본을 올리고 카드에 주소를 남겼다(기존 `file-download` 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」와 충돌). 화면의 내려받기가 보관본 문서(`roomPreview`)면 `open-file?preferRoom=1`로 새 5분 주소를 받게 고쳤다(그사이 파일이 이 서버에 생겼으면 카드 원본 `GET /api/artifacts/:id/raw`). 시험을 먼저 더해 수정 전 코드에서 실패(두 번째 요청에 `preferRoom` 없음)를 본 뒤 고쳤다 — F-GRH-02 「내려받기」: 같은 이름 · 같은 내용, 요청 둘 다 `?preferRoom=1`, 카드 주소 없음, 공개 사본 0(GRH-07). 경고로 받은 것: 넘기기 장애 문구에서 `attach_file` 이름을 뺌(`read_links`도 같은 사본 길), 저장소의 400도 「없음」으로(`speechFile.js`와 같게 — 단위 시험 추가), F-GRH-05가 실제 저장소에서 지운 뒤 이 대화의 파일 읽기가 「저장된 사본을 읽지 못했어요」이고 `retry`가 없음을 단언.
- 시험 번호를 GR-0x · F-GR-0x에서 GRH-0x · F-GRH-0x로 바꿨다. 위 12-22 · 12-23 기록의 GR-01~04 · F-GR-01~04는 지금의 GRH-01~04 · F-GRH-01~04다(사진 파일 이름 `grh-f0x-…`는 그대로).
- 운영 배치 로컬 시험(tasks 2.3): 작업 공간이 없는 두 번째 Lite 서버(운영의 Lite 파드와 같은 조건)를 같은 회사 · 개발 DB · 저장소로 함께 띄워 F-GRH-05를 더했다. 두 서버에서 같은 카드를 8번 동시에 열어 모두 200 · 보기 전용 · 같은 내용, 카드 주소 없음 · 공개 사본 0 · 저장소 객체 하나. 이 대화의 파일 읽기도 두 서버 모두 같은 내용. 다른 사람은 두 서버 모두 404, 보관본을 지우면 두 서버 모두 404. 사진 `e2e/grh-f05-pc-no-workspace-readonly.png`. 수정 전 코드(origin/main)로 돌리면 카드 안내 「작업실에서 열기」에서 실패한다.
- 시험(12-25 3회차 반영 뒤): 단위 chatFileRead · generated-report-handoff · browser-pdf-upload · officeOpen · openPlan · fileLinks 53/53. 화면 Playwright F-GRH-01~05 6/6(47.3초). `npx vite build` 통과. 관련 서버 시험을 넓게 돌렸을 때 실패한 9건(browserIntent BI-U-29 · 30 · 33, planSites PS-U-03 · 04 · 07, agentTurn.integration 「스킬 시험 단계(.skill-evals)…」, browser-long-work 「스킬로 맡긴 일…」, mailAttachments.integration 「정리된 메일…」)은 같은 6개 파일을 origin/main에서 돌려도 똑같이 114 통과 · 9 실패라 이 변경과 무관하다(모델 대역 · 개발 DB 데이터 · 달력 안내 문구).
- 돌리지 않은 것: 실제 모델 계획 평가 `sourcePlan`(D-6 사례만 더함 — 모델 키 필요, tasks 2.5), 운영 화면 확인(tasks 2.4 — 실제 deepagents 파드의 업로드 순서, 운영 게이트웨이 뒤 서명 주소, 실제 NotebookLM 사이트).
- 영상: 다시 찍지 않았다. 사람이 보는 화면은 12-23 데모와 같다(카드 안내 · 보기 전용 문서 · 실패 알림). 바뀐 것은 서버 안의 판단(표 조회 · 장애 구분 · `office_open` 길 유지 · 진행 중인 턴 제외)과 스킬 문구다. 구현 설명 영상(R6LV6mspnXg)은 결정 6 이전 판이라 「보고서 자체를 소스로」 절을 무조건 쓰는 것처럼 설명한다 — 스킬 절은 이제 기존 순서가 파일을 골랐을 때만이다.
- 검증 · 2026-12-25 10:25 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:34 · 단계 A+B · 통과 (verify.md)
- 통과 뒤 코드만 고침(문서 해시 밖, design 결정 4 그대로): 보관본에 서명할 때도 넘기기와 같은 「없음」 판정(400 · 404 · `NoSuchKey`, `roomStore.js` `storageMissing`)을 쓴다 — 10:34 검증의 경고 B2. 단위 시험에 서명 400 → 404 추가.
- 마지막 시험(12-25 10:50 무렵): 단위 GRH 관련 6개 파일 53/53, 저장소 · 내려받기 · 산출물 관련 8개 파일 93/93, 화면 F-GRH-01~05 6/6(27.5초), `npx vite build` 통과. 회귀로 `file-download.spec.js`도 돌렸다 — F-FD-04 하나만 실패(기대 「폴더에 저장했어요」, 화면 「지식에 저장했어요 · 이력에 남았어요」: origin/main 의 화면 문구가 이미 바뀌어 main 에서도 같은 실패, 이 변경과 무관), 나머지 10건 통과. 그 시험이 바꾼 `openspec/specs/file-download/e2e/results/` 사진은 되돌렸다.
- 남긴 경고(10:34 검증, 위임 판단): A3-1 사람이 올린 첨부 등 저장 키 · 주소가 있는 파일의 장애는 예전 안내 그대로(이 change는 대화방 보관본만), A4-1 보기 전용 보관본의 「내려받기」는 누를 때의 보관본을 받는다(그사이 다음 턴이 덮으면 화면과 다를 수 있음 — 열린 판을 다시 받으려면 그 5분 주소가 필요해 택하지 않음), A3-4 proposal의 녹화 링크는 보드 관례, A5 `browser-current-output-picker`(PR #328)와 `localCopy` 한 줄 충돌 — 합칠 때 `!live && inWorkspace && (!root || remoteCard)`(이 가지는 이미 이 조건).
- PR · 2026-12-25 · https://github.com/uengine-oss/process-gpt-lite/pull/329 (가지 feat/generated-report-handoff → main, 초안 아님)

## 검수 요청

- 검수 요청 · 2026-12-25 10:43
