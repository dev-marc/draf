package run.draf.watch.core

/**
 * In the order of the screen. The rules are those of src/app/src/core/activityType.ts. The IDs are stored: never change one.
 * Swimming is left out on purpose: GPS does not work under water, and neither does a touch screen.
 */
enum class ActivityType(
    val id: String,
    /** Faster than this, GPS must be wrong. In metres per second. */
    val maxSpeedMps: Double,
    /** Whether it shows km/h instead of a pace. */
    val usesSpeed: Boolean,
) {
    ROAD("road", ON_FOOT, false),
    TRAIL("trail", ON_FOOT, false),
    BOOTCAMP("bootcamp", ON_FOOT, false),
    WALKING("walking", ON_FOOT, false),
    CYCLING("cycling", ON_WHEELS, true),
    MOUNTAINBIKING("mountainbiking", ON_WHEELS, true),
    OTHER("other", ON_WHEELS, true);

    companion object {
        /** Slower than this counts as standing still. In metres per second. */
        const val MIN_SPEED_MPS = 0.5
        val FIRST = ROAD

        fun of(id: String?): ActivityType = entries.find { it.id == id } ?: FIRST
    }
}

/** 36 km/h. */
private const val ON_FOOT = 10.0

/** 100 km/h. */
private const val ON_WHEELS = 100 / 3.6
