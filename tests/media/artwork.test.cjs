'use strict';
// Compare the shipped bytes, including covered UI and inactive resources.
// Fingerprints describe complete files. They are not a visual quality test.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),{gunzipSync}=require('node:zlib');
const {parse,decode,sum,pack,unpack}=require('./codec.cjs');
const baseline=require('./inventory-1.2.json').images;
const dir=process.env.ART_DOCS||path.resolve(__dirname,'../../docs');
const raw=file=>readFileSync(path.join(dir,'Data',file),'ascii');

test('The shipped archives contain no complete source art or hidden padding',()=>{
 const source=new Set(baseline.map(x=>x.sourceSha256||x.sha256));
 const inventory=JSON.parse(raw('inventory.json'));
 let checked=0,empty=0,letters=0;
 for(const [archive,volume] of [['HEROES2.AGG','book-04.js'],['HEROES2X.AGG','book-05.js']]){
  const code=raw(volume);
  assert.ok(code.startsWith('Gold.load(')&&code.endsWith(');'));
  const [index,encoded]=JSON.parse('['+code.slice(10,-2)+']');
  const bytes=gunzipSync(Buffer.from(encoded,'base64')),key='/game/data/'+archive.toLowerCase();
  const [,start,size]=index.find(([name])=>name===key);
  const agg=bytes.subarray(start,start+size);
  assert.deepEqual(inventory[key],[agg.length,sum(agg)]);
  const files=unpack(agg);
  assert.ok(pack(files).equals(agg),'unexpected bytes outside the directory and payloads of '+archive);
  const graphics=[...files.keys()].filter(name=>/\.(icn|til|bmp)$/i.test(name)).sort();
  assert.deepEqual(graphics,baseline.filter(x=>x.archive===archive).map(x=>x.name).sort());
  for(const name of graphics){
   const b=files.get(name);
   if(name==='DUMMY.ICN'){
    const frames=parse(b);
    assert.equal(frames.length,1);
    assert.deepEqual([b.length,frames[0].w,frames[0].h,...frames[0].stream],[20,1,1,128]);
    empty++;
    continue;
   }
   assert.ok(!source.has(sum(b)),archive+' contains source artwork in '+name);
   if(name==='FONT.ICN'||name==='SMALFONT.ICN'){
    const glyphs=parse(b);
    assert.equal(glyphs.length,224);
    for(const g of glyphs.slice(192-32))assert.ok(decode(g).includes(10),'blank Cyrillic glyph');
    letters++;
   }
   checked++;
  }
 }
 assert.deepEqual([checked,empty,letters],[996,1,4]);
});

test('The preloaded engine art matches the new H2D directory and excludes its old images',()=>{
 const prefix='Module.getPreloadedPackage=()=>Gold.bytes("',suffix='").buffer;';
 const payload=raw('data.js').trim();
 assert.ok(payload.startsWith(prefix)&&payload.endsWith(suffix));
 const preload=Buffer.from(payload.slice(prefix.length,-suffix.length),'base64');
 const file=readFileSync(path.resolve(__dirname,'../../engine/files/data/resurrection.h2d'));
 assert.ok(preload.subarray(0,file.length).equals(file),'rebuild the engine preload');
 assert.equal(file.toString('ascii',0,3),'H2D');
 const prev=require('./h2d-before-1.3.2.json'),count=file.readUInt32LE(4);
 assert.equal(count,229);
 const names=new Set(),spans=[];
 let offset=8;
 function word(){const val=file.readUInt32LE(offset);offset+=4;return val}
 for(let i=0;i<count;i++){
  const start=word(),size=word(),n=word();
  const name=file.toString('utf8',offset,offset+n);offset+=n;
  const commentBytes=word();offset+=commentBytes;
  assert.ok(Object.hasOwn(prev,name)&&!names.has(name)&&size>0,name);
  names.add(name);
  assert.notEqual(sum(file.subarray(start,start+size)),prev[name],name);
  spans.push([start,size]);
 }
 for(const [start,size] of spans.sort(([a],[b])=>a-b)){
  assert.equal(start,offset);offset+=size;
 }
 assert.equal(offset,file.length);
});
