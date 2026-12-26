# 검증 — process-board-case-flow (2026-12-26 11:20 · 단계 A+B)

## 요약
proposal · design · tasks · record와 델타 스펙 5개를 기존 스펙, `openspec/config.yaml`, 주요 서버 코드, `StepScreen.vue`와 대조했다. 읽기만 했고 시험은 돌리지 않았다. git diff와 Process GPT 본판 코드는 보지 못했다.
직전 ❌ 두 건(다시 쓰기를 기다리는 단계의 「초안 쓰기」, 스냅샷 결정 단추의 언어)은 코드 · 설계 · 시험에 반영됐고, 새 ❌는 없다.
가장 중요한 주의는 갈림길 식을 실제 엔진으로 아직 확인하지 않은 것이다(tasks 2.9). 병합 전에 해야 한다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 제안과 델타가 맞고 엔진별 차이가 적혀 있다 | proposal.md What Changes 1~12 · 델타 스펙 5개 | ✅ | — |
| A1-2 | 스냅샷 건에서 단계 규칙이 갈림길 단계를 대신 낼 때의 길이 스펙에 없다. 스펙은 결정 없이 내면 400이라 하지만, 코드는 `behalf`면 결정을 묻지 않는다 | `process-board` 델타 「갈림길의 단계는…」 · `server/lib/engine.js:127` | ⚠️ | 스냅샷 건의 단계 규칙 예외를 한 줄 적는다 |
| A2-1 | 더한 요구 9개에 모두 시나리오가 있고 거부 · 동시 제출 · 읽기 실패 · 권한 · 서버 멈춤을 다룬다 | `process-board` 델타 ADDED | ✅ | — |
| A3-1 | 휴대폰 · 키보드 · 어두운 화면 · 설정 없음을 다룬다 | `process-board` · `step-ui-a2ui` 델타 | ✅ | — |
| A3-2 | 문서 초안과 활동 요약에 회사별 상한이 없고, 문서 초안은 상한 · 줄 시나리오도 없다. 한계는 설계에 적혀 있다 | `openspec/config.yaml` rules · design.md D11 | ⚠️ | 상한에 닿았을 때의 시나리오를 더하거나 다음 change로 적는다 |
| A4-1 | 바뀐 요구에서 까닭 없이 빠진 원문을 찾지 못했다. 제출의 맡은 사람 · 버린 건 확인은 더한 요구로 옮겨졌다 | `process-board` 델타 「할 일의 내용은 그 건을 볼 수 있는 사람이 읽고…」 | ✅ | — |
| A4-2 | 다른 스펙과 충돌을 찾지 못했다. 열린 change도 이것 하나다 | `chat-process-map` · `process-map-formal` · `mining-suggestion` | ✅ | — |
| A4-3 | 기존 Purpose가 「글 칸 하나」로 돌아간다고 적어, 기본 화면을 쓰는 새 요구와 어긋난다 | `openspec/specs/step-ui-a2ui/spec.md:6` | ⚠️ | 아카이브할 때 Purpose를 고친다 |
| A5-1 | 권한 · 비공개 원칙을 지킨다. 서버가 볼 사람과 낼 사람을 확인하고, 읽은 문서에서 실제 고객 정보나 비밀값을 찾지 못했다 | `process-board` 델타 · `server/lib/engine.js` `assertMaySubmit` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 저장소 안의 구현을 다시 쓴다(시작 API, 문서 편집 틀, `stepdoc.js`, `submitTodo`). 업무 화면과 채팅 카드는 화면 부품 하나를 함께 쓴다 | design.md · `src/components/board/StepScreen.vue` | ✅ | — |
| B1-2 | Process GPT 본판과 겹치는지는 확인 못 함. 설계에도 찾아본 결과가 없다 | design.md | ⚠️ | 본판에서 찾은 결과를 한 줄 적는다 |
| B2-1 | 제출은 `submitTodo` 하나를 지나고, 누가 할 수 있는지는 권한 표 하나가 정한다 | `server/lib/engine.js:88` · `server/lib/boards/permits.js` | ✅ | — |
| B2-2 | 거부 기록이 실패하면 경고만 남는다. 한계로 적혀 있다 | `server/lib/engine.js:148` · design.md D9 | ⚠️ | 실패한 기록을 다시 남기는 길을 다음 일로 적는다 |
| B2-3 | 문서 저장은 초안을 쓰는 중인지 보지 않아, 그 사이의 저장이 새 초안에 덮일 수 있다. 화면이 막는지는 확인 못 함 | `server/lib/boards/work.js` `keepDocument` | ⚠️ | 쓰는 중이면 저장도 409로 막는다 |
| B3-1 | 설계 형식(ADR 머리말, 그림, 배포 변화, 여러 대에서의 동작)을 갖췄고 상태는 DB, 소유는 임대로 둔다 | design.md · `openspec/schemas/spec-driven-lite/schema.yaml` | ✅ | — |
| B3-2 | 워드 초안을 앱 서버 요청 안에서 쓴다(모델 최대 120초). 무거운 일은 작업 파드라는 원칙과 거리가 있으나 까닭과 늘리는 길이 적혀 있다 | design.md D11 | ⚠️ | 작업 파드로 옮길 기준을 정해 둔다 |
| B3-3 | 제출 잠금이 DB 연결을 최대 60초 잡고, 지도의 다음 단계 잠금은 서버 한 대 안에서만 듣는다. 둘 다 설계에 적혀 있다 | `handOnce` · `server/lib/ontology/mapengine.js:247` | ⚠️ | 여러 대로 늘리기 전에 지도 잠금을 DB로 옮긴다 |
| B3-4 | 글이나 오류 문구를 정규식으로 읽는 곳이 있다. diff를 못 봐 이 change가 넣은 것인지 확인 못 함 | `mapengine.js:122` · `ontology/run.js:244` · `stepUi/generate.js:114` | ⚠️ | 이 change가 넣은 것이면 구조 값 · 오류 코드로 바꾼다 |
| B4-1 | 직전 ❌ 반영: 초안을 쓰는 중이거나 다시 쓰기를 기다리는 단계에서는 「초안 쓰기」를 막는다. CF-D-04가 이를 본다 | `server/lib/boards/work.js:413` · `:419-421` · design.md D11 | ✅ | — |
| B4-2 | 직전 ❌ 반영: 스냅샷 결정 단추는 보는 사람의 언어로 나오고 엔진에는 정의의 값이 간다. CF-I-18이 이를 본다 | `server/lib/ontology/decision.js:16-20` · `server/lib/stepUi/ways.js:107` | ✅ | — |
| B4-3 | 엔진이 식을 모델보다 먼저 읽는다는 전제를 대역으로만 시험했다. 실제 엔진 확인이 남아 있다 | tasks.md 2.9 · design.md Risks | ⚠️ | 병합 전에 실제 엔진으로 확인하고 record.md에 남긴다 |
| B4-4 | 시험 기록이 CF-I-16까지다. CF-I-17 · 18의 결과가 없다 | record.md 「시험」 | ⚠️ | 두 시험의 결과를 적는다 |
| B4-5 | 「위임 판단」과 「PO가 고를 것」 1~6에 추천안과 까닭이 적혀 있다 | design.md | ⚠️ | 검수 때 PO에게 함께 보인다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-26 11:20 · 단계 all · 모델 opus · 172초 · docs=5a9f6dd3a8ef5796 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
