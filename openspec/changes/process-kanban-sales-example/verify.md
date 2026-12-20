# 검증: process-kanban-sales-example (2026-12-20 21:56 · 단계 A+B)

## 요약
proposal, 스펙 델타 `process-board`, design.md, tasks.md를 읽었습니다. 바뀐 코드(`server/lib/boards/*`, `server/routes/boards.js`, `server/sql/095_process_boards.sql`, `NotificationCard.vue`)와 관련된 기존 스펙도 대조했습니다.
요구 사이의 모순이나 원칙 위반(사람 말의 뜻을 낱말로 읽는 일, 화면에서만 권한을 거르는 일)은 찾지 못했습니다.
가장 중요한 지적은 세 가지입니다. 질문 판정 모델 호출의 사용량 꼬리표가 `feature:other`로 세집니다. 「회사 관리자」 수신자 목록이 `isAdmin`과 다른 정의로 정해집니다. 팀을 떠난 참여자에게도 담당이 배정되거나 알림이 갈 수 있습니다. 셋 다 ⚠️입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 권한 표와 본문이 서로 맞음 | spec 「권한과 회사 경계」 표 ↔ 「단계 이동은 서버가 관문 넷만 막는다」 · 「승인 요청과 결정…」 · design §8 | ✅ | — |
| A1 | 카드를 「인스턴스」라고 부른 말이 남아 있음 | proposal What Changes 「카드 = 인스턴스」 ↔ 같은 문서 해석 · D1 「Classic 인스턴스와 잇지 않음」 | ⚠️ | proposal의 「카드 = 인스턴스」를 「카드 = 건(보드 카드)」으로 고친다 |
| A1 | 시험 수가 문서마다 다름 | design §16 「PB-I-01~09 9/9」 ↔ tasks 1.2 「PB-I-01~10」, 시험 파일에 PB-I-10 있음 | ⚠️ | design §16을 10/10으로 맞춘다 |
| A2 | 요구마다 관찰할 수 있는 결과와 시나리오가 있고, 실패 흐름(409 넷 · stale · 두 번 결정 · 모델 없음 · 서버가 판정 중 내려감 · 빈 열 · 권한 없음 404/403)도 있음 | spec 각 Requirement · PB-I-01~10 | ✅ | — |
| A2 | 신청을 취소하는 길과, 요청한 사람이 승인 요청을 거두는 길이 없음. Non-Goals에도 적혀 있지 않음 | spec 「신청하면…」 · 「승인 요청과 결정…」(거둠은 이동할 때만 `withdrawn`) | ⚠️ | 「범위 밖」으로 까닭과 함께 적거나 흐름을 더한다 |
| A2 | 팀을 떠난 사람의 흐름이 없음. 보드 참여자 행이 남아 담당으로 배정(`ownerFor`)되거나 알림을 받을 수 있음 | spec 「신청하면…담당이 정해진다」. `service.js`는 `notOnTeam`을 `setMembers`·`createBoard` 때만 확인 | ⚠️ | 담당 고르기와 수신자 고르기에서 팀원만 남기는 요구를 더한다 |
| A2 | 같은 신청이 두 번 생길 수 있음(서버 멱등 키 없음) | spec 「신청하면…」 「두 번 보내지지 않는다」(화면만 막음) · design Risks | ⚠️ | 위임 판단(Risks · 후속)으로 적혀 있음 |
| A3 | 회사 경계, RLS, anon/authenticated 권한 회수, 서버 재확인 | spec 「권한과 회사 경계」 · `095_process_boards.sql:88-96` | ✅ | — |
| A3 | 모델 호출의 사용량 꼬리표: `/api/boards` 영역이 기능표에 없어 `feature:other`로 세짐 | 스펙 `llm-usage-tags` 「모든 모델 호출은 기능 · 일 · … 꼬리표를 달고」 · `server/lib/usage.js:20-38` AREAS에 `boards` 없음 | ⚠️ | `boards: 'process'`(또는 새 기능 이름)를 더하고 운영 문서 「모델 사용량 꼬리표」 목록에도 적는다 |
| A3 | 사람별 · 회사별 질문 상한이 없음 | config.yaml 설계 원칙(상한) · design Risks 「질문만의 따로 둔 상한은 없다」 | ⚠️ | 위임 판단(기존 계량 안 · 후속)으로 적혀 있음 |
| A3 | 고객 연락처(PII) 보관 기간과 지우는 길이 없음 | design Non-Goals · Risks | ⚠️ | 위임 판단(후속)으로 적혀 있음 |
| A3 | 휴대폰 390 · 어둡게 · 영어, 새 환경 변수 없음, 예제는 가상 이름 | spec F-PB-05·06 · proposal Impact · e2e 머리말 「지어낸 회사」 | ✅ | — |
| A4 | 기존 스펙과 정면으로 부딪치는 요구는 없음. Home 알림 카드는 `phone-home-and-routine` 「알림 카드는 휴대폰 폭 안에 맞는다」의 제약 안에서 종류 낱말만 더함 | `openspec/specs/phone-home-and-routine/spec.md` · `NotificationCard.vue:45-46,104-105` | ✅ | — |
| A4 | 같은 프로세스 화면에 「건을 옮기는」 규칙이 두 벌 생김(지도 건은 맡은 사람 · 관리자만, 보드 카드는 단계 역할도) | `map-case-view` 「건을 옮기거나 습관 물음에 답하는 것은 건을 맡은 사람이나 관리자만 한다」 ↔ spec 「단계 이동은…」 | ⚠️ | 대상이 다르다(지도 건 ≠ 보드 카드)는 점이 design Risks에 적혀 있음. 화면 용어를 나누는 일을 스펙 요구로 올리면 좋다 |
| A4 | Modified 「없음」이지만 지도 머리 · 루틴 목록 · Home 카드에 입구를 더함 | proposal Modified Capabilities | ⚠️ | 기존 요구의 행위는 바뀌지 않아 받아들일 만함. `process-map-formal` · `phone-home-and-routine`에 입구 한 줄을 더할지 아카이브 때 정한다 |
| A5 | 열린 다른 change가 없음(archive 제외) | `openspec/changes/*` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 알림, 판정 · 스킬, 팀원 확인, 지도 흔한 길, 정의 읽기, 실시간 사건을 기존 것으로 다시 씀 | `notify.js notifyUser` · `judge.js` · `skillPack.js` · `team/access.js requireMember/notOnTeam` · `ontology/run.js procGraph/mainPath` · `processes.js getDefinition` · `bus.js emit` | ✅ | — |
| B1 | Lite에 칸반 화면이 원래 없었음. Classic 칸반은 모양만 본뜸 | `src` Grep: BoardView만 있음 · design §2.2 계승 매핑 | ✅ | — |
| B1 | 「회사 관리자 목록」을 따로 구현함. 같은 질의가 이미 있음 | `boards/service.js:118-120 admins()` ↔ `guardrailChat.js:214 adminIds()` · `improve/service.js:243` · `mining/service.js:434` | ⚠️ | `team.js`에 공용 관리자 목록 하나를 두고 모은다 |
| B1 | 공용 `tx()`를 새로 둠. 모듈마다 만든 지역 tx는 그대로 남음 | `supa.js:29` ↔ `askTeammate.js:251` · `context/access.js:21` · `folders/trash.js:65` · `projectMembers.js:128` | ⚠️ | 위임 판단(Risks: 후속으로 모음)으로 적혀 있음 |
| B2 | 「관리자」의 정의가 두 곳에서 다름. `isAdmin`에는 `tenants.owner`가 들어가지만 `admins()`는 `users.is_admin`만 봄. 그래서 「없으면 회사 관리자」 알림이 회사 주인에게 안 갈 수 있음 | `team.js:23-27` ↔ `boards/service.js:119` · spec 「신청하면…」 「누구에게도 안 알려진 채 남지 않는다」 | ⚠️ | 수신자도 `isAdmin`과 같은 정의(회사 주인 포함)로 고른다 |
| B2 | Classic 테이블에 쓰지 않고, `notifications`에는 기존 경로로만 씀. 상태의 원본은 DB 한 곳 | design §4 · `service.js` 전체(`proc_def` · `todolist` 쓰기 없음) | ✅ | — |
| B3 | 사람 말의 뜻은 판정 모델 + 스킬 `board-question`이 정함. 코드의 정규식은 키 · 날짜 · 이메일 · UUID 형식(구조)뿐 | `boards/question.js` decide · `rules.js:28,119,123` · `service.js:24,32` | ✅ | — |
| B3 | 서버 권한 재확인, 한 동작 = 한 트랜잭션, 부분 고유 색인, `next_no` 한 문장, `stage=$from` 낙관적 잠금 | `service.js` moveCard/decide/createCard · `095:35,86` | ✅ | — |
| B3 | ADR 형식(머리말 · Context · Goals · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram(실패 alt) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 절 · Risks · 결과)을 지킴 | design.md | ✅ | — |
| B3 | 실시간 `emit`은 한 서버 안에서만 감 | design 「여러 사용자 · 여러 대일 때」 · Risks | ⚠️ | 한계와 늘릴 때의 방법(pub/sub)이 적혀 있어 받아들일 만함 |
| B3 | design 안 상호 참조가 틀림(§13은 없음, 「§15 후속」의 §15는 실제로 API) | design D1 · D4 · §18 | ⚠️ | 절 번호를 바로잡는다 |
| B4 | 요구마다 설계 결정과 구현이 대응함(D1~D18 ↔ spec 11개 Requirement) | design §3 ↔ spec | ✅ | — |
| B4 | 담당을 바꿀 수 있는 대상이 다름. spec은 「보드 참여자 가운데서」, 코드는 보드 주인도 허용 | spec 「카드마다 대화 하나를…」 ↔ `service.js:440-441` | ⚠️ | spec에 「또는 보드 주인」을 더한다 |

## 고칠 것
없음

## 사람에게 물을 것
1. **보드 카드를 지도 건이나 Classic 인스턴스와 이을지** (proposal · design 「물을 것 1」, 지금은 후속). 한 프로세스 화면에 「건」이 두 벌(보드 카드 · 지도 건/루틴) 생기고, 옮기기 권한 규칙도 두 벌이 됩니다.
   - 안 ㄱ: 따로 둔다. 보드는 사람이 단계를 옮기는 건 관리, 지도 건은 실행입니다. 화면에서 이름만 나눕니다(지금 구현).
   - 안 ㄴ: 지도 건을 보드에 읽기 카드로 보여 준다. 옮기기는 지도 규칙을 따릅니다.
   - 안 ㄷ: 단계에 들어가면 정식 프로세스를 시작해 둘을 잇는다. 비용이 크고 Classic 쓰기를 다시 설계해야 합니다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-20 21:56 · 단계 all · 모델 opus · 176초 · docs=1c35ac90b7337719 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
