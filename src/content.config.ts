import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// The encyclopedia. One Markdown file per article in src/content/wiki/.
// Rules: world facts only, never plot. Nothing the book treats as a reveal. No Book 2.
// Run `npm run check:spoilers` after every edit.
export const SECTIONS = {
  powers: { title: 'Powers and peoples', blurb: 'Who holds the fuel, who does the work, and what they call each other.' },
  places: { title: 'Places', blurb: 'From the warrens of Luna to the Trojan camps sixty degrees off Jupiter.' },
  science: { title: 'Science and technology', blurb: 'The physics the world runs on, and the machines built to cheat it.' },
  gear: { title: 'Suits, ships and rescue', blurb: 'What keeps a body alive outside, and the code that says who comes for you.' },
  life: { title: 'Life and money', blurb: 'What it costs, what it tastes like, and how a shift goes.' },
} as const;

const wiki = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/wiki' }),
  schema: z.object({
    title: z.string(),
    section: z.enum(['powers', 'places', 'science', 'gear', 'life']),
    order: z.number().default(50),
    summary: z.string(),
    /** What a Google searcher sees: the page's title and description in search results, and in link previews.
     *  Real-world first, so someone searching the science finds the answer. Optional; without them the page
     *  uses "<title> · The Jovian Crisis" and the in-world summary. */
    searchTitle: z.string().optional(),
    searchDescription: z.string().optional(),
    aka: z.array(z.string()).optional(),
    infobox: z.array(z.tuple([z.string(), z.string()])).optional(),
    // "New to the book?" box: two or three [label, one plain sentence] rows for a first-time reader.
    inshort: z.array(z.tuple([z.string(), z.string()])).optional(),
    related: z.array(z.string()).default([]),
    // Where each fact came from in the vault. Not shown on the site.
    sources: z.array(z.string()).default([]),
  }),
});

export const collections = { wiki };
