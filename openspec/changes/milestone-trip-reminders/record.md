# 로컬 구현 기록

2026-12-15 · 갈래 A · milestone-trip-reminders · feat/milestone-trip-reminders

## 결과

- 구현 커밋 `694898fe`. 기존 프로젝트 메모와 홈의 약속·출장 준비 카드를 연결했다. 최초 제안서와 README는 원문 그대로 두었다.
- 회귀 [86건](e2e/results/regression.txt) 통과. PostgreSQL을 임시 소켓에만 띄우고 SQL 087을 두 번 적용했다. [HTTP 시험](e2e/results/http.txt)에서 가상 세 계정, 두 회사, 동시 선점, 설정과 일광절약시간 전환을 확인했다.
- [Chromium 화면 시험](e2e/results/screen.txt) 통과. 실제 Vue 컴포넌트를 시험용 화면에 함께 배치했다. 12-17에 이 화면 시험과 고정 파일을 지우고, 로그인한 실제 Lite 화면 시험(F-MTR-01~06, 아래 「실제 Lite 화면 시험」)으로 바꿨다. [추가](e2e/results/01-add.png) · [홈](e2e/results/02-home.png) · [조회](e2e/results/03-look.png) · [완료](e2e/results/04-complete.png) · [모바일](e2e/results/05-mobile.png).
- 초기 시험에서 참여자가 떠나면 다른 사람의 예정 알림이 사라지는 문제를 발견했다. 변경되지 않은 대기 행은 다음 버전에 유지한다. 첫 화면 시험의 설정 요청 오류는 가상 서버에 빈 설정 응답을 추가해 해결했다.
- Vite 8로 프런트엔드 전체 진입점과 화면 시험을 각각 빌드했다. 운영 설정을 읽지 않도록 기본 설정 로딩을 제외하고 로컬 Vue 플러그인을 사용했다.

## 검증 범위

- [OpenSpec 엄격 검증과 로컬 대조](e2e/results/spec-local.txt) 통과. 기존 본문과 추가 요구사항 제목 중복, 시나리오 형식과 두 그림을 확인했다. 로컬 Mermaid 11 렌더링도 2건 모두 통과했다.
- 초기에는 검토 입력만 확인했다. 이후 독립 검증의 결과와 보완 사항을 아래에 기록했다.
- 가상 데이터만 사용했다. 운영 적용, 서비스의 실제 출장 분류 모델 호출, 전송, 예약, 결제, 게시, 원격 Git 작업은 하지 않았다. 모델의 실제 출장 분류 품질이나 실제 호텔 검색 결과는 검증하지 않았다.

## 영상

2026-12-17에 다시 촬영했다. 이 작업 트리의 코드로 구동한 자체 스택에 로그인해 실제 Lite 화면(프로젝트 화면 · 설정 › 계정 · Home · 휴대폰)을 녹화했다. 나레이션에는 로컬 Qwen3-TTS(안치윤 복제)를 사용했다.

- 데모(대역 — AI 모델 · 동작 판정 · 숙소 안내 페이지(가상의 장소), 알림 시각은 시험 시계): https://youtu.be/HwNRgtxb07I (2:15, 일부 공개). 정하윤이 프로젝트 패널에 12. 29.~31. 「부산 2공장 설치 출장」을 「출장 · 숙소 준비」로 등록하고, 설정에서 내 숙소 선호를 「역 근처」로 저장한다. 시험 시계를 첫 안내 시각에 맞추면 Home에 「출장 준비」 카드와 알림이 뜬다. 「숙소 알아봐 줘」를 누르면 서버 브라우저가 대역 페이지를 읽기만 한다. 조회 자료에는 `lodging_preference` 「역 근처」와 `end_date`가 들어간다. 참여자 윤가람의 휴대폰에는 자기 카드가 따로 뜬다. 「완료 · 모두의 알림 종료」를 누르면 PC 카드가 바로 사라진다. 다음 1분 작업 후에는 휴대폰 카드도 사라진다. 7일 전 시각에도 전송된 알림은 0건이다.
- 구현 설명: https://youtu.be/QaRwmh6ac-M (3:05, 일부 공개). 내용: 문제(요청 글을 그림으로 다시 씀) · 원인(끊긴 두 길) · 바뀐 파일 · 흐름 · 정한 것 · 찾아서 고친 것 · 남은 것 · 실제 화면(F-MTR 사진, Home 확대) · 시험 · 시험하지 않은 것. 대역은 없다.
- 원본 폴더(업로드 후 삭제): `pgpt-pro/demo/product/milestone-trip-reminders-demo-ko/` · `pgpt-pro/demo/explain/`(slug `milestone-trip-reminders-ko`) · `pgpt-pro/demo/product/milestone-trip-reminders-explain-ko/`
- 장면 사진: `e2e/results/milestone-trip-reminders-demo-ko-frame-01~05.webp`
- 녹화에서 확인한 사항(수정하지 않음): 완료한 사람의 화면은 바로 바뀐다. 이미 열려 있는 다른 사람의 Home 카드는 다음 1분 알림 작업 때 사라진다(설계 1의 주기대로). 데모 2판에서 이 점을 확인했고, 그 뒤 판은 시험 시계로 작업을 한 번 더 실행해 촬영했다. 올린 것은 4판이다.
- 따로 볼 결함(이 변경 밖, 고치지 않음): 3판 도중 공용 개발 DB가 연결을 한꺼번에 끊자 BFF가 `Connection terminated unexpectedly`의 처리되지 않은 `error` 이벤트로 종료됐다. 빌려 쓰는 pg 클라이언트(`pool.connect()`)에 오류 처리기가 없는 곳에서 생긴다. `lib/agenda/milestones.js`를 포함해 서버 여러 곳이 같은 모양이다.
- 제작 파일 삭제 · 2026-12-17 08:15 · 25곳 · 208.4MB (데모 · 설명 제작 폴더, explain 의 그림 · 나레이션 · 미리 보기 · 출력 · 대본, factory-1215 옛 영상 2개, docs 옛 로컬 영상 2개, 녹화용 빌드 · 의존성 사본)

### 이전 버전

- 2026-12-15 공장 회차 — 실제 Vue 구성 요소를 시험 화면에 배치하고 가상 일정과 macOS 유나 음성을 사용했다. 사용자가 「엉뚱한 곳에 구현 · 실제 Lite 를 구현해야 한다」고 판단해 위 영상으로 교체했다. 게시하지 않은 로컬 파일이었으며 12-17에 삭제했다: 기능 시연 · 47초 `factory-1215/media/milestone-trip-reminders/demo.mp4` · 구현 설명 · 2분 41초 `factory-1215/media/milestone-trip-reminders/explain.mp4`

## 실제 Lite 화면 시험 (2026-12-17)

- 스펙: `e2e/tests/feature/milestone-trip-reminders.spec.js`(F-MTR-01~06). 자체 스택(`e2e/lib/localStack.js`)을 사용했고, 개발 DB(:54322)에는 SQL 087을 적용했다(읽기 전용 확인 쿼리 통과). 모델 · 판정 · 숙소 페이지는 대역이다. 결과는 [6/6](e2e/results/real-screen.txt)이다.
- 사진: [패널에서 출장 넣기](e2e/results/real-01-added-1280.png) · [내 숙소 선호](e2e/results/real-02-lodging-1280.png) · [Home 카드](e2e/results/real-03-home-1280.png) · [알아본 결과](e2e/results/real-04-look-1280.png) · [휴대폰 밤 · 참여자 카드](e2e/results/real-05-home-dark-390.png) · [휴대폰 밤 · 패널](e2e/results/real-05-project-dark-390.png) · [완료 1280](e2e/results/real-06-complete-1280.png) · [완료 390](e2e/results/real-06-complete-390.png). 모두 직접 열어 확인했다. 빈 화면 · 넘침 · 가림은 없었다.
- 실제 화면에서 기능에 접근하는 경로: 프로젝트 화면 산출물 상자의 마일스톤(ArtifactStack · ArtifactList) · 설정 › 계정 › 연결의 약속 알림(SettingsSheet) · Home(HomeDock의 TripCard · 알림 카드)이다. 모두 연결되어 있어 제품 코드는 수정하지 않았다.
- 삭제한 항목: 분리된 시험 화면(`e2e/fixtures/MilestoneTrip.vue` · `milestone-trip.html` · `milestone-build.mjs` · `milestone.config.js`). 같은 이름의 격리 스펙 MTR-01은 실제 화면 스펙으로 교체했다.
- SQL 번호: 처음 만든 `087_milestone_reminders.sql`이 main의 `087_offer_once.sql`과 겹쳤다. 12-17에 `089_milestone_reminders.sql`(확인 질의도 089)로 바꾸고 deploy.json도 맞췄다(아래 「main 병합 · SQL 089」).

## main 병합 · SQL 089 (2026-12-17)

- origin/main(`f7978b33`, 100커밋)을 병합했다(rebase · force 없음). 충돌은 없었다. 양쪽에서 수정한 파일은 `CHANGELOG.md` · `e2e/README.md` · `src/i18n/ko-en.json` 세 개이며, 모두 자동으로 병합됐다. JSON이 정상적으로 읽히는 것도 확인했다.
- 번호: main에는 `087_offer_once.sql`이 있고, 088은 다른 열린 변경(android-context-app-links)에서 사용한다. 따라서 이 변경의 번호는 089다. `git mv`로 `server/sql/089_milestone_reminders.sql` · `server/sql/verify/089_milestone_reminders.sql`로 옮겼다. 확인 질의의 예외 문구, deploy.json, HTTP 시험이 읽는 파일 이름, `projectAccess.js` 주석, 실제 화면 스펙 주석, design.md(뷰 · 배포), CHANGELOG, e2e README 두 곳을 이에 맞췄다. verify.md는 수정하지 않았다.
- 적용 기록: 설치형(`install/db/migrate.sh`)과 운영 SQL 묶음(`install/db/prod-sql.sh`)은 파일 이름을 기준으로 `lite_migrations`에 적용 기록을 한 번씩 남긴다. `087_milestone_reminders.sql`은 main에 들어간 적이 없어 어느 설치에도 그 이름의 기록이 없다. 로컬 개발 DB의 `lite_migrations`에도 기록 행이 없다. SQL은 멱등이다(`if not exists` · `drop constraint if exists` · `create or replace view`). 로컬 개발 DB에 089를 두 번 다시 적용했고, 읽기 전용 확인 질의가 통과했다. 운영 DB는 건드리지 않았다.
- 시험(병합 뒤): 단위 · 회귀 [86/86](e2e/results/regression.txt), HTTP [6/6](e2e/results/http.txt)(임시 PostgreSQL 16 클러스터, SQL 089 두 번), 실제 Lite 화면 F-MTR-01~07 [7/7](e2e/results/real-screen.txt). 사진(real-01~06)을 다시 찍어 직접 확인했다. 화면에 변화가 없어 영상은 다시 찍지 않았다.
- 독립 검증(spec-check)에서 확인한 수정 사항을 반영했다. (A4-2) `agenda-reminders` 델타의 프로젝트 출장 규칙 단락을 요구 본문으로 옮겼다. (A4-1) 「그때가 되면 그 약속의 사람에게 알린다」를 MODIFIED로 옮겼다. 프로젝트 일정은 8:00가 지난 뒤 처음 반영되더라도 그날 한 번 알리고, 「열기」는 해당 프로젝트를 열며, 출처 줄은 「프로젝트 마일스톤」이다. (B1-2) 뷰가 받는 사람을 다시 정하는 이유와 의도된 차이(팀에서 빠진 주인)를 design 「2-1」에 위임 판단으로 기록했다. 두 규칙의 일치 여부는 F-MTR-07로 확인한다.
- 시험 정리: 실제 화면 시험이 끝나면 시험 계정의 `users` 행(모든 회사)과 `auth.users` 행까지 삭제한다. 12-17 이전 실행에서 남긴 시험 계정 행은 수동으로 삭제했다.

## 승인 이후 로컬 재확인

- 2026-12-15 전용 임시 PostgreSQL 소켓에서 회귀 시험 86/86, HTTP 6/6, Vite 화면 빌드, Chromium MTR-01 1/1, OpenSpec 엄격 검증을 통과했다. 전용 서버와 DB를 종료했다.
- 시험 실행 안내 위치를 조정한 뒤 로컬 origin/main과의 병합 모의 검사에서 충돌이 없었다. 병합과 배포는 하지 않았다.
- 아래 명세와 설계의 승인 내역을 확인했다. 독립 검증 문서의 수신 범위 질문에 별도의 답이 없어 구현은 승인된 설계대로 유지했다.

## 배포 전 확인

- SQL 087과 읽기 전용 확인 쿼리를 deploy.json에 등록했다(12-17에 번호를 089로 바꿈). 운영 DB에는 적용하지 않았다.
- 2026-12-15 09:59 전용 로컬 PostgreSQL에서 SQL 087을 두 번 적용하고 HTTP 5개 흐름을 다시 확인했다. 확인 쿼리는 읽기 전용 트랜잭션에서 통과했다. 익명 역할에 뷰 읽기 권한을 주거나 중복 방지 인덱스를 뺀 두 경우 모두 예외로 감지했다. 각각 롤백한 뒤 재검증을 통과했다.
- 검증 · 2026-12-15 10:00 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-15 10:03 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-15 10:07 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 독립 검증 후 보완

- 약속과 프로젝트 출장의 판단 기준, 숙소 조회 자료의 끝날과 개인 선호, 일정 변경 시 개인 응답 유지 기준을 기존 요구사항에 반영했다.
- HTTP 시험에 제목 수정, 기간 변경, 개인별 거절 유지와 일반 일정 전환을 추가했다. 임시 데이터베이스에서 6개 흐름과 SQL 확인 쿼리의 정상·오류 사례가 통과했다.
- 수신 범위 결정이 남아 있다. 현재 구현은 프로젝트 소유자와 참여를 수락한 현재 팀원에게 준비 카드를 표시한다. 별도 출장자 지정이나 개인별 모델 판단은 하지 않는다. 검수 요청과 운영 적용은 하지 않았다.

## 승인

- 2026-12-15T22:06:49+09:00 · spec · 비즈니스 · 검토자
- 2026-12-15T22:06:49+09:00 · design · 아키텍트 · 검토자

## 영상 요청

- 영상 요청 · 2026-12-16 22:00 · PO · (글 없음)
- 영상 · 2026-12-17 05:40 · 만드는 중 · 에이전트가 실제 앱 화면으로 녹화(12-17 규칙)
- 검증 · 2026-12-17 08:29 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-17 08:33 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-17 08:41 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-17 08:44

## 피드백

- 2026-12-17T11:29:02+09:00 — 이게 이 출장에만 특화되먄 안되고 일반화 되어서 적용되어야함
- 검증 · 2026-12-17 19:42 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-17 20:10 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
