// Bewaakt dat de app ook zonder internet volledig is en overal dezelfde versies laadt
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const files = [...read('sw.js').match(/const APP_FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

test('elk bronbestand staat in de offline lijst', () => {
  const sources = readdirSync(new URL('src/', root), { recursive: true })
    .map(f => `src/${f.replaceAll('\\', '/')}`).filter(f => f.endsWith('.js'));
  assert.deepEqual(sources.filter(f => !files.includes(f)), []);
});

test('de offline lijst bevat geen onbestaande bestanden', () => {
  assert.deepEqual(files.filter(f => !f.startsWith('https:') && !existsSync(new URL(f, root))), []);
});

test('externe scripts hebben een vaste versie, een controlegetal en staan in de offline lijst', () => {
  const scripts = [...read('index.html').matchAll(/<script src="(https:[^"]+)"([^>]*)>/g)];
  assert.ok(scripts.length > 0);
  for (const [, url, attributes] of scripts) {
    assert.match(url, /@\d+\.\d+\.\d+\//);
    assert.match(attributes, /integrity="sha384-/);
    assert.ok(files.includes(url), url);
  }
});
