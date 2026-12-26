# 검증 — project-goals-alignment (2026-12-26 15:40 · 단계 A+B)

## 요약
proposal · design · data-model · tasks · 델타 9개를 기존 스펙, 서버 핵심 코드, SQL 096, 설치 문서와 대조했다. 읽기만 했고 시험은 돌리지 않았다.
앞 검증(15:38)의 ❌ 둘은 풀렸다. 칩에 남는 `projectChange.apply` 와 옛 행 30일의 인용 예외가 스펙에 적혔다. 새 ❌는 없다.
가장 중요한 주의는 둘이다. 「새 테이블에서는 메시지를 지우면 인용도 지워진다」는 문장이 원칙의 「왜 · 언제」 인용에는 맞지 않는다. 원칙 시험(PP-I-04 실패, PP-I-30 · 31 결과 없음)도 아직 열려 있다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 | 회사 미정(409 `company_undecided`), 옮기기 전 변경(409 `moved_change`), 바깥 찾기 조건, 고친 스펙 7개가 서로 맞는다 | ✅ | — |
| A1-2 | 칩의 내용 · 옛 행의 인용 | `project-record` 「프로젝트의 메타정보는 한 곳에…」가 `apply` 와 옛 `note` 행을 예외로 적었다. `room-rules` 델타, `project-room` MSS-I-08, design Risks 와 맞는다 | ✅ | — |
| A1-3 | 원칙의 「왜 · 언제」 인용 | `project-record` 는 새 테이블에서 인용도 지워진다고 한다. `project-room` 「습관 · 방식 항목은…」의 `why` · `how_to_apply` 는 사람 말의 인용이고, 메시지를 지워도 남는다. design Risks 에는 까닭이 있다 | ⚠️ | `project-record` 문장을 「근거의 인용」으로 좁히고 이 예외를 적는다 |
| A1-4 | 마일스톤 첫 채우기 | `project-room` 델타는 동시에 열어도 모델을 한 번만 부른다고 한다. design 의 메모리 표는 두 서버가 함께 부를 수 있다고 한다 | ⚠️ | 목표처럼 DB 기한을 쓰거나 요구에 「서버마다」를 적는다 |
| A1-5 | 시나리오 ID 중복 | `project-goals` 의 `PGS-I-04` · `GOU-U-01` · `F-PGO-14` 가 서로 다른 시나리오에 쓰인다 | ⚠️ | 새 번호를 주거나 한 시험의 여러 부분이라고 표시한다 |
| A2-1 | 결과 · 시나리오 · 흐름 | 요구마다 시나리오가 있다. 실패 · 빈 상태 · 권한 없음 · 두 번(409) · 동시(409 `stale`)를 다룬다 | ✅ | — |
| A2-2 | 대화를 채팅으로 되돌린 뒤의 근거 | 메시지가 지워지지 않고 방을 떠나는 경우의 요구가 없다. `projectGoalStore.js:39` 는 방을 견주지만 `projectMilestoneStore.js:23` 은 견주지 않는다 | ⚠️ | 떠난 메시지의 인용을 어떻게 보일지 정하고 두 곳을 맞춘다 |
| A2-3 | 목표를 끝내는 길 | SQL 096 에 `achieved` · `partial` · `missed` 가 있지만 이를 정하는 요구가 없다 | ⚠️ | 「범위 밖」이나 「아직 없는 것」에 적는다 |
| A2-4 | 미룬 기능 | 단계 · 체크 문장 고치기와 에이전트에게 목표 알리기는 proposal 「범위 밖」에 있다. 초안 치우기 단추는 design 「아직 없는 것」에 있다 | ⚠️ | 다음 change 로 잇는다 |
| A3-1 | 상한 | `rules.json` `limits` 의 회사 상한은 `outside` 에만 있다. 턴 뒤 제안과 자동 초안은 세지 않는다. config 원칙은 사람별 · 회사별 · 전체 상한과 줄 세우기다 | ⚠️ | 회사 상한을 더하거나, 두지 않는 까닭과 429 로 거절하는 까닭을 design 에 적는다 |
| A3-2 | 저장 공간 | 바뀐 기록은 지우지 않는다. 원칙의 기록에는 앞 · 뒤의 계획이 통째로 든다(`projectNoteStore.js:6`). 늘어나는 양과 정리 방침이 없다 | ⚠️ | Risks 에 예상 크기와 정리 기준을 한 줄 적는다 |
| A3-3 | 배포 차례 | data-model 7절은 옮긴 뒤 `project-orphans` 를 돌린다. `deploy.json` 과 `install/README.md` 는 옮기기 전에 돌린다. 옛 서버를 모두 내린 뒤 옮긴다는 조건은 `deploy.json` `notes` 에 없다 | ⚠️ | 차례를 하나로 맞추고 `notes` 에 조건을 적는다 |
| A3-4 | 설정 · 권한 · 접근성 | `GOALS_OUTSIDE` · `PRO_GOALS_OUTSIDE` 가 `.env.example` 둘과 설치 문서에 있다. 메일 구절은 서버가 뺀다(`forMember`). 휴대폰 · 자판 · 밤 테마 · 영어 요구가 있다 | ✅ | — |
| A4-1 | MODIFIED 가 원문을 옮겼는지 | `project-room` · `agent-browser` · `room-rules` · `thread-to-project` · `chat-artifacts` · `llm-usage-tags` 의 고친 요구를 원문과 대조했다. 빠진 항목이나 시나리오를 찾지 못했다 | ✅ | — |
| A4-2 | 기존 스펙과의 충돌 | 메시지 행 저장을 말하던 요구가 델타에서 고쳐졌다. 마일스톤 알림은 뷰 `pro_current_milestones` 가 같은 꼴로 이어 `agenda-reminders` 와 맞는다 | ✅ | — |
| A4-3 | 변경 기록을 누가 보나 | `project-room` 「사람은 방에서 말로…」는 마일스톤의 변경 기록을 주인에게만 보인다. `project-record` 의 `project-changes` 는 수락한 사람도 번호로 읽는다 | ⚠️ | 목록은 주인만, 칩의 글은 함께하는 사람도 읽는다고 가른다 |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md` 는 이 change 하나뿐이다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장소 안 재사용 | `skillFinder.js` 가 `folders/skills.js` · `privateNet.js` · `parseRepoUrl` 을 쓴다. 가져오기는 있던 GitHub 폴더 만들기를 쓴다. 전략 그래프를 쓰지 않는 까닭은 design 14에 있다 | ✅ | — |
| B1-2 | Process GPT 본판 재사용 | 본판에서 비슷한 구현을 찾아본 기록이 change 문서에 없다(확인 못 함) | ⚠️ | 찾아본 곳과 결과를 design 에 한 줄 적는다 |
| B2 | 같은 상태를 두 곳에서 | 프로젝트마다 테이블이나 옛 행 가운데 하나만 읽고, 두 곳에 함께 쓰지 않는다. 단계는 판정에서 계산한다. 쓰기는 `withProject` 의 잠금 하나를 지난다 | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드 | `projectGoals.js` · `skillFinder.js` 등 저장 · 판단 모듈 11개를 Grep 했다. 한국어 낱말을 맞히는 정규식이 없다. id 꼴 · 라이선스 표 · 이름의 글자 대조뿐이다 | ✅ | — |
| B3-2 | 서버의 권한 · 회사 격리 | `roomFor` 가 404 · 403 · 409 를 가른다. SQL 096 은 RLS 를 켜고 `anon` · `authenticated` 권한을 거둔다 | ✅ | — |
| B3-3 | 오래 걸리는 일의 자리 | 최대 150초인 초안 호출이 앱 서버에서 돈다. design 은 「대기열은 없다」와 복구만 적었다 | ⚠️ | 작업 파드로 보내지 않는 까닭과 늘릴 때의 방법을 적는다 |
| B3-4 | design 형식 | classDiagram, sequenceDiagram 2개, 배포 flowchart, 여러 사용자 · 여러 대 절, 결정마다 「고르지 않은 안」이 있다 | ✅ | — |
| B3-5 | 스펙에 구현 이름 | `project-room` · `agent-browser` 델타에 테이블 이름과 「SQL 096」, `server/lib/projectNoteStore.js` 가 새로 들어갔다. config `rules.specs` 와 어긋나지만, 고친 원래 요구도 이미 같은 방식이다 | ⚠️ | 새로 더한 이름은 「프로젝트의 기록」으로 바꾼다 |
| B4-1 | 설계와 요구의 일치 | 결정 1~14가 델타와 맞는다. 테이블 22개 · 뷰 2개는 SQL 096 과 같다 | ✅ | — |
| B4-2 | 회사 스킬 찾기의 503 | `wireSkills`(`projectGoals.js:906`)도 이름 목록을 못 읽으면 503 `names` 로 끝나 회사 스킬까지 보이지 않는다. 스펙은 이 거절을 바깥 찾기에만 적었다 | ⚠️ | 이때는 보낼 말만 비우고 회사 스킬은 보인다 |
| B4-3 | 낡은 문서 | design 머리말의 스펙 목록에 `agent-browser` · `room-rules` · `thread-to-project` 가 없다. design 6과 data-model 4절은 칩에 id 만 있다고 한다. tasks 5.2는 끝난 일이고 없는 항목(「PO 가 고를 것」 5)을 가리킨다 | ⚠️ | 목록을 채우고 `apply` 예외를 적고 5.2를 닫는다 |
| B4-4 | 남은 확인 | tasks 5.3~5.5: 실제 모델과 실제 GitHub 로 돌려 보지 못했다. PP-I-04 는 실패, PP-I-30 · 31 은 결과가 없다 | ⚠️ | 원칙은 모든 프로젝트 대화가 읽으므로 병합 전에 시험을 끝내고 결과를 남긴다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-26 15:40 · 단계 all · 모델 opus · 128초 · docs=9f91ed0714c04c39 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
