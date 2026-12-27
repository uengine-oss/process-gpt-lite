# ADR: 옮긴 이음의 제목은 건 이름 · 이미 옮겨진 이음은 한 번 바로잡기

- 상태: 제안 · 2026-12-27
- 결정 기록: 이 문서의 D1~D6(스스로 정한 것은 record.md K1~K7)
- 스펙: `company-data`(바뀜 2 · 더함 2)
- 앞 change: `start-fills-first-step` 의 D5 를 잇는다
- 가지: `feat/keep-title-on-moved-binding` · 작업 보드 `lite/keep-title-on-moved-binding`

## Context

앞 change 가 옛 이음을 프로세스로 옮겼지만 테이블은 0건이었다. 까닭 넷은 record.md 「## 원인」에 있다.

## Goals / Non-Goals

**Goals**: 사람 손 없이 지난 건이 건마다 한 줄이 된다. 비어 있으면 까닭이 그 테이블에 보인다.

**Non-Goals**: 제안의 속도, 이음 화면의 새 기능, 운영 SQL.

## Decisions

### D1 건 이름은 모든 첫 단계에서 고를 수 있다

`sources.js withCase` 가 이름 붙은 칸이 있는 첫 단계에도 `$case` 를 붙인다. 이때는 `optional` 이다. 제안하는 모델과 기본 설계에는 주지 않고, 이음 화면은 정하지 않아도 묻지 않으며, 정의가 바뀐 것으로도 세지 않는다. 새 이음과 옮긴 이음이 같은 표현(`{step, source: '$case', table, column}`)을 쓴다.

- 버린 안: 모든 첫 단계에 보통 칸으로 붙이기. 이미 켠 프로세스마다 「단계나 칸이 바뀌었어요」가 뜬다.

### D2 이미 옮겨진 이음은 차례가 온 서버가 한 번 바로잡는다

`snapshots.js retitle`. 옮기기가 짝을 못 찾으면 그 판을 단계 없이(`steps: []`) 적어 두었고, 사람이 확인한 판에는 늘 단계가 있다. 그래서 「저절로 뺀 것」과 「사람이 뺀 것」을 가릴 수 있다. 앞 판(또는 이 프로세스에 합쳐진 옛 이음)의 제목 열이 지금 이 프로세스의 테이블이고 아무 칸도 이어지지 않았을 때만 새 판에 더한다. 프로세스 행을 잠그고 판 번호를 다시 보므로 여러 대가 함께 떠도 한 번이다. 합쳐진 이음이 옮겨진 횟수보다 많으면 사람이 확인하기 전의 것일 수 있어 바꾸지 않는다.

- 버린 안: `def_change` 를 보고 가리기. 5분마다 정의를 다시 견줄 때 덮여 사라진다.
- 버린 안: 운영 SQL. 설치된 곳마다 사람이 돌려야 한다.

### D3 지난 건은 새 길 없이 보통의 차례가 넣는다

새 판이 생기면 `outbox.js fill` 이 새로 이은 칸만 다시 보낸다. 기다리던 값(`held`)은 같은 건의 다음 것과 합쳐져 한 행이 되고 그 물음이 닫힌다. 「받은 것」의 key 로 한 번만 들어간다. 더한 것은 셋이다. 옛 판에서 기다리던 「요청 접수」도 그 판의 이음으로 읽어 합친다. 칸의 이름 없이 낸 글과 빈 첫 단계는 K3 · K4 로 채운다. 사람이 채운 칸은 덮지 않는다.

### D4 엔진이 적는 말은 묻지 않는다

`decision` · `decision_reason`, 건너뛴 단계의 `skipped` · `reason` · `by` · `at` 은 정의가 그 이름의 칸을 두지 않았으면 「확인할 것」을 만들지 않는다. 이미 물어 둔 것은 정의를 견줄 때 닫는다. 버린 안: `decision` 열을 저절로 만들기. 테이블의 모양은 사람이 정한다.

### D5 기다리는 건은 테이블이 말한다

`model()` 이 테이블마다 `waits: {n, for}` 를 「확인할 것」에서 셈해 준다. 따로 적어 두지 않는다. 「확인할 것」은 최근 500개까지 읽으므로 그보다 많으면 수가 적게 나온다. 화면은 `DataDiagram` 의 상자와 `DataRows` 의 띠이고, 띠를 열면 `DataIssues` 를 그 테이블만으로 보인다.

### D6 제목은 건 이름을 따라간다

보낸 것에 그때 쓴 이름의 지문(`payload.named` = md5)만 남긴다. 다음 차례의 읽기가 지금 이름과 견주어 다르면 제목 하나만 다시 보낸다. 이름을 짓는 쪽은 자료를 모른다.

- 버린 안: 이름이 지어질 때까지 행을 미루기. 모델이 답하지 못하면 자료가 늦거나 멈춘다.
- 버린 안: 이름을 짓는 곳에서 테이블을 고치기. 자료가 실패하면 이름 짓기까지 묶인다.

## 그림

```mermaid
classDiagram
  class snapshots { moved() toProcess() retitle() }
  class outbox { turn() fill() deliver() }
  class sources { withCase() stepsOf() changedSteps() }
  class bindings["pro_sor_bindings"]
  class queue["pro_sor_outbox"]
  class table["회사의 테이블"]
  class model["index.js model()"]
  class DataRows
  outbox --> snapshots : 차례마다 먼저 바로잡기
  snapshots --> bindings : 새 판
  outbox --> sources : 끝난 단계 읽기
  outbox --> queue : 보낼 것
  outbox --> table : 한 번만 쓰기
  DataRows --> model : 기다리는 건
```

```mermaid
sequenceDiagram
  participant W as 서버 A
  participant X as 서버 B
  participant L as Lite DB
  participant T as 회사 테이블
  W->>L: 프로세스의 차례를 잡는다(60초)
  X->>L: 같은 차례를 청한다
  L-->>X: 없음
  W->>L: 제목의 짝을 잃은 판인가
  alt 저절로 뺀 것이고 원래 이음을 가릴 수 있다
    W->>L: 행을 잠그고 새 판을 더한다
  else 사람이 확인했거나 가릴 수 없다
    W->>L: 바꾸지 않는다
  end
  W->>L: 끝난 단계와 바뀐 건 이름을 보낼 것에 적는다
  W->>T: 기다리던 값과 합쳐 한 행으로 쓴다
  W->>L: 기다리던 물음을 닫는다
```

## 여러 사용자 · 여러 대일 때

자료 쌓기는 전과 같이 단계의 트랜잭션 밖에서 뒤따라 읽는다. 한 차례에 200개까지 읽고, 서버가 죽으면 60초 뒤 다른 서버가 같은 key 로 이어받는다. 이 구조는 바꾸지 않았다.

바로잡기는 프로세스의 차례(lease)와 행 잠금 안에서 한다. 채워 넣기의 답은 전과 같이 먼저 답한 한 사람 것만 받는다.

## Risks / Trade-offs

- 첫 단계가 비어 있어 요청의 글을 쓴 행은, 그 단계를 일부러 비워 낸 것과 구별되지 않는다. 옛 이음이 요청의 글을 넣기로 확인된 열에만 쓴다.
- 이름 없이 낸 글을 하나뿐인 글 칸에 넣는 것은 새로 끝나는 모든 단계에 적용된다. 전에는 말없이 빠졌다.
- 이 change 전에 사람이 확인한 이음에서 칸의 이름 없이 낸 지난 글은 이음을 다시 저장해야 채워진다.

## 배포

배포 변화 없음. SQL · 설정 · 권한이 그대로다. 되돌리면 새 판의 이음은 남고 옛 코드도 읽을 수 있다.

## 결과

DB 시험 KT-01~09 과 화면 시험 F-KTD-01~03 이 통과했다. 운영 테이블의 행 수는 배포 뒤 확인한다.
