// Run with Playwright and Chromium. No persistent context, no real player saves.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),url=require('node:url');
const output=path.resolve(process.argv[2]||'adventure-results');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:+process.env.DPR||1});
 const errors=[],traces=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url().split('/').at(-1)));
 const wait=n=>p.waitForTimeout(n),shot=name=>p.screenshot({path:path.join(output,name+'.jpg'),quality:94});
 const web=process.env.ENTRY||url.pathToFileURL(path.join(__dirname,'../../docs/index.html')).href;
 await p.goto(web,{timeout:480000});await p.waitForFunction(()=>window.__amberReady,null,{timeout:900000});
 const check=await p.evaluate(()=>{
  const faces=[1,2,4,8,16,32,64,128].map(dir=>HeirsMap.pose({dir,step:0,dx:0,dy:0}));
  return {faces,loaded:Actors.loaded,pages:Actors.pages,volumes:HeirsMedia.counters.volumes,maps:AtlasData.length}
 });
 console.log('ready',check);
 assert.equal(check.loaded,66);assert.equal(check.volumes,34);assert.equal(check.maps,97);
 assert.deepEqual(check.faces.map(f=>f.flip),[true,false,false,false,false,false,true,true]);
 assert.equal(new Set(check.faces.map(f=>JSON.stringify(f))).size,8);
 for(const s of ['#play','.standard','.begin'])await p.locator(s).first().click({timeout:18000});
 await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army,null,{timeout:20000});
 await wait(700);
 const scene=()=>p.evaluate(()=>{const {focus,towns,day}=HeirsMap.scene;return {focus,towns,day,stats:HeirsMap.stats,ui:HeirsMap.ui,controls:HeirsMap.controls}});
 const initial=await scene();console.log('initial',initial);await shot('east');
 assert.equal(initial.ui[15],9);assert.equal(initial.focus.army.length,5);assert(initial.focus.army.some(t=>t?.count>0));
 assert.equal(initial.towns[0].build,1);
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
