# 작업 — android-context-app-links

계획 검토(갈래 B) change 다. 0 은 승인 전에, 1~5 는 spec · design 승인(plan-approved 2026-12-17 07:17) 뒤에 했다.

## 0. 계획 검토(구현 전)

- [x] 0.1 기존 구현 조사 — Android 앱(다리 · 링크 처리 · 매니페스트), 약속 · 출장 판단 틀(SQL 067 · 출장 판단 · 조용히 기다리기), 알림 카드, 열린 change(always-on-awareness · milestone-trip-reminders) — design 「Context」
- [x] 0.2 딥링크 규격 웹 조사 — 공식 문서 확인 · 확인 못 함 표시 — design 「근거」
- [x] 0.3 스펙 델타(`context-app-links` 새 능력, `android-app` ADDED) · design 초안 · 독립 검증(spec-check)
- [x] 0.4 열린 질문 Q1(1차 앱 범위) — 사용자 결정 (가)를 design 결정 9 · 「정한 것」과 스펙 「길 안내 앱은 사람이 고른다」 · android-app 에 반영

## 1. 시험 먼저(제품 코드 바꾸기 전에 기대를 적음)

- [x] 1.1 PL-U 사례 파일(`server/test/agenda-place-cases.json`) — 장소 글 사례(강남역 스타벅스 · Zoom · 3층 회의실 · 본사 7층 대회의실 · 대전 가람연수원 대강당 · 빈 칸)와 기준값 경계(0.6 · 0.59)로 go · none · ask 기대 — 「장소는 모델이 판단하고 서버는 기준값만 적용한다」 판단 사례
- [x] 1.2 PL-U 사람별 답 — 나만 바뀜, 응답의 `nav` 에 남의 답 · 판단 원본이 없음, 장소 글이 바뀌면 답을 쓰지 않음, 400 세 가지, 남의 약속 404 — 「장소가 분명하지 않으면 링크를 만들지 않고 묻는다」 전 시나리오 · 「다른 사람의 약속」
- [x] 1.3 PL-U 여러 서버 — 두 서버가 같은 약속: 모델 한 번, 2분 지난 맡음은 이어받음, 프로세스당 셋 — 「여러 서버 · 여러 사람이어도 장소 판단은 약속마다 한 번이다」
- [x] 1.4 PL-U SQL 전 — 열 없음(42703 이 열만)에서 Home 의 「다가오는 약속」 · 「출장 준비」 목록이 비지 않음 · 경고 한 번(067 경고와 따로) · 모델 호출 없음 · 답 저장 503 `place_off` — 「장소 판단을 저장할 SQL 전에도…」
- [x] 1.5 PL-U 검색어와 모델 입력 — 검색어: 주소 빼기 · 줄바꿈 · 100자, 모델 · 메일 링크가 검색어에 들어가지 않음. 모델 입력: 제목 · 장소 글(주소는 도메인만) · 참여 주소 유무 셋뿐, 메모 · 원문 · 참여자 · 좌표 없음 — 「길 안내는 약속의 글을 검색어로만 건넨다」 · 「장소는 모델이 판단하고…」
- [x] 1.6 PL-U 설정 두 방향 — `PUT /api/agenda/prefs {nav}` 정해진 값만(400); nav 만 바꾸면 on · leadMin · 예약된 알림이 그대로(거두거나 다시 잡지 않음); on · leadMin 을 바꿔도 nav 가 남음 — 「길 안내 앱은 사람이 고른다」 정해진 값만 · 두 설정은 서로 지우지 않는다
- [x] 1.6b PL-U 끔 — `place.on=false` · `PRO_AGENDA_PLACE=0` 에서 단추 · 설정 줄 없음 · 모델 호출 없음 · `POST …/place` 409 `place_disabled`(SQL 전이어도 409 가 먼저) — 「회사가 길 안내를 껐다」
- [x] 1.6c PL-U 한 칸의 두 쓰기 — 판단 결과 쓰기와 다른 사람의 답 쓰기가 겹쳐도 서로 지우지 않음, 판단 뒤 약속을 볼 수 있는 사람 모두에게 `agenda` 사건(같은 서버 연결), 다른 서버 화면은 다음 Home 읽기에서 판단이 보임
- [x] 1.7 AN-J `NavAppsTest` — 허용 id 셋, 링크 꼴(네이버 `search` + `appname` = applicationId, 카카오맵 `search`, `geo:0,0?q=`), 인코딩(`&appname=evil`), 「bad」(intent 주소 · 모르는 id · 빈 · 101자 · 잘못된 JSON) — android-app 「앱은 정해 둔 길 안내 앱만 연다」 전 시나리오
- [x] 1.8 PL-W 페이지 모듈 단위(모델 · DB 없음) — 다리 유무로 앱 열기 / 웹 지도, 옛 앱(다리 없음) → 웹 지도, 알림 → 약속이 하나일 때만, `missing` → 안내

## 2. 서버

- [x] 2.1 SQL 088 새 열 `pro_agenda_items.place_nav`(번호 확정 2026-12-17) + 읽기 전용 확인 쿼리 · deploy.json 등록(운영 적용은 하지 않음)
- [x] 2.2 장소 판단 — 약속 알림 스킬에 `prompts/place.md` · `rules.json` `place`(on · goMin · noneMin · timeoutMs · retryMin · tries · judges · claimMin · queryChars), 맡음 표시 · 이어받기. 「첫 글자 확률 → JSON 대체」와 프로세스당 상한은 출장 판단에서 함께 쓰는 함수로 빼서 두 판단이 같이 씀(출장 판단 회귀 시험 그대로 통과)
- [x] 2.3 `GET /api/agenda` 의 items · trips 에 `nav`, prefs 에 `nav`, 판단 시작(기다리지 않음) · 끝나면 `agenda` 사건
- [x] 2.4 `POST /api/agenda/:id/place {query | none}`, `GET/PUT /api/agenda/prefs` 의 `nav`
- [x] 2.5 `PRO_AGENDA_PLACE=0` 을 `server/.env.example` 에 기본값과 함께 적음

## 3. 웹

- [x] 3.1 단추 컴포넌트 하나(길 안내 · 지도에서 보기 · 어디로 안내할까요? · 어느 앱으로 열까요?) — 「다가오는 약속」 · 「출장 준비」 · 알림 카드에 끼움
- [x] 3.2 설정 「길 안내 앱」 줄(약속 알림 아래)
- [x] 3.3 영어 사전(`i18n/strings.json`) — 「Directions」 외

## 4. Android 앱

- [x] 4.1 다리 `navApps()` · `openNav(json)` · `openNavStore(id)`, 허용 목록 · 링크 생성은 순수 함수로(JVM 시험)
- [x] 4.2 매니페스트 `<queries>`(네이버 지도 · 카카오맵 패키지, `geo:` 보기), 새 권한 없음, 버전 0.3.0
- [ ] 4.3 always-on-awareness 와 같은 파일 변경 — 병합 순서에 맞춰 다시 맞춤

## 5. 확인 · 기록

- [x] 5.1 AN-E — 에뮬레이터 또는 실기기: 네이버 지도 · 카카오맵(설치) 검색 결과로 열림, 카카오맵 `p` 생략 동작 확인(결과를 record.md 에), `geo:` 고르기, 없는 앱 「missing」 · 설치
- [x] 5.2 PL-S Playwright — 390px 낮 · 밤, 1280px 「지도에서 보기」, 영어 화면, 묻기 · 시트 · 설정 줄
- [ ] 5.3 PL-M — 실제 판정 모델로 장소 글 사례 판단(`server/test/agenda-place-eval.test.js` 12건 — 만들었으나 이 작업 트리 서버 설정의 모델이 401 이라 못 돌림), 장소 글의 네이버 · 카카오 검색 적중(실제 앱 없음) — 남은 일
- [ ] 5.4 회귀 카탈로그 · 스펙 `e2e/README.md` · design 「결과」를 실제로 고치고 spec-check 다시 → 검수 요청
- [ ] 5.4b 아카이브 때 `agenda-reminders` 「사람마다 약속 알림을 켜고 끄며…」에 「설정 값 `nav` 는 `context-app-links` 가 정한다」 한 줄을 milestone-trip-reminders 병합 뒤 기준으로 더함
- [ ] 5.5 구현 설명 · 데모 영상(시험 장면 녹화)
