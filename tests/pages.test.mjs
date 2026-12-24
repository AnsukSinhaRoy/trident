import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = name => readFileSync(new URL(name, dist), 'utf8');
const names = readdirSync(dist).filter(name => name.endsWith('.html'));
const pages = Object.fromEntries(names.map(name => [name, read(name)]));
const ids = html => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));

test('every local link, anchor, script and stylesheet exists', () => {
  for (const [name, html] of Object.entries(pages)) {
    for (const [, target] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:)/.test(target)) continue;
      const [path, hash] = target.replaceAll('&amp;', '&').split('#');
      const file = path.split('?')[0].replace(/^\.?\//, '') || (path === '' ? name : 'index.html');
      assert.ok(existsSync(new URL(file, dist)), `${name} links to missing ${target}`);
      if (hash && file.endsWith('.html')) assert.ok(ids(pages[file]).has(hash), `${name} links to missing anchor ${target}`);
    }
  }
});

test('ids are unique and labels point at something', () => {
  for (const [name, html] of Object.entries(pages)) {
    const all = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(all).size, all.length, `${name} repeats an id`);
    for (const [, refs] of html.matchAll(/\s(?:for|aria-labelledby|aria-describedby|aria-controls)="([^"]+)"/g))
      for (const id of refs.split(' ')) assert.ok(ids(html).has(id), `${name} refers to missing #${id}`);
  }
});

test('pages follow the content policy: no inline scripts or handlers', () => {
  for (const [name, html] of Object.entries(pages)) {
    for (const [, attributes, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
      assert.ok(/\ssrc=/.test(attributes) && !body.trim(), `${name} has an inline script`);
    assert.doesNotMatch(html, /\son[a-z]+="/, `${name} has an inline handler`);
  }
});

test('preloaded modules are exactly the ones each page imports', () => {
  const imports = file => [...read(file).matchAll(/(?:from|import) '\.\/([\w.-]+)'/g)].map(m => m[1]);
  for (const [name, html] of Object.entries(pages)) {
    const entries = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m => m[1]);
    const needed = new Set(), visit = file => { for (const next of imports(file)) if (!needed.has(next)) { needed.add(next); visit(next); } };
    entries.forEach(visit);
    const preloaded = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual([...preloaded].sort(), [...needed].filter(file => !entries.includes(file)).sort(), name);
  }
});

test('every public page can be shared and described', () => {
  for (const [name, html] of Object.entries(pages)) {
    assert.match(html, /<html lang="en">/, name);
    assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1, `${name} needs one h1`);
    if (name === '404.html') continue;
    for (const tag of ['name="description"', 'rel="canonical"', 'property="og:title"', 'property="og:description"', 'property="og:image"'])
      assert.ok(html.includes(tag), `${name} lacks ${tag}`);
  }
  assert.deepEqual([...readFileSync(new URL('social-card.png', dist)).subarray(16, 24)], [0, 0, 4, 176, 0, 0, 2, 118]);
});
