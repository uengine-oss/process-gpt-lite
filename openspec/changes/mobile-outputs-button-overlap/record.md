# 기록 — mobile-outputs-button-overlap

## 원인

휴대폰 · 좁은 화면에서는 산출물 묶음이 입력 상자 바로 위 오른쪽 구석에 떠 있다(pile-lower-more-room). 채팅 목록은 마지막 카드 아래에 묶음 몫의 공간을 둔다(`pileRoom`). 그런데 화면 자판이 올라와 있는 동안에는 이 공간이 0이었다(PR #122 검토 — 채팅 영역이 짧고 글을 쓰는 중이라는 이유). 그래서 맨 아래 카드의 오른쪽 아래가 묶음 밑에 깔렸다. 「내 PC」 실행 카드는 키가 크고, 맨 아래에 「끝내기」와 「이어서 말하려면 …」 줄이 있다. 사람은 그 실행에 이어 말하려고 입력창을 누르는데, 바로 그때 카드의 아래쪽이 가려졌다.

## 고친 것

- `src/artifactScope.js` `pileRoom`: 자판 예외를 뺐다. 묶음이 입력창 위에 떠 있으면 자판과 상관없이 `묶음 아래 끝 + 크기 + 32px`를 둔다.
- `src/views/MainView.vue`: `pileRoom`에 `keyboardUp`을 넘기지 않는다.
- 묶음의 자리(입력 상자 바로 위 10px, 오른쪽 구석), 진행 알약 · 받아쓰기 줄 · 알림 규칙은 pile-lower-more-room 결정 그대로다. 서버 · SQL은 바뀌지 않았다.

## 확인

- 재현(고치기 전 코드, 실제 Lite 화면): `MOO_BEFORE=1`로 F-MOO를 돌렸다. F-MOO-01(자판 내림)은 통과했다(카드 아래 끝 662 · 묶음 위 끝 680). F-MOO-02(채팅)와 F-MOO-03(프로젝트 방)은 자판을 올리면 실패했다. 목록 아래 여백 130px · `--aside-room` 0px에서 카드 아래 끝 390 > 묶음 위 끝 354(채팅)이고, 프로젝트 방은 390 > 353이었다. 사진: `openspec/specs/chat-artifacts/e2e/results/moo-00-before-02-chat-keyboard-light.png` · `moo-00-before-03-room-keyboard.png`.
- 고친 뒤 F-MOO-01~03은 3/3 통과했다. 자판을 올려도 목록 아래 여백은 182px로 같고, 카드 아래 끝은 338 < 묶음 354다. 묶음은 입력 상자 바로 위(4~14px) 그대로이고, 보내기 · 마이크 · 「+」를 가리지 않으며, 옆으로 넘치지 않는다. 밝은 · 밤 테마 모두 확인했다.
- main 병합 뒤(#298 local-agent-followup-progress 포함) F-MOO-04를 더했다. 실행 카드 아래로 다른 이야기가 이어진 뒤 그 실행에 추가 요청을 보내 카드가 말풍선 아래로 옮겨진다. 이때도 목록은 맨 아래이고 카드(662)는 묶음(680)보다 위였다. 추가 요청 · 카드의 새 상태는 서버 이벤트 대신 화면 상태(`app.messages`)에 넣었다.
- 단위 `server/test/chatArtifacts.test.js` 20/20(MOO-U-01 추가, AS-U-05b · PLR-U-04의 자판 줄 수정).
- 회귀:
  - pile-lower-more-room F-PLR-01~07 7/7(F-PLR-06은 새 규칙 — 자판이 올라와도 `--aside-room` 그대로 · 맨 아래 카드가 묶음 위. 사진 `plr-06-phone-keyboard-light.png` 갱신)
  - compact-composer 10/10. F-CC-05는 origin/main(ce0ee2d3)에서도 같은 단언(790.9 > 728.5)으로 실패해 제외했다.
  - chat-artifacts F-AS-01은 공용 개발 서버(:8787)의 로그인에 기대는 시험이라 이 자기 스택 환경에서는 404로 시작하지 못했다(이 변경과 무관, 공용 서버는 건드리지 않음).
- 시험하지 않은 것: 실제 휴대폰(안드로이드 Chrome · iOS Safari)의 화면 자판. 시험에서는 보이는 높이를 줄여 흉내 냈다(F-PLR-06과 같은 방법).
- 검증 · 2026-12-17 21:09 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-17 21:10 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모: https://youtu.be/IAHdkbTvgFw (1분 9초) · 실제 Lite 휴대폰 390 채팅 화면이다. 고치기 전(origin/main ce0ee2d3) 화면에서 「내 PC」 Codex 실행 카드 아래 입력창을 눌러 자판을 올리면, 산출물 묶음이 카드의 오른쪽 아래를 가린다(빨간 표시, 측정 34px). 고친 뒤 화면에서는 같은 동작에도 카드가 묶음 위에서 끝난다(초록 표시, 간격 16px). 묶음은 입력 상자 바로 위 그대로이고, 자판을 내려도 그대로다. 프로젝트 방(「산출물 · 원칙」)도 같다.
- 구현 설명: https://youtu.be/iw2OONxQZVw (2분 17초) · 문제(슬라이드) · 원인(자판이 올라오면 목록이 묶음 몫 공간 0, 측정 표) · 구성도(바뀐 규칙 한 줄) · 고른 안과 고르지 않은 안 · 실제 화면(F-MOO 사진) · 시험과 시험하지 않은 것.
- 대역: 「내 PC」 실행 카드는 서버가 쓰는 `local_run` 카드 모양 그대로 DB에 넣었다(실제 PC 앱 · CLI 없음). 화면 자판은 보이는 높이를 줄여 흉내 냈고, 화면 아래 회색 부분이 그 자리다. 빨간 · 초록 표시는 녹화용으로 얹은 실제 측정값이다. 이 내용은 나레이션과 설명란에 밝혔다. 화면은 이 가지(main 병합 뒤)와 origin/main을 각각 `vite build`해 고정했고, 서버는 하나다(바뀐 것은 화면 코드뿐).
- 나레이션: 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra로 다듬었다. 가로 1920×1080 틀 안에 휴대폰 화면을 넣었다.
- 계정: `pro-rt-mobile-outputs-button-overlap-a@uengine.org`, 테넌트 `moo-demo`. 녹화가 끝난 뒤 모두 지웠다(남은 행 0).
- 장면 사진: `openspec/specs/chat-artifacts/e2e/results/mobile-outputs-button-overlap-demo-ko-frame-01~04.webp`
- 원본 폴더: `pgpt-pro/demo/product/mobile-outputs-button-overlap-demo-ko/` · `pgpt-pro/demo/explain/`(slug `mobile-outputs-overlap-ko`)
- 제작 파일 삭제 · 2026-12-17 21:22 · 8곳 · 약 63MB(데모 폴더 · 설명 narration · preview · diagrams · extra · out · scripts · 녹화용 빌드 사본)

## 검수 요청

- 검수 요청 · 2026-12-17 21:22
