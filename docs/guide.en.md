# xmd user guide

[Back to quick start](../README.md#english) · [简体中文](guide.zh.md)

Save X (Twitter) Articles as Markdown from the command line. Paste a link, process a list of URLs, or pipe the result to another tool. No API key required.

```bash
xmd "https://x.com/eladgil/article/2133665154470683001"
```

## Installation

Requires Node.js 22.12 or later. If you use a proxy, choose a recent Node.js release with native support for proxy environment variables.

```bash
git clone https://github.com/Zsf111/x_art_md.git
cd x_art_md
npm ci
npm run build
npm link
xmd --help
```

`npm link` makes both `xmd` and the original `x_art_md` command available globally. Keep the checkout and run `npm run build` after source changes. To skip global installation, use `node dist/main.js` instead.

## Save an article

Both `/status/<id>` and full-screen `/article/<id>` links work. Quote URLs so your shell leaves characters like `?` and `&` intact.

```bash
url='https://x.com/trq212/status/2033949937936085378'
xmd "$url"                          # Save by title in the current directory
xmd "$url" -i -o articles/skills.md  # Save images in articles/assets/
xmd "$url" --stdout --no-frontmatter | pbcopy  # Copy the body on macOS
```

### From the clipboard (macOS)

Copy one X link and run `xmd clip`. It reads the clipboard with `pbpaste` and accepts the same output options as a URL.

```bash
xmd clip -i -d ~/Documents/Articles
```

To save standard Markdown and images with just `xmd clip`, run these commands once. The `vault` setting accepts any folder. xmd creates it on the first save.

```bash
xmd config set vault ~/Documents/Articles
xmd config set obsidian false
xmd config
```

### Batch conversion

Put one URL per line in `urls.txt`. Blank lines and lines starting with `#` are ignored.

```text
https://x.com/trq212/status/2033949937936085378
https://x.com/eladgil/article/2133665154470683001
```

```bash
xmd batch urls.txt -d ./articles
pbpaste | xmd batch -              # Read multiple links from the macOS clipboard
```

Within a batch, xmd skips IDs already saved successfully. It reports failures by line number, finishes the remaining entries, and exits with a nonzero status if any failed. Batch mode accepts neither `-o` nor `--stdout`.

### Local HTML

```bash
xmd --html saved.html -o article.md
cat saved.html | xmd --stdin --stdout
```

Use `--stdin` for HTML and `xmd batch -` for a stream of URLs.

## Configuration

Run `xmd config` to see the effective settings and file location. The default is `~/.config/xmd/config.json`. xmd respects `XDG_CONFIG_HOME`. Command-line flags take precedence.

| Key | Purpose |
|---|---|
| `vault` | Default output directory. Falls back to the current directory. |
| `download-images` | Download article images automatically (`true` or `false`). |
| `obsidian` | Enable Obsidian formatting (`true` or `false`). |

Setting `vault` enables both options unless you explicitly set them. With `--stdout` or local HTML, image downloads require an explicit `-i`.

```bash
xmd config set download-images false
xmd config unset download-images    # Restore the default
xmd config unset vault              # Keep other explicit settings
```

### Optional Obsidian formatting

`xmd clip --obsidian -i -d "$HOME/My Vault/Articles"` adds a top-level heading, flat YAML properties, and the `x-article` tag. Downloaded images use `![[assets/filename]]`. Standard Markdown uses relative links.

## Output and options

Enable image downloads only for trusted input. xmd accepts JPEG, PNG, GIF, WebP, and AVIF over HTTP(S), with up to four concurrent downloads and a 20 MiB limit per image. Identical images share a file. Failed downloads keep their remote URLs and produce warnings on stderr. Videos remain remote.

| Option | Effect |
|---|---|
| `--stdout` | Write Markdown to stdout. Incompatible with `-o`. |
| `-i, --download-images` | Save images in `assets/` next to the note or under the output directory with `--stdout`. |
| `--no-download-images` | Keep remote image URLs. |
| `--no-obsidian` | Use standard Markdown. |
| `--obsidian` | Enable Obsidian formatting. |
| `-o <path>` | Set the output file path. |
| `-d <dir>` | Override the output directory. |
| `--no-fxtwitter` | Skip FixTweet. |
| `--no-frontmatter` | Omit YAML frontmatter. |
| `--stdin` | Read HTML from stdin. |
| `--html <file>` | Read a local HTML file. |
| `--timeout <seconds>` | Set a positive integer timeout per request. Default is 15 seconds. |
| `--force` | Allow overwriting an existing file. |
| `-v` | Log fetch progress to stderr. |

Automatic filenames gain suffixes such as `-2` and `-3` to avoid collisions. An explicit `-o` path fails if the file exists unless you pass `--force`. Empty articles are never written.

## Tests

Run `npm test` to build and run the offline suite. Tests mock network responses and write files in temporary directories.

### Replay public articles

The [fixture manifest](../tests/fixtures/public-articles.json) records URLs, block counts, entity order, and video positions for six public articles. Offline tests reconstruct their structure with placeholder text. To check link labels and destinations, media, dividers, and code blocks against full responses, download them locally.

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

If an author edits an article or the API changes, inspect the response before updating expectations.

## How it works

1. For a URL, xmd sends the post ID to FixTweet. It matches entities by numeric key and media by ID, then returns the article if it has a usable body.
2. Otherwise, xmd tries the original page HTML, then plain post text from FixTweet. Requests have separate timeouts. With `--no-fxtwitter`, xmd only fetches the original page for article content.
3. Local HTML bypasses article fetching. Turndown converts HTML. The [DraftJS parser](../src/parsers/draftjs.ts) builds document blocks for the [Markdown renderer](../src/renderers/markdown.ts).
4. All sources share the same writer. Images keep their remote URLs by default. Videos link to the highest-bitrate MP4 available. The cover image is excluded from the body.

Built with TypeScript, Node.js, Commander, Cheerio, and Turndown.
