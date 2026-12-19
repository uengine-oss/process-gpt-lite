pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google(); mavenCentral()
        // Kakao SDK (카카오내비 — 바로 길 안내, change android-nav-direct-route): Kakao's own repository, only its group
        maven { url = uri("https://devrepo.kakao.com/nexus/content/groups/public/"); content { includeGroup("com.kakao.sdk") } }
    }
}
rootProject.name = "process-gpt-lite"
include(":app")
