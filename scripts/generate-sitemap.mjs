/**
 * Generates public/sitemap.xml, served at https://www.avo.app/docs/sitemap.xml.
 *
 * One <url> per routable docs page, derived from the files in pages/ (same
 * discovery rules as scripts/generate-llms.mjs). URLs are absolute because the
 * docs are served under /docs on www.avo.app (basePath in next.config.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES_DIR = path.join(ROOT, 'pages');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DOCS_BASE = 'https://www.avo.app/docs'; // basePath in next.config.mjs

/** Every routable .md/.mdx file under pages/ (skips _meta, _app, api/). */
export function findContentFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'api') continue;
      findContentFiles(full, acc);
    } else if (/\.mdx?$/.test(entry.name) && !entry.name.startsWith('_')) {
      acc.push(full);
    }
  }
  return acc;
}

/** pages/foo/bar.mdx -> "foo/bar"; pages/foo/index.mdx -> "foo"; pages/index.mdx -> "". */
export function fileToSlug(file, pagesDir = PAGES_DIR) {
  const rel = path.relative(pagesDir, file).replace(/\\/g, '/');
  return rel.replace(/\.mdx?$/, '').replace(/\/index$/, '').replace(/^index$/, '');
}

export function slugToUrl(slug) {
  return slug === '' ? DOCS_BASE : `${DOCS_BASE}/${slug.split('/').map(encodeURIComponent).join('/')}`;
}

const escapeXml = (s) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/**
 * Exact (non-wildcard) redirect sources from next.config.mjs, as slugs. A page
 * file can still exist behind a redirect, but visitors never see it, so it
 * does not belong in the sitemap.
 */
export function loadRedirectSourceSlugs() {
  const cfg = fs.readFileSync(path.join(ROOT, 'next.config.mjs'), 'utf8');
  const m = cfg.match(/const redirects\s*=\s*(\[[\s\S]*?\]);/);
  if (!m) throw new Error('could not find the redirects array in next.config.mjs');
  const arr = new Function(`return (${m[1]});`)();
  return new Set(
    arr
      .filter(
        (r) =>
          r &&
          typeof r.source === 'string' &&
          r.basePath !== false && // site-root redirects, not under /docs
          !/[:*]/.test(r.source),
      )
      .map((r) => r.source.replace(/^\/|\/$/g, ''))
      .filter((slug) => slug !== ''),
  );
}

export function buildSitemap(slugs, redirected = new Set()) {
  const urls = [...new Set(slugs)]
    .filter((s) => !redirected.has(s))
    .sort()
    .map(slugToUrl);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`).join('\n')}
</urlset>
`;
}

function main() {
  const slugs = findContentFiles(PAGES_DIR).map((f) => fileToSlug(f));
  let redirected = new Set();
  try {
    redirected = loadRedirectSourceSlugs();
  } catch (err) {
    console.warn(`[generate-sitemap] could not read redirects, not excluding any page: ${err.message}`);
  }
  const xml = buildSitemap(slugs, redirected);
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), xml, 'utf8');
  console.log(
    `[generate-sitemap] wrote ${(xml.match(/<loc>/g) || []).length} URLs to public/sitemap.xml`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
