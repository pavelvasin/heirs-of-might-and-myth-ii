'use strict';
// node --test tests/media/audio-stream.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const docs=path.resolve(__dirname,'../../docs');
const read=name=>fs.readFileSync(path.join(docs,name),'utf8');
const inventory=JSON.parse(read('Data/inventory.json'));
const track=(id,sw=false)=>(sw?'/sw/':'/game/music/')+'Track'+String(id).padStart(2,'0')+'.ogg';
const volume=key=>['lounge/'+key+'.js?v=141',key];
const tick=()=>new Promise(done=>setImmediate(done));
function check(key,data){
 assert.ok(data,key);
 const hash=createHash('sha256').update(data).digest('hex');
 assert.deepEqual([data.length,hash],inventory[key],key);
 assert.equal(data.buffer.byteLength,data.byteLength,key);
 return hash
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
 const Gold={toast:msg=>toasts.push(msg),bytes:s=>Uint8Array.from(Buffer.from(s,'base64'))},opts={};
 const document={currentScript:{}};
 const HeirsMedia={async volume(file,key){
  requests.push([file,key]);await tick();
  if(opts.fail)throw new Error('Missing volume');
  document.currentScript={};
  if(opts.corrupt)music.take(key,Buffer.alloc(4096).toString('base64'));
  else vm.runInNewContext(read('Data/'+file.split('?')[0]),{HeirsMusic:music});
  if(document.currentScript.unpacked!==key)throw new Error('Invalid volume '+file)
 }};
 const window={};
 vm.runInNewContext(read('audio-stream.js'),{window,Gold,HeirsMedia,document,Module:{streamMusic,FS},
  tr:text=>text,console:{warn:(...args)=>warnings.push(args)}});
 const music=window.HeirsMusic;
 music.init();
 async function settle(){
  for(let i=0;i<8&&music.pending;i++)await tick();
  assert.equal(music.pending,false);
  if(!opts.fail&&!opts.corrupt)assert.equal(warnings.length,0,warnings[0]?.join(' '))
 }
 return {music,files,requests,toasts,warnings,opts,settle}
}

test('Music waits for an engine with streaming support and only loads on demand',()=>{
 const old=fixture(false);
 assert.equal(old.music.enabled,false);
 assert.equal(old.music.begin(true),false);
 assert.equal(old.music.available(18),false);
 old.music.preview(track(5));old.music.want(18);
 assert.deepEqual(old.requests,[]);
 const {music,files,requests}=fixture();
 assert.equal(music.enabled,true);
 for(let id=0;id<=44;id++)assert.equal(music.available(id),id>=2&&id<=43);
 music.want(18);
 music.preview(track(4,true));
 music.begin(false);music.want(1);music.want(44);
 assert.equal(files.size,0);
 assert.equal(music.bytes,0);
 assert.deepEqual(requests,[])
});
test('The title ships only the three new menu recordings',()=>{
 const names=fs.readdirSync(path.join(docs,'audio')).filter(name=>/\.mp3$/i.test(name));
 assert.deepEqual(names.sort(),['battle-lounge.mp3','castle-lounge.mp3','map-lounge.mp3'])
});
test('All 48 stereo Vorbis recordings match the inventory, with at most three resident SDL paths',async()=>{
 const seen=new Set(),hashes=new Set(),scripts=new Set();
 for(const alternate of [false,true]){
  const {music,files,settle,requests}=fixture();
  assert.ok(music.begin(alternate));
  const sequence=alternate?[4,5,6,7,8,9,10,11]:Array.from({length:42},(_,i)=>2+i);
  let previous;
  for(const id of sequence){
   const sw=alternate&&id>=5&&id<=10,source=track(id,sw);
   const key=String(id).padStart(2,'0')+(sw?'s':'');
   music.want(id);await settle();
   assert.deepEqual(requests.at(-1),volume(key));
   assert.ok(music.ready(id),source);
   const data=files.get(track(id));
   hashes.add(check(source,data));seen.add(source);scripts.add(key+'.js');
   const ogg=Buffer.from(data.buffer);
   assert.equal(ogg.toString('ascii',0,4),'OggS');
   assert.equal(ogg.toString('ascii',29,35),'vorbis');
   assert.equal(ogg[39],2);assert.equal(ogg.readUInt32LE(40),32000);
   const last=ogg.lastIndexOf('OggS');
   assert.ok(ogg[last+5]&4,'missing end-of-stream marker '+key);
   const seconds=Number(ogg.readBigUInt64LE(last+6))/32000;
   const long=id<=18||[22,24,28,42,43].includes(id);
   assert.ok(seconds>=(long?48:6),'incomplete recording '+key);
   if(previous)assert.ok(music.ready(previous));
   previous=id;
   assert.ok(files.size<=3);
   assert.equal(files.size,music.resident.length);
   assert.equal([...files.values()].reduce((n,bytes)=>n+bytes.length,0),music.bytes);
   const before=requests.length;
   music.want(id);assert.equal(music.pending,false);assert.equal(requests.length,before)
  }
  const n=sequence.length;
  assert.equal(requests.length,n);
  assert.deepEqual({...music.stats},{loads:n,hits:n,evictions:n-3,failures:0,arrangements:n})
 }
 assert.equal(seen.size,48);assert.equal(hashes.size,48);
 assert.deepEqual([...seen].sort(),Object.keys(inventory).filter(name=>name.endsWith('.ogg')).sort());
 assert.deepEqual([...scripts].sort(),fs.readdirSync(path.join(docs,'Data/lounge')).filter(name=>name.endsWith('.js')).sort())
});
test('The gallery polls both town editions, and a pending preview cannot replace the in-game recording',async()=>{
 const {music,files,settle,requests}=fixture();
 for(const sw of [true,false]){
  const key=track(10,sw),gallery=key.replace('/game/music/','/game/MUSIC/');
  assert.equal(music.preview(gallery),undefined);
  music.preview(gallery);await settle();
  check(key,music.preview(gallery));
  assert.ok(!files.has(track(10)))
 }
 assert.deepEqual(requests,[volume('10s'),volume('10')]);
 music.preview(track(6));music.preview(track(9));music.begin(true);music.want(6);
 await settle();
 assert.deepEqual(requests.slice(2),[volume('06'),volume('06s')]);
 assert.deepEqual([...music.resident],[6]);
 check(track(6,true),files.get(track(6)));
 assert.ok(!files.has(track(9)));
 assert.equal(music.preview(track(6)),undefined)
});
test('Eviction, failure and retry preserve the current song without requesting another recording',async()=>{
 const {music,files,settle,opts,warnings,toasts,requests}=fixture();
 music.begin(false);
 for(const id of [18,2,18,7,29]){music.want(id);await settle()}
 assert.deepEqual([...music.resident],[18,7,29]);
 assert.ok(!files.has(track(2)));
 opts.fail=true;
 music.want(2);await settle();
 assert.deepEqual(requests,['18','02','07','29','02'].map(volume));
 assert.equal(warnings.length,1);assert.equal(toasts.length,1);
 assert.equal(music.ready(2),false);assert.deepEqual([...music.resident],[18,7,29]);
 check(track(29),files.get(track(29)));
 opts.fail=false;warnings.length=0;music.want(2);await settle();
 check(track(2),files.get(track(2)));assert.deepEqual([...music.resident],[7,29,2]);
 assert.deepEqual({...music.stats},{loads:5,hits:1,evictions:2,failures:1,arrangements:5})
});
test('A damaged town recording fails once per gallery selection and never switches editions',async()=>{
 const {music,files,requests,opts,settle,toasts,warnings}=fixture();
 opts.corrupt=true;
 music.preview(track(8,true));await settle();
 assert.equal(music.preview(track(8,true)),undefined);
 assert.equal(music.pending,false);
 assert.deepEqual(requests,[volume('08s')]);
 assert.equal(toasts.length,0);
 music.begin(true);music.want(8);await settle();
 assert.deepEqual(requests,[volume('08s'),volume('08s')]);
 assert.equal(files.size,0);
 assert.equal(toasts.length,1);assert.equal(warnings.length,2);
 assert.deepEqual({...music.stats},{loads:0,hits:0,evictions:0,failures:2,arrangements:0})
});
test('A cache hit cancels a pending song without evicting the current track',async()=>{
 const {music,files,requests,settle,warnings}=fixture();
 music.begin(false);
 for(const id of [2,3,4]){music.want(id);await settle()}
 music.want(5);music.want(2);
 await tick();await settle();
 assert.deepEqual(requests,['02','03','04','05'].map(volume));
 assert.deepEqual([...music.resident],[3,4,2]);
 assert.ok(!files.has(track(5)));
 check(track(2),files.get(track(2)));
 assert.equal(warnings.length,0);
 assert.equal(music.stats.evictions,0)
});
