// Independent proof verifier. No browser, image editor, AGG writer or game needed.
// node tests/media/check-workshop.cjs <original-DATA> <proof-folder> <inventory.json>
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {inflateSync,crc32}=require('node:zlib'),{createHash}=require('node:crypto');
const sha=data=>createHash('sha256').update(data).digest('hex');
function decode(png){
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 let w,h,finished=false;const parts=[];
 for(let i=8;i<png.length;){
  const n=png.readUInt32BE(i),name=png.toString('ascii',i+4,i+8),data=png.subarray(i+8,i+8+n);
  assert(!finished);assert.equal(crc32(png.subarray(i+4,i+8+n)),png.readUInt32BE(i+8+n),'CRC '+name);
  if(name==='IHDR'){
   assert.equal(i,8);assert.equal(n,13);w=data.readUInt32BE(0);h=data.readUInt32BE(4);
   assert.deepEqual([...data.subarray(8)],[8,6,0,0,0]);
  }else if(name==='IDAT')parts.push(data);
  else if(name==='IEND'){assert.equal(n,0);finished=true}
  i+=12+n;
 }
 assert(finished&&w>0&&h>0&&w*h<20000000);
 const stride=w*4,src=inflateSync(Buffer.concat(parts),{maxOutputLength:h*(stride+1)});
 assert.equal(src.length,h*(stride+1));
 const pixels=Buffer.alloc(h*stride);let offset=0;
 for(let y=0;y<h;y++){
  const filter=src[offset++];assert(filter<=4);
  for(let x=0;x<stride;x++){
   const p=y*stride+x,l=x>=4?pixels[p-4]:0,u=y?pixels[p-stride]:0,ul=x>=4&&y?pixels[p-stride-4]:0;
   const estimate=l+u-ul,A=Math.abs(estimate-l),B=Math.abs(estimate-u),C=Math.abs(estimate-ul);
   const paeth=A<=B&&A<=C?l:B<=C?u:ul;
   const predictor=filter===0?0:filter===1?l:filter===2?u:filter===3?(l+u)>>1:paeth;
   pixels[p]=(src[offset++]+predictor)&255;
  }
 }
 return {width:w,height:h,pixels};
}
// A second reader checks the physical AGG footer and sprite directory directly,
// without importing any of the workshop's own layout or drawing code.
function entries(input){
 const out=new Map(),n=input.readUInt16LE(),footer=input.length-15*n;
 for(let i=0;i<n;i++){
  const title=input.toString('ascii',footer+i*15,footer+i*15+15).split('\0')[0];
  const pos=input.readUInt32LE(i*12+6),len=input.readUInt32LE(i*12+10);
  assert(!out.has(title));assert(pos+len<=footer);
  out.set(title,input.subarray(pos,pos+len));
 }
 return out;
}
function measure(img,f,used,mono){
 const {left,top,w,h}=f;
 assert([left,top,w,h].every(Number.isInteger));assert(left>=0&&top>=0&&w>0&&h>0);
 assert(left+w<=img.width&&top+h<=img.height);
 const hash=createHash('sha256');
 let alpha=0,visible=0,peak=0,clear=0,dark=0,white=0,edge=0,count=0;
 for(let j=top;j<top+h;j++){
  const start=img.width*j+left;
  hash.update(img.pixels.subarray(4*start,4*(start+w)));
  for(let k=0;k<w;k++){
   const idx=start+k,p=4*idx;
   assert(!used[idx],'Overlapping frames');used[idx]=1;
   const a=img.pixels[p+3];alpha+=a;peak=Math.max(peak,a);
   if(a>8)visible++;if(a===0)clear++;
   if(k===0||k===w-1||j===top||j===top+h-1){count++;if(a>8)edge++}
   if(mono){
    assert(a===0||a===255,'Non-binary mask');
    if(a){
     const r=img.pixels[p];
     assert((r===0||r===255)&&r===img.pixels[p+1]&&r===img.pixels[p+2]);
     if(r)white++;else dark++;
    }
   }
  }
 }
 return {visible,clear,peak,edgeRatio:+(edge/count).toFixed(3),coverage:+(alpha/(255*w*h)).toFixed(4),
         ...(mono?{white,dark}:{}),hash:hash.digest('hex')};
}
function run(src,dir,baseline){
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const report=read(path.join(dir,'report.json')),refs=new Map(),sources={};
 for(const name of ['HEROES2.AGG','HEROES2X.AGG']){
  const data=fs.readFileSync(path.join(src,name));
  assert.equal(sha(data),report.original[name]);sources[name]=entries(data);
 }
 for(const [rel,digest] of Object.entries(report.dependencies)){
  assert(/^(?:[a-z]+\.js|(?:world|art)\/[-\w]+\.(?:png|webp)|actors\/(?:[0-5]\d|6[0-5])\.webp)$/.test(rel));
  assert.equal(sha(fs.readFileSync(path.join(__dirname,'../../docs',rel))),digest,rel);
 }
 for(const t of read(baseline).images.filter(x=>x.exact))refs.set(t.archive+'/'+t.name,t);
 const summary={inventory:refs.size,drafts:0,frames:0,technical:0,pending:0};
 const groups={},errors=[],warnings=[],verified=[];
 const failure=(key,index,cause)=>errors.push({key,index,cause});
 for(const draft of [...report.drafts,...report.pending]){
  const {archive,name,group,frames}=draft,key=archive+'/'+name;
  const match=refs.get(key);assert(match,key);assert.equal(match.group,group);
  refs.delete(key);
  const bytes=sources[archive].get(name);assert.equal(sha(bytes),match.sha256,key);
  const stats=groups[group]??={drafts:0,frames:0,technical:0,pending:0};
  if(!frames){assert(draft.reason);stats.pending++;summary.pending++;continue}
  const mono=name.endsWith('.BMP'),tile=name.endsWith('.TIL'),count=mono?1:bytes.readUInt16LE();
  if(tile)assert.equal(bytes.length,6+bytes.readUInt16LE(2)*bytes.readUInt16LE(4)*count,key);
  assert.equal(count,frames.length);assert.equal(match.frames,count);
  assert.equal(draft.file,archive.slice(0,-4)+'/'+name+'.png');
  const img=fs.readFileSync(path.join(dir,draft.file));
  assert.equal(sha(img),draft.sha256);
  const png=decode(img);assert.equal(png.width,draft.width);assert.equal(png.height,draft.height);
  const used=new Uint8Array(png.width*png.height),results=[];
  for(const [i,f] of frames.entries()){
   const j=6+13*i;
   const expected=mono||tile?[0,0,bytes.readUInt16LE(2),bytes.readUInt16LE(4),0]:
    [bytes.readInt16LE(j),bytes.readInt16LE(j+2),bytes.readUInt16LE(j+4),bytes.readUInt16LE(j+6),bytes[j+8]];
   assert.deepEqual([f.x,f.y,f.w,f.h,f.flags],expected,key+' #'+i);
   const start=mono||tile?0:bytes.readUInt32LE(j+9)+6,end=mono||tile||i+1===count?bytes.length:bytes.readUInt32LE(j+22)+6;
   const unused=!mono&&!tile&&end===start+1&&bytes[start]===128;
   assert.equal(f.technical,unused);
   const r=measure(png,f,used,mono);
   if(f.technical){
    if(r.peak!==0)failure(key,i,'Technical pixel must be empty.');
    stats.technical++;summary.technical++;
   }else{
    stats.frames++;summary.frames++;
    if(!r.visible)failure(key,i,'No visible pixels.');
    if(mono&&(!r.white||!r.dark||!r.clear))failure(key,i,'Incomplete black/white mask.');
    if(r.peak<75||r.coverage<.002)warnings.push({key,index:i,peak:r.peak,coverage:r.coverage});
   }
   results.push(r);
  }
  for(let k=0;k<used.length;k++)if(!used[k])assert.equal(png.pixels[4*k+3],0,'Pixels outside declared frames');
  const distinct=new Set(results.filter((r,j)=>!frames[j].technical).map(r=>r.hash)).size;
  if(!distinct)failure(key,0,'No illustrated frames');
  verified.push({key,distinct,results});stats.drafts++;summary.drafts++;
 }
 assert.equal(refs.size,0);
 for(const [group,stats] of Object.entries(groups)){
  const {total,...counts}=report.groups[group];assert.equal(total,stats.drafts+stats.pending);
  assert.deepEqual(counts,stats);
 }
 const {inventory,...counted}=summary;
 assert.deepEqual({total:inventory,...counted},report.summary);
 const proof={scope:'Independent geometry, source integrity and RGBA validation. Not a play test. No packaging performed.',
  summary,groups,errors,warnings,verified};
 console.log(summary,'errors',errors.length,errors.slice(0,6),'warnings',warnings.length,warnings.slice(0,3));
 fs.writeFileSync(path.join(dir,'verification.json'),JSON.stringify(proof,null,1)+'\n');
 assert.equal(errors.length,0,'Empty frames or invalid cursor masks');
}
if(require.main===module)run(...process.argv.slice(2));
module.exports={entries,decode,measure,run};
