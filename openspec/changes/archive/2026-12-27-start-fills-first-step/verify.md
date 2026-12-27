# 검증 — start-fills-first-step (2026-12-27 11:32 · 단계 A+B)

## 요약
proposal, 스펙 델타 7개, design, tasks, record를 기존 스펙 원문, 서버 · 화면 코드와 견주었다. 읽기만 했고 시험은 돌리지 않았다.
❌는 찾지 못했다. 델타끼리의 모순도, MODIFIED에서 까닭 없이 빠진 요구도 없다.
먼저 볼 ⚠️는 둘이다. 채팅 시작 카드는 첫 단계가 끝난 건에도 「부터 시작했어요」라고 말한다(A4-2). 이름 붙은 칸이 있는 첫 단계로 되감으면 적었던 값이 칸에 돌아오지 않는다(B4-2).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 논리 모순 · proposal과 델타 | process-board 델타의 「신청은 그 정의의 기존 프로세스 시작이다」 · 「요청 글로 시작한 건은 첫 단계를 채울 때만 끝낸다」 · 「첫 단계의 출력은 요청 내용으로 채워져 열린다」가 끝내는 경우와 여는 경우를 같게 나눈다. 내용 없는 시작의 예외도 proposal과 델타가 같다 | ✅ | — |
| A2 | 결과와 시나리오 | 모델 무응답, 권한 없음, 두 번 시작, 내용 없음, 단계 하나, 서버 멈춤, 고친 글과 문서, 옛 이음의 되감은 건에 시나리오가 있다 | ✅ | — |
| A3-1 | 권한 · 시간 한도 | 할 일 확인은 제출과 같은 권한 검사를 지난다(`server/lib/engine.js:214`). 확인은 25초(`server/lib/stepCheck.js:11`), 카드의 읽기와 판단은 각 15초다(`server/lib/firstStep.js:79`) | ✅ | — |
| A3-2 | 확인 횟수 한도 | 따로 두지 않고 사람마다의 모델 사용 한도에 기댄다고 design 「여러 사용자 · 여러 대일 때」에 적혀 있다 | ⚠️ | 그대로 둔다(위임 판단) |
| A4-1 | MODIFIED가 원문을 옮겼는지 | 바뀐 요구 12개(process-board 4 · company-data 3 · 나머지 다섯 스펙 1개씩)를 원문과 견주었다. 일부러 바꾼 문장 말고 빠진 요구는 찾지 못했다 | ✅ | — |
| A4-2 | 채팅 시작 카드의 문구 | 카드는 첫 단계가 끝났어도 「「<첫 단계>」부터 시작했어요」 · 「여기부터」를 보인다(`src/components/ontology/OntoEntryCard.vue:206,287,293`). 서버가 카드에 남기는 값에도 끝냈다는 사실이 없다(`server/routes/ontology.js:221`). mail-thread-flow 델타는 같은 경우의 문구를 바꿨다 | ⚠️ | 카드에도 「요청의 내용으로 끝냈어요」를 둔다. 두지 않으면 까닭을 record에 적는다 |
| A4-3 | 바꾸지 않은 요구의 옛말 | process-board 「지도의 프로세스도 보드다…」에 「시작 카드로 시작하는 길도 그대로다」가 남는다(`openspec/specs/process-board/spec.md:273`). 이제 카드도 첫 단계를 끝낼 수 있다 | ⚠️ | 새 요구 「요청 글로 시작한 건은…」을 가리키게 고친다 |
| A4-4 | 일괄 처리 · Home 카드 | 완료 기준을 확인하지 않는 까닭이 design D4와 record A16에 있고, process-map-formal 델타에도 적혀 있다 | ⚠️ | 그대로 둔다(위임 판단) |
| A5 | 열린 다른 change | `openspec/changes`에서 archive를 빼면 proposal이 있는 change는 이것 하나다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 재사용 | 판단은 `server/lib/ontology/run.js:684`의 `checkCheckpoints`, 칸은 `stepUi/fields.js`, 지난 값은 기존 `pro_sor_outbox` 순서를 쓴다. 화면 넷이 `handInCheck.js` 하나를 같이 쓴다 | ✅ | — |
| B1-2 | 서명 도장의 반복 | `createHmac`으로 서명하는 모듈이 `server/lib`에 여럿이고 `stepCheck.js`가 하나를 더한다. design 「결과」에 뒤로 미룬 일로 적혀 있다 | ⚠️ | 공용 도우미로 모으는 후속 작업을 등록한다 |
| B1-3 | 본판의 동작 | 완료 기준 검사가 본판에서 꺼져 있고 API가 없다는 근거는 design Context의 설명뿐이다. 본판 코드는 보지 않아 확인 못 함 | ⚠️ | 본판을 볼 수 있는 사람이 한 번 확인한다 |
| B2 | 상태와 책임 | 시작이 첫 단계를 끝내면 건에 둔 사본을 지운다(`server/lib/ontology/mapengine.js:666`). 옛 이음의 Lite 쪽 변경은 행을 잠근 트랜잭션 하나다(`server/lib/sor/snapshots.js:64-92`) | ✅ | — |
| B3-1 | 사람 말의 뜻 | `firstStep.js` · `stepCheck.js` · `snapshots.js` · `handInCheck.js`의 정규식과 목록은 날짜 꼴, 도장, key, 자료 형식만 본다. 칸 읽기와 기준 판단은 모델이 한다 | ✅ | — |
| B3-2 | 그림 · 여러 대 · 설정 | classDiagram, sequenceDiagram 둘, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절이 있다. `firstStep.js`와 `stepCheck.js`에 새 환경 변수는 없다 | ✅ | — |
| B4-1 | 설계와 요구의 일치 | D1~D7이 델타의 요구와 짝이 맞는다. 제안의 45초 한도도 코드와 같다(`server/lib/sor/bind.js:166`) | ✅ | — |
| B4-2 | 첫 단계로 되감았을 때 | 시작이 첫 단계를 끝내면 `trigger.filled`를 지운다(`mapengine.js:666`). 지도에서 바로 도는 건을 되감으면 요청 글이 `result` 하나로만 채워진다(`mapengine.js:797`). 이름 붙은 칸은 빈다. 델타와 design에 이 경우의 말이 없다 | ⚠️ | 앞서 낸 값을 칸마다 채우거나, 비워 여는 까닭을 record에 적는다 |
| B4-3 | 서버가 멈춘 건의 「요청」 탭 | process-board 「지도 건의 업무 화면」은 첫 단계가 끝난 건에서만 탭을 뺀다. `trigger.first`는 건을 만들 때 적힌다(`mapengine.js:640`). 끝내기 전에 서버가 멈추면 첫 단계가 열려 있어도 탭이 없다(`server/lib/boards/work.js:58`). 적은 값은 칸에 채워져 보인다 | ⚠️ | 첫 단계의 할 일이 실제로 끝났는지도 함께 보거나, 이 예외를 스펙에 적는다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-27 11:32 · 단계 all · 모델 opus · 93초 · docs=d9a6224a20e48cb9 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
