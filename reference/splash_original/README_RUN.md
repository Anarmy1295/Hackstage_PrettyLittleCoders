# SONA — Sound & Immersive Arena Splash Screen

Production-ready, single-file splash animation (`splash.html`) with matching Android Studio `WebView` integration (`android/`).

## Deliverables

- `splash.html` — Self-contained HTML/CSS/vanilla JS splash screen (60fps `<canvas>` particle field + pixel-accurate FLIP morph from `"Sound & Immersive Arena"` to `"SONA"`).
- `android/SplashActivity.kt` — Edge-to-edge immersive `WebView` launcher activity with `#0F172A` anti-flash background, `AndroidBridge.onSplashFinished()` callback, fallback timeout, crossfade transition to `MainActivity`, and full `WebView` teardown.
- `android/AndroidManifest_snippet.xml` — Launcher activity & hardware-acceleration configuration.
- `android/styles_snippet.xml` — Dark `#0F172A` splash theme (including Android 12+ splash screen attributes).

---

## 1. Preview & Test on Desktop (Laptop Browser)

### Option A — Open directly
Double-click `splash.html` or open it directly in Chrome, Edge, Firefox, or Safari.

### Option B — Local HTTP server (Recommended)
From the project root (`c:\Users\Ana\Desktop\Anarmy1295\hackstage`):

```powershell
npx serve . -p 4173
```
Then open `http://127.0.0.1:4173/splash.html`.

### Testing Controls
- **Replay:** Press **`R`** at any time, or click the **`Replay · R`** button that fades in after the animation finishes (`4.2s`).
- **Mobile viewport check:** Open DevTools (`F12` → Toggle Device Toolbar `Ctrl+Shift+M`) and test portrait presets such as **390×844** (iPhone 12/13/14) and **360×800** (Android).

---

## 2. Offline Font Bundling for Android WebView (Recommended)

`splash.html` loads `Orbitron` from Google Fonts by default. To guarantee zero Flash of Unstyled Text (FOUT) offline inside Android `WebView`:

1. Download **Orbitron** (`Orbitron-Bold.woff2` weight 700, and optionally `Orbitron-Black.woff2` weight 900).
2. Place the `.woff2` files in your Android project under:
   ```text
   app/src/main/assets/fonts/Orbitron-Bold.woff2
   app/src/main/assets/fonts/Orbitron-Black.woff2
   ```
3. Open `splash.html` and uncomment the `@font-face` block at the top of `<style>`.

---

## 3. Integrate & Run in Android Studio

1. **Copy the web asset:**
   - Copy `splash.html` to `app/src/main/assets/splash.html` (create `app/src/main/assets/` if it does not exist).
   - *(Optional)* Copy `fonts/Orbitron-Bold.woff2` into `app/src/main/assets/fonts/` and uncomment `@font-face` in `splash.html`.

2. **Add `SplashActivity.kt`:**
   - Copy `android/SplashActivity.kt` into `app/src/main/java/<your/package>/SplashActivity.kt`.
   - Update line 1 (`package com.sona.app`) to match your app's `applicationId` / package name, and ensure `MainActivity` is imported or in the same package.
   - Ensure `androidx.appcompat:appcompat` and `androidx.core:core-ktx` are in `app/build.gradle(.kts)` (standard in Android Studio templates).

3. **Update Theme (`styles.xml` / `themes.xml`):**
   - Merge `android/styles_snippet.xml` into `app/src/main/res/values/themes.xml` (or `styles.xml`).
   - This sets `windowBackground` and `windowSplashScreenBackground` to `#0F172A` so there is zero white flash on launch.

4. **Update `AndroidManifest.xml`:**
   - Merge `android/AndroidManifest_snippet.xml` into `app/src/main/AndroidManifest.xml`.
   - Move the `MAIN` / `LAUNCHER` `<intent-filter>` from `MainActivity` to `SplashActivity`.

5. **Build & Run:**
   - Sync Gradle and run on an Android emulator or physical device.
   - `SplashActivity` plays the 4.2s choreography and automatically crossfades to `MainActivity` as soon as JS calls `window.AndroidBridge.onSplashFinished()` (with a 6.5s safety fallback timeout).
