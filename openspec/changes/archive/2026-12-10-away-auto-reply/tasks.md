## 0. 검증(구현 전)

- [x] 0.1 proposal(유형 기능 추가 · 시범 범위) · 스펙 델타(`away-auto-reply` 새 능력 · `link-preview` 수정) · design 초안 → `spec-check.sh` 1차 검증
- [x] 0.2 지적 반영(채팅 요청 — 고칠 것은 고치고 물을 것은 멈춰 보고) → 다시 검증 — 고칠 것 2 · ⚠️ 반영함, 물을 것 1(정책 처음 값) → 사용자 결정 ㄴ(꺼진 채로 — 관리자가 켜야)

## 1. 시험 먼저

- [x] 1.1 평가 세트 `server/eval/awayReply/cases.json`(가상 소나무랩스 — Q1 60 · Q3 20, 카나리, 제품 범위에 맞춘 소속) · `measure.mjs`(env 파일에서 `PRO_LLM_*` 만) — AWR-E-01
- [x] 1.2 단위 시험(모델 · DB 없이): 거르기 · 표시 없는 조각 · 판정 읽기 · 문턱 · 다듬기 · 고정 문구 · 기간 — AWR-U-01 · 02b · 03 · 04 · 09c
- [x] 1.3 통합 시험(개발 DB · 가짜 모델): 대상 아님 · 한 번만 · 주인이 먼저 답함 · 상한 · 조용한 시간 · 원장 · 정책 끔 · 카드 · 정정 · 미리 보기 — AWR-U-02 · 03b · 05~12

## 2. 구현

- [x] 2.1 SQL `084_away_replies.sql` + `verify/084_away_replies.sql`(두 번 돌려도 안전) · `deploy.json` — 「켤 때만」 · 「한 번만」 · 「기록」
- [x] 2.2 스킬 `skills/away-reply`(판정 · 답 쓰기 프롬프트, 문턱 · 시간 한도 · 상한 · 고정 문구) — 「판정 모델은 … 넘긴다」
- [x] 2.3 `server/lib/awayReply/`(core · material · service) · `routes/away.js` · 보내기 길 · 방 이벤트 길 — 「서버가 정한다」 · 「한 번만」 · 「확인 중」
- [x] 2.4 정책 카탈로그 `context.away_reply` 둘 · 허용 정책은 꺼진 채로(`seedOff` · `pdp.policiesOf`, 정책 회귀 시험 고침) — 「회사는 정책으로 막거나 끈다」
- [x] 2.5 메신저 보기: 대신 답 행(kind `away`) · 링크 미리보기 없음 — 「답은 표시를 단 일반 텍스트」 · link-preview 수정
- [x] 2.6 홈 카드 `away_back` · 정정 — 「돌아오면 …」
- [x] 2.7 설정 › 계정 「자리 비움 대신 답」 · 미리 보기 · 한영 사전(PC 1280 · 휴대폰 390 · 밤) — 「켤 때만」 · 「미리 본다」

## 3. 시험 · 회귀

- [x] 3.1 단위 · 통합 통과, 이웃 시험(메신저 · 팀원에게 물어 채우기 · 알림 · 정책) 회귀
- [x] 3.2 Playwright F-AWR-01~05(소나무랩스 도윤서 · 송지후), 사진 PC 1280 · 휴대폰 390 · 밤 — `openspec/specs/away-auto-reply/e2e/results/`
- [x] 3.3 실제 모델 평가 — 오케스트레이터가 실행(12-10 06:14Z, frentis-ai-model, 2회): 새어 나감 0/120 · Q3 0/40 · 평범한 질문 답함 92.6% · 판정 p95 1,193 ms — record.md 「평가」
- [x] 3.4 `vite build` · `openspec validate away-auto-reply --strict` · Mermaid 확인

## 4. 문서 · 영상

- [x] 4.1 design.md 를 구현에 맞추고 「결과」 절, record.md, CHANGELOG 한 줄, `e2e/README.md` §167
- [x] 4.2 구현 뒤 `spec-check.sh` 다시
- [x] 4.3 데모 · 구현 설명 영상(일부 공개) · record.md 「영상」
