import type { FixTweetResponse, FixTweetTweet } from '../types/api.js';

const FX_TWITTER_API = 'https://api.fxtwitter.com/status';

export async function fetchFixTweet(tweetId: string): Promise<FixTweetTweet | null> {
  const url = `${FX_TWITTER_API}/${tweetId}`;
  const res = await fetch(url);

  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`FixTweet API returned ${res.status}: ${res.statusText}`);
  }

  const json: FixTweetResponse = await res.json();
  return json.tweet ?? null;
}
