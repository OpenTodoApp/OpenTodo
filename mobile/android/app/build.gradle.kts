import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    // Kotlin is built into the Android Gradle Plugin from 9.0; no kotlin-android plugin.
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// The release version comes from the tag (OPENTODO_VERSION=0.10.0 in CI); local builds say "dev".
val appVersion: String = (System.getenv("OPENTODO_VERSION") ?: "0.0.0-dev").removePrefix("v")
val versionParts = Regex("""^(\d+)\.(\d+)\.(\d+)""").find(appVersion)?.destructured?.toList()?.map { it.toInt() } ?: listOf(0, 0, 0)

// The Google Play build (play-location-later): `-Popentodo.play=true`, used only for the AAB that
// goes to Play. It removes the location permissions from the manifest (src/play/AndroidManifest.xml)
// and location reminders from the bridge until Play approves the background-location declaration.
// The APK for GitHub and F-Droid is built without it, so its reproducible build stays as it was.
val playBuild = providers.gradleProperty("opentodo.play").orNull == "true"
// Wear OS companion Data Layer (wear-companion D1): included in debug and Play/wear builds;
// omitted from the default F-Droid / GitHub release APK so release stays 100% AndroidX-only.
val wearBuild = playBuild || providers.gradleProperty("opentodo.wear").orNull == "true"

// Release signing only when CI provides a keystore (secrets); never committed.
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.opentodo"
    compileSdk = 37
    // Pinned with the Gradle wrapper (checksum), AGP and JDK 21 for reproducible builds (play-production D4).
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "app.opentodo"
        minSdk = 26
        targetSdk = 36
        versionCode = (versionParts[0] * 10000 + versionParts[1] * 100 + versionParts[2]).coerceAtLeast(1)
        versionName = appVersion
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("boolean", "PLAY_BUILD", playBuild.toString())
    }

    // The bridge contract's shared fixtures (mobile/contract/fixtures), read by the JVM and the instrumented tests as fixtures/<name>.
    sourceSets.getByName("test").resources.srcDir("../../contract")
    sourceSets.getByName("androidTest").resources.srcDir("../../contract")

    // Only the Play build overlays the release manifest (tools:node="remove" on the location permissions).
    if (playBuild) sourceSets.getByName("release").manifest.srcFile("src/play/AndroidManifest.xml")
    // Wear Data Layer transport (wear-companion D1): real Play Services transport in debug & wear/Play builds,
    // no-op stub in the default F-Droid release build.
    sourceSets.getByName("debug").kotlin.directories.add("src/wear/java")
    sourceSets.getByName("release").kotlin.directories.add(if (wearBuild) "src/wear/java" else "src/nowear/java")

    signingConfigs {
        if (keystoreProps.getProperty("storeFile") != null) {
            create("release") {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfigs.findByName("release")?.let { signingConfig = it }
            vcsInfo.include = false
        }
        debug {
            // Side-by-side debug install alongside the signed release app (app.opentodo).
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    // Reproducible builds (play-production D4): no encrypted dependency block (F-Droid refuses it)
    // and no commit file, so the APK depends only on the source and the version from the tag.
    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        warningsAsErrors = false
        abortOnError = true
        // Translations are checked by checkTranslations (every maintained language, every key) and make i18n-check.
        disable += setOf("MissingTranslation", "GradleDependency", "OldTargetApi")
        // Accessibility (accessibility-aa D6): a missing description or label, a touch handler
        // without a click, a clickable view the keyboard cannot reach fail the build.
        error += setOf("ContentDescription", "ClickableViewAccessibility", "LabelFor", "KeyboardInaccessibleWidget")
    }
    testOptions { unitTests.isReturnDefaultValues = true }
}

kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }

dependencies {
    // AndroidX only (native-shells D8): checkDependencies fails on anything else at runtime.
    implementation("androidx.appcompat:appcompat:1.8.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.work:work-runtime-ktx:2.12.0")
    implementation("androidx.biometric:biometric:1.1.0")
    // The native kit (native-kit D6): Compose's foundation, ui and animation, and the ripple only;
    // no material3. Pinned by the BOM.
    implementation(platform("androidx.compose:compose-bom:2026.09.00"))
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.animation:animation")
    implementation("androidx.compose.material:material-ripple")
    testImplementation("junit:junit:4.13.2")
    // org.json on the JVM for unit tests (Android provides it on devices).
    testImplementation("org.json:json:20260814")
    // Instrumented tests on the emulator (CI's android job): test-only, never in the app.
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:rules:1.6.1")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
    androidTestImplementation("androidx.test.espresso:espresso-intents:3.6.1")
    // The kit gallery's photographs (KitGalleryShots, native-kit 4.1): test and debug only.
    androidTestImplementation(platform("androidx.compose:compose-bom:2026.09.00"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    // Wearable Data Layer (wear-companion D1): debug and Play/wear builds only; never in default F-Droid release.
    debugImplementation("com.google.android.gms:play-services-wearable:19.0.0")
    if (wearBuild) implementation("com.google.android.gms:play-services-wearable:19.0.0")
    // A local OpenTodo stand-in (health check, pages, the share screen), plain and with a self-signed certificate.
    androidTestImplementation("com.squareup.okhttp3:mockwebserver:5.5.1")
    androidTestImplementation("com.squareup.okhttp3:okhttp-tls:5.5.1")
}

/** Fails when the runtime classpath holds an artifact that is not AndroidX, Kotlin or Google's Android support. */
tasks.register("checkDependencies") {
    group = "verification"
    description = "Fails on a runtime dependency that is not AndroidX (no third-party SDK)."
    doLast {
        val allowed = buildList {
            addAll(listOf("androidx.", "org.jetbrains.kotlin", "org.jetbrains.kotlinx", "org.jetbrains:annotations", "com.google.guava:listenablefuture", "org.jspecify"))
            if (wearBuild) {
                addAll(listOf("com.google.android.gms:play-services-wearable", "com.google.android.gms:play-services-base", "com.google.android.gms:play-services-basement", "com.google.android.gms:play-services-tasks"))
            }
        }
        val bad = configurations.getByName("releaseRuntimeClasspath").resolvedConfiguration.resolvedArtifacts
            .map { "${it.moduleVersion.id.group}:${it.moduleVersion.id.name}" }
            .filter { coord -> allowed.none { coord.startsWith(it) } }
            .distinct()
        if (bad.isNotEmpty()) throw GradleException("Only AndroidX may ship in the app (native-shells D8): $bad")
    }
}

/** Every language has every key of the default strings.xml. */
tasks.register("checkTranslations") {
    group = "verification"
    doLast {
        val res = file("src/main/res")
        val keys = { f: File -> Regex("""<string name="([^"]+)"""").findAll(f.readText()).map { it.groupValues[1] }.toSet() }
        val base = keys(File(res, "values/strings.xml"))
        val langs = listOf("de", "es", "fr", "it", "pt", "zh")
        val problems = langs.flatMap { lang ->
            val f = File(res, "values-$lang/strings.xml")
            if (!f.exists()) listOf("$lang: missing file") else (base - keys(f)).map { "$lang: missing $it" }
        }
        if (problems.isNotEmpty()) throw GradleException("Translations incomplete: $problems")
    }
}

/** The permissions the store listings declare match the manifest's. */
tasks.register("checkStoreMetadata") {
    group = "verification"
    doLast {
        val manifest = Regex("""<uses-permission android:name="android\.permission\.([A-Z_]+)"""")
            .findAll(file("src/main/AndroidManifest.xml").readText()).map { it.groupValues[1] }.toSortedSet()
        val declared = rootProject.file("store/permissions.txt").readLines().map { it.trim() }.filter { it.isNotEmpty() && !it.startsWith("#") }.toSortedSet()
        if (manifest != declared) throw GradleException("store/permissions.txt $declared does not match the manifest $manifest")
        // The store listing is F-Droid's Fastlane folder at the repository root (fastlane/README.md).
        val locales = listOf("en-US", "de-DE", "es-ES", "fr-FR", "it-IT", "pt-PT")
        val listing = rootProject.file("../../fastlane/metadata/android")
        val missing = locales.filter { l -> listOf("title", "short_description", "full_description").any { !File(listing, "$l/$it.txt").exists() } }
        if (missing.isNotEmpty()) throw GradleException("Store listing missing for $missing in fastlane/metadata/android")
        // The Play review answers (play-production D6) and the data-safety form.
        val forms = listOf("data-safety.md", "play-review.md").filter { !rootProject.file("store/$it").exists() }
        if (forms.isNotEmpty()) throw GradleException("Store forms missing: $forms")
        val review = rootProject.file("store/play-review.md").readText()
        if (!review.contains("review.open-todo.app") || !review.contains("SCHEDULE_EXACT_ALARM")) {
            throw GradleException("store/play-review.md must give the review server for App access and the exact-alarm declaration")
        }
    }
}
