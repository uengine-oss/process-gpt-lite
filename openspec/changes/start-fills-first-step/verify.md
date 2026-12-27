# 검증 — start-fills-first-step (2026-12-27 11:20 · 단계 A+B)

## 요약
proposal, 스펙 델타 7개, design, tasks, record를 기존 스펙 원문과 서버 · 화면 코드에 견주었다. 읽기만 했고 시험은 돌리지 않았다.
❌는 찾지 못했다. 지난 검증이 짚은 메일 문구와 design의 개수는 고쳐져 있다.
먼저 볼 ⚠️는 채팅의 시작 카드다. 첫 단계가 이미 끝난 건에도 「「<첫 단계>」부터 시작했어요 · 여기부터」라고 보인다(A4-2).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 논리 모순 · proposal과 델타 | process-board 「신청은 그 정의의 기존 프로세스 시작이다」 · 「요청 글로 시작한 건은 첫 단계를 채울 때만 끝낸다」 · 「첫 단계의 출력은 요청 내용으로 채워져 열린다」가 끝내는 경우와 여는 경우를 같게 나눈다. mail-thread-flow 델타도 같은 규칙을 가리킨다 | ✅ | — |
| A2 | 결과와 시나리오 | 모델 무응답, 권한 없음, 두 번 시작, 내용 없음, 단계 하나, 서버 멈춤, 고친 글과 문서, 되감은 건의 시나리오가 있다 | ✅ | — |
| A3-1 | 권한 · 시간 한도 | 할 일 확인은 제출과 같은 권한 검사를 지난다(`server/lib/engine.js:214`). 확인은 25초(`server/lib/stepCheck.js:11`), 카드의 읽기와 판단은 각 15초다(`server/lib/firstStep.js:79`) | ✅ | — |
| A3-2 | 확인 횟수 한도 | 따로 두지 않고 사람마다의 모델 사용 한도에 기댄다고 design 「여러 사용자 · 여러 대일 때」에 적혀 있다 | ⚠️ | 그대로 둔다(위임 판단) |
| A4-1 | MODIFIED가 원문을 옮겼는지 | 바뀐 요구 12개(process-board 4 · company-data 3 · 나머지 다섯 스펙 1개씩)를 원문과 견주었다. 뜻을 바꾼 문장 말고 빠진 요구는 찾지 못했다 | ✅ | — |
| A4-2 | 채팅의 시작 카드 문구 | map-case-view 「지도에서 바로 도는 건은 인스턴스 화면에서 연다」의 시나리오 「채팅에서 시작한 건」은 카드가 「요청 검토」부터 시작했다고 말한다. 카드는 첫 단계가 끝났어도 같은 말을 한다(`src/components/ontology/OntoEntryCard.vue:206,287,293`). 서버가 카드에 남기는 값에도 첫 단계를 끝냈다는 사실이 없다(`server/routes/ontology.js:221`) | ⚠️ | 메일 문구처럼 「요청의 내용으로 끝냈어요」를 카드에도 둔다. 두지 않으면 까닭을 record에 적는다 |
| A4-3 | 바꾸지 않은 요구의 옛말 | process-board 「지도의 프로세스도 보드다…」에 「시작 카드로 시작하는 길도 그대로다」가 남는다(`openspec/specs/process-board/spec.md:273`). 이제 카드도 첫 단계를 끝낼 수 있다 | ⚠️ | 새 요구를 가리키는 말로 고친다 |
| A4-4 | 일괄 처리 · Home 카드 | 완료 기준을 확인하지 않는 까닭이 design D4와 record A16에 있고, process-map-formal 델타에도 적혀 있다 | ⚠️ | 그대로 둔다(위임 판단) |
| A5 | 열린 다른 change | `process-board-case-flow`와 `process-system-of-record`에는 `e2e` 그림만 있고 `.md` 문서와 스펙 델타가 없다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 재사용 | 판단은 `run.js`의 `checkCheckpoints`, 칸은 `stepUi/fields.js`, 지난 값은 기존 `pro_sor_outbox` 순서를 쓴다. 화면 넷이 `handInCheck.js` 하나를 같이 쓴다 | ✅ | — |
| B1-2 | 서명 도장의 반복 | `createHmac`을 쓰는 파일이 `server/lib`에 14개다. design 「결과」에 뒤로 미룬 일로 적혀 있다 | ⚠️ | 후속 작업으로 등록한다 |
| B1-3 | 본판의 동작 | 완료 기준 검사가 본판에서 꺼져 있고 API가 없다는 근거는 design Context의 설명뿐이다. 본판 코드는 보지 않아 확인 못 함 | ⚠️ | 본판을 볼 수 있는 사람이 한 번 확인한다 |
| B2 | 상태와 책임 | 시작이 첫 단계를 끝내면 건에 둔 사본을 지운다(`server/lib/ontology/mapengine.js:666`). 옛 이음의 Lite 쪽 변경은 행을 잠근 트랜잭션 하나다(`server/lib/sor/snapshots.js:64-92`) | ✅ | — |
| B3-1 | 사람 말의 뜻 | `firstStep.js` · `stepCheck.js` · `snapshots.js` · `handInCheck.js`의 정규식과 목록은 날짜 꼴, 도장, key, 자료 형식만 본다. 칸 읽기와 기준 판단은 모델이 한다 | ✅ | — |
| B3-2 | 그림 · 여러 대 · 설정 | classDiagram, sequenceDiagram 둘, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절이 있다. `firstStep.js`와 `stepCheck.js`에 새 환경 변수는 보이지 않는다 | ✅ | — |
| B4-1 | 설계와 요구의 일치 | D1~D7이 델타의 요구와 짝이 맞는다. 메일에서 첫 단계를 끝냈을 때의 문구는 코드와 시험에도 있다(`server/lib/mailFlow.js:294`, `server/test/mailFlow.integration.test.js:214-215`) | ✅ | — |
| B4-2 | 서버가 멈춘 건의 「요청」 탭 | process-board 「지도 건의 업무 화면」은 첫 단계가 끝난 건에서만 탭을 뺀다. `trigger.first`는 건을 만들 때 적힌다(`mapengine.js:640`). 그래서 끝내기 전에 서버가 멈추면 첫 단계가 열려 있어도 탭이 없다(`server/lib/boards/work.js:58`). 적은 값은 칸에 채워져 보인다 | ⚠️ | 첫 단계의 할 일이 실제로 끝났는지도 함께 보거나, 이 예외를 스펙에 적는다 |
| B4-3 | 「그대로 두기」 뒤 다시 보내기 | 코드는 닫은 항목을 다시 열지 않는다(`server/lib/sor/outbox.js:34-37,302`). `start-fills-data` 시험에는 옛 이음의 두 값 물음을 그렇게 닫은 뒤 다시 보내는 경우가 없다 | ⚠️ | SF-D-04에 그 경우를 더한다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-27 11:20 · 단계 all · 모델 opus · 107초 · docs=7bc58975429cb892 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
