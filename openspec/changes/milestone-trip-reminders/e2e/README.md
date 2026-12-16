# 프로젝트 마감과 출장 준비 회귀 시험

세 단계로 확인한다. 단위 · HTTP 시험은 2026-12-15에 임시 PostgreSQL 클러스터에서 실행했다. 화면 시험은 2026-12-17부터 로그인한 실제 Lite 화면에서 실행한다. 프로젝트 화면, 설정 › 계정, Home, 휴대폰 화면을 그대로 사용한다. 12-15의 화면 시험(MTR-01)은 구성 요소를 분리해 한 페이지에 모은 시험용 화면이었다. 사용자가 「실제 Lite 를 구현해야 한다」고 지적해 그 화면과 고정 파일(`e2e/fixtures/MilestoneTrip.vue` 등 네 개)은 삭제했다. 당시 사진(`results/01~05-*.png`)은 기록으로만 남긴다.

모델 응답, 동작 판정, 숙소 안내 페이지는 대역이다. 알림 시각은 시험 시계(`PRO_AGENDA_TEST_CLOCK=1`, 운영에는 없음)로 옮긴다. 실제 예약 · 결제 · 푸시 경로는 호출하지 않는다.

| 확인할 동작 | 시험 | 증거 |
|---|---|---|
| 모델 분류 응답 처리와 완료 되돌리기 | milestone-trip.test.js, milestone-trip-cases.json | `results/regression.txt` |
| 7일·3일 전, DST와 오전 경계 | milestone-trip.test.js, HTTP | `results/regression.txt`, `results/http.txt` |
| 수락 전·탈퇴·동시 처리·변경·완료·삭제 | milestone-trip-reminders.e2e.mjs | `results/http.txt` |
| 프로젝트 패널에서 출장 등록(종류 `trip` · 종료일) | F-MTR-01 | `results/real-01-*.png` |
| 설정 › 계정 › 약속 알림 › 내 숙소 선호 — 저장 · 나만의 기준 · 허용하지 않은 값 400 | F-MTR-02, HTTP | `results/real-02-lodging-1280.png` |
| 주인 · 수락한 참여자 모두에게 「출장 준비」 카드와 알림 표시, 출처 단추로 해당 프로젝트 열기 | F-MTR-03 | `results/real-03-home-1280.png` |
| 「숙소 알아봐 줘」 — 읽기만 수행, 조회 자료에 `lodging_preference` · `end_date` 포함 | F-MTR-04, HTTP | `results/real-04-*.png` |
| 휴대폰 390(밤) — 참여자 본인의 카드, 참여자가 수정할 수 없는 출장 줄 | F-MTR-05 | `results/real-05-*.png` |
| 「완료 · 모두의 알림 종료」 — 두 사람의 카드가 사라지고 7일 전에도 알림 0건 | F-MTR-06 | `results/real-06-*.png` |
| 받는 사람(뷰)은 방을 여는 사람(`projectFor`)과 같다 — 주인 · 수락 · 초대만 · 팀에서 빠진 참여자 | F-MTR-07 | `results/real-screen.txt` |

결과: `results/real-screen.txt`(F-MTR-01~07, 7/7, 2026-12-17 main 병합 뒤).

## 실제 화면 시험(F-MTR) 실행

자체 스택(`e2e/lib/localStack.js`)을 사용한다. 작업 트리의 BFF와 Vite를 사용하지 않는 포트에서 구동한다(BFF 8861 · Vite 5261부터). 개발 DB(:54322)에는 SQL 089가 적용돼 있어야 한다. 회사 `mtr-ui`와 계정 `pro-rt-mtr-ui-a/b@uengine.org`(정하윤 · 윤가람)는 시험 중 생성하고 시험이 끝나면 삭제한다.

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run milestone-trip-reminders -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/milestone-trip-reminders.spec.js
```

2026-12-17에 이 맥의 공용 `node_modules`에서 일부 패키지가 누락된 것을 확인했다. 누락된 패키지는 루트의 `utif` · `pako` · `@a2ui/*`와 서버의 `word-extractor` · `cfb` · `@xterm/headless`다. 이에 루트 `node_modules`가 해당 패키지가 있는 목록을 가리키도록 설정했다. 서버에서 누락된 패키지는 별도 폴더를 `NODE_PATH`로 지정해 제공했다. 코드는 수정하지 않았다.

## 단위 · HTTP 재현(임시 클러스터)

루트, server, e2e 의존성과 PostgreSQL 실행 파일이 있는 작업 트리에서 실행한다. 일반 서버의 설정 파일을 두지 않는다. 아래 명령은 임시 클러스터만 생성하고 중지한다. PG_BIN은 initdb가 들어 있는 디렉터리다. 기존 테스트에서 임의 포트를 선택하는 부분은 시험용 선점 범위에 맞게 제한한다.

```bash
set -eu
w=$(mktemp -d /tmp/mtr.XXXXXX)
export PATH="$PG_BIN:$PATH"
fixture_env() {
  env -i PATH="$PATH" HOME="$w" PGPT_ROOT="$w" PRO_DB_HOST="$w" PRO_DB_PORT=19511 \
    PRO_TENANT_ID=fixture PRO_TENANT_HOSTS=elsewhere.localhost=elsewhere \
    SERVICE_ROLE_KEY=fixture PRO_SUPABASE_URL=http://127.0.0.1:19519 "$@"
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
fixture_env createdb -U postgres -h "$w" -p 19511 http_test
fixture_env PRO_DB_NAME=http_test node server/test/milestone-trip-reminders.e2e.mjs
```

`milestone-trip-reminders.e2e.mjs`의 `--screen`은 삭제한 시험용 화면에 사용하던 대역 서버다. 현재는 사용하지 않는다.
