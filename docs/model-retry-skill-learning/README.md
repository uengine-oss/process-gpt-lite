# 글 추출 실패에서 배운 절차를 내 스킬로 저장하기

설정 → 스킬 → **글에서 항목 추출하기**를 연다. 권한이 없으면 이 항목은 보이지 않는다.

1. 핵심 문장, 할 일, 결정 사항 중 하나를 고른다. 개인정보와 비밀값을 제거한 글을 최대 4,000자까지 입력한다.
2. 기본은 로컬만 사용한다. 이번 글 전체를 외부 모델에 전달해도 될 때만 체크한다. 모델 사용료가 들 수 있다.
3. 추출 결과와 모델별 검증 내역을 확인한다. 전환 후 성공하면 실제 사용한 절차를 읽고 **승인하고 내 스킬에 저장** 또는 **저장 안 함**을 누른다. 화면을 닫아도 자동 승인되지 않는다.
4. 같은 유형으로 새 글을 넣으면 승인한 절차로 로컬부터 시작한다. 다른 사용자의 절차나 공유·변경·삭제한 스킬은 자동으로 적용하지 않는다.

## 설치 조건

기본은 꺼짐이다. 서버의 기존 비공개 스킬 저장소와 모델 게이트웨이가 필요하다. SQL 087은 BFF 전용 실행 기록을 추가한다. 별도 운영 변경 없이 시험할 때는 아래 격리 시험만 사용한다.

`PRO_MODEL_RETRY_POLICY`는 BFF 프로세스에 주입하는 JSON 배열이다. 아래는 형식 설명용 가상 값이다.

```json
[{"tenant":"demo","user":"demo-user","external":true,"limit":4,"budget":6000,"models":[
  {"id":"local","local":true,"maxCost":0},
  {"id":"haiku","local":false,"maxCost":1000},
  {"id":"sonnet","local":false,"maxCost":2000},
  {"id":"opus","local":false,"maxCost":3000}
]}]
```

- 회사와 사용자별로 정확히 한 행을 둔다. 모델은 로컬 프렌티스, Claude Haiku, Sonnet, Opus 순서다. 모델 ID는 관리자가 검증한 게이트웨이 별칭이다. 첫 별칭은 내부 전용이어야 한다. 게이트웨이에서 다른 모델로 자동 전환하거나 요청을 재시도하지 않도록 보장할 수 없으면 켜지 않는다.
- 각 모델의 `maxCost`는 전체 요청 한 번의 보장된 최대 비용이다. 입력과 지시문, 최대 출력 1,024토큰을 포함한다. `budget`은 한 실행의 한도다. 둘 다 백만분의 1달러 단위 정수이며 실측 청구액이 아니다. 상한을 보장할 수 없으면 그 단계부터 비워 둔다. 누락 단계는 건너뛰지 않는다.
- 기존 게이트웨이 권한과 한도도 적용된다. 최초 키 생성이나 초과 사용 풀로의 전환은 이 경로에서 지원하지 않는다. 입력의 민감도는 자동 판정하지 않는다. 원문 전송이 제한된 사용자에게는 외부 단계를 허용하지 않는다.
- 모델은 내용의 관련성을 판단한다. 서버는 형식과 원문 일치를 검사하며 의미상 정확성은 보장하지 않는다. 일반 채팅이나 전송·예약·결제 작업을 자동으로 반복하지 않는다.

## 로컬 회귀와 영상

Node 24.5 이상, 루트와 server 및 e2e 패키지, Playwright Chromium이 필요하다. 실제 설정 모듈을 로드하지 않는다. 화면 시험은 기존 공용 회귀 실행기의 초기화·정리 절차를 거치지 않는 전용 설정으로 실행한다.

```sh
node --test --test-reporter=spec server/test/model-retry*.test.js server/test/model-retry.e2e.mjs
RETRY_DEMO=1 ~/.claude/tools/lite/reclock.sh run model-retry-skill-learning -- e2e/node_modules/.bin/playwright test -c e2e/model-retry.config.js
RECLOCK_LOCK=render ~/.claude/tools/lite/reclock.sh run model-retry-skill-learning -- python3 docs/model-retry-skill-learning/render.py
```

화면 시험은 19521, HTTP는 19520을 사용한다. macOS의 한국어 음성 Yuna와 Pillow, FFmpeg로 만든 영상은 `e2e/reports/model-retry-videos/`에 둔다.
