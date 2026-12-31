'use strict';
// node --test tests/media/reels.test.cjs
// Set REEL_DATA to audit a separate, unpacked release candidate.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {sum,palette,unpack}=require('./codec.cjs');
const data=process.env.REEL_DATA||path.resolve(__dirname,'../../docs/Data');
const read=name=>fs.readFileSync(path.join(data,name),'ascii');
const manifest=JSON.parse(read('inventory.json'));
const movies=new Map(require('./inventory-1.2.json').movies.map(m=>[m.file,m]));
const volumes=JSON.parse(read('list.js').split('Gold.parts=')[1].split(';')[0]);
function open(name){
 const code=read(name);
 assert.ok(code.length<50_000_000&&code.startsWith('Gold.load(')&&code.endsWith(');'),name);
 const [index,compressed]=JSON.parse('['+code.slice(10,-2)+']');
 const raw=zlib.gunzipSync(Buffer.from(compressed,'base64'));
 assert.equal(raw.length,volumes.find(([key])=>key===name)[1]);
 let cursor=0;
 const entries=index.map(([file,start,bytes])=>{
  assert.doesNotMatch(file,/\.ogg$/i,'Unexpected soundtrack in '+name);
  assert.equal(start,cursor,'gap or overlap at '+file);
  cursor+=bytes;
  const contents=raw.subarray(start,start+bytes);
  assert.deepEqual([contents.length,sum(contents)],manifest[file],file);
  return [file,contents]
 });
 assert.equal(cursor,raw.length,'unclaimed payload in '+name);
 return entries
}
test('Data books no longer contain soundtrack volumes or recordings',()=>{
 const names=volumes.map(([name])=>name);
 assert.deepEqual(fs.readdirSync(data).filter(name=>/^book-\d+\.js$/.test(name)).sort(),names.slice().sort());
 for(const name of names){
  assert.doesNotMatch(name,/^book-(0[6-9]|1[0-3])\.js$/);
  // The reel test opens book 04 for its palette and books 14 onwards for the movies.
  if(name<'book-14.js'&&name!=='book-04.js')open(name)
 }
});
test('Every HRE1 reel has complete keyframes, a consistent palette and its original timing and PCM',()=>{
 const base=open('book-04.js').find(([k])=>k.endsWith('/heroes2.agg'))[1];
 const rgb=Buffer.from(palette(unpack(base).get('KB.PAL')).flat());
 const signatures=[],seen=new Set();
 let channels=0;
 for(const [name] of volumes){
  if(name<'book-14.js')continue;
  for(const [file,raw] of open(name)){
   const ref=movies.get(file);
   assert.ok(ref&&!seen.has(file),file);seen.add(file);
   assert.equal(raw.toString('ascii',0,4),'HRE1',file);
   assert.notEqual(sum(raw),ref.sha256);
   let offset=4;
   const u32=()=>{const x=raw.readUInt32LE(offset);offset+=4;return x};
   const take=n=>{assert.ok(n>0&&offset+n<=raw.length,file);offset+=n;return raw.subarray(offset-n,offset)};
   const w=u32(),h=u32(),frames=u32(),us=u32(),keys=u32(),tracks=u32();
   assert.equal(w,ref.width);
   // Some of the recordings carried a double-height flag.
   assert.ok(h===ref.height||h===2*ref.height,file);
   assert.equal(frames,ref.frames);
   assert.ok(keys>0&&keys<=frames&&us>0&&tracks<=7,file);
   assert.ok(take(768).equals(rgb),file);
   let length=0;
   for(let i=0;i<keys;i++){
    const duration=u32();
    assert.ok(duration>0,file);length+=duration;
    take(w*h)
   }
   assert.equal(length,frames,file);
   const audio=[];
   for(let i=0;i<tracks;i++){
    const wav=take(u32());
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    assert.equal(wav.readUInt32LE(4)+8,wav.length);
    assert.equal(wav.toString('ascii',8,16),'WAVEfmt ');
    assert.equal(wav.readUInt16LE(20),1);
    assert.equal(wav.toString('ascii',36,40),'data');
    assert.equal(wav.readUInt32LE(40)+44,wav.length);
    audio.push(sum(wav));channels++
   }
   assert.equal(offset,raw.length,'unexpected data after HRE1 content in '+file);
   signatures.push([file,w,h,frames,us,audio])
  }
 }
 assert.equal(seen.size,184);assert.equal(channels,116);
 // Baseline measured from the supplied source with libsmacker video off,
 // preserving channel order and the engine's 44-byte RIFF headers.
 signatures.sort(([a],[b])=>a<b?-1:a>b?1:0);
 assert.equal(sum(JSON.stringify(signatures)),'f21a9e829cfb73413630bfd25d8db4221dd2c9261462d23cd0a94be2a3e0d313')
});
