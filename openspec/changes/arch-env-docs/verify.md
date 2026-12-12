# 검증 — arch-env-docs (2026-12-13 05:53 · 단계 A+B)

## 요약
proposal · 스펙 델타(`install-settings` ADDED 1) · design · tasks를 읽었습니다. 실제 파일도 대조했습니다: `server/test/envExample.test.js` · `install/docker-compose.yml` · `install/README.md` · `install/install.sh` · `server/lib/*`. 요구와 구현은 맞물리고, Compose 기본값도 코드 기본값과 같습니다(1024 · 20 · 50 · 200 · 2 · 10 · 900000). 가장 큰 지적은 design.md가 저장소의 ADR 형식(classDiagram · sequenceDiagram · 머리말 상태값 · 필수 절)을 지키지 않는다는 점입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙 범위의 차이 | proposal 「What Changes」는 코드의 `PRO_*` 전체를 docker-compose와도 대조해 「빠진 것 모두」 넣는다고 합니다. 그런데 스펙 · design 결정 3은 Compose가 「설명서 표에 적은 것만」 넘기고 나머지는 override로 넣는다고 합니다 | ⚠️ | proposal 문장을 스펙에 맞게 좁히거나, 「위임 판단: Compose는 표에 적은 것만」을 proposal에 한 줄로 적기 |
| A1 | 숫자 · 기본값 일치 | 스펙에는 「208개 없었다」, design에는 191개 문서화 + 허용 목록 17 = 208, tasks 1.1과도 같습니다. Compose 기본값은 `artifactsZipJobs.js:36-39` · `fileSend.js:31-35` · `agentBrowser.js:1241`과 같습니다 | ✅ | — |
| A2 | 시나리오가 없는 단언 | 스펙 본문의 「`.env.example` · Compose의 `PRO_` 이름은 코드가 읽는 이름이어야 한다(오타 · 낡은 이름)」와 「표의 `.env` 키가 Compose 키와 이어져야 한다」에는 시나리오가 없습니다. 시험 단언 (다)와 (라)의 키 어긋남이 여기에 해당합니다 | ⚠️ | 「`.env.example`에 오타 이름이 있다 → 실패」, 「표의 `.env` 키와 Compose 키가 다르다 → 실패」 시나리오 두 개를 더하고 tasks 2.1에 연결하기 |
| A2 | 주 흐름 · 실패 · 허용 목록 낡음 | 시나리오 4개: 빠짐 → 실패, 허용 목록과 낡음 감지, Compose로 바꾸기 · 기본값, install/.env.example에 키가 없을 때 | ✅ | — |
| A3 | 비밀값 「값 없이」를 시험이 강제하지 않음 | 스펙은 「비밀값은 값 없이 이름과 「설정 필요」만」이라고 정합니다. 그런데 `server/.env.example:158`에 `PRO_CRON_SECRET=change-me`가 있고, 시험은 값이 있는지 보지 않습니다 | ⚠️ | 원래 있던 자리표시값이면 스펙 문구를 「실제 비밀값을 싣지 않는다」로 다듬거나, 예외로 명시하기 |
| A3 | 보안 · 운영 문서 | 시험 전용 주소 17개는 까닭과 함께 문서에서 뺐습니다(`envExample.test.js:44-62`). override 파일은 `install/.gitignore:6`에 있습니다. k8s Deployment 목록은 design 「범위 밖」에 까닭과 함께 적혀 있습니다 | ✅ | — |
| A4 | 기존 스펙과 충돌 없음 | `chat-artifacts` 스펙의 `PRO_ARTIFACTS_ZIP_*` 기본값(1024 · 2048 · 15 · 20)과 `chat-to-project`의 `PRO_FILE_SEND_*`가 README 표 · Compose 기본값과 같습니다. 같은 이름의 `install-settings` 스펙은 없어서 새 기능으로 ADDED가 맞습니다 | ✅ | — |
| A4 | 스펙에 파일 경로 | config rules specs의 「파일 경로 · 모듈 경로를 쓰지 않는다」에 걸립니다. 시나리오에 `server/lib/agentBrowser.js` · `server/test/envExample.test.js`가 있습니다. 다만 기존 스펙 28개도 `server/lib|test/`를 씁니다(관행) | ⚠️ | 시나리오는 「그 이름을 읽는 서버 파일」 · 「설정 문서 대조 시험」처럼 추상화하기. 운영자 산출물(`.env.example` · `install/docker-compose.yml`)은 그대로 둬도 됩니다 |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에는 이 change 하나뿐입니다 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 재사용 · 중복 구현 없음 | 제품 코드에 새 모듈이 없습니다. 시험은 기존 `node --test test/*.test.js` 묶음에 들어갑니다. 비슷한 개별 단언(`server/test/llm-json-fence.test.js:75-78`의 `LLM_ODDS_MODEL`)은 있지만, 새 시험은 그 일반화이고 제품 기능을 두 번 구현한 것이 아닙니다 | ✅ | — |
| B1 | override 장치 | `install.sh:18-19`는 `cd "$HERE"` 뒤 `-f` 없이 `docker compose`를 부릅니다(`:85`). 그래서 Compose 기본 동작인 override 파일을 다시 쓰는 것이 맞습니다 | ✅ | — |
| B2 | 기본값이 다섯 곳에 겹침 | 기본값이 코드 · `server/.env.example` · README 표 · Compose `${KEY:-기본}` · `install/.env.example`에 있습니다. 시험은 이름만 대조하고 값이 같은지는 보지 않습니다. 스펙의 「Compose 기본값 = 코드 기본값」은 한 번의 `compose config` 확인으로만 뒷받침됩니다 | ⚠️ | design Risks에 표류 위험을 적거나, 적어도 Compose 기본값과 README 표 기본값이 같은지 보는 단언 추가 검토 |
| B2 | 기존 계약 · 동작 | 새로 넘기는 값은 코드 기본값과 같고(`setting()`은 빈 값 · 0을 기본값으로 처리), 서버 코드는 바뀌지 않았습니다 | ✅ | — |
| B3 | ADR 형식 위반 | config 「classDiagram과 sequenceDiagram은 반드시 둔다」와 schema(머리말 상태 = 제안/채택/대체됨/폐기 · 결정 기록 D-MMDD-NN · Goals/Non-Goals · Risks/Trade-offs · 결과)에 어긋납니다. design.md에는 flowchart 하나만 있고, 상태가 「구현」이며, PR이 `#NNN`이고, Goals · Risks · 결과 절이 없습니다 | ❌ | classDiagram(시험 · 입력 파일 다섯 개 · 허용 목록)과 sequenceDiagram(`node --test` → 이름 모으기 → 네 단언, `alt` 실패)을 더하기. 상태값 · 빠진 절 · PR 번호 채우기 |
| B3 | 「배포 변화 없음」 | Compose 서버 환경에 값 20개가 더해졌지만, 기본값이 코드와 같아 동작에는 변화가 없습니다. 이 사실이 적혀 있습니다 | ✅ | — |
| B3 | 뜻을 정규식으로 읽는가 | 정규식은 환경 변수 이름 · YAML · 표 줄 같은 구조에만 씁니다(`envExample.test.js:14,40,95,97,104`). 사람 말의 뜻을 판정하지 않습니다. 공개 저장소에 비밀값 · 고객 정보도 없습니다 | ✅ | — |
| B3 | 여러 사용자 · 여러 대 절 | design 「재사용 · 여러 사용자 · 여러 대」: 설정은 서버마다 읽고, 문서만 바뀝니다 | ✅ | — |
| B4 | 설계와 요구의 일치 | design 결정 1~4는 스펙 본문 · 시나리오와 하나씩 맞물립니다. 시험의 네 단언(가)~(라)가 스펙 SHALL 셋을 덮습니다. tasks 2.1 · 2.2가 시나리오 4개를 연결합니다(A2의 빠진 두 시나리오 제외) | ✅ | — |

## 고칠 것
1. design.md를 저장소 ADR 형식에 맞춥니다(B3).
   - 필수 그림: Mermaid classDiagram과 sequenceDiagram(실패 길은 `alt`).
   - 머리말: 상태값을 「채택」 등 허용 값으로 바꾸고, 결정 기록(D-MMDD-NN 또는 작업 보드 위임 판단)과 PR 번호를 채웁니다.
   - 빠진 절: Goals / Non-Goals · Risks / Trade-offs · 결과.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-13 05:53 · 단계 all · 모델 opus · 96초 · docs=9a8db066319b783c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
