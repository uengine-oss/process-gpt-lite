# 카드 중복 방지를 서버 메모리에서 DB 로 — filesOffering · moveOffering · mailOffering(V-43)

## 요청

> 개선(리팩토링) — 고른 파일로 새 프로젝트를 만드는 카드의 중복 방지가 서버 메모리(filesOffering)에 있음
> 
> (조사 R-1213-06 채택 — 아키텍처 점검 · 개선)
> 
> ## 위반
> - 번호: V-43(아키텍처 점검 장부)
> - 규칙: C4 정확성에 필요한 상태는 공유 저장소에
> - 심각도: 중간 · 의심
> - 위치: lite · `server/lib/chatProject.js:199` · filesOffering
> - 들어온 커밋: f12a3f7 — feat(file-multi-select): 파일 여러 개 고르기 · 고른 파일로 새 프로젝트 · 프로젝트로 보내기 (작업 중) · PR #275
> 
> ## 까닭
> 같은 파일 묶음으로 카드를 하나만 만드는 일을 DB 조회(openOfferForFiles)와 「지금 쓰는 중」인 메모리 Map이 함께 맡는다. DB 조회와 카드 쓰기 사이의 경쟁은 이 Map이 막는데, 서버가 2대면 Map이 서버마다 따로라 카드가 두 장 생길 수 있다. 기존 moveOffering · mailOffering과 같은 방식을 한 곳 더 늘린 것이다.
> 
> ## 고칠 방향
> pro_messages에 (thread_id, filesKey) 부분 고유 인덱스를 두거나, insert … on conflict 한 문장으로 카드를 점유한다.
> 
> ## 규칙 C4 원문(`scout/arch-rules/lite.md`)
> ### C4 정확성에 필요한 상태는 공유 저장소에
> - 뜻: 잠금 · 한도 계수 · 진행 중 작업 · 이벤트 · 중복 방지 · OAuth state · 세션 소유 정보는 Postgres나 Redis에 둔다. 서버 메모리에는 버려도
>   결과가 같은 캐시(TTL · 재계산 가능)만 둔다(Lite `openspec/config.yaml`의 설계 원칙 「상태는 공유 저장소」와 같은 뜻).
> - 위반 판단 기준: 위 목적으로 모듈 수준의 Map / Set / let을 새로 만든다. 백그라운드 루프에 advisory lock · `skip locked` · 임대가 없다. 시작할 때 전역 상태를 초기화한다.
> - 괜찮은 것: 잃어도 다시 읽거나 계산할 수 있는 캐시, 연결 하나에 속해 그 연결과 함께 사라져도 되는 값.
> - 기본 심각도: 높음
> 
> ## 유형
> 개선(리팩토링) — change 를 만들 때 `--type 개선`. 동작은 그대로 두고 로직의 자리만 옮긴다(시험으로 같은 동작을 확인).

- 받은 때: 2026-12-13 05:33 · 받은 곳: 대시보드 · 검토자
- 요청자 역할: PO(proposal 승인 없이 곧바로 구현)
- 유형: 개선

## 해석한 의도
아키텍처 점검 V-43(규칙 C4 「정확성에 필요한 상태는 공유 저장소에」)을 PO 가 채택했다. 고른 파일로 새 프로젝트를 만드는 카드의 중복 방지가 DB 조회와 서버 메모리 Map(`filesOffering`, `server/lib/chatProject.js:199`)에 함께 걸려 있어, 서버가 2대면 같은 파일 묶음으로 카드가 두 장 생길 수 있다. 같은 방식이 기존 `moveOffering` · `mailOffering` 에도 있다.

## Why
- 여러 사용자 · 여러 대 서버 설계 원칙(상태는 공유 저장소)에 어긋난다. 겹친 카드는 사람을 헷갈리게 한다.

## What Changes
- 카드 점유를 DB 한 문장으로 한다: `pro_messages` 에 (thread_id, 묶음 키) 부분 고유 인덱스를 두고 `insert … on conflict do nothing` 으로 하나만 쓴다(또는 같은 효과의 advisory lock). 메모리 Map 은 없앤다.
- 같은 꼴인 `moveOffering` · `mailOffering` 도 같은 방식으로 바꾼다(위임 판단 — 같은 규칙 위반을 한 번에).
- 운영 SQL(인덱스)이 필요하면 change 폴더 `deploy.json` 의 prod_sql 에 file + verify 로 넣는다.
- 회귀: 서버 두 대(두 프로세스)가 같은 묶음으로 동시에 만들 때 카드가 하나만 생기는 통합 시험.

## 범위 밖
- 카드의 화면 · 문구.

## 확인할 것 · 위임 판단
- 위임 판단: 동작은 그대로(한 서버일 때와 같은 결과) — 자리만 공유 저장소로 옮긴다.
- 구현 뒤 확인(design 결정 5): 사람이 보는 결과(카드 하나 · 두 응답 같은 카드 · 다시 누르면 같은 카드 · 만든 뒤엔 새 카드)는 같다. 달라진 것은 동시 두 요청일 때 두 요청 모두 모델을 부르고 카드 수 한도를 요청마다 센다는 것뿐이다(진 쪽 글은 버림).

## Capabilities(구현 뒤 역으로)
- Modified: `chat-to-project` — ADDED 「파일 묶음 · 메일 · 대화마다 열린 카드는 서버가 여러 대여도 하나다」, MODIFIED 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」(「한 서버 안에서는」 문장).
- Modified: `file-multi-select` — MODIFIED 「고른 파일로 새 프로젝트를 시작한다」(같은 「한 서버 안에서는」 문장).

## Impact
- 코드: `server/lib/chatProject.js`(Map 셋 없앰) · `server/lib/store.js`(`addMessage` 의 `once`) · `server/lib/answerShare.js`(`addInto` 옵션).
- 운영 SQL: `server/sql/087_offer_once.sql` + 확인 질의(deploy.json) — `pro_messages` 부분 고유 색인 셋, 겹친 열린 카드 정리.
- 화면 · API 응답 모양은 그대로.
