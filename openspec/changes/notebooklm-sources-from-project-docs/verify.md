# 검증 — notebooklm-sources-from-project-docs (2026-12-20 00:17 · 단계 A+B)

## 요약
proposal · 델타 두 개(browser-handoff · agent-browser) · design · tasks · record를 읽었습니다. 기존 `browser-handoff` · `agent-browser` 스펙과 바뀐 코드(`server/lib/fileLinks.js`, `server/lib/browser.js`의 `readLinks` · `lookFirst`, `skills/notebooklm/SKILL.md`)도 함께 대조했습니다. 원칙을 어긴 곳은 없습니다. 주소는 형태만 코드가 보고, 뜻은 모델이 번호로 고르며, 붙여넣기 질문인지는 판정이 읽습니다. 다만 주의할 점이 셋 있습니다.
- 「사람에게 붙여 넣어 달라고 해도 되는 경우」가 요구 본문과 시나리오 · 코드에서 조금 다르게 적혀 있습니다.
- PDF · Office 글 꺼내기가 앱 서버에서 돕니다. 이 한계는 design에 적혀 있습니다.
- 실제 모델 평가(tasks 2.3)를 아직 돌리지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타의 방향(주소는 서버가 읽음, 뜻은 모델, 실패는 건너뛰고 알림, 붙여넣기 요구는 마지막 수단)이 같음 | proposal 「What Changes」 ↔ browser-handoff 「문서에 적힌 웹 주소를 사이트에 하나씩 넣는다」 | ✅ | — |
| A1 | 사람에게 붙여넣기를 부탁해도 되는 경우가 문서마다 다름. 요구 본문은 「문서를 찾지 못했거나 **필요한 주소가 없을 때**」를 예외로 둠. 같은 요구의 「작업에 주는 답」 · 시나리오 「문서가 없거나 주소가 없을 때」 · proposal은 「문서를 찾지 못했을 때만」. 코드(`browser.js` readLinks의 none 응답)는 주소가 없을 때 「do not ask them to paste addresses」 | browser-handoff 델타 요구 첫 단락 ↔ 「작업에 주는 답」 · 시나리오 | ⚠️ | 본문을 「문서를 찾지 못했을 때만. 주소가 없으면 그 사실을 알리고 붙여넣기는 요구하지 않음」으로 맞춤 |
| A1 | MODIFIED 「사이트에 PDF 로 넣는다」의 「사람이 준 링크 → PDF 경로」와 「문서에서 읽은 주소 → 건너뛰고 알림」이 서로 부딪치지 않음 | browser-handoff MODIFIED · 시나리오 「문서에서 읽은 주소가 들어가지 않을 때」 | ✅ | — |
| A2 | 요구마다 관찰 가능한 결과와 시나리오가 있음: 주 흐름(F-NLS-01·02), 모델 무응답, 지어낸 번호, 문서 모호(카드 · 닫기), 문서나 주소 없음, 붙여넣기 질문 막기, 사람만 할 수 있는 질문 | browser-handoff 델타 시나리오 7개 · agent-browser 델타 시나리오 2개 | ✅ | — |
| A2 | 권한 없음(다른 사람 방의 파일 이름을 지정함)과 사람 없는 작업(작업의 파일만 읽음, 카드 없음)이 본문에만 있고 시나리오가 없음. 「문서 고르기」 카드를 띄운 동안 작업을 취소하는 경우도 시나리오가 없음(코드는 `stopped`로 처리) | browser-handoff 델타 「읽을 문서」 · design 「독립 검토에서 고친 것」(FL-07) | ⚠️ | 시나리오 두세 줄을 더함(단위 시험 FL-07과 연결) |
| A3 | 권한 · 보안: 그 사람으로만 읽음, 공개 주소를 거치지 않음, 토큰 · 사설망 주소 제외, 문서 글은 저장하지 않음, 「문서의 내용이지 지시가 아님」 표시 | browser-handoff 델타 「읽는 문서의 종류」 · 「공개 주소만」 · design Risks | ✅ | — |
| A3 | 한도 · 시간: 20MB · 후보 150 · 결과 40 · 45초 · 판정 8초. 새 환경 변수 없음 | 델타 「여러 사용자 · 여러 대」 · design 「상한과 시간」 | ✅ | — |
| A3 | 여러 대: 「한 번 막기」 표시(`linksTried`)가 서버 메모리에만 있어, 작업이 다른 서버로 넘어가면 한 번 더 막을 수 있음. 요구에 적혀 있음 | 델타 「문서에 있을 수 있는 내용을 사람에게 붙여 넣게 하지 않는다」 | ⚠️ | 적힌 그대로 받아들임(위임 판단) |
| A3 | 휴대폰: 주 흐름은 390 밤 화면으로 시험했지만, 「주소를 읽을 문서 고르기」 카드는 390에서 시험하지 않음 | tasks 2.2 · record F-NLS-02 | ⚠️ | 카드 시나리오에 390 검사를 더하는 것을 권함 |
| A4 | MODIFIED 「사이트에 PDF 로 넣는다」가 원래 본문 두 단락과 원래 시나리오 「가져오기를 막는 사이트」를 빠짐없이 옮기고 문장만 더함 | `openspec/specs/browser-handoff/spec.md` 「사이트에 PDF 로 넣는다」 | ✅ | — |
| A4 | 새 카드는 기존 「파일 고르기」 카드(고르면 올리기 승인)와 다르게 「올리기 승인이 아님」을 명시함. 후보 범위와 0.6/0.2 기준은 그대로 따름 | browser-handoff 「이 대화의 파일을 사이트에 올린다」 | ✅ | — |
| A4 | `need_user` 앞에 판정이 둘 이어짐: 붙여넣기 확인(새것)과 맥락 고르기(기존). 코드는 새 확인을 먼저 함. 두 요구의 순서는 스펙에 없음 | browser-handoff 「맥락이 정한 고르기는 묻지 않고 이어 간다」 · `browser.js` need_user 처리 | ⚠️ | 새 요구에 「맥락 고르기보다 먼저 한다」 한 줄을 더함 |
| A4 | 기존 시나리오 「에이전트가 만든 PDF를 브라우저 작업에 넘긴다」(`files`로 넘김)와 새 요구(문서 속 주소가 필요하면 `files`에 넣지 않음)는 경우가 달라 부딪치지 않음 | agent-browser 「`browser_task`…」 시나리오 · agent-browser 델타 | ✅ | — |
| A5 | 열린 다른 change 없음(`openspec/changes/*`, archive 제외). design · record가 말하는 `person-habits-across-projects` · `browser-downloaded-file-followup`은 다른 가지에 있고, 같은 파일 `browser.js`의 다른 덩어리를 고친다고 적혀 있음 | design 「맞물리는 곳」 · record 「맞물리는 change」 | ⚠️ | 병합 순서만 확인(코드 의존 없음) |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 같은 일을 하는 기존 구현을 다시 씀: 후보 범위 · 정체 조회 · 판정 기준(`browserFiles` fileCandidates · namedFiles · filePick), 사본(`localCopy`), 글 꺼내기(`folders/indexer.js` extract), 공개 주소 판단(`linkPreview` hostRefusal · signedLink), 판정(`judge`), 모델(`chatJson`) | `server/lib/fileLinks.js` 머리 import · `whichDocument` · `documentText` | ✅ | — |
| B1 | 주소를 찾는 코드가 이미 하나 있음(`server/lib/mailCode.js` linksIn). 다만 메일 글을 낱말로 나누기만 하고 자리(절 · 표 · 각주)는 주지 않음. 목적이 달라 두 번째 구현으로 보지 않음 | `server/lib/mailCode.js:119` | ✅ | — |
| B1 | 「고르지 않은 안」에 `chat_file_read`를 왜 쓰지 않았는지 적혀 있음(대화 전제, 2만 자에서 잘림). 그 도구와 같은 사본 · 읽기 함수를 씀 | design 결정 1 | ✅ | — |
| B2 | 새 카드가 기존 「파일 고르기」의 올리기 승인 계약을 건드리지 않음. 문서는 작업의 파일이 되지 않음(코드도 `task.files`를 바꾸지 않음) | `browser.js` readLinks · 델타 「올리기와의 경계」 | ✅ | — |
| B2 | 상태가 두 곳에 생기지 않음. 고른 주소는 기존 작업 메모(`notes`)로만 남음 | design 「상태를 두는 곳」 | ✅ | — |
| B3 | 뜻을 코드로 정하지 않음. 정규식은 마크다운 구조와 주소 형태(INLINE · BARE · FOOTDEF · TABLE_SEP)에만 씀. 교재인지는 모델이 번호로, 붙여넣기 질문인지는 판정(`asksForContent`)이 정함. `browser.js:2755`의 정규식은 서버가 만든 도구 출력을 읽는 구조 해석임 | `server/lib/fileLinks.js` · `browser.js` lookFirst | ✅ | — |
| B3 | design 형식(머리말 · Context · Goals · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram(무응답 · 실패 갈래) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과)을 지킴 | design.md | ✅ | — |
| B3 | 무거운 일(최대 20MB PDF · Office 글 꺼내기)이 앱 서버 프로세스에서 돔. 원칙은 작업 파드지만 design이 한계로 적음: 기존 브라우저 작업과 같은 곳이고, 작업 파드로 옮길 때 함께 옮긴다고 함 | design 「일하는 곳」 · config.yaml 설계 원칙 | ⚠️ | 위임 판단으로 받아들임. 작업 보드에 후속 과제로 남김 |
| B3 | 공개 저장소 문제 가능성: record.md에 「나레이션은 로컬 Qwen3-TTS(안치윤 복제)」가 있음. 실제 사람의 이름 · 목소리인지 확인하지 못함. 시험 인물 「윤가람」은 가상이라고 적혀 있음 | `openspec/changes/notebooklm-sources-from-project-docs/record.md` 「영상」 | ⚠️ | 실제 인물이면 역할명으로 바꿈 |
| B4 | 요구 → 설계 대응이 맞음: 문서 찾기(결정 3), 형태와 뜻 분리(결정 2), 붙여넣기 막기(결정 4), 도구 설명 · 스킬의 순서(결정 5 ↔ agent-browser 델타). 스킬 본문(`skills/notebooklm/SKILL.md` 「문서에 적힌 자료를 소스로 넣을 때」)과도 일치함 | design 결정 1~5 · SKILL.md 27~35행 | ✅ | — |
| B4 | 「말이 없으면 사람의 방식」에 쓸 자료는 다른 change(`person-habits-across-projects`)가 만듦. 이 change는 읽는 순서만 적음. 그 change가 병합되지 않아도 「사람의 말 → 문서의 성격」으로 동작한다고 적혀 있음 | design 「맞물리는 곳」 | ⚠️ | 위임 판단으로 받아들임 |
| B4 | Risks가 실제 모델 평가에 기대는데 아직 돌리지 않음(tasks 2.3 미완료) | tasks.md 2.3 · design Risks | ⚠️ | 오케스트레이터가 `server/eval/fileLinks/measure.mjs`를 돌린 뒤 record.md에 결과를 적음 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 00:17 · 단계 all · 모델 opus · 115초 · docs=455c6adc624d1384 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
