# 기록 — mini-player-lockscreen-title-only

## 요청
- 2026-12-20 15:32 승인 요청 A-1220-04(PO): 잠금 화면에는 파일 이름만, 프로젝트 · 대화방 이름은 보이지 않게 — proposal.md 참고

## 고친 것
- `src/mediaDock.js` `mediaSessionOf().set()` — artist 를 「Process GPT Lite」, album 을 빈 값으로(전엔 artist 가 프로젝트 · 대화방 이름). title(파일 이름)은 그대로, artwork 는 원래 없음(브라우저 앱 아이콘).

## 시험
- 단위 `server/test/mediaDock.test.js` 12/12 (MD-09 보강).
- 화면 `e2e/tests/feature/media-mini-player.spec.js` F-MINI-01~07 8/8 (F-MINI-01 에 `navigator.mediaSession.metadata` 확인 추가).
- 검증 · 2026-12-20 · 단계 all · 통과 (verify.md)
- 환경 메모: 이 작업 트리에 node_modules 가 없어 다른 작업 트리의 것을 링크해 시험했고 커밋하지 않았다.
- 검증 · 2026-12-20 15:36 · 단계 A+B · 통과 (verify.md)

## 영상
- 구현 설명(일부 공개 · 1:04): https://youtu.be/HFWraiVZhvk — **설명 영상만**. 실제 잠금 화면 · 알림 메타데이터는 이 맥의 브라우저로 화면에 보일 방법이 없어 실제 화면 데모는 만들지 않았다. 영상 속 잠금 화면 카드는 설명용 그림(실제 기기 화면 아님), 앱 안 미니 플레이어는 시험 사진(`e2e/mini01-2-knowledge.png`)이다. 실제 메타데이터 값은 F-MINI-01 시험이 브라우저의 `navigator.mediaSession.metadata` 에서 읽어 확인한다.
- 나레이션: 로컬 Qwen3-TTS(안치윤 복제).
- 제작 파일 삭제 · 2026-12-20 · 지운 곳 2곳(데모 폴더 mini-lock-explain-ko · 구현 설명 mini-lock-ko 경로들) · 약 12MB

## 검수 요청

- 검수 요청 · 2026-12-20 15:43
