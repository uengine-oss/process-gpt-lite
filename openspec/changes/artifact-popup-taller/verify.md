# 검증 — artifact-popup-taller (2026-12-10 01:38 · 단계 A+B)

## 요약
proposal, 스펙 델타 두 개(chat-artifacts · top-tabs), design, tasks, 지난 검증(verify.md 01:18)을 읽었습니다. 기존 스펙 원문, `ArtifactStack.vue`, `viewport.js`, `artifactScope.js`, `MainView.vue`, `TopBar.vue`, `FolderView.vue`, 그리고 가까운 스펙(chat-composer · messenger-file-mention)과도 맞춰 보았습니다.

지난 회차의 ❌(옆으로 든 휴대폰 844×390이 F-SPL-07과 부딪침)는 고쳐졌습니다. 「낮은 화면(창 높이 560px 이하, `shortWindow`)은 지금 그대로」라는 예외를 스펙 · design 결정 6 · F-APT-10에 함께 넣었습니다. 새로 찾은 ❌는 없습니다. 남은 것은 문구 · 그림을 맞추는 ⚠️뿐입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 스펙과 design이 같은 말을 합니다. 위 끝(맨 위 + 8px), 4→6열, 넘칠 때 sticky, 머리줄 누름은 닫기만, 키보드는 탭으로 이동, 기준(창 폭 761 이상 · 창 높이 561 이상)이 모두 같습니다 | chat-artifacts 델타 항목 12~18 · top-tabs 델타 「다만 …」 문단 · design 결정 1~6 | ✅ | — |
| A1 | proposal 「적용 범위」는 휴대폰을 「지금의 아래 시트 꼴」이라고 씁니다. 지금 코드에서 휴대폰 상자는 시트가 아니라 더미 위에 붙은 격자입니다. 또 proposal에는 스펙 · design에 더한 「옆으로 든 휴대폰(낮은 화면)은 그대로」가 없습니다 | proposal 「What Changes」 · `src/components/ArtifactStack.vue:274` · 델타 항목 18 · design 결정 6 | ⚠️ | proposal 문구를 「휴대폰과 옆으로 든 낮은 화면(창 높이 560 이하)의 상자는 지금 그대로」로 맞춥니다 |
| A1 | F-APT-01은 녹화한 기기(약 920×610)에서 6열이면 21개가 스크롤 없이 들어간다고 정합니다. 근거는 어림셈이고 여유가 약 22px뿐입니다(458 / 480) | design Context 어림셈 · F-APT-01 | ⚠️ | 구현 뒤 잰 값이 넘치면 시나리오의 기기 크기나 기대를 고친다는 것을 tasks 4.1에 적어 둡니다 |
| A2 | 요구마다 관찰할 수 있는 결과와 시나리오가 있습니다. 다 들어감 · 넘침 · 적을 때 · 머리줄 누름 · 키보드 · 크기와 내용 변화 · 원칙 화면 · 창 단추(stack 꼴 포함) · 왼쪽 칸이 펼쳐진 채 · 밤 테마 · 휴대폰 · 낮은 화면을 다룹니다 | F-APT-01~10 · F-APT-04b | ✅ | — |
| A2 | 키보드로 고른 탭이 지금 화면과 같은 탭(채팅 화면에서 「채팅」)이면 보기가 바뀌지 않으므로 상자는 닫히지 않습니다. 해가 되는 경우는 아니지만 정해져 있지 않습니다 | `ArtifactStack.vue:140`(scope · activeId가 바뀌면 닫음) · design 결정 4 | ⚠️ | 확인 못 함. 위임 판단으로 한 줄 적거나 그대로 둡니다 |
| A3 | 서버 · 권한 · 저장 · 설정 값이 바뀌지 않습니다. 접근성(키보드 · 화면 읽기는 위임 판단), 밤 테마, 휴대폰, 창 단추 영역, 자판(창이 줄어드는 곳 · 보이는 영역만 줄어드는 곳)을 모두 다룹니다. 새 화면 문구가 없어 다국어 영향도 없습니다 | design 「여러 사용자 · 여러 대일 때」 · Risks · 델타 항목 16 | ✅ | — |
| A4 | MODIFIED 두 개 모두 원래 본문 · 항목 · 시나리오를 빠짐없이 옮겼습니다 | `openspec/specs/chat-artifacts/spec.md:103-158` · `openspec/specs/top-tabs/spec.md:41-97`과 대조 | ✅ | — |
| A4 | chat-artifacts 「프로젝트 방의 더미에는 계획도 있다」(844×390은 위쪽 막대 아래에서 시작 · F-SPL-07)는 낮은 화면 예외로 지켜집니다. 예외의 기준이 코드의 `shortWindow`(`max-height: 560px`)와 같습니다 | `chat-artifacts/spec.md:311,327-329` · `src/viewport.js:14-15` · 델타 항목 18 · F-APT-10 | ✅ | — |
| A4 | 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고…」는 「입력창 옆 묶음 상자는 상자 전체가 스크롤」된다고 정합니다. design 결정 3(상자 전체 스크롤 + sticky)과 맞습니다. chat-composer의 「메뉴 · 목록이 더미보다 위」도 상자가 열린 동안에는 바깥 막이 먼저 받으므로 부딪치지 않습니다 | `chat-artifacts/spec.md:607` · `chat-composer/spec.md:11` | ✅ | — |
| A5 | 열린 change edge-step-condition은 프로세스 간선 조건만 다룹니다. 이 change와 같은 스펙 · 화면 · API를 바꾸지 않습니다 | `openspec/changes/edge-step-condition/specs/`(edge-condition-run · edge-step-condition) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 계산은 더미 자리 계산이 있는 모듈의 순수 함수로 둡니다. 창 · 보이는 영역 신호는 `viewport.js`의 기존 처리기(`onViewport`)를 다시 쓰고, 상자 쪽 `fit` 리스너는 없앱니다. 창 단추 영역은 기존 표시 · 변수를 씁니다. 새 모듈 · 의존이 없습니다 | `src/artifactScope.js:134`(pilePlace) · `src/viewport.js:40-50` · `ArtifactStack.vue:50-52,141` · `src/appWindow.js` | ✅ | — |
| B1 | 열 수 CSS 변수를 받는 격자가 그림에는 `FolderView`만 있습니다. 실제로는 최근 순 격자(`ArtifactStack.vue` `.cells`)도 `repeat(4, 1fr)`라서 같은 변수를 받아야 합니다 | `ArtifactStack.vue:276` · `FolderView.vue:169` · design 「다시 쓰는 것」 · classDiagram | ⚠️ | 그림과 「다시 쓰는 것」에 상자 자신의 `.cells`도 적습니다(tasks 2.4의 대상) |
| B1 | design은 `viewport.js`가 「창 `resize`와 `visualViewport` `resize`를 한 처리기로 듣는다」고 씁니다. 실제로는 리스너가 둘이고, 둘이 같은 `onViewport`를 부릅니다 | `src/viewport.js:45,50` | ⚠️ | 문구를 「같은 함수(`onViewport`)를 부르는 두 리스너」로 바로잡습니다 |
| B2 | 층 순서가 맞습니다. 상자는 22로, 「≡ 목록」 21 · 머리줄 20 · 왼쪽 칸 8보다 위입니다. 왼쪽 칸은 `MainView`의 누르기 감시가 먼저 닫습니다. 메신저(45)와 시트 · 메뉴(30 이상)는 상자 위에 남습니다. 끌기 영역에서는 상자 · 막만 `no-drag`로 뺍니다 | `TopBar.vue:158` · `MainView.vue:101,453,458` · `ArtifactStack.vue:228,233` · `src/styles/desktop.css` | ✅ | — |
| B2 | 휴대폰 · 낮은 화면은 계산하지 않고 지금 CSS(56dvh · 420px · 4열 · 층 8)를 그대로 씁니다. 그래서 기존 F-SPL-07 · F-AS · F-PLR 계약이 깨지지 않습니다 | design 결정 6 · `ArtifactStack.vue:274,293` | ✅ | — |
| B3 | 사람 말의 뜻을 코드로 읽는 부분이 없습니다. 배치 계산만 합니다. ADR 머리말 · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 절이 모두 있습니다 | design 전체 · `openspec/config.yaml` rules | ✅ | — |
| B3 | 그림에 아직 코드에 없는 이름이 있습니다(`boxFit` · `BOX_*` · `viewH` · `seen` · `--box-*`). 초안이라고 적혀 있습니다 | design 「그림」 머리 주석 · tasks 4.1 | ⚠️ | 구현 뒤 실제 이름으로 꼭 맞춥니다 |
| B4 | 요구와 설계가 서로 맞물립니다: 높이 · 창 단추 → 결정 1, 열 → 2, sticky · 원칙 화면 → 3, 머리줄 막 · 키보드 → 4, 다시 계산 → 5, 휴대폰 · 낮은 화면 → 6. tasks 2.1~2.8 · 3.1~3.2와도 이어집니다 | design 결정 1~6 · tasks.md | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 01:38 · 단계 all · 모델 opus · 89초 · docs=2a3125bfa855af3d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
