// The run card's terminal in Lite's colours (src/localTermTheme.js — spec openspec/specs/local-agents 「실행은 「대화」와 「터미널」 두 보기로
// 본다」): for the light and the dark theme, the text and the 16 ANSI colours read on the terminal's background (WCAG 4.5:1 or more), and
// the background is the card's own colour of that theme.
//   cd server && node --test test/localTermTheme.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { TERM_THEMES, contrast, themeFor, MIN_CONTRAST, TERM_FONT, TERM_HANGUL, TERM_HANGUL_SCALE } from '../../src/localTermTheme.js'

const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite']

test('밝은 · 어두운 테마: 글과 16색이 바탕과 4.5:1 이상', () => {
  for (const [mode, t] of Object.entries(TERM_THEMES)) {
    assert.ok(contrast(t.foreground, t.background) >= 7, `${mode} foreground`)
    for (const k of ANSI) assert.ok(contrast(t[k], t.background) >= MIN_CONTRAST, `${mode} ${k}: ${contrast(t[k], t.background).toFixed(2)}`)
    assert.ok(contrast(t.cursor, t.background) >= 3, `${mode} cursor`)
  }
})

test('바탕은 그 테마의 카드 색(base.css 토큰), 테마 이름이 이상하면 어두운 쪽(앱의 바탕)', () => {
  assert.equal(TERM_THEMES.dark.background, '#1d1d1f')
  assert.equal(TERM_THEMES.light.background, '#fbfbfd')
  assert.equal(TERM_THEMES.light.foreground, '#1d1d1f')
  assert.equal(TERM_THEMES.dark.foreground, '#f5f5f7')
  assert.equal(themeFor('light'), TERM_THEMES.light)
  assert.equal(themeFor('sepia'), TERM_THEMES.dark)
  assert.equal(contrast('#000000', '#ffffff').toFixed(0), '21')
})

// change local-agent-run-view (the 2026-12-14 recording: every Hangul syllable a cell apart): the Mac's Hangul face, enlarged for the
// Hangul ranges only, comes before the system face it enlarges — and the @font-face that draws it says the same size as the constant
test('LAV-FONT 한글: 「PGL Term Hangul」이 시스템 한글 글꼴보다 앞에, 그 @font-face 는 한글 범위만 TERM_HANGUL_SCALE 크기로', () => {
  const order = (name) => TERM_FONT.indexOf(`"${name}"`)
  assert.ok(order(TERM_HANGUL) > order('Menlo'), 'after the monospace faces (the cell grid stays theirs)')
  assert.ok(order(TERM_HANGUL) > order('D2Coding') && order(TERM_HANGUL) > order('Nanum Gothic Coding'), 'a coding font whose Hangul is two cells wide still wins')
  assert.ok(order(TERM_HANGUL) < order('Apple SD Gothic Neo'), 'before the face it enlarges')
  const vue = fs.readFileSync(new URL('../../src/components/LocalTerminal.vue', import.meta.url), 'utf8')
  const faces = [...vue.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]).filter((f) => f.includes(`"${TERM_HANGUL}"`))
  assert.equal(faces.length, 2, 'regular and bold')
  for (const f of faces) {
    assert.match(f, /unicode-range:\s*U\+1100-11FF, U\+3130-318F, U\+A960-A97F, U\+AC00-D7AF, U\+D7B0-D7FF;/)
    assert.equal(Number(/size-adjust:\s*([\d.]+)%/.exec(f)[1]) / 100, TERM_HANGUL_SCALE)
  }
  // (about 90 % of the two cells at 125 %: 「가」 0.865 em · two Menlo cells 1.204 em)
  assert.ok(Math.abs((0.865 * TERM_HANGUL_SCALE) / 1.204 - 0.9) < 0.01)
})
