package run.draf.watch.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.text.TextLayoutResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.ParameterizedRobolectricTestRunner.Parameters
import org.robolectric.RuntimeEnvironment
import run.draf.watch.R
import run.draf.watch.core.ActivityType
import run.draf.watch.core.GpsStatus
import run.draf.watch.core.Saved
import run.draf.watch.core.Totals
import java.io.File
import kotlin.math.hypot

/** Draws every screen on both sizes of the Galaxy Watch 7, and measures whether all text fits on the round screen. */
@RunWith(ParameterizedRobolectricTestRunner::class)
class ScreensTest(private val language: String, private val mm: Int, private val fontScale: Float) {
    @get:Rule
    val compose = createComposeRule()

    companion object {
        /** 1.24 is the largest text size of Wear OS. */
        @JvmStatic
        @Parameters(name = "{0}, {1} mm, text {2}")
        fun all() = listOf("en", "nl").flatMap { language -> listOf(40, 44).flatMap { mm -> listOf(1f, 1.24f).map { arrayOf<Any>(language, mm, it) } } }
    }

    private fun check(name: String, maySkip: Set<Int> = emptySet(), screen: @Composable () -> Unit) {
        val dp = if (mm == 40) 203 else 226
        RuntimeEnvironment.setQualifiers("$language-w${dp}dp-h${dp}dp-round-watch-340dpi")
        RuntimeEnvironment.setFontScale(fontScale)
        lateinit var view: android.view.View
        compose.setContent {
            view = LocalView.current
            screen()
        }
        compose.waitForIdle()
        val folder = File(System.getProperty("draf.screens")!!).apply { mkdirs() }
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        compose.runOnIdle { view.draw(Canvas(bitmap)) }
        File(folder, "$name-$language-$mm-$fontScale.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }

        val texts = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true).fetchSemanticsNodes()
            .filter { node -> maySkip.none { string(it) == node.text } }
        assertTrue(name, texts.isNotEmpty())
        val radius = view.width / 2f
        for (node in texts) {
            val box = node.ink()
            assertTrue("$name: \"${node.text}\" is cut off", !node.layout().hasVisualOverflow)
            for (x in listOf(box.left, box.right)) for (y in listOf(box.top, box.bottom)) {
                assertTrue("$name: \"${node.text}\" is not on the round screen", hypot(x - radius, y - radius) <= radius)
            }
        }
        for ((i, a) in texts.withIndex()) for (b in texts.drop(i + 1)) {
            val overlap = a.ink().intersect(b.ink())
            assertTrue("$name: \"${a.text}\" and \"${b.text}\" overlap", overlap.width <= 1 || overlap.height <= 1)
        }
        for (button in compose.onAllNodes(hasClickAction(), useUnmergedTree = true).fetchSemanticsNodes()) {
            for (text in texts.filter { !it.isIn(button) }) {
                val overlap = text.ink().intersect(button.boundsInRoot)
                assertTrue("$name: \"${text.text}\" is behind a button", overlap.width <= 1 || overlap.height <= 1)
            }
        }
    }

    private val SemanticsNode.text get() = config[SemanticsProperties.Text].joinToString { it.text }
    private fun SemanticsNode.layout(): TextLayoutResult =
        mutableListOf<TextLayoutResult>().also { config.getOrNull(SemanticsActions.GetTextLayoutResult)!!.action!!(it) }.single()

    private fun SemanticsNode.isIn(other: SemanticsNode): Boolean = id == other.id || parent?.isIn(other) == true

    /** The large font has much empty space above and below its capitals. */
    private fun SemanticsNode.ink(): Rect {
        val box = boundsInRoot
        val empty = if (layout().lineCount == 1) box.height / 6 else 0f
        return Rect(box.left, box.top + empty, box.right, box.bottom - empty)
    }

    private fun string(id: Int) = RuntimeEnvironment.getApplication().getString(id)

    @Test fun ready() = check("ready") { ReadyScreen(ActivityType.MOUNTAINBIKING, GpsStatus.SEARCHING, null, {}, {}) }
    @Test fun readyRoad() = check("ready-road") { ReadyScreen(ActivityType.ROAD, GpsStatus.OK, null, {}, {}) }
    @Test fun readyFailed() = check("ready-failed") {
        ReadyScreen(ActivityType.MOUNTAINBIKING, GpsStatus.OK, stringResource(R.string.start_failed), {}, {})
    }
    @Test fun location() = check("location") { LocationScreen {} }
    @Test fun recording() = check("recording") { RecordingScreen(ActivityType.ROAD, 5842.0, 1_930_000, 330.0, GpsStatus.OK, false) {} }
    @Test fun recordingLong() = check("recording-long") { RecordingScreen(ActivityType.CYCLING, 999_990.0, 86_399_000, 36.0, GpsStatus.SEARCHING, false) {} }
    @Test fun recordingFull() = check("recording-full") { RecordingScreen(ActivityType.ROAD, 999_990.0, 1_930_000, 330.0, GpsStatus.OK, true) {} }
    @Test fun dimmed() = check("dimmed") { DimmedScreen(5842.0, 1_930_000, false, 0) }
    @Test fun dimmedLong() = check("dimmed-long") { DimmedScreen(999_990.0, 86_399_000, true, 3) }
    @Test fun paused() = check("paused") { PausedScreen(5842.0, 1_930_000, null, null, {}, {}, {}) }
    @Test fun pausedLong() = check("paused-long") { PausedScreen(999_990.0, 86_399_000, null, null, {}, {}, {}) }
    @Test fun interrupted() = check("interrupted") { PausedScreen(3410.0, 1_122_000, "14:32", null, {}, {}, {}) }
    @Test fun pausedFailed() = check("paused-failed") {
        PausedScreen(3410.0, 1_122_000, null, stringResource(R.string.start_failed_short), {}, {}, {})
    }
    @Test fun holding() = check("holding") { HoldScreen(0.6f) }
    @Test fun askStop() = check("ask-stop") { StopScreen({}, {}) }
    @Test fun saved() = check("saved") { SavedScreen(Saved(ActivityType.ROAD, Totals(1_930_000, 5842.0, 9))) {} }
    @Test fun savedLong() = check("saved-long") { SavedScreen(Saved(ActivityType.CYCLING, Totals(86_399_000, 999_990.0, 9))) {} }

    /** The rows at the edge of a list are half off the screen until the runner scrolls. */
    @Test fun types() = check("types", ActivityType.entries.drop(2).map { R.string::class.java.getField("type_${it.id}").getInt(null) }.toSet()) {
        TypeScreen(ActivityType.ROAD) {}
    }

    /** The distance is the largest figure for every type, and the only one in lime. */
    @Test fun distanceIsPrimary() {
        RuntimeEnvironment.setQualifiers("en-w226dp-h226dp-round-watch-340dpi")
        var screen by mutableStateOf<@Composable () -> Unit>({})
        compose.setContent { screen() }
        fun checkFigures(name: String, distance: String, next: @Composable () -> Unit) {
            screen = next
            compose.waitForIdle()
            val buttons = compose.onAllNodes(hasClickAction(), useUnmergedTree = true).fetchSemanticsNodes().filter { it.size.height < 200 }
            val figures = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true).fetchSemanticsNodes()
                .filter { text -> buttons.none { text.isIn(it) } }
            val main = figures.single { it.text.startsWith(distance) }
            assertEquals(name, Colors.lime, main.layout().layoutInput.style.color)
            for (other in figures - main) {
                assertTrue("$name: ${other.text} is lime", other.layout().layoutInput.style.color != Colors.lime)
                assertTrue("$name: ${other.text} is too large", other.size.height < main.size.height * 0.75f)
            }
        }
        for (type in ActivityType.entries) {
            checkFigures("recording $type", "5.84") { RecordingScreen(type, 5842.0, 1_930_000, 330.0, GpsStatus.OK, false) {} }
            compose.onNodeWithContentDescription(if (type.usesSpeed) "Km/h 10.9" else "Pace 5:30").assertExists()
            checkFigures("saved $type", "5.84") { SavedScreen(Saved(type, Totals(1_930_000, 5842.0, 9))) {} }
        }
        checkFigures("paused", "5.84") { PausedScreen(5842.0, 1_930_000, null, null, {}, {}, {}) }
        checkFigures("interrupted", "5.84") { PausedScreen(5842.0, 1_930_000, "14:32", null, {}, {}, {}) }
        checkFigures("not saving", "5.84") { RecordingScreen(ActivityType.ROAD, 5842.0, 1_930_000, 330.0, GpsStatus.OK, true) {} }
    }

    @Test fun languages() {
        RuntimeEnvironment.setQualifiers(language)
        assertEquals(language, string(R.string.language))
    }
}
