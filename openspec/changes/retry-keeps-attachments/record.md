# 기록 — retry-keeps-attachments

## 검수 요청

- 검수 요청 · 2026-12-07 22:55

## 피드백

- 2026-12-08T03:14:16+09:00 — 테스트 영상을 만들어줘

## 영상 요청

- 영상 · 2026-12-08 03:25 · 만드는 중 · 대시보드 피드백 · 에이전트가 시험 화면 · 데모 · 설명 영상

## 영상

- 데모 https://youtu.be/F-cxxDupPEQ (일부 공개, 1:47) — 정하윤(가상)이 「가나정밀 견적 요청서.pdf」를 첨부해 작업을 맡긴 턴이 모델 오류로 끝난 뒤 「다시 해 줘」라고만 보내자, 에이전트가 chat_file_read 로 해당 PDF 본문을 읽고 요약과 답장 초안을 작성했다. 이 작업 트리 코드(head cc0c09ac)로 띄운 자체 스택에서 녹화했다. 원본은 pgpt-pro/demo/product/retry-keeps-attachments-demo-ko/ (record.mjs · sections.json · cut.json · NOTES.md).
  - 대역: 에이전트 서비스(deepagents)와 Lite 판단 모델(계획 · 제목). 첫 오류도 대역이 일부러 발생시켰으며, 대화 분류 서비스는 꺼 두었다. 실제로 동작한 것: 화면 · 서버 · 개발 DB · 첨부 저장소 · chat_file_read(사용자의 토큰과 다시 하기 요청이 전달된 대화 id 로 호출) · PDF 본문 추출 · 파일 위치 규칙 · 라우터를 거치지 않은 턴의 대화 기록, 그리고 요약과 답장 초안을 작성한 회사 모델. 이 내용은 나레이션 첫 절과 영상 설명에 밝혔다.
- 구현 설명 https://youtu.be/OLlZ4mUpiuE (일부 공개, 3:43) — 문제 · 원인 다섯 · 구성 · 판단 순서 · 결정 사항과 설계에서 달라진 점 · 시험 사진 · 데모 화면 · 시험 · 아직 확인하지 않은 사항. 원본은 pgpt-pro/demo/explain/scripts/retry-keeps-attachments-ko.json 과 diagrams/retry-keeps-attachments-ko-*.html, 업로드한 폴더는 pgpt-pro/demo/product/retry-keeps-attachments-explain-ko/. 대역 없음(그림 · 시험 사진 · 데모 화면만 사용).
- 시험 사진 · 결과(2026-12-08, openspec/specs/chat-file-read/e2e/results/)
  - 단위 · 통합 26/26 — units-1208.txt
  - 화면 F-CFR-01 · 02 2/2 — f-cfr-1208.txt, f-cfr-01-retry-reads-light.png(PC 1280 밝은 테마), f-cfr-02-retry-reads-phone-dark.png(휴대폰 390 밤 테마)
  - 첫 실행에서 시험 코드의 잘못된 기대값 두 곳을 고쳤다(.txt 는 kind document, 답은 content 에서 읽기) — e2e/README.md §141
  - 데모 장면 retry-keeps-attachments-demo-ko-frame-01~06.webp
- 녹화에서 확인한 사항(고치지 않음): 이 도구에 단계 이름이 없어 진행 카드와 「어떻게 했나요」에 「작업하는 중」으로 표시된다 · chatFileRead.js 주석은 .txt 를 「그대로」 반환한다고 하지만 실제로는 document 로 읽는다 · 작업 트리의 server/node_modules 에 word-extractor · utif · cfb · @xterm/headless 가 없어 BFF 가 실행되지 않는다(NODE_PATH 로 우회).

## 함께 고친 결함

- 2026-12-08 — chat_file_read 를 부르는 동안 진행 카드와 「어떻게 했나요」에 「작업하는 중」 대신 「파일 살펴보는 중」이 보이게 했다(agent.js 단계 이름, TA-U-12 에 시험 추가). chatFileRead.js 주석도 실제 동작(.txt · .md · .csv 는 kind document)에 맞게 고쳤다. 단위 · 통합 39/39(CR-U 8 · 라우터 9 · CR-I 2 · TA-U 20).
- 데모 영상(F-cxxDupPEQ)의 나레이션이 「작업하는 중」이라고 말하는 것은 이 수정 전에 녹화했기 때문이다.
