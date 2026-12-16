# office-slide-fonts Specification

## Purpose
TBD - created by archiving change office-pptx-font-spacing. Update Purpose after archive.
## Requirements
### Requirement: PPTX 본문을 배치할 때와 그릴 때 같은 글꼴을 사용한다

Lite의 웹과 데스크톱이 공유하는 슬라이드 편집기는 원래 글꼴이나 문서 내장 글꼴을 우선해야 한다(SHALL). 이 글꼴을 사용할 수 없는 호스트는 제공된 글꼴이 있으면 한글 대체 글꼴의 실제 폭으로 배치하고 같은 글꼴로 화면을 그려야 한다. 이때 원본 PPTX의 글꼴 지정은 유지한다.

#### Scenario: Gmarket Sans가 설치되지 않은 환경에서 혼합 제목을 연다

- **WHEN** 원본 글꼴을 쓸 수 없는 호스트에서 Gmarket Sans로 작성한 「AX School 3일 이론 과정 · Day 2」를 연다
- **THEN** 영문과 한글을 나눈 텍스트 구간 모두 Pretendard로 배치하고 굵기에 맞는 글꼴을 화면에 전달한다
- **AND** 글꼴 등록이 늦게 끝나도 캔버스가 다시 그려져 단어 사이 공간을 유지한다

#### Scenario: 문서가 제공된 글꼴을 직접 지정한다

- **WHEN** Pretendard 보통체와 굵은체를 지정한 슬라이드를 연다
- **THEN** 편집기는 두 글꼴의 실제 폭을 구분해 배치하고 각 굵기의 파일을 화면에 전달한다

#### Scenario: Calibri 영문과 한국어가 함께 있다

- **WHEN** Calibri가 없는 Linux 호스트에서 Calibri 영문과 한국어로 지정된 한글을 연다
- **THEN** 영문은 제공된 Carlito로 배치하고 Carlito에 없는 한글은 기본 한국어 대체 글꼴을 거쳐 Pretendard로 표시한다

#### Scenario: 한글 명조가 설치되지 않은 호스트에서 연다

- **WHEN** Linux 호스트에 바탕과 기본 대체 글꼴이 없고 Noto Serif KR을 제공한다
- **THEN** 한국어로 지정한 바탕 글자를 Noto Serif KR로 배치하고 그린다

#### Scenario: 대체 글꼴 파일도 읽을 수 없다

- **WHEN** 원본과 대체 글꼴을 모두 읽을 수 없다
- **THEN** 편집기는 추정 폭으로 문서를 열고 화면에서 사용 가능한 글꼴로 그린다

