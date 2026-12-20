# 기록 — media-mini-player-across-menus

## 요청
- 2026-12-20 08:45 대시보드(PO): 「다른 메뉴에 들어가도 플레이하던 미디어는 창안의창으로 유지해 플레이해준다」 — proposal.md 참고

## 고친 것
- `src/mediaDock.js` · `src/miniPlace.js` · `src/components/MiniPlayer.vue`(새로), `App.vue`(항상 놓음), `MediaPreview.vue`(요소를 스크립트로 만들어 앱과 주고받음), `Message.vue` · `team/RoomMessage.vue`(origin), `MediaViewer.vue`(앱의 하나 멈춤), `Composer.vue` · `ArtifactStack.vue` · `TopBar.vue` · `team/Messenger.vue`(`data-keep-clear`), `Icon.vue`, `i18n/ko-en.json`.

## 시험
- 단위 `server/test/mediaDock.test.js` · `miniPlace.test.js` 21/21.
- 화면 `e2e/tests/feature/media-mini-player.spec.js` F-MINI-01~07(휴대폰 밝은 · 밤 포함) 8/8 — 자기 스택(이 작업 트리 BFF · Vite). 사진은 `e2e/`(이 change 폴더).
- 회귀 `chat-media-preview.spec.js` F-MP-01~11 11/11. 다시 찍힌 `openspec/specs/chat-media-preview/e2e/results/*.png` 는 커밋하지 않고 되돌렸다.
- 안드로이드 시스템 PiP: 이 맥에서 안드로이드 앱 WebView 를 돌려 보지 못했다. WebView 는 `document.pictureInPictureEnabled` 가 없어 단추가 숨고 앱 안 미니 창만 쓰는 설계다(design 결정 5).

## 환경 메모
- 공용 `pgpt-pro/server/node_modules` 에 `word-extractor` 가 없어 BFF 가 뜨지 않아, 시험 동안 `server/node_modules` 링크를 `process-gpt-lite-mailatt/server/node_modules` 로 바꿨고 커밋 전에 되돌렸다.
- 검증 · 2026-12-20 10:01 · 단계 A+B · 고칠 것 4 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 독립 검증(spec-check) 반영
- 1차 고칠 것 4: 미니 플레이어에서 주소가 끊길 때(서명 주소 약 15분 · 오디오 29분) 안내와 이어 가기를 코드 · 스펙 · design 에 추가(F-MINI-06 · MD-10 · MD-11), 스펙의 파일 이름 제거, design 결정 2 · 4 · 5 에 고르지 않은 안, 공개 저장소에 실제 고객 이름이 든 프로젝트 이름을 가나정밀로 교체.
- 검증 · 2026-12-20 10:12 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 2차 고칠 것 2: 어떤 길로든 한 번에 하나(`exclusive`, MD-12 · F-MINI-07), 안내 글을 경고 색 없이. 물을 것 1(잠금 화면 · 미디어 알림에 파일 이름 · 장소 노출)은 오케스트레이터에게 보고 — 기본은 지금처럼 파일 이름 · 장소 표시(안 A).
- 검증 · 2026-12-20 10:45 · 단계 A+B · 통과 (verify.md)

## 영상
- 데모(일부 공개 · 1:08): https://youtu.be/utAXDY8G8ZQ — 실제 Lite 화면(이 작업 트리의 자기 스택). 대역: 소리 · 영상 파일은 시험용으로 만든 것(29분 27초 사인파 · 시험 화면), 사람은 지어낸 윤가람.
- 구현 설명(일부 공개 · 1:43): https://youtu.be/6zigBV2LGgM
- 나레이션: 로컬 Qwen3-TTS(안치윤 복제).
- 제작 파일 삭제 · 2026-12-20 10:52 · 지운 곳 2곳(데모 폴더 · 구현 설명 14개 경로) · 약 62MB

## 검수 요청

- 검수 요청 · 2026-12-20 10:52
