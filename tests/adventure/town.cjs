// node tests/adventure/town.cjs — Playwright Chromium, disposable profile, local docs only.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');

// Sample every logical pixel above SDL on each animation frame, including
// the frames between event loops. The town can mask holes in the offer,
// so check the interior of the lettering canvas independently as well.
function observe(){
 const table=document.querySelector('#table'),base=document.querySelector('#canvas'),ink=document.querySelector('#lettering');
 const cv=document.createElement('canvas');cv.width=960;cv.height=600;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
 const audit=window.townAudit={frames:0,panels:0,screen:'',stable:0};
 function opaque(layer,context,x,y,w,h){
  const {data}=context.getImageData(x,y,w,h);
  for(let i=3;i<data.length;i+=4)if(data[i]!==255)
   throw Error(`${layer} frame ${audit.frames} (${audit.screen}) pixel ${(i>>2)%w},${Math.floor(i/4/w)} alpha ${data[i]}`);
 }
 function frame(){
  const box=table.getBoundingClientRect(),offer=HeirsInk.boxes.find(s=>s.offer);
  const screen=HeirsInk.inspecting&&!ink.hidden?'unit':offer&&!ink.hidden?(offer.offer.info?'info':'hire'):
   HeirsCastle.active&&ink.hidden?'town':HeirsMap.active&&!HeirsCastle.covered?'map':'transition';
  audit.stable=screen===audit.screen?audit.stable+1:1;audit.screen=screen;
  ctx.clearRect(0,0,960,600);
  for(const layer of table.querySelectorAll('canvas')){
   const style=getComputedStyle(layer);
   if(layer===base||layer.width<=1||style.display==='none'||style.visibility==='hidden'||+style.opacity===0)continue;
   const r=layer.getBoundingClientRect();
   ctx.globalAlpha=+style.opacity;
   ctx.drawImage(layer,(r.x-box.x)*960/box.width,(r.y-box.y)*600/box.height,r.width*960/box.width,r.height*600/box.height);
  }
  opaque('scene',ctx,0,0,960,600);
  if(offer&&!ink.hidden){
   const {x,y,w,h}=offer,u=ink.width/960,v=ink.height/600;
   opaque(screen,ink.getContext('2d'),(x+16)*u,(y+16)*v,(w-32)*u,(h-32)*v);
   audit.panels++;
  }
  audit.frames++;
 }
 requestAnimationFrame(function tick(){
  try{frame();requestAnimationFrame(tick)}catch(e){audit.error=String(e)}
 });
}

(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
  const p=await browser.newPage({viewport:{width:960,height:600},serviceWorkers:'block'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  // Same origin is required for canvas readback. Fulfill all requests without a network server.
  const origin='http://127.0.0.1',docs=path.resolve(__dirname,'../../docs');
  await p.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(docs,'.'+decodeURIComponent(url.pathname));
   return url.origin===origin&&file.startsWith(docs+path.sep)?route.fulfill({path:file}):route.abort();
  });
  await p.goto(origin+'/index.html');await p.waitForFunction(()=>window.__amberReady,null,{timeout:90000});
  for(const s of ['#play','.standard','.begin'])await p.locator(s).first().click();
  await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army);
  const key=k=>p.keyboard.press(k,{delay:85}),click=(x,y)=>p.mouse.click(x,y,{delay:85});
  async function wait(screen){
   await p.waitForFunction(name=>{
    if(townAudit.error)throw Error(townAudit.error);
    return townAudit.screen===name&&townAudit.stable>=4;
   },screen,{timeout:8000}).catch(async e=>{throw Error('Waiting for '+screen+' '+JSON.stringify(await p.evaluate(()=>townAudit))+' '+e.message)});
  }
  await p.waitForTimeout(1000); // Let the native opening fade finish before the first hotkey.
  await p.evaluate(observe);await wait('map');await key('t');
  await p.waitForFunction(()=>HeirsMap.scene.focus?.town,null,{timeout:6000});
  await key('Enter');await wait('town');
  const [x,y]=await p.evaluate(()=>{
   const v=HeirsCastle.view,W=Math.max(1120,800*v.w/v.h),H=W*v.h/v.w;
   const spot=v.spots.find(s=>s.actual>=20&&s.count>0),a=HeirsCastle.targets.find(t=>t.label==='house'+spot.id);
   return [(a.x+a.w/2)*960/W,(a.y+a.h/2)*600/H];
  });
  await click(x,y);await wait('hire');
  const box=await p.evaluate(()=>HeirsInk.boxes.find(s=>s.offer).offer);
  await click(box.x+60,box.y+68);await wait('unit');
  await key('Escape');await wait('hire');await key('Escape');await wait('town');
  await p.mouse.move(x,y);await p.mouse.down({button:'right'});await wait('info');
  await p.mouse.up({button:'right'});await wait('town');
  const stock=()=>p.evaluate(()=>{const v=HeirsCastle.view;return [v.funds[6],v.rows.flat().reduce((n,u)=>n+u.count,0)]});
  const [gold,units]=await stock();
  await click(x,y);await wait('hire');
  const order=await p.evaluate(()=>HeirsInk.boxes.find(s=>s.offer).offer);
  assert(order.buy>0&&order.coin[6]>0);
  await click(order.x+60,order.y+245);await wait('town');
  assert.deepEqual(await stock(),[gold-order.buy*order.coin[6],units+order.buy]);
  await key('Escape');await wait('map');
  const result=await p.evaluate(()=>({...townAudit,errors:HeirsInk.stats.errors+HeirsMap.stats.errors}));
  assert.equal(result.errors,0);assert(!result.error&&result.panels>0);assert.deepEqual(errors,[]);
  console.log('PASS town, recruit, unit, right click, purchase, return',result);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
