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
   window.players=[];window.overlaps=[];
   const connect=AudioNode.prototype.connect;
   AudioNode.prototype.connect=function(dest,...args){
    if(this instanceof GainNode&&dest===this.context.destination){
     window.meter=this.context.createAnalyser();
     connect.call(this,meter)
    }
    return connect.call(this,dest,...args)
   };
   window.Audio=class extends Audio{
    constructor(url){super(url);window.players.push(this)}
    play(){
     // Catch even one frame of overlap. Waiting for a fade to settle hides it.
     const previous=players.find(a=>a!==this&&!a.paused);
     if(previous)overlaps.push([previous.src,this.src]);
     return super.play()
    }
   }
  });
  const ready=()=>p.waitForFunction(()=>window.__amberReady,null,{timeout:60000});
  const audible=file=>p.waitForFunction(name=>players.filter(a=>!a.paused&&a.volume>0).length===1&&
   players.some(a=>new URL(a.src).pathname.endsWith(name)&&!a.paused&&a.volume>0&&a.currentTime>0),file,{timeout:7500});
  await p.goto(process.env.ENTRY||pathToFileURL(path.resolve(__dirname,'../../docs/index.html')).href);
  await ready();
  const toggle=p.locator('#scroll [data-k=lounge]');
  await p.click('#settings');
  assert.ok(await toggle.isChecked());
  await audible('/map-lounge.mp3');
  await toggle.uncheck();await audible('/map.mp3');
  assert.deepEqual(await p.evaluate(()=>overlaps),[]);
  await p.reload();await ready();await p.click('#settings');
  assert.equal(await toggle.isChecked(),false);
  await audible('/map.mp3');
  await toggle.check();await audible('/map-lounge.mp3');
  await p.click('#accept');
  for(const scene of ['castle','battle','map']){
   await p.evaluate(name=>Score.scene(name),scene);
   await audible('/'+scene+'-lounge.mp3')
  }
  await p.evaluate(()=>{for(const scene of ['castle','battle','map','battle','map'])Score.scene(scene)});
  await audible('/map-lounge.mp3');
  for(const button of ['#gallery','.rg-next','.rg-edition']){
   const count=await p.evaluate(()=>players.length);
   await p.click(button);
   await p.waitForFunction(n=>players.length>n&&players.some(a=>a.src.startsWith('blob:')&&!a.paused&&a.currentTime>0),count);
  }
  await p.click('.rg-close');
  await audible('/map-lounge.mp3');
  await p.click('#play');
  await p.waitForFunction(()=>HeirsMusic.ready(42),null,{timeout:15000});
  await p.waitForFunction(()=>players.every(a=>a.paused||a.volume===0));
  await p.evaluate(()=>{Score.scene('castle');Score.unlock()});
  assert.equal(await p.evaluate(()=>players.some(a=>!a.paused)),false);
  assert.deepEqual(await p.evaluate(()=>overlaps),[]);
  // The engine's scenario picker can sleep without handling SDL focus
  // events. Check the final output while it still plays the same cue.
  const signal=()=>p.waitForFunction(()=>{
   if(!window.meter)return false;
   const data=new Float32Array(meter.fftSize);
   meter.getFloatTimeDomainData(data);
   return data.some(value=>Math.abs(value)>.0001)
  },null,{timeout:8000});
  await signal();
  await p.evaluate(()=>{
   Object.defineProperty(document,'hidden',{value:true,configurable:true});
   document.dispatchEvent(new Event('visibilitychange'))
  });
  await p.waitForTimeout(500);
  assert.equal(await p.evaluate(()=>{
   const data=new Float32Array(meter.fftSize);
   meter.getFloatTimeDomainData(data);
   return data.every(value=>value===0)
  }),true);
  await p.evaluate(()=>{
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'))
  });
  await signal();
  const stats=await p.evaluate(()=>HeirsMusic.stats);
  assert.ok(stats.arrangements>0);assert.equal(stats.failures,0);assert.equal(stats.fallbacks,0);
  assert.deepEqual(errors,[]);
  console.log('PASS one player across title, editions, quick changes, towns and game',stats)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
