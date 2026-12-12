# SONA — Initial Project Plan (for Claude Code)

> Product reference for the SONA hackathon build: specs, design system, key algorithms, demo script, legal checklist, settings spec and demo fallbacks.
>
> **Updated 2026-12-12 with two team decisions:**
> 1. **Native Android app.** Every screen is native (Kotlin + Compose). Only the splash and the 360° player are WebViews. There is no React web app.
> 2. **No SQLite/Room.** Data lives in six `.json` files with a small Kotlin read/write helper.
>
> Architecture, file tree, JSON schemas, contracts and the Phase 1/2 tasks now live in **`HACKATHON_PLAN.md`**. The plan as it was before these decisions is in `reference/PLAN_INITIAL_original.md`.

---

## 0. How Claude Code should use this file

- `HACKATHON_PLAN.md` wins wherever the two files differ.
- The contracts (`HACKATHON_PLAN.md` sections 4 and 5) are frozen. Do not change schemas, ids, ports or yaw/pitch conventions without the user confirming that all three teammates agreed.
- When asked to work "as Alex / Claudia / Ana", stay inside that owner's files (`HACKATHON_PLAN.md` section 3).
- Phase 1 favours a stable, crash-free demo over completeness.
- A task is complete only when its Done criterion is demonstrably met.
- Never hard-code hex colours or font names in components: use the tokens in Section 3.
- Open questions are listed in Section 13. Ask the user rather than guess when a task depends on one.

---

## 1. Product summary

**SONA — Sound & Immersive Arena.** A native Android app that lets a ticket holder experience a concert in 360°/VR: switch between three camera positions, mix stage sound vs. crowd sound, save peak "HYPE" moments, and get an auto-generated vertical Aftermovie from exactly where they were looking. Users without a headset can rent one via eMAG/Sameday easybox lockers.

### 1.1 Team and roles

| Person | Role | Owns end to end |
| --- | --- | --- |
| **Alex** | XR & Live Experience Engineer | Live Concert Page: 360° player (three.js + WebXR), viewing modes, teleport, HYPE capture, player HUD, the WebView activity and its JS bridge |
| **Claudia** | Data, Backend & AI Media Engineer | JSON data layer (schemas, helper, repository), media prep (Demucs stems, stacked video), Web Audio engine + master clock, FFmpeg `v360` Aftermovie renderer and its screen |
| **Ana** | Product UI Lead & Android Integrator | Design system, splash swipe-up, navigation and burger menu, Home, Profile, VR Headset Rental, Settings, builds and APKs |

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
2. **360° VR player (WebXR)** — runs inside the app on the phone (gyroscope / Cardboard). The same page opens in a VR headset browser (immersive WebXR) or on a laptop. Android WebView itself has no immersive WebXR.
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

**Closed gap:** the original splash navigated by itself; it now waits for the swipe-up. The original files are in `reference/splash_original/`.

**Missing asset:** the design screenshot is not in the repository. The tokens in Section 3 come from this plan; `splash.html` confirms the five colours it uses.

---

## 3. Design system (tokens)

Five colours on a deep navy base; `splash.html` already defines four of them as CSS variables. All UI uses tokens only. They live in two mirrored files: `ui/theme/Color.kt` (Compose) and `assets/webxr/css/tokens.css` (player).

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

- All three fonts are bundled (SIL OFL): `.ttf` in `res/font/` for Compose, `.woff2` in `assets/fonts/` for the WebViews. Nothing loads from Google Fonts.
- **Orbitron has no `ă ș ț` glyphs.** Use it only for ASCII labels (SONA, LIVE, HYPE, digits). Romanian text goes in Bebas Neue or Montserrat.
- Orbitron labels: uppercase, `letter-spacing: 0.14em`. Bebas Neue 28–40 px. Montserrat body 15–16 px, never below 13 px.
- Primary button: cyan fill, navy text, pill radius, cyan glow on press. Secondary: transparent, mint border, white text. Danger (Sign out, Delete account): white text on surface with error outline.
- Motion: 320–450 ms with `--ease`; honour `prefers-reduced-motion` (no particles, no flashes).
- Contrast: white/cyan/mint/pink on navy pass WCAG AA; navy on cyan passes for button labels.

---

## 4. Architecture and stack

See `HACKATHON_PLAN.md` section 2.

---

## 5. Integration contracts

See `HACKATHON_PLAN.md` sections 4 (JSON schemas) and 5 (JS bridge, REST API, media files, conventions).

---

## 6. Key algorithms (reference)

- **Camera tiles:** `videoTexture.repeat.set(1, 1/3)`; `offset.set(0, (2 - tileIndex) / 3)`. Never touch the `<video>` element on switch.
- **Video slaved to audio clock** (every 250 ms): `drift = video.currentTime - audio.now()`. |drift| > 0.25 s → `video.currentTime = audio.now()`. 0.04–0.25 s → `video.playbackRate = 1 - clamp(drift * 0.5, -0.05, 0.05)`. Else rate = 1.
- **Equal-power mixer:** `stageGain = cos(x·π/2)`, `crowdGain = sin(x·π/2)`, applied with `setTargetAtTime(v, ctx.currentTime, 0.05)`.
- **Spatial graph:** stage → `stageGain` → HRTF `PannerNode` at camera's `stageYawDeg/stagePitchDeg`; crowd → `crowdGain` → 4 HRTF panners (FL, FR, RL, RR; rear ones delayed 12 ms / 19 ms) → `DynamicsCompressorNode` → `AnalyserNode` → destination. Listener forward vector follows yaw/pitch every frame (`setTargetAtTime(…, 0.02)`).
- **Yaw/pitch from camera:** `Euler` order `'YXZ'`, radians → degrees, signs per `HACKATHON_PLAN.md` section 5.
- **Teleport effect (450 ms):** FOV 75 → 105 → 75 ease-in-out + radial-blur/chromatic shader pass + cyan flash ring at 30%; swap tile at 225 ms. **In XR never change FOV**: 250 ms fade to cyan and back.
- **Auto-HYPE v1 (Phase 1):** fire when `audio.now()` crosses a `peaks.json` level > 0.9, not captured within 15 s.
- **Auto-HYPE v2 (Phase 2):** motion energy = |rotationRate| + |acceleration| (EMA, z-score over 10 s); audio = z-score of `audio.level()`. `score = 0.6·sigmoid(audioZ) + 0.4·sigmoid(motionZ)`. Fire if score > threshold for 300 ms; thresholds Low/Medium/High = 0.85/0.75/0.65; cooldown 15 s; max 12 auto per concert; skip if manual capture in last 10 s. Laptop: drag speed as motion; XR: head angular velocity.
- **Gaze path (Phase 2):** 15 s ring buffer at 10 Hz; attach t−4…t+4 as `path`; unwrap yaw before smoothing; 0.5 s moving average.
- **Aftermovie framing:** `v360=input=e:output=flat:h_fov=68:v_fov=100:w=1080:h=1920` (tan 34° / tan 50° ≈ 1080/1920 → no stretch).

---

## 7. PHASE 1 — 0:00 to 6:00 (elimination checkpoint)

Tasks, checkpoints and mocks: `HACKATHON_PLAN.md` section 6.

### 7.6 Demo script (target 3:30)

1. **Open (0:00–0:20).** Launch; splash morphs "Sound & Immersive Arena" → SONA; swipe up into Home. "Your concert ticket now includes the front row, the golden circle and the crane camera."
2. **Unlock (0:20–0:40).** "+", type `SONA-DEMO-2026`, card animates in with LIVE badge.
3. **Rent & Join (0:40–1:10).** Nearest easybox, hygiene kit, deposit as hold, pay; stopwatch stops ~17 s on "JOIN THE CONCERT NOW".
4. **Live (1:10–2:20).** Tap to enter; turn the phone; teleport On Stage → Golden Circle → Crane (music never skips); drag mixer stage → crowd; judge with headphones turns around and the band moves behind them.
5. **HYPE (2:20–2:50).** Press HYPE twice; the drop hits and auto-HYPE fires by itself.
6. **Aftermovie (2:50–3:20).** "CREATE AFTERMOVIE" → ~10 s later a vertical clip framed where you looked, SONA watermark, ready for TikTok/Reels.
7. **Close (3:20–3:30).** Quest with the same player page in VR if available, else 5 s of Cardboard mode; next-phase line: legal-ready rental, live auto-HYPE, sharing.

---

## 8. PHASE 2 — 6:00 to 16:00 (completion & polish)

Tasks and checkpoints: `HACKATHON_PLAN.md` section 7.

---

## 9. Demo fallbacks

The hidden demo panel is replaced by three built-in fallbacks: missing media → synthetic "DEMO SIGNAL" in the player; slow or failed render → pre-rendered demo clip; Settings → "Reset demo data".

---

## 10. Legal checklist — VR rental (Romania / EU)

> Build checklist for the hackathon, **not legal advice**. A Romanian consumer-law lawyer should review final texts before any real launch.

| # | Element | What the app shows / does | Screen | Basis |
| --- | --- | --- | --- | --- |
| 1 | Trader identity | Company name, CUI, trade-register no., registered address, email, phone | Rental footer, Review, confirmation email, Settings → Legal | Law 365/2002 (e-commerce), OUG 34/2014 |
| 2 | Pre-contract information | Headset model & accessories, rental period, locker, payment method, complaint channel, withdrawal info, legal guarantee for TBYB | Options + Review | OUG 34/2014 (Consumer Rights Directive transposition) |
| 3 | Transparent price | Each line net / VAT 21% / gross; total charged now; deposit separate as refundable hold, never in the price | Review, `RentalPricing.kt` | Price indication rules; RO standard VAT 21% since 1 Aug 2025 |
| 4 | Deposit terms | Amount, hold vs. charge, release deadline after inspection, exact withholding cases (damage, missing parts, late/no return) + damage price list, photo inspection, dispute route | Options (summary) + Rental Policy | Law 193/2000 (unfair terms) |
| 5 | Liability for damage/loss | User responsible pickup → return; normal wear excluded; cap = replacement value; theft needs police report | Rental Policy, summary on Review | Contract terms |
| 6 | Return & cancellation | Return to any easybox by deadline; late fee/day; locker-full procedure; free cancellation before pickup (product choice) | Rental Policy, order detail | Contract terms |
| 7 | Right of withdrawal | 14-day info + model form. Since 19 June 2026 an online **withdrawal button** is required where withdrawal applies → in "My rentals", with email confirmation | Order detail, rental status `withdrawn` | OUG 34/2014; Directive (EU) 2023/2673, Art. 11a CRD |
| 8 | Open question for lawyer | Date-specific concert rentals may fall under the leisure-activity exception; until confirmed, offer withdrawal anyway | — | CRD Art. 16(l) |
| 9 | Order button wording | "Order with obligation to pay" / "Comandă cu obligație de plată" | Pay step | CRD Art. 8(2) |
| 10 | Contract confirmation | Email with order summary + PDF of the exact accepted terms version, right after payment | Outbox, confirmation screen | Durable medium, OUG 34/2014 |
| 11 | Try Before You Buy | Separate sale terms: purchase price, rental credited, decision window, 2-year legal guarantee of conformity, invoice | Options + TBYB terms | OUG 140/2021 |
| 12 | Billing & invoice | Individual or company data (CUI, trade register); check with an accountant how e-Factura reporting applies to B2C invoices | Contact & billing | Romanian fiscal rules |
| 13 | GDPR notice | Controller, purposes, legal bases (contract; legal obligation for invoices; legitimate interest for fraud prevention), recipients (easybox operator, payment provider), retention, rights, complaint to ANSPDCP; motion/gaze data used only for HYPE & Aftermovie | Link by checkboxes, Settings → Legal | GDPR Art. 13; Law 190/2018 |
| 14 | Separate consents | Terms + Rental Policy: one required checkbox. Privacy notice: acknowledgement (not consent). Marketing: optional, unticked, separate. Age 18+ confirmation. Each stored with doc version + timestamp | Review, `rentals.json` → `consents` | GDPR Art. 7 |
| 15 | Data rights | Export data, delete account, withdraw marketing consent | Settings → Privacy | GDPR Art. 15–21 |
| 16 | Dispute resolution | ANPC **SAL** pictogram linking to ANPC ADR page. **No** EU ODR (SOL) link: platform closed 20 July 2025; ANPC Order 270/2026 amended Order 449/2022 accordingly | Burger footer, rental footer | ANPC Order 449/2022 as amended |
| 17 | Payment security | Card data only on provider page/SDK; SCA there; app never stores card numbers | Pay step | PSD2, PCI DSS |
| 18 | Accessibility | Readable contrast, labelled controls, screen-reader-friendly forms | Whole rental flow | European Accessibility Act (e-commerce services since 28 June 2025; micro-enterprises exempt) |

Phase 1 shows items 3, 4 (summary), 9 and 14 in simplified form; everything else lands in Phase 2.

Sources: [withdrawal button (Hogan Lovells)](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know) · [Romania VAT 21% (EY)](https://taxnews.ey.com/news/2025-1622) · [EU ODR closure (European Commission)](https://consumer-redress.ec.europa.eu/site-relocation_pl?code=EN) · [ANPC Order 270/2026 (informat.ro)](https://informat.ro/en/current-affairs/anpc-updates-the-rules-for-alternative-dispute-resolution-122026) · [Sameday locker plugin SDK](https://cdn.sameday.ro/locker-plugin/techdoc.html)

---

## 11. Settings specification

Values live in `users.json` → `settings`. The player reads them when the Live page opens. Rows that `HACKATHON_PLAN.md` section 4 does not list are Phase 2.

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
| Gyro doesn't move view | Mode stays Drag | `WebViewAssetLoader` serves the player over https (secure context); tested at 2:00 | Mode → Drag; keep talking while swiping |
| No WebXR (WebView has none; no headset) | No `xr-available` | Quest Browser opens the player page via `adb reverse` | Cardboard on phone; or 20 s recorded Quest clip |
| Camera drift/stutter | Drift overlay > 40 ms | Stacked single file; audio master clock | Hard-seek-only sync; lite variant |
| Phone can't decode video | Black sphere, `error` event | Lite 1280×1920 tested at 2:00 | Settings → Lite quality; spare phone |
| FFmpeg too slow | Still rendering at 15 s | Render on HYPE arrival; 8 s clips; `veryfast` | Automatic fallback clip after 20 s |
| Venue Wi-Fi down | — | The app works offline; only the Aftermovie needs the laptop, over USB `adb reverse` | Second laptop; re-run `adb reverse` |
| Backend crash | `/api/v1/health` fails | `--reload` off during the demo | Restart Uvicorn; play `aftermovie_demo.mp4` from the phone gallery |
| Bad Demucs separation | Crowd stem full of music | Run Demucs first (0:20) in background | Raw soundboard/ambient tracks or CC0 crowd bed |
| Auto-HYPE doesn't fire | No pink burst | P1 uses pre-analysed peaks | Press HYPE manually |
| Swipe-up not recognised | Splash stays | Tapping the chevron also works; Kotlin fallback if the page never loads | Tap the chevron |
| WebView render crash | Blank screen | `onRenderProcessGone` reopens the player | Laptop browser open at Live |
| Phone overheats/dies | FPS drops | Charge during rehearsal; lite; loop paused when hidden | Spare phone |
| Footage rights questioned | — | Own or clearly credited licensed clips | Credit slide; say "demo footage" |

Line for anything that breaks: *"That's the demo fallback we built in. In production this comes from the live pipeline."* — then continue the script.

---

## 13. Open questions

1. **Footage:** do you have three synchronised 360° angles of the same concert, or three separate clips to put over one master audio? (Affects Claudia's first task.)
2. **Crowd audio source:** is there an ambient/crowd mic, or only a soundboard mix (then the crowd stem needs a CC0 bed)?
3. **VR headset:** is a Meta Quest available for the demo?
4. **Withdrawal exception:** does the leisure-activity exception (CRD Art. 16(l)) apply to date-specific headset rentals? Lawyer to confirm; offer withdrawal until then.
5. **Real integrations:** any Sameday/easybox partner credentials or payment-provider test account available? (Otherwise these stay mocked behind adapters.)
6. **Phase 2 length:** 8 or 10 hours? (8 h → drop **(stretch)** items, freeze at 13:00.)
