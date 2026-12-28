# Bellora

[English](README.md) · 简体中文

**让每个工作日更健康的温柔提醒**

**Bellora** 是坐在 Windows 桌面上的一只三维小浣熊。它会提醒你起身活动、记录喝水杯数，还能汇总本周在座时长。

[**下载 Windows 64 位安装包 v2.4.0**](https://github.com/zjhWater/Bellora/releases/download/v2.4.0/Reminder4Health_2.4.0_x64-setup.exe) · [版本说明](https://github.com/zjhWater/Bellora/releases/latest)

适用于 Windows 10/11，需要 WebView2 Runtime。安装包未签名，Windows 可能提示“未知发布者”。

<p align="center">
  <img src="tests/screenshots/break-zh.png" width="44%" alt="Bellora 的三维工位和起身提醒卡片">
  <img src="tests/screenshots/week-zh.png" width="48%" alt="本周小结，展示示例饮水记录和在座时长">
</p>

## 演示

<p align="center">
  <a href="https://github.com/zjhWater/Bellora/raw/refs/heads/master/tests/screenshots/Bellora-demo.mp4">
    <img src="tests/screenshots/Bellora-demo-poster.png" width="960" alt="Bellora 工位演示视频封面">
  </a>
</p>

[▶ 播放约 40 秒 Bellora 演示视频](tests/screenshots/Bellora-demo.mp4)

这是原来的 2.3.0 工位工作室演示。

## 主要功能

- 默认每 30 分钟提醒起身，可稍后提醒或暂停到当天结束。
- 记录饮水并设置每日目标，周报显示每天杯数、连续达标天数和在座时长。
- 支持上下班、离座状态、在座记录和托盘菜单。
- 透明三维工位支持缩放、旋转、收起到小杯排和设置。
- 可选跨应用键鼠跟随、减少动画和开机启动。
- Bellora 是一只三维小浣熊，支持起身、离座、喝水和工作状态动画。

## 怎么用

1. 点显示器或鼠标旁的电源键上下班。
2. 点 Bellora 临时离座，点空椅子回来。
3. 喝水后点桌上的水杯，默认目标是每天 8 杯。
4. 右键工位查看本周小结、设置和小杯排。
5. 按住左键移动，滚轮缩放，按住右键左右拖动旋转。

使用记录保存在本机。跨应用键鼠跟随默认关闭。

[构建与排错](scripts/BUILD.zh.md) · 源码可用协议 [MIT + NO CLAUDE（MITNC-1.0）](LICENSE) · [v2.1.0 及此前版本的 MIT 许可证](https://github.com/zjhWater/Bellora/blob/v2.1.0/LICENSE) · [Three.js 许可证](dist/vendor/THREE-LICENSE.txt)
