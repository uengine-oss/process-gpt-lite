plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "org.uengine.pgptpro"
    compileSdk = 34
    defaultConfig {
        applicationId = "org.uengine.pgptpro"
        minSdk = 26
        targetSdk = 34
        versionCode = 5
        versionName = "0.3.2"
        // 상시 상황인식's on-device models (src/main/cpp): phones are arm64; the library is built for it alone
        ndk { abiFilters += listOf("arm64-v8a") }
        externalNativeBuild { cmake { arguments += listOf("-DANDROID_STL=c++_static") } }
    }
    ndkVersion = "27.2.12479018"
    externalNativeBuild { cmake { path = file("src/main/cpp/CMakeLists.txt"); version = "3.22.1" } }
    buildTypes {
        release {
            isMinifyEnabled = false
            // debug-signed so the APK installs for testing; sign with a real key for distribution
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    // JVM unit tests (ServerAddressTest · AlarmPolicyTest · Awareness*Test): org.json is the real one below, not android.jar's stub
    testOptions { unitTests.isReturnDefaultValues = true }
    // the 상시 상황인식 skill (judgment criteria, rules, model list) comes from the repository's skills/awareness-clue — one copy
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/awareness-skill"))
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation("androidx.webkit:webkit:1.11.0")
    // 카카오내비 (바로 길 안내): the official SDK opens it on a route — initialised at the press with the company's native app key
    implementation("com.kakao.sdk:v2-navi:2.26.0")
    // the Google sign-in in a Custom Tab (SignInHandoff — Google refuses a WebView)
    implementation("androidx.browser:browser:1.8.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}

// skills/awareness-clue → assets/awareness/skill (the copy the app judges with until the company's own reaches it from the server)
val copyAwarenessSkill by tasks.registering(Copy::class) {
    from(rootProject.file("../skills/awareness-clue")) { include("SKILL.md", "rules.json", "prompts/*.md") }
    into(layout.buildDirectory.dir("generated/awareness-skill/awareness/skill"))
}
tasks.matching { it.name.startsWith("merge") && it.name.endsWith("Assets") }.configureEach { dependsOn(copyAwarenessSkill) }
