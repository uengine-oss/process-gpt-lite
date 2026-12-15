# ZIP 파일 선택 작업 기록

2026-12-15 오후 8시 23분 녹화의 요청을 기준으로 구현했다. 개인 녹화와 실제 사용자 자료는 저장소에서 제외했다.

## 로컬 검증

- OpenSpec 변경 엄격 검사와 임시 사본의 아카이브, 반영 뒤 browser-handoff 엄격 검사를 통과했다.

- 임시 소켓 PostgreSQL과 로컬 판정 대역. `server/test/browserFilePicker.test.js`, `browser-files.test.js`, `browserUploadBatch.test.js` 총 29건 통과. 기존 BQ-F-06 출처의 영문 기대값은 지식 용어 변경 커밋 59b64f44에 맞췄다.
- Chromium 390×844 및 1280×900에서 실제 TaskCard와 후보 선택 모듈을 연결했다. 강의자료 여섯 개, 임시 선택, 요청 정정, ZIP 표시와 이전 선택 해제, 새 카드 확인을 검증했다. 마지막 승인은 모의 카드이며 실제 업로드는 하지 않았다.
- 재현은 저장소 루트에서 `ZIP_DEMO=1 bash ~/.claude/tools/lite/reclock.sh run zip-followup -- e2e/node_modules/.bin/playwright test -c e2e/zip.config.js`로 한다. 외부 요청은 브라우저에서 차단한다.
- 사용자 지시에 따라 외부 서비스 검증을 실행하지 않았다. 실제 Drive, 네트워크 지연과 운영 파일 복구는 확인 범위 밖이다.

## 영상

공장 작업 공간의 `factory-1215/media/browser-downloaded-file-followup/`에 한국어 음성의 `demo.mp4`(19.08초)와 `explain.mp4`(57.16초)를 보관했다. 로컬 생성 스크립트는 `docs/browser-downloaded-file-followup/render.py`이다. 두 파일 모두 H.264/AAC 디코딩과 장면을 확인했다. 외부 게시 없음.
