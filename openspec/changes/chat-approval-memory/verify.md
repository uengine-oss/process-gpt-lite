# 검증 — chat-approval-memory (2026-12-12 22:55 · 단계 A+B)

## 요약
proposal · design · tasks 와 델타 셋(agent-browser · browser-handoff · turn-plan)을 읽었습니다. 기존 스펙(agent-browser · browser-handoff · turn-plan · scheduled-login-consent · guardrails)과 바뀐 코드(`server/lib/browser.js` · `browserAllows.js` · `turnPlan.js` · `index.js` · `TaskCard.vue` · `skills/carry-on`)도 맞춰 봤습니다. 구현은 설계대로 서버가 확인하고, 모델이 뜻을 정하며, 기존 기억 저장소를 다시 씁니다. 꼭 고칠 것은 하나입니다. agent-browser 델타가 `DELETE /api/browser/allows/:id` 에서 남의 기억에 대한 응답을 404 와 403 으로 서로 다르게 적었습니다. 코드와 design 은 403 입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 남의 기억을 거둘 때의 응답이 한 요구 안에서 다름 | 델타 agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」 — 「입력창으로 한 승인의 기억」 줄은 「없거나 남의 것이면 404」라고 적은 뒤 같은 줄에서 「다른 사람의 기억 … (403)」이라고 함. 「주소」 줄도 「없거나 남의 것이면 404」. design 결정 2 · Risks 와 `server/index.js:1438` 은 403 | ❌ | 두 곳의 「없거나 남의 것이면 404」를 「없으면 404(카드는 「이미 거둬졌어요」) · 남의 것이면 403」으로 고침 |
| A1-2 | proposal ↔ 델타 ↔ design: 기억 · 카드 줄 · 거두기 · 「지금 실행」은 사람에게만 | proposal What Changes · design 결정 1~4 · 델타 「범위」의 「지금 실행」 MUST NOT | ✅ | — |
| A1-3 | 체크 칸을 끈 채 입력창으로 「그래」라고 해도 기억이 남음 | 델타 agent-browser 첫 요구 「입력창의 답은 카드의 체크 칸과 상관없이 켜짐으로 본다」 · design Non-Goals · Risks | ⚠️ | 위임 판단으로 까닭이 적혀 있음. 화면에서 체크 칸이 꺼진 카드라면 입력창 답 뒤 줄에 그 사실을 보이는 것을 검토 |
| A2-1 | 흐름: 저장할 곳 없음 · 이미 사라짐 · 두 번 누름 · 남의 것 · 누름만 받는 카드 | 델타 시나리오 「이미 사라진 기억의 「거두기」」 · 「보내기 승인 카드에는 기억이 없다」 · 「「지금 실행」에서 …」, design 「다른 길」 그림 1 · 2 | ✅ | — |
| A2-2 | 거의 같은 시나리오가 둘 | 델타 agent-browser 「입력창의 동의로 한 지우기 승인」 · 「입력창의 「그래」로 한 지우기 승인은 기억된다」 | ⚠️ | 하나로 합치거나, 뒤쪽은 카드 줄 문구만 보도록 좁힘 |
| A2-3 | 「새 줄에 밀려남」 → 「이미 거둬졌어요」 | 델타 「입력창으로 한 승인의 기억」. 코드는 한 행에 60줄(`ROW_MAX`)을 두고, 읽을 때만 사이트마다 최신 6줄(`KEEP`)을 씀(`browserAllows.js:18-19,54-57`). 6줄 밖으로 밀린 줄도 DB 에 남아 있어 거두면 「거뒀어요」가 나옴 | ⚠️ | 스펙 문구를 「행에서 밀려남(60줄)」으로 맞추거나, 쓰이지 않는 줄도 「이미 거둬졌어요」로 보임 |
| A3-1 | 권한: 서버가 그 사람 · 이 회사의 것만 지움, 남의 것은 403 · 카드 줄은 그대로 | `index.js:1437` auth · `browserAllows.js:93-110` userId · tenant 조건 · `browser.js:4084-4087` | ✅ | — |
| A3-2 | 개인정보: 카드 줄에 남는 사람 말은 40자까지, 기억 줄에는 남지 않음 | `browser.js:4063` · `browserAllows.js:31` | ✅ | — |
| A3-3 | 여러 대: 기억은 DB, 작업 안의 줄은 그 서버 메모리에만 남는 한계를 문서에 적음 | design 「여러 사용자 · 여러 대일 때」 · 델타 「저장과 읽기」 | ✅ | — |
| A3-4 | 다국어 · 휴대폰 · 새 설정 값 | `L()` 403 문구 · `ko-en.json:3199` 「채팅으로 승인」 · F-CAM-01 휴대폰. 새 환경 변수 없음 | ✅ | — |
| A3-5 | 모델 판정 둘이 이어져 사람 누름 없이 지우게 됨: 맥락 고르기(CH-01 로 넓어짐)가 대상을 고르고, 채팅에서 받은 기억이 승인함 | browser-handoff 델타 「맥락이 정한 고르기는 묻지 않고 이어 간다」(잃는 것이 가장 적은 보기) + agent-browser 「입력창으로 한 승인의 기억」. design Risks 는 하나씩만 다룸 | ⚠️ | design Risks 에 함께 일어나는 경우(대상도 승인도 모델이 읽음)를 적음. 거두기와 내 항목 지우기 한정이 완화책임을 밝힘 |
| A4-1 | MODIFIED 3 개가 원래 요구를 빠짐없이 옮겼는가 | 기존 agent-browser:321 · :765, browser-handoff:673 · :1063, turn-plan:10 과 대조함. 바뀐 문장 말고는 같고, 시나리오도 모두 남음 | ✅ | — |
| A4-2 | 다른 스펙과 부딪침 | scheduled-login-consent 「설정의 예약된 작업에서 동의를 보고 거둔다」 · 「동의받은 예약 실행의 지우기는 …」(예약 기억은 카드로만 넓어짐), guardrails:84 와 어긋나지 않음 | ✅ | — |
| A4-3 | turn-plan 시나리오가 새 표시 둘(`asks` · `asked_for`)을 반영하지 않음 | 델타 turn-plan 「동의 한마디 뒤의 계획에는 확인 단계가 없다」 · 「사람이 확인받겠다고 한 단계는 남는다」 | ⚠️ | THEN/WHEN 에 「묻기만 함 · 사람이 시키지 않음」 · 「묻기만 함 · 사람이 시킴 → 남음」을 적음 |
| A5-1 | 열린 다른 change 와 겹침 | `openspec/changes/*/proposal.md` 에는 이 change 만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기억 저장소 · 쓰기 · 목록을 다시 씀 | `browserAllows.remember` 에 `via` 를 더함, 기존 `pro_profile.browser_allows`(SQL 081) · `BrowserAllows.vue` 를 씀 | ✅ | — |
| B1-2 | 새 `revokeOne` · `forgetAllowLine` 과 기존 `revoke` · `forgetAllows` 가 겹치는가 | 범위가 다름(id 하나 / 사이트 전체). design 결정 2 「선택하지 않은 안」에 까닭이 있음. `forgetAllowLine`(`browser.js:4111`)은 `forgetAllows`(:4122)와 거름 조건만 다름 | ⚠️ | 한 함수에 선택 인자 `line` 을 두어 합치는 것을 검토(두 번째 구현까지는 아님) |
| B1-3 | 카드 줄은 기존 작업 카드 · `updateMessage` 를 씀 | `noteChatAllow`(`browser.js:4062`) · `TaskCard.vue:19,430` | ✅ | — |
| B2-1 | 카드 줄을 두 곳(DB 메시지 · 그 서버의 `task.allowNotes`)에서 다룸 | `noteChatAllow` 는 메모리 사본 전체를 다시 씀(:4066-4072). 다른 서버에서 거둔 `revoked` 표시를 덮을 수 있음(다시 누르면 「이미 거둬졌어요」라 피해는 작음) | ⚠️ | 쓰기 전에 DB 줄을 다시 읽어 합치거나, jsonb 에 한 줄만 덧붙임 |
| B2-2 | `left`(남은 줄 수)는 날 줄 수이고, 읽기 · 목록은 같은 질문을 한 번만 세고 최신 6줄만 씀 | `browserAllows.js:102` vs `newest()` :54-57 | ⚠️ | `left` 를 읽기와 같은 규칙(같은 질문은 한 번 · `KEEP`)으로 셈 |
| B2-3 | 예약 동의 계약을 깨지 않음 | `allowScopes`(`browser.js:4034-4037`): 채팅이면 사람에게만, 동의받은 실행에서는 `[]` | ✅ | — |
| B2-4 | 「지금 실행」의 채팅 승인을 예약에 넓힐지 | design 결정 4 · tasks 2.3. 닫힌 쪽으로 구현하고 오케스트레이터에 올림(위임 판단 · 물을 것 1) | ⚠️ | 사용자 답이 오면 design 결정 4 만 고침 |
| B3-1 | 뜻을 코드로 읽지 않음 | 승인 여부는 모델 판정(`answerWaiting` approve). CH-01 은 스킬 글(`skills/carry-on/prompts/choose.md:3-4`), PL-03 은 모델이 준 표시(`turnPlan.js:95,137`). 바뀐 코드의 정규식은 UUID 꼴(`browserAllows.js:95`) · 내부 답 문구뿐 | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram 셋 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 절이 있음 | ✅ | — |
| B3-3 | 권한을 서버가 확인 · 새 설정 값 없음 · 비밀값 없음 | `index.js:1437-1438` auth + 403/404 | ✅ | — |
| B4-1 | 요구 ↔ 설계 ↔ 코드 | 기억 `via` · `id`(`browserAllows.js:31`), 카드 줄(`noteChatAllow`), 거두기 하나 · `left` · `gone` · 403(`revokeAllowById`), 저장할 곳 없음이면 `thisTask` 가 요구와 하나씩 맞음. 어긋나는 곳은 A1-1 의 404 문구뿐 | ✅ | — |

## 고칠 것
1. (A1-1) `openspec/changes/chat-approval-memory/specs/agent-browser/spec.md` 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」의 「입력창으로 한 승인의 기억」 줄과 「주소」 줄에서 「없거나 남의 것이면 404」를 「없으면 404(카드는 「이미 거둬졌어요」) · 다른 사람의 것이면 403(그대로)」로 고친다. design 결정 2 와 `server/index.js:1438` 에 맞추는 것이다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-12 22:55 · 단계 all · 모델 opus · 129초 · docs=5a79b6e44f7adec2 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
