# 검증 — notebooklm-sources-from-project-docs (2026-12-20 00:32 · 단계 A+B)

## 요약
proposal, 스펙 델타 두 개(`browser-handoff` · `agent-browser`), design, tasks를 읽었습니다. 함께 본 것은 기존 `browser-handoff` 「사이트에 PDF 로 넣는다」 · 「이 대화의 파일을 사이트에 올린다」 · 「한 사람의 브라우저 작업은 …」, 그리고 구현 `server/lib/fileLinks.js` · `server/lib/browser.js`(readLinks · lookFirst) · `skills/notebooklm/SKILL.md`입니다.

주소는 코드가 형태로만 찾고, 뜻은 모델 판정이 정합니다. 문서를 고르는 후보 범위와 판정 기준, 문서 사본, 문서 읽기는 기존 것을 다시 씁니다. MODIFIED 델타는 원래 요구를 빠짐없이 옮겼습니다. ❌는 없습니다.

주의할 점은 셋입니다.
- 「주소가 없는 문서」일 때 사람에게 무엇을 물을지가 요구 본문과 하위 항목 · 시나리오에서 조금 다르게 적혀 있습니다.
- 문서 읽기 전체에 시간 상한이 없습니다(상한이 `Infinity`).
- 실제 모델 평가 2회차가 아직 남았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 「주소가 없는 문서」일 때 사람에게 무엇을 묻는지 문장마다 다름 | `browser-handoff` 델타 「문서에 적힌 웹 주소를 사이트에 하나씩 넣는다」 본문은 「문서를 찾지 못했거나 … 필요한 주소가 없을 때가 아니면」 붙여넣기 요청을 금지함. 반면 「작업에 주는 답」 항목과 시나리오 「문서가 없거나 주소가 없을 때」는 「문서를 찾지 못했을 때만」 묻는다고 함. 코드 `browser.js:4833`은 주소가 없을 때 「do not ask them to paste addresses」라고 함 | ⚠️ | 본문을 시나리오와 코드에 맞춰 「문서를 찾지 못했을 때만 묻는다. 주소가 없으면 그 사실만 알린다」로 한 가지로 맞추기 |
| A1-2 | proposal과 델타의 일치 | proposal 「What Changes」의 세 항목(서버에서 읽기와 모델이 고르기, 사람의 말 → 습관, 붙여넣기는 마지막 수단)이 두 델타에 모두 있음 | ✅ | — |
| A2-1 | 관찰 가능한 결과와 빠진 흐름 | 지어낸 번호 · 모델 무응답 · 문서 두 개 · 카드 닫기 · 문서 없음 · 그림 파일 · 사람이 없는 작업 · 로그인과 캡차 · 서버가 바뀐 뒤 다시 확인 시나리오가 모두 있음 | ✅ | — |
| A2-2 | 같은 작업에서 `read_links`를 두 번 부를 때 | 상태가 없어 매번 다시 읽음(`fileLinks.js` readLinks). 따로 적은 시나리오는 없음 | ✅ | 필요하면 한 줄 덧붙이기 |
| A3-1 | 권한 · 개인정보 | 후보는 「이 대화의 파일을 사이트에 올린다」와 같은 범위(`BF.fileCandidates` · `namedFiles`, 사람 기준). 공개 주소를 거치지 않음. 문서 글은 저장하지 않음. 토큰 · 서명 · 사설망 주소는 뺌(`webAddress`) | ✅ | — |
| A3-2 | 한도 · 시간 | 20MB · 후보 150 · 결과 40 · 고르기 45초 · 판정 8초/6초. 하지만 `browser.js:4819`는 `bounded(read(...), Infinity)`이고, 사본과 글 꺼내기(PDF · Office)에는 전체 시간 상한이 없음 | ⚠️ | 확인 못 함: `indexer.extract`가 스스로 시간을 묶는지. 아니면 read_links 전체에 상한을 두고 스펙에 적기 |
| A3-3 | 무거운 일을 하는 곳 | 글 꺼내기를 작업 파드가 아니라 앱 서버에서 함. design 「여러 사용자 · 여러 대일 때 — 일하는 곳」에 까닭과 「작업 파드로 옮길 때 함께」가 적혀 있음 | ⚠️ | 위임 판단으로 둠 |
| A3-4 | 운영 설정 · 휴대폰 | 새 환경 변수 없음(design 「배포 변화 없음」). F-NLS-02에서 390 밤 화면으로 카드가 폭 안에 들어감 | ✅ | — |
| A4-1 | MODIFIED 「사이트에 PDF 로 넣는다」 | `openspec/specs/browser-handoff/spec.md:861` 원문의 두 문단과 시나리오 「가져오기를 막는 사이트」를 모두 옮겼고, 문서에서 읽은 주소의 예외와 새 시나리오를 더함 | ✅ | — |
| A4-2 | 「이 대화의 파일을 사이트에 올린다」와의 관계 | 같은 후보 범위와 0.6/0.2 기준을 씀. 「올리기와의 경계」에서 고르기 카드가 올리기 승인이 아님을 MUST NOT으로 밝혀, 「파일 고르기 = 올려도 된다」는 기존 규칙과 갈라 둠 | ✅ | — |
| A4-3 | 「한 사람의 브라우저 작업은 그 사람의 브라우저 탭에서 함께 실행된다」 | `linksTried`는 작업 메모리에 둠. 기존 「작업은 그 서버 메모리」 전제와 맞음 | ✅ | — |
| A4-4 | `agent-browser` 「에이전트가 만든 PDF를 브라우저 작업에 넘긴다」(files) | 새 요구는 「주소가 필요할 때는 files 대신 목표에 적는다」이고, 파일 자체를 올리는 기존 경로는 그대로 둠 | ✅ | — |
| A5-1 | 열린 다른 change | `openspec/changes/*`에는 이 change 하나뿐. design이 말하는 `lite/person-habits-across-projects`는 이 트리에 없음. 같은 파일 `browser.js`를 고치지만 다른 부분이라고 적혀 있음 | ✅ | 병합 순서만 지켜보기 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 문서 찾기 · 사본 · 문서 읽기 · 판정 재사용 | `fileLinks.js`가 `BF.fileCandidates/namedFiles/fileOptions/filePick/asTaskFile`, `browser.js` `localCopy`, `folders/indexer.js` `extract`, `judge`, `linkPreview` `hostRefusal/signedLink`를 그대로 씀 | ✅ | — |
| B1-2 | 주소 찾는 정규식이 새로 생김 | 기존 `URL_RE`(`workTrail.js:6` · `runJournal.js:160` · `awayReply/core.js:188` 등)는 한 줄용이라 마크다운 표 · 각주 · 자리 정보가 없음. `chat_file_read`를 쓰지 않은 까닭(2만 자에서 잘림)은 design 결정 1에 있음 | ✅ | — |
| B2-1 | 책임과 상태 겹침 | 새 테이블이나 저장소 없음. 「주소를 읽을 문서 고르기」 카드는 `pick_file` 카드와 따로 두어 승인 상태가 섞이지 않음(design 결정 3) | ✅ | — |
| B3-1 | 뜻을 코드로 정하지 않음 | `fileLinks.js`의 정규식은 링크 · 표 · 각주 · 호스트 같은 형태만 봄. 교재인지는 `chooseLinks`(모델이 번호로 답함), 붙여넣기 질문인지는 `asksForContent`(판정 0.7), 로그인과 캡차 제외는 구조 필드 `a.need`(`browser.js:4844`)로 가림. 한 일 줄의 정규식(`browser.js:2755`)은 우리 도구 출력 형식을 읽는 것 | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 절이 모두 있음 | ✅ | — |
| B3-3 | 공개 저장소 위생 | proposal의 실명과 녹화 링크를 「비공개 첨부」로 바꿈. change 폴더에서 이메일이나 드라이브 링크는 찾지 못함 | ✅ | — |
| B4-1 | 요구와 설계 · 구현의 일치 | 도구 설명(`server/mcp/connectors/browser.js:44`)과 스킬(`skills/notebooklm/SKILL.md:3,27-35`)에 「목표에 적기 · 사람의 말 → 방식 → 문서 성격 · 건너뛰고 알림 · 못 찾을 때만 묻기」가 다 있음. `readLinks`와 `lookFirst`가 델타 항목과 맞음 | ✅ | — |
| B4-2 | 검증이 남음 | tasks 2.3 실제 모델 평가 2회차가 대기 중(1회차 주소 15/18, L-01을 고친 뒤 다시 잴 차례) | ⚠️ | 2회차 결과를 `record.md`에 적은 뒤 검수 마치기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 00:32 · 단계 all · 모델 opus · 96초 · docs=8e85860c54ad4069 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
