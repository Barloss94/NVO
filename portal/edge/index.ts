// @ts-expect-error Deno resolves pinned npm specifiers; Astro's TS resolver does not.
import webpush from 'npm:web-push@4.0.0';
import {makeHandler} from './handler.mjs';
declare const Deno:{env:{toObject():Record<string,string>};serve:(handler:(request:Request)=>Promise<Response>)=>void};
// This entry point serves the isolated test portal only. Production kill switches remain authoritative.
Deno.serve(makeHandler({NVO_PORTAL_TEST_IDENTITIES:'true',...Deno.env.toObject()},fetch,webpush));
