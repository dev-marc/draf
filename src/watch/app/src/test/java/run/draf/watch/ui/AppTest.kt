package run.draf.watch.ui

import android.Manifest
import android.app.Application
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationManager
import android.os.Looper
import android.os.SystemClock
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeRight
import androidx.compose.ui.semantics.SemanticsActions
import androidx.lifecycle.Lifecycle
import com.google.android.wearable.compat.WearableActivityController
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import run.draf.watch.DrafApp
import run.draf.watch.MainActivity
import run.draf.watch.core.ActivityType
import run.draf.watch.core.RecorderState
import run.draf.watch.platform.RecordingService
import java.time.Duration

/** The real app with a made-up GPS. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "en-w226dp-h226dp-round-watch-340dpi")
class AppTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private val app = ApplicationProvider.getApplicationContext<DrafApp>()
    private val gps = shadowOf(app.getSystemService(LocationManager::class.java))
    private val state get() = app.controller.view.value.state
    private val isListening get() = gps.getLegacyLocationRequests(LocationManager.GPS_PROVIDER).isNotEmpty()

    @Before
    fun allow() {
        gps.setProviderEnabled(LocationManager.GPS_PROVIDER, true)
        shadowOf(app as Application).grantPermissions(
            Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.POST_NOTIFICATIONS,
        )
    }

    private var lastT = 0L

    private fun move(count: Int, from: Int = 0, metres: Float = 5f) {
        val start = maxOf(System.currentTimeMillis(), lastT)
        lastT = start + count * 1000L
        for (i in 1..count) {
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1))
            gps.simulateLocation(Location(LocationManager.GPS_PROVIDER).apply {
                time = start + i * 1000L
                elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
                latitude = -45 + (from + i) * 4 / 111195.0
                longitude = -30.0
                accuracy = metres
            })
        }
        shadowOf(Looper.getMainLooper()).idle()
        compose.waitForIdle()
    }

    /** In small steps, so that the screen is drawn in between, as on a watch. */
    private fun pass(ms: Long) {
        val end = compose.mainClock.currentTime + ms
        do {
            compose.waitForIdle()
            compose.mainClock.advanceTimeByFrame()
        } while (compose.mainClock.currentTime < end)
        compose.waitForIdle()
    }

    private fun launch() = ActivityScenario.launch(MainActivity::class.java).also { compose.waitForIdle() }
    private fun tap(text: String) {
        compose.onNodeWithText(text).performClick()
        compose.waitForIdle()
    }

    @Test
    fun `records from Start to Stop without a phone`() {
        launch().use {
            assertTrue("GPS searches at once", isListening)
            compose.onNodeWithText("Searching for GPS…").assertIsDisplayed()
            move(1)
            compose.onNodeWithText("GPS good").assertIsDisplayed()
            tap("START")
            val intent = shadowOf(app as Application).nextStartedService
            assertEquals(RecordingService::class.java.name, intent.component!!.className)
            move(6, from = 1)
            compose.onNodeWithContentDescription("Km 0.02").assertIsDisplayed()
            tap("PAUSE")
            assertFalse("GPS is off in a pause", isListening)
            tap("RESUME")
            assertTrue(isListening)
            tap("PAUSE")
            compose.mainClock.autoAdvance = false
            compose.onNodeWithText("STOP").performTouchInput { down(center) }
            pass(2100)
            compose.mainClock.autoAdvance = true
            compose.onNodeWithText("SAVED").performTouchInput { up() }
            compose.waitForIdle()
            compose.onNodeWithText("SAVED").assertIsDisplayed()
            assertFalse(isListening)
            assertNull(app.store.loadUnfinished())
            tap("SAVED")
            compose.onNodeWithText("START").assertIsDisplayed()
            assertTrue(isListening)
        }
    }

    @Test
    fun `stop needs a hold of two seconds on the button`() {
        launch().use {
            tap("START")
            tap("PAUSE")
            // Otherwise the test itself would wait until the hold is complete.
            compose.mainClock.autoAdvance = false
            val stop = compose.onNodeWithText("STOP")
            stop.performTouchInput { down(center) }
            pass(1800)
            compose.onNodeWithText("Keep holding").assertIsDisplayed()
            compose.onAllNodesWithText("STOP")[0].performTouchInput { up() }
            pass(500)
            assertTrue(state is RecorderState.Active)
            compose.onNodeWithText("Hold for 2 seconds").assertIsDisplayed()

            stop.performTouchInput {
                down(center)
                moveTo(androidx.compose.ui.geometry.Offset(center.x, -40f))
            }
            pass(2500)
            assertTrue("sliding off undoes it", state is RecorderState.Active)
            stop.performTouchInput { up() }

            stop.performTouchInput { click() }
            pass(2500)
            assertTrue("a tap does nothing", state is RecorderState.Active)
        }
    }

    @Test
    fun `a screen reader gets a question instead of a hold`() {
        launch().use {
            tap("START")
            tap("PAUSE")
            compose.onNodeWithText("STOP").performSemanticsAction(SemanticsActions.OnClick)
            compose.onNodeWithText("Stop activity?").assertIsDisplayed()
            tap("CANCEL")
            assertTrue(state is RecorderState.Active)
            compose.onNodeWithText("STOP").performSemanticsAction(SemanticsActions.OnClick)
            tap("STOP")
            assertNotNull(app.controller.view.value.saved)
        }
    }

    @Test
    fun `every type can be chosen, and the choice stays`() {
        val names = listOf("Road running", "Trailrunning", "Bootcamp", "Walking", "Cycling", "Mountainbiking", "Other")
        assertEquals(ActivityType.entries.size, names.size)
        launch().use {
            var shown = names.first()
            for (name in names) {
                tap(shown)
                compose.onNode(hasScrollToIndexAction()).performScrollToNode(hasText(name))
                tap(name)
                compose.onNodeWithText("START").assertIsDisplayed()
                compose.onNodeWithText(name).assertIsDisplayed()
                shown = name
            }
            tap("Other")
            compose.onNodeWithText("Other").assertIsSelected()
            tap("Other")
            tap("START")
            assertEquals(ActivityType.OTHER, (state as RecorderState.Active).run.type)
        }
        assertEquals(ActivityType.OTHER, app.store.lastType())
    }

    @Test
    fun `explains what is needed without the precise location`() {
        shadowOf(app as Application).denyPermissions(Manifest.permission.ACCESS_FINE_LOCATION)
        launch().use {
            compose.onNodeWithText("LOCATION").assertIsDisplayed()
            compose.onAllNodesWithText("START").assertCountEquals(0)
            assertFalse(isListening)
        }
    }

    @Test
    fun `recording goes on when the app is not visible, but searching does not`() {
        launch().use { scenario ->
            assertTrue(isListening)
            scenario.moveToState(Lifecycle.State.CREATED)
            assertFalse("no GPS for a start screen that nobody sees", isListening)
            scenario.moveToState(Lifecycle.State.RESUMED)
            compose.waitForIdle()
            tap("START")
            scenario.moveToState(Lifecycle.State.CREATED)
            assertTrue(isListening)
            move(5)
            assertEquals(5, (state as RecorderState.Active).pointCount)
        }
        assertTrue("also after the screen was closed", isListening)
    }

    @Test
    fun `shows no old pace when GPS is weak`() {
        launch().use {
            tap("START")
            move(10)
            compose.onNodeWithContentDescription("Pace 4:10").assertIsDisplayed()
            move(1, from = 10, metres = 45f)
            compose.onNodeWithContentDescription("Pace –").assertIsDisplayed()
            compose.onNodeWithContentDescription("GPS weak 0.04").assertIsDisplayed()
        }
    }

    @Test
    fun `resuming without the permission asks for it, and starts no service`() {
        launch().use {
            tap("START")
            tap("PAUSE")
        }
        shadowOf(app as Application).clearStartedServices()
        shadowOf(app as Application).denyPermissions(Manifest.permission.ACCESS_FINE_LOCATION)
        // Also when the screen does not know it yet.
        app.controller.resume()
        assertTrue(app.controller.view.value.startFailed)
        generateSequence { shadowOf(app as Application).nextStartedService }.forEach { assertEquals("stop", it.action) }
        launch().use { scenario ->
            tap("RESUME")
            scenario.onActivity {
                assertEquals("android.content.pm.action.REQUEST_PERMISSIONS", shadowOf(it).nextStartedActivityForResult.intent.action)
            }
            assertTrue((state as RecorderState.Active).isPaused)
            assertNull(shadowOf(app as Application).nextStartedService)
        }
    }

    @Test
    fun `starts nothing without the precise location`() {
        shadowOf(app as Application).denyPermissions(Manifest.permission.ACCESS_FINE_LOCATION)
        app.controller.start(ActivityType.ROAD)
        assertTrue(app.controller.view.value.startFailed)
        assertEquals("stop", shadowOf(app as Application).nextStartedService.action)
        assertNull(shadowOf(app as Application).nextStartedService)
    }

    @Test
    fun `the saved screen closes by itself`() {
        launch().use {
            tap("START")
            tap("PAUSE")
            compose.mainClock.autoAdvance = false
            compose.onNodeWithText("STOP").performSemanticsAction(SemanticsActions.OnClick)
            pass(100)
            compose.onNodeWithText("STOP").performClick()
            pass(5000)
            compose.onNodeWithText("SAVED").assertIsDisplayed()
            pass(5500)
            compose.onNodeWithText("START").assertIsDisplayed()
        }
    }

    @Test
    fun `the dimmed screen changes once per minute, and does not search`() {
        launch().use {
            val ambient = WearableActivityController.latest
            compose.runOnUiThread { ambient.onEnterAmbient(android.os.Bundle()) }
            assertFalse("no GPS for a start screen that nobody sees", isListening)
            compose.runOnUiThread { ambient.onExitAmbient() }
            assertTrue(isListening)
            compose.waitForIdle()
            tap("START")
            compose.runOnUiThread { ambient.onEnterAmbient(android.os.Bundle()) }
            compose.onNodeWithText("0.0").assertIsDisplayed()
            compose.onNodeWithText("0 MIN").assertIsDisplayed()
            move(60)
            compose.onNodeWithText("0.0").assertIsDisplayed()
            compose.runOnUiThread { ambient.onUpdateAmbient() }
            compose.onNodeWithText("0.2").assertIsDisplayed()
            compose.runOnUiThread { ambient.onExitAmbient() }
            compose.onNodeWithContentDescription("Km 0.24").assertIsDisplayed()
        }
    }

    @Test
    fun `going back from the types keeps Draf open`() {
        launch().use { scenario ->
            tap("Road running")
            scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
            compose.onNodeWithText("START").assertIsDisplayed()
            tap("Road running")
            compose.onNode(hasScrollToIndexAction()).performTouchInput { swipeRight(startX = 5f) }
            compose.waitForIdle()
            compose.onNodeWithText("START").assertIsDisplayed()
            assertEquals(Lifecycle.State.RESUMED, scenario.state)
        }
    }

    @Test
    fun `the service is of the type location, and stays awake only while recording`() {
        val service = Robolectric.buildService(RecordingService::class.java).create().get()
        val intent = android.content.Intent(app, RecordingService::class.java)
        assertEquals("never starts by itself", android.app.Service.START_NOT_STICKY, service.onStartCommand(intent.putExtra("paused", false), 0, 1))
        val shown = shadowOf(service).lastForegroundNotification
        assertTrue("on the watch face", shown.extras.containsKey("android.wearable.ongoingactivities.EXTENSIONS"))
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION, service.foregroundServiceType)
        assertTrue(org.robolectric.shadows.ShadowPowerManager.getLatestWakeLock().isHeld)
        service.onStartCommand(intent.putExtra("paused", true), 0, 2)
        assertFalse(org.robolectric.shadows.ShadowPowerManager.getLatestWakeLock().isHeld)
        service.onStartCommand(android.content.Intent("stop"), 0, 3)
        assertTrue(shadowOf(service).isStoppedBySelf)
        service.onStartCommand(intent.putExtra("paused", false), 0, 4)
        service.onDestroy()
        assertFalse(org.robolectric.shadows.ShadowPowerManager.getLatestWakeLock().isHeld)
    }
}
