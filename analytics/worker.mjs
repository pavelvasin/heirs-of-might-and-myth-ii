import dashboard from './dashboard.html';
import {handle, expire} from './service.mjs';
export default {
  async fetch(req,env) {
    const path=new URL(req.url).pathname;
    if (path==='/' && (req.method==='GET'||req.method==='HEAD')) {
      const nonce=crypto.randomUUID();
      return new Response(req.method==='HEAD'?null:dashboard.replaceAll('%%nonce%%',nonce),{headers:{
        'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
        'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'; img-src 'self' data: https://pavelvasin.github.io; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'
      }});
    }
    if (path==='/robots.txt') return new Response('User-agent: *\nDisallow: /\n');
    try {return await handle(req,env)}
    catch {return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})}
  },
  async scheduled(event,env) {await expire(env.DB,Math.floor(event.scheduledTime/1000))}
};
