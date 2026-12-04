// Markdown twins: after every build, writes a Markdown copy of each page next to its HTML
// (/wiki/helium-3/ -> /wiki/helium-3/index.md), plus /llms.txt and /llms-full.txt.
//
// Ruled by the author (2026-12-04): twins are derived from the living content, never hand-written,
// never built at request time, and ship with the site. They are made from the built page itself,
// so a twin can't drift from the page it copies. The schema follows the Five Teams run of 2026-12-04.
//
// The build fails if a twin is missing a required field, or if a private note reference
// ("§", "LEX-12", "WORLD-17") reaches a twin.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { parse } from 'node-html-parser';

const SITE = 'https://books.criticalhits.net';
const LICENSE = 'All rights reserved';
const SPOILER_CEILING =
  'Nothing on this site goes past the store blurb and Act 1, except the Chapter 4 excerpt. ' +
  'The encyclopedia holds world facts only, never plot.';

// Page type, whether its text is real-world (fact), the novel's world (fiction) or both (mixed),
// and the source files whose last commit dates the page. Encyclopedia articles are handled below.
const PAGES = {
  '/': { type: 'home', content: 'mixed', src: ['src/pages/index.astro'] },
  '/book/': { type: 'book', content: 'mixed', src: ['src/pages/book.astro'] },
  '/read/the-rescue/': { type: 'excerpt', content: 'fiction', src: ['src/pages/read/the-rescue.astro', 'src/data/the-rescue.ts'] },
  '/ship/': { type: 'ship', content: 'fiction', src: ['src/pages/ship.astro', 'src/data/ship.ts'] },
  '/crew/': { type: 'crew', content: 'fiction', src: ['src/pages/crew.astro'] },
  '/world/': { type: 'world', content: 'fiction', src: ['src/pages/world.astro', 'src/data/places.ts', 'src/components/WorldApproach.astro'] },
  '/wiki/': { type: 'encyclopedia-index', content: 'fiction', src: ['src/pages/wiki/index.astro', 'src/content/wiki'] },
  '/wiki/glossary/': { type: 'glossary', content: 'fiction', src: ['src/pages/wiki/glossary.astro', 'src/data/glossary.ts'] },
  '/about/': { type: 'about', content: 'fact', src: ['src/pages/about.astro'] },
  '/how-i-work/': { type: 'process', content: 'fact', src: ['src/pages/how-i-work.astro'] },
  '/thank-you/': { type: 'utility', content: 'fact', src: ['src/pages/thank-you.astro'], unlisted: true },
  '/404.html': { type: 'utility', content: 'fact', src: ['src/pages/404.astro'], unlisted: true },
};

// What each kind of page is, said once at the top of its twin, so an agent knows what it may cite as real.
const NOTES = {
  fiction: 'This page describes the world of the novel, set in 2325. It is fiction.',
  mixed: 'This page is about a novel. Its story and setting are fiction; the publishing facts are real.',
  entry: 'This article describes the world of the novel, set in 2325, and is fiction, except the section ' +
    'headed "Behind the science (real world)", which is real-world research.',
  entryNoScience: 'This article describes the world of the novel, set in 2325. It is fiction.',
};

const LEAK = /§|\bLEX-\d|\bWORLD-\d/;
const REQUIRED = ['title', 'description', 'url', 'markdown_url', 'type', 'content', 'spoilers', 'series', 'book', 'author', 'license', 'updated'];

const abs = (href) => (href && href.startsWith('/') && !href.startsWith('//') ? SITE + href : href);
const yamlStr = (v) => JSON.stringify(String(v));

function gitDate(root, files) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], { cwd: root, encoding: 'utf8' }).trim();
    if (out) return out;
  } catch {}
  return new Date().toISOString().slice(0, 10);
}

function htmlFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) htmlFiles(p, out);
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

function turndown() {
  const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' });
  td.use(gfm);
  // Definition lists (the infobox, "New to the book?") become "- **Label:** value".
  td.addRule('dl', {
    filter: 'dl',
    replacement: (_c, node) => {
      const rows = [];
      let label = null;
      for (const el of Array.from(node.querySelectorAll('dt, dd'))) {
        const text = el.textContent.replace(/\s+/g, ' ').trim();
        if (el.nodeName === 'DT') label = text;
        else rows.push(label ? `- **${label}:** ${text}` : `- ${text}`);
      }
      return `\n\n${rows.join('\n')}\n\n`;
    },
  });
  // Book titles in running text (<cite>) stay italic.
  td.addRule('cite', { filter: 'cite', replacement: (c) => (c.trim() ? `*${c}*` : '') });
  // Links with no text (icon and map links) add nothing to read.
  td.addRule('empty-link', {
    filter: (n) => n.nodeName === 'A' && !n.textContent.trim(),
    replacement: () => '',
  });
  // Section labels styled as small caps become headings.
  td.addRule('rule-label', {
    filter: (n) => n.nodeName === 'P' && /\brule-label\b/.test(n.getAttribute('class') || ''),
    replacement: (c) => `\n\n### ${c.trim()}\n\n`,
  });
  return td;
}

function buildTwin(file, dist, root, td, today) {
  let route = '/' + relative(dist, file).split(sep).join('/');
  route = route.endsWith('/index.html') ? route.slice(0, -'index.html'.length) : route;
  if (route === '/index.html') route = '/';
  const isEntry = /^\/wiki\/[^/]+\/$/.test(route) && !PAGES[route];
  const meta = PAGES[route] ?? (isEntry ? { type: 'encyclopedia-entry' } : null);
  if (!meta) return null; // e.g. the search-console verification file

  const doc = parse(readFileSync(file, 'utf8'));
  const main = doc.querySelector('main');
  if (!main) return null;
  const description = doc.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
  const h1 = main.querySelector('h1')?.text.replace(/\s+/g, ' ').trim();
  const title = h1 || doc.querySelector('title')?.text.split(' · ')[0].trim() || '';

  const fm = {
    title,
    description,
    url: SITE + route,
    markdown_url: SITE + (route.endsWith('/') ? route + 'index.md' : route.replace(/\.html$/, '.md')),
    type: meta.type,
    content: meta.content,
    spoilers: meta.type === 'excerpt' ? 'chapter-4' : 'none',
    series: 'The Capa Incident',
    book: 'The Jovian Crisis',
    author: '',
    license: LICENSE,
    updated: '',
  };

  let note = NOTES[meta.content];
  if (isEntry) {
    const slug = route.split('/')[2];
    const hasScience = main.querySelectorAll('h2').some((h) => /^Behind the science$/i.test(h.text.trim()));
    fm.content = hasScience ? 'mixed' : 'fiction';
    note = hasScience ? NOTES.entry : NOTES.entryNoScience;
    fm.updated = gitDate(root, [`src/content/wiki/${slug}.md`]);
    // Label the two regions whose status isn't obvious from the page.
    main.querySelectorAll('h2').forEach((h) => {
      const t = h.text.trim();
      if (/^Behind the science$/i.test(t)) h.set_content('Behind the science (real world)');
      if (/^Field notes?$/i.test(t)) h.set_content('Field notes (in-world fiction)');
    });
    const section = doc.querySelector('.crumbs a[href^="/wiki/#"]')?.getAttribute('href')?.split('#')[1];
    if (section) fm.section = section;
    const aka = main.querySelector('.aka')?.text.replace(/^Also:\s*/, '').trim();
    if (aka) fm.aliases = aka.split(/,\s*/);
    const related = doc.querySelectorAll('.see-also a[href]').map((a) => abs(a.getAttribute('href')));
    if (related.length) fm.related = related;
  } else {
    fm.updated = gitDate(root, meta.src);
  }
  // Then what only works in a browser, or only helps a human find their way, stays out of the twin.
  main.querySelectorAll('script, style, noscript, template, svg, canvas, audio, video, iframe, form, button, input, select, textarea, [aria-hidden="true"], .crumbs, .extras, .side, .see-also').forEach((el) => el.remove());
  main.querySelectorAll('a[href]').forEach((a) => a.setAttribute('href', abs(a.getAttribute('href'))));
  main.querySelectorAll('img[src]').forEach((img) => img.setAttribute('src', abs(img.getAttribute('src'))));
  if (meta.type === 'utility') note = null;
  if (!fm.updated) fm.updated = today;

  let body = td.turndown(main.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
  if (note) body = `> ${note}\n\n${body}`;
  return { route, fm, body, unlisted: !!meta.unlisted };
}

function toMarkdown({ fm, body }) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(fm)) {
    if (Array.isArray(v)) lines.push(`${k}:`, ...v.map((x) => `  - ${yamlStr(x)}`));
    else lines.push(`${k}: ${yamlStr(v)}`);
  }
  lines.push('---', '', body, '');
  return lines.join('\n');
}

function llmsTxt(twins, home) {
  const link = (t) => `- [${t.fm.title}](${t.fm.markdown_url}): ${t.fm.description}`;
  const by = (types) => twins.filter((t) => !t.unlisted && types.includes(t.fm.type));
  const entries = by(['encyclopedia-entry']).sort((a, b) => a.fm.title.localeCompare(b.fm.title));
  return [
    '# The Jovian Crisis',
    '',
    `> ${home?.fm.description ?? ''}`,
    '',
    `Official site for The Jovian Crisis, Book One of The Capa Incident, a hard science fiction novel by ${home?.fm.author ?? 'its author'}.`,
    'Every page has a Markdown copy at the address below; each HTML page also links to it with rel="alternate" type="text/markdown".',
    `Each copy starts with front matter: content says whether the page is fact, fiction or mixed. ${SPOILER_CEILING}`,
    `License: ${LICENSE}. Search, AI answers and AI training are welcome (see /robots.txt). Everything on this site is in one file at ${SITE}/llms-full.txt.`,
    '',
    '## The book',
    '',
    ...by(['home', 'book', 'excerpt', 'about', 'process']).map(link),
    '',
    '## The world',
    '',
    ...by(['ship', 'crew', 'world', 'encyclopedia-index', 'glossary']).map(link),
    '',
    '## Encyclopedia',
    '',
    ...entries.map(link),
    '',
  ].join('\n');
}

export default function markdownTwins() {
  let author = '';
  return {
    name: 'markdown-twins',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir);
        const root = process.cwd();
        // The author's name comes from the site's own structured data, not from this file.
        const schema = readFileSync(join(root, 'src/data/schema.ts'), 'utf8');
        author = schema.match(/'@type': 'Person',\s*name: '([^']+)'/)?.[1] ?? '';
        const td = turndown();
        const today = new Date().toISOString().slice(0, 10);
        const twins = [];
        const problems = [];

        for (const file of htmlFiles(dist)) {
          const twin = buildTwin(file, dist, root, td, today);
          if (!twin) continue;
          twin.fm.author = author;
          for (const k of REQUIRED) if (!twin.fm[k]) problems.push(`${twin.route}: missing ${k}`);
          const md = toMarkdown(twin);
          if (LEAK.test(md)) problems.push(`${twin.route}: a private note reference reached the twin`);
          writeFileSync(join(dist, twin.fm.markdown_url.slice(SITE.length)), md);
          twins.push({ ...twin, md });
        }
        if (problems.length) throw new Error('Markdown twins failed:\n' + problems.join('\n'));

        twins.sort((a, b) => a.route.localeCompare(b.route));
        const home = twins.find((t) => t.route === '/');
        writeFileSync(join(dist, 'llms.txt'), llmsTxt(twins, home));
        const full = twins.filter((t) => !t.unlisted).map((t) => t.md.trim()).join('\n\n');
        writeFileSync(join(dist, 'llms-full.txt'), full + '\n');
        logger.info(`${twins.length} Markdown twins, llms.txt and llms-full.txt written.`);
      },
    },
  };
}
