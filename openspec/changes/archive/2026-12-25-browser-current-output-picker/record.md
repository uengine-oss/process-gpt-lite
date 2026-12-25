# 926행 확인 결과

기존 요청과 답변, 접수 지문을 로컬에서 대조했다. 925행의 파일 열기와 연결된 별도 증상으로 접수했다.

- 서버의 browser-files, current-output-picker, file-choice-cancel, fileLinks 총 28건 가운데 24건 통과. DB 의존 4건은 건너뛰었다. 기존 출처 번역과 실제 선택 응답 형식에 맞게 시험 데이터를 정정했다.
- Vite 빌드 후 합성 API로 450×420 터치 및 1350×850 PC에서 선택 전후 취소, 긴 파일명, 마지막 항목, 확인, 일반 질문과 승인 회귀 검사 통과.
- [로컬 시연](e2e/demo.webm) · [구현 설명](e2e/implementation.webm) · [화면 재현](e2e/choice_ui.py). 영상은 무음이다.
- 실제 외부 서비스 로그인 및 업로드, 외부 모델 검토, 게시, 배포는 수행하지 않았다.

## 재작업 · 2026-12-23 (그 자리 답에 취소 연결)

PO 피드백 「그럼 수정해서 영상찍어야지」에 따라, 앞선 영상 에이전트가 발견한 결함을 고친 뒤 다시 시험하고 영상을 찍었다.

- 결함: 실제 채팅에서는 브라우저 작업이 대기하는 동안 파일 선택 질문에 대한 답을 채팅 카드가 아니라 작업 카드(TaskCard)가 그 자리에서 받는다(`src/inlineAnswer.js` 의 inlineCard). 그 자리에서 답하는 화면에는 보기와 「확인」만 있어, 채팅 카드(ChoiceCard)에 넣은 취소 · 목록 스크롤 · 「파일 목록 N」이 실제 흐름에서는 보이지 않았다(`e2e/real-app-check/01-inline-question-no-cancel-1280.png`). 크게 보기(HandoffView)와 휴대폰 홈의 「답하러 가기」도 같은 작업 카드로 이어진다.
- 고친 것
  - `src/inlineAnswer.js` `choiceBody()`: 두 카드가 보내는 답 본문을 하나로 통일했다. 취소는 파일 질문일 때만 `{cancel: true}` 를 보내고, 선택한 값은 `{value}` 로 보낸다(기억하기 옵션을 제공하는 질문에만 `remember` 를 붙인다). 파일 이름이 「취소」여도 값으로 보낸다.
  - `src/components/ChoiceCard.vue` · `src/components/TaskCard.vue`: 두 카드 모두 `choiceBody` 로 보낸다. 작업 카드의 파일 질문에도 「파일 목록 N」, 스크롤되는 목록, 「확인」 옆의 「취소」를 넣었다(채팅 카드와 같은 문구 · 같은 `data-testid="choice-file-cancel"`).
  - `src/components/HandoffView.vue`: 크게 보기 화면이 창보다 길면 스크롤되고, 닫기 단추는 제자리에 남는다.
  - `src/components/NotificationCard.vue`: 녹화 중에 발견한 결함이다. 휴대폰 홈의 승인 카드에서 「답하러 가기」를 누르면 주소만 /chat 으로 바뀌고 홈 화면이 그대로 덮고 있었다. 좁은 화면에서는 홈을 닫고 해당 작업 카드로 이동한다.
  - 서버는 바꾸지 않았다: `POST /api/choices/:id {cancel: true}` 는 기존 `server/lib/fileChoice.js` 취소 경로(카드는 dismissed · cancelled, 작업에는 FILE_CANCELLED)를 그대로 따른다.
- 스펙 · 설계: `specs/browser-handoff/spec.md` 시나리오 「작업 카드가 그 자리에서 받는 파일 선택」, design.md 5번(작업 카드 안에 채팅 카드를 넣는 안은 채택하지 않음), tasks 1.8.
- 시험(모두 `reclock.sh run` 으로 돌림)
  - 단위 browser-files · current-output-picker · file-choice-cancel · fileLinks: 29/29, 건너뜀 0(`e2e/rework-1223/unit.txt`). file-choice-cancel 에 「작업 카드가 그 자리에서 답하는 파일 질문도 채팅 카드와 같은 취소를 보낸다」를 추가했다.
  - 화면 `e2e/inline_ui.py`(작업 메시지가 있는 모의 API, 새로 추가) I-01~I-06: 13/13. 높이가 낮은 450×420 밤 테마 · 마지막 항목까지 스크롤 · 취소 · 파일 이름 「취소」 · PC 1280 작업 카드와 크게 보기 · 휴대폰 390 홈 「답하러 가기」. 출력 `e2e/rework-1223/inline-ui.txt`, 사진 `e2e/rework-1223/inline-ui/*.webp`.
  - 회귀 `e2e/choice_ui.py`(채팅 카드): 통과(`e2e/rework-1223/choice-ui.txt`).
  - 실제 스택 녹화(이 작업 트리의 코드로 띄운 자체 스택): 단언 8/8, 페이지 오류 0, 삭제 후 남은 행 0(`e2e/rework-1223/real-stack/run.json`, 사진 `e2e/rework-1223/real-stack/*.webp`).
  - 이웃: 업로드 묶음(browserUploadBatch) 13/13, 의도 판정(browserIntent) 42/45. BI-U-29 · 30 · 33 은 origin/main d5e05d20 에서도 동일하게 실패하므로 이번 변경과는 관계가 없다.

## 재작업 · 2026-12-25 (독립 검증 반영)

12-25 09:44 독립 검증(spec-check)이 고칠 것 5건을 찾았다. 고친 뒤 다시 검증했고, 그 사이에 나온 4건(10:12 2건 · 10:16 · 10:19 · 10:22 각 1건)도 고쳤다. 10:24 에 통과했다.

- 스펙: 이 change 가 바꾸는 기존 요구를 MODIFIED 로 옮겼다. `browser-handoff` 「이 대화의 파일을 사이트에 올린다」 · 「기다리는 작업은 한 곳에서 답한다」 · 「문서에 적힌 웹 주소를 서버에서 읽는다」, `mobile-push` 「알림 버튼으로 바로 답한다」(까닭 문장만 바뀜)가 여기에 든다. 「파일 선택을 취소할 수 있다」는 ADDED 로 두었다. `openspec validate --strict` 통과.
- 이어 가는 작업: 「다시 하기」나 「이어서」로 다시 시작한 작업은 작업 카드에 위치만 남은 이번 턴 파일을 받는다. 이제는 그 파일을 그 턴이 이 대화에 게시한 파일 카드로 바꿔 받는다(`server/lib/browserFiles.js` `settledOutputs`). 그 턴 이후 같은 자리에 카드가 꼭 하나 있을 때만 바꾼다. 카드가 없거나 둘 이상이면 바꾸지 않는다. 바꾸지 못한 파일은 작업 공간에 파일이 보이는 서버에서도 페이지에 주지 않는다. 그때는 사유를 알리고 다른 파일로 대신하지 않는다. 폴더 묶음 업로드 · 문서 고르기(read_links)도 그 파일과 같은 자리의 이전 카드를 쓰지 않는다.
- 폴더 화면: 드라이브 폴더 화면에서 고른 이번 산출물은 폴더 승인 경로를 거치게 고쳤다(`server/lib/browserUploadBatch.js` · `server/lib/browser.js` pickFile). 더 넓은 허가가 생기지 않는 것을 시험으로 확인했다.
- design.md: ADR 형식으로 다시 썼다. 결정 8개, 각 결정의 「선택하지 않은 안」, 그림 3개(Mermaid 3/3 렌더), 배포 변화 없음, 여러 사용자 · 여러 대일 때 항목이 들어 있다.
- 시험
  - 단위: browserUploadBatch · current-output-picker · file-choice-cancel · browser-files · fileLinks · browser-pdf-upload 54/54, 건너뜀 0. DB 시험은 로컬 개발 DB 에서 무작위 시험 사용자로 돌리고 끝나면 지웠다. 이어 하기 사슬(다른 사람 · 다른 방 카드는 안 씀, 뒤 턴 카드가 하나 더 있으면 바꾸지 않음, 카드 없음 → 읽기 0), 폴더 화면(폴더 승인 카드, 사이트 허가 0), 묶음 · 문서 고르기 제외 시험을 추가했다. 이 시험들은 고치기 전 코드에서는 실패한다.
  - 실제 DB · Chromium: `server/test/current-output-resume.test.js` CO-R-01(카드로 바꿔 받아 노트북에 「소스 1개」), CO-R-02(카드 없음, 작업 공간에 파일 있음 → 올리지 않음), CO-R-03(뒤 카드 둘 → 올리지 않음). browser-queue-answers 와 함께 `reclock.sh run` 으로 돌려 27/27, 건너뜀 0.
  - 화면: `e2e/inline_ui.py` 13/13, `e2e/choice_ui.py` 통과(이 작업 트리로 빌드한 dist). `npx vite build` 통과.
  - 이웃: browserIntent 42/45(BI-U-29 · 30 · 33 은 main 에서도 실패).
- `lite/generated-report-handoff` 와 합친 재확인(tasks 1.7): 임시 작업 트리에서 이 가지의 마지막 커밋에 `origin/feat/generated-report-handoff` 를 병합했다. 저쪽 가지의 작업 트리는 건드리지 않았다.
  - 충돌은 `server/lib/browser.js` `localCopy` 한 곳이다. 이쪽은 이번 턴 파일이면 방 저장소의 보관본을 쓰지 않는 조건(`!live`)을 넣었다. 저쪽은 다른 서버가 보관한 카드면 작업 공간이 있어도 보관본을 읽는 조건(`remoteCard`)을 넣었다. 두 조건을 함께 두어 풀었다: `!live && inWorkspace && (!root || remoteCard)`.
  - 동작상 주의: 저쪽 판만 받으면 작업 공간이 없는 서버에서 이번 턴 파일이 같은 자리의 이전 보관본을 읽을 수 있다. 저쪽 주석의 원칙(이번 턴 파일을 이전 보관본으로 대신하지 않음)과도 어긋나므로 `!live` 를 남겨야 한다.
  - index.js · fileCards.js · roomStore.js 는 저절로 합쳐졌다. 스펙은 저쪽이 ADDED 「NotebookLM에 현재 보고서 자체를 전달한다」를 더할 뿐이고, 이쪽 MODIFIED 제목과 겹치지 않는다.
  - 합친 트리 결과(이 가지 마지막 커밋 8f5b7e37 기준): 단위(위 묶음 + generated-report-handoff) 57/57, browserIntent 42/45(같은 3건), 실제 DB · Chromium(current-output-resume + browser-queue-answers) 27/27, vite build 통과.
  - 임시 작업 트리는 확인 뒤 지웠다.
- 영상: 다시 찍지 않았다. 이번에 고친 것은 이어 하기 · 폴더 승인 · 문서 고르기 범위로 모두 서버 쪽이다. 12-23 영상의 흐름(작업 카드 취소 · 고름 · 노트북 업로드)은 화면과 동작이 그대로이므로 아래 「## 영상」 링크가 현재판이다.

## 영상

- 데모(대역 — 모델 판단 · deepagents 는 대본대로 답하는 대역, 사이트는 시험용 노트북 사이트, 화면 · 서버 · 서버 브라우저 · 개발 DB 는 실제): https://youtu.be/H4QKda9jLR8 (2:19, 일부 공개). PC 작업 카드의 「파일 목록 2」 · 확인 · 취소 → 크게 보기에서도 같은 취소 → 취소하면 「파일 선택을 취소했어요.」, 노트북에 업로드된 파일 없음 → 휴대폰(밤 테마) 홈 「답하러 가기」 → 작업 카드에서 「1 · 이번 작업」 → 확인 → 노트북에 12월판이 업로드됨.
- 구현 설명: https://youtu.be/FUMG53FmAIM (3:00, 일부 공개). 원인 · 판단 순서 · 첫 녹화에서 발견한 결함(작업 카드에 취소가 없던 것)과 수정한 부분을 보여 주는 그림(`diagrams/browser-current-output-picker-ko-4-inline.html`), 변경 부분 구성도, 새로 정한 사항을 정리한 표, 실제 화면, 시험 · 남은 사항.
- 원본 폴더: `pgpt-pro/demo/product/browser-current-output-picker-demo-ko/` · `pgpt-pro/demo/explain/` (slug `browser-current-output-picker-ko`)
- 스펙 증거: `e2e/rework-1223/real-stack/*.webp`(PC 1280 작업 카드 · 크게 보기 · 취소 후 · 업로드 후, 휴대폰 390 밤 테마 홈 · 작업 카드 · 선택 후 · 업로드 후, 높이가 낮은 450×420), `e2e/rework-1223/inline-ui/*.webp`
- 데모 판(rec/run.json): 포트 BFF 19620 · 화면 19632 · 대역 모델 19606 · 대역 deepagents 19607 · 시험용 노트북 사이트 19608 · 1부 후보 「1 · 이번 작업」 「2 · 이 방에서 AI 가 만든 파일」 → 취소(dismissed · cancelled, 업로드 0) · 2부 휴대폰 작업 카드에 취소 있음 · 높이가 낮은 화면에서 확인 · 취소 보임 · 업로드 1건 첫 줄 「가나정밀 시장 조사 (12월판)」 · 페이지 오류 0 · 삭제 후 남은 행 0
- 녹화 중 찾은 결함: 휴대폰 홈에서 「답하러 가기」를 눌러도 홈에 머무름 → `NotificationCard.vue` 에서 수정(위 재작업 절).
- 제작 파일 삭제 · 2026-12-23 10:53 · 8곳 · 138MB

## 영상 요청

- 영상 요청 · 2026-12-23 09:15 · PO · (글 없음)
- 영상 · 2026-12-23 09:16 · 만드는 중 · 에이전트가 녹화
- 영상 · 2026-12-23 09:40 · 못 만듦 · 실제 Lite 화면에서 파일 선택 취소에 닿지 못함 — 작업 카드가 파일 고르기를 그 자리에서 답하게 하면서(TaskCard.vue 인라인 답, 옵션 + 확인만) 고친 ChoiceCard(취소 · 목록 스크롤)는 대기 중 채팅에서 빠짐. 이번 작업 보고서 후보 · 동명 구분 · 선택 업로드는 실제 화면에서 동작 확인(e2e/real-app-check)
- 영상 · 2026-12-23 10:05 · 만드는 중 · 수정 뒤 에이전트가 녹화

## 피드백

- 2026-12-23T10:04:25+09:00 — 그럼 수정해서 영상찍어야지
- 검증 · 2026-12-25 09:44 · 단계 A+B · 고칠 것 5 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:12 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:16 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:19 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:22 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-25 10:24 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-25 10:40
