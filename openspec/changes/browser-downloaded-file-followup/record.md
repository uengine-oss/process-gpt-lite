# ZIP 파일 선택 작업 기록

2026-12-15 오후 8시 23분 녹화의 요청을 기준으로 구현했다. 개인 녹화와 실제 사용자 자료는 저장소에서 제외했다.

## 로컬 검증

- OpenSpec 변경 엄격 검사와 임시 사본의 아카이브, 반영 뒤 browser-handoff 엄격 검사를 통과했다.

- 임시 소켓 PostgreSQL과 로컬 판정 대역. `server/test/browserFilePicker.test.js`, `browser-files.test.js`, `browserUploadBatch.test.js` 총 29건 통과. 기존 BQ-F-06 출처의 영문 기대값은 지식 용어 변경 커밋 59b64f44에 맞췄다.
- (12-15, 격리 화면 — 12-17 부터 증거로 쓰지 않고 아래 「실제 화면 시험」으로 대신) Chromium 390×844 및 1280×900에서 실제 TaskCard와 후보 선택 모듈을 연결했다. 강의자료 여섯 개, 임시 선택, 요청 정정, ZIP 표시와 이전 선택 해제, 새 카드 확인을 검증했다. 마지막 승인은 모의 카드이며 실제 업로드는 하지 않았다.
- 재현은 저장소 루트에서 `ZIP_DEMO=1 bash ~/.claude/tools/lite/reclock.sh run zip-followup -- e2e/node_modules/.bin/playwright test -c e2e/zip.config.js`로 한다. 외부 요청은 브라우저에서 차단한다.
- 사용자 지시에 따라 외부 서비스 검증을 실행하지 않았다. 실제 Drive, 네트워크 지연과 운영 파일 복구는 확인 범위 밖이다.

## 실제 화면 시험 (12-17)

- 12-15 시험 사진과 영상은 구성 요소만 따로 띄운 격리 화면(`e2e/isolated/zip.entry.js`)이었다. 12-17 규칙(실제 앱만 녹화)에 맞춰 로그인한 실제 Lite 채팅에서 같은 흐름을 시험했다: `e2e/tests/feature/browser-downloaded-file-followup.spec.js`, 시험 환경은 `e2e/lib/zipFollowupWorld.js`(녹화와 동일)를 사용했다.
  - 자체 스택(이 작업 트리의 BFF + Vite)에서 윤가람(가상 인물)의 채팅에 강의자료 여섯 개를 앱의 첨부 업로드로 저장한 뒤 → 「윈도우용 Claude Code 설치 ZIP을 받아서 구글 드라이브 교육 자료 폴더에 올려 줘」를 요청했다.
  - 대역 deepagents가 ZIP을 작업 공간에 받고(이번 실행의 파일, 카드 없음) Lite의 `/mcp/browser` browser_task를 사용자 토큰으로 호출했다 → 브라우저 작업은 BFF의 실제 Chromium이 대역 드라이브(127.0.0.1의 가상 폴더 화면)에서 수행했다. 브라우저 에이전트 모델 · 판정도 대역을 사용했다.
  - F-BDF-01 PC 1280: 작업 카드의 파일 선택 항목 여섯 개, 맨 위 「ClaudeCode-Windows.zip · 이번 작업」(카드 내용에 `/workspace/` 경로 없음) → 강의자료를 선택한 채 「강의자료 말고 방금 받은 윈도우용 ZIP을 올려 줘」 → 기존 카드가 닫히고 새 카드 표시(질문에 정정 내용, 「받은 지시」, 선택 해제, ZIP 맨 위) → ZIP 확인 → 대역 드라이브에 같은 바이트(sha256 같음) 업로드, 작업 완료, 에이전트 응답을 확인했다.
  - F-BDF-02 휴대폰 390 밤: 같은 흐름에서 화면이 옆으로 넘치지 않는 것을 확인했다.
  - 결과: 2026-12-17 06:19 두 건 모두 통과했다(1.2분, `RT_REPORT=bdf`). 이전 판에서는 휴대폰의 첫 화면이 「홈」이어서 시험이 「채팅」 탭을 누르도록 수정했다(제품 결함 아님).
  - 사진: `openspec/specs/browser-handoff/e2e/results/bdf01-1-zip-offered.png` ~ `bdf01-5-uploaded.png`(PC), `bdf02-*.png`(휴대폰 밤), 영상 장면은 `browser-downloaded-file-followup-demo-ko-frame-01~04.webp`로 저장했다.
- 수정 전 코드(`f7978b33`, 임시 작업 트리 — 삭제함)로 같은 흐름을 시험했다: 첫 카드에는 강의자료 여섯 개만 있고 ZIP은 없었다. 채팅으로 정정하자 기존 카드는 정정 내용과 함께 닫혔지만 `pick_file`은 「고르지 않음」으로 끝나, 대역 에이전트는 「브라우저에서 아무 동작도 하지 못하고 끝났어요」로 멈췄다(실제 에이전트가 다시 호출했어도 후보는 같은 카드뿐). 사진은 `bdf00-before-1-card-1280.png` · `bdf00-before-2-after-fix-1280.png`, 기록은 `bdf00-before-f7978b33.json`으로 저장했다.
- 실제 화면에서 흐름이 끝까지 완료됐다 — 제품 코드는 수정하지 않았다. 실제 Lite 화면에서 ZIP이 맨 위에 표시되고, 정정하면 새 카드가 표시되는 것을 확인했다.
- 단위 시험을 다시 실행했다: `browserFilePicker.test.js` 7건, `browser-files.test.js` · `browserUploadBatch.test.js` 22건 — 29건 모두 통과했다.
- 시험 환경: 이 작업 트리의 `server/node_modules` 링크(→ pgpt-pro)에 `word-extractor` · `utif` · `@xterm/headless`가 없어 BFF가 실행되지 않았다. 시험 · 녹화 중에만 의존성을 모두 갖춘 다른 설치를 가리키도록 했다가 원래 링크로 되돌렸다(커밋에 없음).
- 하지 않은 것: 실제 구글 드라이브 · 실제 deepagents · 드라이브 폴더 묶음 승인 카드(https 실제 드라이브 주소에서만 표시) · 운영 데이터는 시험하지 않았다.

## 영상

- 데모(대역 — 에이전트 · 드라이브 · 브라우저 에이전트 모델과 판정은 시험용, 화면 · 서버 · 서버 Chromium · DB는 실제, 실제 구글 드라이브에는 올리지 않음): https://youtu.be/sthatQeV1go (1:24, 일부 공개, 가로 1920×1080). 로그인한 실제 Lite 채팅에서 강의자료 여섯 개 → 「윈도우용 Claude Code 설치 ZIP을 받아서 구글 드라이브 교육 자료 폴더에 올려 줘」 → 진행 상황에 「윈도우용 설치 ZIP 받기」 → 작업 카드의 파일 선택 맨 위 「ClaudeCode-Windows.zip · 이번 작업」 → 강의자료를 선택한 채 채팅으로 정정 → 「받은 지시」와 선택이 해제된 새 카드 → ZIP 확인 → 펼친 작업 화면에서 대역 드라이브에 「방금 올림」 → 에이전트 응답을 확인했다. 나레이션은 로컬 Qwen3-TTS(목소리 복제)로 제작했다. 이전 버전: https://youtu.be/ESEuRVw7cu8 (0:19, 격리 화면 · 세로라 Shorts · macOS 음성)
- 구현 설명: https://youtu.be/836oNjK6EsE (3:12, 일부 공개). 문제(슬라이드) → 원인 두 가지 → 구성(실행 번호 · browserFilePicker) → 선택 순서 → 새로 정한 사항 · 설계와 달라진 사항 표 → 수정 전 코드의 실제 화면 → 수정 후 실제 화면(F-BDF-01 사진) → 시험 결과 · 시험하지 않은 항목 순으로 설명했다. 나레이션은 로컬 Qwen3-TTS로 제작했다. 이전 버전: https://youtu.be/MYr8LgGCXqE (0:57, 격리 화면)
- 원본 폴더: `pgpt-pro/demo/product/browser-downloaded-file-followup-demo-ko/`(record.mjs — 환경은 시험과 같은 `e2e/lib/zipFollowupWorld.js`, 화면은 `vite build` → `vite preview`) · `pgpt-pro/demo/explain/`(slug `bdff-ko`) · 업로드한 사본은 `pgpt-pro/demo/product/browser-downloaded-file-followup-explain-ko/`에 저장했다.
- 장면 사진: `openspec/specs/browser-handoff/e2e/results/browser-downloaded-file-followup-demo-ko-frame-01~04.webp`(카드 · 정정 후 새 카드 · 대역 드라이브 · 응답), 시험 사진은 `bdf0*-*.png`로 저장했다.
- 데모 판(rec/run.json): 이 작업 트리 `fa1c9fb7` 코드 · 대역 드라이브가 받은 `ClaudeCode-Windows.zip` 440바이트(sha256 3a38457df6c5…, 에이전트가 받은 바이트와 동일) · 판정 file → active(정정) → file · 브라우저 동작 pick_file → attach_file → wait_for_page → finish를 확인했다.

- 제작 파일 삭제 · 2026-12-17 06:39 · 지운 곳 50곳 · 약 121MB — `pgpt-pro/demo/product/browser-downloaded-file-followup-demo-ko/`(녹화 · 편집 · 나레이션 · 최종본) · `browser-downloaded-file-followup-explain-ko/`, `pgpt-pro/demo/explain/`의 `diagrams/bdff-ko-*.html` · `extra/bdff-ko-*.png` · `narration/bdff-ko/` · `preview/bdff-ko/` · `out/00-bdff-ko.*` · `scripts/bdff-ko.json`, 이 작업 트리의 시험 보고 폴더(`e2e/reports/bdf*`, git 제외), 임시 브라우저 프로필 · 프레임 · 업로드 화면 사진 · 기록. 두 링크 모두 oEmbed 200 · 일부 공개 · 재생 가능을 확인하고 링크를 push 한 뒤 지웠다. git 이 추적하는 시험 사진 · 장면 사진 · 스펙 증거는 남겼고, 데모 계정 행도 지웠다.

### 이전 버전

- 12-16 판(격리 화면 두 편)은 22:19에 제작 파일을 삭제했다(10곳 · 약 8.2MB). 남아 있는 비공개 초안 하나(제목 없는 데모 Shorts 초안)는 수정하지 않았다.

## 영상 요청

- 영상 요청 · 2026-12-16 21:59 · PO · (글 없음)
- 영상 · 2026-12-16 21:59 · 만드는 중 · 에이전트가 업로드(기존 제작본)
- 영상 · 2026-12-17 05:40 · 만드는 중 · 에이전트가 실제 앱 화면으로 녹화(12-17 규칙)
- 검증 · 2026-12-17 19:28 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-17 19:36 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-17 19:38
