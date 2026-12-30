# Windows 构建与排错

[使用说明](../README.zh.md) · [English](BUILD.md)

## 生成安装包

安装 [Rust](https://rustup.rs/) 稳定版 MSVC 工具链、Visual Studio 2022 Build Tools 和 WebView2 Runtime。安装 Build Tools 时勾选“使用 C++ 的桌面开发”。在仓库根目录打开 PowerShell，已安装 Tauri CLI 2.x 时可跳过第一行。

```powershell
cargo install tauri-cli --version "^2" --locked
.\scripts\build-release.ps1
```

发布脚本按 `Cargo.lock` 锁定依赖，替换 Rust 错误信息中的本机路径，结束后恢复编译参数。Tauri 直接嵌入 [dist](../dist/) 下的 HTML、CSS 和 JavaScript，无需安装 npm 依赖。

安装包默认输出到 `src-tauri/target/release/bundle/nsis/`，随包附带[项目许可证](../LICENSE)和 [Three.js 许可声明](../dist/vendor/THREE-LICENSE.txt)。

## 运行测试

使用 Node.js 24 和 Rust 的 rustfmt、Clippy 组件。

```powershell
cargo fmt --all --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml
node --test tests/animation.test.cjs tests/shift.test.mjs tests/collection.test.mjs
```

下面的可选命令依次生成可离线打开的 `src-tauri/target/release/Reminder4Health-Studio.html`，以及检查 11 个伙伴与所有桌椅、电脑组合在座和离座时的点击区域。试演页不读取或修改应用存档。

```powershell
node scripts/build-studio.mjs
$env:RUN_ALL_LOOKS='1'
try { node --test tests/collection.test.mjs } finally { Remove-Item Env:RUN_ALL_LOOKS }
```

Windows 界面测试需要可交互的桌面和 WebGL 2。测试使用临时存档和独立的 WebView2 目录，关闭通知和开机自启同步。

```powershell
cargo build --locked --manifest-path src-tauri/Cargo.toml
$env:RUN_WIDGET_UI = '1'
try { node --test tests/widget.test.cjs } finally { Remove-Item Env:RUN_WIDGET_UI }
```

对照[中英文截图](../tests/screenshots/)检查提醒按钮、三维工位和周报表格是否完整显示。截图采用示例数据，日期和数值会随使用情况变化。

## 常见问题

| 现象 | 检查方法 |
| --- | --- |
| 找不到 Bellora | 在托盘菜单中选“显示挂件”。如果用了多台显示器，检查其他屏幕，或重启应用让挂件回到工作区。 |
| 没有起身提醒 | 确认已上班，点“+”展开迷你杯排，再检查是否暂停了提醒。全屏勿扰也会推迟提醒。 |
| 没有声音或通知 | 先点一下挂件，再检查应用提示音、系统音量和 Windows 勿扰设置。 |
| 进度丢失 | 保存前会先刷盘并同步更新同目录 `state.json.bak`；主存档损坏时会先备份为 `state.json.corrupt-*` 并自动从 `state.json.bak` 恢复设置与历史。手动恢复前请先退出应用并备份整个目录。 |
