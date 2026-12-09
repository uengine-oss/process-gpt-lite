# 검증 — artifact-popup-taller (2026-12-10 05:13 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(chat-artifacts · top-tabs) · design · tasks와 기존 스펙 원문을 읽었습니다. 열린 change edge-step-condition과 바뀐 코드(`src/artifactScope.js` · `src/viewport.js` · `ArtifactStack.vue`)도 함께 확인했습니다. 두 MODIFIED 델타는 원문을 빠짐없이 옮겼습니다. 「프로젝트 방의 더미에는 계획도 있다」(F-SPL-07)와 부딪칠 수 있던 부분은 낮은 화면을 예외로 두어 풀었습니다. 막는 문제는 없습니다. 남은 것은 시나리오 문구(1024×768에서 「6열」), 순서도 한 칸, 화면 읽기 프로그램 확인 범위 같은 ⚠️ 몇 개입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함 | proposal 「What Changes」의 위 끝 · 4→6열 · 휴대폰과 낮은 화면 제외 · 머리줄 누르기 = 델타 chat-artifacts 「좁으면 입력창을 가리지 않는 더미」 새 항목 | ✅ | — |
| A1 | 열 수가 시나리오끼리 다름 | F-APT-04 · F-APT-04b · F-APT-07 · F-APT-09는 1024×768을 「6열로도 넘치는 40개」로 적었습니다. 그런데 design 「결과」에는 이 화면이 Home 칸 때문에 「5열까지」라고 되어 있습니다(F-APT-01도 5열) | ⚠️ | 「열을 끝까지 늘려도 넘치는 40개(이 화면은 5열)」로 고치기 |
| A2 | 관찰 가능한 결과 · 시나리오 | 새 항목마다 F-APT-01~10 · 04b와 단위 APT-U-01~04가 있음. 넘칠 때 · 적을 때(F-APT-03) · 내용이 바뀔 때 · 창 크기 · 자판(F-APT-05) · 원칙 화면(F-APT-08) · 창 단추(F-APT-09)를 다룸 | ✅ | — |
| A2 | 닫는 중(0.25초) 다시 누르기 | design 결정 4 「다 사라진 뒤 내린다」에 대한 시나리오가 없음 | ⚠️ | 닫히는 동안 더미나 머리줄을 다시 누를 때 시험 한 줄 더하기(선택) |
| A3 | 키보드 · 화면 읽기 프로그램 | chat-artifacts 새 항목 「…키보드나 화면 읽기 프로그램으로…Enter · Space」 · design 결정 4 「위임 판단」. 시험은 키보드(F-APT-04b)만 있음. 화면 읽기 프로그램(TalkBack · VoiceOver)이 누르기를 좌표로 보내는지는 확인 못 함 | ⚠️ | 화면 읽기 프로그램으로 직접 확인하거나 record.md에 「확인 못 함」으로 적기 |
| A3 | 키보드로 머리줄의 「단추」 고르기 | 스펙은 「머리줄의 탭」만 말합니다. 구현 `ArtifactStack.vue:160` `barKey`는 `header.top, .main > .lbtn`에 온 click을 모두 받습니다(메시지 · 검색 · ≡ 목록 포함) | ⚠️ | 스펙 문구를 「탭 · 단추」로 맞추기 |
| A3 | 여러 사용자 · 권한 · 설정 · 저장 | 화면 배치만 바뀜(design 「여러 사용자 · 여러 대일 때」 — 배포 변화 없음). 새 환경 변수 없음 | ✅ | — |
| A3 | 공개 저장소 | proposal 첨부(Google Drive 녹화)와 tasks 5.1(YouTube 일부 공개)이 링크로 실려 있음. 녹화에 실제 고객 데이터가 나오는지는 확인 못 함 | ⚠️ | 녹화 · 영상에 실제 이름이나 데이터가 없는지 확인 |
| A4 | MODIFIED가 원문을 다 옮겼는가 | `openspec/specs/chat-artifacts/spec.md:103-158`, `openspec/specs/top-tabs/spec.md:41-97` 원문 문단 · 시나리오가 모두 델타에 있음 | ✅ | — |
| A4 | top-tabs 「탭의 보이는 영역은 어디를 눌러도 해당 탭이 열려야 한다」 | 예외 문단을 같은 요구 안에 더했고, chat-artifacts에서 그 요구를 가리킴 | ✅ | — |
| A4 | chat-artifacts 「프로젝트 방의 더미에는 계획도 있다」(F-SPL-07 · 844×390) | 새 항목이 낮은 화면(창 높이 560 이하)을 예외로 두었고 F-APT-10이 그것을 시험함 | ✅ | — |
| A4 | chat-artifacts 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고…」 | 원문은 「입력창 옆 묶음 상자는 상자 전체가 스크롤」(spec.md:607). design 결정 3(상자 전체 스크롤 + 머리 줄 sticky)과 맞음 | ✅ | — |
| A4 | 시나리오가 겹침 | F-APT-04(chat-artifacts)와 F-APT-04b(top-tabs)가 거의 같은 동작을 두 스펙에 적음 | ⚠️ | 그대로 두어도 됨(각 스펙이 자기 쪽 결과를 시험). 하나로 줄여도 됨 |
| A5 | 열린 다른 change | edge-step-condition은 chat-artifacts · top-tabs · ArtifactStack · TopBar를 건드리지 않음(Grep 결과 없음) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 화면 · 자판 신호를 다시 씀 | `src/viewport.js:44-64`: 이미 있던 `onViewport`에서 `viewH` · `seen`을 내보냄. 상자 쪽 `resize` 리스너는 없음(ArtifactStack Grep 결과 없음) | ✅ | — |
| B1 | 창 단추 · 더미 자리 · 격자를 다시 씀 | `src/appWindow.js:120 windowButtons`, `src/artifactScope.js:134 pilePlace`. 계산은 같은 모듈의 `boxFit`(`artifactScope.js:183`)에 둠. FolderView는 `--box-cols`만 받음 | ✅ | — |
| B2 | 층 · 바깥 누르기 | 펼친 동안 층 22(`ArtifactStack.vue:364`)로 머리줄(20)과 ≡ 목록(21) 위에 올림. 메신저(45)와 시트(30 이상)는 그 위에 그대로 있음. 왼쪽 칸은 MainView의 「다른 곳을 누르면 닫힘」으로 먼저 닫힘(F-APT-06). 상태를 두 곳에서 다루지 않음 | ✅ | — |
| B2 | 다시 계산할 때 되먹임 | design 결정 5: 상자 자신의 크기는 관찰하지 않음. MutationObserver는 자식 변화만 받음(`ArtifactStack.vue:147`) | ✅ | — |
| B3 | 뜻을 규칙으로 읽지 않음 | 바뀐 코드는 크기 · DOM 구조(`closest('header.top, …')`)만 씀. 사람 말을 정규식이나 낱말로 읽는 코드 없음 | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 절이 있음. 위임 판단(열 6 · 키보드 · 낮은 화면)에 까닭이 적혀 있음 | ✅ | — |
| B4 | 순서도와 결정 4가 다름 | 순서도의 키보드 분기는 「보기가 바뀌어 닫힘」만 그림. 결정 4 둘째 문단은 「잡는 단계 click 감시(`barKey`)로 먼저 닫음, 같은 탭이라도 닫힘」 | ⚠️ | 순서도 키보드 분기를 「barKey → 닫기 → 탭의 일」로 고치기 |
| B4 | 요구가 설계에 다 담겼는가 | 위 끝 · 창 단추 · 열 · sticky · 원칙 화면 · 다시 계산 · 머리줄 누르기 · 휴대폰과 낮은 화면 제외가 각각 결정 1~6에 대응함 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 05:13 · 단계 all · 모델 opus · 75초 · docs=ee7ada1b099d9c6a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
