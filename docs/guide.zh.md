# xmd 使用指南

[返回首页](../README.md) · [English](guide.en.md)

将 X 长文保存为 Markdown 文件。支持剪贴板输入、批量转换、图片本地化和管道输出，无需 API Key。

```bash
xmd "https://x.com/eladgil/article/2133665154470683001"
```

## 安装

需要 Node.js 22.12 或更高版本。推荐使用支持原生环境代理的新版 Node.js。

```bash
git clone https://github.com/Zsf111/x_art_md.git
cd x_art_md
npm ci
npm run build
npm link
xmd --help
```

`npm link` 将 `xmd` 和兼容命令 `x_art_md` 链接到当前项目。修改源码后重新运行 `npm run build`。不做全局链接也可以运行 `node dist/main.js`。

## 日常使用

支持用户主页的 `/status/<id>` 和全屏阅读的 `/article/<id>` 链接。建议用引号包住 URL，避免终端解析其中的 `?` 或 `&`。

```bash
url='https://x.com/trq212/status/2033949937936085378'
xmd "$url"                          # 按文章标题命名，默认保存到当前目录
xmd "$url" -i -o articles/skills.md  # 图片保存到 articles/assets/
xmd "$url" --stdout --no-frontmatter | pbcopy  # macOS 复制正文
```

### 剪贴板（macOS）

复制一条 X 链接后运行 `xmd clip`。它通过 `pbpaste` 读取剪贴板，支持和直接输入 URL 相同的保存选项。

```bash
xmd clip -i -d ~/Documents/Articles
```

如果希望以后只输入 `xmd clip` 就能保存标准 Markdown 和图片，执行一次以下配置。这里的 `vault` 可以是普通文件夹，首次保存时自动创建。

```bash
xmd config set vault ~/Documents/Articles
xmd config set obsidian false
xmd config
```

### 批量保存

`urls.txt` 每行一条 URL，允许空行和以 `#` 开头的注释。

```text
https://x.com/trq212/status/2033949937936085378
https://x.com/eladgil/article/2133665154470683001
```

```bash
xmd batch urls.txt -d ./articles
pbpaste | xmd batch -              # macOS 从剪贴板读取多条链接
```

同一批次按 ID 跳过已成功保存的文章。失败时显示行号，继续处理剩余链接，最后返回非零退出码。批量模式不接受 `-o` 和 `--stdout`。

### 本地 HTML

```bash
xmd --html saved.html -o article.md
cat saved.html | xmd --stdin --stdout
```

`--stdin` 读取 HTML。要从管道读取链接，请使用 `xmd batch -`。

## 默认设置

`xmd config` 显示生效的设置和配置文件路径。默认路径为 `~/.config/xmd/config.json`，也支持 `XDG_CONFIG_HOME`。命令行选项优先于配置文件。

| 配置项 | 作用 |
|---|---|
| `vault` | 默认输出目录，未设置时使用当前目录 |
| `download-images` | 自动下载正文图片，接受 `true` 或 `false` |
| `obsidian` | 使用 Obsidian 格式，接受 `true` 或 `false` |

设置 `vault` 后，后两项默认开启，显式设置的值保持不变。使用 `--stdout` 或本地 HTML 时，只有显式加 `-i` 才下载图片。

```bash
xmd config set download-images false
xmd config unset download-images    # 恢复默认值
xmd config unset vault              # 移除默认目录，其他显式设置保留
```

### 可选的 Obsidian 格式

`xmd clip --obsidian -i -d "$HOME/My Vault/Articles"` 输出一级标题、扁平 YAML 属性和 `x-article` 标签。本地图片使用 `![[assets/文件名]]`，标准 Markdown 使用相对路径。

## 输出与选项

图片下载支持正文中 HTTP(S) 的 JPEG、PNG、GIF、WebP 和 AVIF，单张上限 20 MiB，最多并发 4 个请求。仅对可信输入启用。相同内容共用一个文件。下载失败保留远程链接，警告写入 stderr。视频仍为远程链接。

| 选项 | 作用 |
|---|---|
| `--stdout` | 只向标准输出写 Markdown，不能和 `-o` 同用 |
| `-i, --download-images` | 保存图片到笔记旁的 assets/。配合 --stdout 时使用生效的输出目录 |
| `--no-download-images` | 本次保留远程图片地址 |
| `--no-obsidian` | 本次使用标准 Markdown |
| `--obsidian` | 使用 Obsidian 属性、标题及本地图片嵌入 |
| `-o <path>` | 输出文件路径 |
| `-d <dir>` | 本次输出目录，覆盖 vault |
| `--no-fxtwitter` | 禁用 FixTweet 请求 |
| `--no-frontmatter` | 省略 YAML 头部 |
| `--stdin` | 从管道读取 HTML |
| `--html <file>` | 从本地 HTML 文件读取 |
| `--timeout <秒>` | 每个网络请求的超时，默认 15 秒，填写正整数 |
| `--force` | 允许覆盖已有文件 |
| `-v` | 打印抓取层级日志 |

自动命名遇到重名时会生成 `name-2.md`、`name-3.md` 等。指定 `-o` 时如果文件已存在，命令会报错退出。确认需要覆盖时加 `--force`。空正文不会写入文件。

## 测试

运行 `npm test` 编译并执行离线回归测试。网络响应用模拟数据，文件写入在临时目录中验证。

### 真实文章回归

[样本清单](../tests/fixtures/public-articles.json) 记录了 6 篇公开文章的 URL、块数、实体顺序和视频位置。默认测试用占位文字重建这些结构，仓库不包含文章原文。也可以在本地下载公开响应，验证完整正文中的链接文字和目标、图片、视频、分隔线及代码块顺序。

```bash
export XMD_FIXTURES="$(mktemp -d)"
node --input-type=module -e '
  import { readFile, writeFile } from "node:fs/promises";
  for (const { id } of JSON.parse(await readFile("tests/fixtures/public-articles.json"))) {
    const res = await fetch("https://api.fxtwitter.com/status/" + id, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw Error(id + " HTTP " + res.status);
    await writeFile(process.env.XMD_FIXTURES + "/" + id + ".json", await res.text());
  }'
npm test
unset XMD_FIXTURES
```

文章被作者修改或接口结构变动时，先核对返回数据再调整预期。

## 转换流程

1. URL 模式先按帖子 ID 请求 FixTweet。解析器按实体的数字 key 关联正文，按 mediaId 解析图片或视频。有效文章直接返回。
2. 没有可用文章时抓取输入 URL 的 HTML。若仍无正文，尝试使用 FixTweet 普通推文文本。两个请求分别计时。`--no-fxtwitter` 只请求输入 URL。
3. 本地 HTML 和管道输入跳过文章抓取。HTML 继续使用 Turndown，DraftJS 由 `parsers/draftjs.ts` 转成文档块，再由 `renderers/markdown.ts` 渲染。
4. 各来源共用 Article 输出与文件写入逻辑。默认正文图片保留远程地址，视频使用最高码率 MP4 链接，封面不计入正文。

## 技术栈

```
TypeScript    → 类型安全
Node.js       → 运行时
Commander     → CLI 参数解析
cheerio       → 服务端 HTML 解析
turndown      → HTML → Markdown 转换
```
