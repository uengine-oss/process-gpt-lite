# 할 일

요구와의 짝: 1 은 `shared-team-jobs` 의 공유 · 권한 · 구독 · 전달 · 요청 · 제안 · 상한 · 기여와 `llm-usage-tags`, 2 는 팀 보드와 `chat-thread-list`, 1.5 는 「진행 중인 AI 작업」 요구다. 요구마다의 시험은 `e2e/README.md` 219 에 있다.

`[P]` 는 파일이 겹치지 않아 나란히 할 수 있는 일이다. 1 이 API 약속을 고정한 뒤 2 와 3 을 나란히 한다.

## 1. 저장 · 서버

- [x] 1.1 `server/sql/105_team_shared_jobs.sql` · 확인 SQL · `deploy.json`
- [x] 1.2 `skills/shared-job/` 판정 기준(같은 일인가 · 개인 계정의 일인가)
- [x] 1.3 `server/lib/teamJobs/` 제공 · 구독 · 전달 · 요청 · 제안 · 셈, `server/routes/teamJobs.js`
- [x] 1.4 이어 붙이기: `missions.js` · `scheduler.js` · `usage.js` · `context/repeat.js` · `context/items.js` · 일정 라우트
- [x] 1.5 `context/activity.js`: 오래된 실행과 내부 식별자

## 2. 화면

- [x] 2.1 [P] 팀 보드(`src/components/teamjobs/`, `TeamActivityView.vue`)
- [x] 2.2 [P] 채팅 · 홈 · 예약 상세(제안 카드, 알림, 대화 목록, 예약의 「팀과 나누기」, 같은 요청 카드)
- [x] 2.3 화면 글 윤문, 한 · 영 짝

## 3. 시험

- [x] 3.1 [P] 단위(규칙 · 상한 · 셈법)
- [x] 3.2 [P] HTTP E2E(제공자 · 구독자 · 다른 팀 · 다른 테넌트 · 두 서버)
- [x] 3.3 Playwright(1280 · 390 · 밤), 사진 확인
- [x] 3.4 판정 기준 재기(개발 도구의 모델로 18문항. 회사 모델은 배포 뒤 `shared-job.eval.mjs` 로)

## 4. 내보내기

- [x] 4.1 스펙 델타 · design.md · spec-check
- [x] 4.2 카탈로그 · 변경 기록 · draft PR
- [x] 4.3 영상 두 편 · 검수 요청
