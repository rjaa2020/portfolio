import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://rahulj.fyi',
  base: process.env.SITE_BASE ?? '/',
  vite: {
    worker: {
      format: 'es',
    },
  },
});
