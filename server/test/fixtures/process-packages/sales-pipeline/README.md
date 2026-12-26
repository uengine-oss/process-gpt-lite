# 💼 영업기회 관리

리드를 등록해 상담하고, 제안서와 견적서를 내고, 계약 · 수금 · 유지보수 · 갱신까지 이어 간다.

- 버전: 1.0.0
- 함께 필요한 패키지: [고객사 등록](../customer-register/)

## 흐름

```mermaid
flowchart TD
  start((시작))
  a_lead["리드 등록<br/>영업 담당"]
  a_meet["고객 상담<br/>영업 담당"]
  gw_a_meet{"제안하나"}
  a_meet --> gw_a_meet
  a_propose["고객 제안<br/>영업 담당"]
  gw_a_propose{"협상으로 가나"}
  a_propose --> gw_a_propose
  a_quote["협상 · 견적<br/>영업 담당"]
  gw_a_quote{"견적을 어떻게 하나"}
  a_quote --> gw_a_quote
  a_approve["견적 승인<br/>영업 팀장"]
  gw_a_approve{"이 견적으로 가나"}
  a_approve --> gw_a_approve
  a_contract["계약 맺기<br/>영업 팀장"]
  gw_a_contract{"계약했나"}
  a_contract --> gw_a_contract
  a_collect["수금<br/>경영지원"]
  gw_a_collect{"다 받았나"}
  a_collect --> gw_a_collect
  a_care["유지보수<br/>영업 담당"]
  a_renew["갱신<br/>영업 담당"]
  gw_a_renew{"갱신하나"}
  a_renew --> gw_a_renew
  finish((끝))
  start --> a_lead
  a_lead --> a_meet
  gw_a_meet -->|"제안으로"| a_propose
  gw_a_meet -->|"실주"| finish
  gw_a_propose -->|"협상으로"| a_quote
  gw_a_propose -->|"실주"| finish
  gw_a_quote -->|"계약으로"| a_contract
  gw_a_quote -->|"팀장 승인 요청"| a_approve
  gw_a_quote -->|"실주"| finish
  gw_a_approve -->|"승인"| a_contract
  gw_a_approve -->|"고쳐 달라"| a_quote
  gw_a_approve -->|"실주"| finish
  gw_a_contract -->|"계약 체결"| a_collect
  gw_a_contract -->|"견적 다시"| a_quote
  gw_a_contract -->|"실주"| finish
  gw_a_collect -->|"다음 회차"| a_collect
  gw_a_collect -->|"모두 받음"| a_care
  a_care --> a_renew
  gw_a_renew -->|"갱신"| a_care
  gw_a_renew -->|"갱신 안 함"| finish
```

## 단계

| 단계 | 맡는 역할 | 남기는 문서 | 쓰는 스킬 |
|---|---|---|---|
| 리드 등록 | 영업 담당 |  |  |
| 고객 상담 | 영업 담당 | 회의록 (docx, 초안을 저절로 씀) | `meeting-minutes-writing` |
| 고객 제안 | 영업 담당 | 제안서 (pptx, 초안을 저절로 씀) | `proposal-writing` |
| 협상 · 견적 | 영업 담당 | 견적서 (docx, 초안을 저절로 씀) | `quote-writing` |
| 견적 승인 | 영업 팀장 |  |  |
| 계약 맺기 | 영업 팀장 | 계약서 초안 (docx, 초안을 저절로 씀) | `contract-draft-writing` |
| 수금 | 경영지원 | 청구 요청서 (docx, 초안을 저절로 씀) | `invoice-request-writing` |
| 유지보수 | 영업 담당 |  |  |
| 갱신 | 영업 담당 |  |  |

## 스킬

- [`contract-draft-writing`](skills/contract-draft-writing/SKILL.md) — 계약서 초안을 쓰는 방법. 법무 검토 전 초안임을 밝히고 견적의 조건을 그대로 옮긴다
- [`invoice-request-writing`](skills/invoice-request-writing/SKILL.md) — 청구 요청서를 쓰는 방법. 회차마다 청구 금액과 부가세, 입금 기한을 적는다
- [`meeting-minutes-writing`](skills/meeting-minutes-writing/SKILL.md) — 고객 상담 회의록을 쓰는 방법. 고객의 말과 우리의 판단을 나눠 적는다
- [`proposal-writing`](skills/proposal-writing/SKILL.md) — 제안서를 쓰는 방법. 고객이 말한 요구마다 답을 하나씩 붙인다
- [`quote-writing`](skills/quote-writing/SKILL.md) — 견적서를 쓰는 방법. 품목 · 수량 · 단가 · 합계를 표로 맞추고 유효 기간과 조건을 적는다

## 회사 자료의 테이블

### 고객

고객사 등록 패키지가 만들고, 여기서는 고르기만 한다.

### 영업기회

건마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 고객사 | 「고객」에서 고르기 |
| 기회 이름 | 글 |
| 제품 · 서비스 | 글 |
| 영업 단계 | 고르기 |
| 금액 | 금액 (원) |
| 예상 계약일 | 날짜 |
| 다음에 할 일 | 글 |
| 고객 담당자 · 연락처 (민감) | 글 |
| 정하는 사람 (민감) | 글 |
| 고객의 요구 (민감) | 긴 글 |
| 회의록 (민감) | 파일 |
| 제안 내용 | 긴 글 |
| 일정 | 글 |
| 제안서 (민감) | 파일 |
| 견적 품목 (민감) | 긴 글 |
| 조건 (민감) | 긴 글 |
| 견적서 (민감) | 파일 |
| 승인 의견 (민감) | 긴 글 |
| 계약 금액 | 금액 (원) |
| 계약일 | 날짜 |
| 지급 회차 (민감) | 긴 글 |
| 계약서 초안 (민감) | 파일 |
| 유지보수 끝나는 날 | 날짜 |
| 고객 상황 (민감) | 긴 글 |
| 갱신 금액 (민감) | 금액 (원) |
| 갱신 이야기 (민감) | 긴 글 |
| 실주 유형 | 고르기 |
| 실주 까닭 (민감) | 긴 글 |

### 수금

그 단계를 할 때마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 영업기회 | 「영업기회」에서 고르기 |
| 회차 | 고르기 |
| 청구 금액 | 금액 (원) |
| 입금 기한 | 날짜 |
| 입금 상태 | 고르기 |
| 청구 요청서 (민감) | 파일 |
