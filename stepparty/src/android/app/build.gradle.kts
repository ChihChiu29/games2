plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Automatically apply Google Services plugin when google-services.json is placed in app/
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.stepparty.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.stepparty.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 102
        versionName = "4.38"
        val contentVer = rootProject.file("../../CONTENT_VERSION").takeIf { it.isFile }?.readText()?.trim().orEmpty().ifBlank { "1.11" }
        buildConfigField("String", "CONTENT_VERSION", "\"$contentVer\"")
        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
        jniLibs {
            pickFirsts += listOf("**/libc++_shared.so", "**/libfbjni.so")
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.10.1")

    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    // DataStore for local device ID, auth token, room, preferences
    implementation("androidx.datastore:datastore-preferences:1.1.2")

    // Health Connect for accurate daily step totals
    implementation("androidx.health.connect:connect-client:1.1.0-beta01")

    // Background periodic step sync
    implementation("androidx.work:work-runtime-ktx:2.10.0")

    // Firebase (Spark Free Tier: Anonymous Auth + Cloud Firestore + FCM Push)
    implementation(platform("com.google.firebase:firebase-bom:33.12.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-messaging")
    // Compile-time access to gRPC NameResolverRegistry (already bundled at runtime by firebase-firestore 25.1.3)
    implementation("io.grpc:grpc-api:1.62.2")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")

    // Serialization & Coroutines
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Remote monthly gacha skin image loading & disk caching
    implementation("io.coil-kt:coil-compose:2.7.0")

    // React Native 0.78.2 + Hermes prebuilt AARs (native UI + OTA JS bundle shell)
    implementation("com.facebook.react:react-android:0.78.2")
    implementation("com.facebook.react:hermes-android:0.78.2")

    // Pure-Java SVG rendering for OTA vector themes, borders, stickers & icons (~120 KB, zero NDK)
    implementation("com.caverock:androidsvg-aar:1.4")

    testImplementation("junit:junit:4.13.2")
}
