# 검증 — board-link-arrows (2026-12-28 07:32 · 단계 A+B)

## 요약
proposal · design · record · 스펙 델타 셋을 기존 스펙 원문과 대조하고, 바뀐 화면 코드 · 영어 사전 · F-NAV-06 시험 · 사진 네 장을 읽었다. 시험은 직접 돌리지 않았다.
❌ 는 없다. MODIFIED 델타 다섯 요구는 원문을 빠짐없이 옮겼고 링크 이름의 「→」만 뺐다. 가는 곳과 보이는 조건은 스펙과 맞는다.
가장 중요한 주의는 design.md 가 저장소의 ADR 형식(머리말 · classDiagram · sequenceDiagram)을 따르지 않은 것이다. 그림을 뺀 까닭은 적혀 있다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | 요구끼리, proposal 과 델타 사이에 모순 없음 | proposal 「What Changes」 · 「범위 밖」 · 「Capabilities」와 top-tabs 델타 ADDED 요구의 대상 · 예외, 바뀌는 스펙 셋이 같다 | ✅ | — |
| A2 | 관찰 가능한 결과와 시나리오가 있음 | top-tabs 델타 F-NAV-06 두 개: 폭 셋 · 밝게/어둡게 · 영어 · 지도 없는 회사 · 「클래식 개선 분석」 예외 | ✅ | — |
| A2 | 관리자가 아닌 사람의 경우 | company-process-examples 「관리자는 패키지를 보고 설치해 바로 쓴다」가 「패키지 가져오기」를 감추고 403 `not_admin` 으로 막는다고 이미 정했다 | ✅ | — |
| A3 | 접근성 · 휴대폰 · 어두운 화면 · 영어가 요구에 있음 | ADDED 요구 「화면 읽기 도구는 이름만 읽는다」, F-NAV-06 의 폭 390 · 영어 이름 | ✅ | — |
| A3 | 실제 화면 읽기 도구로는 듣지 않음 | record 「시험」에 `aria-hidden` 만 확인했다고 적혀 있다 | ⚠️ | 그대로 두어도 된다 |
| A3 | 영어 화면은 폭 1280 에서만 확인함. 영어 이름 가운데 「Process boards」는 시험에만 있고 시나리오에 없음 | `e2e/tests/feature/top-tabs.spec.js:232-239`, F-NAV-06 의 영어 이름 네 개 | ⚠️ | 시나리오에 「Process boards」를 더하고, 영어 390 도 한 번 확인한다 |
| A4 | MODIFIED 델타가 원래 요구를 모두 옮김 | top-tabs 2개 · process-board 2개 · left-list-width 1개를 원문의 본문 · 항목 · 시나리오와 대조했다 | ✅ | — |
| A4 | 옛 링크 이름이 남은 다른 기존 요구가 없음 | `openspec/specs` 에서 바뀐 이름에 「→」가 붙은 곳은 모두 델타에 들어 있다. process-board 의 「옮겨 온 Process GPT 정의 …의 보드 →」는 범위 밖이라 그대로다 | ✅ | — |
| A5 | 열린 다른 change 와 겹치지 않음 | company-process-examples 는 열린 폴더에 없고 `openspec/changes/archive/2026-12-26-company-process-examples` 에 있다. 그 스펙의 「패키지 가져오기」에는 원래 「→」가 없다 | ✅ | — |
| A5 | 같은 화면을 만지는 다른 브랜치가 있음 | record 「구현 전 확인」의 lite/data-ask-anywhere · lite/data-grows-from-questions. 그 내용은 확인 못 함 | ⚠️ | 합칠 때 보드 위쪽 링크의 문구와 화살표를 맞춘다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 링크 부품 하나를 두 화면이 함께 씀 | `src/components/OutLink.vue` 를 `src/views/BoardView.vue:192-195` 와 `src/components/RoutineList.vue:46-51` 이 쓴다. 아이콘은 기존 `Icon.vue` 에 더했다 | ✅ | — |
| B1 | 비슷한 45도 화살표 그림이 이미 있음 | `src/components/folders/FIcon.vue:25` 의 `ref`. 따로 더한 까닭(폴더 전용, 「참조」라는 뜻)이 design D2 에 있다 | ⚠️ | 그대로 두어도 된다 |
| B2 | 기존 계약과 충돌 없음 | F-NAV-06 이 `href` 와 같은 창 이동을 확인한다. 이름으로 찾는 `e2e/tests/feature/process-ontology.spec.js:369` 는 지도가 있는 화면의 확인이라 새 이름과 부딪치지 않는다 | ✅ | — |
| B2 | 보드 하나를 연 화면에는 「→」 링크가 남아 모양이 다름 | `src/views/BoardView.vue:237-239`. design D4 와 ADDED 요구에 예외로 적혀 있다 | ⚠️ | 이번에는 그대로 두고, 요청이 오면 `OutLink` 로 맞춘다 |
| B3 | classDiagram · sequenceDiagram 이 없음 | `openspec/config.yaml` rules.design 은 「반드시」라고 한다. 뺀 까닭은 design 「여러 사용자 · 여러 대」에 있고, 스키마는 화면 배치만 바꾼 변경에 design 을 요구하지 않는다 | ⚠️ | 그대로 두어도 된다 |
| B3 | ADR 머리말(상태 · 스펙 · PR)과 Goals / Non-Goals · Risks · 결과 절이 없음 | `openspec/schemas/spec-driven-lite/schema.yaml` design. 「고르지 않은 안」도 D1 에만 있다 | ⚠️ | 아카이브하기 전에 상태 · 스펙 · PR 만이라도 머리말로 더한다 |
| B3 | 사람 말의 뜻을 낱말 · 정규식으로 읽는 코드 없음 | `OutLink.vue`, `Icon.vue:11`, 두 화면의 링크 줄은 표시만 다룬다 | ✅ | — |
| B3 | 여러 사용자 · 여러 대 절과 「배포 변화 없음」이 있음 | design 「여러 사용자 · 여러 대」 | ✅ | — |
| B4 | 설계와 요구가 일치함 | 밑줄은 이름에만 · 한 줄 · 같은 색 · `aria-hidden` 이 `OutLink.vue:10-17` · `Icon.vue:97` 과 맞는다. D1 의 「여덟 자리」도 실제와 같다. D5 의 영어 이름은 시나리오에 있다 | ✅ | — |
| B5 | 그림 하나에 상세 설명이 있음 | design 「그림 설명」: 무엇을 보나 · 다섯 요소의 상태와 실제 이름 · 흐름과 사전에 없을 때 · 왜 이렇게. 다섯 요소가 모두 코드에 있다 | ✅ | — |

## C. 컨스티튜션
| 원칙 | 판정 | 근거(파일 · 요구) | 어긋난 까닭이 적힌 곳 |
|---|---|---|---|
| P1 | 해당 없음 | 말의 뜻을 판단하는 코드가 없고 링크 표시만 바뀐다 | — |
| P2 | 해당 없음 | 자료를 바꾸는 API 나 권한 규칙을 건드리지 않는다 | — |
| P3 | 해당 없음 | 새 상태 · 잠금 · 되풀이하는 일이 없다(design 「여러 사용자 · 여러 대」) | — |
| P4 | 해당 없음 | 무거운 일이나 새 프로세스가 없다 | — |
| P5 | 해당 없음 | 여러 자료를 바꾸는 동작이 없다 | — |
| P6 | 지킴 | design 「기존 설계와의 관계」에 앞선 설계 여덟 개가 「바꿈 · 넓힘 · 이어 씀」으로 있고, 새 아이콘의 까닭은 D2 에 있다. 본판을 찾아본 기록은 없으나 Lite 화면의 표시만 바꾸는 일이다 | — |
| P7 | 지킴 | 새 테이블이나 사본이 없다. 화살표 모양은 `Icon.vue`, 링크 규칙은 `OutLink.vue` 한 곳에 있다 | — |
| P8 | 해당 없음 | 승인을 묻는 동작이 없다 | — |
| P9 | 해당 없음 | change 문서와 확인한 화면 코드에 데이터베이스 변경이 없다 | — |
| P10 | 지킴 | 시나리오와 회귀 시험 F-NAV-06, `e2e/README.md` 219절, `openspec/specs/top-tabs/e2e/README.md:15`, `CHANGELOG.md:71` 이 함께 있다. change 문서에 새 환경 변수가 없다 | — |
| P11 | 지킴 | change 문서와 연 사진 네 장에 실제 고객 이름 · 메일 · 비밀값이 보이지 않는다. 나머지 `f-nav-06-*.png` 아홉 장은 열지 않았으니 병합 전에 확인한다 | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-28 07:32 · 단계 all · 모델 opus · 81초 · docs=b7881eb94e92d88a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
