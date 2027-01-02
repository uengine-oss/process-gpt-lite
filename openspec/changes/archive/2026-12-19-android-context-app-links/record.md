# 기록

2026-12-16 · 갈래 B(계획 검토 — 「스펙 · 설계 먼저」) · android-context-app-links · feat/android-context-app-links

요청자 역할이 PO 라 proposal 승인은 건너뛰고, spec(비즈니스) · design(아키텍트) 승인을 기다린다. 승인(plan-approved) 전에는 구현하지 않는다.

## 계획 검토 초안 (2026-12-16)

- 조사: Android 앱(`android/` — WebView · 다리 · 링크 처리 · 매니페스트에 `<queries>` 없음, targetSdk 34), 약속 알림 · 출장 판단(스펙 `agenda-reminders`, SQL 067, 출장 판단의 「모델 확률 → 기준값」 · 「뒤에서 · 프로세스당 셋」 · 「SQL 전 조용히」), 알림 카드의 `url` 맞추기, 보관된 change(agenda-trip-prep · android-strong-alarm), 열린 change(always-on-awareness — 같은 날 접수 · 초안 전, milestone-trip-reminders — 승인 끝 · 미병합 · 같은 카드와 SQL 087).
- 딥링크 웹 조사: 네이버 지도 · 카카오맵 · 카카오 지도 웹 · Android `geo:` · Chrome intent · 패키지 공개 범위는 공식 문서로 확인. 티맵 URL Scheme 은 공식 문서를 찾지 못해 「확인 못 함」으로 표시. 카카오내비는 공식 SDK(네이티브 앱 키 · 좌표 필요). 패키지 이름 여섯 개는 Google Play 화면 제목으로 확인. 근거 링크는 design 「근거」 표.
- 초안: proposal 에 Capabilities · Impact 를 덧붙임(요청 · 해석 원문은 그대로), 스펙 델타 `context-app-links`(새 능력, 요구 9) · `android-app`(ADDED 1), design(결정 9 · 비교표 18 줄 · 근거 표 · 그림 4 · 열린 질문 Q1), tasks.
- 로컬 확인: `openspec validate android-context-app-links --strict` 통과. design 의 Mermaid 4 개를 Mermaid 11.17 로 헤드리스 Chromium 에서 그려 봄 — 모두 그려짐.
- 구현 · 운영 적용 · 모델 호출 · 실기기 시험은 하지 않았다.

## 물을 것(오케스트레이터 → 사용자)

- Q1 1차에 넣을 길 안내 앱 — (가) 네이버 지도 · 카카오맵 · 휴대폰에 맡기기(추천, 공식 규격만 · 키 없음 · 검색 뒤 사람이 고름) / (나) + 티맵(공식 문서 없는 꼴, 「실험」) / (다) + 장소 → 좌표 변환 API 키로 바로 길 안내 · 티맵 · 카카오내비(SDK · 앱 등록). 장단점은 design 「열린 질문」.
- 검증 · 2026-12-16 22:18 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

## 22:18 검증 뒤 고친 것

- ❌ A1-1 모델 입력이 두 요구에서 달랐음 → 「장소는 모델이 판단하고…」에 셋(제목 · 장소 글 — 글 속 주소는 도메인만, 참여 주소의 유무)으로 못 박고, 「길 안내는 … 검색어로만…」은 그 셋을 가리키게 함. 제목에 이름이 있을 수 있는 점과 그것이 새로 나가는 정보가 아닌 까닭을 적음. design 결정 3 도 같은 말로.
- ⚠️ A2-3 「세 번 실패하면」 시나리오의 주어를 밝힘(모델에 더 묻지 않고 묻는 단추로 남음).
- ⚠️ A2-4 · A3-4 끈 회사의 답 저장은 409 `place_disabled`, SQL 전 답 저장은 503 `place_off` 를 스펙에 적음.
- ⚠️ B2-1 `pro_profile.agenda` 덮어쓰기 → 스펙에 「두 설정은 서로 지우지 않는다」 시나리오, design 결정 5 에 병합 저장 · nav 저장은 알림을 다시 잡지 않음, tasks 1.6 두 방향.
- ⚠️ B2-2 열 없음이 Home 목록 전체를 비우는 문제 → design 결정 7: `place` 는 따로 읽고 그 부분만 쉼, 경고는 067 과 따로. 스펙 SQL 전 요구에 「목록이 비지 않는다」.
- ⚠️ B2-3 한 칸의 판단과 답 → 경로별 `jsonb_set` 으로만 씀(design 결정 7, tasks 1.6c).
- ⚠️ B1-3 다리 감지는 강력 알람의 기존 감지를 다시 씀(design 결정 8).
- ⚠️ B3-4 판단 대상 상한 설명을 「30 + 열린 출장 카드」로.
- ⚠️ B4-1 판단 뒤 그 약속을 볼 수 있는 사람 모두에게 `agenda` 사건(design 결정 3 · 그림 · 스펙 「여러 서버…」).
- ⚠️ A1-2 proposal 머리말의 「계획 검토: 먼저」와 「요청자 역할: PO」가 함께 있는 것은 보드가 정한 꼴이다(verify-brief: PO 요청이면 B 라도 proposal 승인만 건너뛰고 spec · design 승인을 기다림). 고치지 않음.
- ⚠️ A2-2 「안내할 곳 없어요」 되돌리기 없음 — design Risks 의 까닭대로 둠.
- 다시 확인: `openspec validate --strict` 통과, Mermaid 4 개 다시 그려짐.
- 검증 · 2026-12-16 22:21 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

## 22:21 검증 뒤 고친 것(⚠️ 만 남았던 것)

- A1-4 꺼짐과 SQL 전이 겹치면 409 `place_disabled` 가 먼저. A2-3 꺼지면 「길 안내 앱」 설정 줄도 감춤. A2-4 `openNavStore` 의 결과(opened · bad · missing)를 정함.
- B1-3 「첫 글자 확률 → JSON 대체」와 프로세스당 상한은 출장 판단에서 함께 쓰는 함수로 빼서 두 판단이 같이 씀(design 결정 3, tasks 2.2).
- A1-2 · A2-2 는 위와 같은 까닭으로 그대로 둠.
- 검증 · 2026-12-16 22:23 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

## 22:23 검증 뒤 고친 것(⚠️)

- A1-3 설정 줄은 「길 안내가 켜져 있을 때」 앱 밖에서도 보임으로 맞춤. A2-3 · A4-2 꺼졌을 때 `nav` 저장은 409, 067 전에는 503 `agenda_off`, `nav` 는 agenda-reminders 설정 값에 더해지는 값이라고 밝힘(agenda-reminders 델타는 milestone-trip-reminders 와 겹치지 않으려고 일부러 두지 않음).
- A3-3 판단 시간 제한(8초씩)이 2분 임대보다 짧아야 함을 스펙 · design 에 적음. B4-2 시퀀스 그림에서 「어느 앱으로」 시트를 앱 열기 앞으로 옮김.
- 검증 · 2026-12-16 22:25 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

## 22:26 검증 뒤 고친 것

- ❌ A1-2 · B2-1 「볼 수 있는 사람 모두의 화면이 그 자리에서 바뀐다」는 사건 통로(`server/lib/bus.js`)가 프로세스 안이라 지킬 수 없음 → 한계를 적는 쪽으로 고침: 판단한 서버에 붙은 화면은 그 자리에서, 다른 서버에 붙은 화면은 다음 Home 읽기에서(그 사이 단추는 묻는 단추). 서버 사이 사건 전달은 모든 사건에 걸린 별도 일이라 범위 밖(스펙 「여러 서버…」, design 결정 3 · 「여러 사용자 · 여러 대일 때」).
- 검증 · 2026-12-16 22:27 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

## 22:27 검증 뒤 고친 것(⚠️)

- 응답의 `nav` 에는 보는 사람 자신의 답만, 남의 답 · 판단 원본은 내보내지 않음(MUST NOT)을 스펙에 더함(tasks 1.2). 끈 회사에서는 「지도에서 보기」도 없음. 임대 시간을 `place.claimMin`(기본 2분)으로 적고 시간 제한이 그보다 짧게 줄여 쓰임을 밝힘. 영어 문구 목록을 채움. 아카이브 때 agenda-reminders 에 한 줄 더할 일을 tasks 5.4b 로.
- 남긴 ⚠️: A2-3 「안내할 곳 없어요」 되돌리기 없음(Risks 의 까닭), 카카오맵 `p` 생략이 안 될 때의 대체안을 쓰면 android-app 델타도 함께 고칠 것(구현 때 실기기 확인 뒤 반영).
- 검증 · 2026-12-16 22:29 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

## 사용자 결정 · 2026-12-17

- Q1 1차 내비 앱 범위: **(가) 네이버지도 · 카카오맵 · 「휴대폰에 맡기기」(geo)** — 공식 규격만, 키 · 비용 없음. 티맵(문서 없는 `tmap://search`)과 좌표 변환 · 바로 길 안내(카카오 로컬 키 · 티맵 · 카카오내비 SDK)는 1차에서 뺀다.

## 승인

- 2026-12-17T07:16:10+09:00 · spec · 비즈니스 · 검토자
- 2026-12-17T07:16:10+09:00 · design · 아키텍트 · 검토자

## 구현 (2026-12-17 · plan-approved 07:17 뒤)

- 서버: `server/lib/agenda/place.js`(새로 — 장소 판단 · 단추 · 답 · 맡기 · SQL 전 조용히), `server/lib/agenda/weigh.js`(새로 — 출장 판단의 「첫 글자 확률 → JSON」과 프로세스당 상한을 빼서 두 판단이 함께 씀), `store.js`(itemOf 의 placeNav · prefsOf 의 nav · savePrefs 를 병합 저장으로 · saveNav · viewOf/upcoming 의 nav), `trip.js`(weigh.js 사용 · tripView/tripsOf 의 nav), `remind.js`(dropUrls), `routes/agenda.js`(GET /agenda 의 nav · POST /agenda/:id/place · prefs 의 nav), 스킬 `agenda-reminders` 에 `prompts/place.md` · `rules.json` `place` · SKILL.md 8절, `server/.env.example` 에 `PRO_AGENDA_PLACE`.
- SQL: `server/sql/088_agenda_place.sql`(새 열 `pro_agenda_items.place_nav`) · `server/sql/verify/088_agenda_place.sql` · change `deploy.json`. 개발 DB(:54322)에만 두 번 적용하고 읽기 전용 확인(`e2e/results/sql-088-dev.txt`). 운영에는 적용하지 않았다.
- 웹: `src/components/PlaceButton.vue`(새로), `src/navLink.js`(새로), `AgendaCard` · `TripCard` · `NotificationCard` 에 단추, `AgendaSettings` 에 「길 안내 앱」 줄, 스토어 `answerPlace` · `saveNav`, `androidAlarm.js` 의 다리 찾기를 내보냄(재사용), 아이콘 `pin`, 영어 사전 23줄.
- 안드로이드: `NavApps.kt` · `NavLauncher.kt`(새로), `MainActivity` 다리 `navApps` · `openNav` · `openNavStore`, 매니페스트 `<queries>`(두 패키지 · geo · market · play.google.com), 0.3.0(versionCode 3).
- 설계와 달라진 것: 열 이름은 `place` 대신 `place_nav`(프로필의 `place` 와 헷갈림 방지). SQL 전 「따로 읽기」는 필요 없었다 — 약속은 `i.*` 로 읽어 열이 없으면 빈 값이고 목록이 비지 않는다(PL-NS-01). 「어느 앱으로 열까요?」는 카드 안에 펼친다. 앱이 없을 때의 문장은 앱마다 따로(조사가 이름에 맞게).
- 사용자 결정(가) 반영: 스펙 「길 안내 앱은 사람이 고른다」 · android-app 에 티맵 · 카카오내비 · 바로 길 안내는 1차 범위 밖, design 결정 9 · 「정한 것」.

### 시험

- 서버 단위 `test/agenda-place.test.js` PL-U-01~09 9/9(사례 `test/agenda-place-cases.json` 10건), 페이지 모듈 `test/navLink.test.js` PL-W-01~05 5/5, `androidAlarm` · `i18n-dictionary` 함께 통과.
- 실제 DB `test/agenda-place.integration.test.js`: 088 전 PL-NS-01 1/1(`e2e/results/integration-before-088.txt`), 088 뒤 PL-I-01~06 6/6(`e2e/results/integration-after-088.txt`).
- 회귀(출장 판단을 weigh.js 로 옮김): `agenda-trip.test.js` 12/12, 약속 단위 묶음 91 중 89 — 실패 둘(`agenda-nosql` AG-NS-03 · `agenda-place` PL-U-08)은 맥 부하 평균 235 에서 10초 fetch 시간 초과였고, PL-U-08 은 부하가 낮을 때 세 번 모두 통과.
- 앱 JVM `./gradlew testDebugUnitTest assembleDebug`(JDK 17): AN-J 14/14(NavAppsTest 5 · AlarmPolicyTest 5 · ServerAddressTest 4), 디버그 APK 0.3.0.
- PL-M(실제 판정 모델): `test/agenda-place-eval.test.js` 를 만들었으나 이 작업 트리의 서버 설정으로는 모델이 401(만료 키)이라 돌지 않았다 — 회사 게이트웨이 설정으로 돌릴 일(남은 일).
- 검증 · 2026-12-17 08:50 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)
- 검증 · 2026-12-17 08:53 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)

### 시험 다시(2026-12-17 19:15 · 부하 평균 14 — 아침의 부하 650 · Docker 내려감 뒤)

- 서버 단위 묶음 93/93(`agenda-place` PL-U-01~11 · `navLink` · `agenda-trip` · `agenda-nosql` · `agenda` · `agenda-review` · `agenda-review2` · `agenda-read` · `androidAlarm` · `i18n-dictionary`) — 부하 때 시간 초과였던 AG-NS-03 · PL-U-08 도 통과(`e2e/results/unit.txt`).
- 실제 DB `agenda-place.integration` PL-I-01~06 6/6(PL-NS-01 은 열이 있어 건너뜀 — 088 전 결과는 `integration-before-088.txt`), 출장 판단을 옮긴 뒤 `agenda-trip.integration` TP-I 17/17.
- spec-check(독립 검증)가 찾은 두 가지를 고쳤다: 한 번의 판단 전체를 맡은 시간(2분)보다 짧게 끊음(`budgetOf` · `judgeWithin`, PL-U-10), 프로세스당 상한을 넘는 판단은 줄 세우지 않고 다음 Home 으로 · 판단 중인 약속은 두 번 넣지 않음 · 하나가 실패해도 나머지가 끝날 때까지 셈(PL-U-11).

- spec-check(19:40)가 찾은 것: `place.js` 의 42703 열 이름 읽기가 `store.js` `columnOf` 의 복사본이었다 → `store.js` 의 것을 가져다 씀(재사용). 다시 돌림: 단위 47/47 · PL-I 6/6.

## 영상

- 데모(1:51 · 일부 공개 · uEngine): https://youtu.be/tbutI5QmZ1A — 이 작업 트리로 띄운 실제 Lite(BFF :9041 · vite build 로 고정한 웹 :5441)에 정하윤(가상)으로 로그인해 녹화했다. PC 1280: 「다가오는 약속」의 자문단 모임 「지도에서 보기」 → 새 창의 카카오 지도 웹 「강남역 스타벅스」 검색(실제 카카오 지도), 온라인 회의는 단추 없음, 분기 리뷰(본사 7층 대회의실)는 「어디로 안내할까요?」 → 「판교 알파돔타워」 → 「이 곳으로 안내」 → 기억되어 다음엔 바로. 안드로이드: 에뮬레이터(AVD harkalarm-test 읽기 전용 인스턴스, Android 14)의 실제 Lite 앱 0.3.0 WebView — 「길 안내」 → 「어느 앱으로 열까요?」(카카오맵은 「설치」) → 네이버 지도 → 다음엔 알림 카드에서 바로 → 휴대폰에 맡기기 → 출장 준비 카드의 「대전역」이 실제 Google 지도 검색 결과로 → 카카오맵을 고르면 「카카오맵이 이 휴대폰에 없어요」 · 설치 · 다른 앱으로 · 웹 지도로. 가로 16:9(휴대폰은 가로 틀 안), 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음.
  - 대역: 장소 판단(세 보기의 첫 글자 확률)은 시험용 대역 모델이 답했다(이 작업 트리의 서버 설정 모델은 401). 에뮬레이터에 네이버 지도가 없어 같은 패키지 이름의 시험용 앱(받은 링크를 보여 주고 로그에 남김 — 배포하지 않음)을 깔았다. 카카오 지도 웹 · Google 지도는 실제다. 나레이션 첫 절과 설명란에 밝혔다.
- 구현 설명(2:48 · 일부 공개 · uEngine): https://youtu.be/g4mGDSuINXE — 문제(요청 · 그때까지 있던 것, 슬라이드) · 딥링크 규격 조사와 1차 범위(사용자 결정) · 구성도(바뀐 파일) · 다리가 건네는 것 · 판단 순서(모델 → 기준값 0.6 → 바로 · 묻기 · 없음) · 저장 모양(place_nav · SQL 088) · 정한 것 · 설계와 달라진 것 · 독립 검토에서 고친 것 표 · 실제 화면(F-PL 사진 · 에뮬레이터 AN-E 사진) · 시험 결과와 하지 않은 것(실제 판정 모델 정확도 · 실제 네이버 지도 · 카카오맵 앱).
- 사진: `e2e/results/context-app-links-demo-ko-frame-02.webp` · `05.webp`(01 · 03 · 04 · 06 사진은 이름이 보여 뺐음. 최종본에서 — PC 지도에서 보기 · 카카오 지도 · 어디로 안내할까요 · 어느 앱으로 · Google 지도 · 없어요), 시험 사진 `e2e/results/f-pl-*.png`(1280 · 390 · 밤 · 영어) · `an-e-*.png`(01 · 03 · 05 사진은 이름이 보여 뺐음).
- 녹화 중 찾은 것: 부하가 큰 에뮬레이터에서 스크립트의 탭이 움직이는 화면을 빗나가 다시 누르게 했다(제품 결함 아님 — `tapUntil`). 지어낸 곳(「대전 가람연수원」)은 Google 지도가 다른 곳으로 잡아, 데모는 실제 지명 「대전역」으로 바꿨다 — 장소 글 그대로 검색하고 사람이 고르는 설계의 까닭이기도 하다.
- 제작 파일 삭제 · 2026-12-17 19:21 · 81곳 · 136.6MB (`pgpt-pro/demo/product/context-app-links-demo-ko` 폴더 전체 — 녹화 · 편집 · 나레이션 · 장면 · 최종본 · stack.mjs · record.mjs · android.mjs, 업로드용 `context-app-links-explain-ko`, `pgpt-pro/demo/explain/` 의 `context-app-links-ko` 도해 5 · 그림 8 · 나레이션 · 미리 보기 · 최종본 4 · 대본, /tmp 의 지도 대역 앱 프로젝트 · APK 둘 · 휴대폰 녹화 사본 · 녹화용 웹 빌드 · 스택 임시 폴더 · 로그와 화면 사진. 데모 계정 둘(pro-rt-context-app-links-a · b)의 행 — 약속 4 · 알림 · 대화방 · 스레드 · 팀 · 프로필 · users 4 · auth.users 2 — 도 지웠다. 에뮬레이터 harkalarm-test 는 읽기 전용 인스턴스라 AVD 는 그대로다)
- 검증 · 2026-12-17 19:21 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토 change — 세 승인(proposal · spec · design) 전에는 구현하지 않음 (verify.md)
- 검증 · 2026-12-17 19:23 · 단계 A+B · 통과 (verify.md)



## 실제 모델 장소 판단 정확도 · 2026-12-17

- 오케스트레이터가 회사 게이트웨이 판정 모델로 `AGENDA_PLACE_EVAL=1 node --test test/agenda-place-eval.test.js` 를 돌림(PRO_LLM_* 만 그 프로세스 환경으로, 키는 출력 · 저장 안 함). **12/12 맞음**(길 안내 5 · 온라인 · 전화 3 · 되묻기 4), 모두 첫 토큰 확률(logprob)로 판단. 결과: [e2e/results/place-model-eval.json](e2e/results/place-model-eval.json).

## 검수 요청

- 검수 요청 · 2026-12-17 19:36

## 피드백

- 2026-12-19T07:18:50+09:00 — 티맵과 바로길안내도 진행해
