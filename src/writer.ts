import { writeFile, mkdir } from 'node:fs/promises';
import { join, isAbsolute, dirname } from 'node:path';
import type { Article } from './types/article.js';
import { OutputError } from './types/errors.js';

export function generateFilename(article: Article, tweetId: string): string {
  if (article.title) {
    const safe = article.title
      .toLowerCase()
      .replace(/[^a-z0-9一-鿿\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
    if (safe) return `${safe}.md`;
  }
  return `x-article-${tweetId}.md`;
}

export function formatFrontmatter(article: Article, obsidian = false): string {
  const lines: string[] = ['---'];

  const quote = JSON.stringify;
  if (article.title) lines.push(`title: ${quote(article.title)}`);
  if (obsidian) lines.push('tags:', '  - x-article');
  if (article.author) {
    const { name, handle, avatarUrl } = article.author;
    if (obsidian) lines.push(`author: ${quote(name)}`, `handle: ${quote('@' + handle)}`);
    else lines.push('author:', `  name: ${quote(name)}`, `  handle: ${quote('@' + handle)}`);
    if (!obsidian && avatarUrl) lines.push(`  avatar_url: ${quote(avatarUrl)}`);
  }
  if (article.publishedAt) lines.push(`published_at: ${quote(article.publishedAt)}`);
  lines.push(
    `source_url: ${quote(article.url)}`,
    `retrieved_at: ${quote(new Date().toISOString())}`,
    `content_source: ${quote(article.sourceType)}`,
    '---', ''
  );
  return lines.join('\n');
}

export function serializeArticle(article: Article, frontmatter = true, obsidian = false): string {
  if (!article.body.trim()) throw new OutputError('Refusing to write an empty article.');
  const header = frontmatter ? formatFrontmatter(article, obsidian) : '';
  const heading = obsidian && article.title ? '# ' + article.title.replace(/\s+/g, ' ') + '\n\n' : '';
  return header + heading + article.body;
}

export async function writeArticle(
  article: Article,
  tweetId: string,
  outputPath?: string,
  outputDir?: string,
  includeFrontmatter = true,
  force = false,
  obsidian = false
): Promise<string> {
  if (!article.body.trim()) throw new OutputError('Refusing to write an empty article.');
  const name = outputPath || generateFilename(article, tweetId);
  const base = outputDir && !isAbsolute(name) ? join(outputDir, name) : name;
  const content = serializeArticle(article, includeFrontmatter, obsidian);
  let path = base;
  try {
    await mkdir(dirname(base), { recursive: true });
    // Exclusive creation also protects simultaneous CLI invocations.
    for (let n = 2; ; n++) {
      try {
        await writeFile(path, content, { flag: force ? 'w' : 'wx' });
        return path;
      } catch (err) {
        if (force || (err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
        if (outputPath) throw new Error('File exists. Use --force to overwrite.');
        path = base.slice(0, -3) + `-${n}.md`;
      }
    }
  } catch (err) {
    throw new OutputError(`Failed to write ${path}: ${(err as Error).message}`);
  }
}
