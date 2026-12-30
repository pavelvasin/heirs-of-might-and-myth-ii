// node tests/adventure/siege.cjs [docs directory or page URL] [output directory]
// ENTRY overrides the page. RACE=0..5, DPR=2, FORT=19 for two turrets and a moat.
// With ENTRY set, the first argument alone can be the output directory.
// Use a clean context. Only the disposable in-memory map changes.
'use strict';
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

const entry=process.env.ENTRY||process.argv[2]||path.resolve(__dirname,'../../docs');
const url=/^(file|https?):/i.test(entry)?entry:
 pathToFileURL(fs.statSync(entry).isDirectory()?path.join(entry,'index.html'):entry).href;
const out=path.resolve(process.argv[3]||(process.env.ENTRY&&process.argv[2])||'siege-results');
const race=Number(process.env.RACE||0),fort=Number(process.env.FORT||19);
assert(Number.isInteger(race)&&race>=0&&race<6);
assert(Number.isInteger(fort)&&fort>=0&&fort<=255);
fs.mkdirSync(out,{recursive:true});

function prepare({race,fort}){
 // Broken Alliance starts the blue hero two steps due south of a castle.
 // Keep its terrain, gate, rules and fog intact, and give it a hostile garrison.
 const file='/game/maps/BROKENA.MP2',map=Module.FS.readFile(file).slice();
 const view=new DataView(map.buffer,map.byteOffset,map.byteLength);
 const word=i=>view.getUint16(i,true),w=map[6],h=map[7],tile=(x,y)=>428+20*(x+y*w);
 const gate=tile(28,25),hero=tile(28,27);
 if(w!==72||h!==72||map[gate+9]!==177||map[hero+9]!==183)throw Error('Unexpected Broken Alliance layout');
 // MP2 add-ons, castle and resource tables precede the variable-length object records.
 const start=428+20*w*h;
 let pos=start+4+15*view.getUint32(start,true)+3*(72+144)+1,count=0;
 while(word(pos)){count=word(pos)-1;pos+=2}
 pos+=2;
 const blocks=[null];
 for(let i=0;i<count;i++){
  const len=word(pos);pos+=2;
  blocks.push(map.subarray(pos,pos+len));pos+=len
 }
 const town=blocks[word(gate+4)>>3],army=blocks[word(hero+4)>>3];
 if(town.length!==70||town[0]!==0||town[39]!==1||army.length!==76)throw Error('Unexpected castle or hero record');
 town.set([1,1,0,fort,8,0,0,1,0,1,255,255,255,20,0,6,0,0,0,0,0,0,0]);town[38]=race;
 army.set([1,1,10,255,255,255,50,0,20,0,0,0,0,0,0,0],1);
 // Expert Ballistics guarantees two hits even though the targets vary.
 army.set([1,10,255,255,255,255,255,255,255,3,0,0,0,0,0,0,0],27);
 Module.FS.writeFile(file,map);
}

function observe(){
 // Read copies at presentation time. Do not retain Wasm heap views.
 const trace=window.siegeTrace={states:[],messages:[],painted:[],impacts:[],positions:[],turn:false,badges:0};
 const show=Muster.show,status=Muster.status,prop=HeirsLand.prop;
 let prev='';
 Muster.show=function(...args){
  const result=show.apply(this,args);
  const field=args[0];
  if(field?.counters.length&&field.counters.every(b=>b.replaced)&&field.badges.length>=field.counters.length)
   trace.badges=Math.max(trace.badges,field.counters.length);
  const frame=HeirsBattle.stats.frames,units=HeirsBattle.units;
  if(units.some(u=>!(u.flags&512)&&(u.flags&32)))trace.turn=true;
  const knight=units.find(u=>u.id===10&&!(u.flags&512));
  const last=trace.positions.at(-1);
  if(knight&&(last?.x!==knight.x||last?.y!==knight.y))trace.positions.push({frame,x:knight.x,y:knight.y});
  const state=HeirsLand.siegeState;
  if(state){
   const key=JSON.stringify(state);
   if(key!==prev){prev=key;trace.states.push({frame,...JSON.parse(key)})}
  }
  return result
 };
 Muster.status=function(heap,ptr,len,upper){
  if(heap&&len&&upper){
   const bytes=heap.subarray(ptr,ptr+len);
   let text=new TextDecoder().decode(bytes).trim();
   if(text.includes('�'))text=new TextDecoder(window.English?'windows-1252':'windows-1251').decode(bytes).trim();
   if(text&&trace.messages.at(-1)!==text)trace.messages.push(text)
  }
  return status.apply(this,arguments)
 };
 HeirsLand.prop=function(kind,x,y,w,h,code,slot,action,frame){
  const item=prop.apply(this,arguments);
  if(kind===4&&item)trace.impacts.push({hit:!!code,slot,frame});
  return item
 };
 const draw=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.fillText=function(text){
  if(this.canvas.id==='muster-orders'&&trace.messages.includes(text)&&trace.painted.at(-1)!==text)trace.painted.push(text);
  return draw.apply(this,arguments)
 }
}

(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:+process.env.DPR||1});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const key=k=>p.keyboard.press(k,{delay:85});
 const shot=name=>p.screenshot({path:path.join(out,name+'.jpg'),quality:94});
 try{
  await p.goto(url,{timeout:180000});
  await p.waitForFunction(()=>window.__amberReady||/Unable to start|Не удалось запустить/.test(document.querySelector('#status')?.textContent),
   null,{timeout:url.startsWith('file:')?45000:240000});
  const problem=await p.evaluate(()=>window.__amberReady?'':document.querySelector('#status').textContent);
  if(problem)throw Error(problem);
  await p.evaluate(prepare,{race,fort});
  await p.evaluate(observe);
  for(const selector of ['#play','.standard','button[value="brokena.mp2"]','.begin'])await p.locator(selector).first().click();
  await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army);
  await p.waitForTimeout(800);
  assert.deepEqual(await p.evaluate(()=>{const f=HeirsMap.scene.focus;return [f.x,f.y]}),[28,27]);
  // Preview and confirm one step. Some builds execute a step on the first keypress.
  for(let i=0;i<6;i++){
   if(await p.evaluate(()=>HeirsBattle.active||!HeirsMap.active))break;
   await key('Numpad8');await p.waitForTimeout(650)
  }
  await p.waitForFunction(()=>HeirsBattle.active,null,{timeout:15000});
  await shot('entrance');
  await p.waitForFunction(()=>HeirsBattle.stats.frames>3,null,{timeout:30000});
  await shot('launch');
  await p.waitForFunction(()=>siegeTrace.impacts.length>0||HeirsBattle.stats.frames>24);
  await shot('impact');
  await p.waitForFunction(()=>siegeTrace.turn,null,{timeout:45000});
  await shot('breach');
  // The game prompts for confirmation after A. A real position change
  // distinguishes the charge from the idle animation of a stationary troop.
  const before=await p.evaluate(()=>siegeTrace.positions.length);
  await key('a');await p.waitForTimeout(480);await key('Enter');
  await p.waitForFunction(n=>siegeTrace.positions.length>=n+5,before,{timeout:18000});
  await shot('auto');
  await p.waitForFunction(()=>siegeTrace.messages.length>=2,null,{timeout:20000});
  await p.waitForTimeout(180);await shot('message');
  const result=await p.evaluate(()=>({...siegeTrace,land:HeirsLand.stats,battle:HeirsBattle.stats}));
  fs.writeFileSync(path.join(out,'siege.json'),JSON.stringify({...result,errors},null,1)+'\n');
  const {battle,land,states,messages,painted,impacts}=result;
  assert.deepEqual(errors,[]);
  assert.equal(battle.errors,0);assert.equal(land.errors,0);assert.equal(battle.fallbacks,0);
  assert(land.siege>0,'No HD siege parts painted');
  // Battle::Arena identifies each structure by its board cell. The keep
  // has its own slot. Only the two outer towers can have archers.
  const first=states[0];
  assert(first,'No siege state at the time of presentation');
  assert.equal(first.race,1<<race);assert.equal(!!first.moat,!!(fort&16));
  const defences={'-1':2,19:fort&1?2:1,85:fort&2?2:1,40:1,62:1,50:2};
  for(const [slot,value] of Object.entries(defences))assert.equal(first.parts[slot]?.state,value,'Wrong tower or gate at '+slot);
  const walls=[8,29,73,96];
  for(const slot of walls)assert.equal(first.parts[slot]?.state,first.fortified?3:2,'Wrong wall at '+slot);
  assert(states.some(s=>walls.some(slot=>s.parts[slot]?.state<first.parts[slot].state)),'No wall damage');
  const frames=new Set(states.map(s=>s.parts[77]?.frame).filter(n=>n>0));
  assert(frames.size>=3,'Missing catapult motion');
  assert(impacts.some(e=>e.hit),'No hit effect');
  assert(messages.length>=2&&painted.length>=2,'Missing combat messages');
  assert(result.badges>=3,'Expected illustrated counters for both armies');
  console.log('PASS siege',{race,fort,frames:battle.frames,parts:land.siege,catapult:frames.size,painted});
 }catch(e){
  await shot('failure').catch(()=>{});
  const trace=await p.evaluate(()=>window.siegeTrace).catch(()=>null);
  fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({errors,trace},null,1)+'\n');
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
