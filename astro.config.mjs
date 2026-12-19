import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
const pagesDemo = process.env.NVO_PAGES_DEMO === 'true';
export default defineConfig({ ...(pagesDemo ? { site: 'https://barloss94.github.io', base: '/NVO' } : {}), integrations: [react()], vite: { plugins: [tailwindcss()] }, output: 'static' });
