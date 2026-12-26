# 🏢 고객사 등록

새 고객사를 한 번 등록해 두고, 다른 업무의 고객 칸에서는 여기서 등록한 고객을 고른다.

- 버전: 1.0.0
- 함께 필요한 패키지: 없음

## 흐름

```mermaid
flowchart TD
  start((시작))
  a_register["고객사 정보 등록<br/>영업 담당"]
  a_check["고객 정보 확인<br/>영업 팀장"]
  gw_a_check{"맞게 적었나"}
  a_check --> gw_a_check
  finish((끝))
  start --> a_register
  a_register --> a_check
  gw_a_check -->|"확인 완료"| finish
  gw_a_check -->|"다시 적어 달라"| a_register
```

## 단계

| 단계 | 맡는 역할 | 남기는 문서 | 쓰는 스킬 |
|---|---|---|---|
| 고객사 정보 등록 | 영업 담당 |  | `customer-duplicate-check` |
| 고객 정보 확인 | 영업 팀장 |  | `customer-duplicate-check` |

## 스킬

- [`customer-duplicate-check`](skills/customer-duplicate-check/SKILL.md) — 새 고객사를 적기 전에 이미 등록한 회사인지 확인하는 방법

## 회사 자료의 테이블

### 고객

건마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 고객사 이름 | 글 |
| 업종 | 고르기 |
| 주소 · 대표 현장 | 글 |
| 담당자 (민감) | 글 |
| 연락처 (민감) | 글 |
| 등급 | 고르기 |
| 결제 조건 (민감) | 글 |
| 거래 상태 | 고르기 |
| 정보 확인 | 고르기 |
