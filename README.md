# Xray Config Studio

**中文** | [English](#english)

全功能的 [Xray-core](https://github.com/XTLS/Xray-core) 配置生成器。在浏览器里填表单，右侧实时生成 `config.json`，同时给出分享链接、二维码和客户端配置。

纯静态页面，没有后端，也不需要构建：下载后双击 `index.html` 就能用，所有密钥都在本地生成。

**在线使用：<https://hassyliu.github.io/xray-config-studio/>**

![Xray Config Studio 中文界面](docs/screenshot-zh.png)

## 功能

**协议与传输**

| 类别 | 支持 |
| --- | --- |
| 入站 | VLESS、VMess、Trojan、Shadowsocks（含 2022）、Hysteria2、SOCKS、HTTP、Tunnel（dokodemo-door）、WireGuard、TUN、MASQUE |
| 出站 | 以上全部，外加 Freedom、Blackhole、DNS、Loopback；可快捷添加 WARP、仅 IPv4 直连等常用出站 |
| 传输 | RAW（TCP）、XHTTP（含 XMUX、downloadSettings）、mKCP、gRPC、WebSocket、HTTPUpgrade、Hysteria、XDrive、MASQUE |
| 安全层 | TLS（证书、ECH、pinnedPeerCertSha256、uTLS 指纹、曲线偏好）、REALITY（服务端 / 客户端，支持 ML-DSA-65） |
| 其他 | Sockopt、FinalMask、嗅探、Mux |

**配置的其余部分**

- **路由**：规则编辑器，带常用预设（私有地址、广告、国内直连、BT、QUIC 等）和 geosite / geoip 快捷插入；负载均衡支持 random、roundRobin、leastPing、leastLoad
- **DNS**、日志、策略、API、统计、指标、observatory / burstObservatory、FakeDNS、版本限制
- **高级**：直接编辑完整 JSON，表单里没有的字段（env、geodata、reverse 等）会原样保留

**好用的地方**

- **两种输出风格，随时切换**
  - 最新文档：`streamSettings.method`、入站 `users`、扁平化出站、`tunnel`、REALITY `password` / `target`，适用于最新版 Xray-core
  - 经典兼容：`network`、`clients`、`vnext` / `servers`、`dokodemo-door`、`publicKey` / `dest`，适用于 3x-ui 面板和较旧的 Xray / 客户端
- **导入**：完整配置（支持注释和尾随逗号）、单个入站 / 出站对象、3x-ui 导出的入站 JSON、分享链接，两种风格都能自动识别
- **分享**：为每个用户生成 `vless://`、`vmess://`、`trojan://`、`ss://`、`hysteria2://`、`socks://`、`http://` 链接和二维码，并能一键生成对应的客户端完整配置
- **模板**：8 个服务端模板（如 VLESS + REALITY + Vision、XHTTP + REALITY、Trojan + 回落、Hysteria2、多协议合集）和 3 个客户端模板（国内分流、TUN 全局、多节点负载均衡）
- **密钥工具**：UUID、REALITY X25519 密钥对、shortIds、VLESS Encryption（X25519 变体）、WireGuard 密钥、SS2022 密钥、ML-DSA-65 种子、由私钥推导公钥、分享链接解析
- **配置检查**：重复标签、端口冲突、REALITY 参数缺失、Vision 与传输方式不兼容、SS2022 密钥长度错误、路由引用了不存在的出站等，点击问题可直接跳到对应位置
- **实时预览**：带行号的 config.json，刚改动的行会高亮并自动滚动到视野内
- **中文 / English 界面**：右上角切换，首次打开按浏览器语言选择

## 使用

### 在线使用

打开 <https://hassyliu.github.io/xray-config-studio/> 即可，无需安装。页面由 GitHub Pages 托管，配置和密钥仍然只在你的浏览器里生成和保存。

### 本地使用

```bash
git clone https://github.com/hassyliu/xray-config-studio.git
```

然后用浏览器打开 `index.html`。也可以把整个目录放到任意静态托管（GitHub Pages、Nginx、Cloudflare Pages 等）。

### 典型流程

1. 在「开始 / 模板」选一个模板，或导入已有配置、分享链接
2. 在顶部填写「服务器地址」（域名或公网 IP），分享链接和客户端配置会用到它
3. 在「入站」「出站」「路由」等页面调整参数，右侧随时查看生成结果
4. 看一眼「检查」里有没有错误
5. 点「下载 config.json」，放到服务器上运行 `xray run -c config.json`
6. 在入站的「分享 / 客户端」页复制链接或扫码导入客户端

### 隐私

- 所有数据只保存在浏览器的 localStorage，不会上传到任何地方
- 密钥用浏览器的 WebCrypto 随机数在本地生成
- 唯一的外部请求是 Google Fonts 字体，加载失败时自动改用系统字体。不想连接 Google 的话，删除 `index.html` 里的三行字体 `<link>` 即可

## 目录结构

```
index.html
css/tokens.css   设计变量（颜色、字体、间距、动效时长）
css/base.css     基础规则（焦点环、溢出、减弱动效）
css/style.css    界面样式
js/i18n.js       语言切换与 t() 翻译函数（源文本为中文）
js/i18n-en.js    英文词典
js/util.js       路径读写、DOM、复制 / 下载、JSON 高亮
js/crypto.js     UUID、Base64、X25519（RFC 7748）、密钥生成
js/qr.js         二维码编码器（输出 SVG）
js/schema.js     各配置段的字段定义
js/form.js       根据字段定义渲染表单
js/dialect.js    两种输出风格的互相转换（导入规范化 / 导出）
js/links.js      分享链接生成与解析
js/templates.js  模板与默认值
js/validate.js   配置检查
js/app.js        应用主体
```

## 开发说明

- 全部是普通 `<script>`（不是 ES 模块），这样从 `file://` 打开也能运行，修改后刷新即可
- 内部数据始终以最新文档风格保存，只在导出时转换成所选风格
- 新增字段：在 `js/schema.js` 里加字段定义，表单会自动渲染
- 新增界面文字：用 `t('中文')` 包裹，并在 `js/i18n-en.js` 加对应英文；schema 中的标签和说明在渲染时自动翻译

## 参考

- [Xray 官方文档](https://xtls.github.io/config/)
- [XTLS/Xray-core](https://github.com/XTLS/Xray-core)
- [MHSanaei/3x-ui](https://github.com/MHSanaei/3x-ui)

生成的配置请以所用 Xray-core 版本的官方文档为准。部分字段（如 XDrive、MASQUE、FinalMask、Hysteria 传输）只有较新版本支持，旧版本请切换到「经典兼容」风格并留意检查结果。

## 许可证

[MIT](LICENSE)

---

## English

A full-featured config generator for [Xray-core](https://github.com/XTLS/Xray-core). Fill in forms in your browser and get a live `config.json`, plus share links, QR codes and client configs.

It is a static page with no backend and no build step: open `index.html` and it works. All keys are generated locally.

**Try it online: <https://hassyliu.github.io/xray-config-studio/>**

![Xray Config Studio in English](docs/screenshot-en.png)

### Features

- **Inbounds**: VLESS, VMess, Trojan, Shadowsocks (incl. 2022), Hysteria2, SOCKS, HTTP, Tunnel (dokodemo-door), WireGuard, TUN, MASQUE
- **Outbounds**: all of the above, plus Freedom, Blackhole, DNS and Loopback, with quick presets such as WARP
- **Transports**: RAW (TCP), XHTTP (with XMUX and downloadSettings), mKCP, gRPC, WebSocket, HTTPUpgrade, Hysteria, XDrive, MASQUE
- **Security**: TLS (certificates, ECH, pinnedPeerCertSha256, uTLS fingerprints) and REALITY (server and client, with ML-DSA-65)
- **Routing** rules with presets and geosite / geoip shortcuts, and balancers (random, roundRobin, leastPing, leastLoad)
- **DNS**, log, policy, API, stats, metrics, observatory, FakeDNS and version limits
- **Two output styles**: the field names of the latest docs, or the classic style for the 3x-ui panel and older Xray versions. Switch at any time.
- **Import** full configs (comments allowed), single inbounds or outbounds, 3x-ui inbound JSON, and share links
- **Share links and QR codes** for vless, vmess, trojan, ss, hysteria2, socks and http, and a matching client config in one click
- **Templates**: 8 server templates and 3 client templates
- **Key tools**: UUID, REALITY X25519 key pairs, shortIds, VLESS Encryption (X25519), WireGuard keys, SS2022 keys, ML-DSA-65 seeds
- **Checks** for duplicate tags, port conflicts, missing REALITY fields, Vision with an unsupported transport, wrong SS2022 key lengths, rules pointing to missing outbounds, and more
- **Live preview** with line numbers; the lines your last edit changed are highlighted
- **Chinese / English UI**, switched in the top-right corner

### Usage

Use it online at <https://hassyliu.github.io/xray-config-studio/> (hosted on GitHub Pages; your config and keys still never leave your browser), or run it locally:

```bash
git clone https://github.com/hassyliu/xray-config-studio.git
```

Open `index.html` in a browser, or serve the folder from any static host. Pick a template, set the server address at the top, adjust the settings, check for issues, then download `config.json` and run `xray run -c config.json`.

Everything stays in your browser's localStorage. The only external request is for Google Fonts, which falls back to system fonts when unavailable; remove the three font `<link>` lines in `index.html` to skip it.

Always check the generated config against the docs for your Xray-core version. Some fields (XDrive, MASQUE, FinalMask, the Hysteria transport) need a recent version; for older ones, use the Classic style and watch the Checks panel.

### License

[MIT](LICENSE)
