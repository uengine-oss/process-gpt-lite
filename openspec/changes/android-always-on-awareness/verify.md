# 검증 — android-always-on-awareness (2026-12-17 00:11 · 단계 A+B)

## 요약
proposal · android-app 스펙 델타 · design · tasks를 읽었습니다. 관련 스펙(android-app · mobile-push)과 바뀐 코드도 직접 봤습니다. 서버 · 웹 쪽은 `server/lib/awareness.js` · `routes/awareness.js` · `lib/notify.js` · `src/androidAwareness.js` · 카드 화면이고, 앱 쪽은 `ClueBook.kt` · `MainActivity.kt` · 스킬 `awareness-clue`입니다. 지난 검증에서 ❌ 였던 「단서가 서버 · 계정에 묶이지 않음」은 고쳐져 있습니다. 스펙 시나리오와 `ClueBook`이 있고, `pendingClues`가 앱의 서버와 로그인한 사람으로 거릅니다. 남은 것은 ⚠️ 뿐입니다. 가장 눈에 띄는 것은 두 가지입니다. 스킬 `SKILL.md`의 설명이 스펙과 다릅니다(기준값 0.6 대 0.7, 모델이 쓴 confidence 대 확률). 또 mobile-push 스펙에는 델타가 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙의 VAD 크기 · 「저전력 때 모델 축소」가 다름 | proposal 「What Changes」(1.8MB · 모델 축소) ↔ 스펙 「모델은 처음 켤 때…」(0.9 MB) · 「배터리 · 발열에 따라…」(미루기 · 쉬기). 까닭은 design 결정 2 · 5에 있음 | ✅ | — |
| A1-2 | 요구끼리 부딪치는지 | 배터리 20/10%, 열 보통/심각, LIVE/DEFER/PAUSE, 큐 상한, 끄기 때 내려받기 중지가 서로 맞음 | ✅ | — |
| A1-3 | 스킬 설명이 스펙과 다름 | `skills/awareness-clue/SKILL.md` 「`clue: true` 이고 `confidence` 가 `minConfidence`(기본 0.6)」 · `notifyUrgency` 에 `off` 가 있음 ↔ 스펙 「상황 판단은…」(무게는 모델이 쓴 숫자가 아니라 확률, 기본 0.7). `rules.json` 은 0.7 | ⚠️ | 회사 관리자가 읽는 SKILL.md를 스펙 · rules.json에 맞추고, `off`를 스펙에 넣을지 SKILL.md에서 뺄지 정하기 |
| A2-1 | 주 흐름 · 실패 · 같은 일 두 번 · 상한 · 권한 없음 · 빈 상태 | 스펙 「단서만 Lite 에…」(같은 단서 · 시간 상한 · 다른 서버 · 계정 · 401/400 · 로그인 안 함), 「모델은…」(SHA 불일치 · 저장 공간 · 끄면 멈춤), 「상황 판단은…」(꼴이 틀린 회사 판) | ✅ | — |
| A2-2 | 끈 뒤에 모아 둔 말소리 | 스펙 「상시 상황인식은 사람이 켜고 끄며…」는 끄면 듣기를 멈춘다고만 말함. 큐(받아쓰기를 기다리는 음성)를 끌 때 지우는지 남기는지가 없음(「들은 말 지우기」만 지운다고 적힘) | ⚠️ | 끌 때 큐를 지우는지 남기는지 한 줄 적기(사생활) |
| A3-1 | 사생활 · 소유 · 보이기 | 스펙 「단서만…」 MUST NOT 두 개, 동의 창 · 늘 보이는 알림 · 마이크 표시 · 24시간 · 지우기. 코드 `MainActivity.kt:210-217`, `ClueBook.kt` | ✅ | — |
| A3-2 | 법무 · 실기기 배터리 | design Risks 「법적 위험」 위임 판단, tasks 4.3 · 4.4가 열려 있음 | ⚠️ | 배포(스토어 등록) 전에 닫기 |
| A3-3 | 새 환경 변수 · 다국어 | 설정은 스킬 rules.json에 있고 새 env는 없음. 문구는 한국어 · 영어(tasks 2.11, `L()`) | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는지 | `openspec/specs/android-app/spec.md` 「안드로이드 앱은 Lite 웹을 감싼다」의 본문 · 시나리오 「처음 켜면 서버 고르기」를 모두 옮기고 덧붙이기만 함 | ✅ | — |
| A4-2 | mobile-push 행의 단추가 델타 없이 더해짐 | 델타 본문 「스펙 `mobile-push` 의 그 행에 단추 하나가 더해진다」 ↔ `openspec/specs/mobile-push/spec.md` 「…이 기기의 알림 상태를 보여 주어야 한다」(설정 › 계정 › 연결). 이 change에 mobile-push 델타가 없음 | ⚠️ | mobile-push 델타(MODIFIED)를 두거나, 그 요구에 참조 한 줄 더하기 |
| A4-3 | 약속 추출이 agenda-reminders와 겹침 | design Non-Goals 「단서를 약속 알림의 약속으로 바로 만들기」에 위임 판단으로 까닭이 있음 | ⚠️ | 위임 판단으로 둠 |
| A5-1 | 열린 다른 change | `openspec/changes/`(archive 제외)에는 이것뿐. design 머리말의 `android-context-app-links`는 「이 저장소에는 아직 없음」으로 바르게 적힘 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 카드 · 푸시 · 스킬 · 다리 · 다시 켜짐을 다시 씀 | 카드는 `server/lib/notify.js:241` notifyUser에 `once`만 더함(두 번째 insert 경로 없음). 스킬은 `lib/skillPack.js` 회사 판 병합, 다리는 `window.AndroidBridge`, 다시 켜짐은 `AlarmReceiver` | ✅ | — |
| B1-2 | 확률로 판정하는 방식을 휴대폰에 따로 구현함 | design 결정 3 「서버의 판정 `lib/judge.js` 와 같은 생각」. 휴대폰 안에서 돌아야 해서 따로 둔 까닭이 있음 | ✅ | — |
| B2-1 | 같은 단서가 동시에 와서 카드가 둘 생길 틈 · 시간당 상한이 대략적임 | design 「여러 사용자 · 여러 대일 때」 위임 판단(본판 테이블이라 색인 없음). `server/lib/awareness.js:103-115` 주석과 맞음 | ⚠️ | 위임 판단으로 둠 |
| B2-2 | 단서 소유를 두 곳에서 다루는지 | 휴대폰(`ClueBook`: 서버 · 주인)과 서버(`addClues`: `req.user` · `config.tenantId`)의 책임이 나뉨. design 결정 6 | ✅ | — |
| B3-1 | 사람 말의 뜻을 정규식 · 낱말로 읽는지 | Kotlin `awareness/*` 정규식은 모델 id · sha · 공백 · cpuinfo뿐. `server/lib/awareness.js`는 id · url · 시각 형식과 닫힌 집합(KINDS · URGENCY)만. 단서인지는 `prompts/judge.md`를 읽은 모델의 확률이 정함 | ✅ | — |
| B3-2 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram 둘 · 배포 flowchart · 여러 사용자 절 · Risks · 결과가 모두 있음 | ✅ | — |
| B3-3 | 권한을 서버가 확인하는지 | `server/routes/awareness.js` 두 라우트에 `auth`가 붙음. `addClues`는 `me.id`가 없으면 401, 목록이 아니면 400이고, 자기 user_id · tenant로만 넣음 | ✅ | — |
| B3-4 | 스킬을 고칠 권한 = 모델 공급 권한 | design Risks에 적힘(허용할 호스트 목록은 두지 않은 까닭 있음) | ⚠️ | 위임 판단으로 둠 |
| B3-5 | 공개 저장소의 비밀값 · 실명 | 스펙 · rules.json · SKILL.md에 비밀값 · 실제 고객이 없음(예시 「김 과장」만) | ✅ | — |
| B4-1 | 요구와 설계가 맞는지 | 스펙 요구 8개가 design 결정 1–7과 그림에 대응함. 저장 공간 · 꼴이 틀린 판 · 끄면 내려받기 중지도 tasks 2.7 · 2.1에 있음 | ✅ | — |
| B4-2 | 검증하지 못한 길 | design 「결과 › 하지 못한 것」: 실제 다리로 Home 카드까지, 다른 앱이 마이크를 쓸 때, 시스템이 끝낸 서비스 다시 시작 | ⚠️ | 실기기 시험(tasks 4.3)에 함께 넣기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-17 00:11 · 단계 all · 모델 opus · 94초 · docs=b16a0cd967f22d40 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
