# 검증 — folders-to-knowledge (2026-12-10 10:51 · 단계 A+B)

## 요약
5회차 검증입니다. 읽은 문서는 proposal · 스펙 델타 3개 · design · tasks · 4회차 verify.md입니다. 함께 대조한 것은 main 스펙 top-tabs · folder-skills · chat-thread-list · folder-trash · panel-cards, 그리고 코드 `server/lib/folders/{names,work,threadFolders}.js` · `server/lib/panelApps/service.js` · `server/mcp/panelapps.js` · `server/lib/agent.js:3398` · `skills/folder-edit-request/` · 고정 목록 fixture입니다.
- 4회차의 B1-2(후보 모으기 공용화)와 B4-1(MCP · 채팅 경로의 구조값)은 코드에 반영됐습니다.
- 4회차의 A1-2 · A1-3 · A4-3은 문서에 아직 남아 있습니다. 새로 찾은 것은 KNW-U-01이 허용하는 까닭 목록이 fixture의 까닭(「예전 이름 표기」 · 「원문 인용」)과 맞지 않는 점입니다.
- ❌는 없고, 남은 지적은 모두 ⚠️입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 회의 도우미 · 붙여 둔 지식 후보 · 판정 2곳의 정의 | proposal 「사람의 말 이해」, knowledge-naming 두 번째 요구, design 결정 4 표가 같은 말을 함 | ✅ | — |
| A1-2 | 남은 「폴더」 목록이 허용하는 까닭 | knowledge-naming 「남은 「폴더」의 목록」은 「그대로 두는 것 · 이번에 그대로 두는 이름」만 허용함. KNW-U-01은 「진짜 폴더 · 이번에 그대로 두는 이름 · 예시 데이터 · 안쪽」만 적음. 그런데 fixture(`server/test/fixtures/knowledge-folder-words.json:7-8`)와 design 결과에는 「예전 이름 표기」 21개 · 「사용자 원문 인용」 2개가 있음. 「예전 이름 표기」는 같은 스펙의 「다른 「지식」과 섞지 않는다」가 오히려 요구하는 것임 | ⚠️ | 요구 본문과 KNW-U-01의 까닭 목록에 「예전 이름 표기(지식(예전 이름: 공유 폴더)) · 사용자 원문 인용」을 더한다 |
| A1-3 | 「판정은 한 턴에 한 번」 · 「설정으로 정한다」 | knowledge-naming 「여러 사용자 · 비용」은 「한 턴에서 한 번」이라 함. 그러나 이름 판정 뒤에 고치기 판정이 이어짐(design 시퀀스). 또 「후보 수 · 기다리는 시간은 설정」이라 했지만 패널 앱은 코드 상수임(`panelApps/service.js:171` PICK, design 결정 4에도 적힘). 4회차 A1-3이 그대로 남음 | ⚠️ | 「새로 더한 판정은 한 턴에 많아야 한 번(이미 있던 고치기 판정과 별도)」으로 고치고, 「이름 판정은 스킬 설정, 패널 앱은 고정값」으로 고친다 |
| A1-4 | proposal 범위 밖에 「프로세스 폴더」가 없음 | proposal 「범위 밖」(47행)에 「프로세스 폴더」가 없음. 스펙 「이번에 그대로 두는 이름」 · design Non-Goals에는 있음. 4회차 A1-2가 그대로 남음 | ⚠️ | proposal 범위 밖에 한 낱말을 더한다 |
| A2-1 | 실패 · 기준 아래 · 빈 상태 · 권한 없음 · 영어 · 휴대폰 | KNW-U-02/05(가리키지 않음 · 기준 아래 · 무응답 · 편집 권한 없는 이름), F-KNW-01(「아직 지식이 없어요」), F-KNW-04/05(390 · 밤 · 영어), KNW-E-01/02(「건너뜀」) | ✅ | — |
| A3-1 | 권한 · 테넌트 범위 | 후보는 그 사람의 회사와 역할 안에서만 모음: 고치기는 owner/editor/runner(`work.js:63-64`), 패널 앱은 owner/editor(`panelApps/service.js:196-197`). 편집 권한 없는 이름은 버림(`chooseTarget`의 `rows` 범위) | ✅ | — |
| A3-2 | 판정 호출의 사람별 · 회사별 상한 | 새 판정은 턴마다 많아야 한 번이고, `lib/judge.js`에는 따로 상한이 없음(Grep). folder-skills처럼 1분 상한을 둘지는 문서에 없음 | ⚠️ | design 「여러 사용자」 절에 「채팅 턴의 상한이 곧 판정 상한 — 따로 두지 않음」 같은 까닭을 한 줄 적는다(확인 못 함) |
| A3-3 | 설정 · 다국어 · 옛 기록 | 새 환경 변수가 없음. `named` 키가 빠진 회사 판은 기본값으로 감(`work.js:91` `{...NAMED, ...R}`). 옛 서버 글은 옛 키로 남김(KNW-U-04) | ✅ | — |
| A4-1 | MODIFIED 델타가 원래 요구를 다 옮겼는가 | top-tabs: 「폴더」가 든 요구 3개를 시나리오째 옮겼고, 761~828 → 854만 바뀜. 「진행 중인 일 목록…」 요구는 「폴더」가 없어 빠진 것이 맞음. folder-skills 첫 요구도 시나리오 6개를 모두 옮김 | ✅ | — |
| A4-2 | chat-thread-list 「붙여 둔 폴더가 있어도 폴더와 상관없는 말은 지금 대화에서 답한다」 | 「말에 이름이 나온 폴더」를 정하는 방법은 knowledge-naming이, 고치는 일인지는 그 요구가 맡음. 실패 방향이 다른 것은 의도라고 적힘 | ✅ | — |
| A4-3 | 부록 A가 다 덮지 않음 | folder-trash 첫 요구의 「⋯ → 폴더 지우기」, panel-cards Purpose의 「폴더에서 보기」가 표에 없음. 우선 규칙(「다른 스펙의 화면 글」)이 뜻은 덮음. 4회차 A4-3이 그대로 남음 | ⚠️ | 두 줄을 더하거나 표 머리에 「대표 예시」라고 적는다 |
| A5-1 | 열린 change edge-step-condition | 그 change의 스펙 이름(edge-condition-run · edge-step-condition)이 겹치지 않고, 같은 화면 · API도 바꾸지 않음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 장치 재사용 | 두 곳 모두 이미 있는 `lib/judge.js`를 부르고, 기준은 스킬 `folder-edit-request/rules.json`의 `named`에 둠. 두 번째 판정 장치가 없음 | ✅ | — |
| B1-2 | 후보 모으기 공용화 | `server/lib/folders/names.js`의 `nameOverlap` · `optionOf` · `pickOf` 하나를 `work.js:33`과 `panelApps/service.js:16`이 같이 씀 | ✅ | — |
| B1-3 | 번역 · 추출 | `ko-en.json` · `L()` · i18n 추출기 파서를 다시 씀(KNW-U-01) | ✅ | — |
| B2-1 | 안쪽 계약 | `/api/folders` · `/folders` · `folder_*` · `pro_folders`는 그대로이고, 새 상태가 없음 | ✅ | — |
| B2-2 | 두 판정의 실패 기본값이 반대 | 이름 판정 실패는 일반 대화로, 고치기 판정 실패는 변경안 작업으로 감. 결정 4와 결과 절(N-08 · 「턴이 가는 곳」 32/32)에 의도와 수치가 남음 | ✅ | — |
| B3-1 | 사람 말을 낱말로 읽는 곳 | `threadFolders.js:38` MAKE_IN에 「지식」을 더함(사용자가 고른 안 · 새 식 없음). `work.js:36-38` EDIT 관문, `/스킬\|skill/` 확인(`work.js:53`), `meetings/intent.js`는 그대로임. design Non-Goals · 고르지 않은 안 2~4에 까닭과 후속이 있음 | ⚠️ | 후속 change에 EDIT · MAKE_IN의 판정 전환을 남긴다(이미 「후속」이라 적힘) |
| B3-2 | 후보를 좁히는 겹침 확인 | `nameOverlap`은 사람 말의 뜻이 아니라 그 사람의 지식 이름(데이터)과 겹치는지만 보고, 고르는 일은 판정이 함. design 결정 4에 까닭이 적힘 | ✅ | — |
| B3-3 | design 형식 | 머리말 · Context · Goals · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram(실패 길 포함) · 「배포 변화 없음」 · 여러 사용자 절 · Risks · 결과가 있음. PR 번호는 채워졌고, 결정 번호는 「오케스트레이터가 적는다」로 비어 있음 | ⚠️ | 결정 번호(D-1210-…)를 받으면 채운다 |
| B4-1 | 패널 앱 「구조로 정한 값」 ↔ 호출하는 곳 | MCP는 `args.folder`를 그대로 넘김(`mcp/panelapps.js:76`). 화면은 `req.body.folder`(`routes/panelApps.js:29`). 채팅 경로는 구조값 없이 판정으로 감(`agent.js:3398`). 스펙 KNW-U-05와 맞음 | ✅ | — |
| B4-2 | 요구 ↔ 설계 ↔ tasks | 탭 폭(결정 6 ↔ F-HTO-00), 옛 키(결정 3 ↔ KNW-U-04), 고정 목록(결정 5 ↔ KNW-U-01), 판정(결정 4 ↔ 두 번째 요구)이 맞음. 다만 tasks 4.3(영상)은 미완료로 남았는데 design 결과에는 영상 링크가 있음. 3.6(이웃 시험)도 미완료이고 design 「시험하지 않은 것」과 맞춰야 함 | ⚠️ | tasks 4.3을 체크하고, 3.6에 돌리지 않은 것(folders · english-fixes)과 까닭을 적는다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 10:51 · 단계 all · 모델 opus · 95초 · docs=08381f273a7d8160 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
