# mining-suggestion — 시험과 증거(2026-12-04 「새로 발견」 · 프로젝트에서 말로 보내기)

```bash
cd server && node --test test/projectMining.test.js                                                                    # MN-U-01~11(모델 · DB 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/projectMining.integration.test.js  # MN-I-01~05(로컬 DB · 그래프 대역)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-mining.spec.js                     # F-MN-01 · 02(자기 스택, 지도는 ?mock=fresh, 카드는 심어 둠)
```

| 스펙 시나리오 | 시험 |
|---|---|
| 프로젝트에서 보낸 프로세스가 새로 발견으로 보인다 | F-MN-01(results/mn01-desk-new.png · mn01-phone-new.png) · MN-U-07 · MN-I-05 |
| 연 프로세스는 다음 방문에 표시가 없다 | F-MN-01(results/mn01-desk-opened.png) · MN-U-08 |
| 14일이 지났다 | MN-U-07 · MN-I-05 |
| 프로젝트 내용을 지도로 보낸다 | MN-U-09 · MN-I-03 · F-MN-02(results/mn02-desk-card.png · mn02-phone-card.png) |
| 다시 보낸다 · 채택된 뒤에 보낸다 | MN-I-04 |
| 보낼 수 없는 때 | MN-U-10 · MN-U-11 |

프로젝트에서 한 일을 단계로 남기는 쪽(스펙 `handover-recording`)은 MN-U-01~06 · MN-I-01 · 02 다.
