buildscript {
    // The Android Gradle Plugin brings an older Kotlin. The Compose plugin needs the same version as Kotlin.
    dependencies { classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:${libs.versions.kotlin.get()}") }
}
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
