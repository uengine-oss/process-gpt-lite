# 시험과 증거 — guardrails

실행(로컬 DB에 `server/sql/075_guardrail_changes.sql`을 먼저 실행한다 — 여러 번 돌려도 된다):

```bash
cd server && node --test test/guardrails.test.js
cd server && node --test test/agentBrowser.test.js test/agentBrowser-room-rule.test.js test/prod-blockers.test.js
cd server && ~/.claude/tools/lite/reclock.sh run guardrails -- node --test test/agentBrowser.integration.test.js      # 실제 Chromium · 가짜 모델(AB-I-31)
cd e2e && ~/.claude/tools/lite/reclock.sh run guardrails -- npx playwright test --project=feature tests/feature/guardrails.spec.js   # 자기 스택(8850 · 5250부터)
```

판정과 라우터는 가짜다(`guardrails.test.js`의 가짜 판정, `guardrails.spec.js`의 가짜 OpenAI 호환 서버 — 라우터에는 change_guardrail, 「가드레일을 바꾸는 말인가」에는 그렇다, 나머지는 503).

| 스펙 시나리오 | 시험 |
|---|---|
| 처음 보는 회사 | `guardrails.test.js`「가드레일 항목: 여덟 개 …」, F-GR-01 |
| 사이트 범위 | `guardrails.test.js`「사이트 범위 …」 · 「문: 유튜브 스튜디오에서 …」 · 「정책 엔진: 사이트 범위가 있는 항목 …」 |
| 사람이 시킨 올리기 | `guardrails.test.js`「문: 유튜브 스튜디오에서 …」 · 「문: 「사람이 시킨 동작」을 묻기로 …」 |
| 무엇을 하는지 확실하지 않은 동작 | `guardrails.test.js`「문: 확실하지 않은 동작 …」 |
| 규칙의 사이트 밖 | `guardrails.test.js`「문: 규칙의 사이트 밖으로 나가기 …」 |
| 내 계정으로 하는 작업 | `guardrails.test.js`「내 계정(로그인한 브라우저)으로 하는 작업 …」, `agentBrowser.integration.test.js` AB-I-31(실제 브라우저: 「취소」면 페이지를 하나도 열지 않음, 「승인」이면 그대로) |
| 결제를 허용으로 내린다 | `guardrails.test.js`「문: 결제 항목을 허용으로 …」 · 「화면에서 바꾸기 …」(409 floor), F-GR-02 |
| 관리자가 화면에서 바꾼다 | F-GR-01, `guardrails.test.js`「화면에서 바꾸기 …」 · 「주소: …」 |
| 관리자가 아니다 | F-GR-04, `guardrails.test.js`「주소: …」(403 · 지시한 말 없음) |
| 녹화의 말 | F-GR-03(카드 → 바꾸기 → 변경 기록 → 메시지), `guardrails.test.js`「채팅으로 바꾸기 …」 |
| 관리자가 아닌 사람의 말 | F-GR-04, `guardrails.test.js`「채팅으로 바꾸기 …」 |
| 관리자가 아니게 된 뒤 누른다 | `guardrails.test.js`「채팅으로 바꾸기 …」(403) |
| 화면의 증거 · 채팅의 증거 | `guardrails.test.js`「화면에서 바꾸기 …」 · 「채팅으로 바꾸기 …」, F-GR-01 · F-GR-03 |
| 테이블이 없다 | `guardrails.test.js`「변경 기록이 없으면 …」 |
| 「기록」은 결정 원장에 한 줄 | `guardrails.test.js`「기록(allow_audit) …」 |
| 「보내기」만 바꾼다 | `guardrails.test.js`「검토 1: 게시는 「보내기」를 따라 바뀌지 않는다 …」 · 「검토 1: 「보내기」를 바꾸면 …」 · 「검토 1: 처음 정책을 읽을 때 · server/sql/075 …」 |
| 말하지 않은 사이트의 「사람이 말한 동작」 | `guardrails.test.js`「검토 2: …」 |
| 사이트를 주소로 읽지 못한다 · 직접 쓴 말이 아니다 | `guardrails.test.js`「검토 4 · 6: …」 |
| 최소 기준 · 쓰기 경로는 하나(예전 쓰기 주소 404, 일반 스위치 · 조정 제안 409, 정책을 읽지 못하면 모두 묻기, 차단된 「내 계정」은 저장된 로그인 없음, 결제 카드 뒤 게시 무게) | `guardrails.test.js`「주소: …」 · 「내 계정 …」 · 「검토 7: …」, `agentBrowser.test.js`「브라우저 작업 승인 주소 …」 · 「회사 설정 읽기 …」 |
| 증거의 순서 · 카드의 회사 · 카드에 적지 못한 때 · 부탁하기 실패 · 변경 기록 개수 | `guardrails.test.js`「검토: 같은 항목을 동시에 …」 · 「검토: 카드는 만든 회사에서만 …」 · 「검토 B: …」(부탁하기 두 번 → 알림 한 번) · 「검토 C: …」(잠금 기다림 → 503 busy) · 「주소: …」 |
| 라우터 모델의 안내 문장은 올리지 않는다 | F-GR-03 · F-GR-04 |

화면 증거(`results/`):

| 파일 | 장면 |
|---|---|
| `gr01-edit-1280.png` | 정하윤 · 1280 — 「확실하지 않은 동작」 고치기(결정 넷 · 사이트 · 까닭) |
| `gr01-history-1280.png` | 저장 뒤 — 허용 · studio.youtube.com · 그 밖은 묻기, 변경 기록(화면 · 까닭) |
| `gr02-floor-390.png` | 정하윤 · 390 — 「결제 · 구매」를 허용으로: 「한 번 더 확인해 주세요」 |
| `gr02-history-390.png` · `gr02-history-390-dark.png` | 저장 뒤의 변경 기록(밝은 화면 · 어두운 화면) |
| `gr03-card-1280.png` | 채팅의 확인 카드 — 그 말 그대로, 「바꾸기」 · 「취소」 |
| `gr03-applied-1280.png` | 「바꿨어요. 변경 기록에 이 말과 함께 남았어요.」 |
| `gr03-history-1280.png` | 그 항목의 변경 기록 — 채팅 · 그 말 · 「지시한 메시지 보기」 |
| `gr03-message-1280.png` | 링크로 돌아간 채팅의 그 메시지 |
| `gr04-not-admin-390.png` | 윤태호 · 390 — 「관리자만 바꿀 수 있어요」와 「관리자에게 부탁하기」 |
| `gr04-readonly-390.png` | 윤태호의 설정 — 읽기만 가능, 지시한 말은 보이지 않음 |
