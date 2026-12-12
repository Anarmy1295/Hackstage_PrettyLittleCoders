# SONA — Initial Project Plan (for Claude Code)

> Single source of truth for the SONA hackathon build: product specs, design system, architecture, integration contracts, the 2-phase execution plan for Alex, Claudia and Ana, legal checklist, settings spec and demo fallbacks.
>
> Generated 2026-12-12. Mirrors the team doc "SONA — hackathon technical execution plan".

---

## 0. How Claude Code should use this file

- Treat **Section 5 (Integration contracts)** as frozen. Do not change types, endpoint paths, ids, ports or yaw/pitch conventions without the user confirming that all three teammates agreed.
- Each teammate commits only in the folders they own (Section 5.1). When asked to work "as Alex / Claudia / Ana", stay inside that owner's folders and code against `contracts/types.ts` and `contracts/examples/*.json`.
- Phase 1 favours a stable, crash-free demo over completeness. Where Section 7.5 lists a mock, implement the mock, behind the same interface the Phase 2 implementation will use.
- Every task has a **Done** criterion. A task is not complete until its Done criterion is demonstrably met.
- Never hard-code hex colours or font names in components: use the tokens in Section 3.
- Open questions are listed in Section 13. Ask the user rather than guess when a task depends on one.

---

## 1. Product summary

**SONA — Sound & Immersive Arena.** An Android app (plus the same web app in a browser and on VR headsets) that lets a ticket holder experience a concert in 360°/VR: switch between three camera positions, mix stage sound vs. crowd sound, save peak "HYPE" moments, and get an auto-generated vertical Aftermovie from exactly where they were looking. Users without a headset can rent one via eMAG/Sameday easybox lockers.

### 1.1 Team and roles

| Person | Role | Owns end to end |
| --- | --- | --- |
| **Alex** | XR & Live Experience Engineer | 360° player (three.js + WebXR), viewing modes, multi-camera teleport, gaze tracking, HYPE capture (manual + auto) on the client |
| **Claudia** | Backend & AI Media Engineer | Media prep (Demucs stems, stacked camera video), Web Audio engine + master clock, FastAPI backend, FFmpeg `v360` Aftermovie renderer, rental backend |
| **Ana** | Product UI Lead & Android Integrator | Design system, Android shell (splash swipe-up, MainActivity WebView, native bridge), every screen: Home, Live HUD, Rent & Join, Profile, Settings, Aftermovie |

### 1.2 Time constraints

- **Phase 1 — 0:00 to 6:00 (elimination checkpoint).** Decisive intermediate presentation at 6:00. Maximum wow factor, stable end-to-end flow, smart mocks. Feature freeze 5:00; 5:00–6:00 is integration + two rehearsals.
- **Phase 2 — 6:00 to 16:00 (completion & polish).** Planned for 10 h; if only 8 h, drop blocks marked **(stretch)** and move the final freeze from 15:00 to 13:00.

---

## 2. Specifications (from the brief)

### 2.1 Screen architecture and user flow

1. **Splash screen** — the existing animation (`splash.html`) is the very first thing shown. The user **swipes up** to enter Home.
2. **Home (main menu)**
   - **"My Concerts"**: list/grid of rectangular cards, each with the concert/festival name, a specific visual animation, and the event date.
   - **"+" button**: add an access code to connect to a concert (the code arrives by email with the ticket bought from the official seller).
   - **Burger menu (side navigation)**: Profile · Main Menu (Home) · VR Headset Rental · Settings.
3. **Live page** (tap a concert card) — the user enters the live experience directly; all core features in 2.2 live here.
4. **Secondary pages**
   - **Profile**: standard person icon (no avatar upload or customisation), username, password masked `********`, change password, Sign In / Sign Out, Create Account.
   - **VR Headset Rental ("Rent & Join" easybox flow)**: contact details form, easybox locker selection, hygiene kit + security deposit, **Try Before You Buy**, mandatory checkboxes (rental policies, T&C, GDPR, etc.), payment button. Must include everything required for legal compliance in Romania/EU (Section 10).
   - **Settings**: all settings relevant to a live VR concert app (Section 11).

### 2.2 Core features

1. **"Rent & Join" easybox flow** — locker selection, hygiene kit + deposit, Try Before You Buy, and joining the concert in **under 20 seconds**.
2. **360° VR player (WebXR)** — runs in the browser and inside the app, on a VR headset, phone (gyroscope / Cardboard) or laptop.
3. **Multi-camera teleportation** — 3 angles (**On Stage**, **Golden Circle**, **Crane**), a visual "teleport" effect, strict sync on the master audio clock (**zero audio drift** on camera switch).
4. **AI spatial audio mixer** — live slider (Web Audio API) blending the clean stage mixer feed and the 3D crowd atmosphere, using stems pre-separated with Demucs.
5. **HYPE Capture (manual + automatic)** — saves peak moments (`timestamp` + `{yaw, pitch}`) on HYPE button press or automatically from gyroscope motion + audio peaks.
6. **AI POV Aftermovie (9:16)** — auto-generated vertical clip (FFmpeg `v360`) from the exact `{yaw, pitch}` the user looked at during saved moments, watermarked, ready to download and share to TikTok/Reels.

### 2.3 Existing assets (already built)

From `animatie.zip`:

- `splash.html` — self-contained HTML/CSS/vanilla JS splash: 60 fps canvas particle field + FLIP morph from "Sound & Immersive Arena" to "SONA". Total choreography ≈ 4.2 s. Calls `window.AndroidBridge.onSplashFinished()` when done, otherwise shows a "Replay · R" button. Loads Orbitron from Google Fonts (a commented `@font-face` block exists for offline bundling).
- `android/SplashActivity.kt` — package `com.sona.app`; full-screen immersive WebView loading `file:///android_asset/splash.html`; bridge name `AndroidBridge`; background `#0F172A`; **6.5 s fallback** that navigates to `MainActivity`; fade transition; full WebView teardown; back button blocked during splash; `domStorageEnabled = false`.
- `android/styles_snippet.xml` — `Theme.Sona.Splash` with `#0F172A` window background and Android 12+ splash attributes.
- `android/AndroidManifest_snippet.xml` — `SplashActivity` as launcher, `MainActivity` not exported, `INTERNET` permission.
- `README_RUN.md` — run/integration instructions (preview with `npx serve . -p 4173`).
- Design screenshot with the 5-colour palette and 3 fonts (Section 3).

**Gap vs. the brief:** the splash currently auto-navigates (~4.2 s via JS, 6.5 s via Kotlin fallback). The brief requires swipe-up. See Section 4.3 for the required changes.

---

## 3. Design system (tokens)

Five colours on a deep navy base; `splash.html` already defines four of them as CSS variables. All UI uses tokens only, published in `web/src/design/tokens.css`.

### 3.1 Colours

| Token | Hex | Source in code | Use for | Never for |
| --- | --- | --- | --- | --- |
| `--sona-bg` | `#0F172A` | `--bg-color`, `SPLASH_BG_HEX`, `sona_splash_bg` | App background, system bars, text on cyan buttons | — |
| `--sona-cyan` | `#21FAFF` | `--sona-cyan` | Primary accent: main CTAs, active camera, focus rings, progress, brand glow | Long body text |
| `--sona-mint` | `#9EEFE5` | `--accent-mint` | Secondary accent: borders, inactive chips, slider track, links, "stage" side of mixer | Errors |
| `--sona-pink` | `#DF74B5` | `--primary-pink` | Energy accent: HYPE button/burst, LIVE badge, "crowd" side of mixer, recording dot | Errors |
| `--sona-white` | `#FAFBFD` | `--particle-color` | Primary text, icons, particles | Large filled areas |

Derived tokens (from `rgba()` values already in the splash):

```css
:root {
  --sona-bg: #0F172A;
  --sona-cyan: #21FAFF;
  --sona-mint: #9EEFE5;
  --sona-pink: #DF74B5;
  --sona-white: #FAFBFD;

  --sona-surface: rgba(28, 43, 78, 0.42);      /* glass cards, with backdrop-filter: blur(16px) */
  --sona-surface-deep: rgba(8, 13, 26, 0.55);  /* overlays, drawer, Live HUD */
  --sona-text-2: rgba(250, 251, 253, 0.70);    /* secondary text */
  --sona-border: 1px solid rgba(158, 239, 229, 0.22);
  --sona-glow-cyan: 0 0 24px rgba(33, 250, 255, 0.36);
  --sona-glow-pink: 0 0 24px rgba(223, 116, 181, 0.45);
  --sona-error: #FF6B6B;                        /* only addition to the palette: form validation */

  --r-card: 20px;
  --r-pill: 999px;

  --font-brand: 'Orbitron', 'Eurostile', 'Bahnschrift', system-ui, sans-serif;
  --font-display: 'Bebas Neue', 'Oswald', system-ui, sans-serif;
  --font-body: 'Montserrat', system-ui, -apple-system, sans-serif;

  --ease: cubic-bezier(.2, .8, .2, 1);
}
```

### 3.2 Typography

| Font | Role | Where |
| --- | --- | --- |
| **Orbitron** 700/900 | Brand & "tech" labels | SONA logo, splash, HYPE button, camera names (ON STAGE / GOLDEN CIRCLE / CRANE), timers, Aftermovie watermark |
| **Bebas Neue** 400 | Display headings | Screen titles, concert names on cards, big dates, section headers (MY CONCERTS) |
| **Montserrat** 400/500/600 | Everything read | Body, forms, buttons, settings, legal text |

### 3.3 Rules

- Bundle all three fonts as `.woff2` in `android/app/src/main/assets/fonts/` and `web/public/fonts/` (all SIL OFL). Uncomment the `@font-face` block in `splash.html`; nothing loads from Google Fonts in production.
- Orbitron labels: uppercase, `letter-spacing: 0.14em`. Bebas Neue 28–40 px. Montserrat body 15–16 px, never below 13 px.
- Primary button: cyan fill, navy text, pill radius, cyan glow on press. Secondary: transparent, mint border, white text. Danger (Sign out, Delete account): white text on surface with error outline.
- Motion: 320–450 ms with `--ease`; honour `prefers-reduced-motion` (no particles, no flashes).
- Contrast: white/cyan/mint/pink on navy pass WCAG AA; navy on cyan passes for button labels.

---

## 4. Architecture and stack

The Android app is a thin native shell around **one web app**; one Python backend serves the API and the media. `SplashActivity` stays the launcher and hands over to a new `MainActivity` whose WebView hosts the web app.

```
Devices                         Web app (Vite + React)              Backend (FastAPI)
┌──────────────────────┐        ┌──────────────────────────────┐    ┌───────────────────────┐
│ Android phone        │        │ UI & pages · Ana             │    │ API · Claudia         │
│  SplashActivity      │ loads  │  Home, Live HUD, Rental,     │/api│  auth, concerts,codes │
│  MainActivity WebView├───────►│  Profile, Settings, Aftermov.├───►│  HYPE, rentals, legal │
│ Laptop browser       │        │        │ mountLive()         │    │ Aftermovie renderer   │
│ Meta Quest Browser   │        │ Live module · Alex           │    │  FFmpeg v360, 9:16    │
│  (immersive WebXR)   │        │  360° player, teleport, HYPE │/media SQLite + media      │
└──────────────────────┘        │        ▲ now()               ├───►│  stacked video, stems │
                                │ Audio engine · Claudia       │    └───────────▲───────────┘
                                │  MASTER CLOCK, mixer, HRTF   │                │
                                └──────────────────────────────┘    Media prep (offline):
                                                                    Demucs stems, vstack
```

### 4.1 Four technical bets

1. **All 3 camera angles in ONE video file, stacked vertically.** Switching camera only changes which third of the texture is shown → angles are frame-locked by construction, audio drift on switch is exactly zero.
2. **Audio is the master clock.** The audio engine owns time (`audio.now()`); video is slaved to it; HYPE timestamps use it.
3. **One web app everywhere**: Android WebView, laptop browser, Meta Quest Browser for real WebXR. (Android WebView does **not** support immersive WebXR.)
4. **No venue Wi-Fi needed.** Phone and headset reach the laptop over USB with `adb reverse`, so `http://localhost` works on-device and is a secure context for sensors and WebXR.

### 4.2 Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Android shell | Kotlin; existing `SplashActivity` + new `MainActivity` (full-screen WebView) + `SonaBridge` JS interface | Keeps the finished splash; one UI codebase |
| Web app | Vite + React + TypeScript; `react-router-dom` with `HashRouter` | Hash routes work on `localhost` and on the bundled-asset URL |
| 360° / XR | three.js: inverted sphere + `VideoTexture`; `renderer.xr` + `VRButton`; `StereoEffect` for Cardboard | One renderer for all viewing modes |
| Audio | Web Audio API: `AudioBufferSourceNode`, `GainNode`, `PannerNode` (HRTF), `DynamicsCompressorNode`, `AnalyserNode` | Sample-accurate clock, click-free crossfades, spatial crowd |
| Backend | Python 3.11, FastAPI + Uvicorn, SQLModel on SQLite, `argon2-cffi`, `PyJWT` | Same language as Demucs; zero-setup DB |
| Media | FFmpeg CLI (`vstack`, `crop`, `v360`, `overlay`, `drawtext`, `xfade`, `loudnorm`); Demucs `htdemucs` offline | Stems & stacked video prepared before the demo |
| Device link | `adb reverse tcp:5173 tcp:5173` and `tcp:8000 tcp:8000`; `chrome://inspect` for WebView debugging | No Wi-Fi dependency |

### 4.3 Request flow

- **Debug / demo build:** `MainActivity` loads `http://localhost:5173` (Vite on the laptop via `adb reverse`). Vite proxies `/api` and `/media` to FastAPI on port 8000 → same-origin, no CORS, no mixed content, `localhost` is a secure context. Add a **debug-only** `network_security_config.xml` permitting cleartext to `localhost`.
- **Final build (Phase 2):** `npm run build` → copy `web/dist/` to `android/app/src/main/assets/web/`, served via `WebViewAssetLoader` at `https://appassets.androidplatform.net/assets/web/index.html`. API base → laptop via `adb reverse`, or an HTTPS tunnel.
- **VR headset:** same URL in the Meta Quest Browser. Quest is Android, so `adb reverse` works; otherwise use an HTTPS tunnel (WebXR needs a secure context).

Vite config:

```ts
// web/vite.config.ts
server: {
  host: true,
  port: 5173,
  proxy: { '/api': 'http://localhost:8000', '/media': 'http://localhost:8000' },
}
```

### 4.4 Required changes to the existing splash (Ana, Phase 1, 0:20–1:00)

1. `splash.html`: `notifySplashFinished()` no longer navigates. It calls new `AndroidBridge.onSplashAnimationDone()` (cancels Kotlin fallback), shows a pulsing "SWIPE UP" chevron (Montserrat 600, mint glow), and enables the gesture.
2. `body { touch-action: none; }`; track `pointerdown/move/up`; page follows the finger upward; release past 18% of screen height or faster than 0.6 px/ms → exit. `ArrowUp`, `Enter`, tap on chevron are fallbacks.
3. Exit: animate `body` to `translateY(-100%)` + `opacity: 0` over 320 ms, then call `AndroidBridge.onSplashFinished()`.
4. `SplashActivity.kt`: add `@JavascriptInterface fun onSplashAnimationDone()` that removes `fallbackRunnable` (fallback then only fires if the page never loads).
5. Replace `android.R.anim.fade_in / fade_out` in `navigateToMain()` with `res/anim/slide_in_up.xml` (320 ms) and `res/anim/hold.xml`.

```js
// splash.html — replaces the body of notifySplashFinished()
function notifySplashFinished() {
  if (isCompleted) return;
  isCompleted = true;
  window.AndroidBridge?.onSplashAnimationDone?.();
  swipeHint.classList.add('is-visible');
  enableSwipeUp();
  window.dispatchEvent(new CustomEvent('sona:splashFinished'));
}

function enableSwipeUp() {
  let y0 = null, t0 = 0;
  addEventListener('pointerdown', e => { y0 = e.clientY; t0 = performance.now(); });
  addEventListener('pointermove', e => {
    if (y0 === null) return;
    document.body.style.transform = `translateY(${Math.min(0, e.clientY - y0)}px)`;
  });
  addEventListener('pointerup', e => {
    if (y0 === null) return;
    const dy = e.clientY - y0, v = dy / (performance.now() - t0);
    y0 = null;
    if (dy < -innerHeight * 0.18 || v < -0.6) exitUp();
    else document.body.style.transform = '';
  });
  addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'Enter') exitUp(); });
}

function exitUp() {
  document.body.style.transition = 'transform 320ms cubic-bezier(.2,.8,.2,1), opacity 320ms';
  document.body.style.transform = 'translateY(-100%)';
  document.body.style.opacity = '0';
  setTimeout(() => window.AndroidBridge?.onSplashFinished?.(), 300);
}
```

```kotlin
// SplashActivity.kt — inside AndroidBridge
@JavascriptInterface
fun onSplashAnimationDone() {
    mainHandler.post { mainHandler.removeCallbacks(fallbackRunnable) }
}
// navigateToMain(): ActivityOptionsCompat.makeCustomAnimation(this, R.anim.slide_in_up, R.anim.hold)
```

### 4.5 `MainActivity` WebView settings

- `javaScriptEnabled = true`, `domStorageEnabled = true` (splash disables it; app needs it), `mediaPlaybackRequiresUserGesture = false`, `allowFileAccess = false`.
- Manifest: `android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|smallestScreenSize"` — otherwise rotating on the Live page reloads the WebView and kills the concert.
- `android:hardwareAccelerated="true"`, same `Theme.Sona.Splash` window background, `WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)`.
- `onRenderProcessGone` → reload page (no crash). Back → WebView history first.
- `INTERNET` permission is required.
- Debug: `buildConfigField("String", "WEB_URL", "\"http://localhost:5173\"")`.
- If R8 is enabled: `-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }`.

---

## 5. Integration contracts (FROZEN at 0:20)

Until a real implementation lands, everyone codes against `contracts/examples/*.json`.

### 5.1 Repository layout and ownership

```text
sona/
  contracts/
    types.ts                  # TS types below — Claudia owns, all import
    examples/*.json           # one example response per endpoint
    events.md                 # JS events + bridge methods
  android/                    # ANA
    app/src/main/java/com/sona/app/
      SplashActivity.kt  MainActivity.kt  SonaBridge.kt
    app/src/main/assets/splash.html  fonts/  web/ (built SPA, Phase 2)
    app/src/main/res/anim/slide_in_up.xml  hold.xml
    app/src/main/res/xml/network_security_config.xml
  web/
    src/design/ tokens.css fonts.css                              # ANA
    src/app/ Router.tsx Layout.tsx BurgerMenu.tsx                 # ANA
    src/pages/ Home Live Rental Profile Settings Aftermovie .tsx  # ANA
    src/live/ index.ts player.ts cameras.ts teleport.ts
              controls/{drag,gyro,xr,cardboard}.ts
              hype/{manual,auto,gaze}.ts                          # ALEX
    src/audio/ engine.ts spatial.ts clock.ts                      # CLAUDIA
    src/api/ client.ts mockAdapter.ts                             # CLAUDIA
    src/state/ settings.ts session.ts                             # ANA
    live-dev.html                                                 # ALEX (standalone dev page)
  backend/                                                        # CLAUDIA
    app/main.py models.py db.py
    app/routers/ auth concerts codes hype aftermovies rentals legal .py
    app/services/ render.py pricing.py easybox.py payments.py
    media/<concertId>/ cams_full.mp4 cams_lite.mp4 stage.m4a crowd.m4a peaks.json poster.jpg
    media/demo/aftermovie_demo.mp4
    tools/ prepare_media.sh align.py envelope.py seed.py issue_codes.py
    outbox/                                                       # confirmation emails (.eml) in Phase 2
  legal/ terms.md rental-policy.md privacy.md withdrawal-form.md  # ANA writes UI, CLAUDIA serves
```

Branch rule: each person commits only in their own folders; merge to `main` at every checkpoint; any `contracts/` change is announced in team chat.

### 5.2 Shared conventions

- **Time `t`**: seconds on the media master clock (`audio.now()`), 0 = first frame of concert media.
- **Yaw**: degrees in [-180, 180); 0 = centre of the equirectangular frame; positive = turning right. **Pitch**: degrees in [-90, 90], positive = up. **FOV**: vertical degrees.
- These must match FFmpeg `v360`. At the 2:00 checkpoint: Claudia renders a still at `yaw=90`, Alex turns the player to +90°; if they disagree, flip the sign in **one place**: `backend/app/services/render.py`.
- Camera ids: `stage` (On Stage), `golden` (Golden Circle), `crane` (Crane) → tile index 0, 1, 2 from the top of the stacked video.
- Error envelope: `{"error": {"code": "CODE_ALREADY_USED", "message": "…", "field": null}}`.
- Money: RON, `{"amount": 149.00, "currency": "RON"}`.
- Ports: Vite 5173, FastAPI 8000. API base `/api/v1`. Auth: `Authorization: Bearer <token>`.
- `VITE_API_MODE=mock|live` switches `client.ts` between the real API and `mockAdapter.ts` (returns `contracts/examples/*.json` after 300 ms).

### 5.3 REST endpoints (`/api/v1`)

| Method + path | Body | Returns | Phase |
| --- | --- | --- | --- |
| `POST /auth/register` | `{username, email, password}` | `{token, user}` | 2 (P1: demo user) |
| `POST /auth/login` | `{username, password}` | `{token, user}` | 1 mock, 2 real |
| `POST /auth/logout` | — | `204` | 2 |
| `GET /me` | — | `User` | 1 |
| `POST /me/password` | `{currentPassword, newPassword}` | `204` | 2 |
| `GET /me/export` | — | all user data JSON | 2 |
| `DELETE /me` | — | `204` (anonymise; keep legally required records) | 2 |
| `GET /concerts` | — | `Concert[]` unlocked by user | 1 |
| `GET /concerts/{id}` | — | `Concert` with `media` | 1 |
| `POST /access-codes/redeem` | `{code}` | `{concert}`; `404 CODE_NOT_FOUND`, `409 CODE_ALREADY_USED`, `429` | 1 |
| `POST /concerts/{id}/hype` | `HypeCaptureIn` | `HypeCapture` (201) | 1 |
| `GET /concerts/{id}/hype` | — | `HypeCapture[]` | 1 |
| `DELETE /hype/{id}` | — | `204` | 2 |
| `POST /aftermovies` | `{concertId, captureIds[], options}` | `AftermovieJob` (202) | 1 |
| `GET /aftermovies/{jobId}` | — | `AftermovieJob` (poll every 1 s) | 1 |
| `GET /easybox/lockers?q=&lat=&lng=` | — | `Locker[]` | 1 mock |
| `POST /rentals/quote` | `RentalDraft` | `Quote` | 1 simple, 2 full |
| `POST /rentals` | `RentalOrderIn` | `Rental` (`pending_payment`) | 1 mock, 2 full |
| `POST /rentals/{id}/pay` | `{method}` | `Rental` (`paid`) | 1 mock |
| `POST /rentals/{id}/withdraw` | `{reason?}` | `Rental` + confirmation email | 2 |
| `GET /rentals`, `GET /rentals/{id}` | — | `Rental[]`, `Rental` | 2 |
| `GET /legal/{slug}` | — | `{slug, version, title, markdown}` | 2 |
| `GET /health` | — | `{ok, ffmpeg, version}` | 1 |

### 5.4 JSON schemas — `contracts/types.ts`

```ts
export type CameraId = 'stage' | 'golden' | 'crane';

export interface User { id: string; username: string; email?: string; }

export interface Concert {
  id: string;                       // "cnc_neon_nights_main"
  title: string;                    // "NEON NIGHTS — MAIN STAGE"
  artist: string;
  startsAt: string;                 // ISO 8601, "2026-12-12T21:00:00+02:00"
  status: 'upcoming' | 'live' | 'ended';
  cardVisual: 'pulse-rings' | 'equalizer' | 'particles' | 'laser-sweep';
  accent: 'cyan' | 'pink' | 'mint';
  posterUrl: string;
  media?: ConcertMedia;             // only on GET /concerts/{id}
}

export interface ConcertMedia {
  durationSec: number;              // 120 in Phase 1
  video: {
    layout: 'stacked-vertical';
    tiles: 3;
    variants: { id: 'full' | 'lite'; url: string; tileWidth: number; tileHeight: number }[];
  };
  cameras: { id: CameraId; label: string; tileIndex: 0 | 1 | 2;
             stageYawDeg: number; stagePitchDeg: number; defaultMix: number }[];
  audio: { stageUrl: string; crowdUrl: string };
  peaksUrl: string;                 // [{t, level}] every 100 ms, for auto-HYPE
}

export interface HypeCaptureIn {
  t: number; yaw: number; pitch: number; fov: number;
  cameraId: CameraId;
  source: 'manual' | 'auto';
  score?: number;                   // 0..1, auto only
  path?: { t: number; yaw: number; pitch: number }[];  // gaze track, Phase 2
  clientId: string;                 // uuid for offline retry de-duplication
}
export interface HypeCapture extends HypeCaptureIn { id: string; concertId: string; createdAt: string; }

export interface AftermovieJob {
  jobId: string;
  status: 'queued' | 'rendering' | 'done' | 'failed';
  progress: number;                 // 0..1
  url?: string;                     // "/media/out/aft_….mp4", 1080x1920
  durationSec?: number;
  fallback: boolean;                // true = pre-rendered demo clip was served
  error?: string;
}
// POST /aftermovies options: { clipSec: 6 | 8 | 10; mix: number; intro: boolean }

export interface Locker { id: string; name: string; address: string; city: string;
  lat: number; lng: number; available: boolean; openHours: string }

export interface QuoteLine { code: 'rental' | 'hygiene_kit' | 'locker_delivery' | 'tbyb_fee';
  label: string; net: number; vat: number; gross: number }
export interface Quote { id: string; currency: 'RON'; vatRate: number; lines: QuoteLine[];
  totalGross: number;               // charged now
  deposit: { amount: number; type: 'preauth_hold'; releaseWithinDays: number };
  tryBeforeYouBuy?: { purchasePrice: number; rentalFeeCredited: boolean; decideByDays: number };
  rentalPeriod: { pickupFrom: string; returnBy: string } }

export interface RentalOrderIn {
  quoteId: string; concertId: string; lockerId: string;
  contact: { firstName: string; lastName: string; email: string; phone: string };
  billing: { type: 'individual' | 'company'; name: string;
    address: { street: string; city: string; county: string; postalCode: string; country: 'RO' };
    cui?: string; regCom?: string };
  options: { hygieneKit: boolean; tryBeforeYouBuy: boolean };
  consents: { doc: 'terms' | 'rental_policy' | 'privacy_notice' | 'marketing';
              version: string; accepted: boolean; at: string }[];
  ageConfirmed: boolean;
}
export type RentalStatus = 'pending_payment' | 'paid' | 'ready_for_pickup' | 'picked_up'
  | 'returned' | 'deposit_released' | 'deposit_withheld' | 'withdrawn' | 'cancelled';
```

**Access codes**: `SONA-XXXX-XXXX`, Crockford base32, last character is a checksum (typos fail instantly on the client). Seeded: `SONA-DEMO-2026` (always valid, reusable) + three single-use codes for the "already used" error demo.

### 5.5 Module interfaces inside the web app

```ts
// web/src/audio/engine.ts — CLAUDIA. The master clock.
export interface AudioEngine {
  load(media: ConcertMedia): Promise<void>;
  start(): Promise<void>;            // call from the "Tap to enter" gesture
  pause(): void; resume(): void;
  now(): number;                     // master time in seconds
  setMix(x: number): void;           // 0 = clean stage feed, 1 = full crowd
  setListenerOrientation(yawDeg: number, pitchDeg: number): void;
  setCamera(id: CameraId): void;     // repositions the stage source, applies defaultMix
  level(): number;                   // 0..1 smoothed RMS of the output, for auto-HYPE
  on(ev: 'stall' | 'ended', cb: () => void): void;
}

// web/src/live/index.ts — ALEX
export function mountLive(el: HTMLElement, o: {
  concert: Concert; audio: AudioEngine; api: ApiClient; settings: Settings;
}): LiveController;
export interface LiveController {
  setCamera(id: CameraId): void;     // plays the teleport effect
  setMode(m: 'auto' | 'xr' | 'cardboard' | 'gyro' | 'drag'): void;
  recenter(): void;
  hype(source?: 'manual' | 'auto'): Promise<HypeCapture>;
  view(): { yaw: number; pitch: number; fov: number };
  destroy(): void;
  on(ev: 'camera' | 'hype' | 'mode' | 'xr-available', cb: (p: any) => void): void;
}
```

Ana's Live page only composes: creates the engine, calls `mountLive`, wires HUD buttons to `setCamera`, `audio.setMix`, `hype()`. Independent testing: Alex with a stub engine whose `now()` reads `video.currentTime`; Claudia with a bare test page + slider; Ana with a fake `LiveController`.

**Window events:** `sona:splashFinished`, `sona:settings` (settings changed), plus `LiveController.on(...)` events.

### 5.6 Native bridge `window.SonaNative` (Ana)

| Method | Purpose | Phase |
| --- | --- | --- |
| `setKeepScreenOn(on: boolean)` | Screen stays on during Live | 1 |
| `vibrate(ms: number)` | Haptic tick on HYPE | 1 |
| `shareVideo(url: string, title: string)` | Download to cache, open share sheet via `FileProvider` (TikTok, Reels) | 2 |
| `saveVideo(url: string)` | Save to `Movies/SONA` via `MediaStore` | 2 |
| `openExternal(url: string)` | Open Quest link or legal PDFs | 2 |
| `appVersion(): string` | Shown in Settings | 2 |

Always call guarded: `window.SonaNative?.vibrate?.(30)` — the same build must run in a plain browser.

---

## 6. Key algorithms (reference)

- **Camera tiles:** `videoTexture.repeat.set(1, 1/3)`; `offset.set(0, (2 - tileIndex) / 3)`. Never touch the `<video>` element on switch.
- **Video slaved to audio clock** (every 250 ms): `drift = video.currentTime - audio.now()`. |drift| > 0.25 s → `video.currentTime = audio.now()`. 0.04–0.25 s → `video.playbackRate = 1 - clamp(drift * 0.5, -0.05, 0.05)`. Else rate = 1.
- **Equal-power mixer:** `stageGain = cos(x·π/2)`, `crowdGain = sin(x·π/2)`, applied with `setTargetAtTime(v, ctx.currentTime, 0.05)`.
- **Spatial graph:** stage → `stageGain` → HRTF `PannerNode` at camera's `stageYawDeg/stagePitchDeg`; crowd → `crowdGain` → 4 HRTF panners (FL, FR, RL, RR; rear ones delayed 12 ms / 19 ms) → `DynamicsCompressorNode` → `AnalyserNode` → destination. Listener forward vector follows yaw/pitch every frame (`setTargetAtTime(…, 0.02)`).
- **Yaw/pitch from camera:** `Euler` order `'YXZ'`, radians → degrees, signs per 5.2.
- **Teleport effect (450 ms):** FOV 75 → 105 → 75 ease-in-out + radial-blur/chromatic shader pass + cyan flash ring at 30%; swap tile at 225 ms. **In XR never change FOV**: 250 ms fade to cyan and back.
- **Auto-HYPE v1 (Phase 1):** fire when `audio.now()` crosses a `peaks.json` level > 0.9, not captured within 15 s.
- **Auto-HYPE v2 (Phase 2):** motion energy = |rotationRate| + |acceleration| (EMA, z-score over 10 s); audio = z-score of `audio.level()`. `score = 0.6·sigmoid(audioZ) + 0.4·sigmoid(motionZ)`. Fire if score > threshold for 300 ms; thresholds Low/Medium/High = 0.85/0.75/0.65; cooldown 15 s; max 12 auto per concert; skip if manual capture in last 10 s. Laptop: drag speed as motion; XR: head angular velocity.
- **Gaze path (Phase 2):** 15 s ring buffer at 10 Hz; attach t−4…t+4 as `path`; unwrap yaw before smoothing; 0.5 s moving average.
- **Aftermovie framing:** `v360=input=e:output=flat:h_fov=68:v_fov=100:w=1080:h=1920` (tan 34° / tan 50° ≈ 1080/1920 → no stretch).

---

## 7. PHASE 1 — 0:00 to 6:00 (elimination checkpoint)

**Goal at 6:00:** one demo path that never crashes: splash → swipe → Home → redeem code → Rent & Join in < 20 s → Live (look around, teleport between 3 cameras, slide the mixer, HYPE) → Aftermovie plays in 9:16.

### 7.0 All three — 0:00 to 0:20

- [ ] Create `sona/` repo with the layout in 5.1; Claudia pushes `contracts/types.ts` + one example JSON per endpoint.
- [ ] Agree on the demo concert: one 120 s segment (song with the biggest drop). Check which footage exists for the three angles.
- [ ] Demo phone holder: Ana. Backend + Vite laptop: Claudia's, Ana's as hot spare.

### 7.1 Alex — XR & Live Experience Engineer

**0:20–1:00 · Player core**
- [ ] `npm i three` in `web/`. Create `web/src/live/player.ts` and standalone `web/live-dev.html`.
- [ ] Own test media while waiting:
  ```bash
  ffmpeg -f lavfi -i testsrc2=size=1280x640:rate=30 -t 120 \
    -vf "split=3[a][b][c];[b]hue=h=120[b2];[c]hue=h=240[c2];[a][b2][c2]vstack=inputs=3" \
    -pix_fmt yuv420p test_stacked.mp4
  ```
- [ ] Scene: `SphereGeometry(500, 48, 32)` + `geometry.scale(-1, 1, 1)`, `MeshBasicMaterial({ map: videoTexture })`, `PerspectiveCamera(75, w/h, 0.1, 1000)`, `renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))`.
- [ ] `yawPitchFromCamera()` with Euler `'YXZ'`.
- **Done:** test video plays in the sphere on laptop at 60 fps; yaw/pitch printed while dragging.

**1:00–1:45 · Viewing modes**
- [ ] `controls/drag.ts`: pointer drag + wheel zoom (FOV 50–90).
- [ ] `controls/gyro.ts`: `deviceorientation` → quaternion with screen-orientation correction. Port MIT `DeviceOrientationControls` from three.js r133 (removed from later examples). Call `DeviceOrientationEvent.requestPermission()` on first tap when it exists (iOS).
- [ ] `controls/cardboard.ts`: `StereoEffect` (`three/examples/jsm/effects/StereoEffect.js`) + gyro.
- [ ] `controls/xr.ts`: `renderer.xr.enabled = true`, `VRButton.createButton(renderer)`; emit `xr-available` only if `navigator.xr.isSessionSupported('immersive-vr')` resolves true.
- [ ] `mode: 'auto'`: XR if available → gyro if a `deviceorientation` event arrives within 1 s → drag.
- **Done:** on the phone via `http://localhost:5173/live-dev.html`, turning the phone turns the view.

**1:45–2:00 · Camera tiles**
- [ ] `cameras.ts` with tile offset switching (Section 6).
- **Done:** keys 1/2/3 switch tiles with no stutter; `video.currentTime` keeps running.

**2:00–3:00 · Teleport effect + master-clock slaving**
- [ ] `teleport.ts` per Section 6 (XR variant = fade only). Optional 120 ms "whoosh" via audio engine.
- [ ] `syncVideoToClock()` every 250 ms per Section 6; drift shown in a dev overlay.
- [ ] Every frame: `audio.setListenerOrientation(yaw, pitch)`.
- **Done (3:30 checkpoint):** 20 switches in a row, no audio glitch, drift < 40 ms.

**3:00–4:00 · HYPE capture (manual + demo auto)**
- [ ] `hype/manual.ts`: HYPE button, keyboard `H`, XR controller `select` → `live.hype('manual')`.
- [ ] Capture from `audio.now()`, `view()`, current camera, `clientId = crypto.randomUUID()`. POST; on failure queue in `localStorage`, retry every 5 s.
- [ ] Feedback: pink particle burst, `SonaNative.vibrate(30)`, toast "HYPE SAVED · 01:03" (Orbitron).
- [ ] `hype/auto.ts` v1 from `peaks.json` (Section 6).
- **Done:** 2 manual + 1 auto capture visible in `GET /concerts/{id}/hype` with correct yaw/pitch.

**4:00–4:30 · Mount into the app**
- [ ] Export `mountLive()` per contract; `destroy()` stops loop, disposes texture/geometry, removes listeners.
- **Done:** Ana's Live page mounts/unmounts 5× with no memory climb (`chrome://inspect` Performance monitor).

**4:30–5:00 · Phone performance**
- [ ] `lite` variant on phones (`Android` UA and `screen.width < 1200`), `full` on laptop/Quest.
- [ ] Pause rendering when `document.hidden`; no React re-renders driven by the frame loop.
- **Done:** ≥ 50 fps on the demo phone for 2 minutes without throttling.

### 7.2 Claudia — Backend & AI Media Engineer

**0:20–1:15 · Media preparation (critical path — start first)**
- [ ] `pip install demucs fastapi uvicorn sqlmodel pyjwt argon2-cffi numpy soundfile`; check `ffmpeg -version` and `ffmpeg -h filter=v360`.
- [ ] Three angles of the same 120 s. If recorded separately, align in `tools/align.py` (cross-correlate first 30 s of audio with `numpy.correlate`, trim by offset). If only one real 360° position exists, use three different 360° clips over the same master audio and call it "demo footage" on stage.
- [ ] `tools/prepare_media.sh`:
  ```bash
  ffmpeg -i stage.mp4 -i golden.mp4 -i crane.mp4 -filter_complex \
   "[0:v]scale=1920:960,setsar=1[a];[1:v]scale=1920:960,setsar=1[b];[2:v]scale=1920:960,setsar=1[c];[a][b][c]vstack=inputs=3[v]" \
   -map "[v]" -an -c:v libx264 -preset veryfast -crf 22 -g 30 -pix_fmt yuv420p -movflags +faststart cams_full.mp4
  # lite: same with scale=1280:640 → cams_lite.mp4 (1280x1920)
  ```
- [ ] Stems: `ffmpeg -i master_source.mp4 -vn -ac 2 -ar 44100 master.wav`; `demucs -n htdemucs -d cpu -o stems master.wav` (background) → vocals, drums, bass, other.
- [ ] Stage feed: `ffmpeg -i vocals.wav -i drums.wav -i bass.wav -i other.wav -filter_complex amix=inputs=4:normalize=0 stage.wav`.
- [ ] Crowd (residual): `ffmpeg -i master.wav -i stage.wav -filter_complex "[1]volume=-1[n];[0][n]amix=inputs=2:normalize=0" crowd.wav`. If the source is a soundboard recording with no crowd, layer a CC0 crowd ambience bed (Phase 1 mock).
- [ ] Encode AAC (`-c:a aac -b:a 160k` → `stage.m4a`, `crowd.m4a`); `tools/envelope.py` → `peaks.json` (RMS per 100 ms of `master.wav`, normalised 0–1).
- **Done:** `backend/media/cnc_neon_nights_main/` holds all six files; stacked video plays in VLC with three bands in sync.

**1:15–2:00 · Backend skeleton**
- [ ] FastAPI routers: `concerts`, `codes`, `hype`, `aftermovies`, `auth` (demo login → fixed JWT for user `demo`), `health`. Tables: `User`, `Concert`, `AccessCode`, `UserConcert`, `HypeCapture`, `AftermovieJob`.
- [ ] `tools/seed.py`: demo user, two concerts (one `live`, one `upcoming`), seeded codes.
- [ ] `/media` via `StaticFiles`; verify seeking: `curl -s -o /dev/null -w "%{http_code}" -H "Range: bytes=0-99" localhost:8000/media/.../cams_lite.mp4` → must be `206`. If `200`: serve `media/` with `npx http-server -p 8001` and point the Vite `/media` proxy there.
- [ ] Run: `uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`.
- **Done:** all Phase 1 endpoints return contract shapes; `client.ts` in `live` mode lists concerts.

**2:00–3:15 · Web Audio engine (`web/src/audio/`)**
- [ ] Fetch both stems, `decodeAudioData` (≈ 40 MB each for 120 s).
- [ ] `start()` from the tap: `ctx.resume()`, two `AudioBufferSourceNode`s started at `ctx.currentTime + 0.1`; store `t0`; `now() = ctx.currentTime - t0 + offset`; `pause()` = `ctx.suspend()`.
- [ ] Graph, `setMix`, `setListenerOrientation`, `setCamera` (On Stage: front & close; Golden Circle: front 10 m; Crane: front & below; glide mix to `defaultMix` over 400 ms), `level()` (RMS of `getFloatTimeDomainData`, 200 ms smoothing) — see Section 6.
- **Done:** laptop test page: slider fades clean → crowd without clicks; with headphones the stage moves when you turn.

**3:15–4:30 · Aftermovie renderer (`backend/app/services/render.py`)**
- [ ] Per capture, an 8 s segment (t−4…t+4, clamped):
  ```bash
  ffmpeg -y -ss {start} -t 8 -i cams_full.mp4 -ss {start} -t 8 -i mix.wav -filter_complex \
   "[0:v]crop=iw:ih/3:0:{tile}*ih/3,v360=input=e:output=flat:yaw={yaw}:pitch={pitch}:h_fov=68:v_fov=100:w=1080:h=1920,\
    drawtext=fontfile=fonts/Orbitron-Bold.ttf:text='SONA':fontsize=54:fontcolor=0xFAFBFD@0.85:x=w-tw-48:y=h-th-72,\
    drawtext=fontfile=fonts/Montserrat-SemiBold.ttf:text='{concert_title}':fontsize=30:fontcolor=0x21FAFF@0.9:x=48:y=h-th-72[v]" \
   -map "[v]" -map 1:a -c:v libx264 -preset veryfast -crf 21 -r 30 -c:a aac -b:a 160k -shortest seg_{i}.mp4
  ```
  `mix.wav` = stage + crowd stems at the user's slider value (`amix` + two `volume` filters).
- [ ] Join with concat demuxer: `-f concat -safe 0 -i list.txt -c copy`.
- [ ] **Speed trick:** start rendering a capture's segment in a background thread when `POST /hype` arrives; on "Create Aftermovie" usually only the ~1 s concat remains.
- [ ] Job runner: `ThreadPoolExecutor(max_workers=1)`; progress from `-progress pipe:1`; jobs in `AftermovieJob` table.
- [ ] **Fallback:** if not `done` within 20 s → `fallback: true`, url `/media/demo/aftermovie_demo.mp4`.
- **Done:** 2 captures → 16 s 1080×1920 clip, watermark, framed where the user looked, < 15 s on the demo laptop.

**4:30–5:00 · Safety nets**
- [ ] Render `aftermovie_demo.mp4` from the scripted capture moments.
- [ ] `make demo-reset` (re-seed DB, clear `media/out/`).
- [ ] Copy `backend/` to Ana's laptop as hot spare and test once.
- **Done:** `demo-reset` < 5 s; spare laptop serves the same demo.

### 7.3 Ana — Product UI Lead & Android Integrator

**0:20–1:00 · Android shell**
- [ ] Apply splash changes (4.4). Create `MainActivity.kt` (4.5) and `SonaBridge.kt` (`setKeepScreenOn`, `vibrate`).
- [ ] Debug `WEB_URL = http://localhost:5173`; `adb reverse tcp:5173 tcp:5173 && adb reverse tcp:8000 tcp:8000`.
- **Done:** on the demo phone the splash plays, waits for the swipe, and the swipe opens `MainActivity` showing the Vite page.

**1:00–1:30 · Web app shell + design system**
- [ ] `npm create vite@latest web -- --template react-ts` (or add to Alex's `web/`); `react-router-dom`; Vite proxy (4.3).
- [ ] `tokens.css`, `fonts.css` (Section 3); global bg; reusable `Button`, `Card`, `Sheet`, `Toast`.
- [ ] `Layout.tsx`: top bar (burger left, SONA wordmark in Orbitron centre). `BurgerMenu.tsx`: left drawer on `--sona-surface-deep` with Profile, Main Menu, VR Headset Rental, Settings + ANPC SAL pictogram at the bottom.
- **Done:** every burger item navigates; Back closes the drawer first.

**1:30–2:00 · Home**
- [ ] "MY CONCERTS" (Bebas Neue); one-column grid of 16:9 cards (two columns on tablet/laptop). Card animation by `cardVisual`: `pulse-rings` (concentric cyan rings), `equalizer` (5 mint bars), `particles` (tiny canvas reusing splash particle code), `laser-sweep` (pink gradient sweep). Title Bebas Neue, date Orbitron, pink LIVE pill for `status: 'live'`.
- [ ] "+" FAB (cyan, bottom right) → sheet: code field (auto-uppercase, auto-dash, client checksum), "Connect", inline API errors.
- [ ] Empty state: "No concerts yet. Add the code from your ticket email."
- **Done:** redeeming `SONA-DEMO-2026` animates the new card into the list.

**2:00–3:00 · Live page and HUD**
- [ ] `pages/Live.tsx`: full screen, landscape-friendly. "TAP TO ENTER THE ARENA" overlay → `audio.start()` + `SonaNative.setKeepScreenOn(true)`.
- [ ] HUD on `--sona-surface-deep`, auto-hide after 3 s: 3 camera chips (Orbitron; active = cyan fill), mixer slider ("STAGE" mint left, "CROWD" pink right), round pink HYPE button with glow, mode button (Drag/Gyro/Cardboard/VR), recenter, back, LIVE pill, elapsed time.
- [ ] Cardboard mode: HUD hidden; tap toggles it.
- **Done:** fake `LiveController` → every control fires the right call; real one works on the phone.

**3:00–4:00 · Rent & Join happy path (< 20 s)**
- [ ] One screen, three compact steps, visible Orbitron stopwatch from first tap:
  1. Locker: `GET /easybox/lockers` sorted by distance (static in P1), nearest pre-selected.
  2. Options: hygiene kit (on), deposit as hold ("800 RON held, released after return"), Try Before You Buy toggle, total from `POST /rentals/quote`.
  3. Pay: contact pre-filled from profile, required checkboxes, "Pay" → mock.
- [ ] Confirmation: "Your headset is ready at easybox … · code 482 913" + big "JOIN THE CONCERT NOW" → Live. Stopwatch freezes (e.g. 00:17).
- **Done:** rehearsed run < 20 s from "Rent & Join" to Live.

**4:00–4:30 · Aftermovie screen**
- [ ] "CREATE AFTERMOVIE" on Live (enabled with ≥ 1 capture) → `pages/Aftermovie.tsx`: capture list (time, camera), progress ring polling every 1 s, 9:16 `<video>` player, "Download" (plain link in P1), "Share" (P2).
- **Done:** a finished job plays inside the app.

**4:30–5:00 · Polish and stub pages**
- [ ] Profile and Settings as styled static pages (no blank screens). 320 ms slide transitions, skeletons, network-error toasts.
- [ ] Hidden demo panel: long-press SONA wordmark 2 s → toggles `lite video`, `force fallback aftermovie`, `scripted auto-HYPE`, `mock API`.
- **Done:** cold start → Live works 3× in a row.

### 7.4 Phase 1 checkpoints

| Time | What to test together | Pass criteria | If it fails |
| --- | --- | --- | --- |
| **0:20** Contract freeze | Read `types.ts` aloud; agree ids, ports, yaw/pitch signs, demo concert, demo phone | Everyone codes against example JSON | — |
| **2:00** First light | Ana's APK: splash → swipe → Home on demo phone. Alex's `live-dev.html` on same phone with real `cams_lite.mp4`. Claudia's `v360` still at yaw 90 vs. player at +90° | Gyro turns view; 3 real cameras; still matches; Range test 206 | No decode → lite 1024×512/tile. Signs wrong → flip in `render.py` |
| **3:30** Sound + vision | Laptop: engine drives player clock; 20 switches; mixer drag; headphones turn test; one HYPE POST | Drift < 40 ms; no click; capture with right yaw | Drift → hard-seek-only. Clicks → time constant 0.1 |
| **4:30** End to end on device | Whole demo path in APK on demo phone, timed, Aftermovie from 2 captures | No crash; Rent & Join < 20 s; Aftermovie < 15 s | Slow → `clipSec: 6` + `ultrafast`; then fallback clip |
| **5:00** Feature freeze | Merge, tag `demo-v1`, debug APK on demo + spare phone | Works from clean install | Revert to last green commit |
| **5:15** Rehearsal 1 | Full demo with stopwatch; others watch `adb logcat`, `chrome://inspect`, Uvicorn | < 4 min; issue list | Fix only "visible in demo" issues until 5:40 |
| **5:45** Rehearsal 2 | Same run + 60 s dry run of each fallback toggle | Clean run; everyone knows each toggle | Present with fallbacks pre-enabled |

5:45–6:00: `make demo-reset`; phones at full brightness and charging; Do Not Disturb; re-run `adb reverse`; laptop browser open at Live page as backup screen.

### 7.5 Phase 1 mocks

| Area | Phase 1 mock | Why it is safe | Phase 2 replacement |
| --- | --- | --- | --- |
| Login | Fixed demo user + token | Profile isn't the 6:00 story | Register, login, change password, JWT |
| Live stream | Pre-recorded 120 s "simulated live" with LIVE badge | Real streaming adds network risk | Same pipeline, longer media, quality tiers |
| Access codes | Seeded codes in SQLite | Same endpoint | HMAC-checked generation, rate limits, ticket email mock |
| Easybox | Static JSON of demo lockers | Needs a partner account | Adapter for Sameday's locker plugin when credentials exist |
| Payment | `/pay` always succeeds | No card data in a live demo | Payment adapter with deposit pre-authorisation (test mode) |
| Auto-HYPE | Fires on pre-analysed audio peaks | Guarantees the moment at the drop | Live fusion of motion + audio level |
| Aftermovie | Real FFmpeg; pre-rendered clip if > 20 s | Never a blank screen | Gaze-following path, intro/outro, sharing |
| Legal pages | Placeholder text + required checkboxes | Flow visible | Full documents and compliance elements |

### 7.6 Demo script (target 3:30)

1. **Open (0:00–0:20).** Launch; splash morphs "Sound & Immersive Arena" → SONA; swipe up into Home. "Your concert ticket now includes the front row, the golden circle and the crane camera."
2. **Unlock (0:20–0:40).** "+", type `SONA-DEMO-2026`, card animates in with LIVE badge.
3. **Rent & Join (0:40–1:10).** Nearest easybox, hygiene kit, deposit as hold, pay; stopwatch stops ~17 s on "JOIN THE CONCERT NOW".
4. **Live (1:10–2:20).** Tap to enter; turn the phone; teleport On Stage → Golden Circle → Crane (music never skips); drag mixer stage → crowd; judge with headphones turns around and the band moves behind them.
5. **HYPE (2:20–2:50).** Press HYPE twice; the drop hits and auto-HYPE fires by itself.
6. **Aftermovie (2:50–3:20).** "CREATE AFTERMOVIE" → ~10 s later a vertical clip framed where you looked, SONA watermark, ready for TikTok/Reels.
7. **Close (3:20–3:30).** Quest with the same URL in VR if available, else 5 s of Cardboard mode; next-phase line: legal-ready rental, live auto-HYPE, sharing.

---

## 8. PHASE 2 — 6:00 to 16:00 (completion & polish)

### 8.0 All three — 6:00 to 6:30

- [ ] Record every judge comment and demo glitch; split into "fix first" and "backlog".
- [ ] Confirm block order; swap blocks within a person's list if needed, never across people without a sync.

### 8.1 Alex — XR & Live Experience Engineer

**6:30–8:00 · Real automatic HYPE**
- [ ] `hype/auto.ts` v2 (Section 6); thresholds from Settings; scripted peaks kept behind the demo-panel toggle.
- **Done:** scripted mode off → jumping during the drop fires one capture; sitting through a quiet verse fires none.

**8:00–9:30 · Gaze path**
- [ ] `hype/gaze.ts` (Section 6); future half sent 4 s later as an update.
- **Done:** `path` with ~80 smooth samples per capture in the DB.

**9:30–11:00 · Quality, calibration, comfort**
- [ ] Quality tiers `auto | high | lite | data-saver`; `auto` drops to lite if `getVideoPlaybackQuality().droppedVideoFrames` grows > 5% over 5 s.
- [ ] Recenter (store yaw offset), sensitivity multiplier, invert drag.
- [ ] `reduceMotion` → 200 ms crossfade instead of teleport; XR snap turn 30°.
- **Done:** every viewing setting applies live, no reload.

**11:00–12:30 · WebXR on the headset**
- [ ] Controllers: trigger = HYPE; thumbstick L/R = prev/next camera; B/Y = toggle HUD.
- [ ] In-VR HUD: small curved `CanvasTexture` panel 1.5 m away, 20° below eye level (camera name, mix, HYPE count).
- [ ] XR teleport = cyan fade only; loop via `renderer.setAnimationLoop`.
- **Done:** full Quest Browser session: enter VR, 3 cameras, HYPE ×2, exit, captures stored. **(stretch if no headset: record 20 s of a Quest session.)**

**12:30–13:30 · Edge cases**
- [ ] Video `waiting` → `audio.pause()`; `playing` → resync + `resume()`. Background → pause both; foreground → resume + resync.
- [ ] `ended` → "CREATE YOUR AFTERMOVIE". Orientation change → resize renderer + aspect.
- [ ] Offline HYPE queue survives restart; server dedupes by `clientId`.
- **Done:** pulling USB for 10 s during Live → "Reconnecting", no crash, recovers.

**13:30–15:00 · Performance pass**
- [ ] No long tasks > 50 ms during Live; GPU memory released on `destroy()`; note battery over 10 min.
- **Done:** 55+ fps laptop, 50+ fps phone, no memory growth over 5 Live sessions.

### 8.2 Claudia — Backend & AI Media Engineer

**6:30–8:00 · Real accounts and access codes**
- [ ] Register/login: `argon2-cffi` hashes; JWT HS256, 24 h, `tv` (token version) claim. Logout and password change increment token version.
- [ ] Password ≥ 10 chars, ≠ username; login rate limit 5/min/IP.
- [ ] Codes: `SONA-` + 8 Crockford chars, last = HMAC-derived check char; stored hashed; single use; redeem limit 5/min/user. `tools/issue_codes.py` prints codes + mock ticket-email HTML.
- **Done:** new account registers, redeems a fresh code, signs out; old token rejected.

**8:00–10:00 · Aftermovie v2**
- [ ] Gaze-following via `sendcmd` (e.g. `0.40 v360 yaw 12.5, v360 pitch 3.0;`). First confirm `ffmpeg -h filter=v360` lists yaw/pitch as runtime-changeable; otherwise split into 1 s fixed-angle sub-segments joined with 0.2 s `xfade`.
- [ ] Intro card (1.2 s: concert name Bebas Neue, date Orbitron, navy) + outro (SONA logo + "Experience it live on SONA"); segments joined with 0.3 s `xfade=transition=fade`.
- [ ] Audio at user's mix; `loudnorm=I=-14:TP=-1:LRA=11`; 0.5 s fades.
- [ ] Output cache by hash(capture ids + options); delete files > 24 h.
- **Done:** 3-capture Aftermovie with gaze framing, cards, normalised audio in < 30 s.

**10:00–12:00 · Rental backend**
- [ ] `services/pricing.py`: net + VAT 21% per line; deposit separate; TBYB price + credit. Quotes expire after 15 min; orders must reference a valid quote.
- [ ] Order state machine (contract statuses); each transition logged with time + actor.
- [ ] `ConsentRecord` table: user, doc slug, doc version, accepted/acknowledged, timestamp, IP. Legal docs versioned in `legal/*.md`, served by `GET /legal/{slug}`.
- [ ] Confirmation email → `backend/outbox/*.eml` + shown in app; order summary + PDF of accepted terms version (`reportlab`) = durable medium.
- [ ] `POST /rentals/{id}/withdraw`: while withdrawal applies; record, confirm, set `withdrawn`, trigger refund + deposit release.
- [ ] `services/payments.py` interface: `authorize_deposit`, `capture_rental`, `release_deposit`, `withhold_deposit(amount, reason, photos)` — mock now; provider test mode with manual capture **(stretch)**.
- [ ] `services/easybox.py`: static adapter; Sameday locker-plugin adapter **(stretch, needs partner account)**.
- **Done:** quote → order → pay → withdraw via API with correct totals and stored consents.

**12:00–13:30 · GDPR endpoints and hardening**
- [ ] `GET /me/export`, `DELETE /me` (anonymise; keep legally required invoices/rental records), marketing consent withdrawal.
- [ ] Pydantic validation everywhere, error envelope everywhere, CORS limited to app origins, structured logs.
- **Done:** export/delete work; malformed input never returns 500.

**13:30–15:00 · Demo infrastructure**
- [ ] `make demo-reset` covers new tables; spare laptop runs identical build; optional HTTPS tunnel for Quest.
- **Done:** reset to fresh demo state < 10 s on both laptops.

### 8.3 Ana — Product UI Lead & Android Integrator

**6:30–8:30 · Profile**
- [ ] Signed out: standard person icon, "Sign in" (username + password), "Create account" (username, email, password, confirm, terms link).
- [ ] Signed in: same standard icon (no upload/avatar), username, `********`, "Change password" sheet (current/new/confirm, live rule check), "Sign out" with confirmation.
- [ ] `src/state/session.ts`: token in `localStorage`; 401 → sign out → Profile.
- **Done:** all five Profile states work against the real API.

**8:30–11:00 · VR Headset Rental, complete**
- [ ] Five steps with progress bar, each validated before "Next":
  1. **Contact & billing:** first/last name, email, phone (+40), billing address; "Invoice to a company" toggle → company name, CUI, trade-register number.
  2. **Easybox:** search by city/address, list with distance + hours, selected locker summary.
  3. **Options:** rental period tied to concert (pickup from / return by), hygiene kit, deposit as card hold + release time, Try Before You Buy (price + credit).
  4. **Review:** full price table (net, VAT, gross per line; total charged now; deposit held separately), trader identity, key terms in plain words, separate checkboxes (Section 10).
  5. **Pay:** button "Order with obligation to pay" / "Comandă cu obligație de plată"; confirmation: order number, locker code, return deadline, links to accepted terms version.
- [ ] Profile → "My rentals" order detail: status timeline + visible withdrawal button while withdrawal applies.
- [ ] Keep the Phase 1 "Rent & Join" fast path: reuses saved contact/billing, same review data in a compact sheet, < 20 s for returning users.
- **Done:** first-time user completes the full flow; Section 10 checklist ticked item by item.

**11:00–12:30 · Settings**
- [ ] `pages/Settings.tsx` per Section 11; persisted in `src/state/settings.ts` (`localStorage`); broadcast `sona:settings`.
- **Done:** quality, default mix, viewing mode, HYPE sensitivity apply in the next Live session without restart.

**12:30–13:30 · Native features**
- [ ] `shareVideo`: download to `cacheDir/share/`, `FileProvider`, `Intent.ACTION_SEND` `video/mp4`, chooser "Share your Aftermovie".
- [ ] `saveVideo`: `MediaStore.Video.Media` → `Movies/SONA`. `openExternal`: `Intent.ACTION_VIEW`.
- [ ] Back: drawer → sheets → WebView history → exit confirmation on Home.
- [ ] Notifications **(stretch)**: request `POST_NOTIFICATIONS` (Android 13+) only when a notification setting is turned on; "concert starts in 30 min" via `WorkManager`.
- **Done:** Aftermovie shareable to any installed app and saved to gallery.

**13:30–15:00 · Release build and polish**
- [ ] RO/EN strings (`i18n.ts`; language from Settings, default from system).
- [ ] Accessibility: 48 dp targets, labels on icon buttons, cyan focus outlines, reduced motion honoured.
- [ ] Release: `npm run build` → copy `web/dist/` to `android/app/src/main/assets/web/` → `WebViewAssetLoader` → API base to laptop (`adb reverse`) or tunnel → `./gradlew assembleRelease` with signing → install on both phones.
- **Done:** release APK installs clean and runs the full flow with no Vite server.

### 8.4 Phase 2 checkpoints

| Time | What to test together | Pass criteria |
| --- | --- | --- |
| **6:30** Retro & re-plan | Judge feedback, demo glitches, block re-ordering | Every glitch has an owner + slot |
| **8:30** Accounts + auto-HYPE | Register in app, redeem fresh code, sign out/in; still through a verse, jump at the drop (scripted off) | Old token rejected; auto-HYPE fires at the drop, not in the verse |
| **10:00** Aftermovie v2 + Profile | 3 captures with gaze paths → Aftermovie with cards; full Profile | Clip follows gaze smoothly; signs correct; all Profile states |
| **12:00** Rental end to end | First-time 5-step rental, confirmation, `.eml` in outbox, withdrawal; then fast path as returning user | All legal items visible; totals match backend; fast path < 20 s |
| **13:30** Settings + native | Each setting → Live; share Aftermovie; save to gallery; Quest session if available | Each setting visible; share works; no crash on rotate/background/cable pull |
| **15:00** Final freeze | Release APK clean install on both phones, `demo-reset`, full rehearsal; second timed rehearsal 15:30 | Two clean runs; submission package (APK, repo link, 60 s screen recording) by 16:00 |

---

## 9. Hidden demo panel (all phases)

Long-press the SONA wordmark for 2 s. Toggles: `lite video`, `force fallback aftermovie`, `scripted auto-HYPE`, `mock API`. Rehearse every toggle at 5:45.

---

## 10. Legal checklist — VR rental (Romania / EU)

> Build checklist for the hackathon, **not legal advice**. A Romanian consumer-law lawyer should review final texts before any real launch.

| # | Element | What the app shows / does | Screen | Basis |
| --- | --- | --- | --- | --- |
| 1 | Trader identity | Company name, CUI, trade-register no., registered address, email, phone | Rental footer, Review, confirmation email, Settings → Legal | Law 365/2002 (e-commerce), OUG 34/2014 |
| 2 | Pre-contract information | Headset model & accessories, rental period, locker, payment method, complaint channel, withdrawal info, legal guarantee for TBYB | Options + Review | OUG 34/2014 (Consumer Rights Directive transposition) |
| 3 | Transparent price | Each line net / VAT 21% / gross; total charged now; deposit separate as refundable hold, never in the price | Review, quote API | Price indication rules; RO standard VAT 21% since 1 Aug 2025 |
| 4 | Deposit terms | Amount, hold vs. charge, release deadline after inspection, exact withholding cases (damage, missing parts, late/no return) + damage price list, photo inspection, dispute route | Options (summary) + Rental Policy | Law 193/2000 (unfair terms) |
| 5 | Liability for damage/loss | User responsible pickup → return; normal wear excluded; cap = replacement value; theft needs police report | Rental Policy, summary on Review | Contract terms |
| 6 | Return & cancellation | Return to any easybox by deadline; late fee/day; locker-full procedure; free cancellation before pickup (product choice) | Rental Policy, order detail | Contract terms |
| 7 | Right of withdrawal | 14-day info + model form. Since 19 June 2026 an online **withdrawal button** is required where withdrawal applies → in "My rentals", with email confirmation | Order detail, `POST /rentals/{id}/withdraw` | OUG 34/2014; Directive (EU) 2023/2673, Art. 11a CRD |
| 8 | Open question for lawyer | Date-specific concert rentals may fall under the leisure-activity exception; until confirmed, offer withdrawal anyway | — | CRD Art. 16(l) |
| 9 | Order button wording | "Order with obligation to pay" / "Comandă cu obligație de plată" | Pay step | CRD Art. 8(2) |
| 10 | Contract confirmation | Email with order summary + PDF of the exact accepted terms version, right after payment | Outbox, confirmation screen | Durable medium, OUG 34/2014 |
| 11 | Try Before You Buy | Separate sale terms: purchase price, rental credited, decision window, 2-year legal guarantee of conformity, invoice | Options + TBYB terms | OUG 140/2021 |
| 12 | Billing & invoice | Individual or company data (CUI, trade register); check with an accountant how e-Factura reporting applies to B2C invoices | Contact & billing | Romanian fiscal rules |
| 13 | GDPR notice | Controller, purposes, legal bases (contract; legal obligation for invoices; legitimate interest for fraud prevention), recipients (easybox operator, payment provider), retention, rights, complaint to ANSPDCP; motion/gaze data used only for HYPE & Aftermovie | Link by checkboxes, Settings → Legal | GDPR Art. 13; Law 190/2018 |
| 14 | Separate consents | Terms + Rental Policy: one required checkbox. Privacy notice: acknowledgement (not consent). Marketing: optional, unticked, separate. Age 18+ confirmation. Each stored with doc version + timestamp | Review, `ConsentRecord` | GDPR Art. 7 |
| 15 | Data rights | Export data, delete account, withdraw marketing consent | Settings → Privacy | GDPR Art. 15–21 |
| 16 | Dispute resolution | ANPC **SAL** pictogram linking to ANPC ADR page. **No** EU ODR (SOL) link: platform closed 20 July 2025; ANPC Order 270/2026 amended Order 449/2022 accordingly | Burger footer, rental footer | ANPC Order 449/2022 as amended |
| 17 | Payment security | Card data only on provider page/SDK; SCA there; app never stores card numbers | Pay step | PSD2, PCI DSS |
| 18 | Accessibility | Readable contrast, labelled controls, screen-reader-friendly forms | Whole rental flow | European Accessibility Act (e-commerce services since 28 June 2025; micro-enterprises exempt) |

Phase 1 shows items 3, 4 (summary), 9 and 14 in simplified form; everything else lands in Phase 2 (Ana 8:30–11:00, Claudia 10:00–13:30).

Sources: [withdrawal button (Hogan Lovells)](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know) · [Romania VAT 21% (EY)](https://taxnews.ey.com/news/2025-1622) · [EU ODR closure (European Commission)](https://consumer-redress.ec.europa.eu/site-relocation_pl?code=EN) · [ANPC Order 270/2026 (informat.ro)](https://informat.ro/en/current-affairs/anpc-updates-the-rules-for-alternative-dispute-resolution-122026) · [Sameday locker plugin SDK](https://cdn.sameday.ro/locker-plugin/techdoc.html)

---

## 11. Settings specification

All values in `src/state/settings.ts`, broadcast as `sona:settings`; player and audio engine apply changes without restart.

| Group | Setting | Options | Default | Used by |
| --- | --- | --- | --- | --- |
| Viewing | Viewing mode | Auto / VR headset (WebXR) / Cardboard / Gyroscope / Laptop drag | Auto | Alex |
| Viewing | 360° stream quality | Auto / High (1920×960 per camera) / Lite (1280×640) / Data saver | Auto | Alex |
| Viewing | Default camera | On Stage / Golden Circle / Crane | Golden Circle | Alex |
| Viewing | Field of view | 60–90° | 75° | Alex |
| Viewing | Gyroscope calibration | Recenter now, sensitivity 0.5×–1.5×, invert drag | 1.0×, off | Alex |
| Viewing | Reduce motion | Simplified teleport, no particles, VR snap turn | Follows system | Alex, Ana |
| Audio | Default mix | Clean stage ↔ crowd | 30% crowd | Claudia |
| Audio | Spatial audio | On (headphones) / Off (speaker) | On | Claudia |
| Audio | Volume limiter | On / Off | On | Claudia |
| HYPE | Automatic HYPE Capture | On / Off | On | Alex |
| HYPE | Sensitivity | Low / Medium / High (0.85 / 0.75 / 0.65) | Medium | Alex |
| HYPE | Haptic feedback | On / Off | On | Ana (bridge) |
| Aftermovie | Clip length per moment | 6 / 8 / 10 s | 8 s | Claudia |
| Aftermovie | Audio in clip | My mix / Clean stage feed | My mix | Claudia |
| Aftermovie | Watermark | Always on (shown, locked) | On | Claudia |
| Notifications | Concert starting | Off / 5 min / 30 min before | 30 min | Ana |
| Notifications | Aftermovie ready; rental pickup & return reminders | On / Off each | On | Ana, Claudia |
| General | Language | Română / English | System | Ana |
| General | Clear cache | WebView cache + downloaded clips, shows freed MB | — | Ana |
| Privacy | Marketing consent; Download my data; Delete account | Toggle / button / button + confirm | Off | Ana, Claudia |
| Legal & support | Terms, Rental Policy, Privacy Notice, withdrawal form, ANPC SAL, support contact, open-source licences (three.js MIT, Demucs MIT, fonts OFL), app version | Links | — | Ana |

---

## 12. Risks and fallbacks for the Hour 6 demo

| Risk | Early warning | Prevention | Fallback on stage |
| --- | --- | --- | --- |
| Audio doesn't start (gesture policy) | Silent Live page | "Tap to enter" → `ctx.resume()`; `mediaPlaybackRequiresUserGesture = false` | Tap overlay again (re-runs `audio.start()`) |
| Gyro doesn't move view | Mode stays Drag | Same-origin `localhost` (secure context); iOS permission on tap; tested at 2:00 | Mode → Drag; keep talking while swiping |
| No WebXR (WebView has none; no headset) | No `xr-available` | Quest Browser via `adb reverse`/tunnel | Cardboard on phone; or 20 s recorded Quest clip |
| Camera drift/stutter | Drift overlay > 40 ms | Stacked single file; audio master clock | Hard-seek-only sync; lite variant |
| Phone can't decode video | Black sphere, `error` event | Lite 1280×1920 tested at 2:00 | Demo panel → lite; spare phone |
| FFmpeg too slow | Still rendering at 15 s | Render on HYPE arrival; 8 s clips; `veryfast` | Auto fallback clip after 20 s; or force fallback |
| Venue Wi-Fi down | — | `adb reverse` over USB; fonts & splash bundled | Second laptop; re-run `adb reverse` |
| Backend crash | `/health` fails | `demo-reset` before stage; `--reload` off during demo | Demo panel → mock API (Aftermovie uses fallback clip) |
| Bad Demucs separation | Crowd stem full of music | Run Demucs first (0:20) in background | Raw soundboard/ambient tracks or CC0 crowd bed |
| Auto-HYPE doesn't fire | No pink burst | P1 uses pre-analysed peaks | Press HYPE manually |
| Swipe-up not recognised | Splash stays | Tap/ArrowUp/Enter fallbacks; Kotlin fallback if page never loads | Tap the chevron |
| WebView render crash | Blank screen | `onRenderProcessGone` reloads | Laptop browser open at Live |
| Phone overheats/dies | FPS drops | Charge during rehearsal; lite; loop paused when hidden | Spare phone |
| Footage rights questioned | — | Own or clearly credited licensed clips | Credit slide; say "demo footage" |

Line for anything that breaks: *"That's the demo fallback we built in. In production this comes from the live pipeline."* — then continue the script.

---

## 13. Open questions

1. **Footage:** do you have three synchronised 360° angles of the same concert, or three separate clips to put over one master audio? (Affects Claudia 0:20–1:15.)
2. **Crowd audio source:** is there an ambient/crowd mic, or only a soundboard mix (then the crowd stem needs a CC0 bed)?
3. **VR headset:** is a Meta Quest available for the demo?
4. **Withdrawal exception:** does the leisure-activity exception (CRD Art. 16(l)) apply to date-specific headset rentals? Lawyer to confirm; offer withdrawal until then.
5. **Real integrations:** any Sameday/easybox partner credentials or payment-provider test account available? (Otherwise these stay mocked behind adapters.)
6. **Phase 2 length:** 8 or 10 hours? (8 h → drop **(stretch)** items, freeze at 13:00.)
