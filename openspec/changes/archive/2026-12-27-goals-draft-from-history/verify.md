# 검증 — goals-draft-from-history (2026-12-27 15:42 · 단계 A+B)

## 요약
proposal · 델타 3개 · design · tasks 를 기존 스펙, 서버 · 화면 코드, 스킬 프롬프트와 대조했다. 읽기만 했고 시험은 돌리지 않았다.
모순이나 원칙 위반(❌)은 찾지 못했다. 앞 검증의 ❌ 둘(폴더 파일의 「원문 보기」, 원칙의 목적을 쓰는 규칙)은 스펙과 프롬프트에 반영되어 있다.
남은 주의 가운데 큰 것은 셋이다. 「이렇게 이해했어요」에서 고친 글이 창을 닫으면 사라진다. 크기를 모르는 파일은 20MB 한도를 지나간다. 문서 변환을 앱 서버에서 한다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | API 교체 · 409 `purpose_changed` · 원칙의 목적 · `goals_draft` 를 proposal 과 델타가 같게 말한다 | proposal 「What Changes」 · 「Impact」, 델타 셋 | ✅ | 없음 |
| A1-2 | proposal 은 `PUT` 의 새 필드로 `purposeWas` 만 적고, 함께 받는 `purpose` 를 빠뜨렸다 | proposal 「Impact」, `server/routes/projectGoals.js:17`, `server/lib/projectGoals.js:754` | ⚠️ | Impact 에 `purpose` 를 더한다 |
| A2-1 | 실패 · 창 닫기 · 두 번 누르기 · 동시에 · 차례 · 권한 없음 · 자료 없음에 결과와 시나리오가 있다. 멈추는 단추가 없다는 것도 적혀 있다 | ADDED 요구 셋, F-PGO-16~20, PG-J-01~09 | ✅ | 없음 |
| A2-2 | 「이렇게 이해했어요」에서 고치거나 더한 목표는 창을 닫으면 사라진다. 화면은 첫 화면과 질문의 글만 보관하고, 스펙은 이 경우를 말하지 않는다 | ADDED 「첫 초안의 칸마다…」, `src/components/goals/GoalsInterview.vue:83` | ⚠️ | 이 화면의 글도 보관하거나, 남지 않는다고 스펙에 적는다 |
| A2-3 | 보는 사이 근거 메시지가 지워지면 저장이 막히고 창을 닫았다 열어야 한다. 오류 문구에는 그 방법이 없다 | PG-J-08 · F-PGO-20 의 마지막 AND, `server/lib/projectGoals.js:768` | ⚠️ | 문구에 방법을 적거나 화면이 초안을 다시 불러온다 |
| A3-1 | 넣기와 읽기는 서버가 주인만 허락한다(403 · 404). 남의 비공개 메시지 · 카드와 공유받은 파일은 뺀다. 일거리 상태도 주인에게만 준다 | ADDED 「첫 초안은 주인이 볼 수 있는 자료만…」, `server/lib/projectGoals.js:542,622`, `server/lib/browserFiles.js:47`, `server/lib/projectGoalStart.js:46`, `server/routes/projectGoals.js:16` | ✅ | 없음 |
| A3-2 | 횟수 · 시간 제한 · 24시간 정리 · 휴대폰 · 밤 테마 · 영어를 정했다. 새 환경 변수가 없고, SQL 을 먼저 적용하라고 적었다 | ADDED 요구 셋, proposal 「Impact」, `CHANGELOG.md:88-90` | ✅ | 없음 |
| A3-3 | 메시지를 지워도 주제 요약에서 옮긴 구절은 초안에 최대 24시간 남는다. 까닭과 기한이 스펙에 적혀 있다 | MODIFIED 「근거는 메시지를 가리키고…」 | ⚠️ | 그대로 두어도 된다 |
| A4-1 | `project-goals` 의 MODIFIED 6개는 원래 시나리오를 모두 옮겼고, 이름 바꾸기도 RENAMED 로 적었다. 「서버에 남지 않는다」를 바꾼 까닭은 design 에 있다 | `project-goals` 「처음에는 짧은 질문으로 정하고…」 외 5개, design 머리말 · D1 | ✅ | 없음 |
| A4-2 | `project-room` 델타는 원래 시나리오를 옮기고, 「시트에서만 고친다」에 목적 저장의 예외 하나를 더했다 | `project-room` 「프로젝트 계획 — 이 프로젝트의 모든 대화가 먼저 읽는다」 | ✅ | 없음 |
| A4-3 | `goals_draft` 를 일 이름 목록에 더했고 코드의 목록에도 있다. 목표 호출에 프로젝트 꼬리표를 다는 기존 요구와 맞는다 | `llm-usage-tags` 「사람이 지금 부르지 않은 일은…」 · 「프로젝트 방 안의 일은…」, `server/lib/usage.js:47`, `server/lib/projectGoalJobs.js:144,155` | ✅ | 없음 |
| A5 | 열린 다른 change 가 없다 | `openspec/changes/*/proposal.md` 는 이것 하나 | ✅ | 없음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 집기 · 임대 · 살피기가 그림 PDF 쪽 읽기와 닮은 두 번째 코드다. 묶지 않은 까닭이 「위임 판단」으로 있다 | design D1, `server/lib/projectGoalJobs.js:107-171`, `server/lib/pdfPageJobs.js:142-207` | ⚠️ | 공통 모듈로 빼는 일을 작업 보드에 남긴다 |
| B1-2 | 자료 모으기 · 파일 고르기 · 글 뽑기 · 주제 요약 · 횟수 세기는 있던 것을 다시 쓴다 | `material` · `fileCandidates` · `extract` · `topicsOf` · `countCall` 을 부르는 `server/lib/projectGoalStart.js` · `projectGoalJobs.js` | ✅ | 없음 |
| B2 | 목적은 원칙 한 곳에 두고 목표와 한 거래로 쓴다. 대화에서 찾은 초안과 일거리 가운데 무엇을 먼저 보일지도 스펙과 화면이 같다 | design D6, `server/lib/projectGoals.js:756-780`, `server/lib/projectNote.js:959-965`, `src/components/ProjectGoals.vue:60-64` | ✅ | 없음 |
| B3-1 | 문서 변환을 앱 서버에서 한다. 원칙은 작업 파드다. 고르지 않은 까닭과 옮길 기준(8초 넘긴 파일 하루 20개 · 메모리 80%)이 있다 | `openspec/config.yaml` 설계 원칙, design D1, `tasks.md` 2.4 | ⚠️ | 2.4 의 결과로 옮길지 정한다 |
| B3-2 | 사람 · 회사 · 서버의 상한은 있고 전체 상한은 없다. 「위임 판단」으로 까닭이 있다 | design 「여러 사용자 · 여러 대일 때」 | ⚠️ | 그대로 두어도 된다 |
| B3-3 | 사람 말의 뜻을 정규식 · 낱말로 정하는 곳을 찾지 못했다. 인용은 글자와 숫자만 견주고, 실패는 오류의 종류로 가른다 | `server/lib/projectGoalStart.js:88-97`, `server/lib/projectGoalJobs.js:39` | ✅ | 없음 |
| B3-4 | classDiagram · sequenceDiagram(실패와 서버 멈춤 포함) · 「배포 변화 없음」 · 여러 대 절이 있다. 상태는 테이블에 있고 소유는 임대다 | design 「그림」 · 「여러 사용자 · 여러 대일 때」, `server/sql/098_project_goal_jobs.sql` | ✅ | 없음 |
| B4-1 | 「원문 보기」는 대화와 대화방에 올라온 파일에만 약속하고, 폴더 파일은 이름과 구절만 보인다고 적었다. 코드와 같다 | ADDED 「첫 초안의 칸마다…」의 「근거」, `server/lib/projectGoalStart.js:67`, `src/components/goals/ctx.js:31` | ✅ | 없음 |
| B4-2 | 원칙에 목적이 있으면 그것을 쓴다는 규칙이 스펙과 두 언어의 프롬프트에서 같다 | ADDED 「첫 초안의 칸마다…」의 「목적」, `skills/project-goals/prompts/start.md:8`, `start-en.md:8` | ✅ | 없음 |
| B4-3 | 원칙에 목적이 있어도 모델이 인용을 잘못 옮기면 칸이 비고 다시 묻는다. 스펙은 「둘 다 자료에 없을 때만 비우고 묻는다」고 한다. 서버는 원칙의 목적을 이미 알고 있다 | 같은 요구, `server/lib/projectGoalStart.js:98,115,137` | ⚠️ | 목적 칸이 비면 서버가 원칙의 목적으로 채운다 |
| B4-4 | 크기가 적히지 않은 파일은 0으로 쳐서 20MB 한도를 지나고, 읽은 뒤에도 크기를 보지 않는다. 그런 카드가 실제로 있는지는 확인 못 함 | ADDED 「첫 초안은 주인이 볼 수 있는 자료만…」, `server/lib/browserFiles.js:54,78`, `server/lib/projectGoalStart.js:37,51` | ⚠️ | 글로 바꾸기 전에 실제 바이트 수를 본다 |
| B4-5 | 같은 프로젝트에 동시에 넣으면 일은 하나지만 횟수는 요청마다 셀 수 있다. 세는 일이 행을 넣기보다 앞이다. 스펙은 돌고 있는 일을 다시 여는 것은 세지 않는다고 한다 | MODIFIED 「비싼 호출과 바깥 찾기는…」, `server/lib/projectGoalJobs.js:91-97` | ⚠️ | 동시에 누른 때는 예외라고 스펙에 적거나, 넣지 못한 쪽의 횟수를 되돌린다 |
| B4-6 | 임대 60초, 사람 2 · 회사 12, 120초 · 240초, 자료의 한도가 스펙과 코드 · 스킬에서 같다 | `server/lib/projectGoalJobs.js:22`, `skills/project-goals/rules.json:11` | ✅ | 없음 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-27 15:42 · 단계 all · 모델 opus · 109초 · docs=36114c760b1a577a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
