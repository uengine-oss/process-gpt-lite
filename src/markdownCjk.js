// CommonMark closes ** only on a "right-flanking" run: punctuation before it needs a space or
// punctuation after it. Korean answers put a particle right after the bold — "**AST모바일(096540)**은",
// "**코스피**가" — so marked left the asterisks on screen (2026-11-21 phone review). This inline rule
// takes **…** on one line wherever it opens and closes next to a non-space, then lets marked render
// it as its own strong token. Imported once (src/main.js); marked is a single shared instance.
import { marked } from 'marked'

const STRONG = /^\*\*(?=[^\s*])([^\n]*?[^\s*\\])\*\*(?!\*)/

export const cjkStrong = {
  name: 'cjkStrong',
  level: 'inline',
  start(src) {
    const i = src.indexOf('**')
    return i < 0 ? undefined : i
  },
  tokenizer(src) {
    const m = STRONG.exec(src)
    if (!m) return undefined
    return { type: 'strong', raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) }
  },
}

// GFM reads one tilde on each side as strikethrough too ("~지운 줄~"). Korean writes a range with a single tilde — 「11~20시」,
// 「4~5분」, 「월~금」 — so two ranges in one line came out struck through, the words between them looking cancelled (2026-12-09
// recording: 「평일 11~20시에만 열고, 걸어서 4~5분이에요」). Strikethrough is only the doubled form, ~~like this~~: a run that starts
// with a single tilde is left to the text rule (the tilde stays on screen); the doubled form goes on to marked's own del tokenizer.
export const doubleTildeOnly = {
  tokenizer: {
    del(src) {
      // (undefined: not a strikethrough here — marked does not fall back to its own rule; false: marked's own rule reads it)
      return src.startsWith('~~') ? false : undefined
    },
  },
}

let installed = false
export function installCjkMarkdown(instance = marked) {
  if (installed && instance === marked) return instance
  instance.use({ extensions: [cjkStrong] }, doubleTildeOnly)
  if (instance === marked) installed = true
  return instance
}
