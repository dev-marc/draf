package run.draf.watch.core

import java.math.RoundingMode
import java.text.NumberFormat
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToLong

const val DASH = "–"

private fun number(value: Double, decimals: Int, locale: Locale, rounding: RoundingMode = RoundingMode.HALF_UP): String =
    NumberFormat.getNumberInstance(locale).apply {
        minimumFractionDigits = decimals
        maximumFractionDigits = decimals
        roundingMode = rounding
    }.format(value)

fun formatKm(metres: Double, locale: Locale): String = number(metres / 1000, 2, locale)

/** For the dimmed screen, which is up to a minute behind. Never more than was covered. */
fun formatShortKm(metres: Double, locale: Locale): String = number(metres / 1000, 1, locale, RoundingMode.DOWN)

fun formatDuration(ms: Long): String {
    val total = ms / 1000
    val (h, m, s) = Triple(total / 3600, total % 3600 / 60, total % 60)
    return if (h > 0) "%d:%02d:%02d".format(Locale.ROOT, h, m, s) else "%d:%02d".format(Locale.ROOT, m, s)
}

/** A pace in minutes per kilometre or a speed in km/h, depending on the type. */
fun formatRate(type: ActivityType, sPerKm: Double?, locale: Locale): String = when {
    sPerKm == null -> DASH
    type.usesSpeed -> number(3600 / sPerKm, 1, locale)
    else -> formatDuration(sPerKm.roundToLong() * 1000)
}

fun averageSPerKm(totals: Totals): Double? =
    if (totals.distanceM >= 1 && totals.elapsedMs > 0) totals.elapsedMs / totals.distanceM else null

fun formatTime(t: Long, utcOffsetMin: Int): String =
    DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT).format(Instant.ofEpochMilli(t).atOffset(ZoneOffset.ofTotalSeconds(utcOffsetMin * 60)))
