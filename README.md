# Reminder4Health

English | [中文](README.zh.md)

**Xiaoman is a 3D raccoon companion for Windows.** The desk reminds you to stand every 30 minutes by default. Click the cup to log water.

> Repository: <https://github.com/zjhWater/Reminder4Health> · standalone desktop app (Tauri v2) · MIT

## Features

- **Follow across apps** is off by default. Enable following to mirror typing, mouse movement, scrolling and left-button drags while working. Reduced motion keeps the desk still. If WebGL 2 is unavailable, buttons provide the same controls.
- **Stand-up reminders**: every 30 minutes by default (5–180 adjustable); acknowledge, snooze 5 minutes, or pause for the day.
- **Water log**: 8 cups a day by default (1–20 adjustable); one cup per 60 minutes of desk time, independent of the stand-up timer.
- **Work log** adds up all shifts on the same calendar day. Clocking out pauses the timer.
- **Mini cup bar**: collapse the scene into a row of cups; the mini layout is persisted across restarts.
- **Transparent desk.** Right-click for the menu, drag with the right mouse button to rotate the view, drag with the left button to move the widget and scroll to zoom. Empty space around a stationary desk lets clicks through.
- **Settings** open in a separate window beside the widget. The widget previews size changes within its current bounds and resizes when you close settings.
- **Smart away**: enabled by default; 2 minutes of keyboard/mouse inactivity marks you away (1–10 minutes adjustable), and new input brings you back with a fresh stand-up interval. Work and water timers stop while the session is locked.
- **Tray controls.** The context menu hides the widget to the tray by default, keeping timers and reminders running. You can change this action to Quit in Settings. The tray menu lets you show the widget, pause or resume reminders, and quit.
- **Launch at login**: one switch in settings; the widget appears at the bottom-right after you sign in to Windows.
- **System notifications** are on by default. When the widget is hidden, a separate text prompt appears if you turn off notifications in the app, Windows reports that notifications are unavailable, or submission fails. Click the prompt to open the widget. The app cannot detect notifications silently filtered after acceptance.
- **Fullscreen do not disturb**: on by default. While a foreground app is fullscreen, cards, system notifications and chimes are suppressed; a tray balloon is used instead. After leaving fullscreen, stand-up and full-cup reminders are each released at most once, without a burst of repeats.
- **3D gestures.** Xiaoman sips water, leaves the desk and climbs back up, stretches at reminders and rubs tired eyes. The lighting warms up at night.
- **Idle gestures**: a pen twirl or a glance at the phone every 3–8 minutes while working, on by default and optional in settings. New motion respects reduced-motion preferences; the mini cup bar does not play scene gestures.
- **Log a full cup directly**: the full-cup card offers “I drank a cup” and “Got it”; the Windows notification also has an “I drank a cup” action.
- **Weekly summary** shows daily cups, goal streak and total desk time for this week. Open it from the tray or the widget's context menu.

## Install

For the packaged release, run `Reminder4Health_2.1.0_x64-setup.exe`. Source archives contain no installer.

- Installs per user; no administrator rights needed by default.
- Requires Windows 10/11 and the WebView2 Runtime.
- The installer is unsigned. Windows may display an unknown publisher warning. Check the file's source before running it.

**Build from source**:

1. Install [Rust](https://rustup.rs/) (stable, MSVC toolchain).
2. Install Visual Studio 2022 Build Tools with the “Desktop development with C++” workload.
3. Run the following in PowerShell from the repository root. Skip the first line if Tauri CLI 2.x is already installed.

```powershell
cargo install tauri-cli --version "^2" --locked
.\scripts\build-release.ps1
```

The installer defaults to `src-tauri/target/release/bundle/nsis/`. The release script uses the dependencies in `Cargo.lock`, remaps home and project paths in Rust source locations and restores the compiler flags on exit. Tauri embeds the local HTML, CSS and JavaScript directly. No npm install or frontend build is required.

## First run

1. Click the power key next to the mouse or the monitor to clock in. Xiaoman climbs onto the chair, turns on the screen and stretches.
2. **Activity.** On a break reminder, choose “I stood up!” to restart timing or “In 5 minutes” to snooze.
3. **Away**: click Xiaoman to leave; click the empty chair to come back. Desk time stops while away; water progress is kept.
4. **Water**: click the cup on the desk to log a glass and reset the fill. Logging early is fine; this is manual tracking, not a measurement.
5. Click the same control to clock out. Xiaoman turns off the screen, waves and jumps down. Timing changes immediately. Click the desk or press Esc to skip the animation. Clocking back in the same day preserves desk time, cups, fill progress and stand-up confirmations.

Every new calendar day clears the day progress and returns the full widget to the off state. There is no automatic work-schedule detection.

## Cheat sheet

| Action | Result |
| --- | --- |
| Click the monitor or power key | Clock in / out. Amber means off, green means working and pulsing green means away |
| Click Xiaoman / empty chair | Leave / come back |
| Click the cup on the desk | Drinks +1 and refill; the full widget can exceed the goal |
| Right-click the desk or mini bar | Clock in or out, take a break or return, view this week, open settings, reset the view, toggle the mini bar or close |
| Drag horizontally with the right button | Rotate the desk and save the view on release |
| Right-click → Reset view | Return to the original angle |
| Left-drag Xiaoman or the desk | Move the widget (needs >4px, so clicks still work); snaps to the nearest screen corner on release when close |
| Hover Xiaoman and scroll | Zoom 5% per step |
| Esc / click outside | Close the card or panel; closing the card does not acknowledge |
| Reminder card “Not today” | Pause stand-up reminders until midnight, even across shifts. Water reminders and desk time continue |
| Tray menu | Show widget / Pause·Resume / Weekly summary / Quit |
| Double-click the tray icon | Show and focus the widget |
| Full-cup card “I drank a cup” | Log a cup and refill |
| Full-cup card “Got it” | Dismiss this prompt; the 10-minute retry still reminds |

Open Settings to check whether reminders are paused and to resume them.

## Settings

| Setting | Default | Range / behavior |
| --- | --- | --- |
| Language | Follow system | `zh*` → Chinese, otherwise English; can be forced |
| Remind every | 30 min | 5–180 min; restart timing on power-on, return, or acknowledge |
| Sound / volume | On / 70% | 0–100%; interact with the window once so WebAudio is allowed to play |
| Water / goal | On / 8 cups | 1–20; the goal only affects display and cup count, not the 60-minute fill rate |
| Water color | Blue `#328cff` | Under Water & breaks, select a swatch or enter a six-digit hex color for automatic saving. This changes the desk cup and mini bar. Select blue to reset |
| System notifications | On | Turns off Windows notifications and tray balloons when disabled. Cards and the separate prompt for a hidden widget remain available. |
| Work log | Shown | Hiding only hides the stats; accumulation continues |
| Launch at login | Off | Registers the current exe under `HKCU` Run; toggle again after moving/renaming the exe |
| Follow across apps (`followInput`) | Off | Controls input mirroring independently of the 3D character |
| Smart away (`smartAway`) | On | Idle means away, new input returns; manual away still requires clicking the chair; locking still pauses timing when this switch is off |
| Idle threshold (`awayIdleMinutes`) | 2 min | 1–10 min; shown while smart away is enabled |
| Close action (`closeAction`) | Hide to tray | Hide to tray or quit; the daily state is saved before quitting |
| Do not disturb in fullscreen (`fullscreenDnd`) | On | No cards, notifications or chimes while a fullscreen app is in the foreground; each reminder is released at most once after leaving |
| Idle gestures (`idleActions`) | On | A pen twirl or phone glance every 3–8 minutes while working; suppressed while away, during cards, in mini mode, and with reduced motion |
| Size | 100% | 50%–300%; the scroll wheel works too; preview while settings are open, resize the window after closing settings |
| Name (`petName`) | Xiaoman | Under Companion, enter up to 12 characters. Press Enter or leave the field to save. Clear the field or select Reset to restore the default. |

## Timing rules

- The stand-up card stays for 60 seconds. If not acknowledged, one retry fires 10 minutes later, then normal intervals resume.
- “In 5 minutes” only reschedules the stand-up reminder; changing the water goal or language does not reset it.
- A full cup chimes once, with one retry after 10 minutes. It stays quiet while away and may chime on return.
- Every second, Windows `GetLastInputInfo` provides idle duration and a session query checks locking. No keystrokes or mouse paths are recorded. Automatic and manual absence use the same away state: water progress is kept, filling and reminders stop while away. Automatic-away provenance is saved so input can still restore the session after a restart.
- The background tick runs every second; the desktop app is not throttled like browser tabs.
- If a stand-up reminder is missed by more than 5 minutes it is quietly rescheduled. Gaps of 2 minutes or more between ticks (sleep/hibernate) do not count toward desk time or the cup.

## Mini mode

Select “Collapse to cups” from the context menu. Click “+” to expand. Use the same button to clock in or out, and Back to return from a manual break. The bar scales down to fit the available width without changing the full widget size. Mini mode **never shows the stand-up card** and uses the same smart-away detection: timers pause while away or locked and resume on input. The mini cup bar always stays transparent.

- Grey cups are upcoming. The current cup fills in your chosen color. Within 5 minutes of filling, the cup grows from 1× to 2×.
- Click the current cup to log; **clicking cup N logs all unlogged cups before it**. Logged cups cannot be undone.
- Once the goal is reached the cups dim and full-cup chimes stop in mini mode; the full widget can still log more.
- **Mini mode is persisted**: after a restart it is still the cup bar; expand to return to the full size.

## Data & privacy

Follow across apps and Smart away are independent. While following is enabled and the desk is active, the widget processes Windows Raw Input locally in roughly 32 ms batches. The animation receives only keyboard zones, special-key actions, mouse directions and left-button transitions. No keys, pointer paths or window titles are stored or uploaded. Following pauses while away, off work, locked, hidden, minimized to the cup bar, showing a reminder card or in fullscreen Do Not Disturb. Turning it off leaves the idle timer unchanged.

While Settings is open, a temporary mouse listener checks for clicks outside the panel. It stops when the panel closes. The application does not upload activity or send telemetry.

| Location | Contents |
| --- | --- |
| `%APPDATA%\Reminder4Health\state.json` | Settings, window position, daily progress, shift and mini state, and up to 90 daily records |
| WebView2 local storage key `xiaoman.angle` | Desk rotation angle |

- Only one instance can write to a given save file at a time. The adjacent `state.lock` file contains no activity data.
- If a save cannot be parsed, the app backs it up as `state.json.corrupt-<timestamp>` before starting with defaults. A read or backup failure stops startup and preserves the original file.
- Uninstalling does not delete the save; remove the file manually for a clean slate.
- Early development builds kept the save in `%APPDATA%\bigwater-desktop`; copy its `state.json` into `%APPDATA%\Reminder4Health` to keep the old progress.
- Windows notifications are handled locally; you can turn them off in Windows Settings → Notifications.
- Each archived day contains only a date, desk milliseconds, cups and stand-up confirmations. Days without a record do not count toward the 90-record limit.

## Troubleshooting

| Symptom | Check first |
| --- | --- |
| Widget not visible | Tray icon → Show widget; with multiple monitors it may sit on another screen's bottom-right |
| Another window covers the widget | Windows restores the topmost position within about a second without taking focus. Recovery pauses while locked, hidden, minimized or in fullscreen DND |
| Water works but no stand-up reminders | Probably mini mode; click “+” to expand |
| Window ends up off-screen | Restarting the app clamps it back into the current monitor's work area; otherwise remove `pos` from `state.json` |
| No chime | Click the window once (audio policy), check sound switch/volume/system mute; cards and notifications still work |
| No system notification | Check notification settings and Focus Assist. If Windows silently filters alerts, switch off system notifications in the app to use text prompts while hidden. |
| No reminders in fullscreen | That is fullscreen do-not-disturb: stand-up and full-cup reminders are each released once after leaving; the tray balloon can also be filtered by Focus Assist |
| No auto-start | Ensure the setting is on; toggle it again after moving the exe |
| Unknown publisher warning | Check the download source or follow the build instructions above |
| Save was reset | Look for a `state.json.corrupt-*` backup in the same folder |

## Project structure

| Directory | Responsibility |
| --- | --- |
| [dist](dist/) | Frontend source for the widget, settings, weekly summary and fallback prompt |
| [dist/xiaoman](dist/xiaoman/) | 3D scene and model, animation, picking and click-through regions |
| [dist/vendor](dist/vendor/) | Local Three.js modules and license |
| [src-tauri/src/engine](src-tauri/src/engine/) | Timing, settings, history, storage and layout calculations |
| [src-tauri/src](src-tauri/src/) | Tauri commands, window placement, tray, notifications and Windows input |
| [tests](tests/) | Animation rules, rig and contact checks, Windows UI tests |

## Regression tests

Run these checks from the repository root with Node.js 24 and Rust's rustfmt and Clippy components.

```powershell
cargo fmt --all --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
node --test tests/animation.test.cjs tests/shift.test.mjs
```

The Windows UI test needs an interactive desktop and WebGL 2. It starts a debug build with a temporary save and WebView2 profile. System notifications and login startup synchronization are disabled for this test.

```powershell
cargo build --locked --manifest-path src-tauri/Cargo.toml
$env:RUN_WIDGET_UI = '1'
try { node --test tests/widget.test.cjs } finally { Remove-Item Env:RUN_WIDGET_UI }
```

## License

[MIT](LICENSE) © 2026 zjhWater

Three.js r180 and its RoundedBoxGeometry component are distributed under the [Three.js MIT license](dist/vendor/THREE-LICENSE.txt).
