## 1. 스킬

- [x] 1.1 `skills/youtube-studio` · `skills/google-drive` · `skills/gemini` — hosts · sign_in · 사이트 이용 요령
- [x] 1.2 스킬끼리 호스트가 겹치지 않고 상위 도메인을 갖지 않는다 — SH-U-01…04(`server/test/browserSkillHosts.test.js`)

## 2. 사이트 읽기

- [x] 2.1 스킬이 없으면 실제 작업이 이루어지는 호스트를 답하고, 상위 도메인은 답하지 않는다 — 실제 모델 사례 `site-reading-cases.json` 33/33

## 3. 독립 검토 · 확인 검토

- [x] 3.1 규칙이 적용된 턴에서 링크와 해당 서비스를 빼고, 그 턴의 작업은 그 턴의 사이트에 머문다(하위 호스트 포함)
- [x] 3.2 스킬의 호스트 수는 제한하지 않는다
- [x] 3.3 `shared_content` 호스트는 파일마다 카드를 띄우고, 올리기 판정은 하지 않는다
- [x] 3.4 YouTube 스킬: 채널 · 아동용 여부를 묻는다

## 4. 시험 · 문서

- [x] 4.1 F-AB-09(한 스킬의 두 호스트에서 카드 없이), 카탈로그 §107
- [x] 4.2 스펙 시나리오, 설계 노트 `docs/agent-browser/design.md` 2026-12-02 절, 이 변경의 design.md
