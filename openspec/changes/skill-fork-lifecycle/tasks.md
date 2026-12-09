## 0. 검증(구현 전)

- [ ] 0.1 스펙 델타 · design 초안 → `spec-check.sh` 독립 검증(`verify.md`). 통과해야 구현으로 간다
- [ ] 0.2 고치기 전 코드의 동작을 기록한다: 「실행마다 새 변형 · 다음 실행은 메인」(record.md)

## 1. 시험 먼저(제품 코드를 바꾸기 전에 쓸 수 있는 것)

- [ ] 1.1 평가 세트 `server/eval/skillRefine/cases.json`(다듬기 · 지나가며 한 언급 · 관계없음 · 이름이 비슷한 다른 스킬 · 한영 섞임). 기능 명세만 보고 쓰며, 녹화 문장은 넣지 않는다 — 「스킬을 다듬으라는 말인지는 모델이 판단한다」 · SFL-E-01
- [ ] 1.2 단위 시험(가짜 판정 · 실제 git · 개발 DB): SFL-U-01~10 — 각 요구의 시나리오
- [ ] 1.3 통합 시험(개발 DB · git · 대역 deepagents): SFL-I-01 — 「이후 실행은 내 fork 를 쓴다」

## 2. 구현

- [ ] 2.1 SQL `080_skill_forks.sql` + `verify/080_skill_forks.sql`(두 번 돌려도 안전), `deploy.json`
- [ ] 2.2 fork 고르기 · 이어 쌓기 · 메인 합치기 · 사용 표시 — 「내 fork 에 이어서 담는다」 · 「메인이 바뀌면 합친다」
- [ ] 2.3 턴 안내 · `folder_read line my-fork` · 실행 기록 — 「이후 실행은 내 fork 를 쓴다」
- [ ] 2.4 개선 후보 목록 · 알림 한 번 · 버리면 요청 닫기 — 「개선 후보가 저절로 모인다」
- [ ] 2.5 고른 파일 반영(picks) · 일부/전부 처리 · 작업자 알림 · 공용 고른 파일 커밋 — 「파일 단위로 골라 반영」
- [ ] 2.6 결과물 허락 · 요청 · 목록 · 파일 열기(서버 403) — 「결과물은 허락할 때만」
- [ ] 2.7 판정 스킬 팩 `skills/skill-refine-request` · 판정 모듈 · 턴 연결 · 묻는 카드 · 스킬 쪽 정규식 관문 제거 — 「모델이 판단한다」
- [ ] 2.8 화면: 스킬 폴더 띠 · 「개선 후보」 탭 · 고른 파일 반영 · 결과물 시트 · 채팅 카드 · 한영 사전(PC 1280 · 휴대폰 390 · 밤)

## 3. 시험 · 회귀

- [ ] 3.1 단위 · 통합 통과, 이웃 시험(폴더 변형 · 일괄 반영 · 스킬 공유 · pc-proposals · 내 PC 노하우 · 템플릿 원본에 반영 요청) 회귀
- [ ] 3.2 Playwright F-SFL-01~06(가나정밀 윤가람 · 한도윤), 사진은 PC 1280 · 휴대폰 390 · 밤 — `openspec/specs/skill-lifecycle/e2e/results/`
- [ ] 3.3 판정 평가를 실제 모델로 돌려 정확도 · 지연을 record.md 에 기록
- [ ] 3.4 `vite build` · `openspec validate skill-fork-lifecycle --strict` · `check_mermaid.mjs`

## 4. 문서 · 영상

- [ ] 4.1 design.md 를 구현에 맞추고 「결과」 절, record.md, CHANGELOG 한 줄, `e2e/README.md` §161
- [ ] 4.2 구현 뒤 `spec-check.sh` 다시
- [ ] 4.3 데모 · 구현 설명 영상(일부 공개) · record.md 「영상」 · 제작 파일 삭제 줄
