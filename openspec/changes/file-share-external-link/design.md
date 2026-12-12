# ADR: 파일 하나를 보는 바깥 링크 — 로그인한 누구나 그 파일만 본다(손님 보기), 서명한 링크 값 · 30일 · 끄기 · 열어 본 사람

- 상태: 구현 · 2026-12-12. 12-12 사용자 결정으로 결정 14(처음 보는 사람의 나이 확인)를 더했다. 2026-12-11 사용자 결정(오케스트레이터 전달)에 따랐다: 회사 밖 사람은 Google 로그인으로만 들어오고, 앱 안의 브라우저는 바깥 브라우저로 보낸다(`src/installEnv.js` 재사용). Process GPT 본판은 바꾸지 않는다. 링크 = 로그인한 누구나 보는 파일 하나의 초대, 손님 보기(어느 회사에도 넣지 않음) · 만든 회사 주소에서만, 30일 · 보낸 사람 × 파일마다 살아 있는 링크 하나, 서버 키로 서명한 링크 값, 미리보기는 고정 제품 카드(파일 이름 없음). 첫 검증(12-11 22:11)의 고칠 것 4개는 결정 6 · 10 · 13 과 스펙 델타에 반영했다.
- 결정 기록: D-1211-NN. 사용자 요청은 proposal.md 「요청」에 그대로 있다. 결정 1 · 2 · 10 · 14 는 사용자가 정했고, 나머지는 조사와 위임 판단으로 정했다.
- 스펙: `file-share-link`(ADDED 10), `chat-artifacts` 「파일 공유는 파일 메뉴에 있다」(MODIFIED)
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite#NNN
- 작업 보드: lite/file-share-external-link

## Context

2026-12-11 사용자가 휴대폰 녹화에서 채팅의 파일 카드 메뉴(열기 · 언급하기 · 팀원에게 공유 · 내려받기 · 지식에 정리)를 가리키며 말했다: 「팀원에게 공유도 있지만 … 그냥 카톡이나 이런 걸로 공유할 수도 있잖아 그러면 우리 플랫폼으로 끌어오는 효과가 있지」, 「SNS에 우리 쪽 링크를 통해서 들어오게끔 로그인을 해야겠지 로그인을 해야만 이 컨텐츠를 볼 수 있지」.

조사한 지금 모습:
- 팀원 공유(스펙 `team-sharing`)는 같은 회사 팀원에게만 간다. 받는 사람 × 파일마다 허가 행(`pro_shares`)을 만들고, 받은 사람의 작업 대화에 갈래(사본)를 준다. 받은 사람이 열면 처음 · 마지막으로 연 때를 적는다. 링크를 아는 누구나 보는 공개 주소는 없다(스펙 `answer-share` Purpose). 이번 링크도 공개 주소가 아니다. 로그인해야 본다.
- 답 메뉴의 「다른 앱으로 보내기」(스펙 `answer-share`)는 `navigator.share` 로 글만 보낸다. 공유 창이 없으면(대부분의 PC · 데스크톱 앱) 항목을 숨긴다. 휴대폰은 누른 직후에만 공유 창을 열 수 있어 글을 미리 받아 둔다.
- 파일 하나 내려받기(`GET /api/artifacts/:id/raw`)는 그 카드를 열 때와 같은 확인을 거쳐, 카드가 가리키는 곳(저장소 · git · 작업 공간)에서 게시 없이 읽는다. 다만 이어 받기(Range)와 inline 종류는 없었다(늘 첨부).
- 메신저의 미리 보기 · 「새 창에서 열기」는 15분짜리 서명 주소로 파일을 받는다. 서명 키는 서비스 키에서 고정 표지로 끌어낸 HMAC 키다. 서명은 누가 묻는지만 말하고, 권한은 그 뒤에 다시 확인한다.
- `/api` 응답 머리 규칙: PDF · 그림(SVG 빼고) · 소리 · 영상만 브라우저가 그대로 보이게 두고, 나머지는 실행되지 않는 문서(sandbox CSP)로 연다.
- 링크 미리보기: Lite 의 HTML 은 한 장(`index.html`)이고, 그 안의 `og:*` 는 고정된 제품 카드다. 모든 주소가 같은 HTML 을 받는다(nginx `try_files … /index.html`).
- 로그인: 설치형 Lite 는 메일 코드(계정 만들기 허용) · Google 로 누구나 들어오고, 앱 화면이 처음 `/api/me` 를 부를 때 팀에 들어간다. Process GPT 회사 주소(게이트웨이 뒤)는 Process GPT 의 Supabase 계정을 쓰며, 그 회사 사람만 앱 API 를 쓴다(아니면 403). 메일 코드는 그 회사 사람에게만 가고 계정을 만들지 않는다. 호스트 이름으로 회사를 나눈 구성(`PRO_TENANT_HOSTS`)에서는 계정의 회사가 정해져 있다.
- 로그인 화면 · `/auth/done` 은 끝나면 늘 `/chat`(또는 처음 안내)으로 갔다. 로그인 전 주소로 돌아가는 길이 없었다.
- Process GPT 본판(`process-gpt` 의 frontend · services)에도 로그인해서 보는 바깥 파일 링크는 없다(12-12 코드 검색). 그래서 계승할 구현이 없고, Lite 의 팀 공유 · 서명 주소 · 내려받기 모듈을 다시 쓴다.
- 앱 안의 브라우저(카톡 등)를 알아보고 같은 주소를 바깥 브라우저로 여는 규칙이 「앱 설치」 안내에 있다(`src/installEnv.js` `detect` · `openInBrowser`, 스펙 `install-nudge`). Google 은 앱 안의 브라우저에서 로그인을 막는다.

## Goals / Non-Goals

**Goals:**
- 파일 메뉴에서 그 파일 하나를 보는 Lite 링크를 만들어 휴대폰 공유 창(카톡 · 문자 · SNS)으로 보내거나 복사한다.
- 받은 사람은 링크로 Lite 에 와서 로그인(처음이면 가입)한 뒤 그 파일을 본다. 로그인 전에는 보낸 사람과 파일 이름만 보인다.
- 보낸 사람은 누가 몇 번 열었는지 보고 링크를 끈다. 링크는 30일 뒤 끝난다.
- 링크 추측 불가, 미리보기에 파일 정보 없음, 권한은 서버가 그때마다 판단, 회사(테넌트) 경계, 여러 대에서도 같은 결과.

**Non-Goals:**
- 여러 파일 한 번에 바깥 링크(change `lite/file-multi-select` 뒤 묶음 동작으로). 그 change 가 같은 파일 메뉴를 고칠 때는 이 change 의 메뉴 순서(F-FSL-00)를 기준으로 맞춘다.
- 파일 자체를 첨부로 보내기, 로그인 없이 보는 공개 링크.
- 링크로 온 사람을 보낸 사람 회사의 팀원 · 손님 계정으로 넣기, 손님용 앱 화면(대화 · AI).
- Process GPT 의 가입 · 회사 만들기 흐름을 바꾸기.
- 회사 관리자가 회사의 모든 바깥 링크를 보거나 막는 설정(「범위 밖으로 둔 것」).
- 받은 사람이 링크 화면에서 고치기 · 자기 작업으로 가져오기.

## Decisions

### 1. 링크 = 그 파일 하나를 보기만 하는 초대, 로그인한 누구나 본다(사용자 결정)
링크를 받은 사람이 누구든 로그인하면 그 파일을 본다. 받을 사람을 미리 정하지 않는다. 대신 보낸 사람이 열어 본 사람(이름 · 주소 · 횟수)을 보고 언제든 끈다. 30일 뒤 끝난다.

**선택하지 않은 안:** 보낸 사람이 정한 주소만 보기 — 카톡 친구의 메일 주소를 모르는 경우가 대부분이고, 처음 가입하는 사람은 어느 주소로 가입할지도 정해져 있지 않다. 로그인 없이 보는 공개 링크 — 요청이 「로그인을 해야만」이고, 팀 공유도 공개 주소를 일부러 두지 않았다.

### 2. 보는 사람은 회사에 들어가지 않는다 — 「손님 보기」는 링크 화면 하나뿐(사용자 결정)
링크 화면의 서버 경로는 로그인 토큰이 유효한지만 확인한다(그 인증 서버의 계정이면 된다). 공용 인증 미들웨어(회사 사람 확인 · 팀 · 언어 · 사용량)를 쓰지 않고, 토큰 확인(`userFromJwt`)만 한다. 그 회사 사람인지 묻지 않고 팀에 넣지 않는다. 그 사람이 얻는 것은 그 링크가 가리키는 파일의 보기 · 내려받기뿐이다. 회사의 다른 API 는 지금 그대로 지킨다(게이트웨이: 회사 사람이 아니면 403). 손님 계정 · 손님 역할 같은 새 상태를 만들지 않는다.
- 설치형 Lite 는 한 회사이고, 지금도 로그인한 누구나 앱을 쓰며 처음 앱 화면에서 팀에 든다. 이 규칙은 바꾸지 않는다. 링크 화면은 `/api/me` 를 부르지 않고, 앱 화면으로 이끄는 단추도 없다.
- 「자기 회사를 새로 만들 수 있게 안내」는 설정 `PRO_SHARE_LINK_START_URL`(기본 빈 값, http(s) 만)이 있을 때만 「내 회사로 시작하기」 단추(새 창)로 둔다. 운영 값은 이 change 에서 정하지 않는다(설치 문서 · `.env.example` 에 적음).

**선택하지 않은 안:** 보낸 사람 회사의 「손님」 계정으로 넣기 — 게이트웨이에서는 회사 사람 = Process GPT `users` 행이므로, Process GPT 의 회원 · 권한 모델(가입 승인 · 역할)을 바꿔야 한다. 설치형에서는 팀 자동 합류 규칙을 바꿔야 한다. 손님에게 앱(대화 · AI)을 주기 — 회사의 AI 비용을 회사 밖 사람이 쓰게 된다.

### 3. 링크 값은 서버 키로 서명한 값 — 데이터베이스에 비밀을 두지 않는다
링크 값(54자)은 링크 행 id(16바이트) 22자와 HMAC-SHA256(서버 키, `v1|회사|id`)의 앞 24바이트 32자를 이은 것이다(base64url). 서버 키는 메신저 서명 주소와 같은 방법(`linkKey` — 서비스 키에서 끌어낸 HMAC 키)으로 만들되, 표지를 따로 둔다(`pgpt-lite/share-link/v1`). 그래서 한 용도의 값으로 다른 용도를 열 수 없다. 확인은 한 가지 철자만 받고(같은 바이트로 풀리는 다른 철자는 거절), 서명을 상수 시간으로 비교한 뒤 회사 · id 로 행을 찾는다. 서명이 192비트라 추측할 수 없고, 데이터베이스가 새어도 링크 값은 나오지 않는다. 보낸 사람이 메뉴를 다시 열면 서버가 같은 값을 다시 계산한다.

**선택하지 않은 안:** 무작위 값을 그대로 저장 — DB 에 쓸 수 있는 비밀이 남는다. 무작위 값의 해시만 저장 — 다시 보여 줄 수 없어 「링크 복사」를 다시 할 때마다 새 링크가 생긴다. 서비스 키가 바뀌면 모든 링크 값이 맞지 않게 되는 것은 받아들인다(Risks).

### 4. 내용은 그때마다 보낸 사람의 권한으로, 카드가 지금 가리키는 곳에서 읽는다
링크는 카드(파일 메시지) id 를 가리킨다. 열 때마다 서버는 세 가지를 본다. (a) 링크가 살아 있는지(꺼지지 않음 · 30일 안), (b) 보낸 사람이 아직 그 회사 팀에 있는지(팀 공유의 팀 확인), (c) 보낸 사람이 그 카드를 지금 열 수 있고 비공개 카드가 아닌지(내려받기와 같은 카드 확인). 그런 뒤 카드의 지금 내용을 내려받기와 같은 출처 읽기로 흘려 보낸다. 그래서 링크는 보낸 사람이 지금 볼 수 있는 것보다 더 보여 줄 수 없다. 카드가 지워지면 링크 행도 함께 지워진다(외래 키 `on delete cascade`). 만들 수 있는 카드의 조건은 팀 공유와 같은 판단(`myFiles` — 자기 방의 파일 카드 · 저장소나 작업 공간에 파일이 있는 것)을 다시 쓴다.

**선택하지 않은 안:** 링크를 만들 때 사본을 저장소에 둔다 — 저장 공간이 링크마다 늘고 정리 작업이 생기며, 보낸 사람이 고친 뒤 다시 보내야 한다. 링크를 만든 뒤 고친 내용이 보이는 것은 단계에 적어 알린다(「받은 사람은 로그인하면 지금 이 파일의 내용을 봐요」). 원치 않으면 끄면 된다.

### 5. 로그인 전에는 이름 · 종류 · 보낸 사람 · 끝나는 날만, 미리보기 카드는 고정 제품 카드
로그인 없이 부르는 정보 응답(`GET /api/share-links/t/:token`)은 살아 있는 링크에만 `{name, kind, mode, from, expiresAt}` 를 준다. 없는 · 꺼진 · 끝난 · 변조한 · 다른 회사 값은 모두 같은 404 본문이다. 링크 주소(`/s/<값>`)는 다른 화면과 같은 HTML 이라 `og:*` 는 고정 제품 카드다. 서버 렌더링을 새로 만들지 않는다. 파일 이름도 미리보기에 넣지 않는다. 카톡 등은 미리보기를 자기 서버에 오래 두고, 링크를 꺼도 그것은 지워지지 않는다. 보낸 사람이 함께 보내는 글에는 이름이 있다(보낸 사람의 선택).
링크 화면이 부르는 응답에는 `Referrer-Policy: no-referrer` 를 두고, 캐시는 막는다 — 정보 · 열기는 `no-store`, 내용(서명 주소)은 `private, no-store`. 끈 링크의 내용을 브라우저 · 프록시가 다시 쓰지 않게 하기 위해서다(영상의 이어 받기는 캐시 없이도 Range 로 된다). 링크 화면 자체는 브라우저 기본 규칙(다른 출처에는 출처만)을 따른다. 로그인 전 정보 응답에는 한도를 두지 않는다. 값 공간이 192비트라 추측이 의미가 없고, 응답은 행 하나를 읽는 일이다.

**선택하지 않은 안:** 링크마다 `og:title` 에 파일 이름 — 링크 주소별 HTML 을 서버(게이트웨이 · nginx 앞단까지)에서 만들어야 하고, 끈 뒤에도 미리보기 서버에 남는다.

### 6. 내용은 6시간짜리 서명 주소로, 이어 받기는 내려받기의 출처 읽기를 늘려서(검증 고칠 것 4 · 12-12 고칠 것 1)
링크 화면이 로그인한 뒤 「열기」(`POST …/t/:token/open`)를 부르면, 서버는 연 것을 기록하고 `<링크 id> × <보는 사람>` 에 대한 서명 주소 둘(보기 `inline=1` · 내려받기)을 준다. 주소는 6시간 동안 유효하다. 메신저 미리 보기(15분)보다 긴 까닭은 긴 소리 · 영상이 이어 받기로 재생되는 동안 주소가 끝나면 재생이 멈추기 때문이다. 요청마다 링크 · 보낸 사람 · 카드를 다시 확인하므로, 길어진 시간 동안에도 끈 링크는 곧바로 404 다. 화면은 열어 둔 지 30분이 지나 다시 보이면 「열기」를 `{again: true}` 로 불러 「내려받기」 · 「PDF 열기」 주소를 새로 받는다(연 횟수에 세지 않음). 메신저 서명 주소 모듈을 다시 쓰고, 표지는 따로 둔다(`pgpt-lite/share-link-raw/v1`). 서명에는 회사도 들어간다. `<img>` · `<video>` · `<audio>` 와 PDF 새 창은 그 주소로 받는다. 로그인 값이 주소나 기록에 남지 않는다. 받을 때마다 링크 · 보낸 사람 · 카드를 다시 확인하므로, 끈 링크의 주소는 다음 요청부터 404 다.
이어 받기(Range 206)는 새로 만들지 않았다. zip 내려받기의 범위 해석(`rangeOf`)과 카드 출처 읽기(`openOf`)에 범위 인자를 더했다. 저장소는 저장소의 Range 로, 작업 공간 파일은 그 위치부터, git 은 앞부분을 읽어 버리고 끝에서 멈춘다. 셋 모두 받은 길이를 확인한다. 「모두 내려받기」 · 「따로 남긴 파일」 zip 은 범위 없이 예전 그대로 부른다.

**선택하지 않은 안:** 15분 주소 + 401 이면 다시 받기 — 재생 중인 `<video>` 의 이어 받기는 화면이 가로챌 수 없어 긴 영상이 끊긴다. 로그인 값을 주소에 싣기(`?token=`) — 프록시 기록 · 방문 기록에 남는다. 화면이 내용을 받아 blob 으로 보이기 — 큰 영상은 다 받은 뒤에야 재생된다. 팀 공유의 raw 경로를 그대로 쓰기 — 저장소 객체만 읽고 git · 작업 공간 카드는 읽지 못한다.

### 7. 무엇으로 보이나 — 이름으로 정하고, 실행되는 것은 보내지 않는다(검증 고칠 것 2)
종류는 파일 이름(확장자)으로 정한다(구조로 아는 것이라 규칙으로 본다). 그림(png · jpg · gif · webp · avif · bmp) · 소리 · 영상은 그 종류로 보내 그 자리에서 보이거나 재생한다. PDF 는 `application/pdf` 로 보내되, 화면 안에 틀로 넣지 않고 「PDF 열기(새 창)」로 브라우저의 PDF 보기에 맡긴다. 휴대폰 브라우저는 화면 안의 PDF 를 보이지 못하거나 첫 쪽만 보인다. `/api` 머리 규칙은 PDF 에 sandbox 를 걸지 않으므로 새 창에서 브라우저 보기가 동작한다. 글(텍스트 · Markdown · HTML · XML · JSON · CSV 등)은 `text/plain` 으로 보내고, 화면이 앞 200KB 를 글자 그대로 보인다(실행 · 렌더하지 않음). 그 밖(SVG · 문서 · 표 · zip 등)은 `application/octet-stream` 첨부로만 보낸다. 이 응답에는 `/api` 의 sandbox CSP 가 걸린다.

**선택하지 않은 안:** PDF 를 화면 안 틀로 — 휴대폰에서 안 보이고, 그 응답의 sandbox 여부가 화면마다 달라진다. 문서 · 표를 이음오피스 보기로 — 손님에게 편집기 세션을 열어야 하고(무거움), 이번 요청은 보기까지다.

### 8. 링크 하나 = (보낸 사람 × 카드)의 살아 있는 링크 하나
같은 사람 · 같은 카드에 살아 있는 링크는 하나다(꺼지지 않은 행에 대한 부분 고유 색인). 만들기는 한 흐름이다. 끝난 행을 끈 것으로 표시하고, 넣되 충돌이면 아무것도 하지 않고, 살아 있는 행을 읽는다. 그래서 동시에 눌러도 하나다. 끄면 그 행은 다시 살아나지 않고, 다음 「다른 앱으로 보내기」(또는 「새 링크 만들기」)가 새 행(새 값)을 만든다.

**선택하지 않은 안:** 누를 때마다 새 링크 — 같은 파일의 링크가 쌓여 무엇을 꺼야 할지 모른다. 받는 사람별 링크 — 카톡 단체방에서는 받는 사람을 모른다.

### 9. 열어 본 기록은 (링크 × 보는 사람) 한 행, 처음 · 마지막 · 횟수 · 그때의 이름과 주소
「열기」 한 번에 한 번 더한다(한 문장 upsert). 보낸 사람 자신 · 로그인 전 화면 · 이어 받기는 세지 않는다(`team-sharing` 「받은 사람이 어떤 경로로 파일을 열어도 연 것으로 본다」의 세지 않는 것과 같은 생각). 이름 · 주소는 열 때의 로그인 토큰과 Lite 프로필로 정해 그 행에 둔다. 다른 회사 사람은 이 회사의 사람 목록에 없기 때문이다(이름 규칙은 `displayName` 그대로). 목록은 보낸 사람만 받는다. 단계는 줄마다 주소를 늘 함께 보이므로, 같은 이름 가리기는 따로 하지 않는다. 링크 화면에는 「열어 보면 보낸 사람에게 내 이름과 주소가 보여요」를 미리 알린다.

**선택하지 않은 안:** 실시간 알림(「문태오님이 열어 봤어요」) — 지금 알림 버스는 서버 한 대의 메모리라 여러 대에서 빠질 수 있고, 요청은 「본다」까지다. 다음 change 후보다. 사람 목록(`people`)으로 이름 찾기 — 다른 회사 사람은 이 회사 목록에 없다.

### 10. 회사 밖 사람은 Google 로, 앱 안의 브라우저는 바깥 브라우저로(사용자 결정 · 검증 고칠 것 3)
Process GPT 회사 주소에서 회사 밖 사람은 Process GPT 프로젝트의 Google 로그인으로 들어온다. 그 주소의 링크 화면과 링크로 온 로그인 화면에는 「이 회사 계정이 없으면 Google 로 계속해 주세요.」를 보이고, 그 주소에 Google 이 켜져 있지 않으면 「이 회사 주소에서는 이 회사 계정으로만 로그인할 수 있어요.」를 보인다(`/api/config` 의 `gateway` · `sso`). 앱 안의 브라우저(카톡 · 네이버 · 라인 …)에서는 Google 이 로그인을 막는다. 그래서 링크 화면이 로그인 전이면 「앱 설치」 안내와 같은 판별 · 바깥으로 여는 주소(`src/install.js` `currentEnv` · `linkOut` → `src/installEnv.js`)로 「Chrome 에서 열기」(안드로이드) · 「Safari 에서 열기」(아이폰 카톡)를 보인다. 그런 주소가 없는 앱에서는 ⋯ 메뉴 안내와 「주소 복사」를 보인다.

**선택하지 않은 안:** 링크로 온 사람에게 메일 코드로 Process GPT 계정 만들기 허용 — Process GPT 의 가입 · 승인 규칙을 함께 바꿔야 한다(사용자가 고르지 않음). 회사 주소에서는 기능 끄기 — 운영에서 유입 효과가 사라진다.

### 11. 로그인 뒤 돌아오기 — 링크 값을 이 창에만 잠시 둔다
링크 화면의 「로그인하고 보기」는 링크 값과 보낸 사람 이름을 이 창의 세션 저장소에 30분 동안 두고 로그인 화면으로 간다. 메일 코드 확인 뒤, 그리고 `/auth/done` 뒤에 그 값이 있으면 `/api/me`(팀 합류 · 처음 안내) 없이 `/s/<값>` 으로 간다. 이미 로그인한 창에서 `/auth/done` 이 열리면(「stay」)도 그 값으로 간다. Google(게이트웨이)의 돌아오는 주소는 지금 그대로 `/auth/done` 이다(Process GPT 프로젝트의 허용 주소를 바꾸지 않는다). 다른 앱의 「공유」 받기가 이 창 저장소에 두었다가 꺼내는 방식과 같다.

**선택하지 않은 안:** 로그인 주소에 `?next=` — 열린 이동 점검이 필요하고, Google 의 돌아오는 주소 허용 목록을 바꿔야 한다.

### 12. 화면 — 파일 메뉴 안의 단계 하나, 링크 화면은 앱 밖 화면 하나
파일 메뉴(`FileCardMenu.vue` — 채팅 카드 · 더미 · 목록 · 폴더 보기의 파일이 모두 이 메뉴)에 항목 하나와 단계 하나(`step === 'link'`, `ShareLinkStep.vue`)를 더했다. 항목은 「내려받기」 다음, 「지식에 정리」 묶음 앞이다. 기존 항목 순서를 건드리지 않아 「내려받기」 스펙과 `file-multi-select` 와의 겹침을 줄인다. 항목이 보이는 조건은 「팀원에게 공유」와 같은 `canShare` 다. 단계를 열 때 링크를 받아 두고, 「카톡 · 문자 · SNS 로 보내기」는 받아 둔 링크로 곧바로 `navigator.share` 를 부른다. 공유 창 판단은 답 메뉴와 같은 `canShareOut` 를 쓴다. 링크 화면은 `meta.public` 경로 `/s/:token` 의 화면 하나(`ShareLinkView.vue` — 로그인 전 · 보기 · 꺼짐 · 파일 없음(410 `file-gone`))다. 보기 화면에는 「내가 연 것은 보낸 사람에게 내 이름 · 주소와 함께 보여요」를 둔다(이미 로그인해 있던 사람은 로그인 전 화면의 안내를 보지 않는다). 앱의 위쪽 막대 · 팀 · 메신저는 public 화면에서 뜨지 않는다.

**선택하지 않은 안:** 답의 공유 시트(`AnswerShareSheet`)에 파일을 넣기 — 답의 글 정리 · 대화방 보내기와 섞여 화면과 서버가 함께 커진다. 메뉴를 열 때 링크를 미리 만들기 — 메뉴를 열기만 해도 링크가 생긴다.

### 13. 한도와 정리는 데이터베이스로
1분에 20개 · 살아 있는 링크 500개는 링크 테이블을 세어 판단한다(메모리 계수기 없음). 다시 돌려주는 것은 세지 않는다. 같은 순간에 들어온 몇 개가 20개를 조금 넘을 수 있는 것은 허용한다(셈과 넣기를 잠금으로 묶으면 만들기마다 잠금이 생긴다). 끝나거나 꺼진 지 90일이 지난 링크는 그 회사에서 링크를 만들 때 열어 본 기록과 함께 지운다(따로 도는 작업 없음). 링크 테이블이 없으면 503 「지금은 링크를 만들 수 없어요」다.

**선택하지 않은 안:** 정리 작업을 따로 돌리기 — 링크를 만들지 않는 회사에도 작업이 돈다. 행이 작고, 만들 때 지우면 충분하다. 서버 메모리 계수기(팀 공유의 1분 한도처럼) — 여러 대에서 서버마다 따로 센다.

### 아카이브할 때
- `answer-share` Purpose 의 「Lite에는 공개 공유 링크가 없다」 뒤에 「로그인해야 보는 파일 링크는 스펙 `file-share-link`」 한 줄을 더한다(이 링크는 공개가 아니라 모순은 아님).

### 14. 처음 보는 사람은 파일을 보기 전에 태어난 해만 확인한다(사용자 결정 12-11 (나))
링크로 처음 가입한 사람, Lite 를 처음 쓰는 다른 회사 계정처럼 처음 안내(생년월일)를 마치지 않은 사람은, 링크 화면에서 파일을 처음 보기 전에 태어난 해만 확인한다. 규칙은 처음 안내의 것을 그대로 쓴다. 만 14세 이상을 태어난 해로 보고(올해 − 14 부터 90개), 문구도 같다. 규칙을 화면 모듈 하나(`src/ageRule.js`)로 옮겨 처음 안내와 링크 화면이 같이 쓰고, 서버의 같은 확인(`oldEnough`)은 단위 시험이 화면 규칙과 견준다.
- 서버가 판단한다. 열기(`open`)는 확인하지 않은 사람에게 428 `age` 를 주고 「열어 본 사람」 기록을 쓰지 않는다. 확인(`POST …/t/:token/age {year}`)은 살아 있는 링크에서만 받는다. 만 14세 미만이면 403 `under-age` 이고 아무것도 남기지 않는다. 그 이상이면 `pro_profile.birth_year` 에 남긴 뒤 화면이 열기를 다시 부른다.
- 처음 안내의 `birth` 가 아니라 따로 둔다. `birth` 가 있으면 처음 안내가 이름 묻기까지 건너뛰기 때문이다. 이름과 나머지 처음 안내는 그 사람이 앱 화면을 열 때 지금처럼 받는다. 처음 안내를 마친 사람(`birth` · `onboarded_at`)은 묻지 않는다.
- 화면의 해 고르기 끝에는 「<올해 − 13>년 이후」를 둔다. 처음 안내는 이 해를 고를 수 없게만 하지만, 링크 화면은 거절을 분명히 보여야 하기 때문이다(규칙은 같다).

**선택하지 않은 안:** 처음 안내 전체(생년월일 · 이름 · 소개)를 거치게 하기 — 「로그인하면 바로 그 파일」이라는 요청과 어긋난다. 처음 안내의 `birth` 에 1월 1일로 남기기 — 생년월일을 지어내게 되고, 처음 안내가 이름을 묻지 않게 된다. 「열어 본 사람」 기록을 남기기 전에만 확인하기 — 확인하지 않은 사람에게 파일을 보이게 된다.

### 아카이브할 때
- `answer-share` Purpose 의 「Lite에는 공개 공유 링크가 없다」 뒤에 「로그인해야 보는 파일 링크는 스펙 `file-share-link`」 한 줄을 더한다(이 링크는 공개가 아니라 모순은 아님).

### 14. 링크로 처음 가입한 사람에게 처음 안내(나이 확인 · 이름)를 지금 묻지 않는다(위임 판단 — 사람 확인 요청)
링크에서 온 로그인은 앱의 처음 안내(`/welcome/age` — 만 14세 이상 확인 · 이름)를 거치지 않고 그 파일로 간다. 손님 보기는 앱을 쓰지 않고 파일 하나만 보기 때문이다. 계정을 만드는 일 자체는 기존 가입과 같다(기존 흐름도 처음 안내 전에 계정이 생긴다). 그 사람이 나중에 앱 화면을 열면 그때 처음 안내를 받는다. 보낸 사람에게 보이는 것은 그 사람이 로그인에 쓴 이름 · 주소이며, 로그인 전 화면과 보기 화면에서 미리 알린다. Process GPT 회사 주소의 회사 밖 사람은 Process GPT 계정(그쪽 가입 절차를 이미 거침)이다.
법 · 사업 검토에서 나이 확인이 필요하다고 정하면 고칠 길은 둘이다 — 링크 화면에서 처음 볼 때 생년만 확인하기, 또는 「열어 본 사람」 기록(이름 · 주소)을 남기기 전에만 확인하기. 이번에는 오케스트레이터에게 확인을 요청하고 지금 동작으로 둔다.

**선택하지 않은 안:** 링크로 온 사람도 처음 안내 전체를 거치게 하기 — 「로그인하면 바로 그 파일」이라는 요청과 어긋나고, 앱을 쓰지 않을 사람에게 앱의 설정을 묻는다.

### 범위 밖으로 둔 것(위임 판단)
- 회사 관리자가 회사의 바깥 링크를 모두 보고 끄거나, 회사 설정으로 바깥 링크를 막기 — 이번에는 보낸 사람이 끄고 30일이면 끝난다. 회사 밖으로 내보내는 통제가 필요한 회사가 생기면 다음 change 로.
- 만료 기간 고르기(1일 · 7일 · 30일) — 기본 30일 하나.
- 내려받기 막기 — 화면에 보이는 것은 어차피 저장할 수 있어 막는 의미가 작다.
- 처음 연 때 보낸 사람에게 알리기 — 결정 9.

## 그림

### 구조

```mermaid
classDiagram
  class FileCardMenu["src/components/FileCardMenu.vue"] {
    <<component>>
    step: menu | pick | link
    canShare
    sendOut()
  }
  class ShareLinkStep["src/components/ShareLinkStep.vue"] {
    <<component>>
    make() · send() · copy() · turnOff()
  }
  class ShareLinkView["src/views/ShareLinkView.vue"] {
    <<page /s/:token, public>>
    peek() · openIt() · signIn() · readText()
  }
  class PageRules["src/shareLink.js"] {
    <<module>>
    stashLink() · pendingLink() · takeLink()
    sharePayload() · copyText() · shortUrl() · viewerLine()
  }
  class Login["LoginView.vue · AuthDone.vue"] {
    <<page>>
    takeLink() → /s/:token (no /api/me)
  }
  class InstallEnv["src/install.js · src/installEnv.js"] {
    <<module>>
    currentEnv() · linkOut()
  }
  class Routes["server/routes/shareLinks.js"] {
    <<express>>
    POST /share-links
    GET /share-links/:id/viewers
    DELETE /share-links/:id
    GET /share-links/t/:token
    POST /share-links/t/:token/open
    POST /share-links/t/:token/age
    GET /share-links/:id/raw
    here() · signedIn()
  }
  class ShareLinks["server/lib/shareLinks.js"] {
    <<module>>
    tokenFor() · idFromToken()
    create() · viewers() · revoke()
    peek() · open() · confirmAge() · rawPath() · checkRaw() · bytes()
    viewOf() · shareText() · oldEnough()
  }
  class MediaLink["lib/team/mediaLink.js"] {
    <<module>>
    linkKey() · signLink() · verifyLink()
  }
  class Shares["lib/team/shares.js"] {
    <<module>>
    myFiles(me, ids)
  }
  class Access["lib/team/access.js"] {
    <<module>>
    isMember(userId)
  }
  class FileCards["lib/fileCards.js"] {
    <<module>>
    cardFor(user, id) · cardSource(user, row)
  }
  class ArtifactsZip["lib/artifactsZip.js"] {
    <<module>>
    sizeOf(src) · openOf(src, size, range)
  }
  class LinkRow["pro_share_links"] {
    <<table>>
    id uuid
    tenant_id text
    owner_id uuid
    message_id uuid → pro_messages (cascade)
    name text
    created_at · expires_at · revoked_at
  }
  class Profile["pro_profile"] {
    <<table>>
    birth · onboarded_at (처음 안내)
    birth_year (링크 화면)
  }
  class ViewRow["pro_share_link_views"] {
    <<table>>
    link_id uuid → pro_share_links (cascade)
    viewer_id uuid
    viewer_name · viewer_email
    first_opened_at · last_opened_at · opens
  }
  FileCardMenu --> ShareLinkStep
  ShareLinkStep --> Routes : 만들기 · 끄기
  ShareLinkStep --> PageRules
  ShareLinkView --> Routes : 정보 · 열기 · 내용
  ShareLinkView --> PageRules : stashLink
  ShareLinkView --> InstallEnv : 앱 안 브라우저
  Login --> PageRules : takeLink
  Routes --> ShareLinks
  ShareLinks --> Shares : 공유할 수 있는 내 카드인가
  ShareLinks --> Access : 보낸 사람이 아직 팀에 있나
  ShareLinks --> FileCards : 보낸 사람이 지금 열 수 있나 · 출처
  ShareLinks --> ArtifactsZip : 크기 · 범위 읽기
  ShareLinks --> MediaLink : 링크 값 · 6시간 주소 서명
  ShareLinks --> LinkRow
  ShareLinks --> ViewRow
  ShareLinks --> Profile : 나이 확인
```

### 흐름 — 만들고 보내기

```mermaid
sequenceDiagram
  participant A as 보낸 사람(휴대폰)
  participant M as 파일 메뉴 · ShareLinkStep
  participant S as Lite 서버
  participant D as Postgres
  A->>M: 「다른 앱으로 보내기」
  M->>S: POST /api/share-links {messageId}
  S->>S: myFiles(나, [카드]) — 내 카드 · 공유 가능 · 비공개 아님
  alt 남의 카드 · 없는 카드
    S-->>M: 404 → 까닭 · 「다시 시도」
  else 비공개 카드
    S-->>M: 400
  else 한도 넘음
    S-->>M: 429 (code rate · live)
  else 테이블 없음
    S-->>M: 503 「지금은 링크를 만들 수 없어요」
  else 만들 수 있음
    S->>D: 끝난 행 revoked_at=expires_at · 90일 지난 행 지움
    S->>D: insert … on conflict (회사, 보낸 사람, 카드) where revoked_at is null do nothing
    S->>D: 살아 있는 행 · 열어 본 사람
    S-->>M: {url: <회사 주소>/s/<id.서명>, expiresAt, created, text, viewers}
  end
  A->>M: 「카톡 · 문자 · SNS 로 보내기」
  M->>M: navigator.share({title, text, url}) — 받아 둔 링크로 곧바로
  alt 취소
    M-->>A: 아무 안내 없음
  else 공유 창 없음(PC · 데스크톱 앱)
    A->>M: 「링크 복사」 → 클립보드(글 + 링크)
  end
```

### 흐름 — 받은 사람이 열기(로그인 전 → 가입 → 보기)

```mermaid
sequenceDiagram
  participant B as 받은 사람
  participant V as 링크 화면 /s/:token
  participant L as 로그인 화면 · /auth/done
  participant S as Lite 서버
  participant D as Postgres
  B->>V: 카톡의 링크
  alt 앱 안의 브라우저 · 로그인 전
    V-->>B: 「Chrome 에서 열기」(intent) · 「Safari 에서 열기」 · ⋯ 안내
  end
  V->>S: GET /api/share-links/t/:token (로그인 없음)
  S->>S: here() 주소의 회사 · idFromToken(서명, 상수 시간)
  S->>D: 살아 있나 · 보낸 사람 팀 · 카드
  alt 없음 · 꺼짐 · 끝남 · 변조 · 다른 회사
    S-->>V: 404 (같은 본문) → 「꺼졌거나 기간이 끝났어요」
  else 살아 있음
    S-->>V: {name, kind, mode, from, expiresAt} — 내용 없음
  end
  B->>V: 「로그인하고 보기」
  V->>L: stashLink(값, 보낸 사람) — 이 창 30분
  L->>S: 메일 코드 · Google(Process GPT 회사 주소는 Google)
  S-->>L: 세션
  L->>V: takeLink() — /api/me 없이 /s/:token
  V->>S: POST /api/share-links/t/:token/open (Bearer)
  S->>S: signedIn — 토큰만 확인(회사 사람인지 묻지 않음 · 팀에 넣지 않음)
  alt 처음 안내 · 태어난 해 없음
    S-->>V: 428 age (기록 없음) → 「태어난 해가 언제인가요?」
    V->>S: POST …/t/:token/age {year}
    alt 만 14세 미만
      S-->>V: 403 under-age (아무것도 남기지 않음) → 「만 14세 이상만 볼 수 있어요.」
    else 그 이상
      S->>D: pro_profile.birth_year
      V->>S: POST …/open 다시
    end
  end
  S->>D: 다시 확인 · 보낸 사람이 아니면 views upsert(opens+1, 이름 · 주소)
  S-->>V: {name, mode, size, from, raw, download} (6시간 서명 주소)
  opt 30분 뒤 다시 보이면
    V->>S: POST …/open {again: true} — 세지 않음
    S-->>V: 새 download · raw (꺼졌으면 404 → 「꺼졌거나…」)
  end
  V->>S: GET /api/share-links/:id/raw?u&exp&inline=1&sig (Range)
  S->>S: checkRaw · 링크 · 보낸 사람 · 카드 다시 확인
  S->>S: openOf(출처, 크기, 범위)
  S-->>V: 200 · 206 (nosniff · 종류는 이름으로) — 그림 · 소리 · 영상 · 글, PDF 는 새 창, 그 밖은 내려받기
```

### 흐름 — 끄기 · 끝나기

```mermaid
sequenceDiagram
  participant A as 보낸 사람
  participant S1 as Lite 서버 1
  participant S2 as Lite 서버 2
  participant D as Postgres
  participant B as 받은 사람
  A->>S1: DELETE /api/share-links/:id
  S1->>D: update set revoked_at = coalesce(revoked_at, now()) where 내 것
  alt 남의 링크
    S1-->>A: 404
  else 내 링크(다시 꺼도)
    S1-->>A: {revoked: true} → 「링크를 껐어요 · 새 링크 만들기」
  end
  B->>S2: GET …/raw (받아 둔 서명 주소)
  S2->>D: revoked_at · expires_at 확인
  S2-->>B: 404
  Note over S1,D: 30일이 지나면 expires_at 이 지나 같은 404. 다음 만들기가 끝난 행을 끈 것으로 표시하고, 끝난 지 90일 지난 행을 지운다
```

### 배포

배포 단위(파드 · 서비스 · 작업자)는 바뀌지 않는다. 바뀌는 것은 데이터베이스 테이블 둘과 `pro_profile.birth_year`(`server/sql/085_share_links.sql`, 운영은 Accept 뒤 반영 절차로 실행)와 선택 설정 하나(`PRO_SHARE_LINK_START_URL`, 기본 빈 값 — Process GPT 운영은 `https://www.process-gpt.io/`, k8s)다.

```mermaid
flowchart LR
  subgraph phone["받은 사람의 휴대폰"]
    kakao["카톡 · SNS 링크"]
    page["Lite 링크 화면 /s/:token"]
  end
  subgraph gw["회사 주소 앞단(게이트웨이 · Lite 웹 nginx)"]
    html["index.html (고정 og 카드)"]
  end
  subgraph lite["Lite 서버 파드(여러 대 가능)"]
    route["/api/share-links/*"]
    env["PRO_SHARE_LINK_START_URL (선택)"]
  end
  subgraph supa["Supabase"]
    pg[("Postgres: pro_share_links · pro_share_link_views")]
    auth["Auth (토큰 확인)"]
    st["Storage (카드의 파일)"]
  end
  kakao --> html --> page
  page --> route
  route --> pg
  route --> auth
  route --> st
```

## 여러 사용자 · 여러 대일 때

- 상태: 링크 · 끄기 · 열어 본 기록 · 한도 세기는 모두 Postgres 에 있다. 서버 메모리에 두는 것은 없다. 서명 키는 설정(서비스 키)에서 끌어낸 값이라 모든 서버가 같다. 한 서버에서 끈 링크는 다음 요청부터 모든 서버에서 404 다(FSL-I-10).
- 동시성: 만들기는 부분 고유 색인과 `on conflict do nothing` 으로 (보낸 사람 × 카드) 살아 있는 링크 하나다(FSL-I-01, 12번 동시). 열어 본 횟수는 한 문장 upsert 로 더해 빠지지 않는다(FSL-I-10, 두 서버 동시).
- 상한: 사람마다 1분 20개 · 살아 있는 링크 500개(DB 로 셈). 회사 · 전체 상한은 두지 않는다. 행이 작고 무거운 일이 없다.
- 무거운 일: 없다. 내용은 저장소 · 작업 공간 · git 에서 흘려 보내며(이어 받기), 앱 서버에 파일을 모으지 않는다. 큰 영상을 여러 사람이 동시에 보면 그만큼 서버를 거쳐 흐르는 것은 메신저의 미리 보기와 같다.
- 서버 장애: 상태가 DB 에 있어 다른 서버가 그대로 받는다. 서명 주소는 어느 서버에서든 확인된다.
- 정리: 링크 행은 카드가 지워지면 함께 지워진다. 끝나거나 꺼진 지 90일 지난 행은 그 회사에서 다음 링크를 만들 때 지운다.

## Risks / Trade-offs

- 링크를 받은 누구든(전달받은 사람 포함) 계정만 만들면 본다 → 보낸 사람이 열어 본 사람을 보고 끈다, 30일, 화면에 「열어 보면 보낸 사람에게 내 이름과 주소가 보여요」.
- 링크를 만든 뒤 보낸 사람이 고친 내용도 보인다 → 결정 4, 단계에 적어 알린다.
- 서비스 키가 바뀌면 모든 링크 값이 맞지 않게 된다 → 받아들인다(키 교체는 드물고, 다시 보내면 된다).
- 설치형 Lite 에서 링크로 가입한 사람이 앱 주소를 직접 열면 지금 규칙대로 팀에 든다 → 설치형의 기존 규칙(누구나 가입)이고, 링크가 넓힌 것은 아니다.
- 앱 안의 브라우저 판별은 사용자 에이전트 이름에 기대므로 모르는 앱은 놓칠 수 있다 → 「앱 설치」 안내와 같은 목록 · 규칙을 함께 고친다. 놓쳐도 Google 화면이 거절할 뿐 내용이 새지 않는다.
- 같은 순간의 만들기 몇 개가 1분 한도를 조금 넘을 수 있다 → 결정 13, 허용.
- `file-multi-select` 가 같은 메뉴 파일을 고친다 → 항목은 기존 목록 사이에 하나 끼우고, 단계는 별도 부품(`ShareLinkStep.vue`)으로 두었다.

## 운영 SQL

새 테이블 둘과 `pro_profile.birth_year`(`server/sql/085_share_links.sql`). 더하기만 하고 여러 번 돌려도 된다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 권한은 거둔다. 이 change 는 운영 DB 에서 실행하지 않았다(개발 DB 에서 두 번 돌려 확인). 운영 반영은 Accept 뒤 반영 절차가 한다. 반영 전에는 「다른 앱으로 보내기」가 「지금은 링크를 만들 수 없어요」(503)로 거절된다.

## 결과

2026-12-12, 이 작업 트리, 개발 DB · 로컬 Storage · 로컬 인증.
- 단위 `server/test/shareLinks.test.js` FSL-U-01~05 5/5 — 링크 값(바꾼 글자 · 다른 회사 · 다른 키 · 다른 용도의 키 · 다른 철자), 무엇으로 보이나, 화면 규칙(이 창 30분 · 한 번), 이어 받기(작업 공간 파일 · git 구간).
- 통합 `server/test/shareLinks.integration.test.js` FSL-I-01~14 14/14 — Process GPT 회사 주소처럼(`PRO_TENANT_FROM_HEADER=1`) 실제 Express 경로 · 실제 로그인 토큰: 만들기 · 동시 12번 · 만들 수 없는 것 · 로그인 전 응답 · 같은 404 · 다른 회사 사람이 본다 · 서명 주소 · Range 206 · 416 · 403 · 401 · 연 기록 · 팀에 들지 않음 · 끄기 · 30일 · 팀에서 빠짐 · 카드 지움 · 한도 · 서버 두 대 · SVG · 글 · 미리보기 HTML.
- 화면 `e2e/tests/feature/file-share-external-link.spec.js` F-FSL-00~09 — 결과와 사진은 record.md 「시험」.
- 이웃 회귀 · 빌드는 record.md 「시험」.
