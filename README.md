# SONA: Sound & Immersive Arena

Team PrettyLittleCoders, Hackstage. A native Android app for watching a concert in 360°: three cameras, a stage/crowd mixer, HYPE moments and an automatic 9:16 Aftermovie.

- Plan, file owners and JSON schemas: [HACKATHON_PLAN.md](HACKATHON_PLAN.md)
- Product specs and legal checklist: [PLAN_INITIAL.md](PLAN_INITIAL.md)

On Windows, run the commands below in **Git Bash**, from the repository root.

## Android app

1. Install Android Studio and open the **`android/`** folder (not the repository root).
2. Let Gradle sync. Accept the SDK 35 download if it asks.
3. Connect a phone with USB debugging and press Run.

Demo account: `demo` / `SonaDemo2026` (already signed in). Access code for the live concert: `SONA-DEMO-2026`.

The app keeps its own copy of the JSON data. After you change a file in `assets/data/`, use **Settings → Reset demo data**.

## Player only (no APK needed)

```bash
npx http-server android/app/src/main/assets -p 4173 -c-1
```

- Laptop: open http://localhost:4173/webxr/index.html?debug. Drag to look around, keys 1/2/3 switch camera, H saves a HYPE moment.
- Phone or Meta Quest over USB: run `adb reverse tcp:4173 tcp:4173`, then open the same address in its browser. `localhost` counts as a secure page, which the gyroscope and WebXR need.
- Splash: http://localhost:4173/splash.html (R replays it).

Without media files the player shows a synthetic concert marked DEMO SIGNAL.

## Aftermovie backend

The app sends HYPE moments to this renderer on the laptop, so it must be running when you tap **Create Aftermovie**. Needs Python 3.10+; FFmpeg is installed with it.

On Windows, double-click **`Start Aftermovie.bat`**. Elsewhere, run `bash backend/scripts/start.sh`.

Keep that window open. It reconnects the phone or emulator by itself. It needs media in `backend/media/` (next section).

Check it: http://localhost:8000/api/v1/health

## Concert media

Media files are not in Git. Create them, or copy them from a teammate by USB, then rebuild the APK.

```bash
cd backend
# Computer-generated 360° concert, what the demo uses. Needs Chrome and a graphics card, about 12 minutes
.venv/Scripts/python scripts/make_demo_concert.py

bash scripts/make_test_media.sh                                         # plain test pattern, about a minute
pip install -r requirements-media.txt                                   # Demucs, large download
bash scripts/prepare_media.sh stage.mp4 golden.mp4 crane.mp4 master.wav # real 360° footage
```

The scripts write to `backend/media/` and to the app's `assets/media/`.

### A real performance in the 360° arena

Drag a video file onto **`Add Concert Clip.bat`** and type where it should start. It takes about 12 minutes, then press Run in Android Studio. Double-click the same file to bring the generated concert back.

A normal video has no 360° picture, so the clip plays on the LED screens of our 3D arena, seen correctly from all three cameras. Its sound becomes the stage track, and lights, crowd and automatic HYPE follow its beat. Use only footage you have written permission for, and credit it.
