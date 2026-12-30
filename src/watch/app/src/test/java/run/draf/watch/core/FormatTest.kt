package run.draf.watch.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.Locale

class FormatTest {
    private val nl = Locale.forLanguageTag("nl")
    private val en = Locale.ENGLISH

    @Test
    fun `distance`() {
        assertEquals("5,84", formatKm(5842.0, nl))
        assertEquals("5.84", formatKm(5842.0, en))
        assertEquals("0,00", formatKm(0.0, nl))
        assertEquals("5,8", formatShortKm(5899.0, nl))
    }

    @Test
    fun `time`() {
        assertEquals("0:00", formatDuration(999))
        assertEquals("32:10", formatDuration(1_930_999))
        assertEquals("1:04:05", formatDuration(3_845_000))
        assertEquals("14:32", formatTime(1_798_032_720_000, 60))
    }

    @Test
    fun `pace on foot and speed on wheels`() {
        assertEquals("5:30", formatRate(ActivityType.ROAD, 330.2, nl))
        assertEquals("25,8", formatRate(ActivityType.CYCLING, 139.5, nl))
        assertEquals("25.8", formatRate(ActivityType.OTHER, 139.5, en))
        assertEquals(DASH, formatRate(ActivityType.ROAD, null, nl))
        assertEquals(330.0, averageSPerKm(Totals(1_650_000, 5000.0, 9))!!, 1e-9)
        assertNull(averageSPerKm(Totals(1_650_000, 0.0, 0)))
    }
}
