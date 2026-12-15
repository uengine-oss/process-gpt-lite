# 검증 — browser-chat-overlap (2026-12-15 20:14 · 단계 A+B)

## 요약
proposal, `browser-handoff` 델타, design, tasks, record를 읽었습니다. 이것들을 기존 스펙 세 개와 대조했습니다: `browser-handoff`의 「한 사람의 브라우저 작업은 그 사람의 브라우저 탭에서 함께 실행된다」·「기다리는 작업은 한 곳에서 답한다」, `chat-thread-list`의 「걸러 본 대화의 막대는 채팅 위에 붙어 있다 — 휴대폰은 한 줄」. 변경된 코드(`src/components/Message.vue:873-878`, `src/components/ChatColumn.vue:329-346`, `src/pinnedTask.js`)도 함께 읽었습니다.

❌는 없습니다. 지난 검증(20:09)에서 나온 지적 다섯 가지는 반영됐습니다: 승인 대기 카드는 고정하지 않음, 걸러 본 화면의 막대, Tab 초점, `F-BCO-02` 분리, ADR 머리말. 남은 주의는 둘입니다. 같은 고정 규칙이 두 요구에 두 번 적혀 있습니다. 그리고 「가장 최근에 시작한」이라는 말이 실제 코드의 「목록에서 가장 아래에 있는 실행 중 카드」와 다를 수 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함: 겹침 해소, 위아래 스크롤, 승인 대기 전환, 확대·닫기·승인 조작 유지 | proposal 「What Changes」 ↔ ADDED 「브라우저 작업 설명과 대화가 겹치지 않는다」 · F-BCO-01 | ✅ | — |
| A1 | 승인이나 선택을 기다리는 카드를 고정하지 않는다는 규칙이 본문 · design 흐름 · 코드에서 같음. 코드는 `running` 상태만 `pinned`로 둠 | ADDED 본문 · design 「흐름」 alt · `Message.vue:417` | ✅ | — |
| A1 | 스펙은 「가장 최근에 시작한」 작업을 고정한다고 씀. 코드는 목록에서 가장 아래에 있는 `running` 카드를 고름. 먼저 만들어져 대기하던 카드가 나중에 시작하면 둘이 다를 수 있음. 이 표현은 원래 스펙에도 있던 것임 | ADDED 본문 · MODIFIED 시나리오 「진행 중인 작업 카드 둘이 겹치지 않는다」 ↔ `src/pinnedTask.js` | ⚠️ | 문구를 「대화에서 가장 아래(최신)에 있는 진행 중 작업」으로 맞추거나, 구현자가 위임 판단으로 적기 |
| A2 | 시나리오가 다루는 범위: 넓은 화면 · 세로 휴대폰 · 가로 휴대폰(640 미만), 확대 · 닫기, 승인 대기, 걸러 본 화면의 막대가 커질 때, 작업 둘이 동시에 도는 경우, 독으로 돌아가기 | F-BCO-01 · F-BCO-02 · MODIFIED 시나리오 | ✅ | — |
| A2 | 이 화면 배치 기능에는 실패 · 권한 · 같은 일 두 번 같은 흐름이 해당하지 않음. 작업이 끝나거나 방을 바꾸면 막대 관찰을 해제한다는 점은 design에 있음 | design 결정 3 | ✅ | — |
| A3 | 접근성(Tab · Shift+Tab 초점), 휴대폰 세로 · 가로를 다룸. 서버 상태 · 권한 · 설정 값 · 새 문구는 없음 | F-BCO-01 넷째 AND · F-BCO-02 | ✅ | — |
| A3 | 밤 테마에서 「불투명한 미리보기」가 뒤의 글을 가리는지는 시나리오에 없음. design은 겹침의 원인을 「투명한 설명」으로 봄 | design Context · 결정 1 | ⚠️ | 고치면 좋음: F-BCO-01에 밤 테마 THEN 하나 더하기 |
| A4 | MODIFIED 델타가 원래 세 단락과 시나리오 12개를 그대로 옮김. 바뀐 것은 마지막 시나리오의 THEN(카드 전체 → 640px 이상에서 미리보기만)뿐임 | `openspec/specs/browser-handoff/spec.md:918-990` ↔ 델타 | ✅ | — |
| A4 | 「640px 이상에서 최신 실행 작업의 미리보기만 카드 안에서 고정」이라는 규칙이 MODIFIED 시나리오와 ADDED 요구 두 곳에 적힘. 나중에 한쪽만 고칠 위험이 있음 | 델타 73행 · 80행 | ⚠️ | MODIFIED 시나리오의 THEN은 「겹치지 않는다」만 남기고 ADDED 요구를 가리키기 |
| A4 | 걸러 본 대화의 막대 고정과 독으로 돌아가는 동작이 기존 요구와 맞음. 이번 변경은 미리보기를 막대 아래에 둬서 막대 요구를 지킴 | `chat-thread-list` 「걸러 본 대화의 막대는 채팅 위에 붙어 있다 — 휴대폰은 한 줄」 · `browser-handoff` 「기다리는 작업은 한 곳에서 답한다」 | ✅ | — |
| A5 | 열린 다른 change 없음 | `openspec/changes/*/proposal.md` → 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 기존의 고정 대상 선택(`pinnedTaskId`)과 독 선택(`dockTask`), 기존 `BrowserDock`, 기존 막대(`ConversationBar` · `ForkBar`)를 다시 씀. 새 모듈 없이 CSS 고정 범위와 CSS 변수 `--preview-top` 하나만 더함 | `src/pinnedTask.js` · `Message.vue:876-877` · `ChatColumn.vue:331-346` · `src/components/BrowserDock.vue` | ✅ | — |
| B2 | 서버 · 대기열 · 임대 · 상한 계약은 그대로임. 막대 높이는 막대의 실제 크기에서 읽으므로 같은 값을 두 곳에서 따로 두지 않음 | design 「여러 사용자 · 여러 대일 때」 · `ChatColumn.vue:335-338` | ✅ | — |
| B3 | 머리말(상태 · `D-1215-31` · 스펙 · 설계 노트 · PR · 작업 보드), Decisions마다 「고르지 않은 안」, classDiagram · sequenceDiagram(다른 길 포함), 「배포 변화 없음」, 여러 사용자 절이 모두 있음. 그림의 `ChatColumn` · `ConversationBar` · `ForkBar` · `Message` · `TaskCard` · `BrowserDock`이 실제 코드에 있음 | design · `src/components/*.vue` | ✅ | — |
| B3 | 사람 말의 뜻을 정규식 · 낱말로 읽는 코드가 없음. 막대는 CSS 클래스(구조)로 찾음. 새 환경 변수가 없음. 시험 자료는 지어낸 자료만 씀 | `ChatColumn.vue:333` · `e2e/fixtures/browser-chat-overlap.js` · record 「확인」 | ✅ | — |
| B4 | design의 세 결정(카드 안 고정, 640 미만은 흐름에 둠, 걸러 본 화면은 막대 높이를 따름)이 ADDED 본문 · 시나리오 · 코드와 하나씩 맞음. tasks의 각 항목이 F-BCO-01 · 02와 MODIFIED 시나리오에 연결됨 | design 결정 1~3 ↔ ADDED 요구 ↔ `Message.vue:876` · `ChatColumn.vue:331` ↔ `tasks.md` | ✅ | — |
| B4 | design 결과 절은 「세 화면 크기」 검증만 적음. 걸러 본 화면에서 막대가 68px로 커졌을 때의 결과는 record에만 있음 | design 「결과」 · record 13행 | ⚠️ | 고치면 좋음: 결과 절에 한 줄 더하기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-15 20:14 · 단계 all · 모델 opus · 78초 · docs=49ac09d6aa120092 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
