package org.uengine.pgptpro

import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The first screen's text is readable on the light and the dark phone (change android-server-select-screen — 2026-12-19 recording
 * 「여기에 입력하는데 글자가 안 보입니다」: the field's text took the dark theme's white on a white box, contrast 1:1). Every text is held
 * to its background drawn over each colour of the sky (top · middle · bottom) — WCAG 2.x: the field and the button 7, every other text 4.5, a field's hint 3.
 */
class SetupLookTest {
    private val looks = listOf(SetupLook.of(false), SetupLook.of(true))
    private fun worst(text: Int, box: Int?, look: SetupLook) = look.sky.minOf { sky ->
        val under = if (box == null) sky else SetupLook.over(box, sky)
        SetupLook.contrast(SetupLook.over(text, under), under)
    }

    @Test fun theFieldsTextIsReadableInBothThemes() {
        for (l in looks) {
            val c = worst(l.fieldText, l.field, l)
            assertTrue("field text ${if (l.night) "dark" else "light"}: $c", c >= 7.0)
        }
    }

    @Test fun theFieldsHintIsReadableInBothThemes() {
        for (l in looks) {
            val c = worst(l.fieldHint, l.field, l)
            assertTrue("field hint ${if (l.night) "dark" else "light"}: $c", c >= 3.0)
        }
    }

    @Test fun theButtonAndTheWordsOnTheSkyAreReadable() {
        for (l in looks) {
            val b = SetupLook.contrast(l.buttonText, l.button)
            assertTrue("button ${if (l.night) "dark" else "light"}: $b", b >= 7.0)
            for ((name, color, min) in listOf(Triple("ink", l.ink, 4.5), Triple("soft", l.soft, 4.5), Triple("faint", l.faint, 4.5))) {
                val c = worst(color, null, l)
                assertTrue("$name on the sky ${if (l.night) "dark" else "light"}: $c", c >= min)
            }
        }
    }

    @Test fun theOldFieldWasUnreadableInTheDarkTheme() {
        // what the phone showed before: the dark theme's primary text (near white) on the field's own white box
        val before = SetupLook.contrast(0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt())
        assertTrue(before < 1.1)
    }
}
