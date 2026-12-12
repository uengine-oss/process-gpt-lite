# 기록 — multi-select-messages

## 진행

- 2026-12-12 19:27 대시보드(PO) 요청 — 요청자가 PO 라서 proposal 승인 없이 곧바로 구현(갈래 A). 오늘 병합한 `lite/file-multi-select`(#275)의 재작업이다.
- 위임 판단(proposal): 내려받기는 글이 섞이면 파일만 받는다 · 메시지 길게 누르기는 지금의 답 메뉴를 열고 그 메뉴에 「여러 개 고르기」를 더한다. 구현에서 더 정한 것: 사람이 쓴 글에도 메뉴(여러 개 고르기 · 글 선택 · 글 복사), 고른 글은 대화 차례대로 「고른 맥락」 Markdown 문서 하나로(새 프로젝트의 첫 문서 · 원칙에 출처 고정), 팀원 공유는 글 묶음 메시지(「고른 글」) 먼저 → 파일 — 까닭은 design.md 결정 2 · 4.
- 검증 1차(20:30) 고칠 것 1(그림의 다른 길 · 배포 줄)과 주의 다수 → 고침: 글 묶음 공유의 알림 · 메신저 표시를 「고른 글」로, 글만 보낼 때 사본 넣기 자리를 잡지 않음(`busy` 없음), 끝나는 조건 · 사라진 글을 「고른 것」으로(MODIFIED 1 더함), 설정 문서(`PRO_FILE_SEND_MAX_FILES` = 고른 것의 수), 비공개 글만일 때의 400 문구, 칩이 가리키는 곳, 본판 확인, tasks.md.
- 검증 2차(20:41) 고칠 것 0 · 물을 것 1 — 「함께하는 프로젝트에서 남이 쓴 글을 쓴 사람 이름과 함께 밖으로(내 다른 프로젝트 · 다른 팀원) 가져가게 할지」. 2026-12-11 결정(남의 프로젝트 파일은 내려받기와 같은 수준으로 허용)은 파일에 대한 것이었다. 사용자 결정을 기다리는 동안 파일과 같게(허용) 둔다 — (가) 허용 · (나) 남의 글은 빼기 · (다) 허용 + 기록/알림.

- 2026-12-12 20:01 PO 피드백(대시보드, 아래 「피드백」) — 같은 change 안에서 반영: 고른 것으로 만든 프로젝트는 그 방의 첫 말로 이름을 다시 짓고(모델 · 의도가 없는 말은 두고 세 번까지 · 주인이나 카드에서 정한 이름은 덮지 않음), 프로젝트 이름은 주인이 「산출물 · 원칙」 상자와 목록 줄 메뉴(휴대폰 길게 누르기 · PC 오른쪽 단추 · 「…」)에서 고친다. design.md 결정 6, 스펙 `chat-to-project` · `project-room` 추가, `project-thread-delete` 수정.

## 시험 · 결과

2026-12-12, 이 작업 트리, 자체 스택(`e2e/lib/localStack.js` — BFF 는 `NODE_PATH` 로 `word-extractor`), 개발 DB · 로컬 저장소 · 메신저, 모델 · 에이전트 없음(닿지 않는 주소 — 카드 이름은 내 첫 글). 사진은 `openspec/changes/multi-select-messages/e2e/results/`.

- 단위 · 통합 `server/test/pickedWords.test.js` 6/6 — MSM-U-01(사례 JSON `server/test/multi-select-messages-cases.json` 12 꼴 · 4 묶음: 화면 `isWords` 와 서버 `isWordsRow` 가 같은 답, 동작 · 까닭) · MSM-U-02(문서의 차례 — 날이 달라도 시각대로 · 쓴 사람 · 쓴 그대로 · 경로는 이름으로 · 공유 글 12,000자 · 공유 글의 파일 안내 · bundle) · MSM-I-01(내 방 · 참여 방만, 남의 글 · 남의 비공개 글 없음) · MSM-I-02(카드의 글 · `source.words` · 모델이 읽는 글 · 이름 · 같은 묶음 · 비공개 400) · MSM-I-03(문서 → 사본 · 원칙 출처 · 이어받아도 한 번 · `taken` · 지워진 글 `gone`) · MSM-I-04(칩 · 문서 + 사본 · 이미 있어요 · 글만 · 비공개 글)
- 회귀(단위 · 통합): `fileSend.test.js` 8/8 · `answerShareProject.integration.test.js` 24/24 · `i18n-dictionary.test.js` 3/3
- 화면 `e2e/tests/feature/multi-select-messages.spec.js` F-MSM-01~07 7/7 + 회귀 `file-multi-select.spec.js` F-FMS-01~11 10/10 — 한 번에 17/17(2.2분). 회귀 Playwright 가 다시 찍은 `openspec/specs/file-multi-select/e2e/results/` 사진은 되돌렸다. 사진: `f-msm-01-mine-menu-phone-390` · `f-msm-01-answer-menu-phone-390` · `f-msm-01-picking-phone-390` · `f-msm-01-bulk-menu-phone-390`, `f-msm-02-hover-1280` · `f-msm-02-range-1280` · `f-msm-02-mine-menu-1280`, `f-msm-03-card-phone-390-dark` · `f-msm-03-made-phone-390-dark` · `f-msm-03-project-phone-390-dark`, `f-msm-04-confirm-1280` · `f-msm-04-project-1280`, `f-msm-05-bar-words-and-files-phone-360` · `-phone-390-dark` · `-desk-1280` · `f-msm-05-bar-words-only-phone-360`, `f-msm-06-share-1280` · `f-msm-06-received-1280`, `f-msm-07-download-1280`
- 시험이 찾은 것(함께 고침): Shift 범위로 글을 고를 때 브라우저가 사이의 글을 선택해 파랗게 칠함(F-MSM-02 사진) → 고르는 중의 Shift 누르기는 글 선택을 막고 지움. 고른 글의 첫 줄에 Markdown 링크 꼴이 그대로 보임 → 링크는 이름으로.
- `vite build` 통과 · `openspec validate multi-select-messages --strict` 통과
- 시험 환경에서 겪은 것: 공용 개발 DB 가 다른 시험의 부하로 잠깐씩 recovery mode 에 들어가, 앞선 실행의 정리가 끊겨 계정 · 방이 남았다 → 시험은 실행마다 계정을 새로 만들고, 처음에 그 사람의 방을 비우며, 5xx 는 다시 시도한다.
- 시험하지 않은 것: 실제 안드로이드 · iOS 기기의 길게 누르기(Chromium 터치로만), 실제 모델이 쓴 카드 글과 프로젝트 첫 턴에 에이전트가 「고른 맥락」 문서를 실제로 읽는지, 여러 서버에서 동시에 같은 묶음, 아주 긴 답 20개의 문서 크기.
- 검증 · 2026-12-12 20:30 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 20:41 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 피드백

- 2026-12-12T20:01:54+09:00 — 그리고 프로젝트를 시작한 후 생성된 프로젝트의 제목이 엉뚱한데 이유가 전달할때 프로젝트 의도를 준적이 없어서 그런데.. 새로운 프로젝트로 옮겨와서 이어지는 멘트를 기반으로 제목으로 작성. 그리고 프로젝트 제목은 산출물 버튼 누르면 수정할 수 있어야함. 혹은 왼편에 제목 목록에 나올때 길게 누르면 수정 가능하거나 (pc에선??)

## 영상
- 검증 · 2026-12-12 21:44 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 21:48 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
