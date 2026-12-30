// Read-only audit. Supply both final AGGs, or a docs directory with both volumes.
const {unpack,parse,decode,sum,transparent}=require('./codec.cjs');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const creatures=require('./creatures.json'),other=require('./portraits-fields.json'),towns=require('./towns.json');
const dir=path.resolve(process.argv[2]||'docs'),data=path.join(dir,'Data');
const useBooks=!fs.existsSync(path.join(dir,'HEROES2.AGG'));
const read=name=>fs.readFileSync(path.join(data,name),'utf8');
const readJson=name=>JSON.parse(read(name));
function input(name){
 if(!useBooks)return fs.readFileSync(path.join(dir,name));
 const vol=name==='HEROES2.AGG'?'book-04.js':'book-05.js',src=read(vol);
 assert(src.startsWith('Gold.load(')&&src.endsWith(');'));
 const [list,blob]=JSON.parse('['+src.slice('Gold.load('.length,-2)+']');
 const raw=zlib.gunzipSync(Buffer.from(blob,'base64'));
 const parts=JSON.parse(read('list.js').split('Gold.parts=')[1].split(';')[0]);
 const inventory=readJson('inventory.json'),target='/game/data/'+name.toLowerCase();
 assert.equal(parts.find(p=>p[0]===vol)[1],raw.length);
 let result,start=0;
 for(const [key,pos,size]of list){
   assert.equal(pos,start);
   const content=raw.subarray(pos,pos+size);
   assert.equal(content.length,size);
   assert.deepEqual([size,sum(content)],inventory[key],key);
   if(key===target)result=content;
   start+=size;
 }
 assert.equal(start,raw.length);assert(result);return result;
}
let frames=0,changed=0,technical=0;
let townSets=0,townFrames=0,markers=0;
for(const [archive,meta]of Object.entries(other.archives)){
 const bytes=input(archive),files=unpack(bytes);
 const town=towns.archives[archive],signatures=[];
 const records=archive==='HEROES2.AGG'?Object.entries(creatures.assets):[];
 records.push(...Object.entries(meta.assets),...Object.keys(town.assets).sort().map(k=>[k,town.assets[k]]));
 assert.equal(new Set(records.map(([name])=>name)).size,records.length,'Overlapping manifests in '+archive);
 for(const [name,expected]of records){
   const isTown=Object.hasOwn(town.assets,name),signature=[];
   const raw=files.get(name);
   assert(raw,name);assert.equal(sum(raw),expected.after,name);assert.notEqual(expected.after,expected.before);
   const sprites=parse(raw);assert.equal(sprites.length,expected.frames,name);
   for(const image of sprites){
     // An empty town animation slot consists solely of the ICN end marker.
     // It has no row data, so check its shape before normalizing to one clear pixel.
     const marker=isTown&&image.stream.length===1;
     if(marker){
       assert.deepEqual([image.w,image.h,image.stream[0]],[1,1,128],name);
       markers++;
     }
     const raster=marker?Buffer.from([transparent]):decode(image);
     assert.equal(raster.length,image.w*image.h);
     if(isTown){
       if(!marker)assert(raster.some(p=>p!==transparent),'Empty town frame in '+name);
       signature.push([image.x,image.y,image.w,image.h,image.flags,marker,sum(raster)]);
       townFrames++;
     }
     if(raster.length===1)technical++;
     frames++;
   }
   if(isTown){signatures.push([name,signature]);townSets++;}
   changed++;
 }
 assert.equal(sum(JSON.stringify(signatures)),town.frameDigest,'Town geometry, slots and pixels in '+archive);
 console.log(archive,records.length,'verified imagesets. Entire archive matches town build:',sum(bytes)===town.output);
}
assert.deepEqual([townSets,townFrames,markers],[towns.changed,towns.records,towns.technical]);
assert.equal(changed,439);assert.equal(frames,4998);
console.log('Verified',changed,'modified ICNs and',frames,'records, including',technical,'technical slots.');
