// Render all creature sheets in an isolated build tab, verify every generated
// stream, and write a fresh archive and replacement browser data volume.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {chromium}=require('playwright-core'),draw=require('./paint.cjs');
const {parse,make,pack,unpack,decode,palette,sum,transparent}=require('./codec.cjs');
const [source,output,override]=process.argv.slice(2);
if(!source||!output)throw Error('Usage: node renew.cjs path/to/docs output [archive.agg]');
const root=path.resolve(source),dest=path.resolve(output),dir=path.join(root,'Data');
if(dest===root||dest.startsWith(root+path.sep))throw Error('Output must be outside docs');
fs.mkdirSync(dest,{recursive:true});fs.mkdirSync(path.join(dest,'Data'),{recursive:true});
const write=(name,data)=>fs.writeFileSync(path.join(dest,name),data);
const metadata=JSON.parse(fs.readFileSync(path.join(dir,'sprites.js'),'utf8').split('window.Sprites=')[1].split(';')[0]);
const part='book-04.js',target='/game/data/heroes2.agg';
const sourceBook=fs.readFileSync(path.join(dir,part),'utf8');
const [index,blob]=JSON.parse('['+sourceBook.slice('Gold.load('.length,-2)+']');
assert.equal(index.length,1);assert.equal(index[0][0],target);assert.equal(index[0][1],0);
const prior=override?fs.readFileSync(override):zlib.gunzipSync(Buffer.from(blob,'base64'));
const original=unpack(prior),updated=new Map(original),audit={input:sum(prior),format:1,assets:{},unchanged:0,frames:0,technicalPixels:0,decodingMismatches:0};
const paletteData=palette(original.get('KB.PAL'));
const heads=parse(original.get('MONS32.ICN')),minis=parse(original.get('MINIMON.ICN'));
const headOut=[],miniOut=[];
assert.equal(heads.length,72);assert.equal(minis.length,594);
const rect=({x,y,w,h,flags})=>({x,y,w,h,flags});
function install(name,records,images){
 const encoded=make(records,images),check=parse(encoded),old=original.get(name);
 assert.equal(check.length,records.length);assert(!old.equals(encoded),name);
 let identical=0,empty=0,technical=0,pixels=0;
 for(const [i,rec] of check.entries()){
  assert.deepEqual(rect(rec),rect(records[i]));
  const decoded=decode(rec);assert.deepEqual(decoded,images[i]);
  if(records[i].stream.equals(rec.stream))identical++;
  const colors=decoded.filter(v=>v>=10&&v!==transparent).length;
  if(rec.w*rec.h===1){technical++;assert.equal(colors,0)}
  else if(!colors&&name!=='MINIMON.ICN')empty++;
  pixels+=colors;
 }
 assert.equal(identical,0,name+' contained an identical stream');
 assert.equal(empty,0,name+' contained an empty visible record');
 audit.frames+=records.length;audit.technicalPixels+=technical;
 audit.assets[name]={frames:records.length,technicalPixels:technical,pixels,identicalStreams:identical,before:sum(old),after:sum(encoded)};
 updated.set(name,encoded);
}
(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await page.route('http://localhost:12089/**',route=>{
   const name=new URL(route.request().url()).pathname.slice(1);
   if(name==='index.html')return route.fulfill({contentType:'text/html',body:'<script src="Data/sprites.js"></script><script src="actors/actors.js"></script>'});
   if(!/^(Data\/sprites\.js|actors\/actors\.js|actors\/[0-9]+\.webp)$/.test(name))return route.abort();
   return route.fulfill({path:path.join(root,name)});
  });
  await page.goto('http://localhost:12089/index.html');
  await page.evaluate(()=>Actors.ready);
  await page.evaluate(draw,paletteData);
  for(const [id,unit] of metadata.units.entries()){
   const name=unit.key+'.ICN',portrait='MONH'+String(id).padStart(4,'0')+'.ICN';
   const records=parse(original.get(name)),portraits=parse(original.get(portrait));
   assert.equal(records.length,unit.frames.length);assert.equal(portraits.length,1);
   const m=minis.slice(id*9,id*9+9),tail=id===65?heads.slice(66):[];
   const params={id,all:records.map(rect),portrait:rect(portraits[0]),small:rect(heads[id]),mini:m.map(rect),extras:tail.length?tail.map(rect):null};
   const raw=Buffer.from(await page.evaluate(params=>planPaint(params),params),'base64');
   let cursor=0;const take=({w,h})=>{const n=w*h,part=raw.subarray(cursor,cursor+n);cursor+=n;assert.equal(part.length,n);return part};
   install(name,records,records.map(take));install(portrait,portraits,portraits.map(take));
   headOut.push(take(heads[id]));miniOut.push(...m.map(take));headOut.push(...tail.map(take));
   assert.equal(cursor,raw.length);
   console.log(id,name,records.length);
  }
 }finally{await browser.close()}
 install('MONS32.ICN',heads,headOut);install('MINIMON.ICN',minis,miniOut);
 const output=pack(updated),final=unpack(output);
 assert.equal(final.size,original.size);
 for(const [name,data] of final){
  assert(data.equals(updated.get(name)));
  if(!audit.assets[name]){assert(data.equals(original.get(name)));audit.unchanged++}
 }
 assert.equal(Object.keys(audit.assets).length,134);assert.equal(audit.frames,3672);
 audit.archiveBytes=output.length;audit.output=sum(output);
 const newPart='Gold.load('+JSON.stringify([[target,0,output.length]])+',"'+zlib.gzipSync(output,{level:3}).toString('base64')+'");';
 const volumes=JSON.parse(fs.readFileSync(path.join(dir,'list.js'),'utf8').split('Gold.parts=')[1].split(';')[0]);
 volumes.find(a=>a[0]===part)[1]=output.length;
 const inventory=JSON.parse(fs.readFileSync(path.join(dir,'inventory.json'),'utf8'));
 inventory[target]=[output.length,audit.output];
 write('HEROES2.AGG',output);
 write('Data/'+part,newPart);
 write('Data/list.js','Gold.parts='+JSON.stringify(volumes)+';');
 write('Data/inventory.json',JSON.stringify(inventory,null,1)+'\n');
 write('verification.json',JSON.stringify(audit,null,2)+'\n');
 console.log('Verified',audit.frames,'records,',audit.unchanged,'unchanged archive entries.',output.length,'bytes.');
})().catch(e=>{console.error(e.stack);process.exitCode=1})

