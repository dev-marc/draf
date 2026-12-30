package run.draf.watch

import android.app.Application
import run.draf.watch.core.Controller
import run.draf.watch.core.NewRun
import run.draf.watch.data.SqliteRunStore
import run.draf.watch.platform.GpsSource
import java.util.TimeZone
import java.util.UUID

/** Holds the recording, so that it does not depend on the screen. */
class DrafApp : Application() {
    val store by lazy { SqliteRunStore(this) }

    val controller: Controller by lazy {
        Controller(
            store = store,
            source = GpsSource(this, onFix = { controller.onFix(it) }, onAvailable = { controller.onAvailable(it) }),
            now = System::currentTimeMillis,
            newRun = { type ->
                val now = System.currentTimeMillis()
                val zone = TimeZone.getDefault()
                NewRun(UUID.randomUUID().toString(), type, now, zone.getOffset(now) / 60_000, zone.id)
            },
        )
    }
}
