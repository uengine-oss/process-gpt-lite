# 기록 — home-dock-tablet-width

태블릿 폭에서 Home 단추를 눌러도 Home 내용(알림 · 브리프 카드)이 보이지 않던 결함.

- PR: [#240](https://github.com/uengine-oss/process-gpt-lite/pull/240) (feat/home-dock-tablet-width, 병합 전)
- 요청: 2026-12-08 13:27 채팅 「이 사이즈에서는 홈 버튼의 콘텐츠가 안나온다.」(가로 태블릿 화면 사진). 자세한 내용은 `proposal.md` 참조.
- 원인: 화면 배치 기준은 휴대폰(창 폭 760px 이하, `viewport.js` `narrow`)과 넓은 화면(페이지 폭 1000px 초과, `wideLayout`) 두 가지였다. 그 사이 폭(761~1000px — 세로 · 가로 태블릿, 메신저를 붙인 PC)에는 Home을 표시하는 규칙이 없었다. `MainView`의 `dockShown`은 넓은 화면을, `mobileHome`은 휴대폰을 조건으로 삼았다. `leftKind`가 `null`이라 `leftColumnPlace`까지 도달하지도 않았다. 단추(`app.dockOpen`)는 처음부터 켜져 있었으므로 「켜진 단추 · 보이지 않는 Home」 상태가 됐다. 흐릿한 띠는 Home이 아니라 머리줄의 유리 효과 뒤로 비친 채팅 메시지였다. 이 공백은 첫 공개(`91186710`) 때부터 있었다.
- 짐작과 다른 점: 오케스트레이터는 배치가 `folded`로 결정됐거나, `over`로 표시됐지만 머리줄 뒤로 밀린 것으로 짐작했다. 실제로는 `HomeDock`이 DOM에 없었다(아래 F-HW-01 수정 전 실행 결과). 사용자가 말한 「문서 창을 옆에 열었을 때는 왼쪽에 Home 카드가 보였다」는 1000px 이하에서는 재현되지 않았다. 수정 전에는 768 · 1000에서 문서 창을 열어도 Home이 없었으므로, 그 사진은 페이지 폭이 1000px보다 넓었던 것으로 보인다.
- 고침: 두 기준 폭과 배치 규칙을 순수 함수 `src/leftColumn.js`(`isPhone` · `isWide` · `leftColumnPlace` · `homeAtStart`)에 모았다. 그 사이 폭의 Home은 문서 창 옆에서 쓰던 채팅 위 패널(`over` — 머리줄 아래 76px 지점부터, 왼쪽 12px, 최대 408px, 스크롤)로 배치한다. 닫기 방식은 기존 단추 · 바깥 누르기 · Esc를 그대로 사용한다. 태블릿 폭에서 앱을 열면 Home은 닫혀 있고 단추는 꺼져 있다(`design.md` 결정 3).

## 폭별 배치(수정 후)

| 폭 | 문서 창 없음 | 문서 창을 옆에 연 상태 | 처음 열 때 |
|---|---|---|---|
| 360 · 390(휴대폰) | 「홈」 탭(화면 전체) | 「홈」 탭 | Home 열림 |
| 768(세로 태블릿) | 채팅 위 패널 408px | 채팅 위 패널 219px(문서 영역 앞까지) | 닫힘 |
| 1000(가로 태블릿) | 채팅 위 패널 408px | 채팅 위 패널 288px | 닫힘 |
| 1280 · 1600(PC) | 채팅 옆 칸 | 채팅 위 패널 372 · 408px | Home 열림 |
| 1280 + 메신저(페이지 868) | 채팅 위 패널 | — | 열려 있던 Home이 패널로 전환 |
| 2000 | 채팅 옆 칸 | 채팅 옆 칸 | Home 열림 |

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/homeDockPlace.test.js` HW-U-01~08 + `docLayout.test.js` DL-U-01~05 | 13/13. HW-U-02는 320~2400의 모든 폭에서 Home이 배치되는지 확인한다. 수정 전 규칙으로 계산하면 761~1000의 240개 폭에는 배치가 없다 |
| Playwright `e2e/tests/feature/home-dock-width.spec.js` F-HW-01~06 (2026-12-08) | 6/6(1.1분, 자체 스택 — 회사 `home-dock-ui`, 개발 DB). 폭 360 · 390 · 768 · 1000 · 1280 · 1600 × 문서 창 있음/없음, 폭 변경, 밤 테마, 메신저를 붙인 PC. 각 폭에서 Home 상자가 화면 안에 있는지, 첫 카드가 머리줄 아래에 있는지, 첫 카드 가운데를 누르면 Home이 입력을 받는지, 패널이 스크롤되는지, 세 가지 닫기 방식이 동작하는지 확인한다. 출력: `openspec/specs/home-dock/e2e/results/e2e.txt` |
| 수정 전 코드(origin/main 38b2f37b의 `src`, 같은 시험) | 여섯 시험 모두 실패. F-HW-01: `단추가 켜져 있으면 Home 이 보인다` — `locator('.content > aside.dock')` Expected 1 · Received 0(가로 태블릿 1000, 단추 「Home 접기」). F-HW-02 · 03: `768px: Home 이 그려진다` Expected 1 · Received 0. F-HW-04: 1000에서 `toHaveClass(/\bover\b/)` — element(s) not found. F-HW-05: `1000px: Home 이 그려진다` 0. F-HW-06: `1280px: Home 이 그려진다` 0(메신저를 붙여 페이지 폭 868). 수정 전 코드로 실행할 당시 시험 ID는 F-HD였다. 같은 ID가 이미 `home-dismiss.spec.js`에 있어 F-HW로 바꿨다. 그 뒤 F-HW-01의 첫 화면 검사 범위를 「태블릿은 단추 꺼짐 · Home 없음」으로 좁혔다(수정 전 코드는 단추가 켜져 있으므로 이 검사에서도 실패한다) |
| 관련 기존 시험(같은 코드, 개발 DB) | 개발 스택(BFF · Vite dev, 회사 `home-dock-dev`): doc-layout F-DL-01~06 6/6 · conversations F-CV-01~05 5/5 · home-dismiss F-HD-01~03 3/3 · chat-artifacts 8/8 · 스모크 `screens.spec.js` 15/15 · chat-thread-list 10/13 · app-window 10/10 · messenger-dock 8/8. chat-thread-list에서는 F-CT-11이 실패했다(예약 실행 후 시험용 가짜 에이전트가 30초 안에 요청을 받지 못함 — 이 개발 스택의 BFF는 에이전트 주소를 아무것도 없는 곳으로 설정해 요청이 가짜 에이전트로 전달되지 않는다. 이는 서버 쪽 단계이며, 이번 변경은 화면만 바꾼다). 같은 묶음의 F-CT-12 · 13은 실행되지 않았다. 자체 스택 시험: office-close-always-visible F-OC-01~09 9/9 · compact-composer F-CC-01~04 · 06~11 10/10(820 태블릿 F-CC-06 포함) · stack-plan-share-menu F-SPL-01~03 · 05~07 9/9(01 · 02 · 06은 밝은 · 어두운 테마로 두 번씩 실행). 실패 3건(F-CC-05 휴대폰 390 「마지막 계획 카드가 입력창에 가려지지 않음」 — 기댓값 ≤ 728.5, 실제 값 792.9 · F-SPL-04 · F-SPL-08 더미 이름에 「· 사람」이 붙음)은 수정 전 코드(origin/main 38b2f37b를 풀어 만든 사본)에서도 같은 지점에서 실패한다(F-CC-05 823.9 · F-SPL-04 · 08 같은 문구). 셋 다 휴대폰 폭이나 프로젝트 더미의 문구에 관한 문제라 이번 변경과 관계없다 |
| `npx vite build` | 통과(기존의 500kB 초과 조각 경고만 표시) |
| `openspec validate home-dock-tablet-width` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |

화면 사진(직접 열어 확인): `openspec/specs/home-dock/e2e/results/`

- `hw-00-before-tablet-1000.png` — 수정 전 코드, 사용자와 같은 상황(단추 켜짐 · Home 없음 · 머리줄 뒤 채팅)
- `hw-01-tablet-1000-loaded.png` · `hw-01-tablet-1000-open.png` · `hw-01-tablet-1000-closed.png` — 수정 후 같은 상황: 처음(단추 꺼짐) → 단추 누름 → 닫힘
- `hw-02-phone-360.png` · `hw-02-phone-390.png` · `hw-02-tablet-768.png` · `hw-02-tablet-1000.png` · `hw-02-pc-1280.png` · `hw-02-pc-1600.png`
- `hw-03-doc-768.png` · `hw-03-doc-1000.png` · `hw-03-doc-1280.png` · `hw-03-doc-1600.png` — 문서 창 옆
- `hw-04-resize-1280.png` → `1000` → `390` → `768` → `1600` — 폭이 바뀔 때
- `hw-05-dark-tablet-1000.png` — 밤 테마 · `hw-06-messenger-1280.png` — 메신저를 붙인 PC

## 범위 밖에서 발견한 사항

- 프로젝트 · 프로세스 목록도 761~1000px에서 보이지 않는다. `/projects`에는 안내 한 줄만 있고 접힌 목록 단추도 없다. 같은 배치 규칙의 `none` 줄을 바꾸면 고칠 수 있다. 별도 change로 다루기를 제안한다(`design.md` 「범위 밖에서 찾은 것」).
- 세로 태블릿 768의 머리줄: 가운데 알약 모양 영역의 「프로세스」 탭이 「메시지」 단추 아래로 반쯤 들어간다(수정 전에도 동일).
- 밤 테마의 알림 카드에서 「알림 켜기」 글자와 배경의 대비가 낮다(수정 전에도 동일, `hw-05-dark-tablet-1000.png`).

## 영상

- 데모 https://youtu.be/DSsSVzJjxnw (일부 공개, 1:23) — 윤가람(가상)이 가나정밀 납품 일정 대화를 열어 둔 가로 태블릿(1000×750, 터치) 화면이다. 먼저 수정 전 코드(base 38b2f37b)로 띄운 화면에서 Home 단추가 켜져 있어도 Home이 표시되지 않고, 단추를 껐다 켜도 아무것도 나타나지 않는 모습을 보여 준다. 이어 수정한 코드에서 처음에는 단추가 꺼져 있다가, 누르면 채팅 위에 패널이 열리고, 스크롤할 수 있으며, 바깥 누르기 · 단추 · Esc로 닫히는 모습을 보여 준다. 세로 태블릿 768 · 휴대폰 390(「홈」 탭) · PC 1280(채팅 옆 칸)도 담았다. 이 작업 트리의 코드(커밋 9c403cdd와 같은 내용)를 vite build로 빌드하고 자체 BFF와 함께 띄운 스택에서 녹화했다. 원본은 pgpt-pro/demo/product/home-dock-demo-ko/ (record.mjs · sections.json · cut.json · NOTES.md).
  - 대역: 모델 · 에이전트(deepagents)는 호출하지 않았다. Home의 알림 · 메일 카드와 대화는 시험용으로 DB에 미리 넣었다(F-HW 시험의 준비 데이터와 같음). 나레이션 첫 절과 영상 설명에 이 점을 밝혔다. 데모 계정 `pro-rt-home-dock-a@uengine.org`와 회사 `home-dock-demo`의 행은 녹화 후 삭제했다(남은 사용자 0 · auth 0 · 알림 0).
  - 이전 버전: https://youtu.be/PrDOoPywHwk (1:21) — 단추를 누르는 장면이 나레이션보다 3~6초 빨라, 누르는 순간이 해당 문장과 맞도록 다시 편집했다.
- 구현 설명 https://youtu.be/KGpLseSbAys (일부 공개, 3:19) — 문제(사용자 화면을 그림으로 다시 표현) · 원인(두 기준 폭 사이의 빈 구간, 요소 0개) · 예상과 다른 점 · 구성(변경한 파일과 흐름) · 판단 순서 · 폭별 배치 · 새로 정한 사항과 예상에서 달라진 점 · 실제 화면(F-HW 사진) · 시험 · 시험하지 않은 사항. 원본은 pgpt-pro/demo/explain/scripts/home-dock-ko.json과 diagrams/home-dock-ko-*.html이며, 업로드한 폴더는 pgpt-pro/demo/product/home-dock-explain-ko/이다. 대역은 없다(그림 · 시험 사진만 사용).
- 시험 사진 · 결과(2026-12-08, openspec/specs/home-dock/e2e/results/)
  - 단위 HW-U-01~08 + DL-U 13/13, 화면 F-HW-01~06 6/6 — e2e.txt, hw-*.png(PC 1280 · 1600, 가로 태블릿 1000, 세로 태블릿 768, 휴대폰 360 · 390, 밤 테마 hw-05-dark-tablet-1000.png, 수정 전 hw-00-before-tablet-1000.png)
  - 데모 장면 home-dock-demo-ko-frame-01~06.webp
- 녹화에서 확인한 사항(수정하지 않음): 태블릿 폭에서 Home을 닫으면 기존 시계(`MainView` `.clock`)가 왼쪽 아래에 보인다(`design.md` 결정 3에 기록). 세로 768의 머리줄에서는 「프로세스」 탭이 「메시지」 단추 밑에 반쯤 가려진다(수정 전에도 같음, 「범위 밖에서 발견한 사항」).

## 무엇이 실제였나

- 실제: 이 브랜치의 화면 · BFF, 개발 DB, Playwright Chromium(터치 에뮬레이션, 휴대폰은 isMobile).
- 대역: 모델 · 에이전트 · 오피스 호스트는 호출하지 않는다(주소는 아무것도 없는 곳을 가리킴). 문서 창은 편집기 없이 옆 공간만 차지한다. 알림 · 메일 카드 · 대화는 시험에서 DB에 직접 넣었다. 사람 · 회사(윤가람 · 정하윤 · 가나정밀)는 지어낸 것이다.

## 사람이 확인할 것

- 실제 가로 태블릿에서 Home 단추를 누르면 채팅 위에 Home이 보이고, 단추 누르기 · 바깥 누르기 · Esc로 닫히는지.
- 태블릿 폭에서 앱을 열 때 Home을 닫아 두는 것(`design.md` 결정 3)이 적절한지. 휴대폰 · PC에서는 지금처럼 열어 둔다.
- 문서 창을 연 세로 태블릿(768)에서 Home 패널 폭이 219px로 좁아지는 것(카드 제목이 줄어 보임)을 받아들일지.
- 프로젝트 · 프로세스 목록의 같은 공백을 별도로 고칠지.

## 검수 요청

- 검수 요청 · 2026-12-08 14:38

## 승인

- 2026-12-08T14:39:38+09:00 · proposal · PO · 검토자
- 2026-12-08T14:39:38+09:00 · spec · 비즈니스 · 검토자
- 2026-12-08T14:39:38+09:00 · design · 아키텍트 · 검토자
