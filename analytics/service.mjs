const ORIGIN = 'https://pavelvasin.github.io';
const EVENTS = ('ready enter play resume battle town turn move save spell recruit victory defeat ' +
                'atlas gallery bestiary grimoire settings error').split(' ');
const DAY = 86400;
const cors = {'Access-Control-Allow-Origin': ORIGIN, Vary:'Origin'};
const noCache = {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'};
const reply = (status, headers) => new Response(null,{status,headers:{...noCache,...headers}});
const plain = obj => obj && typeof obj === 'object' && !Array.isArray(obj);
const bounded = (n,max) => Number.isSafeInteger(n) && n>=0 && n<=max;
const id = s => typeof s==='string' && /^[0-9a-f]{32}$/.test(s);
const enc = new TextEncoder();
async function digest(s) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)));
  return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
}

export function valid(p) {
  if (!plain(p) || p.v!==1 || Object.keys(p).length!==9 || !id(p.sid) || !id(p.uid) ||
      !bounded(p.seq,1000000) || !p.seq || !['ru','en'].includes(p.lang) ||
      !bounded(p.active,DAY) || !bounded(p.playing,p.active) || !plain(p.counts) || !plain(p.maps)) return false;
  for (const [name,n] of Object.entries(p.counts)) if (!EVENTS.includes(name) || !bounded(n,100000)) return false;
  let total=0;
  for (const [key,n] of Object.entries(p.maps)) {
    if (!/^(?:0|[1-9]\d?)$/.test(key) || +key>=97 || !bounded(n,1000)) return false;
    total+=n;
  }
  return total <= (p.counts.play||0)+(p.counts.resume||0);
}

async function collect(req,env,now) {
  if (req.headers.get('Origin')!==ORIGIN) return reply(403);
  if (req.method!=='POST') return reply(405,cors);
  if (!/^text\/plain(?:;|$)/i.test(req.headers.get('Content-Type')||'')) return reply(415,cors);
  const size=Number(req.headers.get('Content-Length'));
  if (!Number.isInteger(size) || !size || size>3072 || req.headers.has('Content-Encoding')) return reply(413,cors);
  if (req.headers.get('DNT')==='1'||req.headers.get('Sec-GPC')==='1') return reply(204,cors);
  const p=await req.json().catch(()=>null);
  if (!valid(p)) return reply(400,cors);
  const [session,visitor]=await Promise.all([digest(env.SALT+'s'+p.sid),digest(env.SALT+'v'+p.uid)]);
  await env.DB.prepare(
    'INSERT INTO visits (id,visitor,created,seen,seq,lang,active,playing,counts,maps) VALUES(?,?,?,?,?,?,?,?,?,?) '+
    'ON CONFLICT(id) DO UPDATE SET seen=excluded.seen,seq=excluded.seq,active=excluded.active,'+
    'playing=excluded.playing,counts=excluded.counts,maps=excluded.maps '+
    'WHERE visits.visitor=excluded.visitor AND visits.seq<excluded.seq AND visits.active<=excluded.active '+
    'AND visits.playing<=excluded.playing AND visits.lang=excluded.lang '+
    'AND NOT EXISTS(SELECT 1 FROM json_each(visits.counts) old LEFT JOIN json_each(excluded.counts) newer USING(key) WHERE old.value>coalesce(newer.value,0)) '+
    'AND NOT EXISTS(SELECT 1 FROM json_each(visits.maps) old LEFT JOIN json_each(excluded.maps) newer USING(key) WHERE old.value>coalesce(newer.value,0))'
  ).bind(session,visitor,now,now,p.seq,p.lang,p.active,p.playing,JSON.stringify(p.counts),JSON.stringify(p.maps)).run();
  return reply(204,cors);
}

const val = name => "coalesce(json_extract(counts,'$."+name+"'),0)";
const started = '('+val('play')+'+'+val('resume')+')';
const played = '('+started+'+'+val('battle')+'>0)';
const users = condition=>'count(distinct case when '+condition+' then visitor end)';
const measures = 'count(*) visits,count(distinct visitor) people,'+users(played)+' players, '+
                 'coalesce(sum('+started+'),0) starts';

export async function report(db,days,lang,now) {
  const from=Math.floor(now/DAY)*DAY-(days-1)*DAY;
  const language=lang==='all'?'':' AND lang=?';
  const clause='WHERE created>=?'+language;
  const query = (sql,since=from)=>db.prepare(sql).bind(...(lang==='all'?[since]:[since,lang]));
  const summary = [
    measures, users(val('ready')+'>0')+' ready_people',users(val('enter')+'>0')+' entered',
    'coalesce(sum(active),0) active','coalesce(sum(playing),0) playing',
    'count(case when '+played+' then 1 end) game_visits',
    users('exists(select 1 from visits old where old.visitor=v.visitor and old.created < (v.created/86400)*86400)')+' returning_people',
    ...EVENTS.map(e=>'coalesce(sum('+val(e)+'),0) as "'+e+'"')
  ].join(',');
  const step=days===1?3600:DAY;
  const [totals,times,maps,live]=await db.batch([
    query('SELECT '+summary+' FROM visits v '+clause),
    query('SELECT created/'+step+'*'+step+' at_time,'+measures+' FROM visits '+clause+' GROUP BY 1 ORDER BY 1'),
    query('SELECT cast(j.key as integer) map,sum(j.value) starts,count(distinct visitor) people '+
          'FROM visits v,json_each(v.maps) j '+clause+' AND j.value>0 GROUP BY 1 ORDER BY 2 DESC,1'),
    // A recent report can belong to a visit that started before midnight UTC.
    query('SELECT count(distinct visitor) online FROM visits WHERE seen>=?'+language,now-30*60)
  ]);
  return {now,from,days,lang,totals:totals.results[0],online:live.results[0].online,
          series:times.results,maps:maps.results};
}

export async function handle(req,env,now=Math.floor(Date.now()/1000)) {
  const u=new URL(req.url);
  if (!env.SALT || !env.VIEW_HASH) return reply(503);
  // Use Cloudflare's ephemeral rate limiter only. No addresses in D1 or app logs.
  if (env.LIMIT && !(await env.LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'local'})).success)
    return reply(429,cors);
  if (u.pathname==='/v1/collect') return collect(req,env,now);
  if (u.pathname!=='/v1/report') return reply(404);
  if (req.method!=='GET') return reply(405);
  const auth=req.headers.get('Authorization')||'';
  if (!/^Bearer [A-Za-z0-9_-]{43}$/.test(auth) || await digest(auth.slice(7))!==env.VIEW_HASH) return reply(401);
  const days=Number(u.searchParams.get('days')||7),lang=u.searchParams.get('lang')||'all';
  if (![1,7,30].includes(days) || !['all','ru','en'].includes(lang)) return reply(400);
  return Response.json(await report(env.DB,days,lang,now),{headers:noCache});
}

export const expire=(db,now)=>db.prepare('DELETE FROM visits WHERE created<?').bind(now-30*DAY).run();
