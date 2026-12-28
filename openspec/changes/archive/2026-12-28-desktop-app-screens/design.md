# ADR: 빠진 세 화면을 데스크톱 목록에 더하고, 웹 화면 경로만 바꾼 PR 에서도 목록 시험을 돌린다

- 상태: 제안 · 2026-12-28
- 스펙: `openspec/specs/desktop-app` 「보드 · 데이터 · 패키지 화면의 링크도 앱 창에서 열고, 화면 목록이 웹 앱과 어긋나면 그 PR 에서 드러난다」
- PR: uengine-oss/process-gpt-lite#354
- 결정 기록: 따로 없음(작은 결함 수정, 정한 것은 아래 Decisions)

## 기존 설계와의 관계

- 결과 · 2026-12-28 13:34 · 앞선 설계 없음 · 0.2.6 에서 정한 규칙(웹 앱 화면의 링크는 앱 창에서 열고, 화면 목록이 웹 앱과 같은지 시험이 지킨다)은 그대로 두고, 빠진 세 화면을 더하는 데서 출발한다. 핵심은 화면만 바꾼 PR 에서도 그 시험이 돌게 하는 것이다. 목록은 앱 안에 들어 있어, 이미 설치한 앱은 새 버전을 받아야 고쳐진다.
- 스펙 · desktop-app · 로그인은 운영체제 키체인으로 봉인해 둔다 → 이어 씀: 웹 앱 화면의 링크는 앱 창에서 연다는 규칙과 목록이 웹 앱과 같다는 약속은 지금도 맞다. 어기고 있던 세 화면만 바로잡는다.
- 스펙 · desktop-app · 다른 곳은 창 밖에서 연다 → 이어 씀: 세 화면만 새 창에서 앱 창으로 옮긴다. 바깥 링크와 서버 파일이 열리는 곳은 그대로다.

## Context

웹 앱 라우터에는 보드 · 데이터 · 패키지가 있는데 데스크톱 화면 목록에는 없어, 그 링크가 새 창으로 열렸다. 두 목록을 견주는 시험은 이미 있었지만 `desktop/**` 를 바꾼 PR 에서만 돌아, 웹에 화면을 더한 PR 에서는 드러나지 않았다. 그 뒤 데스크톱을 바꾼 PR 이 대신 실패했다.

## Goals / Non-Goals

**Goals:** 세 화면의 링크를 앱 창에서 연다. 다음에 화면이 늘 때 그 PR 에서 바로 드러나게 한다.

**Non-Goals:** 목록을 라우터에서 저절로 만들기, 새 버전 내보내기, 검사에 실패한 PR 의 병합을 막는 저장소 설정.

## Decisions

### 1. 목록에 세 이름을 더한다

여는 곳을 정하는 규칙은 그대로 쓴다. 첫 경로만 보므로 한 건으로 바로 가는 주소도 함께 앱 창에서 열린다.

### 2. 목록 시험만 도는 작은 검사를 따로 둔다

`src/main.js` 를 바꾼 PR 에서 `desktop/test/policy.test.js` 하나를 Linux 에서 돌린다. 이 시험은 Node 만 쓰므로 설치할 것이 없다. PR 에서 도는 기존 검사는 데스크톱 전체 빌드 하나뿐이라 이어 쓸 가벼운 경로가 없었다.

**선택하지 않은 안:** 데스크톱 전체 빌드의 경로 조건에 `src/main.js` 를 더하기 — 웹 화면을 바꿀 때마다 macOS · Windows 설치본을 만든다. 전체 빌드 안에 조건부 작업으로 넣기 — 바뀐 파일을 가리는 단계가 더 필요하다.

## 그림

### 구조

```mermaid
classDiagram
  class Router["src/main.js routes [기존]"]
  class Policy["desktop/src/policy.js [기존에 더함]"] {
    APP_SCREENS
    windowFor(url, ctx)
  }
  class Test["desktop/test/policy.test.js [기존에 더함]"]
  class Full["desktop.yml [기존]"]
  class Light["desktop-screens.yml [새로]"]
  Test --> Router : 경로를 읽는다
  Test --> Policy : 목록을 견준다
  Full --> Test : desktop 이 바뀐 PR
  Light --> Test : 라우터 파일이 바뀐 PR
```

#### 그림 설명

- **무엇을 보나**: 두 목록이 같은지 누가 언제 보는가. 맨 아래 새 검사가 시험을 부르는 화살표를 먼저 본다.

| 이름 | 무엇인가 | 상태 | 실제 이름 |
|---|---|---|---|
| Router | 웹 앱의 화면 경로 | 기존 | `src/main.js` 의 `routes` |
| Policy | 링크를 어느 창에서 열지 정하는 규칙. `APP_SCREENS` 는 앱 창에서 여는 화면 목록, `windowFor` 는 주소마다 답을 내는 함수 | 기존에 더함(세 이름) | `desktop/src/policy.js` |
| Test | 두 목록을 견주고 주소마다 열리는 곳을 보는 단위 시험 | 기존에 더함(세 화면) | `desktop/test/policy.test.js` |
| Full | macOS · Windows 시험과 설치본 만들기 | 기존 | `.github/workflows/desktop.yml` |
| Light | 위 시험 파일 하나만 도는 검사 | 새로 | `.github/workflows/desktop-screens.yml` |

- **흐름과 관계**: 시험은 라우터 파일을 글로 읽어 첫 경로를 모으고 목록과 견준다. 데스크톱 폴더가 바뀌면 전체 빌드가, 라우터 파일이 바뀌면 새 검사가 이 시험을 부른다. 둘 다 바뀌면 둘 다 돈다.
- **왜 이렇게**: Decisions 2.

### 흐름

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as 앱 창
  participant F as windowFor
  P->>W: 새 창 링크를 누름
  W->>F: 주소
  alt 보드 · 데이터 · 패키지를 비롯한 웹 앱 화면
    F-->>W: main — 앱 창이 그 화면으로 감
  else 서버의 /api/ · 파일
    F-->>W: child — 새 창
  else 다른 사이트 · 로그인
    F-->>W: outside — 시스템 브라우저
  else 열지 않는 주소
    F-->>W: none — 열지 않음
  end
```

#### 그림 설명

- **무엇을 보나**: 링크 하나가 어느 창으로 가는가. 이번에 바뀐 것은 첫 갈래에 세 화면이 들어온 것뿐이다.

| 이름 | 무엇인가 | 상태 | 실제 이름 |
|---|---|---|---|
| 사람 | 데스크톱 앱을 쓰는 사람 | 기존 | 그림에서만 붙인 이름 |
| 앱 창 | 웹 앱을 보여 주는 창 | 기존 | `desktop/src/main.js` |
| windowFor | 주소를 보고 열 곳을 답하는 함수 | 기존(보는 목록에 더함) | `desktop/src/policy.js` |

- **흐름과 관계**: 앱 창이 주소를 넘기면 `main`(앱 창) · `child`(새 창) · `outside`(시스템 브라우저) · `none`(열지 않음) 가운데 하나를 받는다. 목록에 없는 이름은 `child` 로 간다. 세 화면이 지금까지 가던 길이다.
- **왜 이렇게**: Decisions 1.

### 배포

배포 변화 없음.

## 여러 사용자 · 여러 대일 때

상태를 두지 않는다. 각 PC 의 앱이 주소만 보고 정하므로 사용자나 서버 수와 상관없다.

## Risks / Trade-offs

- [이미 설치한 앱은 그대로다] → 다음 새 버전에 담긴다. 이번에는 버전을 올리지 않는다.
- [라우터의 경로를 다른 파일로 옮기면 새 검사가 돌지 않는다] → 옮긴 PR 자체는 `src/main.js` 를 바꾸므로 시험이 경로를 찾지 못해 실패한다. 그때 조건도 함께 고친다.

## 결과

세 화면의 링크가 앱 창에서 열리고 main 에서 실패하던 목록 시험이 통과한다. 시험과 CI 결과는 record.md 에 있다.
