# 시험과 증거 — android-nav-direct-route (바로 길 안내)

스펙 델타 `specs/context-app-links` · `specs/android-app`. 서버 규칙은 모델 · DB 없이(카카오는 가짜 서버), DB 동작은 개발 DB(:54322), 화면은 이 작업 트리로 띄운 실제 Lite(Playwright — 가짜 카카오 로컬 · 가짜 모델의 첫 글자 확률, Android 다리는 가짜), 앱은 JVM 시험과 에뮬레이터(AVD `harkalarm-test` 읽기 전용 인스턴스 — 실제 앱 0.3.2, 에뮬레이터에 없는 티맵 · 카카오내비 · 네이버 지도는 같은 패키지 이름의 시험용 대역 앱)에서 확인했다. 사람 · 곳 · 키는 지어낸 것이고, 실제 카카오 · SK 키로 한 시험은 없다(사람 몫 — 아래).

```bash
cd server && node --test test/agenda-route.test.js test/navLink.test.js                     # RT-U-01~10 · RT-W-01~03 (모델 · DB 없음, 카카오는 가짜 서버)
cd server && node --test --test-concurrency=1 test/agenda-route.integration.test.js           # RT-I-01~06 (개발 DB, 회사 agenda-route-it)
cd server && AGENDA_ROUTE_EVAL=1 node --test test/agenda-route-eval.test.js                  # RT-M 실제 판정 모델(서버 설정의 게이트웨이) → results/route-model-eval.json
cd android && JAVA_HOME=<JDK 17> ./gradlew testDebugUnitTest assembleDebug                    # AN-J NavAppsTest 8 (+ 기존 48)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/nav-direct-route.spec.js   # F-RT-01~05
# AN-E: 작업 트리 스택(BFF + Vite · 가짜 카카오 · 가짜 모델) + 에뮬레이터의 실제 앱 0.3.2(WebView DevTools) — 스크립트는 커밋하지 않음(.scratch/ane)
```

## 시나리오 ↔ 증거 (`results/`)

| 스펙 시나리오 | 시험 | 증거 |
|---|---|---|
| 관리자가 지도 키를 넣는다 · 관리자가 아니면 못 본다 | F-RT-01 · RT-U-08 · RT-I-05 | `f-rt-01-desk-keys.png` · `integration.txt` |
| 키가 없는 회사 | RT-I-05(409 route_off) · RT-U-06 · RT-U-07 | `integration.txt` |
| 강남역 스타벅스를 티맵으로 | F-RT-02 · AN-E(티맵 앱 연동 주소) · RT-I-05(앱 키는 티맵 누름에만) | `f-rt-02-phone-*.png` · `an-e-07-tmap-browser.png` · `an-e.json` |
| 지점 없이 「스타벅스」 | F-RT-03 · AN-E · RT-I-03 | `f-rt-03-phone-dark-cands.png` · `an-e-04-cands.png` |
| 후보에 없다 · 카카오가 안 된다 | RT-I-04 · RT-U-09 · RT-U-01 | `integration.txt` |
| 옛 앱 | F-RT-05 · RT-W-01 | — |
| 처음 쓸 때 한 번 | F-RT-02 · AN-E | `f-rt-02-phone-notice.png` · `an-e-02-notice.png` |
| 끄고 검색으로 | F-RT-04 · RT-I-06 | `f-rt-04-phone-settings-*.png` |
| 스타벅스 선릉역점을 고른다 · 찾아 두지 않은 곳 | F-RT-03 · AN-E(네이버 지도 내비게이션) · RT-I-03 | `an-e-05-naver-standin.png` |
| 두 서버가 동시에 · 맡은 서버가 멈춘다 | RT-I-01 · RT-I-02 · RT-U-10 | `integration.txt` |
| 영어를 고른 김서연 | F-RT-05 | `f-rt-05-phone-dark-en.png` |
| (MODIFIED) 정해진 값만 받는다 | RT-U-08 · PL-U-08 | `unit.txt` |
| (MODIFIED) 메일 약속의 장소에 주소가 섞여 있다 | PL-U-04 · RT-U-03 · RT-U-06(주소만은 400) | `unit.txt` |
| (android-app) 티맵 · 카카오내비 · 네이버 지도로 바로 길 안내 · 정해 두지 않은 앱 | AN-J NavAppsTest · AN-E | `an-e.json` · `an-e-03-kakaonavi-standin.png` |

## 하지 않은 것(사람 몫)

- 실제 카카오 REST API 키로 실제 카카오 로컬 검색(키는 회사 몫 — 이 작업 트리에 없음).
- 실제 티맵 · 카카오내비 · 네이버 지도 · 카카오맵 앱에서 열림(에뮬레이터에 없음 — 대역 앱이 받은 링크까지 확인). 티맵 앱 연동 주소는 실제 SK 서버까지 갔다(시험용 키라 SK 가 거절).
- 카카오내비: 회사 카카오 앱에 패키지 이름 · 키 해시 등록 뒤 실제로 열리는지, 실행 중 다른 회사 키로 다시 초기화.
- RT-M 실제 모델 정확도(오케스트레이터가 회사 게이트웨이로).
