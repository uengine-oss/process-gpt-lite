# 검증 — office-touch-text-select (2026-12-19 09:20 · 단계 A+B)

## 요약
proposal · 스펙 델타(office-mobile 추가 1건) · design · tasks 를 읽었습니다. 관련 기존 스펙(office-mobile · office-live-edit · answer-share)과 바뀐 코드(`src/officeTouchSelect.js` · `OfficeEditorFrame.vue`)도 대조했습니다. 모순 · 원칙 위반은 없습니다. 가장 큰 지적은 「보기 전용 문서」입니다. 요구에 시나리오가 있지만 단위 · 화면 시험이 없습니다. 게다가 본문이 `contenteditable="false"` 이면 모듈의 본문 판정(`NOT_TEXT`)에 걸려 길게 누르기 처리가 빠질 수 있는데, 이것은 확인하지 못했습니다(⚠️).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 델타가 같은 말을 하는가 | proposal 「What Changes」(길게 누르기 = 고르기, 메뉴는 고른 뒤 · 막대 또는 다시 길게 누르기, 키보드는 탭에만) ↔ 델타 「길게 누르기 · 막대 · 편집기 메뉴 · 화면 키보드」 | ✅ | — |
| A1-2 | 델타가 proposal 에 없는 「고른 글 탭 = 메뉴」를 더함 | 델타 「바뀌는 것」 · design 결정 4(Chrome 이 탭을 한 번 걸러 다르게 다룸) | ⚠️ | 까닭이 적혀 있습니다. proposal 「What Changes」에도 한 줄 더하면 서로 맞습니다 |
| A1-3 | 보기 전용에서 고른 글 탭 · 다시 길게 누르기의 결과가 정해지지 않음 | 델타 「편집기 메뉴」(탭 · 다시 길게 누르면 메뉴가 열린다) ↔ 「보기 전용 문서」(편집기가 메뉴를 열지 않는다) | ⚠️ | 보기 전용에서는 그 손짓이 무엇을 하는지(아무것도 안 함 · 막대가 다시 뜸) 한 줄을 적습니다 |
| A2-1 | 손짓마다 결과와 시나리오가 있는가 | 델타 시나리오: 길게 누르기 · 끌기 · 메뉴 · 복사 · 다시 길게 누르기 · 탭으로 켜고 끄기 · 밖을 탭 · 휴대폰 · 데스크톱 · 기기가 먼저 · 스크롤과 확대 · 표 칸 · 막대가 사라질 때 | ✅ | — |
| A2-2 | 복사가 거절됐을 때 | 델타 「복사」: 거절되면 알리지 않는다 | ⚠️ | 사용자는 실패를 알 수 없습니다. 「복사」가 그대로 남는 것 말고 따로 알릴지 위임 판단으로 적습니다 |
| A2-3 | 보기 전용 시나리오에 시험이 없음 | 델타 Scenario 「보기 전용 문서」 ↔ `e2e/tests/feature/office-touch-select.spec.js` · `server/test/officeTouchSelect.test.js` · record.md 에서 「보기 전용/readonly」 검색 0건 | ⚠️ | 시험을 더하거나, 확인하지 않았다고 record 에 적습니다 |
| A3-1 | 다국어 · 접근성 · 손가락 크기 | 델타 「막대」(화면 언어, 손가락 크기, 화면 낭독기) · 코드의 단추 높이 44px · `aria-live` · `WORDS[lang]` | ✅ | — |
| A3-2 | 여러 사용자 · 권한 · 저장 | 브라우저 안의 입력 처리일 뿐, 서버 · 상태 · 설정 값이 없음(design 「여러 사용자 · 여러 대일 때」). 보기 전용 문서의 복사는 전에도 브라우저 선택으로 됐음 | ✅ | — |
| A3-3 | 실제 안드로이드 기기 미시험 | design 「Risks」 · tasks 3.7 | ⚠️ | 위임 판단으로 적혀 있습니다. 운영 반영 뒤 PO 확인(3.7)을 지킵니다 |
| A4-1 | office-mobile 엑셀 요구와 겹침 | office-mobile 「휴대폰에서 엑셀 표는 손가락으로 끌면 스크롤된다」 · 「… 두 손가락으로 확대 · 축소한다」 ↔ 델타 「바뀌지 않는 것」(엑셀 그대로) | ✅ | — |
| A4-2 | 길게 누르기의 「먼저 온 쪽」과 0.45초 | answer-share 「길게 눌러 연 메뉴는 기기의 길게 누르기에 닫히지 않고, 화면보다 길면 안에서 스크롤된다」와 같은 판단 · 같은 값 | ✅ | — |
| A4-3 | 입력창 칩 | office-live-edit 「문서에서 선택한 부분이 채팅 입력창에 칩으로 표시된다」를 인용해 따름 | ✅ | — |
| A4-4 | office-mobile Purpose 가 「휴대폰」만 말함 | `openspec/specs/office-mobile/spec.md` Purpose ↔ 델타는 태블릿까지 | ⚠️ | tasks 3.9 대로 archive 때 Purpose 를 넓힙니다 |
| A4-5 | MODIFIED 델타 옮김 | 델타는 ADDED 만 있음 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*/proposal.md` 는 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 길게 누르기 시간 · 움직임 기준값 재사용 | `src/officeTouchSelect.js:24` 가 `components/holdMenu.js` 의 `HOLD_MS` · `SLOP` 을 가져다 씀 | ✅ | — |
| B1-2 | 붙이는 자리 재사용 | `src/components/OfficeEditorFrame.vue:202` `dressEditor()` 에서, 엑셀 `installSheetTouchPan` 과 같은 자리 | ✅ | — |
| B1-3 | 메뉴 자리 계산 `besideSelection` 이 두 번째 구현인가 | `src/` 의 place · clamp · fit 함수(`leftColumn.js` · `artifactScope.js` 등)는 대상이 다름. 「고른 글 옆」 배치는 처음 생김 | ✅ | — |
| B1-4 | holdMenu · officeTouchPan 과 코드를 합치지 않음 | design 결정 3 「대상이 셋 다 달라 … 합치지 않았다」 | ✅ | 까닭이 적혀 있습니다 |
| B2-1 | 편집기 DOM(`.ctx-menu` · `.doc-page` · 메뉴 키 0,0 규칙)에 기댐 | design 「Risks」 · tasks 3.8(F-OT-01~03 이 잡음) | ⚠️ | 다른 저장소와의 묵시적 계약입니다. 이음오피스 할 일(3.8)로 계약을 드러내도록 남깁니다 |
| B2-2 | 데스크톱 · 펜 · 메뉴 키 경로 | `fingerMenu`(`officeTouchSelect.js:40`): 0.7초 안의 마우스 · 글쇠 → 편집기로, 펜 → 편집기로 | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는가 | `Intl.Segmenter` 는 낱말 경계(구조)일 뿐임. 정규식 · 낱말 목록 · includes 로 뜻을 정하는 곳 없음(Grep) | ✅ | — |
| B3-2 | design 형식 | classDiagram · sequenceDiagram(alt 다른 길) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · 결정마다 「고르지 않은 안」 | ✅ | — |
| B3-3 | ADR 머리말의 결정 기록 번호 | design 머리말 「결정 번호 없음 — 위임 판단」 ↔ config.yaml(D-MMDD-NN) | ⚠️ | 까닭이 적혀 있습니다. 필요하면 번호를 붙입니다 |
| B3-4 | 새 설정 값 · 서버 권한 | 환경 변수 없음. 보기 전용은 편집기 · 서버가 정함 | ✅ | — |
| B4-1 | 요구와 설계가 맞는가 | 델타의 각 줄 ↔ design 결정 2~6 · 상태 그림 | ✅ | — |
| B4-2 | 보기 전용 처리 경로 | `officeTouchSelect.js:86` `inText` 가 `[contenteditable="false"]` 를 본문 밖으로 봄 → 본문 루트가 그 값이면 `onTouchStart` 가 일찍 끝남(450ms 고르기 · 끌기 없음). 막대의 「메뉴」 숨김은 `isContentEditable`(488행) | ⚠️ | 편집기가 보기 전용에서 본문을 `contenteditable="false"` 로 두는지는 확인하지 못했습니다. 화면 시험으로 길게 누르기 · 끌기 · 「복사」만 있는 막대를 확인합니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 09:20 · 단계 all · 모델 opus · 87초 · docs=12158bbf01e74bf3 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
