# 작업 — project-process-preview

바로 구현하는 change다(계획 검토 아님). 스펙 델타와 design.md는 구현 후 실제 내용에 맞춰 작성했다. 완료한 항목은 체크한다.

## 1. 시험 먼저

- [x] 1.1 단위: 사건 수집 · 폴더 맡기기 상태 이름 · 역할 · 충분한 사건 수 · 모델 답의 형식 · 흐름(순서 · 넘김 · BPMN) · 낱말 목록 없음(PF-U-01~07)
- [x] 1.2 통합: few → finding → found, 모델이 읽는 글에 이름 없음, 칩 한 번 표시, 다시 찾기 · 인계, 읽기와 저장 권한, 실패와 대기, 폴더 원천 연결 · 해제, 턴이 끝난 뒤 확인(PF-I-01~06)
- [x] 1.3 화면: 부족 · 찾는 중 → 찾음 · 흐름도 · 틀로 저장 · 칩의 「흐름 보기」 · 함께하는 사람 · 휴대폰 390 · 밤 테마(F-PFV-01~08)

## 2. 구현

- [x] 2.1 서버 `lib/projectFlow.js`: 원천 어댑터(마일스톤 · 참여 · 포크 · 인계)와 `registerSource('folder', …)`, 같은 형식으로 수집, 역할
- [x] 2.2 서버: 모델의 단계 묶기(스킬 `project-flow`), `toCases` · `graphOf`로 순서 · 넘김 생성, `createBpmnXml`로 그림 생성, 방 메시지 행에 저장, 처음 찾으면 칩 표시
- [x] 2.3 서버: `GET /threads/:id/flow` · `POST /threads/:id/flow/template` · `GET /project-flow/templates`, 턴이 끝난 뒤 `checkSoon`
- [x] 2.4 화면: `ProjectFlow.vue`(오른쪽 목록 · 산출물 상자), 방의 칩(`Message.vue`)과 「흐름 보기」, 영어 사전

## 3. 검토 · 회귀

- [x] 3.1 독립 검토(권한 · 범위 · 모델에 전달되는 자료) — 9개 수정(design.md 「검토」)
- [x] 3.2 독립 검토 반영 시험(PF-U-08 · 09, PF-I-04 수정 · PF-I-07)
- [x] 3.3 카탈로그 §138 · 관련 화면 시험 · 서버 전체 회귀(기존 실패와 구분)

## 4. 문서

- [x] 4.1 스펙 델타(`project-room` 두 요구사항 ADDED), `openspec validate project-process-preview --strict`
- [x] 4.2 design.md(ADR · Mermaid 클래스 · 시퀀스 2, `check_mermaid.mjs`)
- [x] 4.3 CHANGELOG · 결정 기록 D-1207-23 · D-1207-24(process-gpt `docs/decisions/2026-12.md`)
- [x] 4.4 record.md · deploy.json(SQL 없음, 홈페이지 브랜치)

## 5. 영상 · 홈페이지 · PR

- [ ] 5.1 데모 영상 · 구현 설명 영상(일부 공개)
- [ ] 5.2 홈페이지 작업 트리: 튜토리얼 장 · 제품 페이지 원고(push하지 않음)
- [ ] 5.3 기능 브랜치 push · 초안 PR
