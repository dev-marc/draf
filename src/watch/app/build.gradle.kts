plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

/** The public test key of "Draf PR". See docker/android-build/build-watch.sh. */
val testKey = providers.environmentVariable("DRAF_TEST_KEY")

android {
    namespace = "run.draf.watch"
    compileSdk = 37

    defaultConfig {
        // The same as the phone app: Google only connects two apps with the same ID and key.
        applicationId = "run.draf.app"
        minSdk = 34
        targetSdk = 36
        versionName = providers.gradleProperty("drafVersion").getOrElse("local")
        versionCode = providers.gradleProperty("drafBuild").getOrElse("1").toInt()
        resValue("string", "app_name", "Draf")
    }
    buildFeatures { resValues = true }
    androidResources { localeFilters += listOf("en", "nl") }

    if (testKey.isPresent) {
        signingConfigs.getByName("debug") {
            storeFile = file(testKey.get())
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }
    buildTypes {
        // The test app. Its database can be read over adb, to judge a test run.
        debug {
            applicationIdSuffix = ".pr"
            resValue("string", "app_name", "Draf PR")
        }
    }
    testOptions.unitTests {
        isIncludeAndroidResources = true
        all {
            it.maxParallelForks = 4
            it.maxHeapSize = "1500m"
            it.systemProperty("draf.rules", rootDir.resolve(providers.environmentVariable("DRAF_RULES").getOrElse("../../tests/fixtures/synthetic/watch-rules.txt")).path)
            it.systemProperty("draf.screens", layout.buildDirectory.dir("screens").get().asFile.path)
            // Otherwise the pictures are gone when Gradle takes the tests from its cache.
            it.outputs.dir(layout.buildDirectory.dir("screens"))
            it.inputs.file(it.systemProperties["draf.rules"]!!)
        }
    }
    lint {
        warningsAsErrors = true
        // New versions of packages must not break an old build.
        disable += listOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion", "OldTargetApi")
        // The app has no fragments. An old version comes along with androidx.wear.
        disable += "InvalidFragmentVersionForActivityResult"
    }
}

kotlin { jvmToolchain(17) }

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.wear.compose.foundation)
    implementation(libs.activity.compose)
    implementation(libs.core)
    implementation(libs.wear)
    implementation(libs.wear.ongoing)

    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.junit)
    testImplementation(libs.test.junit)
    testImplementation(libs.robolectric)
    debugImplementation(libs.compose.ui.test.manifest)
}
