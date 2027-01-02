# ✦ 小唯 3D 像素电子闹钟 (Xiaowei 3D Pixel Alarm Clock)

[**预览与下载 · Preview & download**](https://yui-1337.github.io/Useless-Lab/xiaowei-3d-pixel-clock/) · [**Windows 便携版 ZIP**](https://yui-1337.github.io/Useless-Lab/xiaowei-3d-pixel-clock/Xiaowei-Pixel-Clock-Windows.zip) · [返回无用实验室](https://yui-1337.github.io/Useless-Lab/)

在 Windows 10 / 11 上解压，双击 `小唯像素闹钟.exe` 即可使用。提醒需要电脑保持唤醒、程序保持运行，可以最小化到托盘。

<p align="center">
  <img src="assets/demo_3d_sway.gif" alt="Xiaowei 3D Pixel Clock Live Sway Demo" width="540" />
</p>

<p align="center">
  <b>零外部依赖 · 纯手写 3D 像素软光栅渲染 · 呼吸式左右立体微晃 · 到点三重桌面通知</b><br/>
  <sub>Single-file ~68 KB native Windows desktop widget written in pure C# with zero third-party dependencies.</sub>
</p>

---

## ✨ 项目简介 (Overview)

**小唯 3D 像素电子闹钟** 是一款具有 **PicoCAD / 体素建模质感** 的轻量级 Windows 桌面电子时钟、番茄倒计时器与每日定点闹钟挂件。

无需安装任何庞大的游戏引擎或第三方库——程序内置一套从零编写的 **实时 3D 像素软光栅渲染引擎**（含 Z-Buffer 深度缓冲、透视校正 UV 贴图、Bayer 2×2 像素有序抖动光照、1px 动态外轮廓描边与 3D 拾取缓冲），编译后仅为一个 **不到 70 KB** 的原生单文件 `.exe`，双击即开，安静常驻桌面一角。

<p align="center">
  <img src="assets/preview_3d.png" alt="Clock, timer, alarm and ringing previews" width="760" />
</p>

---

## 🎮 核心特性 (Features)

- **🧊 真·3D 像素建模与立体微晃**
  - **厚实立体机身**：前后分色壳体、撞色腰线中框、侧面立体音箱格栅、厚实的 3D 三角棱柱猫耳、头顶机械大拍键与底部四只像素脚垫 + 桌面像素网点投影。
  - **双层景深视差液晶屏**：内凹式 3D 斜面屏幕舱，发光 7 段像素数码管与粉金异瞳像素小猫悬浮于底层液晶面板之上，随晃动产生真实的双层玻璃视差。
  - **灵动 3D 交互**：自然呼吸式左右微晃 + 鼠标靠近立体视差注视；按住**鼠标右键**在机身上拖拽可自由旋转角度把玩立体厚度；右上角 `[3D]` 键可随时定格/恢复晃动。
- **⏱️ 三合一实用守时模式**
  - **时钟模式 (`时钟`)**：实时日期、星期与数码管走时，支持一键开启 **25 分钟番茄专注** 或 **5 分钟小憩**。
  - **倒计时模式 (`计时`)**：鼠标停在屏幕 `时 / 分 / 秒` 数字上**直接滚动滚轮**即可丝滑调时；提供 `+1分 / +5分 / +10分 / +25分` 立体机械键帽（右键点击对应减少时长），支持 `空格键` 快捷开始/暂停与自定义提醒备注。
  - **定点闹钟 (`闹钟`)**：支持滚轮或按键设定每日响铃时间，实时计算距离下次响铃剩余时长，支持自定义闹钟提醒事项。
- **🔔 到时间三重提醒**
  1. **Windows 原生系统通知横幅**（自动进入右下角系统通知中心）；
  2. **屏幕右下角专属像素风置顶提醒卡片**（无惧系统勿扰模式拦截，不抢打字焦点，支持一键「知道了」或「+5分钟贪睡」）；
  3. **纯代码内存合成 8-bit 方波电子闹钟铃声 & 按键音效**（右上角喇叭图标可一键静音，头顶大拍键可一键拍停响铃）。
- **🎨 4 款复古 3D 像素主题皮肤**
  - `小唯星夜`（蓝紫机身 + 粉金异瞳点缀） · `复古掌机`（经典米灰 + 橄榄绿 LCD） · `赛博琥珀`（暗夜黑金辉光） · `樱花奶糖`（甜美粉金）
- **📌 贴心桌面挂件体验**
  - 原生 Win32 `UpdateLayeredWindow` 每像素透明桌面图层，支持 **桌面置顶 (`📌`)**、**`2X / 3X` 整数倍无损像素缩放**、**隐藏到系统托盘 (`—`)** 后台静默守时，并自动记忆用户配置。

---

## 🚀 快速构建与运行 (Quick Start)

本项目**零第三方依赖**，直接利用 Windows 10 / Windows 11 系统自带的 `.NET Framework` 编译器即可 1 秒完成编译：

### 方式一：双击一键构建（无需安装任何 SDK）
1. 克隆或下载并解压本仓库，进入 `xiaowei-3d-pixel-clock/` 文件夹。
2. 双击运行这个文件夹里的 **`build.bat`**。
3. 编译生成的单文件程序位于 `dist\小唯像素闹钟.exe`，复制到桌面双击即可使用！

### 方式二：使用 .NET SDK / Visual Studio
```powershell
dotnet build -c Release
```

---

## 🖱️ 快捷操作一览 (Controls Cheat Sheet)

| 操作 | 功能说明 |
| :--- | :--- |
| **左键按住机身拖动** | 在桌面上自由移动闹钟位置 |
| **右键按住机身拖动** | 自由旋转 3D 视角，欣赏侧面与顶面立体建模厚度 |
| **屏幕数字上滚轮滚动** | 在「计时」或「闹钟」模式下快速加减时 / 分 / 秒 |
| **点击屏幕底部备注栏** | 自定义到点弹出的通知提醒文字 |
| **点击头顶中央大横键** | 平时点击切换 4 套配色皮肤；响铃时点击一键拍停闹钟 |
| **右键点击加时键帽** | 反向减少对应分钟 / 小时（如右键点 `+5分` 即 `-5分`） |
| **计时模式按 `Space` / `R`** | 键盘快捷开始/暂停倒计时、`R` 键清零 |
| **右键系统托盘小图标** | 唤出主界面、切换主题、立即测试到点通知效果或退出 |

---

## 📁 目录结构 (Project Structure)

```text
xiaowei-3d-pixel-clock/
├── assets/
│   ├── demo_3d_sway.gif       # 3D 左右微晃实时渲染动图演示
│   ├── preview_3d.png         # 4 套配色与响铃状态多角度渲染图
│   └── icon.ico               # 多分辨率像素猫耳闹钟图标
├── src/
│   ├── PixelAlarmClock.cs     # 3D 像素软光栅引擎、8-bit 音频合成与闹钟主程序
│   └── IconGen.cs             # 像素图标生成器源码
├── index.html                 # 中英文预览与下载页
├── Xiaowei-Pixel-Clock-Windows.zip  # Windows 便携版和许可证
├── build.bat                  # Windows 零依赖一键编译脚本
├── XiaoweiPixelClock.csproj   # .NET 项目文件
├── .gitignore
└── LICENSE                    # MIT 开源许可证
```

---

## 📄 开源协议 (License)

本项目基于 [MIT License](LICENSE) 开源，欢迎自由使用、修改与分享！
