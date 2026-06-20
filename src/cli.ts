import { Command } from 'commander';
import { readFile } from 'node:fs/promises';

export interface CliOptions {
  url?: string;
  output?: string;
  dir?: string;
  html?: string;
  stdin: boolean;
  noFrontmatter: boolean;
  noFxtwitter: boolean;
  verbose: boolean;
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name('x_art_md')
    .description('Convert X (Twitter) Articles to Markdown')
    .version('1.0.0')
    .argument('[url]', 'X article URL (e.g., https://x.com/username/status/1234567890)')
    .option('-o, --output <path>', 'output file path')
    .option('-d, --dir <directory>', 'output directory', process.cwd())
    .option('--html <file>', 'use a local HTML file as input')
    .option('--stdin', 'read HTML from stdin', false)
    .option('--no-frontmatter', 'omit YAML frontmatter')
    .option('--no-fxtwitter', 'disable FixTweet API fallback')
    .option('-v, --verbose', 'verbose logging')
    .addHelpText(
      'after',
      `
Examples:
  x_art_md https://x.com/username/status/1234567890
  x_art_md https://x.com/username/status/1234567890 -o my-article.md
  x_art_md https://x.com/username/status/1234567890 --no-fxtwitter -v
  x_art_md --html saved-page.html
  curl -s "https://x.com/user/status/123" | x_art_md --stdin`
    );

  return program;
}

export function parseOptions(): CliOptions {
  const program = createProgram();
  program.parse();

  // Commander's --no-xxx options store as opts.xxx (boolean), negated
  const raw = program.opts() as Record<string, unknown>;

  return {
    url: program.args[0] as string | undefined,
    output: raw.output as string | undefined,
    dir: raw.dir as string | undefined,
    html: raw.html as string | undefined,
    stdin: (raw.stdin as boolean) || false,
    noFrontmatter: raw.frontmatter === false,
    noFxtwitter: raw.fxtwitter === false,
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
