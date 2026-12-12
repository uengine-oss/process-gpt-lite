// 나이 확인의 규칙 하나 — 처음 안내(views/OnboardAge.vue)와 파일 링크 화면(views/ShareLinkView.vue, change file-share-external-link)이 같이 쓴다:
// 만 14세 이상, 태어난 해로 본다(고를 수 있는 해는 올해 − 14 부터 90개). 서버의 같은 확인은 server/lib/shareLinks.js oldEnough — 두 쪽이 같은지는
// server/test/shareLinks.test.js 가 견준다. No page, no network.
export const MIN_AGE = 14
export const birthYears = (now = new Date()) => Array.from({ length: 90 }, (_, i) => now.getFullYear() - MIN_AGE - i)
export const oldEnough = (year, now = new Date()) => Number.isInteger(Number(year)) && Number(year) <= now.getFullYear() - MIN_AGE
