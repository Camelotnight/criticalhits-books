// Run with: node worker/test.mjs
// Stubs the upstream (GitHub Pages) and checks what the Worker sends back.
import assert from 'node:assert/strict';
import worker, { wantsMarkdown } from './src/index.js';

const pages = {
  '/': '<html>home</html>',
  '/index.md': '# Home',
  '/book/': '<html>book</html>',
  '/book/index.md': '# The book',
  '/404.html': '<html>404</html>',
  '/404.md': '# Not found',
  '/images/cover.jpg': 'JPEG',
};
const seen = [];
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : input);
  seen.push(url.pathname);
  const body = pages[url.pathname];
  if (body === undefined) return new Response('nope', { status: 404, headers: { 'Content-Type': 'text/html' } });
  const type = url.pathname.endsWith('.md') ? 'text/markdown; charset=utf-8' : 'text/html; charset=utf-8';
  return new Response(body, { status: 200, headers: { 'Content-Type': type, 'Last-Modified': 'Sun, 06 Dec 2026 17:00:48 GMT' } });
};

const get = (path, accept, method = 'GET') =>
  worker.fetch(new Request('https://books.criticalhits.net' + path, { method, headers: accept ? { Accept: accept } : {} }));

// Accept parsing.
assert.equal(wantsMarkdown('text/markdown'), true);
assert.equal(wantsMarkdown('text/markdown, text/html;q=0.9'), true);
assert.equal(wantsMarkdown('text/html, text/markdown;q=0.5'), false);
assert.equal(wantsMarkdown('text/markdown;q=0'), false);
assert.equal(wantsMarkdown('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'), false);
assert.equal(wantsMarkdown('*/*'), false);
assert.equal(wantsMarkdown(null), false);

// Agent asking for Markdown gets the twin.
let r = await get('/book/', 'text/markdown');
assert.equal(r.status, 200);
assert.match(r.headers.get('Content-Type'), /^text\/markdown/);
assert.equal(r.headers.get('Vary'), 'Accept');
assert.equal(await r.text(), '# The book');
assert.ok(Number(r.headers.get('X-Markdown-Tokens')) > 0);

r = await get('/', 'text/markdown');
assert.equal(await r.text(), '# Home');

// No trailing slash still finds the twin.
r = await get('/book', 'text/markdown');
assert.equal(await r.text(), '# The book');

// HEAD gets headers, no body.
r = await get('/book/', 'text/markdown', 'HEAD');
assert.match(r.headers.get('Content-Type'), /^text\/markdown/);
assert.equal(await r.text(), '');

// Browsers get HTML, with Vary: Accept added.
r = await get('/book/', 'text/html,application/xhtml+xml,*/*;q=0.8');
assert.match(r.headers.get('Content-Type'), /^text\/html/);
assert.equal(r.headers.get('Vary'), 'Accept');
assert.equal(await r.text(), '<html>book</html>');

// A page with no twin falls back to the normal response.
r = await get('/missing/', 'text/markdown');
assert.equal(r.status, 404);
assert.match(r.headers.get('Content-Type'), /^text\/html/);

// Assets pass through untouched, with no twin lookup.
seen.length = 0;
r = await get('/images/cover.jpg', 'text/markdown');
assert.equal(await r.text(), 'JPEG');
assert.deepEqual(seen, ['/images/cover.jpg']);
assert.equal(r.headers.get('Vary'), null);

// Direct .md requests are left alone.
r = await get('/book/index.md', 'text/markdown');
assert.equal(await r.text(), '# The book');

console.log('All worker tests passed.');
