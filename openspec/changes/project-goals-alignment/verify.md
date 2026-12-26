# 검증 — project-goals-alignment (2026-12-26 15:28 · 단계 A+B)

## 요약
proposal · design · data-model · tasks · deploy.json · 델타 6개를 기존 스펙, 서버 코드, 설치 문서와 대조했다. 읽기만 했고 시험은 실행하지 않았다. 앞선 검증의 ❌ 5개는 모두 고쳐졌다.
가장 중요한 지적은 둘이다. (1) Compose 설치를 업그레이드한 뒤 돌려야 하는 옮기기 스크립트가 설치 문서와 deploy.json에 없다. (2) 기존 `project-room` 요구 하나가 옛 저장 방식(「새 표 · 새 SQL 은 없다」)을 그대로 말해 새 델타와 모순된다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타, 요구끼리 | 모자란 줄의 추천, 회사 미정 프로젝트는 읽기만, 409 `moved_change`가 proposal과 `project-goals` · `project-record` 델타에서 같다 | ✅ | — |
| A1-2 | 시나리오 ID가 다른 뜻으로 두 번 쓰임 | `PGS-I-04`(세 서버에서 동시에 열기 / 두 서버가 함께 센다), `GOU-U-01`(단계 세기 / 확인하면 이를 단계) | ⚠️ | 한쪽에 새 번호를 주고 시험 이름도 맞춘다 |
| A2-1 | 관찰 가능한 결과와 빠진 흐름 | 요구마다 시나리오가 있고 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시(409 `stale`)를 다룬다 | ✅ | — |
| A2-2 | 목표를 끝내는 길이 없음 | data-model `pro_project_goals.state`에는 이룸 · 일부 · 못 이룸이 있다. `projectGoals.js:139`는 있던 값을 옮길 뿐이고, `projectGoalStore.js:235`는 뺀 목표를 `dropped`로만 둔다. 정하는 요구가 없다 | ⚠️ | 요구를 더하거나 「범위 밖」에 까닭을 적는다 |
| A2-3 | 화면에서 못 하는 일 | 이를 단계 · 체크 문장 고치기, 초안 치우기, 새 마일스톤의 이를 단계 정하기. 델타와 design 「PO 가 고를 것」 1번에 적혀 있다 | ⚠️ | 적힌 대로 두고 후속 change로 잇는다 |
| A2-4 | 채팅 에이전트가 목표를 모름 | proposal 「범위 밖」, design Non-Goals에 까닭이 있다 | ⚠️ | 그대로 둔다 |
| A3-1 | 업그레이드 문서 빠짐 | `install/README.md:60`의 `--upgrade`는 SQL을 자동 적용한다. `project-backfill` · `project-move-*` · `project-assign-tenant` · `project-orphans`는 `install/`에 한 번도 나오지 않고 deploy.json에도 SQL만 있다. 차례는 data-model.md 7절에만 있고, `projectBackfill.js:2`는 「저절로 도는 것은 없다」고 한다. 그래서 업그레이드 뒤 기존 프로젝트의 원칙 · 마일스톤은 409 `company_undecided`로 읽기만 된다 | ❌ | `install/README.md`에 업그레이드 뒤 차례(백필 → 회사 정하기 → 옮기기, `--dry-run` 포함)를 적고, `install.sh --upgrade`가 끝에 안내한다. deploy.json에도 스크립트 차례를 적는다 |
| A3-2 | 호출 상한 | `rules.json` `limits`에서 회사별 상한은 `outside`에만 있다. `questions` · `skills`는 사람별뿐이다. 턴 뒤 제안과 자동 초안은 세지 않고 5턴 · 10분 쉬기로만 막는다. `openspec/config.yaml` 원칙은 사람별 · 회사별 · 전체 상한이다 | ⚠️ | `questions` · `skills`에 `company`를 더하거나, 두지 않는 까닭을 design에 적는다 |
| A3-3 | 옛 행에 인용이 30일 남음 | 옮긴 뒤 옛 `note` 행을 30일 보존한다. 그사이 메시지를 지우면 MSS-I-08 「그 말은 기록 어디에도 남아 있지 않다」와 어긋날 수 있다. design Risks는 원칙의 「왜 · 언제」만 다룬다 | ⚠️ | 메시지를 지울 때 옛 행의 인용도 지우거나, Risks와 시나리오에 예외를 적는다 |
| A3-4 | 권한 · 개인정보 · 끄기 설정 · 휴대폰 · 영어 | 메일 구절은 주인에게만 보인다(`forMember`). `GOALS_OUTSIDE`는 `install/README.md:227`과 `.env.example`에 있다. 휴대폰 · 자판 · 밤 테마 · 영어 요구가 있다 | ✅ | — |
| A4-1 | 고치지 않은 기존 요구와 모순 | `project-room` 「습관 · 방식 항목은 「왜 · 언제 쓰나 · 고친 때」를 담는다…」는 `projectNote.tools` · `projectNote.habits`에 담고 「새 표 · 새 SQL 은 없다」고 한다. 델타 `project-record` 「프로젝트의 메타정보는 한 곳에 저장하고…」는 메시지에 적지 못하게 한다(MUST NOT) | ❌ | 이 요구를 `project-room` 델타에 MODIFIED로 더해 저장하는 곳을 새 테이블로 고친다 |
| A4-2 | 옛 표현 | `project-room` 「대화가 아무리 길어도 계획은 휘발되지 않는다」의 「계획의 행에서 직접 읽어」 | ⚠️ | A4-1을 고칠 때 함께 고친다 |
| A4-3 | MODIFIED가 원래 요구를 옮겼는지 | `project-room` 7개, `chat-artifacts` 1개, `llm-usage-tags` 1개는 원래 불릿과 시나리오를 옮겼다 | ✅ | — |
| A4-4 | `folder-from-github` 대조 | 기존 스펙 원문을 이번에 다시 읽지 않아 「확인 못 함」. 앞선 verify에서는 ✅였다 | ⚠️ | 병합 전에 원문과 한 번 대조한다 |
| A4-5 | 약속 알림과의 이어짐 | `agenda-reminders` 「프로젝트에서 정한 날짜를 약속 알림으로 챙긴다」는 현재 마일스톤을 읽는다. 뷰 `pro_current_milestones`가 새 행과 옛 행을 함께 낸다 | ✅ | — |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*/proposal.md`는 이 change 하나뿐이다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장소 안 재사용 | 「GitHub 주소로 폴더 만들기」에는 하위 폴더만 더했다. 회사 스킬 목록 · 스킬 묶음 · 마일스톤 날짜 계산을 다시 쓴다. 잠금 · 기록은 `server/lib/projectStore.js`에 모았고 프로젝트 만들기는 `createProject` 한 곳이다 | ✅ | — |
| B1-2 | Process GPT 본판 재사용 | 본판에서 비슷한 구현을 찾아본 기록을 change 문서에서 찾지 못했다. 회사 전략 그래프를 쓰지 않는 까닭만 design 14에 있다 | ⚠️ | 찾아본 곳과 결과를 design에 한 줄로 적는다 |
| B2 | 같은 상태를 두 곳에서 | 원본은 새 테이블 한 곳이다. 옮기지 않은 프로젝트만 옛 행을 읽고, 두 곳에 함께 쓰지 않는다 | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽는 코드 | 읽은 서버 코드에는 id 꼴 · 라이선스 표 · 이름 글자 대조뿐이다. 한글 낱말 정규식 · `includes` Grep도 결과가 없다 | ✅ | — |
| B3-2 | 권한을 서버가 확인 | `server/routes/projectChanges.js`의 `roomFor(change)`가 주인과 회사를 확인한다 | ✅ | — |
| B3-3 | 오래 걸리는 일의 자리 | 최대 150초(`draftTimeoutMs`)인 초안 호출과 턴 뒤 제안이 작업 파드가 아니라 앱 서버에서 돈다. design은 대기열이 없음과 임대 · 읽은 자리로 복구함을 밝힌다 | ⚠️ | 작업 파드로 보내지 않는 까닭을 config 원칙에 견주어 적는다 |
| B3-4 | design 형식 | ADR 형식이며 classDiagram · sequenceDiagram 2개 · 배포 flowchart · 여러 사용자 절이 있다 | ✅ | — |
| B4-1 | 설계와 요구의 일치 | design 결정 1~14가 델타와 맞고, 테이블 22 · 뷰 2 · 스크립트 10의 수도 맞는다 | ✅ | — |
| B4-2 | tasks 5.2가 낡음 | KPI 더하기만은 이미 고쳐졌다(data-model 11절, SQL 트리거). 가리키는 「PO 가 고를 것」 5번은 design에 없다(4번까지) | ⚠️ | 5.2를 끝낸 것으로 고치고 가리키는 번호를 뺀다 |
| B4-3 | 남은 확인 | tasks 5.3~5.5가 남았다. 실제 모델 · 실제 GitHub로 돌려 보지 못했고, PP-I-04는 실패, PP-I-30 · 31은 결과가 없다 | ⚠️ | 원칙은 모든 프로젝트 대화가 읽으므로 병합 전에 PP-I-04를 풀고 PP-I-30 · 31의 결과를 남긴다 |

## 고칠 것
1. **A3-1** — 기존 설치의 업그레이드 뒤 차례(백필 · 회사 정하기 · 옮기기 스크립트)를 `install/README.md`와 `install.sh --upgrade` 안내, deploy.json에 적는다.
2. **A4-1** — `project-room` 「습관 · 방식 항목은 「왜 · 언제 쓰나 · 고친 때」를 담는다…」를 MODIFIED로 더해 「새 표 · 새 SQL 은 없다」와 `projectNote` 저장 문장을 새 테이블에 맞게 고친다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-26 15:28 · 단계 all · 모델 opus · 179초 · docs=e7a662f63703dc97 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
