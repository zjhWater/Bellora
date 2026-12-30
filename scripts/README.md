# Build scripts

This folder contains the Windows packaging script, the offline studio builder and their documentation.

- `build-release.ps1` builds the Windows installer with the locked Rust dependencies.
- `build-studio.mjs` creates the offline companion and workstation preview.
- `BUILD.md` and `BUILD.zh.md` describe build, test and troubleshooting commands.

Run `build-release.ps1` with OS-level output redirection (for example from bash or `cmd`). Avoid PowerShell pipeline `2>&1` merging: under Windows PowerShell 5.1, `cargo` progress on stderr is wrapped as `NativeCommandError` and stops the script with `$ErrorActionPreference = 'Stop'`.
