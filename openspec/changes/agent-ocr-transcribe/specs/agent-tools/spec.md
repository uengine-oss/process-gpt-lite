## ADDED Requirements

### Requirement: 에이전트는 작업 공간의 PDF 쪽과 그림 파일을 그림으로 직접 본다
에이전트(process-gpt-deepagents)는 작업 공간(샌드박스)에 있는 PDF 의 쪽과 그림 파일을 모델이 직접 보게 해야 한다(SHALL) — Claude Code 의 Read 가 PDF · 그림을 모델에 그대로 보여 주는 것과 같다. 샌드박스 글자 인식(OCR)은 마지막 수단이다.

- 도구 `view_pages(file_path, pages)`: PDF 의 쪽이나 그림 파일(png · jpg · gif · webp · bmp · tiff, 여러 쪽 TIFF 는 쪽마다)을 JPEG(긴 변 1568px, 품질 80, 그림 파일은 원래 크기보다 키우지 않음)로 그린다. `pages`는 「3」 · 「1-5」 · 「2,4,7-9」 · 「11-」, 비우면 첫 쪽부터 20쪽, 한 번에 20쪽까지다.
- 그림이 가는 곳: 도구 결과(role tool)에는 「전체 N쪽 중 a-b쪽을 그림으로 다음 메시지에 실었다 · OCR 이 필요 없다 · 나머지 쪽은 pages 로」라는 글만 두고, 쪽 그림은 바로 뒤 **사용자 메시지**의 그림 블록으로 싣는다. OpenAI 호환 API 는 도구 결과의 그림 · 파일을 받지 않으므로(Claude 는 받지만 운영은 모델을 바꿔 가며 쓴다) 어느 모델에서도 거절되지 않는다. 한 응답에서 도구를 여럿 불렀으면 그 결과들이 모두 온 뒤에 둔다.
- `read_file`로 PDF · 그림 파일을 열어도 같은 길로 간다(모델이 늘 하던 대로 열어도 쪽이 보인다). 그 밖의 파일은 지금과 같다.
- 모델 요청에는 최근 20쪽의 그림만 싣고, 그 앞의 쪽 그림 메시지는 「앞에서 보았다 — 다시 보려면 view_pages(…)」 글로 바꾼다. 대화 상태(체크포인트)는 바꾸지 않는다.
- 파일은 이 실행의 작업 공간에서만 읽는다(샌드박스 백엔드 · 다른 실행의 산출물 경로는 거절, 50MB 까지). 주소를 받아 서버가 대신 내려받지 않는다. 없는 파일 · 암호 PDF · 손상된 파일 · 다른 형식은 까닭을 담은 도구 오류로 돌려준다.
- 도구 결과의 PDF `file` 블록을 글로 바꾸는 안내(위생 미들웨어)는 「깨졌을 수 있다」 대신 `view_pages`를 가리킨다.
- 시스템 스킬 `media-reading`(모든 회사): 글 꺼내기 → 글이 비면 `view_pages` → OCR 은 마지막 수단(한국어는 `tesseract-ocr-kor` 부터), 녹음 · 영상은 `transcribe_audio`, 실패에 `retry: false`(`key_refused` 등)면 다시 부르지 않는다.

2026-12-12 운영: 그림으로 된 슬라이드 PDF 를 `read_file`로 열자 `file` 블록이 위생 미들웨어에서 「텍스트로 읽을 수 없는 내용 … 깨졌을 수 있습니다」로 바뀌었고(500KB 가 넘으면 샌드박스가 블록조차 만들지 못함), 모델은 「그림을 직접 보는 것도 이 환경에서는 안 돼요」라며 OCR 로 갔다. 묶여 있는 `pdf` 스킬도 스캔 PDF 는 pytesseract 로 OCR 하라고 안내한다. 구현은 process-gpt-deepagents PR(`feat/agent-see-pdf-pages` — `core/chat/page_view.py`, `system-skills/process-gpt-system/media-reading`).

#### Scenario: deepagents tests/test_page_view.py · 가짜 모델 — read_file 로 그림 PDF 를 연다
- **GIVEN** 작업 공간에 글자 층 없는 13쪽 슬라이드 PDF 가 있다
- **WHEN** 모델이 `read_file("/workspace/slides.pdf")`를 부른다
- **THEN** 다음 모델 요청에서 도구 결과는 「전체 13쪽 중 1-13쪽」 글이고(「텍스트로 읽을 수 없는」이 아님), 바로 뒤 user 메시지에 JPEG 그림 13장이 `image_url`로 있다

#### Scenario: deepagents tests/test_page_view.py — 함께 부른 도구 · 두 번째로 본 PDF
- **WHEN** 한 응답에서 `view_pages`와 `ls`를 함께 부르고, 다음 응답에서 다른 PDF 13쪽을 본다
- **THEN** 쪽 그림 메시지는 두 도구 결과 뒤에 오고, 세 번째 요청에는 최근 13쪽의 그림만 있으며 앞의 13쪽은 「앞에서 보았습니다 … view_pages(…)」 글이다

#### Scenario: deepagents tests/test_page_view.py — 없는 파일 · 암호 · 다른 형식
- **WHEN** 없는 파일 · 암호가 걸린 PDF · 손상된 PDF · m4a 를 `view_pages`로 연다
- **THEN** 각각 「찾지 못했어요」 · 「암호」 · 「열지 못했어요」 · 「형식」이 든 도구 오류를 돌려주고 턴은 이어진다
