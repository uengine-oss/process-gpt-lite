# 검증 — office-pptx-font-spacing (2026-12-15 06:05 · 단계 A+B)

## 요약
이 change 의 proposal · 스펙 델타(office-slide-fonts) · design · tasks · record 와 office-host 의 `host/slides-fonts.mjs` · `Dockerfile` · `fork-root.mjs` 를 읽었습니다. 같은 슬라이드 화면에 관한 기존 스펙과도 맞춰 봤습니다. 모순이나 원칙 위반은 없습니다. 고치면 좋은 점은 둘입니다. 하나는 「원본 글꼴 지정 유지」를 확인하는 시나리오가 없다는 것입니다. 다른 하나는 Gmarket Sans 의 중간 굵기(Light · Medium)를 어느 글꼴로 바꾸는지 정해져 있지 않다는 것입니다. 운영 이미지 확인과 서브모듈 원격 반영도 아직 남아 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 과 스펙 델타가 같은 말을 하는가 | proposal 「What Changes」(원본 · 내장 글꼴이 먼저, 없으면 OFL 글꼴로 대체, 같은 서체는 보장 안 함) ↔ spec 「PPTX 본문을 배치할 때와 그릴 때 같은 글꼴을 사용한다」 | ✅ | — |
| A1 | 「데스크톱」이 두 가지 뜻으로 쓰임 | proposal 「웹과 데스크톱이 이 화면을 공유한다」(Lite 데스크톱)와 design 결정 1 「포크를 직접 수정하면 데스크톱까지 영향」(이음오피스 데스크톱 앱) | ⚠️ | design 쪽을 「이음오피스 데스크톱 앱」으로 적어 구분 |
| A2 | SHALL 이 요구의 앞 문장에만 있음 | spec 요구 본문 둘째 문장(대체 글꼴의 실제 폭으로 배치하고 같은 글꼴로 그림)에 SHALL 없음 | ⚠️ | 둘째 문장에도 SHALL 을 붙여 계약을 분명히 |
| A2 | 「원본 PPTX 의 글꼴 지정은 유지한다」를 확인하는 시나리오가 없음 | spec 본문에만 있고, 저장 · 내보내기 뒤 파일의 글꼴 이름을 확인하는 시나리오는 없음 | ⚠️ | 「대체 글꼴로 연 뒤 저장해도 파일의 글꼴 이름은 Gmarket Sans 그대로」 시나리오 추가 |
| A2 | Gmarket Sans 의 중간 굵기 | 시나리오 「Gmarket Sans가 설치되지 않은 환경…」은 「굵기에 맞는 글꼴」이라고 하지만, 제공 글꼴은 Pretendard Regular · Bold 둘뿐(`packages/ui/template-fonts`) | ⚠️ | Light · Medium 이 어느 쪽으로 가는지 한 줄로 적기 |
| A2 | 실패 흐름 · 늦게 실리는 글꼴 | 시나리오 「대체 글꼴 파일도 읽을 수 없다」와 「글꼴 등록이 늦게 끝나도 캔버스가 다시 그려져…」 | ✅ | — |
| A3 | 여러 사용자 · 여러 대 | 읽기 전용 이미지 자산만 쓰고 공유 상태가 없음(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| A3 | 라이선스 · 개인정보 | 새 글꼴 배포는 범위 밖(proposal 「범위 밖」). Pretendard · Noto Serif KR 은 이미 있는 OFL 글꼴. 원본 캡처는 로컬에만 둠(record 「검증 의견 반영」) | ✅ | — |
| A3 | 운영 설정 · 문서 | `IEUM_FORK_ROOT` 는 이미 문서에 있는 설정(office-host `README.md:225`)이고 시작할 때 자동으로 정해짐(`office-host.mjs:34`). 새 환경 변수 없음 | ✅ | — |
| A3 | 운영 이미지 확인 전 | tasks 「배포 전 확인」이 체크되지 않음. record 「남은 확인」에 운영 Linux 이미지와 원본 PPTX 를 시험하지 않았다고 적혀 있음 | ⚠️ | 병합 전에 운영 이미지로 혼합 제목을 확인하고 결과를 기록 |
| A4 | 기존 스펙과 충돌 · 중복 | `openspec/specs/*/spec.md` 에서 「글꼴 · font」를 찾음. 슬라이드 글꼴 배치를 정한 요구는 없음. office-live-edit(칸 정렬 · 글꼴 변경 전달)과 office-mobile 은 다른 관심사 | ✅ | — |
| A4 | MODIFIED 델타 | 새 capability 하나만 있고 MODIFIED 는 없음 | ✅ | — |
| A5 | 열린 다른 change 와 겹침 | `openspec/changes/*`(archive 제외)에 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 기존 구현을 다시 썼는가 | 포크의 글꼴 레지스트리, 내장 글꼴 우선순위, 전용 글꼴 IPC · 다시 그리기를 그대로 둠. 빌드 때 대체 목록만 보탬(`host/slides-fonts.mjs`). 같은 방식이 이미 `host/build.mjs:59-68` 에도 있음 | ✅ | — |
| B1 | 글꼴 자산을 새로 만들었는가 | 포크의 `packages/ui/template-fonts` 에 있는 Pretendard · Noto Serif KR 을 씀. 이미지 복사도 이미 있음(`Dockerfile:35`) | ✅ | — |
| B2 | 포크 원문을 문자열로 바꿔 끼우는 방식이 취약함 | `adaptSlidesFonts` 는 표시 문자열이 정확히 한 번 있어야 하고, 아니면 빌드가 실패함. 「고르지 않은 안」에 까닭이 적혀 있음 | ⚠️ | 포크를 올릴 때 `slides-fonts.test.mjs` 를 꼭 돌린다고 tasks 나 design 에 적기 |
| B2 | 기존 계약을 깨는가 | 원본 · 내장 · 별칭 다음에만 대체함(`slides-fonts.mjs:28` 주석, design 결정 2). 공개 API · 저장 형식은 그대로 | ✅ | — |
| B3 | 사람 말의 뜻을 정규식으로 읽는가 | `slides-fonts.mjs:29` 의 정규식은 글꼴 이름(구조 정보)을 맞추는 것이라 원칙 위반이 아님 | ✅ | — |
| B3 | design 형식 | ADR 머리말, Context, Goals / Non-Goals, Decisions(「고르지 않은 안」 포함), classDiagram, sequenceDiagram(실패 · 다른 길 포함), 「배포 변화 없음」, 여러 사용자 · 여러 대, Risks, 결과가 다 있음 | ✅ | — |
| B3 | 그림 이름이 코드에 있는가 | `FontRegistry` 는 실제로 있음(`apps/slides/src/main/fonts.ts:862`). SlideLayout · PrivateFontIPC 는 개념 이름이라고 적혀 있음 | ⚠️ | 가능하면 실제 모듈 이름으로 바꾸기(config 「지금 코드에 있는 것만 그린다」) |
| B3 | 공개 저장소 안전 | 시험 문서는 직접 만든 것이고 실명 · 비밀값 없음. 커밋 해시(e7d376f)만 적힘 | ✅ | — |
| B4 | 설계와 요구가 맞는가 | 시나리오 5개가 모두 결정 1 · 2 와 sequenceDiagram 의 갈래에 대응함. tasks 검증 항목과도 1:1 | ✅ | — |
| B4 | 배포 순서 | 호스트 커밋을 원격에 올리기 전이고 PR 도 없음(design 머리말 · Risks). 되돌릴 포인터는 적혀 있음 | ⚠️ | 서브모듈 원격 반영 뒤 PR 링크와 상태를 갱신 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-15 06:05 · 단계 all · 모델 opus · 67초 · docs=0f3bcec341e501fc · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
