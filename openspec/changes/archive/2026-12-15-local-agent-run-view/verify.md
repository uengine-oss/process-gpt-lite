# 검증 — local-agent-run-view (2026-12-15 10:00 · 단계 A+B)

## 요약
proposal · 스펙 델타(local-agents: ADDED 1 · MODIFIED 5) · design · tasks를 읽었습니다. 기존 `local-agents` 스펙의 원래 요구와 맞대 보았고, 구현(`desktop/src/localTerm.js` · `desktop/src/main.js` · `desktop/src/runner/runner.js` · `server/routes/localAgents.js` · `server/lib/localAgents/chat.js` · `src/components/LocalTerminal.vue` · `src/pasteMarks.js`)도 확인했습니다. 모순이나 원칙 위반은 찾지 못했습니다. 가장 큰 주의점은 로그인 정보가 갱신될 때입니다. 지금 구현은 이름만 「로그인 바뀜」이 아니라 토큰 갱신(`pgl:session:set`)에도 모든 보기를 놓습니다. 그러면 그 카드는 다시 열 때까지 서버 경로(느린 길)로 남습니다. 이 동작은 Risks에 적혀 있지만 스펙에는 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하는가 | proposal 「What Changes」 4항목 ↔ 델타의 새 요구 1개와 MODIFIED 「두 보기」 · 「첫 메시지」 · 「전체 화면」 · 「턴이 끝나면」 | ✅ | — |
| A1-2 | 서버 승인과 「파드 장애 때도 계속 따라옴」이 함께 성립하는가 | 새 요구 「…서버를 거치지 않는다」(연결을 열 때마다 확인) ↔ design 「여러 사용자 · 여러 대일 때」 · 파드 장애 | ✅ | 확인은 연결을 열 때 한 번이라 둘이 부딪치지 않음 |
| A1-3 | 무효화 조건이 스펙보다 넓음 | 스펙은 「웹 로그인이 바뀌면」만 말함. 구현 `desktop/src/main.js:645-650`은 세션을 저장할 때마다(토큰 갱신 포함) `stopAll`. `LocalTerminal.vue` `dropLocal`은 `localOff=true`라 다시 붙지 않음. design Risks 「로그인 갱신」에 적혀 있음 | ⚠️ | 스펙에 「로그인 정보가 갱신되면 그 보기는 서버 경로로 돌아가고 다시 열 때 승인받는다」를 적음. 또는 같은 사람의 갱신 뒤에는 저절로 다시 붙게 함 |
| A2-1 | 실패 · 거절 · 끝남 · 러너 멈춤 · 창 재로드 · 다른 페이지 | 새 요구의 시나리오 「승인하지 않음」 · 「실행이 끝남」 · D-LAV-04 · LAV-LOCAL | ✅ | — |
| A2-2 | 같은 말이 두 번 들어감 · 권한 없음 · 끝난 뒤 입력란 | MODIFIED 「전체 화면」: 보내는 중 단추 막힘 · 403 · 「실행이 끝나면 입력란도 사라진다」 · F-LAV-05 | ✅ | — |
| A2-3 | 카드 입력의 채팅 메시지를 남기지 못했을 때 | `chat.js` `noteCardSteer`는 `addMessage`가 실패해도 경고 로그만 남기고 계속 감. 스펙에는 관찰 결과가 없음 | ⚠️ | 「CLI에는 들어갔지만 채팅에 남지 못한 경우」에 무엇을 보일지 한 줄 적음 |
| A3-1 | 권한 · 보안 | 서버 확인(`POST …/term/local` — 작업자 · 기기 · sid · 실행 중), bearer는 main에만 둠, 주 창의 서버 페이지만, 입력 64KB(`runner.js:763`) | ✅ | — |
| A3-2 | 다국어 · 휴대폰 · 접근성 | 새 문구가 `src/i18n/ko-en.json:3030-3031 · 10207`에 있음. F-LAV-04b(390 밤) | ✅ | — |
| A3-3 | 측정하지 않은 환경 | 윈도 · 안드로이드 · iOS의 한글 폭(design Non-Goals · Risks) | ⚠️ | 위임 판단으로 적혀 있음. 뒤따를 일로 남김 |
| A3-4 | 운영 설정 | 새 환경 변수 없음(`localTerm.js`에 `process.env` 없음). 400KB · 64KB · 5초는 상수 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | `openspec/specs/local-agents/spec.md` 232 · 307 · 329 · 350 · 377행과 대조함. 원래 문장과 시나리오가 모두 남아 있고 덧붙인 것만 있음 | ✅ | — |
| A4-2 | 표시를 떼는 규칙이 뜻을 바꿈 | 원래는 「사람이 쓴 글 가운데의 같은 표시는 그대로 둔다」, 델타는 「같은 id 한 쌍은 메시지 어디에 있든 뗀다」. design 결정 3에 까닭이 있음 | ⚠️ | 의도한 변경. 사람이 같은 id 쌍 모양을 직접 써도 떼어진다는 점을 시나리오 하나로 못 박으면 좋음 |
| A4-3 | 다른 요구와의 계약 | 「다른 기기에서도 실행을 실시간으로 본다」(Ctrl+C/D 두 번째 막기 — 로컬 경로에서도 `guardExitKey` 뒤 `typeIn`), 「턴이 끝나면…」(타자 → 러너 `stirred`, 같은 입구), 「실행 중에 작업자가 방향을 바꾼다」(steer 그대로) | ✅ | — |
| A4-4 | 다른 스펙 | `desktop-app` 「선택한 서버 출처만…」 · preload 규칙과 맞음(`fromServerPage` · `mainFrame`). 다른 스펙에 `/steer` · `term/local` · pasted_content 없음 | ✅ | — |
| A5-1 | 열린 다른 change | `openspec/changes/*/proposal.md`는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 키 입구를 다시 씀 | 로컬 입력과 서버의 `pty-input`이 같은 `Runner.typeInto`를 씀(`desktop/src/runner/runner.js:236 · 761`) | ✅ | — |
| B1-2 | 카드 입력을 다시 씀 | 기존 `POST …/steer`(`ST.steerAs`), `addMessage`, `WITH_SAID`(채팅 입력창의 조종과 같은 SQL 조각 — `chat.js:333 · 372`) | ✅ | — |
| B1-3 | 표시 떼기가 두 곳에 있음 | `src/pasteMarks.js`와 `desktop/src/runner/transcript.js` `unpaste`. 데스크톱과 웹은 묶음이 달라 두 벌이 필요하고, `server/test/pasteMarks.test.js`가 두 구현을 같은 입력으로 묶음. design Risks에 적혀 있음 | ⚠️ | 위임 판단으로 받아들임 |
| B1-4 | IPC 다리를 다시 씀 | 기존 preload와 `fromServerPage`를 씀. localhost 웹소켓을 새로 만들지 않음(design 결정 1 「고르지 않은 안」) | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다루는가 | 크기 · 대화 · 상태는 서버에만 두고, 로컬은 바이트와 키만 다룸. 로컬 경로일 때 서버 `output`을 무시함(`LocalTerminal.vue:234`) | ✅ | — |
| B2-2 | 서버로 보내는 흐름 | 앞쪽 조각을 곧바로 보내는 것(결정 2)은 다른 사람에게 가는 같은 흐름을 빠르게만 함. 계약 변화 없음 | ✅ | — |
| B3-1 | design 형식 | classDiagram · sequenceDiagram(실패 · null 경로 포함) · 배포 flowchart · 「여러 사용자 · 여러 대일 때」 · 결정마다 「고르지 않은 안」이 있음 | ✅ | — |
| B3-2 | ADR 머리말 | 「결정 기록 D-MMDD-NN」 대신 record.md를 가리킴 | ⚠️ | 결정 기록 ID를 달아 줌 |
| B3-3 | 여러 대 · 임대 원칙 | 승인은 프로세스 메모리의 `R.find`로 함. 다른 파드면 서버 중계로 물러남(design). 「지금 한 대 운영 · 늘리면 주인 파드(임대)로 넘긴다」는 문장이 없음 | ⚠️ | 「여러 대」 절에 config 원칙에 맞춰 현재 한 대라는 사실과 늘릴 때 바뀌는 점(D-1129-07 임대)을 적음 |
| B3-4 | 사람 말의 뜻을 코드로 읽는가 | `unpaste` 정규식은 CLI 표시의 구조(4자리 16진 id, 태그 모양)만 봄. 사람 말의 뜻은 읽지 않음. 새로 들어간 낱말 규칙 없음 | ✅ | — |
| B3-5 | 권한은 서버가 확인하는가 | `localTermGrant`(`server/routes/localAgents.js:39-44`)가 작업자 · running · device · sid를 확인함. steer는 403. 화면에서 감추는 것만으로 끝내지 않음 | ✅ | — |
| B3-6 | 공개 저장소에 올라가는 것 | 원본 녹화와 사진은 비공개라고 적혀 있음(proposal). 그런데 `request/*.jpg` 4장이 change 폴더에 있음 | ⚠️ | 공개 PR에 들어가는지 확인. 들어가면 개인 · 고객 정보가 보이는지 확인하거나 빼야 함 |
| B3-7 | 같은 요청이 두 번 오는 경우(여러 기기) | 카드 steer에는 서버 쪽 한 번만 받기(clientId)가 없음. design 결정 5 「고르지 않은 안」에 까닭이 있음 | ⚠️ | 위임 판단으로 받아들임. 재시도하는 클라이언트가 생기면 `sendOnce`를 다시 씀 |
| B4-1 | 요구와 설계가 맞는가 | 새 요구의 범위 · 승인 · 페이지에 묶임 · gone · 끝나면 서버로 감 · 앞쪽 조각을 곧바로 보냄 ↔ 결정 1 · 2, 시퀀스도. 전체 화면 입력 ↔ 결정 5. 한글 폭 ↔ 결정 4 | ✅ | — |
| B4-2 | 남은 tasks | 5.3(영상) · 5.4(데스크톱 새 판)가 열려 있음. 스펙은 「이 변경을 담은 데스크톱 판부터」로 범위를 정함 | ⚠️ | 새 요구가 사람에게 닿으려면 5.4가 필요하다는 점을 PR에 분명히 적음 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-15 10:00 · 단계 all · 모델 opus · 137초 · docs=9ad59b2884935802 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
