# 검증 — arch-env-docs (2026-12-13 05:58 · 단계 A+B)

## 요약
proposal · 스펙 델타(`install-settings` ADDED 1) · design · tasks를 읽었습니다. 실제로 바뀐 `server/test/envExample.test.js` · `install/README.md` · `install/docker-compose.yml` · `install/.env.example` · `install/install.sh` · `server/.env.example`도 함께 읽었습니다. 기존 스펙(`chat-artifacts` · `chat-to-project`)에 적힌 기본값과도 견주었습니다. 모순이나 원칙 위반은 없습니다. 주의할 점은 두 가지입니다.
- 스펙 본문에 파일 경로가 들어 있습니다. config.yaml의 specs 규칙과 맞지 않습니다.
- 「Compose 기본값 = 서버 코드 기본값」은 시험으로 견주지 않습니다. 이 위험은 design의 Risks에 적혀 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 일치하는가 | proposal의 「What Changes」는 빠진 것을 「모두」 Compose에도 넣는다고 합니다. 하지만 같은 proposal의 「위임 판단」은 Compose를 「설명서 표에 적은 것만」으로 좁힙니다. 델타와 design 결정 3은 이 위임 판단을 따릅니다 | ✅ | 없음. 좁힌 범위가 위임 판단에 까닭과 함께 적혀 있습니다 |
| A1 | 요구끼리 부딪치는가 | 델타는 비밀값을 「설정 필요」로만 적게 하면서, 이미 있던 `PRO_CRON_SECRET=change-me`는 예외로 남겨 둡니다. 예외가 명시되어 있어서 서로 부딪치지 않습니다 | ✅ | 없음 |
| A2 | 시나리오가 다 있는가 | 시나리오 6개가 빠짐, 허용 목록, 낡은 허용 목록, 오타, 표와 Compose의 키 · 기본값 차이, Compose 키가 `install/.env.example`에 없음, `.env` 값 덮어쓰기를 다룹니다. 시험 네 개(`envExample.test.js`)가 모두 대응합니다 | ✅ | 없음 |
| A2 | 기본값을 글로 적은 칸 | 「켬(`1`)」 · 「(빈 값)」처럼 글로 시작하는 표 칸은 기본값을 견주지 않습니다(`envExample.test.js:107`). 델타의 「값으로 시작하면」과 일치합니다 | ✅ | 없음 |
| A3 | Compose 기본값과 서버 기본값 | 델타는 「Compose가 새로 넘기는 값의 기본값은 서버의 기본값과 같다」고 합니다. 하지만 이것을 자동으로 확인하는 시험은 없습니다. design Risks 「기본값이 여러 곳에 겹친다」에 까닭이 적혀 있고, `docker compose config`로 한 번 확인했습니다 | ⚠️ | 이대로 두어도 됩니다. 기본값을 바꾸는 PR이 다섯 곳을 함께 고쳐야 한다는 점은 설명서 「그 밖의 서버 설정」 절에 적혀 있습니다 |
| A3 | 보안 · 비밀값 | `server/.env.example`에서 KEY · TOKEN · SECRET 줄을 Grep했습니다. 실제 값은 없고 `change-me`만 있습니다. 시험 전용 주소 17개는 문서에 싣지 않고, 까닭과 함께 허용 목록에 두었습니다(`envExample.test.js:44`). `PRO_COMPANY_DOMAINS=uengine.org`는 코드 기본값(`lib/scenarios/mail.js:37`)을 그대로 적은 것이고, 비밀값이 아닙니다 | ✅ | 없음 |
| A3 | 여러 사용자 · 여러 대 | 문서 · 설치 설정만 바뀌므로 해당 없습니다. design 「여러 사용자 · 여러 대일 때」 절에 이 사실이 적혀 있습니다 | ✅ | 없음 |
| A4 | 기존 스펙과 기본값이 같은가 | `chat-artifacts` 스펙의 「모두 내려받기」 한도(`PRO_ARTIFACTS_ZIP_MAX_MB` 1024 · `PRO_ARTIFACTS_ZIP_QUEUE` 20)와 델타 시나리오의 값(1024 · 20)이 같습니다. `chat-to-project` · `file-multi-select`의 `PRO_FILE_SEND_*`는 기본값을 다시 정하지 않습니다 | ✅ | 없음 |
| A4 | 겹치는 스펙이 있는가 | `install-settings`라는 스펙은 아직 없습니다(새 기능). `craft-apps`는 Compose 프로필만 다루므로 겹치지 않습니다. MODIFIED 델타는 없습니다 | ✅ | 없음 |
| A4 | 스펙 작성 규칙 | 델타 본문에 `server/.env.example` · `install/README.md` · `install/docker-compose.yml` · `docker-compose.override.yml` 같은 파일 경로가 있습니다. 「서버가 읽는 이름 208개도 없었다」 같은 지난 사정도 들어 있습니다. config.yaml specs 규칙 「파일 경로 … 를 쓰지 않는다」와 맞지 않습니다. 다만 이 파일들은 운영자가 직접 보는 설정 파일이고, `craft-apps`에도 같은 예가 있습니다 | ⚠️ | 경로를 「서버 설정 예시 파일」 · 「설치 설명서」처럼 역할 이름으로만 쓰거나, 운영자에게 보이는 파일이라 경로를 쓴다는 까닭을 한 줄 적으세요. 지난 사정은 design으로 옮기세요 |
| A5 | 열린 다른 change와 겹치는가 | `openspec/changes/*`에는 이 change만 있습니다 | ✅ | 없음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 같은 일을 하는 구현이 이미 있는가 | `server/test/llm-json-fence.test.js:74-78`과 `e2e/tests/smoke/installer.spec.js`는 변수 하나씩만 대조합니다. 새 시험은 그것을 일반화한 것이라 두 번째 구현이 아닙니다. Compose 덮어쓰기 파일은 Compose의 기본 동작을 쓰고, 새 장치를 만들지 않습니다(design 결정 3) | ✅ | 원하면 두 대조를 나중에 새 시험으로 합칠 수 있습니다(선택) |
| B2 | 기존 계약과 부딪치는가 | `install.sh`는 `cd "$HERE"`(`:19`)한 뒤 `-f` 없이 `docker compose`를 부릅니다(`:85`). 그래서 override 파일을 함께 읽고, `install/.gitignore`에도 들어 있습니다. 기존 Compose 키는 그대로이고, 새 키는 기본값이 코드와 같습니다 | ✅ | 없음 |
| B3 | ADR 형식 | 머리말 · Context · Goals/Non-Goals · Decisions(결정마다 「고르지 않은 안」) · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있습니다 | ✅ | 없음 |
| B3 | 「뜻을 정규식으로 정하지 않는다」 원칙 | 시험의 정규식은 환경 변수 이름 · Markdown 표 · Compose `${KEY:-기본}` 문법 같은 구조만 읽습니다. 사람 말이나 문구의 뜻을 판정하지 않습니다 | ✅ | 없음 |
| B3 | 공개 저장소 원칙 | 새 문서 줄에서 이메일과 내부 IP를 Grep했습니다. 나온 것은 공개 도메인 기본값과 `noreply@process-gpt.io`뿐이고, 고객 이름이나 비밀값은 없습니다 | ✅ | 없음 |
| B4 | 설계와 요구가 맞는가 | 델타의 SHALL 셋(예시 파일 · 표 ⊆ Compose · Compose 키 ⊆ `install/.env.example`)이 design 결정 1·3·4와 그림에 모두 나옵니다. 설계에는 요구에 없는 일이 없습니다 | ✅ | 없음 |
| B4 | tasks와 시나리오 연결 | tasks 2.1은 시나리오 셋만 적었습니다. 「문서에 서버가 읽지 않는 이름이 있다」 · 「설명서와 Compose의 키나 기본값이 어긋난다」는 연결이 적혀 있지 않습니다. 시험으로는 둘 다 덮여 있습니다(`envExample.test.js:82`, `:91`) | ⚠️ | tasks 2.1의 괄호에 두 시나리오를 더하세요 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 05:58 · 단계 all · 모델 opus · 78초 · docs=d14f1864a94948f3 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
