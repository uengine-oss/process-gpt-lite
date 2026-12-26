# 꾸러미와 고르는 칸 — 다른 change 가 따를 계약 (I3 · I6)

회사 자료(`server/lib/sor`)와 만나는 change 가 읽는 문서다. `process-board-case-flow`(고르는 칸)와 `company-process-examples`(예제)가 쓴다. 본보기는 `server/test/fixtures/sor.mjs` 의 `PACKS` 이고 시험이 그대로 돌린다.

## I3 꾸러미 — 프로세스가 가지고 오는 테이블 설계

`installPack(<정의 id>, pack)` 은 꾸러미를 놓아 둘 뿐이다. 회사 테이블은 관리하는 사람이 「회사 자료」에서 확인할 때 만들어진다.

```js
{
  ops: [ // 새 테이블과 열. 변경 계획과 같은 꼴이고 같은 검사를 지난다(server/lib/sor/plan.js)
    { op: 'add_table', id: 't-lead', name: 'leads', label: '영업 리드', see: 'team', title: 'l-subject', columns: [
      { id: 'l-customer', name: 'customer_id', label: '고객', ref: 't-customer' },
      { id: 'l-subject', name: 'subject', label: '건명', kind: 'text' },
      { id: 'l-currency', name: 'currency', label: '통화', kind: 'choice', choices: [{ value: 'KRW', label: '원' }, { value: 'USD', label: '달러' }] },
      { id: 'l-amount', name: 'amount', label: '예상 금액', kind: 'money', currency_by: 'currency' },
    ] },
  ],
  links: [{ step: 'lead', source: 'customer', table: 't-lead', column: 'l-customer' }], // 단계의 칸(key) → 열
  tables: { 't-lead': { rows: 'case' } },  // case: 건마다 한 행(기본) · step: 단계를 끝낼 때마다 한 행(수금 회차)
  owns: ['t-lead'],                        // 이 프로세스가 주 프로세스인 테이블
  ignored: [],                             // 일부러 넣지 않는 칸
  queries: [{ name: '예상 금액 합계', plan: { table: 't-lead', measures: [{ op: 'sum', column: 'l-amount' }] } }],
}
```

- `id` 는 꾸러미가 스스로 정하고 바꾸지 않는다. 다른 꾸러미가 같은 테이블을 이 `id` 로 가리킨다. 이미 있는 테이블을 만들라는 `add_table` 은 저절로 빠지므로, 여러 꾸러미가 같은 테이블을 적어 두어도 된다.
- `see`: `team` 팀 전체 · `case` 그 건에 함께한 사람 · `roles`(+`roles: [...]`) · `managers` 관리하는 사람만.
- 열의 `kind`: `text` `longtext` `number` `money` `date` `datetime` `choice` `checkbox` `person` `email` `phone` `file`(참조는 `kind` 대신 `ref: <테이블 id>`). 사람을 알아볼 값에는 `sensitive: true`. 전체 목록은 `server/lib/sor/types.js` 가 정한다.
- `column: '$row'` 는 「어느 행의 일인지」를 고른 칸이다(이미 있는 행을 이어서 고침). `source: '$row:<테이블 id>'` 는 이 건이 만든 그 테이블의 행을 가리킨다(수금 회차 → 영업기회).
- 주 프로세스가 아닌 프로세스는 남의 테이블 열에 이을 수 없다. 확인할 때와 쓸 때 서버가 두 번 막는다.
- 저장한 통계의 계획은 `server/lib/sor/query.js` 머리글의 꼴이다. 화면의 통계는 볼 때마다 새로 셈한다.

## I6 고르는 칸

단계의 칸이 고르는 칸이 되는 길은 둘이다: 그 칸이 참조 열이나 `$row` 에 이어져 있거나, 정의의 칸이 `type: 'ref'` 와 `table: '<테이블 id>'` 를 적는다. 화면의 값과 산출물의 값은 `{ id, name }` 이다.

| 서버의 함수 | 돌려주는 것 |
|---|---|
| `refsFor(user, { kind: 'def' \| 'map', key, step })` | `{ <칸 key>: { table, label, title, can, main } }`. `can` 은 이 사람이 그 테이블을 볼 수 있는지, `main` 은 그 테이블의 주 프로세스 `{ kind, key, name }` 또는 `null`. `can` 이 거짓이면 `table` 과 `main` 은 `null`, `label` · `title` 은 빈 글이다 — 화면은 볼 수 없는 자료라고만 말한다 |
| `pick(user, table, { search, ids })` | 고를 수 있는 행. 끝난 행은 빠진다 |
| `assertPicked(user, table, id)` | 지금 있고 볼 수 있으면 테이블의 `{ id, name }`, 아니면 422 |
| `madeBy(user, { case, table })` | 그 건이 만든 행 또는 `null` — 등록하고 돌아오기 |

HTTP 는 `GET /api/data/tables/<테이블>/pick` 과 `/made?case=` 다. 화면 부품은 `src/components/data/RefPick.vue`(고르기)와 `src/components/board/RefField.vue`(등록하고 돌아오기까지)다.

## 예제 change 가 고칠 것 (`company-process-examples`, 이 change 는 손대지 않음)

1. 기록 꾸러미를 위의 꼴로 바꾼다. 옛 `installPack` 의 모양(대상 · 항목 · 통계 종류)은 더는 받지 않는다(400).
2. 네 번째 예제 「고객사 등록」을 더해 고객 테이블의 주 프로세스로 둔다. 영업기회와 CS 의 꾸러미는 그 고객 테이블을 `ref` 로 가리킨다.
3. 고객을 글로 받던 칸은 그대로 두어도 된다. 참조 열에 이으면 고르는 칸이 된다. 다만 산출물의 값이 글이 아니라 `{ id, name }` 이 되므로, 초안을 쓰는 코드가 이 값을 읽을 때 `name` 을 읽게 한다.
4. 보드의 「기록 · 통계」 링크는 `linkFor(<정의 id>).url` 을 쓴다(`/data?process=…`).
5. 통계 시험의 기대 숫자는 저장한 조회 계획의 결과로 다시 맞춘다.
