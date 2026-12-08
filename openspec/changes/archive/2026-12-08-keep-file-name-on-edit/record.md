# 기록 — keep-file-name-on-edit

첨부한 파일을 AI가 수정하거나 새 판으로 만들면 결과 카드와 내려받은 파일의 이름이 저장소 키의 UUID 이름(`1896fd42-….pdf`)으로 표시되던 결함.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/238 (feat/keep-file-name-on-edit, 병합 전)
- 요청: 2026-12-08 10:29 채팅(운영 휴대폰 화면). 자세한 내용은 `proposal.md`.
- 원인: 운영 환경에서는 에이전트의 작업 공간이 이 서버에 없고 채팅 턴이 맥락 라우터를 거치므로, 첨부 파일은 주소로만 전달된다. 기존 안내는 `이름 — 주소`로 이름을 전달했지만 어디에 어떤 이름으로 내려받을지는 명시하지 않았다. 에이전트는 주소 끝의 이름(`<uuid>.pdf`)으로 내려받아 같은 이름으로 수정본을 저장했고, `publish()`는 경로 끝의 이름을 카드 이름으로, 내려받기 기능은 카드 이름을 파일 이름으로 사용했다. ArtCraft `prepareArgs`도 `files/<키 이름>`에 내려받았다. 예상과 달랐던 점: 이름은 이미 주소와 함께 전달됐다(빠진 것은 저장 위치와 이름 규칙). Supabase 저장소의 `?download=`는 이미 `filename*`를 보냈다(수정한 곳은 이 서버가 직접 `Content-Disposition`을 붙이는 네 곳). 자세한 내용은 `design.md` Context.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/keepFileName.test.js` KN-U-01~06 | 6/6 |
| HTTP 통합 `server/test/keepFileName.integration.test.js` KN-I-01~05(개발 DB와 저장소, 맥락 라우터와 deepagents 대역, `PGPT_ROOT`를 작업 공간이 없는 시험 폴더로 설정) | 5/5. 수정 전 코드(origin/main 426d0eb1)에서는 01, 02, 03, 05 실패(카드 `01606b41-….pdf`, 턴 텍스트에 저장 위치 없음, `[<uuid>.pdf, <uuid>_반영.pdf, <uuid>.pdf]`, ArtCraft `…/files/<uuid>.pdf`) |
| Playwright `e2e/tests/feature/keep-file-name.spec.js` F-KN-01~05(이 작업 트리의 BFF와 Vite, 이음오피스 office-host, 에이전트 대역) | 6/6(F-KN-04는 밝은 · 밤 테마로 두 번). 수정 전 코드에서는 F-KN-01이 턴 텍스트의 저장 위치 확인에서 실패 |
| 변경된 함수를 사용하는 시험 9개 파일(`browser-replaces-turn`, `chatTranscribe.integration`, `craftWork`, `projectNote`, `room-rules`, `tiff`, `agentTurn.integration`, keepFileName 둘) | 91개 중 90개 통과. 실패 1개는 `agentTurn.integration` 「스킬 시험 단계(.skill-evals)…」 — `LLM 401: Your API key has expired`(이 PC의 OpenAI 키 만료로, 이 변경과 무관) |
| `server/test/mailAttachments.integration.test.js` | 헤더 기대값을 새 형식(`inline; filename="…"; filename*=UTF-8''…`)으로 수정. 「정리된 메일: 폴더의 사본…」 1개는 개발 DB에 남아 있는 같은 이름의 폴더 「급여대장」 때문에 409 발생 — 수정 전 코드에서도 같은 409 발생 |
| 서버 단위 시험 전체 | (아래 「회귀」) |
| `openspec validate keep-file-name-on-edit --strict` · Mermaid 2/2 | 통과 |

화면 시험 캡처(`openspec/specs/chat-artifacts/e2e/results/`): `kn01-1-card-original-name.png`, `kn01-2-downloaded-original-name.png`(PC 1280), `kn02-1-new-version-same-name.png`, `kn04-phone-light-card.png`, `kn04-phone-light-downloaded.png`, `kn04-phone-dark-card.png`, `kn04-phone-dark-downloaded.png`(390). 실행 기록은 `f-kn-1208-keep-file-name.txt`.

## 회귀

- 서버 단위 시험 전체(`node --test --test-concurrency=1 test/*.test.js`): 3221개 중 통과 3132 · 실패 14 · 건너뜀 75. 실패한 파일 · 시험(TAP 16항목)은 고치기 전 코드(426d0eb1)와 이름까지 같다 — 설치되지 않은 패키지 `cfb`, 개발 DB에 남은 폴더 「급여대장」(409), 만료된 OpenAI 키(401), 프로젝트 방 초대 규칙(PM-I-23 · 24) 등. 이 변경으로 새로 생긴 실패는 없다.

## 실제로 사용한 것

- 실제: 이 브랜치의 Lite 서버와 화면, 개발 DB와 저장소, 이음오피스 PDF 편집기, Playwright Chromium의 내려받기.
- 대역: 맥락 라우터와 deepagents(에이전트). 「naive」 대역은 12-08 운영에서 관찰한 동작(주소 끝의 이름으로 내려받아 같은 이름으로 수정본 저장)을, 「follow」 대역은 저장 위치 안내를 따르는 동작을 재현한다. 대역도 실제 저장소 주소에서 첨부 파일을 내려받아 수정된 PDF를 만든다.

## 영상

- 데모(대역 — 맥락 라우터 겸 에이전트 서비스(deepagents)는 시험 F-KN의 「naive」 대역이고 고친 PDF는 미리 만든 파일, 화면 · Lite 서버 두 벌 · 개발 DB · 저장소 · 이음오피스 편집기 · 브라우저 내려받기는 실제): https://youtu.be/BT2IQOyIzZk (2:16, 일부 공개). 같은 장면을 고치기 전 코드(origin/main 426d0eb1 서버)와 고친 코드로 각각 찍었다. 고치기 전에는 카드 이름과 받은 이름이 모두 저장소 키(`a000e39b-….pdf`)였고, 고친 뒤에는 대역이 키 이름으로 저장해도 둘 다 「가나정밀 납품 공문.pdf」였다. 첨부 없이 보낸 다음 턴에서 만든 새 판도 이름이 같았고, 편집기 위에는 「AI가 이 문서의 새 판을 만들었어요」 띠가 떴다. 휴대폰 390(밤 화면)에서도 결과가 같았다.
- 구현 설명: https://youtu.be/ag6TxEUJJPI (3:22, 일부 공개). 운영 휴대폰 화면에서 나타난 문제, 원인 여섯 단계, 구성(`lib/fileNames.js`와 이를 쓰는 네 곳), 받을 자리 안내와 마지막 그물의 흐름, 정한 사항과 짐작과 달랐던 점, 시험 사진, 고치기 전 · 고친 뒤 데모, 시험 표, 아직 확인하지 않은 사항을 담았다.
- 원본 폴더: `pgpt-pro/demo/product/keep-file-name-demo-ko/` · `pgpt-pro/demo/explain/` (slug `keep-file-name-ko`, 그림 `diagrams/keep-file-name-ko-*.html`) · `pgpt-pro/demo/product/keep-file-name-explain-ko/`
- 스펙 증거: `openspec/specs/chat-artifacts/e2e/results/keep-file-name-demo-ko-frame-01~06.webp`(01 · 02는 고치기 전 카드 이름과 받은 이름이 키였던 모습, 03 · 04는 고친 뒤 원래 이름으로 표시된 모습, 05는 새 판 띠, 06은 휴대폰 밤 화면에서 받은 이름), 화면 시험 사진 `kn01-*.png` · `kn02-*.png` · `kn04-*.png`
- 데모 판(rec/run.json): Lite `11d8f4db` · 고치기 전 `426d0eb1` · 포트 9201/5601 · 9202/5602 · 대역 9206 · 편집기 5430 · 받은 이름 네 번 모두 확인 · 페이지 오류 0 · 지운 뒤 남은 행 0

## #236 · #237과 겹치는 곳

- `server/lib/agent.js`: #236(`routeFirst` 1819 · 1885, 라우터를 거치지 않은 턴의 대화 · delegate 2490~2580 · 2881~2945), #237(import 47행 · handleTurn 799 · delegate 2291 · 2550)과 변경 행이 겹치지 않는다(이 변경은 import 32행과 카드 쓰기 직전 2955행 근처). 병합 순서에 따라 줄 번호만 밀린다.
- `server/lib/attachments.js`: #237은 `attachmentHint` 바로 뒤에 `inputImages`를 추가한다. 이 변경은 `attachmentHint` 내부를 수정한다. 사이에 변경되지 않은 줄(`return` · `}`)이 있어 자동으로 병합될 것으로 본다. #237의 `inputImages`는 `f.url`만 참조하므로, 이 변경이 `indexForRoom`에 추가한 `keyUrl`과 충돌하지 않는다.
- `CHANGELOG.md` · `e2e/README.md`: 세 PR이 같은 위치(「### 수정」 맨 위, 카탈로그 끝 §141 · §142 · §143)에 내용을 추가하므로 텍스트 충돌이 발생한다. 셋 다 남기면 된다.
- 동작: #237의 「새 판」 띠와 같은 이름의 판 선택 기능은 이름이 같을 때만 동작한다. 이 변경으로 첨부 파일의 수정 결과가 원래 이름을 유지하면, 그 결과에도 「새 판」 띠가 붙는다(의도한 동작).

## 사람이 확인할 것

- 운영에서 실제 에이전트에 PDF를 첨부해 수정을 요청한 뒤 카드 이름과 내려받은 파일 이름 확인.

## 영상 요청

- 영상 · 2026-12-08 11:11 · 만드는 중 · 에이전트가 녹화

## 승인

- 2026-12-08T12:32:26+09:00 · proposal · PO · 검토자
- 2026-12-08T12:32:26+09:00 · spec · 비즈니스 · 검토자
- 2026-12-08T12:32:26+09:00 · design · 아키텍트 · 검토자
