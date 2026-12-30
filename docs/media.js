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
  const uri='Data/'+file+(online&&/^book-0[45]/.test(file)?'?v=110':'');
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
 return{online,counters,picture,each,volume}
})();
