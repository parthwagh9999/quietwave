# QuietWave — Offline Procedural Focus Soundscape Mixer

> Layer seamless Brown Noise, Pink Noise, Rain, Ocean Waves, and Warm Drone straight from your toolbar—100% offline, zero extra tabs.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![QuietWave Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. Offline Ambient Mixer | 2. Scene Presets Playing |
| :---: | :---: |
| ![1. Offline Ambient Mixer](docs/01-overview.png)<br>_Zero-download Web Audio API procedural soundscapes._ | ![2. Scene Presets Playing](docs/02-action.png)<br>_Active playback across Brown Noise, Rain, Ocean, and Drone sliders._ |

| 3. Custom Mix & Sleep Timer | 4. Clean Mute / Pause |
| :---: | :---: |
| ![3. Custom Mix & Sleep Timer](docs/03-controls.png)<br>_Auto-duck for active video/audio tabs and timed fade-out._ | ![4. Clean Mute / Pause](docs/04-result.png)<br>_Instant stop and timer clear without background residue._ |

## Overview
Mix procedural rain, brown noise, ocean, and ambient focus hum offline with auto-ducking. Built using `Toolbar Action Popup, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Pure procedural Web Audio synthesis in an MV3 Offscreen Document with crossfaded seamless loops (Brown Noise, Pink Noise, Rain, Ocean Surf, and Warm Harmonic Pad)
- Multi-channel live mixer with 1-click mood presets + Save Custom Mix ("My Mix")
- Smart Auto-Ducking when another Chrome tab plays unmuted audio (with live "Auto-ducked" pill and immediate restore on tab close/mute)
- Click-free smooth gain ramps, clean `ctx.suspend()` on pause, and live Auto-Sleep timer countdown with Cancel button
- Zero Mixer & Restore Default Mix controls · 100% offline & zero account

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Zero Mixer`
- `Restore Default`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `offscreen, storage, alarms, tabs`

- **`offscreen`**: Runs lightweight offscreen DOM/canvas helpers required by Chrome Manifest V3 background workers.
- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`alarms`**: Schedules periodic background timers and non-blocking reminders cleanly under Manifest V3.
- **`tabs`**: Reads/manages open browser tabs, URLs, or titles only when performing user-initiated tab actions.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/quietwave.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `quietwave` folder.

## Project Structure
```text
quietwave/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
offscreen/
  offscreen.html
  offscreen.js
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
