// Typing in Korean (or any language typed through an input method): Vue's v-model takes a text box's value only once the word being
// composed is committed (compositionend). A phone keyboard keeps the whole word composing until a space or a pick, so while typing
// 「다시해봐」 the box read as empty — the chat's send button was gone (only 📎 and the mic) and the messenger's was off (2026-11-29).
// These handlers take the box's value on every input, composing or not. After a send made while a word was still composing, what the
// keyboard commits a moment later (the same word, put back by the input method) is dropped, so the emptied box stays empty.
// Bind: <textarea :value="text" @input="ime.onInput" @compositionstart="ime.onStart" @compositionend="ime.onEnd">, call ime.sent()
// when the box is emptied by sending.
export const CLEAR_MS = 400

export function imeModel(model, { now = () => Date.now() } = {}) {
  let composing = false
  let sentAt = 0
  let sentText = ''
  // what the keyboard puts back right after a send: the text just sent (or its last word), within a moment — never anything else typed
  const echo = (v) => {
    if (!sentAt || now() - sentAt >= CLEAR_MS) return false
    const x = String(v || '').trim()
    return !!x && (x === sentText || sentText.endsWith(x))
  }
  const drop = (el) => { if (el) el.value = ''; model.value = '' }
  return {
    onInput(e) {
      if (echo(e.target.value)) return drop(e.target)
      model.value = e.target.value
    },
    onStart() { composing = true },
    onEnd(e) {
      composing = false
      if (echo(e.target.value)) return drop(e.target)
      model.value = e.target.value
    },
    // the box was emptied by sending v: if a word was composing, its commit that follows (the same text) is not taken back in
    sent(v = '') { if (composing) { sentAt = now(); sentText = String(v).trim() } else { sentAt = 0; sentText = '' } },
    get composing() { return composing },
  }
}
