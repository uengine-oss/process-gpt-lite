# 🎧 CS 관리

고객 문의를 받아 원인을 찾고 답변과 조치를 내고, 현장에서 해결을 확인해 지식으로 남긴다.

- 버전: 1.0.0
- 함께 필요한 패키지: [고객사 등록](../customer-register/)

## 흐름

```mermaid
flowchart TD
  start((시작))
  a_ticket["문의 접수<br/>CS 담당"]
  a_analyze["원인 분석<br/>분석 담당"]
  a_confirm["확인 필요<br/>CS 담당"]
  a_answer["답변 · 조치안 검토<br/>CS 담당"]
  gw_a_answer{"이대로 보내나"}
  a_answer --> gw_a_answer
  a_field["현장 적용<br/>현장 담당"]
  gw_a_field{"해결됐나"}
  a_field --> gw_a_field
  a_learn["지식 반영 검토<br/>CS 리드"]
  gw_a_learn{"지식으로 남기나"}
  a_learn --> gw_a_learn
  a_publish["지식 등록<br/>CS 담당"]
  finish((끝))
  start --> a_ticket
  a_ticket --> a_analyze
  a_analyze --> a_confirm
  a_confirm --> a_answer
  gw_a_answer -->|"보내기"| a_field
  gw_a_answer -->|"다시 써 달라"| a_answer
  gw_a_field -->|"해결"| a_learn
  gw_a_field -->|"실패"| a_confirm
  gw_a_learn -->|"지식에 반영"| a_publish
  gw_a_learn -->|"반영 안 함"| finish
  a_publish --> finish
```

## 단계

| 단계 | 맡는 역할 | 남기는 문서 | 쓰는 스킬 |
|---|---|---|---|
| 문의 접수 | CS 담당 |  |  |
| 원인 분석 | 분석 담당 |  | `cause-analysis` |
| 확인 필요 | CS 담당 | 조치 안내서 (docx) |  |
| 답변 · 조치안 검토 | CS 담당 | 답변문 (docx, 초안을 저절로 씀) | `cs-reply-writing` |
| 현장 적용 | 현장 담당 |  |  |
| 지식 반영 검토 | CS 리드 | 지식 문서 초안 (docx, 초안을 저절로 씀) | `knowledge-article-writing` |
| 지식 등록 | CS 담당 |  |  |

## 스킬

- [`cause-analysis`](skills/cause-analysis/SKILL.md) — 고객 문의의 원인을 찾는 방법. 원인 후보마다 근거와 확인할 것을 함께 적는다
- [`cs-reply-writing`](skills/cs-reply-writing/SKILL.md) — 고객에게 보낼 답변문을 쓰는 방법. 겪은 문제, 원인, 할 일, 언제까지, 연락할 곳 순서로 적는다
- [`knowledge-article-writing`](skills/knowledge-article-writing/SKILL.md) — 해결한 문의를 지식 문서로 남기는 방법. 고객 · 사람 · 현장을 알 수 있는 말은 지운다

## 회사 자료의 테이블

### 고객

고객사 등록 패키지가 만들고, 여기서는 고르기만 한다.

### 문의

건마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 고객사 | 「고객」에서 고르기 |
| 현장 | 글 |
| 제목 | 글 |
| 증상 | 긴 글 |
| 급한 정도 | 고르기 |
| 해결 여부 | 고르기 |
| 첨부 (민감) | 파일 |
| 유형 | 고르기 |
| 원인 | 긴 글 |
| 확인한 것 (민감) | 긴 글 |
| 조치 안내서 | 파일 |
| 조치안 | 긴 글 |
| 답변문 (민감) | 파일 |
| 지식 반영 | 고르기 |
| 재발 방지 | 긴 글 |
| 지식 문서 | 파일 |
| 남기지 않은 까닭 | 긴 글 |
| 지식을 둔 곳 | 글 |

### 현장 적용

그 단계를 할 때마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 문의 | 「문의」에서 고르기 |
| 현장 결과 | 고르기 |
| 적용한 날 | 날짜 |
| 한 일과 결과 | 글 |
