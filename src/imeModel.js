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
  let clearedAt = 0
  const recent = () => clearedAt && now() - clearedAt < CLEAR_MS
  const drop = (el) => { if (el) el.value = ''; model.value = '' }
  return {
    onInput(e) {
      if (recent()) return drop(e.target)
      model.value = e.target.value
    },
    onStart() { composing = true },
    onEnd(e) {
      composing = false
      if (recent()) { clearedAt = 0; return drop(e.target) }
      model.value = e.target.value
    },
    // the box was emptied by sending: if a word was composing, its commit that follows is not taken back in
    sent() { clearedAt = composing ? now() : 0 },
    get composing() { return composing },
  }
}
