# ADR: 알림 급함 등급 — 아주 긴급 · 보통 · 참고, 만든 쪽이 정하고 안드로이드 앱이 등급대로 알린다

- 상태: 제안 · 2026-12-19 (구현 · 시험 끝, 검수 대기) · 같은 날 피드백 재작업(결정 6 — 말로 정한 등급이 이긴다)
- 결정 기록 번호: 없음(D-MMDD-NN 을 받지 않은 change) · 작업 보드 임무: 없음(change 보드만)
- 결정 기록: change 보드 `notification-urgency-levels`(대시보드 요청 · PO — 구현 뒤 역으로 스펙 · 설계. 고치는 change: `android-strong-alarm`. 위임 판단: 등급을 둘 곳 · 사람마다 설정의 범위 · 상황 단서의 울림)
- 스펙: `openspec/specs/strong-alarm` — 추가 「알림마다 급함 등급이 있고, 만든 쪽이 정한다」, 수정 「루틴마다 알림 세기가 있다」 · 「세기는 모델이 사람 말에서 읽고, 애매하면 묻는다」 · 「강력 알람은 받을 때까지 울리고, 받음은 서버까지 간다」. `openspec/specs/android-app` — 추가 「안드로이드 앱은 급함 등급대로 알리고, 사람이 등급마다 고른다」, 수정 「웹과 앱은 다리로 알람을 주고받는다」 · 「상황 판단은 휴대폰 안의 경량 모델이 회사의 기준으로 한다」 · 「단서만 Lite 에 올라가 Home 카드가 된다」(수정 3)
- 운영 SQL: `server/sql/093_notice_levels.sql`(검증 `server/sql/verify/093_notice_levels.sql`, deploy.json)
- 설계 노트: 이 문서
- PR: (이 change 의 PR)

## Context

사용자는 휴대폰 녹화(2026-12-19, 1:30~2:27)에서 알림에 급함 등급이 필요하다고 했다. 아주 긴급은 「전화처럼 받을 때까지 · 볼 때까지 계속 울림」, 보통은 「그냥 알림」, 참고는 「배치에 출력되는 수준」이다. 그리고 「안드로이드 폰에서만 가능하기 때문에 … 그런 기능들이 들어가야」 한다고 했다.

- 이미 있던 것(change `android-strong-alarm`, 12-05): 루틴마다 세기 둘(보통 · 강력), 강력은 `alarm_strong` 종류의 알림 행 → 페이지가 앱에 `raiseAlarm` → 받을 때까지 울림. 세기는 판정 모델이 스킬 `alarm-level` 로 읽음.
- 없던 것: 참고(소리 없이 목록에만), 루틴 밖 알림의 등급(상황 단서 · 약속 등), 앱이 보통 알림을 휴대폰 알림으로 띄우는 길(앱에는 FCM 이 없어, 강력 알람 말고는 휴대폰 알림이 없었음), 사람마다의 선택.
- 알림 행은 process-gpt 의 `notifications` 테이블이고 Lite 가 바꾸지 않는다(그 테이블의 마이그레이션은 process-gpt 저장소에 있다).

## Goals / Non-Goals

**Goals:**
- 알림마다 세 등급. 만든 쪽이 정하고 정하지 않으면 보통. 판단은 모델 · 스킬.
- 안드로이드 앱이 등급대로: 아주 긴급 = 강력 알람(재사용), 보통 = 알림, 참고 = 목록에만.
- 사람이 등급마다 고른다(방해 금지 중 아주 긴급 · 보통의 소리 · 참고의 조용한 알림).
- 웹 · 데스크톱은 표시만. 기존 강력 알람의 동작 · 계약은 그대로(옛 앱 · 옛 웹과도 맞물림).

**Non-Goals:**
- iOS(범위 밖), 앱이 닫혀 있을 때 서버가 깨우는 푸시(FCM — 강력 알람 때부터 남은 일).
- 「참고는 하루 한 번 모아 보기」(요약 묶음) — 이번에는 「목록에만 / 조용한 알림」 둘. 모아 보기는 후속 후보.

## Decisions

### 1. 등급은 알림 옆 Lite 의 테이블에 둔다(pro_notice_levels)

보통이 아닌 등급만 `pro_notice_levels(notification_id, tenant_id, level)` 에 남긴다. `alarm_strong` 종류는 행 없이도 아주 긴급이다. `GET /api/notifications` 가 한 번의 질의로 붙여 준다. 테이블이 없으면(운영 SQL 전) 경고 한 번 뒤 모두 보통으로 읽고, 5분(`RETRY_MS`)마다 다시 찾아본다 — SQL 093 을 먼저 띄운 파드에 뒤늦게 돌려도 다시 시작하지 않고 쓰기 시작한다. 아주 긴급은 예전처럼 `alarm_strong` 으로 울리므로 배포 순서가 바뀌어도 깨지지 않는다. `notifyUser` 는 알림 id 를 먼저 만들고 등급 행을 알림 행보다 먼저 쓴다. 새 행을 몇 초마다 읽어 웹 푸시를 보내는 피드가 등급 없이 읽는 일이 없게 하려는 것이다(참고가 푸시되거나 아주 긴급이 화면에 남지 않는 틈). 한 번만 쓰는 알림(상황 단서)이 이미 있어 행이 생기지 않으면 등급 행을 지운다.

본판 process-gpt 의 `notifications`(id · title · type · description · is_checked · time_stamp · user_id · url · consumer · from_user_id · tenant_id — 로컬 DB 에서 확인)에는 등급 · 우선순위 열이 없다. 그래서 새로 만든 것이고, 본판이 나중에 열을 더하면 그 열로 옮길 수 있게 읽는 곳을 `levelsOf` 한 곳에 두었다.

아주 긴급을 나타내는 곳은 둘이다 — 종류 `alarm_strong`(옛 앱 · 옛 웹이 아는 강력 루틴의 행)과 `pro_notice_levels.level = 'urgent'`(그 밖). 읽는 곳은 `withLevels` 한 곳이다. 본판 `notifications` 에 등급 열이 생기면 둘을 그 열 하나로 모으는 것을 후속으로 남긴다.

**선택하지 않은 안:** `notifications` 에 열 더하기 — process-gpt 의 테이블이라 그 저장소의 마이그레이션이 필요하다(포털 · FCM 도 같은 테이블). 알림 종류(type)에 등급을 섞기(`mission_info` 등) — 종류는 카드의 뜻(상황 · 약속 · 루틴)이라 등급과 겹친다. 주소(url)에 표시 — 포털이 url 로 알림을 묶는다.

### 2. 만든 쪽이 정한다 — 루틴은 세기, 단서는 휴대폰 모델의 급함

- 루틴: 세기 셋(아주 긴급 = 예전 강력, `state.alarm = 'strong'` 그대로 · 참고 `'info'` · 보통). 판정 모델이 「참고」 보기도 고른다(스킬 `alarm-level` 의 `option-info.md`, `infoMin` 0.7). 「긴급으로 알려 줘」는 예전처럼 강력(= 아주 긴급)이다.
- 상황 단서: 휴대폰의 모델이 이미 판단하는 급함(high · normal · low)을 그대로 등급으로(high → 아주 긴급, low → 참고). 서버는 낱말을 읽지 않는다.
- 그 밖(약속 알림 등): 보통.

**선택하지 않은 안:** 알림 제목 · 본문을 서버가 읽어 등급 매기기 — 저장소 규칙(뜻을 낱말로 읽지 않음)과 「만든 쪽이 정한다」에 맞지 않고, 모델 호출이 알림마다 붙는다.

### 3. 안드로이드: 아주 긴급은 강력 알람 재사용, 보통 · 참고는 새 다리 notifyNotice

페이지는 아주 긴급(`alarm_strong` 이거나 `level == urgent`)을 `raiseAlarm` 으로 넘긴다. 넘기는 꼴의 `level` 은 옛 앱도 아는 `strong` 이다. 앱의 `Alarm.parse` 는 `urgent` 도 받는다. 보통 · 참고는 `notifyNotice` 로 넘기고, 앱이 사람의 선택 · 앞에 있는지로 할 일을 정한다(NoticePolicy — 순수 함수, JVM 시험). `notifyNotice` 는 보통 · 참고만 받는다. 아주 긴급을 받으면 아무것도 띄우지 않고 「bad」를 돌려준다(`decideNotice`). 그래서 한 알림이 알람과 알림으로 두 번 뜨는 길이 없다. 앱은 알린 id 300개를 기억해 페이지를 다시 열어도 두 번 알리지 않는다. 앱이 앞에 있으면 보통도 알리지 않는다(Home 에 보임).

**선택하지 않은 안:** 보통 · 참고도 강력 알람 서비스에 등급 인자로 — 서비스는 포그라운드 미디어 서비스라 보통 알림에는 무겁다. FCM — 앱 서명 · Firebase 설정이 필요하고(강력 알람 때부터 남은 일), 페이지가 살아 있는 동안의 지금 길과 겹치지 않게 후속으로.

### 4. 「상황」 단서는 휴대폰이 판단한 그 자리에서 알린다 — 울림은 사람이 켰을 때만, 페이지는 다시 넘기지 않는다

규칙은 하나다. 상시 상황인식의 단서를 어떻게 알릴지는 휴대폰이 판단한 그 자리에서 정하고, 그 「상황」 카드는 등급과 상관없이 페이지가 어느 다리(`raiseAlarm` · `notifyNotice`)로도 넘기지 않는다(`src/androidAlarm.js` `fromPhone` — 종류로 가린다).

- 급함이 회사 기준(`notifyUrgency`, 기본 high) 이상이면 휴대폰은 늘 바로 알림을 띄운다(기존).
- 급함 높음(아주 긴급)이고 사람이 「알림 등급」 › 「아주 긴급 · 상황 단서」를 「울리기」로 골랐으면, 그 자리에서 강력 알람으로도 울린다(`decideClue` — 방해 금지 선택도 따름). 기본은 「알림만」이다. 그 급함은 사람이 고른 루틴과 달리 모델이 정했으므로, 방해 금지를 뚫고 받을 때까지 울리는 일은 사람이 켤 때만 한다(spec-check 1회차 물을 것 — 위험이 낮은 쪽을 기본으로).
- 그 밖의 단서(급함 보통 · 낮음)는 Home 목록에만 있다. 페이지가 이것을 보통 알림으로 다시 띄우면 회사가 정한 `notifyUrgency` 를 넘어서게 된다.

페이지가 단서를 서버에 올리고 카드가 생기기까지는 앱이 앞으로 와야 할 수 있어 늦다. 그 카드를 다시 넘기면 같은 단서가 두 번 알려진다(spec-check 2회차 고칠 것 — 예전 판은 아주 긴급 카드를 `notifyNotice` 로 넘겨, 방해 금지 + 「알림만」이면 알림이 두 번 떴다).

**선택하지 않은 안:** 페이지가 카드를 넘길 때만 울리기 — 앱이 뒤에 있으면 늦는다. 카드를 `notifyNotice` 로 넘기고 앱이 「이미 알린 단서」를 가리기 — 단서 id 와 알림 id 가 달라 서버 왕복이 필요하고, 계약이 등급 말고 종류까지 알아야 한다.

### 6. 사람이 말로 정한 등급이 이긴다 — 라우터가 읽어 도구 인자로, 이미 있는 예약은 「알림 등급 바꾸기」 도구로 (피드백 재작업)

검수 피드백(2026-12-19 16:29): 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을 긴급 등으로 말로 설정하면 그렇게 설정되어야한다.」 전에는 예약을 만든 뒤 판정 모델이 스킬 `alarm-level` 로 사람의 말과 루틴을 읽어 세기를 정했다. 사람이 「긴급으로」라고 말해도 판정의 무게가 문턱에 못 미치면 묻기 칩이 되거나 보통으로 남을 수 있었고, 스킬의 주기 임무는 판정 자체를 하지 않았으며, 이미 있는 루틴의 세기를 말로 바꾸는 길이 없었다.

- 새 예약: 앞단 라우터 모델(예약을 만드는 바로 그 모델)이 사람의 말에서 세기를 읽어 `schedule_task` 의 `alarm`(urgent · normal · info — 사람이 말했을 때만, 필수 아님)으로 넘긴다. `afterSchedule` 은 그 인자가 있으면 그대로 저장하고(`saidLevel`) 판정을 부르지 않는다(묻기 칩도 없음). 인자가 없을 때만 예전처럼 판정한다.
- 이미 있는 예약: 라우터 도구 `set_schedule_alarm`(schedule · level · ack). 루틴을 찾는 법은 `run_schedule_now` 와 같되(이름 · 이 대화가 방금 만들거나 돌린 루틴) 「하나뿐인 루틴」으로는 고르지 않는다 — 세기는 가리킨 루틴에만 바꾼다. 사람의 말에 그 사람의 루틴 이름이 들어 있으면(이름 찾기 — 뜻 읽기가 아님) 커넥터 · 문서 지름길이 그 말을 라우터 앞에서 가져가지 않는다(「경제 채널 요약」의 「채널」이 커넥터 지름길로 새던 것을 F-NL-S-03 이 찾음). `changeAlarm` 이 그 사람의 루틴이면 바꾸고 「…로 바꿨어요」 칩. 라우터의 예약 목록 줄이 이 도구를 말한다.
- 스킬의 주기 임무: 같은 세기를 갖는다 — 만들 때 판정 · 말한 등급, 알릴 때 아주 긴급은 `alarm_strong` 행 · 참고는 등급 참고, 루틴 화면 「알림 등급」. 프로세스를 시작하는 예약은 세기가 없다(그 알림은 프로세스의 단계가 낸다 — 말로 바꾸라 하면 그렇게 말한다).
- 판정 기준(스킬 `alarm-level`)에도 「사람이 말한 세기가 이긴다 · 묻지 않는다」를 적었다 — 라우터가 인자를 못 읽은 때의 두 번째 길.
- 두 도구의 경계는 도구 설명에 적는다: 새 일을 시키며 세기를 함께 말하면 `schedule_task`(alarm), 이미 있는 예약(목록의 이름 · 이 대화의 예약)에 세기만 말하면 `set_schedule_alarm`. 실제 모델 평가 1회차(26/34)에서 「…알려 주는데, 이건 참고로만」 같은 새 예약을 바꾸기 도구로 보낸 것을 보고 두 설명과 스킬 기준에 경계를 적었다. 예약 · 감시(조건이 맞으면 알림)도 schedule_task 라고 적고, 라우터가 늦을 때 묻는 「도구가 필요한가」 판정의 보기에도 「알림 없이 목록에만 두기까지 말해도 예약」을 적었다.
- 2회차(28/34, main 기준선 20/26)의 라우터 기록: 실패한 DELEGATE 는 모두 첫 물음이 6초를 넘기고 두 번째 물음이 **늘 같은 ~16초**에 도구 없이 끝난 것이었다(오케스트레이터의 실행 기록 — 저장소 밖 로그: 이 change 2회차의 DELEGATE 여섯 번이 15.8 · 15.8 · 16.2 · 16.2 · 15.8 · 15.8초, 1회차의 넷이 16.1 · 16.0 · 16.8 · 16.8초, main 기준선 2회차의 「주간 매출 … 참고로만」 둘이 15.8 · 15.8초. 같은 첫 사례가 main 기준선에서는 11.7 · 13.1초에 끝나 schedule_task). 이 게이트웨이의 라우터 모델은 생각을 `max_tokens` 에 넣어 세므로, 1,500 토큰 상한에 생각 도중 닿아 잘린 답을 DELEGATE 로 읽은 것이다 — 라우터의 결정이 아니다. 그래서 두 번째 물음(느린 라우터 · 도구가 필요하다는 판정 뒤)에는 상한 4,000(`ROUTER_RETRY_TOKENS` — 시간 한도 20초가 여전히 먼저 묶음), 상한에서 잘려 도구 없이 끝난 답은 DELEGATE 가 아니라 라우터 실패(기록에 「cut off at its token cap」)로 둔다. 첫 물음의 상한(1,500)은 그대로다(6초 한도가 먼저 묶음). `schedule_task` 설명은 짧게 다시 썼다 — 각 실행이 하는 일(점검 · 모으기 · 정리 · 조건 감시)은 예약의 일이지 지금 할 일이 아니라는 것 하나를 더했다.
- **3회차(47/51, main 33/39)에서 남은 결함과 구조로 막기:** 「매주 금요일 오후 5시에 주간 매출 정리해서 알려 주는데, 이건 참고로만 알려 줘」가 3/3 `set_schedule_alarm`(그 사람에게 없는 「주간 매출 정리」)으로 갔다 — 설명만으로는 흔들린다(2회차에 고쳤다가 돌아옴). 그대로 두면 「찾지 못했어요」로 끝나 새 예약 요청이 사라지거나, 이 대화의 다른 예약을 바꾼다. 그래서 `settleAlarmTool` 을 두었다: 라우터의 `schedule` 인자가 그 사람의 예약 id · 이름과 **꼭 같을 때만** 그 예약을 바꾼다(이름이 다른 이름 안에 들어 있다고 — 「주간 매출 정리」 ⊃ 「매출 정리」 — 그 예약으로 보지 않음). 아니면 바꾸기 전에(인사말도 내기 전에) 같은 말을 `schedule_task` 하나만 둔 라우터에게 다시 읽게 하고(`routeTurn` `only`), 예약 도구를 부르면 그 새 예약으로, 아니면 이 대화가 방금 만들거나 돌린 예약으로 간다(말 안의 이름으로 다른 예약을 고르지 않음 — 그 길은 뺐다). 판단은 두 번 다 모델이고, 기존 예약은 라우터가 꼭 같게 가리키거나 두 번의 읽기가 모두 「새 일이 아님」이라고 할 때만 바뀐다.
  - **고르지 않은 안:** 두 도구를 `schedule_task` 하나로 합치고 기존 예약을 가리키는 선택 인자를 두기 — 「지금 한 번 실행」 · 새 예약 · 등급 바꾸기가 한 도구에 모여 라우터가 cron · prompt 같은 필수 인자를 바꾸기 때도 지어내야 하고, 이미 맞게 고르던 바꾸기 사례(12/12)까지 흔들 수 있다. 설명만 더 다듬기 — 2회차에서 고쳤다가 3회차에 돌아왔다.
- **4회차(48/51, main 32/39)의 위험한 실패와 곁의 판정:** 「every morning at 9 check our server and alert me as urgent if anything is wrong」 3/3 에서 라우터가 이미 있는 「쇼핑몰 서버 점검」의 **id 를 정확히** 넣어 `set_schedule_alarm` 을 불렀다 — 꼭 같은 이름 · id 만으로는 막지 못한다. 운영이었다면 새 예약 없이 기존 예약을 아주 긴급으로 바꿨다. 그래서 이미 있는 예약을 바꾸기 전에는 늘 곁의 판정을 거친다(`confirmChange`, lib/alarms.js): 「이 말이 이 예약의 세기만 바꾸라는 것인가, 새로 할 일을 말하는 것인가」를 스킬 `alarm-level` 의 기준(`prompts/change-*.md` — 할 일을 말하면 이름이 비슷해도 새 일, 애매하면 새 일)으로 읽어 첫 토큰 확률(`lib/decide.js choose` — 로그 확률을 주지 않는 모델은 JSON 답)이 「바꾸기」 `changeMin`(0.8) 이상일 때만 바꾼다. 「새 일」 · 문턱 미만 · 판정 없음(오류 · 4초 초과)은 바꾸지 않고 예약 도구만 두고 다시 읽는다. 라우터가 예약을 가리키지 않았을 때 쓰는 이 대화의 예약도 같은 판정을 거친다. 바꾸지 않게 된 바꾸기에는 라우터의 「바꿀게요」를 내지 않고 「확실하지 않아 아무것도 바꾸지 않았어요」라고 말한다. 판정 한 번(로그 확률 1 토큰)이 바꾸기마다 더해진다.
  - **고르지 않은 안:** 정확 일치를 더 엄하게(id 는 받지 않고 이름만) — 4회차의 라우터는 목록의 id 를 그대로 옮겼고, 이름으로 가리킨 같은 잘못도 막지 못한다. 바꾸기 전에 늘 사람에게 묻기 — 말로 바꾸라고 한 사람에게 다시 묻는 것이 이번 피드백이 싫어한 것.
- **5회차(54/60, 잘못 바꿈 0, main 35/48)에서 남은 것과 고친 것:**
  - 「노트 정리 알림은 다시 보통으로 돌려 줘」 3/3 바뀌지 않음 — 확인이 엄했던 것이 아니라, 라우터가 예약 목록 줄을 그대로 옮긴 「9f3a2c71 노트 정리」를 `scheduleByArg` 가 받지 않아 확인까지 가지도 못했다(그래서 `[alarm] change` 줄도 없었다 — 그 줄은 운영의 turn 에서만 찍혀 eval 에는 없었음). 「id 앞 8자리 이름」 꼴은 그 id 의 시작과 이름이 같은 예약의 것일 때만 받는다. 판정의 기록 줄은 `confirmChange` 안으로 옮겨 eval 에도 찍힌다(점수 · 문턱 · 읽은 방식). 판정 입력에 그 예약의 지금 세기와 라우터가 읽은 바꿀 세기를 더하고, 기준 글에 「할 일의 내용 없이 알림 방식 · 세기만 말하면 바꾸기」를 적었다. 문턱 0.8 은 그대로 — 점수를 본 뒤 정한다.
  - 영어 「every morning at 9 … urgent」 2/3 — 확인은 새 일로 맞게 봤지만, 다시 읽기가 6초 첫 물음 + 20초 재물음을 다 쓰고 답이 없었다(첫 라우팅도 25초). 다시 읽기는 라우터가 이미 오래 생각한 말에 대한 것이라, 6초 첫 물음 없이 한 번에 30초 · 토큰 상한 4,000(`REASK` — `routeTurn` 의 `limitMs` · `tokens` · `retry: false`)으로 묻는다. 시간이 넘으면 다시 묻지 않고 아무것도 바꾸지 않는다.
- 라우터가 예약 대신 DELEGATE 하면: 에이전트(deepagents)에는 Lite 예약을 만드는 도구가 없다(확인 — Lite MCP · deepagents 소스에 없음). 그래서 그 길에서 등급이 사라지는 일은 없지만 예약 자체가 생기지 않는다. 그것이 이 change 의 회귀인지는 `live.mjs --baseline`(이 change 의 라우터 추가분 — `alarm` · `set_schedule_alarm` · 예약 목록 줄 · 다듬은 설명 · 판정 보기 — 을 뺀 origin/main 의 라우터 요청)으로 같은 사례를 견준다.
- 말에서 세기를 읽는 것은 모델이다(정규식 · 낱말 목록 없음). 실제 라우터 모델이 읽는지는 평가 사례 `server/eval/alarmSpoken`(새 루틴 · 스킬 임무에 말함 · 말하지 않음 · 바꿈 · 바꾸기 아님, 한국어 · 영어)로 잰다 — 오케스트레이터가 실제 모델로 돌린다.

**선택하지 않은 안:** 판정의 문턱을 낮추거나 「사람이 말했다」 보기를 더하기 — 판정은 예약이 만들어진 뒤 따로 한 번 더 모델을 부르는 길이라, 예약을 만드는 라우터가 이미 읽은 말을 다시 읽게 된다(느리고 어긋날 수 있음). 예약 뒤에 사람에게 늘 세기를 묻기 — 말로 정한 사람에게 다시 묻는 것이 이번 피드백이 싫어한 것. 말에 든 낱말로 세기를 정하기 — 저장소 규칙(뜻은 모델이 읽음).

### 5. 사람마다 선택은 그 휴대폰에

울리는 것은 안드로이드 앱뿐이라 선택을 앱의 「서버 · 알람 설정」 › 「알림 등급」에 둔다. 기본은 아주 긴급 「그래도 울리기」 · 아주 긴급 · 상황 단서 「알림만」 · 보통 「소리 내기」 · 참고 「목록에만」이고, 그 휴대폰에만 남는다.

**선택하지 않은 안:** 서버의 사람 설정 — 웹 · 데스크톱은 표시만 하므로 쓸 곳이 없다. 휴대폰이 여러 대면 휴대폰마다 다르게 두는 편이 자연스럽다.

## 그림

### 구조

```mermaid
classDiagram
  class noticeLevels["server lib/noticeLevels.js"] {
    URGENCIES urgencyOf(v) levelOfType(type)
    keepLevel(id, level, tenant) dropLevel(id, tenant)
    levelsOf(ids, tenant) withLevels(list, kept)
  }
  class pro_notice_levels {
    <<table>>
    notification_id text
    tenant_id text
    level text
  }
  class notify["server lib/notify.js"] {
    notifyUser(userId, notice with level)
    listFor(me) with level
  }
  class alarms["server lib/alarms.js"] {
    LEVELS alarmOf(s) urgencyOfRoutine(s)
    setAlarm(level) levelOf(p) chipFor(level, changed)
    saidLevel(v) afterSchedule(said) changeAlarm(level) confirmChange(text, task)
  }
  class missions["server lib/missions.js"] {
    runPromptSchedule() level to notifyUser
  }
  class awareness["server lib/awareness.js"] {
    levelOfClue(c) · addClues() level
  }
  class androidAlarm["src/androidAlarm.js"] {
    fromPhone(n) · ringsHere(n) · raisePending(list) · notifyPending(list)
  }
  class NoticePolicy["android Notices.kt"] {
    decide(level, settings, dnd, front)
    decideNotice(level, settings, front) decideClue(settings, dnd)
    NoticeStore settings · first(id)
    NoticeNotifier post(notice, loud)
  }
  class Router["server lib/agent.js 라우터 도구"] {
    schedule_task(alarm) set_schedule_alarm(schedule, level)
    settleAlarmTool(routed, list, reask, confirm, recent) scheduleByArg(list, arg)
    routeTurn(only)
  }
  class Bridge["android MainActivity.Bridge"] {
    raiseAlarm(json) notifyNotice(json)
  }
  class AwarenessService["android AwarenessService"] {
    raiseUrgent(clue) when urgency high
  }
  notify --> noticeLevels
  noticeLevels --> pro_notice_levels
  missions --> alarms
  Router --> alarms
  missions --> notify
  awareness --> notify
  androidAlarm ..> Bridge
  Bridge --> NoticePolicy
  AwarenessService --> NoticePolicy
```

### 흐름

```mermaid
sequenceDiagram
  participant R as 루틴 실행 · 상황 단서
  participant N as notify (BFF)
  participant T as notifications · pro_notice_levels
  participant W as 앱 안 Lite 페이지
  participant A as 앱 (Bridge · NoticePolicy)
  R->>N: notifyUser({type, …, level})
  N->>T: (보통이 아니면) 등급 행 먼저, 그다음 알림 행
  alt pro_notice_levels 가 없음(SQL 093 전)
    N-->>N: 등급 행 없이 알림 행만 · 5분 뒤 다시 찾음 — 모두 보통으로 읽힘
  end
  W->>N: GET /api/notifications
  N-->>W: [{…, level}]
  loop 알림마다 (한 페이지에서 한 번)
    alt 「상황」 카드(종류 awareness) — 등급과 상관없이
      W-->>W: 넘기지 않음(휴대폰이 판단한 자리에서 이미 알림)
    else 아주 긴급(alarm_strong · level urgent)
      W->>A: raiseAlarm({…, level:'strong'})
      A-->>W: ring · ringing · answered · notified(방해 금지 + 「알림만」 → 소리 나는 알림 하나)
    else 보통 · 참고
      alt 앱에 notifyNotice 가 없음(옛 앱)
        W-->>W: 넘기지 않음(예전과 같음)
      else
        W->>A: notifyNotice({…, level: normal · info})
        A-->>W: seen(전에 받음) · loud · quiet · none
      end
    end
  end
  Note over A: 상황 단서: 급함이 notifyUrgency 이상이면 알림, 높음이고 「울리기」면 강력 알람도(raiseUrgent · decideClue)
```

### 흐름 — 말로 정한 등급 (결정 6)

```mermaid
sequenceDiagram
  participant P as 사람(채팅 · 음성)
  participant R as 앞단 라우터 모델
  participant B as BFF (agent.js · alarms.js)
  participant J as 판정 모델(스킬 alarm-level)
  participant D as pro_schedules
  P->>R: 「매일 9시에 서버 점검하고 문제 있으면 긴급으로 알려 줘」
  R->>B: schedule_task({…, alarm: urgent})
  B->>D: 예약(루틴 · 스킬 주기 임무)
  alt alarm 이 있음(사람이 말함)
    B->>D: state.alarm = strong (saidLevel)
    B-->>P: 「예약됨」 · 「강력 알람 · 받을 때까지 울려요」 칩 — 판정 · 묻기 없음
  else alarm 이 없음
    B->>J: 사람의 말 · 루틴 → 강력 · 묻기 · 보통 · 참고
    J-->>B: 확률
    B-->>P: 칩 또는 묻기 칩(예전과 같음)
  end
  P->>R: 「그 알림은 참고로만 받을래」
  R->>B: set_schedule_alarm({schedule, level: info})
  alt 그 사람의 루틴 · 스킬 임무
    B->>D: state.alarm = info (changeAlarm)
    B-->>P: 「참고로 바꿨어요 · …」 칩
  else 프로세스 예약
    B-->>P: 「알림 등급이 따로 없어요」(바꾸지 않음)
  end
```

### 배포

```mermaid
flowchart LR
  subgraph Phone[안드로이드 앱 · APK]
    B[Bridge raiseAlarm · notifyNotice]
    P[NoticePolicy · NoticeStore]
  end
  subgraph Lite[Lite BFF · 웹 번들]
    NL[noticeLevels]
  end
  subgraph DB[운영 Supabase]
    NT[(notifications — 그대로)]
    PL[(pro_notice_levels — 093 새로)]
  end
  B --> P
  NL --> PL
  NL --> NT
```

새 서비스 · 파드 · 환경 변수는 없다. 운영 SQL 093 하나(더하기만, 여러 번 돌려도 됨, RLS 켬 · anon/authenticated 권한 없음).

## 여러 사용자 · 여러 대일 때

- 등급은 DB(공유 저장소)에 있고 회사(tenant)로 나뉜다. 앱 서버를 늘려도 결과가 같다. 알림 목록마다 질의 한 번(id 목록 30개 이하)이 더해진다.
- 사람마다 선택과 「알린 id」 기억은 그 휴대폰에 있다(서버 상태 없음).
- 한 사람에게 아주 긴급이 몰리는 것은 만드는 쪽이 막는다. 루틴은 사람이 정한 세기, 단서는 서버의 한 시간 상한(`server.maxPerHour`)을 그대로 쓴다.

## Risks / Trade-offs

- 앱이 닫혀 있으면(프로세스 없음) 보통 알림도 오지 않는다 — FCM 전까지의 한계(강력 알람과 같음).
- 상황 단서의 급함 높음이 곧 있을 약속에도 붙을 수 있다. 그래서 울림은 사람이 켤 때만 한다(기본 알림만). 판단 기준은 스킬 `awareness-clue` 에 있어 회사가 고친다.
- 웹 푸시: 참고는 푸시하지 않고, 아주 긴급은 만질 때까지 화면에 남는다. 등급은 푸시를 보낼 때 한 번 더 읽는다(30개 이하 id). 등급 행을 알림 행보다 먼저 쓰므로 피드가 등급 없이 읽는 틈이 없다. 다만 `notifyUser` 를 거치지 않고 다른 곳(process-gpt 본판 · 트리거)이 쓴 알림은 모두 보통이다.
- 아카이브할 때 기존 스펙의 머리말 두 곳을 고친다: `strong-alarm` Purpose 의 「새 테이블 · SQL 은 없다」(이제 093), `mobile-push` Purpose 의 「행이 생기면 푸시」(참고는 빼고).
- 다른 기기에서 처리한 보통 알림도 이 휴대폰의 알림 창에는 남는다(범위 밖 — FCM 과 함께).
- `pro_notice_levels` 행은 알림 행이 지워져도 남는다(작은 행 · 회사로 나뉨). 알림 행 쓰기가 실패하면 먼저 남긴 등급 행을 지운다. 정리는 후속 change 후보 `notice-levels-cleanup`(알림 정리와 함께 — 알림 행이 없는 등급 행 지우기). 한 번만 쓰는 알림이 건너뛰어진 때의 등급 행은 이번에 바로 지운다.
- 같은 안드로이드 · 웹 파일을 고치는 열린 PR 들(#299 · #307 · android-nav-direct-route · android-release-publish · 같은 녹화의 세 change)과 병합 순서에 따라 충돌을 풀어야 한다. 운영 SQL 번호 093 은 열린 change 들의 088~090(그리고 nav-direct-route 가 쓸 수 있는 091 · 092)을 피했다.

## 결과

- 서버 단위: `noticeLevels.test.js` 8/8(등급 저장 · 테이블 없을 때와 5분 뒤 다시 · 등급 행을 먼저 쓰기 · 만든 쪽 · 참고 칩 · 앱에 넘기기(상황 카드는 넘기지 않음) · 웹 푸시), `alarms.test.js`(등급 셋 · 참고 판정), `androidAlarm` · `awareness` · `i18n-dictionary` 함께 30/30(급함 낮은 단서 = 참고는 푸시하지 않음 — `pushable`). 로컬 DB 에서 `notifyUser` 를 직접 불러 등급 행 먼저 · 건너뛰면 지움 · 남는 행 0 을 확인.
- 앱 JVM: `NoticePolicyTest` 7/7(`notifyNotice` 는 아주 긴급에 「bad」 포함, + 기존 48/48 — 모두 55/55).
- 화면(Playwright): `e2e/tests/feature/notice-levels.spec.js` NL-F-01a · b · c · 02, 피드백 재작업 `e2e/tests/feature/notice-levels-spoken.spec.js` F-NL-S-01~04 4/4(가짜 라우터가 실제 모델의 읽기를 대신함 — 말한 긴급 · 말로 참고 · 스킬 주기 임무 · 프로세스 예약 400 · 찾지 못함).
- 피드백 재작업 단위: `noticeLevels.test.js` NL-S-01~04(말한 등급 · 판정 안 함 · 바꾸기 · 프로세스 예약), `alarms.test.js` setAlarm(프로세스 예약 400), `alarmSpoken.test.js` NL-S-05~07(라우터 도구의 꼴 · 인자) — 서버 단위 모두 34/34 + 3/3.
- 실제 모델 평가(오케스트레이터 — 회사 게이트웨이 frentis-ai-model): **6회차 통과 — 60/60, 잘못 바꿈 0, FALLBACK 0**(main 의 라우터 36/48 · FALLBACK 15). 최종 결과 `openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval.json` · `alarm-spoken-eval-baseline.json`, 회차별 `-r1`~`-r5`. 곁의 판정 점수는 새 일 0.00 · 0.08 · 0.11(no), 진짜 바꾸기 0.99~1.00(yes)으로 문턱 0.8 과 멀리 갈린다.

| 회차 | 이 change | 잘못 바꿈 | main(도구 고르기) | 무엇을 고쳤나(그 회차 뒤) |
|---|---|---|---|---|
| 1 (17 × 2) | 26/34 | — | — | 두 도구의 경계를 설명에 · 「도구가 필요한가」 보기 · 기준선 비교(`--baseline`) |
| 2 (17 × 2) | 28/34 | — | 20/26 | 두 번째 물음의 토큰 상한 4,000 · 상한에서 잘린 답은 라우터 실패 |
| 3 (17 × 3) | 47/51 | — | 33/39 | 없는 예약의 바꾸기 → 예약 도구만 두고 다시 읽기(`settleAlarmTool`) |
| 4 (17 × 3) | 48/51 | (3 — 셈 전) | 32/39 | 바꾸기 전 곁의 판정(`confirmChange`, changeMin 0.8) · 사례 20 · 잘못 바꿈 따로 셈 |
| 5 (20 × 3) | 54/60 | 0 | 35/48 | 「id 앞 8자리 이름」 꼴 · 판정 입력에 지금 세기 · 바꿀 세기 · 다시 읽기는 한 번에 30초 |
| **6 (20 × 3)** | **60/60** · FALLBACK 0 | **0** | 36/48 · FALLBACK 15 | — (통과) |

  - 응답 시간: 6회차에서 가장 오래 걸린 것은 영어 「every morning at 9 … urgent」 — 첫 라우팅 21.4초 → 곁의 판정(1 토큰) → 다시 읽기 10.1초, 합쳐 약 32초. 이론상 최악은 첫 라우팅 26초(6 + 20) + 판정 4초 + 다시 읽기 30초(`REASK`) ≈ 60초이고, 그 경우에도 기존 예약은 바꾸지 않는다(시간이 넘으면 아무것도 바꾸지 않음).
- 실제 모델 평가 사례: `server/eval/alarmSpoken/cases.json` 20개 · `live.mjs`(`--baseline` — origin/main 의 라우터 요청) — 오케스트레이터가 돌림. 결과 `openspec/specs/strong-alarm/e2e/results/`: 1회차 `alarm-spoken-eval-r1.json`(26/34), 2회차 `alarm-spoken-eval-r2.json`(28/34) · `alarm-spoken-eval-baseline-r2.json`(main 20/26), 다음 실행은 `alarm-spoken-eval.json` · `alarm-spoken-eval-baseline.json`. **2회차 뒤 고친 것(두 번째 물음의 토큰 상한 · 설명)은 아직 실제 모델로 다시 재지 않았다** — 합격 기준은 스펙 NL-S(사례마다 3회, main 이 맞힌 사례를 틀리는 일 0).
- 에뮬레이터: NL-E-00(아주 긴급 루틴 → 알람 화면 · 「받음」) · 01(설정 「알림 등급」) · 02(앱이 뒤에 있을 때 보통 알림 · 참고는 없음 · Home 꼬리표) — `openspec/specs/android-app/e2e/README.md`.
- 운영 SQL 093: 로컬 DB 에 두 번 돌리고 검증 SQL 통과.
