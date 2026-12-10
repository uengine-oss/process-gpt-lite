# 검증 — folders-to-knowledge (2026-12-10 19:06 · 단계 A+B)

## 요약
proposal, 델타 3개(knowledge-naming · top-tabs · folder-skills), design · tasks · 직전 verify.md를 읽었습니다. main 스펙(top-tabs · folder-skills · chat-thread-list)과 바뀐 코드(`names.js` · `work.js` · `threadFolders.js` · `panelApps/service.js`)도 하나씩 맞춰 봤습니다.
- 직전 ❌는 고쳐졌습니다. top-tabs 델타에 빠졌던 산출물 상자 문단과 F-APT-04b가 이제 main 원문과 같습니다.
- 새 ❌는 없습니다.
- 가장 눈에 띄는 것은 영어 지시 한 곳입니다. 한국어는 진짜 하위 폴더 뜻인 「다른 폴더」를 그대로 두었는데, 영어 짝은 「the other knowledge items」로 바뀌었습니다. 영어 글을 지키는 시험이 없어서 생긴 빈틈입니다(⚠️).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 ↔ design | 세 문서가 같은 말을 합니다: proposal 「사람의 말 이해」, knowledge-naming 「사람이 「지식」이라고 해도 「폴더」라고 해도 같은 것으로 알아듣는다」, design 결정 4의 표(판정 2곳 · 후보 확인 1곳 · 회의 도우미는 그대로) | ✅ | — |
| A1-2 | 「줄임말도 모델이 읽는다」와 후보 좁히기 | 요구는 이름 일부 · 줄임말도 모델이 읽는다고 합니다. 하지만 후보는 이름 낱말이 겹치거나 이름 전체 · slug가 말에 든 지식뿐입니다(`server/lib/folders/names.js:6-17`). 겹치지 않는 줄임말은 판정까지 가지 못합니다 | ⚠️ | 「후보에 든 지식의 이름 일부 · 줄임말」로 좁혀 적기 |
| A1-3 | 두 판정의 실패 방향이 반대 | knowledge-naming 같은 요구와 design 결정 4에 의도와 까닭이 적혀 있습니다 | ✅ | — |
| A2-1 | 시나리오와 빠진 흐름 | F-KNW-01~05(빈 목록 포함)가 있습니다. KNW-U-01~05는 권한 없는 도구 인자 · 판정 실패 · 시간 초과 · 옛 기록을 다룹니다. KNW-E-01~03도 있습니다 | ✅ | — |
| A2-2 | 영어에 남은 공유 폴더 뜻 「folder」 · 진짜 폴더 뜻 지키기 | KNW-U-01은 한국어 글만 고정 목록으로 지킵니다. 그 결과 `threadFolders.js:431`(한국어 「다른 폴더」 — fixture에 진짜 폴더로 남음)의 영어 짝 `:436`이 「the other knowledge items」가 되었습니다. knowledge-naming 「그대로 두는 것 — 프로젝트에서 맡기는 하위 폴더」와 맞지 않습니다 | ⚠️ | `:436`을 「other folders」로 되돌리기. KNW-U-01을 영어 짝까지 넓히거나, 영어는 대상 밖이라고 「위임 판단」으로 적기 |
| A3-1 | 권한 · 여러 사용자 · 비용 · 설정 | 후보는 서버 SQL이 편집할 수 있는 지식으로만 모읍니다(`work.js:63-64`, `panelApps/service.js:196-197`). 새 판정은 한 턴에 많아야 한 번이고 상태가 없습니다. 기준 · 후보 수는 `skills/folder-edit-request/rules.json`의 `named`에 있습니다. 새 환경 변수는 없습니다 | ✅ | — |
| A3-2 | 다국어 · 휴대폰 · 밤 화면 · 문서 | F-KNW-04(390 · 밤), F-KNW-05(영어), F-HTO-00(영어 스크롤 폭 761~854px), 튜토리얼 · 용어집(design 결정 7) | ✅ | — |
| A4-1 | top-tabs MODIFIED 3개가 원문을 빠짐없이 옮겼는가 | main `top-tabs/spec.md` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」의 산출물 상자 문단 · F-APT-04b가 이제 델타에 있습니다. 「프로세스 탭은 회사 프로세스 지도를 연다」도 원문과 같습니다. 바뀐 것은 이름과 영어 스크롤 폭(828 → 854)뿐입니다 | ✅ | — |
| A4-2 | folder-skills MODIFIED | 「…스킬이 들어 있으면 알아차리고 묻는다」의 본문과 시나리오 7개가 다 옮겨졌습니다. 진짜 폴더 뜻(「해당 `SKILL.md`가 있는 폴더와 하위 폴더」, F-FSK-02의 「영업 자료」 폴더)은 그대로입니다 | ✅ | — |
| A4-3 | chat-thread-list 「붙여 둔 폴더가 있어도 폴더와 상관없는 말은 지금 대화에서 답한다」 | 그 요구의 「말에 이름이 나온 폴더」를 정하는 방법이 바뀌었습니다(이름 판정이 실패하면 없는 것 → 일반 대화). knowledge-naming이 이 차이를 밝혔지만 원 스펙에는 델타가 없습니다 | ⚠️ | 아카이브 때 그 요구에 「말에 이름이 나온 지식은 knowledge-naming이 정한다」는 한 줄을 더하기 |
| A4-4 | 다른 스펙의 화면 글 · 제목 | knowledge-naming 「다른 스펙의 화면 글」이 우선한다는 규칙과 design 부록 A가 있습니다. folder-skills 「폴더 탭에서도 「＋ 스킬 추가」를 쓸 수 있다」 같은 요구 제목은 그대로 남습니다 | ⚠️ | 부록 A에 「요구 제목의 「폴더」도 같은 규칙으로 읽는다」를 적기 |
| A5-1 | 열린 change와 겹침 | edge-step-condition에서 「폴더 · 지식 · folder · knowledge · top-tabs」를 찾으면 0건입니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 장치 재사용 | 두 판정 모두 이미 있는 `server/lib/judge.js`를 씁니다. 후보 · 보기 · 고르기는 `names.js` 하나를 `work.js:33`과 `panelApps/service.js:16`이 함께 씁니다. 지시 · 기준은 기존 스킬 `folder-edit-request`(`prompts/which-knowledge` · `rules.json`)에 있습니다 | ✅ | — |
| B1-2 | 패널 앱 둘 지식 · 앱 이름 맞추기와의 중복 | `chooseTarget`은 데이터를 둘 지식을 고르고, `titleIn`(`service.js:299`)은 기존 앱 이름을 맞춥니다. 대상이 달라 두 번째 구현이 아닙니다 | ✅ | — |
| B2-1 | 기존 계약 | API `/api/folders/…` · 주소 · `folder_*` 도구 · DB를 그대로 둡니다. 서버 글의 옛 사전 키를 남겨, 옛 서버와 새 웹이 섞여도 영어 화면이 깨지지 않습니다(design 결정 3) | ✅ | — |
| B2-2 | 회사가 고쳐 쓴 스킬은 새 설명을 받지 않음 | design 「여러 사용자 · 여러 대일 때」와 Risks에 까닭과 함께 적혀 있습니다 | ⚠️ | 위임 판단으로 둡니다 |
| B3-1 | 사람 말을 낱말 · 정규식으로 읽는 곳 | `threadFolders.js:38,40`의 `MAKE_IN` · `MAKE_IN_EN`에 「지식 · knowledge」 갈래가 더해졌습니다(새 식은 아님 · 사용자가 고른 안 · 결정 4). `work.js:51`의 `EDIT` 관문은 원래 있던 것이고 Non-Goals에 후속으로 적혀 있습니다. 바로 판단하던 2곳은 모델 판정으로 바뀌었습니다. `names.js`의 겹침 검사는 그 사람의 지식 이름으로 후보를 좁힐 뿐입니다 | ⚠️ | 후속 change에서 남은 낱말 관문을 판정으로 옮기기 |
| B3-2 | design 형식 · 공개 저장소 | classDiagram · sequenceDiagram(실패 갈래 포함) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」가 다 있습니다. 사람 · 회사 이름은 지어낸 이름이고, 비밀값은 없습니다 | ✅ | — |
| B4-1 | 요구 ↔ 설계 ↔ 결과 | 서로 맞습니다: 결정 4 ↔ KNW-U-02 · 03 · 05, 결정 3 ↔ KNW-U-04, 결정 5 ↔ KNW-U-01(`server/test/knowledgeNaming.test.js`), 결정 6 ↔ F-HTO-00, 결과표 ↔ KNW-E-01~03 | ✅ | — |
| B4-2 | 설계의 기본값과 코드 | design의 `named` 0.7 · 12 · 8000ms와 패널 앱 0.7 · 20 · 8000ms가 코드의 `work.js:80` `NAMED`, `service.js:171` `PICK`와 같습니다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 19:06 · 단계 all · 모델 opus · 79초 · docs=dc4a6a7b8311b733 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
