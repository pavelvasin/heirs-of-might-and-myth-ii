window.English=true;
try {window.English=localStorage.getItem('enroth.language')!=='ru'} catch {}
document.documentElement.lang=window.English?'en':'ru';
const tr=(en,ru)=>window.English?en:ru;
(()=>{
 const set=(selector,text)=>document.querySelector(selector).textContent=text;
 set('#language',tr('Русский','English'));
 document.querySelector('#language').onclick=()=>{
  try{localStorage.setItem('enroth.language',window.English?'ru':'en');location.reload()}
  catch{alert('This browser blocks local storage.')}
 };
 if(!English)return;
 for(const [id,text] of Object.entries({play:'Enter the game',maps:'Map atlas',gallery:'Six castles',beasts:'Bestiary',settings:'Settings',status:'Opening the chronicles…'}))set('#'+id,text);
 set('#legend small','Enroth');set('#legend span','The Succession Wars   ✦   The Price of Loyalty');
 document.querySelector('#canvas').setAttribute('aria-label','Heirs II');
 for(const [k,text] of Object.entries({home:'Return to title',guide:'Keyboard controls',display:'Toggle HD graphics',town:'Castle panoramas',beast:'Bestiary',expand:'Full screen'})){
  const b=document.querySelector('[data-act='+k+']');b.setAttribute('aria-label',text);b.title=text
 }
 for(const [sel,text] of [['#sound','Title music'],['#full','Full screen'],['.cross','Close']]){
  const b=document.querySelector(sel);b.setAttribute('aria-label',text);b.title=text
 }
})();
