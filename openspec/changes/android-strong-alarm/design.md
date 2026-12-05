# ADR: 안드로이드 앱 — Lite 웹을 감싸고 설정은 데스크톱 앱 방식을 따르며, 루틴 알림은 「강력 알람」으로 받을 때까지 울린다

- 상태: 제안 · 2026-12-05
- 결정 기록: 작업 보드 M-1205-02 설계 판단(위임 판단 — process-gpt `docs/decisions/2026-12.md` 반영 대기)
- 스펙: `android-app`(새) 「서버는 회사 이름만 넣어도 고른다」 · 「웹과 앱은 다리로 알람을 주고받는다」, `strong-alarm`(새) 「루틴마다 알림 세기가 있다」 · 「세기는 모델이 사람 말에서 읽고, 애매하면 묻는다」 · 「강력 알람은 받을 때까지 울린다」
- 설계 노트: `docs/android-app/design.md`(2026-12-05 절)
- PR: uengine-oss/process-gpt-lite(feat/android-strong-alarm)
- 작업 보드: M-1205-02

## Context

저장소에는 `android/` 뼈대(첫 공개 때 만든 WebView 래퍼, `org.uengine.pgptpro` 0.1.0)가 있었다. 서버 주소 칸 하나와 접근 암호 칸만 있었고, 주소는 `https://` 를 붙이는 것 말고는 읽지 않았다. 데스크톱 앱(`desktop/`, Electron)은 그 사이 서버 고르기를 다듬었다. 회사 이름만 넣어도 `<회사>.process-gpt.io` 로 읽고, 주소창에서 복사한 페이지 주소는 앱의 기준 주소로 줄이고, 연결 전에 `/api/config` 로 그 주소에 Lite 가 있는지 확인하며, 최근 서버 목록을 둔다(`desktop/src/server.js` · `settings.js` · `pages/setup.*`).

2026-12-05 요청(작업 보드 M-1205-02): 「프로세스.지피티 라이트의 웹을 포장한 안드로이드 앱을 만들자. 설정부는 일렉트론 버전을 참고한다. 특이할 점은 강력알람 기능을 탑재하여 받을때까지 울리는 알람을 설정할 수 있다. 주로 주식 급락 상황등을 예시로 들 수 있고 말로 강력한 알람이라고 언급하거나 되물어서 상황별 알람의 수준을 정할 수 있도록 유도해준다」.

Lite 에는 이미 다음이 있다.
- 루틴(예약 작업) `pro_schedules`(jsonb `state`). 채팅의 라우터가 `schedule_task` 로 만들고(`lib/agent.js`), 돌린 결과는 `lib/missions.js runPromptSchedule` 이 채팅과 알림 행으로 알린다.
- 알림 행 = process-gpt 의 `notifications` 테이블. Home 카드와 웹 푸시(`lib/notify.js feedOnce → lib/webpush.js`)가 같은 행을 읽는다. Home 카드를 치우면(`POST /api/notifications/:id/dismiss`) 행이 확인됨으로 바뀐다.
- 판정 모델 `lib/judge.js`(보기 몇 개 중 하나의 확률), 회사가 바꿀 수 있는 스킬 팩 `lib/skillPack.js`.

## Goals / Non-Goals

**Goals:**
- 안드로이드 앱의 설정을 데스크톱 앱과 같게 한다: 같은 입력은 두 앱에서 같은 서버로 간다(같은 시험 사례).
- 루틴마다 알림 세기(보통 · 강력)를 둔다. 강력 알람은 휴대폰에서 잠금 화면 위로 화면 가득 뜨고, 「받음」을 누를 때까지 울린다. 「N분 뒤 다시」로 미룰 수 있다.
- 세기는 사람 말의 뜻으로 정한다. 「강력한 알람으로」라고 하면 강력, 놓치면 손해가 큰데 말하지 않았으면 채팅에서 되묻고, 그 밖은 보통. 정규식 · 낱말 목록을 쓰지 않는다.
- 「받음」은 서버까지 간다. 그 알림은 다른 기기와 Home 에서도 처리된 것으로 보인다.
- 새 테이블 · SQL 없이 한다.

**Non-Goals:**
- 앱을 닫아 둔 휴대폰까지 서버가 깨우는 푸시(FCM). Firebase 프로젝트 · `google-services.json` · 서명이 필요해 사람 몫이다(남은 일).
- APK 릴리스 · 스토어 등록 · 서명 키. 실제 주식 시세 연동 · 매매.
- 아이폰 앱.

## Decisions

### 1. 앱은 웹을 감싼다 — 기능은 웹 그대로, 앱은 웹이 못 하는 것만 더한다
화면 · 로그인 · 채팅 · 루틴은 모두 서버의 웹이다(WebView). 앱이 더하는 것은 파일 올리기 · 마이크 · 카메라 · 뒤로 가기 · 당겨서 새로 고침 · 접근 암호, 그리고 `window.AndroidBridge` 의 강력 알람이다. 웹이 바뀌면 앱을 다시 낼 필요가 없다. 앱 이름은 「Process GPT Lite」, 패키지 이름은 그대로(`org.uengine.pgptpro` — 설치된 앱의 데이터와 이어지게).

### 2. 서버 고르기는 데스크톱 앱의 규칙을 그대로 옮긴다
`ServerAddress.kt` 는 `desktop/src/server.js` 의 `normalize` · `candidates` · `check` 를 옮긴 것이다. 회사 이름만(「acme」 → `https://acme.process-gpt.io`), 반쯤 친 스킴(「https//」 · 「http;//」), 빈칸, 주소창에서 복사한 페이지 주소(…/lite/chat/c/…), `.process-gpt` 만 친 것을 같은 서버로 읽는다. 맨 회사 도메인이면 `/lite` 도 시도하고, `/api/config` 에 Lite 의 표시(`demoLogin` · `vault` · `googleLogin`)가 있어야 저장한다. 실패는 「주소 없음 · 연결 안 됨 · 접근 암호 · Lite 아님」으로 나눠 말한다. 시험(`ServerAddressTest`)은 데스크톱 시험(`desktop/test/server.test.js`)의 사례를 그대로 쓴다. 최근 서버 5개를 칩으로 둔다.

### 3. 세기는 루틴의 `state.alarm` 에 둔다 — 새 테이블 없음
`pro_schedules.state.alarm = 'strong'`, 없으면 보통. 강력 루틴이 알릴 것이 있는 실행(알림 루틴이든, 변화가 있을 때만 알리는 감시 루틴이든)은 알림 행의 종류를 `alarm_strong` 으로 쓴다(`lib/missions.js`). 페이지에서 「지금 한 번 실행」한 시험 실행은 울리지 않는다. 받음은 기존의 알림 치우기(`dismiss`)다.

### 4. 세기는 모델이 읽는다 — 스킬 `alarm-level` + 판정, 애매하면 묻는 칩
루틴이 채팅에서 만들어진 뒤(「예약됨」 칩 다음) `lib/alarms.js afterSchedule` 가 판정 모델에 묻는다. 보기는 셋이다: 강력(사람이 그렇게 원했다) · 묻기(놓치면 돈 · 안전 · 서비스 중단 같은 큰 손해가 나고 급한데, 세기를 말하지 않았다) · 보통. 기준은 코드가 아니라 스킬 `skills/alarm-level/prompts/judge.md` 에 뜻과 예로 적고, 회사가 자기 스킬 폴더에 같은 이름으로 두면 그것을 쓴다. 강력의 확률이 0.7 이상이면 강력으로 정하고 「강력 알람 · 받을 때까지 울려요」 칩을, 강력 + 묻기가 0.6 이상이면 「이 알림, 받을 때까지 울리는 강력 알람으로 할까요?」 칩에 「강력 알람으로」 · 「보통 알림으로」 단추를 단다. 판정을 못 받으면(판정 서버 · 모델 없음, 오류) 보통이고 아무 말도 하지 않는다. 루틴 화면의 「강력 알람」 스위치로 언제든 바꾼다.

### 5. 알람을 앱에 전하는 길(첫 판): 페이지가 알림 행을 읽고 다리로 넘긴다
페이지는 Home 의 알림을 읽을 때(처음 · 실시간 신호 · 앞으로 올 때) `alarm_strong` 행을 `AndroidBridge.raiseAlarm(JSON)` 으로 넘긴다(한 페이지에서 한 번). 앱은 받은 적 · 울리는 중인 id 는 다시 울리지 않는다. 「받음」을 누르면 앱이 id 를 「아직 안 보낸 받음」에 쌓고, 페이지가 앞으로 오거나 앱이 신호(`pgl:alarm-acked`)를 보내면 `takeAcked()` 로 가져가 서버에 치우기를 보낸다. 앱은 로그인 토큰을 갖지 않는다 — 서버에 말하는 것은 언제나 로그인한 페이지다. 웹 푸시가 있는 브라우저 · 설치형 웹 앱에서는 강력 알람 알림이 화면에 남아 있게(`requireInteraction`) 보낸다.

### 6. 받을 때까지 울리기: 포그라운드 서비스 + 전체 화면 알림 + 알람 소리
`AlarmService`(포그라운드 서비스, 종류 mediaPlayback)가 알람 소리를 알람 스트림에서 되풀이하고(무음 모드 스위치에 막히지 않음, 울리는 동안 알람 음량을 80% 이상으로 올렸다가 되돌림), 진동을 되풀이하며, 알림(분류 alarm, 전체 화면 인텐트)을 띄운다. `AlarmActivity` 는 잠금 화면 위에서 화면을 켜고 「받음」 · 「N분 뒤 다시」 · 「받음 · 앱에서 보기」를 보인다. 뒤로 가기로는 닫히지 않는다. 아무도 받지 않으면 10분 울린 뒤 「다시 알림」 시간만큼 쉬었다가 다시 울린다 — 받을 때까지 이를 되풀이한다.

### 7. 다시 알림 · 뒤에서 시작: 알람 시계 알람
「N분 뒤 다시」(3 · 5 · 10분, 기본 5)는 `AlarmManager.setAlarmClock` 으로 잡는다(잠든 휴대폰도 깨움). 정확한 알람 권한이 없으면 덜 정확한 깨우기로 대신한다. 페이지가 뒤에 있을 때 안드로이드가 서비스 시작을 거절하면, 1초 뒤 알람 시계 알람으로 시작하고(알람 수신자는 시작할 수 있음), 그 권한도 없으면 전체 화면 알림만 띄워 알람 화면이 서비스를 켠다. 휴대폰을 다시 켜면 쉬는 알람의 깨우기를 다시 잡는다.

### 8. 설정 화면에 강력 알람이 필요한 것을 보인다
알림 허용 · 잠금 화면 위 알람 화면 · 정확한 시각 알람 · 배터리 제한 없음(권장)을 ✓ 로 보이고, 안 된 것은 「켜기」로 그 시스템 화면을 연다. 「다시 알림」 시간과 「시험 알람 (5초 뒤)」(서버 없이 이 휴대폰에서만 — 화면을 잠그고 확인)을 둔다. 웹 설정에는 앱 안에서만 「강력 알람 시험」(서버가 알림 행을 써서 다리까지 한 바퀴)과 「앱 알람 설정 열기」가 있다.

## 고르지 않은 안

| 안 | 버린 까닭 |
|---|---|
| 처음부터 FCM 데이터 메시지로 깨우기 | Firebase 프로젝트 · `google-services.json` · 서명된 앱 · 서버 키가 필요하다(사람 몫). 받을 때까지 울리기 · 받음 · 다시 알림은 전하는 길과 상관없이 같으므로, 첫 판은 페이지 다리로 내고 FCM 은 같은 `AlarmService.raise` 를 부르는 수신기 하나로 붙인다. |
| 「강력」 · 「알람」 · 「급락」 같은 낱말로 세기 정하기 | 저장소 규칙(사람 말의 뜻은 모델이 판단)에 어긋나고, 「조용히 알려 줘, 급락이어도」 같은 말을 틀리게 읽는다. |
| 새 테이블 `pro_alarms` | 루틴마다 값 하나와 알림 행의 종류면 된다. 운영 SQL 이 필요 없다. |
| 앱이 서버 API 를 직접 불러 받음 보내기 | 앱이 로그인 토큰을 따로 가져야 하고(갱신 · 보관 · 권한 경계가 늘어남), 페이지가 이미 로그인해 있다. |
| WorkManager 주기 확인 | 가장 짧은 주기가 15분이라 급락 알림에는 늦다. |

## 그림

### 구조

```mermaid
classDiagram
    direction LR
    class SetupActivity {
      <<module>>
      서버 고르기(데스크톱 방식)
      강력 알람: 필요한 것 · 다시 알림 · 시험
    }
    class ServerAddress {
      <<module>>
      normalize(raw)
      candidates(raw)
      check(raw, fetch) Result
    }
    class MainActivity {
      <<module>>
      WebView
      AndroidBridge.raiseAlarm(json)
      AndroidBridge.takeAcked()
      AndroidBridge.alarmSupport()
      AndroidBridge.openAlarmSettings()
    }
    class AlarmService {
      <<module>>
      raise(alarm) ring|ringing|answered
      알람 소리 · 진동 · 전체 화면 알림
      ANSWER · SNOOZE · WAKE
    }
    class AlarmActivity {
      <<module>>
      잠금 화면 위 · 받음 · N분 뒤 다시
    }
    class AlarmReceiver {
      <<module>>
      깨우기 · 다시 켜짐
    }
    class AlarmStore {
      <<module>>
      active · answered · unsent
      snoozeMinutes
    }
    class AlarmPolicy {
      <<module>>
      decide · snoozeAt · restAt
    }
    class androidAlarm_js {
      <<module>>
      raisePending(list)
      syncAcked(api)
      watchAcks(api)
    }
    class alarms_js {
      <<module>>
      decideAlarm(text, name, prompt)
      afterSchedule(s, text)
      setAlarm(user, id, level)
      alarmOf(s)
    }
    class skill_alarm_level {
      <<module>>
      prompts/judge.md · question.md · option-*.md
      rules.json strongMin · askMin
    }
    class pro_schedules {
      <<table>>
      state.alarm = 'strong'
    }
    class notifications {
      <<table>>
      type = 'alarm_strong'
      is_checked
    }
    SetupActivity --> ServerAddress
    SetupActivity --> AlarmStore
    MainActivity --> AlarmService : raise
    AlarmService --> AlarmStore
    AlarmService --> AlarmPolicy
    AlarmService --> AlarmActivity : 전체 화면 인텐트
    AlarmReceiver --> AlarmService : WAKE
    AlarmActivity --> AlarmService : ANSWER · SNOOZE
    androidAlarm_js --> MainActivity : window.AndroidBridge
    androidAlarm_js --> notifications : GET · dismiss
    alarms_js --> skill_alarm_level
    alarms_js --> pro_schedules
    alarms_js ..> notifications : missions.js 가 alarm_strong 행
```

### 흐름 — 세기 정하기

```mermaid
sequenceDiagram
    actor P as 사람
    participant W as 웹(채팅)
    participant A as lib/agent.js
    participant L as lib/alarms.js
    participant J as lib/judge.js(판정 모델)
    participant D as pro_schedules
    P->>W: 「삼성전자 5% 넘게 떨어지면 받을 때까지 울리게 알려 줘」
    W->>A: 채팅 한 턴
    A->>D: schedule_task → 루틴 만들기
    A-->>W: 칩 「예약됨 · …」
    A-)L: afterSchedule(루틴, 사람 말) (턴은 기다리지 않음)
    L->>J: 기준(스킬 alarm-level) + 사람 말 + 루틴 → 강력 · 묻기 · 보통의 확률
    alt 강력 ≥ 0.7
        L->>D: state.alarm = 'strong'
        L-->>W: 칩 「강력 알람 · 받을 때까지 울려요」
    else 강력 + 묻기 ≥ 0.6
        L-->>W: 칩 「강력 알람으로 할까요?」 [강력 알람으로] [보통 알림으로]
        P->>W: 「강력 알람으로」
        W->>D: POST /api/schedules/:id/alarm {level:'strong'}
    else 보통 · 판정 없음 · 오류
        Note over L,W: 아무 말 없음(보통)
    end
```

### 흐름 — 울리고 받기

```mermaid
sequenceDiagram
    participant M as lib/missions.js
    participant N as notifications
    participant W as 웹(앱 안 WebView)
    participant B as AndroidBridge
    participant S as AlarmService
    participant U as AlarmActivity
    actor P as 사람
    M->>N: 강력 루틴의 알릴 것 → alarm_strong 행
    N-->>W: 실시간 신호 → GET /api/notifications
    W->>B: raiseAlarm({id, title, text, url})
    B->>S: raise → 이미 받음 · 울리는 중이면 그만
    alt 앞에서 · 시작 허용
        S->>S: 포그라운드 서비스 · 알람 소리 · 진동
    else 뒤에서 시작 거절
        S->>S: 1초 뒤 알람 시계 알람 → AlarmReceiver → 서비스
        Note over S: 정확한 알람 권한도 없으면 전체 화면 알림만 → 알람 화면이 서비스를 켬
    end
    S->>U: 전체 화면 인텐트(잠금 화면 위, 화면 켬)
    alt 받음
        P->>U: 받음
        U->>S: ANSWER → 소리 · 진동 멈춤, id 를 「안 보낸 받음」에
        W->>B: takeAcked() (앞으로 올 때 · pgl:alarm-acked)
        W->>N: POST /api/notifications/:id/dismiss
    else N분 뒤 다시
        P->>U: N분 뒤 다시
        U->>S: SNOOZE → 쉬고 setAlarmClock(N분 뒤) → 다시 울림
    else 10분 동안 아무도 받지 않음
        S->>S: 쉬고 「다시 알림」 시간 뒤 다시 울림(받을 때까지)
    end
```

### 배포

서버 쪽 배포는 바뀌지 않는다(같은 서버 이미지, 새 환경 변수 · 테이블 없음). 새로 생기는 것은 휴대폰의 앱이다.

```mermaid
flowchart LR
    subgraph Phone[안드로이드 휴대폰]
      App[Process GPT Lite 앱<br/>SetupActivity · AlarmService · AlarmActivity]
      WV[WebView — Lite 웹]
      App --- WV
    end
    subgraph Server[Lite 서버 파드]
      BFF[server/index.js · lib/alarms.js · lib/missions.js]
    end
    subgraph DB[Supabase Postgres]
      T1[(pro_schedules.state)]
      T2[(notifications)]
    end
    LLM[판정 모델 — judge 서버 또는 LLM]
    WV -- HTTPS /api --> BFF
    BFF --> T1
    BFF --> T2
    BFF --> LLM
    FCM[(FCM — 남은 일)] -. 앱이 꺼져 있을 때 .-> App
```

## 사용자와 서버가 여러 개일 때

- 상태는 모두 데이터베이스(루틴의 `state`, 알림 행)에 있어 서버가 여러 대여도 같다. 앱의 상태(울리는 중 · 받음 · 안 보낸 받음)는 그 휴대폰에만 있다.
- 한 사람의 휴대폰이 둘이면 둘 다 울린다. 한쪽에서 받으면 서버의 행이 치워져, 다른 쪽은 다음에 알림을 읽을 때 새로 울리지 않는다. 이미 울리고 있는 다른 휴대폰은 그 자리에서 받아야 멈춘다(한계 — FCM 이 붙으면 「받음」 신호로 멈추게 한다).
- 다른 사람의 루틴 세기는 바꿀 수 없다(`setAlarm` 은 자기 루틴만, 아니면 404).

## Risks / Trade-offs

- **앱이 완전히 꺼져 있으면 울리지 않는다**: 첫 판은 페이지가 알림을 읽어야 울린다. 앱을 쓰다 내려 둔 동안은 WebView 가 살아 있어 울리지만, 안드로이드가 앱을 정리하면 다음에 열 때 울린다. → FCM(남은 일).
- **스토어 정책**: 전체 화면 알림(`USE_FULL_SCREEN_INTENT`) · 정확한 알람(`SCHEDULE_EXACT_ALARM`)은 Play 에서 알람 앱에 허용되는 권한이라, 등록할 때 용도 설명이 필요하다. 앱 밖 설치(디버그 APK)에는 상관없다.
- **알람 음량을 올린다**: 울리는 동안만 올리고 멈추면 되돌린다.
- **판정이 틀리면**: 강력을 잘못 고르면 사람을 방해하므로 기준은 「애매하면 보통」이고, 칩과 루틴 화면에서 바로 되돌린다.
- **묻기 칩의 고른 결과**: 고른 세기는 서버에 저장되지만, 칩의 「정했어요」 표시는 페이지에만 있어 다시 열면 단추가 다시 보인다(눌러도 같은 값).

## 결과

- 단위 시험: 앱 `ServerAddressTest` 4 · `AlarmPolicyTest` 5(JVM), 서버 `alarms.test.js` 8 · `androidAlarm.test.js` 5.
- 에뮬레이터(Android 14): 시험 알람이 잠긴 화면을 켜고 전체 화면으로 떴고, 알람 스트림에서 소리가 났으며(`USAGE_ALARM` 재생 중), 「받음」 뒤 소리 · 서비스가 멈추고 받음이 기록됐다.
