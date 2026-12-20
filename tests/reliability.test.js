import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildArticle, buildFromHtml } from '../dist/builder.js';
import { extractTweetId } from '../dist/url-parser.js';
import { formatFrontmatter, writeArticle } from '../dist/writer.js';
import { draftjsToMarkdown } from '../dist/converters/draftjs-to-md.js';

const url = 'https://x.com/user/status/123';
const opts = { url, tweetId: '123', timeout: 3 };
const author = { name: 'A', screen_name: 'user' };
const block = { type: 'unstyled', text: '正文', inlineStyleRanges: [], entityRanges: [] };
function mockSources(t, tweet, html = '<article role="article">SSR</article>') {
  return t.mock.method(globalThis, 'fetch', async (input, init) => {
    assert.ok(init.signal instanceof AbortSignal);
    return input === url ? new Response(html) : Response.json({ tweet });
  });
}

test('URL checks host and complete status ID', () => {
  for (const host of ['x.com','mobile.twitter.com','fxtwitter.com','vxtwitter.com','fixupx.com']) {
    assert.equal(extractTweetId('https://' + host + '/u/status/123?s=20'), '123');
  }
  for (const invalid of [url+'abc', url.replace('x.com','otherx.com'), 'https://example.org/?u='+url, 'file://x.com/u/status/123']) {
    assert.throws(() => extractTweetId(invalid), /Invalid X URL/);
  }
});

for (const blocks of [[], [{...block,text:'  '}], [null], [{...block, text:42}], [{...block, entityRanges:'bad'}]]) {
  test('SSR survives unusable DraftJS ' + JSON.stringify(blocks), async t => {
    mockSources(t, {author, article:{content:{blocks}}});
    assert.equal((await buildArticle(opts)).body, 'SSR');
  });
}
test('prefer valid article and tolerate missing author', async t => {
  mockSources(t, {article:{content:{blocks:[block]}}});
  assert.equal((await buildArticle(opts)).body.trim(), '正文');
});
test('plain text keeps URL lines except standalone tracking URLs', async t => {
  mockSources(t, {author, text:'https://example.com docs\nhttps://t.co/abc\nhttps://example.net'}, '');
  assert.equal((await buildArticle(opts)).body, 'https://example.com docs\n\nhttps://example.net');
});
test('empty sources fail', async t => {
  mockSources(t, {author, text:'https://t.co/abc'}, '');
  await assert.rejects(buildArticle(opts), /No article content/);
  assert.throws(() => buildFromHtml('<p> </p>'), /empty/i);
});
test('HTML preserves links on unrelated domains', () => {
  const {body} = buildFromHtml('<a href="https://githubusercontent.com/foo">a</a> <a href="https://t.co/b">b</a>');
  assert.equal(body,'[a](https://githubusercontent.com/foo) b');
});
test('atomic and inline images replace placeholder text', () => {
  for (const type of ['atomic','unstyled']) {
    const blocks = [{...block,type,text:' ',entityRanges:[{key:0,offset:0,length:1}]}];
    const entityMap = {0:{type:'IMAGE',data:{src:'https://img.test/a',alt:'图'}}};
    assert.equal(draftjsToMarkdown({blocks,entityMap}).trim(),'![图](https://img.test/a)');
  }
});
test('all YAML strings round-trip quotes, newlines and backslashes', () => {
  const s = 'a"\\b\n---\nnew: value';
  const fm = formatFrontmatter({url:s,title:s,author:{name:s,handle:s,avatarUrl:s},publishedAt:s,sourceType:'stdin'});
  assert.equal(fm.split('\n').filter(l=>l==='---').length,2);
  for (const line of fm.split('\n').filter(l=>l.includes(': '))) {
    const [key,value] = line.trim().split(/: (.*)/s);
    if (!['retrieved_at','content_source'].includes(key)) assert.equal(JSON.parse(value), key==='handle'?'@'+s:s);
  }
});
async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(),'xmd-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}
test('concurrent automatic names never collide', async t => {
  const dir = await temp(t);
  const paths = await Promise.all(['a','b','c'].map(body=>writeArticle({...buildFromHtml(body),title:'same'},'123',undefined,dir)));
  assert.equal(new Set(paths).size,3);
});
test('CLI protects explicit paths and supports force', async t => {
  const dir = await temp(t);
  const run = (input,...args)=>spawnSync(process.execPath,['dist/main.js','--stdin','--no-frontmatter','-d',dir,'-o','out.md',...args],{input,encoding:'utf8'});
  assert.equal(run('first').status,0);
  assert.match(run('second').stderr,/--force/);
  assert.equal(await readFile(join(dir,'out.md'),'utf8'),'first');
  assert.equal(run('second','--force').status,0);
  assert.equal(await readFile(join(dir,'out.md'),'utf8'),'second');
  assert.notEqual(run(' ','--force').status,0);
  assert.equal(await readFile(join(dir,'out.md'),'utf8'),'second');
});

test('article fixture retains links, images and metadata', async t => {
  const fixture = new URL('./fixtures/article.json', import.meta.url);
  mockSources(t, JSON.parse(await readFile(fixture, 'utf8')));
  const article = await buildArticle(opts);
  assert.equal(article.title, '测试文章');
  assert.equal(article.author.handle, 'alice');
  assert.equal(article.body, '阅读[原文](https://example.org/)\n\n![截图](https://example.org/a.png)\n');
});

test('a timed-out SSR request still allows FixTweet', async t => {
  let requests = 0;
  const deadline = t.mock.method(AbortSignal, 'timeout', () =>
    requests++ === 1 ? AbortSignal.abort() : new AbortController().signal);
  t.mock.method(globalThis, 'fetch', async (input, {signal}) => {
    signal.throwIfAborted();
    return Response.json({tweet: {text:'fallback'}});
  });
  assert.equal((await buildArticle(opts)).body, 'fallback');
  assert.deepEqual(deadline.mock.calls.map(c => c.arguments), [[3000], [3000]]);
});

test('invalid JSON falls back to SSR', async t => {
  t.mock.method(globalThis, 'fetch', async input =>
    new Response(input === url ? '<article role="article">SSR</article>' : 'bad json'));
  assert.equal((await buildArticle(opts)).body, 'SSR');
});

test('disabled FixTweet never makes a second request', async t => {
  const request = mockSources(t, null);
  assert.equal((await buildArticle({...opts, noFxtwitter:true})).body, 'SSR');
  assert.equal(request.mock.callCount(), 1);
});

test('CLI rejects invalid timeout before fetching', () => {
  const result = spawnSync(process.execPath, ['dist/main.js','--timeout','0',url], {encoding:'utf8'});
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--timeout/);
});

test('local HTML files use numbered output names and preserve the first file', async t => {
  const dir = await temp(t);
  const file = join(dir, 'input.html');
  for (const title of ['first', 'second']) {
    await writeFile(file, '<h1>' + title + '</h1>');
    const result = spawnSync(process.execPath, [
      'dist/main.js', '--html', file, '-d', dir, '--no-frontmatter'
    ], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(await readFile(join(dir, 'x-article-stdin.md'), 'utf8'), '# first');
  assert.equal(await readFile(join(dir, 'x-article-stdin-2.md'), 'utf8'), '# second');
});

test('fullscreen article and status URLs resolve to the same ID', () => {
  const article = 'https://x.com/eladgil/article/2133665154470683001';
  const id = extractTweetId(article);
  assert.equal(id, '2133665154470683001');
  assert.equal(extractTweetId(article.replace('/article/', '/status/')), id);
  assert.equal(extractTweetId(article + '/?s=20#reading'), id);
  assert.throws(() => extractTweetId(article + 'abc'), /Invalid X URL/);
});
