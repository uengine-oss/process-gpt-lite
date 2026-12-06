# 프로젝트 · 대화 지우기 — 시험 증거

## 실행

```bash
cd server && node --test test/roomTrash.test.js                                     # RT-01~05 (모델 · DB 없음)
cd server && node --test --test-concurrency=1 test/roomTrash.integration.test.js    # RT-I-01~10 (개발 DB · 실제 라우트)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-thread-delete.spec.js tests/feature/thread-to-project.spec.js   # F-PD-01~06 (자기 스택: 회사 thread-delete-ui 의 BFF + Vite, 모델 없음) · 회귀 F-TM-01~10
```

실행 환경: 맥 개발 PC, 로컬 Supabase(127.0.0.1:54322), Playwright Chromium. 시험 계정 `pro-rt-thread-delete-ui-*@uengine.org`, 사람 · 회사는 지어낸 것(정하윤, 가나정밀).

## 스펙 시나리오 ↔ 시험

| 시나리오 | 시험 |
|---|---|
| F-PD-01 넓은 화면의 「…」 · 취소하면 그대로 · 되돌리기 | F-PD-01 |
| F-PD-03 휴대폰에서 대화를 길게 누르기 · 확인 창의 메시지 수 · 대화 지우기 · 되돌리기 | F-PD-03 · RT-I-04 · RT-I-05 |
| F-PD-04 예약 작업 대화에는 메뉴가 없다 · 예약 작업이 결과를 쓰는 프로젝트 | F-PD-04 · RT-I-03 |
| F-PD-02 열어 둔 프로젝트 지우기 · 휴지통 · 영구 삭제 | F-PD-02 · RT-I-01 · RT-I-07 |
| RT-I-06 지울 수 없는 대화 | RT-I-06 · RT-02 |
| F-PD-05 휴지통(최근 것부터) | F-PD-05 · RT-03 |
| RT-I-09 옮겨 온 대화 | RT-I-09 |
| F-PD-06 함께하는 프로젝트의 메뉴에는 「삭제」가 없다 · 함께하던 프로젝트에서 나가기 | F-PD-06 · RT-06 |

## 결과 (2026-12-05)

- 단위 RT-01~05: 5/5 통과
- 통합 RT-I-01~10: 10/10 통과
- Playwright F-PD-01~05: 5/5 통과(자기 스택, 맥 부하 load 30~110 속에서 두 번)
- 화면: `results/*.png` — 넓은 화면의 메뉴 · 확인 창 · 알림, 휴지통 · 영구 삭제 확인, 휴대폰의 아래 메뉴 · 확인 창 · 알림, 예약 작업 거절(어두운), 휴대폰 휴지통(어두운)

## 다시 돌림 (2026-12-05 오후, main 병합 뒤 · 둘째 커밋의 CSS 포함)

- 단위 RT-01~05: 5/5 통과(관련 단위 `chatThreadList` · `conversations` · `i18n-dictionary` 와 함께 21/21)
- 통합 RT-I-01~10: 10/10 통과
- Playwright `project-thread-delete.spec.js` + `thread-to-project.spec.js`: 15/15 통과(F-PD-01~05 · F-TM-01~10, 2.4분, load 8~10). `results/*.png` 는 이 실행에서 다시 찍은 것이다.
- 그 전 실행에서 F-TM-10 이 한 번 실패했다. 길게 누르기의 터치 신호 하나가 브라우저에서 908초 동안 답하지 않아 시험 시간을 넘긴 것으로, 단독 재실행 · 전체 재실행에서 모두 통과했다.

## 함께하는 프로젝트는 주인만 지운다 (2026-12-06, PR #220 · main 의 #216 프로젝트 함께 쓰기와 함께)

다른 사람이 주인이고 내가 함께하는 프로젝트의 줄에도 「삭제」가 보였지만, 서버는 본인 프로젝트만 지우므로 누르면 「찾을 수 없음」 오류가 났다. 이제 그 줄의 메뉴에는 「삭제」 대신 「프로젝트에서 나가기」가 있고, 확인 창을 거쳐 #216 의 나가기 길(`DELETE /threads/:id/members/:나`)로 나간다. 새 서버 API 는 없다.

- 단위 RT-01~06: 6/6 통과(`i18n-dictionary` 와 함께 9/9) — RT-06 은 나가기 확인 창 · 나온 뒤 알림의 말
- Playwright `project-thread-delete.spec.js`: 6/6 통과(F-PD-01~06, 49초, load 6~24), 회귀 `thread-to-project.spec.js` 10/10(F-TM-01~10 — 같은 행 메뉴를 쓰는 대화 목록, 1.9분)
- 화면: `results/f-pd-06-*.png` — 휴대폰의 아래 메뉴(「프로젝트에서 나가기」만) · 확인 창, 넓은 화면의 「…」 메뉴 · 확인 창 · 나온 뒤 입력창 위 알림
