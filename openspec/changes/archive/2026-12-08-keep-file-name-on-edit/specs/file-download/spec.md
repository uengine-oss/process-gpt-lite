## ADDED Requirements

### Requirement: 서버가 붙이는 Content-Disposition 은 ASCII 이름과 RFC 5987 이름을 함께 싣는다
이 서버가 파일을 전송할 때(공유 폴더 raw의 `download=1`, 작업본 묶음 zip, 메신저 공유 raw, 메일 첨부의 서명 경로) 붙이는 `Content-Disposition`은 화면에 표시된 이름이 깨지지 않도록 해야 한다(SHALL).
- 형식: `attachment; filename="<ASCII 대체 이름>"; filename*=UTF-8''<RFC 5987 이스케이프한 이름>`. 그림, 소리, 영상을 바로 표시하거나 재생할 때는 `inline`.
- `filename*`는 RFC 5987 attr-char에 속하지 않는 글자를 모두 %-이스케이프한다(`encodeURIComponent`가 남기는 `' ( ) *`도 이스케이프). 디코딩하면 원래 이름(NFC)이 된다.
- ASCII 대체 이름은 `filename*`를 지원하지 않는 오래된 클라이언트를 위한 것이다: ASCII에 속하지 않는 글자는 제거하고(NFKD로 분해해 악센트만 제거한 글자는 남김), 따옴표, 역슬래시, `%`, `;`는 `_`로 바꾼다. 확장자를 제외한 부분에 영문자나 숫자가 하나도 없으면 `download.<확장자>`.
- 이름에서 경로 부분을 제거하고 제어 문자와 파일 이름에 쓸 수 없는 문자는 `_`로 바꾸며(NFC), 255자가 넘으면 확장자를 유지한 채 줄인다.

#### Scenario: F-KN-05 · KN-U-05 괄호 · 작은따옴표가 든 한글 이름
- **WHEN** 윤가람이 공유 폴더의 「가나정밀 납품 공문(최종) '24.pdf」를 `download=1`로 받는다
- **THEN** 응답 헤더는 `attachment; filename="<ASCII>"; filename*=UTF-8''…`이고, `filename*`에는 `( ) '`와 공백이 이스케이프되지 않은 채 남지 않으며, 디코딩하면 「가나정밀 납품 공문(최종) '24.pdf」이다
- **AND** 브라우저가 해당 헤더에 따라 저장한 파일 이름도 「가나정밀 납품 공문(최종) '24.pdf」이고 바이트는 폴더의 파일과 같다

#### Scenario: KN-U-05 그 자리에서 보이는 그림
- **WHEN** 메일에 첨부된 그림을 `inline=1`로 연다
- **THEN** 헤더는 `inline; filename="…"; filename*=UTF-8''…`이다
