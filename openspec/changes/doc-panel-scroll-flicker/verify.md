# 검증 — doc-panel-scroll-flicker (2026-12-19 00:55 · 단계 A+B)

## 요약
proposal · 델타 두 개(`office-live-edit` 추가 1, `daily-background` 추가 1 · 수정 1) · design · tasks 와 바뀐 코드를 읽었습니다. 바뀐 코드는 `src/sky/*` · `src/stores/sky.js` · `*EditorFrame.vue` · `OfficeSheet` · `FilePreview` · `CraftLiveOverlay` 입니다. 모순 · 충돌 · 원칙 위반은 찾지 못했습니다.

가장 중요한 지적은 하나입니다. 사용자가 본 깜빡임은 macOS 가 화면에 내놓는 단계의 프레임 빠짐인데, 시험은 이것을 가려내지 못합니다. 시험 F-DS-01 의 「화면 프레임」 조건은 바꾸기 전에도 0이었습니다. 실제로 사라졌는지는 tasks 3.6(PO 가 120 Hz 맥에서 확인)에 맡겨져 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 과 델타가 같은 말을 함 | proposal 「What Changes」 덧붙임 ↔ 두 델타의 「Capabilities」 목록이 일치 | ✅ | — |
| A1 | 첫 문장과 「문서가 열려 있으면 멈춤」이 조금 어긋남 | daily-background 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」: 첫 문장은 「그 움직임이 보일 때만 그린다」, 셋째 줄은 대화 쪽에 하늘이 보이는데도 멈춘다 | ⚠️ | 첫 문장을 「보이지 않거나, 문서가 열려 있는 동안에는 새 프레임을 그리지 않는다」로 맞추기 |
| A1 | 증상을 실제로 가려내는 조건이 없음 | office-live-edit F-DS-01 마지막 AND(화면 프레임에서 배경이 보인 프레임 없음) — design 「원인」에 바꾸기 전에도 0이었다고 적혀 있음. 실제 확인은 design Risks · tasks 3.6 으로 위임됨 | ⚠️ | 시나리오에 「OS 화면 단계는 운영 반영 뒤 PO 가 확인」이라고 밝히기. 지금 실제로 가려내는 것은 `backdrop-filter` 0 과 하늘이 그린 프레임 0 |
| A1 | 쪽 수가 다름(15쪽 남짓 ↔ 17쪽) | proposal 「요청」 ↔ F-DS-01(지어낸 시험 문서) | ✅ | design 「결과」에 지어낸 문서라고 적혀 있어 모순 아님 |
| A2 | 요구마다 관찰할 수 있는 결과와 시나리오가 있음 | F-DS-01~06 · 10, U-SF-02~04 — 실패(사진을 못 받음), 사진이 나타나는 도중 취소, 다른 사진으로 바꿈, 닫음, 창 크기 바뀜 | ✅ | — |
| A2 | 문서를 여러 개 동시에 열거나 같은 문서를 두 번 닫음 | `src/stores/sky.js` `hold()` 는 세는 수 + 한 번만 풀림 — 스펙에는 시나리오 없음 | ⚠️ | 「편집기 둘이 열렸다가 하나만 닫히면 계속 멈춤」 시나리오(또는 단위 시험) 추가 |
| A3 | 휴대폰 · 움직임 줄이기 · 테마 | F-DS-04(390) · 「움직임 줄이기 설정이면 바로」 · 밝은/밤 테마 · 웹/데스크톱 | ✅ | — |
| A3 | 문서가 열린 동안 밤 · 낮과 날씨가 그림에 반영되지 않음 | design Risks 4번째 줄(스펙에는 없음) | ⚠️ | 스펙 요구 본문에 한 줄로 적기(자동 테마에서 글자색은 바뀌는데 하늘은 멈춰 있을 수 있음) |
| A4 | MODIFIED 「하늘로 돌아가기」가 원래 요구를 빠짐없이 옮김 | `openspec/specs/daily-background/spec.md:83` 원문 + 시나리오 「하늘 칸」 그대로, 문장과 F-DS-06 만 더함 | ✅ | — |
| A4 | 기존 요구와 맞음 | daily-background 「사진을 불러오지 못하면 하늘을 보여 준다」 ↔ U-SF-02 일치. 「사진 위에서도 글을 읽을 수 있다」 · 「단색 위의 글…」(유리 패널 7:1)의 패널은 날짜 · 날씨 패널이라 이번에 바꾸지 않음 | ✅ | — |
| A4 | 자동 테마 · `data-sky` | daily-background 「직접 고른 테마가 … 하늘도 해당 테마에 맞춘다」 — `SkyCanvas.vue:29` `data-sky` 는 palette 에서 계산하므로 멈춘 동안에도 바뀜. 보이는 그림과 잠깐 어긋날 수 있음 | ⚠️ | 위 A3 의 한 줄로 함께 처리 |
| A4 | 폴더 파일 미리 보기가 office-live-edit 에 들어감 | 기존 스펙 가운데 「파일 미리 보기」를 정한 것이 없음(Grep 0건) | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 하늘 상태를 기존 저장소에 넣음 | `src/stores/sky.js`(`covered` · `holds` · `setCovered` · `hold`)는 기존 `useSky` 를 넓힌 것이고 두 번째 저장소가 아님 | ✅ | — |
| B1 | 새 순수 모듈 `skyFrames.js` | `src/sky/skyFrames.js` — 같은 일을 하는 기존 모듈이 없음(`SkyCanvas.vue` 에 멈춤 · 숨김 논리가 따로 없었음) | ✅ | — |
| B1 | 「문서가 열려 있음」을 편집기에서 셈 | `OfficeEditorFrame.vue:825-835` · `CraftEditorFrame.vue:247-254` 의 onMounted/onBeforeUnmount 를 그대로 씀 — 화면마다 따로 세지 않음 | ✅ | — |
| B2 | 기존 계약이 깨지는지 | 창의 색(`setTop`)은 사진 · 단색일 때 원래 그 색을 씀(design 결정 2). 위 막대 · 입력창 유리는 그대로 | ✅ | — |
| B2 | 덮개 상태를 두는 곳이 하나 | `PhotoBackdrop` 만 `setCovered`, `SkyCanvas` 는 읽기만 함(classDiagram) | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram(실패 · 다른 길 alt) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · 결정마다 「고르지 않은 안」이 있음 | ✅ | — |
| B3 | ADR 머리말 | 「결정 기록」은 D-MMDD-NN 없이 「위임 판단」으로 까닭이 적힘. 작업 보드가 `M-…` 꼴이 아님(`lite/doc-panel-scroll-flicker`) | ⚠️ | 작업 보드 표기를 config rules 꼴에 맞추기 |
| B3 | 뜻을 코드로 읽는지 · 테넌트 · 권한 · 비밀값 | 바뀐 코드는 그리기와 CSS 뿐이고 정규식 · 낱말 판정이 없음. 서버 · DB · API · 환경 변수는 그대로. 스펙의 사람 · 회사 이름은 기존 시험 고정값(`e2e/fixtures` · `src/sameNames.js`)이고, 실제 문서 이름은 proposal 에서 뺌 | ✅ | — |
| B4 | 설계와 요구가 맞음 | 유리 빼기 → `OfficeSheet.vue:552` · `FilePreview.vue:220` · `CraftLiveOverlay.vue:91-95`. 예외인 입력 띠 `.band`(`:100`)는 스펙의 예외와 일치. 세 상태(drawing/still/covered) ↔ 델타의 다섯 줄 일치 | ✅ | — |
| B4 | 하늘을 멈추는 범위가 스펙보다 넓음 | 스펙은 「채팅 옆 문서 패널, 폴더의 파일 미리 보기」, 설계는 편집기 프레임이 붙어 있는 모든 곳(편집기가 화면 뒤에 숨어 남아 있어도 멈춤) — design Risks 마지막 줄에 까닭이 있음 | ⚠️ | 스펙 문장을 「이음오피스 · ArtCraft 편집기가 열려 있는 동안」으로 맞추기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 00:55 · 단계 all · 모델 opus · 101초 · docs=a243a61d7e87c83d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
