# 조사 1 — OMG Essence 커널

확인한 날: 2026-12-26. omg.org 와 ivarjacobson.com 은 이 기계에서 403 으로 열리지 않아, 규격 사실은 검색 색인의 요약과 커널 본문을 옮겨 실은 2차 자료로 확인했다. 체크리스트 문구는 규격 PDF 가 아니라 알파 카드를 옮겨 실은 대학 자료에서 가져왔다. **직접 규격 PDF 를 열어 대조하지 못했다.**

## 판본
- 정식 최신판은 1.2(formal/18-10-02, 2018). https://www.omg.org/spec/Essence/1.2/PDF
- 규격 첫 화면은 2.0 베타 2 를 기본으로 보여 준다. 이름에서 「Software」가 빠졌고 「Software System」 알파가 「System」이 되며 소프트웨어 커널은 부록 확장으로 옮겨 간다. https://www.omg.org/spec/Essence · https://www.omg.org/spec/Essence/2.0/Beta1/PDF
- 2.0 에서 상태 이름이나 체크리스트가 바뀌었는지는 **확인하지 못했다**.

## 뼈대
- 관심 영역 셋: 고객(Customer) · 해결책(Solution) · 수행(Endeavor). 「일하는 방식(Way of Working)」은 영역이 아니라 수행 영역의 알파 하나다. PO 가 말한 세 관점은 이 세 영역에 맞는다.
- 알파 일곱과 상태(순서대로). 출처 https://sematessence.wikidot.com/the-essence-kernel

| 영역 | 알파 | 상태 |
|---|---|---|
| 고객 | Opportunity | Identified → Solution Needed → Value Established → Viable → Addressed → Benefit Accrued |
| 고객 | Stakeholders | Recognized → Represented → Involved → In Agreement → Satisfied for Deployment → Satisfied in Use |
| 해결책 | Requirements | Conceived → Bounded → Coherent → Acceptable → Addressed → Fulfilled |
| 해결책 | Software System(2.0: System) | Architecture Selected → Demonstrable → Usable → Ready → Operational → Retired |
| 수행 | Work | Initiated → Prepared → Started → Under Control → Concluded → Closed |
| 수행 | Team | Seeded → Formed → Collaborating → Performing → Adjourned |
| 수행 | Way of Working | Principles Established → Foundation Established → In Use → In Place → Working Well → Retired |

- 상태마다 체크리스트가 있고, 모두 채워지면 그 상태에 이른 것으로 본다. 상태는 한 방향이 아니다 — 조건이 바뀌면 뒤로 돌아간다.
- 활동 공간 15개(고객 4 · 해결책 6 · 수행 5), 역량 6개.
- 프랙티스는 커널에 하위 알파 · 작업 산출물 · 활동을 더한다. 활동은 「어느 알파를 어느 상태로 올리는가」로 특징지어진다. 그래서 PO 의 말대로 「단계를 올려 주는 것 = 프랙티스 = 우리에게는 에이전트 스킬」로 옮길 수 있다. 하위 알파의 보기는 Work 아래 Sprint, Requirements 아래 Product Backlog Item. 「핵심 이해관계자 한 사람의 만족」은 Stakeholders 아래 하위 알파로 두면 규격의 방식과 맞는다.

## 팀이 카드를 쓰는 법
- Progress Poker(알파 하나의 상태를 각자 내고 맞춘다), Chase the State(알파마다 이룬 카드를 왼쪽으로 옮긴다), Objective Go(다음에 이를 상태를 고른다), Checkpoint Construction · Milestone Mapping(마일스톤 = 알파마다 그때까지 이르러야 할 상태의 묶음). https://openpracticelibrary.com/practice/chase-the-state/ · https://ceur-ws.org/Vol-2308/isee2019paper02.pdf
- 주판(alpha abacus): 줄이 알파, 알이 상태. 지금 자리와 다음 목표를 함께 보여 준다(CACM 2013 「Agile and SEMAT: Perfect Partners」 — 요약만 봄).

## 현장에서 실패하는 곳
- 체크리스트가 모호하다: 학생 설문에서 약 40%가 불평했고(「enough 가 뭔가」), 회의 시간이 문구 해석에 쓰였다. https://www.researchgate.net/publication/264860972
- 배우기 어렵다: 102개 팀 연구에서 대부분 어렵다고 했고 일부는 진척 추적을 그만뒀다. https://arxiv.org/pdf/1809.08827
- 효용이 처음에 몰리고 뒤로 갈수록 준다. 상태가 반복 주기보다 굵다.
- 도구가 없고 맞춤에 품이 든다. https://arxiv.org/pdf/1808.02723
- 소프트웨어 말투라 다른 일에 안 맞는다(2.0 이 고치려는 것).
- 기존 도구 SematAcc 는 상태 순번으로 퍼센트를 계산해 보여 준다 — 우리가 피하려는 표시다. https://arxiv.org/pdf/1307.2075
- 「체크만 하고 넘어가는」 실패를 직접 다룬 실증 연구는 **찾지 못했다**.

## 우리에게 주는 것
1. 세 관점 · 일곱 줄 · 줄마다 5~6 단계는 그대로 쓸 만하다. 이름은 쉬운 한국어로 바꾸고 소프트웨어 말투를 뺀다.
2. 체크 포인트는 규격 문구를 그대로 쓰지 않고, 모델이 **이 프로젝트의 말로** 2~3개씩 쓴다(모호함이 가장 큰 실패 원인).
3. 마일스톤에는 「그날까지 줄마다 이르러야 할 단계」를 단다(Milestone Mapping).
4. 단계는 내려갈 수도 있다. 체크를 풀면 단계가 내려간다.
5. 퍼센트 · n/6 은 화면에 쓰지 않는다.

## 우리 쪽에 이미 있는 것
`~/.claude/skills/essence-board` · `essence-user-story` · `essence-ci-pipeline`: `.essence/practices/*.md` 의 체크(`[x]`)를 읽어 `.essence/essence-board.md` 를 만든다. 줄인 체크리스트를 쓰고, 하위 알파 · 목표 단계 · 뒤로 가기가 없으며 「진행률 n/6」을 쓴다. 상태 이름과 순서는 위 표와 같다.
