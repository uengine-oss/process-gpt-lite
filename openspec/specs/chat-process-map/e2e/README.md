# chat-process-map — 시험과 증거

```bash
cd server && node --test test/chatProcessMap.test.js                                                  # CPM-U-01~04(모델 · DB 없음)
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-process-map.spec.js     # F-CPM-01 · 02(자기 스택, 카드는 심어 둠)
```

| 스펙 시나리오 | 시험 |
|---|---|
| 이름으로 한 건 시작한다 | CPM-U-01 · 02 |
| 어떤 프로세스가 있는지 묻는다 | CPM-U-03 · F-CPM-01(results/cpm01-desk-catalog.png · cpm01-phone-catalog.png) |
| 지도에 프로세스가 없다 | CPM-U-04 |
| 번역 키뿐인 설명 | F-CPM-02 |
