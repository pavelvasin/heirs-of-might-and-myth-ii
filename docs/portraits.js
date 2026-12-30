// SPDX-License-Identifier: GPL-2.0-or-later
// A presentation layer over the native hero dialog. All geometry, permissions,
// selection state and text are captured at a single SDL polling boundary.
// The canvas never consumes, translates or synthesizes input.
window.HeirsHero=(()=>{
'use strict';
const {max,min,sin,cos,floor,PI}=Math,TAU=2*PI;
const L=(en,ru)=>window.English===false?ru:en;
const src=new URL('.',document.currentScript?.src||document.baseURI);
const art={},skins=['knight','barbarian','sorceress','warlock','wizard','necro'];
const factions=L(['Knight','Barbarian','Sorceress','Warlock','Wizard','Necromancer'],
 ['Рыцарь','Варвар','Колдунья','Чернокнижник','Волшебник','Некромант']);
const primary=L(['Attack','Defense','Spell Power','Knowledge'],['Атака','Защита','Сила магии','Знания']);
const secondary=L(['','Pathfinding','Archery','Logistics','Scouting','Diplomacy','Navigation','Leadership','Wisdom','Mysticism','Luck','Ballistics','Eagle Eye','Necromancy','Estates'],
 ['','Поиск пути','Стрельба','Логистика','Разведка','Дипломатия','Навигация','Лидерство','Мудрость','Мистицизм','Удача','Баллистика','Орлиный глаз','Некромантия','Поместья']);
const degrees=L(['','Basic','Advanced','Expert'],['','Базовый','Продвинутый','Экспертный']);
const emblem=[0,22,9,3,19,21,23,31,0,25,32,10,18,35,34];
const colors=['#2252bb','#2d845b','#b73436','#bea133','#cc6825','#8144a3'];
const relic=[
 0,6,4,26,5,27,14,34,13,17,12,17,17,17,17,17,35,8,2,1,8,9,5,6,7,2,
 21,21,21,21,34,34,34,3,3,33,32,34,33,20,23,25,29,16,1,4,4,1,28,28,27,
 12,13,0,12,13,13,13,13,13,13,35,26,9,19,21,15,12,10,21,35,34,24,28,34,34,
 28,1,5,28,25,0,0,0,0,0,21,2,2,17,2,25,28,28,1,8,26,31,25,27,6,6,35
];
const utf=new TextDecoder(),ru=new TextDecoder('windows-1251'),latin=new TextDecoder('windows-1252');
let state=null,polling=false,visible=false,broken=false,stage,c,raf=0,last=-100,lastID=0,mouse=null,focus=null;
const gold='#edc47d',ivory='#fff2d6',ink='#061320',dim='#aec2d0',bronze='#876035',teal='#70dccb';
function read(heap,p){
 if(!p)return '';
 let end=p;while(end<p+512&&heap[end])end++;
 const bytes=heap.subarray(p,end),v=utf.decode(bytes);
 return v.includes('\ufffd')?L(latin,ru).decode(bytes):v;
}
function parse(heap,p,len){
 const data=new Int32Array(heap.buffer,p,len);
 const [w,h,x,y,portrait,mask,id,name,color,level,exp,base,next,attack,defense,power,knowledge,morale,luck,
  mana,maxMana,spread,readonly,dismiss,cycle,sleep,selected,held,caption,move,maxMove]=data;
 const race=max(0,min(5,31-Math.clz32(mask)));
 let q=31;
 const bounds=Array.from({length:15},()=>({x:data[q++]-x,y:data[q++]-y,w:data[q++],h:data[q++]}));
 const units=Array.from({length:5},()=>({id:data[q++],n:data[q++],name:read(heap,data[q++])}));
 const skills=Array.from({length:8},()=>({id:data[q++],level:data[q++]}));
 const bag=Array.from({length:14},()=>({id:data[q++],name:read(heap,data[q++])}));
 return {w,h,x,y,portrait:portrait||id,race,id,name:read(heap,name),color:max(0,31-Math.clz32(color)),level,
  exp:exp>>>0,base:base>>>0,next:next>>>0,stats:[attack,defense,power,knowledge],morale,luck,mana,maxMana,spread,readonly,dismiss,
  cycle,sleep,selected,held,caption:read(heap,caption),move,maxMove,bounds,units,skills,bag};
}
function image(name){
 if(!art[name]){
  const im=art[name]=HeirsMedia.picture();
  im.src=new URL('art/'+name+'.webp',src);
 }
 return art[name];
}
function slot(r,index,n,gap,rows=1){
 const w=(r.w+gap)/n,h=(r.h+gap)/rows;
 return {x:r.x+index%n*w,y:r.y+floor(index/n)*h,w:w-gap,h:h-gap};
}
function hovering(r){
 return !!mouse&&mouse.x>=r.x&&mouse.x<r.x+r.w&&mouse.y>=r.y&&mouse.y<r.y+r.h;
}
function box(x,y,w,h,bg,edge=null,r=4,line=.6){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(bg){c.fillStyle=bg;c.fill()}
 if(edge){c.lineWidth=line;c.strokeStyle=edge;c.stroke()}
}
function shade(x,y,h,a,b,m){
 const g=c.createLinearGradient(x,y,x,y+h);g.addColorStop(0,a);g.addColorStop(1,b);
 if(m)g.addColorStop(.5,m);
 return g;
}
function light(x,y,r,tint){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,tint);g.addColorStop(1,tint.slice(0,7)+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function text(value,x,y,size,color=ivory,width=620,bold=false,align='center',serif=true){
 if(value==null||value==='')return;
 c.save();c.fillStyle=color;c.font=(bold?'bold ':'')+size+'px '+(serif?'Georgia, "Times New Roman", serif':'system-ui, sans-serif');
 c.textAlign=align;c.textBaseline='middle';c.shadowColor='#01060b';c.shadowBlur=2;c.shadowOffsetY=1;
 c.fillText(String(value),x,y,width);c.restore();
}
function line(x,y,u,v,stroke,width=.5){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=width;c.strokeStyle=stroke;c.stroke()
}
function gem(x,y,r,fill=gold){
 c.save();c.translate(x,y);c.rotate(PI/4);box(-r/2,-r/2,r,r,fill,bronze,.35,.45);c.restore()
}
function circle(x,y,r,edge,fill=null,width=.55){
 c.beginPath();c.arc(x,y,r,0,TAU);if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
function emblemTile(id,x,y,size){
 const sheet=image('relics');if(!sheet.naturalWidth)return;
 const w=sheet.naturalWidth/6,h=sheet.naturalHeight/6;
 c.save();c.globalCompositeOperation='lighten';
 c.drawImage(sheet,(id%6)*w+1,floor(id/6)*h+1,w-2,h-2,x-size*.5,y-size*.5,size,size);c.restore();
}
function icon(id,x,y,size){
 c.save();c.globalCompositeOperation='lighten';HeirsMap.icon(c,id,x-size*.5,y-size*.5,size);c.restore()
}
function trim(r,active=false,chosen=false,empty=false){
 const {x,y,w,h}=r;
 const edge=chosen?'#ffdc79':active?'#f7d393':empty?'#665439':'#ab8853';
 c.save();
 if(active||chosen){c.shadowColor=chosen?'#ffae32':'#ffd598';c.shadowBlur=chosen?15:8}
 box(x,y,w,h,shade(x,y,h,empty?'#0a1a2a':'#18344a',empty?'#061321':'#081827'),edge,4,chosen?1.5:.75);
 c.shadowBlur=0;
 box(x+2,y+2,w-4,h-4,null,chosen?'#d29840':active?'#b58b4b':'#d5be852a',3,.45);
 c.restore();
}
function meter(x,y,w,r,color){
 box(x,y,w,3,'#020c18','#a4814e',1.5,.45);
 const fill=max(0,min(1,r))*max(0,w-2);
 if(fill>0)box(x+1,y+.7,fill,1.6,color,null,.7)
}
function landscape(d){
 const img=image(skins[d.race]),w=d.w,h=d.h;
 c.fillStyle=ink;c.fillRect(0,0,w,h);
 if(!img.naturalWidth)return;
 const k=max(w/img.naturalWidth,h/img.naturalHeight);
 c.drawImage(img,(w-img.naturalWidth*k)/2,(h-img.naturalHeight*k)/2,img.naturalWidth*k,img.naturalHeight*k);
 c.fillStyle=shade(0,0,h,'#04091b46','#04091b99','#06102524');c.fillRect(0,0,w,h);
}
function vignette(d,t){
 c.save();c.globalCompositeOperation='screen';
 for(let i=1;i<56;i++){
  const left=i%2,ph=i*419.87,tick=t*.001;
  const x=left?d.x*(.03+.8*(ph%1)):d.w-(d.w-d.x-640)*(.03+.8*(ph%1));
  const y=d.h-((ph+tick*(2+i%6))%d.h);
  const r=.7+.62*sin(tick*1.4+ph);
  circle(x+sin(tick*.69+i)*4,y,r,null,'#eecc7f87')
 }
 c.restore()
}
// Delicate mirrored laurel branches around the hero's standard.
function standard(x,y,d,t){
 const color=colors[d.color]||colors[0];
 c.save();c.translate(x,y);
 c.beginPath();c.moveTo(-16,1);c.lineTo(16,1);c.lineTo(15,160);c.lineTo(0,179);c.lineTo(-15,160);c.closePath();
 const g=c.createLinearGradient(-16,0,16,0);
 for(const [k,v] of [[0,'#101931'],[.15,color],[.57,'#0c1729'],[.9,color],[1,'#10182b']])g.addColorStop(k,v);
 c.fillStyle=g;c.fill();c.strokeStyle='#c5a571';c.lineWidth=.6;c.stroke();
 for(const i of [-1,1]){
  line(i*13,4,i*12,158,'#d7ab58',.6);line(i*12,158,0,174,'#d7ab58',.6);
  c.save();c.scale(i,1);
  c.strokeStyle='#cd9e55c2';c.lineWidth=.8;c.beginPath();c.moveTo(0,122);c.bezierCurveTo(8,95,1,60,7,41);c.stroke();
  for(let n=0;n<7;n++){
   c.save();c.translate(3.5+sin(n*.8),115-n*11);c.rotate(.44+.22*cos(n*1.2));
   c.beginPath();c.ellipse(0,-3,1.35,4,0,0,TAU);c.fillStyle='#d4af62c4';c.fill();c.restore()
  }c.restore()
 }
 line(-19,0,19,0,gold,2);for(const n of [-18,18])gem(n,0,4);
 circle(0,23,14,gold,'#101b2f',.8);icon([13,8,14,11,3,0][d.race],0,23,23);
 light(0,135,17,'#f9c46044');
 circle(0,135,8,bronze,'#151827',1.2);gem(0,135,8,'#edb859');
 light(0,135,8,'#fff1a7'+(150+floor(78*sin(t*.003))).toString(16).padStart(2,'0'));
 gem(0,180,5);line(0,182,0,187,gold,.5);gem(0,188,2.5);c.restore()
}
function portrait(d){
 const r=d.bounds[0],x=r.x,y=r.y,m=x+r.w/2;
 trim(r,hovering(r));
 c.save();c.beginPath();c.roundRect(x+2,y+2,r.w-4,r.h-4,3);c.clip();
 HeirsMap.portrait(c,{id:d.portrait},x+1,y+1,r.w-2,r.w-2);
 c.fillStyle=shade(x,y+54,37,'#00000000','#031021e5');
 c.fillRect(x,y+54,r.w,40);
 text(factions[d.race],m,y+81,11.5,ivory,r.w-7,true);
 c.restore();
 if(d.sleep){circle(x+14,y+13,10,bronze,ink);text('Z',x+14,y+13,10,gold,15,true)}
 const b={x,y:130,w:r.w,h:93};
 trim(b);
 light(m,150,39,'#fad6901a');
 text(L('Level ','Уровень ')+d.level,m,144,14,gold,b.w-6,true);
 meter(x+8,166,b.w-16,d.next>d.base?(d.exp-d.base)/(d.next-d.base):1,'#f1c360');
 text(d.exp+' / '+d.next,m,159,9.8,ivory,b.w-10,false,'center',false);
 line(x+8,177,x+b.w-8,177,'#998058');
 text(L('Movement','Передвижение'),m,186,10.5,dim,b.w-10);
 text(d.move+' / '+d.maxMove,m,200,11,ivory,b.w-9,true,'center',false);
 meter(x+8,210,b.w-16,d.move/max(1,d.maxMove),teal)
}
function attributes(d){
 d.stats.forEach((value,i)=>{
  const r=slot(d.bounds[1],i,4,6),m=r.x+r.w/2,y=r.y;
  trim(r,hovering(r));light(m,y+45,38,'#c697472d');
  text(primary[i],m,y+12,11.4,gold,r.w-6,true);
  circle(m,y+45,24,'#b5803b6a','#07111f8f');
  icon([8,13,14,9][i],m,y+45,47);
  text(value,m,y+80,18,ivory,r.w-8,true);
  if(hovering(r))focus={title:primary[i]};
 });
 trim({x:508,y:31,w:82,h:93});
 for(const i of [0,1]){
  const s=d.bounds[5+i],m=s.x+s.w/2,y=s.y+s.h/2,val=i?d.luck:d.morale;
  if(hovering(s))box(s.x,s.y,s.w,s.h,'#f7e1a02e',gold,3);
  if(i===0)icon(5,m-7,y,18);else emblemTile(32,m-7,y,18);
  text((val>0?'+':'')+val,m+9,y,10.8,val<0?'#f29e88':val>0?'#93eaba':ivory,16,true);
  const f=d.bounds[7+i],on=i?!d.spread:d.spread;
  box(f.x,f.y,f.w,f.h,on?'#395660':'#071423',hovering(f)||on?gold:'#8b724e',2.5,on?1:.55);
  for(let j=-2;j<=2;j++){
   const px=m+j*(i?3.5:5.2),py=f.y+10+(i?(j%2?3:-3):0);
   circle(px,py-1,1.3,null,on?'#ffdfa1':'#a2b2ba');
   line(px,py+1,px,py+3,on?'#ffdfa1':'#a2b2ba',1.4)
  }
  const stat=d.bounds[9+i],cx=stat.x+stat.w/2;
  if(hovering(stat))box(stat.x,stat.y,stat.w,stat.h,'#f7e1a02e',gold,3);
  text(i?L('Mana','Мана'):L('XP','Опыт'),cx,96,9.3,i?'#aae3ff':gold,stat.w-2,true);
  text(i?d.mana+'/'+d.maxMana:d.exp,cx,110,10,ivory,stat.w-1,true,'center',false);
  if(hovering(s))focus={title:i?L('Luck','Удача'):L('Morale','Боевой дух')};
  if(hovering(f))focus={title:i?L('Grouped formation','Сомкнутый строй'):L('Spread formation','Разомкнутый строй')};
  if(hovering(stat))focus={title:i?L('Spell points','Очки магии'):L('Experience','Опыт')};
 }
 line(549,35,549,120,'#b8936759');
}
function sigil(x,y,r,kind){
 c.save();c.translate(x,y);c.strokeStyle='#7e907f5c';c.lineWidth=.53;
 circle(0,0,r,'#7b9a9950');
 for(let i=0;i<8;i++){
  c.rotate(PI/4);
  c.beginPath();c.moveTo(0,-r*.88);c.quadraticCurveTo(r*.1,-r*.4,r*.28,-r*.28);c.quadraticCurveTo(r*.11,-r*.24,0,0);c.stroke();
 }
 c.globalAlpha=.22;icon(kind,0,0,r*1.35);c.restore()
}
function unitModel(id,x,bottom,w,h,time){
 if(window.drawUnit){window.drawUnit(c,id,x,bottom-h*.50,w,h,time);return}
 const frames=window.Sprites?.units?.[id]?.seq;
 window.Actors?.fit(c,id,frames?.[7]?.[0]??0,x,bottom-h*.49,w,h)
}
function troops(d,t){
 d.units.forEach((u,i)=>{
  const r=slot(d.bounds[2],i,5,6),m=r.x+r.w/2,y=r.y;
  const hot=hovering(r),selected=d.selected===i;
  trim(r,hot,selected,u.id<0);
  if(u.id<0){sigil(m,y+47,21,1);return}
  c.save();c.beginPath();c.roundRect(r.x+2,y+2,r.w-4,r.h-4,3);c.clip();
  const bg=image(skins[d.race]);
  if(bg.naturalWidth){
   const w=bg.naturalWidth*.27;
   c.globalAlpha=.58;c.drawImage(bg,(bg.naturalWidth-w)*i/4,bg.naturalHeight*.32,w,bg.naturalHeight*.6,r.x,y,r.w,r.h);c.globalAlpha=1
  }
  c.fillStyle=shade(r.x,y,r.h,'#020b18e5','#031021ee','#13212a15');c.fillRect(r.x,y,r.w,r.h);
  light(m,y+45,36,selected?'#fbd4776a':'#efd59438');
  c.fillStyle='#00081599';c.beginPath();c.ellipse(m,y+71,25,3,0,0,TAU);c.fill();
  unitModel(u.id,m,y+73,r.w-8,60,t+733*i);
  c.restore();
  const name=window.UnitNames?.[u.id]||u.name;
  text(name,m,y+10,10.1,ivory,r.w-8,true);
  text(u.n,m,y+82,14,gold,r.w-5,true,'center',false);
  if(hot)focus={title:name,unit:u};
 })
}
function talents(d){
 d.skills.forEach((a,i)=>{
  const r=slot(d.bounds[3],i,8,5),m=r.x+r.w/2,y=r.y;
  trim(r,hovering(r),false,!a.id);
  if(!a.id){sigil(m,y+r.h/2,17,15);return}
  text(secondary[a.id],m,y+10,10.0,ivory,r.w-7,true);
  light(m,y+31,23,'#e7c0562c');emblemTile(emblem[a.id],m,y+32,32);
  text(degrees[a.level],m,y+55,9.6,gold,r.w-5,true);
  if(hovering(r))focus={title:secondary[a.id]+'  ·  '+degrees[a.level]};
 })
}
function belongings(d,t){
 d.bag.forEach((a,i)=>{
  const b=slot(d.bounds[4],i,7,15,2),r={x:b.x-3,y:b.y-3,w:b.w+6,h:b.h+6};
  const x=b.x+b.w/2,y=b.y+b.h/2,hot=hovering(b);
  trim(r,hot,d.held===i,a.id<0);
  if(a.id<0){
   c.save();c.translate(x,y);c.rotate(PI/4);
   box(-16,-16,32,32,null,'#76828556',4,.65);
   circle(0,0,13,'#657e8570');
   for(let k=0;k<4;k++){c.rotate(PI/2);line(-13,-13,-9,-9,'#78858c9a');gem(0,-16,2.6,'#758d8d47')}
   c.globalAlpha=.17;gem(0,0,6,'#c9b98b');c.restore();return
  }
  const magic=a.id===81;
  light(x,y,33,magic?'#b783e262':'#f0cb902e');
  if(!HeirsTreasury.draw(c,a.id,x,y-6,44))emblemTile(relic[a.id]??21,x,y-6,44);
  text(a.name||L('Spell Book','Книга магии'),x,y+23,9,gold,r.w-8,true);
  if(magic)for(let j=0;j<5;j++){
   const phase=j*3+t*.0006;
   light(x+22*cos(phase),y+14*sin(phase)-8,2.7,'#e0bcffbe')
  }
  if(hot)focus={title:a.name,artifact:a}
 })
}
function controls(d){
 for(const i of [0,1]){
  const r=d.bounds[13+i];
  if(!r.w)continue;
  const x=r.x+r.w/2,y=r.y+r.h/2;
  const on=!i||d.dismiss,hot=hovering(r)&&on;
  const tint=i?'#793738':'#156065';
  box(r.x,r.y,r.w,r.h,shade(r.x,r.y,r.h,on?tint:'#333847','#071525',hot?tint:'#162c39'),hot?ivory:on?gold:bronze,4,hot?1.35:.75);
  box(r.x+2,r.y+2,r.w-4,r.h-4,null,'#ffda872e',3,.5);
  const title=i?L('Dismiss','Уволить'):L('Close','Закрыть');
  c.save();c.translate(x,y);c.rotate(-PI/2);
  text(title,0,0,13.8,on?ivory:'#919ca6',r.h-30,true);gem(-r.h/2+9,0,4);gem(r.h/2-9,0,4);c.restore();
  if(hot)focus={title}
 }
 box(25,460,590,20,'#040d1bc7','#ba925382',3,.5);
 for(const i of [0,1]){
  const r=d.bounds[11+i],x=r.x+r.w/2,y=r.y+r.h/2,dir=i?1:-1;
  const hot=d.cycle&&hovering(r);
  box(r.x,r.y,r.w,r.h,hot?'#405464':'#0e2635',d.cycle?gold:'#796445',3);
  line(x-dir*2,y-5,x+dir*3,y,d.cycle?gold:'#7d7f82',1.6);
  line(x-dir*2,y+5,x+dir*3,y,d.cycle?gold:'#7d7f82',1.6);
  if(hot)focus={title:i?L('Next hero','Следующий герой'):L('Previous hero','Предыдущий герой')}
 }
 const hint=d.caption||focus?.title||L('Hero overview','Сведения о герое');
 text(hint,320,470,10.6,ivory,570,false,'center',false)
}
function inspect(d,t){
 if(!focus?.unit||d.w-d.x-640<143)return;
 const u=focus.unit,s=window.UnitStats?.[u.id];
 if(!s)return;
 const x=665,w=d.w-d.x-x-9,y=98,m=x+w/2;
 c.save();
 c.shadowColor='#080b18ee';c.shadowBlur=24;
 box(x,y,w,242,ink,bronze,3);c.shadowBlur=0;
 HeirsMap.royal(c,x,y,w,242);
 text(focus.title,m,y+24,12,gold,w-20,true);
 light(m,y+79,48,'#44729174');
 unitModel(u.id,m,y+122,w-19,86,t);
 const rows=[[primary[0],s.attack],[primary[1],s.defense],[L('Damage','Урон'),s.min===s.max?s.min:s.min+' – '+s.max],[L('HP','Здоровье'),s.hp],[L('Shots','Выстрелы'),s.shots||'—']];
 rows.forEach(([key,val],i)=>{
  const v=y+142+i*18;
  line(x+15,v-9,x+w-15,v-9,'#caa76966');
  text(key,x+14,v,10.5,dim,w-61,false,'left');
  text(val,x+w-14,v,11.3,ivory,39,true,'right')
 });
 c.restore()
}
function paint(d,t){
 const maxRatio=min(3,max(2,window.devicePixelRatio||1));
 const w=Math.round(d.w*maxRatio),h=Math.round(d.h*maxRatio);
 HeirsMedia.wake(stage,w,h);
 c.setTransform(w/d.w,0,0,h/d.h,0,0);
 landscape(d);vignette(d,t);
 c.save();c.translate(d.x,d.y);
 const px=max(-19,-d.x),py=max(-22,-d.y);
 c.shadowBlur=38;c.shadowColor='#000c1add';box(px,py,640-2*px,480-2*py,ink,gold);c.shadowBlur=0;
 HeirsMap.royal(c,px,py,640-2*px,480-2*py);
 c.save();
 c.beginPath();c.roundRect(0,23,640,432,5);c.clip();
 const img=image(skins[d.race]);
 if(img.naturalWidth){
  c.globalAlpha=.1;c.drawImage(img,0,23,640,432);c.globalAlpha=1;
  c.fillStyle=shade(0,23,432,'#071322a8','#071322b0','#07132200');
  c.fillRect(0,23,640,432)
 }
 c.restore();
 const title=d.name||factions[d.race],top=py<0?5:12;
 for(const side of [-1,1]){
  const edge=320+side*240;
  line(320+side*106,top,edge,top,'#ae8956',.7);
  gem(edge,top,4);gem(320+side*100,top,5);
  standard(320+side*296,31,d,t)
 }
 text(title,320,top+1,py<0?23:18,ivory,182,true);
 line(47,23,593,23,'#f1c96b91',.6);
 focus=null;
 portrait(d);attributes(d);troops(d,t);talents(d);belongings(d,t);controls(d);inspect(d,t);
 c.restore()
}
function hide(){
 if(stage){stage.style.display='none';HeirsMedia.rest(stage)}
 if(raf)cancelAnimationFrame(raf);
 raf=0;visible=false;
 if(stage)front()
}
function close(){broken=false;polling=false;hide();state=null;focus=null;mouse=null}
function fail(e){close();broken=true;console.error('Hero presentation',e)}
function tick(now){
 raf=0;
 if(!state||broken||window.Gold?.pref?.hd===false){hide();return}
 try{
  if(now-last>38||!visible||lastID!==state.id){
   last=now;lastID=state.id;paint(state,now);
   if(!visible)stage.style.display='block';
   visible=true;
  }
  raf=requestAnimationFrame(tick)
 }catch(e){fail(e)}
}
function snapshot(heap,ptr,n){
 if(broken||!window.HeirsMap||window.Gold?.pref?.hd===false){hide();return}
 try{
  if(!stage){
   const root=document.getElementById('table');if(!root)return;
   stage=document.createElement('canvas');stage.id='character-sheet';
   stage.setAttribute('aria-hidden','true');
   stage.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:7;pointer-events:none;display:none';
   root.append(stage);c=stage.getContext('2d',{alpha:false});
  }
  state=parse(heap,ptr,n);polling=true;front();
  if(!raf)raf=requestAnimationFrame(tick)
 }catch(e){fail(e)}
}
function pause(){polling=false}
// A nested window runs its own event loop. Keep the page behind it when HeirsInk
// paints that window, and leave an opening for the window itself.
let behind=false;
function eventLoop(){
 if(polling||!state)return;
 const top=visible&&window.HeirsInk?.boxes.filter(b=>b.w>64&&b.h>55&&b.w*b.h<.6*state.w*state.h).at(-1);
 if(!top){hide();return}
 const X=v=>(v/state.w*100).toFixed(3)+'%',Y=v=>(v/state.h*100).toFixed(3)+'%';
 const l=X(top.x),r=X(top.x+top.w),t=Y(top.y),b=Y(top.y+top.h);
 const path=`polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${l} ${t},${r} ${t},${r} ${b},${l} ${b},${l} ${t})`;
 if(!behind||stage.style.clipPath!==path){behind=true;stage.style.clipPath=path;stage.style.zIndex=4}
}
function front(){if(behind){behind=false;stage.style.clipPath='';stage.style.zIndex=7}}
function display(){if(visible&&window.Gold?.pref?.hd===false)hide()}
addEventListener('pointermove',e=>{
 if(!visible||!state)return;
 const r=stage.getBoundingClientRect();
 mouse={x:(e.clientX-r.left)/r.width*state.w-state.x,y:(e.clientY-r.top)/r.height*state.h-state.y}
},{capture:true,passive:true});
addEventListener('blur',()=>{mouse=null});
return Object.freeze({snapshot,pause,eventLoop,display,close,relicTile:id=>relic[id],skillTile:id=>emblem[id],skillName:id=>secondary[id],
 get active(){return visible},get behind(){return behind},get view(){return state}})
})();
