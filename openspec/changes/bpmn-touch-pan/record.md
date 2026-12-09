# 기록 — bpmn-touch-pan

태블릿 · 휴대폰에서 「프로세스」 탭 BPMN 그림을 손가락으로 옆으로 끌어도 움직이지 않던 결함(「전체 화면」에서도 같음).

- PR: (초안 — 아래 「PR」)
- 요청: 2026-12-09 15:58 채팅(태블릿 녹화 25초). 자세한 내용은 `proposal.md`에 있다.
- 원인: BPMN 그림(`BpmnView.vue` — bpmn-js `NavigatedViewer`)은 마우스 끌기(diagram-js `MoveCanvas`)와 휠로만 캔버스를 옮긴다. 이 판(diagram-js 15.28)에는 손가락 모듈이 없다. 손가락으로 끌면 마우스 이벤트가 생기지 않아 bpmn-js는 끌기를 몰랐다. 위아래 끌기는 브라우저가 페이지를 스크롤했고, 옆으로는 스크롤할 것이 없어 아무 일도 없었다. 「전체 화면」도 같은 그림을 키울 뿐이었다.
- 고침: `src/lib/bpmnTouch.js`(새 파일)가 손가락마다 누르기 · 끌기와 허용 방향, 두 손가락의 배율 · 중심을 정한다. `BpmnView`는 손가락 pointer 이벤트만 넘기고 돌려받은 일을 `canvas.scroll` · `canvas.zoom`으로 한다. 보통 보기는 `touch-action: pan-y pinch-zoom` — 옆으로 끌면 그림, 위아래는 페이지다. 「전체 화면」(`OntoBpmnTab`이 `full`을 넘김)과 「크게 보기」는 `touch-action: none` — 모든 방향 + 두 손가락 확대 · 축소다. 끈 뒤의 click은 삼키고, 손가락 화면의 잘림 안내는 「손가락으로 끌어 나머지를 봐요」로 바꿨다. 마우스는 그대로다.
