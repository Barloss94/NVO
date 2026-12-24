import {makeHandler} from './handler.mjs';
declare const Deno:{env:{toObject():Record<string,string>};serve:(handler:(request:Request)=>Promise<Response>)=>void};
// The test portal remains available even if the optional push library fails to load.
// @ts-expect-error Deno resolves pinned npm specifiers; Astro's TS resolver does not.
const pushModule=await import('npm:web-push@4.0.0').catch(()=>null);
const webpush=pushModule?.default??pushModule;
const push=typeof webpush?.generateVAPIDKeys==='function'&&typeof webpush?.sendNotification==='function'?webpush:undefined;
Deno.serve(makeHandler({NVO_PORTAL_TEST_IDENTITIES:'true',...Deno.env.toObject()},fetch,push));
