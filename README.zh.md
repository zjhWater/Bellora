# Reminder4Health

[English](README.md) · 简体中文

**小满**是坐在 Windows 桌面上的一只三维小浣熊。它会提醒你起身活动、帮你记录喝水杯数，还能让你看看这周坐了多久。

[**下载 Windows 64 位安装包**](https://github.com/zjhWater/Reminder4Health/releases/download/v2.1.0/Reminder4Health_2.1.0_x64-setup.exe) · [版本说明](https://github.com/zjhWater/Reminder4Health/releases/latest)

适用于 Windows 10/11，需要 WebView2 Runtime。安装包未签名，Windows 可能提示“未知发布者”。

<p align="center">
  <img src="tests/screenshots/break-zh.png" width="44%" alt="小满的三维工位和起身提醒卡片">
  <img src="tests/screenshots/week-zh.png" width="48%" alt="本周小结，展示示例饮水记录和在座时长">
</p>

## 怎么用

- **上下班**　点显示器或鼠标旁的电源键。临时离开时点小满，回来时点空椅子。
- **起身活动**　默认每 30 分钟提醒一次。起身后点“我起来啦”，也可以选“再过 5 分钟”或“今天不再提醒”。
- **记录喝水**　在座满一小时，桌上的水杯就会蓄满。喝完一杯点一下水杯，默认目标是每天 8 杯。
- **查看记录**　右键工位，选“本周小结”，查看每天的喝水杯数、连续达标天数和本周总在座时长。
- **调整工位**　按住左键移动工位，滚轮缩放，按住右键左右拖动旋转。右键菜单里还可以打开“设置”或选“收起到小杯排”。

使用记录保存在本机。跨应用键鼠跟随默认关闭。

[构建与排错](scripts/BUILD.zh.md) · 源码可用协议 [MIT + NO CLAUDE（MITNC-1.0）](LICENSE) · [v2.1.0 及此前版本的 MIT 许可证](https://github.com/zjhWater/Reminder4Health/blob/v2.1.0/LICENSE) · [Three.js 许可证](dist/vendor/THREE-LICENSE.txt)
