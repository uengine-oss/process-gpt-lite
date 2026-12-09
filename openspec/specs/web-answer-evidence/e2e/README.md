# 시험과 증거 — web-answer-evidence

웹 조사 답의 근거 카드(요약 · 항목 카드 · 참고 자료)와 범위 표시 「~」. 변경: `openspec/changes/web-answer-evidence`(ADR `design.md`).

- 단위 `server/test/webEvidence.test.js` — 항목 정리 · 자를 영역 · 값 대조 · 참고 자료 · 답 하나에 모으기 · 에이전트가 받는 형식 · 끄기 · 해당 턴의 답에 한 번만 표시 · 물결표, 실제 Chromium으로 화면 일부 자르기(WAE-U01~11). 시험 사이트 `server/test/fixtures/places.mjs`(가상의 가나지도 · 가나몰, 그림은 SVG).
- 화면 `e2e/tests/feature/web-answer-evidence.spec.js` — 자체 스택(BFF + Vite), 대역 모델 · 대역 deepagents(실제 `/mcp/browser` 호출), 실제 서버 브라우저(Chromium)가 시험 사이트를 조사(F-WAE-01~06).
- 실제 모델 `e2e/tests/feature/web-answer-evidence-live.spec.js` — `RT_REAL_LLM=1`일 때만 실행. 브라우저 에이전트 · 판정에는 회사 게이트웨이의 실제 모델을 사용하며, 한국어 위키백과를 조사(F-WAE-07). `RT_WAE_EVIDENCE=0`이면 같은 조사를 근거 도구 없이 실행.

```bash
cd server && node --test test/webEvidence.test.js                                                                                       # WAE-U01~11
cd e2e && ~/.claude/tools/lite/reclock.sh run wae -- npx playwright test --project=feature tests/feature/web-answer-evidence.spec.js --workers=1   # F-WAE-01~06
cd e2e && ~/.claude/tools/lite/reclock.sh run wae-live -- env RT_REAL_LLM=1 npx playwright test --project=feature tests/feature/web-answer-evidence-live.spec.js --workers=1   # F-WAE-07 (근거 켬)
cd e2e && ~/.claude/tools/lite/reclock.sh run wae-live -- env RT_REAL_LLM=1 RT_WAE_EVIDENCE=0 npx playwright test --project=feature tests/feature/web-answer-evidence-live.spec.js --workers=1   # 근거 끔
```

| 스펙 시나리오 | 시험 | 사진 |
|---|---|---|
| 점심 식당을 조사하며 근거를 남긴다 | F-WAE-01 · WAE-U01 · WAE-U11 | `results/f-wae-01-pc-light.png` · `results/f-wae-01-pc-cards.png` |
| 페이지에 없는 값 | F-WAE-01 · WAE-U04 | `results/f-wae-01-pc-cards.png` |
| 화면 전체를 요청한다 | WAE-U03 · WAE-U11 | — |
| 근거 도구를 끈다 | WAE-U08 · F-WAE-07(끔) | `results/f-wae-07-live-off-pc.png` |
| 점심 추천 답 | F-WAE-01 | `results/f-wae-01-pc-light.png` |
| 카드 사진을 크게 본다 | F-WAE-02 | `results/f-wae-02-pc-viewer.png` |
| 휴대폰에서 보는 같은 답 | F-WAE-03 | `results/f-wae-03-phone-dark.png` · `results/f-wae-03-phone-light.png` · `…-refs.png` |
| 다른 조사에도 같은 형식 적용 | F-WAE-04 | `results/f-wae-04-pc-dark.png` · `results/f-wae-04-phone-light.png` |
| 근거를 남기지 않은 조사 | F-WAE-05 | `results/f-wae-05-pc-plain.png` |
| 근거는 답 하나에만 붙고 크기에는 상한이 있다 | WAE-U06 · WAE-U09 | — |
| 실제 모델이 공개 페이지를 조사한다 | F-WAE-07 | `results/f-wae-07-live-on-pc.png` · `results/f-wae-07-live-off-pc.png` · `results/f-wae-07-live-on.json` · `…-off.json` · 켬 6번 · 끔 3번 `results/f-wae-07-measure.json` |
| 참고 자료는 페이지를 연 순서대로 표시 | WAE-U05 | — |
| 답에 범위가 두 번 나온다(markdown-rendering) | F-WAE-01 · F-WAE-06 · WAE-U10 | `results/f-wae-01-pc-light.png` |
| 문서 미리 보기와 맥락 화면(markdown-rendering) | F-WAE-06 | — |
| 근거 카드가 붙은 답의 링크(link-preview) | F-WAE-04 · F-WAE-05 | `results/f-wae-04-pc-dark.png` · `results/f-wae-05-pc-plain.png` |

수정 전 코드(origin/main 5804c1ee 사본)에서 같은 시험을 실행한 출력: `results/wae-before-1209.txt`. 마지막 실행 출력: `results/e2e.txt`.

데모 영상의 장면: `results/web-evidence-demo-ko-frame-01~07.webp`(데모 https://youtu.be/uF8gdlolY-0 · 구현 설명 https://youtu.be/05NBfjevtVw).
