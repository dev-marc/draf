package run.draf.watch.core

// The current pace, by the same rules as in src/app/src/core/live.ts.

private const val WINDOW_MS = 15_000L

/** Over a shorter time, one inaccurate position would decide the pace. */
private const val MIN_WINDOW_MS = 5_000L

/** `distanceM` is without the minimum step, so that a slow pace does not go up and down. */
private data class Moment(val t: Long, val distanceM: Double)

/** `sPerKm` is null when standing still, and as long as there is not enough to calculate it. */
class Pace private constructor(private val recent: List<Moment>, val sPerKm: Double?) {
    /** Adds a fix that fits the one before. `from` is where the last step began. */
    fun follow(from: Fix, fix: Fix, counted: Boolean, distanceM: Double): Pace {
        val now = Moment(fix.t, distanceM + if (counted) 0.0 else haversineM(from, fix))
        val next = recent.filter { it.t >= fix.t - WINDOW_MS } + now
        val first = next.first()
        val time = fix.t - first.t
        val speed = if (time >= MIN_WINDOW_MS) (now.distanceM - first.distanceM) * 1000 / time else 0.0
        return Pace(next, if (speed >= ActivityType.MIN_SPEED_MPS) 1000 / speed else null)
    }

    companion object {
        val NONE = Pace(emptyList(), null)
    }
}
