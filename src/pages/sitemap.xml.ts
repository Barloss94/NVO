import type {APIRoute} from 'astro';
// Deliberately empty until publication approval; never expose demonstration URLs.
export const GET:APIRoute=()=>new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8'}});
