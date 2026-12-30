package run.draf.watch.core

/** The same as on the phone. */
const val HOLD_MS = 2000L

/** How far the hold is, from 0 to 1. */
fun holdProgress(pressedAt: Long?, now: Long): Float =
    if (pressedAt == null) 0f else ((now - pressedAt).toFloat() / HOLD_MS).coerceIn(0f, 1f)
