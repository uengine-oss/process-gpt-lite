# 작업 — keep-file-name-on-edit

계획 검토가 아니라 바로 구현하는 change다. 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목은 표시했다.

## 1. 원인

- [x] 1.1 첨부 파일의 저장 및 전달 경로 확인 — 키는 `att/<uuid>.<확장자>`, 이름은 카드에만 저장. 운영 환경(작업 공간 공유 없음)과 맥락 라우터를 거치는 채팅 턴에서는 주소만 전달
- [x] 1.2 기존 안내는 `이름 — 주소`로 이름을 전달했지만 저장 위치와 이름 규칙이 없었음 → 에이전트가 주소 끝의 이름(`<uuid>.pdf`)을 파일 이름으로 인식해 수정본도 그 이름으로 저장
- [x] 1.3 카드 이름 = `publish()`의 경로 끝 이름, 내려받기 이름 = 카드 이름 → UUID가 끝까지 유지됨. ArtCraft `prepareArgs`도 `files/<키 이름>` 사용
- [x] 1.4 수정 전 코드에서 재현(`PGPT_ROOT`를 작업 공간이 없는 시험 폴더로 설정): KN-I-01 · 02 · 03 · 05, F-KN-01 실패

## 2. 고침

- [x] 2.1 `server/lib/fileNames.js` — 이름, 키, 주소를 기계가 처리할 형식으로 정리(저장 위치, 키 UUID, 이름 표, `keepName`, `contentDisposition`)
- [x] 2.2 `attachmentHint` — 이름, 주소, 저장 위치를 짝지어 전달하고 이름 규칙 단락(한국어와 영어) 추가, 지식 문서에도 주소 포함
- [x] 2.3 `craftWork.prepareArgs` — 저장소 주소의 파일을 카드 이름으로 `/workspace/uploads/<사람>/<id>/<이름>`에 저장
- [x] 2.4 `agent.js` — 카드 작성 직전, 결과 이름에 이 대화의 저장소 키 UUID가 있으면 해당 파일의 이름으로 변경(최종 보정, 의미는 해석하지 않음)
- [x] 2.5 이 서버의 `Content-Disposition` 네 곳(폴더 raw, 작업본 zip, 메신저 공유 raw, 메일 첨부)에 `contentDisposition` 적용

## 3. 시험

- [x] 3.1 단위 KN-U-01~06(`server/test/keepFileName.test.js`)
- [x] 3.2 HTTP 통합 KN-I-01~05(`server/test/keepFileName.integration.test.js`, 실제 DB와 저장소, 라우터와 deepagents 대역)
- [x] 3.3 Playwright F-KN-01~05(`e2e/tests/feature/keep-file-name.spec.js`, PC 1280과 휴대폰 390의 밝은 · 밤 테마, 에이전트 대역)
- [x] 3.4 수정 전 코드에서 같은 시험의 실패 여부 확인(KN-I · F-KN-01)
- [x] 3.5 회귀: 변경된 함수를 사용하는 시험 파일 9개, `mailAttachments.integration` 헤더 기대값 수정, 서버 단위 시험 전체

## 4. 문서

- [x] 4.1 스펙 델타 `chat-artifacts`와 `file-download`(`openspec validate keep-file-name-on-edit --strict`)
- [x] 4.2 design.md(ADR, Mermaid 클래스와 시퀀스, `check_mermaid.mjs` 2/2)
- [x] 4.3 카탈로그 §143, `openspec/specs/chat-artifacts/e2e/README.md`와 `file-download/e2e/README.md`
- [x] 4.4 CHANGELOG
- [x] 4.5 한국어 문서 윤문(codex astra)
- [ ] 4.6 데모 및 구현 설명 영상(일부 공개) → record.md 「영상」

## 5. 사람이 확인할 것

- [ ] 5.1 운영 환경에서 실제 에이전트로 확인: PDF를 첨부해 수정을 요청한 뒤 카드 이름과 내려받은 파일 이름 확인
- [ ] 5.2 #236 · #237과 겹치는 파일(`agent.js`와 `attachments.js`)을 먼저 병합된 쪽에 맞춰 병합
