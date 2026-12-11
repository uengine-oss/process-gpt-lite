# 드라이브 동기화 허용이 Google 「승인 오류(400 invalid_request)」로 막힘 — 함께 요청할 수 없는 범위

## 요청

> (글 없이 화면 녹화만 보냄 — 휴대폰 Lite 프로젝트 산출물 「구글 드라이브와 동기화」 → Google 동의 화면 「액세스 차단됨: 승인 오류 · This request contains scopes that cannot be requested together: drive.file, youtube.readonly · 400 invalid_request」)

- 받은 때: 2026-12-11 20:36 · 받은 곳: 대시보드 · 검토자
- 계획 검토: 먼저(스펙 · 설계 승인 뒤 구현)
- 유형: 결함 수정
- 고치는 change: lite/artifacts-drive-sync
- 같은 이슈: 같은 요청 다시 · 지난 change 의 드라이브 동기화가 첫 사용에서 Google 승인 오류로 막힘
- 첨부: [Screen_Recording_20261211_185644_Chrome.mp4](https://drive.google.com/file/d/1SH0MEo7uCsrPs9DysuHxiUrR7ScLzg1A/view)

## 해석한 의도
휴대폰 Lite 의 프로젝트 산출물 창에서 「구글 드라이브와 동기화」를 켜면 Lite 가 「Google 동의 화면으로 가서 Drive 에 파일 올리기를 허용할까요?」를 묻고(지금 연결된 계정 안내) Google 로 보낸다. Google 이 **「액세스 차단됨: 승인 오류 — This request contains scopes that cannot be requested together: drive.file · youtube.readonly · 400 invalid_request」**로 막아 동기화를 켤 수 없다. 글 없이 녹화만 보낸 요청이라 「이 오류를 고쳐 드라이브 동기화가 켜지게」로 읽었다.

## Why
- 12-10 에 끝난 change `lite/artifacts-drive-sync`(프로젝트 산출물 구글 드라이브 동기화)가 첫 사용에서 막힌다 — 그 기능의 재작업이다.
- 동의 주소는 `server/lib/mail.js` `googleAuthUrl` 이 만든다. connectMail 이면 `GOOGLE_SCOPES` 전체(gmail · calendar · drive.readonly · **drive.file** · **youtube.readonly**)에 `EXTRA_SCOPES`(drive_upload = drive.file — 이미 GOOGLE_SCOPES 에 있음)를 더해 `include_granted_scopes=true` 로 한 번에 요청한다. Google 이 이 조합 중 함께 요청할 수 없는 범위를 짚었다.

## What Changes
- Google 이 막은 원인을 먼저 가린다(같은 범위 중복 · youtube 범위와 drive 범위를 한 요청에 · 증분 동의 규칙 · 회사 OAuth 클라이언트 설정 가운데 무엇인지). 그다음 동기화 허용이 승인 오류 없이 지나가게 고친다.
- 이미 연결된 계정(옛 범위)에서 동기화를 켤 때, 새로 연결할 때 둘 다 확인한다.
- 유튜브 읽기 · 메일 · 일정 · 드라이브 읽기 같은 기존 연결 기능은 줄지 않게 한다.
- 회귀: 동의 주소의 범위 조합 단위 시험, 동기화 허용 흐름 E2E(실제 Google 동의 화면이 오류 없이 뜨는지까지 — 동의 단추는 누르지 않는다).

## 범위 밖
- 동기화의 다른 동작(올리기 · 아카이브 · 유예 뒤 지우기).

## 확인할 것 · 위임 판단
- 원인이 운영 Google OAuth 클라이언트(회사별 클라이언트 · 동의 화면 범위 등록) 설정이면 코드로 고치지 말고 바꿀 설정을 정리해 승인 요청(`ask.sh`)으로 올린다.
- 위임 판단: 같은 이슈 판정은 문턱(0.70) 바로 아래(0.65, same-request)였지만, 지난 change 결과물이 첫 사용에서 막힌 결함이라 재작업으로 잇는다.
