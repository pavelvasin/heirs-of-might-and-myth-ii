// The native town and construction loops send their actual controls, stock,
// selection, building conditions and available recruits. This is a presenter:
// selections and purchases always go through SDL and the original handlers.
window.HeirsCastle=(()=>{
'use strict';
const src=new URL('.',document.currentScript?.src||document.baseURI);
const images={},skins=['knight','barbarian','sorceress','warlock','wizard','necro'];
const L=(en,ru)=>window.English===false?ru:en;
const races=()=>L(['Knight','Barbarian','Sorceress','Warlock','Wizard','Necromancer'],
 ['Рыцарь','Варвар','Колдунья','Чернокнижник','Волшебник','Некромант']);
const white='#fff2cf',gold='#e6bd74',muted='#b7c3cd',edge='#a5824c',ink='#071524';
const utf=new TextDecoder(),rus=new TextDecoder('windows-1251'),latin=new TextDecoder('windows-1252');
const {min,max,sin,cos,floor}=Math,turn=Math.PI*2;
const index=n=>31-Math.clz32(n);
for(const name of [...skins,...skins.map(key=>'houses-'+key),'lords0','lords1','lords2','bounty','keeps']){
 const img=images[name]=new Image();
 img.src=new URL((name==='bounty'||name==='keeps'?'world/':'art/')+name+'.webp',src)
}
let draft,view,stage,base,c,raf=0,live=false,enabled=true,painted=false,broken=false;
let inTownPoll=false,nativeHook=false,lastPoll=0;
let W=1280,H=800,mouse=[-1,-1],targets=[],hint='',lastFrame=-90,prev='';
function packet(bytes,loc,len){
 if(!enabled||broken||window.Gold?.pref?.hd===false)return;
 const raw=new Int32Array(bytes.buffer,loc,len);
 const [op,a,b,d,e,f,g,h,i,j]=raw;
 function read(p){
  if(!p)return '';
  let end=p;while(end<p+512&&bytes[end])end++;
  const slice=bytes.subarray(p,end),v=utf.decode(slice);
  return v.includes('\ufffd')?(window.English===false?rus:latin).decode(slice):v
 }
 switch(op){
  case 0:draft={mode:a,build:a===1,stock:[],books:[[],[],[],[],[]],w:b,h:d,race:index(e),name:read(f),castle:!!g,date:read(h),funds:Array.from(raw.subarray(8)),
   controls:[],heroes:[],rows:[[],[]],spots:[],cards:[]};break;
  case 1:draft.controls[a]={pos:[b,d],active:!!e};break;
  case 2:draft.heroes[a]={name:read(b),pic:d,race:index(e),allowed:!!f};break;
  case 3:draft.rows[a][b]={id:d,count:e,selected:!!f,pos:[g,h],name:read(i)};break;
  case 4:draft.spots.push({id:index(a),actual:index(b),name:read(d),count:e,areas:[]});break;
  case 5:if(d>0&&e>0)draft.spots.at(-1).areas.push([a,b,d,e]);break;
  case 6:draft.cards[a]={id:index(b),name:read(d),status:e};break;
  case 7:draft.guard={spread:!!a,stats:[b,d,e,f]};break;
  case 8:draft.alpha=a;draft.raising=index(b);draft.fade=d;draft.level=e;break;
  case 9:draft.books[a][b]={id:d,name:read(e),cost:f,pos:[g,h]};draft.level=i;break;
  case 10:draft.stock[a]={id:b,name:read(d),house:read(e),built:!!f,count:g,growth:h,attack:i,defense:j,
   low:raw[10],high:raw[11],hp:raw[12],speed:read(raw[13])};break;
  case 11:draft.offer={tile:tileFor[index(a)],name:read(b),requirement:read(d)};break
 }
}
// Correspondence between the faction sheets and bit positions of the engine.
// Several ranks of one dwelling share a footprint. Search painted buildings
// in the engine's front-to-back order to avoid activating an adjacent roof.
const tileFor=[8,7,9,12,10,15,16,11,13,17,14,19,18,7,6,6,6,6,6,19,0,1,2,3,4,5,1,2,3,4,5,5];
const position=[18,13,16,12,22,5,2,19,21,23,4,6,9,8,1,0,10,20,14,3];
function spotsFor(d){
 const used=new Set(),seen=new Set(),out=[];
 const areas=[];
 for(const b of d.spots){
  const tile=tileFor[b.actual];
  if(tile==null||seen.has(tile)||!b.areas.length)continue;
  const canUse=(u,v,pad)=>!areas.some(([x,y,w,h])=>u>=x-pad&&u<x+w+pad&&v>=y-pad&&v<y+h+pad);
  let pos;
  search:for(const n of [1,5,17,49]){
   for(const [x,y,w,h] of b.areas)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const u=floor(x+(i+.5)*w/n),v=floor(y+(j+.5)*h/n);
    if(canUse(u,v,n>5?0:3)){pos=[u,v];break search}
   }
  }
  areas.push(...b.areas);
  if(!pos)continue;
  seen.add(tile);
  let place=position[tile];
  while(used.has(place))place=(place+1)%24;
  used.add(place);
  out.push({...b,tile,place,pos})
 }
 return out
}
function panel(x,y,w,h,fill,border,r=6){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(fill){c.fillStyle=fill;c.fill()}
 if(border){c.strokeStyle=border;c.lineWidth=1.2;c.stroke()}
}
function text(value,x,y,size,color=white,align='center',width=1200,bold=false){
 if(value===undefined||value===null||width<=0)return;
 c.fillStyle=color;c.font=(bold?'bold ':'')+size+'px Georgia, "Times New Roman", serif';
 c.textAlign=align;c.textBaseline='middle';c.fillText(String(value),x,y,width)
}
function gradient(x,y,w,h,top,bot){
 const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,top);g.addColorStop(1,bot);c.fillStyle=g;c.fillRect(x,y,w,h)
}
function photo(name,x,y,w,h,fy=.46){
 const im=images[name];if(!im?.naturalWidth)return;
 const ratio=max(w/im.width,h/im.height),sw=w/ratio,sh=h/ratio;
 c.drawImage(im,(im.width-sw)*.5,(im.height-sh)*fy,sw,sh,x,y,w,h)
}
function tile(name,id,x,y,w,h,cols=6,rows=3){
 const im=images[name];if(!im?.naturalWidth)return;
 const i=id%cols,j=floor(id/cols),sw=im.width/cols,sh=im.height/rows;
 c.drawImage(im,i*sw+2,j*sh+2,sw-4,sh-4,x,y,w,h)
}
function seal(k,id,x,y,r){
 tile(k,id,x-r,y-r,r*2,r*2,4,4)
}
function portrait(pic,x,y,r){
 if(pic<0||pic>=54){seal('keeps',view.race,x,y,r);return}
 if(pic>=36)pic=[37,38,39,36,41,42,43,44,45,46,47,40,48,50,49,52,53,51][pic-36];
 c.save();c.beginPath();c.arc(x,y,r,0,turn);c.clip();
 tile('lords'+floor(pic/18),pic%18,x-r,y-r,r*2,r*2);
 c.restore();c.strokeStyle=gold;c.lineWidth=2;c.stroke()
}
function region(x,y,w,h,to,label,notice){
 const pos=typeof to==='number'?view.controls[to]?.pos:to;
 if(!pos)return false;
 targets.push({x,y,w,h,pos,label});
 const selected=mouse[0]>=x&&mouse[0]<x+w&&mouse[1]>=y&&mouse[1]<y+h;
 if(selected&&notice)hint=notice;
 return selected
}
function button(label,x,y,w,h,control,primary=false,notice=''){
 const over=region(x,y,w,h,control,label,notice),active=view.controls[control]?.active;
 const fill=c.createLinearGradient(0,y,0,y+h);
 fill.addColorStop(0,!active?'#1a2a36':primary?(over?'#d56e42':'#a54a2e'):(over?'#416786':'#263e55'));
 fill.addColorStop(1,primary?'#581411':'#071522');
 panel(x,y,w,h,fill,over&&active?'#fff2af':active?gold:'#58616a',5);
 panel(x+3,y+3,w-6,h-6,null,'#ffe5ac3b',3);
 text(label,x+w/2,y+h*.5+1,min(21,h*.42),active?white:'#859199','center',w-12)
}
function header(){
 panel(-3,-6,W+6,74,'#071523f2',edge,0);
 seal('keeps',view.race+(view.castle?0:8),45,34,32);
 text(view.name,86,24,25,white,'left',203,true);
 text(races()[view.race],87,49,17,gold,'left',200);
 const size=(W-368)/7;
 for(const [i,num] of [6,0,1,2,3,4,5].entries()){
  const x=285+size*i;
  c.fillStyle='#efd29d3e';c.fillRect(x,20,1,28);
  seal('bounty',num,x+25,34,20);
  text(view.funds[num],x+49,35,19,white,'left',size-51,true)
 }
 region(285,0,W-368,68,3,'income',L('Daily income','Ежедневный доход'))
}
function homes(t,skin){
 const bottom=H-234;
 photo(skin,0,0,W,bottom+49,.43);
 gradient(0,bottom-106,W,110,'#06152400','#041425a6');
 c.save();c.globalCompositeOperation='screen';
 for(let i=0;i<75;i++){
  const x=((i*.819+sin(i)*t*.000006)%1+1)%1*W,y=bottom*(1-(i*.357+t*.000024)%1);
  c.fillStyle=view.race===5?'#a0e6ff':'#ffdc75';c.globalAlpha=.42+.32*sin(i*11+t*.004);
  c.beginPath();c.arc(x,y,.6+(i%3)*.65,0,turn);c.fill()
 }
 c.restore();header();
 for(const b of spotsFor(view)){
  const keep=b.tile===19,ww=min(216,W/6-11);
  const cx=(b.place%6+.5)*W/6,cy=140+floor(b.place/6)*(bottom-213)/3;
  const x=cx-ww/2,y=cy-25;
  const current=b.name+(b.tile<6?'  ·  '+b.count:'');
  const over=region(x,y,ww,69,b.pos,'house'+b.id,b.name);
  const tone=over?'#fff1a7':gold;
  c.save();
  if(view.raising===b.id)c.globalAlpha=.36+.64*view.fade/255;
  c.fillStyle=tone;c.fillRect(cx,cy+16,1,24);panel(cx-3,cy+37,6,6,tone,null,3);
  c.shadowColor='#000712b3';c.shadowBlur=8;
  panel(x,y,ww,49,over?'#20455bf9':keep?'#7c2d1afa':'#071421e8',tone,24);
  c.shadowBlur=0;c.save();c.beginPath();c.arc(x+25,y+24,20,0,turn);c.clip();
  if(keep)seal('keeps',view.race+(view.castle?0:8),x+25,y+24,23);
  else tile('houses-'+skin,b.tile===18?14:b.tile,x+4,y+3,42,42);
  c.restore();
  text(current,x+ww/2+19,y+25,18,white,'center',ww-56,true);
  c.restore()
 }
 panel(-2,bottom,W+4,H-bottom+3,ink,edge,0);
 const hero=view.heroes[0],width=(W-409)/5;
 for(let j=0;j<2;j++){
  const y=bottom+14+j*88;
  c.save();if(j&&hero)c.globalAlpha=max(.15,view.alpha/255);
  const label=j?(hero?.name||L('Visiting','В гостях')):L('Garrison','Гарнизон');
  if(!j)seal('keeps',view.race+(view.castle?0:8),53,y+39,38);
  else if(hero)portrait(hero.pic,53,y+39,35);
  else{panel(24,y+10,58,58,null,'#d7c87845',29);text('♞',53,y+40,32,'#9d9581')}
  text(label,101,y+39,19,j&&!hero?'#8b9aa6':gold,'left',108,true);
  region(14,y,196,78,j?10:4,j?'visitor':'garrison',label);
  for(let i=0;i<5;i++){
   const unit=view.rows[j][i],x=217+i*width;
   const over=region(x,y,width-8,78,unit?.pos,'army'+j+i,unit?.name);
   panel(x,y,width-8,78,unit?.selected?'#544020':over?'#1a3851':'#040c18',unit?.selected?'#ffdf82':over?edge:'#253748');
   if(unit?.count){
    if(window.Actors?.fit)Actors.fit(c,unit.id,idle(unit.id,t),x+(width-17)/2,y+39,width-25,74);
    else text(unit.name,x+width/2-4,y+24,16,white,'center',width-14);
    panel(x+width-65,y+50,51,23,'#061624ed','#b5a37477',5);
    text(unit.count,x+width-39,y+62,17,white,'center',46,true)
   }else text('✧',x+(width-8)/2,y+39,20,'#635e52')
  }
  c.restore()
 }
 button('‹',W-176,bottom+21,73,54,1,false,L('Previous town','Предыдущий город'));
 button('›',W-91,bottom+21,73,54,2,false,L('Next town','Следующий город'));
 button(L('Leave','Выйти'),W-176,bottom+112,158,57,0,true);
 text(hint||view.date,W/2,H-24,18,gold,'center',W*.90)
}
function construction(t,skin){
 photo(skin,0,0,W,H);
 gradient(0,0,W,H,'#02152bb0','#040d19fc');header();
 const gap=10,w=(W-102)/6,h=(H-303)/3;
 const conditions=L(['','Available','A building was already constructed today','Built','Castle required','Unavailable','Requires access to water','Unavailable','Missing prerequisites','Insufficient resources'],
  ['','Доступно','Сегодня здание уже построено','Построено','Требуется замок','Недоступно','Нужен выход к воде','Недоступно','Нужны другие постройки','Недостаточно ресурсов']);
 for(let i=0;i<18;i++){
  const x=26+i%6*(w+gap),y=85+floor(i/6)*(h+gap),card=view.cards[i];
  if(!card){panel(x,y,w,h,'#06101dad','#8b744b53');continue}
  const built=card.status===3,allow=card.status===1;
  const over=region(x,y,w,h,20+i,'build'+i,card.name+'  ·  '+conditions[card.status]);
  c.save();c.beginPath();c.roundRect(x,y,w,h,8);c.clip();
  tile('houses-'+skin,i,x,y,w,h);
  gradient(x,y+h*.46,w,h*.54,'#08132100','#030b16fa');
  if(!allow&&!built&&!over)panel(x,y,w,h,'#0811246f',null,0);
  c.restore();
  const tint=allow?'#b7ecaa':built?gold:'#eca18b';
  panel(x,y,w,h,null,over?'#fff2a0':built?gold:allow?'#9fbc8f':'#7d6746',8);
  panel(x+w-39,y+8,31,31,'#071320ea',tint,15.5);
  text(built?'✓':allow?'+':'×',x+w-23.5,y+24,23,tint);
  text(card.name,x+w*.5,y+h-23,19,white,'center',w-15,true)
 }
 const y=H-181,pw=(W-302)/3;
 for(let i=1;i<=2;i++){
  const hero=view.heroes[i],x=26+(i-1)*pw;
  if(!hero){panel(x,y,pw-11,108,'#051120ba',edge);continue}
  const over=region(x,y,pw-11,108,10+i,'recruit'+i,hero.name);
  panel(x,y,pw-11,108,over?'#203f57':ink,over?gold:edge,9);
  portrait(hero.pic,x+54,y+54,41);
  text(hero.name,x+110,y+37,21,white,'left',pw-137,true);
  text(races()[hero.race],x+110,y+70,17,gold,'left',pw-137);
  if(!hero.allowed)text('×',x+pw-31,y+18,23,'#eca18b')
 }
 const x=26+2*pw,card=view.cards[18],guard=view.guard;
 const over=region(x,y,pw-11,108,38,'captain',card?.name);
 panel(x,y,pw-11,108,over?'#203f57':ink,over?gold:edge,8);
 if(guard){
  text(card?.name,x+13,y+23,19,gold,'left',pw*.46,true);
  text(guard.stats.join(' · '),x+pw-25,y+23,17,white,'right',pw*.43);
  const half=(pw-44)/2;
  button(L('Spread','Широко'),x+11,y+49,half,46,5,guard.spread);
  button(L('Group','Плотно'),x+21+half,y+49,half,46,6,!guard.spread)
 }else{
  seal('keeps',view.race,x+55,y+54,45);
  text(card?.name||L('Captain','Капитан'),x+108,y+54,20,white,'left',pw-136,true)
 }
 button('‹',W-274,y,115,44,1,false,L('Previous town','Предыдущий город'));
 button('›',W-143,y,117,44,2,false,L('Next town','Следующий город'));
 button(L('Return to town','Вернуться в город'),W-274,y+57,248,52,0,true);
 text(hint||view.date,W*.5,H-34,18,gold,'center',W-60)
}
function idle(id,t){
 const seq=window.Sprites?.units?.[id]?.seq,phase=t*.007+id*7.644;
 return seq?.[8+floor(phase/26)%5]?.[floor(phase%26)]??seq?.[7]?.[0]??0
}
function serviceBackground(skin,title,subtitle){
 photo(skin,0,0,W,H);gradient(0,0,W,H,'#07111d95','#040e1af7');
 header();
 text(title,W/2,106,32,white,'center',W-144,true);
 text(subtitle,W/2,139,17,'#ffe7ac','center',W-80)
}
function well(t,skin){
 serviceBackground(skin,L('Recruit creatures','Наём существ'),L('Population and weekly growth','Численность и недельный прирост'));
 const step=(W-40)/3,w=step-14,h=(H-272)/2;
 const labels=L(['Attack','Defense','Damage','HP','Speed'],['Атака','Защита','Урон','Здоровье','Скорость']);
 for(const [slot,a] of view.stock.entries()){
  const x=27+(slot%3)*step,y=165+floor(slot/3)*(h+14);
  const over=a.built&&region(x,y,w,h,20+slot,'unit'+slot,a.name);
  c.save();c.beginPath();c.roundRect(x,y,w,h,9);c.clip();
  tile('houses-'+skin,slot,x,y,w,h);gradient(x,y,w,h,'#07172c84','#03101dfe');
  if(!a.built)panel(x,y,w,h,'#050f1c7f');
  panel(x+w*.49,y+55,w*.48,h-110,'#071524be',null,7);
  const values=[a.attack,a.defense,a.low===a.high?a.low:a.low+'–'+a.high,a.hp,a.speed];
  for(let i=0;i<5;i++){
   const cy=y+53+(h-110)*(i+.5)/5;
   text(labels[i],x+w*.52,cy,16,muted,'left',w*.183);
   text(values[i],x+w*.944,cy,16,white,'right',w*.228,true)
  }
  c.save();if(!a.built)c.globalAlpha=.60;
  window.Actors?.fit(c,a.id,idle(a.id,t),x+w*.247,y+h/2,w*.446,h-99);
  c.restore();
  text(a.name,x+19,y+30,22,white,'left',w-40,true);
  text(a.house,x+w*.247,y+h-35,16,muted,'center',w*.45);
  if(a.built){
   text(L('Available','Доступно')+'  '+a.count,x+w*.73,y+h-37,18,gold,'center',w*.47,true);
   text('+'+a.growth+L(' / week',' в неделю'),x+w*.73,y+h-16,15,muted,'center',w*.44)
  }else text(L('Not built','Не построено'),x+w*.73,y+h-30,17,'#d79a81','center',w*.46);
  c.restore();panel(x,y,w,h,null,over?'#fff2ae':a.built?gold:'#806b53',9)
 }
 button(L('Hire all','Нанять всех'),27,H-74,240,52,7,true);
 button(L('Return to town','Вернуться в город'),W-273,H-74,246,52,0);
 text(hint||view.name,W/2,H-48,18,gold,'center',W-580)
}
function guild(t,skin){
 serviceBackground(skin,L('Mage Guild','Гильдия магов')+'  ·  '+['','I','II','III','IV','V'][view.level],view.date);
 const step=(H-250)/5,left=min(310,W*.238),height=step*5-9;
 const latin=['I','II','III','IV','V'],px=26,py=162;
 // The illuminated arch belongs to this faction's actual academy.
 c.save();c.beginPath();c.roundRect(px,py,left,height,[left/2,left/2,8,8]);c.clip();
 const im=images['houses-'+skin];
 if(im?.naturalWidth){
  const sw=im.width/6,sh=im.height/3,crop=min(sw-4,(sh-5)*left/height);
  c.drawImage(im,(sw-crop)/2,sh+2,crop,sh-5,px,py,left,height)
 }
 gradient(px,py+height*.48,left,height*.52,'#040a1700','#071524fc');
 c.globalCompositeOperation='screen';
 for(let k=0;k<53;k++){
  const dx=px+left*(.5+.43*cos(k*1.86+t*.00016)),dy=py+height*(1-(k*.479+t*.000071)%1);
  c.fillStyle=k%2?'#ffd876':'#b8f1ff';c.globalAlpha=.45+.35*sin(t*.005+8*k);
  c.beginPath();c.arc(dx,dy,.8+.54*(k%4),0,turn);c.fill()
 }
 c.restore();
 for(const gap of [0,5]){
  c.beginPath();c.roundRect(px+gap,py+gap,left-2*gap,height-2*gap,[left/2-gap,left/2-gap,6,6]);
  c.lineWidth=gap?1:2;c.strokeStyle=gap?'#fff3b066':gold;c.stroke()
 }
 text(view.name,px+left/2,py+height-45,26,white,'center',left-28,true);
 for(const [row,spells] of view.books.entries()){
  const top=162+(4-row)*step,cy=top+(step-9)*.5;
  const x0=46+left,span=W-x0-27,ww=(span-63)/spells.length,glyph=min(40,(step-19)/2,ww*.19);
  const open=row<view.level;
  panel(x0,top,span,step-9,open?'#0e263ddd':'#091829ac',open?edge:'#87704b77',7);
  text(latin[row],x0+33,cy,24,open?gold:'#c1b39e','center',54,true);
  for(const [i,s] of spells.entries()){
   const x=x0+63+i*ww,known=s.id>=0;
   const over=known&&region(x,top,ww-8,step-9,s.pos,'spell'+row+i,s.name);
   if(!known){
    c.fillStyle='#dcba7544';c.fillRect(x+8,cy,ww-16,1);
    panel(x+ww/2-18,cy-18,36,36,'#0a1b2b','#a18a615e',18);
    text('✧',x+ww/2,cy,24,'#b5ad99');continue
   }
   panel(x,top+6,ww-7,step-21,over?'#304761':'#081529',over?'#ffe4a0':'#b196667a',6);
   window.Sorcery?.icon(c,s.id,x+glyph+8,cy,glyph);
   const start=x+glyph*2+16,width=ww-glyph*2-32;
   text(s.name,start,cy-12,18,white,'left',width,true);
   text(s.cost+L(' mana',' маны'),start,cy+14,16,'#8ed6f6','left',width)
  }
 }
 button('‹',26,H-76,84,52,1,false,L('Previous town','Предыдущий город'));
 button('›',124,H-76,84,52,2,false,L('Next town','Следующий город'));
 button(L('Return to town','Вернуться в город'),W-273,H-76,246,52,0,true);
 text(hint||'',W/2,H-50,18,gold,'center',W-560)
}
function paragraph(source,width,maxHeight){
 const lines=[];
 let size=23;
 for(;size>=12;size--){
  c.font=size+'px Georgia, "Times New Roman", serif';lines.length=0;
  for(const part of source.trim().split(/\n+/)){
   let line='';
   for(const word of part.trim().split(/\s+/)){
    if(line&&c.measureText(line+' '+word).width>width){lines.push(line);line=''}
    line+=(line?' ':'')+word
   }
   if(line)lines.push(line)
  }
  if(lines.length*size*1.32<=maxHeight)break
 }
 return {lines,size,h:lines.length*size*1.32}
}
function offer(t,skin){
 photo(skin,0,0,W,H);gradient(0,0,W,H,'#061125b3','#020d1ce3');
 const hero=view.heroes[0],slot=view.offer,req=slot?.requirement?.trim();
 const textBlock=paragraph(view.date+(req?'\n'+L('Requires','Требуется')+'   '+req.replace(/\n+/g,' · '):''),606,302);
 const buttons=!!view.controls[8],height=337+textBlock.h+(buttons?80:0),m=W/2,y=(H-height)/2;
 c.save();c.shadowColor='#041021';c.shadowBlur=33;
 panel(m-358,y,716,height,ink,gold,9);c.restore();
 panel(m-353,y+5,706,height-10,null,'#ebcf874d',5);
 c.save();c.beginPath();c.roundRect(m-353,y+5,706,238,6);c.clip();
 if(hero||slot?.tile>=18)photo(skin,m-353,y+5,706,238);
 else tile('houses-'+skin,slot.tile,m-353,y-142,706,557);
 gradient(m-353,y+5,706,238,'#08172814',ink);gradient(m-353,y+119,706,124,'#07152400',ink);
 c.restore();
 if(hero){portrait(hero.pic,m,y+100,76);region(m-80,y+23,160,149,10,'portrait')}
 else if(slot.tile>=18)seal('keeps',view.race,m,y+105,85);
 text(hero?.name||slot?.name,m,y+198,32,white,'center',623,true);
 c.fillStyle=edge;c.fillRect(m-145,y+227,290,1);
 textBlock.lines.forEach((line,i)=>text(line,m,y+247+(i+.5)*textBlock.size*1.32,textBlock.size,white,'center',606));
 const paid=[6,0,1,2,3,4,5].filter(i=>view.funds[i]>0);
 const step=min(128,624/max(1,paid.length));
 for(const [i,key] of paid.entries()){
  const x=m+(i-(paid.length-1)/2)*step,cy=y+284+textBlock.h;
  seal('bounty',key,x-22,cy,23);text(view.funds[key],x+4,cy+1,21,gold,'left',step*.5,true)
 }
 if(buttons){
  button(L('Cancel','Отмена'),m-239,y+height-84,223,55,0);
  button(hero?L('Recruit','Нанять'):L('Build','Построить'),m+16,y+height-84,223,55,8,true)
 }
}
function clear(){
 if(painted&&c){
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,stage.width,stage.height)
 }
 painted=false;targets=[];view=null;prev='';mouse=[-1,-1]
}
function paint(t){
 raf=0;
 if(!nativeHook&&!inTownPoll&&t-lastPoll>155)live=false;
 if(!live||!draft||!enabled||broken||window.Gold?.pref?.hd===false){clear();return}
 try{
  const key=draft.name+':'+draft.mode;
  if(key!==prev)mouse=[-1,-1];
  if(t-lastFrame>=23||prev!==key){
   view=draft;prev=key;lastFrame=t;
   W=max(1120,800*view.w/view.h);H=W*view.h/view.w;
   targets=[];hint='';
   c.setTransform(stage.width/W,0,0,stage.height/H,0,0);
   c.fillStyle=ink;c.fillRect(0,0,W,H);
   painted=true;
   const skin=skins[view.race]||skins[0];
   [homes,construction,guild,well,offer,offer][view.mode](t,skin)
  }
  raf=requestAnimationFrame(paint)
 }catch(e){broken=true;clear();console.error('City layer',e)}
}
function present(){
 if(!enabled||broken||!draft||window.Gold?.pref?.hd===false)return;
 if(!stage){
  base=document.getElementById('canvas');stage=document.getElementById('cities');
  if(!stage||!base)return;
  c=stage.getContext('2d')
 }
 live=true;inTownPoll=true;
 if(!raf)raf=requestAnimationFrame(paint)
}
function pause(){
 inTownPoll=false;lastPoll=performance.now()
}
// SDL can yield while submitting a frame, between consecutive polls of
// the same dialog. Only a new, unmarked native event loop owns a child UI.
function eventLoop(){
 nativeHook=true;
 if(!inTownPoll&&live){live=false;clear()}
}
function aim(u,v){
 for(let i=targets.length-1;i>=0;i--){
  const a=targets[i];
  if(u>=a.x&&v>=a.y&&u<a.x+a.w&&v<a.y+a.h)return a.pos
 }
 // Inert point in the native status bar. Never discard a mouse-up during a drag.
 return [view.w/2,view.h/2+231]
}
function input(e){
 if(!painted||!live||!view||!base||e.target!==base)return;
 const r=base.getBoundingClientRect();
 if(!r.width||!r.height)return;
 function redirect(p){
  mouse=[(p.clientX-r.left)*W/r.width,(p.clientY-r.top)*H/r.height];
  const [u,v]=aim(...mouse);
  const ratio=min(base.width/view.w,base.height/view.h);
  const clientX=r.left+(.5+(u+.5-view.w*.5)*ratio/base.width)*r.width;
  const clientY=r.top+(.5+(v+.5-view.h*.5)*ratio/base.height)*r.height;
  for(const [key,value] of Object.entries({clientX,clientY,pageX:clientX+scrollX,pageY:clientY+scrollY,offsetX:clientX-r.left,offsetY:clientY-r.top})){
   try{Object.defineProperty(p,key,{value,configurable:true})}catch{}
  }
 }
 if(e.changedTouches){
  const seen=new Set();
  for(const list of [e.changedTouches,e.touches,e.targetTouches])for(const p of list){
   if(!seen.has(p)){seen.add(p);redirect(p)}
  }
 }else redirect(e)
}
for(const type of ['mousemove','mousedown','mouseup','click','dblclick','contextmenu','wheel','touchstart','touchend','touchmove'])
 addEventListener(type,input,{capture:true,passive:true});
return Object.freeze({packet,present,pause,eventLoop,display(){},get active(){return live&&painted},get view(){return view},get targets(){return targets},
 setEnabled(value){enabled=!!value;if(!enabled){live=false;clear()}}})
})();
