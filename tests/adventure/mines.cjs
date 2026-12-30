// node tests/adventure/mines.cjs [docs directory or page URL] [output directory]
// ENTRY overrides the page. SITE=mine|sawmill|lab, DPR=2. HOTSEAT=1 tests
// a second player taking the same ore mine instead of waiting for the AI.
'use strict';
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const entry=process.env.ENTRY||process.argv[2]||path.resolve(__dirname,'../../docs');
const url=/^(file|https?):/i.test(entry)?entry:
 pathToFileURL(fs.statSync(entry).isDirectory()?path.join(entry,'index.html'):entry).href;
const out=path.resolve(process.argv[3]||(process.env.ENTRY&&process.argv[2])||'mine-results');
const hotseat=process.env.HOTSEAT==='1',site=process.env.SITE||'mine';
const sites={mine:[37,22,23,2],sawmill:[23,22,29,0],lab:[41,18,1,1]};
assert(sites[site]&&(!hotseat||site==='mine'));
const [x,y,object,yieldId]=sites[site];
fs.mkdirSync(out,{recursive:true});

function prepare({x,y,object,hotseat}){
 // Move only the starting pieces, not the production site. Keep the MP2
 // mine's metadata, access rules, income and ownership table intact.
 const file='/game/maps/BROKENA.MP2',map=Module.FS.readFile(file).slice();
 const tile=(a,b)=>428+20*(a+b*map[6]);
 if(map[6]!==72||map[7]!==72||map[tile(x,y)+9]!==128+object)throw Error('Unexpected production site');
 function move(from,to,oldId,newId,sprite){
  if(map[from+9]!==oldId)throw Error('Unexpected Broken Alliance layout');
  map.set(map.slice(from+2,from+20),to+2);
  map.set(map.slice(tile(28,29)+2,tile(28,29)+20),from+2);
  map[to+9]=newId;map[to+3]=sprite
 }
 move(tile(28,27),tile(x,y+1),183,183,0);
 if(hotseat)move(tile(8,36),tile(38,23),183,183,7);
 // Keep the same astrolabe as the loot test visible in the field.
 if(object===23)move(tile(57,9),tile(38,24),244,169,81);
 Module.FS.writeFile(file,map);
 const trace=window.mineTrace={turns:[],tokens:[],flags:{}};
 const view=HeirsMap.view,token=HeirsTreasury.token,draw=CanvasRenderingContext2D.prototype.drawImage;
 HeirsMap.view=function(...args){
  view(...args);
  const ui=HeirsMap.ui,m=HeirsMap.scene;
  if(ui?.[12]===5){
   const current=[m.color,ui[16],m.funds[6]];
   if(String(current)!==String(trace.turns.at(-1)))trace.turns.push(current)
  }
 };
 HeirsTreasury.token=function(c,id,...args){
  if(!trace.tokens.includes(id))trace.tokens.push(id);
  return token.call(this,c,id,...args)
 };
 // Check the actual silk drawn above the roof. A rider's own pennant
 // originates near his feet and must not count as a flag on a building.
 CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
  if(this.canvas.id==='landscape'&&image.src?.includes('pennants.webp')){
   const m=HeirsMap.scene,t=this.getTransform(),cx=m.left+m.width/2,cy=m.top+m.height/2;
   const dx=(t.e*m.w/this.canvas.width-cx)/m.zoom+cx-m.x-(x-m.ox+.5)*32;
   const dy=(t.f*m.h/this.canvas.height-cy)/m.zoom+cy-m.y-(y-m.oy+.5)*32;
   if(dx>2&&dx<20&&dy<-13&&dy>-34){
    const row=Math.floor(args[1]*6/image.naturalHeight);
    trace.flags[row]=(trace.flags[row]||0)+1
   }
  }
  return draw.call(this,image,...args)
 }
}

(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:+process.env.DPR||1});
 const trace={},errors=[];p.on('pageerror',e=>errors.push(e.message));
 const key=k=>p.keyboard.press(k,{delay:85}),wait=ms=>p.waitForTimeout(ms);
 const state=()=>p.evaluate(({x,y})=>{
  const m=HeirsMap.scene,q=m.blocks.find(q=>m.ox+q.x===x&&m.oy+q.y===y);
  return {day:m.day,color:m.color,gold:m.funds[6],focus:[m.focus?.x,m.focus?.y],signature:m.signature,
   obj:q?.obj,owner:q?.owner,resource:q?.mine,ui:HeirsMap.ui,dialog:!!HeirsMap.dialog,
   errors:HeirsMap.stats.errors,...window.mineTrace}
 },{x,y});
 const shot=async label=>{
  trace[label]=await state();
  await p.screenshot({path:path.join(out,label+'.jpg'),quality:94});
  return trace[label]
 };
 const dismiss=async()=>{
  await p.waitForFunction(()=>HeirsMap.dialog);
  await key('Enter');await p.waitForFunction(()=>HeirsMap.active&&!HeirsMap.dialog);
  await wait(650)
 };
 const step=async(k,target)=>{
  await key(k);await wait(550);
  const s=await state();
  if(!s.dialog&&s.focus[1]!==target){await key(k);await wait(650)}
 };
 try{
  await p.goto(url,{timeout:180000});
  await p.waitForFunction(()=>window.__amberReady,null,{timeout:url.startsWith('file:')?45000:240000});
  await p.evaluate(prepare,{x,y,object,hotseat});
  const mode=hotseat?['button:has-text("Hot seat")','button:has-text("2 players")']:['.standard'];
  for(const s of ['#play',...mode,'button[value="brokena.mp2"]','.begin'])await p.locator(s).first().click();
  if(hotseat)await dismiss();
  await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army);
  await wait(850);
  const start=await shot('neutral');
  assert.deepEqual(start.focus,[x,y+1]);assert.equal(start.obj,object);
  assert.equal(start.owner,-1);assert.equal(start.resource,yieldId);
  if(site==='mine')assert(start.tokens.includes(40),'Missing astrolabe');
  await step('Numpad8',y);await dismiss();
  const held=await shot('captured');
  assert.deepEqual(held.focus,[x,y]);assert.equal(held.owner,0);assert.equal(held.resource,yieldId);
  assert(held.flags[0]>0,'No blue flag under the rider');
  await step('Numpad2',y+1);await wait(400);
  const left=await shot('departed');
  assert.deepEqual(left.focus,start.focus);assert.equal(left.owner,0);
  assert(left.flags[0]>held.flags[0]);assert.notEqual(left.signature,start.signature);
  if(hotseat)await step('Numpad2',y+2);
  await key('e');await wait(180);
  if((await state()).dialog)await key('Enter');
  if(hotseat){
   await p.waitForFunction(()=>HeirsMap.dialog&&HeirsMap.scene.color===1);
   await dismiss();const green=await shot('green');
   assert.equal(green.owner,0,'The flag changed with the viewer');
   await step('Numpad7',y);await dismiss();
   const taken=await shot('recaptured');
   assert.equal(taken.owner,1);assert(taken.flags[1]>0,'Missing green flag');
   await step('Numpad2',y+1);await wait(400);
   const end=await shot('green-departed');
   assert.equal(end.owner,1);assert(end.flags[1]>taken.flags[1])
  }else{
   await p.waitForFunction(()=>HeirsMap.ui[12]===5);
   await shot('rival');
   await p.waitForFunction(()=>HeirsMap.scene.day===2&&!HeirsMap.ui[16]);
   await wait(450);const next=await shot('next');
   assert(next.turns.length>0);
   for(const turn of next.turns)assert.deepEqual(turn,[left.color,1,left.gold],'Rival funds or radar exposed');
   assert.equal(next.owner,0);assert.equal(next.resource,yieldId)
  }
  assert.equal((await state()).errors,0);assert.deepEqual(errors,[]);
  console.log('PASS',site,hotseat?'recapture':'rival turn')
 }catch(e){
  await p.screenshot({path:path.join(out,'failure.jpg')}).catch(()=>{});
  throw e
 }finally{
  fs.writeFileSync(path.join(out,'mines.json'),JSON.stringify({errors,trace},null,1)+'\n');
  await browser.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1});
