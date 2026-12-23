# xmd

[简体中文](README.md) · **English**

Save X Articles as Markdown from the command line. No API key required.

```bash
xmd "https://x.com/eladgil/article/2133665154470683001"
```

## Installation

Node.js 22.12+

```bash
git clone https://github.com/Zsf111/x_art_md.git
cd x_art_md
npm ci && npm run build && npm link
```

## Common commands

```bash
xmd clip -i            # Read a link from the clipboard and save images (macOS)
xmd batch urls.txt     # Save one article per URL, one URL per line
xmd clip --stdout      # Print Markdown to stdout
```

To save standard Markdown and images with just `xmd clip`, set your defaults once.

```bash
xmd config set vault ~/Documents/Articles
xmd config set obsidian false
```

[Full guide](docs/guide.en.md) · `xmd --help`
