window.Chancery=(()=>{
'use strict';
const $=id=>document.getElementById(id), host=$('chancery'),canvas=$('canvas'),L=tr;
function fit(){
 const w=canvas.width||960,h=canvas.height||600;
 const table=$('table');table.style.width='min(100vw,'+w*100/h+'vh)';table.style.height='min(100vh,'+h*100/w+'vw)';
 for(const id of ['glass','magic']){
  // Owners allocate a layer when they paint. Follow the display size only then.
  const c=$(id);if(c.width>1&&(c.width!==w*2||c.height!==h*2)){c.width=w*2;c.height=h*2}
 }
}
new MutationObserver(fit).observe(canvas,{attributes:true,attributeFilter:['width','height']});
window.View={fit,style:()=>{}};fit();
const dom=(tag,parent,name,txt)=>{const el=document.createElement(tag);el.className=name||'';if(txt)el.textContent=txt;parent.append(el);return el};
let result=0,level=1,selection='brokena.mp2',available=[],humans=1;
const choose=n=>result=n;
// A native fade can precede the first complete map by several display calls.
// Keep an opaque painted surface over it, without affecting the SDL canvas.
let arrivalTimer=0;
function arrived(){
 clearTimeout(arrivalTimer);arrivalTimer=0;
 $('arriving')?.remove();
}
function arrive(label){
 arrived();
 const veil=dom('div',document.body,'',label);
 veil.id='arriving';veil.setAttribute('role','status');
 // A campaign, a network error or a native modal must never trap input.
 arrivalTimer=setTimeout(arrived,4800)
}
const btn=(p,s,go,cls='')=>{const b=dom('button',p,cls,s);b.onclick=typeof go==='function'?go:()=>choose(go);return b};
function top(title){
 arrived();
 result=0;host.replaceChildren();host.hidden=false;
 dom('div',host,'sigil','Heirs of Might & Myth II');
 dom('h2',host,'',title)
}
function page(title,items){
 top(title);
 const list=dom('div',host,'columns');
 const icons=items.length===8?[5,12,13,8,6,0,10,15]:items.length===3?[5,12,13]:[13,13,13,13,13];
 items.forEach((row,i)=>{const b=btn(list,...row);const n=icons[i];b.style.setProperty("--icon",(n%4*100/3)+"% "+(Math.floor(n/4)*100/3)+"%")});
 if(title!==L('The realm','Королевство'))btn(list,L('Back','Назад'),main,'back');
}
function campaigns(){
 top(L('Campaigns','Кампании'));
 const grid=dom('div',host,'campaignGrid');
 const labels=English?['Roland','Archibald','The Price of Loyalty','Descendants','Wizard’s Isle','The Voyage Home']:['Роланд','Арчибальд','Цена верности','Потомки','Остров чародея','Дорога домой'];
 labels.forEach((label,i)=>{
  const b=btn(grid,label,i+20,'route'+i);
  b.style.backgroundImage='linear-gradient(transparent 36%,#051022 98%),url(art/'+['knight','necro','barbarian','warlock','wizard','sorceress'][i]+'.webp)'
 });
 btn(host,L('Back','Назад'),main,'return')
}
let resumeMode=0;
function resume(suffix){
 resumeMode={'.sav':5,'.savc':6,'.savh':7}[suffix]||0;
 $('play').click()
}
function main(){
 window.HeirsStats?.menu?.();
 window.HeirsMap?.opening?.();
 if(resumeMode){
  result=resumeMode;resumeMode=0;arrived();return
 }
 page(L('The realm','Королевство'),[
  [L('Standard game','Одиночная игра'),1,'standard'],
  [L('Campaigns','Кампании'),campaigns,'campaigns'],
  [L('Hot seat','За одним компьютером'),()=>page(L('Hot seat','За одним компьютером'),[2,3,4,5,6].map(n=>[n+L(' players',' игроков'),10+n]))],
  [L('Battle only','Быстрый бой'),4,'duel'],
  [L('Load game','Загрузить игру'),()=>page(L('Load game','Загрузить игру'),[[L('Scenario','Сценарий'),5,'resume'],[L('Campaign','Кампания'),6],[L('Hot seat','За одним компьютером'),7]]),'load'],
  [L('Hall of heroes','Рекорды'),8],
  [L('Map editor','Редактор карт'),10],
  [L('Title screen','Обложка'),home]
 ])
}
function home(){Gold.ended()}
function minimap(el,map){
 el.width=map.w;el.height=map.h;
 const ctx=el.getContext('2d'),buf=atob(map.cells);
 for(let i=0;i<buf.length;i++){
  const t=buf.charCodeAt(i);
  ctx.fillStyle=(t&128)?'#69bcc9':(t&64)?'#cfa464':(t&32)?'#263d27':(t&16)?'#887964':['#23587e','#558041','#cbdbda','#6f8048','#a85937','#c5995a','#886243','#77524b','#d4b684'][t&15];
  ctx.fillRect(i%map.w,Math.floor(i/map.w),1,1)
 }
 for(const [x,y,keep] of map.towns){ctx.fillStyle='#f7d175';ctx.fillRect(x-1,y-1,keep?3:2,keep?3:2)}
}
function maps(){
 top(L('Choose a scenario','Выбор сценария'));
 const info=AtlasData.map(m=>({...m,i:available.indexOf(m.file.toLowerCase())})).filter(m=>m.i>=0);
 const box=dom('div',host,'atlas-columns'),side=dom('div',box,'scroll'),input=dom('input',side),scroll=dom('div',side),panel=dom('div',box,'folio');
 input.placeholder=L('Find a scenario','Поиск по карте');input.type='search';
 const pick=m=>{
  selection=m.file.toLowerCase();panel.replaceChildren();
  for(const b of scroll.children)b.classList.toggle('active',b.value===selection);
  const desc=dom('div',panel);
  dom('h3',desc,'',m.name);dom('p',desc,'',m.w+' × '+m.h+'    ·    '+m.players+L(' kingdoms',' королевств'));
  dom('p',desc,'',m.description);
  minimap(dom('canvas',panel),m);
  dom('div',panel,'row sigil',L('Difficulty','Сложность'));
  const opts=dom('div',panel,'row');
  (English?['Easy','Normal','Hard','Expert','Impossible']:['Легко','Обычно','Сложно','Эксперт','Невозможно']).forEach((t,i)=>btn(opts,t,()=>{level=i;pick(m)},i===level?'active':''));
  dom('small',panel,'',L('Choose colours and factions in Setup.','В настройках можно выбрать цвет и замок.'));
  const row=dom('div',panel,'row');
  btn(row,L('Back','Назад'),-1);btn(row,L('Setup','Настроить'),1001+m.i,'setup');
  btn(row,L('Begin','Начать'),()=>{
   if(humans===1)arrive(m.name);
   choose(1+m.i)
  },'begin')
 };
 const filter=()=>{
  const q=input.value.trim().toLowerCase(),filtered=info.filter(m=>(m.name+' '+m.file).toLowerCase().includes(q));
  scroll.replaceChildren();
  for(const m of filtered)btn(scroll,m.name,()=>pick(m)).value=m.file.toLowerCase();
  if(filtered.length)pick(filtered.find(m=>m.file.toLowerCase()===selection)||filtered[0]);
  else {panel.replaceChildren();dom('h3',panel,'',L('No matching maps','Нет совпадений'));btn(panel,L('Back','Назад'),-1)}
 };
 input.oninput=filter;filter();scroll.querySelector('.active')?.scrollIntoView({block:'nearest'});
}
function close(){
 // Scenario list indices are filtered by the engine for this player count.
 // Retain only the public catalogue index until the game actually starts.
 if(host.querySelector('.folio')){
  if(result>0)window.HeirsMap?.opening?.('play',AtlasData.findIndex(m=>m.file.toLowerCase()===available[result%1000-1]))
 }else if(result>=5&&result<=7)window.HeirsMap?.opening?.('resume');
 else if(result>=20&&result<=25)window.HeirsMap?.opening?.('play');
 host.hidden=true;host.replaceChildren();canvas.focus();fit()
}
$('more').onclick=()=>{
 const dialog=$('pausemenu');dialog.replaceChildren();
 for(const [label,fn] of [[L('Continue','Продолжить'),()=>canvas.focus()],[L('Transfer saves','Перенос сохранений'),()=>HeirsSaves.open()],[L('Full screen','На весь экран'),()=>$('full').click()],[L('Grimoire','Гримуар'),()=>Grimoire.open()],[L('Bestiary','Бестиарий'),()=>Bestiary.open(0)],[L('Title screen','На обложку'),()=>document.querySelector('[data-act=home]').click()]])btn(dialog,label,()=>{dialog.close();fn()});
 dialog.showModal()
};
document.addEventListener('keydown',e=>{
 if(host.hidden)return;
 e.stopImmediatePropagation();
 if(e.key==='Escape'){if(host.querySelector('.folio'))choose(-1);else main()}
 if(e.key==='Enter'&&e.target.tagName!=='BUTTON')host.querySelector('.standard,.begin')?.click()
},true);
return{main,resume,arrive,arrived,beginMaps:n=>{humans=n;available=[]},addMap:f=>available.push(f.split('/').pop().toLowerCase()),maps,close,get result(){return result},get level(){return level},get available(){return available}};
})();
