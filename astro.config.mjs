// @ts-check
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import tailwindcss from '@tailwindcss/vite';
import { satteriEditorialRhythm } from './src/lib/typography/rhythmPlugin.mjs';

// https://astro.build/config
export default defineConfig({
  site: 'https://maxldale.com',
  markdown: {
    processor: satteri({
      features: { rawHtml: true },
      hastPlugins: [satteriEditorialRhythm()],
    }),
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
