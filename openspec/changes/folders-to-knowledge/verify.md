# 검증 — folders-to-knowledge (2026-12-10 09:40 · 단계 A+B)

## 요약
4회차 검증입니다. 읽은 문서는 proposal · 스펙 델타 3개(knowledge-naming · top-tabs · folder-skills) · design · tasks · record · 3회차 verify.md입니다. 함께 대조한 것은 main 스펙 top-tabs · folder-skills · chat-thread-list · panel-cards · sheet-panels, 그리고 판정 코드 `server/lib/folders/work.js` · `threadFolders.js` · `server/lib/panelApps/service.js` · `server/mcp/panelapps.js` · `server/lib/agent.js` · `server/lib/judge.js`입니다.
- 3회차의 고칠 것 2개와 ⚠️ 3개(A2-3 · A4-2 · B4-2)는 모두 반영됐습니다.
- ❌는 없습니다. 남은 지적은 모두 ⚠️입니다. 가장 중요한 것은 패널 앱의 「구조로 정한 값」 길이 지금 호출하는 두 곳(MCP의 「X 폴더」 감싸기, 채팅 경로의 `folderHint: description`)과 맞아야 한다는 점입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 회의 도우미: proposal ↔ 스펙 | proposal 「사람의 말 이해」가 이제 「회의 도우미 안내 낱말은 그대로 두고 판정의 보기 글만 고친다」고 함. knowledge-naming 「회의 도우미」 · design 결정 4 표와 같음 | ✅ | — |
| A1-2 | proposal 「범위 밖」에 「프로세스 폴더」가 없음 | proposal 「범위 밖」은 템플릿 · 챔피언만 적음. knowledge-naming 「이번에 그대로 두는 이름」과 design Non-Goals에는 「프로세스 폴더」도 있음 | ⚠️ | proposal 범위 밖에 「프로세스 폴더」를 더한다 |
| A1-3 | 「판정은 한 턴에 한 번」 문구 | knowledge-naming 「여러 사용자 · 비용」은 「한 턴에서 한 번」이라고 함. 그런데 시퀀스 그림에서는 이름 판정 뒤에 고치기 판정(`folder-edit-request`)이 이어져 한 턴에 많아야 두 번임 | ⚠️ | 「새로 더하는 판정은 한 턴에 많아야 한 번(이미 있던 고치기 판정과 별도)」으로 적는다 |
| A1-4 | KNW-U-02 · 03 예시가 규칙과 맞는가 | 「영업 안내 지식의…」는 겹침 규칙상 「영업 안내 자료」 · 「영업 회의록」만 후보가 됨. 「이 지식 내용으로 보고서 작성해 줘」는 `threadFolders.js:35` 식에 「지식」을 더해도 걸리지 않음 | ✅ | — |
| A2-1 | 패널 앱: 편집 권한 없는 이름을 줄 때 | knowledge-naming 「패널 앱을 둘 지식」에 「편집할 수 있는 지식 가운데 정확히 같은 것 … 없으면 그 값은 쓰지 않고 판정으로」가 생겼고, KNW-U-05에 시나리오 줄도 있음 | ✅ | — |
| A2-2 | 빈 상태 · 실패 · 기준 아래 · 영어 · 휴대폰 | F-KNW-01~05(「아직 지식이 없어요」 · 390 · 밤 · 영어), KNW-U-02/05의 실패 길, KNW-E-01/02의 「건너뜀」 기록이 있음 | ✅ | — |
| A3-1 | 여러 사용자 · 권한 · 외부 전송 | 후보는 그 사람의 회사와 역할 안에서만 모음(`work.js:64-65` tenant · role). 판정은 이미 쓰던 게이트웨이(`lib/judge.js`)로 보내고 상태는 남기지 않음 | ✅ | — |
| A3-2 | 회사가 고쳐 쓴 `folder-edit-request`에 `named` 키가 없을 때 | design 「여러 사용자 · 여러 대」는 회사 판이 우선한다고 적음. 그런 회사의 rules.json에는 `named`가 없음. 지금 코드는 `r.timeoutMs \|\| 4000`처럼 기본값을 씀(`threadFolders.js:93`) | ⚠️ | design에 「`named` 키가 없으면 기본값 0.7 · 12 · 5000ms를 쓴다」고 한 줄 적는다 |
| A3-3 | 설정 · 문서 · 다국어 | 새 환경 변수가 없음. 영어 「Knowledge」, 옛 서버 글의 옛 키(KNW-U-04), 데스크톱 앱 옛 판 한계를 design에 적음 | ✅ | — |
| A4-1 | MODIFIED 델타가 원래 요구를 다 옮겼는가 | top-tabs는 「폴더」가 든 요구 3개를 본문 · 시나리오째 옮기고 F-HTO-00 범위만 761~854로 고침. folder-skills 첫 요구도 빠짐없이 옮김. 「스킬 폴더」 → 「스킬」은 design 결정 1과 같음 | ✅ | — |
| A4-2 | chat-thread-list 「붙여 둔 폴더가 있어도 폴더와 상관없는 말은 지금 대화에서 답한다」 | knowledge-naming이 그 요구를 인용함. 역할도 나눔(이름은 이 요구, 고치는 일인지는 그 요구). 실패 방향이 다른 것이 의도라는 점도 적힘 | ✅ | — |
| A4-3 | 부록 A가 다 덮지 않음 | panel-cards Purpose 「폴더에서 보기」, folder-trash 「⋯ → 폴더 지우기」(공유 폴더 뜻)가 표에 없음. 규칙 「다른 스펙의 화면 글」이 우선하므로 뜻은 덮임 | ⚠️ | 부록 A에 두 줄을 더하거나 「대표 예시」라고 적는다 |
| A5-1 | 열린 change edge-step-condition | 그 change의 문서에서 「폴더」 · 「지식」 · folder가 0건(Grep)이고, 화면 · API도 겹치지 않음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정 재사용 | 이미 있는 `server/lib/judge.js`(pick · confidence · timeoutMs)와 스킬 `folder-edit-request`의 rules.json을 씀. 두 번째 판정 장치를 만들지 않음 | ✅ | — |
| B1-2 | 후보 모으기(이름 낱말 겹침) | 낱말 나누기는 `work.js:46` `words()`, 겹침 비교는 `folderMatch`(`work.js:80`)에 이미 있음. 이름 고르기와 패널 앱 두 곳에 같은 일이 필요함 | ⚠️ | `nameOverlap` 하나를 만들어 두 곳이 같이 쓴다. 패널 앱 쪽에 따로 만들지 않는다 |
| B1-3 | 번역 · 문자열 추출 | 번역 사전 `ko-en.json` · `L()` · i18n 추출기 파서를 다시 씀(결정 3 · 5) | ✅ | — |
| B2-1 | 안쪽 계약 | `/api/folders` · `/folders` · `folder_*` · `pro_folders`는 그대로임. 상태를 새로 두지 않음 | ✅ | — |
| B2-2 | 두 판정의 실패 기본값이 반대 | 이름 판정 실패는 일반 대화로, 고치기 판정 실패는 변경안 작업으로 감. 결정 4와 시퀀스 그림에 의도라고 적혀 있음 | ⚠️ | 「결과」 절에 평가 수치와 함께 남긴다(이미 계획됨) |
| B3-1 | 사람 말을 낱말로 읽는 곳이 남음 | `threadFolders.js:35` MAKE_IN에 「지식」을 더함(사용자가 고른 안). `work.js:52` EDIT 관문과 `meetings/intent.js` 낱말 확인은 그대로임. 까닭과 후속은 design Non-Goals · 고르지 않은 안 2~4에 있음 | ⚠️ | 후속 change에 EDIT · MAKE_IN의 판정 전환을 남긴다 |
| B3-2 | design 형식 | 머리말 · Context · Goals · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram(실패 길 포함) · 「배포 변화 없음」 · 여러 사용자 절 · Risks · 결과 절이 있음. 결정 번호와 PR은 비어 있음 | ⚠️ | 번호를 받으면 채운다 |
| B3-3 | 그림에 아직 없는 코드 | classDiagram 위에 「이 change에서 만든다 — 구현 뒤 실제 이름에 맞춘다」는 표시가 있음 | ⚠️ | 구현 뒤 이름을 맞춘다 |
| B4-1 | 패널 앱 「구조로 정한 값」 ↔ 지금 호출하는 곳 | MCP 도구는 `folderHint`에 이름을 「X 폴더」로 감싸 넣음(`mcp/panelapps.js:76`). 채팅 경로는 `folderHint: description`(`agent.js:3398`)이라 구조값이 아님. 화면만 `req.body.folder`(`routes/panelApps.js:29`). design 표는 도구 인자 · 요청 필드만 말함 | ⚠️ | design에 「MCP는 인자를 감싸지 않고 따로 넘긴다. 채팅 경로는 구조값이 없어 판정으로 간다」를 적고, KNW-U-05 단위 시험에 세 경로를 넣는다 |
| B4-2 | 요구 ↔ 설계 ↔ tasks | 탭 폭(결정 6 ↔ F-HTO-00), 옛 키(결정 3 ↔ KNW-U-04), 고정 목록(결정 5 ↔ KNW-U-01), 판정 2곳 · 받기 2곳(결정 4 ↔ 두 번째 요구)이 맞음. tasks 3.3 · 3.4가 KNW-U-05 · E-02를 덮음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 09:40 · 단계 all · 모델 opus · 93초 · docs=775c64db69afed6e · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
