# 검증 — person-habits-across-projects (2026-12-20 16:05 · 단계 A+B)

## 요약
proposal · 스펙 델타 셋(project-room · agent-browser · turn-plan) · design · tasks를 읽었습니다. 관련 기존 스펙(agent-browser 「…사람이 말한 사이트를 정해 둔다」 · 브라우저 습관 두 요구, project-room 「프로젝트의 모든 일이 계획을 받는다」 · 「함께하는 사람의 말은 주인의 말이 아니다」, run-journal 경로 오류)과 새 코드(`personWays.js` · `modelErrors.js` · `habitWhy.js` · `routes/personWays.js` · `agent.js delegate`)도 대조했습니다.

모순이나 원칙 위반은 찾지 못했습니다. 주의할 점은 셋입니다.
- 브라우저 습관의 날짜 뜻이 바뀌었는데 기존 요구는 그대로입니다(`modified`, 기존 요구는 「언제」).
- 「한 번 더」를 하지 않는 조건이 코드에만 하나 더 있습니다(`workDir`).
- 방식의 원천을 모은 목록을 서버 메모리에 1분 동안 둡니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal의 「사람 단위로도 기억」과 스펙의 「따로 적지 않고 모아 읽음 · 끈 표시만 저장」 | proposal What Changes · project-room 「다른 프로젝트에서 익힌 내 방식은…」 · design 결정 1 | ✅ | proposal 괄호에 「구현: 모아 읽고 끈 것만 저장」이라고 적혀 있어 서로 맞습니다 |
| A1-2 | 「프로젝트가 이긴다」와 「말하지 않아도 그 방식으로」가 부딪치는가 | project-room 자료의 꼴(읽는 법) · 시나리오 W01 · W02 · agent-browser 「이 프로젝트 원칙에 같은 스킬이 있으면 원칙의 것」 | ✅ | 순서(원칙 뒤)와 읽는 법으로 우선이 한 가지로 정해집니다. 되돌린 습관은 다시 들여오지 않습니다(MUST NOT) |
| A1-3 | 끝낸 작업만으로 생긴 방식이 사이트까지 넓히는가 | agent-browser 첫 요구의 MUST NOT · 시나리오 PW-U-05 · `personWays.js waySkills({sites})` | ✅ | 자료 블록에서는 고르기만 돕고 사이트는 넓히지 않습니다. 스펙 · 설계 · 코드가 같은 말을 합니다 |
| A2-1 | 빈 상태 · 읽기 실패 · 쓰기 실패 · 칸 없는 서버(501) · 다시 켜기 | project-room 「「모든 프로젝트에 적용」…」 본문 · 시나리오 「아직 없음」 · F-PHP-02 | ✅ | — |
| A2-2 | 같은 스위치를 두 번 누름 · 두 서버에서 동시에 누름 | `setAll`(이미 그 상태면 그대로) · `changeEntries` compare-and-set | ✅ | — |
| A2-3 | 함께하는 프로젝트(남이 주인)에서 그 사람의 방식으로 사이트를 넓히는 일 | agent-browser 첫 요구 4번째 줄 | ⚠️ | 본문에만 있고 시나리오가 없습니다. PW-U-05 쪽에 「함께하는 방에서도 `sites_from: ways`」 시나리오를 하나 더하면 좋습니다 |
| A2-4 | 한 번 더 · 두 번 실패 · 허락 없음 · 첫 시도의 파일 · 멈춘 턴 | turn-plan ADDED · ME-I-01…04 | ✅ | 「다시 보내는 중에 사람이 멈춤」 시나리오는 없지만, 본문 조건(멈춘 턴은 보내지 않음)이 그 경우를 덮습니다 |
| A3-1 | 끈 표시의 상한(100)을 넘으면 가장 오래된 끈 표시가 조용히 지워져 다시 켜짐 | `personWays.js LIMITS.offs` · `setAll` · 스펙에는 상한이 없음 | ⚠️ | 스펙에 상한과 넘을 때의 동작을 적습니다. 또는 지금 목록에 없는 방식의 끈 표시부터 지우도록 합니다 |
| A3-2 | 한 번 더 하면 기다리는 시간이 두 배까지 늘 수 있음 | turn-plan ADDED · design Risks 「시간 두 배」 | ⚠️ | Risks에는 있지만 스펙에 턴 전체의 시간 상한이 없습니다. 한 줄 더하기를 권합니다 |
| A3-3 | 권한 · 개인정보: 그 사람의 것만, 세션으로 사람을 정함, 자료 블록에 프로젝트 이름이 없음, 오류 주소 · 키를 가림 | project-room MUST · `routes/personWays.js` · `waysNote` 행 · `modelErrors.masked` | ✅ | — |
| A3-4 | 다국어 · 휴대폰 · 접근성 | 영어 머리 · 읽는 법 · F-PHP-03(390 · 밤 테마) · `aria-checked` | ✅ | — |
| A4-1 | 브라우저 습관 목록의 날짜가 「언제」에서 `modified`로 바뀜 | ADDED 「습관 · 방식 항목은 「왜 · 언제 쓰나 · 고친 때」…」 ↔ agent-browser 「사람이 한 번 보여 준 브라우저 단계는…」(시트: 사이트 · 어떻게 · 언제, 고친 줄은 원래 출처를 이어받음) · 「프로젝트 밖에서 보여 준…」(설정 › 습관: 어떻게 · 언제) | ⚠️ | 기존 두 요구의 「언제」를 MODIFIED로 「고친 때(없으면 배운 때)」로 고치거나, ADDED에 기존 요구를 대신한다고 밝힙니다. 지금 화면은 `h.modified || h.at`입니다(`BrowserHabits.vue:33`) |
| A4-2 | 함께하는 사람의 턴이 주인의 계획에서 사이트를 가져오지 않는다는 기존 계약 | agent-browser 「에이전트가 시작한 작업은 사람이 말한 사이트를 정해 둔다」(계획은 그 사람의 프로젝트 방 것만 MUST) | ✅ | 델타가 「그 사람 자신의 출처」라서 겹치지 않는다고 따로 밝혔습니다 |
| A4-3 | 습관을 계획의 글에 넣지 않는다는 기존 계약(MUST NOT) | agent-browser 「사람이 한 번 보여 준 브라우저 단계는…」 사용 줄 · `waysNote` 행(방식만 있고 습관은 없음) | ✅ | 다른 프로젝트의 습관은 `ownHabits`(의도 판정 · 작업 모델)로만 갑니다 |
| A4-4 | 원칙 도구의 출처가 주인의 말뿐인가 | project-room 「함께하는 사람의 말은 주인의 말이 아니다」 · `pro_threads where user_id=$1` | ✅ | — |
| A4-5 | 경로 오류의 첫 줄(주소를 사이트까지 남김)과 모델 오류의 첫 줄(주소를 통째로 가림)이 다름 | run-journal 「경로가 뜻밖의 오류로…」 · turn-plan ADDED 3번째 줄 | ✅ | 다른 까닭을 델타가 적었습니다 |
| A4-6 | 「프로젝트의 모든 일이 계획을 받는다」의 링크 · 파일 지름길 | project-room 해당 요구 · ADDED 마지막 줄 | ✅ | 내 방식으로는 지름길을 건너뛰지 않는다고 따로 밝혔습니다 |
| A5-1 | 열린 다른 change | `openspec/changes/*`(archive 제외)에는 이 change 하나뿐 | ✅ | — |
| A5-2 | 다른 가지의 `lite/model-retry-skill-learning`과 다시 하는 곳이 겹침 | design 머리말 · Risks · 위임 판단 2 | ⚠️ | 합칠 때 한 곳으로 모으겠다고 Risks에 적었습니다. 그 change를 병합할 때 turn-plan 요구 둘을 함께 손봐야 합니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 끈 표시 저장 | `pro_profile.browser_allows`(sql/081) · `browserHabitsOwn.readEntries · changeEntries` | ✅ | 새 표 · SQL 없이 기존 칸에 갈래(`way_off`)만 더했습니다 |
| B1-2 | 방식의 원천 | `projectNote.normalize` · `browserSkills` · `pro_messages kind task` | ✅ | 두 번째 저장소를 만들지 않았습니다 |
| B1-3 | 사이트 판단 · 가둠 · 습관 읽기 | `agentBrowser.standingSitesOf · siteDecision` · `browser.habitsHere · confinedBy` | ✅ | 기존 `plan` 자리를 다시 씁니다 |
| B1-4 | 오류 종류 나누기가 `judge.js failKind`와 둘이 됨 | `server/lib/judge.js:143` · `modelErrors.agentErrorOf` | ⚠️ | 원천이 다릅니다(Lite 자신의 LLM 호출 / deepagents 스트림). 같은 일의 두 번째 구현은 아니지만, 두 모듈이 서로 다른 갈래임을 주석으로 밝히면 좋습니다 |
| B1-5 | 가리기 | `runJournal.maskToken` 재사용 · `firstLine`과 다른 까닭이 적혀 있음 | ✅ | — |
| B2-1 | 「한 번 더」를 하지 않는 조건에 스펙 · 설계에 없는 `workDir`가 있음 | `agent.js:3267` `!workDir` ↔ turn-plan ADDED(스킬 턴 · 프로세스 정의 턴만 뺀다고 적음) | ⚠️ | 스펙 · 설계에 「공유 폴더의 실행 방 턴도 다시 보내지 않음」과 까닭을 더합니다 |
| B2-2 | 같은 상태를 두 곳에서 다루는가 | 원칙(프로젝트) · 끈 표시(사람) — 결정 1 · 2 · 6 | ✅ | 옮겨 적지 않고 읽을 때 합칩니다. 되돌린 습관(`habitsOff` · `habit_off`)도 존중합니다 |
| B3-1 | 오류의 「뜻」을 정규식으로 읽는가 | `modelErrors.js` CLASS · `statusOf` | ⚠️ | HTTP 상태 · 오류 클래스 이름 · OpenAI 오류 코드만 읽습니다. 형식 해석이고 결정 7에 까닭이 있습니다. 다만 자유 글 전체를 정규식으로 훑으므로, deepagents가 구조화된 필드(type · status)를 주면 그것을 먼저 쓰기를 권합니다 |
| B3-2 | 사람 말의 뜻을 코드로 읽는가 | `personWays.js`(낱말 목록 없음, 고르기는 모델) · `habitWhy.verified`(인용이 사람의 줄에 그대로 있는지 바이트로 비교) | ✅ | — |
| B3-3 | 여러 대: 원천 목록을 서버 메모리에 1분 둠 | `personWays.js` cache(Map, 5000) · design 「여러 사용자 · 여러 대」 · Risks | ⚠️ | 끈 표시는 DB에서 턴마다 읽습니다. 메모리에 두는 것은 DB에서 나온 값의 캐시이고, 늦어도 1분이며 Redis로 옮길 길이 적혀 있습니다(위임 판단) |
| B3-4 | design 형식 | classDiagram · sequenceDiagram 2개 · 「배포 변화 없음」 · 여러 사용자 · 여러 대 절 · 결정마다 고르지 않은 안 | ✅ | — |
| B3-5 | 스펙에 내부 이름을 쓰지 않는다는 규칙 | turn-plan · project-room 델타의 `saidOwn` · `projectNote.tools` 같은 내부 필드 이름 | ⚠️ | 「작업을 시킨 사람의 말」처럼 관찰할 수 있는 말로 바꿉니다 |
| B3-6 | 새 환경 변수 · 서버 확인 권한 · 공개 저장소의 이름 | 환경 변수 없음 · `PUT`은 세션으로 사람을 정함 · 지어낸 이름(가나정밀 · example.com) | ✅ | — |
| B4-1 | 사이트를 넓히는 일이 PO 확인 목록에 없음 | design 결정 5(spec-check 「물을 것」을 구현자가 좁은 쪽으로 닫음) · 「위임 판단」에는 1 · 2만 있음 | ⚠️ | 그 사람의 계정으로 일하는 범위가 넓어지는 결정이라, 「위임 판단」 3으로 올려 PO가 검수 때 보게 합니다 |
| B4-2 | 요구와 설계 · 코드의 일치(세 곳에 블록 · 끄기 · 습관 · 왜 · 언제 · 고친 때 · 한 번 더) | tasks 1.x · 2.x · 5.x · `personWays` · `habitWhy` · `delegate` | ✅ | 위 B2-1 말고는 빠진 것도 넘치는 것도 없습니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 16:05 · 단계 all · 모델 opus · 191초 · docs=c020f600793ac9e2 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
