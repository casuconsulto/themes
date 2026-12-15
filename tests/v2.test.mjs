// v2.test.mjs — themes v2 slice 1 (SPEC-V2.md): manifest agrees
// with the v1 catalogue builder, router serves manifest + per-theme
// css (unhashed short cache, hashed immutable), v1 routes untouched.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { route } from '../api/router.js';
import { buildCatalogue, ORDER } from '../selector/catalogue.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = 'public, s-maxage=300, stale-while-revalidate=86400';
const SHORT =
  'public, max-age=300, s-maxage=300, stale-while-revalidate=86400';
const IMMUTABLE = 'public, max-age=31536000, immutable';

const manifest = JSON.parse(
  readFileSync(join(ROOT, 'v2', 'manifest.json'), 'utf8'));

function catalogue() {
  const definitions = readdirSync(join(ROOT, 'themes'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(
      readFileSync(join(ROOT, 'themes', f), 'utf8')));
  return buildCatalogue(definitions);
}

test('manifest: 24 themes, canonical ORDER, catalogue fonts', () => {
  assert.equal(manifest.v, 2);
  assert.equal(manifest.themes.length, 24);
  assert.deepEqual(manifest.order, ORDER);
  assert.deepEqual(manifest.themes.map((t) => t.id), ORDER);
  assert.deepEqual(manifest.fonts.map((f) => f.slug),
    catalogue().fonts);
});

test('manifest entries agree with the v1 catalogue per theme', () => {
  const byId = new Map(catalogue().themes.map((t) => [t.id, t]));
  for (const entry of manifest.themes) {
    const cat = byId.get(entry.id);
    assert.ok(cat, entry.id);
    for (const field of ['name', 'description', 'origin', 'scheme',
      'font', 'defaultPalette']) {
      assert.deepEqual(entry[field], cat[field],
        `${entry.id}.${field}`);
    }
    assert.deepEqual(entry.swatches, cat.swatches, entry.id);
    assert.deepEqual(entry.palettes, cat.palettes, entry.id);
    assert.deepEqual(entry.enter, cat.enter, entry.id);
    assert.match(entry.css,
      new RegExp(`^/v2/themes/${entry.id}/style\\.[0-9a-f]{12}\\.css$`));
    assert.ok(entry.bytes > 0, entry.id);
  }
  assert.equal(
    manifest.themes.find((t) => t.id === 'hub').material, 'living');
});

test('GET /v2/manifest.json: served, s-maxage+swr, cors open', () => {
  const out = route('/v2/manifest.json', ROOT);
  assert.equal(out.status, 200);
  assert.match(out.contentType, /application\/json/);
  assert.equal(out.headers['Cache-Control'], CACHE);
  assert.equal(out.headers['Access-Control-Allow-Origin'], '*');
  assert.deepEqual(JSON.parse(out.body), manifest);
});

test('GET /v2/themes/<id>/style.css: unhashed alias, short cache', () => {
  for (const entry of manifest.themes) {
    const out = route(`/v2/themes/${entry.id}/style.css`, ROOT);
    assert.equal(out.status, 200, entry.id);
    assert.match(out.contentType, /text\/css/);
    assert.equal(out.headers['Cache-Control'], SHORT, entry.id);
    assert.equal(Buffer.byteLength(out.body), entry.bytes, entry.id);
    assert.ok(out.body.includes(`data-theme="${entry.id}"`), entry.id);
  }
});

test('GET hashed css from manifest: immutable, same bytes', () => {
  for (const entry of manifest.themes) {
    const out = route(entry.css, ROOT);
    assert.equal(out.status, 200, entry.css);
    assert.equal(out.headers['Cache-Control'], IMMUTABLE, entry.css);
    assert.equal(out.headers['Access-Control-Allow-Origin'], '*');
    const unhashed = route(`/v2/themes/${entry.id}/style.css`, ROOT);
    assert.equal(out.body, unhashed.body, entry.id);
  }
});

test('v2 404s: wrong hash, unknown theme, unknown v2 route', () => {
  const wrong = route(
    '/v2/themes/synthwave/style.000000000000.css', ROOT);
  assert.equal(wrong.status, 404);
  assert.match(JSON.parse(wrong.body).current,
    /^\/v2\/themes\/synthwave\/style\.[0-9a-f]{12}\.css$/);
  assert.equal(route('/v2/themes/nope/style.css', ROOT).status, 404);
  assert.equal(route('/v2/selector.js', ROOT).status, 404);
  assert.equal(route('/v2', ROOT).status, 404);
  assert.equal(
    route('/v2/themes/hub/style.css/extra', ROOT).status, 404);
  assert.equal(
    route('/v2/themes/%2e%2e/style.css', ROOT).status, 404);
});

test('v1 routes untouched by v2', () => {
  assert.equal(route('/selector.js', ROOT).status, 200);
  assert.equal(route('/v1/catalogue.json', ROOT).status, 200);
  assert.equal(route('/catalogue.json', ROOT).status, 200);
  const unknown = route('/v99/selector.js', ROOT);
  assert.equal(unknown.status, 404);
  assert.equal(JSON.parse(unknown.body).current, 1);
});

test('vercel.json: v2 rewrite, includeFiles, static-path headers', () => {
  const cfg = JSON.parse(
    readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  assert.ok(cfg.rewrites.some(
    (r) => r.source === '/v2/:path*'
      && r.destination === '/api/router'));
  assert.ok(cfg.rewrites.some((r) => r.source === '/v1/:path*'));
  assert.match(
    cfg.functions['api/router.js'].includeFiles, /v2/);
  // manifest + unhashed style.css exist on disk and vercel serves
  // static files before rewrites, so their spec headers are pinned
  // in vercel.json with values identical to the router's.
  const headerFor = (source) => cfg.headers
    .find((h) => h.source === source).headers
    .find((h) => h.key === 'Cache-Control').value;
  assert.equal(headerFor('/v2/manifest.json'), CACHE);
  assert.equal(headerFor('/v2/themes/:id/style.css'), SHORT);
});
