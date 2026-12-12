# 검증 — project-start-pick-types (2026-12-13 06:50 · 단계 A+B)

## 요약
다음 문서를 읽었습니다: proposal, 스펙 델타(knowledge-types 추가 1 · 수정 2, skill-lifecycle 수정 1), design.md, tasks.md, record.md, 지난 verify.md. 기존 스펙 `knowledge-types` · `skill-lifecycle` · `template-folders` · `chat-composer`와 대조했고, 코드(`projectPick.js` · `threadFolders.js` · `skillForks.js` · `FolderAttach.vue`)도 확인했습니다.
- **스킬 프로젝트의 결과물 자리:** 지난 세 번 물었던 것입니다. 이제 proposal 「위임 판단」(가)와 design 결정 6-1에 까닭과 고르지 않은 안이 함께 적혀 있어 ⚠️로 내렸습니다.
- **❌는 없습니다.**
- **새로 찾은 것:** 스킬 프로젝트를 시작한 사람이 나중에 그 스킬을 쓸 수 없게 되어도, 그 사람 자신의 턴은 막히지 않습니다. 스펙에 이 경우가 정해져 있지 않습니다(⚠️).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 함 | proposal 「What Changes」 · 「범위 밖」과 델타 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」를 대조함. 목록 · 아이콘 · 유형 고르기 · 같은 연결 · 권한 · 범위 밖이 같음. 결과물 자리 (가)도 proposal과 design 6-1이 같음 | ✅ | — |
| A1-2 | proposal이 델타보다 좁음 | proposal에 함께하는 사람의 턴 규칙과 SKILL.md 안내가 없음(델타 권한 셋째 줄 · 「같은 연결」, design 결정 2 · 6). 「프로젝트에서」는 이번에 proposal 위임 판단 줄에 들어감 | ⚠️ | proposal 「What Changes」에 두 줄 더하기 |
| A1-3 | 같은 상황에 같은 결과 | 처음부터 스킬인 항목을 쓸 수 없는 사람: 새로 시작하면 403(PSP-I-03). 남의 프로젝트에 들어가도 턴이 열리지 않음. 둘 다 `runAccess`를 씀 | ✅ | — |
| A2-1 | 주 흐름 · 빈 상태 · 권한 없음 · 두 번 고르기 · 실패 | 델타의 빈 유형 문구, 「두 번 골라도 항목은 하나」, 「실패할 때」 세 경우. 시나리오 F-PSP-01~04, PSP-I-02~05 | ✅ | — |
| A2-2 | 시작한 뒤 권한이 줄어드는 경우 | 공개 범위가 「비공개」로 바뀌거나 구성원에서 빠지는 경우다. 기존 요구 「스킬의 공개 범위 「구성원」」은 이때 「그 사람의 실행은 더 쓰지 않는다 · fork는 「지금 쓸 수 없어요」」로 정함. 그런데 델타는 스킬 프로젝트를 시작한 사람의 턴을 정하지 않음. 코드 `folderOpenTo`(`threadFolders.js:265`)는 프로젝트 주인의 턴을 확인 없이 통과시킴(지식 프로젝트와 같은 기존 동작) | ⚠️ | 이 경우의 동작을 델타에 한 줄로 정하기(막음 / 그대로 둠 · 위임 판단) |
| A3-1 | 다국어 · 휴대폰 · 밤 화면 · 서버 권한 확인 | 델타에 영어 라벨, 390에서 넘치지 않음, 「서버에서도 확인한다」가 있음. 서버 문구는 `L()`로 두 말(`threadFolders.js:161,167`) | ✅ | — |
| A3-2 | 공개 저장소의 녹화 링크 | proposal 「첨부」에 Google Drive 주소가 있음. 녹화에 실제 데이터가 있는지는 확인 못 함 | ⚠️ | 링크의 공개 범위를 확인하거나 링크 빼기 |
| A3-3 | 여러 사용자 · 상한 | 새 상태가 없고 무거운 일도 늘지 않음(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| A4-1 | MODIFIED 「지식 목록의 탭은 …」 | `knowledge-types/spec.md:179-194`와 대조함. 「유형 표시」 줄만 바뀜. 고르기 목록의 지식 줄에서 낱말 「지식」이 빠지고 역할이 붙는 것은 의도된 변경이고, 나머지와 F-KT-06은 그대로 옮김 | ✅ | — |
| A4-2 | MODIFIED 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」 | `knowledge-types/spec.md:196-244`와 대조함. 203행에 예외 한 문장만 더해졌고, 시나리오 6개는 그대로임 | ✅ | — |
| A4-3 | MODIFIED 「메인 스킬에 개선 후보가 저절로 모인다」 | `skill-lifecycle/spec.md:119-155`와 대조함. 종류 「프로젝트에서」와 PSP-I-04만 더해지고 나머지는 빠짐없이 옮김 | ✅ | — |
| A4-4 | 결과물 자리 (가)와 기존 반영 규칙 | 기존 `skill-lifecycle` 「스킬 주인은 후보 여럿에서 파일 단위로 골라 메인에 반영한다」 덕분에, 후보로 온 프로젝트 변형에서는 결과물을 빼고 스킬 파일만 고를 수 있음. design 6-1의 위임 판단과 맞음 | ⚠️ | 위임 판단으로 둠(사용자가 (나) · (다)를 고르면 후속 change) |
| A4-5 | 업무 키트 연결 · 「내 PC」 안내 | `template-folders` F-TF-05와 F-PSP-02가 같음. 「내 PC」 CLI 안내는 이번에 바꾸지 않았고, 델타와 design Risks에 까닭이 있음 | ⚠️ | 후속 change(위임 판단) |
| A5-1 | 열린 다른 change와 겹침 | `openspec/changes/*`(archive 제외)에 이 change 하나뿐임 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 연결 · 권한 · 항목 만들기를 다시 씀 | `TF.projectFolder`/`folderFrom`(`threadFolders.js:153-181`), `linkProject`, `SK.runAccess`, `SK.ensureSkillFolder`, `TPL.makeWorkspace`를 그대로 씀. `kindOf`(`skillForks.js:256-257`)만 한 갈래 더함. 새 API · 테이블 없음 | ✅ | — |
| B1-2 | 아이콘 · 공개 범위 말을 한 곳에 둠 | `projectPick.js:8`이 `knowledgeType.js`의 `TYPE_ICON` · `audienceOf` · `audienceWord`를 읽음 | ✅ | — |
| B2-1 | 기존 계약과 충돌 없음 | 채팅 붙이기의 400은 그대로임(`threadFolders.js:161`). 프로젝트 변형은 `source.project`이고 fork가 아님. 반영은 `canMerge` · `afterMerge` 그대로 | ✅ | — |
| B2-2 | 화면 판정과 서버 판정이 두 곳에 있음 | 화면은 `skillMayWork`(`projectPick.js:19-23`), 서버는 `access` + `runAccess`. design 결정 2에 「화면이 서버보다 넓은 경우는 없다」와 그 시험 근거가 있음 | ⚠️ | 그대로 두어도 됨 |
| B3-1 | design 형식 | classDiagram, sequenceDiagram 둘(실패 길 포함), 「배포 변화 없음」, 여러 사용자 · 여러 대 절이 모두 있음. 남은 것: ① 결정 기록 번호가 `D-1213-NN` 자리표시 그대로임(4행) ② 결정 9의 「원래 지식에서」가 스펙의 「원래 폴더에서」와 다름(104행) ③ 6-1 제목은 「사용자 답 기다림」인데 proposal은 위임 판단으로 확정함 | ⚠️ | 번호 채우기, 낱말 맞추기, 6-1 제목을 위임 판단으로 정리하기 |
| B3-2 | 사람 말의 뜻을 코드로 읽는지 | `skillNote`는 `folder.kind`만 봄(`threadFolders.js:464-468`). `projectPick.js`는 유형 · 역할 필드로만 거름. `FolderAttach.vue`에는 `includes` · `test` · `match`가 없음. `folderFrom:156`의 정규식은 UUID 꼴을 가리는 구조 판정임 | ✅ | — |
| B3-3 | 여러 사용자 · 여러 대 · 설정 · 서버 권한 | 새 상태 · 환경 변수 없음. `runAccess`는 매 요청 DB에서 봄. 서버가 403으로 거절함(`folderFrom:167`, `folderOpenTo:279`) | ✅ | — |
| B4-1 | 설계와 요구가 맞음 | 델타의 목록 · 아이콘 · 유형 고르기 · 칩 · 같은 연결 · 설치 스킬 열기 · 권한 · SKILL.md 안내 · 지식 막대 「스킬」 · 「프로젝트에서」 · 실패 흐름이 design 결정 1~10과 그림에 하나씩 대응함 | ✅ | — |
| B4-2 | tasks 상태 | 영상 두 편은 record.md 「영상」에 올라 있는데, tasks 3.2는 아직 체크되지 않음. 3.3(PR)도 남음 | ⚠️ | 3.2 체크, 병합 전에 3.3 끝내기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 06:50 · 단계 all · 모델 opus · 90초 · docs=dd349a925b66f0f4 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
