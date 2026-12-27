// A made-up judge for 「do these words ask to buy」 (lib/browser.js asksToBuy) — the product asks the model; a test gives it an answer by the
// words of its own made-up cases. Not a rule of the product
const BUYS = /(구매|구입|주문\s*(해|하)|결제|사\s*줘|구독)|\b(buy|pay|re-?order)\b/i
export const buyJudge = async ({ state }) => {
  const words = String(state).split('\n').slice(1).join('\n')
  const buy = BUYS.test(words)
  return { probabilities: { buy: buy ? 0.95 : 0.03, no: buy ? 0.05 : 0.97 } }
}
export const buys = (B, text) => B.asksToBuy({}, text, { ask: buyJudge })
