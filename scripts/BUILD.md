# Windows build and troubleshooting

[User guide](../README.md) · [中文](BUILD.zh.md)

## Build the installer

Install [Rust](https://rustup.rs/) with the stable MSVC toolchain, Visual Studio 2022 Build Tools with **Desktop development with C++**, and WebView2 Runtime. Run the commands below in PowerShell from the repository root. Skip the first command if Tauri CLI 2.x is already installed.

```powershell
cargo install tauri-cli --version "^2" --locked
.\scripts\build-release.ps1
```

The script uses `Cargo.lock`, remaps local paths in Rust diagnostics and restores the compiler flags on exit. Tauri embeds the HTML, CSS and JavaScript in [dist](../dist/) directly. No npm install is required.

The default output directory is `src-tauri/target/release/bundle/nsis/`. The installer includes the [project license](../LICENSE) and [Three.js notice](../dist/vendor/THREE-LICENSE.txt).

## Run the tests

Use Node.js 24 and install the rustfmt and Clippy components for Rust.

```powershell
cargo fmt --all --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
node --test tests/animation.test.cjs tests/shift.test.mjs tests/collection.test.mjs
```

The following optional commands build the offline preview at `src-tauri/target/release/Reminder4Health-Studio.html` and test seated and away click targets across all 1,375 combinations. The preview never reads or changes your saved data.

```powershell
node scripts/build-studio.mjs
$env:RUN_ALL_LOOKS='1'
try { node --test tests/collection.test.mjs } finally { Remove-Item Env:RUN_ALL_LOOKS }
```

The Windows UI test requires an interactive desktop and WebGL 2. It uses a temporary save and WebView2 profile with notifications and login startup synchronization disabled.

```powershell
cargo build --locked --manifest-path src-tauri/Cargo.toml
$env:RUN_WIDGET_UI = '1'
try { node --test tests/widget.test.cjs } finally { Remove-Item Env:RUN_WIDGET_UI }
```

For a visual check, compare the reminder buttons, desk and weekly table with the [English and Chinese screenshots](../tests/screenshots/). They show sample data. Dates and totals will vary.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Missing widget | Choose **Show widget** from the tray menu. Check the other monitors, then restart the app to bring it back into the work area. |
| Missing break reminders | Clock in, expand the cup bar with **+** and check whether reminders are paused. Fullscreen mode can defer reminders. |
| No sound or notification | Click the widget once, then check its sound settings, Windows volume and Do Not Disturb. |
| Missing progress | Each save is flushed to disk and mirrored to `state.json.bak` beside `%APPDATA%\Reminder4Health\state.json`. If the main save is corrupt, it is moved to `state.json.corrupt-*` and settings/history are restored from `state.json.bak` automatically. Close the app and back up the folder before restoring a save manually. |
