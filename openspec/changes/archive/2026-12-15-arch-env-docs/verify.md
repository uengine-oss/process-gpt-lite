# 검증 — arch-env-docs (2026-12-13 06:25 · 단계 A+B)

## 요약
proposal · 스펙 델타 `install-settings`(ADDED 1) · design · tasks를 읽었습니다. 시험 `server/test/envExample.test.js` · `install/`(README · docker-compose.yml · .env.example · .gitignore · install.sh)과도 맞춰 보았습니다. 요구, 설계, 시험이 서로 맞고 기존 스펙과 부딪치는 곳도 없습니다. 다만 두 요구는 시험이 확인하지 않습니다. 하나는 「한 줄 한국어 설명」이고, 다른 하나는 「Compose 기본값 = 서버 코드 기본값」입니다. 지금은 리뷰가 지켜야 합니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타의 말이 같음 | proposal 「What Changes」 · 「위임 판단」(기준 `.env.example`, 표에 있는 것만 Compose로 넘김, 나머지는 override, 시험 전용 주소는 시험 안에)이 델타 요구 본문과 같음 | ✅ | — |
| A1 | 「PRO_X=기본값」과 비밀값 「값 없이」 | 델타 본문에서 비밀값 · `PRO_CRON_SECRET=change-me`를 따로 예외로 둠. 시험은 `PRO_X=` 꼴만 확인하므로 두 요구가 부딪치지 않음 | ✅ | — |
| A2 | 시나리오 6개와 관찰 결과 | 빠짐 · 허용 목록 낡음 · 오타 · 표↔Compose 어긋남 · Compose 키 빠짐 · `.env`로 한도 바꾸기마다 실패 메시지나 값이 정해져 있음. 시험 4개가 각각을 다룸(`envExample.test.js:64-119`) | ✅ | — |
| A2 | 「한 줄 한국어 설명」은 시험이 확인하지 않음 | 델타 본문은 SHALL인데 시험은 `PRO_X=`만 셈(`assigned()`). 이를 다루는 시나리오도 없음 | ⚠️ | 리뷰가 지킨다는 것을 design Risks에 한 줄로 적거나, 설명 칸이 비면 실패하게 할 것 |
| A2 | 「Compose 새 기본값 = 서버 기본값」은 시험하지 않음 | 델타 「Compose가 새로 넘기는 값의 기본값은 서버의 기본값과 같다」. design Risks에 「코드 기본값은 글자로 읽기 어려워 견주지 않음」이라는 까닭이 적혀 있음. `docker compose config` 확인은 한 번뿐임(tasks 2.2) | ⚠️ | 위임 판단으로 받아들일 수 있음. 「기본값을 바꾸는 PR은 다섯 곳을 고친다」를 설명서에 둔 것으로 충분 |
| A3 | 비밀값 · 공개 저장소 | `server/.env.example`의 KEY · TOKEN · SECRET 꼴 줄에 실제 비밀값이 없음(`PRO_CRON_SECRET=change-me`는 원래 있던 자리표시값). 운영에서 바꾸면 위험한 시험 전용 주소 17개는 문서에 싣지 않고 까닭과 함께 시험 안에 둠 | ✅ | — |
| A3 | 운영 설정 · 문서 | `install/README.md:318-332` 「그 밖의 서버 설정」 절 · override 안내가 있고, `install/.gitignore:6`에 override 파일이 있음. `install.sh:19`가 `cd "$HERE"` 뒤 `-f` 없이 compose를 불러 override를 실제로 읽음 | ✅ | — |
| A3 | 스펙 형식(config rules 「specs」) | 요구 본문에 파일 경로(`server/.env.example` · `install/README.md`)와 지난 시점의 숫자(「208개」 · V-44 경위)가 있음. 운영자가 보는 설정 파일이라 계약으로 볼 여지는 있음 | ⚠️ | 경위와 숫자는 design으로 옮기고, 스펙은 「서버 설정 예시 파일」 같은 이름으로 쓸 것 |
| A4 | 기존 스펙과 기본값 맞음 | `chat-artifacts` 「모두 내려받기」 요구의 `PRO_ARTIFACTS_ZIP_MAX_MB` 1024 · `PRO_ARTIFACTS_ZIP_QUEUE` 20, `agent-browser` 넘겨주기 요구의 `PRO_HANDBACK_BUSY_MS`(코드 `agentBrowser.js:1241` 15분 = 900000)가 델타 시나리오 · Compose · README 값과 같음 | ✅ | — |
| A4 | 중복 · 충돌 | `install-settings`는 새 capability임. 설치 설정 문서를 정한 기존 스펙은 없음(`install-nudge`는 앱 설치 안내라 관계없음). MODIFIED 델타 없음 | ✅ | — |
| A5 | 열린 다른 change | archive를 빼면 열린 change 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 재사용 | 새 모듈 없이 기존 `node --test test/*.test.js` 묶음에 시험 하나를 더함. `.env.example`을 대조하는 기존 시험(`folderDrop` · `championFolders` · `llm-json-fence`)은 다른 목적임(파일 이름 예외 처리). Compose override는 Compose의 기본 동작이라 새 장치가 아님 | ✅ | — |
| B2 | 같은 기본값을 다섯 곳에 둠 | design Risks에 코드 · `server/.env.example` · README 표 · Compose · `install/.env.example`의 겹침과 시험이 견주는 범위(표↔Compose만)가 까닭과 함께 적혀 있음 | ⚠️ | 위임 판단으로 받아들일 수 있음 |
| B2 | 기존 계약 | 서버 코드 · SQL · k8s 변경 없음. Compose에 더한 21개의 기본값이 코드와 같아(예: `docker-compose.yml:388` · `:435`) 동작이 그대로임 | ✅ | — |
| B3 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · 결정마다 「고르지 않은 안」 · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음 | ✅ | — |
| B3 | 사람 말의 뜻을 정규식으로 읽지 않음 | 시험의 정규식은 `PRO_` 이름, Markdown 표 꼴, Compose `${KEY:-기본}` 같은 파일 형식만 읽음. 사람 말 · 답 · 오류의 뜻을 판정하지 않음 | ✅ | — |
| B3 | 여러 사용자 · 여러 대 | 설정은 서버마다 프로세스 환경에서 읽음. 한도는 「서버마다」 셈. 상태를 새로 두지 않음(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| B3 | 새 설정 값의 문서화 원칙 | 이 change가 그 원칙(U3)을 시험으로 강제함 | ✅ | — |
| B4 | 설계와 요구가 맞음 | Decisions 1~4가 델타 본문의 문장마다 대응하고, sequenceDiagram의 실패 갈래가 시나리오 5개와 같음. Non-Goals(k8s Deployment · vite · 스크립트)는 델타의 「시험 · 개발 스크립트는 대상 아님」과 맞음 | ✅ | — |
| B4 | 숫자 맞춤 | Context에서 Compose 키 49개가 빠졌다고 했는데 결과에서는 50개를 더했다고 함. 병합으로 `PRO_TYPE_STALE_MS`가 더해진 것으로 설명이 됨. 코드 이름 353→365도 결과 절에 경위가 있음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 06:25 · 단계 all · 모델 opus · 69초 · docs=536547d0ddfbc67b · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
