# 작업 — notification-urgency-levels

구현 뒤 역으로 적은 검증 목록이다(PO 요청 — 곧바로 구현).

- [x] 1. 등급 저장 · 읽기 · 테이블 없을 때 보통(5분 뒤 다시) · 등급 행을 알림 행보다 먼저 · 웹 푸시는 등급을 따름(NL-U `server/test/noticeLevels.test.js`) · 「알림마다 급함 등급이 있고, 만든 쪽이 정한다」 · 수정 「단서만 Lite 에 올라가 Home 카드가 된다」
- [x] 2. 루틴 세기 셋 · 참고 판정 · 칩 · API(`server/test/alarms.test.js`) · 수정 「루틴마다 알림 세기가 있다」 · 「세기는 모델이 …」
- [x] 3. 앱 할 일(NoticePolicy — `notifyNotice` 는 아주 긴급에 「bad」, 상황 단서는 「울리기」일 때만) · 다리 꼴(NL-J `NoticePolicyTest`) · 「안드로이드 앱은 급함 등급대로 …」
- [x] 4. 실제 Lite 화면 — Home 카드 꼬리표 · 앱에 넘기는 길 · 루틴 화면 「알림 등급」(NL-F-01a · b · c · 02 — 「상황」 카드는 어느 다리로도 넘기지 않음)
- [x] 5. 운영 SQL 093 — 로컬 두 번 · 검증 SQL · 알림 행 쓰기가 실패하면 등급 행도 지움(`noticeLevels.test.js` notifyUser)
- [x] 6. 에뮬레이터 — 설정 「알림 등급」 · 앱이 뒤에 있을 때 보통 알림(NL-E-01 · 02)
- [x] 7. 스펙 델타 · design.md · spec-check
- [x] 8. 영상 두 편(데모 · 구현 설명) — record.md 「## 영상」
- [ ] 9. 아카이브할 때: `strong-alarm` Purpose(「새 테이블 · SQL 은 없다」 → 093) · `mobile-push` Purpose(참고는 푸시하지 않음) 고치기. 후속 change 후보: `notice-levels-cleanup`(남는 등급 행) · `notice-info-digest`(참고 하루 한 번 모아 보기)

## 피드백 재작업 (2026-12-19 16:29 「말로 … 알람을 긴급 등으로 말로 설정하면 그렇게 설정되어야한다」)

- [x] 10. main 합치기(#312 · android-release-publish · router-quick-knowledge-answers) — 충돌: strings · e2e 카탈로그 · android-app e2e README, 「알림 등급」 절도 설정에서만
- [x] 11. 말로 정한 등급이 이긴다 — 라우터 `schedule_task.alarm` · `set_schedule_alarm`, `afterSchedule(said)` · `changeAlarm`, 스킬 주기 임무에도 등급, 스킬 `alarm-level` 기준(NL-S-01~07)
- [x] 12. 실제 화면 F-NL-S-01~04(가짜 라우터) 4/4 — 프로세스 예약 400 · 찾지 못함, 루틴 이름의 서비스 이름이 커넥터 지름길로 새던 것 고침
- [x] 13. 실제 모델 평가 사례 `server/eval/alarmSpoken`(사례 17 · live.mjs) — 실제 모델로 돌리는 것은 오케스트레이터
- [x] 16. 3회차(47/51) 뒤: 새 일을 「알림 등급 바꾸기」로 보낸 것을 구조로 막기 — `settleAlarmTool`(꼭 같은 예약만 · 아니면 예약 도구만 두고 다시 읽기), NL-S-09 · 10, F-NL-S-05, eval 도 같은 단계
- [x] 17. 실제 모델 평가 4회차(48/51, main 32/39) — 라우터가 기존 예약 id 를 정확히 넣은 새 일(영어) 3/3 이 기존 예약을 바꿀 뻔함
- [x] 18. 바꾸기 전 곁의 판정 `confirmChange`(스킬 기준 `prompts/change-*.md` · `changeMin` 0.8 · 판정 없으면 안 바꿈), 이 대화의 예약도 같은 판정, NL-S-09 · 11 · F-NL-S-06, eval 사례 20(비슷한 이름의 새 일 3 더함) · 잘못 바꿈 따로 셈(0 이어야 통과)
- [x] 19. 실제 모델 평가 5회차(54/60, 잘못 바꿈 0, main 35/48)
- [x] 20. 「id 앞 8자리 이름」 꼴 받기 · 판정 기록 줄을 confirmChange 안으로 · 판정 입력에 지금 세기와 바꿀 세기 · 기준 글 「세기만 말하면 바꾸기」 · 다시 읽기는 한 번에 30초(REASK), NL-S-09 · 11 · 12
- [ ] 21. 실제 모델 평가 6회차(사례마다 3회, `--baseline` 함께 — 오케스트레이터): 잘못 바꿈 0 · main 보다 나쁜 사례 0 · 바꾸기 4종 각 3/3
- [x] 15. 실제 모델 평가 3회차(사례마다 3회, `--baseline` 함께 — 오케스트레이터): 2회차 뒤 고친 두 번째 물음의 토큰 상한 · 설명을 잰다. 합격 기준은 스펙 NL-S
- [x] 14. 스펙 · design 고침 · spec-check(재작업 2회차 통과) · 영상(말로 정한 등급 데모 https://youtu.be/cx6BTAjN0kE) · 검수 요청
