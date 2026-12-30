package run.draf.watch.platform

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import run.draf.watch.core.Fix
import run.draf.watch.core.LocationSource

private const val INTERVAL_MS = 1000L

fun hasPreciseLocation(context: Context): Boolean =
    context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

/**
 * The GPS of the watch itself. The combined source of Google can use the GPS of a phone nearby, and stops when the phone goes away.
 * During a recording, RecordingService keeps the app running.
 */
class GpsSource(
    private val context: Context,
    private val onFix: (Fix) -> Unit,
    private val onAvailable: (Boolean) -> Unit,
) : LocationSource {
    private val manager = context.getSystemService(LocationManager::class.java)

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) = onFix(location.toFix())
        override fun onProviderDisabled(provider: String) = onAvailable(false)
        override fun onProviderEnabled(provider: String) = onAvailable(true)
    }

    override fun search() = listen()

    override fun start(elapsedMs: Long) {
        // The service may not start without this permission, and Android would then close the app.
        if (!hasPreciseLocation(context)) throw SecurityException("no_precise_location")
        RecordingService.show(context, isPaused = false, elapsedMs)
        listen()
    }

    override fun resume(elapsedMs: Long) = start(elapsedMs)

    override fun pause() {
        manager.removeUpdates(listener)
        // Without the permission, Android closes an app that starts this kind of service. After a crash it does not run yet.
        if (hasPreciseLocation(context)) RecordingService.pause(context) else RecordingService.stop(context)
    }

    override fun stop() {
        manager.removeUpdates(listener)
        RecordingService.stop(context)
    }

    /** Throws a SecurityException without permission. A second request replaces the first. */
    @SuppressLint("MissingPermission") // The controller handles the exception.
    private fun listen() {
        val request = LocationRequest.Builder(INTERVAL_MS)
            .setQuality(LocationRequest.QUALITY_HIGH_ACCURACY)
            // Positions that come slightly early must not be skipped.
            .setMinUpdateIntervalMillis(INTERVAL_MS / 2)
            .build()
        // The main thread, on which everything of the recording runs.
        manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, request, context.mainExecutor, listener)
        onAvailable(manager.isProviderEnabled(LocationManager.GPS_PROVIDER))
    }
}

fun Location.toFix() = Fix(
    t = time,
    lat = latitude,
    lon = longitude,
    alt = if (hasAltitude()) altitude else null,
    mslAlt = if (hasMslAltitude()) mslAltitudeMeters else null,
    acc = if (hasAccuracy()) accuracy.toDouble() else null,
)
