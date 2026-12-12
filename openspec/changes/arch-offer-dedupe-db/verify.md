# 검증 — arch-offer-dedupe-db (2026-12-13 06:02 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(chat-to-project ADDED 1 · MODIFIED 1, file-multi-select MODIFIED 1) · design · tasks · deploy.json을 읽었습니다. 변경된 코드(`server/lib/chatProject.js` · `server/lib/store.js` · `server/sql/087_offer_once.sql`)와 기존 스펙(chat-to-project · file-multi-select · mail-card-actions · thread-to-project)도 맞춰 보았습니다. 메모리 Map 셋은 실제로 없어졌습니다. 부분 고유 색인 셋과 `on conflict do nothing`이 열린 카드를 찾는 질의와 같은 열쇠 · 조건을 써서 여러 대 문제를 해결합니다. 모순이나 원칙 위반은 없습니다. 주의할 점은 세 가지입니다:
- proposal의 Capabilities에 file-multi-select MODIFIED가 빠졌습니다.
- 카드 수 한도(`offered` Map)가 아직 서버 메모리에 있습니다. design의 Non-Goals · Risks에 까닭과 함께 적혀 있습니다.
- 대화 옮기기 · 되돌리기가 색인에 걸리는 경우는 시험하지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함 | proposal 「What Changes」(색인 + on conflict, 세 갈래 모두) = chat-to-project ADDED 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」 | ✅ | — |
| A1 | proposal의 Capabilities가 델타와 다름 | proposal 「Capabilities」는 `chat-to-project`만 적음. 실제 델타에는 `file-multi-select` 「고른 파일로 새 프로젝트를 시작한다」 MODIFIED도 있음(design 머리말 「스펙」에는 적혀 있음) | ⚠️ | proposal Capabilities · Impact에 file-multi-select MODIFIED를 더하기 |
| A1 | 「카드 하나」와 「모델 두 번」이 맞물림 | ADDED 둘째 줄(두 요청 모두 모델을 부를 수 있음) ↔ file-multi-select 「다시 누르면 … 모델도 다시 부르지 않는다」. 뒤의 것은 차례로 누를 때의 말이라 부딪치지 않음 | ✅ | — |
| A2 | 시나리오가 있음 | OD-I-01~05: 서버 두 대에서 파일 · 메일 · 대화, DB 거절, 이미 겹친 카드 정리, 다시 돌리기 | ✅ | — |
| A2 | 진 쪽이 끝내 카드를 못 받는 경우 | design 결정 3(세 번 뒤 409 `busy`)은 있지만 ADDED 요구 · 시나리오에는 없음. design 「결과」에 「시험하지 않은 것」으로 적힘 | ⚠️ | ADDED에 「먼저 들어간 카드가 그사이 닫히길 거듭하면 409 `busy`(답 카드와 같은 말)」 한 줄 더하기 |
| A3 | 여러 대 · 공유 저장소 | ADDED 본문 「데이터베이스의 고유 제약이 지킨다」, design 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| A3 | 카드 수 한도가 대수만큼 느슨해짐 | file-multi-select MODIFIED 「카드는 한 사람이 1분에 8장까지다」인데 `offered` Map은 서버마다 셈(`chatProject.js:185`). design Non-Goals · Risks에 「범위 밖」으로 까닭이 적힘 | ⚠️ | 아키텍처 점검 장부에 따로 올리기(design에 적은 대로). 스펙 문장에 「지금은 서버마다 셈」을 적어 두면 좋음 |
| A3 | 운영 반영 중 실패 · 복구 | design Risks: 배포 사이의 500(23505), `concurrently` 없이 색인을 만드는 동안 쓰기가 기다림, 정리와 색인 사이의 경쟁은 다시 돌려 해결. Migration Plan에 되돌리는 법이 있음 | ✅ | — |
| A3 | 개인정보 · 공개 저장소 | 시나리오의 「윤가람」 · 「한빛상사」는 기존 스펙에도 쓰는 예시 이름. 비밀값 · 이메일 없음 | ✅ | — |
| A4 | MODIFIED가 원래 요구를 빠짐없이 옮김 | `openspec/specs/chat-to-project/spec.md:133-171`과 델타를 맞춰 봄. 바뀐 곳은 「한 서버 안에서는」 문장 하나뿐이고 시나리오 4개도 그대로임. file-multi-select `:88-104`도 같음 | ✅ | — |
| A4 | 다른 스펙과의 관계 | mail-card-actions 「같은 메일에서 다시 누르거나 동시에 눌러도 열린 카드는 하나다」, thread-to-project 「대화마다 열린 카드는 하나만 둔다」를 ADDED가 여러 대로 넓힘. 부딪치지 않음 | ✅ | — |
| A4 | thread-to-project의 옮기기 · 되돌리기와 색인 | thread-to-project 「동시 요청은 한 문장의 조건부 갱신으로…」 · 「「채팅으로 되돌리기」는…」은 카드 행도 함께 옮김. 옮겨 가는 방에 같은 열쇠의 열린 카드가 있으면 23505로 옮기기가 실패할 수 있음. design Risks에 「실제로는 생기지 않는다고 봄 · 시험하지 않음」으로 적힘 | ⚠️ | 되돌리기(프로젝트에서 채팅으로)에서 열린 files 카드가 겹치는 경우를 시험 하나로 확인하기. 아니면 thread-to-project에 「겹치면 옮기지 않음」 결과를 적기 |
| A5 | 열린 다른 change | `openspec/changes/*` 가운데 이 change 말고는 열린 것이 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 기존 찾는 질의를 다시 씀 | `chatProject.js:193-215` `openOfferForFiles` · `openOfferForMail` · `openMoveOffer`를 그대로 쓰고, 색인 조건을 그 모양에 맞춤 | ✅ | — |
| B1 | 기존 쓰기 경로 · 방식을 다시 씀 | `store.js:45` `addMessage`에 `once` 옵션만 더함. 「살아 있는 것은 하나」 방식은 `085_share_links.sql`과 같음. 두 번째 구현이 없음 | ✅ | — |
| B1 | 답 카드의 표지(`claimOffer`)를 쓰지 않은 까닭 | design Context · 결정 1(파일 묶음 · 대화에는 표지를 걸 행이 없음) | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다룸 | Map 셋을 없앰(Grep: `server/` 안에 `filesOffering` · `mailOffering` · `moveOffering`는 시험과 SQL 주석에만 남음). 상태는 `pro_messages` 한 곳 | ✅ | — |
| B2 | 대상 없는 `on conflict do nothing` | `pro_messages`의 고유 색인은 087의 셋뿐이고(Grep `server/sql`) 기본 키는 uuid라 다른 충돌을 삼키지 않음. 나중에 고유 색인이 늘면 조용히 `busy`가 될 수 있음 | ⚠️ | `store.js:41` 주석에 「pro_messages에 다른 고유 색인을 더하면 once 경로를 다시 볼 것」을 남기기 |
| B3 | config 형식 | ADR 머리말 · Context · Goals · Decisions(고르지 않은 안) · classDiagram · sequenceDiagram(alt 다른 길) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음(`openspec/config.yaml:33-34,59-60`) | ✅ | — |
| B3 | 뜻을 정규식 · 낱말로 읽는 코드 | 바뀐 코드는 SQL · 저장 경로뿐이고 사람 말의 뜻을 판정하는 코드는 없음 | ✅ | — |
| B3 | 규칙 C4의 남은 자리 | `offered` Map(`chatProject.js:185`)과 `lib/fileSend.js`의 `going`이 아직 서버 메모리에 있음. design Non-Goals · Risks에 「비용 한도라 범위 밖」으로 까닭이 적힘 | ⚠️ | 장부에 V-항목으로 따로 올리기 |
| B3 | 새 환경 변수 | 없음(`PRO_PROJECT_OFFERS_PER_MIN`은 기존 값) | ✅ | — |
| B3 | 운영 SQL | `deploy.json` prod_sql에 file과 verify가 있고, 087은 여러 번 돌려도 됨(`if not exists`, 정리 update는 겹친 것이 없으면 바뀌는 것 없음) | ✅ | — |
| B4 | 요구가 설계에 들어감 | ADDED 다섯 줄이 각각 design 결정 1~5와 맞물림. 정리 규칙(making 먼저, 없으면 가장 새것, `closed: duplicate`)이 `087_offer_once.sql:17-39`와 같음 | ✅ | — |
| B4 | 설계가 요구에 없는 일을 함 | 409 `busy` 길(결정 3)은 요구에 없음(A2와 같은 지적) | ⚠️ | A2 조치와 함께 고치기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 06:02 · 단계 all · 모델 opus · 84초 · docs=d7984c43962f330e · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
