# 검증 — artifact-popup-taller (2026-12-10 03:57 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(chat-artifacts · top-tabs), design, tasks를 읽었습니다. 관련 기존 스펙(chat-artifacts 「프로젝트 방의 더미에는 계획도 있다」, installed-app-window, home-dock)과 바뀐 코드(`src/artifactScope.js` · `src/viewport.js` · `ArtifactStack.vue` · `desktop.css` · `FolderView.vue`)도 확인했습니다. MODIFIED 두 요구는 원문을 빠짐없이 옮겼고, 이전 회차의 ❌(창 단추 영역, 옆으로 든 휴대폰 F-SPL-07)도 모두 반영되어 있습니다. 남은 것은 ⚠️ 몇 가지입니다. installed-app-window 「빈 곳을 잡아 창을 옮긴다」와 관계를 적지 않은 것, 흐름 그림이 키보드 경로를 설명과 다르게 그린 것, 이웃 시험(3.3)을 아직 돌리지 않은 것입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함 | proposal 「What Changes」(위로 머리 탭까지 · 많아야 6열 · 760/560 예외 · 머리줄 누르면 닫힘)와 chat-artifacts 델타 「좁으면 입력창을 가리지 않는 더미」 12~18항이 일치 | ✅ | — |
| A1 | 기기 크기 표현이 다름 | proposal 「해석한 의도」는 「태블릿(가로 약 1200px)」, design Context는 녹화 기기를 CSS 기준 약 920×610으로 환산. 시나리오 F-APT-01은 두 크기를 모두 다룸 | ⚠️ | proposal의 「약 1200px」를 「기기 화면 기준, CSS로는 약 920×610」으로 맞추기 |
| A2 | 시나리오가 충분함 | 빈 상태 · 적을 때(F-APT-03), 넘칠 때(F-APT-02), 크기 · 내용 변화(F-APT-05), 머리줄 누르기 · 키보드(F-APT-04 · 04b), 원칙 화면(F-APT-08), 창 단추(F-APT-09), 예외 화면(F-APT-07 · 10) | ✅ | — |
| A3 | 접근성 · 테마 · 휴대폰 | 키보드 · 화면 읽기 프로그램은 위임 판단으로 적힘(design 결정 4), 밤 테마는 F-APT-07, 휴대폰 · 낮은 화면은 F-APT-07 · 10. 서버 · 권한 · 저장 변화 없음 | ✅ | — |
| A3 | 키가 낮은 가로 태블릿 | 창 높이 560px 이하인 태블릿(top-tabs F-HTO-02의 800×500 같은 화면)은 「낮은 화면」으로 보아 고치기 전 상자를 씀. 델타 18항과 design 결정 6 · Risks에 적혀 있음 | ⚠️ | 의도한 범위라면 그대로 둠. 검수 때 녹화 기기의 브라우저 UI 때문에 높이가 560px 근처로 떨어지지 않는지만 확인 |
| A4 | MODIFIED 원문 이관 | `openspec/specs/chat-artifacts/spec.md` 「좁으면 입력창을 가리지 않는 더미」 본문 · 7개 항 · 시나리오 9개, `openspec/specs/top-tabs/spec.md` 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」 본문 · 시나리오 8개가 델타에 모두 있음 | ✅ | — |
| A4 | 기존 원칙 화면 규칙과 부딪치지 않음 | chat-artifacts 「프로젝트 방의 더미에는 계획도 있다」(F-SPL-07: 낮은 화면은 위쪽 막대 아래에서 시작)를 델타 18항 · F-APT-10이 예외로 그대로 지킴 | ✅ | — |
| A4 | home-dock과 맞음 | home-dock 「채팅 위에 펼친 Home은 단추, 바깥 누르기, Esc로 닫힌다」와 F-APT-06의 마지막 AND(Home이 먼저 닫힘)가 같은 규칙 | ✅ | — |
| A4 | installed-app-window와 예외 관계가 안 적힘 | installed-app-window 「위 메뉴 줄은 창 단추를 비켜 같은 줄에 놓이고, 빈 곳을 잡아 창을 옮긴다」는 「위 메뉴 줄의 빈 곳을 끌면 창이 옮겨진다」고 정함. 그런데 상자가 열린 동안에는 바깥 막(no-drag, `src/styles/desktop.css:74`)이 머리줄을 덮어 끌기가 되지 않음. 델타 13항은 이것을 적었지만, 이 기존 요구의 예외라는 말이 없음 | ⚠️ | 델타 13항이나 design 결정 4에 「펼친 동안은 installed-app-window 끌기의 예외(닫으면 원래대로)」 한 줄 더하기 |
| A5 | 열린 다른 change | edge-step-condition은 edge-condition-run · edge-step-condition 스펙(프로세스 지도)만 바꿈. 같은 스펙 · 화면 · API 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 이미 있는 것을 다시 씀 | 창 · 보이는 영역 신호는 `src/viewport.js:44-64`(기존 리스너에서 `viewH` · `seen` 내보냄, 상자 쪽 `resize` 없음), 창 단추는 `src/appWindow.js:120` `windowButtons`, 계산은 기존 `src/artifactScope.js`, 폴더 격자는 `FolderView.vue:170` `--box-cols`. 새 모듈 · 의존 없음 | ✅ | — |
| B2 | 층 순서 | 상자 22 > 머리줄 20 · 「≡ 목록」 21. 메신저 45와 시트 · 메뉴 30 이상은 그대로 위(design 결정 4, `ArtifactStack.vue:364`) | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다루지 않음 | 상자 아래 끝은 더미 자리 규칙(`--pile-bottom`)만 따름. 열 수는 상자 → FolderView로 CSS 변수 상속 하나로만 흐름 | ✅ | — |
| B3 | design 형식 | ADR 머리말, Decisions마다 「고르지 않은 안」, classDiagram · sequenceDiagram, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절이 다 있음 | ✅ | — |
| B3 | 뜻을 정규식으로 읽는 코드 없음 | 바뀐 코드는 크기 · 좌표 계산뿐. `viewport.js:35`의 정규식은 원래 있던 태그 이름(구조) 검사라 원칙 위반 아님 | ✅ | — |
| B3 | 스펙에 구현 이름 없음 | 델타 본문 · 시나리오에 함수 · 파일 이름 없음. 공개 경로 `/chat` · `/chat/c/:cid`만 씀 | ✅ | — |
| B4 | 요구와 설계가 맞음 | 델타 12~18항이 각각 결정 1(높이 · 창 단추) · 2(열) · 3(넘침 · 원칙 화면) · 4(머리줄) · 5(다시 맞추기) · 6(예외)와 하나씩 짝지어짐 | ✅ | — |
| B4 | 키보드 경로를 그림과 설명이 다르게 그림 | 결정 4의 둘째 문단은 머리줄에 온 `click`을 잡는 단계에서 받아 상자를 먼저 닫는다고 함(`ArtifactStack.vue:160` `barKey`). 흐름 그림은 「탭의 화면으로 이동 → 보기가 바뀌어 닫힘」이라 그렸고, 결정 4의 「키보드 · 화면 읽기 프로그램」 문단도 같은 옛 설명을 씀 | ⚠️ | sequenceDiagram의 키보드 분기를 「barKey(click, 잡는 단계) → 닫힘 → 탭 동작」으로 고치고, 그 문단을 둘째 문단과 맞추기 |
| B4 | 아직 안 한 작업 | tasks 3.3(이웃 시험 F-AS · F-PLR · F-CPL, `vite build`)을 아직 돌리지 않았는데, design 상태는 「구현 · 시험 마침」 | ⚠️ | 3.3을 돌린 뒤 결과를 design 「결과」에 적기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 03:57 · 단계 all · 모델 opus · 77초 · docs=945321d684307687 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
