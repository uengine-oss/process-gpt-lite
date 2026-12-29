# 검증 — desktop-app-screens (2026-12-28 13:54 · 단계 A+B)

## 요약
change 문서 전부를 `desktop/src/policy.js` · `desktop/src/main.js` · `src/main.js` · 두 워크플로 · 기존 스펙과 대조했다. 읽기만 했고 시험은 돌리지 않았다.
링크를 여는 목록은 라우터의 첫 경로와 일치하고, 새 검사도 요구와 맞아 막을 것은 없다.
가장 중요한 지적: 데스크톱 앱에는 화면 목록이 하나 더 있고(`desktop/src/server.js:7` `APP_ROUTES`), 거기에도 같은 세 화면이 빠져 있다. 그래서 서버 고르기에 `…/lite/boards` 를 붙여 넣으면 앞부분을 찾지 못한다. 이번 change 의 문서와 시험은 이 목록을 다루지 않는다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 논리 모순 없음. proposal 의 변경 셋과 델타의 요구 · 시나리오가 같은 말을 한다 | proposal 「What Changes」, 델타 시나리오 셋 | ✅ | — |
| A2-1 | 관찰 가능한 결과와 시나리오가 있다. 한 건 주소, 서버 주소 · 파일, 다른 사이트, 목록이 어긋난 PR 을 다룬다. 앱이 시작 중일 때는 기존 요구가 정한다 | 델타, `desktop-app` 「로그인은 운영체제 키체인으로 봉인해 둔다」의 「채팅의 웹 앱 링크」 | ✅ | — |
| A2-2 | proposal 에 스키마가 정한 Capabilities · Impact 절이 없고, 내부 상수 이름(`APP_SCREENS`)을 쓴다 | `openspec/schemas/spec-driven-lite/schema.yaml` proposal, `openspec/config.yaml` rules.proposal | ⚠️ | 바뀌는 능력(`desktop-app`)과 영향을 짧게 적고, 상수 이름은 「데스크톱 앱의 화면 목록」으로 바꾼다 |
| A3 | 해당하는데 빠진 비기능 요소를 찾지 못했다. 권한은 그대로이고, 설치한 앱은 새 버전부터 바뀐다고 적었다. 검사는 5분 제한에 읽기 권한만 쓴다 | record.md A1 · A6, design 「Risks」, `.github/workflows/desktop-screens.yml:8` | ✅ | — |
| A4-1 | 새 요구와 충돌하는 기존 요구를 찾지 못했다. MODIFIED 델타가 없어 옮김 누락은 해당 없음 | `desktop-app` 「다른 곳은 창 밖에서 연다」, `process-board` · `company-data` · `top-tabs` 의 관련 줄(Grep) | ✅ | — |
| A4-2 | 요구 앞부분이 기존 약속과 겹친다. 라우터에 있는 화면의 링크는 이미 앱 창에서 열게 되어 있다. 겹침은 record.md 「이미 있음」에 적혀 있다 | `desktop-app` 「로그인은 운영체제 키체인으로 봉인해 둔다」 | ⚠️ | 그대로 두어도 된다. 다음에 이 스펙을 고칠 때 한 요구로 모은다 |
| A4-3 | 기존 요구 「화면 주소를 넣으면 앞부분을 쓴다」가 같은 세 화면에서 지켜지지 않는다. 이전부터 있던 결함이며 이 change 가 만든 것은 아니다 | `desktop-app` 「서버를 한 번 고르고 기억한다」, `desktop/src/server.js:7` · `:45` | ⚠️ | 이번에 함께 고치거나 「범위 밖」에 까닭과 함께 적는다(B1-2) |
| A5 | 열린 다른 change 없음. PR 352 와의 관계는 record.md 에 있다 | `openspec/changes/*/proposal.md` 는 이 change 하나 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 기존 `windowFor` 와 목록 시험을 다시 쓴다. PR 에서 도는 기존 워크플로는 `desktop.yml` 뿐이라 새 검사는 중복이 아니다 | `desktop/src/policy.js:146`, `desktop/test/policy.test.js:136`, `.github/workflows/` | ✅ | — |
| B1-2 | 같은 앱의 두 번째 화면 목록 `APP_ROUTES` 에 `boards` · `data` · `packages` 가 없고, 라우터와 견주는 시험도 없다. Android 앱의 같은 목록도 그렇다. 새 검사는 이 어긋남을 잡지 못한다 | `desktop/src/server.js:7`, `desktop/test/server.test.js`, `android/app/src/main/java/org/uengine/pgptpro/ServerAddress.kt:13` | ⚠️ | 데스크톱은 두 목록을 하나로 모으거나 세 이름과 시험을 더한다. 공유 링크 `s` 도 빠져 있으니 함께 본다. Android 는 후속으로 적는다 |
| B2 | 기존 계약을 깨지 않는다. 앱 창 이동은 기존 `showInWindow` 가 맡고, `/api/` · 파일 · 바깥 주소의 갈래는 그대로다 | `desktop/src/main.js:253` · `:278`, `desktop/src/policy.js:146` | ✅ | — |
| B3-1 | classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 절이 있다. 코드는 주소의 첫 경로라는 구조만 보며, 사람 말의 뜻을 읽지 않는다 | design.md, `desktop/src/policy.js:156` | ✅ | — |
| B3-2 | ADR 머리말에 작업 보드 항목이 없다. 결정 기록은 「따로 없음」으로, PR 은 번호로 적혀 있다 | design.md 머리말, 스키마 design | ⚠️ | 작업 보드 번호를 적거나 없다고 적는다 |
| B4-1 | 요구와 설계가 일치한다. 라우터의 첫 경로가 모두 `APP_SCREENS` 와 `NOT_FROM_LINKS` 에 있고, 새 검사는 `src/main.js` 가 바뀐 PR 에서 돌며 설치본을 만들지 않는다 | `src/main.js:24`, `desktop/src/policy.js:135`, `.github/workflows/desktop-screens.yml:7` | ✅ | — |
| B4-2 | design 은 시험과 CI 결과가 record.md 에 있다고 하지만 아직 없다. tasks 2.1 도 열려 있다 | design.md 「결과」, record.md, tasks.md 2.1 | ⚠️ | CI 가 끝나면 결과를 적고 2.1 을 닫는다 |
| B5 | 두 그림 모두 바로 아래에 설명이 있고, 요소 · 실제 이름 · 흐름 · 까닭이 코드와 맞는다. main 과의 차이는 git 으로 직접 견주지 못했다 | design.md 「구조」 · 「흐름」 | ✅ | — |

## C. 컨스티튜션
| 원칙 | 판정 | 근거(파일 · 요구) | 어긋난 까닭이 적힌 곳 |
|---|---|---|---|
| P1 | 해당 없음 | 사람 말의 뜻을 판단하지 않는다. `windowFor` 는 주소의 구조만 본다 | — |
| P2 | 해당 없음 | 자료를 바꾸는 API 와 권한을 바꾸지 않는다(record.md A6) | — |
| P3 | 지킴 | design 「여러 사용자 · 여러 대일 때」: 상태를 두지 않고 각 PC 가 주소만 보고 정한다 | — |
| P4 | 해당 없음 | 앱 서버의 무거운 일이 없다. 새 검사는 GitHub Actions 에서 시험 파일 하나만 돈다 | — |
| P5 | 해당 없음 | 여러 자료를 바꾸는 동작이 없다 | — |
| P6 | 지킴 | design 「기존 설계와의 관계」에 「이어 씀」, Decisions 2 에 기존 검사를 찾아본 결과가 있다. Process GPT 본판을 찾아본 기록은 없지만 Lite 웹 앱과 데스크톱 앱 사이의 목록이다 | — |
| P7 | 지킴 | 이번에 바꾼 목록은 라우터의 사본이지만 원천과 같은지 보는 시험이 있다(`desktop/test/policy.test.js:136`). 이전부터 있던 `APP_ROUTES` 사본에는 그런 시험이 없다(B1-2) | — |
| P8 | 해당 없음 | 승인을 묻는 동작이 없다 | — |
| P9 | 해당 없음 | 데이터베이스를 바꾸지 않는다 | — |
| P10 | 지킴 | 시나리오, 회귀 시험(`desktop/test/policy.test.js:153`), 시험 목록(`openspec/specs/desktop-app/e2e/README.md:56` · `:57`), 설명서(`desktop/README.md:67`)가 있다. 새 환경 변수는 없다 | — |
| P11 | 지킴 | 읽은 change 문서와 새 시험의 주소는 `acme` · `example.com` 같은 보기다. 고객 · 사람 이름, 메일, 비밀값을 찾지 못했고 change 폴더에 사진이 없다 | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-28 13:54 · 단계 all · 모델 opus · 74초 · docs=f1d1fc0d93574e78 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
