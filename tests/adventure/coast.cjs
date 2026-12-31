// Exercise the adventure painter with actual Isle Maze terrain, a synthetic
// camera and no engine or save files. Run with node tests/adventure/coast.cjs.
const assert=require('node:assert/strict');
const path=require('node:path');
async function probe(){
 const M=window.HeirsMap;
 if(!(await M.ready).every(Boolean))throw Error('Missing adventure art');
 const island=AtlasData.find(m=>m.name==='Isle Maze'),cells=atob(island.cells);
 const terrain=[21,80,139,191,251,312,353,401,424];
 const w=960,h=600,nx=25,ny=19;
 const heap=new Uint8Array(w*h+nx*ny*11*4),blocks=new Int32Array(heap.buffer,w*h);
 const ui=[800,16,144,144,176,224,416,72,488,96,0,0,1,0,0,9];
 const canvas=document.getElementById('landscape'),ctx=canvas.getContext('2d');
 const proto=CanvasRenderingContext2D.prototype,put=proto.putImageData,draw=ctx.drawImage;
 const drawSprite=proto.drawImage,crops=new Set();
 const request=window.requestAnimationFrame;
 let uploads=0,map,offset,tick;
 // Keep the test paced by real animation frames, but measure the cost of
 // the painter separately from the machine's frame interval.
 const raf=()=>new Promise(r=>request.call(window,r));
 window.requestAnimationFrame=callback=>{tick=callback;return 1};
 proto.putImageData=function(image,...args){
  if(image.width===2*image.height)uploads++;
  return put.call(this,image,...args)
 };
 ctx.drawImage=function(image,...args){
  if(image instanceof HTMLCanvasElement&&args.length===4&&image.width>w){
   map=image;offset=ctx.getTransform().e
  }
  return draw.call(this,image,...args)
 };
 window.Gold={pref:{hd:true}};
 function scene(x0,sea=false,side=0,scenery=false,fixture){
  M.begin([w,h,nx,ny,x0,24,0,0,16,16,768,568,island.w,island.h,4,1,1,side],[32,5,34,5,5,5,7900]);
  M.piece(false,18,33,1,side,1,0,0,1,1,0,0,8,900,1000,9,10,18,1);
  M.army(new Uint32Array(10),0);
  blocks.fill(0);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const k=(x+y*nx)*11;
   if(fixture){blocks.set(fixture(x0+x,24+y),k);continue}
   blocks[k]=sea?21:terrain[cells.charCodeAt(x0+x+(24+y)*island.w)&15];
   blocks[k+5]=blocks[k+6]=-1;blocks[k+10]=1
   if(scenery){
    const family=[49,43,44,42,33,26,27,22][y%8];
    blocks[k]=80;blocks[k+1]=family<33?100:99;blocks[k+2]=family;blocks[k+10]=0
   }
  }
  M.ground(heap,w*h);M.seal(heap,0);M.view(heap,0,w,h,ui);M.display(heap,0,w,h)
 }
 function pixels(dx=0){
  const t=map.width/(nx+6);
  return map.getContext('2d').getImageData((6-dx)*t,6*t,18*t,12*t).data
 }
 function check(data,last){
  let black=0,holes=0,drift=0;
  for(let i=0;i<data.length;i+=4){
   if(data[i]+data[i+1]+data[i+2]<38)black++;
   if(data[i+3]<250)holes++;
   if(last&&Math.abs(data[i]-last[i])+Math.abs(data[i+1]-last[i+1])+Math.abs(data[i+2]-last[i+2])>24)drift++
  }
  return {black,holes,drift}
 }
 async function step(x){
  await raf();
  uploads=0;
  const start=M.stats.changes,phases=[],offsets=[];
  for(let i=0;i<4;i++){
   const t=performance.now();
   if(i)tick(t);else scene(x);
   phases.push(+(performance.now()-t).toFixed(2));offsets.push(offset);
   if(M.stats.changes>start)break;
   await raf()
  }
  return {uploads,phases,offsets}
 }
 try{
  scene(1,true);
  const sea=check(pixels());
  const first=await step(6),steps=[];
  for(let x=7;x<=36;x++)steps.push(await step(x));
  // Move back one tile and revisit, checking exactly the same world area.
  const before=pixels(1),reverse=await step(35),back=check(pixels(),before);
  const forward=await step(36),again=check(pixels(1),before);
  const n=M.stats.changes;scene(37,false,1);
  const sideImmediate=M.stats.changes===n+1;
  // A dense forest should not turn into rows of the same tree, nor should
  // the selected silhouette change as a cell moves across the screen.
  proto.drawImage=function(sheet,...args){
   if(this.canvas===map&&args.length===8&&sheet.naturalWidth)crops.add(args.slice(0,4).join(','));
   return drawSprite.call(this,sheet,...args)
  };
  const forest=(x,side,dx)=>{
   scene(x,false,side,true);
   return pixels(dx)
  };
  const original=forest(36,0,0),shifted=forest(37,1,1),restored=forest(36,0,0);
  const grove=check(shifted,original),revisit=check(restored,original);
  const silhouettes=crops.size;
  // Representative engine rows from Broken Alliance. A shadow crosses the
  // gate road, a walkable forest edge continues east, and the lake's top
  // layer crosses both meadow and road. Neither edge may hide a route.
  const fixture=(x,y)=>{
   const row=(obj,set,frame,over,road=-1,pass=1,t=80)=>[t,obj,set,frame,over,road,-1,+(road>=0),obj,0,pass];
   if(y===28&&[26,29,32,35,38].includes(x))return row(128+[10,85,72,14,16][(x-26)/3],48,7,0);
   if(y===31&&x===28)return row(0,44,34,36,31);
   if(y===31&&x>=29&&x<=31)return row(99,44,35,36);
   if(y===31&&x===32)return row(0,27,45,30,0);
   if(y===33&&x>=30&&x<=32)return row(104,x===32?30:0,x===32?7:255,51,x===32?7:-1);
   if(y===34&&x>=28&&x<=32)return row(104,51,54+x-28,0,-1,0);
   if(y===36&&x===30)return row(103,0,255,40,-1,0,21);
   if(y===37&&x===30)return row(103,40,2,0,-1,0,21);
   if(y===37&&x===34)return row(99,0,255,44,-1,0,21);
   return row(0,0,255,0,-1,y<36?1:0,y<36?80:21)
  };
  const sprites=[];
  proto.drawImage=function(sheet,...args){
   if(this.canvas===map&&args.length===8&&sheet.naturalWidth)sprites.push(args);
   return drawSprite.call(this,sheet,...args)
  };
  scene(21,false,1,false,fixture);
  const t=map.width/(nx+6);
  function colour(x,y){
   const data=map.getContext('2d').getImageData((x-21+3.5)*t-4,(y-24+3.5)*t-4,8,8).data;
   return [0,1,2].map(i=>Math.round(data.reduce((n,v,j)=>n+(j%4===i?v:0),0)/64))
  }
  const marks=sprites.filter(a=>a[5]<8*32);
  const landings={
   buildings:new Set(marks.map(a=>a.slice(0,4).join(','))).size,
   reefs:sprites.filter(a=>a[5]>13*32).length,
   gate:colour(28,31),road:colour(32,31),grass:colour(30,33),lake:colour(30,34),
   across:sprites.filter(a=>a[5]<10.5*32&&a[5]+a[7]>10.5*32).length
  };
  const coastView=pixels();
  scene(22,false,0,false,fixture);
  landings.drift=check(pixels(1),coastView).drift;
  // Broken Alliance (46,3) to (47,4) is one rock with four passable
  // centres. A separate blocked rock is the only visible obstacle.
  sprites.length=0;
  scene(36,false,0,false,(x,y)=>{
   const snow=(obj=0,set=0,frame=255,over=0,pass=1)=>[137,obj,set,frame,over,-1,-1,0,obj,0,pass];
   if(y===27&&x===46)return snow(103,0,255,52);
   if(y===27&&x===47)return snow(103,42,29,52);
   if(y===28&&(x===46||x===47))return snow(103,52,26+x-46);
   if(y===28&&x===50)return snow(103,52,37,0,0);
   return snow()
  });
  landings.snowRocks=sprites.map(a=>Math.floor((a[4]+a[6]/2)/32)-3+36);
  return {sea,first,steps,reverse,back,forward,again,sideImmediate,grove,revisit,silhouettes,landings,errors:M.stats.errors}
 }finally{
  window.requestAnimationFrame=request;proto.putImageData=put;proto.drawImage=drawSprite;ctx.drawImage=draw
 }
}
module.exports=probe;
async function run(){
 const browser=await require('playwright-core').chromium.launch({channel:'chromium'});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
  const docs=path.resolve(__dirname,'../../docs');
  const files=new Set(['media.js','map-bridge.js','Data/maps.js']);
  await p.route('**/*',r=>{
   const name=new URL(r.request().url()).pathname.slice(1);
   if(!name)return r.fulfill({contentType:'text/html',body:'<canvas id="canvas"></canvas>'+[...files].map(f=>'<script src="'+f+'"></script>').join('')});
   if(files.has(name)||/^(art|world)\/[a-z0-9-]+\.(webp|png)$/.test(name))return r.fulfill({path:path.join(docs,name)});
   return r.abort()
  });
  await p.goto('http://127.0.0.1/');
  const result=await p.evaluate(probe);
  const {steps,first,reverse,forward}=result;
  for(const check of [result.sea,result.back,result.again]){
   assert.equal(check.holes,0);assert.equal(check.black,0);assert(check.drift<40)
  }
  assert.equal(result.errors,0);assert(result.sideImmediate);
  assert(result.grove.drift<40);assert.equal(result.revisit.drift,0);
  assert(result.silhouettes>=30);
  const {buildings,reefs,gate,road,grass,lake,across,drift}=result.landings;
  assert.equal(buildings,5);assert.equal(reefs,2);
  assert.deepEqual(result.landings.snowRocks,[50]);
  assert.equal(across,0);assert(drift<40);
  for(const [r,g,b] of [gate,road])assert(r>g&&g>b);
  assert(grass[1]>grass[2]);assert(lake[2]>lake[1]);
  assert(first.uploads>128);
  assert.equal(reverse.uploads,0);assert.equal(forward.uploads,0);
  for(const step of steps){
   assert(step.phases.length>=2&&step.phases.length<=3);
   assert(step.uploads<40);
   assert(Math.abs(step.offsets.at(-1)-step.offsets[0]-3*32*1.24)<.01)
  }
  console.log('PASS',JSON.stringify({cold:first,steps:steps.length,worstPhaseMs:Math.max(...steps.flatMap(s=>s.phases)),maxUploads:Math.max(...steps.map(s=>s.uploads)),back:result.back,again:result.again,silhouettes:result.silhouettes,grove:result.grove,revisit:result.revisit,landings:result.landings}))
 }finally{await browser.close()}
}
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1});
