# Markd Android

Native Android client prototype for Markd, built with Kotlin and Jetpack Compose.

## Open in Android Studio
1. Open the repository root (the folder containing `settings.gradle.kts`).
2. Allow Gradle sync to complete and install Android SDK Platform 35.
3. Select the `app` run configuration (module `:android:app`).
4. Run on an Android device or emulator (Android 8.0 / API 26 or newer).

## Current prototype
- Native Compose canvas with seeded demo pixels.
- Tap to place a pixel in the selected colour.
- Pinch to zoom, drag to pan, and on-screen zoom/reset controls.
- Controlled and Anarchy mode selector.
- Local-only state. No account, persistence, or shared multiplayer connection yet.

## Next integration milestone
Connect this renderer to Markd's existing Supabase authentication and chunk APIs. The client must use only the public/publishable key and authenticated user session. Never embed the Supabase service-role key in an Android app.
