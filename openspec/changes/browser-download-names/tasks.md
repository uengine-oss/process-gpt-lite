# 작업 — browser-download-names

계획 검토 없이 바로 구현한 change다. 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 썼다. 끝낸 항목에는 표시를 했다.

## 1. 원인과 재현

- [x] 1.1 받은 파일의 이름이 정해지는 길 확인: 드라이버가 브라우저 이름을 넘기고, 12-01 규칙은 확장자가 없는 이름(「download」)만 페이지 제목으로 바꾼다. 그래서 「download.pdf」는 그대로 남았다
- [x] 1.2 `click` 도구에는 받는 파일이 무엇인지 말할 자리가 없었다(누르는 에이전트는 항목과 노트북 제목을 화면에서 읽고 있음)
- [x] 1.3 오디오 카드 재생기는 저장소 주소(`…/att/<uuid>.m4a`)로 재생하고, 저장소는 `download` 없는 요청에 `Content-Disposition`을 붙이지 않는다. 그래서 재생기의 「다운로드」는 주소 끝(UUID)을 이름으로 썼다. 카드의 「내려받기」 단추는 이미 카드 이름이었다
- [x] 1.4 고치기 전 코드(origin/main a8b9f232)에서 F-BDN-01~05 재현: 카드 `download.pdf` · 「… - 노트 스튜디오.m4a」, 재생기 다운로드 `<uuid>.m4a`

## 2. 고침

- [x] 2.1 `click`에 선택 인자 `file_name`(내려받는 누름에만): 누르기 직전에 작업에 적고, 그 뒤 처음 오는 파일 하나가 가져감(2분, 다음 이름이 바꿈) — `server/lib/downloadNames.js` declare · take
- [x] 2.2 사이트 이름과 다르면 판정(모델)에 묻기: 작업 · 페이지 제목 · 누른 것 · 형식 · 크기 · 두 이름. 사이트 이름은 0.5 이상이고 에이전트 이름보다 클 때만 남김. 판정이 오지 않으면 에이전트 이름 — nameDownload
- [x] 2.3 확장자는 바이트, 모르면 사이트 이름의 것. 에이전트가 붙인 같은 확장자는 한 번만, 빗금은 빈칸 — agentName
- [x] 2.4 같은 대화의 같은 이름은 「(2)」 · 「(3)」 — `server/lib/fileNames.js` distinctName, `browser.js` keepDownloadFor
- [x] 2.5 작업이 끝날 때 이름을 정하는 파일을 기다리는 시간 2초 → 8초(끝나면 바로)
- [x] 2.6 재생기 주소: 저장소 주소에 `download=<카드 이름>` — `src/downloadPlan.js` mediaAddress, `MediaPreview.vue` · `MediaViewer.vue`
- [x] 2.7 휴대폰 카드에서도 「 (2).pdf」가 보이게 앞부분만 줄임 — nameParts, `Message.vue`
- [x] 2.8 NotebookLM 스킬의 「받기」에 `file_name`을 주라는 한 줄

## 3. 시험

- [x] 3.1 단위 BDN-U-01~10(`server/test/downloadNames.test.js`) 11/11
- [x] 3.2 실제 모델 판정 J-01~10 × 3(`server/eval/downloadNames`) 30/30
- [x] 3.3 브라우저 재생기 「다운로드」가 무엇을 따르는지 측정(PC 1280 · 휴대폰 390 터치 × 주소 네 가지)
- [x] 3.4 Playwright F-BDN-01~05(`e2e/tests/feature/browser-download-names.spec.js`, 대역 노트 스튜디오, PC 1280 · 휴대폰 390 밝은 · 밤) 5/5
- [x] 3.5 고치기 전 코드에서 같은 시험 실패 확인(5/5 실패)
- [x] 3.6 회귀: 이웃 Playwright 묶음, 서버 단위 시험 전체, `vite build`

## 4. 문서

- [x] 4.1 스펙 델타 `browser-handoff` · `file-download`(`openspec validate browser-download-names --strict`)
- [x] 4.2 design.md(ADR, Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 4.3 카탈로그 §152, `openspec/specs/file-download/e2e/README.md`
- [x] 4.4 CHANGELOG
- [x] 4.5 한국어 문서 윤문(codex astra)
- [ ] 4.6 데모 · 구현 설명 영상(일부 공개) → record.md 「영상」

## 5. 사람이 확인할 것

- [ ] 5.1 운영에서 실제 NotebookLM 작업: 브라우저 에이전트가 「다운로드」를 누를 때 `file_name`을 주는지(작업 기록의 `download_name` 줄), 카드 이름
- [ ] 5.2 실기기 휴대폰(Android Chrome · iOS Safari)에서 오디오 카드 재생기의 「다운로드」 이름과 재생
- [ ] 5.3 stall-card-after-10min과 겹치는 파일(`server/lib/browser.js`)은 먼저 병합된 쪽에 맞춰 병합
