// Run with Playwright and Chromium. No persistent context, no real player saves.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),url=require('node:url');
const output=path.resolve(process.argv[2]||'adventure-results');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:+process.env.DPR||1});
 const requests=[],errors=[],traces=[];
 p.on('request',r=>requests.push(new URL(r.url()).pathname));
 p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url().split('/').at(-1)));
 const wait=n=>p.waitForTimeout(n),shot=name=>p.screenshot({path:path.join(output,name+'.jpg'),quality:94});
 const web=process.env.ENTRY||url.pathToFileURL(path.join(__dirname,'../../docs/index.html')).href;
 await p.goto(web,{timeout:480000});await p.waitForFunction(()=>window.__amberReady,null,{timeout:900000});
 const check=await p.evaluate(()=>{
  const faces=[1,2,4,8,16,32,64,128].map(dir=>HeirsMap.pose({dir,step:0,dx:0,dy:0}));
  const parts=Gold.parts.map(([name])=>name);
  const movies=parts.filter(name=>Gold.reels?.[name]);
  const startup=parts.filter(name=>!movies.includes(name));
  return {faces,loaded:Actors.loaded,pages:Actors.pages,cache:Actors.cache,volumes:HeirsMedia.counters.volumes,
   maps:AtlasData.length,startup,movies:movies.length,audio:HeirsMusic.stats.loads,
   streaming:!!(Module.reels&&Module.streamMusic&&HeirsMusic.enabled)}
 });
 console.log('ready',check);
 // 'loaded' covers the standing portrait atlas. No individual animation
 // sheets or deferred movie/music volumes should be needed on the cover.
 assert.equal(check.loaded,66);assert.equal(check.pages,132);assert.equal(check.maps,97);
 assert(check.streaming&&check.movies);
 assert.equal(check.audio,0);
 assert(!requests.some(name=>name.includes('/Data/lounge/')));
 assert.equal(check.cache.requests,0);assert.deepEqual(check.cache.resident,[]);
 assert(!requests.some(name=>/\/actors\/\d+\.webp$/.test(name)));
 assert.equal(check.volumes,check.startup.length);
 const books=requests.filter(name=>/\/Data\/book-\d+\.js$/.test(name)).map(name=>name.split('/').at(-1));
 assert.deepEqual([...new Set(books)].sort(),check.startup.slice().sort());
 assert.deepEqual(check.faces.map(f=>f.flip),[true,false,false,false,false,false,true,true]);
 assert.equal(new Set(check.faces.map(f=>JSON.stringify(f))).size,8);
 for(const s of ['#play','.standard','.begin'])await p.locator(s).first().click({timeout:18000});
 await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army,null,{timeout:20000});
 await wait(700);
 const scene=()=>p.evaluate(()=>{const {focus,towns,day}=HeirsMap.scene;return {focus,towns,day,stats:HeirsMap.stats,ui:HeirsMap.ui,controls:HeirsMap.controls}});
 const initial=await scene();console.log('initial',initial);await shot('east');
 assert.equal(initial.ui[15],9);assert.equal(initial.focus.army.length,5);assert(initial.focus.army.some(t=>t?.count>0));
 assert.equal(initial.towns[0].build,1);
 await p.waitForFunction(()=>Actors.cache.pending===0&&Actors.cache.requests>0,null,{timeout:20000});
 const cache=await p.evaluate(()=>Actors.cache);
 assert.equal(cache.errors,0);
 assert(cache.resident.length>0&&cache.resident.length<check.pages);
 for(const troop of initial.focus.army)if(troop)assert(cache.resident.some(sheet=>sheet%100===troop.unit));
 check.adventureSheets=cache.resident;
 // Click the actual status panel. The initial day view keeps the army,
 // but must still visibly differ from the dedicated army view.
 const clip=await p.evaluate(()=>{
  const [x,,width,,,,,,y,height]=HeirsMap.ui,scene=HeirsMap.scene;
  const r=document.getElementById('canvas').getBoundingClientRect();
  return {x:r.x+x*r.width/scene.w,y:r.y+y*r.height/scene.h,width:width*r.width/scene.w,height:height*r.height/scene.h}
 });
 const panels=[];
 for(const state of [1,2,3,1]){
  if(panels.length)await p.mouse.click(clip.x+clip.width/2,clip.y+clip.height/2,{delay:70});
  await p.waitForFunction(value=>HeirsMap.ui[12]===value,state,{timeout:5000});
  await wait(100);
  panels.push(await p.screenshot({clip,path:path.join(output,'status-'+state+'.png')}));
 }
 assert(!panels[2].equals(panels[3]),'Day and army views must have distinct artwork');
 await p.mouse.move(200,400);
 await p.evaluate(()=>{
  window.sample=[];let last;
  const seal=HeirsMap.seal;
  HeirsMap.seal=(...args)=>{seal(...args);const h=HeirsMap.scene.focus;
   if(h&&!h.town){const event={x:h.x,y:h.y,dir:h.dir,dx:h.dx,dy:h.dy,step:h.step,move:h.move,pose:HeirsMap.pose(h)};
    const sig=JSON.stringify(event);if(sig!==last){last=sig;sample.push({time:Math.round(performance.now()),...event})}}
  }
 });
 for(const [key,dx,dir,name]of [['Numpad6',1,8,'outward'],['Numpad4',-1,128,'west']]){
  const start=await scene();
  for(let i=0;i<2;i++){
   await p.keyboard.press(key,{delay:105});
   if(!i)await wait(500);
   if(await p.evaluate(()=>sample.some(a=>a.dx)))break;
  }
  await p.waitForFunction(x=>HeirsMap.scene.focus.x===x,start.focus.x+dx,{timeout:16000});await wait(380);
  const end=await scene(),frames=await p.evaluate(()=>sample.splice(0));
  const elapsed=frames.at(-1).time-frames[0].time;
  traces.push({key,elapsed,frames});
  console.log(name,end.focus.x,end.focus.y,elapsed,frames.length,end.focus.move);
  assert.equal(end.focus.dir,dir);assert.equal(end.focus.y,start.focus.y);
  assert.equal(end.focus.move,start.focus.move-100);
  assert(frames.some(f=>f.pose.walking&&f.dx*dx>0));
  assert.deepEqual(end.focus.army,initial.focus.army);await shot(name);
 }
 const final=await scene();
 assert.equal(final.focus.x,initial.focus.x);assert.equal(final.stats.errors,0);
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(output,'map-run.json'),JSON.stringify({check,initial,final,traces,errors},null,2)+'\n');
 console.log('PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
