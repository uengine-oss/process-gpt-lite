# 기록 — mini-player-lockscreen-title-only

## 요청
- 2026-12-20 15:32 승인 요청 A-1220-04(PO): 잠금 화면에는 파일 이름만, 프로젝트 · 대화방 이름은 보이지 않게 — proposal.md 참고

## 고친 것
- `src/mediaDock.js` `mediaSessionOf().set()` — artist 를 「Process GPT Lite」, album 을 빈 값으로(전엔 artist 가 프로젝트 · 대화방 이름). title(파일 이름)은 그대로, artwork 는 원래 없음(브라우저 앱 아이콘).

## 시험
- 단위 `server/test/mediaDock.test.js` 12/12 (MD-09 보강).
- 화면 `e2e/tests/feature/media-mini-player.spec.js` F-MINI-01~07 8/8 (F-MINI-01 에 `navigator.mediaSession.metadata` 확인 추가).
- 환경 메모: 이 작업 트리에 node_modules 가 없어 다른 작업 트리의 것을 링크해 시험했고 커밋하지 않았다.
- 검증 · 2026-12-20 15:36 · 단계 A+B · 통과 (verify.md)
