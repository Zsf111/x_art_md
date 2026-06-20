import type { Article, ArticleAuthor } from './types/article.js';
import type { ScrapedData } from './fetchers/html-scraper.js';
import { scrapeArticlePage } from './fetchers/html-scraper.js';
import { fetchFixTweet } from './fetchers/fix-tweet-client.js';
import { draftjsToMarkdown } from './converters/draftjs-to-md.js';
import { htmlToMarkdown } from './converters/html-to-md.js';
import { ArticleContentError } from './types/errors.js';
import { buildXUrl } from './url-parser.js';

export interface BuilderOptions {
  url: string;
  tweetId: string;
  verbose: boolean;
  noFxtwitter: boolean;
}

export async function buildArticle(opts: BuilderOptions): Promise<Article> {
  const { url, tweetId, verbose, noFxtwitter } = opts;

  let ssrData: ScrapedData | null = null;
  let ssrFailed = false;

  // Layer 1: Try direct HTML scraping
  try {
    ssrData = await scrapeArticlePage(url);
    if (verbose) {
      const found = ssrData.bodyHtml ? 'body HTML' : ssrData.title ? 'meta tags only' : 'nothing useful';
      console.error(`[Layer 1] SSR scrape: found ${found}`);
    }
  } catch (err) {
    ssrFailed = true;
    if (verbose) {
      console.error(`[Layer 1] SSR scrape failed: ${(err as Error).message}`);
    }
  }

  // Layer 2: Try FixTweet API
  let fxtData = null;
  if (!noFxtwitter) {
    try {
      fxtData = await fetchFixTweet(tweetId);
      if (verbose && fxtData?.article) {
        console.error(`[Layer 2] FixTweet: found article "${fxtData.article.title || 'untitled'}"`);
      } else if (verbose) {
        console.error(`[Layer 2] FixTweet: no article content found`);
      }
    } catch (err) {
      if (verbose) {
        console.error(`[Layer 2] FixTweet failed: ${(err as Error).message}`);
      }
    }
  }

  // Determine content source
  if (fxtData?.article?.content) {
    // FixTweet has DraftJS article content — best quality
    const body = draftjsToMarkdown(fxtData.article.content);
    return {
      title: fxtData.article.title || ssrData?.title,
      author: fxtAuthor(fxtData) || ssrData?.author,
      publishedAt: fxtData.date || ssrData?.publishedAt,
      url: buildXUrl(tweetId, fxtData.author.screen_name),
      sourceType: 'fxtwitter_article',
      body,
    };
  }

  if (ssrData?.bodyHtml) {
    // SSR page had some article body HTML
    const body = htmlToMarkdown(ssrData.bodyHtml);
    return {
      title: ssrData.title,
      author: ssrData.author,
      publishedAt: ssrData.publishedAt,
      url,
      sourceType: 'ssr_html',
      body,
    };
  }

  if (fxtData?.text) {
    // Use plain text from FixTweet
    const body = fxtData.text
      .split('\n')
      .filter((l) => !l.startsWith('http')) // filter bare t.co URLs
      .join('\n\n');
    return {
      title: ssrData?.title,
      author: fxtAuthor(fxtData) || ssrData?.author,
      publishedAt: fxtData.date || ssrData?.publishedAt,
      url: buildXUrl(tweetId, fxtData.author.screen_name),
      sourceType: 'fxtwitter_text',
      body,
    };
  }

  // Nothing useful found in either layer
  throw new ArticleContentError(
    `No article content found for this X post. It may be a short tweet or the page is not accessible.\n` +
      `URL: ${url}\n` +
      (ssrFailed ? 'SSR scrape also failed. The page may be blocking automated access.\n' : '') +
      `Try opening the page in a browser, saving the HTML, and using --html <file>`
  );
}

function fxtAuthor(fxt: NonNullable<Awaited<ReturnType<typeof fetchFixTweet>>>): ArticleAuthor {
  return {
    name: fxt.author.name,
    handle: fxt.author.screen_name,
    avatarUrl: fxt.author.avatar_url,
  };
}

export function buildFromHtml(html: string, url?: string): Article {
  const body = htmlToMarkdown(html);
  return {
    url: url || '(stdin)',
    sourceType: 'stdin',
    body,
  };
}
