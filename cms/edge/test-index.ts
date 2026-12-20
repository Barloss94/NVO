import {makeTestLogin} from './test-login.mjs';
declare const Deno:{env:{toObject():Record<string,string>};serve:(handler:(request:Request)=>Promise<Response>)=>void};
Deno.serve(makeTestLogin({env:Deno.env.toObject()}));
