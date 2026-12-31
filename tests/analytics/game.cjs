// node tests/analytics/game.cjs — needs playwright-core and Chromium.
// Local game, isolated browser profile, in-memory event sink. LANG_GAME=ru
// checks the other set of native confirmation dialogs.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright-core');
const docs=path.resolve(__dirname,'../../docs'),origin='http://127.0.0.1';
(async()=>{
 const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chromium'});
 try{
  const p=await browser.newPage({viewport:{width:960,height:600},serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(docs,'.'+decodeURIComponent(url.pathname));
   if(url.origin!==origin||!file.startsWith(docs+path.sep))return route.abort();
   if(url.pathname==='/analytics.js')return route.fulfill({contentType:'application/javascript',body:''});
   return route.fulfill({path:file})
  });
  await p.addInitScript(lang=>{
   localStorage.setItem('enroth.language',lang);
   window.events=[];window.menus=0;
   window.HeirsStats={event:(...args)=>events.push(args),menu:()=>menus++}
  },process.env.LANG_GAME||'en');
  const ready=()=>p.waitForFunction(()=>window.__amberReady,null,{timeout:90000});
  const key=k=>p.keyboard.press(k,{delay:90}),click=(x,y)=>p.mouse.click(x,y,{delay:90});
  const read=()=>p.evaluate(()=>events.filter(e=>e[0]!=='ready'&&e[0]!=='enter'));
  const map=()=>p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army&&!HeirsCastle.covered);
  const offer=()=>p.waitForFunction(()=>HeirsInk.boxes.some(s=>s.offer)&&!document.getElementById('lettering').hidden);
  const town=()=>p.waitForFunction(()=>HeirsCastle.active&&HeirsCastle.view?.spots.length&&!HeirsInk.boxes.some(s=>s.offer));
  const dialog=text=>p.waitForFunction(labels=>HeirsInk.lines.some(l=>labels.includes(l.text)),text);
  await p.goto(origin+'/index.html');await ready();
  for(const s of ['#play','.standard','.setup'])await p.locator(s).first().click();
  await p.waitForFunction(()=>HeirsSetup.active);
  await p.waitForTimeout(500);await key('Escape');
  await p.locator('.standard').first().click();
  await p.locator('.begin').waitFor();
  assert.equal(await p.evaluate(()=>menus),2);
  const index=await p.evaluate(()=>AtlasData.findIndex(m=>m.file.toLowerCase()===document.querySelector('.scroll button.active').value));
  assert(index>=0);assert.deepEqual(await read(),[]);
  await p.locator('.begin').click();await map();
  await p.waitForTimeout(1100); // Native fade before accepting input.
  assert.deepEqual(await read(),[['play',index]]);
  for(const [direction,dx] of [['Numpad6',1],['Numpad4',-1]]){
   const x=await p.evaluate(()=>HeirsMap.scene.focus.x);
   await key(direction);await p.waitForTimeout(500);
   if(await p.evaluate(x=>HeirsMap.scene.focus.x===x,x))await key(direction);
   await p.waitForFunction(x=>HeirsMap.scene.focus.x===x,x+dx);
   await p.waitForTimeout(400)
  }
  await key('t');await p.waitForFunction(()=>HeirsMap.scene.focus?.town);
  await key('Enter');await town();
  const [x,y]=await p.evaluate(()=>{
   const v=HeirsCastle.view,W=Math.max(1120,800*v.w/v.h),H=W*v.h/v.w;
   const spot=v.spots.find(s=>s.actual>=20&&s.count>0),a=HeirsCastle.targets.find(t=>t.label==='house'+spot.id);
   return [(a.x+a.w/2)*960/W,(a.y+a.h/2)*600/H]
  });
  await click(x,y);await offer();await key('Escape');await town();
  assert.deepEqual(await read(),[['play',index],['move'],['move'],['town']]);
  await click(x,y);await offer();
  const order=await p.evaluate(()=>HeirsInk.boxes.find(s=>s.offer).offer);
  await click(order.x+60,order.y+245);await town();await key('Escape');await map();
  await key('s');await dialog(['File to Save:','Сохранить файл:']);await key('Escape');await p.waitForTimeout(500);
  assert.deepEqual((await read()).slice(4),[['recruit']]);
  await key('s');await dialog(['File to Save:','Сохранить файл:']);await key('Enter');
  await dialog(['Game saved successfully.','Игра успешно сохранена.']);await key('Enter');
  await p.waitForTimeout(500);await key('e');await dialog(['End Turn','Окончить ход']);await key('Enter');
  await p.waitForFunction(()=>HeirsMap.scene?.day===2&&HeirsMap.active&&!HeirsMap.ui[16]);
  assert.deepEqual((await read()).slice(5),[['save'],['turn']]);
  // Load from inside the game, bypassing the web menu.
  await p.waitForTimeout(500);await key('l');await p.waitForTimeout(500);await key('Enter');
  await p.waitForTimeout(900);await key('s');await dialog(['File to Load:','Загрузить файл:']);await key('Enter');
  await p.waitForFunction(()=>HeirsMap.scene?.day===1&&HeirsMap.active&&!HeirsMap.ui[16]);
  await p.waitForTimeout(500);
  assert.deepEqual((await read()).slice(7),[['resume',-1]]);
  // Reproduce the engine's paired departure/arrival signals. Visual effects
  // are optional. The payload must contain no spell, unit or tile details.
  await p.evaluate(()=>{
   HeirsFX.enabled=false;
   HeirsFX.journey(57,28,27,true);
   HeirsFX.journey(57,30,30,false)
  });
  assert.deepEqual((await read()).slice(8),[['spell']]);
  await p.evaluate(()=>Gold.sync());
  await p.reload();await ready();
  for(const s of ['#play','.load','.resume'])await p.locator(s).first().click();
  await dialog(['File to Load:','Загрузить файл:']);
  assert.deepEqual(await read(),[]);await key('Enter');await map();
  assert.deepEqual(await read(),[['resume',-1]]);
  // Simulate the game's final movie requests without unpacking video data.
  await p.evaluate(()=>{
   Module.reels=false;
   for(const file of ['DEFEAT.SMK','WIN.SMK','LOSE.SMK'])HeirsReels.want(file)
  });
  assert.deepEqual((await read()).slice(1),[['victory'],['defeat']]);
  await p.reload();await ready();await p.click('#play');await p.locator('.duel').first().click();
  await p.waitForTimeout(1100);await key('Enter');
  await p.waitForFunction(()=>HeirsBattle.active&&HeirsBattle.stats.frames>4);
  assert.deepEqual(await read(),[['battle']]);assert.deepEqual(errors,[]);
  console.log('PASS game events: cancelled setup, play, moves, town, recruitment, save, turn, both load paths, spell, outcomes, battle')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
