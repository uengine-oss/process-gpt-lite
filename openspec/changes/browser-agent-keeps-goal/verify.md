# 검증 — browser-agent-keeps-goal (2026-12-27 18:27 · 단계 A+B)

## 요약
꼭 고쳐야 할 모순이나 빠진 것은 찾지 못했다. 로그인, 구매, 끝내기 전 확인, 파일 고르기의 요구는 서로 맞고, 읽은 코드와도 맞는다.
주의할 것은 회사가 「묻기」로 정한 지우기의 시나리오 조건, 둘째 확인의 시간 어림, 되돌리는 스위치의 범위, 옛 값이 남은 문서다.
파일을 읽기만 했고 시험은 돌리지 않았다. 화면 사진은 12장 가운데 4장만 열어 봤다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 새 요구끼리, 그리고 다른 스펙과 맞는가 | `specs/agent-browser/spec.md` 「시킨 일의 로그인은 정해 둔 로그인 자리에서 묻지 않고 지나간다」 · 「사라는 말인지는 모델이 읽는다」, `specs/browser-handoff/spec.md` 「막힌 화면은 모델이 알아보고 바로 사람에게 넘긴다」, 원본 `scheduled-login-consent` | ✅ | 없음 |
| A1 | 회사가 직접 「묻기」로 정한 지우기 | `specs/agent-browser/spec.md:313`은 첫 판정이 「사람이 말한 동작」이면 둘째 확인 뒤 카드 없이 진행. `specs/guardrails/spec.md:77` DIA-U-16은 「노트 지워 줘」라고 말한 일에 늘 카드. 306줄에도 313줄의 예외가 없음 | ⚠️ | DIA-U-16의 GIVEN에 「첫 판정이 지우기로 읽었다」를 넣고, 306줄에서 313줄의 예외를 가리킨다 |
| A2 | 앱 권한 허용 시나리오의 조건 | `specs/agent-browser/spec.md:43~45` 「정해 둔 로그인 자리의 앱 권한 허용」은 늘 카드. 본문 7줄은 회사의 보내기 항목을 따름 | ⚠️ | GIVEN에 「보내기 항목이 기본값」을 더한다 |
| A2 | 뺄 파일의 이름만 적힌 말(「초안.xlsx 말고 최신 것」) | `specs/browser-handoff/spec.md` 「이 대화의 파일을 사이트에 올린다」에 시나리오 없음. `server/lib/browser.js:2055~2059`는 적힌 이름의 파일을 들고 시작 | ⚠️ | 이 경우의 시나리오와 시험을 더한다 |
| A3 | 숫자와 측정이 맞는가 | `design.md` 「시간과 비용」은 둘째 확인을 2~3초로 어림. `record.md` 실측은 판정 하나의 가운데 값 3.2 → 7.2초, 비용 +44%, 시간 +29% | ⚠️ | 어림을 실측으로 바꾸거나 record의 표를 가리킨다 |
| A4 | MODIFIED 델타가 원본을 빠짐없이 옮겼는가 | 델타 3개와 원본 `openspec/specs/`의 `agent-browser` · `browser-handoff` · `guardrails`. 읽은 범위에서 빠진 시나리오 없음. 「앞단 모델이 따로 없다」와 DIA-U-18은 `PRO_JUDGE_LLM=0`의 경우로 일부러 바뀜 | ✅ | 없음 |
| A5 | 진행 중인 다른 change와 겹치는가 | `openspec/changes/`. 같은 요구를 고치는 열린 change를 찾지 못함 | ✅ | 없음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 있는 것을 다시 쓰는가 | `server/lib/judge.js`의 `sideBySide` 하나를 함께 씀. `server/lib/browserFiles.js`의 `writtenFiles`는 `namedFiles`와 같은 기준으로 비교. `goalMet`과 나눈 까닭은 `design.md` 결정 9 | ✅ | 없음 |
| B2 | 상태와 여러 대 | `design.md` 「여러 사용자 · 여러 대일 때」. 새 상태는 작업 메모리에만 있고, 「배포 변화 없음」이 적힘 | ✅ | 없음 |
| B3 | ADR의 꼴 | `openspec/schemas/spec-driven-lite/schema.yaml`은 결정마다 `### N.` 절을 두게 함. `design.md`는 결정 10개를 표 하나에 두고 까닭을 Decisions 첫 줄에 적음 | ⚠️ | 까닭이 적혀 있어 그대로 두어도 된다 |
| B4 | 끝내기 전 확인이 거절과 막힌 일을 아는가 | `server/lib/browser.js:2868~2872` `finishCheck`는 성공한 동작, 메모, 지금 화면, 끝맺는 말만 넘김. 거절이 메모에 남는지는 확인 못 함 | ⚠️ | 거절하거나 실패한 동작도 판정에 넘긴다 |
| B4 | 되돌리는 스위치 | `design.md` 「되돌리는 스위치」의 `PRO_GATE_HEDGE_MS`. `server/lib/judge.js:173` `firmJudge`는 3500으로 고정되어 이 값을 읽지 않음 | ⚠️ | `firmJudge`도 읽게 하거나, 동작 판정에만 든다고 적는다 |
| B4 | 둘째 확인이 보는 칸 | `server/lib/browser.js:4088` `fieldsOf`는 input · textarea · select만 봄. contenteditable인 받는 사람 칸이 화면 글로 걸러지는지는 확인 못 함 | ⚠️ | contenteditable 칸도 넣고 시험을 더한다 |
| B4 | 둘째 확인이 오지 않으면 첫 판정대로 진행 | `design.md` Risks, `record.md` 결정 4, `specs/agent-browser/spec.md:313`에 까닭이 적힘 | ⚠️ | 작업 기록의 `intent_unread`가 얼마나 나오는지 지켜본다 |
| B4 | 문서에 남은 옛 값 | `docs/agent-browser/design.md:84`는 의도 판정 8초(코드와 델타는 15초). `e2e/README.md:6229`는 「✗(병합 전에 잰다)」(`record.md`와 `tasks.md` 6.3은 이미 잼) | ⚠️ | 두 줄을 지금 값으로 고친다 |
| B4 | 돌지 않았거나 실패한 화면 시험 | `record.md`: F-AB-10(휴대폰)과 F-PCB-01은 고치기 전 코드에서도 실패. F-AB-11 · 12와 pc-browser의 나머지는 돌지 않음 | ⚠️ | 병합 전에 돌리거나 따로 고칠 일로 남긴다 |
| B5 | 결정, 그림, 코드가 서로 맞는가 | 그림 셋에 모두 설명이 있음. `design.md:52` 「판정이 오지 않으면 승인 카드」에는 둘째 확인과 끝내기 전 확인의 예외가 빠짐(265 · 296줄에는 있음) | ⚠️ | 52줄에 두 예외를 짧게 적는다 |

## C. 컨스티튜션
| 원칙 | 판정 | 근거(파일 · 요구) | 어긋난 까닭이 적힌 곳 |
|---|---|---|---|
| P1 | 지킴 | 「사라는 말인지는 모델이 읽는다」, `server/test/browserKeepsGoal.test.js` KG-U-01~10, `record.md`의 실제 모델 측정(판정 17개 가운데 14 → 17) | — |
| P2 | 지킴 | `server/lib/browser.js` `effectGate` · `purchaseGate`가 서버에서 막음 | — |
| P3 | 지킴 | `design.md` 「여러 사용자 · 여러 대일 때」 | — |
| P4 | 해당 없음 | 새로 생긴 무거운 일 없음 | — |
| P5 | 해당 없음 | 여러 자료를 함께 바꾸는 동작 없음 | — |
| P6 | 지킴 | `design.md` 「먼저 찾아본 것」(browser-use를 쓰지 않은 까닭 포함) | — |
| P7 | 지킴 | 모델 고르기와 나란히 묻기가 `server/lib/judge.js` 한 곳에 있음. 새 표 없음 | — |
| P8 | 어긋남 | `server/test/pcBrowser.integration.test.js` PB-I-01~07 제목에 내 PC 길의 회사 「차단」과 승인 기억의 경우가 없음 | 없음 |
| P9 | 해당 없음 | SQL 변화 없음(`CHANGELOG.md:103`) | — |
| P10 | 지킴 | 델타 3개, KG-U 시험, `e2e/README.md` 218절, `server/.env.example:76~77`, `install/.env.example:95~96`, `CHANGELOG.md:101~103`. 옛 값은 B4에 적음 | — |
| P11 | 지킴 | 읽은 글과 열어 본 사진 4장(`kg-journal-1280` · `kg-pay-asks-390` · `kg-two-quotes-1280` · `kg-sheet-no-card-1280`)은 지어낸 이름만 씀. 나머지 8장은 확인 못 함 | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-27 18:27 · 단계 all · 모델 opus · 168초 · docs=4e6d2b539aa5f0e8 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
