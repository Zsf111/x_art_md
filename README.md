# x_art_md

X Article → Markdown，零配置，无需 API Key。

## 安装

```bash
git clone <repo-url>
cd x_art_md
npm install
npm run build
```

## 使用

```bash
# URL 模式
npx tsx src/main.ts https://x.com/user/status/1234567890

# 指定输出路径
npx tsx src/main.ts <url> -o article.md

# 跳过 FixTweet，仅直接抓取
npx tsx src/main.ts <url> --no-fxtwitter -v

# 管道输入
pbpaste | npx tsx src/main.ts --stdin
```

| 选项 | 作用 |
|---|---|
| `-o <path>` | 输出文件路径 |
| `-d <dir>` | 输出目录（默认当前） |
| `--no-fxtwitter` | 禁用 FixTweet 降级 |
| `--no-frontmatter` | 省略 YAML 头部 |
| `--stdin` | 从管道读取 HTML |
| `--html <file>` | 从本地 HTML 文件读取 |
| `-v` | 打印抓取层级日志 |

## 架构

```
用户输入（URL / HTML / 管道）
        │
        ▼
    ┌─────────┐
    │  cli.ts  │  Commander 解析参数
    └────┬─────┘
         │
    ┌────▼─────┐
    │ main.ts  │  入口 + 统一错误处理
    └────┬─────┘
         │
    ┌────▼────────┐
    │ url-parser   │  正则提取 tweet ID
    └────┬─────────┘
         │
    ┌────▼─────┐
    │ builder   │  三层降级编排，任一层成功即返回
    └────┬─────┘
         │
    ╔════╧══════════════╗
    ║    抓取 & 转换     ║
    ╠═══════════════════╣
    ║                   ║
    ║  Layer 1          ║
    ║  html-scraper  ──→ html-to-md      ← cheerio + turndown
    ║                   ║
    ║  Layer 2  降级     ║
    ║  fix-tweet    ──→ draftjs-to-md    ← FixTweet API + 自研解析器
    ║                   ║
    ║  Layer 3  兜底     ║
    ║  stdin / html ──→ html-to-md      ← turndown
    ║                   ║
    ╚════════╤══════════╝
             │
        ┌────▼────┐
        │ writer   │  生成 .md + YAML frontmatter
        └────┬────┘
             │
             ▼
        article.md
```

## 抓取策略

| 层级 | 方式 | 认证 | 内容质量 |
|---|---|---|---|
| Layer 1 | 直接抓取 X 页面 SSR 数据 | 无 | 取决于 X 是否拦截 |
| Layer 2 | FixTweet 社区 API | 无 | 最佳，获取 DraftJS 富文本 |
| Layer 3 | `--stdin` 或 `--html` 手动输入 | 无 | 取决于用户提供的 HTML |

## 技术栈

```
TypeScript    → 类型安全
Node.js       → 运行时
Commander     → CLI 参数解析
cheerio       → 服务端 HTML 解析
turndown      → HTML → Markdown 转换
```
