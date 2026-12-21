# MoeGuard 喵图混淆 · Revenge 实验版

适用于提供 Vendetta 兼容插件加载器的 Revenge。基于 [ztztfdsf/dis-Plus-max](https://github.com/ztztfdsf/dis-Plus-max/tree/e3914e307d04e10497c84668c832aa9f897498ec) 4.0.0。
保留 MOE v3 像素变换、PNG 标记和盐值功能。原版许可见 LICENSE。混淆不提供保密保护。

## 安装

在 Discord 设置 → Revenge → Plugins → ＋ 中粘贴以下目录网址。

```text
https://bloodyi.github.io/revenge-moeguard/dist/MoeGuard/
```

如果 GitHub Pages 无法连接，可改用 `https://raw.githubusercontent.com/BloodYi/revenge-moeguard/main/dist/MoeGuard/`。只选一个地址安装，避免重复加载。

### 自行托管

Revenge 的插件添加框需要能直接读取 manifest.json 和 index.js 的目录网址，保留末尾斜杠。

- 静态托管时，将 MoeGuard 文件夹上传到 HTTPS 网站根目录。在 Discord 设置 → Revenge → Plugins → ＋ 中添加该网站的 /MoeGuard/ 网址。源码包里的插件位于 dist/MoeGuard/。
- 本机临时安装时，在运行 Revenge 的同一台设备上解压插件包，进入含 serve.py 的目录，用 Python 3 运行 `python serve.py`。保持运行，在插件添加框输入 `http://127.0.0.1:8765/MoeGuard/`。安装后可停止脚本，更新时需重启脚本。若客户端限制明文 HTTP，请使用 HTTPS 静态托管。
- 如果 Android 已安装 Termux 和 Python，也可在 Termux 授予下载目录访问权限后运行 `cd ~/storage/downloads && python serve.py`。脚本和 MoeGuard-Revenge.zip 需同在下载目录，无需解压。
- 只安装可信来源的插件。修改 Discord 客户端存在账号风险。

## 使用

1. 在插件齿轮页设置盐值，默认留空。双方需使用相同盐值。
2. 手动处理支持可读本地文件路径、file://、可访问的 content:// 或 Discord 附件原始链接。点混淆或还原查看结果。仅提供原生保存接口的客户端显示保存按钮。结果写在应用缓存，清理缓存可移除。
3. 聊天还原默认开启。支持 DCDChatManager 等 updateRows 接口时，会从 Discord CDN 下载尺寸匹配的 PNG 原图，本机进行还原。下次聊天行刷新或重进频道才显示。最多缓存 24 个候选。原生大图查看器及下载功能可能仍显示花纹图。
4. 自动发送默认关闭。开启后尝试处理 uploadLocalFiles 中的所有 PNG 和 JPEG，识别到处理错误会取消本次调用。不同版本、文件选择器、粘贴及分享入口可能绕过该接口而直接发送原图。请先用无敏感内容的图片在测试频道检查实际附件。Discord 重压缩可能破坏还原，请保留原始 PNG。
5. 每张输入及输出限 12 MiB，单边不超过 8192 像素，含补边最多 420 万像素。支持非交错 8 位静态 PNG、JPEG 输入。未移植敏感度评分、浏览器预览和元数据保留。大图在 JS 线程处理可能短暂卡顿。手机系统的图片方向元数据可能丢失。

## 开发

使用 Node.js 22+ 执行 `npm ci` 和 `npm test`，输出 dist/MoeGuard。测试覆盖像素互通、盐值、错误处理、清单校验和模拟的插件收发与卸载。尚未在真实 Discord 客户端验证。core.js 仅移除了浏览器全局注册并导出两个 PNG 辅助函数。
