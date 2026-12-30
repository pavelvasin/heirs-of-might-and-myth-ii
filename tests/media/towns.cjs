'use strict';
// node tests/media/towns.cjs input-docs workshop-root comparison.json new-output-dir
// Reads only the current release and verified workshop PNGs. Outputs four Data files
// next to report.json. No browser, network connection or in-place update required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const [input,proofs,baseline,output]=process.argv.slice(2);
assert(input&&proofs&&baseline&&output,'Provide input docs, verified workshop, comparison and new output directory');
const game=fs.realpathSync(input),proof=fs.realpathSync(proofs),src=path.join(game,'Data');
const out=path.resolve(fs.realpathSync(path.dirname(path.resolve(output))),path.basename(path.resolve(output)));
for(const blocked of [game,proof])assert(out!==blocked&&!out.startsWith(blocked+path.sep),'Choose a separate output directory');
if(!fs.existsSync(out))fs.mkdirSync(out);
assert(!fs.lstatSync(out).isSymbolicLink()&&fs.statSync(out).isDirectory());
assert(!fs.existsSync(path.join(out,'Data'))&&!fs.existsSync(path.join(out,'report.json')),'Output must be unused');
const tools=__dirname;
const {parse,make,unpack,pack,decode,palette,sum,transparent}=require(path.join(tools,'codec.cjs'));
const {decode:png,measure,entries}=require(path.join(tools,'check-workshop.cjs'));
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const id=i=>i.archive+'/'+i.name;
const groups=new Set(['town.interface','town.panorama']);
const scope=new Map(read(baseline).images.filter(i=>i.exact&&groups.has(i.group)).map(i=>[id(i),i]));
assert.equal(scope.size,210);
const drawings=new Map(),sources={};
for(const folder of ['review01','ui-review']){
 const parent=path.join(proof,folder),report=read(path.join(parent,'report.json')),checks=read(path.join(parent,'verification.json'));
 assert.deepEqual(checks.errors,[]);
 const verified=new Map(checks.verified.map(x=>[x.key,x.results]));
 sources[folder]={manifest:sum(fs.readFileSync(path.join(parent,'report.json'))),validation:sum(fs.readFileSync(path.join(parent,'verification.json'))),used:0};
 for(const d of report.drafts){
  if(!groups.has(d.group))continue;
  const key=id(d);
  assert(scope.has(key)&&!drawings.has(key),key);
  assert.equal(d.group,scope.get(key).group);
  assert.equal(d.file,d.archive.slice(0,-4)+'/'+d.name+'.png');
  assert.equal(d.frames.length,scope.get(key).frames);
  assert.equal(verified.get(key).length,d.frames.length);
  drawings.set(key,{...d,folder,parent,checks:verified.get(key)});
  sources[folder].used++
 }
}
assert.equal(drawings.size,scope.size);
const report={scope:'Only town.panorama and town.interface in two browser AGGs. Geometry, palette, technical markers and duplicate names in separate archives retained. Runtime and visual coverage require separate tests.',
 sources,baseline:sum(fs.readFileSync(baseline)),code:sum(fs.readFileSync(__filename)),records:0,technical:0,drawn:0,changed:0,otherMembers:0,groups:{},archives:{},volumes:{},files:{}};
const header=({x,y,w,h,flags})=>[x,y,w,h,flags];
const technical=rec=>rec.stream.length===1&&rec.stream[0]===128;
const expectedColors=Array.from({length:244},(_,i)=>i+10).filter(i=>i<=213||(i>=222&&i<=230)||(i>=236&&i<=237)||i>=242);
// Stable, non-cycling colors and the same weighted RGB metric as tests/media/expand.cjs.
function lookup(rgb){
 const map=new Uint8Array(64**3);
 for(let v=0;v<map.length;v++){
  const r=(v&63)*4,g=((v>>6)&63)*4,b=(v>>12)*4;
  let closest=Infinity;
  for(const k of expectedColors){
   const [R,G,B]=rgb[k];
   const d=(512+r)*(r-R)**2+1024*(g-G)**2+(767-r)*(b-B)**2;
   if(d<closest){closest=d;map[v]=k}
  }
 }
 return map
}
// Gray shadows are native darkening transforms, not a solid black matte. A small
// ordered coverage mask keeps highlights and translucent edges on animated layers.
const dither=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const clamp=x=>Math.min(63,Math.max(0,(x+2)>>2));
let lut,rgb;
function mapFrame(img,f,d,i){
 const {left,top,w,h}=f,px=img.pixels,mask=Buffer.alloc(w*h,transparent);
 if(f.technical)return mask;
 const shadow=/^RECR2?BKG\.ICN$/.test(d.name)&&i===1;
 const chamfer=d.name==='RECRUIT.ICN'||(/^TRADPOS[ET]\.ICN$/.test(d.name)&&(i<=6||i>=15));
 const gradient=w*h>=10000;
 const row=(w+2)*3,error=new Float32Array(row*2);
 for(let y=0;y<h;y++){
  const start=(y%2)*row,other=row-start,dir=y%2?-1:1;
  error.fill(0,other,other+row);
  for(let pos=0;pos<w;pos++){
   const x=dir===1?pos:w-1-pos;
   if(chamfer&&Math.min(x,w-x-1)+Math.min(y,h-y-1)<(h>=20?2:1))continue;
   const point=(x+left+(y+top)*img.width)*4,alpha=px[point+3],at=y*w+x;
   if(alpha<15)continue;
   const high=Math.max(px[point],px[point+1],px[point+2]);
   if(shadow||(alpha<137&&high<68)){
    mask[at]=alpha>=105?2:alpha>=76?3:alpha>=47?4:5;
    continue
   }
   const opacity=20+11*dither[(y&3)*4+(x&3)];
   if(alpha<opacity&&alpha<d.checks[i].peak)continue;
   const offset=3*(x+1),t=start+offset;
   const R=px[point]+error[t],G=px[point+1]+error[t+1],B=px[point+2]+error[t+2];
   const k=lut[clamp(R)+(clamp(G)<<6)+(clamp(B)<<12)];
   mask[at]=k;
   if(gradient&&alpha===255)for(let c=0;c<3;c++){
    const delta=Math.min(38,Math.max(-38,px[point+c]+error[t+c]-rgb[k][c]))*.62/16;
    error[t+c+3*dir]+=7*delta;
    error[other+offset+c-3*dir]+=3*delta;
    error[other+offset+c]+=5*delta;
    error[other+offset+c+3*dir]+=delta
   }
  }
 }
 return mask
}
// Keep the one-byte unused marker for technical records. All material records
// are encoded by the same codec as the audited creature and panorama passes.
function encode(records,pixels){
 const fresh=make(records,pixels);
 if(!records.some(technical))return fresh;
 const frames=parse(fresh),size=6+13*frames.length,head=Buffer.from(fresh.subarray(0,size));
 const parts=[head];let pos=size-6;
 for(const [i,f]of frames.entries()){
  head.writeUInt32LE(pos,6+13*i+9);
  const body=technical(records[i])?Buffer.from([128]):f.stream;
  parts.push(body);pos+=body.length
 }
 head.writeUInt32LE(pos,2);
 return Buffer.concat(parts)
}
// Independent bounded ICN reader with distinct transparency and transform codes.
// Handles old implicit row padding as well as the explicit rows used by codec.cjs.
function layout(frame){
 const {stream,w,h}=frame;
 let x=0,y=0,p=0,n=0,colors=0,effects=0,empty=0,done=false;
 const mapped=Buffer.alloc(w*h,transparent);
 while(p<stream.length){
  const code=stream[p++];
  if(code===128){done=true;break}
  if(code===0){x=0;y++;assert(y<=h);continue}
  let value,offset;
  if(code<128){n=code;offset=p;p+=n;colors+=n}
  else if(code<192){n=code-128;empty+=n}
  else if(code===192){
   const type=stream[p++];n=(type&3)||stream[p++];
   if((type&64)&&((type&60)>>2)<14){value=2+((type&60)>>2);effects+=n}
   else empty+=n
  }else{n=code===193?stream[p++]:code-192;value=stream[p++];colors+=n}
  assert(y<h&&n>0&&x+n<=w&&p<=stream.length,'Invalid row command');
  const start=y*w+x;
  if(offset!==undefined)stream.copy(mapped,start,offset,offset+n);
  else if(value!==undefined)mapped.fill(value,start,start+n);
  x+=n
 }
 assert(done);
 return {colors,effects,clear:w*h-colors-effects,mapped}
}
function convert(key,raw){
 const d=drawings.get(key),expected=scope.get(key);
 assert.equal(sum(raw),expected.sha256,'Input entry changed '+key);
 const file=fs.readFileSync(path.join(d.parent,d.file));
 assert.equal(sum(file),d.sha256,key);
 const img=png(file),used=new Uint8Array(img.width*img.height);
 assert.deepEqual([img.width,img.height],[d.width,d.height]);
 const records=parse(raw);
 assert.equal(records.length,d.frames.length);
 const pixels=records.map((rec,i)=>{
  const f=d.frames[i];assert.deepEqual(header(rec),header(f),key+'#'+i);
  assert.equal(technical(rec),f.technical);
  const info=measure(img,f,used,false);
  assert.equal(info.hash,d.checks[i].hash,key+'#'+i);
  return mapFrame(img,f,d,i)
 });
 const encoded=encode(records,pixels),out=parse(encoded);
 assert(!encoded.equals(raw),key);assert.equal(out.length,records.length);
 const status={group:d.group,source:d.folder+'/'+d.file,sourceSha256:d.sha256,bytesBefore:raw.length,bytesAfter:encoded.length,before:sum(raw),after:sum(encoded),frames:[]};
 for(const [i,rec] of out.entries()){
  const label=key+'#'+i;assert.deepEqual(header(rec),header(records[i]),label);
  const {colors,clear,effects,mapped}=layout(rec),prior=layout(records[i]);
  assert(mapped.equals(pixels[i]),label);
  const frame={index:i,geometry:header(rec),colors,clear,effects,technical:technical(rec),pixels:sum(mapped)};
  status.frames.push(frame);report.records++;
  if(technical(records[i])){
   assert(technical(rec)&&!colors&&!effects&&clear===rec.w*rec.h,label);
   report.technical++;continue
  }
  assert(!rec.stream.equals(records[i].stream),label+' has no differences');
  assert(!mapped.equals(prior.mapped),label+' had only encoding differences');
  assert(decode(rec).equals(mapped),label);
  assert(colors+effects>0,label+' empty');
  assert(mapped.every(v=>v===255||(v>=2&&v<=5)||expectedColors.includes(v)),label);
  if(d.name==='RECRUIT.ICN'&&i===9)assert(clear>0,'Button 9 needs a transform layer');
  report.drawn++
 }
 report.changed++;
 const group=report.groups[d.group]??={entries:0,records:0,bytesBefore:0,bytesAfter:0};
 group.entries++;group.records+=out.length;group.bytesBefore+=raw.length;group.bytesAfter+=encoded.length;
 return {encoded,status}
}
function changeArchive(archive,before){
 const items=unpack(before),next=new Map(items);
 if(!rgb){
  assert.equal(archive,'HEROES2.AGG');
  rgb=palette(items.get('KB.PAL'));lut=lookup(rgb);
  report.palette=sum(items.get('KB.PAL'))
 }
 const metadata={before:sum(before),entries:items.size,replacements:{},unchanged:0};
 for(const [name,raw] of items){
  const key=archive+'/'+name;
  if(!drawings.has(key)){metadata.unchanged++;report.otherMembers++;continue}
  try{
   const {encoded,status}=convert(key,raw);
   next.set(name,encoded);metadata.replacements[name]=status;
  }catch(error){console.error('Failed:',key);throw error}
 }
 const output=pack(next),result=unpack(output),second=entries(output);
 assert.deepEqual([...result.keys()],[...items.keys()]);
 assert.deepEqual([...second.keys()],[...items.keys()]);
 for(const [name,data] of items){
  const after=result.get(name);
  assert(after.equals(second.get(name)));assert(after.equals(next.get(name)));
  assert.equal(!data.equals(after),!!metadata.replacements[name],name)
 }
 assert.equal(output.length,2+27*next.size+[...next.values()].reduce((n,b)=>n+b.length,0));
 metadata.after=sum(output);metadata.changed=Object.keys(metadata.replacements).length;
 metadata.bytesBefore=before.length;metadata.bytesAfter=output.length;report.archives[archive]=metadata;
 console.log(archive,metadata.changed,'updated',metadata.unchanged,'verified unchanged');
 return output
}
function readBook(text){
 assert(text.startsWith('Gold.load(')&&text.endsWith(');'));
 const [index,b64]=JSON.parse('['+text.slice(10,-2)+']');
 const raw=z.gunzipSync(Buffer.from(b64,'base64')),contents=new Map();
 let cursor=0;
 for(const [name,off,size] of index){
  assert(off===cursor&&size>0&&!contents.has(name));
  const bytes=raw.subarray(off,off+size);assert.equal(bytes.length,size);
  contents.set(name,bytes);cursor+=size
 }
 assert.equal(cursor,raw.length);
 return {index,contents,bytes:raw.length}
}
const files={},beforeList=fs.readFileSync(path.join(src,'list.js'),'utf8');
const partText=beforeList.split('Gold.parts=')[1].split(';')[0],parts=JSON.parse(partText);
const beforeInv=read(path.join(src,'inventory.json')),inventory=structuredClone(beforeInv);
for(const [book,name]of [['book-04.js','HEROES2.AGG'],['book-05.js','HEROES2X.AGG']]){
 const text=fs.readFileSync(path.join(src,book),'utf8'),input=readBook(text);
 const goal='/game/data/'+name.toLowerCase(),part=parts.find(row=>row[0]===book);
 assert.equal(part[1],input.bytes);assert(input.contents.has(goal));
 const output=new Map();
 for(const [key,data]of input.contents){
  assert.deepEqual(beforeInv[key],[data.length,sum(data)]);
  output.set(key,key===goal?changeArchive(name,data):data)
 }
 const index=[];let offset=0;
 for(const [key,data]of output){
  index.push([key,offset,data.length]);offset+=data.length;
  inventory[key]=[data.length,sum(data)]
 }
 part[1]=offset;
 const bytes=z.gzipSync(Buffer.concat([...output.values()]),{level:6});
 const code='Gold.load('+JSON.stringify(index)+',"'+bytes.toString('base64')+'");';
 const check=readBook(code);
 assert.equal(check.bytes,part[1]);assert.deepEqual(check.index,index);
 for(const [key,data] of check.contents){
  assert(data.equals(output.get(key)));
  if(key!==goal)assert(input.contents.get(key).equals(data));
 }
 files[book]=code;
 report.volumes[book]={before:input.index,after:index,unchanged:[...input.contents.keys()].filter(k=>k!==goal)}
}
const changedKeys=Object.keys(inventory).filter(k=>inventory[k][1]!==beforeInv[k][1]);
assert.deepEqual(changedKeys.sort(),['/game/data/heroes2.agg','/game/data/heroes2x.agg']);
files['inventory.json']=JSON.stringify(inventory,null,1)+'\n';
files['list.js']=beforeList.replace(partText,JSON.stringify(parts));
assert.equal(files['list.js'].replace(JSON.stringify(parts),partText),beforeList);
assert.deepEqual([report.changed,report.records,report.technical,report.drawn],[210,966,48,918]);
assert.equal(Object.keys(report.archives['HEROES2.AGG'].replacements).length,208);
assert.equal(Object.keys(report.archives['HEROES2X.AGG'].replacements).length,2);
for(const [name,code] of Object.entries(files)){
 const before=fs.readFileSync(path.join(src,name));
 report.files[name]={before:sum(before),after:sum(code),bytesBefore:before.length,bytesAfter:Buffer.byteLength(code)}
}
const dir=path.join(out,'Data');fs.mkdirSync(dir);
for(const [name,code]of Object.entries(files)){
 const where=path.join(dir,name);
 fs.writeFileSync(where,code,{flag:'wx'});
 assert.equal(sum(fs.readFileSync(where)),report.files[name].after);
 assert.equal(sum(fs.readFileSync(path.join(src,name))),report.files[name].before)
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,1)+'\n',{flag:'wx'});
console.log(report.groups,report.records,'total,',report.technical,'structural markers,',report.drawn,'new and',report.otherMembers,'other members intact');
