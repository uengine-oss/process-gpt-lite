# 검증 — media-mini-player-across-menus (2026-12-20 10:45 · 단계 A+B)

## 요약
proposal · 스펙 델타(`chat-media-preview` ADDED 1건) · design · tasks를 읽고 기존 `chat-media-preview` 스펙과 바뀐 코드(`src/mediaDock.js` · `src/miniPlace.js` · `MiniPlayer.vue` · `MediaPreview.vue` · `MediaViewer.vue`)를 맞춰 봤습니다. 모순이나 원칙 위반(❌)은 없습니다. 가장 큰 지적은 다음과 같습니다.
- 「재생이 끊기지 않는다」를 스펙은 조건 없이 SHALL로 정했습니다. 그런데 design은 이것이 브라우저 구현에 기대고 Chrome에서만 확인했다고 적었습니다.
- 스펙 본문에 내부 표시(`data-keep-clear`)가 들어 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙 델타의 큰 흐름이 같음. 미니 플레이어의 구성, 돌아오면 이어 재생, 한 번에 하나, PiP는 지원할 때만 | proposal 「What Changes」 ↔ 델타 「재생 중인 소리 · 영상은 … 미니 플레이어로 이어 재생된다」 | ✅ | — |
| A1 | 스펙은 「새로 만들어지거나 멈추지 않는다(재생 위치가 계속 늘어난다)」를 조건 없이 정함. design 「Risks」는 요소를 옮겨도 이어지는 것이 브라우저 구현에 기대고 Chrome에서만 확인했으며, 다른 엔진은 멈출 수 있다고 적음 | 델타 본문 첫 항목 · design Risks 1 | ⚠️ | 스펙에 「브라우저가 옮긴 요소를 멈추면 멈춘 모습으로 남고, 위치는 그대로」를 다른 길로 적는다. iPad · iPhone Safari에서 확인한 결과도 적는다 |
| A1 | proposal의 재생 상태에는 「음량」이 들어 있으나, 스펙 · design · 코드(`cur`)에는 음량이 없음 | proposal 「What Changes」 1 · `src/mediaDock.js` `state.cur` | ⚠️ | proposal에서 음량을 빼거나 「같은 요소라 음량도 그대로」라고 한 줄 적는다 |
| A2 | 실패 · 빈 상태 · 같은 일을 두 번을 다룸. 주소 끊김(F-MINI-06), 멈춘 채 떠남, 끝까지 재생, 원래 메시지가 없어짐, 다른 길로 재생(F-MINI-07), ✕ | 델타 본문 · F-MINI-01~07 | ✅ | — |
| A2 | 권한 회수 · 로그아웃: 로그아웃은 페이지를 새로 불러오므로 재생이 남지 않음. 공유 회수는 「주소 끊김」과 같은 길로 처리됨 | `src/stores/app.js` logout(`location.href`) · 델타 주소 끊김 항목 | ✅ | — |
| A2 | 메신저가 떠 있는 상태에서 AI 채팅의 소리가 미니로 나갈 때, 비켜 앉는 대상은 메신저 입력 줄뿐임. 메신저 목록 · 머리 · 다른 떠 있는 창(진행 표시 · 알림 카드)을 가리는지는 정해지지 않음 | 델타 「가리지 않는다」 항목 · design 결정 3(표시 4곳) | ⚠️ | 가리지 않을 대상이 4곳뿐이라는 것을 「위임 판단」으로 적거나, 떠 있는 창도 대상에 넣는다 |
| A3 | 휴대폰 · 태블릿 · 밝은/밤 테마 시나리오는 있음(F-MINI-03 · 04). 접근성(끌기의 키보드 대안, 단추 이름 읽기)은 정해지지 않음 | 델타 · 기존 「휴대폰 폭과 밝은 테마 · 밤 테마에서도 …」 | ⚠️ | 키보드로 자리 옮기기(메신저 크기 조절의 키 처리처럼)나 「끌기만 지원」을 적고, 단추의 읽히는 이름을 적는다 |
| A3 | 저장과 정리: 위치 기억은 30개로 상한을 두고 메모리에만 둠. localStorage는 자리 한 키뿐이고 개인정보가 없음 | design 결정 3 · 4 · `KEEP_PLACES = 30` | ✅ | — |
| A3 | 다국어: tasks에는 「영어 사전」이 있으나, 스펙은 한국어 문구만 정함 | tasks 1-4 · 델타 | ⚠️ | 영어 문구를 스펙이나 시험에서 한 줄 확인한다(낮은 우선순위) |
| A4 | 기존 「소리는 대화 안에서 바로 재생된다」(누를 때까지 안 불러옴), 「영상은 대화 안에서 바로 재생된다」와 부딪치지 않음. 같은 속성으로 요소를 만들고 F-MP-01~11 회귀가 통과했음 | `openspec/specs/chat-media-preview/spec.md` · design 결정 2 | ✅ | — |
| A4 | 「메신저의 그림 · 소리 · 영상은 … 받은 사람과 보낸 사람만」의 서명 주소 약 15분, 「새 주소를 받아 다시 불러온다」와 맞음. 미니 플레이어는 새 주소를 받지 않고 원래 자리의 기존 길을 다시 씀 | 기존 요구 · 델타 주소 끊김 항목 | ✅ | — |
| A4 | 「보여 줄 수 있는 파일에는 경고를 표시하지 않고 …」와 맞음. 「이어 재생할 수 없어요」를 경고 색 없이 보임 | 기존 요구 · 델타 「한 번에 하나」 항목 끝 | ✅ | — |
| A4 | 스펙 규칙 위반에 가까움: 요구 본문에 내부 표시 `data-keep-clear`와 태그 `<audio>` · `<video>`가 들어 있음 | `openspec/config.yaml` rules.specs 「내부 … 쓰지 않는다」 · 델타 본문 1 · 3 | ⚠️ | 「입력 줄 · 산출물 단추 · 위 메뉴 · 메신저 입력 줄」처럼 화면 말로만 적고, 표시 이름은 design으로 옮긴다 |
| A4 | MODIFIED 없이 ADDED만 있음. 원래 요구를 옮겨 적다가 빠진 것이 생길 일이 없음 | 델타 | ✅ | — |
| A5 | 열린 다른 change 없음 | `openspec/changes/*`(archive 제외) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 대화 속 플레이어를 새로 만들지 않고 `MediaPreview.vue`가 만든 요소를 그대로 씀 | design 결정 2 · `src/components/MediaPreview.vue:53,89,108` | ✅ | — |
| B1 | 「원래 자리로」가 기존 길을 다시 씀. 메신저 열기 `team.openMessenger(roomId, msgId)`, 채팅은 기존 `?m=` 이동 | `src/components/MiniPlayer.vue:116-125` | ✅ | — |
| B1 | 비켜 앉는 자리 계산 `settleMini` · `toFraction`과 같은 일을 하는 기존 함수 없음. `messengerDock.js` `clampWidth` · `useMessengerDock`은 메신저 붙이기 · 폭 계산으로 하는 일이 다름 | Grep `src/**` export clamp/settle/fit/place | ✅ | — |
| B1 | 끌기 처리를 `MiniPlayer.vue`가 따로 가짐. 저장소에 함께 쓰는 끌기 모듈이 없고 컴포넌트마다 직접 처리함(ActionCard · NotificationCard · TurnProgress) | `src/components/*` pointerdown | ✅ | — |
| B2 | 「한 번에 하나」를 막는 곳이 둘임. design은 「한 군데(`exclusive`)에서 모든 길을 덮는다」고 했으나 `MediaViewer.vue`의 `@play="mediaDock.pauseOthers"`와 `MediaPreview.vue:54`도 멈춤을 부름. 결과는 같아 해롭지 않지만 책임이 겹침 | design 결정 4 · `src/components/MediaViewer.vue:62-63` · `src/mediaDock.js:163` | ⚠️ | 둘 중 하나로 줄이거나, design에 「겹쳐 불러도 같은 결과(멱등)」라고 적는다 |
| B2 | 재생 상태가 `mediaDock.state.cur` 한 곳에만 있음. 대화 쪽 플레이어는 `take` · `mend`로만 받음 | `src/mediaDock.js` | ✅ | — |
| B3 | design 형식이 맞음: classDiagram, sequenceDiagram(멈춘 채 떠남 · 주소 끊김 다른 길 포함), 「배포 변화 없음」, 「여러 사용자 · 여러 대」 절 | design.md 그림 · 절 | ✅ | — |
| B3 | ADR 머리말의 「결정 기록」이 D-MMDD-NN 꼴이 아니라 「작업 보드의 위임 판단」임 | config.yaml context ADR 항목 · design.md 4행 | ⚠️ | D-1220-NN 번호를 단다 |
| B3 | 여러 사용자 · 여러 대: 상태는 그 탭의 메모리뿐이고 서버 · 공유 상태 · 환경 변수 · 새 의존성이 없음. 권한은 기존 서버 서명 주소 확인 그대로 | design 「배포 변화 없음」 · 「여러 사용자 · 여러 대」 | ✅ | — |
| B3 | 사람 말의 뜻을 코드로 읽는 곳 없음. 판단은 태그 이름(`AUDIO`/`VIDEO`), 열쇠(종류 · 메시지 · 파일 이름), 속성 표시처럼 구조로만 함 | `src/mediaDock.js:18,167` · `src/components/MiniPlayer.vue:52-55` | ✅ | — |
| B3 | 공개 저장소: 「가나정밀」 · 「정하윤」은 저장소 시험 고정값으로 널리 쓰는 이름임(`server/test/*` 다수). 실제 고객 이름인지는 확인 못 함 | proposal 요청 인용 · 델타 F-MINI-05 | ⚠️ | 실제 고객이 아님을 확인하거나, 요청 인용의 프로젝트 이름을 가린다 |
| B4 | 요구와 설계가 맞음: 막대 · 작은 창, 지원할 때만 PiP, 미디어 세션 ±10초 · 정지, 자리 기억(localStorage `pgl-mini-at`), 멈춘 채 떠나면 메모리 기억 | design 결정 1~6 ↔ 델타 항목 | ✅ | — |
| B4 | design의 class 그림에 `mend` · `placeOf` · `drop` · `exclusive` · `failedAt`이 없음. 결정 4 · 5에 나오는 이름이라 그림만 덜 그려진 상태 | design 그림 · `src/mediaDock.js` | ⚠️ | classDiagram에 넣는다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 10:45 · 단계 all · 모델 opus · 101초 · docs=b92610e3c455a6b0 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
