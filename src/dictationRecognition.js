// The recognizer a dictation session uses (src/useDictation.js createDictation's Recognition): the browser's own speech service where it
// has one, else the server's transcription (src/serverDictation.js → POST /api/dictation, the meetings' model) — the desktop app's
// Chromium has no speech service, the Android app's WebView and Firefox none at all. Decided per session (new Recognition()), so the desktop
// app's mark on <html> is there by then. One place for every box with a mic: the chat composer (Composer.vue) and 「말로 답하기」 of a mail
// reply's questions (MailReplyAsk.vue). → {Recognition (null: no way to listen here), desktop: () => boolean}
import { recognizerOf } from './useDictation.js'
import { serverRecognition, canRecord, postPiece } from './serverDictation.js'
import { startCapture } from './components/meetings/capture.js'
import { freshToken, refreshToken } from './api.js'
import { BASE } from './base.js'

export function dictationRecognition(w = window) {
  const desktop = () => w.document.documentElement.classList.contains('pgl-desktop')
  const browserSR = recognizerOf(w)
  const ServerSR = canRecord(w) ? serverRecognition({
    media: () => w.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),
    capture: startCapture,
    post: (blob) => postPiece(blob, { base: BASE, token: freshToken, refresh: refreshToken }),
  }) : null
  const Recognition = (browserSR || ServerSR) ? function Recognition() { return new ((desktop() || !browserSR) && ServerSR ? ServerSR : browserSR)() } : null
  return { Recognition, desktop }
}
