# AMG65 Studio

面向 LEOBOG AMG65 的非官方 Windows 键盘配置工具。基于 [Halcyon 1.0.1](https://github.com/EshamAaqib/Halcyon)，用 Rust 和 WebView2 构建。它在用户态工作，不刷固件，不安装内核驱动。

## 能做什么

- 配置背光、逐键颜色、键位和宏；灯光方案可保存在本机。
- 为 63 × 5 点阵和 240 × 135 LCD 导入图片或 GIF，预览并管理导入记录。向屏幕写入请用 **USB 数据线**；本地预览不等于设备画面实时回读。
- 2.4 GHz 接收器上报有效电量时，Windows 托盘图标显示进度，悬停或右键可查看百分比。有线或未上报时仅显示图标。
- 关闭窗口可以留在托盘；从托盘右键菜单中选择「退出」才会结束程序。不会自动添加开机启动。

## 开始使用

需要 Windows x64、MSVC Rust 工具链和 Windows SDK；运行 GUI 还需 Edge WebView2 Runtime。完整说明见 [构建与验证](BUILD.md)。

```powershell
cargo build --release --locked
.\target\release\amg65-studio.exe --demo
```

建议先用演示模式。演示不访问真实键盘。实机写入前请关闭其他键盘配置软件，并确认目标设备和待写入内容；退出应用不会撤销已写入的设置。

## 宣传片与公开源码的区别

宣传片展示的是作者自己使用的爱弥斯定制版本。这个仓库公开的是配置工具、主题机制和中性演示素材。**不含**角色原图、私人键帽照片和 GIF、宣传片及 BGM、原厂固件或预设素材。在屏幕编辑器里仍可使用你自己拥有使用权的图片或 GIF。

## 授权与声明

项目代码采用 [MIT](LICENSE)，保留上游 Halcyon 的版权与许可。第三方字体及其他说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。MIT 不涵盖未随仓库发布的品牌、角色、美术或音频。

AMG65 Studio 是独立项目，与 LEOBOG、库洛游戏、Apple 无隶属、授权或背书关系。产品及角色名称仅用于识别兼容设备或说明设计背景。

遇到问题请提供系统版本、键盘型号、连接方式和复现步骤。不要在公开 Issue 中贴账号信息、宏内容或私人媒体。

