# 검증 — arch-offer-dedupe-db (2026-12-13 05:58 · 단계 A+B)

## 요약
proposal · 스펙 델타(chat-to-project ADDED 1 · MODIFIED 1) · design · tasks와 운영 SQL 087을 읽었습니다. 관련 스펙(file-multi-select · mail-card-actions · thread-to-project)과 바뀐 코드(chatProject · store)도 대조했습니다. 설계 방향(부분 고유 색인 + `insert … on conflict do nothing`)은 원칙 C4와 기존 방식(085)에 맞습니다. 다만 고칠 것이 두 가지 있습니다. design.md에 스키마가 꼭 두라는 classDiagram과 「배포 변화 없음」 줄이 없습니다. ADDED 요구 본문에는 스펙 규칙이 금지하는 파일 경로가 들어 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 「위임 판단: 동작은 그대로」와 실제 동작 차이 | proposal 「확인할 것 · 위임 판단」 ↔ 델타 ADDED 둘째 항목 · design 결정 5(동시 두 요청이면 모델을 두 번 부르고, 한도 끝에서는 429 가능) | ⚠️ | proposal 위임 판단에 「동시 두 요청의 모델 호출 · 한도 계수만 달라짐」을 적는다 |
| A1 | ADDED와 MODIFIED 사이의 모순 | 델타 MODIFIED 「…동시에 두 번 눌러도 카드는 하나다. 앱 서버가 여러 대여도 같다(이 스펙 ADDED 참조)」 | ✅ | — |
| A1 | design 머리말의 요구 제목이 델타와 다름 | design.md 머리말 「…열린 카드 **하나는** 서버가 여러 대여도 하나다」 ↔ 델타 「…열린 카드는 서버가 여러 대여도 하나다」 | ⚠️ | 제목을 델타와 같게 맞춘다 |
| A2 | 관찰 가능한 결과 · 시나리오(동시 · 다시 누름 · 닫힌 뒤 · 이미 겹친 행 · DB 거절) | 델타 OD-I-01~05 | ✅ | — |
| A2 | 세 번 실패하면 409 `busy`인데 시나리오가 없음 | 델타 ADDED 넷째 항목 · design 시험 OD-I-01 「세 번 뒤 null」 | ⚠️ | 단위 시나리오 하나(또는 OD-I-01 AND 줄)로 409 `busy` 응답을 명시한다 |
| A2 | 087 정리 때 같은 열쇠의 making 카드가 둘이면 돌고 있는 「만들기」 하나가 닫힘 | `server/sql/087_offer_once.sql` 정렬(making 우선 → 최신) · 델타 ADDED 다섯째 항목 | ⚠️ | 드문 경우임을 design Risks에 한 줄 적는다(닫힌 카드의 진행 중 「만들기」가 어떻게 끝나는지) |
| A3 | 여러 대 · 테넌트 · 권한 | design 결정 6(상태는 DB 한 곳, 방 id가 회사마다 다름). 권한 경로는 바뀌지 않음 | ✅ | — |
| A3 | 같은 규칙 C4의 남은 메모리 상태(카드 수 한도 `offered`, 사본 자리 `going`) | design Non-Goals · Risks 「같은 규칙의 다른 자리」(범위 밖, 까닭 있음) | ⚠️ | 아키텍처 점검 장부에 별도 항목으로 남겼는지 확인한다 |
| A3 | 운영 설정 · 문서 | 새 환경 변수 없음. 운영 SQL은 deploy.json prod_sql + verify | ✅ | — |
| A3 | 배포 사이 창(예전 코드가 500 23505를 냄) · 색인을 만드는 동안 쓰기가 기다림 | design Risks 「배포 순서」 · 「색인 만드는 동안」 | ⚠️ | 위임 판단으로 받아들여진 위험. 운영 공지만 확인한다 |
| A4 | 같은 것을 다르게 정한 요구가 남음 | `openspec/specs/file-multi-select/spec.md:92` 「한 서버 안에서는 동시에 두 번 눌러도 카드는 하나다」. 이 change는 chat-to-project에서만 그 문장을 바꿈 | ⚠️ | file-multi-select에도 MODIFIED 델타를 둬서 「앱 서버가 여러 대여도 같다(chat-to-project ADDED)」로 맞춘다 |
| A4 | MODIFIED 델타를 빠짐없이 옮겼는가 | `openspec/specs/chat-to-project/spec.md:133-171` ↔ 델타. 「한 서버 안에서는」 줄만 바뀌고 나머지 문단 · 시나리오 4개는 그대로 | ✅ | — |
| A4 | mail-card-actions · thread-to-project와의 정합 | mail-card-actions 「…동시에 눌러도 열린 카드는 하나다」(L520)와 부딪치지 않음 | ✅ | — |
| A4 | 스펙 규칙 위반: 요구 본문에 파일 경로 | 델타 ADDED 본문 「운영 SQL `server/sql/087_offer_once.sql` — `pro_messages` 의 부분 고유 색인 셋」. config.yaml rules.specs 「파일 경로 … 쓰지 않는다」 | ❌ | 본문을 「데이터베이스의 고유 제약이 지킨다」로 추상화한다. 경로와 색인 이름은 design으로 옮긴다 |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/*`에 이 change만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 기존 것을 다시 썼는가 | 열린 카드 찾기 질의 셋을 그대로 씀(`server/lib/chatProject.js:193-214`). `addMessage`에 `once`만 더함(`server/lib/store.js:45-64`). 부분 고유 색인 방식은 085 `pro_share_links_live`와 같음 | ✅ | — |
| B1 | 답 카드의 표지 방식(`claimOffer`)을 쓰지 않은 까닭 | design 결정 1 「고르지 않은 안」(표지를 걸 행이 없음) | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다루는가 | Map 셋을 없앴음(chatProject.js에 `…Offering` 없음, Grep). 색인 조건 = 찾는 질의 조건(087:41-46 ↔ chatProject.js:194,206,212) | ✅ | — |
| B2 | 대화 옮기기 · 방 휴지통의 `update … set thread_id`가 색인에 걸릴 수 있음 | design Risks 「대화 옮기기 · 방 휴지통」(실제로는 생기지 않는다는 판단과 까닭이 있음) | ⚠️ | conversationMove 회귀에 「옮겨 갈 방에 같은 열쇠의 열린 카드가 있을 때」 시험을 하나 더하면 좋다 |
| B2 | 열쇠 없이 `on conflict do nothing`이 다른 고유 위반까지 삼킴 | design 결정 2 마지막 항목(이 갈래 셋에서만 쓰고, 기본 키는 uuid) | ✅ | — |
| B3 | 그림 형식: classDiagram 없음, 「배포 변화 없음」 줄 없음 | `openspec/schemas/spec-driven-lite/schema.yaml:113-116` · config.yaml rules.design 「classDiagram과 sequenceDiagram은 반드시」. design.md 「흐름」 절에는 sequenceDiagram과 flowchart만 있음 | ❌ | classDiagram(`<<module>>` chatProject · store · answerShare, `<<table>>` pro_messages와 색인 셋)을 더하고 「배포 변화 없음」 한 줄을 쓴다 |
| B3 | sequenceDiagram에 실패 · 다른 길(`alt` · `opt`)이 없음 | design.md 첫 그림(once가 못 찾으면 다시 넣기 · 409 `busy`는 flowchart에만 있음) | ⚠️ | 시퀀스에 `alt` 로 「once 없음 → 다시 넣기, 세 번 뒤 409」를 넣는다 |
| B3 | 머리말과 절 형식 | 상태 「구현」이 정해진 값(제안 · 채택 · 대체됨 · 폐기)이 아님. 결정 기록 · PR 줄이 없음. 「여러 사용자 · 여러 대일 때」가 따로 된 절이 아니라 결정 6. 「결과」 절이 없음 | ⚠️ | 상태를 「채택 · 2026-12-13」으로 바꾸고 PR 줄, 따로 된 절, 「결과」(시험 ID · 지켜볼 것)를 더한다 |
| B3 | 사람 말의 뜻을 코드로 읽는가 | 바뀐 코드는 DB 열쇠(filesKey · actionId · conversationId)만 비교함. 정규식이나 낱말 판정 없음 | ✅ | — |
| B3 | 공개 저장소 개인정보 | 윤가람 · 한빛상사는 스펙 전반(35개 파일)에서 쓰는 가상 인물 · 회사. 비밀값 없음 | ✅ | — |
| B4 | 설계와 요구가 맞는가 | ADDED의 항목(열린 카드 반환 · 한 문장 넣기 · 닫힌 카드 · 409 `busy` · 087 정리 · 답 카드는 따로)이 design 결정 1~5에 모두 대응함. tasks 1~4가 OD-U-01 · OD-I-01~05에 연결됨 | ✅ | — |

## 고칠 것
1. design.md 「그림」 절에 스키마가 꼭 두라는 Mermaid classDiagram이 없고, 배포 그림 대신 써야 할 「배포 변화 없음」 한 줄도 없습니다(`openspec/schemas/spec-driven-lite/schema.yaml:113-116`, config.yaml rules.design).
2. 스펙 델타 ADDED 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」 본문에 파일 경로 `server/sql/087_offer_once.sql`과 색인 구현 세부가 들어 있습니다. config.yaml rules.specs 「파일 경로 … 쓰지 않는다」를 어깁니다. 관찰 가능한 계약으로 추상화하고, 경로는 design으로 옮겨야 합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-13 05:58 · 단계 all · 모델 opus · 84초 · docs=dbfdeb461c716a7a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
