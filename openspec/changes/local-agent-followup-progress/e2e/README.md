# 최신 요청 아래의 카드

F-LFP-01은 실제 ChatColumn, Pinia 메시지 처리, 실행 카드와 합성 이벤트를 사용한다. 창을 새로 열 때 저장한 메시지를 다시 읽는다. 외부 사이트와 실제 PC CLI에는 연결하지 않는다.

| 화면 | 처음 | 전달 | 수신 | 반영 | 결과 | 새 실행 | 실패 |
|---|---|---|---|---|---|---|---|
| 휴대폰 | [처음](results/390/initial.png) | [전달](results/390/sent.png) | [수신](results/390/received.png) | [반영](results/390/applied.png) | [결과](results/390/completed.png) | [새 실행](results/390/next.png) | [실패](results/390/failed.png) |
| PC | [처음](results/1280/initial.png) | [전달](results/1280/sent.png) | [수신](results/1280/received.png) | [반영](results/1280/applied.png) | [결과](results/1280/completed.png) | [새 실행](results/1280/next.png) | [실패](results/1280/failed.png) |

저장소 루트에서 다음과 같이 확인한다. 영상은 macOS의 Yuna 음성, Pillow, FFmpeg를 사용하고 e2e/reports/followup-videos에 저장한다.

```sh
node --test server/test/localFollowup.test.js
FOLLOWUP_DEMO=1 ~/.claude/tools/lite/reclock.sh run local-agent-followup-progress -- e2e/node_modules/.bin/playwright test -c e2e/followup.config.js
RECLOCK_LOCK=render ~/.claude/tools/lite/reclock.sh run local-agent-followup-progress -- python3 docs/local-agent-followup-progress/render.py
```

기존 채팅 선택 시험 F-CA-03에 같은 세션에서의 위치 확인을 추가했다. 이 공유 환경 시험은 실행하지 않았다.
