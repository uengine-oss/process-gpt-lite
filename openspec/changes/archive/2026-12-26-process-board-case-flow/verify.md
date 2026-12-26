# 검증 — process-board-case-flow (2026-12-26 17:32 · 단계 A+B)

## 요약
proposal · design · tasks · 델타 5개를 같은 이름의 기존 스펙과 process-map-formal · map-case-view 의 관련 요구에 견주고, 제출 · 단계 화면 · 고르는 칸 · 문서 초안 · 권한 · 관문 · 스냅샷의 서버 코드를 읽었다. 시험은 돌리지 않았고, 화면 코드는 거의 읽지 않았다.
모순이나 원칙 위반으로 볼 ❌ 는 찾지 못했다. 쓰는 중의 문서 저장 거절은 스펙 · 코드 · 시험에 모두 있다.
가장 중요한 주의는 셋이다. 워드 초안을 앱 서버의 요청 안에서 쓰고 회사별 상한이 없다(B3-3). 실제 Process GPT 엔진으로 끝까지 돌린 시험이 없다(B4-2). 스냅샷 건의 거부 기록은 실패해도 제출이 성공한다(B4-3).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 두 엔진의 차이(「사안에 따라 꼭」 · 다음 단계의 「단계 시작」 · 이름 다시 짓기)가 예외로 적혀 있어 요구끼리 부딪치지 않는다 | process-board 델타 「갈림길의 단계는…」 · 「지도 건의 업무 화면…」, instance-naming 델타 「지도에서 바로 도는 건도…」 | ✅ | — |
| A1-2 | 고르는 칸의 예외가 화면 검사 · 제출 확인 · 새 요구 세 곳에서 같다 | step-ui-a2ui 델타 「화면은 Lite 단계 카탈로그와…」 · 「서버는 낸 것을…」 · 「다른 테이블의 행을…」 | ✅ | — |
| A1-3 | proposal 은 `lib/sor` 의 「함수 넷」을 부른다고 하지만, 계약 I6 과 서버 코드에는 `refsFor` · `assertPicked` 둘만 있다 | `proposal.md` Impact · `integrated-design.md` I6 · `server/lib/stepUi/refs.js:27`, `:60` | ⚠️ | 수를 맞추고, 함수 이야기는 design 으로 옮긴다 |
| A2-1 | ADDED 요구마다 시나리오가 있다. 거부 · 동시 제출 · 읽기 실패 · 권한 없음 · 서버 멈춤 · 빈 목록 · 시작 실패를 다룬다 | process-board · step-ui-a2ui 델타 | ✅ | — |
| A2-2 | 쓰는 중에 온 문서 저장 · 올리기의 409 `drafting` 은 요구 본문에 있지만, 시나리오 CF-D-04 는 또 쓰기와 내기만 말한다. 시험은 저장도 본다 | process-board 델타 「파일을 내는 단계는…」 · `server/test/board-case-flow-screen.integration.test.js:340-344` | ⚠️ | CF-D-04 에 저장 · 올리기 한 줄을 더한다 |
| A3-1 | 서버의 권한 확인, 볼 수 있는 행의 재확인, 휴대폰 · 키보드 · 언어가 요구에 있다. 단계 화면 스위치 `PRO_STEP_UI` 는 설명서에 있다 | process-board 델타 「행동마다 누가…」 · `server/.env.example:463` | ✅ | — |
| A3-2 | 초안 쓰기에 사람별 · 회사별 상한이 없고, config 가 요구하는 「상한에 걸렸을 때」 시나리오도 없다. 설계에 한계로 적혀 있다 | `openspec/config.yaml` rules.specs · `design.md` D11 「한계」 | ⚠️ | 작업자로 옮길 때 상한 · 줄 서기 시나리오를 넣는다 |
| A3-3 | proposal 에 PO 화면 사진의 Drive 링크 다섯이 있다. 공개 범위와 사진 속 실제 이름은 확인 못 함 | `proposal.md` 첨부 | ⚠️ | 회사 안에서만 열리는지 확인한다 |
| A4-1 | MODIFIED 요구를 원문과 견줬고, 까닭 없이 빠진 규칙이나 시나리오는 찾지 못했다 | 델타 5개 ↔ `openspec/specs/{process-board,step-ui-a2ui,instance-naming,map-case-view,edge-condition-run}/spec.md` | ✅ | — |
| A4-2 | 체크포인트를 모두 체크해야 내는 규칙과 안내 글이 기존 요구와 같아졌다 | process-map-formal 의 체크포인트 제출 요구(`spec.md:426`) ↔ process-board 델타 「업무 화면의 단추 줄…」 | ✅ | — |
| A4-3 | 기존 Purpose 는 「지도에서 바로」 건만 말하고, 화면을 못 만들면 글 칸 하나를 쓴다고 한다. 새 요구(세 종류의 건 · 기본 화면)와 다르다 | `openspec/specs/step-ui-a2ui/spec.md:4-6` | ⚠️ | 아카이브할 때 Purpose 를 고친다 |
| A5-1 | 이 작업 트리에 열린 다른 change 는 없다. 다른 가지의 `process-system-of-record` 와 겹치는지는 확인 못 함 | `openspec/changes/*/proposal.md` 검색 1건 · `integrated-design.md` 5절 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 있는 시작 · 제출 · 워드 작성기 · `events` · 이름 짓기를 다시 쓴다. 저장소 안에서 같은 일을 하는 두 번째 구현은 찾지 못했다 | `design.md` 「재사용한 것」 · `server/lib/engine.js:36`, `:91` · `server/lib/boards/deliverable.js:58` · `server/lib/boards/activity.js:89` | ✅ | — |
| B1-2 | 활동 요약 · 권한 도움말 · 문서 검토를 Process GPT 본판에서 먼저 찾아본 결과가 문서에 없다. 본판과 겹치는지 확인 못 함 | `design.md` · `proposal.md` · `record.md` 에서 「본판」 검색 0건 | ⚠️ | 본판에서 찾은 것과 쓰지 않은 까닭을 한 줄씩 적는다 |
| B2-1 | 사람의 제출이 함수 하나를 지나고 맡은 사람 확인이 그 안에 있다. 정의로 도는 건은 할 일마다의 DB 잠금으로 한 번만 엔진에 간다 | `server/lib/engine.js:91-196` | ✅ | — |
| B2-2 | 문서 저장은 쓰기 전에 상태를 보지만, 갱신문은 `lease_until` 만 확인한다. 그 사이 `draft_status` 가 `FB_REQUESTED` · `STARTED` 로 바뀌면 갱신문은 막지 않는다 | `server/lib/boards/work.js:359-367`, `:384` | ⚠️ | 갱신 조건에 `draft_status` 도 넣는다 |
| B2-3 | `lib/sor` 와 `/data/tables/…` 의 서버 쪽이 이 작업 트리에 없어 실제 맞물림은 확인 못 함. 모듈이 없으면 고르는 칸이 생기지 않는다 | `server/lib/stepUi/refs.js:10-17` · `src/components/data/RefPick.vue:7` · `src/components/board/RefField.vue:35` | ⚠️ | 두 change 를 합친 뒤 고르는 칸 시험을 다시 돌린다 |
| B3-1 | ADR 머리말 · 버린 길 · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 절이 있다 | `design.md` | ✅ | — |
| B3-2 | 결정 단계는 길의 수로, 문서 단계는 정의의 꼴로 안다. `boards` · `stepUi` 에서 한글 낱말로 뜻을 읽는 정규식은 찾지 못했다 | `server/lib/{boards,stepUi}/*.js` 검색 · `server/lib/boards/deliverable.js:42-47` | ✅ | — |
| B3-3 | 워드 초안(모델 최대 120초)을 작업 파드가 아니라 앱 서버의 요청 안에서 쓴다. 한계와 옮기는 길이 적혀 있고, DB 임대로 할 일마다 하나를 지킨다 | `design.md` D11 · `server/lib/boards/work.js:415-433` | ⚠️ | 오래 걸리는 쓰는 이를 더하기 전에 작업자로 옮긴다 |
| B3-4 | 조건 글을 `/이상/` 으로 읽어 금액 비교의 방향을 정하는 줄이 있다. 비교 칸(`op`)이 없을 때만 쓰인다. 이 change 가 더한 줄인지는 확인 못 함 | `server/lib/ontology/mapengine.js:122` | ⚠️ | 이력을 보고, 이 change 의 것이면 `op` 로 바꾼다 |
| B3-5 | 지도 건의 다음 단계를 만드는 잠금이 서버 한 대 안에서만 듣는다. 여러 대면 단계가 두 번 생길 수 있다고 적혀 있다 | `server/lib/ontology/mapengine.js:246-254` · `design.md` 「여러 사용자 · 여러 대일 때」 | ⚠️ | 서버를 늘리기 전에 DB 잠금이나 유일 조건으로 바꾼다 |
| B3-6 | 정의로 도는 건을 낼 때마다 DB 연결 하나를 최대 60초 잡는다. 60초 한도는 적혀 있지만 여럿이 함께 낼 때 연결이 모자라는 경우는 없다. 연결 풀의 크기는 확인 못 함 | `server/lib/engine.js:162-177` · `design.md` 「여러 사용자 · 여러 대일 때」 | ⚠️ | 풀 크기와 견준 한도를 설계에 적는다 |
| B3-7 | design 본문이 함수 · 모듈 이름을 많이 쓴다. config 는 본문에서 최소한으로 쓰고 이름은 그림에 두라고 한다 | `openspec/config.yaml` rules.design · `design.md` D1~D16 | ⚠️ | 아카이브 전에 본문의 이름을 줄인다 |
| B4-1 | 델타의 주요 요구가 D1~D16 에 있고, 설계에만 있는 큰 기능은 찾지 못했다. 관문의 예외도 설계 · 스펙 · 코드가 같다 | `design.md` · 델타 5개 · `server/lib/ontology/runmode.js:100-131`, `:437-442` | ✅ | — |
| B4-2 | 고른 길로 가는 것이 엔진의 식 셈에 달려 있는데, 실제 서비스와 실제 모델로 끝까지 돌린 시험이 없다. 하지 않았다고 적혀 있다 | `tasks.md` 2.9(미완) · `record.md` 「시험」 · `design.md` Risks | ⚠️ | 배포 전에 스냅샷 건의 진행 · 거부 · 돌려보내기를 실제 엔진에서 돌린다 |
| B4-3 | 스펙은 거부가 결정 원장에 「남는다(SHALL)」고 하지만, 스냅샷 건은 기록에 실패해도 경고만 남고 제출이 성공한다. 설계에는 한계로 적혀 있다 | process-board 델타 「갈림길의 단계는…」 거부 · `server/lib/engine.js:154` · `design.md` D9 | ⚠️ | 산출물에서 원장을 다시 채우는 일을 후속 작업으로 둔다 |
| B4-4 | 거부할 길이 없을 때 · 갈래 권한 · 다시 시도할 사람 등 여섯 가지에 추천안과 장단점이 적혀 있다 | `design.md` 「위임 판단」 · 「PO 가 고를 것」 | ⚠️ | 검수 때 함께 보인다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-26 17:32 · 단계 all · 모델 opus · 126초 · docs=58bdc5f04c9c5f63 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
