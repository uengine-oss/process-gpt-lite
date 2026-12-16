# ZIP 파일 선택 작업 기록

2026-12-15 오후 8시 23분 녹화의 요청을 기준으로 구현했다. 개인 녹화와 실제 사용자 자료는 저장소에서 제외했다.

## 로컬 검증

- OpenSpec 변경 엄격 검사와 임시 사본의 아카이브, 반영 뒤 browser-handoff 엄격 검사를 통과했다.

- 임시 소켓 PostgreSQL과 로컬 판정 대역. `server/test/browserFilePicker.test.js`, `browser-files.test.js`, `browserUploadBatch.test.js` 총 29건 통과. 기존 BQ-F-06 출처의 영문 기대값은 지식 용어 변경 커밋 59b64f44에 맞췄다.
- Chromium 390×844 및 1280×900에서 실제 TaskCard와 후보 선택 모듈을 연결했다. 강의자료 여섯 개, 임시 선택, 요청 정정, ZIP 표시와 이전 선택 해제, 새 카드 확인을 검증했다. 마지막 승인은 모의 카드이며 실제 업로드는 하지 않았다.
- 재현은 저장소 루트에서 `ZIP_DEMO=1 bash ~/.claude/tools/lite/reclock.sh run zip-followup -- e2e/node_modules/.bin/playwright test -c e2e/zip.config.js`로 한다. 외부 요청은 브라우저에서 차단한다.
- 사용자 지시에 따라 외부 서비스 검증을 실행하지 않았다. 실제 Drive, 네트워크 지연과 운영 파일 복구는 확인 범위 밖이다.

## 영상

- 데모(모의 화면 — 실제 Lite 채팅 구성 요소에 모의 실행 데이터, 실제 Drive 업로드 없음): https://youtu.be/ESEuRVw7cu8 (0:19, 일부 공개, 세로 390×844라 유튜브가 Shorts로 분류). 강의자료 여섯 개만 보이던 선택창에서 지시를 수정하면 ZIP이 「이번 작업」 표시와 함께 맨 위에 나타나고 이전 선택은 해제되며, 마지막에는 모의 승인 카드가 나온다.
- 구현 설명: https://youtu.be/MYr8LgGCXqE (0:57, 일부 공개). 파일 카드 생성 전, 정정 후 재계산, 이번 실행의 파일 찾기, 파일 선택과 재확인, 전송 전 대상 확인까지 다섯 장면으로 구성되며, 모두 모의 화면이다.
- 원본: 2026-12-15 공장 작업 공간 `factory-1215/media/browser-downloaded-file-followup/`의 `demo.mp4`(19.08초)와 `explain.mp4`(57.16초), 한국어 음성, 생성 스크립트 `docs/browser-downloaded-file-followup/render.py`. 2026-12-16 다시 만들지 않고 그대로 업로드했다(9555 Chrome 내 탭, 구독자 알림 끔).
- 대역: 모의 실행 데이터와 모의 승인 카드. 외부로 전송한 파일은 없다.
- 제작 파일 삭제 · 2026-12-16 22:19 · 지운 곳 10곳 · 약 8.2MB — `factory-1215/media/browser-downloaded-file-followup/`(demo · explain 원본), 업로드용 사본 `pgpt-pro/demo/product/browser-downloaded-file-followup-demo-ko/` · `browser-downloaded-file-followup-explain-ko/`, 임시 폴더의 프레임 · 업로드 화면 사진 · 글 초안 7곳. 두 링크 모두 oEmbed 200 · 일부 공개를 확인한 뒤 지웠다. git이 추적하는 `docs/browser-downloaded-file-followup/render.py`는 남겼다.

## 영상 요청

- 영상 요청 · 2026-12-16 21:59 · PO · (글 없음)
- 영상 · 2026-12-16 21:59 · 만드는 중 · 에이전트가 업로드(기존 제작본)
