// The Windows names match MUS::getFileName. Use script volumes so that the
// downloaded edition can open its soundtrack directly from a file:// URL.
window.HeirsMusic=(()=>{
 'use strict';
 const KEEP=3,tracks=new Map();
 const resident=new Map(),stats={loads:0,hits:0,evictions:0,failures:0,arrangements:0};
 const number=id=>String(id).padStart(2,'0');
 const name=id=>'Track'+number(id)+'.ogg';
 const path=id=>'/game/music/'+name(id);
 for(let id=2;id<=43;id++){
  tracks.set(path(id),{id,mix:number(id)});
  if(id>=5&&id<=10)tracks.set('/sw/'+name(id),{id,mix:number(id)+'s'})
 }
 let enabled=false,playing=false,alternate=false,previewTrack=null,active=null,wanted=null;
 function init(){
  if(!Module.streamMusic)return;
  Module.FS.mkdirTree('/game/music');
  enabled=true
 }
 function begin(sw){
  if(!enabled)return false;
  // Discard a late gallery response, including when it used the other edition.
  previewTrack=wanted=null;
  alternate=!!sw;playing=true;return true
 }
 function available(id){return enabled&&tracks.has(path(id))}
 function take(key,base64){
  if(!active||active.mix!==key)return;
  const audio=Gold.bytes(base64);
  if(audio.length<4096||audio[0]!==79||audio[1]!==103||audio[2]!==103||audio[3]!==83)return;
  document.currentScript.unpacked=key;
  if(wanted===active.source)active.bytes=audio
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
  const {id,mix}=tracks.get(source);
  active={source,mix};
  try{
   await HeirsMedia.volume('lounge/'+mix+'.js?v=141',mix);
   if(wanted!==source)return;
   if(!active.bytes)throw new Error('Missing recording '+source);
   if(playing)install(id,active.bytes);
   else previewTrack={source,bytes:active.bytes};
   stats.loads++;stats.arrangements++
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
  window.Score?.gameAudio();
  if(resident.has(id)){
   const length=resident.get(id);resident.delete(id);resident.set(id,length);
   wanted=null;stats.hits++;return
  }
  request(alternate&&id>=5&&id<=10?'/sw/'+name(id):path(id))
 }
 return{init,take,begin,available,preview,want,stats,ready:id=>resident.has(id),
        get enabled(){return enabled},get pending(){return !!wanted},
        get resident(){return [...resident.keys()]},get bytes(){return [...resident.values()].reduce((a,b)=>a+b,0)}}
})();
