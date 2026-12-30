package run.draf.watch

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.wear.ambient.AmbientLifecycleObserver
import androidx.wear.compose.foundation.BasicSwipeToDismissBox
import run.draf.watch.core.ActivityType
import run.draf.watch.core.RecorderState
import run.draf.watch.platform.hasPreciseLocation
import run.draf.watch.ui.Ambient
import run.draf.watch.ui.DrafScreen

private const val TYPE = "type"

class MainActivity : ComponentActivity() {
    private val app get() = application as DrafApp
    private val controller get() = app.controller

    private var hasLocation by mutableStateOf(false)
    private var ambient by mutableStateOf<Ambient?>(null)
    private var isVisible = false
    private var startAfterAsking = ActivityType.FIRST

    private val askLocation = registerForActivityResult(RequestMultiplePermissions()) {
        hasLocation = hasPreciseLocation(this)
        // Android no longer shows the question after two refusals. It looks the same when the question was swiped away.
        if (!hasLocation && !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION)) openSettings()
        searchIfNeeded()
    }

    /** Recording also works without notifications. */
    private val askNotifications = registerForActivityResult(RequestPermission()) { controller.start(startAfterAsking) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startAfterAsking = ActivityType.of(savedInstanceState?.getString(TYPE))
        controller.recover()
        lifecycle.addObserver(AmbientLifecycleObserver(this, mainExecutor, object : AmbientLifecycleObserver.AmbientLifecycleCallback {
            override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) {
                ambient = Ambient(0, ambientDetails.burnInProtectionRequired)
                // Nobody looks at the start screen now.
                controller.stopSearch()
            }

            override fun onUpdateAmbient() {
                ambient = ambient?.let { it.copy(update = it.update + 1) }
            }

            override fun onExitAmbient() {
                ambient = null
                searchIfNeeded()
            }
        }))
        setContent {
            // Swiping to the right goes back. Wear OS 6 does this itself.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA) {
                Content()
            } else {
                BasicSwipeToDismissBox(onDismissed = onBackPressedDispatcher::onBackPressed) { isBackground -> if (!isBackground) Content() }
            }
        }
    }

    @Composable
    private fun Content() {
        DrafScreen(
            controller = controller,
            hasLocation = hasLocation,
            ambient = ambient,
            firstType = app.store::lastType,
            onType = app.store::saveType,
            onAskLocation = {
                askLocation.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
            },
            onStart = {
                startAfterAsking = it
                askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
            },
            onReady = ::searchIfNeeded,
        )
    }

    /** Android can close the screen while the question about notifications is open. */
    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(TYPE, startAfterAsking.id)
    }

    override fun onStart() {
        super.onStart()
        isVisible = true
        // The runner can have changed it in the settings.
        hasLocation = hasPreciseLocation(this)
        searchIfNeeded()
    }

    override fun onStop() {
        isVisible = false
        controller.stopSearch()
        super.onStop()
    }

    /** GPS only searches while the start screen is visible. */
    private fun searchIfNeeded() {
        val view = controller.view.value
        if (isVisible && ambient == null && hasLocation && view.state is RecorderState.Idle && view.saved == null) controller.search()
    }

    private fun openSettings() =
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
}
