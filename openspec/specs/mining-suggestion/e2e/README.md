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

## 「마이닝」 화면의 프로젝트 건 · 원천 필터 · 보는 사람(2026-12-09 change `mining-admin-project-cases`, 승인 요청 A-1207-08 · PO 검수 피드백)

```bash
cd server && node --test test/miningProjectFlows.test.js                                                                    # MAP-U-01~08(모델 · DB · 그래프 없음)
cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/miningProjectFlows.integration.test.js  # MAP-I-01~05(로컬 DB · 그래프 대역 · 실제 지도 셈)
cd e2e && ~/.claude/tools/lite/reclock.sh run mapa -- npx playwright test --project=feature tests/feature/mining-admin-project-cases.spec.js --workers=1   # F-MAP-01~05
```

| 스펙 시나리오 | 시험 |
|---|---|
| 메일 추천과 프로젝트 흐름이 한 목록에 원천 표시와 함께 보인다 | F-MAP-01(results/f-map-01-list-1280.png) · MAP-U-01~03 · 06 · MAP-I-01 |
| 프로젝트 흐름을 열면 단계와 프로젝트 건이 보이고, 채택은 「프로세스」 탭으로 잇는다 | F-MAP-01(results/f-map-01-flow-1280.png · f-map-01-map-1280.png) · MAP-U-04 · MAP-I-01 |
| 「프로젝트」를 끄면 예전 화면과 같다 | F-MAP-02(results/f-map-02-mail-only-1280.png) · MAP-U-06 |
| 새로 고쳐도 필터가 그대로이고, 마지막 하나는 끌 수 없다 | F-MAP-02(results/f-map-02-reloaded-1280.png) · MAP-U-05 |
| 「프로젝트」만 켜면 메일 쪽 「확인 필요」는 숨는다 | F-MAP-02(results/f-map-02-project-only-1280.png) · MAP-U-06 |
| 화면을 열어도 새로 세지 않는다 | MAP-I-01 · MAP-U-07 |
| 「프로세스」 탭에서 들어간다 | F-MAP-05(results/f-map-05-entry-1280.png · f-map-05-entered-1280.png · f-map-05-entry-390.png) |
| 구성원에게도 같은 문이 있다 | F-MAP-05(results/f-map-05-member-1280.png) |
| 구성원(관리자 아님)이 본다 — 정하는 단추는 없다 | F-MAP-04(results/f-map-04-member-list-1280.png · f-map-04-member-list-390-dark.png) · MAP-I-05 |
| 남의 메일 건은 가려진다 | F-MAP-04(results/f-map-04-member-mail-1280.png) · MAP-I-05 · MAP-U-08 |
| 프로젝트 건의 단계와 사람은 그 프로젝트 주인에게만 보인다 | F-MAP-04(results/f-map-04-member-flow-1280.png) · F-MAP-01 · MAP-I-02 · MAP-U-08 |
| 다른 회사의 프로젝트 건은 보이지 않는다 | MAP-I-03 |
| 휴대폰에서 본다 | F-MAP-03(results/f-map-03-list-390-dark.png · f-map-03-flow-390-dark.png · f-map-03-cases-390-dark.png) |
| 회사 그래프가 없다 | MAP-U-07 |

고치기 전 코드(origin/main)에서 F-MAP-01은 프로젝트 흐름 줄이 없어 실패한다(results/f-map-00-before-main-1280.png · mapa-before.txt).
