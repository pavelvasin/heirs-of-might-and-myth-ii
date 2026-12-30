'use strict';
// node --test tests/media/audio-stream.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {gunzipSync}=require('node:zlib'),{createHash}=require('node:crypto');
const docs=path.resolve(__dirname,'../../docs');
const read=name=>fs.readFileSync(path.join(docs,name),'utf8');
const inventory=JSON.parse(read('Data/inventory.json'));
const track=(id,sw=false)=>(sw?'/sw/':'/game/music/')+'Track'+String(id).padStart(2,'0')+'.ogg';
const movie=key=>key.endsWith('.SMK');
const tick=()=>new Promise(done=>setImmediate(done));
function check(key,data){
 assert.ok(data,key);
 assert.deepEqual([data.length,createHash('sha256').update(data).digest('hex')],inventory[key],key);
 // A subarray would retain the entire volume through its backing store.
 assert.equal(data.buffer.byteLength,data.byteLength,key);
}
let last;
function book(file){
 if(last?.file!==file){
  const text=read('Data/'+file);
  assert.ok(text.startsWith('Gold.load(')&&text.endsWith(');'));
  const [index,encoded]=JSON.parse('['+text.slice(10,-2)+']');
  const plain=gunzipSync(Buffer.from(encoded,'base64'));
  last={file,index,data:new Uint8Array(plain.buffer,plain.byteOffset,plain.length)};
 }
 return last;
}
function fixture(streamMusic=true){
 const files=new Map(),requests=[],toasts=[],warnings=[];
 const FS={
  mkdirTree(){},
  writeFile(key,data){
   assert.ok(!files.has(key),'Unexpected overwrite '+key);
   files.set(key,data)
  },
  unlink(key){assert.ok(files.delete(key),key)}
 };
 const Gold={toast:msg=>toasts.push(msg),pref:{lounge:false},bytes:s=>Uint8Array.from(Buffer.from(s,'base64'))},opts={};
 const document={currentScript:{}};
 vm.runInNewContext(read('Data/list.js'),{Gold});
 const sizes=new Map(Gold.parts);
 function unpack(file){
  const {index,data}=book(file);
  assert.equal(data.length,sizes.get(file));
  assert.ok(music.capture(index,data),file)
 }
 const HeirsMedia={async volume(file,size){
  requests.push(file);await tick();
  if(opts.fail)throw new Error('Missing volume');
  if(file.startsWith('lounge/')){
   if(opts.missingMix)throw new Error('Missing mix');
   document.currentScript={};
   vm.runInNewContext(read('Data/'+file.split('?')[0]),{HeirsMusic:music});
   assert.equal(document.currentScript.unpacked,size);
   return
  }
  assert.equal(size,sizes.get(file));unpack(file)
 }};
 const window={};
 vm.runInNewContext(read('audio-stream.js'),{window,Gold,HeirsMedia,document,Module:{streamMusic,FS},
  tr:text=>text,console:{warn:(...args)=>warnings.push(args)}});
 const music=window.HeirsMusic;
 music.init();
 async function settle(){
  for(let i=0;i<8&&music.pending;i++)await tick();
  assert.equal(music.pending,false);
  if(!opts.fail&&!opts.missingMix)assert.equal(warnings.length,0,warnings[0]?.join(' '))
 }
 return {music,files,requests,toasts,warnings,opts,unpack,settle,pref:Gold.pref}
}

test('Older engines continue mounting all volumes, including both soundtracks',()=>{
 const {music}=fixture(false);
 assert.equal(music.enabled,false);
 assert.equal(music.defer('book-06.js'),false);
 assert.equal(music.begin(true),false);
 assert.equal(music.available(18),false);
 assert.equal(music.capture([[track(2),0,4]],new Uint8Array(4)),false)
});
test('Only pure audio books are deferred. Mixed books mount detached AGG and movie bytes once',()=>{
 const {music,files,requests,unpack}=fixture();
 for(let i=0;i<34;i++){
  const name='book-'+String(i).padStart(2,'0')+'.js';
  assert.equal(music.defer(name),i>=6&&i<=13,name)
 }
 unpack('book-05.js');unpack('book-14.js');
 assert.equal(files.size,9);
 assert.equal([...files.keys()].filter(movie).length,8);
 for(const [key,data] of files)check(key,data);
 unpack('book-05.js');unpack('book-14.js');
 assert.equal(music.capture([['/game/anim/movie.SMK',0,1]],new Uint8Array(1)),false);
 for(let id=0;id<=44;id++)assert.equal(music.available(id),id>=2&&id<=43);
 assert.equal(music.bytes,0);
 assert.deepEqual(requests,[])
});
test('Every track and both editions match the shipped SHA-256, with at most three resident Ogg files',async()=>{
 const seen=new Set();
 for(const alternate of [false,true]){
  const {music,files,settle,requests,unpack}=fixture();
  unpack('book-05.js');unpack('book-14.js');
  assert.ok(music.begin(alternate));
  const sequence=alternate?[4,5,6,7,8,9,10,11]:Array.from({length:42},(_,i)=>2+i);
  let previous;
  for(const id of sequence){
   const key=track(id,alternate&&id>=5&&id<=10);
   music.want(id);await settle();
   assert.ok(music.ready(id));check(key,files.get(track(id)));seen.add(key);
   if(previous)assert.ok(music.ready(previous));
   previous=id;
   const loaded=[...files].filter(([name])=>name.endsWith('.ogg'));
   assert.ok(loaded.length<=3);
   assert.equal(loaded.length,music.resident.length);
   assert.equal(loaded.reduce((n,[,data])=>n+data.length,0),music.bytes);
   const before=requests.length;
   music.want(id);assert.equal(music.pending,false);assert.equal(requests.length,before)
  }
 }
 assert.equal(seen.size,48)
});
test('The gallery polls both editions, and a pending preview cannot replace the in-game recording',async()=>{
 const {music,files,settle,requests,unpack}=fixture();
 unpack('book-14.js');
 for(const sw of [true,false]){
  const key=track(10,sw),gallery=key.replace('/game/music/','/game/MUSIC/');
  assert.equal(music.preview(gallery),undefined);
  music.preview(gallery);await settle();
  check(key,music.preview(gallery));
  assert.ok(!files.has(track(10)))
 }
 assert.equal(requests.length,2);
 music.preview(track(6));music.preview(track(9));music.begin(true);music.want(6);
 await settle();
 assert.deepEqual([...music.resident],[6]);
 check(track(6,true),files.get(track(6)));
 assert.ok(!files.has(track(9)));
 assert.equal(music.preview(track(6)),undefined)
});
test('Eviction, failure and retry preserve the current song and reacquire a cached SDL path',async()=>{
 const {music,files,settle,opts,warnings,toasts}=fixture();
 music.begin(false);
 for(const id of [18,2,18,7,29]){music.want(id);await settle()}
 assert.deepEqual([...music.resident],[18,7,29]);
 assert.ok(!files.has(track(2)));
 opts.fail=true;
 music.want(2);await settle();
 assert.equal(warnings.length,1);assert.equal(toasts.length,1);
 assert.equal(music.ready(2),false);assert.deepEqual([...music.resident],[18,7,29]);
 opts.fail=false;warnings.length=0;music.want(2);await settle();
 check(track(2),files.get(track(2)));assert.deepEqual([...music.resident],[7,29,2])
});
test('All 27 lounge cues use distinct stereo Vorbis recordings on the same three SDL paths',async()=>{
 const seen=new Set();
 for(const sw of [true,false]){
  const {music,pref,files,requests,settle}=fixture();
  pref.lounge=true; music.begin(sw);
  const sequence=sw?[5,6,7,8,9,10]:[...Array.from({length:17},(_,i)=>i+2),22,24,28,42];
  for(const id of sequence){
   music.want(id);await settle();
   const suffix=String(id).padStart(2,'0')+(sw?'s':'');
   assert.equal(requests.at(-1).split('?')[0],'lounge/'+suffix+'.js');
   const ogg=Buffer.from(files.get(track(id)));
   assert.equal(ogg.toString('ascii',0,4),'OggS');
   assert.equal(ogg.toString('ascii',29,35),'vorbis');
   assert.equal(ogg[39],2);assert.equal(ogg.readUInt32LE(40),32000);
   const last=ogg.lastIndexOf('OggS');
   assert.ok(ogg[last+5]&4,'missing end-of-stream marker');
   assert.ok(Number(ogg.readBigUInt64LE(last+6))>=32000*48,'incomplete recording');
   seen.add(createHash('sha256').update(ogg).digest('hex'));
   assert.ok(music.resident.length<=3);
  }
  assert.equal(music.stats.arrangements,sequence.length);
  music.want(29);await settle();
  check(track(29),files.get(track(29)))
 }
 assert.equal(seen.size,27)
});
test('Changing the gallery edition or losing a lounge recording retains the original music',async()=>{
 const {music,pref,files,opts,settle}=fixture();
 pref.lounge=true;
 music.preview(track(5));await settle();
 assert.ok(music.preview(track(5)));
 pref.lounge=false;
 assert.equal(music.preview(track(5)),undefined);await settle();
 check(track(5),music.preview(track(5)));
 pref.lounge=true;music.preview(track(6,true));
 pref.lounge=false;music.begin(true);music.want(6);await settle();
 check(track(6,true),files.get(track(6)));
 pref.lounge=true;opts.missingMix=true;
 music.want(8);await settle();
 check(track(8,true),files.get(track(8)));
 assert.equal(music.stats.fallbacks,1);
 assert.equal(music.stats.failures,0)
});
