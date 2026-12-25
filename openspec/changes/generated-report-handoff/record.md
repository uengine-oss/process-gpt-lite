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
