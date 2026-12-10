# 검증 — folders-to-knowledge (2026-12-10 12:50 · 단계 A+B)

## 요약
proposal, 스펙 델타 3개(knowledge-naming · top-tabs · folder-skills), design · tasks · 직전 verify.md를 읽었습니다. 기존 스펙(top-tabs · folder-skills 원문 · chat-thread-list · sheet-panels)과 바뀐 코드(`folders/names.js` · `work.js` · `threadFolders.js` · `panelApps/service.js`)도 맞춰 봤습니다. 직전 ❌(`CHANGE_TALK_EN`의 「the folder's owner」)는 `server/lib/folders/work.js:46`에서 「the knowledge owner」로 고쳐졌습니다. 새로 나온 ❌는 없습니다. 남은 것은 ⚠️뿐입니다. 영어 쪽 남은 「folder」를 지키는 시험이 없고, chat-thread-list 시나리오가 델타 없이 남아 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하는가 | proposal 「What Changes · 사람의 말 이해」, knowledge-naming 「사람이 「지식」이라고 해도 …」, design 결정 4의 표가 정한 것이 같습니다: 판정 2곳 · 후보 확인 1곳 · 회의 도우미 1곳(그대로) | ✅ | — |
| A1-2 | 「줄임말도 모델이 읽는다」와 후보 좁히기가 부딪침 | knowledge-naming 「이름으로 가리킨 지식」은 「이름 일부 · 줄임말은 모두 모델이 읽는다」고 적었습니다. 그런데 후보는 이름 낱말이 겹치거나 이름 전체 · slug가 있는 것으로 한정됩니다(`names.js:6-17`). 그래서 겹치지 않는 줄임말은 판정까지 가지 못합니다 | ⚠️ | 「후보에 든 지식의 줄임말」로 좁혀 적습니다 |
| A1-3 | 두 판정의 실패 방향이 반대 | knowledge-naming 같은 요구에 의도와 까닭이 적혀 있습니다(이름 판정 실패 → 일반 대화, 고치기 판정 실패 → 변경안) | ✅ | — |
| A2-1 | 시나리오 · 빠진 흐름 | F-KNW-01~05(빈 목록 「아직 지식이 없어요」 포함), KNW-U-01~05, KNW-E-01~03이 있습니다. 권한 없음(편집 못 하는 지식 이름 · 보기 권한 403), 판정 실패 · 시간 초과, 옛 기록도 다룹니다 | ✅ | — |
| A2-2 | 영어에 남은 공유 폴더 뜻 「folder」를 지키는 시험이 없음 | KNW-U-01은 한국어 글만 고정 목록으로 지킵니다(`server/test/knowledgeNaming.test.js`). 영어는 F-KNW-05가 화면 몇 개만 봅니다. 서버 `L()` 영어 짝과 `*_EN` 지시는 시험 밖입니다. 직전 ❌도 이 빈틈에서 생겼습니다 | ⚠️ | KNW-U-01을 영어(`L()` 둘째 인자 · `*_EN` · 사전 값)로 넓히거나, 영어는 대상 밖이라고 「위임 판단」으로 적습니다 |
| A3-1 | 권한 · 여러 사용자 · 비용 | 후보는 서버 쿼리로 그 사람의 편집 · 실행 역할 지식만 모읍니다(`work.js:63-64`, `service.js:196-197`). 새 판정은 한 턴에 많아야 한 번이고 상태를 두지 않습니다. 기준 · 후보 수는 회사가 고쳐 쓰는 `skills/folder-edit-request/rules.json`의 `named`에 있습니다 | ✅ | — |
| A3-2 | 다국어 · 휴대폰 · 밤 화면 · 문서 | F-KNW-04(390 · 밤), F-KNW-05(영어), F-HTO-00(영어 스크롤 761~854px), 튜토리얼 · 용어집(design 결정 7). 새 환경 변수는 없습니다 | ✅ | — |
| A4-1 | MODIFIED 델타가 원문을 빠짐없이 옮겼는가 | top-tabs 「위쪽 메뉴는 …」 · 「머리줄의 탭과 단추는 …」 · 「「프로세스」 탭은 …」과 folder-skills 「…스킬이 들어 있으면 알아차리고 묻는다」를 원문(`openspec/specs/*/spec.md`)과 줄마다 맞춰 봤습니다. 이름 바꾸기와 828→854px 말고는 빠지거나 바뀐 것이 없습니다 | ✅ | — |
| A4-2 | chat-thread-list 「붙여 둔 폴더가 있어도 폴더와 상관없는 말은 지금 대화에서 답한다」 | 그 요구의 시나리오 「폴더의 문서를 고치라는 말」은 「지금처럼 그 폴더의 변경안 작업으로 간다」입니다. 이제는 이름 판정이 실패하면 일반 대화로 갑니다. knowledge-naming이 이 차이를 밝혔지만 원 스펙에는 델타가 없습니다 | ⚠️ | 아카이브 때 그 시나리오에 「이름 판정이 그 지식을 고른 경우」를 더합니다 |
| A4-3 | 다른 스펙의 화면 글 | knowledge-naming 「다른 스펙의 화면 글」이 우선한다는 규칙과 design 부록 A 표가 있습니다. sheet-panels 등 패널 앱 스펙에는 「<이름> 폴더」로 둘 곳을 정하는 요구가 없어 부딪치지 않습니다 | ✅ | — |
| A5-1 | 열린 change와 겹침 | edge-step-condition에서 「폴더 · 지식 · top-tabs · folder-skills」를 찾으면 0건입니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 장치 재사용 | 두 판정 모두 이미 있는 `server/lib/judge.js`를 부릅니다. 후보 · 보기 · 고르기는 `server/lib/folders/names.js` 하나를 `work.js:33`과 `panelApps/service.js:16`이 함께 씁니다. 지시는 기존 스킬 `folder-edit-request`(`prompts/which-knowledge.md`)를 다시 씁니다 | ✅ | — |
| B1-2 | 패널 앱 둘 지식과 folder-filing(내용으로 추천)의 중복 | `service.js:172`의 지시는 「이름이 비슷하다는 것만으로는 고르지 않음」입니다. 요청이 이름으로 말한 지식만 고르므로 일이 다르고, 두 번째 구현이 아닙니다 | ✅ | — |
| B2-1 | 기존 계약 | API `/api/folders/…` · 주소 · `folder_*` 도구 · DB를 그대로 둡니다(knowledge-naming 「안쪽 이름은 그대로」). 서버 글의 옛 사전 키를 남겨 옛 서버와 새 웹이 섞여도 됩니다(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| B2-2 | 회사가 고쳐 쓴 스킬은 새 설명을 받지 않음 | design 「여러 사용자 · 여러 대일 때」 · Risks에 까닭과 함께 적혀 있습니다(회사 판이 우선이고, 도구 설명의 두 이름으로 알아들음) | ⚠️ | 위임 판단으로 둡니다 |
| B3-1 | 사람 말을 낱말 · 정규식으로 읽는 곳 | `threadFolders.js:38` `MAKE_IN`(과 `:40` `MAKE_IN_EN`)에 「지식 · knowledge」를 더했습니다. 사용자가 고른 안으로 design 결정 4에 적혀 있습니다. `work.js:36-38` `EDIT` 관문과 회의 도우미 낱말은 이전 그대로이고, Non-Goals에 「후속」으로 적혀 있습니다. 판단을 바로 내리던 2곳은 모델 판정으로 바뀌었습니다 | ⚠️ | 후속 change에서 `EDIT` · `MAKE_IN`을 판정으로 옮깁니다 |
| B3-2 | design 형식 · 공개 저장소 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 절이 모두 있습니다. 사람 · 회사 이름은 지어낸 이름(윤가람 · 가나정밀)이고, 비밀값은 없습니다 | ✅ | — |
| B4-1 | 요구 ↔ 설계 ↔ 결과 | 결정 4 ↔ KNW-U-02 · 03 · 05, 결정 3 ↔ KNW-U-04, 결정 5 ↔ KNW-U-01, 결정 6 ↔ F-HTO-00, 결과표 ↔ KNW-E-01~03이 맞습니다 | ✅ | — |
| B4-2 | 직전 지적(영어 시스템 지시) | `work.js:46` `CHANGE_TALK_EN`은 「the knowledge owner」로 고쳐졌습니다. 남은 `*_EN`의 folder는 디렉터리 뜻입니다(`runner.js:11`, `localAgents/chat.js:99` — PC 폴더 올리기). `meetings/record.js:170`은 「Knowledge document」입니다 | ✅ | — |
| B4-3 | 이름 판정 지시의 기본값이 한국어만 | `work.js:82` `NAMED_QUESTION`에 `L()` 영어 짝이 없습니다(스킬의 `which-knowledge.md`를 읽지 못할 때만 씀). 패널 앱 `PICK_QUESTION`은 한 · 영입니다 | ⚠️ | `L()`로 감싸 영어 짝을 둡니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 12:50 · 단계 all · 모델 opus · 96초 · docs=8da7ef94d1cf5f01 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
