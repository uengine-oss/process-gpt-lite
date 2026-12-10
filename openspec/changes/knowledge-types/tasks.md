# 작업 — knowledge-types

스펙 델타와 design.md 초안을 먼저 쓰고, 독립 검증(spec-check)을 거친 뒤 구현한다(`~/.claude/tools/change/verify-brief.md`). 이 change는 채팅으로 받은 요청이다. 이번에는 설계 초안 작성과 검증까지만 진행하고, 구현은 folders-to-knowledge · skill-size-no-limit가 main에 들어간 뒤에 한다(design 「열린 change와의 겹침」).

## 0. 구현 전 조건

- [ ] 0.1 skill-size-no-limit와 folders-to-knowledge가 main에 병합 · 아카이브되었는지 확인하고, 이 가지를 그 main 위로 옮긴다.
- [ ] 0.2 MODIFIED 원문(`folder-skills` 요구 셋 · `template-folders` 요구 다섯 · `chat-to-project` 요구 하나)을 그 시점의 main 스펙에서 다시 옮긴다. 이때 두 가지를 맞춘다. 첫째, 「지식」 낱말. 둘째, skill-size-no-limit의 「폴더 탭에서도 「＋ 스킬 추가」」 요구 — 「지식」 · 「스킬」 탭에 두고 「업무 키트」 탭에는 두지 않는다. 그다음 spec-check를 다시 돌린다.
- [ ] 0.3 design 「확인할 것」 1~3의 답을 design · 스펙에 반영한다.

## 1. 지금 상태 확인

- [x] 1.1 기존 구현을 조사했다 — 폴더 올리기 · 미리 보기, 스킬을 알아보고 묻기, 스킬 목록, 템플릿 폴더, 챔피언 폴더 · 에이전트 자산, 목록 탭, 파일이 나중에 오는 등록(design Context).
- [x] 1.2 열린 change(folders-to-knowledge · skill-size-no-limit)와 겹치는 곳과 구현 순서를 정리했다(design).
- [ ] 1.3 수정 전 코드로 F-KT-00(대역 GitHub의 스킬 저장소 → 폴더가 되고 띠가 묻는다)을 찍는다 — 요구 「파일이 나중에 들어오는 등록은…」

## 2. 판정 규칙(스펙 `knowledge-types` 「새 지식을 등록하면 파일 구조로 유형을…」)

- [ ] 2.1 서버의 새 데이터 파일 `knowledge-types.json`(키트 신호 · 맨 위 스킬 · 차례)을 두고(`kit-places.json`과 데스크톱 사본은 그대로 — CH-U-08 통과 확인), 서버 판정 함수와 `GET /folders/upload-rules`의 `types`를 만든다 — KT-U-01
- [ ] 2.2 화면 판정 함수를 만들고, 같은 구조 표로 화면과 서버가 같은 결과를 내는지 시험한다 — KT-U-02

## 3. 서버

- [ ] 3.1 만들기 요청의 `type`을 처리한다. `kit`은 만들 때 지정 기록(만든 사람)을 남기고, `auto` · `skill`은 `type_auto`(pending)를 둔다 — F-KT-01 · KT-I-01
- [ ] 3.2 GitHub 가져오기 · 채팅의 GitHub 만들기 · 채팅의 폴더 제안 「올리기」에 `type`을 전달한다 — KT-I-01 · KT-I-05
- [ ] 3.3 색인 과정에서 등록할지 묻기 전에 첫 내용을 판정하고 적용한다. 순서: 행 잠금 확보 → 판정 → 키트 지정, 또는 맨 위를 `quiet`로 둔 뒤 내 스킬로 등록하고 원천으로 표시 → `done`. 실패하면 사유를 기록한다. 10분 넘게 멈춘 처리는 이어받는다 — KT-I-01 · KT-I-02 · KT-I-03
- [ ] 3.4 업무 키트 · 원천에서는 묻지 않는다. 지식을 키트로 바꾸면 묻던 질문을 닫고, 카드에 「업무 키트로 바뀜」을 표시한다 — KT-I-06 · KT-I-09 · KT-I-10
- [ ] 3.5 원천을 지식 목록 · 찾기 · 고르기에서 뺀다(그 스킬이 존재할 때만). 스킬 화면에 원천 정보를 싣는다 — KT-I-04
- [ ] 3.6 `PATCH`의 `typeKept` · `sourceListed`를 처리한다(소유자가 아니면 403). `template` 바꾸기 권한은 지금 그대로다 — KT-I-04 · KT-I-07
- [ ] 3.7 목록 응답에 `suggest`를 싣는다(색인된 위치로만 · 소유자에게만 · 제외 조건) — KT-I-08 · F-KT-07

## 4. 화면

- [ ] 4.1 지식 목록: 탭 「지식 · 스킬 · 업무 키트 · 휴지통」, `?tab=kits`, 「업무 키트」 표시 · 구성 줄, 빈 상태, 세 탭에서 놓기 — F-KT-06
- [ ] 4.2 미리 보기: 유형 근거 줄 · 유형 고르기(스킬은 맨 위 `SKILL.md`가 있을 때만) · 「키트 안의 스킬」 — F-KT-01 · F-KT-02 · F-KT-03 · F-KT-08
- [ ] 4.3 「새 지식」 창의 GitHub 유형 고르기. 가져오기가 끝나 스킬이 되면 스킬 화면으로 이동하고 안내를 보여 준다 — F-KT-04
- [ ] 4.4 내 PC 폴더 미리 보기 · 채팅 카드에 예상 유형 · 고르기 · 완료 문구를 넣는다 — KT-I-05
- [ ] 4.5 지식 화면: 업무 키트 띠(구성 · 「이 키트로 일 시작」), ⋯ 유형 메뉴, 원천 띠, 「스킬로 바로 등록하지 못했어요」 띠. 스킬 화면: 「원천」 줄 — F-KT-05 · KT-I-02 · KT-I-04
- [ ] 4.6 낱말: 「템플릿」 표시 · 지정 · 시작 단추 · 새 프로젝트 칩 · 작업 공간 막대 첫 낱말 · 레인 템플릿 띠 안내를 바꾼다 — `template-folders` MODIFIED(F-TF-01 · 02 · 05 · F-CP-02 · F-TM-01~03 · TM-I-01 · 02) · `chat-to-project` MODIFIED(F-CP-02)
- [ ] 4.7 기존 지식에 대한 제안: 「지식」 탭 위 한 줄과 「살펴보기」 시트 — F-KT-07
- [ ] 4.8 영어 사전에 새 문구를 넣는다(Knowledge · Skills · Work Kits · Trash 등)

## 5. 시험(사진 필수)

- [ ] 5.1 단위: KT-U-01 · KT-U-02
- [ ] 5.2 통합(대역 GitHub · 대역 PC): KT-I-01 ~ KT-I-11(KT-I-11: 받기 자리 · 사람별 「올리는 중」 자리가 찼을 때 미뤘다가 정하기)
- [ ] 5.3 Playwright: F-KT-00 ~ F-KT-08 — PC 1280 · 휴대폰 390 · 밤 화면 · 영어
- [ ] 5.4 회귀: folder-skill(F-FSK) · folder-drop · folder-from-github · folder-github-sync · champion-folders · template-folders(F-TF · F-TM) · pc-proposals · chat-to-project · folder-trash, `vite build`. 기존에 발생하던 실패는 따로 기록한다

## 6. 문서 · 기록

- [ ] 6.1 스펙 델타 · design.md를 실제 구현에 맞추고 spec-check를 다시 돌린다
- [ ] 6.2 record.md · CHANGELOG 한 줄 · e2e/README 절
- [ ] 6.3 튜토리얼(공유 폴더 장 · 템플릿 장 → 업무 키트)과 제품 소개 문구
- [ ] 6.4 영상: 데모(1분 안팎) · 설명(1분 30초 안팎), 일부 공개
- [ ] 6.5 초안 PR → 영상 · 기록까지 push → `gh pr ready` → `review-request.sh`
