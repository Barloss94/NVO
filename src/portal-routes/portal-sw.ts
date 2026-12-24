import type {APIRoute} from 'astro';
import worker from '../../portal/worker/portal-sw.js?raw';
export const prerender = true;
export const GET: APIRoute = () => new Response(worker, {headers:{'Content-Type':'text/javascript; charset=utf-8'}});
