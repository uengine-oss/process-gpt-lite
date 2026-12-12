# 검증 — chat-approval-memory (2026-12-12 22:57 · 단계 A+B)

## 요약
proposal · design · tasks와 델타 세 개(agent-browser · browser-handoff · turn-plan)를 기존 스펙(agent-browser:321 · :765, browser-handoff:673 · :1063, turn-plan:10)과 줄마다 맞춰 봤습니다. 바뀐 코드(`server/lib/browserAllows.js` · `server/lib/browser.js:3960-4129` · `server/index.js:1437` · `server/lib/turnPlan.js` · `src/components/TaskCard.vue`)도 확인했습니다. 지난 검증의 ❌(남의 기억에 대한 응답이 404와 403으로 갈림)는 이제 「없으면 404 · 남의 것이면 403」으로 맞춰져 있습니다. 꼭 고칠 것은 없습니다. 가장 중요한 주의는 남의 기억인지 보는 확인(403)이 회사를 가리지 않고 모든 프로필을 훑는다는 점입니다(B2-3).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 ↔ design이 같은 말을 함: 채팅 동의도 기억을 남김 · 카드 줄 · 거두기 하나 · 「지금 실행」에서는 그 사람에게만 | proposal What Changes · design 결정 1~4 · 델타 agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」의 「입력창으로 한 승인의 기억」 · 「범위」 | ✅ | — |
| A1-2 | 404 · 403 문구가 이제 서로 맞음 | 델타 「입력창으로 한 승인의 기억」 · 「주소」 줄, design 결정 2, `server/index.js:1438` | ✅ | — |
| A1-3 | 체크 칸을 끈 채 입력창으로 「그래」라고 해도 기억이 남음. 「체크를 끄고 승인하면 그 동작 하나만 덮는다」와 다른 결과 | 델타 agent-browser 첫 요구(「입력창의 답은 … 켜짐으로 본다」) · design Non-Goals · Risks | ⚠️ | 까닭이 적힌 위임 판단입니다. 카드 줄과 거두기로 되돌릴 수 있습니다 |
| A2-1 | 빠진 흐름 없음: 저장할 곳 없음 · 이미 사라짐 · 두 번 누름 · 남의 것 · 누름만 받는 카드 · 「지금 실행」 | 델타 시나리오 「이미 사라진 기억의 「거두기」」 · 「보내기 승인 카드에는 기억이 없다」 · 「「지금 실행」에서 입력창으로 한 승인은 …」, design 「다른 길」 1 · 2 | ✅ | — |
| A2-2 | 거의 같은 시나리오가 둘(지난 지적이 남아 있음) | 델타 agent-browser 「입력창의 동의로 한 지우기 승인」 · 「입력창의 「그래」로 한 지우기 승인은 기억된다」 | ⚠️ | 하나로 합치거나, 뒤쪽은 카드 줄 문구만 보도록 좁힘 |
| A2-3 | 「새 줄에 밀려남 → 이미 거둬졌어요」라는 문구가 코드와 다름. DB는 한 행에 60줄을 두고, 읽을 때만 사이트마다 6줄을 씀 | 델타 「입력창으로 한 승인의 기억」 · `browserAllows.js:18-19,54-57` | ⚠️ | 문구를 「행에서 밀려남(60줄)」으로 고침 |
| A3-1 | 권한: 서버가 그 사람 · 이 회사 · 그 id만 지움 · 화면 감추기에만 기대지 않음 | `index.js:1437` auth · `browserAllows.js:93-110` · `browser.js:4084-4087` | ✅ | — |
| A3-2 | 개인정보: 카드 줄에 남는 사람 말은 40자까지이고, 같은 방의 채팅에 이미 있는 말 | `browser.js:4063` | ✅ | — |
| A3-3 | 여러 대: 기억은 DB에 있음. 작업 안의 줄은 다른 앱 서버에서 그 작업이 끝날 때까지 남는 한계가 문서에 적혀 있음 | design 「여러 사용자 · 여러 대일 때」 · 델타 「저장과 읽기」 | ⚠️ | 문서에 적힌 한계(기존 사이트 거두기와 같음)라 받아들일 만함 |
| A3-4 | 다국어 · 운영 설정 | 403 문구 `L()` · `ko-en.json:3199` · `TaskCard.vue:38` 영어 문구. 새 환경 변수 없음 | ✅ | — |
| A4-1 | MODIFIED 다섯 요구가 원래 요구를 빠짐없이 옮김. 예전 MUST NOT(「입력창의 답으로는 기억을 남기지 않는다」)은 세 곳 모두 바뀌었고, 다른 스펙에 남은 곳 없음 | 기존 agent-browser:348 · :778 · :833, browser-handoff:678 · :704와 대조 · Grep 「카드에서 눌렀을 때만」 | ✅ | — |
| A4-2 | turn-plan 시나리오가 새 표시 둘(`asks` · `asked_for`)을 반영하지 않음 | 델타 turn-plan 「동의 한마디 뒤의 계획에는 확인 단계가 없다」(WHEN 「묻기만 하는 단계로 표시」) | ⚠️ | WHEN에 「묻기만 함 · 사람이 시키지 않음」을 적음 |
| A4-3 | 예약 동의 계약과 부딪치지 않음 | agent-browser 「범위」의 「동의받은 예약 실행」 · 「지금 실행」 MUST NOT 추가 | ✅ | — |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*/proposal.md` 에는 이 change만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 기억 저장소 · 목록 화면을 다시 씀(`via` · `id`만 더함) | `browserAllows.remember`(:27-41) · `pro_profile.browser_allows`(SQL 081) · `BrowserAllows.vue:30` | ✅ | — |
| B1-2 | `revokeOne` · `forgetAllowLine` 은 기존 `revoke` · `forgetAllows` 와 거름 조건만 다름 | `browser.js:4111` vs `:4122`, design 결정 2 「선택하지 않은 안」 | ⚠️ | `forgetAllows` 에 선택 인자 `line` 을 두어 합치는 것을 검토(두 번째 구현까지는 아님) |
| B2-1 | 카드 줄을 두 곳(DB 메시지 · 그 서버의 `task.allowNotes`)에서 다룸. 메모리 사본을 통째로 다시 써서 다른 서버에서 붙인 `revoked` 표시를 덮을 수 있음 | `browser.js:4066-4072` | ⚠️ | 쓰기 전에 DB를 다시 읽어 합치거나, jsonb에 한 줄만 덧붙임 |
| B2-2 | `left` 는 날 줄 수를 셈. 읽기 · 목록은 같은 질문을 한 번만 세고 최신 6줄만 씀 | `browserAllows.js:102` vs `newest()` :54-57 | ⚠️ | `left` 도 읽기와 같은 규칙(같은 질문 한 번 · `KEEP`)으로 셈 |
| B2-3 | 403 확인이 회사(tenant)를 가리지 않고 모든 `pro_profile` 을 jsonb 포함 검사로 훑음. 같은 사람의 다른 회사 기억에도 「다른 사람의 승인 기억」이라고 답할 수 있고, 행 수만큼 느려짐 | `browser.js:4086` (`where browser_allows @> …`, tenant 조건 없음) | ⚠️ | 조건에 `tenant` 를 넣고, 프로젝트 방 구성원으로 범위를 좁히거나 인덱스를 검토 |
| B2-4 | 「지금 실행」의 채팅 승인은 예약 동의를 넓히지 않음(닫힌 쪽) | `allowScopes`(`browser.js:4034-4037`) · design 결정 4 · 시험 CAM-U-06 | ⚠️ | 까닭이 적힌 위임 판단으로 오케스트레이터에 보고됨. 사용자가 답하면 design 결정 4만 고침 |
| B3-1 | 뜻을 코드로 읽지 않음: 승인 여부는 모델 판정, CH-01은 스킬 글, PL-03은 모델이 준 표시. 바뀐 코드의 정규식은 UUID 꼴과 내부 답 문구뿐 | `browserAllows.js:95` · `browser.js:3972` · `turnPlan.js:95,137` · `carryOn.js`(정규식 · includes 없음) | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram 셋 · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B3-3 | 상태는 DB에 있고, 거두기는 한 문장(`for update`)이라 동시에 눌러도 하나는 0 | `browserAllows.js:97-102` | ✅ | — |
| B4-1 | 요구 ↔ 설계 ↔ 코드가 하나씩 맞음: `via` · `id` · 카드 줄 · `thisTask` · `gone` · `left` · 403 · 404 | `noteChatAllow` · `revokeAllowById` · `TaskCard.vue:430-437` | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-12 22:57 · 단계 all · 모델 opus · 95초 · docs=dc50c617489e2865 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
