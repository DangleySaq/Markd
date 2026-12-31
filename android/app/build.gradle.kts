plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "com.markd.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.markd.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1 + (System.getenv("MARKD_VERSION_CODE") ?: "1").toInt()
        versionName = "0.1.${1 + (System.getenv("MARKD_VERSION_CODE") ?: "0").toInt()}"
    }
    signingConfigs {
        create("markdRelease") {
            val keystorePath = System.getenv("MARKD_KEYSTORE_PATH")
            if (!keystorePath.isNullOrBlank()) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("MARKD_STORE_PASSWORD")
                keyAlias = System.getenv("MARKD_KEY_ALIAS") ?: "markd"
                keyPassword = System.getenv("MARKD_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        getByName("debug") {
            // CI signs every distributable APK with the same permanent key so Android
            // can update an existing installation instead of treating it as a new app.
            if (!System.getenv("MARKD_KEYSTORE_PATH").isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("markdRelease")
            }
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
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}
dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    androidTestImplementation(composeBom)
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    debugImplementation("androidx.compose.ui:ui-tooling")
    testImplementation("junit:junit:4.13.2")
}
