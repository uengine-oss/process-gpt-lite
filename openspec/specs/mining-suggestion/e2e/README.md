# mining-suggestion — 시험과 증거(2026-12-04 「새로 발견」 · 프로젝트에서 말로 보내기)

```bash
cd server && node --test test/projectMining.test.js                                                                    # MN-U-01~20(모델 · DB 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/projectMining.integration.test.js  # MN-I-01~06(로컬 DB · 그래프 대역)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-mining.spec.js                     # F-PJM-01 · 02(자기 스택, 지도는 ?mock=fresh, 카드는 심어 둠)
```

| 스펙 시나리오 | 시험 |
|---|---|
| 프로젝트에서 보낸 프로세스가 새로 발견으로 표시된다 | F-PJM-01(results/pjm01-desk-new.png · pjm01-phone-new.png) · MN-U-07 · MN-I-05 |
| 열어 본 프로세스는 다음 방문에 표시되지 않는다 | F-PJM-01(results/pjm01-desk-opened.png) · MN-U-08 |
| 14일이 지났다 | MN-U-07 · MN-I-05 |
| 프로젝트 내용을 지도로 보낸다 | MN-U-09 · MN-U-19 · MN-I-03 · MN-I-06 · F-PJM-02(results/pjm02-desk-card.png · pjm02-phone-card.png) |
| 보낸 프로세스는 채택 전에 아무것도 하지 않는다 | MN-U-12 · MN-I-06 |
| 「새로 발견」에 나오지 않을 때의 카드 | MN-U-19 · F-PJM-02(results/pjm02-desk-card-map.png) |
| 관리자가 내린 프로세스는 되살리지 않는다 · 하루에 보낼 수 있는 새 프로세스는 5개다 | MN-U-13 · MN-I-06 |
| 잇달아 두 번 보낸다 | MN-U-19 |
| 다시 보낸다 · 채택된 뒤에 보낸다 | MN-I-04 |
| 보낼 수 없는 경우 | MN-U-10 · MN-U-11 |
| 메인 대화에서는 보내기 도구를 제공하지 않는다 | MN-U-18 |

프로젝트에서 한 일을 단계로 기록하는 부분(스펙 `handover-recording`)의 시험은 MN-U-01~06 · MN-U-14~17 · MN-U-20 · MN-I-01 · 02다.
