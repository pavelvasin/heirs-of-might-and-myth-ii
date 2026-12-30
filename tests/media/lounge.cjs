// Requires playwright-core with Chromium. Use an isolated profile and the
// offline edition, which cannot use fetch() or Web Audio for local MP3s.
'use strict';
const path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   window.players=[];
   window.Audio=class extends Audio{
    constructor(url){super(url);window.players.push(this)}
   }
  });
  const ready=()=>p.waitForFunction(()=>window.__amberReady,null,{timeout:60000});
  const audible=file=>p.waitForFunction(name=>players.filter(a=>!a.paused&&a.volume>0).length===1&&
   players.some(a=>a.src.endsWith(name)&&!a.paused&&a.volume>0&&a.currentTime>0),file,{timeout:7500});
  await p.goto(pathToFileURL(path.resolve(__dirname,'../../docs/index.html')).href);
  await ready();
  const toggle=p.locator('#scroll [data-k=lounge]');
  await p.click('#settings');
  assert.ok(await toggle.isChecked());
  await audible('/map-lounge.mp3');
  await toggle.uncheck();await audible('/map.mp3');
  await p.reload();await ready();await p.click('#settings');
  assert.equal(await toggle.isChecked(),false);
  await audible('/map.mp3');
  await toggle.check();await audible('/map-lounge.mp3');
  await p.click('#accept');
  for(const scene of ['castle','battle','map']){
   await p.evaluate(name=>Score.scene(name),scene);
   await audible('/'+scene+'-lounge.mp3')
  }
  await p.click('#play');
  await p.waitForFunction(()=>HeirsMusic.ready(42),null,{timeout:15000});
  await p.waitForFunction(()=>players.every(a=>a.paused||a.volume===0));
  const stats=await p.evaluate(()=>HeirsMusic.stats);
  assert.ok(stats.arrangements>0);assert.equal(stats.failures,0);assert.equal(stats.fallbacks,0);
  assert.deepEqual(errors,[]);
  console.log('PASS title, persisted edition, atlas, bestiary and in-game menu',stats)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
