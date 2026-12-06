# ADR: <한 줄 결정>

- 상태: 제안 · YYYY-MM-DD <!-- 채택 · YYYY-MM-DD / 대체됨 → ../YYYY-MM-DD-<새 변경>/design.md / 폐기 -->
- 결정 기록: D-MMDD-NN
- 스펙: `openspec/specs/<능력>` 「<요구사항 제목>」
- 설계 노트: `docs/<기능>/design.md` (YYYY-MM-DD 절)
- PR: uengine-oss/process-gpt-lite#NNN
- 작업 보드: M-MMDD-NN

## Context

<!-- 어떤 일이 있었나 — 관찰한 사실과 측정(운영 기록 · 재현) -->

## Goals / Non-Goals

**Goals:**
<!-- 이 설계가 이루려는 것 -->

**Non-Goals:**
<!-- 의도적으로 하지 않는 것 -->

## Decisions

### 1. <결정>

<!-- 결정과 이유. 검토 대상(파일 · 모듈)은 최소한으로 -->

**선택하지 않은 안:** <안> — <이유(측정 · 사례)>.

## 그림

<!-- 현재 코드에 있는 것만 그린다. 그림에는 모듈 · 함수 · 테이블 · 필드 이름을 써도 된다. -->

### 구조

```mermaid
classDiagram
  class Example["lib/example.js"] {
    <<module>>
    +doWork(input) result
  }
  class ExampleRow["pro_example"] {
    <<table>>
    id uuid
    content jsonb
  }
  Example --> ExampleRow : 읽고 쓴다
```

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant S as Lite 서버
  P->>S: 요청
  alt 성공
    S-->>P: 결과
  else 실패 · 다른 길
    S-->>P: 까닭과 할 일
  end
```

### 배포

<!-- 실행 위치가 바뀌면(새 서비스 · 파드 · 작업자 · 외부 의존 · 환경 설정) 파드 · 서비스 · 외부 시스템마다 subgraph 하나로 그린다.
     바뀌지 않았으면 아래 그림을 지우고 「배포 변화 없음」 한 줄을 쓴다. -->

```mermaid
flowchart LR
  subgraph lite["Lite 서버 파드"]
    server["server"]
  end
  subgraph supa["Supabase"]
    pg[("Postgres")]
  end
  server --> pg
```

## 여러 사용자 · 여러 대일 때

<!-- 상태 저장 위치, 상한과 대기열, 소유(임대), 파드 장애, 확장 · 축소 시 동작. 한 대로만 운영하는 부분은 그 사실과 확장 시 바뀌는 점 -->

## Risks / Trade-offs

<!-- [위험] → 줄이는 방법 -->

## 결과

<!-- 무엇이 달라졌고, 무엇을 지켜보는가(작업 기록 · 측정 · 시험 ID) -->
