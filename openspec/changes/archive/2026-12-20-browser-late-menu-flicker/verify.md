# 검증 — browser-late-menu-flicker (2026-12-20 16:35 · 단계 A+B)

## 요약
proposal · 델타 두 개(agent-browser ADDED+MODIFIED, browser-handoff ADDED) · design · tasks를 읽었습니다. 관련 기존 스펙(agent-browser · daily-background · office-live-edit · browser-handoff)과 바뀐 코드(`browserSteps.js settleLook` · `browser.js hedgedRead/firmRead` · `skyHold.js` · `.env.example`)도 대조했습니다. 원칙을 어기거나 서로 모순되는 곳은 없습니다. 가장 중요한 지적은 두 가지입니다. 하나는 하늘 멈춤을 daily-background 규칙에 넣는다고 하면서 daily-background 스펙은 고치지 않은 점입니다. 다른 하나는 자리 잡기의 알약 · 취소 · `settle` 행이 시나리오와 설계에 빠진 점입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 과 델타의 범위 | proposal「What Changes」 · Capabilities ↔ 두 델타. 고른 처방(나란히 한 번 더)이 Impact 에 적혀 있음 | ✅ | — |
| A1 | design 머리말이 델타와 다르게 적음 | design.md 4행은 「느린 동작 판단은 나란히 한 번 더 묻고…」를 **(추가)** 로 적음. 델타는 「동작 판정은 앞단 모델이 정해진 답의 형식으로 몇 초 안에 한다」를 **MODIFIED** 로 바꿈 | ⚠️ | design 머리말을 MODIFIED 요구 제목으로 고침 |
| A1 | U-BS-07 과 본문 흐름이 다르게 읽힘 | agent-browser 델타 U-BS-07 「둘 다 실패하면 … 카드로 넘어간다」 ↔ 같은 요구 본문은 「두 번 모두 실패하면 빠른 모델 한 번, 그래도 없으면 카드」(코드 `firmRead` 도 그 순서) | ⚠️ | U-BS-07 을 「hedgedRead 는 실패를 돌려주고, 그 뒤 빠른 모델 → 카드」로 적음 |
| A2 | 늦게 뜨는 메뉴 · 끝내 안 뜸 · 안 가만한 화면 · 주소 바뀜 | 「눌러서 연 목록은 자리 잡은 뒤에 읽고…」 AB-LM-01 · 02, U-BS-01~06 | ✅ | — |
| A2 | 자리 잡는 동안 취소 · 알약 문구 · `settle` 행에 시나리오가 없음 | browser-handoff 델타 8행에 요구는 있음(코드 `browser.js:2402-2409` · `signal` 전달). 그러나 F-BF 시나리오는 이를 보지 않음 | ⚠️ | 「자리 잡는 중 취소 → 바로 멈춤 · 알약 문구 · settle 행」 시나리오를 하나 추가 |
| A2 | 나란히 묻기의 실패 · 끔 · 빠름 갈래 | MODIFIED 요구의 새 시나리오 「앞단 모델이 느리면 나란히 한 번 더 묻는다」 · U-BS-07 | ✅ | — |
| A3 | 한도 거절(429) 때 곧바로 다시 물음 | 델타 「바로 실패(오류 · 형식 불일치)하면 … 바로 한 번 더」. design 「재사용 · 여러 사용자」는 앞단 호출이 최대 두 배라는 것만 적음. 코드 `hedgedRead` 는 기다림 없이 곧바로 다시 물음. `read` 안의 400 스키마 재시도와 겹치면 앞단 호출이 더 늘 수 있음 | ⚠️ | 429 · 529 일 때는 곧바로 다시 묻지 않거나 짧게 기다림. 아니면 그렇게 두는 까닭을 「위임 판단」으로 적음 |
| A3 | 새 설정 값 설명서 | `server/.env.example:70-72` 에 `PRO_GATE_HEDGE_MS=3500` 과 설명이 있음. 같은 갈래 값(`PRO_GATE_JUDGE_MS`)도 .env.example 에만 있음 | ✅ | — |
| A3 | 여러 사용자 · 여러 대 | 자리 잡기는 작업 루프 안에서 최대 3초. 상태는 task 통계뿐. 나란히 묻기는 상태 없음(design 「재사용 · 여러 사용자」) | ✅ | — |
| A3 | 휴대폰 · 접근성 | 흐림을 빼고 막을 .8 · .9 로 짙게 함. 글 대비는 나빠지지 않음. 크게 보기의 휴대폰 시나리오는 없음 | ⚠️ | F-BF 에 휴대폰 390 한 화면을 추가하면 좋음 |
| A4 | MODIFIED 가 원래 요구를 빠짐없이 옮겼는가 | `openspec/specs/agent-browser/spec.md:462-499`. 본문 · 배경 · 시나리오 4개가 모두 있고 두 군데만 바뀜(8초 → 「한 번에 최대 8초」+나란히 묻기, `gate.ms` 의 뜻) | ✅ | — |
| A4 | 하늘 멈춤이 daily-background 스펙에 반영되지 않음 | daily-background 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」(295-301행)는 멈추는 경우로 「문서가 열려 있는 동안」만 적음. browser-handoff 델타는 라이브 화면도 「같은 규칙에 든다」고 함 | ⚠️ | daily-background 에 MODIFIED 델타를 둬서 「라이브 화면이 보이는 동안」을 추가 |
| A4 | 흐림 층을 없애는 방식 | office-live-edit 「채팅 옆 문서 패널은 스크롤하는 동안 계속 보인다」(`backdrop-filter` 0)와 같은 방향이고 부딪치지 않음 | ✅ | — |
| A4 | 「걸음마다 한도」와의 관계 | browser-handoff 델타가 「자리 잡기는 걸음의 읽기 한도와 별도」라고 명시함 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*` 에 이 change 뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 하늘 멈춤 재사용 | `src/sky/skyHold.js` 는 기존 `stores/sky.js hold()` 를 감싼 것. 문서 편집기(`CraftEditorFrame.vue:249` · `OfficeEditorFrame.vue:827`)와 같은 장치 | ✅ | — |
| B1 | 자리 잡기와 기존 대기 | `browserSteps.js settleAfter`(드라이버 쪽 0.5초와 문서 기다림)는 그대로 둠. `settleLook` 은 그 뒤의 읽기를 다시 하는 층이라 같은 일을 두 번 구현한 것이 아님. 기존 `look` · `pause` · `isStop` 을 재사용 | ✅ | — |
| B1 | 판단 경로 재사용 | `hedgedRead` 는 기존 `firmRead` 의 앞단 한 번만 감쌈(`browser.js:1415`). 판정 · 확률 규칙은 그대로 | ✅ | — |
| B2 | 기존 계약 | 「판정 없이 진행해서는 안 된다(MUST NOT)」를 유지함. `firmRead` 호출처는 동작 판정 · 둘째 질문 둘뿐(`browser.js:4005` · `4045`)이라 화면 판정 · 의도 판정에는 쓰지 않는다는 델타와 맞음 | ✅ | — |
| B3 | 뜻을 코드로 정하지 않음 | `settleLook` · `snapSig` · `addedBy` 는 태그 · 이름 · 글 · 주소의 모양과 수만 비교함. 「Deep Research」 같은 낱말 규칙은 `skills/gemini/SKILL.md` · 시스템 지시(`browser.js:2301`)에만 있고, 고르는 판단은 모델이 함 | ✅ | — |
| B3 | design 형식 | ADR 머리말(결정 번호 대신 「위임 판단」과 까닭) · Context · Goals · Decisions(결정마다 「고르지 않은 안」) · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 절 · Risks · 결과가 있음 | ✅ | — |
| B3 | 비밀값 · 고객 정보 | 문서와 시험에 실제 사람 · 이메일 · 비밀값이 없음(Gemini 는 사이트 이름일 뿐) | ✅ | — |
| B4 | 설계에 빠진 요구 | browser-handoff 델타의 알약 「화면이 자리 잡길 기다리는 중」 · 취소 시 멈춤 · `settle` 기록 행이 design 결정 · 그림에 없음 | ⚠️ | 결정 1 이나 sequenceDiagram 에 phase · `jot('settle')` · 취소(signal) 갈래를 추가 |
| B4 | 요구가 놓인 자리 | 자리 잡기의 동작 규칙(알약 · 취소 · 기록)이 browser-handoff 「깜빡이지 않는다」 요구 안에 섞여 있음 | ⚠️ | agent-browser 「눌러서 연 목록은…」 요구로 옮김 |
| B4 | 나머지 일치 | 결정 1~3 이 세 요구에 하나씩 대응하고, 요구에 없는 일은 하지 않음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 16:35 · 단계 all · 모델 opus · 86초 · docs=d8caf8b65e3a856d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
