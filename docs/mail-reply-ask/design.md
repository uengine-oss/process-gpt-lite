# 메일 답장 — 먼저 묻고 쓰기 · 설계 노트

스펙 `openspec/specs/mail-reply-review`(「사람이 정할 것이 있으면 초안보다 먼저 묻는다」 · 「말로 한 번에 답하면 그 말이 질문 화면의 칸에 채워진다」), 아키텍처 결정 `openspec/changes/archive/2026-12-04-mail-reply-ask/design.md`, 스킬 `skills/mail-reply`.

## 2026-12-04 — 빈칸 초안 대신 A2UI 질문 화면 · 말로 답하기 (작업 보드 M-1204-13)

### 무엇을 왜

휴대폰 녹화: 받은 메일 카드의 「답장」 시트가 열리자 초안이 바로 들어왔지만, 본문 곳곳에 대괄호 빈칸이 남아 사람이 직접 채워야 했다. 사용자의 말은 「이건 의미가 없고 … A2 UI … 로 내가 답해야 될 것들을 UI를 만들어서 답을 하거나 그냥 음성으로 … 그런 다음에 이 답장이 만들어져야」였다. 초안 프롬프트가 「메일 · 카드에 없는 것은 빈칸으로」라고 정해 두었기 때문에, 사람이 판단해야 하는 답장일수록 빈칸이 늘었다.

### 구성 요소와 흐름

- **서버** `lib/mailReplyAsk.js`(새 파일): `planReply`(스킬 `plan` — 질문 목록 또는 초안), `shapeAsk`(한도 · 키 · 보기 값), `askSurface`(A2UI 메시지 — Lite 단계 카탈로그, `checkSurface`), `asksSecret`(판정 모델 — 비밀 · 결제를 묻는 화면 버림), `readSpeech`(스킬 `speech` → `cleanSome`), `decidedOf`(「질문: 답」 줄), `writeDraft`(스킬 `draft`). `lib/mailReply.js`의 `draftReply`는 질문이 있으면 `{ask}`를 돌려주고, `{answers}`를 받으면 `readSubmit`으로 확인 → 카드에 저장 → 초안 작성 순서로 처리한다. `askBySpeech`를 새로 추가했다. 초안 프롬프트는 코드 상수에서 스킬 `draft`로 옮겼다(내용은 같고, `decided` 한 줄만 더함).
- **A2UI 재사용**: 카탈로그 · 공식 스키마 · `checkSurface` · `readSubmit`은 그대로 쓴다. `lib/stepUi/values.js`에는 화면 밖에서 온 값(말)을 화면을 기준으로 확인하는 `cleanSome`만 더했다. 화면에서는 `A2uiSurface.vue`를 그대로 사용하며, 현재 입력 칸의 값을 반환하는 `current()`만 더했다.
- **화면** `MailReplyAsk.vue`(새 파일): 안내 한 줄, 「말로 답하기」(글 상자 + 마이크 — 끄면 바로 칸에 채움, 글이면 「칸에 채우기」), 질문 화면. `MailReplySheet.vue`: 답장 칸에서 질문이 있으면 화면을, 답한 뒤에는 「정한 대로 썼어요」 · 「답 고치기」와 초안을 표시한다.
- **받아쓰기**: `src/dictationRecognition.js`(새 파일)가 브라우저 음성 인식과 서버 받아쓰기 중 선택하는 작업을 맡는다. 채팅 입력창(`Composer.vue`)도 같은 파일을 쓴다.
- **저장**: `pro_actions.source.reply_ask`(질문 · 화면 · 언어 · 스킬 버전 · 시각, 답하면 `answered`). 새 테이블 · SQL 없음.

### 고른 것과 버린 것

- 질문 여부 판단과 초안 작성을 한 번에 처리(물을 것이 없는 메일은 지금과 같은 호출 1번) — 별도로 호출하면 항상 두 번 호출해야 하므로 채택하지 않았다.
- 화면은 서버가 질문 목록으로 만든다 — 모델이 A2UI JSON을 통째로 쓰는 지도 단계 방식(중앙값 9초대 · 깨진 JSON 재요청)은 채택하지 않았다.
- 말은 칸만 채우고, 초안은 「답장 쓰기」를 누른 뒤에 쓴다 — 말이 끝나면 바로 초안까지 쓰는 방식은 확인 단계가 없어 채택하지 않았다.
- 질문 · 답은 카드에 둔다 — 별도 테이블(`pro_step_ui` 등)은 운영 SQL이 필요해 채택하지 않았다.
- 함께 고침: 초안이 남은 답장 카드를 다시 열 때마다 새 초안을 쓰던 결함(11-27 「보냈는지 모름」 확인이 `else if` 조건 분기를 끊음).

### 시험

- 단위 `server/test/mailReplyAsk.test.js` MQ-U-01~07(모델 · DB 없이) — 통과.
- 통합 `server/test/mailReplyAsk.integration.test.js` MQ-I-01~04(개발 DB · 가짜 모델) — 이번 회차에는 공용 Docker VM이 멈춰 실행하지 못했다.
- 화면 `e2e/tests/feature/mail-reply-ask.spec.js` F-MQ-01~05, `mail-reply.spec.js` F-ML-08 — 같은 이유로 실행하지 못했다. 대신 시트를 가짜 저장소(서버 대역)로 띄워 390 · 1280, 밝은 · 밤 테마에서 질문 화면 → 말로 답하기 → 칸 채움 → 「답장 쓰기」 → 「답 고치기」 → 새 초안까지 확인했다.
- 실제 모델 측정은 아직 하지 못했다(개발 환경의 모델 키 만료).
