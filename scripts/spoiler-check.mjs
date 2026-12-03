// Fails if a banned word or phrase appears anywhere in the repo or the built site.
// The list is stored as hashes so that this public script doesn't itself name what it guards.
// To add a term: node -e "console.log(require('crypto').createHash('sha256').update('<term in lowercase>').digest('hex').slice(0,16))"
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const banned = new Set([
  '6f130cfc098f8676', '7766bdb93180f4c2', 'd5f29c56ba0bd969', '50b636a7a4a60650', '7cbf602f73599bcd',
  'd579eb4efafcd212', '153b3cec6c6b9f99', '12707aa39fecfb88',
  // 'hercules ii' retired 2026-11-20: the author cleared the name for the World page. The other spellings stay banned.
  '725229a9cda16588',
  // The author, 2026-11-20: never the generic word for people who live in space; it is Capa.
  '7eab5c413c968728', 'bd89deb908b31659',
]);
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

const skip = new Set(['node_modules', '.git', '.astro']);
const textFile = /\.(astro|ts|js|mjs|css|html|md|txt|svg|xml|json|yml|yaml)$|^CNAME$/;
const hits = [];

const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { walk(path); continue; }
    if (!textFile.test(name)) continue;
    readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
      const words = line.toLowerCase().match(/[a-z0-9]+/g) ?? [];
      words.forEach((w, j) => {
        const grams = [w, `${w} ${words[j + 1]}`];
        if (grams.some((g) => banned.has(hash(g)))) hits.push(`${path}:${i + 1}`);
      });
    });
  }
};
walk('.');

// The Minerva Traffic channel on /world/ stays off plot: no strikes, claims or missing ships, and the
// futures talk stays on finished runs versus scrubbed dives. These words fail the build inside its call data only.
{
  const src = readFileSync('src/components/WorldApproach.astro', 'utf8');
  const data = src.slice(src.indexOf('const EX = {'), src.indexOf('const REACH_AT'));
  const offPlot = /\b(strike|strikes|claim|claims|claimed|assay|concentration|preliminary|overdue|missing|lost|mayday|shu)\b|qern burst/i;
  data.split('\n').forEach((line, i) => { if (offPlot.test(line)) hits.push(`WorldApproach.astro channel data, line ${i + 1}: ${line.trim().slice(0, 80)}`); });
}

// No price and no page count anywhere on the site (ruled 2026-12-03): a price goes stale, and Amazon shows it at
// the moment of purchase. Checks the visible text of every built page (CI builds before this runs) and, for the
// page count, every source file too.
{
  const priced = /\$\s?\d/;
  const pages = /\b340\s+pages\b/i;
  const visible = (html) => html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#36;|&dollar;/g, '$');
  const htmlFiles = [];
  const collect = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) collect(path);
      else if (name.endsWith('.html')) htmlFiles.push(path);
    }
  };
  try { collect('dist'); } catch { console.warn('No dist/ folder: build first to check the pages for a price.'); }
  for (const path of htmlFiles) {
    const text = visible(readFileSync(path, 'utf8'));
    if (priced.test(text)) hits.push(`${path}: a $ price (${text.match(/.{0,30}\$\s?\d[\d.,]*/)?.[0].trim()})`);
    if (pages.test(text)) hits.push(`${path}: "340 pages"`);
  }
  const srcWalk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) { srcWalk(path); continue; }
      if (textFile.test(name) && pages.test(readFileSync(path, 'utf8'))) hits.push(`${path}: "340 pages"`);
    }
  };
  srcWalk('src');
}

if (hits.length) {
  console.error('Spoiler check FAILED at:\n' + [...new Set(hits)].join('\n'));
  process.exit(1);
}
console.log('Spoiler check passed.');
