# 글 추출의 모델 전환과 비공개 절차 학습

- 상태 — 로컬 구현, 검토 전
- 결정 기록 D-1215-01 · 2026-12-15 · [요구사항](specs/model-retry-skill-learning/spec.md) · [사용과 시험](../../../docs/model-retry-skill-learning/README.md)
- 변경 model-retry-skill-learning · PR 없음

## Context

기존 에이전트 턴에는 실제 도구 호출이 섞이고 프로세스 단계의 일시 오류 재처리는 작업 전체를 다시 큐에 넣는다. 어느 쪽도 모델 응답의 품질 오류만 격리하지 않는다. 기존 스킬 초안은 비공개 폴더와 개인 실행 사본을 만든다.

## Goals / Non-Goals

사용자가 글에서 항목을 추출할 때 검증 실패가 관찰되는 단위만 전환한다. 일반 채팅, 첨부 파일, 브라우저 실행, 외부 도구와 예약 실행에는 개입하지 않는다. 관련성은 모델이 판단하며 서버는 목록 구조·개수·중복과 원문 일치만 검증한다.

## Decisions

1. 설정에서 직접 선택하는 작업으로 시작한다. 턴 전체 재실행은 전송과 결제 등을 반복할 수 있어 고르지 않았다. 각 단계에 서로 다른 절차를 지시한다. 첫 단계는 직접 추출, 이후 문장별 복사, 문단별 대조, 우선순위와 인용 경계 확인 순이다.
2. 기존 모델 클라이언트와 사용량 꼬리표를 쓴다. 이 호출은 호환성 재호출, 키 발급 재시도, 초과 과금 풀, 원문 추적을 끈다. 요청마다 최대 30초, 출력 1,024토큰, 합계 네 번이다. 사후 사용량 추정은 한도를 넘길 수 있어 호출 전 전체 최대 비용을 차감한다. 별칭의 실제 경로와 단가 상한은 게이트웨이 관리자가 보장해야 한다.
3. 자유 형식 답을 스킬로 복사하면 개인정보와 지시문이 들어간다. 서버의 정해진 절차만 미리 보고 승인한다. 미리보기 시점의 절차 지문과 승인 시점의 지문이 달라지면 저장을 거부한다. 기존 비공개 저장을 사용하되 추가 모델 호출을 일으키는 카드 생성은 끈다. 다음 요청에서 작성자·공개 범위·삭제 여부와 저장본 일치를 확인한다. 다른 파일이나 편집한 내용을 지시문에 주입하지 않는다.

## 그림

```mermaid
classDiagram
  class ModelRetry {
    <<module>>
    run()
    decide()
  }
  class modelRetryRoutes {
    <<module>>
  }
  class pro_model_retry {
    <<table>>
    tenant_id
    user_id
    run_id
    state
    method
    skill
  }
  class llm {
    <<service>>
    chat()
  }
  class skills {
    <<module>>
    saveDraftPrivate()
  }
  ModelRetry --> modelRetryRoutes
  modelRetryRoutes --> pro_model_retry
  modelRetryRoutes --> llm
  modelRetryRoutes --> skills
```

```mermaid
sequenceDiagram
  actor U as 사용자
  participant B as Lite 서버
  participant D as 실행 기록
  participant M as 모델 게이트웨이
  participant S as 내 스킬
  U->>B: 글과 유형, 이번 외부 전달 선택
  B->>D: 소유자별 첫 실행 선점
  alt 중복
    B-->>U: 충돌
  else 첫 실행
    opt 이전 승인
      B->>S: 본인 비공개 원본 확인
    end
    loop 검증 실패 시 허용 범위까지
      B->>M: 도구 없는 추출
      M-->>B: 목록 또는 거절
    end
    B-->>U: 시도 내역과 결과
    opt 새 절차로 성공
      U->>B: 승인 또는 거절
      B->>D: 대기 중인 본인 결정 한 번만 반영
      alt 승인
        B->>S: 절차만 비공개 저장
        B->>D: 저장 완료
      else 거절
        B-->>U: 저장하지 않음
      end
    end
  end
```

배포 변화 없음. 기존 BFF, 게이트웨이, 스킬 저장소와 DB를 쓴다. 새 테이블과 사용자별 정책이 필요하며 기본은 꺼짐이다.

## 여러 사용자 · 여러 대일 때

회사와 사람은 인증 문맥에서 결정한다. 회사·사람·실행 키와 조건부 상태 변경을 공용 DB가 직렬화한다. 서버별 메모리나 자동 재실행 임대는 사용하지 않는다. 여러 대에서 정책과 스킬 저장소는 같아야 한다. 실행별 한도와 별도로 기존 게이트웨이의 사용자·회사별 한도를 따른다. 동기 요청에는 별도 작업 파드나 대기열이 없다.

## Risks / 결과

호출 중 서버가 내려가면 같은 키를 다시 실행하지 않는다. 파일 저장과 DB 갱신은 하나의 트랜잭션이 아니므로 저장 중 장애가 나면 개인 폴더와 실행 기록을 대조해야 한다. 미결정 상태는 화면을 닫아도 승인되지 않는다. 스킬 기록에는 입력과 결과가 없으며 실행 메타데이터의 장기 보관 정책은 별도 결정이 필요하다.
