# 검증 — generated-report-handoff (2026-12-25 10:34 · 단계 A+B)

## 요약
proposal · 델타 3개 · design · tasks · record, 관련 기존 스펙(`chat-artifacts` · `browser-handoff` · `chat-file-read` · `office-live-edit` · `file-download`), 변경된 코드 · 스킬 · 시험을 읽었다. 시험은 돌리지 않았다.
앞 검증의 ❌(보기 전용 보관본의 「내려받기」가 공개 사본을 만들던 것)는 코드 · 시나리오(GRH-07) · 화면 시험 코드에 반영됐고, 새 ❌ 는 없다.
가장 중요한 주의는 design 결정 2다. 기존 원본 내려받기(`GET /api/artifacts/:id/raw`)를 고르지 않은 까닭이 실제 코드와 다르다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal · 델타 · design의 방향이 같다. 사람이 여는 길과 `office_open`, 링크와 파일의 순서도 부딪치지 않는다 | proposal 「Modified Capabilities」, GRH-02 · 02b · 05c · 07, design 결정 2 · 6 | ✅ | — |
| A2 | 요구마다 결과와 시나리오가 있다. 권한 없음 · 없음 · 장애 · 크기 초과 · 취소 · 동시 열기 · 진행 중인 턴을 다룬다 | GRH-01~03d · 07, GRH-04~04c, GRH-05~05c, GRH-06 · 06b | ✅ | — |
| A3-1 | 장애 안내가 대화방 보관본에만 적용된다. 저장 키나 주소가 있는 파일(사람이 올린 첨부 등)은 저장소 장애 때도 「다시 올려 달라고 하세요」로 답한다 | `chat-file-read` 델타 「대화방 저장소가 잠시 답하지 않으면…」, `server/lib/browser.js:5078-5079`, `server/lib/chatFileRead.js:145-147` | ⚠️ | 같은 구분을 그 길에도 넣거나 「범위 밖」으로 적는다 |
| A3-2 | 넘기기에 새 크기 상한이 없고 보관본 전체를 서버 메모리로 받는다. 까닭은 적혀 있다 | `browser-handoff` 델타 「넘기는 크기의 상한은…」, design 「Risks」 | ⚠️ | 위임 판단으로 둔다 |
| A3-3 | 5분 제한은 발급한 주소에만 걸린다. 보관본 자체의 접근 규칙은 범위 밖으로 적혀 있다 | design 결정 2 「5분이 보장하는 범위」 | ⚠️ | 위임 판단으로 둔다 |
| A3-4 | proposal에 원본 녹화의 드라이브 링크가 있다. 보관된 다른 proposal에도 있는 관례지만, 공개 범위와 고객 정보 포함 여부는 확인 못 함 | `proposal.md:10` | ⚠️ | 접근 권한을 확인한다 |
| A4-1 | 기존 요구는 보기 전용 문서를 「열린 버전 그대로」 내려받는다고 한다. GRH-07은 누를 때의 보관본을 새로 받으므로, 연 뒤 다음 턴이 덮으면 화면과 다른 내용이 저장된다. 이 차이가 적혀 있지 않다 | `file-download` 「수정한 내용이 있으면 먼저 저장하고, 어떤 버전인지 알린다」, GRH-07, `src/components/OfficeSheet.vue:509-512` | ⚠️ | 「누를 때의 최신 보관본」이라는 예외를 델타에 한 줄 적는다 |
| A4-2 | 내려받기가 공개 사본 · 카드 주소를 만들지 않고, 누를 때 권한을 다시 확인한 주소를 쓴다 | `file-download` 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」, `e2e/tests/feature/generated-report-handoff.spec.js:205-214` | ✅ | — |
| A4-3 | 작업실 예외 · `office_open` · 업로드 원본 · 링크 순서는 기존 요구를 인용해 더했다. MODIFIED 델타가 없어 누락 검사 대상이 아니다 | `chat-artifacts` 「행을 누르면…」, `office-live-edit` 「에이전트가 대화의 파일을…」, `browser-handoff` 「이 대화의 파일을 사이트에 올린다」 · 「NotebookLM 스킬은 링크를…」 | ✅ | — |
| A5 | 이 작업 트리에 열린 다른 change가 없다. 별도 작업 트리의 `browser-current-output-picker`가 같은 줄을 고친다고 적혀 있다(그쪽 내용은 확인 못 함) | `openspec/changes/*/proposal.md`, design 「함께 보는 change」 | ⚠️ | 나중에 병합하는 쪽이 두 조건을 함께 시험한다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 열기 API · 대화방 저장소 모듈 · `localCopy` · `pick_file` · `attach_file`을 다시 쓴다. 새 `roomFileInfo`는 한 파일의 키 · 크기만 보는 작은 조회다 | `server/index.js:887`, `server/lib/roomStore.js:88-104`, `server/lib/browser.js:5030` | ✅ | — |
| B1-2 | design은 원본 내려받기가 「작업 공간은 있지만 그 파일이 없는 서버」에서 원본을 찾지 못한다고 한다. 코드는 파일이 없으면 경로 찾기가 실패해 대화방 저장소를 읽으므로, 이미 있는 길로도 게시 · 서명 없이 받을 수 있다 | design 결정 2 「고르지 않은 안」, `server/lib/missions.js:42-45`, `server/lib/fileCards.js:187-192`, `chat-artifacts` 「파일 메뉴와 폴더 메뉴의 「내려받기」」 | ⚠️ | 원본 내려받기 하나로 줄이거나, 지금 길을 고른 까닭을 사실에 맞게 고친다 |
| B2 | 「없음」 판정이 두 곳에서 다르다. 내려받기는 400 · 404 · `NoSuchKey`를, 서명은 404만 「없음」으로 본다. 서명이 `statusCode` 없이 400으로 답하면 503이 된다(실제로 그런 답이 오는지는 확인 못 함) | `server/lib/roomStore.js:97`, `server/lib/fileCards.js:219`, design 결정 4 | ⚠️ | 같은 판정 함수를 함께 쓴다 |
| B3-1 | ADR 머리말, classDiagram, sequenceDiagram, 「배포 변화 없음」, 여러 사용자 · 여러 대 절이 모두 있다. 새 상태는 서버 메모리에 두지 않는다 | `design.md`, `openspec/config.yaml` rules.design | ✅ | — |
| B3-2 | 변경된 코드에서 사람 말의 뜻을 정규식 · 낱말로 읽는 곳을 찾지 못했다. 정규식은 경로 · 확장자만 보고, 링크 · 파일 선택은 스킬을 읽은 모델이 한다 | `src/openPlan.js:58`, `server/lib/fileCards.js:205`, `skills/notebooklm/SKILL.md:43-52` | ✅ | — |
| B3-3 | 카드 권한은 서버가 저장소를 읽기 전에 확인한다 | `server/lib/fileCards.js:69-71`, GRH-03a | ✅ | — |
| B4-1 | 끝난 카드 · 진행 중인 턴 · 거부된 경로의 처리와 장애 문구가 델타 · 설계 · 코드에서 같다 | GRH-04~04c, design 결정 4 · 5, `server/lib/browser.js:5029`, `server/lib/browser.js:5062-5072` | ✅ | — |
| B4-2 | design은 시험 결과가 record에 있다고 하지만, record의 「검증 반영」은 2회차까지다. 내려받기(GRH-07)와 400 처리를 고친 뒤의 실행 결과가 없다 | design 「결과」, `tasks.md` 1.10 · 2.1, `record.md:28-38` | ⚠️ | 3회차 반영 내용과 다시 돌린 시험 결과를 record에 적는다 |
| B4-3 | 운영 화면 확인(2.4)과 실제 모델 계획 평가(2.5)가 남았고 까닭이 적혀 있다 | `tasks.md` 2.4 · 2.5 | ⚠️ | 2.5는 검수 때, 2.4는 배포 뒤 확인하고 record에 남긴다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-25 10:34 · 단계 all · 모델 opus · 89초 · docs=369f8442d5417574 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
