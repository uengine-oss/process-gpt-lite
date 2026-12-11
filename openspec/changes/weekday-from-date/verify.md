# 검증 — weekday-from-date (2026-12-11 21:17 · 단계 A+B)

## 요약
proposal · 델타 두 개(`date-weekday` 새 능력, `project-room` MODIFIED) · design · tasks와 관련 코드(`server/lib/dayCalendar.js` · `projectMilestones.js` · `agent.js` · `agenda/read.js` · `src/i18n/translate.js`)를 읽었다. 모순이나 원칙 위반은 없다. 요일 계산은 `dayCalendar.js` 한 곳으로 모였고, 기존에 흩어져 있던 계산도 그 모듈을 쓰도록 바뀌었다. 답 글을 정규식으로 고치는 곳은 없다. 주의할 점은 두 가지다. 약속 알림 · 메일 일정 · 패널 고치기 쪽의 동작 변화가 해당 스펙의 델타 없이 `date-weekday`에만 적혀 있다. 그리고 스킬을 읽지 못할 때의 시나리오가 없다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 하는가 | proposal「What Changes」(도구 또는 달력 맥락, 정규식 금지, 어긋남 알림)가 `date-weekday` 「AI 답은 서버가 날짜로 계산한 달력을 받는다」와 맞음. 도구는 design 결정 1에서 「고르지 않은 안」으로 정리됨 | ✅ | — |
| A1 | 시작날과 끝날이 모두 어긋날 때의 규칙이 시나리오와 맞는가 | 「마일스톤은 글의 요일이 날짜와 다르면 칩에서 알린다」(둘 다 어긋나면 시작날을 알림) ↔ WD-I-03(4≠5, 6≠0 → (목)/(금)으로 알림) · WD-E-01(2≠1 → (화)/(월)) 계산이 맞음 | ✅ | — |
| A1 | 시간대 규칙끼리 부딪히는가 | 요구 2는 회사 시간대, 요구 3은 약속 · 메일 일정만 그 사람의 시간대. 호출이 서로 달라 부딪히지 않음. 한 입력 안에서는 같은 시간대(WD-U-03 AND) | ✅ | — |
| A2 | 요구마다 시나리오가 있는가 | 요구 5개에 U · I · E · EV 시나리오가 있음. 패널에서 고치기 · 되돌리기는 WD-I-05가 다룸 | ✅ | — |
| A2 | 실패 흐름 | 「달력 범위와 지시 글은 회사 스킬에서 고쳐 쓴다」에 「스킬을 읽지 못하면 기본판 → 기본판도 못 읽으면 지시 없이 달력만」이 적혀 있지만 시나리오가 없음 | ⚠️ | WD-U-04에 스킬을 읽지 못하는 경우를 AND로 더함 |
| A2 | 모델이 0~6 밖의 값을 답할 때 | design 흐름 그림에서는 알림 없이 처리(`saidMismatch`가 null). 스펙 본문에는 없음 | ⚠️ | 「마일스톤은 … 칩에서 알린다」에 「0~6 밖이면 적힌 요일 없음으로 본다」 한 줄을 더함 |
| A3 | 여러 사용자 · 여러 대 | 「달력 계산은 상태가 없는 계산」, `said`는 목록 행 안에 저장, 스킬은 `skillPack`이 `tenantId`를 키로 30초 동안 기억(`server/lib/skillPack.js:44-46`) | ✅ | — |
| A3 | 비용 · 한도 | 턴마다 약 800자 늘어남. 스킬의 `turns` · `monthsAfter`(0~24로 맞춤)로 줄이거나 끌 수 있음 | ✅ | — |
| A3 | 운영 설정 · 문서 | 새 환경 변수 없음. 쓰는 `PRO_TZ`는 원래 있던 값이지만 `.env.example`에는 없음(이번 change와 무관) | ✅ | — |
| A3 | 다국어 · 휴대폰 · 접근성 | 한국어 · 영어 칩과 열린 줄 문구, WD-E-01(PC 1280 · 휴대폰 390 밤 테마, 옆으로 밀리지 않음) | ✅ | — |
| A4 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼는가 | `project-room` 「마일스톤은 대화와 프로젝트를 시작한 메일에서 AI 가 채우고 고친다」: 원문(`openspec/specs/project-room/spec.md:766-802`)의 본문과 시나리오 PMS-I-01 · 02 · 03 · 07이 모두 남았고, 달력 · 적힌 요일 · 칩 끝 문구 · `calendarMonths`만 더해짐 | ✅ | — |
| A4 | 다른 요구의 동작을 델타 없이 바꿈 | `project-room` 「사람은 방에서 말로, 패널에서 직접 마일스톤을 고친다」(패널에서 고치면 `said`를 지움, 되돌리면 복원, 말로 고칠 때도 칩 알림)는 `date-weekday`에만 「더하는 것이다」로 적혀 있음 | ⚠️ | 그 요구도 MODIFIED로 옮기거나, 지금처럼 교차 참조만 두는 것을 위임 판단으로 design에 적음 |
| A4 | 다른 능력의 동작을 델타 없이 바꿈 | `agenda-reminders` 「모델에는 오늘 날짜와 시간대, 앞으로 몇 주의 날짜 · 요일 …」(spec.md:17)에 달 단위 달력과 「notes에 한 줄」이 더해지고, `mail-card-actions` 일정 설명(spec.md:109)에 한 줄이 더해짐. 내용은 서로 부딪히지 않음 | ⚠️ | 두 스펙에 MODIFIED 델타를 두거나 `date-weekday`의 교차 참조를 요구 제목으로 적음 |
| A4 | 스펙에 내부 이름이 들어감 | `date-weekday` 요구 3의 입력 필드 `months`는 공개 필드도 설정 키도 아님(config rules.specs) | ⚠️ | 「달 단위 달력」으로만 적음 |
| A5 | 열린 change와 겹침 | `edge-step-condition`은 `ontology/run.js`를 고침(스냅샷 · 간선 조건). 이 change는 같은 파일의 단계 초안 입력에 달력 한 칸만 더함. 스펙은 겹치지 않음. design Risks에 적혀 있음 | ⚠️ | 나중에 병합하는 쪽이 충돌을 풂(이미 적혀 있음) |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 요일 계산을 한 곳에서 다시 쓰는가 | `dayCalendar.js` 한 곳. `projectMilestones.js:80,85`는 그것을 다시 내보내고, `agenda/read.js:33` · `agenda/trip.js:91` · `calendarEvent.js`도 `DC`를 씀. 다른 `getUTCDay` 사용처(`improve/*` · `ontology/flowtime.js` · `scheduler.js`)는 근무일 · 일정 계산이라 보이는 요일과 관계없음 | ✅ | — |
| B1 | 화면 쪽 재사용 | `src/i18n/translate.js:13`이 기존 `src/milestones.js weekday`를 가져다 씀 | ✅ | — |
| B1 | 스킬 읽기 · 기존 달력 | 회사 스킬 → 기본판은 기존 `skillPack`, 약속의 3주 목록은 기존 `calendarOf`를 그대로 두고 달 단위만 더함(`agenda/read.js:61-63`) | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다루는가 | `said`는 마일스톤 목록 행 안에만 있음. 새 테이블 · SQL 없음(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| B2 | 시간대 기준이 둘인가 | 마일스톤의 「오늘」은 `projectMilestones.TZ`(`PRO_TZ`, :46), 달력은 `DC.TZ()`(`PRO_TZ`)라 결과는 같음. 다만 상수가 두 곳에 있음 | ⚠️ | 마일스톤이 `DC.TZ`를 쓰거나 `readCalendarSafe`에 `tz`를 명시해 넘김(:494) |
| B2 | 달력 머리말 문구 | `calendarBlock` 머리말이 「(회사 시간대)」로 고정. 지금 사람 시간대를 쓰는 호출(약속 · 메일 일정)은 `monthLines`만 쓰므로 문제는 없음 | ⚠️ | 앞으로 사람 시간대로 `calendarBlock`을 부르면 문구를 바꿈 |
| B3 | 사람 말을 정규식 · 낱말로 읽는가 | `dayCalendar.js`의 정규식은 `YYYY-MM-DD` 구조뿐(:20). 「스킬 만드는 턴」은 기존 `mode === 'skill'` 분기를 씀(`agent.js:2652`). 글에서 요일을 찾는 일은 모델이 함(`saidWeekday`) | ✅ | — |
| B3 | `translate.js`의 날짜 정규식 | `translate.js:64`는 원래 있던 날짜 꼴(「YYYY년 M월 D일 (요일)」)을 영어로 바꾸는 형식 변환이고, 요일 글자는 버리고 다시 계산함. 구조 규칙에 해당 | ✅ | — |
| B3 | design 형식 | ADR 머리말, Context, Goals / Non-Goals, 결정마다 「선택하지 않은 안」, classDiagram, sequenceDiagram(실패 · 다른 길 포함), 「배포 변화 없음」, 여러 사용자 · 여러 대, Risks, 결과가 모두 있음 | ✅ | — |
| B3 | 그림이 지금 코드와 맞는가 | classDiagram에 실제로 쓰는 `nameOfIndex` · `todayOf` · `readCalendarSafe`가 빠짐(본문에는 나옴) | ⚠️ | 그림의 `DayCalendar`에 더함 |
| B3 | 실패해도 턴이 막히지 않는가 | `turnCalendar().catch(() => '')`(`agent.js:2652`), `readCalendarSafe`(`dayCalendar.js:107`) | ✅ | — |
| B4 | 요구가 설계에 모두 있는가 | 요구 1 → 결정 6 · 7, 요구 2 → 결정 1 · 2, 요구 3 → 결정 5, 요구 4 → 결정 4, 요구 5 → 결정 2 · 8. 「결과」의 파일 목록과 tasks 2.1~2.5가 맞음 | ✅ | — |
| B4 | 범위 밖 · 남은 일 | 달력 앱 연동, deepagents 시스템 프롬프트, 이미 저장된 글은 Non-Goals에 까닭과 함께 적혀 있음. tasks 4.2 · 4.3(영상 · PR)은 아직 남음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-11 21:17 · 단계 all · 모델 opus · 101초 · docs=2c0f9ddc174ce253 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
