import type { DraftJSContent, DraftJSEntity, FixTweetTweet } from '../types/api.js';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validRanges(value: unknown, field: 'style' | 'key', size: number) {
  return Array.isArray(value) && value.every(r =>
    record(r) && typeof r.offset === 'number' && Number.isInteger(r.offset) && r.offset >= 0 &&
    typeof r.length === 'number' && Number.isInteger(r.length) && r.length > 0 &&
    r.offset + r.length <= size &&
    (field === 'style' ? typeof r.style === 'string' : Number.isInteger(r.key))
  );
}

function parseContent(value: unknown): DraftJSContent | undefined {
  if (!record(value) || !Array.isArray(value.blocks)) return;
  const raw = value.entityMap ?? {};
  if (!Array.isArray(raw) && !record(raw)) return;
  const entityMap: Record<string, DraftJSEntity> = {};
  for (const [index, entry] of Object.entries(raw)) {
    // Numeric keys are authoritative even when the array is shuffled.
    const entity = Array.isArray(raw) && record(entry) && 'value' in entry ? entry.value : entry;
    if (!record(entity) || typeof entity.type !== 'string' || !record(entity.data)) return;
    const key = Array.isArray(raw) && record(entry) && /^\d+$/.test(String(entry.key))
      ? String(entry.key) : index;
    if (Object.hasOwn(entityMap, key)) return;
    entityMap[key] = { type: entity.type, data: entity.data };
  }
  for (const b of value.blocks) {
    if (!record(b) || typeof b.text !== 'string' || typeof b.type !== 'string') return;
    if (b.depth !== undefined && (typeof b.depth !== 'number' ||
        !Number.isInteger(b.depth) || b.depth < 0 || b.depth > 100)) return;
    if (!validRanges(b.inlineStyleRanges, 'style', [...b.text].length) ||
        !validRanges(b.entityRanges, 'key', [...b.text].length)) return;
    if (!Array.isArray(b.entityRanges) || b.entityRanges.some(r => !Object.hasOwn(entityMap, r.key))) return;
  }
  return { blocks: value.blocks, entityMap };
}

function parseMedia(article: Record<string, unknown>) {
  const media = new Map<string, { url: string; video: boolean }>();
  if (!Array.isArray(article.media_entities)) return media;
  for (const item of article.media_entities) {
    const info = item?.media_info;
    if (!info || typeof item.media_id !== 'string') continue;
    if (typeof info.original_img_url === 'string') {
      media.set(item.media_id, { url: info.original_img_url, video: false });
    } else if (Array.isArray(info.variants)) {
      let rate = -1;
      for (const variant of info.variants) {
        if (variant?.content_type !== 'video/mp4' || typeof variant.url !== 'string') continue;
        const bitrate = typeof variant.bit_rate === 'number' ? variant.bit_rate : 0;
        if (bitrate <= rate) continue;
        rate = bitrate;
        media.set(item.media_id, { url: variant.url, video: true });
      }
    }
  }
  return media;
}

export function parseTweet(json: unknown): FixTweetTweet {
  if (!record(json) || !record(json.tweet)) throw new Error('Invalid FixTweet response');
  const { author, date, text, article } = json.tweet;
  const content = record(article) ? parseContent(article.content) : undefined;
  const published = record(article) ? article.created_at : undefined;
  return {
    text: typeof text === 'string' ? text : '',
    date: typeof published === 'string' ? published : typeof date === 'string' ? date :
      typeof json.tweet.created_at === 'string' ? json.tweet.created_at : undefined,
    author: record(author) && typeof author.name === 'string' && typeof author.screen_name === 'string'
      ? { name: author.name, screen_name: author.screen_name,
          avatar_url: typeof author.avatar_url === 'string' ? author.avatar_url : undefined }
      : undefined,
    article: record(article) && content
      ? { title: typeof article.title === 'string' ? article.title : undefined,
          content: { ...content, media: parseMedia(article) } }
      : undefined,
  };
}
