// node tests/adventure/loot.cjs [docs directory or page URL] [output directory]
// ENTRY can override the page. RU=1 switches to Russian. DPR=2 tests Retina.
// All changes are confined to the game's virtual filesystem in a fresh browser.
'use strict';
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL,fileURLToPath}=require('node:url');
const assert=require('node:assert/strict');
const entry=process.env.ENTRY||process.argv[2]||path.resolve(__dirname,'../../docs');
const url=/^(file|https?):/i.test(entry)?entry:
 pathToFileURL(fs.statSync(entry).isDirectory()?path.join(entry,'index.html'):entry).href;
const out=path.resolve(process.argv[3]||(process.env.ENTRY&&process.argv[2])||'loot-results');
const astrolabe=41;
fs.mkdirSync(out,{recursive:true});

function prepare(id){
 const file='/game/maps/BROKENA.MP2',map=Module.FS.readFile(file).slice();
 const view=new DataView(map.buffer,map.byteOffset,map.byteLength);
 const word=i=>view.getUint16(i,true),w=map[6],h=map[7],tile=(x,y)=>428+20*(x+y*w);
 const enemy=tile(8,36),hero=tile(28,27),near=tile(29,27);
 if(w!==72||h!==72||map[enemy+9]!==183||map[hero+9]!==183)throw Error('Unexpected Broken Alliance layout');
 // Skip the MP2 add-on, castle and resource tables. The two heroes refer
 // to variable-length records through the upper 13 bits of their metadata.
 const start=428+20*w*h;
 let pos=start+4+15*view.getUint32(start,true)+3*(72+144)+1,count=0;
 while(word(pos)){count=word(pos)-1;pos+=2}
 pos+=2;
 const blocks=[null];
 for(let i=0;i<count;i++){
  const len=word(pos);pos+=2;
  blocks.push(map.subarray(pos,pos+len));pos+=len
 }
 const foe=blocks[word(enemy+4)>>3],army=blocks[word(hero+4)>>3];
 if(foe.length!==76||army.length!==76)throw Error('Unexpected hero records');
 // Put the enemy and one peasant immediately east of the blue army.
 // The map stores zero-based artifact IDs. The engine reports them from 1.
 foe.set([1,0,255,255,255,255,1,0,0,0,0,0,0,0,0,0],1);
 foe.set([id-1,255,255],19);
 army.set([1,2,10,255,255,255,100,0,30,0,0,0,0,0,0,0],1);
 const empty=map.slice(near+2,near+20);
 map.set(map.slice(enemy+2,enemy+20),near+2);map.set(empty,enemy+2);
 map[near+3]=7;map[hero+3]=0;
 Module.FS.writeFile(file,map);
 for(const name of ['/storage/.fheroes2/fheroes2.cfg','/fheroes2.cfg']){
  const cfg=Module.FS.readFile(name,{encoding:'utf8'});
  Module.FS.writeFile(name,cfg.replace('auto resolve battles = off','auto resolve battles = on'));
 }
}

function inspect(){
 const boxes=HeirsInk.boxes,map=HeirsMap.scene;
 const glyphs=boxes.flatMap(s=>Array.from(s.glyphs.values(),({x,y,w,h,kind,id,title})=>({x,y,w,h,kind,id,title})));
 const trophy=glyphs.find(g=>g.kind==='trophy'),heading=glyphs.find(g=>g.kind==='outcome');
 const shell=boxes.find(s=>Array.from(s.glyphs.values()).some(g=>g.kind==='trophy'));
 const controls=shell?Array.from(shell.controls.values(),({key,x,w})=>({key,offset:x+w/2-shell.x-shell.w/2})):[];
 const state={controls,trophy,glyphs,map:HeirsMap.active,dialog:!!HeirsMap.dialog,errors:HeirsInk.stats.errors};
 if(!heading||!trophy)return state;
 // Sample only the HD lettering layer. The popup may cover the trophy,
 // but the top of the underlying illustration must remain opaque.
 const canvas=document.getElementById('lettering'),ctx=canvas.getContext('2d');
 const sx=canvas.width/map.w,sy=canvas.height/map.h;
 function sample(g,height){
  const rgba=ctx.getImageData((g.x+10)*sx,(g.y+5)*sy,(g.w-20)*sx,height*sy).data;
  let opaque=0,gold=0;
  for(let i=0;i<rgba.length;i+=4){
   if(rgba[i+3]>245)opaque++;
   if(rgba[i]>130&&rgba[i]>rgba[i+2]*1.2&&rgba[i+3]>175)gold++
  }
  return {opacity:opaque*4/rgba.length,gold:gold*4/rgba.length}
 }
 return {...state,art:sample(trophy,trophy.h-10),header:sample(heading,18)}
}

(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:+process.env.DPR||1});
 const errors=[],trace={};p.on('pageerror',e=>errors.push(e.message));
 const key=k=>p.keyboard.press(k,{delay:85});
 const shot=async name=>{
  trace[name]=await p.evaluate(inspect);
  await p.screenshot({path:path.join(out,name+'.jpg'),quality:94});
  return trace[name]
 };
 try{
  if(process.env.RU==='1')await p.addInitScript(()=>localStorage.setItem('enroth.language','ru'));
  // Chrome isolates individual file URLs. Give local art and the test page
  // one private origin so the HD canvas can be read without a real server.
  let page=url;
  if(url.startsWith('file:')){
   const local=fileURLToPath(url),root=path.dirname(local),base='http://127.0.0.1';
   await p.route('**/*',route=>{
    const request=new URL(route.request().url()),file=path.resolve(root,'.'+decodeURIComponent(request.pathname));
    if(request.origin!==base||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file})
   });
   page=base+'/'+path.basename(local)
  }
  await p.goto(page,{timeout:180000});
  await p.waitForFunction(()=>window.__amberReady,null,{timeout:url.startsWith('file:')?45000:240000});
  await p.evaluate(prepare,astrolabe);
  for(const selector of ['#play','.standard','button[value="brokena.mp2"]','.begin'])await p.locator(selector).first().click();
  await p.waitForFunction(()=>HeirsMap.active&&HeirsMap.scene.focus?.army);
  await p.waitForTimeout(800);
  await key('Numpad6');await p.waitForTimeout(450);await key('Numpad6');
  await p.waitForFunction(()=>HeirsInk.boxes.some(b=>Array.from(b.glyphs.values()).some(g=>g.kind==='outcome')));
  await shot('victory');
  // Accept the battle summary. The trophy reuses that window but should
  // replace its pair of quick-battle actions with one centred OK button.
  await key('Enter');
  await p.waitForFunction(()=>HeirsInk.boxes.some(b=>Array.from(b.glyphs.values()).some(g=>g.kind==='trophy')));
  await p.waitForTimeout(400);
  const first=await shot('trophy');
  assert.equal(first.trophy?.id,astrolabe);assert(first.trophy.title);
  const point=await p.evaluate(g=>{
   const r=document.querySelector('#canvas').getBoundingClientRect(),m=HeirsMap.scene;
   return [r.x+(g.x+g.w/2)*r.width/m.w,r.y+(g.y+g.h/2)*r.height/m.h]
  },first.trophy);
  await p.mouse.move(...point);await p.mouse.down({button:'right'});await p.waitForTimeout(480);
  const info=await shot('detail');
  await p.mouse.up({button:'right'});await p.waitForTimeout(540);
  const back=await shot('back');
  await key('Enter');await p.waitForFunction(()=>HeirsMap.active&&!HeirsMap.dialog);
  const end=await shot('end');
  assert(info.glyphs.some(g=>g.kind==='relic'&&g.id===astrolabe-1),'Missing artifact information');
  assert(info.header?.opacity>.95,'Underlying trophy panel disappeared');
  for(const s of [first,back]){
   assert.deepEqual(s.trophy,first.trophy);
   assert(s.art?.gold>.08&&s.art.opacity>.95,'Blank astrolabe');
   assert.deepEqual(s.controls.map(b=>b.key),[1],'Quick-battle controls still visible');
   assert(Math.abs(s.controls[0].offset)<=4,'Off-centre confirmation button');
  }
  assert(!end.trophy);assert.equal(end.errors,0);assert.deepEqual(errors,[]);
  console.log('PASS loot',first.trophy.title)
 }catch(e){
  await p.screenshot({path:path.join(out,'failure.jpg')}).catch(()=>{});
  throw e
 }finally{
  fs.writeFileSync(path.join(out,'loot.json'),JSON.stringify({errors,trace},null,1)+'\n');
  await browser.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1});
