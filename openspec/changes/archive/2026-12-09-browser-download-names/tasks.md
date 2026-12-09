# 작업 — browser-download-names

계획 검토 없이 바로 구현한 change다. 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목에는 표시했다.

## 1. 원인과 재현

- [x] 1.1 다운로드한 파일의 이름이 결정되는 경로 확인: 드라이버가 브라우저에서 정한 이름을 전달하고, 12-01 규칙은 확장자가 없는 이름(「download」)만 페이지 제목으로 바꾼다. 따라서 「download.pdf」는 그대로 남았다
- [x] 1.2 `click` 도구에는 다운로드할 파일을 지정할 인자가 없었다(클릭하는 에이전트는 화면에서 항목과 노트북 제목을 읽고 있었다)
- [x] 1.3 오디오 카드 재생기는 저장소 주소(`…/att/<uuid>.m4a`)로 재생하며, 저장소는 `download`가 없는 요청에 `Content-Disposition`을 붙이지 않는다. 따라서 재생기의 「다운로드」는 주소의 마지막 부분(UUID)을 파일 이름으로 사용했다. 카드의 「내려받기」 단추는 이미 카드 이름을 사용하고 있었다
- [x] 1.4 수정 전 코드(origin/main a8b9f232)에서 F-BDN-01~05 재현: 카드의 파일 이름은 `download.pdf` · 「… - 노트 스튜디오.m4a」, 재생기 다운로드의 파일 이름은 `<uuid>.m4a`

## 2. 고침

- [x] 2.1 `click`에 선택 인자 `file_name` 추가(다운로드를 위한 클릭에만 사용): 클릭 직전에 작업에 기록하고, 이후 처음 다운로드되는 파일 하나에 적용한다(유효 시간 2분, 다음 이름이 지정되면 대체) — `server/lib/downloadNames.js` declare · take
- [x] 2.2 사이트가 지정한 이름과 다르면 모델에 판정 요청: 작업 · 페이지 제목 · 클릭한 대상 · 형식 · 크기 · 두 이름을 전달한다. 사이트 이름의 점수가 0.5 이상이고 에이전트 이름의 점수보다 높을 때만 사이트 이름을 유지한다. 판정 결과가 오지 않으면 에이전트 이름을 사용한다 — nameDownload
- [x] 2.3 확장자는 파일 바이트를 기준으로 정하고, 판별할 수 없으면 사이트 이름의 확장자를 사용한다. 에이전트가 붙인 동일한 확장자는 한 번만 남기고, 빗금은 공백으로 바꾼다 — agentName
- [x] 2.4 같은 대화에서 이름이 중복되면 「(2)」 · 「(3)」을 붙인다 — `server/lib/fileNames.js` distinctName, `browser.js` keepDownloadFor
- [x] 2.5 작업 종료 시 파일 이름 결정이 완료되기를 기다리는 시간을 2초 → 8초로 늘린다(완료되면 즉시 대기 종료)
- [x] 2.6 재생기 주소: 저장소 주소에 `download=<카드 이름>` 추가 — `src/downloadPlan.js` mediaAddress, `MediaPreview.vue` · `MediaViewer.vue`
- [x] 2.7 휴대폰 카드에서도 「 (2).pdf」가 보이도록 파일 이름의 앞부분만 줄인다 — nameParts, `Message.vue`
- [x] 2.8 NotebookLM 스킬의 「받기」에 `file_name`을 전달하라는 지침 한 줄 추가

## 3. 시험

- [x] 3.1 단위 시험 BDN-U-01~10(`server/test/downloadNames.test.js`) 11/11
- [x] 3.2 실제 모델 판정 J-01~10 × 3(`server/eval/downloadNames`) 30/30
- [x] 3.3 브라우저 재생기의 「다운로드」가 파일 이름을 결정하는 기준 측정(PC 1280 · 휴대폰 390 터치 × 주소 네 가지)
- [x] 3.4 Playwright F-BDN-01~05(`e2e/tests/feature/browser-download-names.spec.js`, 대역 노트 스튜디오, PC 1280 · 휴대폰 390 밝은 · 밤) 5/5
- [x] 3.5 수정 전 코드에서 동일한 시험이 실패하는지 확인(5/5 실패)
- [x] 3.6 회귀 시험: 관련 Playwright 시험 묶음, 서버 단위 시험 전체, `vite build`

## 4. 문서

- [x] 4.1 스펙 델타 `browser-handoff` · `file-download`(`openspec validate browser-download-names --strict`)
- [x] 4.2 design.md(ADR, Mermaid 클래스 · 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 4.3 카탈로그 §152, `openspec/specs/file-download/e2e/README.md`
- [x] 4.4 CHANGELOG
- [x] 4.5 한국어 문서 윤문(codex astra)
- [x] 4.6 데모 · 구현 설명 영상(일부 공개) → record.md 「영상」

## 5. 사람이 확인할 것

- [ ] 5.1 운영 환경의 실제 NotebookLM 작업에서 브라우저 에이전트가 「다운로드」를 누를 때 `file_name`을 전달하는지(작업 기록의 `download_name` 줄)와 카드 이름 확인
- [ ] 5.2 실제 휴대폰(Android Chrome · iOS Safari)에서 오디오 카드 재생기의 「다운로드」 파일 이름과 재생 동작 확인
- [ ] 5.3 stall-card-after-10min과 변경이 겹치는 파일(`server/lib/browser.js`)은 먼저 병합된 쪽에 맞춰 병합
