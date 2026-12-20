import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

interface ImageOptions {
  timeout: number;
  obsidian: boolean;
  verbose: boolean;
}

const limit = 20 * 1024 * 1024;
const formats = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/gif', 'gif'],
  ['image/webp', 'webp'], ['image/avif', 'avif'],
]);

async function saveImage(url: string, root: string, timeout: number): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout * 1000) });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const ext = formats.get(type || '');
  if (!ext || Number(response.headers.get('content-length')) > limit) {
    await response.body.cancel();
    throw new Error(!ext ? 'unsupported image type' : 'image exceeds 20 MiB');
  }
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw new Error('image exceeds 20 MiB');
    chunks.push(chunk);
  }
  if (!bytes) throw new Error('empty image');
  const data = Buffer.concat(chunks);
  const id = createHash('sha256').update(data).digest('hex').slice(0, 24);
  const path = `assets/${id}.${ext}`;
  await mkdir(join(root, 'assets'), { recursive: true });
  try {
    await writeFile(join(root, path), data, { flag: 'wx' });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
  }
  return path;
}

// Consume code spans and fences before matching inline images emitted by either converter.
const tokens = /(`+|~{3,})[\s\S]*?\1|!\[((?:\\.|[^\]\\])*)\]\((https?:\/\/(?:\\.|[^\s)\\])+)(?:\s+"[^"]*")?\)/gi;

export async function localizeImages(body: string, root: string, opts: ImageOptions): Promise<string> {
  const paths = new Map<string, string>();
  const urls = new Set<string>();
  for (const [, , , src] of body.matchAll(tokens)) {
    if (src) urls.add(src);
  }
  const queue = urls.values();
  async function worker() {
    for (const src of queue) {
      try {
        const path = await saveImage(src.replace(/\\([()])/g, '$1'), root, opts.timeout);
        paths.set(src, path);
        if (opts.verbose) console.error(`Saved image: ${path}`);
      } catch (err) {
        console.error(`Warning: kept remote image from ${URL.parse(src)?.hostname}: ${String(err)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, urls.size) }, worker));
  return body.replace(tokens, (original, _code, alt, src) => {
    const path = paths.get(src);
    if (!path) return original;
    return opts.obsidian ? `![[${path}]]` : original.replace('](' + src, '](' + path);
  });
}
