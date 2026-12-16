# ADR — 슬라이드를 배치할 때와 그릴 때 같은 글꼴을 쓴다

- 상태: 로컬 구현 · 2026-12-15
- 결정 기록: 별도 번호 없음 — proposal의 위임 판단 참조
- 스펙: office-slide-fonts
- 설계 노트: 이 문서
- PR: 아직 없음
- 작업 보드: office-pptx-font-spacing

## Context

Lite 웹과 데스크톱은 같은 office-host 슬라이드 화면을 연다. Linux 글꼴 검색 조건에서 호스트가 굵은 AX에 51.92px만 배정해 다음 단어와 겹쳤다. 호스트의 Node ESM에서 opentype.js의 parse는 기본 내보내기에 있고 기존 네임스페이스 접근은 실패했다. 템플릿 경로는 데스크톱 디렉터리 구조를 가정했고 Carlito 파일명에는 ?asset이 남았다.

## Goals / Non-Goals

이미 제공하는 글꼴의 실제 폭을 사용해 단어 간격을 유지한다. 원본 파일을 바꾸거나 새 글꼴을 배포하지 않는다. DOCX, XLSX, HWPX는 별도 모듈을 사용한다.

## Decisions

### 1. 서버에서 글꼴을 읽는 경로를 바로잡는다

office-host가 Node 서버의 슬라이드 모듈을 빌드할 때만 내보내기 형식과 경로를 조정한다. IEUM_FORK_ROOT는 호스트가 시작할 때 기존 체크아웃에서 자동 설정한다. 추가 운영 설정은 없다. Carlito는 서버 번들 옆에서 읽는다. 치환 위치가 사라지거나 중복되면 빌드가 실패한다.

**고르지 않은 안** — CSS 자간을 일괄 보정하면 이미 계산한 단어별 좌표 오류가 남는다. 포크 저장소를 직접 수정하면 데스크톱까지 영향이 간다.

### 2. 기존 한글 대체 목록을 보완한다

원본과 내장 글꼴, 별칭 탐색을 유지한다. Gmarket Sans가 없을 때 영문 조각에도 Pretendard를 사용한다. Linux 한국어 대체 목록 끝에는 고딕에 Pretendard, 명조에 Noto Serif KR을 추가한다. 기존 OFL 글꼴이고 별도 다운로드가 없다. 글꼴 등록이 늦어지면 기존 화면이 캔버스를 다시 그린다.

**고르지 않은 안** — Gmarket Sans 자체를 배포하려면 별도 권리 확인이 필요하다. 이번 요청은 단어가 서로 겹치는 결함을 고치는 범위다.

## 그림

개념도에서 SlideLayout은 슬라이드 배치 과정, PrivateFontIPC는 전용 글꼴 전송 경로를 뜻한다.

```mermaid
classDiagram
  slidesFonts ..> FontRegistry : 빌드 때 조정
  FontRegistry --> SlideLayout : 측정
  FontRegistry --> PrivateFontIPC : 글꼴 파일
  PrivateFontIPC --> FontFaceSet : 등록
  FontFaceSet --> SlideCanvas : 다시 그리기
  SlideLayout --> SlideCanvas : 좌표
```

```mermaid
sequenceDiagram
  participant H as Host
  participant R as FontRegistry
  participant C as SlideCanvas
  H->>R: 원본 글꼴 요청
  alt 원본 또는 내장 글꼴 사용 가능
    R-->>H: 실제 폭
  else 대체 가능
    R-->>H: 대체 글꼴과 실제 폭
  else 읽기 실패
    R-->>H: 추정 폭
  end
  H-->>C: 좌표와 표시 글꼴
  opt 글꼴이 늦게 등록됨
    C->>H: 글꼴 파일 요청
    H-->>C: 글꼴 데이터
    C->>C: 등록 후 다시 그리기
  end
```

배포 변화 없음. 기존 office-host 이미지를 다시 빌드한다.

## 여러 사용자 · 여러 대일 때

같은 이미지의 읽기 전용 자산을 모든 호스트가 쓴다. 기존 프로세스별 글꼴 레지스트리와 연결별 IPC, 문서별 글꼴 등록을 사용한다. 새 공유 상태나 대기열, 사용자별 작업자가 없다. 파드 교체 후 문서를 다시 열면 같은 이미지에서 다시 계산한다.

## Risks / Trade-offs

대체 글꼴은 원본과 글자 모양이나 줄바꿈이 다를 수 있다. 글꼴을 읽지 못하면 기존 추정 폭으로 문서를 여므로 겹침이 다시 나타날 수 있다. 호스트 변경 커밋을 원격에서 사용할 수 있게 한 뒤 Lite의 서브모듈 갱신을 반영한다. 문제가 생기면 이전 포인터 e7d376f로 되돌린다.

## 결과

[시험 기록](record.md)의 Electron 캔버스와 호스트 모두 굵은 AX를 67.36px로 측정했다.
