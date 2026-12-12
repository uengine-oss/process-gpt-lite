# ADR: 파일 여러 개 고르기는 「메뉴의 여러 개 고르기 → 입력창 자리의 고르기 띠」로 하고, 묶음 동작은 이미 있는 흐름(팀원 공유 · zip · 프로젝트 확인 카드)을 부르며, 프로젝트에는 「열기」와 같은 권한으로 읽은 사본을 방 카드로 넣는다

- 상태: 채택 · 2026-12-12 (구현 · 시험 끝, 검수 요청)
- 결정 기록: 별도 기록 없음. 대시보드(PO)에서 온 요청이라 proposal 승인 없이 곧바로 구현했다(2026-12-11 사용자 결정 — 기본은 곧바로 구현, 스펙 · 설계는 구현 뒤 역으로). 사용자 결정 1건: 남의 프로젝트에 참여한 사람이 그 방 파일을 자기 프로젝트로 사본으로 가져가는 것은 **내려받기와 같은 수준으로 허용**, 주인 알림 · 방 기록 없음(2026-12-11, 첫 검증의 물을 것 1에 대한 답). 나머지 결정 1~6은 구현자의 위임 판단이다.
- 스펙: `openspec/specs/file-multi-select`(새 능력 — 추가 7), `openspec/specs/chat-to-project` 「고른 파일로 시작하는 카드는 파일을 사본으로 담는다」(추가), `openspec/specs/chat-artifacts` 「파일 공유는 파일 메뉴에 있다」(메뉴 항목 수정), `openspec/specs/messenger-drop-folder` 「채팅의 파일 카드는 정리 제안을 카드의 메뉴에 두고, 카드에는 점만 보인다」(메뉴 항목 · 고르기 상태 조건 수정)
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite 가지 `feat/file-multi-select`
- 작업 보드: change `lite/file-multi-select`

## Context

**2026-12-11 20:34** 휴대폰 녹화(안드로이드 Chrome, 소리 · 펜 표시): 프로젝트 방에 AI 가 만든 PDF · 소리 카드가 쌓여 있다. 펜으로 두 카드를 묶어 그리며 「이 몇 개를 내가 선택해가지고 요것만 가지고 새로운 프로젝트를 시작하고 싶을 수가 있어 … 혹은 누구에게 보내고 싶을 수도 있고」. PDF 카드를 길게 눌러 파일 메뉴(열기 · 언급하기 · 팀원에게 공유 · 내려받기 · 새 지식을 만들어 정리 · 다른 지식 고르기)를 띄우고, 카드 왼쪽 위에 체크를 그리며 「길게 눌렀을 때 여기 체크 표시 같은 게 생긴다고 보자고 … 체크 여러 개를 할 수 있는 조그맣게 팁이 생겨야 되나? … 여러 개를 선택한 다음에 이걸 길게 다시 눌러가지고 프로젝트로 전송한다든지 새 프로젝트로 하기, 팀원에게 보내는다든지」. 이어 답을 길게 눌러 답 메뉴의 「프로젝트로 시작」에 동그라미를 치며 「얘는 … 프로젝트로 시작이 나오는데 파일은 왜 이게 안 나오는 건지」, 끝으로 「이미지 같은 경우에는 일반 모바일에서 … 여러 개를 클릭을 하게 만들려면 어떻게 해야 되는가?」.

코드로 확인한 것(origin/main b6a0f396):

- **길게 누르기는 앱 전체에서 「메뉴」다**: 한 지시어(`src/components/holdMenu.js` v-hold)가 답 · 파일 카드 · 묶은 카드 줄 · 더미 타일 · 오른쪽 목록 줄 · 폴더 보기 · 사람 · 더미에 쓰인다. 파일 메뉴는 하나(`FileCardMenu.vue`, 목록 · 더미 · 폴더 보기는 `FileItemMenu.vue` 로 감싼 같은 메뉴)다. 스펙 `chat-artifacts` F-SPL-06 · `messenger-drop-folder` F-CM-02 가 「길게 누르면 그 파일의 메뉴」를 시험한다.
- **파일이 보이는 곳은 다섯 꼴이다**: 채팅 · 방의 파일 카드(`Message.vue`, 그림 미리 보기 포함), 묶은 카드의 줄(`FileGroupRow.vue`), 더미의 부채꼴 · 상자 격자(`ArtifactStack.vue`), 오른쪽 목록 줄(`ArtifactList.vue`), 폴더 보기의 파일(`FolderView.vue` — 상자 · 목록 둘 다). 산출물 목록(`app.artifacts.items`)은 화면이 만들고 같은 경로는 최신 카드 하나다.
- **묶음 동작에 쓸 기존 흐름**: 팀원 공유는 「모두 공유」의 `team.startShare(msgs)`(여러 파일, 공유할 수 없는 것은 거름). 내려받기는 「모두 내려받기」의 zip 작업(`POST /api/artifacts/zip/jobs`)과 파일 하나의 `GET /api/artifacts/:id/raw`. 새 프로젝트는 답 메뉴의 「프로젝트로 시작」(`server/lib/chatProject.js` offer → 확인 카드 → make — 모델 초안 · 템플릿 추천 · 한 번만 · 이어받기 · 1분 8장)이고, 메일로 시작하는 카드(`via: 'mail'`)가 「답이 아닌 출처」의 선례다. 그 「첫 문서」는 답 글을 저장소에 새로 올려(`publishBuffer`) 프로젝트 방의 파일 카드로 넣는다 — 프로젝트 지식(폴더)에 쓰지 않는다.
- **파일을 읽는 권한 · 자리**: `server/lib/fileCards.js` cardsFor(방 주인, 비공개 카드는 그 사람, 프로젝트 폴더 파일은 참여자) · cardSource(열기가 읽는 곳 — git 객체 · 저장소 객체 · 작업 공간), `server/lib/artifactsZip.js` sizeOf · openOf.
- **누가 방의 카드를 보나**: 프로젝트 방의 메시지는 방 주인과 그 방에 초대된 사람(수락 · 대기 — `server/lib/projectMembers.js` roomPeople)이 읽는다. 프로젝트가 일하는 지식(폴더)의 다른 구성원은 폴더 파일을 볼 뿐 방 메시지는 보지 않는다. 그래서 대화 옮기기(`conversationMove.js` projectsOf)의 「함께 보는 사람」(폴더 구성원 + 방 사람)과 「실행 이상」 쓰기 권한은 「앞으로 그 대화가 만드는 것이 폴더에 쌓인다」는 기준이고, 방 카드로만 들어가는 사본에는 맞지 않다(첫 검증 verify.md 의 고칠 것 2).
- **입력창 자리**: 채팅 단(`ChatColumn.vue`)의 `foot` 이 입력창을 담고, 목록의 아래 여백(`--foot-top`)과 더미 자리가 그 높이를 따라간다(ResizeObserver).

## Goals / Non-Goals

**Goals:**
- 휴대폰 · 태블릿 · PC 에서 파일 여러 개를 고르고(더하기 · 빼기 · 끝내기) 한 번에 새 프로젝트 · 다른 프로젝트 · 팀원 · 내려받기.
- 파일 메뉴에도 「프로젝트로 시작」(답 메뉴와 같은 흐름 · 같은 카드).
- 채팅 카드 · 묶은 카드 · 더미 · 오른쪽 목록 · 폴더 보기 어디서 골라도 같은 고르기.
- 권한은 서버가 파일마다 「열기」와 같게 확인. 비공개 파일은 프로젝트로 가지 않음. 사람별 · 서버 전체 상한과 메모리 한계.
- 고른 상태를 화면 낭독기가 읽고(`aria-pressed` · 상태 알림), 밝은 · 밤 테마에서 구별.

**Non-Goals:**
- 길게 누르기의 뜻 바꾸기(결정 1).
- 메시지(답 · 글) 여러 개 고르기, 바깥 앱 공유(`lite/file-share-external-link`), 고른 파일 지우기, 「모두 고르기」 단추(상자 머리의 「모두 공유 · 모두 내려받기」가 이미 전체를 다룬다).
- 메신저 대화방 · 공유 폴더 화면의 파일 고르기(채팅 단 밖).
- 사본을 프로젝트 지식(git)에 커밋하기(결정 5).
- 남의 프로젝트(참여만 한 곳)로 보내기 — 목록은 그 사람이 만든 프로젝트뿐.

## Decisions

### 1. 들어가는 길: 길게 누르기는 메뉴 그대로, 메뉴에 「여러 개 고르기」 · PC 는 체크 칸

휴대폰에서 파일을 길게 누르면 지금처럼 그 파일의 메뉴가 열리고, 메뉴의 「프로젝트로 시작」 다음에 「여러 개 고르기」가 있다. 누르면 그 카드에 체크가 생기며 고르기 상태가 된다. 고르기 상태에서는 누르면 고르고 빼며, **다시 길게 누르면 묶음 메뉴**가 열린다(「고른 파일 N개」 — 새 프로젝트로 시작 · 프로젝트로 보내기 · 팀원에게 공유 · 내려받기 · 고르기 끝내기). PC 는 카드 · 줄 · 타일에 포인터를 올리면 왼쪽에 빈 체크 칸이 보이고 그것을 누르면 바로 고르기 상태다(구글 포토 · 지메일 웹의 꼴). 고르기 상태에서는 Shift 를 누른 채 누르면 범위를 고른다. 키보드 · 화면 낭독기는 메뉴(「⋯」 · Shift+F10)의 「여러 개 고르기」로 들어가고, Enter · Space 로 고르고 뺀다. 체크 칸은 초점을 받지 않고(`aria-hidden`) 파일 단추가 `aria-pressed` 로 고른 여부를 알린다.

proposal 의 처음 위임 판단은 사진 앱처럼 「길게 누르기 = 고르기 모드」였다. 그것을 따르지 않는 까닭(2026-12-11 오케스트레이터가 PO 의 뜻으로 이 꼴을 받아들임):
- 녹화 속 사용자가 그린 그림 자체가 「길게 누르면 메뉴가 나오고, 그때 체크가 생긴다 → 여러 개 고른 뒤 길게 다시 눌러 보내기」다. 이 꼴은 메뉴를 남기고 체크를 더한 것이다.
- Lite 에서 길게 누르기는 답 · 파일 · 더미 · 목록 · 폴더 · 사람 · 대화 목록까지 모두 「메뉴」다(한 지시어). 파일만 「고르기」로 바꾸면 같은 손짓이 화면마다 뜻이 달라지고, 메뉴를 쓰려면 길게 누른 뒤 띠의 「⋯」를 한 번 더 눌러야 한다(지금 가장 많이 쓰는 「언급하기 · 공유 · 정리」가 한 번 더 멀어짐).
- 카카오톡 · 텔레그램(iOS) 같은 메신저가 이 꼴이다 — 메시지를 길게 누르면 메뉴, 메뉴의 「선택」으로 여러 개 고르기. Lite 의 채팅은 메신저 꼴이고 카드는 메시지다. 사진 앱의 꼴은 「누르면 연다」 말고 다른 일이 드문 격자에 맞는다.
- 스펙 `chat-artifacts` F-SPL-06 · `messenger-drop-folder` F-CM-02 의 「길게 누르면 그 파일의 메뉴」가 그대로 맞는다. 고치는 것은 메뉴 항목 목록과 「고르기 상태가 아닐 때」 조건뿐이다.

비용: 휴대폰에서 첫 고르기에 한 번 더 누른다. 그 대신 항목 이름이 무엇을 하는지 말하므로 「조그맣게 팁」이 따로 필요 없고(사용자의 물음), 고르기에 들어간 뒤에는 띠의 안내 「파일을 누르면 더 고르거나 빼요」와 모든 파일의 빈 동그라미가 그 팁이다.

**선택하지 않은 안:**
- (가) 사진 앱 꼴 — 길게 누르면 곧바로 고르기, 메뉴는 띠의 「⋯」: 위 까닭.
- (나) 둘 다 — 길게 누르면 메뉴가 열리고 그 밑에서 이미 고르기가 시작: 메뉴를 그냥 닫은 사람이 모르는 사이 고르기 상태에 남아, 다음에 카드를 누르면 열리지 않고 체크가 풀린다.
- (다) 늘 보이는 체크 칸: 카드마다 칸이 자리를 차지한다(2026-11-28 「화면이 정신없으니 … 콘텍스트 메뉴로」와 반대).
- (라) 머리의 「고르기」 단추(iOS 사진 앱의 「선택」): 채팅 머리(대화 막대 · 탭)에는 자리가 없고, 상자 · 목록 · 채팅 세 곳에 같은 단추를 둬야 한다.

### 2. 고르기 띠는 입력창 자리에 놓는다

고르기 상태인 동안 채팅 단의 입력창을 감추고(`v-show` — 적은 글 · 칩 · 받아쓰기 상태는 그대로) 그 자리에 띠(`FileSelectBar.vue`)를 놓는다. 채팅 목록의 아래 여백과 더미 자리가 입력창 자리를 이미 따라가므로 띠의 높이도 그대로 따른다 — 맨 아래 카드가 띠에 가려지지 않는다. 입력창 상자의 크기를 재던 곳(`measureFoot`)은 감춰진 상자의 크기 0 을 「상자 없음」으로 읽어 발 위쪽을 쓴다. 띠가 있는 동안 발(`.foot`)은 산출물 상자와 그 바깥 막(z 8 · 들림 22)보다 위(z 23)에 있어, 상자를 연 채 띠를 눌러도 상자가 닫히지 않는다. 휴대폰은 두 줄(윗줄 × · 수 · 안내 · 「⋯」, 아랫줄 네 동작 — 아이콘 위 글자, 같은 폭), 넓은 화면은 한 줄이다(2026-11-18 사용자의 모바일 원칙 「버튼 줄도 줄여서 깨뜨리지 말 것」 — 글자를 줄이지 않고 줄을 나눈다).

**선택하지 않은 안:** 위쪽 문맥 막대(안드로이드 · 왓츠앱 · 구글 포토 — 머리줄을 덮음): 태블릿 · PC 의 산출물 상자가 머리줄까지 커지므로(스펙 `chat-artifacts` F-APT) 겹치고, 아이콘만 두면 뜻을 알기 어렵다. 입력창 위에 떠 있는 띠(Teleport, 화면 아래 고정): 채팅 단의 가로 범위 · 더미 자리 · 목록 여백을 따로 맞춰야 한다. 상자 머리에 두기: 채팅 카드에서 고를 때는 상자가 없다.

### 3. 고른 상태는 그 페이지의 메모리 하나 — 화면이 바뀌면 비운다

고른 파일(메시지 id → 카드), 마지막으로 누른 파일(Shift 범위의 시작), 고른 화면의 열쇠(탭 · 방 · 대화 · 주제 · 작업본)를 한 모듈(`src/fileSelect.js`)의 반응형 상태에 둔다. 다섯 꼴의 화면은 같은 상태를 읽어 체크를 그리고, 같은 세 함수(누르기 · 길게 누르기 · ⋯)로 고르고 뺀다 — 같은 파일이 채팅 카드와 상자에 함께 보이면 함께 바뀐다. 화면의 열쇠가 바뀌거나 띠가 붙은 채팅 단이 사라지면 비운다. 고른 카드가 화면에서 사라지면(다른 화면에서 지움) 고른 목록에서 뺀다.

뒤로 가기: 고르기를 시작할 때 같은 주소의 기록 하나(`history.pushState`, 표시 `filePick`)를 쌓고, 그 기록에서 뒤로 가면(popstate) 고르기만 끝낸다. ×로 끝낼 때 그 기록이 맨 위면 `history.back()` 으로 거둬 다음 뒤로 가기가 헛돌지 않게 한다. 범위 · 동작 가능 여부 · 화면 열쇠 · 뺀 파일 글 같은 규칙은 Vue 없는 순수 모듈(`src/fileSelectRules.js`)에 두고 단위 시험한다.

**선택하지 않은 안:** 주소(쿼리)에 고른 id: 주소가 바뀌면 화면의 경로 감시가 방을 다시 읽고, 공유한 주소로 남의 화면에 고르기가 생긴다. 서버에 저장: 한 화면의 잠깐 상태라 여러 대 · 여러 기기에서 맞출 까닭이 없다.

### 4. 묶음 동작은 이미 있는 흐름을 부른다

| 동작 | 부르는 것 | 더한 것 |
|---|---|---|
| 팀원에게 공유 | 「모두 공유」의 팀원 공유 창(여러 파일) | 공유할 수 없어 뺀 수 알림 |
| 내려받기 | 1개: 파일 메뉴의 「내려받기」 / 2개 이상: 「모두 내려받기」의 zip 작업(같은 한도 · 차례 · 결과 글) | zip 이름 「고른 파일 N개.zip」 |
| 새 프로젝트로 · 파일 메뉴 「프로젝트로 시작」 | 답 · 메일의 확인 카드(`chatProject.js` offer · make) | 출처 `source.files` · `filesKey`, 같은 묶음의 열린 카드 하나, 「가져갈 파일」, 만들 때 사본 |
| 프로젝트로 보내기 | 새 창 `FileToProjectSheet.vue`(고르기 → 확인 → 보내기 — 대화 옮기기 창의 꼴) | 사본 넣기 · 칩 |

새 서버 경로는 셋이다: `POST /api/files/project-offer {ids, threadId}` · `GET /api/files/project-targets` · `POST /api/files/to-project {ids, project, membersOk}`(새 라우트 모듈 `server/routes/fileSend.js`, 일은 `server/lib/fileSend.js`). 파일 메뉴의 「프로젝트로 시작」은 띠의 「새 프로젝트로」와 같은 요청(ids 하나)이고, 답 메뉴의 항목과 같은 「준비하고 있어요…」 → 닫고 카드로 가기 흐름이다(`src/fileBatch.js`).

**프로젝트로 보내기의 목록 · 확인 · 권한(첫 검증의 고칠 것 2 반영)**: 목록은 그 사람이 만든 자기 프로젝트(최근 60개)이고, 줄마다 그 방을 읽는 다른 사람(`roomPeople` — 수락 · 대기)을 단다. 사본은 방 카드로만 들어가므로 확인 대상도 그 방 사람뿐이다 — 지식(폴더)만 함께 쓰는 사람은 방 카드를 보지 않으므로 세지 않는다. 쓰기 권한은 「그 방의 주인」 하나다: 방 주인은 언제나 자기 방에 카드를 넣을 수 있고(답의 「첫 문서」와 같음), 프로젝트가 일하는 지식의 「실행 이상」은 폴더에 쓰지 않는 사본에는 따지지 않는다. 그래서 403 은 없고, 남의 · 지운 프로젝트는 404 다. 대화 옮기기의 `projectsOf` 는 「함께 보는 사람」 뜻이 달라 다시 쓰지 않았다.

**카드가 놓일 곳**: 화면의 방이 그 사람의 것(채팅 · 자기 프로젝트)이면 그 방, 아니면 그 사람의 채팅(`offer` 가 방 주인만 받으므로 — 다른 사람의 프로젝트 방에 카드를 쓰지 않는다). 그 방이면 가장 최근 고른 파일의 대화에 곁들여(aside) 두고, 카드 글을 쓰는 모델은 그 대화의 최근 줄(12개)과 파일 이름만 읽는다(파일 내용은 읽지 않음). 남의 방 파일(참여자)도 사용자 결정(가)에 따라 내려받기와 같은 수준으로 가져갈 수 있고, 이때 카드는 대화 묶음 없이 그 사람의 채팅에 간다.

**선택하지 않은 안:** 묶음 전용 새 공유 · 새 zip: 같은 일을 두 번 만든다. 프로젝트로 보내기를 「옮기기」로(원래 자리에서 빼기): 사용자의 말은 「요것만 가지고 시작」 · 「보내기」이고, 같은 파일을 다른 곳에서 계속 쓴다. `projectsOf` 의 members · writable 그대로 쓰기: 사본을 보지 못하는 폴더 구성원에게 「보게 돼요」라고 말하게 된다.

### 5. 프로젝트에는 「열기」와 같은 권한으로 읽은 사본을 방 카드로 넣는다

사본 넣기(만들기 · 보내기 공통 — `fileSend.js` measure · copyInto): ids → `cardsFor`(열기와 같은 권한 — 남의 것은 세지도 이름을 말하지도 않음) → 비공개 카드는 `private`, 이미 그 프로젝트에 같은 원래 메시지에서 온 카드가 있으면 `already` 로 뺌 → 파일마다 `cardSource` + `sizeOf`(사라졌으면 `gone`, 한 파일 한도를 넘으면 `too-big`) → 합계 한도(보내기는 413, 만들기는 넘는 나머지를 뺌) → **한 파일씩** 스트림을 읽어 저장소에 새 객체로 올림(`publishBuffer` — 답의 「첫 문서」와 같은 길) → 프로젝트 방에 파일 카드(이름 · 주소 · 형식 · `fromChat {threadId, messageId, conversationId?}`). 보내기는 카드 위에 칩(채팅에서 왔으면 `fromChat` — 「원래 대화 열기」, 프로젝트에서 왔으면 `project` — 「열기」)을 하나 둔다. 만들기는 카드마다 앞에 claim 을 새로 고쳐(step) 이어받힌 「만들기」가 카드를 넣지 못하게 하고, 이어받은 쪽은 이미 넣은 원래 메시지를 건너뛴다.

비공개 카드를 빼는 까닭: 메일 첨부 · 인쇄한 페이지는 그 사람만 여는 서명 주소로만 열리는데, 프로젝트 방의 카드는 저장소의 공개 주소를 쓰고 방 사람이 연다. 그 사람이 직접 고른 것이라도 「비공개 → 다른 사람이 보는 곳」으로 조용히 바뀌지 않게 한다(팀원 공유도 같은 까닭으로 비공개 카드를 뺀다). 원하면 내려받아 올리면 된다.

**선택하지 않은 안:** 같은 주소를 가리키는 새 카드(사본 없음): 프로젝트 폴더 파일은 다른 프로젝트의 git 을 가리키게 되어 권한 규칙(참여자만)이 깨지고, 한쪽에서 편집한 판이 다른 쪽에 섞인다. 프로젝트 폴더(git)에 커밋: 「첫 문서」와 길이 달라지고, 템플릿 작업 공간 · 하위 방 · 드라이브 동기화와 맞물리는 큰 변경이다(스펙 `chat-artifacts` 「프로젝트 폴더가 생기기 전의 산출물은 그대로 열리고, 최신본은 프로젝트 폴더로 가져온다」가 주소 카드를 이미 다룬다). 저장소끼리 복사(바이트가 서버를 지나지 않음): 읽는 곳이 git · 작업 공간 · 저장소 셋이라 한 길로 안 되고, 저장소 객체만 빠르게 하는 것은 「여러 대」의 확장 방법으로 남긴다. 업로드를 스트림으로(메모리 없이): 저장소 클라이언트의 Node 스트림 업로드는 길이 · 재시도 처리가 달라 이번에는 한 파일 버퍼 + 상한으로 메모리를 묶었다.

### 6. 한도 · 차례 · 메모리(첫 검증의 고칠 것 3 반영)

| 설정 | 기본 | 넘을 때 |
|---|---|---|
| `PRO_FILE_SEND_MAX_FILES` | 20 | 413 `too-many`(아무것도 넣지 않음) |
| `PRO_FILE_SEND_FILE_MB` | 50 | 그 파일만 `too-big` 으로 빼고 알림 |
| `PRO_FILE_SEND_TOTAL_MB` | 200 | 보내기 413 `too-big`(아무것도 넣지 않음) · 만들기는 넘는 나머지를 뺌 |
| `PRO_FILE_SEND_AT_ONCE` | 2 | 서버 전체 동시 사본 넣기. 한 사람은 하나. 보내기는 409 `busy`(「지금 파일을 보내는 사람이 많아요」 · 「앞의 파일 보내기가 아직 끝나지 않았어요」), 만들기는 2분까지 줄을 서고 못 얻으면 파일 없이 만들고 카드에 「차례를 기다리다 담지 못했어요」 |
| `PRO_FILE_SEND_PER_MIN` | 10 | 한 사람 1분 보내기 수, 429 |

카드 만들기는 기존 1분 8장. 메모리: 사본은 한 파일씩 버퍼에 읽어 올리므로, 서버 하나가 이 일로 쓰는 메모리는 많아야 `FILE_MB × AT_ONCE`(기본 100 MB)다. 보내기를 줄 세우지 않고 409 로 돌려보내는 까닭(위임 판단): 보내기는 창에서 기다리는 짧은 일이라 사람이 바로 다시 누를 수 있고, 줄을 두면 HTTP 요청이 오래 열려 있게 된다. 만들기는 이미 프로젝트를 만든 뒤라 돌려보내면 반쪽이 남으므로 기다린다. 설정은 `server/.env.example` · `install/README.md` 「고른 파일을 프로젝트로 — 한도」에 적었다. 화면의 고르기 수에는 상한을 두지 않는다(내려받기 zip 은 zip 의 한도, 프로젝트 동작은 서버가 413 으로 말함).

## 그림

### 구조

```mermaid
classDiagram
  class FileSelect["src/fileSelect.js"] {
    <<reactive module>>
    pick: on · view · ids · msgs · anchor · menu · hosts · left
    startPick(msg) · togglePick(msg, shift) · endPick(why) · keepOnly(ids)
    pressFile(msg, e, open) · holdFile(msg, own) · moreFile(msg, e, own)
  }
  class FileSelectRules["src/fileSelectRules.js"] {
    <<pure>>
    isCard · canShare · canDownload · canProject
    rangeIds · afterPress · abilities · viewKey · zipNameFor · leftOutText
  }
  class PickMark["components/PickMark.vue"] {
    동그라미 · 체크 · PC 포인터에서 시작
  }
  class FileSelectBar["components/FileSelectBar.vue"] {
    띠 · 묶음 메뉴 · ⋯(FileItemMenu)
  }
  class FileToProjectSheet["components/FileToProjectSheet.vue"] {
    고르기 → 확인(방 사람) → 보내기
  }
  class FileCardMenu["components/FileCardMenu.vue"] {
    + 프로젝트로 시작 · 여러 개 고르기
  }
  class Surfaces["Message · FileGroupRow · ArtifactStack · ArtifactList · FolderView"] {
    data-pick-host · aria-pressed · PickMark
  }
  class ChatColumn["components/ChatColumn.vue"] {
    foot: Composer(v-show) | FileSelectBar
  }
  class FileBatch["src/fileBatch.js"] {
    startFilesProject(app, router, msgs)
  }
  class ProjectOfferCard["components/ProjectOfferCard.vue"] {
    가져갈 파일 · 파일 N개를 담았어요
  }
  class Routes["server/routes/fileSend.js"] {
    POST /files/project-offer
    GET /files/project-targets
    POST /files/to-project
  }
  class FileSend["server/lib/fileSend.js"] {
    idsOf · filesKey · plan · measure · copyInto · turn
    offerFiles · targets · toProject
  }
  class ChatProject["server/lib/chatProject.js"] {
    offer(files) · filesFrom · make → measure · copyInto
  }
  class FileCards["server/lib/fileCards.js"] {
    cardsFor · cardSource
  }
  class ArtifactsZip["server/lib/artifactsZip.js"] {
    sizeOf · openOf
  }
  class ProjectMembers["server/lib/projectMembers.js"] {
    roomPeople
  }
  class Office["server/lib/office.js"] {
    publishBuffer
  }
  Surfaces --> FileSelect
  Surfaces --> PickMark
  PickMark --> FileSelect
  FileSelect --> FileSelectRules
  FileSelectBar --> FileSelect
  ChatColumn --> FileSelectBar
  FileCardMenu --> FileSelect
  FileCardMenu --> FileBatch
  FileSelectBar --> FileBatch
  FileSelectBar --> FileToProjectSheet
  FileBatch --> Routes
  FileToProjectSheet --> Routes
  Routes --> FileSend
  FileSend --> ChatProject : offerFiles → offer(files)
  ChatProject --> FileSend : make 때 measure · copyInto
  FileSend --> FileCards
  FileSend --> ArtifactsZip
  FileSend --> ProjectMembers
  FileSend --> Office
```

### 흐름 — 고르고 새 프로젝트로

```mermaid
sequenceDiagram
  participant P as 사람(휴대폰)
  participant M as 파일 메뉴
  participant B as 고르기 띠
  participant S as Lite 서버
  participant DB as pro_messages · 저장소
  P->>M: 카드 길게 누르기 → 「여러 개 고르기」
  M->>B: startPick(카드) — 입력창 자리에 띠, pushState(filePick)
  P->>B: 다른 카드 누르기(고름) · 다시 누르기(뺌)
  P->>B: 「새 프로젝트로」
  B->>S: POST /api/files/project-offer {ids, threadId}
  S->>DB: cardsFor(열기 권한) · 비공개 뺌 · 같은 filesKey 의 열린 카드?
  alt 열린 카드 있음(또는 같은 서버에서 쓰는 중)
    S-->>B: {offer(그 카드)}
  else 새 카드
    S->>S: 모델 초안(파일 이름 + 그 대화의 최근 줄) · 템플릿 판정
    S->>DB: project_offer(source.files, filesKey) 넣기
    S-->>B: {offer, skipped}
  end
  B->>P: 고르기 끝 · 상자 닫힘 · 카드 있는 방으로 · 카드 가운데로
  P->>S: 「만들기」 POST /api/project-offers/:id/make
  S->>DB: 프로젝트 · 원칙
  S->>S: turn(사람 하나 · 서버 AT_ONCE — 2분까지 기다림)
  loop 파일마다(이미 넣은 원래 메시지는 건너뜀)
    S->>DB: cardsFor 다시 · cardSource · sizeOf
    S->>DB: 저장소에 새 객체 · step(claim) · 프로젝트 방에 file 카드(fromChat)
  end
  alt 이어받힘(다른 「만들기」가 claim 을 가져감)
    S-->>P: 409 taken — 넣던 파일은 넣지 않음
  else
    S-->>P: 카드 「파일 N개를 담았어요」 · 채팅에 「프로젝트를 만들었어요」
  end
```

### 흐름 — 프로젝트로 보내기와 실패 · 다른 길

```mermaid
sequenceDiagram
  participant P as 사람
  participant W as 프로젝트로 보내기 창
  participant S as Lite 서버
  P->>W: 띠의 「프로젝트로 보내기」
  W->>S: GET /api/files/project-targets
  S-->>W: {projects: [{id, title, people(roomPeople)}]}
  P->>W: 「강의 기획」 고르기 → 확인(방 사람 · 「확인했어요」)
  W->>S: POST /api/files/to-project {ids, project, membersOk}
  alt 내 프로젝트가 아님
    S-->>W: 404
  else 방 사람이 있는데 membersOk 아님
    S-->>W: 409 confirm_members {members} — 다시 확인
  else 1분 보내기 수
    S-->>W: 429
  else 사람 · 서버 자리 없음
    S-->>W: 409 busy
  else 파일 수 · 합계 한도
    S-->>W: 413 too-many · too-big(아무것도 넣지 않음)
  else 넣음
    S->>S: 칩 하나 · 사본 넣기(비공개 · 이미 있음 · 사라짐 · 한 파일 한도는 skipped)
    S-->>W: {project, copied, skipped}
    W->>P: 알림 「「강의 기획」 프로젝트로 파일 N개를 보냈어요」 · 고르기 끝
  end
```

배포 변화 없음(새 서비스 · 파드 · 외부 의존 없음. 새 설정 다섯 개는 앱 서버의 환경 변수).

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 고른 상태는 그 브라우저 페이지의 메모리뿐이다(결정 3). 카드 · 사본 · 칩은 데이터베이스(`pro_messages`)와 저장소에 있어 어느 앱 서버가 받아도 같다. 같은 묶음의 열린 카드는 데이터베이스에서 찾고(`content.source.filesKey`), 같은 서버에 동시에 두 요청이 오면 진행 중인 약속을 함께 기다린다(메일 카드와 같은 방법). 두 서버에 동시에 오면 카드가 둘 생길 수 있다 — 스펙은 「한 서버 안에서」라고 적었고, 둘째 카드는 「아니요」로 닫을 수 있다(위임 판단 — 답 카드처럼 행 claim 으로 막을 행이 묶음에는 없다).
- **상한 · 줄**: 한 사람 하나 · 서버 AT_ONCE · 1분 10번 · 카드 1분 8장은 그 서버의 메모리로 센다(zip 의 사람별 셈과 같음). 앱 서버를 늘리면 서버마다 센다 — 한 사람이 서버 수만큼 동시에 할 수 있고, 회사 전체 메모리는 서버 수 × 100 MB 까지다. 늘릴 때는 Redis 의 사람별 · 서버별 키(만료 있는 임대)로 옮긴다. 회사별 상한은 따로 두지 않는다(요청마다 파일 수 · 크기로 묶이고, 사본은 그 사람의 저장소 접두어로 간다).
- **무거운 일**: 사본 넣기는 앱 서버가 바이트를 읽어 올린다(한 파일씩 차례로). 답의 「첫 문서」와 같은 자리지만 더 크다. 큰 파일이 잦아지면 (1) 저장소 객체는 저장소끼리 복사(서버를 지나지 않음), (2) git · 작업 공간에서 읽는 것은 zip 작업처럼 작업 줄(`artifactsZipJobs` 꼴)로 옮긴다.
- **파드 장애**: 만들기 도중 서버가 멈추면 기존 이어받기(2분 뒤 다시 「만들기」)가 남은 파일만 넣는다(원래 메시지 id 로 겹침 확인 — CP-U-30). 보내기 도중 멈추면 일부만 들어간 채 끝난다 — 다시 보내면 들어간 것은 「이미 있어요」로 세고 나머지만 넣는다. 올렸지만 카드를 넣지 못한 객체(이어받힘 · 멈춤)는 그 사람의 저장소 접두어에 남는다(기존 사본 정리 대상과 같은 자리).

## Risks / Trade-offs

- **같은 파일 메뉴를 다른 change 가 함께 고침**: `lite/file-share-external-link` 가 같은 메뉴에 「다른 앱으로 보내기」를 넣는다. 항목을 「내려받기」 다음, 「지식에 정리」 묶음 앞에 한 덩어리로 끼워 병합 충돌을 줄였고, 나중에 병합하는 쪽이 메뉴 순서 시나리오(F-FMS-01 · F-CM-02)를 맞춘다.
- **고르기 상태의 뒤로 가기**: 같은 주소의 기록 하나를 쌓으므로 라우터가 그 popstate 를 같은 경로로의 이동으로 처리한다(화면의 경로 감시는 경로 문자열이 같아 다시 읽지 않음 — F-FMS-07 이 지킴). 고르기 중에 다른 탭으로 가면 그 기록이 하나 남아 이후 뒤로 가기 한 번이 같은 화면에 머문다 — 탭 이동은 드문 길이라 받아들인다.
- **사본의 저장소 사용량**: 같은 파일을 여러 프로젝트로 보내면 그만큼 사본이 쌓인다. 프로젝트 방 카드의 객체라 기존 정리(프로젝트 지우기 · 휴지통)를 따른다.
- **모델 초안**: 파일 이름만으로는 목적을 잘못 짐작할 수 있다. 카드는 사람이 고친 뒤 만든다(기존 카드와 같음). 모델이 답하지 않으면 첫 파일 이름(확장자 뺌)이 이름이다.
- **방 카드의 공개 주소**: 사본 카드는 기존 「첫 문서」처럼 저장소 공개 주소(추측할 수 없는 이름)다. 방 사람이 그 주소로 연다. 비공개 카드를 빼는 까닭이 이것이다.

## 결과

- 구현: 위 구조 그대로. 파일 메뉴(`FileCardMenu.vue`)에 두 항목, 다섯 꼴 화면에 `data-pick-host` · `aria-pressed` · `PickMark`, 채팅 단의 발에 띠, 확인 카드에 「가져갈 파일」 · 「파일 N개를 담았어요」, 카드 글 프롬프트(`skills/chat-to-project/prompts/draft*.md`)에 「고른 파일(이름만)」 한 줄, 한 · 영 사전.
- 시험: `server/test/fileSend.test.js` 7/7(FMS-U-01~03 · FMS-I-01~03 · CP-U-30 — 실제 개발 DB · 저장소), 화면 `e2e/tests/feature/file-multi-select.spec.js` F-FMS-01~11(휴대폰 360 · 390 밝은 · 밤, PC 1280), 회귀는 record.md.
- 첫 검증(2026-12-11 22:16)의 고칠 것 3 · 물을 것 1 은 위 결정 4 · 6 과 스펙 조건 · 사용자 결정(가)로 풀었다.
