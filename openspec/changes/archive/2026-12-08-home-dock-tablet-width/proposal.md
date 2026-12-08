# 태블릿 폭에서 Home 단추를 눌러도 Home 내용이 보이지 않음

## 요청

> 이 사이즈에서는 홈 버튼의 콘텐츠가 안나온다.
> 
> (첨부: 태블릿 가로 화면 Lite 채팅 — 「주식 5일 누적 5% 급등락 감시 관리」 대화. 왼쪽 위 Home 단추는 켜진 모양인데 Home 내용(알림 · 브리프 카드)이 보이지 않고, 위쪽 머리줄 뒤에 흐릿한 띠만 보임)

- 받은 때: 2026-12-08 13:27 · 받은 곳: 채팅
- 첨부: [245eab2e-image.jpg](https://drive.google.com/file/d/1U5zDddfjap7vGw8Znch4cpQRq2PJPCed/view)
- 첨부 폴더: https://drive.google.com/drive/folders/1oKl7jx-p2ZLmzXIP7J0a851L3I24OU-Y (구글 드라이브, uengine.org 만 열람)

# 태블릿 폭에서 Home 단추를 눌러도 Home 내용이 보이지 않음

## 해석한 의도

태블릿 가로 화면(CSS 폭 약 1000px, 문서 창 없음)에서 왼쪽 위 Home 단추를 누르면 Home 내용(알림 · 브리프 · 메일 카드)이 보여야 하는데 보이지 않는다. 위쪽 머리줄 뒤에 흐릿한 띠만 보인다. 같은 기기에서 문서 창을 옆에 열었을 때는 왼쪽에 Home 카드가 보였다(12-08 앞선 사진).

## Why

- Home 단추가 아무것도 열지 않는 것처럼 보여, 태블릿에서는 알림 · 브리프를 볼 길이 없다.
- 짐작(오케스트레이터가 코드로 본 것): Home 단추는 `app.dockOpen` 을 켜고 끄고(`src/components/TopBar.vue`), Home 내용 `HomeDock` 은 `src/views/MainView.vue` 에서 `dockShown`(넓은 화면 · `leftShown`) 이나 `mobileHome`(좁은 화면) 일 때 그린다. 놓일 자리는 `src/leftColumn.js` `leftColumnPlace`(옆 칸 `column` · 대화 위 `over` · 접힘 `folded`)가 폭으로 정한다. 이 폭에서 자리가 `folded` 로 나와 그리지 않거나, `over` 로 그렸는데 위치 · 높이(`HomeDock.vue` `.dock` · `.over`)가 머리줄 뒤로 밀린 것으로 보인다. 흐릿한 띠는 머리줄의 반투명 유리(glass) 뒤에 비친 카드다.

## What Changes

- 어떤 폭(휴대폰 · 태블릿 세로 · 태블릿 가로 · PC)에서도 Home 단추를 누르면 Home 내용이 화면 안에 보이고, 다시 누르거나 바깥을 누르면 닫힌다.
- 대화 옆에 둘 자리가 없는 폭에서는 대화 위에 겹쳐(over) 머리줄 아래부터 화면 끝까지, 위아래로 스크롤되게.
- 폭이 바뀌어도(화면 돌리기 · 창 크기) 자리를 다시 정한다.
- 폭 × 문서 창 있음/없음 × Home 켬/끔마다 화면 시험으로 막는다(회귀).

## 범위 밖

- Home 카드 내용 · 순서는 그대로.

## 확인할 것 · 위임 판단

- 원인이 짐작과 다르면 실제 원인대로 고치고 기록에 적는다.
- 지금 열린 PR #238(keep-file-name-on-edit)은 서버 쪽이라 겹치지 않는다. 이 change 는 origin/main 에서 시작한다.
