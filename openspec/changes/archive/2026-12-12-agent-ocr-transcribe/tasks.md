## 1. 비교 조사

- [x] 1.1 자료 만들기(`research/make_materials.py` — 그림만 든 한국어 슬라이드 PDF 3쪽 · 13쪽, 한국어 m4a)
- [x] 1.2 Claude Code 와 deepagents 하네스를 같은 자료로 견주기(`research/compare.md`, 가짜 모델 탐침 `harness_probe.py` · `probe-*.txt`)
- [x] 1.3 받아쓰기 401 원인 가리기 — 운영 `/lite/api/config` 서버 자체 시험이 같은 401, 같은 서비스 키로 채팅은 됨 → 운영 설정(바꿀 값은 record.md)

## 2. deepagents(process-gpt-deepagents `feat/agent-see-pdf-pages`)

- [x] 2.1 `view_pages` — PDF 쪽 · 그림 파일을 JPEG(긴 변 1568)로, 한 번에 20쪽, 사용자 메시지로
- [x] 2.2 `PageViewMiddleware` — `read_file`의 PDF · 그림도 같은 길, 도구 결과 묶음 뒤로, 모델 요청엔 최근 20쪽
- [x] 2.3 위생 미들웨어의 PDF 안내가 `view_pages`를 가리킴
- [x] 2.4 시스템 스킬 `media-reading`
- [x] 2.5 `tests/test_page_view.py` 24개(가짜 모델로 한 턴 포함), 실제 모델 평가 `tests/live/eval_view_pages.py`(돌리지 않음)

## 3. Lite

- [x] 3.1 `lib/pdfPages.js` — 그림 PDF 판단 · 쪽 고르기 · pdftoppm · 회사 모델 4쪽씩 · 200초 · missing · more
- [x] 3.2 `chat_file_read` · `folder_read`가 그림 PDF 를 쪽 글로(`pages` 인자, 도구 설명)
- [x] 3.3 `transcribe_audio` 키 거절 → `key_refused` · `retry: false`, 도구 설명
- [x] 3.4 시험 PP-U-01…06 · CR-U-09 · 10 · TA-U-21 · AOT-I-01…04 · F-AOT-01 · 02, 실제 모델 평가 `server/eval/pdfPages/measure.mjs`(돌리지 않음)
- [x] 3.5 회귀 카탈로그 e2e/README §182
- [x] 3.6 (사용자 결정 12-12) 쪽 읽기를 작업 파드의 일거리로 — `lib/pdfPageJobs.js` · `workers/pdfPages.js` · 운영 SQL 086 · 시험 AOT-I-05~09 · k8s 매니페스트 `k8s/process-gpt-lite-pdf-worker.yaml` · deploy.json

## 4. 문서 · 검증 · 영상

- [x] 4.1 스펙 델타(chat-file-read · speech-to-text · agent-tools) · design.md
- [x] 4.2 spec-check(20:19 고칠 것 3 · 물을 것 1 → 고침 → 통과)
- [x] 4.3 영상 두 편(데모 eCwL8NBLCD4 · 구현 설명 MLf4o-rk73w)
- [x] 4.4 PR 두 개(Lite #279 · deepagents #21) · 검수 요청
