# 검증 — project-goals-alignment (2026-12-26 15:32 · 단계 A+B)

## 요약
proposal · design · data-model · tasks · deploy.json · 델타 6개를 기존 스펙, 서버 코드, SQL 096, 설치 문서와 대조했다. 읽기만 했고 시험은 돌리지 않았다. 15:28 검증의 ❌ 2개(업그레이드 문서, `project-room` 습관 요구)는 고쳐졌다.
가장 중요한 지적은 `agent-browser` 스펙이다. 브라우저 습관을 아직 「프로젝트 원칙의 메시지 행」에 둔다고 정해서, 메시지에 적지 못하게 한 새 델타 `project-record`와 모순된다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타, 요구끼리 | 모자란 줄의 추천, 회사 미정은 읽기만(409 `company_undecided`), 옮기기 전 변경은 409 `moved_change`가 proposal과 `project-goals` · `project-record` · `project-room` 델타에서 같다 | ✅ | — |
| A1-2 | 인용을 지운다는 약속과 옛 행 30일 보존 | `project-room` 델타 MSS-I-08은 지운 말이 「기록 어디에도 남아 있지 않다」고 한다. `project-record` 「옛 서버로 돌아갈 수 있고…」는 옮기기 전 내용을 30일 그대로 둔다. 옛 마일스톤 항목에는 `from`(인용)이 있고, `projectMilestoneStore.js`의 `moveOne`은 옛 행을 지우지 않는다. design Risks에 이 예외가 없다 | ⚠️ | 메시지를 지울 때 옛 행의 인용도 지우거나, 예외를 시나리오와 Risks에 적는다 |
| A1-3 | 마일스톤 첫 채우기의 「한 번만」 | `project-room` 델타 「마일스톤은 대화와 …」는 동시에 열어도 모델을 한 번만 부른다고 한다. design의 메모리 표는 두 서버가 함께 부를 수 있다고 한다(`projectMilestones.js:343`의 `filling`은 메모리) | ⚠️ | 목표의 `goals_fill_until`처럼 DB 기한을 쓰거나, 요구에 「서버마다」를 적는다 |
| A1-4 | 시나리오 ID 중복 | `project-goals`에서 `PGS-I-04`(세 서버에서 동시에 열기 / 두 서버가 함께 센다)와 `GOU-U-01`(단계 세기 / 확인하면 이를 단계)이 두 번씩 쓰인다 | ⚠️ | 한쪽에 새 번호를 주고 시험 이름도 맞춘다 |
| A2-1 | 관찰 가능한 결과와 빠진 흐름 | 요구마다 시나리오가 있고 실패 · 빈 상태 · 권한 없음 · 두 번(409) · 동시(409 `stale`)를 다룬다 | ✅ | — |
| A2-2 | 목표를 끝내는 길이 없음 | SQL 096의 `pro_project_goals.state`에 `achieved` · `partial` · `missed`가 있지만, 이를 정하는 요구도 API도 없다(`projectGoals.js`는 있던 값을 옮길 뿐) | ⚠️ | 요구를 더하거나 「범위 밖」에 까닭을 적는다 |
| A2-3 | 미룬 기능 | 화면에서 이를 단계 · 체크 문장 고치기, 목표를 채팅 에이전트에게 알리기는 proposal 「범위 밖」에, 초안 치우기 단추는 design 「아직 없는 것」에 있다 | ⚠️ | 적힌 대로 두고 다음 change로 잇는다 |
| A3-1 | 호출 상한 | `rules.json`의 `limits`에서 회사별 상한은 `outside`에만 있다. `questions` · `skills`는 사람별뿐이고, 턴 뒤 제안과 자동 초안은 세지 않는다. config 원칙은 사람별 · 회사별 · 전체 상한이다 | ⚠️ | `questions` · `skills`에 `company`를 더하거나, 두지 않는 까닭을 design에 적는다 |
| A3-2 | 업그레이드 · 설정 문서 | `install/README.md` 「업그레이드 뒤 한 번」, `install.sh`의 안내, deploy.json `after_sql`에 스크립트 차례가 있다. `GOALS_OUTSIDE`는 `install/.env.example`과 README에 있다 | ✅ | — |
| A3-3 | 옮기기 전에 옛 서버를 내려야 한다는 조건 | data-model 7절과 design Risks는 「옛 서버를 모두 내린 뒤 옮긴다」고 한다. deploy.json `notes`와 `install/README.md`에는 이 조건이 없다 | ⚠️ | deploy.json `notes`에 「새 서버로 모두 바뀐 뒤」를 적는다 |
| A3-4 | 권한 · 개인정보 · 휴대폰 · 자판 · 영어 | 메일 구절은 서버의 `forMember`가 뺀다. 이름 목록을 못 읽으면 503 `names`다. 휴대폰 · 자판 · 밤 테마 · 영어 요구가 있다 | ✅ | — |
| A4-1 | 고치지 않은 기존 요구와 모순 | `agent-browser` 「사람이 한 번 보여 준 브라우저 단계는 프로젝트 원칙의 「브라우저 습관」으로 남는다」는 「SQL은 추가하지 않는다(프로젝트 원칙의 메시지 행에 `habits` · `habitsOff` 목록이 생긴다)」고 한다. `project-record` 「프로젝트의 메타정보는 한 곳에 저장하고…」는 원칙을 메시지에 적지 못하게 하고(MUST NOT), 습관은 `pro_project_principles`의 `kind='habit'`으로 갔다. 이 change에는 `agent-browser` 델타가 없다 | ❌ | `agent-browser` 델타를 만들어 이 요구를 MODIFIED로 옮기고, 저장하는 곳을 프로젝트의 기록으로 고친다. proposal의 Modified Capabilities에도 더한다 |
| A4-2 | 옛 표현 | `project-room` 「대화가 아무리 길어도 계획은 휘발되지 않는다」의 「계획의 행에서 직접 읽어」가 그대로다 | ⚠️ | A4-1과 함께 「프로젝트의 기록에서」로 고친다 |
| A4-3 | 변경 기록을 누가 보나 | `project-room` 「사람은 방에서 말로…」는 「변경 기록은 주인에게만 보인다」고 하고, `project-record`는 `project-changes`를 함께하는 사람도 읽게 한다. 이 API는 번호를 준 기록만 답하고 바뀌기 전 값이 없다(`routes/projectChanges.js`) | ⚠️ | 목록은 주인만, 칩의 글은 함께하는 사람도 읽는다고 한 줄로 가른다 |
| A4-4 | MODIFIED가 원래 요구를 옮겼는지 | `project-room`의 마일스톤 3개, 계획 4개, 습관 1개와 `chat-artifacts` · `llm-usage-tags` 각 1개를 원문과 대조했다. 불릿과 시나리오가 있고, 바뀐 곳은 저장 · 되돌리기 · 목표 칸에 관한 것이다 | ✅ | — |
| A4-5 | `folder-from-github`와 충돌 | 기존 스펙은 `/tree/…`를 브랜치로, `/blob/…`를 저장소로 읽는다. 델타는 `subfolder: true`일 때만 폴더로 읽고, 없으면 전과 같다고 한다 | ✅ | — |
| A4-6 | 약속 알림과의 이어짐 | `agenda-reminders`는 프로젝트의 현재 마일스톤을 읽는다. 뷰 `pro_current_milestones`가 옮긴 것과 옮기지 않은 것을 프로젝트마다 하나만 낸다 | ✅ | — |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*/proposal.md`는 이 change 하나뿐이다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장소 안 재사용 | 가져오기는 있던 GitHub 폴더 만들기에 하위 폴더만 더했다. `skillFinder.js`는 `folders/skills.js` · `privateNet.js` · `parseRepoUrl`을, 목표는 마일스톤의 날짜 계산을 다시 쓴다. 전략 그래프를 쓰지 않는 까닭은 design 14에 있다 | ✅ | — |
| B1-2 | Process GPT 본판 재사용 | 본판에서 비슷한 구현을 찾아본 기록이 change 문서에 없다(확인 못 함) | ⚠️ | 찾아본 곳과 결과를 design에 한 줄로 적는다 |
| B2-1 | 같은 상태를 두 곳에서 | 옮기지 않은 프로젝트만 옛 행을 읽고 두 곳에 함께 쓰지 않는다. 서버 코드에서 프로젝트 방을 만드는 곳은 `projectStore.js`의 `createProject` 하나다 | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드 | `server/lib/project*.js` · `skillFinder.js` · `routes/project*.js`와 목표 화면을 Grep했다. id 꼴 · 단위 표기 · 라이선스 표 · 이름의 글자 대조뿐이다 | ✅ | — |
| B3-2 | 권한을 서버가 확인 | `projectGoals.js`의 `roomFor`가 404 · 403 `not_owner` · 409를 가르고, 바꾸는 길은 `change: true`로 부른다. SQL 096은 RLS를 켜고 `anon` · `authenticated` 권한을 거둔다 | ✅ | — |
| B3-3 | 오래 걸리는 일의 자리 | 최대 150초(`draftTimeoutMs`)인 초안 호출과 턴 뒤 제안이 앱 서버에서 돈다. design은 「대기열은 없다」와 복구 방법만 적고, 작업 파드로 보내지 않는 까닭은 없다 | ⚠️ | config 원칙에 견주어 까닭과 늘릴 때의 방법을 적는다 |
| B3-4 | design 형식 | ADR 머리말, classDiagram, sequenceDiagram 2개, 배포 flowchart, 여러 사용자 · 여러 대 절이 있다 | ✅ | — |
| B3-5 | 스펙에 구현 이름 | 습관 요구의 델타에 `pro_project_tools` · `pro_project_principles` · 「SQL 096」이, `chat-artifacts` 델타에 `src/panelFolds.js`가 있다(뒤의 것은 원문에도 있었다). config `rules.specs`는 구현 이름과 파일 경로를 쓰지 말라고 한다 | ⚠️ | 새로 더한 테이블 이름은 「프로젝트의 기록」으로 바꾼다 |
| B4-1 | 설계와 요구의 일치 | design 결정 1~14가 델타와 맞는다. 테이블 22개 · 뷰 2개는 SQL 096과 같다 | ✅ | — |
| B4-2 | tasks 5.2가 낡음 | KPI 측정값은 이미 더하기만 한다(data-model 11절, SQL 트리거 `pro_project_append_only`). 가리키는 「PO 가 고를 것」 5번은 design에 없다(4번까지) | ⚠️ | 끝낸 것으로 고치고 가리키는 번호를 뺀다 |
| B4-3 | 남은 확인 | tasks 5.3~5.5가 남았다. 실제 모델과 실제 GitHub로 돌려 보지 못했다. record.md에 PP-I-04 실패, PP-I-30 · 31 결과 없음이 적혀 있다 | ⚠️ | 원칙은 모든 프로젝트 대화가 읽으므로 병합 전에 세 시험의 결과를 남긴다 |

## 고칠 것
1. **A4-1** — `agent-browser` 「사람이 한 번 보여 준 브라우저 단계는 프로젝트 원칙의 「브라우저 습관」으로 남는다」를 MODIFIED 델타로 더해, 「SQL은 추가하지 않는다(프로젝트 원칙의 메시지 행에 …)」를 프로젝트의 기록에 저장하는 것으로 고친다. proposal의 Modified Capabilities에도 `agent-browser`를 적는다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-26 15:32 · 단계 all · 모델 opus · 126초 · docs=cc43ba5ad3916640 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
