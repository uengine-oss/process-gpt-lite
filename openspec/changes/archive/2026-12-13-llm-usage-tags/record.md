# 기록 — llm-usage-tags

## 진행

- 2026-12-13 18:40 채팅(PO) 요청 — 요청자가 PO 라 proposal 승인 없이 곧바로 구현(갈래 A). 구현 에이전트(Opus)에게 위임.
- 바탕: origin/main 5a33c0e6. 작업 트리 `process-gpt-lite-llm-usage-tags`(가지 `feat/llm-usage-tags`), deepagents 작업 트리 `deepagents-usage-tags`(origin/master 32c2b4d 에서 가지 `feat/llm-usage-tags`).

## 조사 — LiteLLM v1.82.3 에서 꼬리표 · 사람이 남는 길

운영과 같은 판의 휠(`litellm-1.82.3-py3-none-any.whl`)을 읽었다(실행하지 않음). 자세한 줄 번호는 design.md 결정 1 · 2.

| 길 | 기록되나 | 비고 |
|---|---|---|
| 머리 `x-litellm-tags` | 예 — `add_request_tag_to_metadata` → 그 경로의 메타데이터 → `request_tags` · `LiteLLM_DailyTagSpend` | chat/completions 든 responses 든. 본문 꼬리표를 덮어씀. 꼬리표 예산 확인은 보지 않음 |
| 본문 맨 위 `tags` | 예 — 같은 함수 | LiteLLM 이 아닌 끝점에는 모르는 필드 |
| 본문 `metadata.tags` | 예 — 그대로 메타데이터(chat/completions) | responses 경로는 `litellm_metadata` 를 읽어 빠짐. OpenAI 직결이면 400. 꼬리표 예산 확인은 이것(과 맨 위 `tags`)만 봄 |
| 사람 — 머리 `x-litellm-end-user-id` · 본문 `user` | 예 — `end_user` · `LiteLLM_DailyEndUserSpend` | 머리가 먼저. Anthropic 으로는 `metadata.user_id` 로 옮겨짐 |

운영 설정(process-gpt-k8s origin/main a457130 `litellm-proxy.yaml`): `enable_tag_filtering` · `reject_clientside_metadata_tags` 없음, 훅이 `user` · `metadata` 를 건드리지 않음. → **머리로 결정**(키 모드는 본문도). 사람은 처음 판에 end user 로 보냈다가, 아래 「사용자 결정」으로 `user:<id>` 꼬리표로 바꿨다.

## 만든 것

- Lite: 요청 · 일 맥락에 일 이름 · 프로젝트를 더하고, 모든 모델 호출(채팅 클라이언트 · 번역 · 받아쓰기 · 통역 음성 · 실시간 번역)이 머리 `x-litellm-tags` 하나를 싣는다 — `feature:` · `job:` · `project:` · `tenant:` · `user:`(사람, 없으면 `user:system`). 본문은 그대로(`user` 필드 · end user 머리 없음). 뒷일 시작점 · 그 사람의 일로 돌리는 자리에 일 이름(26종 + `agent_tool`). 프로젝트 방의 턴 · 계획 · 마일스톤에 프로젝트. deepagents 요청 metadata 에 `llm_tags`.
- deepagents: uengine-oss/process-gpt-deepagents#23 — metadata `llm_tags` → 요청 contextvar → `ChatOpenAI(default_headers)` 의 `x-litellm-tags`. end user 는 대지 않음, 꼬리표 없는 요청은 머리 없음. 시험 4, README 절.
- 운영 문서 `docs/llm-usage-tags/README.md`(이름 목록 · 보는 법 · 알아 둘 것), README · `server/.env.example` 안내 한 줄.

## 시험에서 찾은 것 — 사람을 대지 않으면 LiteLLM 이 그 키가 처음 본 사람을 붙인다

LUT-E-01 첫 판(사람을 end user 로 보내고, 사람 없는 호출에는 아무것도 대지 않음)에서 한울의 폴더 색인과 주소를 준 호출이 가나 윤가람(그 키로 처음 부른 사람)의 것으로 셈해져 실패(`윤가람 6 ≠ 4`). 따로 확인: 같은 키로 `aaaa-1` → `bbbb-2` → 없음 → `cccc-3` → 없음 → 기록의 end_user 가 `aaaa-1 · bbbb-2 · aaaa-1 · cccc-3 · aaaa-1`. 운영은 키 하나를 여러 서비스가 같이 써서, Lite 가 end user 를 대면 다른 서비스의 호출까지 Lite 의 한 사람 것으로 셈해진다 → 검증의 물을 것 → 아래 「사용자 결정」.

## 시험 · 결과

2026-12-13, 이 작업 트리.

- 단위 `server/test/llm-usage-tags.test.js` UT-01~07 7/7(사용자 결정 뒤 다시: 꼬리표에 `user:`, 본문 `user` · end user 머리 없음, `user` 를 받지 않는 끝점에 한 번에).
- LiteLLM 과 함께 `server/test/llm-usage-tags.litellm.sh`(LUT-E-01) 통과 — 이 시험만의 LiteLLM v1.82.3(ghcr.io/berriai/litellm:v1.82.3, 로컬에 있던 이미지) + postgres:16-alpine(Docker), 만든 마스터 키, 가상 키 `lite-server`, 흉내 모델(토큰 수 · 단가). deepagents 작업 트리의 `_build_model` 로 한 번 포함. 사용자 결정 뒤 다시 돌림(20:42): 꼬리표 15종 — 사람은 `user:` 꼬리표 4 · 3 · 1 · `user:system` 2, 기록의 `end_user` 10줄 모두 비어 있음, `LiteLLM_DailyEndUserSpend` 0줄. 출력 `e2e/results/lut-e-01.txt`. 관리 화면(Usage › Tag Usage 기능 · 일 · 사람(`user:`) 거르기, Logs 한 줄 — deepagents 호출의 Tags 에 `user:`) 사진 `e2e/results/ui-*.webp`.
- deepagents `tests/test_llm_usage_tags.py` 4/4, 전체 902 통과 · 15 실패(master 32c2b4d 에서도 같은 15 — skill repo API · input_data_offload 의 환경 의존) — 사용자 결정 뒤 다시 돌려 같음.
- 이웃 서버 시험(이 작업 트리, `NODE_PATH` 로 `word-extractor`): 아래 「회귀」 — 이 change 로 생긴 실패 없음.
- `openspec validate llm-usage-tags --strict` 통과.
- 시험하지 않은 것: 운영 LiteLLM 에 배포한 뒤의 실제 꼬리표, context-router · office-host · 지도 문서 읽기 프로그램의 호출(범위 밖).

### 회귀

전체 서버 시험(`node --test test/*.test.js`, 3,890개): 3,728 통과 · 81 실패. 실패한 파일 41개를 origin/main(5a33c0e6) 작업 트리와 이 작업 트리에서 파일 하나씩(`--test-timeout=120000`) 다시 돌려 견줌 — 결과는 아래 표(같으면 이 change 와 무관). `browser-queue-answers.test.js` 는 다른 작업 트리들에서도 며칠째 끝나지 않는 파일이라 견줌에서 뺐다.

- 41개 중 **40개는 두 나무에서 통과 · 실패 수와 실패한 시험이 같다**(모두 origin/main 에서도 실패 — 에이전트 브라우저 · 브라우저 작업 대기 · 메일 비서 · 마이닝 · 프로젝트 등, 이 change 와 무관).
- 다른 하나 `agentBrowser.integration.test.js`: origin/main 4 통과 · 25 실패, 이 가지 2 · 27. 이 가지에서만 실패한 넷(AB-I-12 · 21 · 32 · 33)은 그 파일에서 따로 돌리면 4/4 통과했고, 거꾸로 origin/main 에서만 실패한 둘(AB-I-16 · 17)은 이 가지에서 통과 — 두 나무를 같은 개발 DB 에 동시에 돌린 데서 오는 흔들림(20초 대기 시험들).
- 바꾼 모듈을 쓰는 이웃 시험 19개 파일(llm-json-fence · llm-logprob · mailFollow · lang · agentTools · modelsMcp · interp · transcribeSelfTest · projectNote · projectMilestones · pdfPages · stepUi · awayReply · askTeammate · localStartWait · tenant · turnPlan · dictation · llm-usage-tags) 237/237 통과. 사용자 결정 뒤 meetingAnswers 를 더해 20개 파일 242/242 통과(위 41개 파일 견줌은 결정 전 판 — 결정 뒤 바뀐 것은 `labels()` · `usageHeaders()` 의 사람 자리와 `noUser` 를 없앤 것뿐이라 다시 돌리지 않음).

## 영상

- 구현 설명 · 데모(한 편, 2:44, 한국어 · 로컬 복제 목소리(안치윤) — 업로드하지 않음, 사용자 결정 뒤 다시 만듦 20:50): `/Users/uengine/uengine-platform/pgpt-pro/demo/explain/out/00-llm-usage-tags-ko.mp4` (사본 `pgpt-pro/docs/demo/llm-usage-tags-ko.mp4`, 자막 `.srt`). 문제(운영 사용 기록의 꼴) → 구성 → 왜 머리인가(LiteLLM 소스) → 실제 LiteLLM 시험 출력 → 관리 화면: 기능별 · 일 · 프로젝트별 · deepagents 호출 한 줄의 Tags → 시험이 찾은 end user 이어 붙이기와 사용자 결정(사람은 `user:` 꼬리표) → 사람별(`user:`) 화면 → 보는 법 · 시험. 결정 뒤 바꾼 것: 그림 2 · 3 · 4 · 5, 관리 화면 사진 넷(새 시험 판), 9 · 10 장면 나레이션(codex astra 로 다듬고 whisper 로 다시 들음), 11 장면 슬라이드. 나레이션은 codex astra(gpt-6-astra)로 다듬고, 받아쓰기(whisper small)로 다시 들어 숫자(백이십일 달러 · 일곱 · 네)를 확인.
- 대본 `pgpt-pro/demo/explain/scripts/llm-usage-tags-ko.json`, 그림 `diagrams/llm-usage-tags-ko-*.html`, 다시 만들기 `cd pgpt-pro/demo/explain && python3 explain.py --diagrams llm-usage-tags-ko && python3 explain.py llm-usage-tags-ko`.
- 장면 사진 `e2e/results/llm-usage-tags-ko-frame-01~04.webp`(구성 · 왜 머리 · 실제 시험 · 사용자 결정).
- 화면은 모두 실제로 돌린 것(시험 출력 · 관리 화면). 첫 그림의 운영 사용 기록 줄은 그 꼴을 옮긴 것(금액 없음). 사람 · 회사는 지어낸 것(윤가람 · 한지수 · 서도윤, 가나 · 한울).

## 사용자 결정 — 사람은 end user 가 아니라 `user:<id>` 꼬리표 (2026-12-13, 채팅)

검증(spec-check)이 물을 것으로 올린 「공유 키에서 사람별 보기가 흐려짐」에 PO 가 채팅으로 (나)를 골랐다(오케스트레이터 전달). 곧바로 병합 · 배포하길 원함(병합은 오케스트레이터가 함).

- (가) Lite(와 deepagents)에 전용 가상 키 + end user — 고르지 않음(운영 키가 늘어남).
- **(나) 사람을 end user 대신 꼬리표 `user:<id>` — 고름.** 사람이 없으면 `user:system`. `user` 필드 · `x-litellm-end-user-id` 머리는 Lite · deepagents 모두 보내지 않는다. 처음 판의 `noUser`(`user` 를 거절하는 끝점이면 빼고 다시)는 쓸 데가 없어 없앴다. `PRO_LLM_KEYS=litellm` 모드는 그대로(그 모드의 사람별 키, 본문 꼬리표에 `user:` 가 더해질 뿐).
- (다) end user 그대로, 사람별 보기는 참고용 — 고르지 않음.
- 반영: 코드(Lite `lib/usage.js` · `llm.js` · `translate.js` · `agentMeta.js`, deepagents `usage_tags.py` · `executor.py`), 시험(UT · LUT-E-01 · DA), 스펙 델타(「사람은 LiteLLM 의 end user 가 아니라 user 꼬리표로 센다」), design.md 결정 2, 운영 문서(「왜 end user 가 아닌가」), 영상.

## PR

- Lite: https://github.com/uengine-oss/process-gpt-lite/pull/289
- deepagents: https://github.com/uengine-oss/process-gpt-deepagents/pull/23 (가지 `feat/llm-usage-tags`, 47b098f → 사용자 결정 반영 f4e14f4). Lite 만 먼저 병합돼도 깨지지 않는다(모르는 metadata 는 무시 — 그 에이전트의 호출에 꼬리표가 없을 뿐).

- 검증 · 2026-12-13 19:35 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-13 19:39 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-13 19:42 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-13 20:49 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-13 20:54 · 단계 A+B · 통과 (verify.md)
