import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'xmd-cli-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const vault = join(root, 'My Vault');
  const mock = join(root, 'mock.mjs');
  await writeFile(mock, `
    global.fetch = async url => url.includes('api.fxtwitter.com')
      ? Response.json({tweet:{article:{title:'Sample',content:{blocks:[
          {type:'atomic',text:' ',entityRanges:[],inlineStyleRanges:[],data:{url:'https://example.org/img'}}
        ]}}}})
      : new Response('image', {headers:{'Content-Type':'image/png'}});
  `);
  await writeFile(join(root, 'pbpaste'), '#!/bin/sh\necho "https://x.com/u/article/123"\n', {mode:0o755});
  const run = (args, input = '') => spawnSync(process.execPath, ['--import', mock, 'dist/main.js', ...args], {
    encoding:'utf8', input, env:{...process.env, XDG_CONFIG_HOME:root, PATH:root + ':' + process.env.PATH},
  });
  const result = run(['config','set','vault',vault]);
  assert.equal(result.status, 0, result.stderr);
  return {run,vault,root};
}

test('vault alone enables clip with offline images', {skip:process.platform !== 'darwin'}, async t => {
  const {run,vault} = await setup(t);
  const result = run(['clip']);
  assert.equal(result.status, 0, result.stderr);
  const note = await readFile(join(vault,'sample.md'),'utf8');
  const [image] = await readdir(join(vault,'assets'));
  assert.ok(note.includes('![[assets/' + image + ']]'));
  assert.match(note,/x-article/);
});

test('config overrides and reset', async t => {
  const {run,vault} = await setup(t);
  assert.equal(run(['config','set','download-images','no']).status, 1);
  assert.equal(run(['config','set','download-images','false']).status, 0);
  assert.match(run(['config']).stdout,/download-images: false/);
  const result = run(['https://x.com/u/status/123','--no-obsidian']);
  assert.equal(result.status,0,result.stderr);
  assert.match(await readFile(join(vault,'sample.md'),'utf8'),/!\[\]\(https:\/\/example.org\/img\)/);
  assert.match(run(['config','unset','download-images']).stdout,/download-images: true/);
  assert.match(run(['config','unset','vault']).stdout,/vault: \(not set\)/);
});

test('batch deduplicates, continues after errors and supports file or stdin', async t => {
  const {run,root,vault} = await setup(t);
  const list = join(root,'urls.txt');
  await writeFile(list, '# x\nhttps://x.com/u/article/123\ninvalid\nhttps://x.com/u/status/123\nhttps://x.com/u/status/456');
  const result = run(['batch',list,'--no-download-images']);
  assert.equal(result.status,1);
  assert.match(result.stderr,/Saved: 2, skipped: 1, failed: 1/);
  assert.deepEqual((await readdir(vault)).sort(),['sample-2.md','sample.md']);
  const piped = run(['batch','-','-d',root], 'https://x.com/u/status/789');
  assert.equal(piped.status,0,piped.stderr);
  assert.match(await readFile(join(root,'sample.md'),'utf8'),/!\[\[assets\//);
});
