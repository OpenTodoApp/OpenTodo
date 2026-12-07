plugins {
    id("com.android.application") version "9.5.3" apply false
    // Not applied: AGP 9 builds Kotlin itself. Declared here only to pin the Kotlin compiler version it uses.
    id("org.jetbrains.kotlin.android") version "2.4.21" apply false
    // The Compose compiler for the native kit (native-kit D6), the same version as Kotlin.
    id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false
}
