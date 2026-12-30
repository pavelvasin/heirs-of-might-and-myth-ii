// node tests/adventure/campaigns.cjs [docs directory or page URL] [output directory]
// ENTRY overrides the page. RU=1 for Russian, DPR=2 for Retina and HRE1=1
// to require the illustrated format on both campaign routes.
'use strict';
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const entry=process.env.ENTRY||process.argv[2]||path.resolve(__dirname,'../../docs');
const url=/^(file|https?):/i.test(entry)?entry:
 pathToFileURL(fs.statSync(entry).isDirectory()?path.join(entry,'index.html'):entry).href;
const out=path.resolve(process.argv[3]||(process.env.ENTRY&&process.argv[2])||'campaign-results');
const russian=process.env.RU==='1';

function observeMovies(){
 const want=HeirsReels.want;
 window.requestedMovies=[];
 HeirsReels.want=function(file){
  requestedMovies.push(file.toUpperCase());
  return want.apply(this,arguments)
 }
}

function status(){
 const reels=HeirsReels,scene=HeirsMap.scene;
 return {requested:requestedMovies,reels:reels.stats,words:HeirsInk.lines.map(l=>l.text),
  choices:HeirsInk.boxes.flatMap(s=>Array.from(s.glyphs.values()).filter(g=>g.kind==='campaign-choice')
   .map(({x,y,w,h,id})=>({x,y,w,h,id}))),
  errors:HeirsInk.stats.errors+HeirsMap.stats.errors,map:HeirsMap.active,
  world:scene&&{day:scene.day,width:scene.mw,height:scene.mh,heroes:scene.heroes.length,towns:scene.towns.length}}
}

function movieHeaders(){
 // Consult just the loaded files. A localized alternate can be absent.
 const fs=Module.FS,files={};
 for(const name of new Set(requestedMovies)){
  const file='/game/anim/'+name;
  if(!fs.readdir('/game/anim').includes(name))continue;
  const header=fs.readFile(file).slice(0,28);
  const format=String.fromCharCode(...header.slice(0,4));
  const view=new DataView(header.buffer);
  files[name]={format,width:view.getUint32(4,true),height:view.getUint32(8,true),frames:view.getUint32(12,true)}
 }
 return files
}

async function campaign(browser,route,slug,en,ru){
 const dir=path.join(out,slug);
 fs.mkdirSync(dir,{recursive:true});
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:+process.env.DPR||1});
 const errors=[],trace={};
 p.on('pageerror',e=>errors.push(e.message));
 const key=k=>p.keyboard.press(k,{delay:85}),wait=ms=>p.waitForTimeout(ms);
 const shot=async name=>{
  trace[name]=await p.evaluate(status);
  const bytes=await p.screenshot({path:path.join(dir,name+'.jpg'),quality:95});
  assert(bytes.length>20000,'Blank '+name+' frame for '+slug);
  return trace[name]
 };
 try{
  if(russian)await p.addInitScript(()=>localStorage.setItem('enroth.language','ru'));
  await p.goto(url,{timeout:180000});
  await p.waitForFunction(()=>window.__amberReady,null,{timeout:url.startsWith('file:')?45000:240000});
  await p.evaluate(observeMovies);
  for(const s of ['#play','.campaigns'])await p.locator(s).first().click();
  await p.locator('.route'+route).waitFor();
  await shot('campaigns');
  await p.locator('.route'+route).click();
  await p.waitForFunction(()=>requestedMovies.length&&HeirsReels.stats.loads&&!HeirsReels.pending,null,{timeout:120000});
  await wait(1050);await shot('intro');
  const movies=trace.movies=await p.evaluate(movieHeaders);
  assert(Object.keys(movies).length,'No intro file loaded');
  for(const m of Object.values(movies)){
   if(process.env.HRE1==='1')assert.equal(m.format,'HRE1');
   assert(m.width>0&&m.height>0&&m.frames>0)
  }
  await key('Space');
  const selection=()=>p.waitForFunction(title=>HeirsInk.lines.some(l=>l.text.trim()===title),russian?ru:en);
  await selection();await wait(730);await shot('selection');
  // Switch difficulty on the engine's actual hit areas, then return to normal.
  await key('d');await wait(650);
  const {choices}=await shot('difficulty');
  assert.deepEqual(choices.map(c=>c.id),[0,4,2]);
  const choose=async index=>{
   const [x,y]=await p.evaluate(g=>{
    const r=document.querySelector('#canvas').getBoundingClientRect();
    return [r.x+(g.x+g.w/2)*r.width/960,r.y+(g.y+g.h/2)*r.height/600]
   },choices[index]);
   await p.mouse.click(x,y,{delay:90});await wait(420)
  };
  await choose(2);
  assert.deepEqual((await shot('increased')).choices.map(c=>c.id),[0,1,5]);
  await choose(1);
  assert.deepEqual((await p.evaluate(status)).choices.map(c=>c.id),[0,4,2]);
  // The engine restores the previous pixels without issuing new text calls.
  await key('Enter');await wait(720);
  await key('2');await wait(380);await shot('bonus');
  await key('Enter');
  await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene?.day===1,null,{timeout:35000});
  await wait(700);await shot('arrival');
  // Each campaign has a different opening message. Clear any queued events.
  for(let i=0;i<5&&await p.evaluate(()=>!!HeirsMap.dialog);i++){await key('Enter');await wait(600)}
  await p.waitForFunction(()=>HeirsMap.active&&!HeirsMap.dialog);
  const map=await shot('map');
  assert(map.world.heroes>0||map.world.towns>0,'Empty campaign map');
  assert.equal(map.reels.failures,0);assert.equal(map.errors,0);assert.deepEqual(errors,[]);
  console.log('PASS campaign',slug,movies,map.world)
 }catch(e){
  await p.screenshot({path:path.join(dir,'failure.jpg')}).catch(()=>{});
  throw e
 }finally{
  fs.writeFileSync(path.join(dir,'campaign.json'),JSON.stringify({errors,trace},null,1)+'\n');
  await p.close()
 }
}

(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
  await campaign(browser,0,'roland','Force of Arms','Сила оружия');
  await campaign(browser,2,'loyalty','Uprising','Восстание')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
