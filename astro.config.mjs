// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, readdirSync } from 'node:fs';

// Last meaningful update per page, surfaced as <lastmod> in the sitemap.
// Write-ups take theirs from frontmatter (`updated`, else `published`).
/** @type {Record<string, string>} */
const lastmod = {
  '/': '2026-12-20',
  '/about/': '2026-12-19',
  '/writing/': '2026-12-19',
};
const projectsDir = new URL('./src/data/projects/', import.meta.url);
for (const file of readdirSync(projectsDir).filter((f) => f.endsWith('.md'))) {
  const frontmatter = readFileSync(new URL(file, projectsDir), 'utf8').split('---')[1] ?? '';
  /** @param {string} name */
  const field = (name) => frontmatter.match(new RegExp(`^${name}:\\s*'?([^'\\n]+)'?`, 'm'))?.[1];
  const page = field('page');
  const date = field('updated') ?? field('published');
  if (page && date) lastmod[`${page}/`] = date;
}

// https://astro.build/config
export default defineConfig({
  site: 'https://www.davak.site',
  trailingSlash: 'ignore',
  devToolbar: { enabled: process.env.PORTFOLIO_PREVIEW !== '1' },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  output: 'static',
  integrations: [
    {
      name: 'local-portfolio-api',
      hooks: {
        'astro:server:setup': async ({ server }) => {
          const { default: playlists } = await import('./api/playlists.js');
          const { default: contributions } = await import('./api/contributions.js');
          server.middlewares.use('/api/playlists', playlists);
          server.middlewares.use('/api/contributions', contributions);
        },
      },
    },
    sitemap({
      filter: (page) => !page.includes('/og/'),
      serialize(item) {
        const date = lastmod[new URL(item.url).pathname];
        return date ? { ...item, lastmod: date } : item;
      },
    }),
  ],
  redirects: {
    '/projects/nutonai-pad': '/projects/nuton-for-schools',
    '/projects/nuton-web': '/projects/nuton',
  },
  // Generate srcsets for images in write-ups, capped at the article column width.
  image: { layout: 'constrained' },
  markdown: {
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
    },
  },
});
