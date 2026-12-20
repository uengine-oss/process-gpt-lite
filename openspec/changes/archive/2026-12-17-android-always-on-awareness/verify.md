# 검증 — android-always-on-awareness (2026-12-17 06:10 · 단계 A+B)

## 요약
proposal · 스펙 델타(android-app) · design · tasks를 기존 스펙(android-app · mobile-push)과 맞춰 봤습니다. 바뀐 코드도 읽었습니다: 서버 `lib/awareness.js` · `routes/awareness.js` · `notify.js`, 웹 `src/androidAwareness.js`, 앱 `awareness/*`, 매니페스트 · 백업 규칙. 지난 검증의 고칠 것(백업 · 기기 이전으로 들은 말 · 음성이 나감)은 고쳐졌습니다. `data_extraction_rules.xml` · `backup_rules.xml` 이 `files/awareness/` 와 `pgpt-awareness.xml` 을 빼고, 시나리오와 tasks 2.13이 더해졌습니다. 새 ❌ 는 없습니다. 남은 것은 ⚠️ 입니다: 끈 뒤에 남는 음성 큐, 다리 함수와 mobile-push 단추가 스펙에 없는 것, 회사 판이 서버별이 아닌 것.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 「저전력 때 모델 축소」 ↔ 델타는 미루기 · 쉬기 · 스레드 줄이기 | design 결정 5에 까닭이 적혀 있음 | ⚠️ | 위임 판단이므로 그대로 둡니다 |
| A1 | 요청 글 5단계 「녹음 파일 잠금 저장」 ↔ 「받아쓴 뒤 바로 지운다」 | design Non-Goals, record.md 사용자 결정 2026-12-17 | ✅ | — |
| A1 | 요구 제목 「모델은 처음 켤 때 한 번 내려받는다」 ↔ 본문은 목록이 바뀌면 다시 받고 옛 모델을 지움 | 델타 같은 요구 | ⚠️ | 제목을 「처음 필요할 때 내려받고, 목록이 바뀌면 바꾼다」로 바꿉니다 |
| A1 | 「최근 들은 말」은 `transcriptHours`(24시간)만 남는다 ↔ 코드는 60줄 상한도 둠 | `AwarenessStore.kt` `MAX_LINES = 60` | ⚠️ | 스펙에 「최대 N줄」을 더하거나 상한을 없앱니다 |
| A2 | 동의 · 권한 거부 · 돌릴 수 없는 CPU · 같은 단서 두 번 · 상한 · 400/401 · SHA 불일치 · 저장 공간 · 통화 · 배터리 · 열 · 업데이트 뒤 | 델타 각 요구의 시나리오 | ✅ | — |
| A2 | 「끄기」 뒤 받아쓰기를 기다리던 음성을 어떻게 할지 정하지 않음. 코드는 「들은 말 지우기」에서만 큐를 비움 | 델타 「…켜진 동안 늘 보인다」, `AwarenessStore.forgetHeard` → `SpeechQueue.clear()` 만 | ⚠️ | 스펙에 한 줄로 정합니다(끄면 지움 / 다시 켤 때까지 두되 `queue.maxMinutes` 와 보관 기한 적용) |
| A2 | 켜진 동안 마이크 권한을 거두는 경우 | 델타 「통화 · 다른 앱의 마이크…」에는 「다시 연다」만 있음. 서비스는 권한이 없으면 시작하지 않음(`AwarenessService.kt:133`) | ⚠️ | 「권한을 거두면 꺼짐과 안내」 시나리오를 더합니다 |
| A3 | 개인정보: 음성 · 받아쓴 글은 휴대폰 밖으로 안 나감, 백업 · 이전에서도 뺌 | 델타 「말소리가 들릴 때만…」 시나리오 「백업 · 기기 이전…」, `res/xml/data_extraction_rules.xml` · `backup_rules.xml`, 매니페스트 `dataExtractionRules` · `fullBackupContent` | ✅ | — |
| A3 | 단서의 상황 · 요약이 웹 푸시(다른 기기 · 휴대폰 알림)로도 나감 | 델타 「단서만 Lite 에 올라가…」, 동의 문구 `aw_consent_text` 는 「Lite 에는 단서만」 | ⚠️ | 법무 확인(tasks 4.4) 때 푸시 경로도 함께 봅니다 |
| A3 | 여러 대 · 상한 · 「준비 중」(모델 내려받는 중) · 새 환경 변수 없음(설정은 스킬 `rules.json`) · 한 · 영 문구 | 델타, design 「여러 사용자 · 여러 대일 때」, tasks 2.11 | ✅ | — |
| A4 | MODIFIED 「안드로이드 앱은 Lite 웹을 감싼다」가 원래 본문과 시나리오를 빠짐없이 옮김 | `openspec/specs/android-app/spec.md` 14–19행 ↔ 델타 | ✅ | — |
| A4 | android-app 「웹과 앱은 다리로 알람을 주고받는다」는 다리 함수를 늘어놓는데, 새 함수(`awarenessSupport` · `pendingClues` · `cluesSent` · `setAwarenessSkill` · `openAwarenessSettings`, 이벤트 `pgl:awareness-clue`)가 어느 요구에도 없음 | 기존 스펙 39–40행 | ⚠️ | 그 요구를 MODIFIED 하거나 「단서만 Lite 에…」에 다리 계약을 적습니다 |
| A4 | 델타가 「스펙 `mobile-push` 의 그 행에 단추 하나가 더해진다」고 적었지만 mobile-push 델타가 없음 | mobile-push 「…이 기기의 알림 상태를 보여 주어야 한다」(spec.md 140–144행) | ⚠️ | mobile-push MODIFIED 델타를 두거나, 문장을 「앱 안에서만」으로 android-app에만 둡니다 |
| A4 | agenda-reminders와 겹침(약속 만들기) | design Non-Goals | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*` 에 이 change뿐. `android-context-app-links` 는 저장소 밖(design 머리말에 겹치지 않음이 적혀 있음) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | Home 카드는 새 테이블 없이 `notifications` 에, 기존 `notifyUser` 에 `once` 만 더해 만듦 | `server/lib/notify.js:241`, design 결정 4 | ✅ | — |
| B1 | 회사별 판단 기준은 기존 스킬 팩으로 받음 | `server/lib/awareness.js` `skillPack(SKILL)` | ✅ | — |
| B1 | 「필요한 것」 행 · 다시 켜짐 수신기 · 토큰 없는 다리 방식은 강력 알람 것을 다시 씀 | `AlarmReceiver` · `AwarenessSetup.kt`, `src/androidAlarm.js` 방식 | ✅ | — |
| B1 | 서버 받아쓰기(speech-to-text)가 이미 있지만 「클라우드 없이」 때문에 쓰지 않음 | design 결정 3 「고르지 않은 안 (b)」(서버 LLM만 적힘) | ⚠️ | 「고르지 않은 안」에 서버 받아쓰기도 한 줄 더합니다 |
| B2 | 같은 단서의 중복 카드를 `insert … where not exists` 로만 막음(고유 색인 없음) · 시간당 상한이 대략적임 | design 「여러 사용자 · 여러 대일 때」에 위임 판단 | ⚠️ | 위임 판단으로 받아들입니다 |
| B2 | 회사 판(판단 기준 · 모델 목록)을 서버와 상관없이 휴대폰에 하나만 저장함 → 서버를 바꾸면 새 서버의 페이지가 열릴 때까지 앞 회사의 기준 · 모델 목록으로 돎 | `AwarenessStore.putSkill` (`skill` 키 하나) | ⚠️ | 판을 서버별로 두거나 design에 한계를 적습니다 |
| B3 | 뜻을 규칙으로 정하지 않음: 바뀐 코드의 `Regex` · `startsWith` 는 id · 날짜 · https · SHA · CPU 특징 같은 구조만 봄. 단서인지는 `prompts/judge.md` 를 읽은 모델이 정함 | `awareness.js:23,26,51`, `AwarenessRules.kt:109`, `Judge.kt:78`, `OnDevice.kt:19` | ✅ | — |
| B3 | 권한은 서버가 확인함: 두 경로 모두 `auth`, 카드는 `req.user` 본인과 `config.tenantId` 로만 만듦 | `server/routes/awareness.js:16-17`, `addClues` | ✅ | — |
| B3 | design 형식: ADR 머리말 · 결정마다 「고르지 않은 안」 · classDiagram · sequenceDiagram 둘 · 배포 flowchart · 여러 사용자 · 여러 대 절 | design.md | ✅ | — |
| B3 | 스킬을 고칠 권한이 곧 모델 공급 권한(허용 호스트 목록 없음) | design Risks | ⚠️ | 위임 판단입니다. 운영 문서에 스킬 폴더 쓰기 권한을 적습니다 |
| B3 | 공개 저장소에 실제 이름 · 비밀값 없음(예시는 가상 인물, 모델 주소는 공개 HF 리비전) | 델타 시나리오, `skills/awareness-clue/rules.json` | ✅ | — |
| B4 | 요구와 설계가 맞음: VAD는 앱에 내장, 두 걸음 판단 · 확률 무게, 서버 · 사람별 단서(`ClueBook`), 상한, 통화 · 열 · 배터리 계획, 백업에서 뺌 | design 결정 1–7 ↔ 델타 8개 요구, tasks 2.x · 3.x, `e2e/README.md` §194 | ✅ | — |
| B4 | 실기기 배터리 · 발열 실측과 동의 문구 법무 확인이 남음 | tasks 4.3 · 4.4(미완, Accept 전), design 「결과 · 하지 못한 것」 | ⚠️ | 그대로 추적합니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-17 06:10 · 단계 all · 모델 opus · 90초 · docs=75c66a0f9df0d101 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
