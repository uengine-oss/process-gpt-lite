# 검증 — arch-offer-dedupe-db (2026-12-13 06:04 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(chat-to-project ADDED 1 · MODIFIED 1, file-multi-select MODIFIED 1) · design · tasks를 읽었습니다. 기존 스펙 chat-to-project · file-multi-select · mail-card-actions · thread-to-project와 비교했고, 변경 코드(`chatProject.js` · `store.js` · `answerShare.js` · `087_offer_once.sql`)도 확인했습니다. 모순이나 원칙 위반은 없습니다. MODIFIED 두 개는 원문을 빠짐없이 옮겼고, 「한 서버 안에서는」 문장만 바뀌었습니다. 주의할 점은 세 가지입니다. chat-to-project Purpose의 「새 테이블과 SQL은 없다」가 이제 사실과 다릅니다. 대화 옮기기가 새 색인에 걸리는 경우는 시험하지 않았습니다. 카드 수 한도는 여전히 서버 메모리에 있습니다(범위 밖으로 까닭이 적혀 있음).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal · 델타 · design이 같은 말을 함 | proposal 「What Changes」·「확인할 것」 결정 5 ↔ chat-to-project ADDED 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」 둘째 항목(모델 두 번 · 한도 요청마다) | ✅ | — |
| A1 | 「동작은 그대로」와 「모델 두 번」 | proposal 위임 판단 「동작은 그대로」 ↔ design 결정 5 표(동시 두 요청이면 모델 두 번, 한도 끝에서 429 가능) | ⚠️ | 사람이 보는 결과는 같고 달라진 점은 문서에 적혀 있습니다. 위임 판단으로 받아들일 만합니다 |
| A1 | 정리할 때 「만드는 중인 것」이 둘인 경우 | ADDED 넷째 항목은 「만드는 중인 것(없으면 가장 새것) 하나만 남기고」라고만 적음. 둘 다 making이면 어느 쪽을 남기는지는 design Risks와 SQL `order by … created_at desc`에만 있음 | ⚠️ | 요구 문장에 「만드는 중인 것이 여럿이면 가장 새것」을 한 마디 더하면 좋겠습니다 |
| A2 | 시나리오 · 관찰 가능한 결과 | OD-I-01~05(DB 거절 · 서버 두 대에서 파일 묶음 · 메일 · 대화 · 이미 겹친 카드 정리와 다시 돌리기) | ✅ | — |
| A2 | 동시에 · 두 번 · 만든 뒤 다시 누름 · 답 카드와 섞임 | ADDED 각 항목, OD-I-01 「같은 메일이 출처인 답 카드는 들어간다」 | ✅ | — |
| A2 | 409 `busy`(세 번 다 짐) | design 결정 3 · 「결과」의 「시험하지 않은 것」 | ⚠️ | 생기기 어려운 길이라는 판단이 적혀 있습니다. 그대로 두어도 됩니다 |
| A3 | 여러 대 · 파드 장애 · 테넌트 | design 「여러 사용자 · 여러 대일 때」(상태는 DB 한 곳, 남는 표지 없음, 방 id가 회사마다 다름) | ✅ | — |
| A3 | 카드 수 한도가 서버 메모리에 있음 | `server/lib/chatProject.js:176` `offered` Map, `server/lib/fileSend.js:68` `going` Set. design Non-Goals · Risks에 「범위 밖」으로 까닭과 함께 적혀 있음 | ⚠️ | 말한 대로 아키텍처 점검 장부에 따로 올려 주세요 |
| A3 | 기존 설정 문서 | `PRO_PROJECT_OFFERS_PER_MIN`(기본 8)이 `.env.example` · 설치 문서에 없음. 이 change가 새로 만든 값은 아님 | ⚠️ | 이번 PR이나 다음 PR에서 `.env.example`에 기본값과 함께 적기를 권합니다 |
| A3 | 운영 반영 · 복구 | deploy.json prod_sql(file + verify), 087은 여러 번 돌려도 됨(`if not exists` · 겹친 것이 없으면 아무것도 바꾸지 않음). 되돌리기 방법은 design Migration Plan 3 | ✅ | — |
| A4 | MODIFIED가 원문을 다 옮겼는지 | `openspec/specs/chat-to-project/spec.md:133-171` 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」, `openspec/specs/file-multi-select/spec.md:88-104` 「고른 파일로 새 프로젝트를 시작한다」를 줄마다 맞춰 봄. 「한 서버 안에서는」 문장 말고는 같고 시나리오도 모두 있음 | ✅ | — |
| A4 | chat-to-project의 Purpose와 어긋남 | `openspec/specs/chat-to-project/spec.md:8` 「새 테이블과 SQL은 없다」 ↔ 이 change의 `server/sql/087_offer_once.sql` | ⚠️ | 아카이브할 때 Purpose 문장을 「SQL 087(부분 고유 색인 셋)」으로 고쳐 주세요 |
| A4 | mail-card-actions · thread-to-project와 맞는지 | mail-card-actions 「메일에서 프로젝트를 시작하거나 기존 프로젝트에서 이어 간다」(「같은 메일에서 … 열린 카드는 하나다」), thread-to-project 「「새 프로젝트로 옮기기」는 「프로젝트로 시작」의 확인 카드를 다시 쓰고, 만든 뒤 곧바로 옮긴다」(「대화마다 열린 카드는 하나만」)와 같은 뜻을 여러 대로 넓힘. 부딪치지 않음 | ✅ | — |
| A4 | thread-to-project 대화 옮기기가 색인에 걸릴 수 있음 | thread-to-project 「…대화를 한 프로젝트에만 옮겨야 한다」(CTE 한 문장으로 행과 메시지를 함께 옮김) ↔ design Risks 「대화 옮기기 · 방 휴지통」(23505가 나면 옮기기 실패, 시험하지 않음) | ⚠️ | 위임 판단으로 적혀 있습니다. 운영 로그 지켜보기 말고도 옮기기 하나가 색인에 걸리는 경우를 단위 시험으로 하나 남기면 좋겠습니다 |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md`에는 이 change만 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 열린 카드 찾기를 다시 씀 | `server/lib/chatProject.js:193-215` `openMoveOffer` · `openOfferForFiles` · `openOfferForMail`을 그대로 쓰고, `openOf` 하나로 묶음(256행) | ✅ | — |
| B1 | 메시지 쓰기를 다시 씀 | `server/lib/store.js:45` `addMessage`에 `once` 옵션만 더함, `server/lib/answerShare.js:125` `addInto`는 옵션을 넘김. 두 번째 쓰기 경로를 만들지 않음 | ✅ | — |
| B1 | 「살아 있는 것은 하나」 방식을 다시 씀 | `server/sql/085_share_links.sql` `pro_share_links_live`와 같은 부분 고유 색인 방식 | ✅ | — |
| B2 | 이름 없는 `on conflict do nothing` | `store.js:57`. `pro_messages`의 고유 색인은 087의 셋뿐이고(`server/sql` Grep), `once`는 그 세 갈래만 넘김 | ✅ | 나중에 `pro_messages`에 다른 고유 색인이 생기면 이 문장이 그것도 조용히 삼킨다는 주석을 `store.js`에 한 줄 남기면 좋겠습니다 |
| B2 | 답 카드와 메일 카드가 서로 막지 않음 | 색인 조건 `via = 'mail'`(087:43-44) · 답 카드 `openOfferFor`는 따로(chatProject.js:199). OD-I-01이 확인함 | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다룸 | Map 셋 없앰(chatProject.js에 `…Offering` 없음, OD-U-01). 상태는 DB 한 곳 | ✅ | — |
| B3 | config의 design 형식 | `openspec/config.yaml:33-34,59-60` ↔ design에 classDiagram · sequenceDiagram(다른 길 alt) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · 고르지 않은 안 · 결과가 있음 | ✅ | — |
| B3 | ADR 머리말 | design 4행 「결정 기록: 없음」, 작업 보드 `lite/arch-offer-dedupe-db`(config는 D-MMDD-NN · M-… 꼴) | ⚠️ | 결정 기록 번호가 없는 까닭(PO가 점검 V-43 채택, 조사 R-1213-06)은 적혀 있습니다. 보드 id 꼴만 맞추면 됩니다 |
| B3 | 뜻을 정규식 · 낱말로 읽는 코드 | 바뀐 코드는 DB 열쇠(`filesKey` · `actionId` · `conversationId`)와 `state`만 봄. 사람 말을 읽는 코드는 더해지지 않음 | ✅ | — |
| B3 | 여러 대 · 임대 · 연결 잡지 않기 | 한 문장으로 점유하고, 모델 호출 동안 DB 연결을 잡지 않음(design 결정 1, answerShare 전례 인용) | ✅ | — |
| B3 | 비밀값 · 고객 이름 | 시나리오의 이름(윤가람 · 한빛상사)은 기존 스펙 대역과 같은 꼴. 운영 보안 빈틈은 없음 | ✅ | — |
| B4 | 요구 ↔ 설계 ↔ 코드 | ADDED 각 항목(열린 카드 돌려주기 · 진 쪽이 받는 카드 · 닫힌 카드는 색인 밖 · 겹친 카드 정리 · 답 카드는 따로)이 design 결정 1-4, `087_offer_once.sql:17-46`, `chatProject.js:256-263,358-365`와 하나씩 맞음 | ✅ | — |
| B4 | 요구에 없는 일 | 진 쪽 로그 `kept=`, 409 `busy` 세 번 제한은 운영 관찰과 안전장치이고 요구와 부딪치지 않음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 06:04 · 단계 all · 모델 opus · 87초 · docs=7bd5d0bd4cde6d3a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
