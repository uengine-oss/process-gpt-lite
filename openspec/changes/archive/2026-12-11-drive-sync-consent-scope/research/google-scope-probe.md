# 실제 Google 동의 화면 탐침 — 어떤 범위 조합을 Google 이 거절하나 (2026-12-11)

## 방법

- 운영 Lite(회사 uengine)에서 로그인한 사람이 「Drive 에 올리기 허용」을 누를 때와 같은 요청(`POST /api/auth/google/connect` `{mode:'here', scopes:['drive_upload']}`)으로 동의 주소를 받았다. 이 주소의 회사 OAuth 클라이언트 · 등록된 리디렉션 주소는 그대로 두고, `scope` 와 `include_granted_scopes` 만 바꿔 공용 Chrome 의 내 탭 하나에서 열었다.
- 계정은 그 사람의 Google 계정(이미 Lite 에 연결돼 있고 YouTube 읽기 · Gmail · 캘린더 · Drive 읽기를 허용한 상태, `drive.file` 은 없음)이다.
- Google 이 보여 준 화면만 읽었다. **동의 · 계속 단추는 누르지 않았다.** 로그인 · 비밀번호 화면이 나오면 멈추게 했다(나오지 않음). 운영 설정 · OAuth 클라이언트는 바꾸지 않았다.
- 사진은 계정 주소를 가렸다.

## 결과

| 이름 | 요청한 범위 (openid · email · profile 외) | include_granted_scopes | Google 의 답 |
|---|---|---|---|
| A | gmail.readonly · calendar.events · gmail.compose · drive.readonly · drive.file · youtube.readonly · **drive.file(중복)** — 지금 「Drive 에 올리기 허용」 | true | **차단** — `cannot be requested together: [drive.file, youtube.readonly]` · 400 invalid_request ([사진](probe-A-now-dup-igs.png)) |
| B | A 에서 중복 drive.file 만 뺌 (= 지금 새 연결) | true | **차단** (같은 문구) |
| C | B 와 같음 | 없음 | **차단** (같은 문구) |
| D | B 에서 youtube.readonly 를 뺌 | 없음 | 동의 화면 ([사진](probe-D-no-youtube-noigs.png)) |
| D2 | D 와 같음 | true | **차단** — 앞서 허용한 youtube.readonly 가 합쳐짐 |
| E | B 에서 drive.file 을 뺌 (= 11-30 전 기본 연결) | 없음 | 계정 선택(동의로 이어짐) |
| F | E 와 같음 | true | 계정 선택 |
| G | **openid · email · drive.file 만** | 없음 | 동의 화면 ([사진](probe-G-drivefile-only-noigs.png)) |
| H | G 와 같음 | true | **차단** — 앞서 허용한 youtube.readonly 가 합쳐짐 ([사진](probe-H-drivefile-only-igs.png)) |
| I | spreadsheets · youtube.readonly | 없음 | 계정 선택 |
| K | spreadsheets · drive.file | 없음 | 동의 화면 |
| N | E + spreadsheets | 없음 | 계정 선택 |
| M | youtube.readonly 만 | 없음 | 계정 선택 |
| O | profile · drive.file | 없음 | 동의 화면 |

## 읽은 것

1. **원인은 `drive.file` 과 `youtube.readonly` 를 한 요청에 함께 묻는 것**이다. 같은 범위가 두 번 들어간 것(A 의 중복)은 원인이 아니다(B · C 도 차단). `drive.readonly` 와 `youtube.readonly`(E), 시트 쓰기와 YouTube(I), 시트 쓰기와 drive.file(K)은 함께 물어도 된다.
2. **`include_granted_scopes=true` 가 거절을 부른다.** 요청에 drive.file 만 있어도(H), YouTube 를 빼도(D2), 그 계정이 앞서 허용한 youtube.readonly 를 Google 이 요청에 합쳐 같은 조합이 된다.
3. **회사 OAuth 클라이언트 설정 문제가 아니다.** 같은 클라이언트 · 같은 리디렉션 주소에서 조합만 바꾸면 동의 화면이 열린다(D · G · K · O). 운영 설정 · Google Cloud 콘솔은 바꿀 것이 없다.
4. 그래서 고칠 곳은 Lite 가 만드는 동의 주소다. 기본 연결에서 drive.file 을 빼고(E 와 같은 조합), 「Drive 에 올리기 허용」은 openid · email · drive.file 만(G), 어떤 동의에도 `include_granted_scopes` 를 쓰지 않는다.

## 고친 뒤 (같은 날, 고친 코드가 만든 주소 그대로)

고친 코드(`googleAuthUrl`)가 만든 동의 주소를 같은 운영 클라이언트 · 리디렉션 주소 · 같은 계정으로 열었다. 동의 단추는 누르지 않았다.

| 이름 | 요청한 범위 | include_granted_scopes | Google 의 답 |
|---|---|---|---|
| 기본 연결 | openid · email · profile · gmail.readonly · calendar.events · gmail.compose · drive.readonly · youtube.readonly | 없음 | 계정 선택(동의로 이어짐) |
| 「Drive 에 올리기 허용」 | openid · email · drive.file | 없음 | 동의 화면 ([사진](fixed-drive-upload-consent.png)) |
| 시트 쓰기(이미 있는 시트 쓰기 포함) | 기본 연결 + spreadsheets | 없음 | 계정 선택 |

세 주소 모두 승인 오류 없이 동의로 이어진다. 이 사례 17개(위 14개 + 이 3개)는 `server/test/google-scope-cases.json` 에 있고, 가짜 Google 의 규칙이 모두 그대로 맞히는지 `googleConsentScopes.test.js` GS-SC-10 이 잰다.

## 다른 곳의 같은 보고(공식 문서는 못 찾음)

Google 공식 문서에서 이 제한을 밝힌 곳은 찾지 못했다. 2026-09 말부터 여러 오픈소스 저장소가 같은 400 을 보고했고, 해법도 같다(YouTube 와 Drive 를 따로 동의 · `include_granted_scopes` 끄기).
- transloadit/uppy 이슈 #7023 — Drive Picker 가 같은 프로젝트의 YouTube 허용과 합쳐져 차단, `include_granted_scopes: false` 제안
- BO3LE/isnad PR #66 — 조합별 탐침: YouTube + Drive 만 차단, YouTube + Gmail · Drive + Gmail 은 통과
- radostinvgeorgiev-commits/sunchron-backend PR #535 · #542 — drive.file 을 따로 된 단계로, `include_granted_scopes` 제거
