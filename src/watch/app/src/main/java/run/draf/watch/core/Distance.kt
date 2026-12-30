package run.draf.watch.core

import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

// The same rules as in src/app/src/core/distance.ts and analysis/geo.ts.

private const val EARTH_RADIUS_M = 6_371_008.8
private const val MAX_ACCURACY_M = 30.0
private const val MIN_STEP_M = 3.0

private fun rad(degrees: Double): Double = degrees * PI / 180

fun haversineM(a: Fix, b: Fix): Double {
    val h = sin(rad(b.lat - a.lat) / 2).pow(2) +
        cos(rad(a.lat)) * cos(rad(b.lat)) * sin(rad(b.lon - a.lon) / 2).pow(2)
    return 2 * EARTH_RADIUS_M * asin(min(1.0, sqrt(h)))
}

fun isUsable(fix: Fix): Boolean = fix.acc == null || fix.acc <= MAX_ACCURACY_M

/** Whether someone can have moved from one fix to the other; less than the minimum step always fits. */
fun fits(type: ActivityType, from: Fix, to: Fix): Boolean {
    val step = haversineM(from, to)
    return step < MIN_STEP_M || step <= type.maxSpeedMps * (to.t - from.t) / 1000
}

/** Distance from the last counted point, or 0 when the step does not count (yet). */
fun countedStepM(type: ActivityType, anchor: Fix, fix: Fix): Double {
    val step = haversineM(anchor, fix)
    return if (step >= MIN_STEP_M && fits(type, anchor, fix)) step else 0.0
}
