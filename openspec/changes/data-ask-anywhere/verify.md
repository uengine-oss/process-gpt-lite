# 검증 — data-ask-anywhere (2026-12-29 11:38 · 단계 A+B)

## 요약
제안 · 설계 · 델타 스펙 3개 · 할 일 · 기록과, 관련 서버 · 화면 코드 · 시험 파일을 읽어 견주었다. 읽기만 했고 시험은 돌리지 않았다.
지난 검증의 ❌ 2개(채팅에서 「다시 찾기」 · 넓혀 찾기가 화면을 떠나면 멈추던 것, 배포 그림의 W2 표기)는 고쳐져 있고, 새 ❌ 는 없다.
남은 것 중 가장 큰 것은 회사의 실제 모델로 정답률 · 시간 · 토큰을 아직 재지 않은 것이다(tasks 2.10b).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 모순 · 떠날 때의 읽기 | `specs/company-data/spec.md:194`: 데이터 화면 · 보드 · 건의 화면은 멈추고, 채팅은 이어 읽는다고 자리마다 나눠 적음 | ✅ | 없음 |
| A2-1 | 취소 · 실패 · 못 읽음 | 같은 요구: 멈추면 「멈췄어요」와 「다시 찾기」만 남고 읽다 만 수는 보이지 않음. 읽지 못한 건은 수와 까닭을 말함(DG-07 · DG-08) | ✅ | 없음 |
| A2-2 | 권한 없음 | DG-05 · DG-06: 볼 수 없는 건은 없는 것과 같고, 여럿이 보는 방은 모두가 볼 수 있는 것만 답함 | ✅ | 없음 |
| A2-3 | 두 번 · 동시에 | DG-07 · DG-20: 한 사람에 하나씩 읽고, 나란히 고치면 지금 값을 보이고 다시 정하게 함 | ✅ | 없음 |
| A3-1 | 비기능 · 양과 시간 | `specs/company-data/spec.md:194`: 한 번에 200건 · 90초. 동시 상한은 `server/.env.example:591-596` | ✅ | 없음 |
| A3-2 | 비기능 · 답의 정확도 | tasks 2.10b 미완, `e2e/README.md:6392`: 「회사 모델로 아직 재지 않음」 | ⚠️ | 배포 전에 `measure.mjs --after` 를 회사 모델로 돌려 record.md 에 남긴다 |
| A4-1 | MODIFIED 원문 옮김 | `turn-plan` 3개 · `process-board` 2개 요구는 원문을 모두 싣고 더함. `company-data` 에서 빠진 시나리오는 새 DG 시나리오로 바뀐 것 | ✅ | 없음 |
| A4-2 | 탭 이름 | 델타와 화면(`src/views/DataView.vue:76`)은 「테이블」. 본문 `openspec/specs/company-data/spec.md:326` 은 「그림」이고 델타가 고치지 않음 | ⚠️ | 「회사 자료 화면은 휴대폰과 영어에서도 같은 일을 한다」의 탭 이름을 본문에서도 맞춘다 |
| A5-1 | 열린 change 와 겹침 | `openspec/changes/` 의 archive 밖에 다른 열린 change 없음 | ✅ | 없음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 재사용 · 묻는 길 | 채팅 · 건의 화면 · 에이전트가 `server/lib/sor/ask.js` 를 함께 씀. 모아 보는 테이블도 `query.js` · `stats.js` · `saved.js` 를 다시 씀(`gather.js:14-16`) | ✅ | 없음 |
| B1-2 | 재사용 · 읽기 줄 | `sor/reading.js` 를 기존 `pdfPageJobs.js` · `videoReadJobs.js` 와 합치지 않음. 까닭은 design.md 에 있음 | ⚠️ | 없음(적힌 판단) |
| B2-1 | 충돌 · SQL 과 설정 | `server/sql/108_data_ask_anywhere.sql` 은 새 번호이고 다시 돌려도 되는 꼴. `PRO_SOR_READ_*` 는 `.env.example` · `install/README.md` · `install/docker-compose.yml` 에 모두 있음 | ✅ | 없음 |
| B2-2 | 충돌 · 두 DB 에 걸친 쓰기 | 출처 바꾸기(`sor/source.js`)와 회사 테이블 되돌리기(`gather.js` `unraise`)는 한 트랜잭션이 아님. `unraise` 가 도중에 멈춘 것은 `gather.js:383` `heal` 이 바로잡음 | ⚠️ | 없음(까닭은 「원칙과 어긋나는 곳」) |
| B3-1 | 설계 꼴 | design.md 에 classDiagram · sequenceDiagram · 배포 그림, 여러 사람 · 여러 서버 내용이 있음 | ✅ | 없음 |
| B3-2 | 뜻을 정규식으로 읽지 않음 | `server/lib/sor/*` 의 정규식은 번호 · 날짜 · 오류 코드 같은 꼴 확인뿐. 물음의 뜻은 모델이 판단함 | ✅ | 없음 |
| B3-3 | 서버의 권한 확인 | `gather.js` · `putback.js` 가 고치기 · 지우기 · 다시 넣기 · 올리기 · 되돌리기마다 서버에서 권한을 확인함 | ✅ | 없음 |
| B4-1 | 채팅에서 이어 읽기(지난 ❌) | `server/lib/companyData.js` 의 `stays` 가 끊김 신호를 떼고 답을 대화에 남김. `server/routes/sor.js:95-99` 와 `src/components/Message.vue:508` 이 메시지를 넘김 | ✅ | 없음 |
| B4-2 | 위의 시험 범위 | `data-anywhere.integration.test.js:113-132` 는 떠난 뒤의 「다시 찾기」를 봄. 넓혀 찾기와 혼자 보기를 떠난 뒤에 보는 시험은 찾지 못함 | ⚠️ | 두 길에도 끊긴 신호로 부르는 시험을 하나씩 더한다 |
| B4-3 | 건의 화면에서 멈추기 | `src/components/board/WorkPanel.vue:193-197` 은 떠나면 멈춤. 그 건의 대화를 `Message.vue` 로 열어 누를 때 어느 쪽 규칙인지는 확인 못 함 | ⚠️ | 스펙에 그 경우를 한 줄로 밝힌다 |
| B4-4 | 값으로 답하지 못한 건의 물음 | `server/lib/boards/work.js:551` 이 오류를 삼키고 글로 답함. design.md 「설계와 달라진 것」에 적힘 | ⚠️ | 없음(적힌 판단) |
| B4-5 | 지운 값이 초안에 남음 | design.md 의 Non-Goal. `gather.js:250` 이 지울 때 단계의 자료 · 대화 · 내려받은 파일에 남는다고 알림 | ⚠️ | 없음(범위 밖) |
| B5-1 | 그림 설명 | Mermaid 5개 모두 아래에 볼 것 · 요소 표 · 흐름과 실패 길 · 까닭이 있음. 지난 ❌ 인 W2 는 「기존에 더함」으로 표와 같음 | ✅ | 없음 |

## C. 컨스티튜션
| 원칙 | 판정 | 근거(파일 · 요구) | 어긋난 까닭이 적힌 곳 |
|---|---|---|---|
| P1 | 어긋남 | tasks 2.10b: 회사의 실제 모델로 잰 기록이 없음 | 원칙과 어긋나는 곳 |
| P2 | 지킴 | `server/lib/sor/ask.js`: 뜻은 모델이 판단하고 셈은 서버가 함 | 없음 |
| P3 | 지킴 | `server/lib/sor/gather.js` · `putback.js` · `scope.js`: 권한을 서버가 확인함 | 없음 |
| P4 | 지킴 | DG-08: 읽지 못한 건을 먼저 말하고 짐작하지 않음 | 없음 |
| P5 | 어긋남 | `server/lib/sor/source.js`: 출처 바꾸기가 두 DB 에 걸쳐 한 트랜잭션이 아님 | 원칙과 어긋나는 곳 |
| P6 | 지킴 | `server/lib/sor/reading.js`: 여러 서버의 상한과 차지를 DB 에서 셈 | 없음 |
| P7 | 지킴 | 묻는 길을 `server/lib/sor/ask.js` 하나로 모아 다시 씀 | 없음 |
| P8 | 해당 없음 | 결제나 위임 승인이 없음. 자료 바꾸기는 미리 보고 누르는 것뿐 | 없음 |
| P9 | 지킴 | `server/sql/108_data_ask_anywhere.sql` 과 설치 설명. record.md 에 시험 DB 에서 세 번 돌린 기록이 있으나, 빈 DB 였는지는 확인 못 함 | 없음 |
| P10 | 지킴 | 요구마다 이어진 시험이 `e2e/README.md` 225절에 있음. 이 검증에서 돌리지는 않음 | 없음 |
| P11 | 지킴 | F-DAA-07(390 · 어둡게 · 영어). 화면 사진은 보지 않음 | 없음 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-29 11:38 · 단계 all · 모델 opus · 162초 · docs=d74569a35e72cccf · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
