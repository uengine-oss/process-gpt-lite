# 검증 — person-habits-across-projects (2026-12-20 16:02 · 단계 A+B)

## 요약
proposal, 스펙 델타 셋(project-room · agent-browser · turn-plan), design · tasks · 앞선 verify를 읽었습니다. 관련 기존 스펙(project-room 「프로젝트 계획 …」, agent-browser 습관 · 사이트 요구)과 바뀐 코드(`personWays.js` · `modelErrors.js` · `projectNote.js` · `agent.js` · `routes/personWays.js`)를 대조했습니다.

가장 중요한 지적은 시트 저장 경로입니다. 시트 저장(`PUT /threads/:id/note`)이 시트가 보낸 도구의 `why` · `how_to_apply`를 서버 확인 없이 받습니다(`projectNote.js:213-215`). 스펙(「둘 중 하나만 들어간다」 · 「시트 저장에서도 칸은 서버가 이어받는다」)과 코드 주석(「never a sheet's」)이 둘 다 이를 막는다고 말하므로 ❌로 올렸습니다. 이 값은 다른 프로젝트의 모델 자료 블록에 「사람이 한 말 그대로」라는 이름으로 들어갑니다. 앞선 verify가 ⚠️로 둔 것을 이번에 올린 것입니다.

나머지는 문서 정합(proposal · design 머리말과 그림이 결정 9를 따라오지 않음)과 MODIFIED 누락(⚠️)입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 내 방식 · 켜고 끄기 · 모델 오류 요구는 proposal과 델타가 같은 말을 합니다. 「기억한다」는 「모아 읽고, 끈 것만 저장」으로 풀어 맞췄습니다 | proposal 「What Changes」 · design 결정 1 · project-room 델타 첫 요구 | ✅ | — |
| A1-2 | proposal에 세 번째 요구(why · how_to_apply · modified 칸과 시트 · 설정 화면 표시, A-1220-03)가 없습니다 | proposal.md 전체 · project-room 델타 「습관 · 방식 항목은 「왜 · 언제 쓰나 · 고친 때」를 담는다」 | ⚠️ | What Changes에 한 줄을 더합니다 |
| A1-3 | 시나리오 「NotebookLM이 원칙에 있는 그 프로젝트 자신에서는 자료 없음」이 앞 시나리오의 GIVEN(두 프로젝트에 NotebookLM)과 함께 읽히면 코드와 어긋납니다. 코드는 그 방만 빼므로 다른 프로젝트의 NotebookLM은 갑니다. 시험은 프로젝트 하나로만 확인합니다 | project-room 델타 「PW-U-03 채팅 방 · 그 방식이 나온 프로젝트 · 다른 사람」 · `personWays.js:90` · `personWays.test.js:140` | ⚠️ | GIVEN을 「그 방식이 그 프로젝트에만 있다」로 좁힙니다 |
| A1-4 | 「끝낸 작업만으로 생긴 방식의 why는 「N번 …」」이라고 정했습니다. 그런데 코드는 원칙에서 왔지만 인용이 없는 방식에도 uses>0이면 같은 사건 이름을 붙입니다 | 델타 「… 고친 때」 넷째 항목 · `personWays.js:127` | ⚠️ | 스펙을 「인용이 없고 끝낸 작업이 있으면」으로 넓히거나 코드를 좁힙니다 |
| A2-1 | 빈 상태(「아직 없어요」), 읽기 실패, 칸 없는 서버(501), 끄기 · 다시 켜기, 휴대폰 390 밤 테마, 두 번 실패, 허락 없음에 시나리오가 있습니다 | project-room 델타 「모든 프로젝트에 적용」 · turn-plan 델타 ME-I-01~04 | ✅ | — |
| A2-2 | 「한 번 더」가 첫 시도에서 끝낸 바깥 일(브라우저 작업 · 보내기)을 되풀이하지 않는다는 보장과 시나리오가 없습니다. 429(busy)도 기다리지 않고 곧바로 다시 보냅니다 | turn-plan 델타 넷째 항목 · `agent.js:3267` | ⚠️ | 「이어 가되 끝낸 일은 다시 하지 않는다」 시나리오를 두거나, 위임 판단으로 적습니다 |
| A2-3 | 시트가 칸에 다른 값을 보내는 경우의 시나리오가 없습니다(B2-1과 함께) | 델타 HW-U-02 「AND 시트가 그 칸 없이 …」만 있음 | ⚠️ | 「시트가 why를 바꿔 보내도 서버의 값이 남는다」를 더합니다 |
| A3-1 | 권한은 서버가 세션으로 정합니다(`auth` · `req.user.id`). 끈 표시는 회사 × 사람 칸에 compare-and-set으로 남깁니다. 남의 것은 읽지 않습니다 | `server/routes/personWays.js:13-18` · `personWays.js:44` · `:202` | ✅ | — |
| A3-2 | 끈 표시를 100개(`LIMITS.offs`)까지만 두고, 넘으면 오래된 것을 지웁니다. 지워진 방식은 사람 모르게 다시 켜집니다. 이 상한이 스펙에 없습니다(되돌린 습관 100줄은 기존 스펙에 적혀 있습니다) | `personWays.js:35` · `:209-211` · agent-browser 「프로젝트 밖에서 보여 준 …」 한도 | ⚠️ | 델타에 상한과 넘을 때의 동작을 적습니다 |
| A3-3 | 원천 모음은 서버마다 1분 메모리에 둡니다. Risks에 Redis로 옮길 길이 적혀 있습니다. 시나리오의 `10.0.3.17:4000`은 시험에만 나오는 지어낸 값으로 보입니다 | design 「여러 사용자 · 여러 대」 · Risks · Grep 결과(테스트 · 델타에만) | ⚠️ | 문서용 주소(`192.0.2.x`)로 바꾸기를 권합니다 |
| A4-1 | 새 칸 셋이 기존 요구의 항목 나열(도구 「이름 · 종류 · `ref` · 사용 방법」, 습관 「사이트 · 어떻게 · 누가 · 언제」)을 MODIFIED 없이 늘립니다 | project-room 「프로젝트 계획 — 이 프로젝트의 모든 대화가 먼저 읽는다」(spec.md:272-273) | ⚠️ | MODIFIED로 옮기거나 새 요구에 「위 나열에 더한다」고 적습니다 |
| A4-2 | `cls: 'habit'` 칸 나열과 설정 › 습관의 「언제」를 다른 스펙(project-room 델타)이 바꿉니다. 목록 날짜가 `modified`가 됩니다 | agent-browser 「프로젝트 밖에서 보여 준 브라우저 단계는 그 사람의 브라우저 습관으로 남는다」 저장 자리 · 설정 › 습관 항목 | ⚠️ | agent-browser 델타에 MODIFIED를 둡니다 |
| A4-3 | 사이트 넓히기가 「함께하는 사람의 턴은 주인의 계획에서 사이트를 가져오지 않는다」 · 「에이전트가 시작한 작업은 사람이 말한 사이트를 정해 둔다」와 부딪치지 않게 범위를 밝혔습니다(원칙에 적힌 방식만, 스킬 하나, 가둠) | agent-browser 델타 첫 요구 · design 결정 5 | ✅ | — |
| A4-4 | 작업 기록의 주소 가림을 경로 오류(`run-journal` 「첫 줄(주소는 사이트까지만)」)와 다르게 하는 까닭이 델타에 적혀 있습니다 | turn-plan 델타 셋째 항목 · run-journal spec.md:19 · :44 | ✅ | — |
| A5-1 | 열린 다른 change가 없습니다. 다른 작업 트리의 `model-retry-skill-learning`과 다시 하는 곳이 둘이 되는 점은 design에 적혀 있습니다 | `openspec/changes/*/proposal.md`(이것 하나) · design 머리말 · Risks | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 새 저장소를 만들지 않고 이미 있는 것을 다시 씁니다. 원칙 행(`normalize`), `browser_allows` 칸과 compare-and-set(`readEntries` · `changeEntries`), `browserSkills`, `maskToken`을 그대로 씁니다. 본판에 계승할 것이 없다고 적었습니다 | `personWays.js:27-30` · `modelErrors.js:19` · design 「다시 쓴 것」 | ✅ | — |
| B1-2 | 오류 종류 읽기(클래스 이름 · 상태)는 저장소에 같은 일을 하는 곳이 없습니다 | Grep `RateLimitError` · `InternalServerError` → `modelErrors.js`만 | ✅ | — |
| B1-3 | 작업 기록 행 `model_retry`를 브라우저 작업이 다른 뜻(「AI 모델이 늦어 다시 물음 · N초 뒤」)으로 이미 씁니다. 화면이 게이트웨이 500 재시도도 「늦어 다시 물음」으로 보입니다 | `agent.js:3268` · `browser.js:2608` · `RunJournal.vue:157` | ⚠️ | `agent_model_retry`로 나누거나, 표시 문구가 `kind`를 읽게 합니다 |
| B2-1 | 시트 저장이 보낸 도구의 `why` · `how_to_apply`가 이전 값과 다르면 서버가 그대로 받고 `modified`도 새로워집니다(`normalize`가 `fieldsOf`로 남기고 `carryTools`가 `w0`를 받음). 「사람의 말 인용 · 사건 이름만」이라는 계약과 「서버가 확인한다」는 원칙을 어깁니다. 이 값은 다른 프로젝트의 모델 자료 블록에 「그 사람이 한 말 그대로」로 들어갑니다 | `projectNote.js:169` · `:209-217` · `:942-943` · 델타 「… 고친 때」 첫째 · 둘째 항목 | ❌ | `editNote`에서 `carryTools` 전에 시트 몸체 도구의 세 칸을 지웁니다(습관의 `provenance`와 같게). 시험도 더합니다 |
| B2-2 | 계획 모델이 낸 `why` · `how_to_apply` · `modified`는 버리고, `said` · `when`만 사람의 줄에 있을 때 받습니다 | `projectNote.js:186` · `:196-205` · `:619` | ✅ | — |
| B3-1 | 어떤 말이 어떤 방식의 일인지는 모델이 자료 블록으로 판단합니다. 정규식 · 낱말 목록은 없습니다. 인용 확인은 「그 글이 줄에 그대로 있나」라는 구조 확인입니다 | `personWays.js:182-193` · design 결정 3 · 4 | ✅ | — |
| B3-2 | 오류 종류는 오류 글을 정규식으로 읽어 정합니다. 읽는 것은 HTTP 상태와 오류 클래스 이름 · OpenAI 코드뿐이고, 「CUDA out of memory」 같은 낱말은 보지 않습니다. 사용자 원칙에 「오류 문구」가 들어 있어 경계에 있지만, design이 「형식 해석」이라는 까닭을 적었습니다 | `modelErrors.js:26-41` · design 결정 7 | ⚠️ | 그대로 두되, 클래스 목록이 「형식 식별자」만이라는 경계를 시험 이름에 적어 둡니다 |
| B3-3 | design 형식이 결정 9를 따라오지 않았습니다. 머리말 「D-1219-31 ~ 38(결정 1~8)」과 스펙 목록에 D-1220-01 · 세 번째 ADDED가 없습니다. classDiagram에 `habitWhy.js`와 새 칸이 없습니다. 결정 4 · 8에 「고르지 않은 안」이 없고, 머리말에 PR(#318) · 작업 보드가 없습니다 | design.md 머리말 · 「그림」 · 결정 4 · 8 · `config.yaml` design 규칙 | ⚠️ | 머리말과 그림을 고치고 「고르지 않은 안」을 한 줄씩 더합니다 |
| B3-4 | 「배포 변화 없음」 · 새 환경 변수와 운영 SQL 없음 · 여러 대 절(DB 상태 · 1분 기억 한계 · 사용량 상한)이 있습니다. 시험의 사람 · 회사는 지어낸 것입니다 | design 「배포」 · 「여러 사용자 · 여러 대」 · 「개인정보 · 보안」 | ✅ | — |
| B3-5 | 스펙 델타에 내부 이름(`saidOwn` · `projectNote.tools` · `sql/081` · `by_habit`)이 들어 있어 config의 specs 규칙과 어긋납니다. 기존 스펙도 `pro_profile.browser_allows`를 쓰는 선례가 있습니다 | 델타 project-room · agent-browser · config.yaml `rules.specs` | ⚠️ | 관찰할 수 있는 말(「그 작업을 시킨 그 사람의 말」)로 바꿉니다 |
| B4-1 | 결정 1~9가 델타 요구 다섯에 대응하고, tasks 1~5와 시험 표가 요구를 하나씩 덮습니다 | design 결정 1~9 · tasks.md · design 「시험」 | ✅ | — |
| B4-2 | 결정 9 「서버가 이어받는다」를 코드가 시트 경로에서 다 지키지 않습니다(B2-1과 같은 뿌리) | design 결정 9 · `projectNote.js:213` | ⚠️ | B2-1을 고치면 함께 닫힙니다 |

## 고칠 것
1. B2-1 — 시트 저장(`editNote` → `carryTools`)이 시트가 보낸 도구의 `why` · `how_to_apply`를 받습니다. 저장 전에 몸체의 세 칸을 지워 서버의 값만 이어받게 하고, 「시트가 why를 바꿔 보내도 서버의 값이 남는다」 시나리오와 시험을 더합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-20 16:02 · 단계 all · 모델 opus · 149초 · docs=532398b6b0fc04bc · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
