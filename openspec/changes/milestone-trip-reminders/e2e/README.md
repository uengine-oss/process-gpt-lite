# 프로젝트 마감과 출장 준비 회귀 시험

실행일은 2026-12-15이다. macOS, Node 25, PostgreSQL 전용 소켓, Vite 8, Chromium을 썼다. 화면은 Lite의 실제 패널·설정·홈 컴포넌트를 한 페이지에 배치한 시험용 화면이다. 인증, 메일 계정, 모델 응답, 알림 전달과 브라우저 조회는 가상 환경에서 처리한다. 실제 예약·결제 경로를 호출하지 않는다.

| 확인할 동작 | 시험 |
|---|---|
| 모델 분류 응답 처리와 완료 되돌리기 | milestone-trip.test.js, milestone-trip-cases.json |
| 7일·3일 전, DST와 오전 경계 | milestone-trip.test.js, HTTP |
| 수락 전·탈퇴·동시 처리·변경·완료·삭제 | milestone-trip-reminders.e2e.mjs |
| 회사와 계정별 숙소 기준, 조회 자료와 읽기 전용 옵션 | HTTP, MTR-01 |
| 출장 입력, 기준 저장·수정·삭제, 조회 결과, 완료와 좁은 화면 | MTR-01 |

## 재현

루트, server, e2e 의존성과 로컬 Chromium, PostgreSQL 실행 파일이 있는 전용 작업 트리에서 실행한다. 일반 서버의 설정 파일을 두지 않는다. 아래 명령은 임시 클러스터만 만들고 멈춘다. PG_BIN은 initdb가 들어 있는 디렉터리다. 기존 테스트가 임의 포트를 고르는 부분은 시험용 선점 범위에 맞게 제한한다.

```bash
set -eu
w=$(mktemp -d /tmp/mtr.XXXXXX)
lock="$HOME/.claude/tools/lite/reclock.sh"
export PATH="$PG_BIN:$PATH"
fixture_env() {
  env -i PATH="$PATH" HOME="$w" PGPT_ROOT="$w" PRO_DB_HOST="$w" PRO_DB_PORT=19511 \
    PRO_TENANT_ID=fixture PRO_TENANT_HOSTS=elsewhere.localhost=elsewhere \
    SERVICE_ROLE_KEY=fixture PRO_SUPABASE_URL=http://127.0.0.1:19519 \
    PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" "$@"
}
fixture_env initdb -U postgres -A trust -E UTF8 --locale=C -D "$w/db"
fixture_env pg_ctl -D "$w/db" -l "$w/pg.log" -o "-p 19511 -k $w -h ''" start
trap 'fixture_env pg_ctl -D "$w/db" stop' EXIT
fixture_env psql -U postgres -h "$w" -p 19511 -c 'create role authenticated; create role anon; create table pro_mail_accounts(user_id uuid,provider text)'
cat > "$w/ports.cjs" <<'JS'
let next = 19513
const net = require('node:net'), listen = net.Server.prototype.listen
net.Server.prototype.listen = function(port, ...args) {
  if (port === 0) port = next++
  if (typeof port === 'number' && (port < 19510 || port > 19519)) throw Error('test port')
  return listen.call(this, port, ...args)
}
JS
fixture_env node --require "$w/ports.cjs" --test --test-concurrency=1 server/test/{agenda,agenda-trip,agenda-read,agenda-review,agenda-review2,agenda-nosql,projectMilestones,milestone-trip}.test.js
for db in http_test screen_test; do
  fixture_env createdb -U postgres -h "$w" -p 19511 "$db"
done
fixture_env PRO_DB_NAME=http_test node server/test/milestone-trip-reminders.e2e.mjs
fixture_env node e2e/fixtures/milestone-build.mjs
fixture_env PRO_DB_NAME=screen_test node server/test/milestone-trip-reminders.e2e.mjs --screen >"$w/screen.log" 2>&1 &
until grep -q READY "$w/screen.log"; do sleep 1; done
fixture_env MTR_SHOTS="$w/shots" "$lock" run milestone-trip-reminders -- node e2e/node_modules/@playwright/test/cli.js test --config e2e/fixtures/milestone.config.js
```

화면 서버는 시험 후 해당 실행의 Node 프로세스에 SIGTERM을 보내 종료한다. 원본 녹화는 임시 폴더의 playwright 아래에 있다. 데모는 재인코딩하지 않은 WebM이다. 설명 영상 렌더링에는 RECLOCK_LOCK=render를 지정했다. 루트와 서버에 이미 연결돼 있던 의존성 중 빠진 패키지는 별도 임시 디렉터리에 잠금 파일 기준으로 오프라인 설치해 사용했다.
