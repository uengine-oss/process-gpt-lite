package org.uengine.pgptpro

/**
 * The look of the app's own screens (the first 「서버 고르기」 and 「서버 · 알람 설정」 — change android-server-select-screen), after Lite's
 * sign-in screen (src/views/LoginView.vue · src/styles/base.css): a sky from top to bottom, the 「process gpt」 wordmark, round fields with
 * the text in the middle, a dark round button (a light one at night). Every colour is set here for both the light and the dark phone —
 * none is left to the theme: the theme is DayNight, and a field whose text colour came from it was white on its white box in a phone's
 * dark mode (2026-12-19 recording 0:05~0:20 「여기에 입력하는데 글자가 안 보입니다」).
 * Colours are ARGB ints so the JVM test can measure the contrast (SetupLookTest) without android.graphics.
 */
data class SetupLook(
    val night: Boolean,
    /** the sky, top · middle · bottom */
    val sky: IntArray,
    val ink: Int,
    val soft: Int,
    val faint: Int,
    val attention: Int,
    /** a field's box (translucent over the sky), its text, its hint, its outline */
    val field: Int,
    val fieldText: Int,
    val fieldHint: Int,
    val fieldLine: Int,
    /** the main button and its text */
    val button: Int,
    val buttonText: Int,
    /** a chip that is not chosen */
    val chip: Int,
    /** the wordmark's 「gpt」 */
    val mark: Int,
    /** the status bar over the sky's top */
    val statusBar: Int,
) {
    companion object {
        fun of(night: Boolean) = if (night) SetupLook(
            night = true,
            sky = intArrayOf(0xFF0B1026.toInt(), 0xFF1A2340.toInt(), 0xFF2A2740.toInt()),
            ink = 0xFFF5F5F7.toInt(), soft = 0xCCF5F5F7.toInt(), faint = 0x99F5F5F7.toInt(), attention = 0xFFFF8A5B.toInt(),
            field = 0x1FFFFFFF, fieldText = 0xFFF5F5F7.toInt(), fieldHint = 0x99F5F5F7.toInt(), fieldLine = 0x33FFFFFF,
            button = 0xFFF5F5F7.toInt(), buttonText = 0xFF1D1D1F.toInt(), chip = 0x1FFFFFFF,
            mark = 0x99F5F5F7.toInt(), statusBar = 0xFF0B1026.toInt(),
        ) else SetupLook(
            night = false,
            sky = intArrayOf(0xFF8AA3D3.toInt(), 0xFFBFCDE8.toInt(), 0xFFF3DDCB.toInt()),
            ink = 0xFF1D1D1F.toInt(), soft = 0xD91D1D1F.toInt(), faint = 0xCC1D1D1F.toInt(), attention = 0xFFB3261E.toInt(),
            field = 0x99FFFFFF.toInt(), fieldText = 0xFF1D1D1F.toInt(), fieldHint = 0x8C1D1D1F.toInt(), fieldLine = 0x1A1D1D1F,
            button = 0xFF1D1D1F.toInt(), buttonText = 0xFFF5F5F7.toInt(), chip = 0x99FFFFFF.toInt(),
            mark = 0x991D1D1F.toInt(), statusBar = 0xFF8AA3D3.toInt(),
        )

        // ---- contrast (WCAG 2.x): what the test holds every text on its background to ----
        /** `top` drawn over the opaque `under` */
        fun over(top: Int, under: Int): Int {
            val a = (top ushr 24) / 255.0
            fun ch(s: Int) = (((top shr s) and 0xFF) * a + ((under shr s) and 0xFF) * (1 - a)).toInt()
            return (0xFF shl 24) or (ch(16) shl 16) or (ch(8) shl 8) or ch(0)
        }
        private fun lum(c: Int): Double {
            fun l(s: Int): Double { val v = ((c shr s) and 0xFF) / 255.0; return if (v <= 0.03928) v / 12.92 else Math.pow((v + 0.055) / 1.055, 2.4) }
            return 0.2126 * l(16) + 0.7152 * l(8) + 0.0722 * l(0)
        }
        /** the contrast ratio of two opaque colours (1 … 21) */
        fun contrast(a: Int, b: Int): Double { val x = lum(a); val y = lum(b); return (maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05) }
    }
}
