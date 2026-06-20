import { UrlParseError } from './types/errors.js';

const TWEET_ID_RE = /(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com)\/\w+\/status\/(\d+)/i;

export function extractTweetId(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const match = trimmed.match(TWEET_ID_RE);
  if (!match?.[1]) {
    throw new UrlParseError(
      `Invalid X URL. Expected format: https://x.com/<username>/status/<id>\nGot: ${trimmed}`
    );
  }
  return match[1];
}

export function buildXUrl(tweetId: string, username?: string): string {
  const user = username || 'i';
  return `https://x.com/${user}/status/${tweetId}`;
}
