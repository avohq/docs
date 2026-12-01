// Checks the sitemap builder. Run with `yarn test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSitemap, fileToSlug, loadRedirectSourceSlugs, slugToUrl } from './generate-sitemap.mjs';

test('slugs map to absolute www.avo.app/docs URLs', () => {
  assert.equal(slugToUrl(''), 'https://www.avo.app/docs');
  assert.equal(slugToUrl('data-design/events'), 'https://www.avo.app/docs/data-design/events');
});

test('file paths map to slugs, index files collapse to their folder', () => {
  const dir = '/x/pages';
  assert.equal(fileToSlug('/x/pages/index.mdx', dir), '');
  assert.equal(fileToSlug('/x/pages/a/index.mdx', dir), 'a');
  assert.equal(fileToSlug('/x/pages/a/b.mdx', dir), 'a/b');
});

test('sitemap is valid, sorted, deduplicated and encoded', () => {
  const xml = buildSitemap(['b', 'a', 'a', '', 'q&a']);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, [
    'https://www.avo.app/docs',
    'https://www.avo.app/docs/a',
    'https://www.avo.app/docs/b',
    'https://www.avo.app/docs/q%26a',
  ]);
});

test('pages behind a redirect are left out', () => {
  const xml = buildSitemap(['a', 'b'], new Set(['b']));
  assert.ok(xml.includes('/docs/a</loc>'));
  assert.ok(!xml.includes('/docs/b</loc>'));
});

test('redirect sources never remove the docs homepage', () => {
  const sources = loadRedirectSourceSlugs();
  assert.ok(sources instanceof Set);
  assert.ok(!sources.has(''));
  assert.ok(buildSitemap([''], sources).includes('<loc>https://www.avo.app/docs</loc>'));
});
