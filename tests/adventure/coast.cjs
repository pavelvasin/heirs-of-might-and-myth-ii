// Exercise the adventure painter with actual Isle Maze terrain, a synthetic
// camera and no engine or save files. Run with node tests/adventure/coast.cjs.
const assert=require('node:assert/strict');
const path=require('node:path');
async function probe(){
 const M=window.HeirsMap;
 await M.ready;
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
 function scene(x0,sea=false,side=0,scenery=false){
  M.begin([w,h,nx,ny,x0,24,0,0,16,16,768,568,island.w,island.h,4,1,1,side],[32,5,34,5,5,5,7900]);
  M.piece(false,18,33,1,side,1,0,0,1,1,0,0,8,900,1000,9,10,18,1);
  M.army(new Uint32Array(10),0);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const k=(x+y*nx)*11;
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
  return {sea,first,steps,reverse,back,forward,again,sideImmediate,grove,revisit,silhouettes:crops.size,errors:M.stats.errors}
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
  assert(first.uploads>128);
  assert.equal(reverse.uploads,0);assert.equal(forward.uploads,0);
  for(const step of steps){
   assert(step.phases.length>=2&&step.phases.length<=3);
   assert(step.uploads<40);
   assert(Math.abs(step.offsets.at(-1)-step.offsets[0]-3*32*1.24)<.01)
  }
  console.log('PASS',JSON.stringify({cold:first,steps:steps.length,worstPhaseMs:Math.max(...steps.flatMap(s=>s.phases)),maxUploads:Math.max(...steps.map(s=>s.uploads)),back:result.back,again:result.again,silhouettes:result.silhouettes,grove:result.grove,revisit:result.revisit}))
 }finally{await browser.close()}
}
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1});
