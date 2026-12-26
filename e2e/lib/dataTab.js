// 위쪽 메뉴의 「데이터」(change process-system-of-record)는 서버가 그 화면을 열 수 있다고 할 때만 있다(GET /me features.companyData — 095 를 돌린 DB, 회사의 사람).
// 메뉴의 자리와 폭을 보는 시험은 어느 DB 에서나 같은 메뉴를 봐야 하므로 그 답만 정해 준다. 서버의 답 자체는 company-data.spec.js 와 서버 시험이 본다.
export async function dataTab(ctx, on = true) {
  await ctx.route(/\/api\/me(\?.*)?$/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const r = await route.fetch(), j = await r.json().catch(() => null)
    return j?.features ? route.fulfill({ response: r, json: { ...j, features: { ...j.features, companyData: on } } }) : route.fulfill({ response: r })
  })
}
