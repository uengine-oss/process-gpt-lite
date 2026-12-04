## 1. 도구 서버

- [x] 1.1 `/mcp/models`와 모델 종류 표, 첫 종류는 받아쓰기(`transcribe_audio`) — 설정이 없어도 목록에 남는다
- [x] 1.2 기본 도구 목록(`toolServers.js`)의 이름 `pgpt-models`, `/api/config`의 `agentTools.models`, 운영 점검 D-AT-models

## 2. 사람의 파일만

- [x] 2.1 사람의 토큰 확인, 저장소 객체 이름으로만 해석, 그 사람의 객체만 읽기 — TA-U-02 · TA-M-03
- [x] 2.2 작업 공간 경로 · 공유 폴더 파일은 각각의 규칙에 따라 처리

## 3. 형식 · 크기 · 시간

- [x] 3.1 파일 서명으로 형식 확인, ffmpeg가 있으면 10분 단위로 분할, 없으면 25MB까지 그대로 전송, 그보다 크면 나누는 방법 안내
- [x] 3.2 호출 전체 240초, 대체 모델은 그 시간 안에서만 호출, 끝내지 못한 구간은 `missing`

## 4. 에이전트에게 알리기

- [x] 4.1 녹음 · 영상 첨부에 도구 안내 한 줄(연결 여부 2초 안에 확인), 진행 메모의 언어

## 5. 시험 · 운영 · 문서

- [x] 5.1 TA-U-01…19, TA-I-01…04, TA-M-01…04, F-TA-01, 카탈로그 §112
- [x] 5.2 Docker 설치판 `install/db/seed.sql`, 운영 `COMMON_MCP_SERVERS` 한 줄(process-gpt-k8s)
- [x] 5.3 스펙, 설계 노트 `docs/speech-to-text/design.md` 2026-12-03 절, 이 변경의 design.md
