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
