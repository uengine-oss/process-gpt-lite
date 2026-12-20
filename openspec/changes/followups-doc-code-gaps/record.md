# 기록
- 검증 · 2026-12-20 15:50 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 15:58 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 16:04 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 16:08 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(1:52 · 일부 공개 · uEngine): https://youtu.be/YM2awO4XPPw — 이 작업 트리에서 띄운 실제 Lite(자체 스택 BFF :9131 · vite build 로 고정한 웹 :5541)에 윤가람(가상 인물, 가나정밀)으로 로그인해 녹화했다. 메인 채팅의 슬라이드 결과와 질문 카드(「지난번처럼 슬라이드 로고를 가나정밀 것으로 바꿔드릴까요?」) → 설정 › 습관(새 안내 문장) → 슬라이드 습관 「지우기」 → 목록에서 사라짐 → 채팅으로 돌아오면 해당 카드의 버튼이 사라짐(새로 고침 없이 닫힘) → 휴대폰 390 야간 화면 순으로 담았다. 가로 16:9(휴대폰은 가로 틀 안)로 녹화했고, 나레이션은 로컬 Qwen3-TTS(안치윤 복제)를 사용했으며, 글은 codex astra 로 다듬었다.
  - 모델 없음: 스택 자체 설정에서는 모델 인증이 거절되고 판정 서버도 응답하지 않아, 모델이 해석하는 부분(낱말 없는 상시 지시 「슬라이드가 나오면 늘 로고는 유엔진 것으로 해 줘」를 기억하는지, 「앞으로 일정이 어떻게 되는지 알려 줘」를 지시로 받아들이지 않는지)은 녹화하지 않았다. 이 사실은 나레이션 첫 문장과 설명란에 밝혔다. 대역은 쓰지 않았다(모델 흉내 없음). 습관 두 개와 결과 · 카드 메시지는 앱이 사용하는 동일한 테이블(`pro_followups` · `pro_messages`)에 SQL 로 넣었다(나레이션에서 설명).
  - 녹화 중 단언: 지운 습관 행은 `state removed` · `ask null` · `files []`(종류와 지시한 말만 남음), 다른 습관은 `on`, 카드는 `state passed`임을 확인했고, 화면의 카드 버튼이 새로 고침 없이 사라지는 것도 확인했다. 녹화 후 데모 계정 `pro-rt-followups-doc-gaps-a@uengine.org` 의 행(습관 · 메시지 · 스레드 · 프로필 · users · auth.users)과 테넌트 `fu-gaps-demo` 행을 삭제했다(남은 것 0).
- 구현 설명(3:12 · 일부 공개 · uEngine): https://youtu.be/Gv8958HKokM — 문제(문서와 코드가 다른 다섯 곳을 정리한 표) · 원인(낱말 관문 · 행 삭제 · 읽을 때만 숨김 · 「20」의 두 의미) · 구성도(변경한 서버 파일 다섯 · 화면 안내 · 새 스펙 · 평가 사례) · 판단 순서 · 지운 습관의 상태 그림 · 공개 끄기 흐름 · 새로 정한 사항과 선택하지 않은 안 · 대가 · 실제 화면 · 시험 결과(단위 32+8, 통합 6, 화면 9, spec-check 통과, 모델 평가는 아직) · 시험하지 않은 사항(공개를 끈 채 실제 그래프 다시 세기)을 설명했다. 대역은 쓰지 않았다.
- 화면 시험(이 작업 트리의 자체 스택 — `e2e/lib/localStack.js`, 테넌트 `fu-gaps-ui`): `e2e/tests/feature/followups.spec.js` F-FU-01~09 9/9 를 통과했다(F-FU-06 흔적 행 · F-FU-09 영어 모드 포함). F-FU-10 [model] 은 모델이 없어 제외했다(`--grep-invert "\[model\]"`). 출력은 `e2e/results/followups-feature.txt`에 남겼다. 단위 `followups.test.js` · `followups-doc-gaps.test.js` 40/40 은 다시 실행해 확인했다.
- 사진: `e2e/results/f-fu-06-habits-1280.png` · `f-fu-06-habits-390.png` · `f-fu-06-habits-dark-390.png`(설정 › 습관 — 새 안내 문장), `e2e/results/followups-doc-code-gaps-demo-ko-frame-01~05.webp`(최종본에서 추출 — 질문 카드 · 안내 강조 · 삭제 후 목록 · 닫힌 카드 · 휴대폰 야간 화면).
- 녹화 중 찾은 결함: 없었다. 도구 관련 사항: 이 작업 트리에는 node_modules 가 없어 시험하는 동안만 이웃 작업 트리의 것을 링크했다(`pgpt-pro/node_modules` 에는 pako · utif · @a2ui 가 없어 화면이 비었고, `process-gpt-lite-knowledge-types/node_modules` 로 바꿔 통과했다). 링크는 시험 후 삭제했다.
- 제작 파일 삭제 · 2026-12-20 16:50 · 29곳 · 120.3MB (파일 327개 — `pgpt-pro/demo/product/followups-doc-code-gaps-demo-ko` 폴더 전체(녹화 · 편집 · 나레이션 · 장면 · 최종본 · record.mjs · sections.json · cut.json · upload.json · NOTES.md), `pgpt-pro/demo/explain/` 의 `followups-doc-code-gaps` 도해 7 · 그림 9 · 대본 · 나레이션 · 미리 보기 · 최종본 4, 슬라이드 캐시 3, /tmp 의 녹화용 웹 빌드 · 시험 실행 스크립트 · 업로드 기록 · 로그, 이 작업 트리의 시험 보고 폴더(`e2e/reports`, git 제외). 두 링크 모두 oEmbed 200 을 확인하고 링크를 push 한 뒤 지웠다. 데모 계정과 사진용 계정 둘(`pro-rt-fu-gaps-shot` · `pro-rt-fu-gaps-probe`)의 행도 지웠다. git 이 추적하는 시험 사진 · 장면 사진은 남겼다)


- 검증 · 2026-12-20 16:55 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 16:57 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-20 16:59
