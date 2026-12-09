# 검증 — skill-fork-lifecycle (2026-12-10 01:18 · 단계 A+B)

## 요약
proposal · 스펙 델타(`skill-lifecycle`, ADDED 7개 요구) · design · tasks와 구현 코드(`skillForks.js` · `skillMention.js` · `pickCommit.js` · `routes/folders.js` · `mcp/folders.js` · `agent.js` · `work.js` · SQL 080)를 기존 스펙 `variation-seats` · `local-agents` · `template-folders` · `project-room`과 견주어 읽었다. 꼭 고쳐야 할 모순 · 원칙 위반은 찾지 못했다. design 안의 API 경로가 두 가지로 적혀 있고, 결과물 요청 갱신이 조건부가 아니며, 스킬이 비공개로 바뀌거나 지워진 뒤 기존 fork를 어떻게 하는지가 스펙에 없다. 이 세 가지는 주의(⚠️)로 남긴다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 스펙 일관성 | proposal 「What Changes」 5항목이 스펙의 요구 「내 fork 에 이어서 담는다」 · 「이후 실행은 내 fork」 · 「개선 후보」 · 「파일 단위 반영」 · 「결과물은 허락할 때만」 · 「모델이 판단한다」에 하나씩 이어진다. 위임 판단(예약 작업은 메인, SQL이 없으면 끔)도 스펙 본문에 같은 말로 들어 있다 | ✅ | — |
| A1-2 | 같은 상황에 다른 결과 | 「메인으로 돌아가기」를 누르면 fork는 후보로 남고, 다시 다듬으면 fork를 다시 쓴다. 버리기 · 반영으로 fork가 닫히면 실행 기록도 지운다. 두 요구가 서로 부딪치지 않는다 | ✅ | — |
| A1-3 | 기능이 꺼진 서버의 후보 · 반영 | 「fork 기능은 … 켜진다」는 꺼진 동안에도 후보 · 파일 단위 반영을 쓸 수 있다고 한다. 그런데 꺼지는 경우에는 git 공급자 모드도 들어 있고, 공급자 모드에서 Lite의 일괄 반영 · picks가 스킬 폴더에 도는지는 문서에 없다 | ⚠️ 확인 못 함 | 공급자 모드에서 「개선 후보」 탭과 picks를 보여 주는지, 감추는지 한 줄로 적는다 |
| A2-1 | 실패 · 빈 상태 · 동시성 · 두 번 | SFL-U-02(동시에 만들기), U-03(진행 중), U-11(실패 · 멈춤), U-16(카드 한 번만), 「이번에는 바뀐 파일이 없어요」, SFL-U-13(SQL 없음) | ✅ | — |
| A2-2 | 권한 없음 시나리오 | SFL-U-04(남이 「메인으로 돌아가기」 → 403), U-08(반영 권한 403 · 후보 밖 경로 400), U-09 · U-14(결과물 403), U-12(인계 409), U-17(남의 fork 버리기 403) | ✅ | — |
| A2-3 | 스킬이 비공개로 바뀌거나 지워진 뒤의 기존 fork | 묻는 카드에는 409 `skill_gone`이 있다. 하지만 이미 사용 중인 fork의 턴 안내 · 후보는 어떻게 되는지 요구가 없다. 코드의 `inUse`는 역할을 보지 않아 안내를 계속 붙이고, 읽기에서만 거절된다 | ⚠️ | 「스킬을 더 쓸 수 없게 되면 턴 안내를 붙이지 않는다(fork · 후보는 남음)」 시나리오를 더한다 |
| A3-1 | 권한 · 개인정보 | 결과물은 기본 숨김이고 후보 단위로 허락한다. 서버가 읽을 때마다 확인한다. 폴더에 든 파일은 검토자 자신의 권한으로만 연다(사용자 결정 (b)). 비공개 카드는 빼고, 본문은 복사하지 않는다 | ✅ | — |
| A3-2 | 여러 대 · 상한 · 정리 · 설정 | 부분 유일 색인, 실행 기록은 fork가 닫히면 지운다. 상한은 `maxSkills` 24 · `maxForksInTurn` 10 · `maxRuns` 20 · picks 200 · 답 앞 1500자. 새 환경 변수는 없고 기준은 스킬 팩에 있다. 휴대폰 390 · 밤 테마는 F-SFL-07 | ✅ | — |
| A4-1 | `variation-seats` 「변형의 작업본은 한 번에 한 곳에만 있다」 · 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에 한다」 | fork는 같은 자리 규칙을 따른다. 진행 중이면 기다리지 않고 알린다(409 `fork_busy`). 반영은 작업본이 돌아온 뒤에 한다고 인용했다 | ✅ | — |
| A4-2 | `variation-seats` Purpose 「공유 폴더의 변형은 사람 × 일마다 하나」 | fork는 「사람 × 스킬마다 하나」로 여러 일을 쌓는다. 새 능력이 정한 예외인데, 기존 스펙에는 이 예외가 적혀 있지 않다 | ⚠️ | 아카이브할 때 `variation-seats` Purpose에 「스킬의 내 fork 는 사람 × 스킬마다 하나(스펙 skill-lifecycle)」라고 한 줄 더한다 |
| A4-3 | `local-agents` 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」(main) · 「에이전트가 고친 스킬은 스킬의 반영 요청으로」 | 내 PC 실행은 지금처럼 main을 받는다고 명시했다. 내 PC 노하우는 「내 PC 노하우」 후보로 같은 목록에 보인다. 충돌 없음 | ✅ | — |
| A4-4 | `project-room` 「누가 무엇을 하나 — 포크 · 병합 요청 · 병합 · 버리기」 | 「포크하기」와 낱말이 겹친다. 띠의 설명 문구로 구분하고 `source.skill_fork` 키도 따로 둔다(design 「선택하지 않은 재사용」) | ✅ | — |
| A4-5 | MODIFIED 델타 | 「Modified Capabilities 없음」이라고 까닭과 함께 적었다. Grep 결과 채팅의 스킬 고치기를 정한 기존 요구가 없다(`template-folders` · `local-agents`에만 「반영 요청」이 있음) | ✅ | — |
| A5-1 | 열린 change `edge-step-condition` | 그 change는 프로세스 지도의 간선 · 단계 조건(ontology)을 다룬다. 스킬 · 폴더 · `folder_read` · 반영과 겹치지 않는다 | ✅ | — |
| A5-2 | 열린 PR #256 · #248 | proposal 「확인」과 design 「Risks」에 겹치는 파일과 병합 순서를 적었다 | ⚠️ (위임 판단) | 병합 순서를 정할 때 다시 확인한다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 고른 파일 커밋 재사용 | `server/lib/folders/pickCommit.js`를 템플릿(`templates.js:27,249`)과 스킬 반영(`skillForks.js:450`)이 함께 쓴다. 두 번째 구현이 아니다 | ✅ | — |
| B1-2 | fork 저장 · 반영 · 판정 · 파일 열기 재사용 | 변형(`createVariation`) · `merge.js` · `judge.js` · `skillPack.js` · `openFileCard` · `folder_read`를 다시 쓴다. 새 테이블은 실행 기록 하나뿐이다 | ✅ | — |
| B1-3 | 알림 넣기 | `skillForks.js:479` `notice()`가 `notifications`에 직접 넣는다. `notify.js:237` `notifyUser`와 거의 같은 일이다(`from_user_id` · 언어만 다름) | ⚠️ | `notifyUser`에 `from` · 언어 인자를 더해 함께 쓴다 |
| B1-4 | 판정 스킬 두 개 | `folder-edit-request`(일반 폴더)와 `skill-refine-request`가 같은 종류의 물음을 따로 판정한다. design Non-Goals에 「후속에서 한 스킬로」라고 까닭을 적었다 | ⚠️ (위임 판단) | 후속 change에서 하나로 합친다 |
| B2-1 | 버리기 · 인계 계약 | `discardRule` · `handoverRule`이 기존 경로의 프로젝트 작업본 규칙 자리에 끼어 fork만 좁힌다. 다른 변형의 기존 계약은 그대로다 | ✅ | — |
| B2-2 | 같은 상태를 두 곳에서 | fork 상태는 변형 행과 `source`에만, 후보는 `resource_pull_requests`에만 둔다. 새 후보 테이블을 만들지 않았다 | ✅ | — |
| B2-3 | 결과물 요청 갱신이 조건부가 아님 | `askOutputs`(`skillForks.js:317-324`)는 읽은 뒤 `asks`에 붙인다. 같은 검토자가 두 대에서 동시에 요청하면 열린 요청 두 개와 알림 두 번이 생길 수 있다. design 「여러 사용자」는 「요청은 조건부 한 문장 갱신」이라고 적었다 | ⚠️ | `where not (source->'outputs'->'asks' @> '[{"by":…,"state":"open"}]')` 같은 조건을 더하거나, design 문구를 실제 동작에 맞춘다 |
| B2-4 | 묻는 카드 조회에 회사 조건 없음 | `routes/folders.js:135,143`이 `pro_messages`를 id로만 찾는다. `content.by = 부른 사람`이 막아 주기는 하지만 tenant 조건이 없다 | ⚠️ | `pro_threads.tenant_id`를 조건에 더한다 |
| B3-1 | 사람 말을 정규식으로 읽기 | 새 판정(`skillMention.js`)에는 낱말 · 정규식이 없다. `work.js:52-54`의 `EDIT` · `/스킬|skill/`은 fork 기능이 꺼진 서버에서만 스킬 쪽에 쓰인다(`agent.js:1172` `skills: !ready()`). 일반 폴더 쪽 · `privateSkillFor`(`skills.js:180`) · 스킬 만들기 정규식(`agent.js:1145`)은 남아 있다. design Non-Goals에 까닭과 후속이 적혀 있다 | ⚠️ (위임 판단) | 후속 change(일반 폴더 판정을 모델로)를 작업 보드에 올린다 |
| B3-2 | 구조 신호 | fork 실행 수는 도구 이름과 `line` 인자로 센다(`agent.js:2873`). 뜻이 아니라 구조라 원칙에 맞다 | ✅ | — |
| B3-3 | 권한은 서버가 확인 | 사용 표시 · 버리기 · 결과물 · picks · 묻는 카드 모두 서버가 403 · 404 · 409를 돌려준다(`skillForks.js:86,95,304,315,348,391`, `routes/folders.js:136-145`) | ✅ | — |
| B3-4 | design 형식 · 여러 대 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · 선택하지 않은 안 · 결과 절이 모두 있다. 상태는 DB와 git에, 소유는 유일 색인 · 자리 · 디스크 임대 · 조건부 `update-ref`가 정한다 | ✅ | — |
| B3-5 | 공개 저장소 · 설정 문서 | 시나리오 인물은 가상(가나정밀 · 윤가람 등)이다. 새 환경 변수는 없고, 판정 기준은 스킬 팩 `rules.json`에 있다 | ✅ | — |
| B4-1 | design 안의 API 경로 불일치 | 결정 8의 한 줄은 「담기」를 `POST /api/skills/fork-ask/:messageId`로, 같은 절 아래 줄은 `POST /api/folders/skills/fork-ask/:messageId`로 적었다. 구현은 `/folders/skills/fork-ask/:mid`(`routes/folders.js:130`)다 | ⚠️ | 앞 줄을 `/api/folders/skills/fork-ask/:messageId`로 고친다 |
| B4-2 | 요구 ↔ 설계 대응 | 7개 요구가 결정 1~8에 모두 이어지고, 시험 ID(SFL-U-01~19 · 05b · I-01 · F-SFL-01~07 · E-01)도 tasks와 「결과」에 이어진다. 설계가 요구 밖의 일을 하는 곳은 없다 | ✅ | — |
| B4-3 | tasks 미완 | 4.3(영상)이 아직 열려 있다. 스펙 · 설계 검증과는 관계없다 | ⚠️ | 병합 전에 마친다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 01:18 · 단계 all · 모델 opus · 1174초 · docs=54cb859d5473b944 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
