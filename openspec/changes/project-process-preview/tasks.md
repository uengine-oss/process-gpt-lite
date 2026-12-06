# 작업 — project-process-preview

바로 구현하는 change다(계획 검토 아님). 스펙 델타와 design.md는 구현 후 실제 내용에 맞춰 작성했다. 같은 날 피드백(「거의 추가될게 없어야 맞음」)을 받아 범위를 줄여 다시 구현했다. 완료한 항목은 체크한다.

## 1. 첫 버전(피드백 이전)

- [x] 1.1 새 사건 수집 · 모델로 단계 묶기(스킬 `project-flow`) · 흐름 저장 · 알림 칩 · 「틀로 저장」 구현, 시험 · 독립 검토(9건 수정) · 회귀
- [x] 1.2 피드백 이후 중복 코드 삭제(design.md 「지운 코드」)

## 2. 조사 · 문서(피드백 이후)

- [x] 2.1 기존 마이닝 기능 조사 — design.md 「기존 마이닝 기능 · 이번에 더하는 것」 표
- [x] 2.2 proposal 「피드백(12-07)」 원문 · What Changes 축소, 스펙 델타는 연결만(`openspec validate project-process-preview --strict`)
- [x] 2.3 design.md(ADR · Mermaid 클래스 · 시퀀스 2, `check_mermaid.mjs`) · CHANGELOG · 결정 기록 D-1207-23 · D-1207-24 수정

## 3. 구현(피드백 이후)

- [x] 3.1 어댑터 `lib/projectFlow.js`: 프로젝트 마이닝의 건(`project:<방>`) · 마일스톤 기록 · 사람 구분선 · 작업본 · 폴더 인계 → 마이닝 입력 형식, `registerSource('folder', …)`
- [x] 3.2 집계 · 그림은 `toCases` · `graphOf` · `caseBpmn` 그대로 사용, 일 이름은 `pro_onto_labels` 그대로 사용(모델 · 저장 없음)
- [x] 3.3 `GET /threads/:id/flow[?bpmn=1]` · `POST /threads/:id/flow/send`(→ `sendByWords`)
- [x] 3.4 `ProjectFlow.vue`(오른쪽 목록 · 산출물 상자), 영어 사전

## 4. 시험 · 검토 · 회귀

- [x] 4.1 단위 PF-U-01~06, 통합 PF-I-01~05, 화면 F-PFV-01~08(PC 1280 · 휴대폰 390 · 밤)
- [x] 4.2 독립 검토(피드백 이후 버전) — 7건 수정(design.md 「검토」)
- [x] 4.3 카탈로그 §138 · 관련 화면 시험 · 서버 전체 회귀(기존 실패와 구분)

## 5. 영상 · 홈페이지 · PR

- [x] 5.1 데모 영상 · 구현 설명 영상(일부 공개)
- [x] 5.2 홈페이지 작업 트리: 튜토리얼 장 · 제품 페이지 원고(push하지 않음)
- [x] 5.3 기능 브랜치 push · 초안 PR
