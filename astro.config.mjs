import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from 'tailwindcss';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  site: 'https://coffeewiki.org',
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.includes('/search'),
    }),
  ],
  vite: {
    css: {
      postcss: {
        plugins: [
          tailwindcss({
            config: fileURLToPath(new URL('./tailwind.config.mjs', import.meta.url)),
          }),
        ],
      },
    },
  },
  output: 'static',
  trailingSlash: 'always',
});
