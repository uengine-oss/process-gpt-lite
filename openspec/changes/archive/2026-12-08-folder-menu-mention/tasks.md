# 작업 — folder-menu-mention

바로 구현하는 change다(계획 검토 단계가 아님). 스펙 델타와 design.md는 구현한 내용에 맞춰 썼다. 끝낸 항목은 체크한다.

## 1. 확인

- [x] 1.1 사람 메뉴의 「언급하기」 처리 흐름 확인 — `PersonMenu.vue` → `ProjectMembers.vue` → 상자 닫기 → `app.mentionPerson` → `Composer.vue` 감시자(터치 화면이 아닐 때만 초점)
- [x] 1.2 폴더 칩의 규칙 확인 — `addFolderRef`는 원래 칩 하나(같은 폴더도 새 키로 다시 그림), 다른 방이면 놓기 처리기가 알림
- [x] 1.3 폴더 보기를 쓰는 곳 확인 — 묶음 상자(`ArtifactStack.vue`)와 오른쪽 목록(`ArtifactList.vue`) 두 곳이 같은 `FolderView.vue` · `FolderMenu.vue`를 씀
- [x] 1.4 사진의 메뉴에 「이 폴더 맡기기」가 없던 까닭 — 맡길 수 없는 사람(`canHand` 거짓)
- [x] 1.5 고치기 전 코드(origin/main 86563107)에서 F-FMM-01 실패 기록 — `folder-menu-mention-before.txt`
- [x] 1.6 (위임 판단) 다른 방의 폴더 — 메뉴에서는 생기지 않음, 메뉴가 열린 동안 방이 바뀔 때만 → 알림(design 결정 4)

## 2. 폴더 메뉴

- [x] 2.1 `FolderMenu.vue` — 「열기」 바로 아래 「언급하기」(@ 아이콘, 보조 글은 `canHand`에 따라 둘), `mention` 내보내기
- [x] 2.2 `FolderView.vue` — 메뉴를 연 방(`menu.thread`) 기억, `mention(f)`: 메뉴 닫기 · `mention` 올리기 · `app.mentionFolder`
- [x] 2.3 `ArtifactStack.vue` — 폴더 보기의 `mention`에 상자 닫기
- [x] 2.4 `Composer.vue` — `app.mentionFolder` 감시자(`folderMention` → 칩 또는 알림, 터치 화면이 아니면 초점)
- [x] 2.5 `src/folderView.js` `withFolderRef` · `folderMention`, `stores/app.js` `addFolderRef`가 `withFolderRef` 사용

## 3. 파일 메뉴(사용자 결정 12-08 「파일에도 있어야」)

- [x] 3.1 `FileCardMenu.vue` — 「열기」 바로 아래 「언급하기」, 입력창이 있을 때만(`app.composers`), `app.mentionFile`
- [x] 3.2 `FileItemMenu.vue` — `mention` 넘기기, `ArtifactStack.vue`가 상자 닫기
- [x] 3.3 `src/fileDrag.js` `mentionItem`(드롭과 같은 항목) · `freshItems`(같은 파일은 `same()`으로 하나, 10개까지)
- [x] 3.4 `Composer.vue` — `app.mentionFile` 감시자(`app.addFileRefs`, 터치 화면이 아니면 초점) · 입력창 수 세기
- [x] 3.5 (위임 판단) 입력창이 없는 화면에서는 항목 숨기기(design 결정 7)
- [x] 3.6 proposal 고치기 — 파일 메뉴를 「What Changes」로, 「사용자 결정: 파일에도 넣는다(12-08)」

## 4. 시험 · 스펙 · 기록

- [x] 4.1 단위 F-FMM-50~53(`server/test/folderView.test.js`, 12/12)
- [x] 4.2 Playwright F-FMM-01~08(`e2e/tests/feature/folder-menu-mention.spec.js`, 8/8) — 태블릿 1000 · 휴대폰 390 · PC 1280(밤) · 1680, 사진 15장
- [x] 4.3 이웃 묶음 회귀 — F-PFH-E01~E12 13/13(E07 메뉴 목록에 「언급하기」), F-CM-01~04 6/6, F-SPL-01~03 · 05~07 통과(F-SPL-04 · 08은 이 변경 전부터 실패 — 더미 aria-label의 「 · 사람」)
- [x] 4.4 `npx vite build` 통과, 영문 사전 새 글귀 5개, `i18n-dictionary` · `fileMention` · `chatArtifacts` 단위 24/24
- [x] 4.5 스펙 델타 `chat-artifacts`(추가 2 · 수정 5) · `messenger-drop-folder`(수정 1), `openspec validate --strict` 통과
- [x] 4.6 design.md(구조 · 흐름 그림 셋, `check_mermaid` 3/3), CHANGELOG, e2e/README §146, `openspec/specs/chat-artifacts/e2e/README.md`
- [x] 4.7 데모 영상 https://youtu.be/ITWPbPZYS1s (1:17) · 설명 영상 https://youtu.be/276EpLqZ3mY (2:27), 일부 공개 → record.md 「## 영상」
