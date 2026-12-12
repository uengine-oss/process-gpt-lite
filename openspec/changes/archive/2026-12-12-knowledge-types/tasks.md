# 작업 — knowledge-types

스펙 델타와 design.md 초안을 먼저 쓰고, 독립 검증(spec-check)을 거친 뒤 구현한다(`~/.claude/tools/change/verify-brief.md`). 이 change는 채팅으로 받은 요청이다. 1판 초안에서 확인할 사항 셋은 사용자 답(12-10)으로 확정되어 2판에 반영됐다. 이번에도 설계 초안 작성과 검증까지만 진행하고, 구현은 skill-size-no-limit(#260)와 folders-to-knowledge가 main에 들어간 뒤에 한다(design 「열린 change와의 겹침」).

## 0. 구현 전 조건

- [x] 0.1 skill-size-no-limit(#260, 2a86e31)와 folders-to-knowledge(#264, 7e4680b)가 main에 병합 · 아카이브된 것을 확인하고, origin/main(ea211135 — #262 · #263 · #266 · #268 포함)을 이 가지에 merge했다(rebase · force-push 없음, 충돌 없음).
- [x] 0.2 MODIFIED 원문(스펙 열다섯 곳 — `folder-skills` 5 · `folder-github-sync` 1 · `skill-lifecycle` 2 · `knowledge-naming` 1 · `template-folders` 10 · `chat-to-project` 5 · `process-map-formal` 8 · `local-agents` 5 · `project-room` 4 · `thread-to-project` 3 · `variation-seats` 2 · `chat-artifacts` 1 · `folder-trash` 1 · `mail-card-actions` 1 · `project-drive-sync` 1)을 병합 뒤 main에서 다시 옮겼다. 낱말 바꾸기는 같은 대응표로 다시 돌렸다. `folder-skills`의 첫 요구는 제목이 「지식에 그냥 올려도…」로 바뀌어 그 원문으로 옮겼다. `knowledge-naming`의 「이번에 그대로 두는 이름」을 정리하는 MODIFIED와 KT-U-03(남은 「템플릿」 고정 목록)을 더했다.

## 1. 지금 상태 확인

- [x] 1.1 기존 구현을 조사했다 — 항목(폴더) · 스킬 항목의 저장(`kind` · 공개 범위 표) · 스킬이라서 막는 경로 · 「내 fork」 · 지식 안의 스킬(사본 등록 · 개선 후보) · 미리 보기 · 템플릿 · 에이전트 자산 · GitHub · 내 PC(design Context).
- [x] 1.2 열린 change와 겹치는 곳, folder-as-skill · skill-fork-lifecycle과 맞물리는 곳을 정리했다(design 「열린 change와의 겹침」 · 결정 8).
- [x] 1.3 수정 전 코드로 F-KT-00(대역 GitHub의 스킬 저장소 → 폴더가 되고 띠가 묻는다)을 찍는다 — 요구 「파일이 나중에 들어오는 등록은…」 — 12-12 origin/main 작업 트리에서 KT_BEFORE=1 1/1, 사진 `f-kt-00-before-*`

## 2. 판정 규칙(요구 「새 지식을 등록하면 파일 구조로 유형을 정한다」)

- [x] 2.1 서버의 새 데이터 파일 `knowledge-types.json`(키트 신호 · 맨 위 스킬 · 순서)을 두고, 서버 판정 함수와 `GET /folders/upload-rules`의 `types`를 만든다(`kit-places.json`과 데스크톱 사본은 그대로 — CH-U-08 통과 확인) — KT-U-01
- [x] 2.2 화면 판정 함수를 만들고(먼저 `globRe` 재사용 검토), 같은 구조 표로 화면과 서버가 같은 결과를 내는지 시험한다 — KT-U-02

## 3. 서버 — 유형 바꾸기(요구 「지식 · 스킬 · 업무 키트는 한 항목의 유형이다」 · 「등록한 뒤에도…」)

- [x] 3.1 `POST /folders/:slug/type`: 지식 → 스킬(행 잠금 거래 · 조건 · 공개 범위 한 줄 · `kind` · 질문 닫기 → 비공개 사본), 스킬 → 지식(조건 · 공개 범위 삭제 · `type_kept` · 사본 지우기), 지식 ↔ 키트(지금 `template`) — KT-I-12 · KT-I-13 · KT-I-14 · KT-I-07
- [x] 3.2 열린 작업본 확인: 어느 변형이든 작업본 자리(작업실 · PC)가 열려 있으면 409 `open_seats`와 변형 목록 — KT-I-13 (아)
- [x] 3.2c 붙은 곳 확인: 대화 · 프로젝트에 붙은 지식(`pro_thread_folders` 등)과 회의 자료면 409 `attached`와 목록 — KT-I-13 (자)
- [x] 3.2b 참조 확인: 다른 지식의 참조 자리와 프로세스 레인의 업무 키트가 이 항목을 가리키면 409 `referenced`와 자리 목록 — KT-I-13
- [x] 3.3 공개 범위 「구성원」: 바꾼 스킬에 `skill_audience = 'members'`, 작성자의 「비공개」 ↔ 「구성원」(`PATCH {skillAudience}`, 403), 스킬 목록에 내가 구성원인 스킬 항목을 더한다 — KT-I-12 · KT-I-17
- [x] 3.3b 구성원의 실행: 실행 안내에 쓸 수 있는 「구성원」 스킬 목록(이름 · 설명 · 사본 경로, 20개까지, `/이름`이면 먼저)을 넣는다(낱말 읽기 없음). 실행마다 구성원 · 역할 · 공개 범위로 권한을 확인하고, 그 사람의 실행용 사본을 쓸 때 만들고 main 이동 때 맞추며, 구성원에서 빠지거나 · 보기로 내려가거나 · 「비공개」 · 회사 공유 · 되돌리기 때 지운다(놓친 것은 10분 정리 틀). 반영 권한이 없는 구성원의 실행에서는 실행 설정을 끄고 한 번 알린다 — KT-I-16 · KT-I-17
- [x] 3.3c fork: 「그 스킬을 실행에서 쓸 수 있는 사람」만 fork를 만들고 읽게 확인을 고친다(`skill-lifecycle` MODIFIED — 「비공개」 항목의 구성원은 역할이 있어도 막는다) — KT-I-16 · KT-I-17
- [x] 3.4 하위 폴더 사본에 대한 개선 후보는 원래 항목이 스킬이 되어도 계속 생성되게 한다(`noticeChanged` 조건) — 스펙 `folder-skills` 「등록한 뒤 원래 폴더가 바뀌면…」

## 4. 서버 — 등록 경로와 첫 내용

- [x] 4.1 만들기 요청의 `type`: `kit`은 만들 때 지정 기록, `auto` · `skill`은 `type_auto`(pending) — F-KT-01 · KT-I-01
- [x] 4.2 GitHub 가져오기 · 채팅의 GitHub 만들기 · 채팅의 폴더 제안 「올리기」에 `type`을 전달한다 — KT-I-01 · KT-I-05
- [x] 4.3 색인 과정에서 묻기 전에 첫 내용을 판정하고 적용한다: 행 잠금 확보 → 판정 → 키트 지정, 또는 3.1의 「유형을 스킬로 바꾸기」 → `done`. 실패하면 사유를 기록한다. GitHub는 받기 자리 안에서 끝내고, 내 PC · 채팅은 「올리는 중」 자리를 쓴다. 10분 넘게 멈춘 처리는 정리 틀과 단건 읽기에서 이어받는다 — KT-I-01 · KT-I-02 · KT-I-03 · KT-I-11
- [x] 4.4 묻기: 하위 폴더만 묻고, 업무 키트 · 스킬에서는 묻지 않는다. 맨 위 `SKILL.md`는 소유자에게 유형 변경 제안으로 보여 준다. 유형이 바뀌면 카드를 닫는다 — KT-I-06 · KT-I-09 · KT-I-10
- [x] 4.5 스킬 항목의 main이 반영 밖에서 바뀔 때: main에 바로 쓰는 경로(GitHub 받기 · 내 PC main 밀어 넣기 · 파일 하나 올리기 · 편집기 저장 · 대화에서 넣기)를 찾아 한 곳의 `canMerge` 확인으로 좁히고, 내 PC 동기화의 두 권한 확인(서버 출처 확인 · 데스크톱 git 토큰 확인)을 「관리형 또는 스킬」로 넓혀 스킬이 되어도 동기화가 끊기지 않게 하며, 색인이 main 이동을 보면 `materialize`와 fork 합치기 — KT-I-04
- [x] 4.6 목록 응답에 `suggest`를 싣는다(색인된 위치 · 파일 목록으로만, 소유자에게만, 제외 조건, `typeKept`) — KT-I-08 · F-KT-07

## 5. 화면

- [x] 5.1 지식 목록: 탭 「지식 · 스킬 · 업무 키트 · 휴지통」, `?tab=kits`, 「업무 키트」 · 「레인 키트」 표시 · 구성 줄, 빈 상태, 세 탭에서 놓기, 스킬 탭의 「구성원 · 비공개」 — F-KT-06
- [x] 5.2 미리 보기: 유형 근거 줄 · 유형 고르기(스킬은 맨 위 `SKILL.md`가 있을 때만) · 「키트 안의 스킬」 — F-KT-01 · F-KT-02 · F-KT-03 · F-KT-08
- [x] 5.3 「새 지식」 창의 GitHub 유형 고르기. 가져오기가 끝나 스킬이 되면 같은 화면이 스킬 화면으로 바뀌고 안내를 보인다 — F-KT-04
- [x] 5.4 내 PC 폴더 미리 보기 · 채팅 카드에 예상 유형 · 고르기 · 완료 문구를 넣는다 — KT-I-05
- [x] 5.5 항목 화면: 업무 키트 띠(구성 · 「이 키트로 일 시작」), ⋯ 「유형」 메뉴와 확인 창(스킬이 되면 달라지는 것), 「유형을 스킬로 바꾸지 못했어요」 띠, 맨 위 `SKILL.md` 제안 띠 — F-KT-05 · KT-I-02 · KT-I-12 · KT-I-13 · KT-I-14
- [x] 5.6 기존 항목에 대한 제안: 「지식」 탭 위 한 줄과 「살펴보기」 시트 — F-KT-07

## 6. 「템플릿」 → 「업무 키트」(요구 「「템플릿」이라고 부르던 것은 모두…」)

- [x] 6.1 화면 문구: 지식 목록 · 지식 화면 · 작업 공간 막대와 화면 · 반영 요청 시트 · 새 프로젝트 칩 · 채팅 · 메일 · 대화 옮기기의 추천 카드 · 프로젝트 방 · 프로세스 지도의 레인 시트 · 시뮬레이션 · 단계 패널 — 각 스펙의 MODIFIED 시나리오
- [x] 6.2 서버 문구: 반영 요청의 409 · 400 · 알림, 채팅 추천, 에이전트 · 내 PC CLI 안내, 경고 묶음 이름(구현 커밋 f72cd688)
- [ ] 6.2b (아카이브 때) 각 스펙의 Purpose 문단과 Requirements 밖의 절도 같은 대응표로 손으로 고치고, `skill-lifecycle` 「메인이 바뀌면 fork 에 메인을 합치고…」에 계기(반영 밖의 main 이동) 한 구절을 옮긴다
- [x] 6.3 영어 사전(Work kit · Start work with this kit · Lane kit 등)과 튜토리얼(공유 폴더 장 · 템플릿 장 → 업무 키트) · 제품 소개 문구 — 홈페이지 가지 `publish/knowledge-types` 80206f5d(한 4장 · 영 1장 · 제품 소개 한 · 영, `deploy.json` homepage)
- [x] 6.4 바꾸지 않는 것을 확인한다: 사람이 지은 이름, 데스크톱 「템플릿 이미지」, 안쪽 이름(`TEMPLATE.md` · `template` · `var/t/…` · `템플릿/<이름>` 경로) — F-KT-09

## 7. 시험(사진 필수)

- [x] 7.1 단위: KT-U-01 · KT-U-02
- [x] 7.2 통합(대역 GitHub · 대역 PC): KT-I-01 ~ KT-I-17(KT-I-11: 받기 자리 · 사람별 「올리는 중」 자리가 찼을 때 미뤘다가 정하기). 대역 PC로 스킬이 된 항목에서 작성자의 「지금 올리기」는 이어지고(사본도 맞춰짐), 편집자의 「지금 올리기」는 403과 앱의 안내 문구가 나오는지 확인한다
- [x] 7.3 Playwright: F-KT-01 ~ F-KT-09 — PC 1280 · 휴대폰 390 · 밤 화면 · 영어(12-12 9/9). 시험이 찾은 결함 — 놓아 올린 항목 화면이 색인 뒤 다시 읽지 않아 띠가 새로 고침 뒤에만 보임 — 을 고침(색인의 `index_state.head` · 화면 `indexBehind`)
- [x] 7.4 회귀: folder-skill(F-FSK) · skill-lifecycle(fork — 회사 공유 · 비공개 스킬의 fork 조건이 그대로인지) · folder-drop · folder-from-github · folder-github-sync · champion-folders · template-folders(F-TF · F-TM) · chat-to-project · process-map-formal(레인 · 시뮬레이션) · project-room · pc-proposals · folder-trash, `vite build`. 기존에 발생하던 실패는 따로 기록한다 — 12-12 결과는 record.md 「구현」 · e2e/README 182절. 기존 실패(F-PO-32 · F-PCP-01 · F-PFH-50 · ontology-evidence · 모듈 모의 플래그 없는 시험)는 origin/main 코드에서도 같음

- [x] 7.5 (12-12 사용자 답 「영향이 없어야 한다」) 유형 바꾸기가 쓰는 곳(대화 · 프로젝트 · 회의 자료 · 참조 자리 · 레인 · 작업본)에 막히지 않고, 쓰던 것은 그대로 동작한다 — 409 `attached` · `referenced` · `open_seats` 없앰, 관리형만 보던 확인을 스킬 유형까지, KT-I-18 · F-KT-10
- [x] 7.6 (12-12 사용자 답 (나)) 지식에서 온 스킬(`settings.from_knowledge`)은 편집자 이상이 지식일 때처럼 main에 쓰고 반영한다 — `canMerge` · `writesAsKnowledge` · 화면 `writesMain`, KT-I-04 · 12 · 16 · SA-I-02 · F-KT-10. CI: `desktop/src/policy.js APP_SCREENS`에 `s`
## 8. 문서 · 기록

- [x] 8.1 스펙 델타 · design.md를 실제 구현에 맞추고 spec-check를 다시 돌린다 — spec-check 18:07 고칠 것 0 · 물을 것 1(record.md 「물을 것」)
- [x] 8.2 record.md · CHANGELOG 한 줄 · e2e/README 절 — 182절
- [x] 8.3 영상: 데모(1분 안팎) · 설명(1분 30초 안팎), 일부 공개 — 데모 QfddtUayoRA(1:35) · 설명 ueUYlD5Fi60(3:20), 제작 파일 지움
- [x] 8.4 후속 change 후보를 작업 보드에 남긴다: 「skill-upload-company-cap」(회사별 상한 · 「올리는 중」 자리의 Redis 임대), 「지식 + 사본 스킬」 쌍 하나로 합치기, 회사 공유 스킬 거두기 — record.md 「후속 후보」(보드 등록은 오케스트레이터)
- [ ] 8.5 초안 PR → 영상 · 기록까지 push → `gh pr ready` → `review-request.sh`
