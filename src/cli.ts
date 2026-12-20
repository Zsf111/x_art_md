import { Command, InvalidArgumentError } from 'commander';
import { configure, loadConfig } from './config.js';
import { readFile } from 'node:fs/promises';

export interface CliOptions {
  url?: string;
  output?: string;
  dir: string;
  batch?: string;
  clip: boolean;
  html?: string;
  stdout: boolean;
  obsidian: boolean;
  downloadImages: boolean;
  stdin: boolean;
  noFrontmatter: boolean;
  noFxtwitter: boolean;
  verbose: boolean;
  force: boolean;
  timeout: number;
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name('xmd')
    .description('Convert X (Twitter) Articles to Markdown')
    .version('1.0.0')
    .argument('[args...]', 'X URL, clip, batch <file|-> or config [set|unset ...]')
    .option('-o, --output <path>', 'output file path')
    .option('-d, --dir <directory>', 'output directory (overrides vault)')
    .option('--stdout', 'print Markdown instead of writing a note')
    .option('-i, --download-images', 'save remote images in assets/ beside the note')
    .option('--obsidian', 'use flat properties, tags and wiki embeds for downloaded images')
    .option('--no-download-images', 'keep remote image links')
    .option('--no-obsidian', 'use standard Markdown')
    .option('--html <file>', 'use a local HTML file as input')
    .option('--stdin', 'read HTML from stdin', false)
    .option('--no-frontmatter', 'omit YAML frontmatter')
    .option('--no-fxtwitter', 'skip FixTweet API')
    .option('--force', 'overwrite an existing output file', false)
    .option('--timeout <seconds>', 'timeout per request in seconds', (value) => {
      const seconds = Number(value);
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 2147483) {
        throw new InvalidArgumentError('Expected an integer between 1 and 2147483.');
      }
      return seconds;
    }, 15)
    .option('-v, --verbose', 'verbose logging')
    .addHelpText(
      'after',
      `
Commands:
  config [list]                    show settings and file location
  config set <key> <value>         vault, download-images or obsidian
  config unset <key>               restore default
  clip                             save one X URL from the macOS clipboard
  batch <file|->                   one URL per line, use - for stdin

Examples:
  xmd config set vault ~/Vault/Articles
  xmd clip
  xmd batch urls.txt
  xmd https://x.com/username/status/1234567890
  xmd https://x.com/eladgil/article/2133665154470683001
  xmd https://x.com/username/status/1234567890 -o my-article.md
  xmd https://x.com/username/status/1234567890 --no-fxtwitter -v
  xmd --html saved-page.html
  xmd https://x.com/user/status/123 --stdout | pbcopy
  xmd https://x.com/user/status/123 --obsidian -i -d ~/Vault/Articles`
    );

  return program;
}

export async function parseOptions(): Promise<CliOptions | undefined> {
  const program = createProgram();
  program.parse();

  const config = await loadConfig();
  const [first, ...rest] = program.args;
  if (first === 'config') {
    await configure(rest, config);
    return;
  }
  const clip = first === 'clip';
  const batch = first === 'batch';
  if (batch ? rest.length !== 1 || !rest[0] : rest.length !== 0) {
    program.error(batch ? 'Usage: xmd batch <file|->' : 'Expected a single URL or command.');
  }
  const raw = program.opts() as Record<string, unknown>;

  if ((clip || batch) && (raw.html || raw.stdin)) program.error('Cannot combine clip or batch with HTML input.');
  if (batch && (raw.output || raw.stdout)) program.error('Use -d for batch output, not -o or --stdout.');
  if (raw.stdout && raw.output) program.error('--stdout cannot be combined with -o');
  if (raw.stdin && raw.html) program.error('--stdin cannot be combined with --html');
  return {
    stdout: !!raw.stdout,
    clip,
    batch: batch ? rest[0] : undefined,
    obsidian: Boolean(raw.obsidian ?? config.obsidian ?? config.vault),
    downloadImages: Boolean(raw.downloadImages ?? (!raw.stdout && !raw.html && !raw.stdin &&
      first && (config['download-images'] ?? config.vault))),
    url: clip || batch ? undefined : first,
    output: raw.output as string | undefined,
    dir: (raw.dir as string | undefined) ?? config.vault ?? process.cwd(),
    html: raw.html as string | undefined,
    stdin: (raw.stdin as boolean) || false,
    noFrontmatter: raw.frontmatter === false,
    noFxtwitter: raw.fxtwitter === false,
    force: raw.force === true,
    timeout: raw.timeout as number,
    verbose: (raw.verbose as boolean) || false,
  };
}

export async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf-8');
}

export async function readHtmlInput(opts: CliOptions): Promise<string> {
  if (opts.html) {
    return readFile(opts.html, 'utf-8');
  }
  if (opts.stdin || !process.stdin.isTTY) {
    return readStdin();
  }
  throw new Error('No input provided. Use --html, --stdin, or pipe HTML content.');
}
