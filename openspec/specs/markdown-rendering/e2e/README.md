# 시험과 증거

`src/safeMarkdown.js` 의 규칙은 브라우저의 파서에 의존하므로, 단위 시험도 브라우저 안에서 실행한다: F-SH-01 이 Vite 가 제공하는 모듈을 그대로 불러와 까다로운 입력 모음과 일반적인 Markdown 을 렌더링하고, 그 결과를 실제 문서에 삽입한 뒤(화면의 `v-html` 과 같다) 남은 요소 · 속성 · 링크와 `window.__x` 를 읽는다. 화면 시험(F-SH-02~05)은 실제 BFF 와 Vite 위에서 메시지 · 할 일을 DB 에 직접 입력하고 대화 · 「이미 한 요청」 카드 · 스킬 시트 · 인스턴스 화면을 연다. 팀원의 지난 답(`GET /api/context/repeats/:id/answer`)에 대해서만 시험이 응답을 대신 제공한다. F-SH-06 은 페이지의 meta 정책을 브라우저에서 확인하고, 도커와 `nginx:1.27-alpine` 이미지가 있으면 설치 번들의 `nginx.conf` 로 실제 nginx 를 실행하여 모의 저장소 앞에서 헤더를 읽는다. F-SH-07은 CLI 에이전트 단계의 작업 폴더(`PRO_CLI_WORKSPACE_ROOT`)에 파일을 저장하고 BFF의 작업실 원본 응답 헤더를 읽는다.

```bash
cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/safe-html.spec.js
```

| 스펙 시나리오 | 시험 | 사진 |
|---|---|---|
| 에이전트의 답에 HTML 이 섞여 있다 | F-SH-02 | `results/f-sh-02-chat.png` |
| 팀원의 지난 답을 펼친다 | F-SH-03 | `results/f-sh-03-repeat.png` |
| 스킬 시트와 단계 결과 | F-SH-04 · F-SH-05 | `results/f-sh-04-skill.png` · `results/f-sh-05-instance.png` |
| 그림 문법 | F-SH-01 · F-SH-02 | — |
| 보고서 형식의 답 | F-SH-01 · F-SH-02 | `results/f-sh-02-chat.png` |
| 패널 앱이 웹 주소가 아닌 곳을 열려고 한다 | — (코드만) | — |
| 저장소의 HTML 파일을 따로 연다 | F-SH-06 | — |
| 작업실의 XHTML 파일 | F-SH-07 | — |

마지막 실행 결과는 `results/e2e.txt` 에 있다.

## 링크 글씨의 색 (변경 `chat-link-contrast-dark`)

2026-12-19 22:58 휴대폰 화면(밤 테마 · 밤하늘 사진 · 프로젝트 채팅)에서 답 표 안의 링크가 브라우저 기본 파랑(#0000ee)이라 거의 보이지 않았다(「링크 글씨가 거의안보인다」). 계산은 단위 시험이, 실제 화소는 화면 시험이 잰다. 화면 시험은 링크 한 줄 상자를 그대로 한 번, 글씨 · 밑줄 · 테두리만 투명하게 한 번 찍어서, 가장 많이 달라진 화소(상위 3 %)를 글씨의 잉크로, 투명하게 찍은 화소 모두를 배경으로 보고 가장 나쁜 대비를 잰다. 배경 사진은 시험이 그린 SVG(밤하늘 · 눈밭)를 사진 주소에 대신 돌려준다(인터넷에 나가지 않음). 방문한 링크는 기록이 남는 브라우저 프로필에서만 보이므로 F-CLC-04 는 디스크에 프로필을 둔 브라우저를 따로 띄운다.

```bash
cd server && node --test test/linkColors.test.js        # LCD-U01~06
cd e2e && ~/.claude/tools/lite/reclock.sh run link-contrast -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-link-contrast.spec.js   # F-CLC-01~05
# 고치기 전 작업 트리(origin/main)에서 같은 시험: CLC_BEFORE=1 CLC_SHOTS=<이 폴더>/results → clc-00-before-*
```

| 스펙 시나리오 | 시험 | 사진 · 수치 |
|---|---|---|
| F-CLC-01 밤 테마 · 밤하늘 사진 · 휴대폰에서 답 표 안의 링크 | F-CLC-01 | `results/clc-01-phone-dark-night-photo.png` (고치기 전 `clc-00-before-01-…`) · 답 7.97 · 문서 카드 6.89 (고치기 전 1.15) |
| F-CLC-02 낮 테마 · PC | F-CLC-02 | `results/clc-02-pc-light-night-photo.png` · `clc-02-pc-dark-night-photo.png` · 낮 9.73 · 밤 7.97 |
| F-CLC-03 · LCD-U02 어느 배경이든 | F-CLC-03 · LCD-U02 | `results/clc-03-phone-*.png` · 가장 어려운 곳 밤 테마 눈밭 사진 6.84 (고치기 전 1.00) |
| F-CLC-04 방문한 링크 · 마우스 올림 · 키보드 포커스 | F-CLC-04 · LCD-U03 · LCD-U04 | `results/clc-04a-*-visited.png` · `clc-04b-pc-light-hover.png` · `clc-04c-*-focus.png` |
| F-CLC-05 · LCD-U05 흰 종이 위의 문서 미리 보기 | F-CLC-05 · LCD-U05 | `results/clc-05-pc-dark-doc-preview.png` · `clc-05-phone-dark-doc-preview.png` · 9.81 |
| F-CLC-01 · F-CLC-05 · LCD-U06 어느 Markdown 화면이든 같은 면이면 같은 링크 색 | F-CLC-01 · F-CLC-05 · LCD-U06 | `results/clc-01-…` · `results/clc-05-…` |

결과: `results/clc-unit.txt`(고치기 전 0/6 → 고친 뒤 6/6), `results/clc-e2e.txt`(5/5) · `results/clc-e2e-before.txt`(고치기 전 작업 트리 1/5 — F-CLC-05 만 통과), 링크마다의 수치 `results/clc-metrics.json` · `results/clc-00-before-metrics.json`.

