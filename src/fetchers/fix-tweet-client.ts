import type { FixTweetTweet } from '../types/api.js';
import { parseTweet } from '../parsers/fix-tweet.js';

const FX_TWITTER_API = 'https://api.fxtwitter.com/status';

export async function fetchFixTweet(tweetId: string, timeout = 15): Promise<FixTweetTweet | null> {
  const res = await fetch(`${FX_TWITTER_API}/${tweetId}`, {
    signal: AbortSignal.timeout(timeout * 1000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`FixTweet API returned ${res.status}: ${res.statusText}`);

  const json: unknown = await res.json();
  return parseTweet(json);
}
