# 검증 — milestone-trip-reminders (2026-12-17 08:41 · 단계 A+B)

## 요약
proposal · 델타 두 개(project-room ADDED 1, agenda-reminders ADDED 3 · MODIFIED 4) · design · tasks를 읽고, 기존 `agenda-reminders` · `project-room` 스펙과 바뀐 코드(`server/sql/089_milestone_reminders.sql`, `server/lib/agenda/{milestones,projectAccess,lodging,fire,remind,store,trip}.js`, `server/lib/projectMilestones.js`, `server/routes/agenda.js`)를 맞대어 봤습니다. 모순이나 원칙 위반은 찾지 못했습니다. MODIFIED 네 개는 원래 시나리오를 모두 옮겼습니다. 다만 프로젝트 출처가 들어오면서 기존 요구 세 개(「약속은 그 약속의 사람에게만 보인다」 · 「Home의 「다가오는 약속」」 · 「SQL 067을 아직 실행하지 않은…」)는 고치지 않았습니다. 그래서 프로젝트 마일스톤에서 「이건 아니에요」를 누를 때와 089를 실행하기 전의 동작이 스펙에 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 완료와 알림 중지가 서로 맞음 | project-room ADDED 「마일스톤의 용도와 완료를 관리한다」 · agenda MODIFIED 「약속이 바뀌거나 취소되면…」 마지막 문단 | ✅ | — |
| A1-2 | 「이미 지난 알림은 건너뛴다」의 예외(프로젝트는 그날 안에 한 번 보냄)가 ADDED와 MODIFIED에서 같음 | agenda ADDED 「프로젝트에서 정한 날짜를…」 · MODIFIED 「그때가 되면…」 | ✅ | — |
| A1-3 | 시간대를 부르는 말이 서로 다름: 「프로젝트 서버의 시간대」, 「회사의 날짜(기본 Asia/Seoul)」, D-AG-11 「약속의 시간대(회사 기본 서울)」. 코드는 `PRO_TZ` → 서울 | agenda ADDED 「프로젝트에서 정한 날짜를…」 · project-room 「프로젝트 마일스톤 — 패널에…」 | ⚠️ | 「회사 시간대(`PRO_TZ`, 기본 Asia/Seoul)」 한 가지로 맞추기 |
| A1-4 | proposal의 What Changes(재사용 · 개인별 숙소 선호 · 예약은 따로)와 델타가 일치함 | proposal.md | ✅ | — |
| A2-1 | 수정 · 취소 · 휴지통 · 완료 · 되돌리기 · 참여자 이탈 · 두 서버 · 시간대 시나리오가 있음 | agenda ADDED 시나리오 3개 · project-room 시나리오 2개 | ✅ | — |
| A2-2 | 숙소 선호의 저장 · 바꾸기 · 삭제 · 빈 상태 · 허용하지 않는 값(400) 시나리오가 있음 | agenda ADDED 「숙소 선호는 본인이 저장하고 관리한다」 | ✅ | — |
| A2-3 | 프로젝트 마일스톤에서 「이건 아니에요」를 누를 때가 정해지지 않음. 코드(`store.js` `dismiss`)는 사람이 넣은 날짜도 「모델이 잘못 읽음」 피드백(`pro_agenda_feedback`)으로 남기고, 모두 누르면 `dismissed`로 바꿈 | agenda 「Home의 「다가오는 약속」」 · `server/lib/agenda/store.js:276-291` | ⚠️ | 프로젝트 출처는 버튼을 숨기거나 「내 알림만 끄기」로 정하고, 모델 피드백에는 남기지 않기 |
| A2-4 | 함께하는 사람이 완료하려 할 때 응답 코드가 없음(코드는 기존 403 `notYours`) | project-room ADDED 「…그 외의 참여자는 직접 완료할 수 없다」 | ⚠️ | 「403(기존 『누가』 규칙과 같음)」 한 줄 넣기 |
| A3-1 | 089를 실행하기 전의 동작(프로젝트 동기화는 조용히 건너뛰고, 숙소 GET은 null)이 design에만 있고 스펙에는 없음 | design 「배포」 · agenda 「SQL 067을 아직 실행하지 않은 데이터베이스에서도…」 · `fire.js:29-31` | ⚠️ | 067 요구에 「089 전에는 프로젝트 마일스톤 · 숙소 선호만 대기하고, PUT은 503」을 넣기 |
| A3-2 | 숙소 선호 설정 줄의 390px · 밤 테마 · 영어 표시가 정해지지 않음 | agenda 「휴대폰 · 낮과 밤 · 영어 화면」 | ⚠️ | 그 요구의 대상에 숙소 선호 줄과 영어 이름을 더하기 |
| A3-3 | 분당 전체 비교의 비용이 측정되지 않음(design Risks에 적혀 있음) | design 「Risks / Trade-offs」 | ⚠️ | 회사별 프로젝트 수의 상한이나 측정 계획을 적기 |
| A3-4 | 개인정보: 숙소 선호는 회사 · 사용자로 나뉘고 RLS가 켜져 있으며, 허용 목록의 이름 하나만 알아보기에 전달됨 | `089_…sql:14-19` · `trip.js:536` | ✅ | — |
| A4-1 | MODIFIED 네 개가 원래 본문과 시나리오(3 · 10 · 4 · 5개)를 모두 옮기고, 프로젝트 문단과 시나리오만 더함 | `openspec/specs/agenda-reminders/spec.md` 207·235·312·122행 | ✅ | — |
| A4-2 | 「약속은 그 약속의 사람에게만 보인다」는 방 · 메일 출처만 정하고, 프로젝트 출처의 볼 수 있는 범위는 ADDED 요구에만 있음 | agenda 「약속은 그 약속의 사람에게만 보인다」 | ⚠️ | MODIFIED로 「프로젝트 약속은 주인과 수락한 현재 팀원」을 더하기 |
| A4-3 | 「다가오는 약속」의 출처 표시(「「시니어그룹」 대화」 · 「메일 · …」)에 프로젝트가 없음. 코드는 「프로젝트 마일스톤」으로 표시(`store.js:253`) | agenda 「Home의 「다가오는 약속」」 | ⚠️ | MODIFIED로 출처 표시와 「열기」 대상(프로젝트)을 더하기 |
| A4-4 | 패널의 더하기 · 고치기 칸 항목(무엇의 날짜 · 시작 · 끝)과 줄 표시(「마감」)에 종류 · 완료가 더해졌는데 기존 요구는 그대로임(새 요구가 ADDED로만 들어감) | project-room 「프로젝트 마일스톤 — 패널에…」 · 「사람은 방에서 말로, 패널에서 직접…」 | ⚠️ | 두 요구를 MODIFIED로 옮겨 종류 · 완료 칸과 「출장」 · 「완료」 표시를 적기 |
| A4-5 | 권한(주인 · 넣은 사람만 고침, 그 밖은 404)이 기존 「누가」와 같음 | project-room 「사람은 방에서 말로…」 · `projectMilestones.js:682` | ✅ | — |
| A5 | 열린 다른 change가 없음 | `openspec/changes/*/proposal.md`는 이것 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 `pro_agenda_items` · `pro_agenda_reminders` · `pro_agenda_trips`, `slotsFor` · `tripSlots`, 알아보기(`lookOnly`)를 다시 씀. 새로 만든 것은 `source_kind='project'`와 숙소 테이블 하나 | `milestones.js` · `089_…sql` | ✅ | — |
| B1-2 | 받는 사람을 `projectFor`와 같은 조건으로 SQL 뷰에 한 번 더 씀. 위임 판단으로 까닭을 적었고, F-MTR-07로 두 결과를 비교함 | design 2-1 · `pro_current_milestones.people` · `e2e/tests/feature/milestone-trip-reminders.spec.js:343` | ⚠️ | `projectMembers.js`의 `projectFor` 곁에 「뷰도 함께 고칠 것」 주석을 남기기 |
| B1-3 | 마일스톤 저장소는 기존 메모 행(`content.projectMilestones`)을 그대로 쓰고, 새 테이블을 만들지 않음 | `projectMilestones.js:5-8` · 뷰 | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다루지 않음: 메모가 원본이고 agenda 행은 투영임. 발송하거나 읽을 때 `currentRows`가 버전 · 수락 여부를 다시 확인함 | `projectAccess.js` · `fire.js:15` | ✅ | — |
| B2-2 | 주인이 팀에서 빠지면 그 프로젝트의 알림이 모두 멈춤(`projectFor`와 일부러 다르게 함). 위임 판단으로 까닭을 적음 | design 2-1 둘째 문단 | ⚠️ | — (스펙 「프로젝트에서 정한 날짜를…」에도 한 줄 적으면 좋음) |
| B2-3 | 휴지통에 넣은 프로젝트(`kind='project_trash'`)와 완료(`done`)는 뷰의 조건으로 빠지므로 「휴지통」 시나리오를 지킴 | `089_…sql:36-38` · `server/index.js:904` | ✅ | — |
| B3-1 | 뜻을 정규식 · 낱말로 읽지 않음. 정규식은 id · 날짜의 모양만 봄. 출장 분류는 사람이 고르거나 모델(스킬 `project-milestones`의 `kind: trip`)이 정함 | `089_…sql:37` · `skills/project-milestones/SKILL.md:20` | ✅ | — |
| B3-2 | 여러 대: 회사별 advisory 잠금, 고유 인덱스, 「보내기 전에 보낸 것으로 표시」, 실패하면 롤백하고 다음 주기에 다시 함. 상태는 모두 DB에 둠 | `milestones.js:19-39` · design 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B3-3 | 권한을 서버가 확인함: 완료 · 종류 편집은 `mayChange` → 403, 숙소는 `req.user.id`로만 읽고 씀 | `projectMilestones.js:682` · `routes/agenda.js:62-66` | ✅ | — |
| B3-4 | 새 환경 변수가 없음(`PRO_TZ`는 이미 `server/.env.example:17`에 있음). 공개 저장소에 쓰면 안 되는 이름이나 비밀값이 보이지 않음 | `server/.env.example` | ✅ | — |
| B3-5 | design 형식: classDiagram · sequenceDiagram(alt 포함) · 배포 · 여러 대 절이 있음. 머리말의 작업 보드가 `M-…` 꼴이 아니고, 배포 절은 「배포 변화 없음」이라는 문구 대신 「새 서비스는 없다」로 씀 | `openspec/config.yaml:33-34` · design 머리말 | ⚠️ | 작업 보드 번호를 형식에 맞추고 「배포 변화 없음(SQL 089만)」으로 쓰기 |
| B4-1 | 요구와 설계 · 코드가 맞음: 마감은 끝날, 그날 처음 반영하면 한 번 보냄(`remind.js:42`), 날짜가 바뀌면 asked · done만 다시 엶(`milestones.js:80`), 출장이 아닌 종류로 바뀌면 카드를 지움(`:66`), 출장 시작 뒤에는 준비 알림을 보내지 않음(`fire.js:74`) | 위 파일들 | ✅ | — |
| B4-2 | 제목만 바뀌어도 `changed`(「바뀜」) 표시가 켜짐(`edited`는 제목 변경도 포함). 스펙은 「응답 유지」만 말함 | `milestones.js:86` · MODIFIED 「약속이 바뀌거나…」 프로젝트 문단 | ⚠️ | 제목만 바뀐 때 「바뀜」을 붙일지 스펙에 정하거나, 날짜가 바뀐 때만 켜기 |
| B4-3 | 프로젝트 출장 카드는 출장 가지 않는 팀원에게도 감(위임 판단으로 까닭이 적혀 있고, 사람마다 「필요 없어요」를 누를 수 있음) | design 결정 2 · MODIFIED 「출장이 필요해 보이는…」 프로젝트 문단 | ⚠️ | 팀이 클 때 알림이 많아질 수 있음을 Risks에 적기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-17 08:41 · 단계 all · 모델 opus · 162초 · docs=7b6e8035b08da582 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
