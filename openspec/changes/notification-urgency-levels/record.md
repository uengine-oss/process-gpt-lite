# 기록
- 검증 · 2026-12-19 10:55 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 10:59 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 10:59 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 11:15 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 11:18 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 11:25 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 11:28 · 단계 A+B · 통과 (verify.md)

## 구현 · 시험(2026-12-19)

- 원인(요청): 알림 세기가 루틴의 보통 · 강력 둘뿐이었고, 그 밖의 알림(상황 단서 · 약속)에는 등급이 없었으며, 앱은 강력 알람 말고는 휴대폰 알림을 띄우지 않았다 — 「참고」(소리 없이 목록에만)도 없었다(녹화 1:30~2:27).
- 고친 것: 알림마다 아주 긴급 · 보통 · 참고. 만든 쪽이 정한다 — 루틴의 세기 셋(「알림 등급」, 판정 모델이 스킬 `alarm-level` 로 「긴급으로」 · 「기록만」), 상황 단서는 휴대폰 모델의 급함(높음 = 아주 긴급, 낮음 = 참고), 그 밖은 보통. 등급은 Lite 의 `pro_notice_levels`(운영 SQL 093 — 보통이 아닌 것만, 알림 행보다 먼저 씀). 앱: 아주 긴급 = 기존 강력 알람(받을 때까지), 보통 = 새 다리 `notifyNotice` 로 휴대폰 알림(앱이 앞에 있으면 없음), 참고 = 목록에만, 「상황」 카드는 휴대폰이 판단한 자리에서 이미 알렸으니 어느 다리로도 넘기지 않음. 사람마다 앱의 「알림 등급」(방해 금지 중 아주 긴급 · 상황 단서 울림(기본 알림만) · 보통의 소리 · 참고의 조용한 알림). 웹 · 데스크톱은 꼬리표, 웹 푸시는 참고를 빼고 아주 긴급은 화면에 남김.
- 시험: 서버 단위 30/30(`noticeLevels` 8 · `alarms` · `androidAlarm` · `awareness` · `i18n-dictionary`), NL-F 2/2(NL-F-01a · b · c · 02), 앱 JVM `NoticePolicyTest` 7/7(전체 55/55), 에뮬레이터 NL-E-00(아주 긴급 루틴 → 알람 화면 · 「받음」) · 01(설정 「알림 등급」) · 02(앱이 뒤에 있을 때 보통 알림 · 참고는 없음 · Home 꼬리표), 운영 SQL 093 로컬 두 번 · 검증 SQL.
- spec-check: 8회(고칠 것 3 · 물을 것 1 → 2 → 1 → 1 → 1 → 1 → 통과 → (결과 줄 고친 뒤) 통과). 물을 것(상황 단서의 아주 긴급도 받을 때까지 울리나)은 「사람이 켤 때만(기본 알림만)」으로 정함 — design 결정 4. 고친 것: 참고는 웹 푸시도 안 함, 「상황」 카드는 어느 다리로도 넘기지 않음(알림 두 번 막기), `notifyNotice` 는 아주 긴급에 「bad」, 「상황」 카드에는 「받음」 없음 · 그 알람의 받음은 휴대폰에서 끝남, 등급 행을 알림 행보다 먼저(실패 · 건너뛰면 지움), 테이블 없음은 SQLSTATE 42P01 로 · 5분 뒤 다시, 「단서만 Lite 에 올라가 Home 카드가 된다」 수정 델타.
- 운영: `deploy.json` — 운영 SQL 093(더하기만 · 두 번 돌려도 됨 · RLS 켬). 적용 전에도 모두 보통으로 읽혀 깨지지 않고, 적용 뒤 5분 안에 다시 시작 없이 쓰기 시작. 운영에는 적용하지 않음.
- 같은 파일을 고치는 열린 PR(#299 · #307 · #311 · #312 · android-nav-direct-route · android-release-publish · 같은 녹화의 awareness-discoverable) — 판 번호는 건드리지 않음. SQL 번호 093 은 088(#299) · 089(milestone) · 090(model-retry) · nav-direct-route 의 091 · 092 를 피함. 병합 순서에 따라 main 을 합칠 때 충돌을 풀어야 함.

## 영상

- 데모(1:05 · 일부 공개 · uEngine): https://youtu.be/IpfKMBt9zok — 이 작업 트리의 디버그 APK 를 에뮬레이터(AVD `pgpt-signin`, Android 14)에서, 이 작업 트리의 BFF(:8845 `PRO_NOTIFY_FEED=1`) · `vite build` 웹(:5245)에 붙여 `adb shell screenrecord` 로 찍었다. 루틴 「알림 등급」을 아주 긴급으로 → 그 루틴의 알림이 잠금 화면 위 알람 화면 · 「받음」 → 앱을 뒤로 두고 보통 알림은 휴대폰 알림, 참고는 알림 없음 → Home 카드의 꼬리표 → 앱 설정 「알림 등급」. 알림 행은 루틴 실행 대신 녹화 스크립트가 서버와 같은 꼴로 넣었다(설명란에 밝힘). 가로 16:9(휴대폰은 가로 틀 안), 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음. 사람(정하윤) · 회사(가나정밀) · 날씨 자리(가나시)는 지어낸 것.
- 구현 설명(2:03 · 일부 공개 · uEngine): https://youtu.be/zQIM_VPjL9o — 요청과 전 · 후 · 구성(만드는 쪽 · 서버 · DB · 앱, 새로 만듦/고침/그대로) · 흐름 · 정한 것과 고르지 않은 안 · 독립 검토 일곱 번에서 고친 것 · 운영 SQL 093 · 시험 결과와 하지 않은 것.
- 사진: `openspec/specs/strong-alarm/e2e/results/notification-urgency-demo-ko-frame-01~05.webp`(최종본 — 루틴 「알림 등급」 · 알람 화면 · 보통 알림 · Home 꼬리표 · 앱 설정), 시험 사진 `nl-f-*.png` · `../../android-app/e2e/results/nl-e-*.png`.
- 제작 파일 삭제 · 2026-12-19 11:57 · 27곳 · 91MB (`pgpt-pro/demo/product/notification-urgency-demo-ko` 폴더 전체 — 녹화 · 합성 · 나레이션 · 최종본 · record.mjs · 대본, `pgpt-pro/demo/explain/` 의 `notification-urgency-explain-ko` 도해 6 · 그림 6 · 나레이션 · 미리 보기 · 최종본 4 · 대본, 업로드 목록, /tmp 의 녹화용 웹 빌드 · 시험 APK · 프레임)
- 검증 · 2026-12-19 11:54 · 단계 A+B · 통과 (verify.md)



## 피드백

- 2026-12-19T16:29:14+09:00 — 말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을 긴급 등으로 말로 설정하면 그렇게 설정되어야한다.
- 검증 · 2026-12-19 17:51 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 18:01 · 단계 A+B · 통과 (verify.md)

## 피드백 재작업 · 구현 · 시험(2026-12-19 17:00~)

- 피드백: 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을 긴급 등으로 말로 설정하면 그렇게 설정되어야한다.」
- 원인: 예약을 만든 뒤 판정 모델이 따로 한 번 더 말을 읽어 세기를 정했다 — 사람이 「긴급으로」라고 해도 판정의 무게가 문턱에 못 미치면 묻기 칩이 되거나 보통으로 남을 수 있었다. 스킬의 주기 임무는 판정 자체를 하지 않았고 알릴 때도 등급이 없었다. 이미 있는 루틴의 세기를 말로 바꾸는 길이 없었다.
- 고친 것: 예약을 만드는 앞단 라우터 모델이 말에서 세기를 읽어 `schedule_task.alarm`(urgent · normal · info — 말했을 때만)으로 넘기면 판정 없이 그대로 저장 · 칩(`afterSchedule(said)`). 새 라우터 도구 `set_schedule_alarm`(이미 있는 루틴의 세기를 말로 — 이름 · 이 대화가 방금 만들거나 돌린 루틴, 「하나뿐인 루틴」은 고르지 않음). 스킬의 주기 임무에도 세기(만들 때 · 알릴 때 아주 긴급은 `alarm_strong` · 루틴 화면 「알림 등급」). 프로세스 예약은 세기 없음(말로 · API 400). 스킬 `alarm-level` 기준에 「사람이 말한 세기가 이긴다」. 말에 그 사람의 루틴 이름이 있으면 커넥터 · 문서 지름길이 라우터 앞에서 가져가지 않음(F-NL-S-03 이 찾음 — 「경제 채널 요약」의 「채널」).
- main 합치기: #312 · android-release-publish · router-quick-knowledge-answers. 충돌 — strings(둘 다) · e2e 카탈로그 · android-app e2e README(main 의 절 뒤에 이 change 의 절). 「알림 등급」 절도 #312 의 다른 절처럼 설정에서만.
- 시험: 서버 단위 34/34(+ NL-S-01~04 · setAlarm 프로세스 400) · `alarmSpoken` 3/3(NL-S-05~07), Playwright F-NL-S-01~04 4/4(자기 스택 · 가짜 라우터) · NL-F 2/2(합친 뒤 다시), 앱 JVM 55/55 · `assembleDebug`(합친 뒤).
- 실제 모델 평가: 사례 `server/eval/alarmSpoken/cases.json` 17개 · `live.mjs`(결과 `openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval.json`) — 오케스트레이터가 실제 모델로 돌림(이 에이전트는 .env 를 읽지 않음).
- spec-check: 재작업 1회차 고칠 것 2(ADDED 의 「판정 모델이 그 세기로」 문장 · 스펙의 파일 경로) → 2회차 통과.
- main 다시 합치기(같은 날 18:1x — #311 · #314 가 들어옴): 충돌 ko-en.json(둘 다) · e2e 카탈로그(이 change 의 절을 §199 로) · android-app e2e README. 합친 뒤 서버 단위 44/44 · `alarmSpoken` 3/3 · 앱 JVM 64/64 · `assembleDebug` · 웹 빌드.
- 운영 SQL 번호: 093 그대로 — main 은 087 까지, 다른 가지 088(context-app-links) · 089(milestone) · 090(model-retry), nav-direct-route 의 091 · 092 와 겹치지 않음.

## 영상(피드백 재작업)

- 데모(0:53 · 일부 공개 · uEngine): https://youtu.be/cx6BTAjN0kE — 이 작업 트리의 실제 Lite(자기 스택 — `e2e/lib/localStack.js`, 회사 notice-spoken-demo)를 휴대폰 크기(390)로 Playwright 녹화. 예약을 만들며 「…문제 있으면 긴급으로 알려 줘」 → 「강력 알람 · 받을 때까지 울려요」(묻지 않음) → 「그 알림은 참고로만 받을래」 → 「참고로 바꿨어요」 · 루틴 화면 참고 → 「경제 채널 요약도 긴급으로 바꿔 줘」 → 아주 긴급 · 임무 화면의 「알림 등급」. 라우터 모델 자리는 정해진 답을 주는 시험용 대역(나레이션 첫 절 · 설명란에 밝힘 — 실제 모델의 읽기는 평가 사례로 따로). 가로 16:9(휴대폰은 가로 틀 안), 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음. 사람(정하윤) · 날씨 자리(가나시)는 지어낸 것.
- 사진: `openspec/specs/strong-alarm/e2e/results/notification-urgency-spoken-demo-ko-frame-01~04.webp`, 시험 사진 `nl-s-*.png`.
- 제작 파일 삭제 · 2026-12-19 18:19 · 7곳 · 38MB (`pgpt-pro/demo/product/notification-urgency-spoken-demo-ko` 폴더 전체 — 녹화 두 번 · 합성 · 나레이션 · 최종본 · record.mjs · 대본, 업로드 목록, /tmp 의 프레임 · 녹화용 웹 빌드)


- 검증 · 2026-12-19 18:29 · 단계 A+B · 통과 (verify.md)

## 실제 모델 평가 1회차 뒤 고침(2026-12-19)

- 1회차(오케스트레이터 — 회사 게이트웨이 frentis-ai-model, 17사례 × 2회): 26/34. 결과 `openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval-r1.json`.
  - 통과: 새 예약에서 말한 긴급 3종 · 보통 · 스킬 임무 긴급 · 참고 · 등급 바꾸기 4종 · 바꾸기가 아닌 말 2종.
  - 실패: (1) 「매주 금요일 오후 5시에 주간 매출 정리해서 알려 주는데, 이건 참고로만 알려 줘」 → `set_schedule_alarm`(새 예약인데 바꾸기 도구 — 이 change 의 결함). (2) 「경쟁사 신제품 기사 매일 모아 줘. 알림은 필요 없고 목록에 쌓아만 둬」 → 라우터가 6초 안에 답하지 못하고 「도구가 필요한가」 판정이 0.32 · 0.27 로 「아니오」 → 에이전트(FALLBACK). (3) 영어 「every morning at 9 … alert me as urgent …」 · (4) 「테슬라 … 30분마다 확인해」 → 라우터가 늦어 다시 물은 뒤 DELEGATE.
- 고친 것: 두 도구의 경계를 도구 설명에 — `schedule_task` 「새 일이 어떻게 알릴지도 말하면 여전히 이 도구(alarm), 어느 언어든, 조건이 맞으면 알리는 감시도 이 도구, 이미 있는 예약의 등급 바꾸기는 set_schedule_alarm」, `set_schedule_alarm` 「목록에 있는 · 이 대화의 이미 있는 예약에만, 새 일이면 절대 이 도구가 아님」. 라우터가 늦을 때의 「도구가 필요한가」 판정 보기에 「알림 없이 목록에만 두기까지 말해도 예약」. 스킬 `alarm-level` 에도 경계. 정규식 · 낱말 목록 없음.
- DELEGATE 길 확인: 에이전트(deepagents)에는 Lite 예약을 만드는 도구가 없다(Lite MCP · deepagents 소스) — 그 길에서는 예약 자체가 생기지 않으므로 등급이 사라지는 길은 없다. (2)~(4)가 이 change 전에도 그랬는지는 `live.mjs --baseline`(origin/main 의 라우터 요청 — 이 change 의 라우터 추가분을 뺀 것)으로 견준다(오케스트레이터가 돌림).
- 시험: 서버 단위 44/44 · `alarmSpoken` 3/3(두 설명의 경계 문구 확인 더함) · 라우터 관련 56/56(routerShortAnswers · routerWorkToAgent · turnPlan · myPcHandoff · quickAnswer). spec-check 통과.



## 실제 모델 평가 2회차 뒤 고침(2026-12-19)

- 2회차(오케스트레이터, 17사례 × 2): 이 change 28/34, origin/main 라우터 기준선 20/26(바꾸기 사례 8 은 N/A). 결과 `alarm-spoken-eval-r2.json` · `alarm-spoken-eval-baseline-r2.json`.
  - 좋아진 것: 경쟁사 기사(목록에만) — main 은 FALLBACK, 이 change 는 schedule_task. 테슬라 감시. 「참고로만」 새 예약을 바꾸기 도구로 보내던 것 없어짐.
  - 남은 실패: 「매일 9시에 서버 점검하고 문제 있으면 긴급으로 알려 줘」 DELEGATE(1회차 · main 은 통과 — 회귀), 「매주 금요일 … 참고로만」 DELEGATE(main 도), 영어 「every morning at 9 … urgent」 DELEGATE(main 도).
- 원인: 라우터 기록에서 실패한 DELEGATE 는 모두 첫 물음 6초 초과 → 두 번째 물음이 늘 같은 ~16초에 도구 없이 끝남(1회차 · main 기준선도 같은 모양). 생각을 `max_tokens` 에 세는 라우터 모델이 1,500 토큰 상한에 생각 도중 닿아 잘린 답을 DELEGATE 로 읽은 것 — 결정이 아니다. 같은 말이 13초에 끝나면 schedule_task(main 기준선), 16초면 DELEGATE.
- 고친 것: 두 번째 물음에는 토큰 상한 4,000(`ROUTER_RETRY_TOKENS`, 시간 한도 20초는 그대로), 상한에서 잘려 도구 없이 끝난 답은 라우터 실패(DELEGATE 아님 · 기록에 남김). `schedule_task` 설명을 짧게 다시 — 각 실행이 하는 일(점검 · 모으기 · 정리 · 조건 감시)은 예약의 일. 정규식 · 낱말 목록 없음.
- 시험: `alarmSpoken` 4/4(NL-S-08 — 두 번째 물음의 상한 4,000, 잘린 답은 null, 그냥 DELEGATE 는 그대로), 서버 단위 44/44, 라우터 관련 56/56(RSA-U-02 는 팀원 목록 힌트가 200 ms 안에 오느냐에 따라 흔들림 — 다시 돌려 통과, 이 change 와 무관).
- 검증 · 2026-12-19 18:46 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 18:49 · 단계 A+B · 통과 (verify.md)



## 실제 모델 평가 3회차 뒤 고침(2026-12-19)

- 3회차(오케스트레이터, 사례마다 3회): 이 change 47/51(FALLBACK 1, 토큰 상한에서 잘림 0), main 33/39(FALLBACK 8). 결과 `alarm-spoken-eval-r3.json` · `alarm-spoken-eval-baseline-r3.json`. 토큰 상한을 고쳐 「서버 점검 · 긴급」 3/3, 영어 3/3, 테슬라 통과, 경쟁사 기사 2/3(main 0/3).
- 남은 결함: 「매주 금요일 오후 5시에 주간 매출 정리해서 알려 주는데, 이건 참고로만 알려 줘」 3/3 `set_schedule_alarm`(없는 「주간 매출 정리」) — main(1/3)보다 나쁨. 그대로면 「찾지 못했어요」로 새 예약 요청이 사라진다.
- 고친 것(구조 — design 결정 6): `settleAlarmTool` — 라우터가 가리킨 예약이 그 사람의 예약과 꼭 같을 때만(id · 이름) 바꾸고, 아니면 바꾸기 전 · 인사말 전에 같은 말을 `schedule_task` 하나만 둔 라우터에게 다시 읽게 해(`routeTurn` `only`) 새 예약이면 그것으로, 아니면 이 대화의 예약으로. 말 안의 이름으로 다른 예약을 고르던 길은 뺌(「주간 매출 정리」가 「매출 정리」를 고를 수 있었음). eval 도 같은 단계를 거친다(행에 reasked · target).
- 시험: `alarmSpoken` 6/6(NL-S-09 settleAlarmTool · NL-S-10 routeTurn only), 서버 단위 44/44, Playwright F-NL-S-01~05 5/5(F-NL-S-05: 첫 읽기가 없는 예약 바꾸기 → 다시 읽어 새 예약 「주간 매출 정리」 참고, 이 대화의 「서버 점검 2」 · 「서버 점검」은 그대로, 「바꿀게요」 · 「찾지 못했어요」 없음), 라우터 관련 55~56/56(RSA-U-02 는 origin/main 에서도 6번 중 3번 실패 — 팀원 목록 힌트가 200 ms 안에 오느냐, 이 change 와 무관).
- 검증 · 2026-12-19 19:21 · 단계 A+B · 통과 (verify.md)



## 실제 모델 평가 4회차 뒤 고침(2026-12-19)

- 4회차(오케스트레이터, 사례마다 3회): 이 change 48/51(FALLBACK 0), main 32/39(FALLBACK 7). 결과 `alarm-spoken-eval-r4.json` · `alarm-spoken-eval-baseline-r4.json`. 「매주 금요일 … 참고로만」 3/3 `schedule_task alarm=info (reasked)` — 다시 읽기 구조가 동작.
- 위험한 실패: 「every morning at 9 check our server and alert me as urgent if anything is wrong」 3/3 — 라우터가 기존 「쇼핑몰 서버 점검」의 id 를 정확히 넣어 `set_schedule_alarm`(target 그 id, reasked 아님). 운영이었다면 새 예약 없이 기존 예약을 아주 긴급으로 바꿨을 것.
- 고친 것(design 결정 6): 이미 있는 예약을 바꾸기 전 늘 곁의 판정 `confirmChange`(lib/alarms.js — 스킬 `alarm-level` 의 `prompts/change-*.md` 기준, 첫 토큰 확률 · 로그 확률이 없으면 JSON, 「바꾸기」 `changeMin` 0.8 이상만). 「새 일」 · 미만 · 판정 없음(오류 · 4초 초과)은 바꾸지 않고 예약 도구만 두고 다시 읽기, 그래도 아니면 「확실하지 않아 아무것도 바꾸지 않았어요」(라우터의 「바꿀게요」는 내지 않음). 이 대화의 예약으로 갈 때도 같은 판정.
- 평가: 사례 20(기존 예약과 비슷한 새 일 3 — 「쇼핑몰 서버 로그도 점검 … 긴급」 · 영어 「shop server's disk space … urgent」 · 「노트 정리한 내용 요약 … 참고로만」, 기대: 새 예약 · 기존 그대로), 바꾸기 사례는 바꿀 예약까지 맞아야 통과, 「기존 예약을 잘못 바꿈」을 따로 세어 0 이어야 함. eval 도 운영과 같은 판정 · 이 대화의 예약 단계를 거친다.
- 시험: `alarmSpoken` 7/7(NL-S-09 정확 일치 + 판정 · 판정 없음은 안 바꿈 · 이 대화의 예약도 판정, NL-S-11 confirmChange), 서버 단위 44/44, 라우터 관련 57/57, Playwright F-NL-S-01~06 6/6(F-NL-S-06: 라우터가 「서버 점검」 id 를 정확히 넣어도 판정 「새 일」 → 새 예약 「Morning server check」 아주 긴급 · 「서버 점검」 그대로, 다시 읽어도 새 일이 아니면 「확실하지 않아 …」 · 아무것도 안 바뀜).
- 검증 · 2026-12-19 19:47 · 단계 A+B · 통과 (verify.md)



## 실제 모델 평가 5회차 뒤 고침(2026-12-19)

- 5회차(오케스트레이터, 20사례 × 3): 이 change 54/60 · 잘못 바꿈 0 · FALLBACK 1, main 35/48 · FALLBACK 10. 결과 `alarm-spoken-eval-r5.json` · `alarm-spoken-eval-baseline-r5.json`.
- 「노트 정리 알림은 다시 보통으로 돌려 줘」 3/3 바뀌지 않음(target=none): 라우터의 인자가 예약 목록 줄 그대로 「9f3a2c71 노트 정리」라 `scheduleByArg` 가 받지 않았고, 확인 판정까지 가지 않았다(그래서 `[alarm] change` 줄도 없음 — 그 줄은 운영 turn 에서만 찍혔다). 고침: 「id 앞 8자리 이름」 꼴을 받되 id 의 시작과 이름이 같은 예약의 것일 때만, 기록 줄을 `confirmChange` 안으로(eval 에도), 판정 입력에 그 예약의 지금 세기 · 라우터가 읽은 바꿀 세기, 스킬 기준 글에 「할 일의 내용 없이 알림 방식 · 세기만 말하면 바꾸기」. eval 의 예약 둘에 하는 일 · 지금 세기(노트 정리 = 아주 긴급)를 넣었다.
- 영어 「every morning at 9 … urgent」 2/3 실패(main 3/3): 확인은 새 일로 맞게 봤으나 다시 읽기가 6초 + 20초를 다 써 답이 없었다. 고침: 다시 읽기는 한 번에 30초 · 토큰 상한 4,000, 시간이 넘으면 다시 묻지 않음(`REASK`).
- 시험: `alarmSpoken` 8/8(NL-S-09 목록 줄 꼴 · 다른 예약의 이름과 섞인 꼴은 거부, NL-S-11 지금 세기 · 바꿀 세기 · 기준 글, NL-S-12 REASK), 서버 단위 44/44, 라우터 관련 50/50(routerWorkToAgent · turnPlan · myPcHandoff · quickAnswer — RSA-U-02 는 main 에서도 흔들려 따로 둠), Playwright F-NL-S-01~06 6/6.
- 검증 · 2026-12-19 20:13 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-19 20:15
