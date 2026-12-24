import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
const pagesDemo = process.env.NVO_PAGES_DEMO === 'true';
// A conditional route entrypoint, not a conditional island inside a shared page:
// root/production builds never compile the demo portal or emit its worker.
const portalRoutes = {
  name: 'nvo-portal-build-isolation',
  hooks: {
    'astro:config:setup': ({injectRoute}) => {
      injectRoute({pattern:'/medewerkersportaal',entrypoint:pagesDemo?'./src/portal-routes/demo.astro':'./src/portal-routes/inactive.astro'});
      if(pagesDemo) {
        injectRoute({pattern:'/medewerkersportaal/portal-sw.js',entrypoint:'./src/portal-routes/portal-sw.ts'});
        injectRoute({pattern:'/navigatietest',entrypoint:'./src/portal-routes/navigation-demo.astro'});
      }
    },
  },
};
export default defineConfig({ ...(pagesDemo ? { site: 'https://barloss94.github.io', base: '/NVO' } : {}), integrations: [react(),portalRoutes], vite: { plugins: [tailwindcss()] }, output: 'static' });
