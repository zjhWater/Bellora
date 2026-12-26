$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$original = $env:CARGO_ENCODED_RUSTFLAGS
Push-Location -LiteralPath (Join-Path $root 'src-tauri')
try {
    # Rust 会把出错位置编译进程序。公开构建只保留相对源码信息。
    $flags = @()
    if ($original) {
        $flags += $original
    } elseif ($env:RUSTFLAGS) {
        $flags += $env:RUSTFLAGS.Trim() -split ' +'
    }
    $flags += "--remap-path-prefix=$HOME=/home"
    if ($env:CARGO_HOME) {
        $flags += "--remap-path-prefix=$env:CARGO_HOME=/cargo"
    }
    $flags += "--remap-path-prefix=$root=/project"
    $env:CARGO_ENCODED_RUSTFLAGS = $flags -join [char]31
    cargo tauri build --ci --bundles nsis -- --locked
    if ($LASTEXITCODE -ne 0) { throw "Tauri build failed ($LASTEXITCODE)" }
} finally {
    $env:CARGO_ENCODED_RUSTFLAGS = $original
    Pop-Location
}
