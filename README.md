# xmd

**简体中文** · [English](#english)

一条命令把 X 长文保存为 Markdown，无需 API Key。

```bash
xmd "https://x.com/eladgil/article/2133665154470683001"
```

### 安装 Install

Node.js 22.12+

```bash
git clone https://github.com/Zsf111/x_art_md.git
cd x_art_md
npm ci && npm run build && npm link
```

### 常用命令

```bash
xmd clip -i              # 从剪贴板读取链接，同时下载图片（macOS）
xmd batch urls.txt       # 批量保存，每行一条链接
xmd clip --stdout        # 将 Markdown 输出到终端
```

想让 `xmd clip` 自动保存标准 Markdown 和图片？只需设置一次。

```bash
xmd config set vault ~/Documents/Articles
xmd config set obsidian false
```

[完整使用指南](docs/guide.zh.md) · `xmd --help`

---

## English

[简体中文](#xmd) · **English**

Save X Articles as Markdown from the command line. No API key required.

[Install xmd](#安装-install) with Node.js 22.12+, then try a link from a profile or the full-screen reader.

```bash
url="https://x.com/eladgil/article/2133665154470683001"
xmd "$url"             # Save to the current directory
xmd clip -i            # Read a link from the clipboard and save images (macOS)
xmd batch urls.txt     # Save one article per URL, one URL per line
xmd "$url" --stdout    # Print Markdown to stdout
```

To save standard Markdown and images with just `xmd clip`, set your defaults once.

```bash
xmd config set vault ~/Documents/Articles
xmd config set obsidian false
```

[Full guide](docs/guide.en.md) · `xmd --help`
