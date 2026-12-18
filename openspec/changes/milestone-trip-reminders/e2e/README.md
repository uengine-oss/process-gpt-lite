# 프로젝트 마일스톤의 알림과 준비 회귀 시험

세 단계로 확인한다. 단위 · HTTP 시험은 2026-12-15에 임시 PostgreSQL 클러스터에서 실행했다. 화면 시험은 2026-12-17부터 로그인한 실제 Lite 화면에서 실행한다. 프로젝트 화면, 설정 › 계정, Home, 휴대폰 화면을 그대로 사용한다. 12-15의 화면 시험(MTR-01)은 구성 요소를 분리해 한 페이지에 모은 시험용 화면이었다. 사용자가 「실제 Lite 를 구현해야 한다」고 지적해 그 화면과 고정 파일(`e2e/fixtures/MilestoneTrip.vue` 등 네 개)은 삭제했다. 당시 사진(`results/01~05-*.png`)은 기록으로만 남긴다.

모델 응답(마일스톤마다 준비 판단 · 알아보기), 동작 판정, 숙소 안내 페이지는 대역이다. 대역 모델은 시험에서 제공한 제목마다 정해 둔 준비 항목을 응답한다(제품 코드는 제목을 읽지 않는다). 12-17 피드백(「이게 이 출장에만 특화되면 안되고 일반화 되어서 적용되어야함」)에 따라 출장 외에 납품 · 발표 사례를 넣었다. 알림 시각으로 시험 시계(`PRO_AGENDA_TEST_CLOCK=1`, 운영에는 없음)를 옮긴다. 실제 예약 · 결제 · 푸시 경로는 호출하지 않는다.

| 확인할 동작 | 시험 | 증거 |
|---|---|---|
| 모델 분류 응답 처리와 완료 되돌리기 · 준비 판단 답의 꼴(항목 수 · 글자 수 · 스킬에 있는 기준 주제만) | milestone-trip.test.js, milestone-trip-cases.json | `results/regression.txt` |
| 출장 · 납품 · 발표가 각자의 준비 — 한 번만 판단, 이름이 바뀌면 다시, 날짜만 바뀌면 그대로, 판단 실패는 10분 뒤 | milestone-trip-reminders.e2e.mjs | `results/http.txt` |
| 메일 · 대화방 출장 준비(기존 경로) 그대로 | agenda-trip.integration.test.js | `results/agenda-trip-integration.txt` |
| 7일·3일 전, DST와 오전 경계 | milestone-trip.test.js, HTTP | `results/regression.txt`, `results/http.txt` |
| 수락 전·탈퇴·동시 처리·변경·완료·삭제 | milestone-trip-reminders.e2e.mjs | `results/http.txt` |
| 프로젝트 패널에서 출장 · 납품(마감) · 발표 등록 — 종류는 일정 · 마감뿐 | F-MTR-01 | `results/real-01-*.png` |
| 설정 › 계정 › 약속 알림 — 켜기 · 시작 전 알림뿐, 준비 기준을 정하는 칸도 API(`/agenda/prep-prefs` 404)도 없음 | F-MTR-02, HTTP | `results/real-02-settings-1280.png` |
| 주인 · 수락한 참여자 모두에게 「출장 준비」 · 「납품 준비」 · 「발표 준비」 카드와 알림, 알아볼 것이 없는 발표 카드에는 단추 없음, 알림 표시는 종류와 상관없이 「준비」, 출처 단추로 프로젝트 열기 | F-MTR-03 | `results/real-03-home-*.png` |
| 「숙소 알아봐 줘」 — 읽기만 수행, 조회 자료에 찾을 것(`look_for`, 모델이 상식 조건을 적음) · `end_date`, 사람의 기준은 없음 | F-MTR-04, HTTP | `results/real-04-*.png` |
| 휴대폰 390(밤) — 참여자 본인의 카드 셋, 참여자가 수정할 수 없는 줄 | F-MTR-05 | `results/real-05-*.png` |
| 출장을 「완료 · 모두의 알림 종료」 — 그 카드만 사라지고 7일 전에도 알림 0건 | F-MTR-06 | `results/real-06-*.png` |
| 받는 사람(뷰)은 방을 여는 사람(`projectFor`)과 같다 — 주인 · 수락 · 초대만 · 팀에서 빠진 참여자 | F-MTR-07 | `results/real-screen.txt` |

결과: `results/real-screen.txt`(F-MTR-01~07, 2026-12-17 밤 설정 없이 상식으로 바꾼 뒤).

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
