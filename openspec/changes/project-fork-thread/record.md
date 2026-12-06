## 승인

- 2026-12-06T20:53:59+09:00 · proposal · PO · jyjang
- 2026-12-06T20:56:53+09:00 · spec · 비즈니스 · jyjang
- 2026-12-06T20:56:56+09:00 · design · 아키텍트 · jyjang

## 결정 · 번호

- 결정 기록: D-1206-01 — 설계의 Q1~Q9 기본안 채택(상한은 `PRO_FORKS_PER_PERSON` · `PRO_FORKS_PER_PROJECT`). process-gpt `docs/decisions/2026-12.md`, PR uengine-oss/process-gpt#40
- SQL 번호: 078(main 의 마지막 077, 다른 작업 트리 project-milestones 는 078 을 쓰지 않음 — 12-06 확인). 파일 `server/sql/078_project_forks.sql`

## 한 일

- **P0 — 프로젝트마다 프로젝트 폴더.** 폴더를 고르지 않은 새 프로젝트에도 전용 폴더가 생긴다. 이 폴더는 폴더 메뉴에 보이지 않고, 프로젝트에 참여한 사람만 열 수 있다. 본 방의 턴이 끝나면 결과가 그 폴더의 main에 바로 들어간다. 같은 파일이 이미 바뀌었으면 변경 내용을 남기고 「충돌 풀기」로 안내한다. 파일 카드는 폴더 경로를 가리킨다. 폴더가 없던 예전 프로젝트는 다시 쓸 때 전용 폴더를 하나 만들고, 예전 산출물의 최신본을 한 번 가져온다. 휴지통으로 옮기거나 되돌리거나 영구 삭제할 때는 전용 폴더도 함께 옮긴다.
- **P1 — 포크하기 · 하위 방.** 답의 메뉴 「여기서 포크하기」나 방 막대 「포크하기」를 누르면 작업본(변형 `var/f/<방8>/<포크8>`), 하위 방(`/projects/:id/t/<conv>`), 포크 기록(`pro_project_forks`)이 함께 생긴다. 하위 방의 첫 턴에는 포크한 지점까지의 프로젝트 대화를 자료로 준다. 하위 방의 턴은 본 방을 기다리지 않는다(턴 줄 `fork:<conv>`). 작업본을 만든 사람만 AI에게 일을 맡길 수 있다. 상한은 사람당 3 · 프로젝트당 20이다(`PRO_FORKS_PER_PERSON` · `PRO_FORKS_PER_PROJECT`).
- **P2 — 병합 요청 · 검토 · 병합 · 충돌.** 「병합 요청」을 보내면 본 방 카드 · 홈 알림 · 휴대폰 알림이 간다. 주인은 「검토」에서 바뀐 파일과 양쪽 내용을 보고 「병합」하거나 「돌려보내기」한다. 줄이 겹치면 파일마다 「프로젝트 것 / 작업본 것」을 고른다. 또는 「AI에게 맡기기」나 「그만두기」를 고른다. 이 밖에 「요청 거두기」 · 「최신 내용 받기」 · 「버리기」가 있고, 나간 사람의 작업본도 다룬다. 요청한 뒤 작업본이 바뀌면 병합을 거절한다.
- **P3 — 하지 않음.** 고른 공유 폴더에서 일하는 프로젝트의 포크는 「남은 것」에 둔다.
- **전체 회귀에서 찾아 고친 것.** 모든 프로젝트에 폴더가 생겼다. 이에 따라 프로젝트의 턴이 끝날 때는 에이전트가 방 파일을 저장소에 올릴 때까지 기다리게 됐다. 그래서 답만 하는 턴도 느려졌다. 도구를 쓰지 않은 턴은 저장소를 읽지 않고 바로 끝내도록 고쳤다(F-PF-39). 흉내 낸 에이전트를 쓰는 기존 시험 파일 하나(`agentTurn.integration`)도 실제처럼 턴이 끝난 뒤 방을 올리도록 바꿨다.

## 커밋

- `d276b4d2` 계획(스펙 · 설계 · 작업 목록)
- `801ca41e` P0 프로젝트 전용 폴더 · 산출물을 폴더에
- `2108a300` · `fff1b588` P0 독립 검토 반영
- `6249bc18` P1 작업본 · 하위 방, P2 병합 요청 · 검토 · 병합 · 충돌
- `2507856a` · `b82fa206` P1 · P2 독립 검토 반영, 화면 시험 F-PF-E01~E05
- `6e078e46` 자리 시험 F-PF-37 · 38
- `8a8264c7` 도구를 쓰지 않은 턴은 방 저장소를 기다리지 않음(F-PF-39)
- `dc9040d8` BQ-R-11i 가 재는 시간의 범위
- `01bbd988` 전체 회귀에서 나온 시험 두 곳(AS-U-01 · F-PF-07)
- 이 기록 · 결과 문서 · CHANGELOG 커밋

## 시험

- 단위 13/13(`projectForks` · `projectForksView` · `projectFolder`), 통합 16/16(`projectForks.integration`, 개발 DB · 가짜 에이전트), Playwright F-PF-E01~E05 5/5(PC 1280 · 휴대폰 390, 낮 · 밤).
- 서버 전체 회귀(339개 파일): 3,136 통과 · 새 실패 0. 기존 실패 8개는 main(165f2b2e)에서도 동일하게 실패한다. 환경 문제이거나 기존 문제다(`legacyOffice` · FFO-L3 · `review` · `scheduleTenant.integration` · PM-I-23 · 메일 첨부 「정리된 메일」 · 온톨로지 「근거」 · 「에이전트 연결」).
- 회귀에서 발견해 수정한 이번 변경의 문제: 답만 하는 턴이 방 저장소를 기다리는 문제(F-PF-39), 산출물 캡션의 범위(AS-U-01), F-PF-07이 확인한 메시지의 범위, BQ-R-11i가 측정하는 시간의 범위.
- `openspec validate project-fork-thread --strict` 통과, Mermaid 그림 3/3.

## 영상

- 데모(대역 — 흉내 낸 모델과 deepagents, 화면 · 서버 · 개발 DB · git은 실제): https://youtu.be/-tkxgbeZFAI (2:45, 일부 공개)
- 구현 설명: https://youtu.be/SHPpidR2NrM (3:30, 일부 공개)
- 원본 폴더: `pgpt-pro/demo/product/project-fork-demo-ko/` · `pgpt-pro/demo/explain/` (slug `project-fork-ko`) · `pgpt-pro/demo/product/project-fork-explain-ko/`
- 스펙 증거: `openspec/specs/project-room/e2e/results/project-fork-demo-ko-frame-01~06.webp`, 화면 시험 사진 `f-pf-e0*.png`

## 튜토리얼 · 제품 페이지

- 홈페이지 작업 트리 `/Users/uengine/worktrees/site-project-fork`(가지 `feat/project-fork-thread`, 커밋 a22b5e1, push하지 않음)
  - 튜토리얼 13장 「따라 하기 6 — 프로젝트 방에서 포크하기」(사진 8장, 데모 영상), 1장 설치 `.env` 표에 `FORKS_PER_PERSON` · `FORKS_PER_PROJECT`
  - 제품 소개 페이지: 팀 협업 기능 카드 · 주제 목록 · 영상 링크 · 갤러리 카드
- 영문판(튜토리얼 · 제품 페이지)은 만들지 않았다.

## 운영 SQL

- `server/sql/078_project_forks.sql` — 개발 DB(:54322)에만 적용했다. 운영에는 채팅 승인 뒤에 적용한다. 적용하기 전에는 포크가 보이지 않고 예전처럼 동작한다.
- k8s 값: uengine-oss/process-gpt-k8s#16 (초안, 병합하지 않음)

## 남은 것

- P3: 고른 공유 폴더에서 일하는 프로젝트의 포크. 일괄 반영에서 대상 가지를 받을 수 있도록 기능을 넓혀야 한다.
- 3.11: 작업본을 PC로 옮겼을 때 하위 방 막대의 자리 표시와 「돌려 달라」. 지금은 「작업본이 PC 에 열려 있어요」를 표시하고 요청 · 병합을 거절한다.
- 운영 SQL 078 적용(채팅 승인), k8s PR 병합, 홈페이지 push, 영문판.
- 실제 모델 · 실제 deepagents로 하위 방의 첫 턴 맥락 확인, 두 파드에서 동시에 병합하는 경우 확인.

## 검수 요청

- 검수 요청 · 2026-12-07 01:33
