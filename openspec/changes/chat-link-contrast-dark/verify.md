# 검증 — chat-link-contrast-dark (2026-12-20 00:07 · 단계 A+B)

## 요약
proposal, 두 스펙 델타(markdown-rendering ADDED · daily-background MODIFIED 2건), design, tasks를 읽었습니다. 기존 스펙 `daily-background` · `markdown-rendering`과 `src/styles/base.css`, Markdown을 그리는 14개 화면, 단위 시험 `server/test/linkColors.test.js`도 함께 대조했습니다. MODIFIED 델타는 원래 요구를 빠짐없이 옮기고 「링크 글씨는 4.5:1」 예외만 더했습니다. 설계는 이미 있는 대비 계산(`src/sky/solid.js`)과 Markdown 변환기를 다시 써서, 같은 일을 하는 두 번째 구현을 만들지 않았습니다. 고칠 것은 없습니다. 남은 것은 스펙 본문에 섞인 측정 서술 같은 작은 주의 사항뿐입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하는가 | proposal 「What Changes」(테마 변수 · 4.5:1 · 방문 · 마우스 올림 · 포커스 · 다른 Markdown 화면 점검) ↔ markdown-rendering 「링크 글씨는 테마의 링크 색으로 그리고, 어느 배경 위에서도 4.5:1 이상으로 읽힌다」 | ✅ | — |
| A1-2 | 7:1(유리 위 본문)과 4.5:1(링크)이 서로 부딪치는가 | daily-background 「단색 위의 글은 …」 · 「일러스트는 테마의 그림으로 보이고 …」 MODIFIED에 링크 예외가 양쪽 모두 적혀 있고, ADDED 요구에도 같은 예외가 있음. 다른 스펙에서 7:1을 쓰는 곳은 android-app 로그인 화면뿐이라 대상이 다름 | ✅ | — |
| A1-3 | 요구 본문에 들어간 측정 서술 | ADDED 요구의 마지막 항목 「실제 화면에서 잰 링크 대비는 대부분 6.8:1 이상이다」 — 계약이 아니라 결과 수치이고, 「대부분」은 검증할 수 없는 말 | ⚠️ | 이 문장은 design 「결과」로 옮기고, 스펙에는 4.5:1 기준만 남김 |
| A2-1 | 상태별 결과와 시나리오 | 기본 · 방문 · 마우스 올림 · 키보드 포커스 · 고정 색 면(흰 종이 · 어두운 상자) · 낮/밤 · PC/휴대폰 · 배경 다섯 종류가 F-CLC-01~05와 LCD-U06에 모두 있음 | ✅ | — |
| A2-2 | 「자동」 테마 | 「자동」도 결국 낮/밤 테마 표시로 정해지고(`src/stores/sky.js`), 링크 색은 그 표시를 따름. 따로 시나리오는 없음 | ✅ | — |
| A3-1 | 접근성 | WCAG 1.4.3(4.5:1) · 1.4.1(밑줄 유지) · 1.4.11(포커스 테두리 3:1)이 요구에 있음 | ✅ | — |
| A3-2 | 틀(iframe) · Shadow DOM 안의 링크 | ADDED 요구에서 제외하고 까닭(각자의 문서가 그림)을 적음. design Risks에도 「범위 밖」으로 있음 | ⚠️ | 위임 판단으로 적혀 있음 — 조치 없음. 나중에 그 안에서 결함이 보고되면 따로 다룸 |
| A3-3 | 여러 사용자 · 권한 · 설정 | CSS만 바뀌고 서버 · 상태 · 환경 변수 변화가 없어 해당 없음 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | `openspec/specs/daily-background/spec.md` 「단색 위의 글은 …」(4개 시나리오) · 「일러스트는 테마의 그림으로 …」(5개 시나리오)와 줄마다 대조: 링크 예외 한 문장씩 더한 것 말고는 같음 | ✅ | — |
| A4-2 | markdown-rendering 보안 경계와 부딪치는가 | 「다른 사람이 쓸 수 있는 Markdown 은 문서 요소로만 그린다」(남는 속성 허용 목록) — 이 change는 속성을 더하지 않고 CSS로만 칠함. 「보통의 Markdown 은 전과 같이 보인다」는 링크 색을 정하지 않으므로 부딪치지 않음 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md`는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 대비 계산 재사용 | `server/test/linkColors.test.js:14-16`이 `src/sky/solid.js`(contrast · over · shownColor), `illustrations.js`(SCRIM_LEAST), `palette.js`(computePalette)를 가져다 씀. 새 계산기 없음 | ✅ | — |
| B1-2 | Markdown 변환기 재사용 | `src/safeMarkdown.js`는 바꾸지 않았고, 화면 14곳에 따로 칠하지 않고 전역 규칙 하나로 처리(`src/styles/base.css:110-113`). 하나 있던 따로 칠한 색(LocalConversation)은 지움 — `.lnk`는 단추용으로 남음 | ✅ | — |
| B2-1 | 기존 링크 색과 부딪치는가 | `:where()` 특이성 0이라 클래스로 색을 정한 링크가 이김. `src/styles`에 다른 `focus-visible` 전역 규칙은 없음 | ✅ | — |
| B2-2 | 상태를 두 곳에서 다루는가 | 테마 토큰은 `:root` · `[data-theme="light"]`에만 있고, 고정 색 면(`FileView.vue:110,146` · `CraftLiveOverlay.vue:116`)은 `--link`만 자기 가족으로 다시 이음. 색 값을 두 번 정하지 않음 | ✅ | — |
| B3-1 | design 형식 | classDiagram · sequenceDiagram(다른 길은 alt), 판단 흐름 flowchart, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 절, 결정마다 「고르지 않은 안」이 모두 있음 | ✅ | — |
| B3-2 | 결정 기록 번호 | 머리말 「따로 번호(D-MMDD-NN)를 받지 않음 — change 보드 위임 판단」에 까닭이 적혀 있음 | ⚠️ | 위임 판단 — 조치 없음. 아카이브할 때 `openspec/adr/README.md`에 한 줄 더하는 것만 잊지 않으면 됨 |
| B3-3 | 뜻을 정규식 · 낱말로 읽는 코드 · 공개 저장소 정보 | 바뀐 것은 CSS 토큰 · 규칙뿐이고, 사람 말을 읽는 코드는 없음. 스펙 시나리오의 인물(윤가람)은 꾸민 이름이고, 첨부 사진은 프로필을 흐리게 가린 사본 | ✅ | — |
| B4-1 | 설계가 요구와 맞는가 | 요구의 대상 화면 목록(마이닝 대화 = `ContextView.vue:140` 등)이 design 표의 14곳과 맞음. `safeMarkdown`을 import하는 나머지 파일(EvidenceCards · PersonCard · TimelineDrawer)은 `safeHref`만 써서 Markdown을 그리지 않음 | ✅ | — |
| B4-2 | 시험이 요구와 이어지는가 | tasks 3.1 · 3.2가 LCD-U01~06 · F-CLC-01~05를 요구 시나리오에 연결하고, 시험 파일 두 개가 실제로 있음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 00:07 · 단계 all · 모델 opus · 93초 · docs=e4dd4eae9cb7e9bf · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
