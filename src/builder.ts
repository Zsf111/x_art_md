import type { Article } from './types/article.js';
import type { FixTweetTweet } from './types/api.js';
import { scrapeArticlePage, type ScrapedData } from './fetchers/html-scraper.js';
import { fetchFixTweet } from './fetchers/fix-tweet-client.js';
import { draftjsToMarkdown } from './converters/draftjs-to-md.js';
import { htmlToMarkdown } from './converters/html-to-md.js';
import { ArticleContentError } from './types/errors.js';
import { buildXUrl } from './url-parser.js';

export interface BuilderOptions {
  url: string;
  tweetId: string;
  timeout?: number;
  verbose: boolean;
  noFxtwitter: boolean;
}

function metadata(opts: BuilderOptions, tweet?: FixTweetTweet | null, page?: ScrapedData) {
  const author = tweet?.author;
  return {
    title: tweet?.article?.title?.trim() || page?.title,
    author: author ? {
      name: author.name, handle: author.screen_name, avatarUrl: author.avatar_url,
    } : page?.author,
    publishedAt: tweet?.date || page?.publishedAt,
    url: author ? buildXUrl(opts.tweetId, author.screen_name) : opts.url,
  };
}

export async function buildArticle(opts: BuilderOptions): Promise<Article> {
  const log = (message: string) => { if (opts.verbose) console.error(message); };
  let tweet: FixTweetTweet | null = null;
  if (!opts.noFxtwitter) {
    try {
      log('Fetching FixTweet article');
      tweet = await fetchFixTweet(opts.tweetId, opts.timeout);
      if (tweet?.article) {
        const body = draftjsToMarkdown(tweet.article.content);
        if (body.trim()) return { ...metadata(opts, tweet), sourceType: 'fxtwitter_article', body };
      }
      log('No usable FixTweet article');
    } catch (err) {
      log(`FixTweet failed: ${String(err)}`);
    }
  }

  let page: ScrapedData | undefined;
  try {
    log('Fetching X page');
    page = await scrapeArticlePage(opts.url, opts.timeout);
    if (page.bodyHtml) {
      const body = htmlToMarkdown(page.bodyHtml);
      if (body.trim()) return { ...metadata(opts, tweet, page), url: opts.url, sourceType: 'ssr_html', body };
    }
  } catch (err) {
    log(`X page failed: ${String(err)}`);
  }

  const body = tweet?.text.split(/\r?\n/)
    .filter(line => !/^\s*https?:\/\/t\.co\/\S+\s*$/i.test(line))
    .join('\n\n');
  if (body?.trim()) {
    log('Using plain post text');
    return { ...metadata(opts, tweet, page), sourceType: 'fxtwitter_text', body };
  }
  throw new ArticleContentError(
    `No article content found for ${opts.url}. Try --verbose or save the page and use --html <file>.`
  );
}

export function buildFromHtml(html: string, url?: string): Article {
  const body = htmlToMarkdown(html);
  if (!body.trim()) throw new ArticleContentError('HTML input produced empty Markdown.');
  return { url: url || '(stdin)', sourceType: 'stdin', body };
}
