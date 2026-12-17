# 검증 — db-disconnect-no-crash (2026-12-17 21:06 · 단계 A+B)

## 요약
proposal · 새 스펙 `db-resilience` 델타 · design · tasks를 읽었습니다. 실제 코드(`server/lib/dbGuard.js` · `supa.js` · `projectMining.js` · `ontology/store.js` · `team/messenger.js` · `pdfPageJobs.js`)도 Grep해서 대조했습니다. 서버 쪽 연결 묶음 셋과, 묶음 밖에서 따로 여는 연결 둘이 모두 한 도우미를 거칩니다. 원칙을 어긴 곳이나 다른 스펙과 부딪치는 곳은 없습니다. 고치면 좋은 곳은 세 가지입니다.
- 대화방 알림 수신 연결은 끊길 때 「[db] connection lost」가 아니라 자기 기록 줄을 남깁니다. 스펙의 「연결마다 한 줄」과 조금 다릅니다.
- 회귀 시험이 PostgreSQL이 없는 곳에서는 건너뜁니다.
- pg-pool 내부 필드(`_queryable`)에 기댑니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙이 같은 말을 하는지 | proposal 「What Changes」(풀 · `pool.connect()` 클라이언트에 error 처리기를 달고, 그 요청만 실패)와 스펙 두 요구가 일치합니다 | ✅ | — |
| A1 | 「연결마다 한 줄」과 알림 수신 연결 | spec 「…계속 응답한다」 DBX-U-02 「연결마다 「[db] connection lost (<연결 묶음>)」 한 줄」. 그런데 `messenger.js:677`의 살아 있는 알림 수신 연결은 자기 리스너로 「[rooms feed] reconnecting」을 남깁니다. `guardClient`는 리스너를 뗀 뒤에야 붙습니다 | ⚠️ | 스펙에 「다시 연결하는 연결은 자기 기록 줄로 대신한다」는 예외를 한 줄 적기 |
| A1 | 기록에 접속 설정을 남기지 않음(MUST NOT) | design Risks에 까닭이 적혀 있습니다: 연결된 뒤의 이벤트 문구에는 주소가 없고, 접속 실패는 이벤트가 아니라 그 요청의 오류로 돌아갑니다. 코드도 `slice(0,200)`로 문구만 남깁니다 | ✅ | — |
| A2 | 관찰 가능한 결과와 시나리오 | DBX-U-01~03(쉬는 연결 · 쥔 연결 · 진행 중 질의 · 따로 연 연결 · 재시작), F-DBX-01 · 02(실패 → 다시 이어짐 → 다시 저장 → 새로 고침) | ✅ | — |
| A2 | 빠진 흐름: 트랜잭션 없이 여러 번 쓰는 경로가 반쯤 남음 · 서버가 다시 시도하지 않음 | 스펙 본문에 「범위 밖이며 이번 변경으로 달라지지 않는다」로, design Non-Goals에 까닭과 함께 적혀 있습니다 | ⚠️ | (위임 판단으로 적혀 있음 — 그대로 둬도 됨) |
| A3 | 여러 대 · 작업 파드 | 스펙에 「별도 작업 파드도 … 똑같이 따른다」가 있습니다. `pdfPageJobs.js:26`이 `supa.js`의 pool을 쓰므로 실제로 보호됩니다 | ✅ | — |
| A3 | DB가 오래 돌아오지 않을 때의 연결 시간 제한 | design Risks: 기본 묶음에는 연결 시간 제한이 없어 요청이 오래 기다릴 수 있다고, 「범위 밖 · 기존과 같음」으로 적었습니다 | ⚠️ | (위임 판단 — 따로 change로 다루기) |
| A3 | 운영 설정 · 문서 | 새 환경 변수가 없습니다(`PRO_LOCK_POOL_MAX`는 이미 `server/.env.example:450`에 있음). 휴대폰 390 · 밤 테마는 F-DBX-02가 다룹니다 | ✅ | — |
| A4 | 기존 스펙과 겹침 | `openspec/specs/db-resilience/spec.md`는 아직 없고(e2e 결과 파일만 있음) 이번이 새 능력입니다. 「pro_chats」 · 「데이터베이스 재시작」으로 Grep했지만 같은 것을 정한 스펙이 없습니다 | ✅ | — |
| A4 | run-journal 「경로가 뜻밖의 오류로 「처리하지 못했어요」라고 답하면 그 까닭이 남고…」 | 그 요구는 `/api/ontology/*`만 대상입니다(`routeErrors.js`를 쓰는 곳은 `routes/ontology.js`뿐). 팀 메신저 경로의 「처리하지 못했어요.」와 부딪치지 않습니다 | ✅ | — |
| A4 | messenger-dock 「대화방 이름」 시스템 줄 | F-DBX-01의 「정하윤님이 대화방 이름을 「3분기 견적 검토」로 바꿨어요」는 messenger-dock spec 167~173행과 같습니다. 다만 「설정 창이 같은 자리에서 실패를 알리고 입력을 그대로 둔다」는 db-resilience에만 있습니다 | ⚠️ | messenger-dock 쪽에도 실패할 때의 설정 창 동작을 두거나, 그쪽을 가리키기 |
| A5 | 열린 다른 change와 겹침 | archive를 빼면 열린 change가 없습니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 재사용 · 두 번째 구현 없음 | 보호하는 곳이 `server/lib/dbGuard.js` 한 곳입니다. `supa.js:25,31`, `projectMining.js:354`, `ontology/store.js:147,178`, `messenger.js:672`가 모두 이것을 씁니다. 서버 코드에서 `new pg.Pool`을 직접 만드는 곳은 없습니다(시험 파일만 있음). 비슷한 도우미(`withClient` 등)도 따로 없습니다 | ✅ | — |
| B2 | 기존 계약 · 책임과의 충돌 | 각 경로의 오류 응답과 화면 문구를 바꾸지 않습니다(Decision 3). 묶음 상한(10 · 3 · 4)도 그대로입니다. 묶음의 `pool.on('error')`는 `dbGuard`로 옮겨져 한 곳에 있습니다 | ✅ | — |
| B2 | pg-pool 내부 동작에 기댐 | design Risks에 적혀 있습니다: `_queryable`(pg-pool 3.x 내부 필드)에 기대고, pg를 올릴 때 회귀 시험이 이를 잡습니다. 그런데 `e2e/README.md:5590`을 보면 그 시험(`dbDisconnect.test.js`)은 PostgreSQL 실행 파일(`pg_ctl` · `initdb`)이 없으면 건너뜁니다 | ⚠️ | CI에서 이 시험이 건너뛰지 않게 하거나, 건너뛸 때 눈에 띄게 알리기 |
| B3 | 헌법: design 형식 | ADR 머리말, Context, Goals/Non-Goals, 결정마다 「선택하지 않은 안」, classDiagram, sequenceDiagram(주 흐름과 고치기 전의 다른 길), 「배포 변화 없음」, 여러 사용자 · 여러 대 절, Risks, 결과가 모두 있습니다 | ✅ | — |
| B3 | 헌법: 뜻을 정규식 · 낱말로 읽지 않음 · 상태를 프로세스 메모리에 두지 않음 | `dbGuard.js`는 오류 문구를 기록만 하고, 그 뜻으로 갈래를 나누지 않습니다. 새로 두는 상태도 없고 리스너뿐입니다 | ✅ | — |
| B3 | 스펙에 구현 세부를 쓰지 않음 | 스펙에는 함수 · 경로 이름이 없습니다. `pg_terminate_backend`와 `57P01`은 SQL 키워드 · 오류 코드라 써도 됩니다. 정하윤 · 박도윤은 기존 스펙들에서 쓰는 가상 인물입니다 | ✅ | — |
| B4 | 요구가 설계에 다 들어갔는지 | 쉬는 연결 · 쥔 연결 · 진행 중 질의 · 따로 연 연결은 Decisions 1 · 2에, 그 요청만 실패 · 회복 · 화면 동작은 Decision 3과 흐름 그림에 있습니다. `/api/config`는 `index.js:296`에서 시간 제한과 함께 DB 실패를 견디므로 「계속 답한다」가 성립합니다 | ✅ | — |
| B4 | 설계가 요구에 없는 일을 하는지 | 없습니다. 「uncaughtException 처리기를 두지 않음」은 Non-Goals에 적혀 있습니다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-17 21:06 · 단계 all · 모델 opus · 95초 · docs=0f5ca6d588471a3a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
