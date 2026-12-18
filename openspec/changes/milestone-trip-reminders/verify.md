# 검증 — milestone-trip-reminders (2026-12-18 21:37 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(`agenda-reminders` · `project-room`) · design · tasks를 읽었습니다. 기존 스펙(`agenda-reminders` · `project-room` · `llm-usage-tags`)과 바뀐 코드(`server/lib/agenda/prep.js` · `milestones.js` · `projectAccess.js` · `trip.js` · `store.js`, `server/sql/089_milestone_reminders.sql`, `server/lib/projectMilestones.js`, 스킬 `prep.md`)도 대조했습니다.
- **지난 검증의 지적은 고쳐졌습니다.** `project-room` 두 요구는 MODIFIED로 옮겨졌고, design의 「스킬에 있는 주제」 구절도 정리됐습니다. 「무엇을 준비할지는 모델 · 스킬이 정한다」는 원칙은 코드에서도 지켜집니다.
- **새로 찾은 ❌ 하나:** proposal에 스키마가 「critical」로 정한 Capabilities · Impact 절이 없습니다. 그래서 SQL 089, `PRO_AGENDA_PREP`, 메일 · 대화방 출장 카드의 Home 표시가 「준비」로 바뀌는 것이 proposal에 드러나지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 일반화 · 설정 없음 · 예약 분리가 proposal과 델타에서 같은 말을 함 | proposal What Changes ↔ ADDED 「프로젝트 마일스톤의 준비를 알린다」 | ✅ | — |
| A1-2 | proposal 「해석한 의도」에 「이전에 선택한 숙박 기준을 다음 제안에 활용한다」가 남아 있음. 스펙은 기준 저장을 MUST NOT으로 막음. design 2-2는 이를 위임 판단으로 닫았음 | proposal 「해석한 의도」 ↔ ADDED 요구 · design 2-2 | ⚠️ | 「해석한 의도」를 상식 기준으로 대신한다는 내용으로 고치고, 숙소 기억은 후속 change로 넘긴다고 적음 |
| A1-3 | 시간대 기준을 문서마다 다르게 적음: 「프로젝트 서버의 시간대」, PRO_TZ → 서울, 「회사의 날짜(기본 Asia/Seoul)」 | ADDED 「프로젝트에서 정한 날짜…」 · design 1 · `project-room` 패널 요구 · D-AG-11 | ⚠️ | 「회사 기본 시간대(PRO_TZ, 기본 Asia/Seoul)」로 문구를 통일 |
| A1-4 | 판단 도중 버전이 바뀌면 결과를 버림. 버전에는 날짜도 들어가므로, 날짜만 바뀌어도 다시 판단하고 시도 횟수가 하나 줄어듦 | design 「여러 대일 때」 · `prep.js:94` ↔ 스펙 「날짜만 바뀌면 다시 판단하지 않는다」 | ⚠️ | 드문 경합에서 생기는 예외라고 스펙이나 design에 한 줄 명시 |
| A2-1 | 취소 · 삭제 · 휴지통 · 완료, 참여자 이탈, 두 서버, 판단 실패, 준비 없음, 개인 응답 시나리오가 있음. 휴지통은 `kind='project_trash'`라 뷰에서 빠짐 | ADDED 시나리오 · `089:36` · `roomTrash.js:7` | ✅ | — |
| A2-2 | 이름을 바꾼 뒤 재판단이 세 번 모두 실패하면 옛 카드(옛 이름 · 항목)가 그대로 남음. 스펙에는 이 경우가 없음 | `milestones.js:77` · ADDED 「…준비를 알린다」 | ⚠️ | 「옛 카드 유지」인지 「닫음」인지 한 줄로 명시 |
| A2-3 | 숙소가 아닌 항목의 알아보기가 스펙에 없음: 대화 이름(코드는 「<항목> 알아보기 · …」), 결과 형식, 찾을 것이 없을 때의 409 `no_look`. 스펙에는 「숙소 알아보기」 · 「숙소 3~5곳」만 있음 | MODIFIED 「「출장 준비」에 답하면 알림을 멈춘다」 · `trip.js:601-602` | ⚠️ | 일반 항목의 대화 이름과 「결과 형식은 프롬프트가 정한다」를 명시 |
| A2-4 | 프로젝트 마일스톤에서 「이건 아니에요」를 누를 때의 동작이 정해지지 않음. 코드는 「모델이 잘못 읽음」 피드백을 남기고, 모두 누르면 `dismissed`로 바꿈. 그런데 패널에는 그대로 남음 | `store.js:276-286` ↔ 기존 「Home의 「다가오는 약속」」 | ⚠️ | 프로젝트 출처에서 「이건 아니에요」를 숨길지, 「내 알림만 끄기」로 정할지 명시 |
| A3-1 | 권한: 완료와 다시 열기를 서버가 확인함(주인 · 넣은 사람만). AI는 완료를 바꾸지 못함 | `projectMilestones.js:188 · 682` `mayChange` | ✅ | — |
| A3-2 | 다국어: 카드 이름 · 항목은 주인의 언어로 한 번 씀. 「알림은 받는 사람의 언어로」 · 영어 화면 요구와 다름. design Risks에 트레이드오프로 적혀 있음 | design Risks ↔ 「그때가 되면…」 · 「휴대폰 · 낮과 밤 · 영어 화면」 | ⚠️ | 스펙 요구에도 예외로 명시 |
| A3-3 | 운영 설정 `PRO_AGENDA_PREP`의 기본값과 설명이 있음 | `server/.env.example:465` | ✅ | — |
| A3-4 | 모델 비용 상한: 서버마다 판단 3개씩, 세 번까지, 지난 마일스톤 제외 | `prep.js` `claim` · design 「여러 대일 때」 | ✅ | — |
| A3-5 | 스펙 본문에 구현 세부(「1분 주기 동기화의 트랜잭션 밖」)가 들어 있음 | ADDED 「…준비를 알린다」 · config rules.specs | ⚠️ | 「저장을 막지 않고 백그라운드에서」처럼 관찰할 수 있는 말로 바꿈 |
| A4-1 | MODIFIED 5개(agenda 3 · project-room 2)가 원래 요구의 본문과 시나리오를 빠짐없이 옮김 | 기존 `agenda-reminders` 122–339행 · `project-room` 728–882행 ↔ 델타 | ✅ | — |
| A4-2 | 메일 · 대화방 출장 알림 카드의 Home 표시가 「출장 준비」에서 「준비」로 바뀜. 기존 계약이 바뀌는데 proposal에는 언급이 없음 | MODIFIED 「출장이 필요해 보이는 약속에는…」 | ⚠️ | proposal에 적음(고칠 것 1과 함께) |
| A4-3 | 준비 판단 호출에 `project:` 꼬리표를 붙일지 정하지 않음. 지금은 `agenda_tick`만 이어받음 | `llm-usage-tags` 「프로젝트 방 안의 일은 그 프로젝트 꼬리표를 단다」 | ⚠️ | 붙일지 말지 정해 design에 적음 |
| A5-1 | 열린 다른 change가 없음 | `openspec/changes/*`(archive 제외) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 카드 · 알림 칸 · 읽기 전용 알아보기를 기존 출장 준비에서 다시 씀(두 번째 구현 없음) | `trip.js` `askLabelOf` · `tripSlots` · `ask`, `pro_agenda_trips` | ✅ | — |
| B1-2 | 받는 사람 범위를 `projectFor`와 따로 SQL 뷰에 다시 씀. 주인이 팀에서 빠질 때의 동작은 의도적으로 다르게 함 | `089` `pro_current_milestones.people` ↔ `projectMembers.js` · design 2-1(위임 판단, F-MTR-07) | ⚠️ | 두 규칙이 같은지 비교하는 시험을 계속 둠 |
| B2-1 | 원본은 최신 메모 하나이고 큐 행은 사본임. 읽을 때와 보낼 때 버전 · 수락 여부를 다시 확인함 | `projectAccess.js` `currentRows` | ✅ | — |
| B2-2 | 「이건 아니에요」 피드백(`not_a_plan`)이 사람이 넣은 마일스톤에도 남음. 모델 읽기 품질 자료가 섞임 | `store.js:284` | ⚠️ | A2-4와 함께 정리 |
| B3-1 | 뜻을 코드로 판단하지 않음: 준비 여부 · 항목은 모델이 정하고, 서버는 boolean · 글자 수 · 개수만 확인함. 뷰의 정규식은 id · 날짜 형식(구조)에만 씀. 이 change에서 낱말 판정 코드를 찾지 못함 | `prep.js:37-45` · `089:37` · `prep.md` | ✅ | — |
| B3-2 | 여러 대: 회사별 advisory lock, `skip locked` 선점, 10분 뒤 회수, 버전 조건부 저장 | `milestones.js:25` · `prep.js:50-94` | ✅ | — |
| B3-3 | design 형식: class · sequence 그림과 여러 대 절이 있음. 다만 「배포 변화 없음」이라는 문구와 `PRO_AGENDA_PREP`가 배포 절에 없음. classDiagram의 `ProjectMilestones.complete()`는 코드에 없음(완료는 `editItem` 경유) | design 「배포」 · 「구조」 | ⚠️ | 배포 절에 「배포 변화 없음(SQL 089 · 설정 하나)」을 적고, 그림을 실제 함수에 맞춤 |
| B3-4 | 알아보기 브라우저가 앱 서버 안에서 돔(기존 방식). 일반화와 팀원별 카드로 실행 수가 늘 수 있는데, 사람별 · 회사별 상한 · 줄을 design에 적지 않음 | `browser.js:1590` · config 설계 원칙 | ⚠️ | 「여러 대일 때」에 기존 브라우저 상한을 따른다는 것과 늘어날 몫을 한 줄로 적음 |
| B3-5 | 분당 동기화 비용(회사의 모든 프로젝트를 비교)을 측정하지 않음. Risks에 적혀 있음 | design Risks | ⚠️ | 운영 전에 프로젝트 수별 측정 |
| B4-1 | 요구가 설계에 모두 반영됨: 백그라운드 판단, 세 번 재시도, 지난 마일스톤 제외, 이름 변경 시 재판단, 날짜 변경 시 다시 열기, 새 팀원의 카드(참여자 변경 → `cardFor`) | design 2 · `milestones.js:33 · 89-94` ↔ 델타 | ✅ | — |

## 고칠 것
1. proposal에 스키마(`openspec/schemas/spec-driven-lite/schema.yaml` proposal 절)가 「critical」로 정한 **Capabilities**(수정: `agenda-reminders` · `project-room`)와 **Impact** 절이 없습니다. Impact에는 다음을 적어야 합니다.
   - SQL 089(`pro_agenda_items.prep` · `pro_agenda_trips.prep` · 뷰)
   - 새 환경 변수 `PRO_AGENDA_PREP`
   - 메일 · 대화방 출장 카드의 Home 표시 변경(「출장 준비」 → 「준비」)
   - 마일스톤 종류 · 완료 편집 API 변경

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-18 21:37 · 단계 all · 모델 opus · 217초 · docs=3ed27cf2f29f6604 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
