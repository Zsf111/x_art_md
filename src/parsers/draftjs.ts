import type { DraftJSBlock, DraftJSContent } from '../types/api.js';
import type { ArticleDocument, Inline } from '../types/document.js';

function image(data?: Record<string, unknown>): Inline[] {
  const url = data?.src || data?.url;
  return typeof url === 'string' && url.trim()
    ? [{ kind: 'image', url, alt: typeof data?.alt === 'string' ? data.alt : '' }] : [];
}

// Split at style boundaries so crossing ranges never create crossing tags.
function inline(block: DraftJSBlock, content: DraftJSContent): Inline[] {
  const chars = [...block.text];
  const ranges = block.inlineStyleRanges;
  function span(start: number, end: number): Inline[] {
    const boundaries = ranges.flatMap(r => [r.offset, r.offset + r.length])
      .filter(n => n > start && n < end);
    const points = [...new Set([start, ...boundaries, end])].sort((a, b) => a - b);
    return points.slice(1).map((stop, i) => ({
      kind: 'text',
      text: chars.slice(points[i], stop).join(''),
      styles: ranges.filter(r => r.offset <= points[i] && r.offset + r.length >= stop)
        .map(r => r.style.toUpperCase()),
    }));
  }
  const nodes: Inline[] = [];
  let cursor = 0;
  for (const r of [...block.entityRanges].sort((a, b) => a.offset - b.offset)) {
    const entity = content.entityMap?.[r.key];
    if (!entity || r.offset < cursor) continue;
    nodes.push(...span(cursor, r.offset));
    cursor = r.offset + r.length;
    const children = span(r.offset, cursor);
    const { type, data } = entity;
    if (type === 'LINK' && typeof data.url === 'string' && data.url) {
      nodes.push({ kind: 'link', url: data.url, children });
    } else if (type === 'IMAGE' && image(data).length) {
      nodes.push(...image(data));
    } else if (type === 'MEDIA' && Array.isArray(data.mediaItems)) {
      for (const item of data.mediaItems) {
        const media = content.media?.get(item?.mediaId);
        if (!media) continue;
        nodes.push(media.video
          ? { kind: 'link', url: media.url, children: [{ kind: 'text', text: 'Video', styles: [] }] }
          : { kind: 'image', url: media.url, alt: '' });
      }
    } else nodes.push(...children);
  }
  return nodes.concat(span(cursor, chars.length));
}

const headings = ['header-one','header-two','header-three','header-four','header-five','header-six'];

export function parseDraft(content: DraftJSContent): ArticleDocument {
  const result: ArticleDocument = [];
  for (const block of content.blocks) {
    if (block.type === 'code-block') {
      const prev = result.at(-1);
      if (prev?.kind === 'code') prev.text += '\n' + block.text;
      else result.push({ kind: 'code', text: block.text });
      continue;
    }
    if (block.type === 'atomic') {
      const entity = content.entityMap?.[block.entityRanges[0]?.key];
      if (entity?.type === 'DIVIDER') {
        result.push({ kind: 'divider' });
        continue;
      }
      if (entity?.type === 'MARKDOWN' && typeof entity.data.markdown === 'string') {
        result.push({ kind: 'markdown', text: entity.data.markdown });
        continue;
      }
    }
    const direct = block.type === 'atomic' ? image(block.data) : [];
    const children = direct.length ? direct : inline(block, content);
    const level = headings.indexOf(block.type) + 1;
    if (level) result.push({ kind: 'heading', level, children });
    else if (block.type === 'ordered-list-item' || block.type === 'unordered-list-item') {
      result.push({ kind: 'list', ordered: block.type === 'ordered-list-item', depth: block.depth ?? 0, children });
    } else result.push({ kind: block.type === 'blockquote' ? 'quote' : 'paragraph', children });
  }
  return result;
}
