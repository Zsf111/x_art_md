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

export function formatFrontmatter(article: Article): string {
  const lines: string[] = ['---'];

  if (article.title) {
    lines.push(`title: "${escapeYaml(article.title)}"`);
  }

  if (article.author) {
    lines.push('author:');
    lines.push(`  name: "${escapeYaml(article.author.name)}"`);
    lines.push(`  handle: "@${article.author.handle}"`);
    if (article.author.avatarUrl) {
      lines.push(`  avatar_url: "${article.author.avatarUrl}"`);
    }
  }

  if (article.publishedAt) {
    lines.push(`published_at: "${article.publishedAt}"`);
  }

  lines.push(`source_url: "${article.url}"`);
  lines.push(`retrieved_at: "${new Date().toISOString()}"`);
  lines.push(`content_source: "${article.sourceType}"`);
  lines.push('---');
  lines.push('');

  return lines.join('\n');
}

function escapeYaml(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export async function writeArticle(
  article: Article,
  tweetId: string,
  outputPath?: string,
  outputDir?: string,
  includeFrontmatter = true
): Promise<string> {
  let filePath: string;

  if (outputPath && isAbsolute(outputPath)) {
    filePath = outputPath;
  } else if (outputPath) {
    filePath = outputDir ? join(outputDir, outputPath) : outputPath;
  } else {
    const filename = generateFilename(article, tweetId);
    filePath = outputDir ? join(outputDir, filename) : filename;
  }

  const parts: string[] = [];
  if (includeFrontmatter) {
    parts.push(formatFrontmatter(article));
  }
  parts.push(article.body);

  try {
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, parts.join(''), 'utf-8');
  } catch (err) {
    throw new OutputError(
      `Failed to write ${filePath}: ${(err as Error).message}`
    );
  }

  return filePath;
}
