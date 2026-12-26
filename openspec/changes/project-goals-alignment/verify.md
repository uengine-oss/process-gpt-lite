# 검증 — project-goals-alignment (2026-12-26 15:38 · 단계 A+B)

## 요약
proposal · design · data-model · tasks · deploy.json · 델타 9개를 기존 스펙, 서버 코드, SQL 096, 설치 문서와 대조했다. 읽기만 했고 시험은 돌리지 않았다. 15:32 검증의 ❌(`agent-browser` 습관 저장 자리)는 델타가 생겨 풀렸다.
남은 ❌는 새 델타끼리의 모순 둘이다. 하나는 칩에 「번호만」 둔다는 요구와 `room-rules`의 반영 상태 저장이다. 다른 하나는 메시지를 지우면 인용이 어디에도 없다는 약속과 옛 행 30일 보존이다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 | 회사 미정은 읽기만(409 `company_undecided`), 옮기기 전 변경은 409 `moved_change`, 바깥 찾기 조건이 서로 같다. Modified Capabilities 7개에 모두 델타가 있다 | ✅ | — |
| A1-2 | 칩에 무엇을 두나 | `project-record` 「프로젝트의 메타정보는 한 곳에…」는 칩에 「번호만」, PST-I-07은 「번호와 아이콘만」이라고 한다. `room-rules` 델타 「원칙에만 넣은 칩에서 바로 일을 시킨다」는 같은 칩의 `content.projectChange.apply`에 상태 · 보낸 메시지 · 문서를 남긴다. 코드도 그렇다(`projectNote.js:999`) | ❌ | `project-record`에 「지금 반영하기」의 상태는 예외라고 적고 PST-I-07도 맞춘다 |
| A1-3 | 인용 삭제와 옛 행 보존 | `project-room` 델타 MSS-I-08은 지운 말이 「기록 어디에도 남아 있지 않다」고 한다. `project-record` 「옛 서버로 돌아갈 수 있고…」는 옛 내용을 30일 그대로 둔다. 옛 마일스톤 행에는 인용(`from`)이 있고 `projectMilestoneStore.js`의 `moveOne`은 그 행을 남긴다. design Risks에도 이 예외가 없다 | ❌ | 메시지를 지울 때 옛 행의 인용도 지우거나, 30일 예외를 두 스펙과 Risks에 적는다 |
| A1-4 | 마일스톤 첫 채우기의 「한 번만」 | `project-room` 델타는 동시에 열어도 모델을 한 번만 부른다고 한다. design의 메모리 표는 두 서버가 함께 부를 수 있다고 적었다 | ⚠️ | 목표의 `goals_fill_until`처럼 DB 기한을 쓰거나 요구에 「서버마다」를 적는다 |
| A1-5 | 시나리오 ID 중복 | `project-goals`에서 `PGS-I-04`와 `GOU-U-01`이 서로 다른 시나리오에 두 번씩 쓰인다 | ⚠️ | 한쪽에 새 번호를 준다 |
| A2-1 | 결과 · 시나리오 · 빠진 흐름 | 요구마다 시나리오가 있고 실패 · 빈 상태 · 권한 없음 · 두 번(409) · 동시(409 `stale`)를 다룬다 | ✅ | — |
| A2-2 | 대화를 채팅으로 되돌린 뒤의 근거 | 메시지가 지워지지 않고 프로젝트를 떠나는 경우의 요구가 없다. 목표는 그 근거를 없는 것으로 읽는다(`projectGoalStore.js:39`가 방을 견줌). 마일스톤의 읽기 질의(`projectMilestoneStore.js:23`)에는 그 견줌이 없다 | ⚠️ | 떠난 메시지의 인용을 어떻게 보일지 요구로 적고 두 곳을 맞춘다 |
| A2-3 | 목표를 끝내는 길 | SQL 096의 목표 상태에 `achieved` · `partial` · `missed`가 있지만 정하는 요구도 API도 없다 | ⚠️ | 요구를 더하거나 「범위 밖」에 적는다 |
| A2-4 | 미룬 기능 | 단계 · 체크 문장 고치기, 에이전트에게 목표 알리기는 proposal 「범위 밖」에 있다. 초안 치우기 단추는 design 「아직 없는 것」에 있다 | ⚠️ | 적힌 대로 다음 change로 잇는다 |
| A3-1 | 호출 상한 | `rules.json` `limits`의 회사 상한은 `outside`에만 있다. 턴 뒤 제안과 자동 초안은 세지 않는다. config 원칙은 사람별 · 회사별 · 전체 상한이다 | ⚠️ | 회사 상한을 더하거나 두지 않는 까닭을 design에 적는다 |
| A3-2 | 옮기기 전에 옛 서버 내리기 | design Risks와 data-model 7절에는 이 조건이 있다. deploy.json `notes`에는 없다 | ⚠️ | `notes`에 「새 서버로 모두 바뀐 뒤」를 적는다 |
| A3-3 | 설정 · 설치 문서 | `GOALS_OUTSIDE`가 `install/.env.example` · README · compose에, `PRO_GOALS_OUTSIDE`가 `server/.env.example`에 있다. README에 업그레이드 차례도 있다 | ✅ | — |
| A3-4 | 권한 · 개인정보 · 접근성 | 함께하는 사람에게는 메일 구절을 서버가 뺀다(`forMember`). 이름 목록을 못 읽으면 503이다. 휴대폰 · 자판 · 밤 테마 · 영어 요구가 있다 | ✅ | — |
| A4-1 | 기존 스펙과 저장 방식 충돌 | `agent-browser` · `room-rules` · `thread-to-project`와 `project-room` 「대화가 아무리 길어도…」의 옛 저장 표현이 델타에서 고쳐졌다 | ✅ | — |
| A4-2 | MODIFIED가 원문을 옮겼는지 | `project-room` 9개와 `agent-browser` · `room-rules` · `thread-to-project` · `chat-artifacts` · `llm-usage-tags` 각 1개를 원문과 대조했다. 빠진 불릿이나 시나리오를 찾지 못했다 | ✅ | — |
| A4-3 | 변경 기록을 누가 보나 | `project-room` 「사람은 방에서 말로…」는 변경 기록을 주인에게만 보인다고 한다. `project-record`는 `project-changes`를 함께하는 사람도 읽게 한다 | ⚠️ | 목록은 주인만, 칩의 글은 함께하는 사람도 읽는다고 가른다 |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md`는 이 change 하나뿐이다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장소 안 재사용 | `skillFinder.js`가 `folders/skills.js` · `privateNet.js` · `parseRepoUrl`을 쓴다. 목표는 마일스톤의 날짜 계산과 메일 읽기를 쓴다. 전략 그래프를 쓰지 않는 까닭은 design 14에 있다 | ✅ | — |
| B1-2 | Process GPT 본판 재사용 | 본판에서 비슷한 구현을 찾아본 기록이 change 문서에 없다(확인 못 함) | ⚠️ | 찾아본 곳과 결과를 design에 한 줄로 적는다 |
| B2 | 같은 상태를 두 곳에서 | 옮기지 않은 프로젝트만 옛 행을 읽고 두 곳에 함께 쓰지 않는다. 프로젝트 방은 `projectStore.js`의 `createProject`만 만든다. 뷰 `pro_current_milestones`도 프로젝트마다 한쪽만 읽는다 | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드 | `projectGoals.js` · `projectGoalStore.js` · `projectMethods.js` · `skillFinder.js` 등을 보았다. id 꼴 · 상태 이름 · 라이선스 표 · 이름의 글자 대조뿐이다 | ✅ | — |
| B3-2 | 서버의 권한 확인 | `projectGoals.js`의 `roomFor`가 404 · 403 · 409를 가른다. SQL 096은 RLS를 켜고 `anon` · `authenticated` 권한을 거둔다 | ✅ | — |
| B3-3 | 오래 걸리는 일의 자리 | 최대 150초인 초안 호출이 앱 서버에서 돈다. design은 「대기열은 없다」와 복구만 적고, 작업 파드로 보내지 않는 까닭은 없다 | ⚠️ | config 원칙에 견준 까닭과 늘릴 때의 방법을 적는다 |
| B3-4 | design 형식 | classDiagram, sequenceDiagram 2개, 배포 flowchart, 여러 사용자 · 여러 대 절이 있다 | ✅ | — |
| B3-5 | 스펙에 구현 이름 | `project-room` · `agent-browser` 델타에 `pro_project_principles` 같은 테이블 이름과 「SQL 096」이 새로 들어갔다. config `rules.specs`는 구현 독립적인 계약을 요구한다 | ⚠️ | 「프로젝트의 기록」으로 바꾼다 |
| B4-1 | 설계와 요구의 일치 | 결정 1~14가 델타와 맞는다. 테이블 22개 · 뷰 2개는 SQL 096과 같다 | ✅ | — |
| B4-2 | 낡은 문서 | design 머리말의 스펙 목록에 `agent-browser` · `room-rules` · `thread-to-project`가 없다. tasks 5.2는 이미 끝난 일이고, 가리키는 「PO 가 고를 것」 5번은 design에 없다 | ⚠️ | 목록을 채우고 5.2를 끝낸 것으로 고친다 |
| B4-3 | 남은 확인 | tasks 5.3~5.5가 열려 있다. 실제 모델과 실제 GitHub로 돌려 보지 못했고, 원칙 시험 PP-I-04는 실패, PP-I-30 · 31은 결과가 없다 | ⚠️ | 원칙은 모든 프로젝트 대화가 읽으므로 병합 전에 시험 결과를 남긴다 |

## 고칠 것
1. **A1-2** — `project-record` 「프로젝트의 메타정보는 한 곳에 저장하고 채팅은 그것을 가리키기만 한다」의 「번호만」과 PST-I-07을 고친다. 「지금 반영하기」의 상태(`projectChange.apply`)는 칩에 남는다고 적어 `room-rules` 델타와 맞춘다.
2. **A1-3** — 메시지를 지웠을 때 옛 마일스톤 행에 남는 인용을 정리한다. 옛 행의 인용도 함께 지우거나, 「옮긴 뒤 옛 행을 지울 때까지는 남는다」는 예외를 `project-room` MSS-I-08 · `project-record` · design Risks에 적는다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-26 15:38 · 단계 all · 모델 opus · 116초 · docs=bb59ef5eca6b2c75 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
