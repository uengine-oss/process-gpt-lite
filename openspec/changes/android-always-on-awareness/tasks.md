## 1. 휴대폰 안의 모델 (android/app/src/main/cpp)

- [x] 1.1 `CMakeLists.txt` — llama.cpp b13372 · whisper.cpp 1.9.6 를 고정 태그 + SHA-256 으로 받아 ggml 하나로, Release, arm64(dotprod · fp16)
- [x] 1.2 `ondevice.cpp` JNI — VAD(스트리밍 · LSTM 상태 유지) · Whisper(no-speech 조각 뺌) · LLM(모델의 채팅 틀 · GBNF · `clue` 자리 확률)
- [x] 1.3 에뮬레이터에서 VAD 가 한 값만 내던 링크 옵션(`--gc-sections` 등) 찾아 빼기 — 같은 ggml 단독 실행 파일과 비교

## 2. 앱 — 상시 상황인식 (android/app/src/main/java/…/awareness)

- [x] 2.1 `AwarenessRules`(스킬 읽기 · 회사 판 우선 · 메모리별 모델) — AW-J `AwarenessRulesTest`(5)
- [x] 2.2 `Segmenter`(시작 · 끝 · 앞 0.5초 · 최대 길이 · 짧은 소리 버림) — AW-J `SegmenterTest`(5)
- [x] 2.3 `AwarenessPolicy`(통화 · 열 · 배터리 · 절전 · 충전할 때만 · 모델 → LIVE / DEFER / PAUSE, 큐 상한) — AW-J `AwarenessPolicyTest`(7)
- [x] 2.4 `Conversation`(침묵으로 대화 나누기 · 길어지면 다시 · 이미 올린 단서) — AW-J `ConversationTest`(5)
- [x] 2.5 `Judge`(두 걸음 · 문법 · 확률 · 단서 JSON 에 글 없음) — AW-J `JudgeTest`(8)
- [x] 2.6 `Wav` · `OnDevice.cpuOk` — AW-J `WavTest`(3)
- [x] 2.7 `AwarenessStore` · `SpeechQueue` · `ModelStore`(https · SHA-256 · 이어 받기 · 요금 없는 망 · 안 쓰는 모델 지움 · 저장 공간)
- [x] 2.7a `ClueBook` — 단서는 판단한 때의 서버 · 사람의 것(다른 서버 · 계정에 넘기지 않음, 주인 없는 것은 처음 로그인한 사람 · 다른 사람이면 버림, 7일) — AW-J `ClueBookTest`(4) (spec-check 고칠 것 1)
- [x] 2.8 `AwarenessService` — microphone 포그라운드 서비스, 받기 · 일 · 내려받기 스레드, 켜짐 알림(상태 · 끄기), 급한 단서 알림, 통화 · 다른 앱 마이크 · 다시 열기, `START_STICKY`, 다시 켤까요 알림
- [x] 2.9 `SetupActivity` 「상시 상황인식」 절 — 동의 창 · 권한 · 필요한 것 · 받아쓰기 때 · 내려받기 망 · 모델 · 최근 단서 · 최근 들은 말 · 지우기
- [x] 2.10 `MainActivity` 다리 — awarenessSupport · pendingClues · cluesSent · setAwarenessSkill · openAwarenessSettings, `pgl:awareness-clue`
- [x] 2.11 `AlarmReceiver` — 휴대폰 재시작 · 앱 업데이트 뒤 「다시 켤까요?」, 매니페스트(`FOREGROUND_SERVICE_MICROPHONE`), 0.3.0, 한국어 · 영어 문구
- [x] 2.12 디버그 빌드에만 WAV 넣기 수신기(`DUMP` 권한, 데모용 실시간 속도 `realtime`)
- [x] 2.13 백업 · 기기 이전에서 빼기 — `data_extraction_rules.xml` · `backup_rules.xml`(files/awareness/ · pgpt-awareness 설정) — AW-J `BackupRulesTest`(2) (spec-check 고칠 것, 12-17)

## 3. 스킬 · 서버 · 웹

- [x] 3.1 스킬 `skills/awareness-clue` — SKILL.md · rules.json(문턱 · VAD · 배터리 · 상한 · 모델 목록) · prompts/judge.md · prompts/items.md, APK 에 빌드 때 복사
- [x] 3.2 판단 모델 실측 — `research/judge-models.md`
- [x] 3.3 `server/lib/awareness.js` · `routes/awareness.js` — `GET /api/awareness/skill`, `POST /api/awareness/clues`(칸 검사 · 한 번 · 상한, 카드는 `notifyUser` 의 `once`) — AW-U `awareness.test.js`(6)
- [x] 3.4 `src/androidAwareness.js` — syncClues(한 번에 하나) · pushSkill · watchClues, `stores/app.js` — AW-U `androidAwareness.test.js`(5)
- [x] 3.5 Home 「상황」 카드 · 「대화로 이어 가기」, 설정 「상시 상황인식 설정」 단추, 영문 사전 — AW-F `android-awareness.spec.js`(2)

## 4. 검증 · 문서

- [x] 4.1 에뮬레이터(AW-E): 동의 · 켜짐 알림 · 앱 안 모델 내려받기 · 한국어 받아쓰기 · 단서 · 급한 알림 · 통화 · 배터리 · 열 · 충전할 때만 일괄 · 업데이트 뒤 다시 켜기
- [x] 4.2 스펙 델타 · design.md · 증거 README · 회귀 카탈로그 §194
- [ ] 4.3 실기기(갤럭시 · 픽셀) 배터리 · 발열 실측, 하루 켜 두기 — 남은 일
- [ ] 4.4 동의 문구 법무 확인 — Accept(운영 반영) 전(사용자 결정 2026-12-17: 지금 초안 유지)
