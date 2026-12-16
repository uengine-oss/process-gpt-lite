# 최신 요청 아래의 카드

## 실제 화면 (2026-12-17)

로그인한 실제 Lite 채팅에서 확인했다. 이 작업 트리의 서버와 화면을 자기 스택(`e2e/lib/localStack.js`)으로 띄웠다. 「내 PC」는 데스크톱 앱의 실행기 코드(`desktop/src/runner`)이고, CLI는 시험 대역(`desktop/test/fixtures/fake-tui.js`)이다. 실제 Codex와 외부 저장소에는 보내지 않았다.

- 채팅 에이전트 시험 F-CA(`e2e/tests/feature/chat-agent-picker.spec.js`) 11건 통과(1.4분). F-CA-03은 추가 요청 바로 다음 행이 실행 카드인지 확인한다. 화면 사진은 `openspec/specs/local-agents/e2e/results/chat-agent/`에 있다.
- 데모 영상 녹화 중 확인한 것: 첫 요청 아래에 카드가 생긴다. Codex가 일하는 동안 보낸 추가 요청 아래로 같은 카드가 옮겨 간다. 상태는 「받음」(약 10초) → 「반영」 순서이고, 답은 카드 아래에 붙는다. 다음 요청에서도 카드가 다시 옮겨 간다. 새로 고침 뒤에도 같은 자리이고, 휴대폰 390px에서도 옆으로 넘치지 않는다. 실행 카드는 한 장뿐이고 화면 오류는 0건이다.

| 장면 | PC 1280 | 휴대폰 390 |
|---|---|---|
| 첫 요청 아래 카드 | [01](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-01.webp) | |
| 추가 요청 아래로 · PC에서 받음 | [02](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-02.webp) | |
| 세션에 전달 | [03](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-03.webp) | |
| 답은 카드 아래 | [04](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-04.webp) | |
| 새로 고침 뒤 같은 자리 | [05](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-05.webp) | [06 밝게](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-06.webp) · [07 밤](../../../specs/local-agents/e2e/results/local-agent-followup-progress-demo-ko-frame-07.webp) |

이 맥의 공용 `server/node_modules`에는 `word-extractor`, `@xterm/headless`가 없다. 데스크톱 러너의 `js-yaml`도 없다. 그래서 다른 작업 트리에 설치된 것을 `NODE_PATH`로 가리켜 돌렸다. 공용 폴더에는 설치하지 않았다.

```sh
cd e2e && NODE_PATH=<그 세 모듈의 폴더> npx playwright test --project=feature tests/feature/chat-agent-picker.spec.js
```

## 구성 요소 시험 F-LFP-01 (2026-12-15)

F-LFP-01은 실제 ChatColumn, Pinia 메시지 처리, 실행 카드와 합성 이벤트를 쓴다. 창을 새로 열 때 저장한 메시지를 다시 읽는다. 외부 사이트와 실제 PC CLI에는 연결하지 않는다. 구성 요소만 띄운 격리 화면이라 실제 화면 증거로는 쓰지 않는다.

| 화면 | 처음 | 전달 | 수신 | 반영 | 결과 | 새 실행 | 실패 |
|---|---|---|---|---|---|---|---|
| 휴대폰 | [처음](results/390/initial.png) | [전달](results/390/sent.png) | [수신](results/390/received.png) | [반영](results/390/applied.png) | [결과](results/390/completed.png) | [새 실행](results/390/next.png) | [실패](results/390/failed.png) |
| PC | [처음](results/1280/initial.png) | [전달](results/1280/sent.png) | [수신](results/1280/received.png) | [반영](results/1280/applied.png) | [결과](results/1280/completed.png) | [새 실행](results/1280/next.png) | [실패](results/1280/failed.png) |

```sh
node --test server/test/localFollowup.test.js
FOLLOWUP_DEMO=1 ~/.claude/tools/lite/reclock.sh run local-agent-followup-progress -- e2e/node_modules/.bin/playwright test -c e2e/followup.config.js
```

12-15에 이 격리 화면 사진으로 만든 영상(`docs/local-agent-followup-progress/render.py`, macOS 음성)은 12-17 실제 화면 영상으로 대체했다. 링크는 [record.md](../record.md#영상)에 있다.
