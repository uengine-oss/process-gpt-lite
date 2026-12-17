# ADR: 안드로이드 앱의 상시 상황인식 — 말소리 감지 → 휴대폰 안 받아쓰기 → 휴대폰 안 경량 LLM, 단서만 Lite 로

- 상태: 제안 · 2026-12-16 (구현 · 시험 끝, 검수 대기 — 사용자 결정 2026-12-17: 동의 문구 유지 · Accept 전 법무 확인, 판단 모델 Qwen3-4B 기본, 녹음 보관 안 함)
- 결정 기록: change 보드 `android-always-on-awareness`(PO 요청 — 구현 뒤 역으로 스펙 · 설계, 위임 판단: 모델 배포 방식 · 단서를 올릴 곳 · 판단 모델 고르기)
- 스펙: `openspec/specs/android-app` — 수정 「안드로이드 앱은 Lite 웹을 감싼다」, 추가 「상시 상황인식은 사람이 켜고 끄며, 켜진 동안 늘 보인다」 · 「말소리가 들릴 때만 휴대폰 안에서 받아쓴다」 · 「상황 판단은 휴대폰 안의 경량 모델이 회사의 기준으로 한다」 · 「단서만 Lite 에 올라가 Home 카드가 된다」 · 「모델은 처음 켤 때 한 번 내려받는다」 · 「통화 · 다른 앱의 마이크 · 다시 시작 뒤에도 스스로 돌아온다」 · 「배터리 · 발열에 따라 받아쓰기를 미루거나 쉰다」
- 스킬: `skills/awareness-clue`(판단 기준 `prompts/judge.md` · 항목 `prompts/items.md` · 규칙 · 모델 목록 `rules.json`)
- 시험 · 증거: `openspec/specs/android-app/e2e/README.md`(AW-J · AW-U · AW-F · AW-E), 회귀 카탈로그 §194
- 관련 change: `android-context-app-links`(약속 · 출장지의 내비 링크 — 다른 작업 트리에서 계획 검토 중, 이 저장소에는 아직 없음). 겹치지 않는다: 이 change 는 단서를 만들어 Home 카드로 올리는 데까지, 그 change 는 이미 아는 약속 · 장소에서 앱 링크를 만든다. 나중에 「상황」 카드의 약속 항목도 그 링크의 원천이 될 수 있다.

## Context

2026-12-16 PO 요청: Lite 안드로이드 앱을 「상시 상황인식」 앱으로 — 하루 종일 켜 두면 말소리가 들릴 때만 무거운 받아쓰기와 상황 판단을 깨우는 3단계 트리거(VAD → STT → 경량 LLM), 클라우드 없이 휴대폰 안에서. 요청 글이 근거로 든 것: Silero VAD(약 1.8 MB, 30 ms 단위), whisper.cpp 의 Whisper(양자화, 기기 성능에 맞춰), 1–4B 경량 LLM 으로 상황 JSON, 중단 요인(전화 · 배터리 최적화 강제 종료 · 발열), 충전 중 일괄 전사.

그때까지의 안드로이드 앱(`android/`, 0.2.0 — 아카이브 `2026-12-05-android-strong-alarm`)은 Lite 웹을 감싼 WebView 앱이다. 로그인 토큰은 웹에만 있고, 앱과 웹은 `window.AndroidBridge` 로 강력 알람을 주고받는다(웹이 서버에 대신 알린다 — `takeAcked`). 설정 화면 · 필요한 권한 행(`AlarmSetup`) · 포그라운드 서비스(`AlarmService`) · 다시 켜짐 수신기(`AlarmReceiver`)가 있다. 서버에는 Home 카드 = process-gpt `notifications` 행(웹 푸시 · 다른 기기도 같은 행), 회사가 고칠 수 있는 스킬 팩(`lib/skillPack.js`)이 있다.

## Goals / Non-Goals

**Goals:**
- 켜 두면 하루 종일 듣되, 말소리가 들릴 때만 무거운 모델이 돈다(조용한 방에서는 VAD 도 쉰다).
- 음성 · 받아쓴 글은 휴대폰 밖으로 나가지 않는다. Lite 에는 판단의 결과(단서)만 간다.
- 무엇이 단서인지는 모델이 회사가 고칠 수 있는 기준 글로 판단한다(정규식 · 낱말 목록 없음).
- 사람이 켜고 끄고, 켜진 동안 늘 보이며, 처음 켤 때 동의를 받는다.
- 통화 · 다른 앱의 마이크 · 앱 종료 · 재시작 뒤 스스로(또는 한 번 눌러) 돌아온다.
- 배터리 · 발열 보호: 충전 중 일괄 전사, 저전력 · 따뜻하면 미루기, 아주 낮음 · 뜨거우면 쉬기.
- 새 테이블 · 운영 SQL · 새 서비스 없이.

**Non-Goals:**
- 화자 분리(pyannote 등) · 화자 인증 — 한계로 둔다.
- iOS 앱. 음성 원본의 서버 저장 · 전송.
- 중요 상황의 녹음 보관(요청 글의 5단계 「녹음 파일을 별도 중요 폴더에 잠금 저장」). PO 의 해석(proposal 「What Changes」)에 없고, 음성을 받아쓴 뒤 바로 지운다는 이 change 의 약속과 부딪치며 법적 부담(통신비밀보호법 · 녹음 보관)이 크다. 사용자 결정(2026-12-17, record.md): 하지 않고 후속 change 도 만들지 않는다.
- 단서를 약속 알림(`agenda-reminders`)의 약속으로 바로 만들기 — 약속 테이블은 메일 · 대화방만 원천으로 둔다(SQL · 보기 규칙 변경). 지금은 「대화로 이어 가기」로 채팅에서 사람이 정한다.
- 앱을 닫아 둔 휴대폰에서 단서를 서버로 바로 보내기(앱이 토큰을 가져야 함 — FCM 과 같이 남은 일).

## Decisions

### 1. 세 모델 모두 하나의 네이티브 라이브러리 — whisper.cpp(VAD · STT) + llama.cpp(LLM), ggml 하나

`libpgpt_ondevice.so`(arm64, 약 7 MB)에 whisper.cpp 1.9.6 의 라이브러리 소스와 llama.cpp b13372 를 함께 빌드한다. whisper.cpp 는 Silero VAD 를 ggml 로 옮겨 두었고(`whisper_vad_*`, 스트리밍용 `…_no_reset`), Whisper 도 같은 라이브러리다. ggml 은 llama.cpp 의 것 하나만 쓴다(whisper.cpp 의 CMake 가 외부 ggml 을 허용 — 두 ggml 이 한 프로세스에 있으면 기호가 부딪친다). 소스는 저장소에 넣지 않고 빌드 때 고정 태그를 SHA-256 과 함께 받는다(FetchContent). 디버그 빌드도 네이티브는 Release.

함정(에뮬레이터에서 찾음): whisper.cpp 의 스트리밍 VAD(`…_no_reset`)는 LSTM 상태를 만들 때 비우지 않는다(비우는 것은 한 번에 읽는 `whisper_vad_detect_speech` 뿐). 앱 프로세스에서는 재사용된 메모리의 찌꺼기로 상태가 포화되어 어떤 소리에도 같은 확률(0.3487)이 나왔고, 새 프로세스의 단독 실행 파일에서는 메모리가 0 이라 맞았다(그래서 한동안 링크 옵션을 의심했다). VAD 를 열자마자 상태를 비운다.

CPU: `armv8.2-a+dotprod+fp16` 로 빌드하고, 라이브러리를 읽기 전에 `/proc/cpuinfo` 의 `asimddp` · `asimdhp|fphp` 를 본다 — 없으면 「이 휴대폰에서는 쓸 수 없어요」(앱은 멈추지 않음). 이 기능이 도는 메모리(4 GB+)의 휴대폰은 거의 모두 ARMv8.2 이상이다.

**고르지 않은 안:** (a) ONNX Runtime(Silero 원본) + whisper.cpp + llama.cpp — 런타임이 둘(AAR 수십 MB). (b) sherpa-onnx(미리 빌드된 .so) — VAD · Whisper 는 되지만 LLM 은 따로, 빌드 재현이 GitHub 릴리스 파일에 묶임. (c) Android 내장 `SpeechRecognizer`(온디바이스) — 기기마다 있음 · 없음이 다르고 한국어 오프라인 모델 유무를 앱이 정할 수 없으며, 우리가 자른 구간을 넣으려면 Android 13+ 의 오디오 원천 기능이 필요. (d) MediaPipe LLM Inference — Gemma 가 동의 필요(gated) · 지원 종료 예정, llama.cpp 의 문법(GBNF) 제약이 없다. (e) llama.cpp 와 whisper.cpp 를 두 모듈 · 두 ggml 로 — 같은 ggml 을 두 번 빌드 · 두 번 싣고(APK 크기), 기호 충돌을 링크 옵션으로 숨겨야 한다.

### 2. 모델 배포 — VAD 는 앱에, Whisper · LLM 은 처음 켤 때 내려받기(위임 판단, 앱 크기 기준)

| 모델 | 크기 | 어디 |
|---|---|---|
| Silero VAD v6.2.0 (ggml) | 0.9 MB | APK 의 assets (처음 쓸 때 파일로 꺼냄) |
| Whisper large-v3-turbo q5_0 / small q5_1 / base q5_1 | 574 / 190 / 60 MB | 메모리 ≥11 / ≥4 / 그 밖 GB, 내려받기 |
| Qwen3-4B-Instruct-2507 Q4_K_M / Qwen3-1.7B Q4_K_M | 2.5 / 1.3 GB | 메모리 ≥7 / 그 밖 GB, 내려받기 |

APK 는 3.2 MB → 15.4 MB(디버그, 대부분 네이티브 라이브러리)다. 모델을 넣으면 0.3–3 GB 가 되어 모든 사용자가 받는다. 목록(주소 · SHA-256 · 크기 · `minRamGb`)은 스킬의 `rules.json` 이라 회사가 사내 저장소 주소로 바꿀 수 있다. https · SHA-256 · 크기가 맞아야 쓰고, 끊기면 이어 받고(Range), 기본은 요금 없는 망만(「모바일 데이터도」 선택). 받는 동안 말소리는 모아 둔다.

**고르지 않은 안:** 모델을 APK 에 넣기 — 위의 크기. Play 의 Asset Delivery — 스토어 배포 전이다(서명 · 스토어 등록은 남은 일).

### 3. 상황 판단 모델 고르기 — 실측으로 Qwen3-4B-Instruct-2507, 판단은 두 걸음, 무게는 모델의 확률

한국어 대화 다섯 개(약속 · 할 일 / 점심 잡담 / TV 날씨 / 화재 / 회의 결정)로 맥에서 같은 문법 · 같은 기준 글로 쟀다(2026-12-16, 실행 기록 `research/judge-models.md`).

- Qwen2.5-1.5B: 「위험」 상황을 중국어로 쓰고, 항목을 비우고, 한자를 막으면 영어로 썼다 — 탈락.
- Gemma 3 1B: 모든 대화를 단서로 봄(무게 0.88–1.0). Gemma 3 4B: 판정은 다섯 다 맞음, 다만 Gemma 이용 약관.
- Qwen3-1.7B: 약속 · TV 는 맞으나 화재(0.06) · 회의 결정(0.65)을 놓침 → 아래 등급(메모리 < 7 GB)으로만.
- **Qwen3-4B-Instruct-2507**(Apache-2.0): 약속 · 화재 · 회의 결정 = 단서(1.0), TV = 아님(0.0), 점심 잡담은 판에 따라 갈림(경계 사례).

판단은 두 걸음이다. ① 상황 · 요약 · 낱말 · 급함을 먼저 쓰고 `clue` 를 마지막에 — 무게는 모델이 쓴 숫자가 아니라 그 자리의 「true」 대 「false」 로짓에서 낸 확률(서버의 판정 `lib/judge.js` 가 보기의 확률을 읽는 것과 같은 생각, 기준 0.7). 작은 모델이 쓰는 「confidence」 숫자는 의미가 없었다(Gemma 1B 가 화재에 0). ② 단서일 때만 항목(1–3개)을 따로 뽑는다. 한 번에 항목까지 쓰게 하면 항목을 비웠고, 항목을 판단 앞에 두면 판단이 흔들렸다(점심 · TV 를 단서로). 출력은 GBNF 문법으로 열쇠 · 닫힌 집합(종류 · 급함)만 붙잡는다 — 뜻은 모델 몫.

**고르지 않은 안:** (a) 임베딩 · 제로샷 분류기(요청 글의 방식 B) — 「무엇을 언제」 항목을 만들지 못한다. (b) 받아쓴 글을 서버의 LLM 으로 판단 — 글이 휴대폰 밖으로 나간다(요청의 「클라우드 없이」). (c) 모델이 쓴 confidence 숫자로 거르기 — 위의 실측.

### 4. 단서는 웹을 거쳐 Home 카드로 — 새 테이블 없이 `notifications`

앱은 토큰을 갖지 않는다(강력 알람과 같은 결정). 단서는 앱 안(SharedPreferences, `pending`)에 있다가, Lite 화면이 열리거나 앞으로 오거나 새 단서가 생기면(`pgl:awareness-clue`) 페이지가 `pendingClues()` 로 받아 `POST /api/awareness/clues` 로 보내고, 서버가 답한 `done` 만 `cluesSent()` 로 휴대폰에서 지운다(상한에 걸린 `later` 는 남아 다음에). 서버는 단서마다 `notifications` 행(종류 `awareness`, url `/pro/awareness/<id>`) 하나 — 같은 url 은 `insert … where not exists` 로 한 번. Home 카드는 「상황」 표시 · 요약 · 항목 · 들은 때 · 「대화로 이어 가기」(채팅 입력창에 넣기). 급한 단서는 휴대폰이 바로 알림으로 띄운다(앱을 열면 Home 카드도).

**고르지 않은 안:** (a) 새 테이블 `pro_awareness_clues` — Home · 푸시 · 다른 기기가 이미 `notifications` 를 읽는다. (b) 앱이 쿠키 · 토큰으로 직접 보내기 — 토큰이 localStorage 에 있어 앱에 넘겨야 하고, 앱의 비밀 보관이 새로 생긴다. (c) 약속 알림의 약속으로 바로 — Non-Goals.

### 5. 서비스 · 정책 — 한 줄의 큐, 계획을 블록마다 다시 (저전력 때 「모델 축소」 대신 미루기)

포그라운드 서비스(type `microphone`) 하나에 스레드 셋: 받기(AudioRecord 16 kHz · 256 ms 블록 · 소리 크기 문턱 · VAD · 구간 나누기 → 큐), 일(받아쓰기 · 대화 묶기 · 판단, 배경 우선순위), 내려받기. 모든 구간은 큐(앱 전용 파일 `files/awareness/queue/<들은 때>.wav`)를 지나므로 「바로」와 「충전할 때 일괄」이 같은 길이다 — 계획이 LIVE 면 일 스레드가 오래된 것부터 받아쓰고 지운다. 계획(`AwarenessPolicy`, 순수 · 시험)은 통화 · 열 · 배터리 · 절전 · 「충전할 때만」 · 모델 준비로 LIVE / DEFER / PAUSE 와 까닭을 정하고, 받기 스레드가 블록마다(0.25초) 다시 읽는다 — 통화가 끝나면 다음 블록에 다시 듣는다. 통화는 오디오 모드(전화 · 인터넷 전화 · 울림)로, 다른 앱의 마이크는 녹음 설정의 「silenced」로 안다(권한 추가 없음). 시스템이 끝낸 서비스는 `START_STICKY` 로 다시, Android 14 가 뒤에서 마이크를 막으면 「다시 켤까요?」 알림(휴대폰 재시작 · 앱 업데이트도 같은 알림 — `AlarmReceiver` 가 받는 신호).

판단 기준 · 규칙 · 모델 목록은 스킬 `awareness-clue` 하나다. APK 에는 빌드 때 저장소의 스킬을 복사하고(사본 하나), 회사의 판은 페이지가 `GET /api/awareness/skill` 로 받아 `setAwarenessSkill()` 로 넘긴다(판이 바뀔 때만 저장).

proposal 의 「저전력 때 모델 축소 또는 일시 중지」는 미루기 · 쉬기 · 스레드 줄이기로 했다. 더 작은 모델로 바꾸려면 두 번째 모델(0.06–1.3 GB)을 또 내려받아 두어야 하고, 작은 판단 모델은 위험 · 결정을 놓쳤다(`research/judge-models.md`) — 배터리를 아끼는 동안은 받아쓰기를 미루는 편이 결과를 해치지 않는다.

**고르지 않은 안:** (a) 「바로」는 메모리로, 「충전할 때만」은 파일로 따로 — 길이 둘이면 통화 · 열로 미룬 구간이 빠지기 쉽다. (b) `READ_PHONE_STATE` 로 통화 알기 — 권한이 하나 늘고 인터넷 전화는 못 본다. (c) 다시 켜짐 때 바로 듣기 — Android 14+ 는 그 길의 마이크를 막는다.

### 6. 단서는 판단한 때의 서버 · 사람의 것

단서는 들은 대화의 요약이다 — 다른 회사의 서버나 같은 휴대폰을 쓰는 다른 계정의 Home 으로 가면 안 된다. 앱은 단서를 만들 때 고른 서버와 그 서버에 마지막으로 로그인한 사람(페이지가 `pendingClues(user)` 로 알려 주는 세션의 주인)을 함께 적고, 같은 서버 · 같은 사람의 페이지에만 넘긴다(`ClueBook`, 시험 `ClueBookTest`). 아무도 로그인하지 않았을 때 만든 단서는 처음 로그인한 사람의 것이 되고, 다른 사람이 로그인하면 주인을 알 수 없는 것은 버린다. 넘기지 못한 단서는 7일 뒤 지운다. 서버는 받은 요청의 로그인한 사람으로만 카드를 만든다.

**고르지 않은 안:** (a) 서버가 단서의 주인을 확인 — 앱에는 토큰이 없어 서버가 볼 수 있는 「주인 표시」가 없다. (b) 서버를 바꾸면 단서를 모두 지우기 — 잠깐 다른 서버를 본 사람의 단서가 사라진다.

### 7. 동의 · 보이기 · 지우기

처음 켤 때 동의 창(무엇을 하는지 · 휴대폰 밖으로 안 나감 · 알림이 늘 보임 · 참여하지 않은 대화 금지(통신비밀보호법)), 켜진 동안 지울 수 없는 알림과 Android 의 마이크 표시, 설정에 최근 들은 말(이 휴대폰에만, 24시간)과 「들은 말 지우기」. 앱은 Android 백업을 켜 두지만(서버 주소 · 최근 서버), 상시 상황인식의 파일(`files/awareness/` — 큐 · 모델)과 설정(`pgpt-awareness` — 들은 말 · 단서)은 클라우드 백업 · 기기 이전 · 옛 자동 백업 모두에서 뺀다(`data_extraction_rules.xml` · `backup_rules.xml` — 독립 검증 12-17 의 고칠 것). 디버그 빌드에만 WAV 를 마이크 대신 넣는 수신기(`DUMP` 권한 — adb 만)가 있다.

## 그림

### 구조 (classDiagram)

```mermaid
classDiagram
  class SetupActivity { 상시 상황인식 절 · 동의 창 · toggleAwareness() · drawAwareness() }
  class MainActivity { Bridge: awarenessSupport() pendingClues(user) cluesSent(ids, user) setAwarenessSkill() openAwarenessSettings() · pgl:awareness-clue }
  class AwarenessService { captureLoop() · drain() · transcribe() · judge() · fetchModels() · show() · feed()[debug] }
  class AwarenessPolicy { plan(Power, rules, chargeOnly, inCall, modelsReady) Plan · overQueue() }
  class Segmenter { push(frame, prob, t) Segment? · flush() }
  class Conversation { add(Line) Window[] · due(now) Window? · raisedClue() }
  class Judge { GRAMMAR · ITEMS_GRAMMAR · PROBE · userText() · parse() · withProbe() · isClue() · clueJson() }
  class AwarenessRules { parse(bundled, company) · pick(models, ramGb) · notifies(urgency) }
  class AwarenessStore { on · consented · chargeOnly · mobileData · skill · status · owners · clues(pending/sent) · lines }
  class ClueBook { made(clue, server, owner) · claim(server, user) · pendingFor(server, user) · sent() · prune(7일) }
  class SpeechQueue { files/awareness/queue/*.wav }
  class ModelStore { vad() · download() sha256 · ready() · keepOnly() · freeBytes() }
  class OnDevice { JNI libpgpt_ondevice.so: vad* stt* llm* llmProbe }
  class AlarmReceiver { BOOT_COMPLETED · MY_PACKAGE_REPLACED → afterBoot() }
  class androidAwareness_js { syncClues() pushSkill() watchClues() }
  class awareness_js_server { skillForApp() checkClue() noticeOf() addClues() }
  class notify_js { notifyUser(userId, notice, once) }
  class notifications { type='awareness' url=/pro/awareness/<id> }
  SetupActivity --> AwarenessService
  SetupActivity --> AwarenessStore
  AwarenessService --> AwarenessPolicy
  AwarenessService --> Segmenter
  AwarenessService --> SpeechQueue
  AwarenessService --> Conversation
  AwarenessService --> Judge
  AwarenessService --> ModelStore
  AwarenessService --> OnDevice
  AwarenessService --> AwarenessStore
  AwarenessStore --> AwarenessRules
  AwarenessStore --> ClueBook
  AlarmReceiver --> AwarenessService
  MainActivity --> AwarenessStore
  androidAwareness_js --> MainActivity : window.AndroidBridge
  androidAwareness_js --> awareness_js_server : POST /api/awareness/clues · GET /api/awareness/skill
  awareness_js_server --> notify_js
  notify_js --> notifications
```

### 주 흐름 — 들은 말이 Home 카드가 되기까지 (sequenceDiagram)

```mermaid
sequenceDiagram
  participant Mic as AudioRecord
  participant Cap as 받기 스레드
  participant Q as SpeechQueue (휴대폰 파일)
  participant W as 일 스레드
  participant ND as libpgpt_ondevice (VAD · Whisper · LLM)
  participant St as AwarenessStore
  participant Pg as Lite 페이지 (WebView)
  participant Sv as Lite 서버
  Mic->>Cap: 256 ms 블록
  alt 조용함 (energyFloor 아래)
    Cap->>Cap: VAD 건너뜀
  else 소리
    Cap->>ND: vadProbs (32 ms × 8)
    ND-->>Cap: 확률
    Cap->>Cap: Segmenter — 말소리 구간
  end
  Cap->>Q: 구간 WAV (들은 때)
  Cap->>W: kick
  W->>W: plan() = LIVE ?
  W->>ND: sttRun(구간)
  ND-->>W: 글 (no-speech 조각 뺌)
  W->>Q: 구간 지움
  W->>St: 최근 들은 말 (24시간)
  W->>W: Conversation — 대화가 끝남 / 길어짐
  W->>ND: llmRun(judge.md, 시각+이미 올린 단서+글, GRAMMAR, PROBE)
  ND-->>W: {situation, summary, keywords, urgency, clue} + p(true)
  opt p ≥ minConfidence
    W->>ND: llmRun(items.md, …, ITEMS_GRAMMAR)
    ND-->>W: {items:[…]}
    W->>St: 단서 pending (서버 · 그 서버의 마지막 로그인한 사람)
    W-->>W: 급하면 휴대폰 알림
    W->>Pg: (열려 있으면) pgl:awareness-clue
  end
  Pg->>St: pendingClues(user) — 같은 서버 · 같은 사람의 것만
  Pg->>Sv: POST /api/awareness/clues
  Sv->>Sv: 칸 검사 · 같은 url 은 한 번 · 시간당 상한
  Sv-->>Pg: {done, stored, later}
  Pg->>St: cluesSent(done, user)
  Sv-->>Pg: Home 「상황」 카드 (notifications)
```

### 다른 길 — 통화 · 배터리 · 발열 · 다시 시작 (sequenceDiagram)

```mermaid
sequenceDiagram
  participant OS as Android
  participant Cap as 받기 스레드
  participant W as 일 스레드
  participant N as 켜짐 알림
  OS-->>Cap: 오디오 모드 = 통화 / 울림
  Cap->>Cap: plan() = PAUSE(call) → 녹음기 닫음, 진행 중 구간 마감
  Cap->>N: 「통화 중이라 쉬어요」
  OS-->>Cap: 오디오 모드 = 보통
  Cap->>Cap: plan() = LIVE → 녹음기 다시 열기
  Cap->>N: 「듣는 중」
  OS-->>W: 배터리 15% · 충전 아님 (또는 「충전할 때만」)
  W->>W: plan() = DEFER → 구간은 큐에만
  OS-->>W: 충전 시작
  W->>W: plan() = LIVE → 큐를 오래된 것부터 받아씀
  OS-->>Cap: 열 상태 심각 / 배터리 ≤ 10%
  Cap->>N: 「뜨거워 쉬어요」 / 「배터리가 거의 없어 쉬어요」
  OS-->>N: 휴대폰 재시작 · 앱 업데이트 (AlarmReceiver)
  N->>N: 「상시 상황인식을 다시 켤까요?」 → 누르면 SetupActivity → 서비스 시작
```

### 배포 (flowchart)

일하는 곳이 휴대폰 안에 새로 생긴다(네이티브 라이브러리 · 모델 파일 · 마이크 서비스). 서버 쪽은 라우트 둘이 늘 뿐이다(새 서비스 · 파드 · SQL 없음).

```mermaid
flowchart LR
  subgraph Phone[안드로이드 휴대폰 — 앱 0.3.0]
    App[WebView · Lite 페이지]
    Svc[AwarenessService · microphone FGS]
    Lib[libpgpt_ondevice.so · whisper.cpp 1.9.6 + llama.cpp b13372]
    Files[(files/awareness: models · queue · SharedPreferences)]
    Svc --> Lib
    Svc --> Files
    App -- AndroidBridge --> Files
  end
  subgraph HF[Hugging Face — 고정 리비전]
    M1[Whisper ggml]
    M2[Qwen3 GGUF]
  end
  subgraph Lite[Lite 서버 — 파드 N]
    R[/GET·POST /api/awareness/]
    SK[skills/awareness-clue · 회사 스킬]
  end
  DB[(Supabase · notifications)]
  Svc -- 처음 한 번 · https · SHA-256 --> HF
  App -- 단서만 --> R
  R --> DB
  R --> SK
```

## 여러 사용자 · 여러 대일 때

- 무거운 일(받아쓰기 · 판단)은 각자의 휴대폰에서 돈다 — 서버 · 작업 파드의 부하가 늘지 않는다. 서버는 단서 몇 개의 검사와 insert 뿐이다.
- 상태: 단서의 원본은 서버의 `notifications`(공유 저장소, 모든 기기 · 서버가 같은 것을 본다). 휴대폰에는 올라가기 전의 단서와 설정 · 들은 말만(그 휴대폰의 일).
- 같은 단서가 두 서버에 동시에 와도 `insert … where not exists (url)` 로 거의 언제나 하나다(같은 순간의 두 요청이 둘 다 「없음」을 보는 좁은 틈은 남는다 — 페이지 하나가 한 번에 한 요청만 보내므로(`inFlight`) 실제로는 한 휴대폰의 한 페이지에서만 온다). 완전히 막으려면 부분 고유 색인 `(tenant_id, user_id, url) where type='awareness'` 이 필요하다. 위임 판단: `notifications` 는 process-gpt 본판의 테이블이라 이 change 에서 색인을 더하지 않는다(운영 SQL 없음) — 겹친 카드가 생겨도 「닫기」 한 번이고, 페이지 하나가 한 번에 한 요청만 보내므로 그 틈은 같은 휴대폰의 두 화면이 동시에 열린 경우뿐이다.
- 상한: 요청당 20개, 사람당 시간당 30개(공유 저장소의 행 수로 세므로 서버가 늘어도 같다 — 다만 세고 나서 넣으므로 두 서버가 같은 순간에 받으면 조금 넘을 수 있는 대략적인 상한이다). 넘친 것은 휴대폰에서 기다린다(줄 = 휴대폰, 화면에 「앱을 열면 올려요」).
- Home 카드는 기존 알림 함수(`notifyUser`)에 「같은 url 이면 한 번」(`once`)을 더해 만든다 — 같은 테이블에 넣는 두 번째 길을 만들지 않았다.
- 회사마다 판단 기준 · 모델 목록이 다를 수 있다(스킬 팩의 회사 판, 테넌트별).
- 「준비 중」에 해당하는 것: 모델 내려받는 동안 「모델 내려받는 중 N%」, 말소리는 모아 둠.

## Risks / Trade-offs

- **법적 위험**: 상시 녹음 · 받아쓰기는 「참여하지 않은 대화」에 쓰이면 통신비밀보호법 위반이 된다. 사용자 결정(2026-12-17, record.md): 동의 창 문구는 지금 초안(무엇을 하는지 · 휴대폰 밖으로 안 나감 · 늘 보임 · 참여하지 않은 대화 금지)을 유지하고, Accept(운영 반영) 전에 법무 확인을 받는다(tasks 4.4).
- **배터리**: VAD 는 조용한 방에서 쉬지만 마이크는 늘 열려 있다. 4B 판단은 단서 후보마다 수십 초 CPU — 충전 중이 아니면 스레드 2개. 실기기 배터리 실측은 아직(에뮬레이터만).
- **판단 품질**: 작은 모델이라 경계 사례(점심 약속 같은 일상)에 흔들린다. 메모리 < 7 GB 휴대폰의 1.7B 는 위험 상황을 놓칠 수 있다. 기준 글은 회사가 고칠 수 있다.
- **받아쓰기 환각**: Whisper 는 조용함에 상투 문장을 쓴다 — VAD 로 거른 구간만 넣고 no-speech 확률이 높은 조각을 뺀다.
- **APK 크기**: 네이티브 라이브러리로 3 MB → 15 MB(디버그). arm64 만.
- **스킬을 고칠 권한 = 모델 공급 권한**: 회사의 스킬 `awareness-clue` 를 고칠 수 있는 사람은 그 회사 휴대폰들이 받을 모델(GGUF · ggml — 네이티브 라이브러리가 읽는 입력)의 주소 · SHA-256 을 정한다. https · 크기 · SHA-256 은 확인하지만 허용할 호스트 목록은 두지 않았다(회사 안 저장소로 바꿀 수 있게). 스킬 폴더의 쓰기 권한은 회사 관리자 몫이다.
- **앱을 열어야 서버로**: 급한 단서는 휴대폰 알림으로 바로, Home 카드는 앱을 열 때.

## 결과

- 에뮬레이터(Android 14, arm64, 8 GB): 동의 → 마이크 → 켜짐 알림 · 마이크 표시, 앱 안에서 Whisper small · LLM 을 내려받아 SHA-256 확인(목록이 바뀌자 옛 모델을 지우고 Qwen3-4B 2.5 GB 를 받음). Whisper small + Qwen3-4B-Instruct-2507 로 한국어 대화 셋: 계약 회의 → 받아쓰기 4.3초(17.3초 구간) · 판단 22초 → 단서(1.00) · 항목 2개 14초 · 급한 알림, TV 날씨 → 아님(0.00), 화재 → 단서(1.00, high) · 항목 1개. 통화 · 배터리 15 / 5% · 열 보통 / 심각 · 「충전할 때만」 일괄 · 앱 업데이트 뒤 「다시 켤까요?」 확인(`openspec/specs/android-app/e2e/README.md` AW-E).
- 서버 · 웹: 단위 AW-U 11, Playwright AW-F 2(가짜 다리), JVM AW-J 39(+기존 9).
- 하지 못한 것: 실기기 배터리 · 발열 실측, 에뮬레이터 WebView 로 로그인한 실제 다리 → Home 카드(가짜 다리의 AW-F 로 대신), 다른 앱이 마이크를 쓰는 동안 · 시스템이 끝낸 서비스 다시 시작.
