# 검증 — browser-late-menu-flicker (2026-12-20 16:33 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(agent-browser ADDED·MODIFIED, browser-handoff ADDED), design, tasks를 읽었습니다. 기존 스펙(agent-browser · daily-background · office-live-edit)과 구현(`browserSteps.js` · `browser.js` · `skyHold.js` · `.env.example`)도 대조했습니다. 고칠 것은 하나입니다. MODIFIED 요구는 「나란히 한 번 더 묻기」를 화면 판정까지 포함한 모든 앞단 판정에 SHALL로 겁니다. 그런데 design과 코드는 동작 판정·둘째 질문(`firmRead`)에만 이 방식을 씁니다. 그 밖에는 문서끼리 맞지 않는 곳과 빠진 시나리오만 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 나란히 묻기의 적용 범위 | 델타 agent-browser MODIFIED 「동작 판정은 앞단 모델이…」는 동작 판정 · 둘째 질문 · 화면 판정을 함께 다룹니다. 첫 줄 「앞단 모델의 답을… 3.5초… 나란히 한 번 더(SHALL)」가 이 셋 모두에 걸립니다. design §재사용은 「다른 질문 종류에는 쓰지 않으며」라고 하고, 화면 판정(`browser.js:2976`)은 hedge 없이 한 번만 묻습니다 | ❌ | 요구 문구를 「동작 판정 · 둘째 질문에서」로 좁힙니다. 화면 판정까지 넣으려면 코드를 고칩니다 |
| A1-2 | U-BS-07과 요구 본문 | U-BS-07 「둘 다 실패하면 실패로 돌려주어 카드로 넘어간다」 ↔ 본문 「두 번 모두 실패하면 빠른 모델에 한 번 더」 | ⚠️ | U-BS-07을 「hedgedRead가 실패를 돌려주고, 그 뒤 빠른 모델 → 카드」로 고쳐 씁니다 |
| A1-3 | proposal ↔ 델타 | proposal Capabilities(추가 · 수정 · 추가)와 델타 구성이 맞습니다. 「한 번 더 열어 보기」는 시스템 지시로 옮겨졌습니다 | ✅ | — |
| A2-1 | 주 흐름 · 실패 흐름 | AB-LM-01(300 · 800 · 1500ms) · AB-LM-02(끝내 안 뜨면 20초 안) · 느린 판단 · 529 시나리오가 있습니다 | ✅ | — |
| A2-2 | 자리 잡는 동안 취소 · 다시 시도, `settle` 행, 알약 문구 | browser-handoff ADDED 본문에는 있지만 시나리오가 없습니다. 이 셋은 agent-browser 쪽 동작인데 browser-handoff 요구에 들어 있습니다 | ⚠️ | 취소 시나리오를 하나 더하고, 해당 줄을 agent-browser 요구로 옮깁니다 |
| A3-1 | 휴대폰 화면 | F-BF-01~03은 1280×800만 잽니다. 미리보기 · 크게 보기는 휴대폰에서도 보입니다 | ⚠️ | 390 폭 측정 한 줄을 더하거나, 범위 밖이면 까닭을 적습니다 |
| A3-2 | 성능 · 비용 | design 「결과 · Risks」에 1.3초 추가(BQ-I-05 33 → 66초)와 hedge의 호출이 두 배가 될 수 있음을 적었고, `PRO_GATE_HEDGE_MS=0`으로 끌 수 있습니다 | ✅ | — |
| A3-3 | 운영 설정 · 문서 | `server/.env.example:70-72`에 `PRO_GATE_HEDGE_MS=3500`과 설명이 있습니다 | ✅ | — |
| A3-4 | 다국어 | 알약은 `L('화면이 자리 잡길 기다리는 중','Waiting for the page to settle')`입니다(`browser.js:2402`) | ✅ | — |
| A4-1 | MODIFIED 옮김 | `openspec/specs/agent-browser/spec.md:462-499`와 대조했습니다. 첫 줄 · `gate.ms` 설명만 바뀌었고 나머지 본문과 시나리오 4개는 그대로 옮겨졌습니다 | ✅ | — |
| A4-2 | daily-background 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」 | 그 요구가 하늘을 멈추는 경우로 정한 것은 「문서가 열려 있는 동안」뿐입니다. browser-handoff 델타가 「라이브 화면도 같은 규칙에 든다」고 하지만 daily-background 델타는 없습니다 | ⚠️ | daily-background MODIFIED 델타에 「라이브 화면이 보이는 동안」을 더합니다 |
| A4-3 | office-live-edit 흐림 층 규칙 | 「스크롤하는 문서를 감싸거나 그 위에 놓인 흐림 층이 없어야」(spec.md:392)와 같은 방향이고 충돌하지 않습니다 | ✅ | — |
| A5-1 | 열린 다른 change | `openspec/changes/*`(archive 제외)에는 이 change만 있습니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 하늘 멈춤 재사용 | `useSkyHold`(`src/sky/skyHold.js`)는 기존 `useSky().hold()`를 감쌀 뿐입니다. 이 장치는 이미 `CraftEditorFrame.vue:249` · `OfficeEditorFrame.vue:827`에서 쓰입니다 | ✅ | — |
| B1-2 | 판정 경로 재사용 | `hedgedRead`는 기존 `firmRead`(`browser.js:1408-1415`) 안에 끼워 넣었고, 판정 경로를 새로 만들지 않았습니다 | ✅ | — |
| B1-3 | 자리 잡기와 `wait_for_page` | `waitForPage`(`browser.js:3662`)는 분 단위로 글이 나타나거나 사라지기를 기다리는 모델 도구라 용도가 다릅니다. design에 「고르지 않은 안」으로 까닭이 적혀 있습니다 | ✅ | — |
| B2-1 | 상태 · 책임 겹침 | settle 통계는 task 객체에만 있습니다. 드라이버의 고정 0.5초 대기(`WAIT.settleMs`)는 그대로 두고 그 뒤에 `settleLook`을 둡니다. 순서는 design 순서도에 나와 있습니다 | ✅ | — |
| B3-1 | 낱말 · 정규식으로 뜻 읽기 | `settleLook` · `snapSig` · `addedBy`(`browserSteps.js:123-171`)는 태그 · 이름 · 글이 같은지와 개수만 비교하고 뜻은 읽지 않습니다. 사이트 경로는 `skills/gemini/SKILL.md`에 두었습니다 | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 「재사용 · 여러 사용자」 절이 있습니다 | ✅ | — |
| B3-3 | 여러 사용자 · 여러 대 | 서버 대기는 작업 루프 안에서 최대 3초입니다. hedge는 상태가 없는 호출 하나를 더 낼 뿐입니다. 하늘 멈춤은 사용자 브라우저 안의 일입니다 | ✅ | — |
| B3-4 | 공개 저장소 | 녹화 인용에 사람 이름 · 이메일 · 비밀값이 없습니다 | ✅ | — |
| B4-1 | design이 가리키는 요구 제목 | design 머리의 「느린 동작 판단은 나란히 한 번 더 묻고…(추가)」라는 요구는 델타에 없습니다. 실제로는 기존 요구 MODIFIED입니다 | ⚠️ | design 스펙 링크 줄을 MODIFIED 요구 제목으로 고칩니다 |
| B4-2 | 설계와 요구의 hedge 범위 | A1-1과 같은 불일치입니다(design · 코드는 동작 판정 · 둘째 질문만, 스펙은 화면 판정도) | ❌(A1-1과 같은 건) | A1-1 조치를 따릅니다 |
| B4-3 | 나머지 요구 ↔ 설계 | 자리 잡기 수치(0.1 · 0.2 · 1.3 · 3초), 흐림 층 제거, 하늘 멈춤, 시스템 지시, Gemini 스킬이 design Decisions 1~3과 tasks 2.1~2.5에 모두 대응합니다 | ✅ | — |

## 고칠 것
1. agent-browser MODIFIED 「동작 판정은 앞단 모델이 정해진 답의 형식으로 몇 초 안에 한다」의 첫 줄이 「나란히 한 번 더 묻기」를 화면 판정까지 포함한 모든 앞단 판정에 SHALL로 겁니다. 그런데 design(「다른 질문 종류에는 쓰지 않으며」)과 코드(`browser.js:2976` 화면 판정은 hedge 없음)는 동작 판정 · 둘째 질문에만 씁니다. 요구 문구의 적용 범위를 좁히거나, 화면 판정에도 hedge를 넣어 셋을 맞춰야 합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-20 16:33 · 단계 all · 모델 opus · 90초 · docs=dbc219de0a79cb75 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
