import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildArticle } from '../dist/builder.js';
import { draftjsToMarkdown } from '../dist/converters/draftjs-to-md.js';

const samples = JSON.parse(await readFile(new URL('./fixtures/public-articles.json', import.meta.url)));
const block = (type, text, depth = 0) => ({ type, text, depth, inlineStyleRanges: [], entityRanges: [] });

// Replay the original entity order without redistributing the source articles.
function synthetic(sample) {
  const media_entities = [];
  const blocks = sample.types.map((type, key) => ({
    ...block(type === 'LINK' ? 'unstyled' : 'atomic', type === 'LINK' ? 'x' : ' '),
    entityRanges: [{ offset: 0, length: 1, key }],
  }));
  const entityMap = sample.order.map(key => {
    const type = sample.types[key];
    const data = {};
    if (type === 'LINK') data.url = 'https://example.org/' + key;
    if (type === 'MARKDOWN') data.markdown = '```\nexample ' + key + '\n```';
    if (type === 'MEDIA') {
      const mediaId = String(key);
      data.mediaItems = [{ mediaId }];
      const url = 'https://example.org/media/' + key;
      const media_info = sample.video.includes(key)
        ? { variants: [{ content_type: 'video/mp4', url, bit_rate: 2 },
                       { content_type: 'video/mp4', url: 'low', bit_rate: 1 }] }
        : { original_img_url: url };
      media_entities.push({ media_id: mediaId, media_info });
    }
    return { key: String(key), value: { type, data } };
  });
  return { tweet: { article: { content: { blocks, entityMap }, media_entities } } };
}

for (const sample of samples) {
  test('entity order, media and embedded Markdown ' + sample.id, async t => {
    const dir = process.env.XMD_FIXTURES;
    const response = dir ? JSON.parse(await readFile(join(dir, sample.id + '.json'))) : synthetic(sample);
    const article = response.tweet.article;
    const { blocks, entityMap } = article.content;
    if (dir) assert.equal(blocks.length, sample.blocks);
    const request = t.mock.method(globalThis, 'fetch', async () => Response.json(response));
    const { body, sourceType, publishedAt } = await buildArticle({ url: sample.url, tweetId: sample.id });
    assert.equal(request.mock.callCount(), 1);
    assert.equal(sourceType, 'fxtwitter_article');
    assert.equal(publishedAt, article.created_at);
    let cursor = 0;
    const types = [];
    for (const b of blocks) {
      for (const r of b.entityRanges) {
        const { type, data } = entityMap.find(e => Number(e.key) === r.key).value;
        types.push(type);
        let expected;
        if (type === 'LINK') expected = '](' + data.url.replace(/[()]/g, '\\$&') + ')';
        if (type === 'DIVIDER') expected = '---\n';
        if (type === 'MARKDOWN') expected = data.markdown.trimEnd();
        if (type === 'MEDIA') {
          const id = data.mediaItems[0].mediaId;
          const info = article.media_entities.find(m => m.media_id === id).media_info;
          expected = info.original_img_url ? '![](' + info.original_img_url + ')'
            : '[Video](' + info.variants.filter(v => v.content_type === 'video/mp4')
              .sort((a,b) => b.bit_rate - a.bit_rate)[0].url + ')';
        }
        const index = body.indexOf(expected, cursor);
        assert.ok(index >= 0, 'wrong or missing ' + type + ' at key ' + r.key);
        if (type === 'LINK') {
          const label = [...b.text].slice(r.offset, r.offset + r.length).join('');
          const rendered = body.slice(cursor, index).split('[').at(-1);
          const normalize = s => s.replace(/<\/?(?:em|strong|u|del)>/g, '').replace(/[\\*_~`]/g, '');
          assert.equal(normalize(rendered), normalize(label));
        }
        cursor = index + expected.length;
      }
    }
    assert.deepEqual(types, sample.types);
  });
}

test('paragraphs, nested numbering and code fences', () => {
  const blocks = [block('unstyled','a'), block('unstyled','b'), block('ordered-list-item','one'),
    block('unordered-list-item','nested',1), block('ordered-list-item','two'),
    ...['a', '', '', '```'].map(s => block('code-block',s))];
  assert.equal(draftjsToMarkdown({blocks}), 'a\n\nb\n\n1. one\n   - nested\n2. two\n\n````\na\n\n\n```\n````\n');
});

test('mixed-case crossing styles and Unicode offsets', () => {
  const b = block('unstyled','🙂abc');
  b.inlineStyleRanges = [{style:'Bold',offset:1,length:2},{style:'Italic',offset:2,length:2}];
  assert.equal(draftjsToMarkdown({blocks:[b]}),
    '🙂<strong>a</strong><strong><em>b</em></strong><em>c</em>\n');
});
