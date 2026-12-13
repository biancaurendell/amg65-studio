# AMG65 Studio · Windows x64 构建

这是独立的 Rust 项目。无需 Halcyon 目录、原厂软件、Node 运行时或 Python 即可编译主程序。源代码保留 Halcyon 1.0.1 的 MIT 授权后端、设备定义和 HFD 协议测试向量（版权见 LICENSE），界面、Studio 图标及本机写入确认逻辑属于此版本。分发二进制时请同时附上项目许可和完整第三方声明；下方的打包脚本会一并复制。未包含原厂动画、数据库或个人设置。

## 环境和复现

- Windows x64，Rust stable MSVC 工具链，Visual Studio 2022 C++ Build Tools 和 Windows SDK。此工作区使用 rustc / cargo 1.100.1、MSVC 14.44.35207、Windows SDK 10.0.26100.0。
- 运行桌面窗口还需 Microsoft Edge WebView2 Runtime。Rust 自行打包 ui/ 和 devices/，不要把临时文件放入这两处。build.rs 监听两个目录，修改后需重新编译。
- 在本文件所在目录打开 PowerShell，执行下列命令。若依赖尚未缓存，可先在有网络的构建机执行一次 `cargo fetch --locked --target x86_64-pc-windows-msvc`。不要删除或重新生成 Cargo.lock。

```powershell
$env:CARGO_TARGET_DIR = Join-Path $env:TEMP 'amg65-studio-target'
cargo build --release --locked --offline
if ($LASTEXITCODE) { throw 'build failed' }
cargo test --release --locked --offline
if ($LASTEXITCODE) { throw 'tests failed' }
$exe = Join-Path $env:CARGO_TARGET_DIR 'release\amg65-studio.exe'
Get-FileHash -Algorithm SHA256 $exe
& $exe --demo
```

以本机默认 x86_64-pc-windows-msvc 为目标。若显式传入 --target，产物位置相应增加目标三元组子目录。锁文件固定依赖版本，不保证不同工具链或构建时间的 PE 哈希完全相同。

## 验证与数据隔离

- `--demo` 优先模拟有线连接，不访问 HID，不持久写入设备设置。无界面自动化用 `--demo --headless --port 0`，仅监听 127.0.0.1。验证 API 使用本地请求头 `X-Halcyon: 1`。不要省略 --demo 来测试写入操作。
- 默认用户目录为 `%USERPROFILE%\.amg65-studio`，与旧项目分离。兼容 `HALCYON_HOME` 环境变量：若已指向其他软件的正式配置目录，请先在当前终端清除此覆盖或改为独立测试目录。WebView2 缓存也在这一目录。
- 实机写入需要确认当前版本的提示。宏上传确认后才重写键位映射；两步不是原子事务。键位、宏、逐键颜色和设置会先保存本地意图，并不等于设备已接受。失败时应检查设备，不能将软件退出、删除目录或切回原版当作设备回滚。关闭其他键盘控制软件后再进行实机测试。
- 这是用户态控制软件，不安装内核驱动、不刷固件。主程序与另行提供的 AI 助手分别构建。

## Windows 通知区

桌面版在 Windows 托盘显示应用图标；正常关闭窗口或按 Alt+F4 只收起窗口，左键点击图标恢复，右键可选「打开 AMG65 Studio」或「退出」。如果 Windows 把图标折叠，请查看任务栏右下角的隐藏图标区。托盘注册失败时，关闭窗口仍可退出。不会添加开机自启。

2.4 GHz 接收器成功上报时，粉蓝爱心下方显示电量条，悬停或右键可查看准确百分比。没有有效读数、USB 有线或演示模式下只显示应用图标。界面停止轮询时，后台约每 15 秒复用原有只读状态查询；不会额外写入硬件。浏览器和无界面模式不启动托盘。

在 Windows 交互式桌面验证：`& .\tests\windows\tray-smoke.ps1 -Exe $exe`。脚本仅针对独立临时目录中的演示进程测试任务栏注册、隐藏、同一窗口恢复和退出，不操作其他程序。

## 打包 Windows 安装版和便携版

安装 NSIS 3.x 后，在仓库根目录运行：

```powershell
.\packaging\build-windows.ps1 -OutputDir .\dist
```

已有刚从这个提交编出的 Windows x64 程序时，可以另外传 `-Executable`；NSIS 不在默认目录可传 `-MakeNsis`。脚本输出安装版、便携版及 SHA-256 校验文件，不安装或启动正式程序。

如要验证安装包，在 Windows 本机运行 `packaging/test-windows.ps1 -Setup <安装包> -PortableZip <便携包>`。它只在临时目录提取、启动隔离的演示模式、测试卸载，不注册正式安装、不连接真实键盘。


Windows 桌面版在同一会话、配置目录和模式下只运行一个实例。重复启动会唤回原窗口，包括收进托盘的窗口。浏览器、无界面模式和命令行工具不受影响。

使用 & .\tests\ui\single-instance.ps1 -Exe $exe 验证并发启动和恢复窗口；使用 node tests/ui/command-matrix.cjs <exe> 验证有线和 2.4G 的模拟命令。两项测试均不写入真实键盘。设备限制见 [命令验证](docs/command-verification.md)。
