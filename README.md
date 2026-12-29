# MiHomeHub Mobile

**开源米家手机端控制中心** —— 让手机浏览器变成米家智能家居中控台，支持扫码登录、设备控制、场景执行，可「添加到主屏幕」当 App 用。

> 这是一个**独立实现**的社区项目，不是 `Feiyudevs/MiHomeHub` 官方手机端。MiHomeHub 原项目以 GPL-3.0 发布，本项目同样以 **GPL-3.0** 开源，并注明参考来源。

## 特性

- **手机端 PWA**：玻璃拟态深色界面，响应式适配，添加到主屏幕后全屏运行
- **米家扫码登录**：用米家 App 扫一扫即可，凭证加密保存在本机 `data/auth.json`
- **快捷控制**：首页常用设备一键开关
- **全设备控制**：按房间分组，根据 MIoT 规格自动生成开关 / 滑杆 / 枚举 / 动作控制面板
- **场景执行**：一键运行米家场景与自动化
- **多家庭切换**、本地规格缓存

## 快速启动

```bash
# 安装依赖
pip install -r requirements.txt

# 启动服务（默认 18910 端口）
bash start.sh
```

然后：
- 电脑打开 `http://127.0.0.1:18910`
- **手机与电脑在同一 Wi-Fi 下**，手机浏览器打开 `http://<电脑局域网IP>:18910`
- 用米家 App 扫码登录即可

手机 Chrome / Safari 点「添加到主屏幕」，就能像 App 一样全屏使用。

## 技术栈

| 层 | 技术 |
|----|------|
| 后端 | Python FastAPI + [Do1e/mijia-api](https://github.com/Do1e/mijia-api)（GPL-3.0） |
| 前端 | 原生 HTML/CSS/JS + PWA（无构建步骤） |
| 协议 | MIoT 规格动态解析，自动适配设备能力 |

## 目录结构

```
MiHomeHub-Mobile/
├── server.py        # FastAPI 后端 + 静态托管
├── web/             # 手机端 PWA（index.html / style.css / app.js）
├── data/            # 登录凭证与设备规格缓存（本机，勿提交）
├── requirements.txt
├── start.sh
├── LICENSE          # GPL-3.0
└── README.md
```

## 获取 Android APK（GitHub Actions 免费构建）

项目附带一个轻量 Android WebView 壳，可在 GitHub Actions 云端编译出可安装的 APK，无需本地安装 Android SDK：

1. 打开仓库 **Actions** → 左侧 **Build Android APK** → **Run workflow** → 点绿色 **Run workflow**
2. 等约 2–5 分钟，进入该次运行，在页面底部 **Artifacts** 下载 `MiHomeHub-Mobile-APK`
3. 解压得到 `app-debug.apk`，传到手机安装（首次安装需允许「未知来源应用」）
4. 首次打开 APK 会让你填写后端地址，例如 `http://192.168.1.2:18910`（电脑/NAS 上运行 `bash start.sh` 后的局域网地址，手机需与它在同一 Wi-Fi）

> APK 只是连接你本地服务的客户端壳，设备控制与登录凭证仍保存在运行后端的电脑/NAS 上。家庭 IP 变动时，在 Android 系统设置中清除该应用数据即可重新填写地址。

## 致谢与声明

- 米家云端 API 实现来自 [Do1e/mijia-api](https://github.com/Do1e/mijia-api)（GPL-3.0）
- 界面风格参考 [Feiyudevs/MiHomeHub](https://github.com/Feiyudevs/MiHomeHub)（GPL-3.0）
- 本项目与小米科技无隶属关系；「米家」「小米」为小米科技有限责任公司商标
- 仅供个人学习交流，请勿用于商业用途；使用本工具产生的后果自行承担
- 按 GPL-3.0 要求：分发本项目或其修改版时，须以相同协议开放源代码
