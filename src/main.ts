#!/usr/bin/env node
import * as http from 'node:http';

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { parseOptions, readHtmlInput, readStdin, type CliOptions } from './cli.js';
import { extractTweetId } from './url-parser.js';
import { buildArticle, buildFromHtml } from './builder.js';
import { dirname, resolve } from 'node:path';
import { localizeImages } from './images.js';
import { serializeArticle, writeArticle } from './writer.js';
import { XmdError } from './types/errors.js';

function configureProxy() {
  // Node versions with native fetch proxy support. Ignore malformed entries independently.
  if (typeof http.setGlobalProxyFromEnv !== 'function') return;
  for (const key of ['http_proxy', 'HTTP_PROXY', 'https_proxy', 'HTTPS_PROXY']) {
    const value = process.env[key];
    if (!value) continue;
    const url = URL.parse(value);
    if (!url || !['http:', 'https:'].includes(url.protocol)) delete process.env[key];
  }
  http.setGlobalProxyFromEnv();
}

async function convert(opts: CliOptions) {
  const local = opts.html || opts.stdin || (!opts.url && !process.stdin.isTTY);
  if (!local && !opts.url) throw new XmdError('No URL provided. See --help for usage.');
  const tweetId = local ? 'stdin' : extractTweetId(opts.url!);
  if (!local && opts.verbose) console.error(`Tweet ID: ${tweetId}`);
  const article = local
    ? buildFromHtml(await readHtmlInput(opts), opts.url)
    : await buildArticle({ ...opts, url: opts.url!, tweetId });

  if (opts.downloadImages) {
    const root = opts.output ? dirname(resolve(opts.dir, opts.output)) : opts.dir;
    article.body = await localizeImages(article.body, root, opts);
  }
  if (opts.stdout) {
    process.stdout.write(serializeArticle(article, !opts.noFrontmatter, opts.obsidian));
    return;
  }
  const filePath = await writeArticle(
    article, tweetId, opts.output, opts.dir, !opts.noFrontmatter, opts.force, opts.obsidian
  );
  console.log(`Saved to: ${filePath}`);
}

async function clipboardUrl() {
  if (process.platform !== 'darwin') throw new XmdError('xmd clip requires macOS. Use xmd batch - for piped URLs.');
  try {
    const { stdout } = await promisify(execFile)('pbpaste', [], { timeout: 5000 });
    const url = stdout.trim();
    if (!url) throw new XmdError('Clipboard is empty. Copy an X URL first.');
    if (/\s/.test(url)) throw new XmdError('Copy a single X URL or use xmd batch - for multiple URLs.');
    extractTweetId(url);
    return url;
  } catch (err) {
    if (err instanceof XmdError) throw err;
    throw new XmdError('Cannot read the clipboard with pbpaste.');
  }
}

async function batch(opts: CliOptions, file: string) {
  const input = file === '-' ? await readStdin() : await readFile(file, 'utf8');
  const seen = new Set<string>();
  let saved = 0, failed = 0, skipped = 0;
  for (const [index, line] of input.split('\n').entries()) {
    const url = line.trim();
    if (!url || url.startsWith('#')) continue;
    try {
      const id = extractTweetId(url);
      if (seen.has(id)) {
        skipped++;
        continue;
      }
      await convert({ ...opts, url });
      seen.add(id);
      saved++;
    } catch (err) {
      console.error(`Line ${index + 1}: ${(err as Error).message}`);
      failed++;
    }
  }
  if (!saved && !failed) throw new XmdError('No URLs found in batch input.');
  console.error(`Saved: ${saved}, skipped: ${skipped}, failed: ${failed}`);
  if (failed) process.exitCode = 1;
}

async function main() {
  const opts = await parseOptions();
  if (!opts) return;
  if (opts.clip) opts.url = await clipboardUrl();
  if (opts.batch || opts.url || opts.downloadImages) configureProxy();
  if (opts.batch) await batch(opts, opts.batch);
  else await convert(opts);
}

main().catch(err => {
  console.error(`Error: ${err.message}`);
  if (process.argv.includes('-v') || process.argv.includes('--verbose')) console.error(err.stack);
  process.exitCode = 1;
});
