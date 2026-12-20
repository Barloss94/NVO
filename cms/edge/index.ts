import {makeHandler} from './handler.mjs';
declare const Deno:{env:{toObject():Record<string,string>};serve:(handler:(request:Request)=>Promise<Response>)=>void};
const env=Deno.env.toObject();
Deno.serve(makeHandler({env}));
