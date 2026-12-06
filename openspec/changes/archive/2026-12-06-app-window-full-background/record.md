# 기록 — app-window-full-background

설치 앱 창(Chrome 「앱 설치」)도 데스크톱 앱처럼 배경을 창 맨 위까지 깔고, 창의 색을 화면 맨 위의 색으로.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/224
- 요청: 2026-12-05 23:03 채팅(화면 사진). 「일렉트론 버전에서 저 타이틀바가 붙는것은 언제부터인가? 전체 배경으로 깔렸던 원래대로 원복하라.」 자세한 내용은 `proposal.md`, 답(언제부터)은 `design.md` Context.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면) | https://youtu.be/ZwchmapdBqo | 2:42 |
| 구현 설명(아키텍처) | https://youtu.be/9SaDytv_WS0 | 3:45 |

### 데모에서 보이는 것

- **제목 줄을 숨기기 전 → 숨긴 뒤 (1280, 밤)**
  - 처음에는 제목 줄이 보이는 상태다. 화면만 보이고 Chrome 단추는 없다.
  - 숨기면 하늘이 창 맨 위까지 깔리고, 왼쪽 신호등과 오른쪽 ˄ · ⋮ 가 화면 위에 얹힌다. 위 메뉴 줄은 같은 줄에서 그 옆으로 비킨다(Home 98px).
  - 창을 끄는 자리를 영상에서만 보라색으로 칠했다. 단추 · 탭은 구멍처럼 빠져 있다.
  - 「폴더」 · 「채팅」 탭은 그대로 눌린다.
- **설정 · 낮 테마**
  - 설정의 ✕ 는 ⋮ 왼쪽에 있다.
  - 시스템 설정에서 「낮」을 고르면 하늘이 밝아지고, 단추 밑 바탕(theme-color)도 낮 하늘의 맨 위 색으로 바뀐다.
- **단색 배경**
  - 오늘의 배경에서 세이지를 고르면 단추 밑 바탕이 #b7c6b2 가 되어 화면과 이어진다. 짙은 남색도 같다. 하늘 칸을 누르면 다시 하늘 색으로.
- **제목 줄을 다시 보이면** 표시가 모두 빠지고 원래 배치(여백 16px)로.
- **좁은 창(390, 낮)**: 위 메뉴 줄이 단추 사이에 들어가지 않아 단추 아래(위에서 50px)로 내려간다. 하늘은 단추 밑까지 깔리고, 단추가 놓인 40px 띠가 창을 끈다.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치(2a1cdea5)의 Lite 서버 · 화면, 개발 DB. 자기 스택(8970 · 5370)을 띄웠다.
  - 화면의 판단(`src/appWindow.js`) · 배치(`desktop.css`) · 창의 색(theme-color) · 하늘 표본 · 배경 고르기 · 설정 · 테마
- **대역:**
  - 시험 브라우저는 설치 앱 창이 아니다. `navigator.windowControlsOverlay` 는 초기화 스크립트의 대역이다(맥 Chrome 과 같은 자리: 신호등 86 · 오른쪽 117 · 높이 40). 「제목 줄 숨기기」는 이 대역을 켜는 것으로 했다.
  - 화면 위의 Chrome 단추는 Chrome 개발 도구가 그린 그림이다(CDP `Overlay.setShowWindowControlsOverlay`). Chrome 처럼 theme-color 가 바뀔 때마다 다시 그리게 했다.
  - Playwright 화면 녹화에는 개발 도구가 그린 단추가 제자리에 나오지 않는다. 그래서 화면 사진을 쉬지 않고 찍어 찍은 시각대로 이어 붙였다(초당 약 7(좁은 창 15)장).
  - 보라색 끌기 영역은 영상에서만 칠했다.
  - 실제 맥 Chrome 의 설치 앱 창에서 ˄ 를 누르는 모습은 찍지 않았다(남은 일).
- 사람은 지어낸 것이다(정하윤). 모델은 쓰지 않았다.

## 시험 요약

자세한 것은 PR 본문 「시험」.

- 서버 단위 `server/test/appWindow.test.js` U-AW-01~13 — 13/13
- Playwright `e2e/tests/feature/app-window.spec.js` F-AW-01~10 — 10/10(12-06 01:55, 공유 DB 가 멈추지 않은 실행)
- 일렉트론 회귀 `e2e/tests/desktop/desktop.spec.js` D-01~04 · D-11 — 5/5
- 회귀 `daily-background` · `share-target`: e2e/README.md §129 의 결과 단락. 실패는 모두 origin/main 화면에서도 같거나(F-BG-03 · F-ST), 공유 DB 가 복구 모드에 들어간 동안이었다(F-BG-11).

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/app-window-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`, 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/app-window-ko.json`
  - 그림 `demo/explain/diagrams/app-window-ko-*.html`(6장)
- 데모 장면 사진 6장: `e2e/results/app-window-demo-ko-frame-01~06.webp`(숨긴 뒤 · 끄는 띠 · 낮 하늘 · 세이지 · 좁은 창 · 좁은 창의 끄는 띠)
