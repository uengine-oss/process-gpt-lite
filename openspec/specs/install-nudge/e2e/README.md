# 시험과 증거

실행 조건(개발 서버, 휴대폰 390×844, 브라우저마다 사용자 에이전트 변경). 시험 브라우저는 설치를 제안하지 않으므로, 시험에서 `beforeinstallprompt`를 직접 보내고 `prompt()` 호출 횟수를 센다. 설치한 앱으로 연 화면은 `display-mode: standalone`, iOS의 `navigator.standalone`, 데스크톱 앱의 `<html class="pgl-desktop">`을 흉내 내서 만든다. 모델은 쓰지 않는다.

```bash
cd server && node --test test/installNudge.test.js
cd server && PRO_PORT=8813 PRO_BACKGROUND=0 PRO_ONTOLOGY_WORKER=0 node index.js &
PRO_API_TARGET=http://127.0.0.1:8813 npx vite --port 5233 &
cd e2e && PGPT_URL=http://localhost:5233 API_URL=http://127.0.0.1:8813 RT_SHOT_DIR=$PWD/../openspec/specs/install-nudge/e2e/results \
  npx playwright test --project=feature tests/feature/install-nudge.spec.js
# 포털 앱 창 안(F-IN-11~14): Lite 가 /lite 아래에 있어야 한다 — VITE_BASE_PATH=/lite/ 로 띄운 Vite 에서 /lite/api 를 BFF 로 넘기고(게이트웨이처럼 /lite 를 뗌)
cd e2e && PGPT_URL=http://localhost:5241/lite API_URL=http://127.0.0.1:8841 RT_SHOT_DIR=$PWD/../openspec/specs/install-nudge/e2e/results \
  npx playwright test --project=feature tests/feature/install-nudge.spec.js -g "F-IN-1[1-6] "
# 배포한 뒤 링크 미리보기 확인(카카오톡이 예전 미리보기를 쥐고 있으면 https://developers.kakao.com/tool/clear/og 에서 지운다)
node scripts/check-link-preview.mjs https://uengine.process-gpt.io/lite/
```

| 스펙 시나리오 | 시험 |
|---|---|
| 홈 화면에 설치한 앱으로 연다 / 데스크톱 앱 | F-IN-05(standalone · iOS 홈 화면 · Android 래퍼 · 데스크톱 앱) · `installNudge.test.js` U-IN-02 |
| Android Chrome에서 링크를 연다 | F-IN-01 · U-IN-03 |
| 설치 창에서 취소한다 | F-IN-02 |
| iPhone Safari로 연다 | F-IN-03(로그인 화면) · F-IN-03b(Home) · U-IN-01 · U-IN-03 |
| 짧은 화면 | F-IN-03(375×548로 줄여 카드와 로고까지 스크롤) |
| 카카오톡에서 링크를 누른다 (Android · iPhone) / 링크로 나갈 수 없는 앱 | F-IN-04 · U-IN-05 |
| 컴퓨터의 Chrome | F-IN-07 · U-IN-04 |
| 「나중에」 / 「다시 보지 않기」 | F-IN-06 · U-IN-04 |
| 설치 제안이 없는 Android Chrome | F-IN-07 |
| 카카오톡에 링크를 붙인다 | F-IN-08(개발 서버의 HTML · 그림 1200×630) · `scripts/check-link-preview.mjs`(배포 뒤) |
| 회사마다 다른 주소 / 게이트웨이가 호스트를 넘기지 않는다 | 웹 이미지의 nginx(`install/docker/nginx.conf`)를 `nginx:1.27-alpine`으로 띄워 `Host` · `X-Forwarded-Host` · `X-Forwarded-Proto`를 바꿔 가며 확인(`results/nginx.txt`) |
| 게이트웨이 뒤의 매니페스트 | `VITE_BASE_PATH=/lite/ npx vite build` 결과의 `manifest.webmanifest`(`results/nginx.txt` 끝) |
| (영어 화면) | F-IN-09: 카드 문구에 한글이 남지 않는다 |
| Android에서 포털 앱으로 연다 | F-IN-11(로그인 화면 · Chrome intent · 다시 열어도 남음 · 「나중에」 · 영어) · F-IN-13(Home · 설정 시트) · U-IN-06 · U-IN-07 · U-IN-11 |
| iPhone에서 포털 앱으로 연다 | F-IN-12 · U-IN-08 |
| Lite 앱이 이미 있다 | F-IN-11 · F-IN-13(`getInstalledRelatedApps`가 Lite를 알려 줌) · U-IN-09 |
| Lite 앱 아이콘이나 브라우저 탭으로 연다 | F-IN-11(이전 페이지 없음 · 브라우저 탭) · F-IN-05(Lite 앱 창은 「설치함」을 남김) · U-IN-10 · U-IN-12(처음 시작할 때만) |
| 브라우저가 답하지 않는다 | F-IN-15(답 없음: 2.5초 뒤 · 실패) · U-IN-13 |
| Chrome에서 Lite 앱을 설치하고 돌아온다 | F-IN-15(`visibilitychange`에 다시 물음 · `appinstalled`) |
| 포털 앱의 창이 남긴 「설치함」 기록 | F-IN-11(포털 창에서 지움 · 남기지 않음) · F-IN-16(Chrome 탭의 설정 시트) · U-IN-14 |

`results/`: 시험 출력(`e2e.txt`, `unit.txt`, `nginx.txt`)과 화면 사진(F-IN-10, 밝은 테마는 낮 하늘, 어두운 테마는 밤하늘) — 로그인 화면(Android Chrome · iPhone Safari · 카카오톡 Android · 카카오톡 iPhone · 인스타그램 iPhone), Home(Android Chrome · iPhone Safari · Mac Chrome 1280×800), 설정 › 앱 설치 시트(iPhone · Android 메뉴 안내). 포털 앱 창 안(F-IN-14, `other-app-*`): 로그인 화면(Android · iPhone), Home(Android), 설정 › 앱 설치 시트(Android · iPhone). 시험에서는 같은 주소(`/definition-map?source=home-screen`)에 `location.replace` 하나만 둔 대역으로 포털 페이지를 대신하고, 앱 창은 `display-mode: standalone`(iPhone은 `navigator.standalone`), `getInstalledRelatedApps`는 빈 목록(iPhone은 없음)으로 흉내 낸다.
