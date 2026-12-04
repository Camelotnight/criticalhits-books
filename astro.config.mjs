import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import markdownTwins from './src/integrations/markdown-twins.mjs';

export default defineConfig({
  site: 'https://books.criticalhits.net',
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // The thank-you page is noindex, so it stays out of the sitemap too.
  // markdownTwins writes a Markdown copy of every page, plus llms.txt and llms-full.txt (see the file).
  integrations: [sitemap({ filter: (page) => !page.includes('/thank-you/') }), markdownTwins()],
});
