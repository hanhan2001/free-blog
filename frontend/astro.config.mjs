// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { remarkTocDetector } from './src/plugins/remark-toc-detector.mjs';

// https://astro.build/config
export default defineConfig({
	site: 'https://example.com',
	integrations: [
		mdx(),
		sitemap()
	],
	markdown: {
		remarkPlugins: [
			remarkTocDetector,
		],
	},
});
