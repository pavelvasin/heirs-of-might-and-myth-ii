// Preserve the engine's hit geometry. Observe each actual text run and
// window at paint time. Retire runs as soon as the engine overwrites them.
window.HeirsInk=(()=>{
'use strict';
const utf=new TextDecoder(),ru=new TextDecoder('windows-1251'),en=new TextDecoder('windows-1252');
const paper=document.createElement('canvas'),ctx=paper.getContext('2d'),strips=new Map(),frames=new Map();
const mask=document.createElement('canvas'),mc=mask.getContext('2d');
paper.id='lettering';paper.style.cssText='position:absolute;inset:0;z-index:5;pointer-events:none';
document.getElementById('table').append(paper);
let current=null,lines=[],boxes=[],last='',ticks=0;
let event=null,inspector=null;
function almanac(a,h,b,week,unit){
 if(a)HeirsPanels.prepareWeek(week,unit);
 event=a?{almanac:{headline:caption(a,h),message:caption(a,b),week,unit}}:null;last=''
}
function promotion(a,name,id,level,primary,used,capacity){
 event={promotion:{name:caption(a,name),id,level,primary:caption(a,primary),used,capacity}};last=''
}
function heroButton(p,x,y,w,h,rankA,valueA,costA,rankB,valueB,costB){
 const s=enclosing(p,x,y,w,h);
 if(s?.promotion&&window.Gold?.pref?.hd!==false){
  s.promotion.button={x,y,w,h};
  s.promotion.effects=[[rankA,valueA,costA],[rankB,valueB,costB]];
  s.promotion.extend=116;
  last=''
  return s.promotion.extend
 }
 return 0
}
const W=960,H=600,stats={panels:0,captures:0,repairs:0,errors:0,glyphs:0};
function take(a,p,x,y,w,h){
 const arr=new Uint8Array(w*h);
 for(let r=0;r<h;r++){let j=p+(y+r)*W+x;arr.set(a.subarray(j,j+w),r*w)}
 return arr
}
function start(a,p,w,h,x,y,ptr,n,height){
 current=null;
 if(w!==W||h!==H||!ptr||x<0||x>=W||y<0||y>=H||n>240||height<3||height>32)return;
 const bytes=a.subarray(ptr,ptr+n);
 let text=utf.decode(bytes);
 if(text.includes('�'))text=(window.English?en:ru).decode(bytes);
 if(!text.trim()||/[\x00-\x08]/.test(text))return;
 if(inspector?.record){inspector.lines.push({x,y,text,height});return}
 let l=Math.max(0,x-3),t=Math.max(0,y-3),sw=Math.min(W-l,20+n*(height+9)),sh=Math.min(H-t,height+14);
 current={p,x,y,l,t,sw,sh,text,height,before:take(a,p,l,t,sw,sh)}
}
function finish(a,p,x2){
 const s=current;current=null;if(!s||s.p!==p||x2<=s.x||x2>W+2)return;
 let y0=H,y1=0,changes=[],x0=W,x1=0;
 const right=Math.min(s.sw,x2-s.l+2);
 for(let j=0;j<s.sh;j++){
  let base=(s.t+j)*W+s.l;
  for(let i=0;i<right;i++){
   const old=s.before[j*s.sw+i],value=a[p+base+i];
   if(old===value)continue;
   changes.push(base+i,value,old);
   if(j<y0)y0=j;if(j>y1)y1=j;
   if(i<x0)x0=i;if(i>x1)x1=i;
  }
 }
 if(changes.length<6)return;
 const k=p+'/'+s.x+'/'+s.y;
 const line={p,x:s.x,top:s.y,y:s.t+y0,w:x2-s.x,h:y1-y0+1,text:s.text,height:s.height,changes:new Int32Array(changes),k};
 strips.set(k,line);stats.captures++;
 if(strips.size>380)strips.delete(strips.keys().next().value)
}
function release(owner){
 // Only the engine's fixed dialog messages matter. Never send any text,
 // file name or save data. A load needs a subsequent map to count.
 const s=frames.get(owner);
 if(s&&s.controls.size===1&&s.bg===2&&lines.some(l=>l.text===tr('Game saved successfully.','Игра успешно сохранена.')))
  window.HeirsStats?.event('save');
 if(s&&s.bg===1&&lines.some(l=>l.text===tr('File to Load:','Загрузить файл:')))
  window.HeirsMap?.opening?.('resume');
 if(frames.delete(owner))last=''
}
function panel(a,p,x,y,w,h,bg,owner){
 if(x<0||y<0||w<16||h<16||x+w>W||y+h>H)return;
 const k=owner||[p,x,y,w,h].join('/');
 const surface=take(a,p,x,y,w,h);
 const known=frames.get(k);
 if(bg===3&&known?.fresh?.length===surface.length&&known.fresh.every((v,i)=>v===surface[i]))return;
 const s={p,x,y,w,h,bg,surface,fresh:bg===3?surface.slice():null,k,owner,controls:new Map(),shades:new Map(),glyphs:new Map(),id:++stats.panels};
 if(bg===2&&event){Object.assign(s,event);event=null}
 frames.delete(k);frames.set(k,s);
 if(frames.size>12)frames.delete(frames.keys().next().value)
}
const keys=window.English?['Cancel','OK','Accept','Decline','Learn','Trade','Yes','No','Exit','Dismiss','Upgrade','Restart','Min','Max','Keyboard','Gift','Load game','Restart','Save game','Quick save','Quit']:['Отмена','ОК','Принять','Отклонить','Изучить','Обмен','Да','Нет','Выход','Распустить','Улучшить','Сначала','Мин','Макс','Клавиши','Подарок','Загрузить','Начать заново','Сохранить','Быстрая запись','Выход'];
const texture=HeirsMedia.picture();texture.src='art/tracery.png';
function enclosing(p,x,y,w,h){
 return Array.from(frames.values()).reverse().find(s=>s.p===p&&s.x<=x&&s.y<=y&&s.x+s.w>=x+w&&s.y+s.h>=y+h)
}
function shade(a,p,x,y,w,h,plain){
 const s=enclosing(p,x,y,w,h);
 if(!s||w<=0||h<=0)return;
 for(let i=0;i<h;i++){
  const row=p+(y+i)*W+x;
  s.surface.set(a.subarray(row,row+w),(y-s.y+i)*s.w+x-s.x)
 }
 if(plain)return;
 s.shades.set(x+'/'+y,{x,y,w,h});s.id=++stats.panels
}
function control(a,p,x,y,w,h,key,on,pressed){
 const s=inspector&&[8,9,10].includes(key)?inspector:enclosing(p,x,y,w,h);
 if(!s||w<9||h<9)return;
 const k=key>=16?key:x+'/'+y;
 const sample=s===inspector||key>=16?null:take(a,p,x,y,w,h);
 if(key>=16)s.menu=true;
 if(key>=32&&key<46&&key!==37){
  const group=key<37?0:key===38?1:key<44?2:3;
  if(s.mode!==group){
   for(const old of s.controls.keys())if(old!==37)s.controls.delete(old);
   s.mode=group
  }
 }
 s.controls.set(k,{x,y,w,h,key,on,pressed,sample});
 last=''
}
function underpaint(s){
 ctx.save();
 for(const {x,y,w,h} of s.shades.values()){
  const grad=ctx.createLinearGradient(0,y,0,y+h);
  grad.addColorStop(0,'#020912');grad.addColorStop(1,'#102436');
  ctx.fillStyle=grad;ctx.fillRect(x,y,w,h);
  ctx.strokeStyle='#c59959bb';ctx.lineWidth=.68;ctx.strokeRect(x+.48,y+.48,w-.96,h-.96)
 }
 ctx.restore()
}
const goods=HeirsMedia.picture();goods.src='world/bounty.webp';
const relics=HeirsMedia.picture(),regalia=HeirsMedia.picture();
relics.src='art/relics.webp';regalia.src='art/regalia.png';
function caption(bytes,p){
 if(!p)return '';
 let end=p;while(end<p+1024&&bytes[end])end++;
 const data=bytes.subarray(p,end),word=utf.decode(data);
 return word.includes('\ufffd')?(window.English?en:ru).decode(data):word
}
// A widget may be immediately covered by a child popup. Reuse the
// exact source sample, never a guessed position or a localized prompt.
function glyph(a,p,x,y,w,h,kind,id,title,detail){
 const s=enclosing(p,x,y,w,h);
 if(!s||w<8||h<8||id<0)return;
 const name=caption(a,kind);
 if(name==='trophy'){
  for(const [key,g] of s.glyphs)if(g.kind==='casualty')s.glyphs.delete(key);
  // The quick-battle summary has two actions before the loot page
  // replaces them with one centred confirmation button.
  for(const [key,b] of s.controls)if(b.key!==1||Math.abs(b.x+b.w/2-(s.x+s.w/2))>4)s.controls.delete(key);
 }
 if(['commander','outcome','option','scroll','trophy','campaign-choice'].includes(name))s.painted=true;
 s.glyphs.set(x+'/'+y,{x,y,w,h,kind:name,id,title:caption(a,title),detail:caption(a,detail),sample:take(a,p,x,y,w,h)});
 last=''
}
function intact(a,p,{x,y,w,h,sample},inset=0){
 if(!sample)return false;
 for(let j=inset;j<h-inset;j++){
  const row=p+(y+j)*W+x;
  for(let i=inset;i<w-inset;i++)if(a[row+i]!==sample[j*w+i])return false
 }
 return true
}
// Widgets of the information windows opened with the right mouse button.
function emblem({x,y,w,h,kind,id}){
 const map=window.HeirsMap;
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
 if(kind==='flag'){
  ctx.fillStyle='#081525';ctx.fillRect(x,y,w,h);
  if(id&1){ctx.translate(2*x+w,0);ctx.scale(-1,1)}
  map.flag(ctx,x+w*.16,y+h-1,Math.min(w/34,h/48),['#2872ef','#1fa452','#c12e31','#f6c332','#df6b26','#8d3baf'][id>>1]||'#868686',0)
 }else if(kind==='fortune'||kind==='spirit'){
  const level=id-3,im=kind==='fortune'?relics:regalia,cols=kind==='fortune'?6:4,cell=kind==='fortune'?32:5;
  ctx.fillStyle='#081525';ctx.fillRect(x,y,w,h);
  if(im.naturalWidth){
   const u=im.naturalWidth/cols,v=im.naturalHeight/cols,side=Math.min(h,w*.62);
   ctx.globalCompositeOperation='lighten';
   ctx.drawImage(im,cell%cols*u+2,Math.floor(cell/cols)*v+2,u-4,v-4,x,y+(h-side)/2,side,side);
   ctx.globalCompositeOperation='source-over'
  }
  ctx.textAlign='right';ctx.textBaseline='middle';ctx.font='bold 11px Georgia, serif';
  ctx.fillStyle=level>0?'#9ff2bd':level<0?'#ff8978':'#cbb98f';
  ctx.fillText((level>0?'+':level<0?'−':'')+Math.abs(level),x+w-1,y+h/2+1)
 }else{
  const grad=ctx.createRadialGradient(x+w/2,y+h/2,1,x+w/2,y+h/2,Math.max(w,h)*.6);
  grad.addColorStop(0,'#1f4358');grad.addColorStop(1,'#071522');ctx.fillStyle=grad;ctx.fillRect(x,y,w,h);
  if(kind==='lord')map.portrait(ctx,{id},x+1,y+1,w-2,h-2);
  else if(kind==='town')map.town(ctx,id>>1,id&1,x+w/2-h*.62,y,h*1.24,h);
  else{
   const unit=id>>1,seq=window.Sprites?.units?.[unit]?.seq;
   Actors.fit(ctx,unit,seq?.[7]?.[0]??1,x+w/2,y+h/2,w-34,h-14,!!(id&1))
  }
  ctx.lineWidth=.8;ctx.strokeStyle='#b28a55';ctx.strokeRect(x+.5,y+.5,w-1,h-1)
 }
 stats.glyphs++;ctx.restore()
}
// Keep each seal centred on the engine's hit area, including the selected
// rim. Difficulty is an ordinal within the campaign, not a scenario id.
function campaignChoice(x,y,w,h,id){
 const cx=x+w/2,cy=y+h/2,r=Math.min(w,h)/2-3,on=id>=3,size=r*1.58;
 ctx.save();
 const enamel=ctx.createRadialGradient(cx,cy-r*.32,1,cx,cy,r);
 enamel.addColorStop(0,on?'#996529':'#32516e');enamel.addColorStop(1,on?'#492513':'#08162b');
 ctx.fillStyle=enamel;ctx.strokeStyle=on?'#ffe09a':'#987248';ctx.lineWidth=on?2.5:1;
 ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();ctx.stroke();
 if(on){
  ctx.lineWidth=.8;ctx.beginPath();ctx.arc(cx,cy,r-3.5,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#fff2c6';
  for(const side of [-1,1]){
   const u=cx+side*r;
   ctx.beginPath();ctx.moveTo(u,cy-5);ctx.lineTo(u+3,cy);ctx.lineTo(u,cy+5);ctx.lineTo(u-3,cy);ctx.closePath();ctx.fill();
  }
 }
 ctx.globalCompositeOperation='lighten';
 window.HeirsMap.icon(ctx,[13,0,11][id%3],cx-size/2,cy-size/2,size);
 ctx.restore()
}
function heraldry(active){
 for(const glyph of active){
  const {x,y,w,h,kind,id,title,detail}=glyph;
  let atlas=relics,cell,cols=6;
  switch(kind){
   case 'campaign-choice':campaignChoice(x,y,w,h,id);stats.glyphs++;continue;
   case 'option':case 'scroll':case 'commander':case 'casualty':case 'outcome':case 'trophy':
    HeirsTreasury.paint(ctx,glyph);stats.glyphs++;continue;
   case 'relic':atlas=null;break;
   case 'secondary':cell=window.HeirsHero?.skillTile(id);break;
   case 'resource':atlas=goods;cols=4;cell=id;break;
   case 'market':window.HeirsCastle?.building(ctx,id,x,y,w,h);continue;
   case 'primary':atlas=regalia;cols=4;cell=[8,13,14,9][id];break;
   case 'luck':cell=32;break;
   case 'morale':atlas=regalia;cols=4;cell=5;break;
   case 'town':case 'flag':case 'fortune':case 'spirit':case 'lord':case 'creature':emblem(glyph);continue;
   case 'experience':atlas=regalia;cols=4;cell=12;break;
   case 'unit':if(!window.Actors?.available(id))continue;atlas=null;break;
   case 'spell':if(!window.Sorcery?.name(id))continue;atlas=null;break;
   default:continue
  }
  if(atlas&&(!atlas.naturalWidth||!Number.isInteger(cell)||cell<0||cell>=cols*cols))continue;
  const top=title?15:1,bottom=detail?16:1;
  const side=Math.min(w-4,h-top-bottom-2),cx=x+w/2,cy=y+top+(h-top-bottom)/2;
  if(side<6)continue;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const plate=kind==='relic'||kind==='unit'||kind==='primary'||kind==='secondary';
  const grad=ctx.createRadialGradient(cx,cy,1,cx,cy,Math.max(w,h)*.58);
  grad.addColorStop(0,kind==='relic'?'#3b2754':plate?'#193c51':'#112c42');
  grad.addColorStop(1,'#071522');ctx.fillStyle=grad;ctx.fillRect(x,y,w,h);
  if(plate){
   ctx.lineWidth=.7;ctx.strokeStyle='#a8804e';ctx.strokeRect(x+.6,y+.6,w-1.2,h-1.2);
   ctx.strokeStyle='#9d804854';ctx.strokeRect(x+2.6,y+2.6,w-5.2,h-5.2)
  }
  if(kind==='unit'){
   const pose=window.Sprites?.units?.[id]?.seq?.[7]?.[0]??1;
   Actors.fit(ctx,id,pose,cx,cy,w-7,side);
  }else if(kind==='relic')HeirsTreasury.draw(ctx,id,cx,cy,side*.92);
  else if(kind==='spell')Sorcery.icon(ctx,id,cx,cy,side/2);
  else{
   const u=atlas.naturalWidth/cols,v=atlas.naturalHeight/cols;
   const inset=atlas===goods?4:2,dim=side*(plate?.90:.98);
   ctx.save();ctx.globalCompositeOperation='lighten';
   ctx.drawImage(atlas,cell%cols*u+inset,Math.floor(cell/cols)*v+inset,u-2*inset,v-2*inset,cx-dim/2,cy-dim/2,dim,dim);
   ctx.restore()
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f9e8bf';ctx.font='10.5px Georgia, serif';
  if(title)ctx.fillText(title,cx,y+9,w-7);
  if(detail){ctx.fillStyle='#ffda89';ctx.font='bold 11px Georgia, serif';ctx.fillText(detail,cx,y+h-9,w-7)}
  if(glyph.selected){ctx.strokeStyle='#ffd785';ctx.lineWidth=1.4;ctx.strokeRect(x+.8,y+.8,w-1.6,h-1.6)}
  if(kind==='luck'||kind==='morale'){
   ctx.font='bold 18px Georgia, serif';ctx.fillStyle=id?'#9ff2bd':'#ff8978';
   ctx.fillText(id?'+':'−',x+w-9,y+h-9,15)
  }
  stats.glyphs++;ctx.restore()
 }
}
function recruits(a,p,x,y,id,count,buy,ptr,choice,minimum,info=false){
 const w=info?289:299,h=info?141:272;
 const s=enclosing(p,x,y,w,h);
 if(!s||s.w!==w+32||s.h!==h+32||id<0||id>=66)return;
 s.offer={x,y,id,count,buy,coin:Array.from(new Int32Array(a.buffer,ptr,info?7:21)),choice,minimum,info};
 last=''
}
function hirePanel(s){
 const {x,y,id,count,buy,coin,choice,minimum,info}=s.offer;
 ctx.save();ctx.translate(x,y);ctx.shadowBlur=0;
 const c=ctx,L=(a,b)=>window.English?a:b;
 const text=(str,x,y,size,w,tint='#f9ebc8')=>{
  c.font=size+'px Georgia,serif';c.fillStyle=tint;c.textAlign='center';c.textBaseline='middle';c.fillText(str,x,y,w)
 };
 const plate=(x,y,w,h,hot=false)=>{
  c.fillStyle='#05101c';c.fillRect(x,y,w,h);
  if(texture.naturalWidth)c.drawImage(texture,x,y,w,h);
  if(hot){c.fillStyle='#26605b73';c.fillRect(x+1,y+1,w-2,h-2)}
 };
 const icon=(i,x,y,r)=>{
  if(!goods.naturalWidth){
   text(L(['Wood','Mercury','Ore','Sulfur','Crystal','Gems','Gold'],['Дерево','Ртуть','Руда','Сера','Кристалл','Самоцвет','Золото'])[i],x,y,10,r*3);
   return
  }
  const a=goods.width/4,b=goods.height/4;
  c.drawImage(goods,a*(i%4)+3,b*Math.floor(i/4)+3,a-6,b-6,x-r,y-r,r*2,r*2)
 };
 HeirsMap.royal(c,-16,-16,s.w,s.h);
 text(UnitNames[id],(s.w-32)/2,10,18,259,'#ffda92');
 plate(22,25,82,88);
 const seq=window.Sprites?.units?.[id]?.seq;
 window.Actors?.fit?.(c,id,seq?.[7]?.[0]??0,63,69,76,79);
 text(L('Available','Доступно')+'   '+count,63,124,11,118);
 if(choice){text('‹',12,72,22,14);text('›',112,72,22,14)}
 text(L('Cost per creature','Цена за существо'),201,35,12,159,'#fee1ac');
 plate(131,47,144,70);
 const pay=[6,0,1,2,3,4,5].filter(i=>coin[i]);
 for(let j=0;j<pay.length;j++){
  const i=pay[j],cx=202+(j-(pay.length-1)/2)*65;
  icon(i,cx,71,19);text(coin[i],cx,99,13,61)
 }
 if(info){c.restore();return}
 text(L('Recruit','Нанять'),64,154,13,96);
 plate(116,140,67,27);
 text(buy,149,154,15,61,'#fff4cb');
 for(let i=0;i<2;i++){
  const cy=145+i*15;const u=i?1:-1;
  c.fillStyle='#e4bc79';c.beginPath();c.moveTo(190,cy-u*2);c.lineTo(198,cy+u*4);c.lineTo(206,cy-u*2);c.closePath();c.fill()
 }
 plate(227,140,52,26);text(minimum?keys[12]:keys[13],253,154,12,43);
 c.fillStyle='#c89d6566';c.fillRect(15,179,269,.65);
 text(L('Total','Стоимость'),77,191,11,112,'#e6c58b');
 text(L('Remaining','Остаток'),219,191,11,112,'#e6c58b');
 for(const j of [0,1])for(let k=0;k<pay.length;k++){
  const i=pay[k],ax=78+j*142+(k-(pay.length-1)/2)*66;
  icon(i,ax-18,211,11);text(j?coin[14+i]-coin[7+i]:coin[7+i],ax+9,211,12,45)
 }
 HeirsPanels.button(c,{x:18,y:233,w:96,h:25,key:1,on:buy>0},keys[1]);
 HeirsPanels.button(c,{x:185,y:233,w:96,h:25,key:0,on:true},keys[0]);c.restore()
}

function buttons(s){
 for(const item of s.controls.values()){
  const e=s.promotion?.extend;
  if(item.key===4&&e){
   const left=item.x<s.promotion.button.x;
   HeirsPanels.button(ctx,{...item,x:item.x-(left?e:0),w:item.w+e,h:item.h+10},keys[4])
  }else HeirsPanels.button(ctx,item,keys[item.key])
 }
}
function illustrated(s){
 const items=Array.from(s.glyphs.values());
 const commander=items.find(g=>g.kind==='commander');
 if(commander){HeirsTreasury.paint(ctx,commander);return true}
 const loot=items.find(g=>g.kind==='trophy');
 if(loot?.title){
  HeirsMap.royal(ctx,s.x,s.y,s.w,s.h);
  const heading=items.find(g=>g.kind==='outcome');
  if(heading)HeirsTreasury.paint(ctx,{...heading,id:5});
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffe7b4';
  ctx.font='bold 15px Georgia,serif';
  const rows=[];let line='';
  for(const word of loot.detail.split(/\s+/)){
   const next=line?line+' '+word:word;
   if(line&&ctx.measureText(next).width>s.w-82){rows.push(line);line=word}else line=next
  }
  if(line)rows.push(line);
  const cx=s.x+s.w/2,cy=(loot.y+(heading?heading.y+heading.h:s.y))/2;
  rows.forEach((v,i)=>ctx.fillText(v,cx,cy+19*(i-(rows.length-1)/2),s.w-52));
  HeirsTreasury.paint(ctx,loot);
  ctx.font='bold 12px Georgia,serif';ctx.fillStyle='#fff0d0';
  ctx.fillText(loot.title,cx,loot.y+loot.h+12,s.w-52);ctx.restore();
  buttons(s);return true
 }
 if(s.offer){hirePanel(s);return true}
 if(s.council){HeirsCouncil.draw(ctx,s,heraldry,dusk);return true}
 if(window.HeirsScenario?.draw(ctx,s))return true;
 if(s.menu){HeirsMap.royal(ctx,s.x,s.y,s.w,s.h);buttons(s);return true}
 const ok=[...s.controls.values()].find(v=>v.key===1);
 if(s.almanac&&ok){
  HeirsPanels.almanac(ctx,s,ok,[...s.glyphs.values()].find(v=>v.kind==='unit'));
  return true
 }
 if(s.promotion&&(s.promotion.button||ok)){
  HeirsPanels.promotion(ctx,s,relics,regalia);buttons(s);
  return true
 }
 return false
}

function verify(a,p,s){
 if(p!==s.p)return false;
 if(s.council||window.HeirsScenario?.owns(s))return true;
 if(s.surface){
  // Fade frames and child windows overwrite the underlying pixels.
  // Illustrated windows have an explicit lifetime supplied by the engine.
  if(s.owner&&(s.painted||s.menu||s.almanac||s.promotion||s.offer))return true;
  let hit=0,count=0;
  for(let i=1;i<18;i++){
   const u=Math.floor(i*s.w/19),v=Math.floor(i*s.h/19);
   if(s.bg>1){
    for(const [r,t] of [[u,Math.floor(.32*s.h)],[u,Math.floor(.62*s.h)],[45,v],[s.w-45,v]]){
     count++;if(a[p+(s.y+t)*W+s.x+r]===s.surface[t*s.w+r])hit++
    }
    continue
   }
   for(const [r,t] of [[u,5],[u,s.h-6],[5,v],[s.w-6,v]]){
    count++;if(a[p+(s.y+t)*W+s.x+r]===s.surface[t*s.w+r])hit++
   }
  }
  return hit>count*(s.bg>1?.52:.73)
 }
 let hit=0,count=0;const z=s.changes,step=3*Math.max(1,Math.floor(z.length/99));
 for(let i=0;i<z.length;i+=step){count++;if(a[p+z[i]]===z[i+1])hit++}
 return hit>=count*.95
}
// The title painting continues behind native windows such as Load and Setup.
const mat=document.createElement('canvas'),mctx=mat.getContext('2d'),dusk=HeirsMedia.picture(),cut=document.createElement('canvas'),brush=cut.getContext('2d');
dusk.src='art/dusk.webp';mat.style.cssText='position:absolute;inset:0;z-index:1;pointer-events:none';
document.getElementById('canvas').after(mat);
mat.id='underpainting';mat.hidden=true;
let anchor=0,clip=null,master=null,covered=0;
function conceal(){paper.hidden=true;HeirsMedia.rest(paper,3000)}
function lower(){if(!mat.hidden){mat.hidden=true;covered=0}HeirsMedia.rest(mat,3000)}
function backdrop(a,p,w,h){
 if(w!==W||h!==H)return;
 anchor=p;master=a.slice(p,p+w*h);stats.base=master[0];
 cut.width=W;cut.height=H;clip=brush.createImageData(W,H)
}
function floor(a,p,w,h){
 if(!anchor)return;
 // The title backdrop has nothing to show under the map, a town or a battle.
 if(w!==W||h!==H||!dusk.naturalWidth||window.HeirsMap?.active||window.HeirsBattle?.active||window.HeirsCastle?.active){lower();return}
 let matches=0;
 for(let i=11;i<master.length;i+=1731)if(a[p+i]===master[i])matches++;
 stats.matches=matches;if(matches<36){lower();return}
 const data=clip.data;
 let shape=1;
 for(let j=0;j<H;j++){
  for(let i=0,idx=W*j;i<W;i++,idx++){
   const id=master[idx];
   // Ignore isolated matching palette values within an opaque dialog.
   const open=a[p+idx]===id&&((i>0&&a[p+idx-1]===id)||(i<W-1&&a[p+idx+1]===id));
   data[4*idx+3]=open?255:0;if(open)shape=Math.imul(shape^idx,16777619)
  }
 }
 if(!mat.hidden&&shape===covered)return;
 covered=shape;mat.hidden=false;HeirsMedia.wake(mat,2*W,2*H);
 brush.putImageData(clip,0,0);
 mctx.globalCompositeOperation='source-over';mctx.drawImage(dusk,0,0,W*2,H*2);mctx.fillStyle='#0409185a';mctx.fillRect(0,0,W*2,H*2);
 mctx.globalCompositeOperation='destination-in';mctx.imageSmoothingEnabled=false;mctx.drawImage(cut,0,0,W*2,H*2)
}

// Freeze only the rendered artwork while the native unit dialog owns
// input. Never copy the indexed screen into the illustrated composition.
function unit(x,y,id,count,flip,battle,withButtons,mirror){
 if(inspector){
  inspector.backdrop.width=inspector.backdrop.height=1;
  inspector=null;paper.style.zIndex='5';last=''
 }
 if(x===undefined||window.Gold?.pref?.hd===false)return;
 const backdrop=document.createElement('canvas');backdrop.width=2*W;backdrop.height=2*H;
 const b=backdrop.getContext('2d',{alpha:false});
 b.fillStyle='#071525';b.fillRect(0,0,2*W,2*H);
 const layer=el=>{if(el?.width>1&&el.height>1)b.drawImage(el,0,0,2*W,2*H)};
 const byId=k=>document.getElementById(k);
 if(dusk.naturalWidth)layer(dusk);
 if(HeirsMap.active)layer(byId('landscape'));
 if(!battle)window.HeirsCastle?.copyTo?.(b);
 if(window.HeirsHero?.active)layer(byId('character-sheet'));
 if(battle){layer(byId('glass'));layer(byId('magic'))}
 if(!paper.hidden)layer(paper);
 inspector={x,y,id,count,flip,battle,withButtons,mirror,record:true,lines:[],effects:[],controls:new Map(),serial:stats.panels,backdrop};
 paper.style.zIndex='8';last=''
}
function unitEffect(x,y,w,h,id){
 if(inspector)inspector.effects.push({x,y,w,h,id})
}
function unitPose(n){
 if(!inspector)return;
 inspector.record=false;
 if(inspector.pose!==n){inspector.pose=n;last=''}
}
function paintUnit(){
 const s=inspector;
 ctx.drawImage(s.backdrop,0,0,W,H);
 ctx.fillStyle='#03081593';ctx.fillRect(0,0,W,H);
 HeirsPanels.army(ctx,s);buttons(s)
}
function prepare(){
 const scale=devicePixelRatio>=1.4?3:2;
 HeirsMedia.wake(paper,W*scale,H*scale);
 paper.hidden=false;ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,W,H);
 return scale
}
function outside(s,draw){
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(s.x,s.y,s.w,s.h);ctx.clip('evenodd');
 draw();ctx.restore()
}
// Screen fades. The engine keeps its own picture intact and asks to dim the area here.
const gauze=document.createElement('div');gauze.id='veil';gauze.hidden=true;
gauze.style.cssText='position:absolute;background:#02040a;pointer-events:none';
document.getElementById('canvas').after(gauze);
let lasting=null,lift=0;
function veil(x,y,w,h,light,keep){
 clearTimeout(lift);
 if(keep)lasting=[x,y,w,h,light,true];else if(!window.HeirsBattle?.active)lasting=null;
 // The layers of the next screen appear a moment later than its native picture.
 if(light>=1){if(lasting)veil(...lasting);else lift=setTimeout(()=>{gauze.hidden=true},60);return}
 Object.assign(gauze.style,{left:x/W*100+'%',top:y/H*100+'%',width:w/W*100+'%',height:h/H*100+'%',
  zIndex:keep?4:9,transition:keep?'opacity .35s':'opacity .04s linear',clipPath:''});
 if(gauze.hidden){gauze.style.opacity=keep?0:1-light;gauze.hidden=false;gauze.offsetWidth}
 gauze.style.opacity=1-light
}
function part(){
 if(!window.HeirsBattle?.active){lasting=null;gauze.hidden=true;return}
 if(gauze.style.zIndex!=='4')return;
 const s=boxes.filter(b=>!(b.w===672&&b.h===512)&&b.w>64&&b.h>55).at(-1);
 if(!s){gauze.style.clipPath='';return}
 const g=gauze.style,l=(s.x/W*100-parseFloat(g.left))/parseFloat(g.width)*100+'%',r=((s.x+s.w)/W*100-parseFloat(g.left))/parseFloat(g.width)*100+'%';
 const t=(s.y/H*100-parseFloat(g.top))/parseFloat(g.height)*100+'%',b=((s.y+s.h)/H*100-parseFloat(g.top))/parseFloat(g.height)*100+'%';
 g.clipPath=`polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${l} ${t},${r} ${t},${r} ${b},${l} ${b},${l} ${t})`
}

function display(a,p,w,h,rx,ry,rw,rh,pal){
 try{
 ticks++;if(!inspector&&!window.HeirsScout?.active)floor(a,p,w,h);
 lines=[];boxes=[];
 for(const [key,s] of strips){
  if(verify(a,p,s))lines.push(s);
  else if(!Array.from(frames.values()).some(f=>f.painted&&f.owner&&f.x<=s.x&&f.y<=s.y&&f.x+f.w>=s.x+s.w&&f.y+f.h>=s.y+s.h))strips.delete(key)
 }
 for(const [key,s] of frames){
  if(inspector&&s.id<=inspector.serial)continue;
  if(verify(a,p,s))boxes.push(s);else frames.delete(key)
 }
 const enabled=w===W&&h===H&&window.Gold?.pref?.hd!==false;
 const map=window.HeirsMap,combat=window.HeirsBattle?.active;
 const town=window.HeirsCastle;
 // The map has rendered by this point. Keep the last town until its
 // successor has a real frame, including a return to the kingdom list.
 if(map?.active||combat||boxes.some(s=>s.council))town?.handoff?.();
 if(combat)window.HeirsBattle.orders(a,p,w,h);
 if(lasting)part();
 if(enabled&&inspector){
  if(boxes.length)paint(a,p,pal,boxes);
  else if(last!=='unit'||paper.hidden){prepare();paintUnit();last='unit'}
  return
 }
 const recruiting=boxes.some(s=>s.offer);
 const show=enabled&&boxes.length&&(!town?.active||recruiting)&&!(window.HeirsHero?.active&&!window.HeirsHero.behind)&&!window.HeirsFolio?.active&&(!map?.active||!!map.dialog||recruiting||boxes.some(s=>s.menu||s.promotion||s.almanac||s.council||window.HeirsScenario?.owns(s)));
 if(!show){conceal();last='';return}
 const stack=boxes.filter(s=>!((combat||town?.covered)&&s.w===672&&s.h===512)&&s.w>64&&s.h>55&&s.w*s.h<.9*W*H);
 if(!stack.length){conceal();last='';return}
 paint(a,p,pal,stack);
 }catch(e){conceal();if(!stats.errors++)console.warn('Window lettering',e)}
}
function paint(a,p,pal,stack){
 const s=stack.at(-1),{x,y,w,h}=s;
 if(s.offer){
  // Both the actionable offer and the right-click info panel own their
  // entire rectangle. Never punch a hole for the native price or monster.
  const parent=stack.find(v=>v.council);
  const signature='hire/'+s.id+'/'+goods.naturalWidth+'/'+HeirsPanels.revision+'/'+Number(!!window.HeirsCastle?.covered)+'/'+parent?.council.revision;
  if(last===signature&&!paper.hidden)return;
  prepare();
  if(parent&&!window.HeirsCastle?.covered)illustrated(parent);
  if(parent||window.HeirsCastle?.covered){ctx.fillStyle='#020b1c80';ctx.fillRect(0,0,W,H)}
  hirePanel(s);last=signature;stats.repairs++;return
 }
 const words=lines.filter(v=>v.x>=x+7&&v.x+v.w<=x+w-5&&v.y>=y+6&&v.y+v.h<=y+h-4);
 let signature=s.id+'|'+HeirsPanels.revision+'|'+words.map(v=>[v.text,v.x,v.y].join('/')).join('|');
 if(s.council)signature+='|'+s.council.revision;
 const active=[];
 for(const glyph of s.glyphs.values()){
  const visible=(s.painted&&['option','commander','scroll','casualty','outcome','trophy','campaign-choice'].includes(glyph.kind))||intact(a,p,glyph);
  // The marketplace cursor replaces the rim of a resource slot.
  const selected=!visible&&glyph.kind==='resource'&&glyph.w===34&&glyph.h===34&&intact(a,p,glyph,4);
  // The sparse window sample below can miss a small occlusion of an icon.
  signature+=visible?'1':selected?'2':'0';
  if(visible)active.push(glyph);
  else if(selected)active.push({...glyph,selected:true})
 }
 const covers=active.filter(g=>g.kind==='creature');
 for(let r=0;r<h;r+=5)for(let j=0;j<w;j+=5){
  if(covers.some(g=>x+j>=g.x&&x+j<g.x+g.w&&y+r>=g.y&&y+r<g.y+g.h))continue;
  signature+=String.fromCharCode(a[p+(y+r)*W+x+j])
 }
 if(signature===last&&!paper.hidden)return;
 last=signature;
 const scale=prepare();
 if(illustrated(s)){
  if(!s.council&&stack.some(v=>v.council))outside(s,()=>illustrated(stack.find(v=>v.council)));
  stats.repairs++;return
 }
 mask.width=w;mask.height=h;
 const data=mc.createImageData(w,h),pixels=data.data;
 const curr=take(a,p,x,y,w,h);
 const rows=[];
 for(const v of words){
  const z=v.changes;
  let same=0,all=0;
  for(let k=0;k<z.length;k+=3){
   const pos=z[k],at=(Math.floor(pos/W)-y)*w+(pos%W-x);
   if(s.surface[at]===z[k+2])same++;all++
  }
  if((!s.painted&&same<all*.68)||v.text.length===1&&v.w<=3)continue;
  rows.push(v);
  for(let k=0;k<z.length;k+=3){
   const pos=z[k],at=(Math.floor(pos/W)-y)*w+(pos%W-x);
   curr[at]=z[k+2]
  }
 }
 const visible=[];
 for(const item of s.controls.values()){
  if(!intact(a,p,item))continue;
  visible.push(item);
  const l=Math.max(0,item.x-x-6),r=Math.min(w,item.x-x+item.w+2);
  for(let row=Math.max(0,item.y-y-1);row<Math.min(h,item.y-y+item.h+7);row++){
   curr.set(s.surface.subarray(row*w+l,row*w+r),row*w+l)
  }
 }
 window.HeirsMap.royal(ctx,x,y,w,h);
 underpaint(s);
 if(s.painted){
  // The engine owns the hit areas. The full panel is opaque even when
  // native sprites or text are being restored beneath a child dialog.
 }else if(window.HeirsCastle?.covered){
  // Child dialogs such as trade have sliders, borders and prices of their own.
  // Draw only those widget pixels over the panel. The town stays opaque.
  for(let i=0;i<curr.length;i++)if(curr[i]!==s.surface[i]){
   const color=pal+curr[i]*3,j=i*4;
   pixels[j]=a[color];pixels[j+1]=a[color+1];pixels[j+2]=a[color+2];pixels[j+3]=255
  }
  mc.putImageData(data,0,0);ctx.drawImage(mask,x,y,w,h)
 }else{
  for(let i=0;i<curr.length;i++)pixels[i*4+3]=curr[i]===s.surface[i]?255:0;
  mc.putImageData(data,0,0);
  ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,x,y,w,h);ctx.globalCompositeOperation='source-over'
 }
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#010207';ctx.shadowBlur=1.6*scale;
 for(const v of rows){
  const size=Math.min(22,Math.max(9,v.height*1.13));
  ctx.font=size+'px Georgia, serif';
  ctx.fillStyle=v.y<y+42?'#ffe099':'#fff0cd';
  ctx.fillText(v.text,v.x+v.w/2,v.top+v.height*.55,v.w+.8)
 }
 ctx.shadowBlur=0;heraldry(active);
 for(const item of visible)HeirsPanels.button(ctx,item,keys[item.key]);
 if(inspector)outside(s,paintUnit);
 else if(stack.length>1)outside(s,()=>{for(const parent of stack.slice(0,-1))illustrated(parent)});
 stats.repairs++
}
return{council(owner,state){const s=frames.get(owner);if(s)s.council=state},caption,almanac,promotion,heroButton,unit,unitPose,unitEffect,get inspecting(){return !!inspector},start,finish,veil,panel,release,control,shade,backdrop,glyph,recruits,display,stats,get lines(){return lines},get boxes(){return boxes}};
})();
