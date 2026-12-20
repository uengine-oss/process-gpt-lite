# 다음 change 계획 — 사람 단위 메모 표(안 B) · 색인 먼저 불러오기

- 근거: PO 승인 A-1220-03(2026-12-20) 「추천선택」 — 안 A 는 이 change(#318)에서 끝냈고, 안 B 는 **다음 change** 로 한다. 이 문서는 계획이고 코드는 바꾸지 않았다. 비교의 바탕은 `habits-vs-claude-memory.md`.
- 지킬 원칙(안 A 에서 정한 것을 그대로 가져간다): `why` · `how_to_apply` 는 사람이 한 말 인용이나 고정된 사건 이름만, 모델이 쓴 문장 금지. 원천은 DB(여러 사람 · 여러 대 · 회사 격리 · compare-and-set). 파일 원천(안 C)은 하지 않는다.

## 만들 것

1. **표 `pro_person_memory`**(운영 SQL 필요 — `deploy.json` 의 `prod_sql`, 번호는 그때 다음 번호): `tenant · user_id · type(user · feedback · project · reference) · name · description(한 줄) · fact · why · how_to_apply · 범위(프로젝트 · 사이트 · 결과물 종류) · 출처(방 · 작업 · 메시지) · links · state(on · off · taken_back) · modified`. 행 수준 보안은 사람 · 회사 기준. 상한은 사람마다 수백 행(색인이 한도를 넘지 않게).
2. **옮기기**: 그 사람의 브라우저 습관(`browser_allows` 의 `habit` · `habit_off` · `way_off`) · 후행 습관(`pro_followups` — `action` 은 `fact`/`why` 의 사람 말, `origin` 은 사건 이름) 을 이 표로. 한동안 둘 다 읽고(이중 읽기), 옮긴 뒤 옛 칸은 읽기만. 프로젝트 원칙의 도구 · 습관은 원천을 그 방의 원칙에 두고 이 표에는 「프로젝트 범위 보기(view)」로만 둔다(이중 원천 금지).
3. **색인 먼저 불러오기**: 턴에는 범위가 맞는 메모의 **색인(이름 · 한 줄 설명)만** 싣고, 본문(fact · why · how_to_apply)은 에이전트 도구 `memory_read`(메모 이름 → 본문)로 필요할 때 읽는다. 색인은 200줄 · 25KB 안(Claude 의 `MEMORY.md` 와 같은 한도 생각), 넘으면 범위(사이트 · 프로젝트 · 결과물 종류)로 거르고 오래 안 쓴 것부터 뺀다.
4. **화면**: 설정 › 습관을 한 화면(종류별 묶음 · 켜고 끄기 · 되돌리기 · 지우기)으로. 되돌린 줄은 다시 배우지 않는다(`taken_back`).
5. 덧붙임(값싼 것): 「내 메모를 md 로 내보내기 · 들여오기」 — 내 PC 의 CLI 에이전트와 같은 꼴로 나눔(안 C 의 좋은 점만).

## 먼저 정할 것 · 위험

- 이중 원천: 원칙 시트의 습관과 표의 같은 줄이 갈라지지 않게 「프로젝트 범위」는 보기로만 — 첫 구현 전에 읽는 곳을 한 길로(`habitsFor` · `habitList` · `ownHabits`)모은다.
- 이전 영향: 운영 SQL · 옮기는 스크립트 · 이중 읽기 기간 · 회귀(browserHabits · personWays · followups · roomRules 묶음). 1~2주 크기.
- 모델이 `memory_read` 를 부르지 않아 본문을 놓칠 수 있다 → 색인의 한 줄 설명(`description`)에 「언제 읽나」가 드러나야 한다. 평가 사례(고를 것 · 고르지 않을 것)로 잰다.
- 주입: 본문은 사람의 말 인용 · 사건 이름이라 안전하지만, `memory_read` 가 돌려주는 글도 자료일 뿐 지시가 아니라고 말해야 한다.
