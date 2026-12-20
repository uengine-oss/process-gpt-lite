## 1. 구현
- [x] 앱 단위 재생 상태 `src/mediaDock.js` · 미니 플레이어 자리 `src/miniPlace.js` · `components/MiniPlayer.vue`(App.vue 에 항상 놓음)
- [x] `MediaPreview.vue` 가 요소를 만들어 앱에 넘기고 되찾음(새 플레이어를 따로 만들지 않음), `origin` 으로 Message · RoomMessage 가 「원래 자리로」 자리를 알림
- [x] 가리지 말 것에 `data-keep-clear`(Composer · ArtifactStack · TopBar · Messenger 입력 줄), 보기 화면 플레이어는 앱의 하나를 멈춤
- [x] 시스템 화면 속 화면 단추(지원할 때만), 미디어 세션, 영어 사전

## 2. 시험
- [x] 단위 `server/test/mediaDock.test.js` MD-01~12 · `miniPlace.test.js` MP-01~07
- [x] 화면 `e2e/tests/feature/media-mini-player.spec.js` F-MINI-01~07(휴대폰 · 밝은 · 밤 포함 8건)
- [x] 회귀 `chat-media-preview.spec.js` F-MP-01~11

## 3. 문서 · 영상
- [x] 스펙 델타 · design.md · spec-check
- [ ] 영상 두 편(데모 · 구현 설명), record.md 「## 영상」
