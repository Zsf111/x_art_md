import * as cheerio from 'cheerio';
import type { ArticleAuthor } from '../types/article.js';
import { ScrapeError } from '../types/errors.js';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

export interface ScrapedData {
  title?: string;
  author?: ArticleAuthor;
  publishedAt?: string;
  bodyHtml?: string;
  description?: string;
}

export async function scrapeArticlePage(url: string): Promise<ScrapedData> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new ScrapeError(`Failed to fetch ${url}: HTTP ${res.status}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const data: ScrapedData = {};

  // --- Meta tags ---
  data.title =
    $('meta[property="og:title"]').attr('content') ||
    $('meta[name="twitter:title"]').attr('content') ||
    undefined;

  data.description =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="twitter:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    undefined;

  const publishedAt =
    $('meta[property="article:published_time"]').attr('content') ||
    undefined;
  if (publishedAt) data.publishedAt = publishedAt;

  const authorName =
    $('meta[property="article:author"]').attr('content') ||
    $('meta[name="twitter:creator"]').attr('content') ||
    undefined;

  if (authorName) {
    data.author = { name: authorName, handle: authorName.replace(/^@/, '') };
  }

  // --- JSON-LD structured data ---
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).text();
      const parsed = JSON.parse(raw);
      if (parsed['@type'] === 'SocialMediaPosting' || parsed['@type'] === 'Article') {
        if (!data.title && parsed.headline) data.title = parsed.headline;
        if (!data.publishedAt && parsed.datePublished) data.publishedAt = parsed.datePublished;
        if (parsed.author?.['@type'] === 'Person') {
          data.author = {
            name: parsed.author.name || 'Unknown',
            handle: (parsed.author.alternateName || parsed.author.name || 'unknown').replace(/^@/, ''),
          };
        }
        if (!data.bodyHtml && parsed.articleBody) {
          data.bodyHtml = parsed.articleBody;
        }
      }
    } catch {
      // ignore malformed JSON
    }
  });

  // --- Try article body in SSR HTML ---
  // X articles may have content in [data-testid="article-body"] or similar
  // Since X is an SPA, this is often empty — caller should fall back to FixTweet
  const articleBody = $('[data-testid="article-body"], article[role="article"]').html();
  if (articleBody) {
    data.bodyHtml = articleBody;
  }

  return data;
}
