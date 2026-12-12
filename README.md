# AMG65 Studio

买 AMG65，是为了看小爱在那条只有五行像素的长屏上眨眼。结果想换回用过的 GIF，每次还得重新翻文件夹。于是有了这套 Windows 配置工具：导过的图留在记录里，下次点一下就能选回来。

**[下载 Windows 版（64 位）](https://github.com/biancaurendell/amg65-studio/releases/latest)**

![AMG65 Studio 公开版演示：星轨和双屏](docs/preview.png)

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

那是我自己桌上这把的定制版。公开版用星轨示例代替角色原图，不附带视频里的 GIF、私人键帽图或音乐，但屏幕素材可以自己导入。

## 想自己编译？

见 [BUILD.md](BUILD.md)。只想看界面、不想碰键盘，可以用 `amg65-studio.exe --demo`。真机写入前先关掉其他键盘配置软件，并确认目标设备；退出软件不会撤销写入。

项目以 [Halcyon 1.0.1](https://github.com/EshamAaqib/Halcyon/tree/v1.0.1) 为底子，保留了它的设备定义和协议后端。这不是 LEOBOG 官方驱动，不刷固件。项目代码按 [MIT](LICENSE) 开源，字体及依赖见 [第三方声明](THIRD_PARTY_NOTICES.md)。

