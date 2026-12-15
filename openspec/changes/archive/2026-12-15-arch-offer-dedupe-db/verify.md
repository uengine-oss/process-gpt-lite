# 검증 — arch-offer-dedupe-db (2026-12-13 06:46 · 단계 A+B)

## 요약
proposal · 스펙 델타 둘(chat-to-project ADDED 1 · MODIFIED 1, file-multi-select MODIFIED 1) · design · tasks를 읽었습니다. 기존 스펙 chat-to-project · file-multi-select · thread-to-project · mail-card-actions와 맞춰 보았고, 실제 코드(`chatProject.js` · `store.js` · `answerShare.js` · `087_offer_once.sql`)도 확인했습니다. 서버 메모리 Map 셋은 실제로 없어졌습니다. 같은 일을 부분 고유 색인과 `on conflict do nothing`이 맡고, 이 방식은 기존 `085_share_links.sql`과 같아 원칙에 맞습니다. 남은 것은 모두 ⚠️입니다: 카드 수 한도 `offered` Map이 여전히 서버 메모리에 있음(범위 밖으로 적힘), 시험하지 않은 409 `busy` · 대화 옮기기 23505, 오래된 문구(chat-to-project Purpose · proposal 형식).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 일치 | proposal 「Capabilities」가 ADDED 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」 · MODIFIED 두 건을 적었고, 델타도 같음 | ✅ | — |
| A1-2 | 동시 요청 때 모델 호출 · 한도 | ADDED 본문 「두 요청 모두 모델을 불렀을 수 있고 … 한도도 요청마다 센다」. 기존 「대화에 메시지를 덧붙이기 직전에…」의 「카드 요청 한 번에 한도는 한 번만」과 맞음. 「모델을 다시 부르지 않는다」(file-multi-select)는 다시 누를 때만 해당 | ✅ | — |
| A1-3 | proposal의 「Map 셋 없앰」과 남은 `offered` Map | design Non-Goals · Risks 「같은 규칙의 다른 자리」 | ⚠️ | 범위 밖으로 까닭과 함께 적혀 있음. 점검 장부에 실제로 올렸는지 record에 남기세요 |
| A2-1 | 관찰 가능한 결과 · 시나리오 | OD-I-01~05: 동시 · 다시 누름 · 닫힌 뒤 · 이미 겹친 카드 · 다시 적용 | ✅ | — |
| A2-2 | 진 쪽이 세 번 다 못 받을 때 409 `busy` | design 결정 3 · 「시험하지 않은 것」. 스펙에는 이 결과가 없음 | ⚠️ | 스펙 ADDED에 「드물게 409 `busy` · 문구」 한 줄을 더하거나, 단위 시험(가짜 `once`)으로 덮으세요 |
| A2-3 | 대화 옮기기 · 방 휴지통이 색인에 걸림(23505) | design Risks 「대화 옮기기 · 방 휴지통」 — 「시험하지 않음」 | ⚠️ | thread-to-project 쪽 실패 결과(옮기기 실패 · 문구)를 정하거나 회귀 시험 하나를 두세요 |
| A3-1 | 여러 대 · 여러 사용자 · 테넌트 | design 「여러 사용자 · 여러 대일 때」: 상태 · 파드 장애 · 임대 불필요 · 테넌트 | ✅ | — |
| A3-2 | 카드 수 한도가 서버마다 셈 | `server/lib/chatProject.js:176` `offered` Map. 스펙 「1분에 8장」이 서버 대수만큼 느슨해짐 | ⚠️ | 위임(범위 밖)으로 적혀 있음. 따로 change를 내세요 |
| A3-3 | 배포 · 되돌리기 | design Risks 「배포 순서」(예전 코드가 500 23505), Migration Plan · deploy.json prod_sql + verify | ⚠️ | 문서화됨. 수집기가 SQL을 돌린 뒤 병합까지의 간격을 짧게 하는 것을 운영 안내에 남기세요 |
| A3-4 | 새 설정 값 | 새 환경 변수 없음(`PRO_PROJECT_OFFERS_PER_MIN`은 기존 값) | ✅ | — |
| A4-1 | MODIFIED 옮김의 완전성 | 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」(chat-to-project:123-161) · 「고른 파일로 새 프로젝트를 시작한다」(file-multi-select:88-104)와 대조함. 「한 서버 안에서는」 문장 외에는 본문 · 시나리오가 그대로 | ✅ | — |
| A4-2 | 관련 스펙과의 일관성 | thread-to-project 「「새 프로젝트로 옮기기」는 …」 「대화마다 열린 카드는 하나만 둔다」 · mail-card-actions:518 「동시에 눌러도 열린 카드는 하나다」와 맞음 | ✅ | — |
| A4-3 | chat-to-project Purpose의 「새 테이블과 SQL은 없다」 | `openspec/specs/chat-to-project/spec.md:8`. 이제 운영 SQL 087(색인 셋)이 있음 | ⚠️ | 아카이브할 때 Purpose 문장을 고치세요 |
| A4-4 | 시나리오 OD-I-01 「데이터베이스가 거절한다」 | config rules.specs 「외부에서 검증 가능한 결과」 | ⚠️ | 「같은 묶음의 열린 카드를 하나 더 둘 수 없다」처럼 행위로 쓰면 더 맞습니다 |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md`에는 이 change뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 열린 카드 찾기 재사용 | `chatProject.js:193-215` `openOfferForFiles` · `openOfferForMail` · `openMoveOffer`를 그대로 쓰고, 색인 조건을 이 질의에 맞춤(087:41-46과 같음) | ✅ | — |
| B1-2 | 쓰기 경로 재사용 | `store.js:45` `addMessage`에 `once` 옵션만 더함. `answerShare.js:125` `addInto`는 옵션을 넘김. 두 번째 쓰기 경로는 없음 | ✅ | — |
| B1-3 | 「살아 있는 것은 하나」 방식 | `085_share_links.sql` `pro_share_links_live`와 같은 부분 고유 색인 방식 | ✅ | — |
| B2-1 | 답 카드와의 충돌 | 색인에 `via` 조건 · move 조건이 있음(design 결정 2). 답 카드는 기존 `claimOffer` 표지를 유지(`chatProject.js:268-296`) | ✅ | — |
| B2-2 | 곁들인 줄 옮기기(redirect)와 `once` | `store.js:49-51`에서 threadId를 바꾼 뒤 `once(threadId)`로 찾음 → 실제로 들어간 방에서 찾음(design 결정 3) | ✅ | — |
| B2-3 | 대화 옮기기 CTE와 색인 | `conversationMove.js:286`은 「새 프로젝트로」 카드를 닫음. 다른 열린 카드를 옮길 때 23505가 날 수 있음 | ⚠️ | A2-3과 같음 |
| B3-1 | 상태는 공유 저장소(C4) | `filesOffering` · `mailOffering` · `moveOffering` 없음(Grep 결과: 주석 · 시험에만 나옴). 연결을 붙잡지 않는 한 문장 점유 | ✅ | — |
| B3-2 | 뜻을 정규식 · 낱말로 읽는 코드 | 바뀐 코드에 없음(시험 `offerOnce.integration.test.js:235`의 정규식은 소스 구조를 확인하는 것) | ✅ | — |
| B3-3 | design 형식 | classDiagram · sequenceDiagram(다른 길 · 실패 포함) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 절 · 결정마다 「선택하지 않은 안」이 있음. 머리말 「결정 기록: 없음」(까닭 적힘) | ⚠️ | D-MMDD-NN이 없는 까닭은 적혀 있음. 장부 번호가 생기면 채우세요 |
| B3-4 | proposal 형식 규칙 | config rules.proposal 「내부 함수명 · 라인 번호를 적지 않는다」를 어김: proposal에 `server/lib/chatProject.js:199`, `addMessage`의 `once`, `addInto` 등이 있음 | ⚠️ | 인용한 브리프 밖의 「해석한 의도」 · 「Impact」는 서비스 · API 수준으로 줄이세요 |
| B3-5 | 공개 저장소 | 시나리오의 이름(윤가람 · 한빛상사)은 기존 스펙의 예시 인물 · 회사. 비밀값 · 운영 빈틈은 없음 | ✅ | — |
| B4-1 | 요구 ↔ 설계 | ADDED의 다섯 항목(열린 카드 반환 · 먼저 들어간 카드 · 닫힌 뒤 새 카드 · 겹친 카드 정리 · 답 카드와 별개)이 결정 1~5와 087에 모두 대응 | ✅ | — |
| B4-2 | tasks ↔ 델타 | tasks 5.1에 「`chat-to-project`(ADDED 1 · MODIFIED 1)」만 있고 file-multi-select MODIFIED가 빠짐. 작업마다 시나리오 연결이 부분적임 | ⚠️ | 5.1에 file-multi-select 델타를 더하세요 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 06:46 · 단계 all · 모델 opus · 83초 · docs=ce7460f45918b8c9 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
