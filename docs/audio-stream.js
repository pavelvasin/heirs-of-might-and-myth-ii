// The Windows names match MUS::getFileName. Use script volumes so that the
// downloaded edition can open its soundtrack directly from a file:// URL.
window.HeirsMusic=(()=>{
 'use strict';
 const KEEP=3,books=new Map(),tracks=new Map(),mixed=new Set(),installed=new Set();
 const resident=new Map(),stats={loads:0,hits:0,evictions:0,failures:0};
 const name=id=>'Track'+String(id).padStart(2,'0')+'.ogg';
 const path=id=>'/game/music/'+name(id);
 // Only the first and last volumes also contain non-audio files. The test in
 // tests/media/audio-stream.test.cjs checks every entry against the pack index.
 for(const [number,first,last] of [[5,2,3],[6,4,6],[7,7,9],[8,10,12],[9,13,15],
                                   [10,16,21],[11,22,43],[12,5,6],[13,7,9],[14,10,10]]){
  const book='book-'+String(number).padStart(2,'0')+'.js';
  if(number===5||number===14)mixed.add(book);
  books.set(book,0);
  for(let id=first;id<=last;id++)tracks.set(number<12?path(id):'/sw/'+name(id),{book,id})
 }
 let enabled=false,playing=false,alternate=false,previewTrack=null,active=null,wanted=null;
 function init(){
  if(!Module.streamMusic)return;
  const sizes=new Map(Gold.parts);
  for(const book of books.keys()){
   const size=sizes.get(book);
   if(!size)return;
   books.set(book,size)
  }
  Module.FS.mkdirTree('/game/music');
  enabled=true
 }
 function defer(book){return enabled&&books.has(book)&&!mixed.has(book)}
 function begin(sw){
  if(!enabled)return false;
  // Discard a late gallery response, including when it used the other edition.
  previewTrack=wanted=null;
  alternate=!!sw;playing=true;return true
 }
 function available(id){return enabled&&tracks.has(path(id))}
 function capture(index,data){
  if(!enabled)return false;
  const music=index.find(([key])=>tracks.has(key));
  if(!music)return false;
  const {book}=tracks.get(music[0]);
  if(data.length!==books.get(book))throw new Error('Invalid audio volume '+book);
  // Isolate the AGG and movies from the Ogg backing store. Never replace
  // those files on a subsequent request while the engine has them open.
  const mount=mixed.has(book)&&!installed.has(book);
  for(const [key,offset,length] of index){
   if(offset<0||length<=0||offset+length>data.length)throw new Error('Invalid range '+key);
   const track=tracks.get(key);
   if(!track){
    if(!mixed.has(book))throw new Error('Unexpected data in '+book);
    if(mount){
     Module.FS.mkdirTree(key.slice(0,key.lastIndexOf('/')));
     Module.FS.writeFile(key,data.slice(offset,offset+length),{canOwn:true})
    }
   }else if(active?.source===key&&wanted===key){
    if(data[offset]!==79||data[offset+1]!==103||data[offset+2]!==103||data[offset+3]!==83)throw new Error('Invalid Ogg '+key);
    active.bytes=data.slice(offset,offset+length)
   }
  }
  if(mount)installed.add(book);
  return true
 }
 function install(id,bytes){
  // SDL can reopen the current track from its loop callback. It stays mounted
  // until the next track has started, even when the next load fails.
  while(resident.size>=KEEP){
   const oldest=resident.keys().next().value;
   Module.FS.unlink(path(oldest));resident.delete(oldest);stats.evictions++
  }
  Module.FS.writeFile(path(id),bytes,{canOwn:true});
  resident.set(id,bytes.length)
 }
 async function load(source){
  const {book,id}=tracks.get(source);
  active={source};
  try{
   await HeirsMedia.volume(book,books.get(book));
   if(wanted!==source)return;
   if(!active.bytes)throw new Error('Missing recording '+source);
   if(playing)install(id,active.bytes);
   else previewTrack=active;
   stats.loads++
  }catch(error){
   if(wanted!==source)return;
   stats.failures++;
   console.warn('Music',source,error);
   if(playing)Gold.toast(tr('Could not load this track','Не удалось загрузить музыку'));
   else previewTrack={source} // Don't repeat all the volume retries on every gallery poll.
  }finally{
   active=null;
   if(wanted===source)wanted=null;
   // The gallery may have switched towns or started a game while we waited.
   if(wanted)load(wanted)
  }
 }
 function request(source){
  wanted=source;
  if(!active)load(source)
 }
 function preview(key){
  if(!enabled||playing)return;
  const source=key.replace('/game/MUSIC/','/game/music/');
  if(!tracks.has(source))return;
  if(previewTrack?.source===source){
   wanted=null;return previewTrack.bytes
  }
  request(source)
 }
 function want(id){
  if(!playing||!available(id))return;
  if(resident.has(id)){
   const length=resident.get(id);resident.delete(id);resident.set(id,length);
   wanted=null;stats.hits++;return
  }
  request(alternate&&id>=5&&id<=10?'/sw/'+name(id):path(id))
 }
 return{init,defer,capture,begin,available,preview,want,stats,ready:id=>resident.has(id),
        get enabled(){return enabled},get pending(){return !!wanted},
        get resident(){return [...resident.keys()]},get bytes(){return [...resident.values()].reduce((a,b)=>a+b,0)}}
})();
