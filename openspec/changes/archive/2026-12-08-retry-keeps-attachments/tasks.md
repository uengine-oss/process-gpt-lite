# 작업 — retry-keeps-attachments

바로 구현하는 change다(계획 검토 아님). 스펙 델타와 design.md는 구현 내용에 맞춰 작성했다. 완료한 항목은 체크한다.

## 1. 원인 확인

- [x] 1.1 첨부가 에이전트에 전달되는 경로 추적 — `saveAttachment`는 작업 공간이 이 서버의 디스크에 있을 때만 `/workspace/uploads`에 쓴다. 운영에서는 첨부를 포함한 턴에만 주소 · 지식 문서로 전달된다
- [x] 1.2 다른 대화로 넘어간 턴이 받는 것 — 「[이 방의 최근 결과물]」의 이름 · card뿐이다. 파일 위치 규칙은 늘 `/workspace/uploads/<사람>/`을 가리켰다
- [x] 1.3 라우터가 실패한 턴(5xx → `openTurn`이 바로 보냄)의 대화가 `context_threads`에 남지 않아 재시도에서 해당 대화를 후보로 보지 못함
- [x] 1.4 운영 기록을 읽어야 확인할 수 있는 사항(그림 주소가 404였던 이유 등)은 읽기 전용 SQL만 작성해 전달함(운영 기록은 읽지 않음)

## 2. 수정

- [x] 2.1 `server/lib/chatFileRead.js`의 `readChatFile` — 방의 파일을 식별자로 찾고(`namedFiles`), 서버가 보관된 사본을 읽어(`localCopy`) 글로 돌려줌(문서는 본문 · 그림은 모델이 옮긴 글 · 녹음은 `transcribe_audio` 값). 상한 50MB · 그림 5MB · 20000자
- [x] 2.2 `server/mcp/folders.js`의 도구 `chat_file_read`(필수 `name`, 선택 `why`) — 설명에 「다시 올려 달라고 하기 전에 먼저」 · 「주소를 브라우저 작업이나 직접 내려받기로 열지 마세요」 포함
- [x] 2.3 `server/lib/chatFolders.js`의 `caller`에 읽기 전용 옵션(`read`)과 `callerOf` 추가 — 다른 사람의 대화는 지금처럼 거절, 「사람이 지켜보는 답」 조건은 읽기에서만 제외
- [x] 2.4 같은 이름이 여럿이면 아무것도 읽지 않고 card가 붙은 후보를 돌려줌
- [x] 2.5 `server/lib/provenance.js`의 `workspaceHint(user, conv, { uploadsHere, readTool })` — 첨부가 실제로 있는 곳만 가리키며, 도구에 연결할 수 없으면 이름을 언급하지 않음. `agent.js`에서 `workspaceHostPath` · `toolState('folders')`로 계산
- [x] 2.6 `server/lib/agent.js` — 라우터가 답하지 못해 바로 넘어간 턴의 대화를 `touchContext`로 남김(`straightConv`, 제목 유지 `contextUpsert({ keepTitle })`), 메시지의 `conv`는 보낸 요청의 대화(`sentConv`)로 설정
- [x] 2.7 `server/lib/systems.js`의 공유 폴더 설명에 `chat_file_read` 추가

## 3. 대화 분류 모델

- [x] 3.1 context-router-eval 114건을 운영 LiteLLM에서 다시 실행 — frentis(logprob,json) · gpt-5.6-luna(json, 기본 추론 · `reasoning_effort: none`), 기본 · 바쁜 조건, 묶기
- [x] 3.2 판단 · 제목 호출의 토큰 상한 확인(판단 `max_tokens` 200 — luna 기본 추론은 빈 답이 나올 수 있음, 제목 80)
- [x] 3.3 결정: 바꾸지 않음(차이가 유의하지 않고 지연이 세 배이며, 잘못 나눈 경우는 줄지 않음) — k8s PR 없음

## 4. 시험 · 스펙 · 기록

- [x] 4.1 단위 CR-U-01~08 · RF-U-08 · 09
- [x] 4.2 통합 CR-I-01~04 작성(CR-I-04 실행 — CR-I-01~03은 로컬 Supabase가 꺼져 있어 실행하지 않음)
- [x] 4.3 Playwright F-CFR-01 · 02 작성(자체 스택 — 로컬 Supabase가 꺼져 있어 실행하지 않음)
- [x] 4.4 관련 회귀 단위 시험(39개 파일) — 실패 6건은 변경 전 main과 같음
- [x] 4.5 스펙 델타 `chat-file-read`(새 기능) · `chat-thread-list`, design.md(그림 두 개, `check_mermaid` 통과), 카탈로그 §141, CHANGELOG
- [x] 4.6 로컬 Supabase를 켠 뒤 CR-I-01~03 · F-CFR-01 · 02 실행 — 12-08: 단위 · 통합 26/26, 화면 2/2(시험 코드의 기대 두 곳을 고침 — e2e/README.md §141)
