# 검증 — browser-stuck-handoff (2026-12-15 10:00 · 단계 A+B)

## 요약
proposal · 스펙 델타 4개(browser-handoff · agent-browser · local-agents · turn-plan) · design · tasks를 읽었습니다. 관련 기존 스펙 요구와 바뀐 코드(`browser.js` · `agent.js` · `agentBrowser.js` · `turnPlan.js` · `index.js` · 화면)도 함께 대조했습니다. 모순이나 원칙 위반은 없습니다. 가장 중요한 지적은 두 가지입니다. 첫째, 로그인 폼에서 「로그인 흐름이 먼저」가 기존 「걸음마다 한도 …」의 「되풀이 → `need: stuck`」 규칙을 사실상 바꾸는데, 그 요구는 MODIFIED에 없습니다. 둘째, 스펙과 design이 구조 판정 조건(`needs.login_needed`)과 「방금 끝난 작업」 범위에서 조금 다르게 적혀 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 델타 일관성 | proposal 「What Changes」 다섯 갈래가 browser-handoff(갈래 1·2·4), agent-browser·turn-plan(갈래 3·5), local-agents(갈래 4)에 하나씩 대응함 | ✅ | — |
| A1 | 「확실한 문제없음이면 판정을 따른다」 ↔ 「문제없음이라도 두 번 헛돌면 로그인 흐름」 | browser-handoff 「막힌 화면은 …」 로그인 폼(구조) · 「같은 화면에서 헛돌지 않는다」 둘째 문단 | ✅ | 진입 시점(처음 판정 vs 헛돈 뒤)이 달라 부딪치지 않음. 두 문단이 서로를 가리키고 있음 |
| A1 | 오래 걸림 문구가 「10분」으로 고정 | turn-plan 「같은 할 일이 오래 이어지면 …」 — 기준은 `PRO_TURN_STEP_NOTICE_MS`로 바꿀 수 있는데 문구는 「10분 넘게」로 적힘(코드 `turnView.js overText`는 실제 기준을 씀) | ⚠️ | 문구를 「<기준 시간> 넘게」로 적기 |
| A2 | 시나리오·관찰 결과 | 새 요구마다 시나리오가 있음: 오래 걸림 알림의 뜸·거둠·멈추기, 멈추기 중 소식, 작업 없는 방, 작업과 상관없는 말, PIN/검색 칸 제외(본문), 닫은 사이트를 다시 묻지 않음 | ✅ | — |
| A2 | 「계속하기」를 두 번 누르거나 기다림이 이미 끝난 뒤 누를 때 | browser-handoff 「브라우저 작업은 내 PC …」 「계속하기」 — 기다림이 끝나면 `pcShown`을 지운다고만 적혀 있고, 늦게 누른 경우의 결과(무시 등)를 다루는 시나리오가 없음 | ⚠️ | 「기다리지 않는 작업에 계속하기 → 아무 일 없음」 시나리오 한 줄 |
| A2 | 사람이 PC 창에서 아무것도 안 하고 「계속하기」 | design Risks에 적혀 있음(다시 「같은 화면에서 멈춤」) | ⚠️ | 스펙 시나리오로 옮기면 좋음 |
| A3 | 운영 설정 문서 | `PRO_TURN_STEP_NOTICE_MS`가 `server/.env.example:96` · `install/README.md:238` · `install/docker-compose.yml:383`에 기본값과 함께 있음 | ✅ | — |
| A3 | 서버 권한 확인 | `/api/browser/resume`은 `req.user.id`의 세션 작업만 다룸(`server/index.js:1468`). `/api/threads/:id/stop`은 `PM.projectFor`로 확인함. `taskWordsOf`는 그 사람·그 방만 봄 | ✅ | — |
| A3 | 고른 CLI로 가던 말을 서버 판정 모델이 읽게 됨(개인정보) | local-agents 「대화에서 고른 에이전트」 — 그 방에 브라우저 작업이 있을 때만 읽고, 작업 없는 방은 읽지 않음 | ⚠️ | 범위를 좁혀 두었음. 판정 요청에 넘기는 범위(말 본문만)를 한 줄 더 적기 |
| A3 | 여러 대 | 멈추기 요청이 턴을 쥐지 않은 서버로 가면 멈출 턴이 없음. `taskWordsOf`도 다른 서버의 진행 중 작업을 못 봄(design 「여러 사용자 · 여러 대일 때」에 「지금과 같은 한계」로 적힘) | ⚠️ | 이번 change로 나빠지지는 않음. 늘릴 때의 방법(턴 임대 · 주인 서버로 넘기기)을 적어 두기 |
| A3 | 다국어 | 「계속하기」 · 오래 걸림 문구 · 안내가 `src/i18n/ko-en.json`에 있음(849 · 6387 · 254) | ✅ | — |
| A3 | 새로고침 | `turnPlan.js:588` 스냅숏에 `longStep`이 들어가지만, turn-plan 「새로고침해도 진행 상황이 돌아온다」 목록에는 빠져 있음 | ⚠️ | 그 요구 목록에 「오래 걸림 알림」을 더하기 |
| A4 | MODIFIED 옮김 | 기존 browser-handoff 네 요구, agent-browser 「멈추기는 …」, local-agents 「내 PC 에서만 …」을 원문과 대조함 — 빠진 문장·시나리오 없이 옮기고 덧붙임 | ✅ | — |
| A4 | 「걸음마다 한도가 있고, 멈춘 것처럼 보이지 않는다」의 「되풀이 → `need: stuck`」 | 기존 browser-handoff 해당 요구 「되풀이」 항목은 예외가 없음. 델타 「같은 화면에서 헛돌지 않는다」가 「로그인 폼에서는 로그인 흐름이 먼저」라고 덮어씀 | ⚠️ | 그 요구도 MODIFIED로 올려 예외를 적기(아카이브 뒤 두 곳이 다르게 읽히지 않게) |
| A4 | local-agents 시나리오 「대화에서 「내 PC」를 골라 두었으면 그 CLI 가 답한다」 | THEN이 「서버의 라우터와 에이전트는 그 메시지를 읽지 않는다」로 무조건적임. 새 예외(브라우저 작업이 있는 방)와 겉으로 부딪침 | ⚠️ | GIVEN에 「그 방에 브라우저 작업이 없다」를 더하기 |
| A4 | 스펙 안의 시험 파일 경로 | 델타 시나리오에 `server/test/…` · `e2e/tests/…` 경로가 있음(config rules.specs는 금지. 다만 기존 스펙도 같은 관행, 예: `browserDriver.test.js`) | ⚠️ | 시험 ID만 남기는 쪽으로 정리를 검토 |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 로그인 폼 구조 판정 | `signInForm`이 기존 `loginFields`를 다시 씀(`server/lib/browser.js:3012-3034`). 로그인 흐름도 기존 `atWall`을 씀 | ✅ | — |
| B1 | 「다시해봐」 라우팅 | 기본 길의 판정 `BQ.readWaiting · readActive · readResume`을 `readTaskWords`로 함께 씀(`server/lib/agent.js:790-813`). 판정 결과를 `handleTurn({taskRead})`에 넘겨 다시 판정하지 않음 | ✅ | — |
| B1 | 「계속하기」 | 기존 `POST /api/browser/resume`과 데스크톱 v0.2.8의 `shown` · `hidden`을 씀(`browserRemote.js:192`). 새 데스크톱 판은 필요 없음 | ✅ | — |
| B1 | 오래 걸림 알림 | 브라우저 걸음 감시(`PRO_BROWSER_STALL_MS`)와 세는 대상이 달라 따로 둔 까닭이 design 결정 5에 있음 | ✅ | — |
| B2 | 상태가 두 곳 | `pcShown`은 메모리 `task.pcShown`과 카드 내용(DB)에 둘 다 있지만, 쓰는 쪽은 한 곳(`browser.js:590 · 4969 · 5016`)이고 기다림이 끝나면 함께 지움 | ✅ | — |
| B2 | 멈추기 계약 | 기존 turn-plan 「처리를 시작하기 전에도 멈출 수 있다」 · agent-browser 「멈추기는 …」과 같은 길(`/api/threads/:id/stop` → `stopTurns`)이고 결과만 빨라짐 | ✅ | — |
| B3 | 뜻을 낱말로 읽지 않음 | 로그인 폼은 입력 칸의 종류·순서(구조)로 판정함. 「다시해봐」는 판정 모델이 읽음. 바뀐 코드에서 사람 말에 정규식·낱말 목록을 쓴 곳은 찾지 못함(`/^https?:/`는 주소 형식 검사) | ✅ | — |
| B3 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions(결정마다 「고르지 않은 안」) · classDiagram · sequenceDiagram 4개(실패·다른 길 포함) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음 | ✅ | — |
| B3 | 상태를 메모리에 둠 | 턴 · 할 일 · 「사이트마다 한 번」이 서버 메모리에 있음. 한 서버가 쥐는 턴·작업(browser-lease)이라는 한계와 서버가 바뀔 때의 동작을 design에 적음 | ⚠️ | 확장 방법(턴 소유 임대 · 멈추기 요청 넘기기)을 한 줄 더하기 |
| B4 | 구조 판정 조건 | design 결정 1은 「작업이 로그인 벽을 찾는 작업(`needs.login_needed`)일 때만」 구조로 정함. 스펙 델타 「막힌 화면은 …」에는 이 조건이 없음 | ⚠️ | 스펙에 「로그인을 살피는 작업일 때」를 적거나, design에서 그 조건의 까닭을 적기 |
| B4 | 「방금 끝난 작업」 포함 | design 결정 6 · 코드 `BQ.recentEnded`는 방금 끝난 작업도 봄. 스펙(browser-handoff 추가 요구 · local-agents)은 「돌거나 기다리거나 멈춰 있으면」만 적음 | ⚠️ | 스펙에 「방금 끝난 작업」을 더하기 |
| B4 | 할 일 | tasks 6.4(구현 설명 · 데모 영상)가 끝나지 않음. 나머지는 요구·시험 ID와 이어져 있음 | ⚠️ | 검수 전에 마치거나 「남음」으로 적기 |

## 고칠 것
없음

## 사람에게 물을 것
없음 — 같은 할 일이 오래 가는 실행을 저절로 멈출지는 proposal 「확인할 것」 · design 「하지 않음」에 까닭과 함께 PO에게 넘긴 것으로 적혀 있어, 이 change의 판정에는 넣지 않았습니다.

판정: 통과

<!-- spec-check · 2026-12-15 10:00 · 단계 all · 모델 opus · 115초 · docs=70bf9c704c99fc3d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
