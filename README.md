# AMG65 Studio

**液态玻璃公开预览**：本分支基于 v1.0.2 的玻璃界面与设备修复，调整了边缘折射、浅深色面板和按压反馈。见 [效果、验证和素材说明](docs/LIQUID-GLASS.md)。

买 AMG65，是为了看小爱定制的，但是官方驱动实在是不合心意，于是乎定制了这么一版驱动。

**[下载 Windows 版（64 位）](https://github.com/biancaurendell/amg65-studio/releases/latest)**

## 先下哪个？

在下载页的 **Assets** 里二选一：

- **想装到电脑上**：下 `AMG65-Studio-Windows-x64-Setup.exe`，双击安装。无需管理员权限，会在开始菜单留入口。
- **只想试一下**：下 `AMG65-Studio-Windows-x64-Portable.zip`，完整解压，再打开 `amg65-studio.exe`。

`Source code` 是源码，不是安装包。程序需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。这次的安装包未做代码签名，下载后可和同页的 `SHA256SUMS.txt` 核对。

## 给键盘换张动图

1. 插 **USB 数据线**，把 AMG65 切到有线模式。
2. 打开「屏幕与点阵」，选长条点阵（63×5）或 LCD 小屏（240×135）。
3. 导入图片或 GIF，预览合适就点「写入键盘」。导过的图以后可以直接从记录里选。

**2.4G 已连接也得插线才能传图。** 预览显示的是本机选中的素材，不是从键盘实时回读的画面。

灯光、逐键上色、改键和宏也能在这里配。关窗口不会退出；托盘左键打开、右键退出。2.4G 有有效电量上报时，悬停就能看百分比。

## 视频里那套爱弥斯素材呢？

下面是我自己用的爱弥斯定制版实机截图。公开下载用星轨示例，不附带角色原图、私人 GIF、键帽图或音乐；屏幕素材可以自己导入。截图只用于展示，不随软件许可分发。

**深色模式**

![爱弥斯定制版：深色模式](docs/aemeath-dark.png)

**浅色模式**

![爱弥斯定制版：浅色模式](docs/aemeath-light.png)

## 想自己编译？

见 [BUILD.md](BUILD.md)。只想看界面、不想碰键盘，可以用 `amg65-studio.exe --demo`。真机写入前先关掉其他键盘配置软件，并确认目标设备；退出软件不会撤销写入。

项目以 [Halcyon 1.0.1](https://github.com/EshamAaqib/Halcyon/tree/v1.0.1) 为底子，保留了它的设备定义和协议后端。这不是 LEOBOG 官方驱动，不刷固件。项目代码按 [MIT](LICENSE) 开源，字体及依赖见 [第三方声明](THIRD_PARTY_NOTICES.md)。

