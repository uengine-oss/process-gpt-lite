# 검증 — browser-late-menu-flicker (2026-12-20 16:30 · 단계 A+B)

## 요약
proposal · 두 스펙 델타(agent-browser · browser-handoff) · design · tasks를 읽었습니다. 관련 기존 스펙(agent-browser · browser-handoff · daily-background · office-live-edit)과 바뀐 코드(`browserSteps.js` · `browser.js` · `skyHold.js` · `BrowserDock.vue` · `HandoffView.vue` · Gemini 스킬)도 함께 확인했습니다. 메뉴가 자리 잡을 때까지 다시 읽는 규칙과 깜빡임을 없애는 방법은 원칙에 맞습니다. 고칠 것은 셋입니다. 판단을 한 번 더 묻는 기능이 기존 「동작 판정」 요구와 부딪치는데 ADDED로만 들어왔습니다. 새 환경 변수 `PRO_GATE_HEDGE_MS`가 `.env.example`에 없습니다. design.md에 스키마가 정한 그림과 절이 빠졌습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타의 일관성: 자리 잡은 뒤 다시 보기, 낱말 · 사이트 규칙 없음, 시험 지연 300~1500ms가 서로 맞음 | proposal 「What Changes」 · agent-browser 「눌러서 연 목록은 자리 잡은 뒤에 읽고…」 · AB-LM-01 | ✅ | — |
| A1-2 | proposal은 판단 시간 초과의 처방을 「effort · 한도 · 다시 묻기」로 열어 두었는데, 델타는 「나란히 한 번 더」 하나로 정했음. 상충하지는 않음 | proposal 「판단 시간 초과」 · 「느린 동작 판단은 나란히 한 번 더 묻고…」 | ⚠️ | proposal에 고른 처방(나란히 묻기)을 한 줄 적기 |
| A1-3 | proposal에 스키마가 요구하는 Capabilities · Impact 절이 없고, 제목(`#`)이 두 번 나옴 | `proposal.md` · `schemas/spec-driven-lite/schema.yaml` proposal | ⚠️ | Modified Capabilities(agent-browser · browser-handoff)와 영향 범위(서버 브라우저 루프 · 작업 화면)를 적기 |
| A2-1 | 자리 잡기 규칙에 관찰 가능한 결과와 시나리오가 있음(늦게 뜸 · 끝내 안 뜸 · 가만함 · 주소 바뀜 · 상한) | AB-LM-01 · AB-LM-02 · U-BS-01~06 | ✅ | — |
| A2-2 | 판단 나란히 묻기의 흐름(느림 · 바로 실패 · 빠름 · 둘 다 실패 · 0으로 끔)이 시나리오로 덮여 있음 | U-BS-07 | ✅ | — |
| A2-3 | 하늘 멈춤을 푸는 흐름(화면이 사라지면 다시 움직임)은 본문에만 있고 시나리오가 없음. 낮 테마나 휴대폰에서 짙은 막이 어떻게 보이는지도 시나리오가 없음(밤 테마 1280×800만 있음) | browser-handoff 「작업 화면(미리보기 · 크게 보기)은 깜빡이지 않는다」 F-BF-01~03 | ⚠️ | 카드가 끝나거나 독을 닫은 뒤 하늘 프레임이 다시 늘어나는지 보는 시나리오를 더하기. 낮 테마 한 장면도 더하기 |
| A2-4 | 자리 잡는 동안 취소하거나 「다시 시도」를 누르는 경우의 시나리오가 없음. 코드에는 signal이 전달됨 | `server/lib/browser.js` settleLook 호출부 · browser-handoff 「걸음마다 한도가 있고…」 | ⚠️ | 「자리 잡는 중 취소 → 바로 멈춤」 시나리오 한 줄 |
| A3-1 | 판단을 나란히 묻는 기능은 느린 날(프록시 과부하)이나 바로 실패(429 같은 한도 거절)일 때 모델 호출을 두 배로 늘림. 회사별 · 전체 상한이나 프록시 부하에 대한 언급이 없음 | 「느린 동작 판단은 나란히 한 번 더…」 · design 「Risks」(토큰만 언급) | ⚠️ | 한도 거절이면 다시 묻지 않거나 상한을 둘지 정하고, 스펙이나 design에 「위임 판단」으로 적기 |
| A3-2 | 새 환경 변수 `PRO_GATE_HEDGE_MS`(기본 3500)가 `server/.env.example`에 없음. 코드에서만 쓰임 | Grep: `server/lib/browser.js`에만 있음 · 사용자 원칙 「새 설정 값은 기본값과 함께 설명서에」 | ❌ | `server/.env.example`의 `PRO_GATE_JUDGE_MS` 옆에 기본값과 설명을 더하기 |
| A3-3 | 여러 사용자 · 여러 대: 자리 잡기는 작업 하나의 루프 안에서 최대 3초이고 공유 상태가 없음. 무거운 자원도 새로 쓰지 않음 | design 「재사용 · 여러 사용자」 | ✅ | — |
| A4-1 | 기존 요구와 모순. 기존 요구는 「앞단 모델 최대 8초 → 빠른 모델 한 번 → 세 번째로 묻지 않음」(최악 8+15+8초)인데, 이번 change는 앞단 모델을 두 번 묻고(3.5초 뒤 두 번째, 각 8초 → 최대 11.5초) ADDED로만 넣어 기존 문장이 그대로 남음 | `openspec/specs/agent-browser/spec.md` 「동작 판정은 앞단 모델이 정해진 답의 형식으로 몇 초 안에 한다」 465행 | ❌ | 그 요구를 MODIFIED로 전부 옮기고 횟수와 시간을 고치기. 작업 기록 `gate.ms` 같은 기록 필드도 함께 정하기 |
| A4-2 | 하늘을 멈추는 조건이 두 스펙에 나뉨. daily-background는 「문서가 열려 있는 동안」만 나열하고, 라이브 화면 조건은 browser-handoff에만 있음 | `daily-background` 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」 · browser-handoff 새 요구 | ⚠️ | daily-background를 MODIFIED해 「브라우저 라이브 화면이 보이는 동안」을 더하거나 서로 참조하게 하기 |
| A4-3 | 흐림 층(`backdrop-filter`)을 없애는 원칙이 기존 문서 패널 요구와 같은 방향이라 충돌이 없음 | `office-live-edit` 「채팅 옆 문서 패널은 스크롤하는 동안 계속 보인다」 | ✅ | — |
| A4-4 | 기존 걸음 한도는 「읽기 6초」인데, 자리 잡기로 읽기 걸음이 최대 3초 더 길어짐. 이 관계가 적혀 있지 않음 | browser-handoff 「걸음마다 한도가 있고, 멈춘 것처럼 보이지 않는다」 · 새 알약 「화면이 자리 잡길 기다리는 중」 | ⚠️ | 한도 목록에 「동작 뒤 자리 잡기 최대 3초(읽기 한도와 별도)」와 알약 문구를 더하기 |
| A5 | 열린 다른 change 없음 | `openspec/changes/*`(archive 제외) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 하늘 멈춤은 기존 `sky.hold()`를 다시 씀. `useSkyHold`는 Vue 수명 주기에 맞춘 얇은 감싸개 | `src/sky/skyHold.js` · `src/components/OfficeEditorFrame.vue:827` · `CraftEditorFrame.vue:249` | ✅ | — |
| B1-2 | 자리 잡기는 기존 `look` · `pause`를 쓰고, 판단 나란히 묻기는 기존 `firmRead` 안에 끼움. 같은 일을 하는 두 번째 구현이 아님. 드라이버의 `settleAfter`(0.5초)는 그대로 두고 서버 루프 한 곳에서 처리 | `server/lib/browserSteps.js` settleAfter · settleLook · `server/lib/browser.js` firmRead | ✅ | — |
| B1-3 | 사이트 경험은 기존 Gemini 스킬에 더함 | `skills/gemini/SKILL.md` 「새 조사 시키기」 | ✅ | — |
| B2-1 | 판단 나란히 묻기가 기존 「세 번째로 묻지 않는다」 계약을 깸(A4-1과 같은 건) | `server/lib/browser.js:1415` · agent-browser 465행 | ❌ | A4-1과 함께 고치기 |
| B2-2 | 상태를 두 곳에서 다루지 않음. 통계는 task 객체에만 있음 | `server/lib/browser.js:2406-2409` | ✅ | — |
| B3-1 | 낱말 규칙 없음. 자리 잡기는 요소의 태그 · 이름 · 글이 바뀌었는지와 개수만 비교하고 뜻은 읽지 않음. 시스템 지시에 사이트 이름 없음(「더보기」는 주석에만 나옴) | `browserSteps.js` snapSig · addedBy · `browser.js:2902` SETTLES | ✅ | — |
| B3-2 | design 형식 위반: classDiagram · sequenceDiagram이 없고 flowchart 하나뿐. 「배포 변화 없음」, Goals / Non-Goals, 결과 절, 머리말의 결정 기록 · PR이 없음. 여러 사용자 절에도 프록시 부하(나란히 묻기) 언급이 없음 | `design.md` · `openspec/config.yaml` design rules · `schema.yaml` design | ❌ | classDiagram(settleLook · snapSig · hedgedRead · firmRead · useSkyHold · sky store)과 sequenceDiagram(누름 → look → 자리 잡기 alt 상한 / 열림 · 판단 alt 느림 / 실패 / 둘 다 실패 → 빠른 모델 → 카드)을 그리기. 「배포 변화 없음」, Goals / Non-Goals, 결과(U-BS · AB-LM · F-BF)를 더하기 |
| B3-3 | 공개 저장소 안전: 실제 고객 이름이나 비밀값은 없음. 방 이름 「유플러스 온톨로지」가 proposal 요청 인용에 나옴 | `proposal.md` 5행 | ⚠️ | 회사 이름이 드러나는 방 이름은 일반적인 표현으로 바꾸기 |
| B4-1 | 설계와 요구가 일치함: 0.1 · 0.2 · 1.3 · 3초, click · type, 3.5초 · 0이면 끔, `.peek` · `.handoff` 흐림 제거와 .8 · .9 막이 코드와 스펙에서 같음 | `browserSteps.js` SETTLE · `browser.js:1380` · `BrowserDock.vue:118` · `HandoffView.vue:31` | ✅ | — |
| B4-2 | 스펙은 「작업 기록」에 남는 것을 말하지 않는데, 설계와 코드는 `settle` 기록 행과 통계를 남김 | `browser.js:2409` jot 'settle' | ⚠️ | 관찰 가능한 기록이면 스펙에 한 줄 적기 |

## 고칠 것
1. `PRO_GATE_HEDGE_MS`(기본 3500, 0이면 끔)를 `server/.env.example`에 설명과 함께 더하기. (A3-2)
2. agent-browser 「동작 판정은 앞단 모델이 정해진 답의 형식으로 몇 초 안에 한다」를 MODIFIED로 전부 옮겨, 앞단 모델을 나란히 두 번 묻는 것과 바뀐 최악 시간을 반영하기. 지금은 기존 「세 번째로 묻지 않는다 · 최대 8초」와 새 요구가 서로 모순됨. (A4-1 · B2-1)
3. design.md를 스키마 형식에 맞추기: classDiagram, sequenceDiagram(실패 · 다른 길은 alt로), 「배포 변화 없음」, Goals / Non-Goals, 결과 절, 머리말(결정 기록 · PR)을 더하기. 여러 사용자 절에 나란히 묻기가 프록시에 주는 부하를 적기. (B3-2)

## 사람에게 물을 것
없음

판정: 고칠 것 3 · 물을 것 0

<!-- spec-check · 2026-12-20 16:30 · 단계 all · 모델 opus · 107초 · docs=8ff8ba011a72761a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
