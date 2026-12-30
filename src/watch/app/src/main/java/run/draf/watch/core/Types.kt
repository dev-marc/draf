package run.draf.watch.core

/** One position. `t` is in UTC milliseconds, from GPS and not from the clock of the watch. */
data class Fix(
    val t: Long,
    val lat: Double,
    val lon: Double,
    val alt: Double? = null,
    val mslAlt: Double? = null,
    val acc: Double? = null,
)

enum class RunStatus(val id: String) { RECORDING("recording"), PAUSED("paused"), FINISHED("finished") }

data class Segment(val seq: Int, val startedAt: Long, val endedAt: Long?)

data class NewRun(
    val id: String,
    val type: ActivityType,
    val startedAt: Long,
    /** Minutes east of UTC at the start: 60 in the Dutch winter. */
    val utcOffsetMin: Int,
    val timeZone: String,
)

data class Totals(val elapsedMs: Long, val distanceM: Double, val pointCount: Int)

data class RunData(val run: NewRun, val status: RunStatus, val segments: List<SegmentData>)

data class SegmentData(val segment: Segment, val fixes: List<Fix>)
