# Tauri application core

This folder contains the Rust backend, Tauri configuration and Windows integration for Bellora.

- `src/` contains timers, local storage, history, window placement, tray controls, notifications and input handling.
- `Cargo.toml` and `Cargo.lock` define the locked Rust package and dependencies.
- `tauri.conf.json` defines the desktop windows, permissions and release bundle.
- `icons/` contains the application and installer icons.

Package metadata (version, `reminder4health` crate name, Bellora repository URL) is defined in `Cargo.toml` and mirrored in `tauri.conf.json`. Local saves are flushed before atomic rename and mirrored to `state.json.bak` for corruption recovery.
