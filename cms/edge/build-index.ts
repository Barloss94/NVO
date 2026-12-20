import {makeBuildHandler} from './build-handler.mjs';
declare const Deno:{env:{toObject():Record<string,string>};serve:(handler:(request:Request)=>Promise<Response>)=>void};
Deno.serve(makeBuildHandler({env:Deno.env.toObject()}));
