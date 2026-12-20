import { UrlParseError } from './types/errors.js';

const HOST = /^(?:(?:www|mobile|m)\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx)\.com$/i;

export function extractTweetId(rawUrl: string): string {
  const url = URL.parse(rawUrl.trim());
  const match = url?.pathname.match(/^\/(?:\w+|i\/web)\/(?:status|article)\/(\d+)(?:\/(?:photo|video)\/\d+)?\/?$/i);
  if (!url || !/^https?:$/.test(url.protocol) || !HOST.test(url.hostname) ||
      url.username || url.password || url.port || !match) {
    throw new UrlParseError('Invalid X URL. Expected https://x.com/<username>/status/<id> or https://x.com/<username>/article/<id>');
  }
  return match[1];
}

export function buildXUrl(tweetId: string, username?: string): string {
  const user = username || 'i';
  return `https://x.com/${user}/status/${tweetId}`;
}
