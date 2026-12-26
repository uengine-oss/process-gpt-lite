# 🏭 소프트웨어 공장

제품에 대한 요청을 받아 계획을 검토하고, 만들고 검증해 검수한 뒤 반영하고 알린다.

- 버전: 1.0.0
- 함께 필요한 패키지: 없음

## 흐름

```mermaid
flowchart TD
  start((시작))
  a_request["요청 접수<br/>요청자"]
  a_plan["계획 검토<br/>PO"]
  gw_a_plan{"할 일인가"}
  a_plan --> gw_a_plan
  a_build["구현<br/>구현 담당"]
  a_verify["검증<br/>개발 담당"]
  a_review["검수<br/>PO"]
  gw_a_review{"받아들이나"}
  a_review --> gw_a_review
  a_release["반영<br/>운영 담당"]
  a_announce["알리기<br/>PO"]
  gw_a_announce{"알리나"}
  a_announce --> gw_a_announce
  a_notice["공지 보내기<br/>운영 담당"]
  finish((끝))
  start --> a_request
  a_request --> a_plan
  gw_a_plan -->|"승인"| a_build
  gw_a_plan -->|"거절"| finish
  a_build --> a_verify
  a_verify --> a_review
  gw_a_review -->|"승인"| a_release
  gw_a_review -->|"피드백"| a_build
  gw_a_review -->|"보류"| a_review
  gw_a_review -->|"버림"| finish
  a_release --> a_announce
  gw_a_announce -->|"진행"| a_notice
  gw_a_announce -->|"안 함"| finish
  a_notice --> finish
```

## 단계

| 단계 | 맡는 역할 | 남기는 문서 | 쓰는 스킬 |
|---|---|---|---|
| 요청 접수 | 요청자 |  |  |
| 계획 검토 | PO | 계획서 (docx, 초안을 저절로 씀) | `change-plan-writing` |
| 구현 | 구현 담당 |  |  |
| 검증 | 개발 담당 | 검수 요청서 (docx, 초안을 저절로 씀) | `review-request-writing` |
| 검수 | PO | 데모 영상 (mp4, 초안을 저절로 씀) | `change-video-outline` |
| 반영 | 운영 담당 |  |  |
| 알리기 | PO | 설명 영상 (mp4, 초안을 저절로 씀) | `change-video-outline` |
| 공지 보내기 | 운영 담당 |  |  |

## 스킬

- [`change-plan-writing`](skills/change-plan-writing/SKILL.md) — 변경 계획서를 쓰는 방법. 요청을 이해한 내용, 할 것과 하지 않을 것, 확인 방법을 빠짐없이 적는다
- [`change-video-outline`](skills/change-video-outline/SKILL.md) — 바뀐 기능을 설명하는 짧은 영상의 줄거리를 쓰는 방법. 소리 없이 화면의 글만으로 이해되게 한다
- [`review-request-writing`](skills/review-request-writing/SKILL.md) — 검수 요청서를 쓰는 방법. 검수하는 사람이 바로 따라 해 볼 수 있게 적는다

## 회사 자료의 테이블

### 변경 요청

건마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 제목 | 글 |
| 유형 | 고르기 |
| 바라는 것 | 긴 글 |
| 화면 · 기능 | 글 |
| 이어지는 앞 요청 | 글 |
| 계획 검토 결과 | 고르기 |
| 범위 | 긴 글 |
| 예상 작업일 | 숫자 (일) |
| 계획서 | 파일 |
| 바꾼 것 | 긴 글 |
| 시험 결과 | 긴 글 |
| 남은 문제 | 긴 글 |
| 검수 요청서 | 파일 |
| 반영한 날 | 날짜 |
| 반영 확인 | 긴 글 |
| 알리는 글 | 긴 글 |
| 설명 영상 | 파일 |
| 알린 곳 | 글 |
| 알린 날 | 날짜 |
| 끝낸 까닭 | 긴 글 |

### 검수 기록

그 단계를 할 때마다 한 줄이 쌓인다.

| 칸 | 종류 |
|---|---|
| 변경 요청 | 「변경 요청」에서 고르기 |
| 검수 결과 | 고르기 |
| 검수한 날 | 날짜 |
| 검수 의견 | 글 |
| 데모 영상 | 파일 |
