// Run with playwright-core and Chromium. Uses real WebP sheets and the
// production canvas transforms in an isolated page, without a saved game.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const docs=path.resolve(__dirname,'../../docs');
(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const scripts=['media.js','Data/sprites.js','actors/actors.js','actors-bridge.js'];
  await p.route('**/*',route=>{
   const name=new URL(route.request().url()).pathname.slice(1);
   if(!name)return route.fulfill({contentType:'text/html',body:
    '<canvas id="canvas" width="320" height="220"></canvas><canvas id="glass"></canvas>'+
    scripts.map(s=>'<script src="/'+s+'"></script>').join('')});
   if(scripts.includes(name)||/^actors\/(portraits|\d+)\.webp$/.test(name))
    return route.fulfill({path:path.join(docs,name)});
   return route.abort()
  });
  await p.goto('http://127.0.0.1/');
  const result=await p.evaluate(async()=>{
   const A=Actors,B=HeirsBattle,mem=new Uint8Array(320*220+1);
   window.Gold={pref:{hd:true}};
   const c=document.createElement('canvas').getContext('2d');
   const draw=c.drawImage;
   let destination,draws=0,contacts=0,maxIdle=0,maxWalk=0;
   c.drawImage=function(im,u,v,w,h,x,y,dx,dy){
    // A contour-clipped frame also has a local scale and translation.
    const m=this.getTransform(),l=m.a*x+m.e,t=m.d*y+m.f,r=l+m.a*dx;
    destination=[Math.min(l,r),t,Math.max(l,r),t+m.d*dy];
    return draw.apply(this,arguments)
   };
   for(const [id,unit] of Sprites.units.entries()){
    await A.prepareBattle([id]);
    const wide=UnitStats[id].wide?2:0;
    const check=(condition,msg)=>{if(!condition)throw Error(unit.key+' '+msg)};
    const solo=new Set();
    for(const [dx,dy] of [[150,0],[44,0],[22,42],[0,84],[13,0]]){
     B.begin(0,0,320,220);
     check(B.troop(mem,1,id,1,114,154,wide,255,1,4,0,0,0,0),'first stack');
     check(B.troop(mem,1,id,1,114+dx,154-dy,wide|1,255,2,9,0,0,0,0),'second stack');
     B.present(mem,1,320,220);
     check(B.units.length===2,'missing neighbour');
     for(const a of B.units)solo.add(a.h);
     contacts++
    }
    check(solo.size===1,'neighbour changed standing size');
    const rest=A.bounds(id,1,0,0,1),size=rest.bottom-rest.top;
    for(let n=0;n<unit.frames.length;n++){
     for(const flip of [false,true]){
      const flags=wide|(flip?1:0)|(unit.seq[13]?.includes(n)?128:0);
      const f=A.inspect(id,n,flags),b=A.bounds(id,n,132,111,61,flip,flags);
      destination=null;
      check(A.draw(c,id,n,132,111,61,flip,flags)&&destination,'unpainted '+n);
      const rect=[b.left,b.top,b.right,b.bottom];
      check(rect.every((v,i)=>Math.abs(destination[i]-v)<.001),'badge bounds '+n);
      if(f.action==='walk'){
       maxWalk=Math.max(maxWalk,Math.abs((b.bottom-b.top)/(61*size)-1));
       check(b.bottom===111,'ground contact '+n)
      }
      draws++
     }
    }
    for(const n of unit.seq.slice(8,13).flat()){
     const b=A.bounds(id,n,0,0,1);
     check(A.inspect(id,n).action!=='down','idle plays death '+n);
     maxIdle=Math.max(maxIdle,Math.abs((b.bottom-b.top)/size-1))
    }
    if(id===21||id===22)for(const n of [47,48]){
     check(A.inspect(id,n).action==='idle'&&A.inspect(id,n,128).action==='down','shared dwarf frame '+n)
    }
   }
   B.reset();
   return {draws,contacts,maxIdle,maxWalk,stats:B.stats,previews:A.cache.battlePreviews}
  });
  assert.equal(result.contacts,330);
  assert(result.draws>5800);
  assert(result.maxIdle<.025);
  assert(result.maxWalk<.09);
  assert.equal(result.stats.errors+result.stats.fallbacks+result.previews,0);
  assert.deepEqual(errors,[]);
  console.log('PASS',result)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
