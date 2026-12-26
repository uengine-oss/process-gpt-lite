# 검증 — project-goals-alignment (2026-12-26 10:52 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개 · design · tasks를 관련 기존 스펙(`project-room` · `chat-artifacts` · `folder-from-github` · `llm-usage-tags`)과 구현 코드에 대어 보았다. 뜻은 모델이 읽고, 주인 권한은 서버가 확인하며, 쓰기는 DB 잠금 안에서 한다.
가장 중요한 지적은 다섯이다: `project-room`의 마일스톤 자리 요구와 충돌, 회사 이름 막기에서 스펙과 설계 · 코드가 반대, 사람별 · 회사별 상한 없음, 설치 문서에 `PRO_GOALS_OUTSIDE` 없음, design의 필수 그림 · ADR 형식 없음.
시험은 실행하지 않았고 문서와 코드만 읽었다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 회사 이름 막기: 스펙은 「회사의 표시 이름은 견주지 않는다」, 설계는 회사 이름이 들면 400. 코드도 요금제의 회사 이름과 조직도 맨 위 이름을 견준다. 이름 목록을 못 읽을 때의 503도 스펙에 없다 | 델타 `project-goals` 「바깥에서 찾는 것은 주인이 보낼 말을 보고 눌렀을 때만…」 ↔ `design.md` D12 · `server/lib/projectGoals.js:794-804` | ❌ | 스펙을 「표시 이름도 견준다」로 고치고 503 `names`와 시나리오를 더한다 |
| A1-2 | 「서버의 답에도 퍼센트가 없다」는 단위가 `%`인 KPI와 부딪칠 수 있다(KPI는 숫자와 단위를 그대로 보인다) | 델타 `project-goals` GOU-U-03 시나리오 ↔ 「목표는 줄 하나 · 마일스톤 하나에…」 | ⚠️ | 「진척 퍼센트가 없다. KPI의 단위는 예외」로 좁힌다 |
| A1-3 | proposal은 「멈춘 관점」에 추천, 스펙은 모자란 모든 줄에 추천 | `proposal.md` What Changes ↔ 「모자란 줄에는 회사 스킬을 먼저 추천한다」, D11에 까닭 있음 | ⚠️ | proposal 문구를 맞춘다 |
| A2-1 | 요구마다 시나리오가 있다. 빈 상태 · 모델 실패 · 권한 없음 · 두 번 되돌리기 · 동시 수정(409)도 다룬다 | 델타 `project-goals` 전체 | ✅ | — |
| A2-2 | Why는 「대화가 길어지면 방향이 흐려진다」인데, 정한 목표를 채팅 에이전트에 주는 요구가 없다. 코드도 턴 뒤 갱신에서만 목표를 쓴다 | `proposal.md` Why, `server/lib/agent.js:472` | ⚠️ | 「범위 밖」에 까닭을 적거나 다음 change로 남긴다 |
| A2-3 | 이를 단계 · 체크 문장 고치기, 초안 치우기는 화면에 없고 API로만 된다 | 델타에 명시, design 「아직 없는 것」 · PO 6번 | ⚠️ | 다음 change로 이어 적는다 |
| A3-1 | 사람별 · 회사별 상한이 없다. skillsmp는 로그인 없이 분당 10 · 하루 50이라 한 사람이 서버 전체 몫을 다 쓸 수 있다. 질문 · 초안(최대 150초)도 되풀이해 부를 수 있다 | `openspec/config.yaml` 설계 원칙, `research/03-skill-directories.md:12`, `skillFinder.js`(10분 기억뿐), `routes/projectGoals.js` | ❌ | 바깥 찾기와 모델 호출에 사람별 · 회사별 상한을 DB나 Redis로 두고, 429 안내와 시나리오를 더한다 |
| A3-2 | `PRO_GOALS_OUTSIDE`가 `server/.env.example`에만 있다. Compose가 넘기지 않아 `.env`에 적는 것만으로는 끌 수 없다 | `server/.env.example:183-185`, `install/`에 없음(비교: `install/docker-compose.yml:463`의 `PRO_FOLDERS_IMPORT`) | ❌ | `install/README.md` 표 · `docker-compose.yml` · `install/.env.example`에 기본값과 함께 넣는다 |
| A3-3 | 메일은 주인만 여는데, 메일 본문 인용(160자까지)은 함께하는 사람에게도 간다. 스펙은 인용을 누가 보는지 말하지 않는다 | 델타 「턴이 끝나면 AI 는…」 근거 열기, `projectGoals.js` `viewSet`, `WireChecks.vue:61-64` | ⚠️ | 함께하는 사람에게는 메일 인용을 빼거나, 보인다고 스펙에 적는다 |
| A3-4 | 「동시에 두 번 열어도 모델은 한 번」은 한 프로세스 안에서만 맞다. 다른 서버면 두 번 부를 수 있다(저장은 하나만 남음) | PG-I-05 ↔ `projectGoals.js:528,649`(메모리 Map) | ⚠️ | 「한 서버에서」로 좁히거나 DB 임대로 막는다 |
| A3-5 | 휴대폰 · 자판 · 밤 테마 · 영어 요구가 있다 | 「휴대폰 · 자판 · 밤 테마…」, 「영문판에서는…」 | ✅ | — |
| A4-1 | 기존 스펙은 마일스톤을 「프로젝트 원칙」 **바로 아래**에 둔다. 새 순서는 원칙 → 목표 → 마일스톤인데 `project-room` 델타가 없다 | `project-room` 「프로젝트 마일스톤 — 패널에 주요 날짜와 마감을 날짜순으로 보여 준다」(734행) ↔ 델타 `chat-artifacts` · `project-goals` | ❌ | `project-room`의 그 요구를 MODIFIED로 넣어 자리를 고친다 |
| A4-2 | MODIFIED 델타가 원래 불릿과 시나리오 F-PPF-01~09 · PPF-U를 모두 옮겼다. 1440×800에서 원칙이 접힌다는 변화도 적었다 | `chat-artifacts` 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고…」 | ✅ | — |
| A4-3 | `/blob/…` 주소를 기존은 저장소로, 새 요구는 폴더로 읽는다. `subfolder: true`일 때만이라 충돌은 아니다 | `folder-from-github` 「「새 폴더」에 GitHub 주소를…」 ↔ 「저장소의 폴더 하나만 가져올 수 있다」 | ✅ | — |
| A4-4 | 프로젝트 꼬리표 요구는 계획 · 마일스톤 갱신만 예로 든다. 일반 문장이 목표 호출도 덮는다 | `llm-usage-tags` 「프로젝트 방 안의 일은 그 프로젝트 꼬리표를 단다」 | ⚠️ | 예에 「목표」를 더한다 |
| A4-5 | 스펙에 파일 경로와 내부 저장 이름(`content.projectGoals`, `rules.json`, SQL 096)이 있고, proposal에 Capabilities · Impact가 없다 | `config.yaml` rules.specs, `spec-driven-lite/schema.yaml` proposal | ⚠️ | 저장 세부는 design으로 옮기고 proposal에 두 절을 더한다 |
| A5 | 열린 다른 change가 없다 | `openspec/changes/*/proposal.md` 검색 결과 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 가져오기는 있는 GitHub 가져오기에 하위 폴더만 더했고, 회사 스킬 목록 · 방 읽기 · 스킬 묶음도 다시 쓴다 | `folders/gitImport.js`, `folders/skills.js`, `projectMilestones.js` 내보내기 | ✅ | — |
| B1-2 | 행 저장 · 기록 · 되돌리기 · 칩 갱신을 마일스톤과 거의 같은 꼴로 다시 썼다 | `projectGoals.js:476-511,749-782` ↔ `projectMilestones.js:307-321,588-596,716-744` | ⚠️ | 공통 모듈로 뽑거나 따로 둔 까닭을 「위임 판단」으로 적는다 |
| B1-3 | 관점 · 목표 · KPI를 가진 회사 전략 그래프가 이미 있는데 design과 조사 04에 언급이 없다. 본판을 찾아본 기록도 없다 | `server/lib/strategy/graph.js`, `024_agentic_bpm.sql` `pro_strategy_objectives`. BSC 집계는 proposal 「범위 밖」 | ⚠️ | 쓰지 않은 까닭(회사 단위 · 단계와 근거 없음)과 본판 확인 결과를 적는다 |
| B2 | 목표 · 원칙 · 마일스톤 행이 섞이지 않고, 마일스톤은 id로 잇기만 한다. 자리 충돌은 A4-1 | PG-I-09, `projectGoals.js:466`, D1 · D8 | ✅ | — |
| B3-1 | 필수인 classDiagram · sequenceDiagram이 없다. 외부 서비스와 환경 설정이 늘었는데 배포 그림도 없다. ADR 머리말 · Context · Goals / Non-Goals · Risks · 결과 절도 없다 | `design.md`(flowchart 하나) ↔ `config.yaml` rules.design, `schema.yaml` design | ❌ | 형식에 맞춰 다시 쓰고, 배포 그림에 skillsmp · GitHub API · raw를 넣는다 |
| B3-2 | 여러 서버 절에 「기억에 남겨야 하는 것은 없다(30초 캐시뿐)」이라 했으나 실패 뒤 쉬기 · 찾는 중 · 바깥 찾기 10분 기억도 메모리에 있다 | `design.md` 「여러 사용자 · 여러 서버」 ↔ `projectGoals.js:525-528`, `skillFinder.js:128` | ⚠️ | 스펙처럼 셋을 적고 서버를 늘릴 때의 영향을 쓴다 |
| B3-3 | 사람 말의 뜻을 정규식 · 낱말로 읽는 코드를 찾지 못했다. 이름 막기와 라이선스 표는 글자 대조다 | `projectGoals.js`, `skillFinder.js`, `src/goals.js` 검색 | ✅ | — |
| B3-4 | 바꾸는 길은 모두 서버가 주인인지 확인하고, 모르는 사람은 404다 | `projectGoals.js:513-521`, PG-I-03 | ✅ | — |
| B4-1 | 「마일스톤의 읽는 사람 · 방 잠금을 재사용」이라 했으나, 코드는 둘 다 따로 만들었다(마일스톤은 메모리 줄, 목표는 DB 잠금) | `design.md` 「재사용한 것」 ↔ `projectGoals.js:476,513`, `projectMilestones.js:349,599` | ⚠️ | 문장을 실제에 맞추고 DB 잠금을 고른 까닭을 적는다 |
| B4-2 | 운영에 적용할 SQL 096이 있는데 `deploy.json`이 없다. 색인이 없어도 동작한다 | change 폴더 목록, `tasks.md` 2 · 3절, 비교: `archive/2026-12-25-process-board-first-workitem-view/deploy.json` | ⚠️ | `deploy.json`에 096과 verify를 적는다 |
| B4-3 | 실제 모델 · 실제 바깥 디렉터리로 확인하지 못했다고 밝혔다 | `tasks.md` 3절, design 「아직 없는 것」 | ⚠️ | 병합 전에 한 번 돌리고 초안 시간을 적는다 |

## 고칠 것
1. **A1-1** 회사 표시 이름 막기와 503을 스펙에 맞춰 적는다.
2. **A3-1** 바깥 찾기와 모델 호출에 사람별 · 회사별 상한과 안내를 둔다.
3. **A3-2** `PRO_GOALS_OUTSIDE`를 설치 설명서 · Compose · `install/.env.example`에 넣는다.
4. **A4-1** `project-room`의 마일스톤 자리 요구를 MODIFIED 델타로 고친다.
5. **B3-1** design을 ADR 형식으로 쓰고 classDiagram · sequenceDiagram · 배포 그림을 넣는다.

## 사람에게 물을 것
1. 바깥 스킬 찾기를 운영에서 기본으로 켤까? skillsmp의 이용 약관을 확인하지 못했다(`research/03-skill-directories.md:17`, design 「PO 가 고를 것」 5번).
   - (가) 지금처럼 켠다. 주인이 누를 때만 나간다.
   - (나) 약관을 확인할 때까지 끄고, 회사가 켠 곳에서만 쓴다.
   - (다) skillsmp는 빼고 GitHub 검색만 켠다.

판정: 고칠 것 5 · 물을 것 1

<!-- spec-check · 2026-12-26 10:52 · 단계 all · 모델 opus · 138초 · docs=4926c57396a11600 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
