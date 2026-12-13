# 할 일 — llm-usage-tags

곧바로 구현한 change(갈래 A)라 구현 뒤에 정리했다. 시험 ID 는 스펙 델타의 시나리오와 같다.

## 0. 조사
- [x] 0.1 LiteLLM v1.82.3 소스에서 꼬리표 · end user 가 기록되는 길(머리 · 본문 `metadata.tags` · 맨 위 `tags`, `user` · `x-litellm-end-user-id`) — design.md 결정 1 · 2
- [x] 0.2 운영 LiteLLM 설정(태그 라우팅 · 클라이언트 꼬리표 거부 없음, 훅이 user · metadata 를 건드리지 않음)

## 1. Lite — 꼬리표 만들기 · 싣기
- [x] 1.1 `lib/usage.js`: `labels()` · `usageHeaders()` · `setUsage` · `JOBS` · `jobOf` · `asJob` · `forProject` · 꼴 검사, `featureOf` 영역 넓히기 — UT-01 · 04 · 07
- [x] 1.2 `lib/llm.js post`: 머리 `x-litellm-tags` 만, 본문 그대로(`user` 필드 없음 — 처음 판의 `noUser` 다시 보내기는 없앰) — UT-01 · 05
- [x] 1.3 `lib/llmKeys.js current`: 키 모드 본문 꼬리표 = labels + pool:extra, 머리도 같게 — UT-06
- [x] 1.4 번역 · 받아쓰기 · 통역 음성 · 실시간 번역도 같은 머리
- [x] 1.5 사람은 `user:<id>` 꼬리표, 없으면 `user:system` — end user 는 대지 않음(LUT-E-01 에서 찾은 end user 이어 붙이기 → 2026-12-13 사용자 결정 (나)) — UT-01~04 · LUT-E-01

## 2. Lite — 뒷일 · 프로젝트에 이름 달기
- [x] 2.1 `asUser(id, fn, labels)` 셋째 인자
- [x] 2.2 기동 때 일을 거는 자리(`index.js` · 라우트 모듈)와 그 사람으로 일을 돌리는 자리에 `asJob` · `jobOf` — UT-02 · 07
- [x] 2.3 지도의 뒷일(다시 셈하기 · 갈림길 · 후보 · 다듬기 · 메일 이력), 브라우저 작업은 기능 `browser`, 도구 서버는 `agent_tool`
- [x] 2.4 프로젝트: 턴은 저만의 맥락 + 방이 프로젝트면 `setUsage`, 계획 · 마일스톤은 `forProject` — UT-03

## 3. deepagents
- [x] 3.1 Lite `agentMetadata` 에 `llm_tags`(사람의 `user:` 포함) — UT-03
- [x] 3.2 deepagents `core/llm/usage_tags.py` · `executor.py` · `core/llm/model.py`, 시험 4 — DA-UT-01 (uengine-oss/process-gpt-deepagents#23)

## 4. 시험 · 문서
- [x] 4.1 단위 `server/test/llm-usage-tags.test.js` UT-01~07
- [x] 4.2 실제 LiteLLM v1.82.3 과 함께 `server/test/llm-usage-tags.litellm.sh`(LUT-E-01), 관리 화면 사진
- [x] 4.3 운영 문서 `docs/llm-usage-tags/README.md`, README · `server/.env.example` 안내
- [x] 4.4 스펙 델타 · design.md · spec-check · e2e/README 절 · 데모 영상
