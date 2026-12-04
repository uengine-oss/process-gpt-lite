# 시험과 증거

## 서버 시험

```bash
cd server && node --test test/mailCard.test.js                                   # 모델 · DB · Google 없이
cd server && node --test --test-concurrency=1 test/mailCard.integration.test.js   # 실제 DB, 가짜 모델 · Gmail · Google 캘린더
```

- `mailCard.test.js`(8): 카드의 일(「Reply」 · 문서 초안 카드는 묻지 않음), 가짜 판정 모델로 고르기(첫 글자 확률 · 문턱 아래 · JSON 대체 · 읽지 못함), 시간대 계산(받은 때의 날짜 · 서머타임 앞뒤), 가짜 JSON 모델로 일정 읽기(모델이 본 입력 · 정리된 값), 정리(시각 없음 → 종일 또는 묻기, 없는 날짜 · 시각 · 위험한 링크 버림, 끝 시각 → 길이, 다른 시간대 → 내 시각), 읽기 실패 → 빈 양식, 같은 일정 찾기.
- `mailCard.integration.test.js`(11): 메일 카드 경로를 실제 Express 라우트(`routes/mailReply.js`)에 대고 부른다(로그인만 헤더 대역). 모델 · Gmail · Google 캘린더는 가짜 `fetch`다. 가짜 캘린더는 넣은 일정을 기억하고 시간 창으로 찾으면 돌려준다. 시험이 만든 행은 끝나면 지운다.

## 화면 시험 (Playwright, `e2e/tests/feature/mail-card-calendar.spec.js`)

```bash
# 서버: 가짜 모델(이 스펙이 59967 에 띄움) · 가짜 Google(59966) · 지도 엔진 없음 · 백그라운드 일 없음 · 공용 서비스는 닫힌 포트
cd server && PRO_PORT=8793 PRO_BACKGROUND=0 PRO_LLM_BASE_URL=http://127.0.0.1:59967/v1 PRO_LLM_MODEL=fake-judge PRO_LLM_FAST_MODEL=fake-judge \
  PRO_ONTOLOGY_BOLT_URL= PRO_DEEPAGENTS_URL=http://127.0.0.1:9 PRO_CONTEXT_ROUTER_URL= PRO_MEMENTO_URL=http://127.0.0.1:9 PRO_COMPLETION_URL=http://127.0.0.1:9 \
  PRO_GOOGLE_GMAIL_URL=http://127.0.0.1:59966/gmail/v1 PRO_GOOGLE_CALENDAR_URL=http://127.0.0.1:59966/calendar/v3 \
  PRO_SCENARIOS=off PRO_FOLDERS_ROOT=/tmp/e2e-pgpt-folders node index.js
PRO_API_TARGET=http://127.0.0.1:8793 npx vite --port 5194 --strictPort
cd e2e && PGPT_URL=http://localhost:5194 API_URL=http://127.0.0.1:8793 RT_WORKERS=1 RT_FAKE_LLM_PORT=59967 RT_FAKE_GOOGLE_PORT=59966 \
  npx playwright test tests/feature/mail-card-calendar.spec.js --project=feature
```

- 가짜 판정 모델은 웨비나 카드면 일정(A), 그 밖의 카드면 그 밖의 일(C)을 94% 확신으로 고른다. 일정 읽기는 1.5초 뒤 「내일 15:00 · 1시간 · 참여 링크」를 돌려준다(「일정 정보를 읽는 중…」을 보려고). 「내일」은 시험 날 서울 날짜의 다음 날이다.
- F-MC-04 는 Gmail 메일함의 Google 연결(캘린더 권한 포함)을 서버 모듈로 보관함에 넣는다. 시험 프로세스와 서버가 같은 보관함 키 파일(`server/.vault-keyring.json`)을 쓰므로 서버 소스 옆에서만 돈다(`lib` 픽스처). 다른 작업 트리의 키로 만든 시험 계정의 데이터 키는 열 수 없어 다시 만들고, 시험 뒤에는 데이터 키를 지우지 않는다(서버가 연 키를 10분 기억한다).
- 같은 서버에 `mail-reply` · `mail-thread-flow` · `home-dismiss` · `mail-work-folder` 를 이어 돌릴 때는 `RT_FAKE_LLM_PORT=59967` 로 같은 포트를 준다. 가짜 모델이 판정 모델의 첫 글자 확률에 답하지 않으면 서버가 판정 읽기를 10분 쉬므로(`lib/decide.js`), `mail-reply` 의 가짜 모델도 이제 그 물음에 답한다.

| 스펙 시나리오 | 시험 |
|---|---|
| 예전에 만든 일정 카드 | F-MC-01 · 서버 「예전 카드: 시트를 처음 열 때 …」 |
| 판정 모델에 연결할 수 없다 | 서버 「판정 모델이 꺼져 있으면 …」 |
| 브리프의 칩을 누른다 | F-MC-02 · F-MC-08(휴대폰) |
| 시각이 없는 메일 | 단위 「일정 정리: 시각이 없으면 종일 … 아니면 묻기」 · 서버 「… 시각 · 날짜가 빠진 양식은 400」 |
| 다른 시간대의 시각 | 단위 「일정 정리: … 다른 시간대는 내 시각으로」 |
| 일정을 읽지 못한다 | 단위 「읽기에 실패하면 …」 |
| 시각을 수정해 추가한다 | F-MC-03 · 서버 「「캘린더에 추가」: 한 번 만들고 …」 |
| 같은 일정이 이미 있다 | F-MC-04 · 서버 「같은 일정이 캘린더에 이미 있으면 …」 · 단위 「같은 일정」 |
| 두 번 누른다 | F-MC-04 · 서버 「「캘린더에 추가」 …」(두 번째 누름) · 「두 번 누름이 동시에 와도 …」 |
| 데모 메일함 | F-MC-03 · F-MC-08 · 서버 「데모 메일함: …」 |
| 캘린더 권한이 없다 | 서버 「캘린더 권한이 없는 Google 연결은 …」(연결 없음 · IMAP 포함) |
| 다른 사람의 카드 | 서버 「남의 카드는 403 …」 |
| 납부 카드 | F-MC-06 · F-MC-08 · F-ML-03 · 05 |
| Reply 카드 | F-MC-05 · F-ML-01~07 |
| 한국어 화면 · 영어 화면 | F-MC-07 · F-MT-01(칩의 「답장」) |
| 웨비나 초대 메일(브리프) | 서버 「들어올 때 메일 비서가 카드의 일을 정한다」(프롬프트) · 실제 모델 확인(`results/real-model.txt`) |
| 휴대폰의 일정 카드 | F-MC-08 |

시험하지 않은 것:
- 실제 Google 캘린더에 일정을 만들기. 시험은 가짜 Google 로만 하고, 요청 모양(시작 · 끝 · 시간대 · 설명 · 장소)과 같은 일정 찾기(시간 창)를 확인한다. 실제 캘린더에는 아무것도 만들지 않았다.
- 실제 Gmail 메일함. F-MC-04 는 가짜 Gmail 이 돌려주는 원문(RFC 822)을 읽는다.
- IMAP 메일함에 Google 캘린더 연결이 따로 있는 경우. 지금 Lite 의 Google 연결은 Gmail 메일함 연결과 함께여서 이 조합은 실제로 생기지 않는다. 코드는 Google 연결에 캘린더 권한이 있으면 IMAP 이어도 Google 에 넣고, 없으면 403 을 돌려준다(서버 시험은 연결 없음만).

## 결과

- `results/unit.txt`: 서버 시험. 새 `mailCard` 8/8 · `mailCard.integration` 11/11. 회귀(mailReply · filing · mailFlow · mailWork · homeCards · mailPollRace · google · youtube · llm-logprob · lang · en-fix · ontology-mailbody) 모두 통과.
- `results/e2e.txt`: F-MC-01~08 8/8(세 번 되풀이 24/24). 같은 서버에 이어 돈 메일 묶음(F-ML · F-MT · F-HD · F-MW)까지 29/29. 다른 묶음 3개 실패는 기준 커밋에서도 똑같이 실패한다(환경).
- `results/real-model.txt`: 실제 모델(회사 게이트웨이)로 허구 메일 4통의 판정과 일정 읽기, 메일 비서의 `kind`.
- 화면: `results/f-mc-*.png`
  - `01a` 예전 카드: 판정 · 「일정 정보를 읽는 중…」(머리가 이미 「일정 추가」) · `01b` 읽은 양식(답장은 「답장도 쓰기」 아래)
  - `02a` 「오후 브리프」의 칩 「일정 추가 · …」 · `02b` 칩으로 연 같은 양식
  - `03` 시각을 16:30 · 1시간 30분으로 고쳐 넣은 뒤 「기록했어요 · …」(데모 메일함)
  - `04a` Google: 「캘린더에 추가했어요 · …」 · 「캘린더에서 보기」 · `04b` 같은 웨비나의 둘째 메일: 「이미 캘린더에 있어요」
  - `05` Reply 카드는 그대로(머리 「답장」, 초안 바로)
  - `06a` Pay 카드: 「에이전트에게 맡기기」가 큰 단추 · `06b` 「답장도 쓰기」를 누른 뒤
  - `07a` Home · 칩의 「일정 추가 · 납부 · 답장 · 검토」 · `07b` 대화 › 메일 · `07c` 영어 화면(Add to calendar · Pay · Reply · Review, 양식)
  - `08a`~`08d` 390px: 칩 · 양식 · 「기록했어요」 · 맡기기 카드

---

# 답장만이 아닌 할 일 줄 · 메일 멘션 (2026-11-24 「메일에 대해서 무조건 답장만 하지는 않는다 …」)

## 서버 시험

```bash
cd server && node --test test/mailFollow.test.js                                   # 모델 · DB 없이
cd server && node --test --test-concurrency=1 test/mailFollow.integration.test.js   # 실제 DB · git · Express 라우트, 가짜 모델 · deepagents · Gmail
```

- `mailFollow.test.js`(9): `chooseSome`(첫 글자 확률 문턱 · 개수 · JSON 대체 · 읽지 못함), 가짜 판정 모델로 다음 할 일 고르기(보기 = 카탈로그 − 고정 − 맞지 않는 것 + 「그 밖」, 판정이 읽은 메일 상태), 시트의 줄(고정이 먼저 · 할 일을 말함 · 결과가 남는 곳 · 지도가 읽은 프로세스 · 실행한 일), 끌기 내용(`mailItem` · `validItem` · 놓는 곳의 말 · 서버 `normItem`), 메일 멘션 권한 상태(주인 · 공유받음 · 요약 · 요청함 · 없어짐)와 메시지에 남는 모양(본문 없음), 에이전트가 읽는 메일 맥락(보낸 사람 · 받는 사람 · 받은 때 · 제목 · 첨부 · 스레드 링크 · 이어진 일 · 본문 자르기), Home 카드의 한 줄, 영어 화면의 줄(스킬의 labelEn · saysEn).
- `mailFollow.integration.test.js`(5): 할 일 줄(판정 모델이 고른 것이 카드에 남고 다시 묻지 않음 · 판정 모델이 꺼지면 고정만 · 남의 카드 403) · 「이 회사 알아보기」(에이전트 요청의 메일 맥락 · Lite 가 아는 것 · 메인 채팅의 새 대화와 `context_threads` · 카드의 자리 · 두 번 눌러도 한 번) · 인스턴스에 이어진 메일(인스턴스 대화 · 작업 폴더의 `조사/01_…md` · 다음 단계가 읽음 · 메인 채팅은 그대로) · AI 채팅에 놓은 메일(`runTurn` → 에이전트 요청에 메일 맥락, 남의 메일은 칩에 까닭) · 메신저의 메일 멘션(요약만 → 본문 보기 요청 → 주인이 공유 → 본문, 방 밖 404, 공유를 그만두면 다시 403, 방에 남는 것에 본문 없음).

## 화면 시험 (Playwright, `e2e/tests/feature/mail-follow-up.spec.js`)

```bash
# 서버: 가짜 모델(이 스펙이 59981 에 띄움) · 가짜 deepagents(59982) · 지도 엔진 없음 · 백그라운드 일 없음
cd server && PRO_PORT=8869 PRO_BACKGROUND=0 PRO_LLM_BASE_URL=http://127.0.0.1:59981/v1 PRO_LLM_API_KEY=test PRO_LLM_MODEL=fake-judge PRO_LLM_FAST_MODEL=fake-judge \
  PRO_ONTOLOGY_BOLT_URL= PRO_DEEPAGENTS_URL=http://127.0.0.1:59982 PRO_CONTEXT_ROUTER_URL= PRO_MEMENTO_URL=http://127.0.0.1:9 PRO_COMPLETION_URL=http://127.0.0.1:9 PRO_JUDGE_URL= \
  PRO_GOOGLE_GMAIL_URL=http://127.0.0.1:59983/gmail/v1 PRO_GOOGLE_CALENDAR_URL=http://127.0.0.1:59983/calendar/v3 \
  PRO_SCENARIOS=off PRO_FOLDERS_ROOT=/tmp/e2e-pgpt-folders node index.js
PRO_API_TARGET=http://127.0.0.1:8869 npx vite --port 5269 --strictPort
cd e2e && PGPT_URL=http://localhost:5269 API_URL=http://127.0.0.1:8869 RT_WORKERS=1 RT_FAKE_LLM_PORT=59981 RT_FAKE_AGENT_PORT=59982 RT_FAKE_GOOGLE_PORT=59983 \
  npx playwright test tests/feature/mail-follow-up.spec.js --project=feature
```

- 같은 서버에 `mail-card-calendar` · `mail-reply` · `mail-thread-flow` · `messenger-file-mention` 을 이어 돌릴 때는 같은 `RT_FAKE_LLM_PORT` · `RT_FAKE_AGENT_PORT` · `RT_FAKE_GOOGLE_PORT` 를 준다(그 묶음들이 같은 포트에 자기 가짜를 띄운다).
- 가짜 판정 모델은 「다음에 할 일은」 질문에 「회의 잡기」 0.5 · 「제안서 초안」 0.3을 준다. 가짜 deepagents는 「회사를 알아봐 주세요」 요청에 1.5초 뒤 「# haneul-data.example 알아보기 …」로 답한다(「하는 중…」을 보기 위해). `/mcp/common`에는 빈 서버 목록과 허용 목록을 읽는다는 `capabilities`로 답한다(후속 작업은 그런 서비스에만 보낸다). F-MF-02는 알아보기 요청의 허용 목록(`pgpt-browser` · `fetch_webpage` · `write_todos`)도 확인한다. 메일함은 데모 메일함이다(보내지 않음).
- 끌기는 Playwright 의 DataTransfer 끌기 이벤트로 시험한다(`dragstart` 는 끄는 것에, `dragenter` · `dragover` · `drop` 은 놓는 곳에).
- 사람 · 회사 · 메일은 지어낸 것이다(한지우 · 서민재, 하늘데이터 윤서진, `haneul-data.example`).

| 스펙 시나리오 | 시험 |
|---|---|
| 답장 시트의 줄 | F-MF-01 · 서버 「시트의 할 일 줄 …」 |
| 무엇을 할지 먼저 말한다 | F-MF-01 · F-MF-06 |
| 협업 제안 메일 | F-MF-01 · 단위 「할 일 고르기(가짜 판정 모델)」 · 서버 「시트의 할 일 줄 …」 |
| 판정 모델에 연결할 수 없다 | 서버 「… 판정 모델이 꺼지면 고정만(남기지 않음)」 · 단위 `decideFollow` null |
| 지도가 읽은 프로세스 | 단위 「시트의 줄 …」(‘견적 요청’ 시작) — 화면은 `mail-thread-flow` 의 「새로 시작」과 같은 요청 |
| 회사를 알아본다 | F-MF-02 · 서버 「「이 회사 알아보기」 …」 |
| 인스턴스에 이어진 메일 | 서버 「인스턴스에 이어진 메일 …」 |
| 두 번 누른다 | 서버 「「이 회사 알아보기」 …」(두 번째 요청) |
| 채팅에서 이어 간다 | F-MF-03 · 서버 「AI 채팅에 놓은 메일 …」 |
| Home 카드를 AI 채팅에 끈다 | F-MF-04(카드 · 시트 손잡이) |
| 다른 사람의 메일 | 서버 「AI 채팅에 놓은 메일 …」(404 · 칩에 까닭) |
| 동료는 요약만 본다 | F-MF-05 · 서버 「메신저의 메일 멘션 …」 · 단위 「메신저의 메일 멘션 권한 …」 |
| 요청과 공유 | F-MF-05 · 서버 「메신저의 메일 멘션 …」 |
| 대화방에 공유 | 스펙 `mail-room-share` F-MR-01~04 (F-MF-07 은 그쪽으로 옮김) |
| 휴대폰의 답장 시트 | F-MF-06(밝은 · 밤) |

시험하지 않은 것:
- 실제 모델 · 실제 deepagents 로 회사를 알아보는 것(웹 검색 · 브라우저가 실제로 무엇을 찾는지). 시험은 가짜 deepagents 가 받은 요청의 모양(메일 맥락 · Lite 가 아는 것 · 대화 id)과 답이 남는 자리를 확인한다.
- 에이전트가 프롬프트의 「메일을 보내거나 일정을 만들지 마세요」를 지키는지. 2026-12-04부터 후속 작업 턴과 그 대화로 가는 턴에는 그 일에 필요한 도구만 붙으므로(아래 「후속 작업 턴의 도구 · 받은 메일은 자료로」) 이 턴에는 메일 · 일정 · 게시 도구가 없다.
- 실제 Gmail 의 스레드 링크를 누르는 것(링크 모양만 단위 시험).
- 사람이 마우스로 하는 실제 끌기(시트가 흐려지고 아래가 놓기를 받는 것은 `.veil.passing` 으로만 확인). 휴대폰에는 끌기가 없다.
- 영어 화면의 할 일 줄(서버는 `labelEn` · `saysEn` 을 주고 화면 낱말은 사전에 넣었지만, 영어 화면 스크린숏은 찍지 않았다).

## 결과

- `results/mail-follow-unit.txt`: 새 `mailFollow` 9/9 · `mailFollow.integration` 5/5, 회귀 17개 파일 모두 통과(`fileMention.test.js` 의 「모르는 종류」 예가 `mail` 이던 것을 다른 이름으로 바꿈).
- `results/mail-follow-e2e.txt`: F-MF-01~07 8/8(두 번 되풀이 16/16). 회귀: mail-reply 7/7 · mail-thread-flow 7/7 · messenger-file-mention 12/12 · chat-thread-list 10/10 · chat-artifacts 8/8 · chat-agent-picker 7/7 · mail-card-calendar 7/8(F-MC-06 은 밤 테마 때문에 기준 커밋에서도 똑같이 실패).
- 화면: `results/f-mf-*.png`
  - `01a` 답장 시트 — 원문 아래 「이 메일로」 줄, 그 아래 답장 · `01b` 「이 회사 알아보기」가 할 일을 말함 · `01c` 답장을 보낸 뒤(줄은 그대로)
  - `02a` 「이 회사 알아보기 · 하는 중…」 · `02b` 「회사 알아본 결과 · 열기」 · `02c` Home 카드의 같은 줄 · `02d` 그 메일의 대화(요청 · 메일 칩 · 답)
  - `03a` 채팅 입력창의 메일 칩 · `03b` 에이전트의 답과 보낸 말의 메일 칩
  - `04a` Home 카드를 끄는 동안 「AI에게 이 메일로 묻기」 · `04b` 시트 손잡이를 끄는 동안 흐려진 시트
  - `05a` 메신저 위 「여기에 놓으면 메일을 멘션해요」 · `05b` 메일 칩(「본문도 공유」 꺼짐) · `05c` 동료의 요약 카드 · `05d` 공유된 뒤 본문
  - `06a` · `06b` 390px 밝은 · 밤 테마 — 한 줄의 할 일(옆으로 넘김)과 할 일의 말

---

# 내가 보낸 메일 (2026-11-26 「이 메일은 내가 보낸건데 왜 내가 받은걸로 뜨는건가.」)

## 서버 시험

```bash
cd server && node --test test/mailSelf.test.js                                     # DB · Google 없이, Gmail 모양의 고정물
cd server && node --test --test-concurrency=1 test/mailSelf.integration.test.js    # 실제 DB, 가짜 모델 · Gmail, 지도 · 마이닝 · 초안의 시작은 대역
cd server && MO_BFF_PORT=8965 node test/mail-own-sent.e2e.mjs                      # 실제 서버 · 실제 DB, 가짜 Google(동의 · 메일함 · 스레드 · send-as) · 가짜 메일 비서
```

- `mailSelf.test.js`(7): 보낸 사람 주소와 받는 사람 목록 읽기(표시 이름 · 인코딩된 이름 · 꺾쇠 · 대소문자, 이름 안의 쉼표, 주소가 아닌 값), 사용자가 보낸 메일 구분하기(SENT 라벨 · 회사 주소에서 고객에게 보낸 메일의 사본 · 숨은 참조 사본 · 별칭으로 보낸 메일, 표시 이름만 같고 주소가 다르면 다른 사람의 메일), 자신에게만 간 메일(자신에게 쓴 메모 · 보낸 사람을 바꾸는 전달 규칙 · 받는 사람이 없는 메일은 받은 메일로, SENT 라벨이 있으면 사용자의 메일로 판단), 별칭으로만 일치하는 메일(그룹이 「… via 다온 영업」으로 다시 쓴 고객 글의 Reply-To · X-Original-Sender, 동료가 공용 주소로 보낸 메일은 다른 사람의 메일), send-as 주소(기본 주소는 사용자 자신의 주소로, 확인된 주소 중 별칭으로 다루는 주소만 별칭으로 판단, 그룹 · 확인 대기 주소는 제외, 사람과 메일함별로 한 시간 동안 기억, 거절 · 연결 끊김 시 빈 목록, 시간 제한), 스레드(원래 보낸 사람이나 해당 메일의 Reply-To 주소로 나중에 보낸 메일이 있으면 이미 답한 메일로 판단, 참조에 넣은 경우 포함, 동료에게만 전달 · 초안 · 예약 발송 · 스팸 · 휴지통 · 상대가 그보다 나중에 보낸 메일 · 읽지 못한 스레드는 제외, 도착 시각 순서, 스레드마다 한 번 · From · To · Cc 메타데이터만 · 연결의 토큰 · 시간 제한), 답장 카드 식별.
- `mailSelf.integration.test.js`(1): 견적서를 요청한 메일 세 통 가운데 이미 답한 메일은 메일 비서에게 `answered: true`로 전달되며 답장 카드가 없다. 동료에게 전달만 한 메일과 새 메일은 답장 카드가 남는다. 프로세스 마이닝은 세 통을 모두 읽고, 회사 프로세스 지도도 카드가 없는 이미 답한 메일을 읽는다. 초안 단계에서는 이미 답한 메일만 「이미 답함」으로 전달받는다.
- `mail-own-sent.e2e.mjs`(2): Lite 주소와 다른 Google 계정을 「휴대폰에서 연결」로 연결한 뒤 메일함을 읽는다. 회사 주소에서 고객에게 보낸 메일의 사본과 별칭으로 고객에게 보낸 메일에는 카드가 없고, 메일 비서도 이를 읽지 않는다. 이 메일들은 읽은 메일로 남고 보관함에 들어간다. 이미 답한 메일은 메일 비서에게 `answered: true`로 전달되며, 「Reply」 카드는 없고 「Review」 카드는 남는다. 해당 메일에서 요청한 견적서의 초안은 회신 카드(`drafts`)가 아니라 「파트너상사 견적서 초안 검토」 카드(`kind: task`, `drafted`)에 생성된다. 자신에게 쓴 메모, 그룹이 「오하늘 via 다온 영업」으로 다시 쓴 고객 글, 동료가 별칭으로 다루지 않는 그룹 주소(help@)로 보낸 메일, 이름은 같지만 주소가 다른 메일, 고객 메일은 카드로 생성된다. 브리프의 칩은 메일 비서의 카드만 가리킨다. 다시 읽으면 새 메일은 0통이다. 데모 메일함에서 Lite 주소로 나에게만 온 연습 메일(받는 사람이 나뿐)도 메일 비서가 읽으며 카드로 생성된다.
- 가짜 메일 비서는 받은 메일마다 답장 카드를 만든다. 실제 모델도 누가 사용자인지 모르면 같은 방식으로 동작했다. 따라서 이 시험은 서버가 어떤 메일을 메일 비서에게 전달하는지 확인한다.

## 화면 시험: F-MC-09

위의 `mail-card-calendar.spec.js`와 동일한 서버와 명령으로 실행한다. 가짜 Google(59966)에 메일함 목록 · 메시지 · 스레드 · send-as를 추가하고, 가짜 모델(59967)에 메일 비서를 추가했다. 390px Home에서 사용자가 보낸 메일 두 통(회사 주소에서 고객에게 보낸 메일의 사본 · 별칭으로 고객에게 보낸 메일)과 고객 메일 한 통을 읽으면 「답장 · 오하늘님께 「견적 문의」 회신」 카드 하나만 표시된다.

| 스펙 시나리오 | 시험 |
|---|---|
| 회사 주소에서 보낸 메일의 사본 | F-MC-09 · `mail-own-sent.e2e.mjs` 첫 번째 시험 · 단위 시험 「내 메일 …」 |
| send-as 별칭으로 보낸 메일 | F-MC-09 · `mail-own-sent.e2e.mjs` 첫 번째 시험 · 단위 시험 「내 메일 …」 · 「send-as 주소 …」 |
| 자신에게만 보낸 메일 | `mail-own-sent.e2e.mjs` 두 시험 모두 · 단위 시험 「나에게만 간 메일 …」 |
| 그룹이 다시 쓴 고객 메일 | `mail-own-sent.e2e.mjs` 첫 번째 시험 · 단위 시험 「별칭으로만 맞으면 …」 · 「send-as 주소 …」 |
| 이미 답한 메일 | `mail-own-sent.e2e.mjs` 첫 번째 시험 · `mailSelf.integration.test.js` · 단위 시험 「스레드 …」 |
| 동료에게 전달만 한 메일 | `mailSelf.integration.test.js` · 단위 시험 「스레드 …」 |
| 이미 답한 메일이 문서를 요청한다 | `mailSelf.integration.test.js`(지도 · 마이닝 · 초안 단계) · `mail-own-sent.e2e.mjs` 첫 번째 시험(실제 초안 카드) |
| 이름이 같은 다른 사람 | `mail-own-sent.e2e.mjs` 첫 번째 시험 · 단위 시험 「내 메일 …」 |
| 휴대폰 Home | F-MC-09 |

시험하지 않은 항목:
- 실제 Gmail. 가짜 Gmail은 `-in:sent`를 개별 메일에 적용한다(실제 Gmail의 메일 목록도 같은 방식으로 동작한다고 가정했지만, 실제 계정에서는 확인하지 않았다). SENT 라벨이 붙은 메일이 목록에 포함되는 경우는 단위 시험에서만 확인한다.
- 실제 send-as 응답(Workspace 그룹 주소의 `treatAsAlias`, 외부 별칭의 확인 상태)과 실제 Google 그룹이 다시 쓴 메일의 머리글. 가짜 응답은 Gmail API 문서와 그룹의 DMARC 다시 쓰기 형식을 따랐다.
- 실제 문서 초안의 내용. 시험 서버에는 deepagents가 없어 초안 카드만 확인하고 파일은 만들지 않는다.
- IMAP 메일함. 스레드가 없어 사용자가 이미 답한 메일인지 알 수 없으며, 주소와 받는 사람만 비교한다. 데모 메일함에는 받는 사람이 없어 사용자가 보낸 메일로 판단하는 경우가 없다.
- 사용자가 Lite가 모르는 다른 주소에서 보낸 메일. 표시 이름이 같아도 현재와 같이 카드가 생성된다(의도한 동작이다).

## 결과

- `results/own-sent-unit.txt`: `mailSelf` 7/7 · `mailSelf.integration` 1/1, 메일 관련 서버 시험을 합쳐 18개 파일 146/146. 검토 전 코드(c151932)에서 `mailSelf.integration`은 동료에게 전달한 메일까지 이미 답한 메일로 보아 실패한다.
- `results/own-sent-e2e.txt`: `mail-own-sent.e2e.mjs` 2/2. 검토 전 코드에서는 둘 다 실패하고(자신에게 쓴 메모 · 「via」로 다시 쓴 고객 글 · 그룹 주소까지 사용자의 메일로 숨김), 고치기 전 코드(origin/main)에서는 첫 시험이 실패한다(사용자의 메일 두 통과 이미 답한 메일에도 「Reply」 카드). 둘째 시험은 origin/main에서도 통과한다(자신에게 쓴 메모를 숨기지 않는지 지키는 시험).
- `results/own-sent-playwright.txt`: F-MC-01~09 9/9와 같은 서버에서 이어 실행한 메일 시험 묶음(F-HD · F-ML · F-MT · F-MW) 30/30. 고치기 전 코드에서 F-MC-09는 actions가 3이 되어 실패한다.
- `google-connect.e2e.mjs`(가짜 Google을 함께 쓰는 시험): 10/10.
- 화면: `results/f-mc-09-phone-own-sent.png`(390px Home, 고객 메일 카드 하나)

---

# 후속 작업 턴의 도구 · 받은 메일은 자료로 (2026-12-04)

후속 작업(`do: agent` — 이 회사 알아보기 · 회의 잡기 · 제안서 초안 · 견적서 초안 · 검토해서 정리)은 작업별 대화(`mail-<일>-<16진수 20자리>`)에서 실행된다. 그 대화로 가는 턴에는 해당 작업에 필요한 도구만 붙고(숨김 목록과 허용 목록 — 허용 목록은 에이전트 서비스의 기본 도구에도 적용됨, 2026-12-04 M-1204-18), 받은 메일과 「Lite 가 아는 것」은 자료 블록으로 들어간다. 그 대화는 다른 턴의 맥락으로 쓰지 않는다. 표는 스킬 규칙 `follow.tools`(`skills/mail-card-actions/rules.json`)에 있다. 서버 코드는 `server/lib/mailFollow.js`(`turnTools` · `followTools` · `followTurnHide` · `convTools` · `followConvNear` · `taskVars` · `followTitle` · `knownAbout` · `inert` · `mailAsData` · `knownAsData` · `noteOf`), `lib/followConv.js`(`followKeyOf` · `routerLease` · `whileFiling` · `routedWithoutLists`), `lib/agentMeta.js`(`hiddenLists` · `allowOf` · `bothAllow` · `agentMetadata` · `hiddenRun`), `lib/agentTools.js`(`attachedServers` · `serverNames`의 `capabilities`), `lib/agent.js`(`delegate`의 `hide`, 대화의 목록, 먼저 묻기, `touchContext`), `lib/context/items.js` · `refer.js` · `digest.js`(후속 작업 대화를 맥락에서 제외)에 있다.

## 서버 시험

```bash
cd server && node --test test/mailFollow.test.js test/agentTools.test.js            # 모델 · DB 없이
cd server && node --test --test-concurrency=1 test/mailFollow.integration.test.js   # 실제 DB · git · Express 라우트, 가짜 모델 · deepagents
```

- `mailFollow.test.js` · `agentTools.test.js`의 MF-U-01~20:
  - MF-U-01: 사례 JSON `server/test/mail-follow-tools-cases.json`(7개)으로 작업별로 남기는 서버와 숨기는 서버, 허용 목록(남기는 서버 + `allowTools`)을 확인한다. 이름으로 읽기 · 쓰기를 구분할 수 없는 회사 서버도 숨기고, 표에 없는 작업에는 아무 서버도 남기지 않으며, 목록이 비어 있어도 `process-gpt-mcp`는 숨긴다.
  - MF-U-02: 함께 제공되는 스킬의 표를 확인한다. 알아보기만 `pgpt-browser`를 남기고 나머지 작업은 남기는 서버가 없는지, `hide`는 `process-gpt-mcp`인지, 연결 도구의 쓰기 도구가 `hideTools`에 있고(읽기 도구는 제외) 목록이 에이전트가 읽을 수 있는 길이(50) 이내인지 확인한다. `allowTools`에 에이전트 작업마다 한 줄이 있는지, 알아보기는 `fetch_webpage` · `write_todos`, 회의 잡기 · 검토는 `write_todos`, 제안서 · 견적서는 파일 도구와 `execute`를 쓰는지, 어느 작업에도 `task` · `request_human_input`이 없고 `hideTools`와 겹치지 않는지 확인한다.
  - MF-U-03: 서버 목록을 읽지 못하면(공통 목록 404 포함) 503 `tools_unknown`이 되고, 에이전트 서비스의 `capabilities`에 `allowed_tool_servers` · `allowed_tools`가 없으면(없음 · 숨김 키만 · 하나만) 503 `tools_unsupported`가 되며, 읽을 수 있으면 그 목록에 따라 정해지는지 확인한다. `attachedServers`가 `capabilities`를 함께 돌려주는지도 확인한다.
  - MF-U-04: `mailAsData`를 확인한다. 「[받은 메일 — 자료]」 줄이 있고, 같은 낱말로 여닫는 두 줄 사이에 정리한 메일 맥락이 들어가며(인용 표시 「>>>」는 「>>」), 낱말은 호출할 때마다 새로 만들고, 맺는 줄이 붙는지 확인한다.
  - MF-U-05: 회사 스킬에 `follow.tools`가 없거나 일부만 있을 때의 기본값을 확인한다.
  - MF-U-06: `hiddenLists` · `agentMetadata` · `hiddenRun`을 확인한다. 회사 설정을 우선하고 턴의 설정은 더하기만 하며, 중복은 한 번만 넣고, 길이를 넘으면 `over`가 되고, 시작된 도구를 이름이나 서버로 식별하는지 확인한다. 허용 목록은 비어 있어도 두 키를 모두 보내고, 허용 목록이 없으면 키도 없으며, 50개를 넘으면 `over`가 되는지, 허용 목록 밖의 도구(허용한 이름도 아니고 허용한 서버의 도구도 아닌 것)를 식별하고 숨김을 우선하는지, `bothAllow`가 두 목록의 교집합을 내는지 확인한다.
  - MF-U-07: 할 일 줄에 보낸 사람이 쓴 글이 없는지 확인한다(도메인 · 이름 · 제목 없음, 세 자리는 아래 자료를 가리키는 말로 채움). 낱말로 된 긴 도메인은 받은 메일 블록 안에만 있고, 도메인은 63자 이하의 호스트 이름일 때만 쓴다. 이름은 한 줄로 60자까지 쓴다.
  - MF-U-08: `inert` · `inertBody` · `dataMail`을 확인한다. 보이지 않는 글자(태그 · 방향 제어 · 폭 없는 글자 · 변이 선택자 · 소프트 하이픈 · 한글 채움 문자 · 서식 글자)를 제거하고, 줄 · 문단 구분 문자를 줄바꿈으로 바꾸며, 닮은 꺾쇠(수학 · 장식 · 기술 · 굽은 꺾쇠 포함)나 닮은 따옴표가 세 개 이상 이어지면 두 개로 줄이는지 확인한다.
  - MF-U-09: `knownAsData`가 「Lite 가 아는 것」을 같은 낱말을 쓰는 별도 블록으로 넣는지 확인한다.
  - MF-U-10: `followTurnHide`가 `request_human_input`을 숨김 목록에 더하고 허용 목록에서는 빼는지, 허용 목록을 늘 함께 넘기는지 확인한다. 회사 설정과 합쳐 50개면 시작하고, 51개면 503 `tools_over`(한국어 사유)가 된다.
  - MF-U-11: 목록이 길면 `delegate`가 아무것도 보내지 않고 한국어 사유(`FOLLOW_OVER_TEXT`)로 끝나는지, 멈춘 턴의 문구(`HELD_TOOL_TEXT` · `FOLLOW_CONV_TEXT`)가 맞는지 확인한다.
  - MF-U-12(`agentTools.test.js`): `serverNames`가 공통 목록 404와 연결 실패를 알 수 없는 상태로 처리하는지, 도구 화면(`forTenant`)은 404를 이전처럼 「없음」으로 처리하는지, 공통 목록 응답의 `capabilities`(문자열인 것만)를 함께 돌려주는지 확인한다.
  - MF-U-13: `followConvId` · `followKeyOf`(메일 초안의 대화 `mail-<24자리>`는 아님), `convTools`(해당 작업의 목록, 사람에게 묻기는 숨기지 않고 허용 목록에 더함, 정하지 못하거나 허용 목록을 지원하지 않으면 503), `followConvNear`(행 있음 · 없음 · 읽지 못하면 있다고 판단)를 확인한다.
  - MF-U-14: 회사 스킬의 `hide`가 기본값에 더해지는지 확인한다.
  - MF-U-15: `knownAbout`이 이전 메일(카드 · 메일 보관함)과 지도에 있는 건만 찾고 공유 폴더는 찾지 않는지, 스킬에 `knownFiles`가 없는지, 시트의 안내(`says` · `saysEn`)도 이전 메일과 지도만 언급하는지 확인한다.
  - MF-U-16: 먼저 묻기를 확인한다. 채팅이 후속 작업 대화에 있으면 읽지 않고 먼저 묻고, 남기는 중이어도 먼저 묻는다. `followConvNear`의 문장은 7일 동안 턴이 없던 행을 지우고 남아 있는 행을 읽는다. 남기기(`whileFiling`)는 먼저 잡힌 임대(`routerLease`)가 반환될 때까지 기다리고, 30초가 지난 임대는 기다리지 않는다. `routedWithoutLists`는 목록 없이 후속 작업 대화로 간 판단 모델의 턴만 가려낸다.
  - MF-U-17: `contextRows`가 후속 작업 대화를 내보내지 않는지, 자동 참고의 직전 턴(`turnTexts`)에서 후속 작업의 요청과 답이 빠지는지, `buildDigest`가 요약을 만들지 않는지 확인한다. 제목(`followTitle`)에는 작업 이름만 쓰고, 작업 폴더의 메모(`noteOf`)는 자료임을 밝히는 줄로 시작하며 답은 쓴 그대로(그림 글자 · 결합 문자 유지) 들어간다.
  - MF-U-18: `delegate`의 라우터 단계를 대역으로 확인한다(`routerFirst` · `throughRouter` · `stopUnlisted`). 채팅이 머물던 대화(`current`)가 후속 작업 대화이면 먼저 묻고 임대를 바로 돌려준다. 판단 모델이 답하지 않으면 머물던 대화로 곧장 보내고, 확인이 실패하면 있다고 본다. 후속 작업 대화가 없으면 후보에서 그 대화를 빼고 판단 모델이 응답할 때까지(실패해도) 임대를 잡는다. 목록 없이 그 대화로 간 턴은 한 번만 멈춘다. `lib/agent.js`가 이 함수들을 호출하는지도 확인한다.
  - MF-U-19: `withoutFollow`가 앞단 라우터와 턴 계획이 읽는 최근 메시지에서 서버가 후속 작업 턴에 남긴 요청 · 답(`follow` · `context.conversationId` · `conv`)을 빼고, 사람이 직접 쓴 말(`follow`가 없는 사람의 행)은 남기는지(`followRow` · `turnTexts`), 방의 작업 목록(`taskCardLines` · `taskNote` · `taskContext`)에서 후속 작업 턴이 시작한 작업이 빠지는지, 곧장 보낸 턴의 `touchFollowConv`가 작업 이름만으로 행을 남기는지(`whileFiling` 안에서) 확인한다.
  - MF-U-20: `routerRows`가 지금 답하는 메시지를 id로 찾아 맨 끝에 두는지 확인한다. 그 메시지 뒤에 후속 작업의 답이 들어와도 그 답은 빠지고, 다른 대화의 답은 그 메시지 앞에 남는다. 다시 하기에서는 예전 메시지가 맨 끝에 오고, 그 행이 없으면 지금 메시지의 글을 맨 끝에 더한다.
- `mailFollow.integration.test.js`의 MF-I-01~06:
  - MF-I-01: 「이 회사 알아보기」 요청을 확인한다. 할 일 줄에는 보낸 사람의 이름과 도메인이 없고, 받은 메일 블록 · 「Lite 가 아는 것」 블록(같은 낱말 사용) · 맺는 줄이 있으며, 「사용자가 가리킨 메일」 머리글은 없다. `hidden_tools`에는 회사 설정의 메일 도구 · 쓰기 도구 · `request_human_input`이 있고, `hidden_tool_servers`에는 `gmail-mcp` · `process-gpt-mcp`와 회사 행에서 켜진 서버 중 `pgpt-browser`를 제외한 서버가 모두 있다. `context_threads`의 행에는 제목 「이 회사 알아보기」와 답이 없는 요약이 있다.
  - MF-I-02: 회의 잡기 · 제안서 초안 · 견적서 초안 · 검토해서 정리의 숨김 목록(남길 서버 없음)과 작업별 허용 목록, 블록, 해당 작업의 대화를 확인한다. 턴에 넘긴 목록은 그 대화의 목록이다(`hide.conv`).
  - MF-I-03: 서버 목록을 읽지 못하거나, 에이전트 서비스가 허용 목록을 읽는다고 알리지 않거나, 목록이 50개를 넘으면 `runFollow`가 503(`tools_unknown` · `tools_unsupported` · `tools_over`)으로 바로 거절하는지 확인한다. 라우트도 503으로 응답해야 하고, 카드에 실행이 남지 않으며, 채팅에는 메시지가 없다. 다시 누르면 실행된다.
  - MF-I-04: 이름으로 숨긴 도구나 숨긴 서버(`connectors`)의 도구가 시작되거나, 허용 목록에 없는 도구(`write_file`)가 시작되면 턴이 멈추고 실행은 실패하며, 응답에 「이 일에 붙이지 않은 도구(…)」가 남는지 확인한다. 슬랙 · GitHub를 언급하는 메일에도 요청에 연결 도구 안내가 붙지 않아야 하고, 요청의 허용 목록은 서버 없음 · `write_todos`다.
  - MF-I-06: 후속 작업의 대화로 가는 다음 턴에 해당 작업의 목록(사람에게 묻기 제외)과 허용 목록(`write_todos` · `request_human_input`)이 붙는지 확인한다. 다른 대화에는 붙지 않고, 목록을 정하지 못하거나 에이전트 서비스가 허용 목록을 지원하지 않으면 보내지 않는다.
  - 인스턴스에 연결된 메일: 턴이 해당 방 안의 `mail-research-…` 대화로 가고, 인스턴스 방이 머물던 대화는 그대로인지 확인한다. 작업 폴더의 메모(`조사/01_<날짜>_이 회사 알아보기.md`)는 「> [자료] 받은 메일을 읽고 「이 회사 알아보기」로 만든 결과예요.」로 시작한다.

| 스펙 시나리오 | 시험 |
|---|---|
| 회사를 알아보는 턴의 도구 | MF-I-01 · MF-U-01 · MF-U-02 · MF-U-15 |
| 알아보기 턴에 보이는 도구 | 실제 모델 `results/mail-follow-tools-live.md` |
| 일마다 남기는 서버 | MF-I-02 · MF-U-01 |
| 도구를 정하지 못한다 | MF-I-03 · MF-U-03 · MF-U-12 |
| 에이전트 서비스가 허용 목록을 지원하지 않는다 | MF-I-03 · MF-U-03 · MF-U-12 |
| 숨길 것이 50개를 넘는다 | MF-I-03 · MF-U-10 · MF-U-11 |
| 붙이지 않은 도구가 시작된다 | MF-I-04 · MF-U-06 |
| 단추로 시작한 턴에서 에이전트가 질문하려 한다 | MF-U-10 · MF-U-11 · MF-I-01(목록) |
| 알아본 대화에서 이어서 말한다 | MF-I-06 · MF-U-13 |
| 판단 모델이 그 대화로 이어 준다 | MF-U-13 · MF-U-16 · MF-U-18(`routerFirst` · `stopUnlisted`) — 판단 모델을 켠 시험은 없음 |
| 그 대화의 질문에 답한다 | MF-U-13(`convTools`) — 이어 가기 턴은 같은 `delegate` 경로 |
| 다음 턴의 도구를 정하지 못한다 | MF-I-06 · MF-U-13 |
| 채팅이 그 대화에 머물러 있다 | MF-U-16 · MF-U-18 |
| 7일 동안 턴이 없던 대화 | MF-U-16(행을 지우는 문장 · 후보에서 제외하는 처리는 `delegate`) |
| 대화를 남기는 동안 보낸 메시지 | MF-U-16(`routerLease` · `whileFiling`) · MF-U-18(`throughRouter`) |
| 카드에서 연 대화에서 계속 말한다 | MF-U-19(`touchFollowConv`) — `delegate`의 호출은 MF-U-18에서 확인 |
| 인스턴스에 이어진 메일의 대화 | 인스턴스 통합 시험 · MF-I-02 |
| 요청 안의 받은 메일 | MF-I-01 · MF-I-02 · MF-U-04 · MF-U-07 · MF-U-09 |
| 블록 안의 글을 정리한다 | MF-U-04 · MF-U-08 |
| 낱말로 된 긴 도메인 | MF-U-07 · MF-I-01 |
| 닮은 글자와 보이지 않는 글자 | MF-U-08 |
| 자동 참고에 쓰이지 않는다 | MF-U-17 |
| 대화 기록에 남는 것 | MF-I-01 · MF-U-17 |
| 메인 채팅의 다른 턴이 읽는 최근 메시지와 작업 | MF-U-19 |
| 앞단 라우터는 지금 답하는 메시지를 맨 끝에 둔다 | MF-U-20 — `lib/agent.js`의 호출은 MF-U-18에서 확인 |
| 작업 폴더의 메모는 자료로 | 인스턴스 통합 시험 · MF-U-17 |

시험하지 않은 것:
- 실제 deepagents가 허용 목록 · 숨김 목록에 따라 도구를 제외하는 것(Lite 쪽 시험). 에이전트 서비스 쪽에서는 deepagents#20의 `tests/test_request_allowlist.py`가 실제 `build_agent`와 대본 모델로 확인한다.
- 실제 deepagents가 숨김 목록에 따라 도구를 제외하는 것(이전 변경). 실제 모델 확인은 에이전트 서비스 대역으로 했다. 대역은 회사 MCP 목록의 서버마다 도구 몇 개를 붙이고, 요청의 `hidden_tool_servers` · `hidden_tools`로 거른 뒤 실제 모델로 도구 호출 루프를 실행한다. 대역 스크립트는 저장소에 넣지 않았다.
- 판단 모델을 켠 채 후속 작업 대화로 이어지는 메인 채팅 턴(먼저 묻기 · 판단 모델의 스트림이 그 대화를 알려 오면 멈춤). 판단 모델 대역을 사용한 통합 시험은 없다. 분기를 정하는 함수(`followConvNear` · `routerLease` · `whileFiling` · `routedWithoutLists`)는 MF-U-16에서, `delegate`가 쓰는 단계(`routerFirst` · `throughRouter` · `stopUnlisted`)는 MF-U-18에서 대역으로 확인하며, 분기 이후의 턴은 `delegate`의 같은 경로(`convTools`)를 지난다.
- 회의 잡기 · 제안서 초안 · 견적서 초안 · 검토해서 정리를 실제 모델로 실행한 결과(일정 초안이나 「첨부 확인 필요」를 실제로 적는지). 시험은 요청의 형식과 숨김 목록을 확인한다.
- 운영 회사의 서버 수. 숨김 목록이 50개를 넘는 회사에서는 후속 작업이 시작되지 않는다(개발용 회사 `localhost`는 48개).

## 결과

- 2026-12-04 로컬 데이터베이스로 실행: 화면 시험 `mail-follow-up.spec.js` 7개(F-MF-01~06, F-MF-06은 밝은 테마와 밤 테마)와 통합 시험 `mailFollow.integration.test.js` 10개가 모두 통과했다. F-MF-02는 요청의 할 일 줄에는 도메인이 없고 받은 메일 블록의 보낸 사람 주소에는 도메인이 있는지 확인하도록 고쳤다. 가짜 deepagents의 `/mcp/common`은 빈 목록을 돌려준다. 화면 사진(`f-mf-*.png`)은 이번 실행에서 다시 찍었다.
- 2026-12-04 허용 목록(M-1204-18)을 로컬 데이터베이스로 실행: 서버 시험 `mailFollow.test.js` · `agentTools.test.js` 48개, 통합 시험 `mailFollow.integration.test.js` 10개, 화면 시험 `mail-follow-up.spec.js` 7개가 모두 통과했다. 가짜 deepagents의 `/mcp/common`은 빈 서버 목록과 `capabilities`를 돌려준다(통합 시험은 `capabilities`가 없는 예전 응답도 확인한다). F-MF-02는 알아보기 요청의 `allowed_tool_servers` · `allowed_tools`를 확인한다. 화면은 바뀌지 않아 화면 사진은 다시 찍지 않았다.
- `results/mail-follow-tools-live.md`: 실제 모델로 「이 회사 알아보기」를 한 번 실행했다. 모델에게 보인 도구는 `browser_task`(pgpt-browser)와 `fetch_webpage` 둘이었고, 호출한 도구도 그 둘뿐이었다(6번). 실행은 done이었고, 결과는 조사 메모였다. 공개 사본에서는 요청 글과 개발용 회사의 서버 이름을 줄였다.
