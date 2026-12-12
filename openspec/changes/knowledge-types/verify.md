# 검증 — knowledge-types (2026-12-12 22:54 · 단계 A+B)

## 요약
proposal · design(결정 1~14) · 델타 18개(knowledge-types ADDED 11, MODIFIED 17개 스펙)를 읽었습니다. 관련 기존 스펙(skill-lifecycle · folder-skills · folder-refs · local-agents · folder-trash)과 바뀐 코드(`knowledgeType.js` · `skills.js` · `devices.js` · `src/knowledgeType.js`)도 확인했습니다.

요구끼리 크게 부딪치는 곳은 없습니다. 고칠 것은 둘입니다.
- **배포 그림이 없습니다.** 새 환경 변수 `PRO_TYPE_STALE_MS`가 생겼는데, design에 배포 그림(flowchart)이 없습니다. 스키마는 환경 설정이 바뀌면 그림을 꼭 그리라고 합니다.
- **구성원 사본을 다시 맞추는 부하가 design에 없습니다.** 12-12 (나)로 편집자가 main을 자주 쓰게 되었습니다. 그런데 main이 움직일 때마다 앱 서버가 모든 구성원 사본을 곧바로 다시 복사합니다. 이 부하 · 상한 · 동시성이 design에 적혀 있지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 | proposal 「What Changes」 · 「확인할 것」 ↔ knowledge-types 「한 항목의 유형」 · 「등록한 뒤에도 유형을 바꿀 수 있다」 · 「반영 밖의 경로」 | ✅ | 판정 차례(키트 > 스킬 > 지식), 소유자 · 작성자 권한, 쓰는 곳은 조건이 아님, (나) 결정이 서로 맞습니다 |
| A1-2 | 같은 「새 지식 등록」인데 길마다 결과가 다름 | knowledge-types 「끌어다 놓아…」(스킬을 고르면 처음부터 스킬 · 비공개) ↔ 「파일이 나중에 들어오는 등록…」(첫 내용 판정이면 지식에서 온 스킬 · 「구성원」) · 결정 6 `from_knowledge` | ⚠️ | 같은 스킬 폴더라도 놓기로 올리면 편집자가 main에 못 쓰고, GitHub · 내 PC로 올리면 씁니다. 사람에게 물을 것 1 |
| A1-3 | 되돌렸다 다시 바꾸면 규칙이 바뀜 | design 결정 5(처음부터 스킬인 항목도 되돌릴 수 있음) + 결정 4 | ⚠️ | 처음부터 스킬인 항목이 「지식으로 되돌리기 → 스킬로 바꾸기」를 거치면 `from_knowledge`가 붙어 편집자 쓰기 규칙이 됩니다. 작성자만 할 수 있어 권한 빈틈은 아니지만, design Risks에 한 줄 적기 |
| A2-1 | 시나리오와 빠진 흐름 | KT-I-03(동시 색인) · KT-I-11(자리 참) · KT-I-13(거절 · 동시) · KT-I-14 · KT-I-17 · F-KT-08(front matter) · 「업무 키트」 탭 빈 상태 · 미리 보기 닫기 | ✅ | 취소 · 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시 상황이 모두 있습니다 |
| A2-2 | 회사에 공유한 「지식에서 온 스킬」은 지울 길이 없음 | 결정 5(회사 공유는 되돌리지 않음) + 「항목 휴지통 대신 지식으로 되돌리기」 | ⚠️ | 범위 밖으로 까닭과 함께 적혀 있습니다(회사 설치 해제 경로 없음). 후속 change로 넘기기 |
| A3-1 | 권한은 서버가 확인 | `devices.js syncAccess`(스킬이면 push에 `canMerge`) · `service.js fromKnowledge` · 결정 6 `assertMainWrite` | ✅ | — |
| A3-2 | 다국어 · 휴대폰 · 밤 화면 | F-KT-04 · F-KT-06 · F-KT-09 · F-KT-10 | ✅ | — |
| A3-3 | 새 환경 변수 | `PRO_TYPE_STALE_MS` — `server/.env.example:158`, `install/README.md:213` | ✅ | — |
| A3-4 | 회사별 상한 | design 「무게와 상한」(회사별 상한은 후속 change skill-upload-company-cap) | ⚠️ | 위임 판단으로 적혀 있습니다. 후속 change를 작업 보드에 올리기 |
| A4-1 | skill-lifecycle 「메인이 바뀌면 fork 에 메인을 합치고…」 | 계기가 「반영」뿐인데, knowledge-types 「반영 밖의 경로」가 계기를 더함. tasks 6.2b에서 아카이브 때 옮김 | ⚠️ | 까닭이 적혀 있습니다. 아카이브할 때 꼭 옮기기 |
| A4-2 | folder-skills 「같은 이름이면…」(base 139~141줄) | 반영 권한을 「작성자 · 담당자」로만 적어 둠. 지식에서 온 스킬은 편집자도 `canMerge` | ⚠️ | 이 요구를 MODIFIED에 넣거나 괄호를 「반영 권한이 있는 사람(스펙 `knowledge-types`)」으로 고치기 |
| A4-3 | local-agents 「로컬 실행도 서버의 스킬과 프로세스 지도를 쓴다」 | 「스킬 폴더는 읽기만 하는 토큰」은 실행용 스킬 받기 토큰 이야기. 작업본 · 동기화 토큰(`seatAccess` · `syncAccess`)과는 다름 | ✅ | 충돌하지 않습니다 |
| A4-4 | folder-trash · folder-refs · champion-folders · folder-github-sync MODIFIED | 「스킬 폴더는 지우지 않음」과 맞음. refs · 올리기 · 받기는 지식에서 온 스킬만 예외로 둠 | ✅ | — |
| A4-5 | MODIFIED가 원문을 빠짐없이 옮겼나 | skill-lifecycle 세 요구의 시나리오(F-SFL-01 ~ SFL-U-08)를 base와 하나씩 대조 | ✅ | — |
| A5-1 | 열린 다른 change | `openspec/changes/*`에는 knowledge-types뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 씀 | `kit.js matchGlob` · `isSkillMd`, `templates.js`(키트 지정), `skills.js materialize` · `canMerge`, `sending.js takeSlot`, `startSweeper` 틀 | ✅ | 새 테이블 · 새 칸이 없습니다(결정 1) |
| B1-2 | 화면 쪽 glob 비교가 두 벌 | `src/knowledgeType.js:22 matchGlob`이 서버 `kit.js matchGlob`을 옮긴 것. 결정 2 「globRe를 먼저 확인」, KT-U-02 같은 답 시험 | ⚠️ | 위임 판단과 같은 답 시험이 있습니다. `src/folderDrop.js globRe`로 할 수 없었던 까닭을 결과 절에 한 줄 적기 |
| B2-1 | 같은 `kind`에 규칙 두 벌 | `service.js:90 fromKnowledge` 한 곳이 가름. `from_knowledge`는 `knowledgeType.js`에서만 씀(Grep) | ✅ | 판단이 한 곳에 모여 있습니다 |
| B2-2 | 기존 계약 | 결정 6 · API 표(`canMerge` 403) ↔ folder-github-sync · champion-folders MODIFIED | ✅ | — |
| B3-1 | 배포 그림 | 스키마 `schema.yaml:116` · config 34줄 「환경 설정이 바뀌면 flowchart를 반드시 그린다」 ↔ design 「배포」는 글뿐이고 새 `PRO_TYPE_STALE_MS`가 있음 | ❌ | Lite 서버 subgraph에 환경 설정 · `knowledge-types.json`을 표시한 작은 flowchart 더하기 |
| B3-2 | 구성원 사본을 다시 맞추는 무게 · 동시성 | `skills.js refreshMemberCopies` — main이 움직일 때마다 있는 구성원 사본을 모두 `copyTo`(git archive → `rm` → `cp`, 원자적이지 않음)로 앱 서버에서 다시 만듦. 12-12 (나)로 편집자의 저장 · 올리기마다 일어남. design 「무게와 상한」은 유형 바꾸기 때의 사본만 다룸 | ❌ | 구성원 사본은 미리 맞추지 말고 쓸 때 맞추기(`memberSkillsNote`가 이미 main 커밋을 비교함). 아니면 항목별 임대 · 한데 모으기와 상한을 두고, 임시 폴더에 만든 뒤 rename으로 바꾸기. design 여러 대 절에 적기 |
| B3-3 | 메모리 자리 · 임대 | design 「무게와 상한」(올리는 중 자리는 서버 메모리라 「서버 수 × 2」, 늘릴 때 Redis 임대) | ⚠️ | 한계와 확장 방법이 적혀 있습니다(config 60줄 충족) |
| B3-4 | 사람 말을 코드로 읽지 않음 | `memberSkillsNote` — 고르기는 모델이 함. `said.includes('/'+name)`은 `/이름` 꼴(구조)만 봄. `privateSkillFor`(낱말 읽기)는 이 change가 넓히지 않고 PR #6에 넘김(결정 14) | ⚠️ | 기존 위반이 남아 있습니다. PR #6을 따라가기 |
| B3-5 | 공개 저장소 · 이름 | 시나리오 인물 · 회사는 가상(윤가람 · 가나정밀 …), 비밀값 없음 | ✅ | — |
| B4-1 | 설계와 요구의 일치 | 결정 3 ↔ 「파일이 나중에 들어오는 등록」, 결정 4 · 5 ↔ 「유형 바꾸기」, 결정 14 ↔ 「공개 범위 「구성원」」, API 표 ↔ 거절 코드 | ✅ | 결정 13이 14 뒤에 있는 차례만 바로잡기 |

## 고칠 것
1. **B3-1** design 「배포」에 flowchart가 없습니다. 새 환경 변수 `PRO_TYPE_STALE_MS`가 생겼으므로 스키마대로 그림을 그려야 합니다.
2. **B3-2** main이 반영 밖에서 자주 움직입니다(지식에서 온 스킬은 편집자도 바로 씀). 그때마다 앱 서버가 구성원 사본을 모두 곧바로 다시 복사하는데, 이 무게 · 상한 · 동시성이 design에 없습니다. 쓸 때 맞추는 방식이나 항목별 임대 · 상한을 두고, 원자적으로 바꾸는 방식을 정해 적어야 합니다.

## 사람에게 물을 것
1. **「새 지식」으로 올린 스킬 폴더는 놓기로 올리든 GitHub · 내 PC로 올리든 같은 스킬이어야 할까요?**
   - 지금: 놓기로 올리면 「처음부터 스킬」입니다(비공개, 작성자 · 담당자만 main에 씀). GitHub · 내 PC로 올리면 첫 내용 판정으로 「지식에서 온 스킬」이 됩니다(공개 범위 「구성원」, 편집자도 main에 씀).
   - (가) 지금처럼 둡니다. 길에 따라 규칙이 달라도 됩니다.
   - (나) 「새 지식」으로 등록한 것은 모두 「지식에서 온 스킬」로 봅니다. 놓기로 올린 것에도 `from_knowledge`와 「구성원」을 줍니다.
   - (다) 첫 내용 판정으로 생긴 스킬도 「처음부터 스킬」로 봅니다(비공개 · 작성자만).

판정: 고칠 것 2 · 물을 것 1

<!-- spec-check · 2026-12-12 22:54 · 단계 all · 모델 opus · 164초 · docs=d52852eee43ceff5 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
