// Markdown content negotiation for books.criticalhits.net.
//
// GitHub Pages serves static files and cannot read request headers, so this
// Worker sits in front of it. When a request prefers Markdown
// (Accept: text/markdown), it answers with the page's Markdown twin, which the
// build already writes next to every page (/book/ -> /book/index.md).
// Everything else passes straight through to GitHub Pages, untouched except
// for `Vary: Accept` on pages that have a twin, so caches keep the two apart.

const MD_TYPE = 'text/markdown; charset=utf-8';

// Paths that are already a file with an extension (other than .html) never
// have a Markdown twin: images, fonts, audio, .md, .txt, .xml and so on.
function twinCandidates(pathname) {
  if (pathname.endsWith('/')) return [pathname + 'index.md'];
  if (pathname.endsWith('.html')) return [pathname.slice(0, -5) + '.md'];
  const last = pathname.slice(pathname.lastIndexOf('/') + 1);
  if (last.includes('.')) return [];
  // "/book" (no trailing slash): GitHub Pages would redirect to "/book/".
  return [pathname + '/index.md', pathname + '.md'];
}

// Quality value the Accept header gives a media type, or 0 when absent.
// Wildcards count, so "*/*" alone gives both types the same weight.
function quality(accept, type) {
  const [major] = type.split('/');
  let best = 0;
  let bestSpecificity = -1;
  for (const part of accept.split(',')) {
    const [range, ...params] = part.trim().toLowerCase().split(';');
    const r = range.trim();
    let specificity = -1;
    if (r === type) specificity = 2;
    else if (r === major + '/*') specificity = 1;
    else if (r === '*/*') specificity = 0;
    if (specificity < bestSpecificity || specificity < 0) continue;
    let q = 1;
    for (const p of params) {
      const [k, v] = p.split('=').map((s) => s.trim());
      if (k === 'q') q = Number.parseFloat(v);
    }
    if (Number.isNaN(q)) q = 0;
    if (specificity > bestSpecificity || q > best) best = q;
    bestSpecificity = specificity;
  }
  return best;
}

// Markdown only when the client names it explicitly and ranks it at least as
// high as HTML. Browsers never send text/markdown, so they always get HTML.
export function wantsMarkdown(accept) {
  if (!accept || !accept.toLowerCase().includes('text/markdown')) return false;
  const md = quality(accept, 'text/markdown');
  return md > 0 && md >= quality(accept, 'text/html');
}

function withVary(response) {
  const out = new Response(response.body, response);
  const vary = out.headers.get('Vary');
  if (!vary) out.headers.set('Vary', 'Accept');
  else if (!/(^|,)\s*accept\s*(,|$)/i.test(vary)) out.headers.set('Vary', vary + ', Accept');
  return out;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const candidates =
      request.method === 'GET' || request.method === 'HEAD' ? twinCandidates(url.pathname) : [];

    // Not a page (an asset, a form post): leave it alone entirely.
    if (candidates.length === 0) return fetch(request);

    if (wantsMarkdown(request.headers.get('Accept'))) {
      for (const path of candidates) {
        const twin = await fetch(new URL(path, url), {
          method: 'GET',
          headers: { Accept: 'text/markdown' },
        });
        if (!twin.ok) continue;
        const body = await twin.text();
        const headers = new Headers({
          'Content-Type': MD_TYPE,
          'Vary': 'Accept',
          'Cache-Control': twin.headers.get('Cache-Control') || 'max-age=600',
          'Access-Control-Allow-Origin': '*',
          'Link': `<${url.pathname}>; rel="canonical"`,
          // Rough size hint for agents (about four characters per token).
          'X-Markdown-Tokens': String(Math.ceil(body.length / 4)),
        });
        const lastModified = twin.headers.get('Last-Modified');
        if (lastModified) headers.set('Last-Modified', lastModified);
        return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
      }
      // No twin for this page (a 404, a redirect): fall through to normal HTML.
    }

    return withVary(await fetch(request));
  },
};
