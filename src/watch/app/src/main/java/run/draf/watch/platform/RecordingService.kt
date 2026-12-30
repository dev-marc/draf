package run.draf.watch.platform

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import run.draf.watch.MainActivity
import run.draf.watch.R

private const val CHANNEL = "recording"
private const val NOTIFICATION_ID = 1
private const val PAUSED = "paused"
private const val ELAPSED = "elapsed"
private const val STOP = "stop"

/** Keeps the app running during an activity, also with the wrist down, and shows on the watch face that one is running. */
class RecordingService : Service() {
    private val wakeLock by lazy {
        getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "draf:recording")
            .apply { setReferenceCounted(false) }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null || intent.action == STOP) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            // Not when a new start already waits: Android closes an app whose service stops before it is in the foreground.
            stopSelf(startId)
            return START_NOT_STICKY
        }
        val isPaused = intent.getBooleanExtra(PAUSED, false)
        startForeground(NOTIFICATION_ID, notification(isPaused, intent.getLongExtra(ELAPSED, 0)), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        // Otherwise the processor may sleep between two positions. Not needed in a pause, when GPS is off.
        if (isPaused) wakeLock.release() else holdWakeLock()
        // After a crash the runner decides whether to go on: Draf cannot know whether they still run.
        return START_NOT_STICKY
    }

    /** Without a time limit, because an activity has none. onDestroy releases it. */
    @SuppressLint("WakelockTimeout")
    private fun holdWakeLock() = wakeLock.acquire()

    override fun onDestroy() {
        wakeLock.release()
        super.onDestroy()
    }

    private fun notification(isPaused: Boolean, elapsedMs: Long): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.notification_channel), NotificationManager.IMPORTANCE_LOW),
        )
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val text = getString(if (isPaused) R.string.paused else R.string.notification_recording)
        val builder = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.notification)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(text)
            .setContentIntent(open)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setOngoing(true)
        // The watch counts the time itself, so the notification needs no updates.
        val part = if (isPaused) Status.TextPart(text) else Status.StopwatchPart(SystemClock.elapsedRealtime() - elapsedMs)
        OngoingActivity.Builder(this, NOTIFICATION_ID, builder)
            .setStaticIcon(R.drawable.notification)
            .setTouchIntent(open)
            .setStatus(Status.Builder().addTemplate("#part#").addPart("part", part).build())
            .build()
            .apply(this)
        return builder.build()
    }

    companion object {
        private fun intent(context: Context) = Intent(context, RecordingService::class.java)

        fun show(context: Context, isPaused: Boolean, elapsedMs: Long) {
            context.startForegroundService(intent(context).putExtra(PAUSED, isPaused).putExtra(ELAPSED, elapsedMs))
        }

        /** The service already runs, except after a failed start. Never a reason to stop the activity. */
        fun pause(context: Context) = tryTo { show(context, isPaused = true, 0) }

        /** As a command, so that a start just before it is always handled first. Android closes the app otherwise. */
        fun stop(context: Context) = tryTo { context.startService(intent(context).setAction(STOP)) }

        private fun tryTo(action: () -> Unit) {
            try {
                action()
            } catch (_: IllegalStateException) {
                // Not allowed when Draf is not visible, and then there is nothing to change.
            } catch (_: SecurityException) {
                // The location permission was taken away.
            }
        }
    }
}
