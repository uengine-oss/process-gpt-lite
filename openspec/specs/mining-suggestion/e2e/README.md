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

## 「마이닝」을 회사 프로세스 지도에 흡수 · 원천 필터(2026-12-09 change `mining-admin-project-cases`, 승인 요청 A-1207-08 · PO 검수 피드백 두 번 — D-1209-03)

```bash
cd server && node --test test/mapSources.test.js                                                                    # MAP-U-01~10(모델 · DB · 그래프 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/mapSources.integration.test.js  # MAP-I-01~04(로컬 DB · 그래프 대역 · 실제 지도 셈 · 실제 경로)
cd e2e && ~/.claude/tools/lite/reclock.sh run mapa -- npx playwright test --project=feature tests/feature/mining-admin-project-cases.spec.js --workers=1   # F-MAP-01~05
```

| 스펙 시나리오 | 시험 |
|---|---|
| 지도 머리의 원천 필터가 서버가 센 숫자를 보인다 | F-MAP-01(results/f-map-01-map-1280.png · f-map-01-flow-1280.png) · MAP-U-01~04 · MAP-I-01 |
| 링크로 연 흐름은 원천을 꺼 두었어도 보인다 | F-MAP-02(results/f-map-02-linked-off-1280.png) |
| 없어진 추천을 가리키는 링크는 빈 패널을 연다 | F-MAP-05 |
| 「프로젝트」를 끄면 프로젝트에서만 나온 흐름이 빠진다 | F-MAP-02(results/f-map-02-project-off-1280.png · f-map-02-project-only-1280.png) · MAP-U-05 · 06 |
| 숫자를 읽어도 새로 세지 않고, 숫자만 보낸다 | MAP-I-01~03 · MAP-U-07 |
| 숫자를 읽지 못하거나 셀 것이 없으면 필터만 감춘다 | MAP-U-07 · MAP-I-01 |
| 같은 셈 동안에는 다시 읽지 않는다 | MAP-U-09 |
| 구성원은 같은 필터를 보고, 정하는 것과 남의 근거는 없다 | F-MAP-03(results/f-map-03-map-390-dark.png) · F-MAP-04(results/f-map-04-member-run-1280.png · f-map-04-member-project-1280.png · f-map-04-member-mail-1280.png · f-map-04-member-390-dark.png) · MAP-I-02 |
| 「프로세스 마이닝」 문이 어디에도 없다 | F-MAP-05(results/f-map-05-no-entry-1280.png · f-map-05-no-entry-390.png) · F-MN-01b |
| 옛 주소는 지도의 알맞은 자리로 간다 | F-MAP-05(results/f-map-05-old-link-1280.png) · MAP-U-08 · F-MN-01b |
| 지도가 비었거나 셈하는 중이어도 추천 링크는 「＋ 새 프로세스」를 연다 | F-MAP-05(results/f-map-05-old-link-empty-1280.png · f-map-05-old-link-counting-1280.png) |
| 지도가 없는 설치에서는 반복 업무 찾기가 꺼져 있다 | MAP-U-10 · F-MAP-05(results/f-map-05-map-off-1280.png) |
| 따로 된 화면만 부르던 경로는 없다 | MAP-I-04 · F-MN-01 |

첫 판 · 둘째 판(따로 된 「마이닝」 화면)의 사진과 결과(`f-map-01-list-1280.png` 등)는 이 판에서 지웠다 — git 기록에 남아 있다.
