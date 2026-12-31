// Static hosting can reset a long HTTP/2 transfer. Bound artwork requests
// and retry just the missing page. File URLs keep their direct loading path.
window.HeirsMedia=(()=>{
 'use strict';
 const online=/^https?:$/.test(location.protocol);
 const counters={retries:0,images:0,volumes:0};
 const pause=attempt=>new Promise(resolve=>setTimeout(resolve,Math.min(8500,700*2**attempt)));
 function retryURL(src,attempt){
  if(!attempt)return src;
  const url=new URL(src,document.baseURI);url.searchParams.set('attempt',String(attempt));return url.href
 }
 function picture(){
  const im=new Image();
  if(!online)return im;
  let serial=0,failures=0;
  im.addEventListener('load',()=>{serial++;failures=0;counters.images++});
  im.addEventListener('error',e=>{
   if(!im.src||failures>=4)return;
   const uri=im.src,id=++serial,step=failures++;
   e.stopImmediatePropagation();counters.retries++;
   pause(step).then(()=>{if(serial===id&&im.src===uri)im.src=retryURL(uri,step+1)})
  },true);
  return im
 }
 async function each(list,limit,task){
  let n=0;
  async function take(){
   while(n<list.length){
    const pos=n++;
    await task(list[pos],pos)
   }
  }
  await Promise.all(Array.from({length:Math.min(online?limit:1,list.length)},take))
 }
 async function volume(file,expected){
  // Books 04, 05 and 14 no longer contain music. Other movie volumes
  // retain their existing cache keys.
  const version=/^book-(?:04|05|14)\.js$/.test(file)?141:/^book-(?:1[5-9]|[2-9]\d)\.js$/.test(file)?137:0;
  const uri='Data/'+file+(online&&version?'?v='+version:'');
  for(let i=0;;i++){
   const el=document.createElement('script');
   el.src=retryURL(uri,i);
   try{
    await new Promise((ok,fail)=>{
     el.onload=ok;el.onerror=()=>fail(new Error('Missing file '+file));document.body.appendChild(el)
    });
    if(await el.unpacked!==expected)throw new Error('Invalid volume '+file);
    counters.volumes++;return
   }catch(err){
    if(!online||i>=4)throw err;
    counters.retries++;await pause(i)
   }finally{el.remove()}
  }
 }
 // A full-screen canvas costs 20 MB at Retina size. Layers keep their backing
 // store only while they are on screen. Timers run between engine frames, so a
 // painter never loses its canvas half way through a frame.
 const resting=new Map();
 function rest(el,delay=1500){
  if(!el||resting.has(el)||el.width<2)return;
  resting.set(el,setTimeout(()=>{resting.delete(el);el.width=el.height=1},delay))
 }
 function wake(el,w,h){
  const id=resting.get(el);
  if(id!==undefined){clearTimeout(id);resting.delete(el)}
  if(w&&h&&(el.width!==w||el.height!==h)){el.width=w;el.height=h}
 }
 // WebKit drops decoded pixels of an image that has not been drawn for a few
 // seconds and decodes it again, synchronously, on the next draw. A copy on a
 // canvas keeps the pixels ready for painters that run in bursts.
 function still(im){
  const el=document.createElement('canvas');el.width=im.naturalWidth;el.height=im.naturalHeight;
  el.getContext('2d').drawImage(im,0,0);
  el.naturalWidth=el.width;el.naturalHeight=el.height;return el
 }
 // Improve coverage on the translucent edges of mounted sprites and suppress
 // the nearly transparent matte. Compositing also works on local file URLs,
 // where browsers do not generally allow a pixel readback.
 const silhouettes=new WeakMap();
 function mounted(im){
  if(silhouettes.has(im))return silhouettes.get(im);
  const layer=document.createElement('canvas');layer.width=im.naturalWidth;layer.height=im.naturalHeight;
  const c=layer.getContext('2d');c.drawImage(im,0,0);
  c.globalCompositeOperation='destination-in';
  for(let i=0;i<4;i++)c.drawImage(im,0,0);
  c.globalCompositeOperation='source-over';
  for(let i=0;i<2;i++)c.drawImage(layer,0,0);
  silhouettes.set(im,layer);return layer
 }
 return{online,counters,picture,each,volume,mounted,rest,wake,still}
})();
