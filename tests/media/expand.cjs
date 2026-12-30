// Convert the new battlefield paintings and portrait atlases to native indexed
// sprites and repack both volumes. The input docs remain untouched.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {parse,make,pack,unpack,decode,palette,sum}=require('./codec.cjs');
const [source,output,override]=process.argv.slice(2);
if(!source||!output)throw Error('Usage: node expand.cjs path/to/docs destination [creature-replacement.agg]');
const root=path.resolve(source),dest=path.resolve(output),dir=path.join(root,'Data');
if(dest===root||dest.startsWith(root+path.sep))throw Error('Output must be outside docs');
fs.mkdirSync(path.join(dest,'Data'),{recursive:true});
const write=(name,data)=>fs.writeFileSync(path.join(dest,name),data);
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const files=JSON.parse(read('inventory.json')),volumes=JSON.parse(read('list.js').split('Gold.parts=')[1].split(';')[0]);
const scenes={
 CBKGDSRT:'desert',CBKGSNTR:'snow',CBKGSNMT:'snow',CBKGSWMP:'swamp',CBKGCRCK:'waste',
 CBKGBEAC:'beach',CBKGLAVA:'lava',CBKGDITR:'orchard',CBKGDIMT:'dirt',CBKGGRTR:'woodland',
 CBKGGRMT:'field',CBKGWATR:'sea',CBKGGRAV:'dusk'
};
const portrait=n=>{n%=54;return n<36?n:[37,38,39,36,41,42,43,44,45,46,47,40,48,50,49,52,53,51][n-36]};
const captains=[7,13,24,31,42,52];
const header=({x,y,w,h,flags})=>({x,y,w,h,flags});
const verification={format:1,records:0,changed:0,portraitAtlasCount:54,portraits:[],landscapes:[],archives:{}};
function plan(k,index){
 const stem=k.split('.')[0],target=scenes[stem];
 if(target)return {target,mirror:stem==='CBKGSNTR'};
 let id;
 if(/^PORT\d{4}$/.test(stem))id=+stem.slice(4);
 else if(stem==='PORTMEDI')id=index-1;
 else if(stem==='MINIPORT')id=index;
 else if(stem==='MINICAPT')id=90+index;
 else return null;
 if(id===-1)return {target:'standard'};
 const pic=portrait(id>=90?captains[id-90]:id);
 return {target:'lords'+Math.floor(pic/18),pic,slot:id};
}
async function prepare(rgb){
 const colors=Array.from({length:244},(_,i)=>i+10).filter(i=>i<=213||i>=222&&i<=230||i>=236&&i<=237||i>=242);
 const lut=new Uint8Array(64**3);
 for(let a=0;a<lut.length;a++){
   const r=(a&63)*4,g=((a>>6)&63)*4,b=(a>>12)*4;
   let best=Number.MAX_SAFE_INTEGER,ink=36;
   for(const k of colors){
     const t=rgb[k],dr=r-t[0],dg=g-t[1],db=b-t[2];
     const score=(512+r)*dr*dr+1024*dg*dg+(767-r)*db*db;
     if(score<best){best=score;ink=k}
   }
   lut[a]=ink;
 }
 const clamp=v=>Math.min(63,Math.max(0,(v+2)>>2));
 function index(data,w,h,face){
   const out=new Uint8Array(w*h),err=new Float32Array((w+2)*6);
   const lum=i=>data[i]*.25+data[i+1]*.6+data[i+2]*.15;
   const row=(w+2)*3;
   for(let y=0;y<h;y++){
     const start=y%2*row,other=row-start;
     err.fill(0,other,other+row);
     const dir=y%2?-1:1;
     for(let z=0;z<w;z++){
       const x=dir>0?z:w-1-z,k=y*w+x,i=4*k,p=3*(x+1),v=start+p;
       const light=lum(i),edge=face&&x&&x<w-1&&y&&y<h-1?light-(lum(i-4)+lum(i+4)+lum(i-4*w)+lum(i+4*w))*.25:0;
       const bias=face?Math.min(24,Math.max(-20,edge*.48))+6:0;
       const tone=n=>data[i+n]+bias+err[v+n];
       const r=tone(0),g=tone(1),b=tone(2);
       const c=lut[clamp(r)+(clamp(g)<<6)+(clamp(b)<<12)];out[k]=c;
       for(let channel=0;channel<3;channel++){
         const e=Math.min(42,Math.max(-42,tone(channel)-rgb[c][channel]))*(face?.40:.68)/16;
         err[v+channel+3*dir]+=7*e;
         err[other+p+channel-3*dir]+=3*e;
         err[other+p+channel]+=5*e;
         err[other+p+channel+3*dir]+=e;
       }
     }
   }
   let s='';for(let i=0;i<out.length;i+=16384)s+=String.fromCharCode(...out.subarray(i,i+16384));
   return btoa(s);
 }
 const images=new Map(),canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
 window.paint=async ({w,h,target,pic,mirror})=>{
   canvas.width=w;canvas.height=h;c.imageSmoothingQuality='high';
   // PORTMEDI[0] is the generic choice in the legacy editor, not a hero.
   if(target==='standard'){
     const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#154551');g.addColorStop(1,'#0e2028');
     c.fillStyle=g;c.fillRect(0,0,w,h);c.strokeStyle='#c39b51';c.lineWidth=1.25;c.strokeRect(1.5,1.5,w-3,h-3);
     c.translate(w/2,h/2);c.fillStyle='#efcc78';c.beginPath();
     for(let j=0;j<16;j++){const t=j*Math.PI/8,r=j%2?4:j%4?9:16;c.lineTo(Math.cos(t)*r,Math.sin(t)*r)}
     c.fill();c.beginPath();c.arc(0,0,11,0,Math.PI*2);c.stroke();
   }else{
     if(!images.has(target)){
       const im=new Image();im.src='art/'+target+(['orchard','woodland'].includes(target)?'.png':'.webp');
       await im.decode();images.set(target,im)
     }
     const im=images.get(target);
     if(pic!==undefined){
       const col=pic%6,line=Math.floor(pic%18/6),sw=im.width/6,sh=im.height/3;
       const u=sw*.974,v=Math.min(sh*.974,u*h/w);
       c.drawImage(im,(col+.5)*sw-u/2,line*sh+(sh-v)*.26,u,v,0,0,w,h);
     }else{
       if(mirror){c.translate(w,0);c.scale(-1,1)}
       c.drawImage(im,0,0,w,h)
     }
   }
   return index(c.getImageData(0,0,w,h).data,w,h,pic!==undefined)
 }
}
(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage();
  await page.route('http://localhost:12091/**',route=>{
   const n=new URL(route.request().url()).pathname.slice(1);
   if(!n)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Native paint</title>'});
   if(!/^art\/[a-z0-9]+\.(png|webp)$/.test(n))return route.abort();
   return route.fulfill({path:path.join(root,n)});
  });
  await page.goto('http://localhost:12091/');
  for(const [n,name] of [[4,'HEROES2.AGG'],[5,'HEROES2X.AGG']]){
    const key='/game/data/'+name.toLowerCase(),part='book-0'+n+'.js',src=read(part);
    const [index,blob]=JSON.parse('['+src.slice('Gold.load('.length,-2)+']');
    const raw=zlib.gunzipSync(Buffer.from(blob,'base64')),items=new Map();
    for(const [item,start,size]of index)items.set(item,raw.subarray(start,start+size));
    const before=override&&n===4?fs.readFileSync(override):items.get(key);
    const original=unpack(before),updated=new Map(original);
    if(n===4)await page.evaluate(prepare,palette(original.get('KB.PAL')));
    const stats=verification.archives[name]={input:sum(before),entries:original.size,assets:{},records:0,unchanged:0};
    for(const [k,old] of original){
      if(!k.endsWith('.ICN')||!plan(k,0))continue;
      const records=parse(old),jobs=records.map((r,i)=>({...header(r),...plan(k,i)}));
      const payload=await page.evaluate(async list=>{const images=[];for(const r of list)images.push(await paint(r));return images},jobs);
      const images=payload.map(s=>Buffer.from(s,'base64')),encoded=make(records,images),check=parse(encoded);
      assert.equal(records.length,check.length);assert(!encoded.equals(old));
      for(const [i,r]of check.entries()){
        assert.deepEqual(header(r),header(records[i]));assert(!r.stream.equals(records[i].stream));
        const decoded=decode(r);assert.deepEqual(decoded,images[i]);assert(decoded.every(pixel=>pixel>=10&&pixel<=253));
        assert(new Set(decoded).size>5,k);
      }
      updated.set(k,encoded);verification.records+=records.length;verification.changed++;stats.records+=records.length;
      stats.assets[k]={frames:records.length,dimensions:[...new Set(jobs.map(j=>j.w+'x'+j.h))],before:sum(old),after:sum(encoded)};
      if(k.startsWith('CBKG'))verification.landscapes.push({k,...jobs[0]});
      if(/^PORT\d/.test(k))verification.portraits.push({k,...jobs[0]});
    }
    const result=pack(updated),verify=unpack(result);
    assert.equal(verify.size,original.size);
    for(const [k,data]of verify){
      assert(data.equals(updated.get(k)));if(!stats.assets[k]){assert(data.equals(original.get(k)));stats.unchanged++}
    }
    stats.output=sum(result);stats.bytes=result.length;
    items.set(key,result);files[key]=[result.length,stats.output];
    const table=[];let pos=0;for(const [item,data]of items){table.push([item,pos,data.length]);pos+=data.length}
    const blobOut=zlib.gzipSync(Buffer.concat([...items.values()]),{level:3});
    const unzipped=zlib.gunzipSync(blobOut);
    for(const [item,start,len]of table)assert(items.get(item).equals(unzipped.subarray(start,start+len)));
    volumes.find(v=>v[0]===part)[1]=pos;
    write(name,result);write('Data/'+part,'Gold.load('+JSON.stringify(table)+',"'+blobOut.toString('base64')+'");');
    console.log(name,result.length,Object.keys(stats.assets).length,stats.records,stats.unchanged)
  }
 }finally{await browser.close()}
 assert.equal(verification.portraits.length,77);assert.equal(verification.landscapes.length,13);
 assert.equal(verification.changed,95);assert.equal(verification.records,360);
 write('Data/list.js','Gold.parts='+JSON.stringify(volumes)+';');
 write('Data/inventory.json',JSON.stringify(files,null,1)+'\n');
 write('verification.json',JSON.stringify(verification,null,2)+'\n');
})().catch(e=>{console.error(e.stack);process.exitCode=1})
