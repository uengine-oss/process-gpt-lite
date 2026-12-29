// What a browser task can still do when one way is closed (change browser-finish-across-pc). One place for what used to be decided apart in
// each fix of 「it stopped in the middle」: which browser can do what, when a task may go on in the other one by itself, and — when it ends
// with something not done — what is left and what the person can choose. Rules only: no page, no model, no database here
// (lib/browser.js asks these and does the work).

// ---- the two browsers ----
// The agent's tools are the same whichever browser a task runs in. An operation only one of them has is a hole the task falls into later:
// save_pdf was the server's alone, so a page only the person's PC could open could never become a file (2026-12-28). The operations of
// either driver that the other one does not have, with why — test/browserWays.test.js compares the drivers and the desktop's own list
// (desktop/src/browser/protocol.js OPS) and fails on one that is not here.
export const ONLY_SERVER = {
  clipShot: 'a small picture beside kept evidence; on the PC the values and the link are kept without it',
  addCookies: "the Google connection's own page in this server's browser; a PC keeps its own sign-ins",
}

// ---- from this server's browser to the person's PC ----
// A wall this server's browser cannot pass by itself: the person's own browser may be past it already (they signed in there, they passed the
// check there), or they can do it there by hand. It never solves or hides from a check.
export const PASSABLE = new Set(['login', 'captcha']) // (what the person can do by hand; a site refusing this browser is not one)
// May this task go on in the person's PC browser by itself? st — the task as it stands; route — where a task of theirs would run now
// (lib/browserRemote.js routeOf, with their own default and the PC's own setting read). → '' (yes), or why not (the run journal's word)
export function whyNotPc(st = {}, route = {}) {
  if (st.kind !== 'server') return 'on the PC'
  if (st.moved) return 'moved once'
  if (st.consent) return 'by a schedule\'s permission'
  if (st.unattended || !st.own) return 'nobody watching'
  if (st.fresh) return 'reads only'
  if (st.elsewhere) return 'not a task of its own'
  if (st.asked) return 'the person chose the server'
  if (route.kind !== 'local') return `no PC (${route.why || 'none'})`
  return ''
}

// ---- the end ----
// how many times a task that ends with something not done is sent back to do it; the second time only when it did something since
export const FINISH_BACKS = 2
export const sendBack = ({ backs = 0, did = 0, didThen = 0 } = {}) => backs === 0 || (backs < FINISH_BACKS && did > didThen)
