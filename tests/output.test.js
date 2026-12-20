import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { localizeImages } from '../dist/images.js';
import { serializeArticle } from '../dist/writer.js';

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'xmd-output-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function run(...args) {
  return spawnSync(process.execPath, ['dist/main.js', '--stdin', ...args], {
    input: '<h1>标题</h1><p>正文</p>', encoding: 'utf8',
  });
}

test('stdout is pure Markdown and creates no note', async t => {
  const dir = await temp(t);
  const result = run('--stdout', '--no-frontmatter', '-d', dir, '-v');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '# 标题\n\n正文');
  assert.deepEqual(await readdir(dir), []);
  assert.match(run('--stdout', '-o', 'note.md').stderr, /cannot be combined/);
});

test('Obsidian properties are flat and title is visible', () => {
  const article = { title: 'A', author: {name:'Alice',handle:'a'}, body:'Body', url:'url', sourceType:'stdin' };
  const note = serializeArticle(article, true, true);
  assert.match(note, /tags:\n  - x-article\nauthor: "Alice"\nhandle: "@a"/);
  assert.ok(note.endsWith('---\n# A\n\nBody'));
  assert.equal(serializeArticle(article, false, true), '# A\n\nBody');
});

test('deduplicate images, skip code examples, preserve titles and embed in Obsidian', async t => {
  const dir = await temp(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response('bytes', {headers:{'Content-Type':'image/png'}}));
  const example = '```md\n![code](https://example.org/code)\n```';
  const body = '![a](https://example.org/a "title") ![b](https://example.org/a)\n' + example;
  const md = await localizeImages(body, dir, {timeout:1});
  assert.equal(fetch.mock.callCount(), 1);
  const [name] = await readdir(join(dir, 'assets'));
  assert.match(name, /^[a-f0-9]+\.png$/);
  assert.equal(await readFile(join(dir, 'assets', name), 'utf8'), 'bytes');
  assert.equal(md, body.replaceAll('https://example.org/a', 'assets/' + name));
  const wiki = await localizeImages(body, dir, {timeout:1, obsidian:true});
  assert.equal(wiki, `![[assets/${name}]] ![[assets/${name}]]\n${example}`);
  assert.equal((await readdir(join(dir, 'assets'))).length, 1);
});

test('failed or non-image responses keep the remote link', async t => {
  const dir = await temp(t);
  const warn = t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async url => url.endsWith('/a')
    ? new Response('bad', {status:404}) : new Response('html'));
  const body = '![](https://example.org/a) ![](https://example.org/b)';
  assert.equal(await localizeImages(body, dir, {timeout:1}), body);
  assert.equal(warn.mock.callCount(), 2);
  assert.deepEqual(await readdir(dir), []);
});
