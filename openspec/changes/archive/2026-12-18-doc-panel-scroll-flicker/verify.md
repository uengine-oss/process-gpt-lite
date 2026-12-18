# 검증 — doc-panel-scroll-flicker (2026-12-19 01:04 · 단계 A+B)

## 요약
proposal, 델타 두 개(`office-live-edit` 추가 1 · `daily-background` 추가 1 · 수정 1), design, tasks를 읽었습니다. 바뀐 코드(`src/sky/*` · `src/stores/sky.js` · `*EditorFrame.vue` · `OfficeSheet` · `FilePreview` · `CraftLiveOverlay`)와 그 기능을 쓰는 곳도 확인했습니다. 모순 · 충돌 · 원칙 위반은 찾지 못했습니다.

가장 중요한 지적은 하나입니다. 사용자가 본 깜빡임은 macOS가 화면에 내놓는 단계에서 프레임이 빠지는 것인데, 자동 시험은 이것을 가려내지 못합니다. 실제로 사라졌는지는 tasks 3.6(PO가 120 Hz 맥에서 확인)에 맡겨져 있습니다. 또 하늘을 멈추는 범위가 스펙에 적힌 두 화면보다 넓습니다. 회의 화면과 온톨로지 문서 창에서도 멈춥니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함 | proposal 「Capabilities」 ↔ 두 델타의 요구 제목이 일치. 「15쪽 남짓」(실제 문서) ↔ F-DS-01 「17쪽」(지어낸 시험 문서, design 「결과」) | ✅ | — |
| A1 | 첫 문장 · 둘째 줄과 「문서가 열려 있으면 멈춤」이 조금 어긋남 | daily-background 「보이지 않거나 멈춰도 되는 하늘은 새로 그리지 않는다」: 첫 문장은 「움직임이 보일 때만 그린다」, 둘째 줄은 「하늘로 돌아가면 그 순간 … 움직인다」. 셋째 줄은 하늘이 보이는데도 멈춤. U-SF-03도 문서 조건 없이 「움직인다」 | ⚠️ | 첫 문장과 둘째 줄에 「문서가 열려 있지 않으면」을 덧붙이기(MODIFIED 「하늘로 돌아가기」는 이미 그렇게 씀) |
| A1 | 증상을 실제로 가려내는 조건이 없음 | office-live-edit F-DS-01 마지막 AND(화면 프레임에서 배경이 보인 프레임 없음). design 「원인」에 바꾸기 전에도 0이었다고 적혀 있음. 실제 확인은 design Risks · tasks 3.6에 위임 | ⚠️ | 시나리오에 「OS 화면 단계는 운영 반영 뒤 PO가 확인」이라고 밝히기. 지금 가려내는 것은 `backdrop-filter` 0과 하늘이 그린 프레임 0 |
| A2 | 요구마다 관찰할 수 있는 결과와 시나리오가 있음 | F-DS-01~06 · 10, U-SF-02~04 — 사진을 못 받음, 사진이 나타나는 도중에 돌아감, 다른 사진으로 바꿈, 문서를 닫음, 창 크기가 바뀜 | ✅ | — |
| A2 | 편집기가 둘 열렸다 하나만 닫힘 | `src/stores/sky.js` `hold()`는 수를 세고 한 번만 풀림. 실제로 겹침(`OfficeSheet.vue:531` 그림 편집기가 본 편집기와 함께 열림). 스펙에 시나리오 없음 | ⚠️ | 「편집기 둘 중 하나만 닫으면 계속 멈춤」 단위 시험 · 시나리오 추가 |
| A2 | ArtCraft 문서 패널에 시나리오가 없음 | 요구 본문은 「이음오피스 · ArtCraft 문서 패널」. F-DS-01~05는 모두 워드 문서(`e2e/tests/feature/doc-panel-scroll.spec.js`) | ⚠️ | ArtCraft 앱을 열어 `backdrop-filter` 0 · 하늘 멈춤을 확인하는 시나리오 하나 추가 |
| A3 | 휴대폰 · 움직임 줄이기 · 테마 · 웹/데스크톱 | F-DS-04(390) · 「움직임 줄이기 설정이면 바로」 · 밝은/밤 테마 · F-DS-10(데스크톱) | ✅ | — |
| A3 | 문서가 열린 동안 밤 · 낮과 날씨가 하늘 그림에 반영되지 않음 | design Risks 넷째 줄에만 있고 스펙에는 없음 | ⚠️ | daily-background 추가 요구 본문에 한 줄로 적기 |
| A4 | MODIFIED 「하늘로 돌아가기」가 원래 요구를 빠짐없이 옮김 | `openspec/specs/daily-background/spec.md:83-89`의 본문과 시나리오 「하늘 칸」이 그대로이고, 문장 하나와 F-DS-06만 더함 | ✅ | — |
| A4 | 기존 요구와 맞음 | daily-background 「사진을 불러오지 못하면 하늘을 보여 준다」 ↔ U-SF-02가 일치. 「사진 위에서도 글을 읽을 수 있다」 · 「단색 위의 글은 …」의 유리 패널은 날짜 · 날씨 패널이라 이번에 바꾸지 않음. messenger-dock 「메신저를 … 문서 패널에 붙인다」: 패널 안 메신저는 원래 유리가 아님(`Messenger.vue:588` `glass: !lay.inPanel`) | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에 이 change 말고는 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 하늘 상태를 기존 저장소에 넣음 | `src/stores/sky.js`(`covered` · `holds` · `setCovered` · `hold`)는 기존 `useSky`를 넓힌 것이고 두 번째 저장소가 아님 | ✅ | — |
| B1 | 새 순수 모듈 `skyFrames.js` | `src/sky/skyFrames.js` — 같은 일을 하는 기존 모듈이 없음. `SkyCanvas.vue`에는 멈춤 · 숨김 논리가 따로 없었음 | ✅ | — |
| B1 | 「문서가 열려 있음」을 편집기에서 셈 | `OfficeEditorFrame.vue:825-835` · `CraftEditorFrame.vue:247-254`의 mount · unmount에서 hold와 release를 함. 화면마다 따로 세지 않음 | ✅ | — |
| B2 | 덮개 상태를 두는 곳이 하나 | 쓰는 곳은 `PhotoBackdrop`의 `setCovered`뿐이고 `SkyCanvas`는 읽기만 함. `PhotoBackdrop`이 사라질 때 `cover.stop()`으로 덮개를 걷음(`PhotoBackdrop.vue:97`, `App.vue:68` v-if) | ✅ | — |
| B2 | 창의 색 · 위 막대 유리 계약 | 사진 · 단색일 때 창의 색은 원래 그 색을 씀(design 결정 2). 위 막대 · 입력창 유리는 그대로(Non-Goals) | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram(alt로 실패 · 다른 길) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · 결정마다 「고르지 않은 안」 · Risks · 결과가 있음. 그림에 그린 것(`OfficeSheet → CraftLiveOverlay` 등)이 코드에 있음 | ✅ | — |
| B3 | ADR 머리말 | 「결정 기록」은 D-MMDD-NN 없이 「위임 판단」으로 까닭이 적힘. 작업 보드가 `M-…` 꼴이 아님(`lite/doc-panel-scroll-flicker`) | ⚠️ | 작업 보드 표기를 config rules 꼴에 맞추기 |
| B3 | 뜻을 코드로 읽는지 · 테넌트 · 권한 · 비밀값 · 환경 변수 | 바뀐 코드는 그리기와 CSS뿐이고 정규식 · 낱말 판정이 없음. 서버 · DB · API · 환경 변수는 그대로. 스펙의 「가나정밀」 · 「윤가람」은 기존 시험 고정값(`e2e/fixtures/long-tables-doc.py` 등)이고, 실제 문서 이름은 proposal에서 뺌 | ✅ | — |
| B4 | 유리 빼기가 요구와 맞음 | `OfficeSheet.vue:552` · `FilePreview.vue:220` · `CraftLiveOverlay.vue:91-96`. 남긴 입력 띠 `.band`(`:100`)는 스펙의 유일한 예외와 일치. 편집기를 띄우는 다른 창(`OntoDocSheet.vue:45`)은 원래 불투명 | ✅ | — |
| B4 | 하늘을 멈추는 범위가 스펙보다 넓음 | 스펙은 「채팅 옆 문서 패널, 폴더의 파일 미리 보기」. 코드는 편집기 프레임이 열린 모든 곳에서 멈춤 — `MeetingView.vue:191-192` · `OntoDocSheet.vue:33` · `FileView.vue:77-79`. design Risks 마지막 줄에 까닭이 있음 | ⚠️ | 스펙 문장을 「이음오피스 · ArtCraft 편집기가 열려 있는 동안(예: …)」으로 맞추기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-19 01:04 · 단계 all · 모델 opus · 147초 · docs=5e66a3ed5fe07c4c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
