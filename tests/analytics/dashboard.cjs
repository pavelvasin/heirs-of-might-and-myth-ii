// All requests are intercepted. No production traffic or real access key.
const {chromium}=require('playwright-core');
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const game='https://pavelvasin.github.io/heirs-of-might-and-myth-ii/';
const origin='https://heirs-ii-stats.infraviolet.workers.dev';
const docs=path.resolve(__dirname,'../../docs'),out=process.argv[2];
const key='a'.repeat(43);
async function checkRefresh(dash){
  const minute=60000;
  const visible=show=>dash.evaluate(show=>{
    Object.defineProperty(document,'hidden',{value:!show,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },show);
  // Use a deterministic clock for this dashboard only, after closing the game.
  await dash.clock.install({time:new Date('2026-01-01T00:00:00Z')});
  await dash.clock.pauseAt(new Date('2026-01-01T00:00:30Z'));
  await dash.addInitScript(()=>{
    const fetch=window.fetch;
    window.reportCalls=0;
    window.fetch=(...args)=>{window.reportCalls++;return fetch(...args)};
  });
  const check=async n=>assert.equal(await dash.evaluate(()=>window.reportCalls),n);
  const ready=()=>dash.waitForSelector('#report:not([hidden]) #refresh:enabled');
  await dash.reload();await ready();await check(1);
  await dash.click('[data-days="1"]');await ready();await check(2);
  await dash.click('[data-days="1"]');await check(2);
  await dash.clock.fastForward(20*minute);
  await visible(false);await visible(true);await check(2);
  await dash.click('#refresh');await ready();await check(3);
  await dash.clock.fastForward(30*minute-1);await check(3);
  await dash.clock.fastForward(1);await ready();await check(4);
  await visible(false);await dash.clock.fastForward(90*minute);await check(4);
  await visible(true);await ready();await visible(false);await visible(true);await check(5);
  await dash.evaluate(()=>{location.hash='b'.repeat(43)});
  await dash.waitForSelector('#locked:visible');await check(6);
  await dash.clock.fastForward(60*minute);await check(6);
  await dash.fill('#token',key);await dash.click('#unlock button');await ready();await check(7);
  await dash.click('#logout');await dash.clock.fastForward(60*minute);await check(7);
}
(async()=>{
 const {handle}=await import('../../analytics/service.mjs');
 const db=new DatabaseSync(':memory:');
 db.exec(fs.readFileSync(path.join(__dirname,'../../analytics/schema.sql'),'utf8'));
 const env={VIEW_HASH:createHash('sha256').update(key).digest('hex'),SALT:'test',DB:{
  prepare:q=>({bind:(...args)=>({run:()=>db.prepare(q).run(...args),all:()=>({results:db.prepare(q).all(...args)})})}),
  batch:queries=>queries.map(q=>q.all())}};
 const browser=await chromium.launch({channel:'chromium'});
 try{
  const context=await browser.newContext({viewport:{width:1340,height:900},serviceWorkers:'block'});
  const errors=[],sent=[];
  context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.href.startsWith(game)){
    const file=path.resolve(docs,decodeURIComponent(url.pathname.slice(new URL(game).pathname.length))||'index.html');
    if(!file.startsWith(docs+path.sep))return route.abort();
    return route.fulfill({path:file})
   }
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/')return route.fulfill({path:path.join(out,'dashboard.html'),contentType:'text/html'});
   const body=req.postData()||undefined;
   const headers=await req.allHeaders();
   if(body)headers['content-length']=String(Buffer.byteLength(body));
   const r=await handle(new Request(url,{method:req.method(),body,headers}),env);
   if(body)sent.push({status:r.status,...JSON.parse(body)});
   return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()})
  });
  const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),fullPage:true});
  const dash=await context.newPage();
  await dash.goto(origin+'/#'+key);
  await dash.waitForSelector('#report:visible');assert(!dash.url().includes(key));
  await shot(dash,'empty');
  const p=await context.newPage();
  await p.addInitScript(()=>localStorage.setItem('enroth.language','ru'));
  await p.goto(game+'?v=1.3.4-stats');
  await p.waitForFunction(()=>window.__amberReady&&window.HeirsStats?.enabled,null,{timeout:90000});
  await shot(p,'title');
  await p.click('#statsPrivacy');await p.waitForSelector('#shareStats:checked');await p.click('#accept');
  for(const s of ['#play','.standard','.begin'])await p.locator(s).first().click({timeout:15000});
  await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army);
  await p.waitForTimeout(1300);
  await p.keyboard.press('Numpad6',{delay:120});await p.waitForTimeout(900);
  await p.keyboard.press('t',{delay:90});await p.waitForTimeout(750);
  await p.keyboard.press('Enter',{delay:90});await p.waitForFunction(()=>HeirsCastle.active);
  await p.waitForTimeout(1200);
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await dash.bringToFront();
  await dash.waitForTimeout(400);
  const obj=sent.at(-1);
  console.log('Isolated collector',sent.map(e=>e.status),obj?.counts,obj?.maps,obj?.playing,errors);
  assert(sent.length>0&&sent.every(x=>x.status===204));
  for(const e of ['ready','enter','play','town'])assert.equal(obj.counts[e],1);
  assert.equal(Object.keys(obj.maps).length,1);
  await dash.locator('[data-days="1"]').click();await dash.selectOption('#language','ru');
  await dash.waitForFunction(()=>document.querySelector('#players').textContent==='1');
  await dash.waitForSelector('.map');
  assert.equal(await dash.textContent('#live'),'За 30 мин · 1');
  await shot(dash,'active');
  await dash.selectOption('#language','en');await dash.waitForSelector('#empty:visible');
  await dash.selectOption('#language','all');await dash.waitForSelector('#empty',{state:'hidden'});
  await dash.setViewportSize({width:390,height:844});await dash.waitForTimeout(300);
  await shot(dash,'mobile');
  assert(await dash.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const [download]=await Promise.all([dash.waitForEvent('download'),dash.click('#csv')]);
  assert(fs.readFileSync(await download.path(),'utf8').includes('Посетители'));
  await p.close();await checkRefresh(dash);
  await dash.reload();await dash.waitForSelector('#locked:visible');
  assert.deepEqual(errors,[]);
  console.log('PASS protected report, game, filters, mobile layout, CSV, 30-minute refresh, visibility, key change and logout')
 }finally{await browser.close();db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
