// SPDX-License-Identifier: GPL-2.0-or-later
// The native scenario dialog owns input, shortcuts, map and game state.
// Geometry is read from its controls each time the outer event loop resumes.
window.HeirsSetup=(()=>{
'use strict';
const table=document.getElementById('table'),base=document.getElementById('canvas');
const sheet=document.createElement('canvas'),c=sheet.getContext('2d');
sheet.id='scenario-settings';
sheet.setAttribute('aria-hidden','true');
sheet.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:8';
table.append(sheet);
const keeps=HeirsMedia.picture();
keeps.onload=()=>{stamp=''};
keeps.src='world/keeps.webp';
const L=(en,ru)=>window.English?en:ru;
const gold='#ecc67d',ivory='#ffefd0',edge='#a98042',dim='#beb09c';
const colors=['#407fdc','#3f9c68','#ce4345','#f8c658','#ff8740','#b465bd'];
let model=null,stamp='',mouse=null,scale=1,left=0,top=0,failed=false;
const mid=r=>r.x+r.w/2,cy=r=>r.y+r.h/2;
function begin(W,H,x,y,w,h,name,level,rating){
 model={W,H,x,y,w,h,name,level,rating,slots:[],boxes:[]}
}
function rect(i,x,y,w,h){if(model)model.boxes[i]={x,y,w,h}}
function player(color,race,hand,human,computer,canSwitch,selected,name){
 if(model)model.slots.push({color:31-Math.clz32(color),race,hand,human,computer,canSwitch,selected,name})
}
function hide(){
 // Setup can change the scenario after the initial selection.
 if(model)window.HeirsMap?.opening?.('play',AtlasData.findIndex(m=>m.name===model.name));
 sheet.style.display='none';HeirsMedia.rest(sheet);
 stamp='';model=null;
}
base.addEventListener('pointermove',e=>{
 if(!model)return;
 const r=base.getBoundingClientRect();
 mouse={x:((e.clientX-r.left)*sheet.width/r.width-left)/scale,y:((e.clientY-r.top)*sheet.height/r.height-top)/scale}
},{passive:true});
const hot=r=>mouse&&mouse.x>=r.x&&mouse.y>=r.y&&mouse.x<r.x+r.w&&mouse.y<r.y+r.h;
function box(x,y,w,h,fill,stroke,r=3,line=1){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
}
function txt(str,x,y,s=10,color=ivory,width=380,bold=true){
 c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
 c.font=(bold?'bold ':'')+s+'px Georgia,"Times New Roman",serif';c.fillText(str,x,y,width)
}
function line(x,y,x2,y2,color,w=.6){
 c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
}
function diamond(x,y,size,hue){
 c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle=hue;c.fillRect(-size/2,-size/2,size,size);c.restore()
}
function fade(x,y,w,h,a,b){
 const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,a);g.addColorStop(1,b);return g
}
function heading(label,x,y,gap){
 for(const s of [-1,1]){
  line(x+gap*s,y,x+171*s,y,fade(x+gap*s,y,s*(171-gap),0,'#bfa164','#bfa16417'));
  diamond(x+(gap-3)*s,y,3,gold)
 }
 txt(label,x,y,11.6,gold,gap*2-17)
}
function icon(id,x,y,r){
 c.save();c.globalCompositeOperation='lighten';
 window.HeirsMap.icon(c,id,x-r*.5,y-r*.5,r);c.restore()
}
function button(b,label,primary=false){
 const hi=hot(b);
 box(b.x,b.y,b.w,b.h,fade(b.x,b.y,0,b.h,hi?'#86622f':primary?'#296153':'#30415c',primary?'#07221e':'#091427'),hi?'#fff3bf':edge,3);
 box(b.x+2,b.y+2,b.w-4,b.h-4,null,'#ffeabe42',2,.45);
 txt(label,mid(b),cy(b)+.4,11,hi?'#fffbd8':ivory,b.w-10);
}
function keep(x,y,id){
 if(!keeps.naturalWidth)return;
 const w=keeps.naturalWidth/4,h=keeps.naturalHeight/4;
 c.drawImage(keeps,(id%4)*w,Math.floor(id/4)*h,w,h,x-22,y-22,44,44)
}
function paint(){
 const {x,y,w,h,name,level,rating,slots,boxes:b}=model;
 const cx=x+w*.5;
 c.setTransform(1,0,0,1,0,0);
 c.clearRect(0,0,sheet.width,sheet.height);
 c.setTransform(scale,0,0,scale,left,top);
 c.imageSmoothingQuality='high';
 c.save();
 c.shadowBlur=10*scale;c.shadowColor='#030916d8';
 box(x-18,y-18,w+36,h+36,'#071322',null,6);
 c.restore();
 window.HeirsMap.royal(c,x-18,y-18,w+36,h+36);
 heading(L('Scenario','Сценарий'),cx,y+12,56);
 box(x+8,y+25,w-17,27,'#020e1ce6','#775530',3);
 txt(name,x+148,y+39,15.5,ivory,258);
 button(b[0],L('Select','Выбрать'));
 heading(L('Difficulty','Сложность'),cx,y+66,57);
 const grades=L(['Easy','Normal','Hard','Expert','Impossible'],['Легко','Обычно','Сложно','Эксперт','Невозможно']);
 for(let i=0;i<5;i++){
   const d=b[i+3],active=i===level,hi=hot(d);
   box(d.x,d.y,d.w,d.h,fade(d.x,d.y,0,d.h,active?'#674521':hi?'#354666':'#17304b','#061322'),active?'#ffdd7d':hi?gold:'#715939',4,active?1.5:.7);
   box(d.x+2,d.y+2,d.w-4,d.h-4,null,active?'#ffdc7b9d':'#f9ebcb29',2,.5);
   c.save();c.globalAlpha=active||hi?1:.8;
   icon([5,13,8,14,9][i],mid(d),cy(d)-4,45);c.restore();
   for(let k=0;k<=i;k++)diamond(mid(d)+(k-i*.5)*6,d.y+d.h-7,3,active?'#ffdd89':'#b89860');
   txt(grades[i],mid(d),d.y+d.h+8,9.6,active?gold:ivory,72)
 }
 heading(L('Players','Игроки'),cx,y+168,47);
 const hovered=slots.findIndex((s,i)=>hot(b[8+i*4+2]));
 if(hovered<0)heading(L('Castles','Замки'),cx,y+252,46);
 else heading(slots[hovered].canSwitch?L('Click to change castle','Нажмите для смены замка'):L('Castle fixed by scenario','Замок задан сценарием'),cx,y+252,96);
 const factions=L(['Knight','Barbarian','Sorceress','Warlock','Wizard','Necromancer'],['Рыцарь','Варвар','Чародейка','Чернокнижник','Маг','Некромант']);
 const tints=L(['Blue','Green','Red','Yellow','Orange','Purple'],['Синий','Зелёный','Красный','Жёлтый','Оранжевый','Лиловый']);
 slots.forEach((s,i)=>{
   const offset=8+i*4, p=b[offset],n=b[offset+1],f=b[offset+2],a=b[offset+3],tone=colors[s.color]||gold;
   const selected=!!s.selected, focus=s.human||selected;
   box(p.x+1,p.y,p.w-2,p.h+12,fade(p.x,p.y,0,p.h,tone+'9b','#061226'),hot(p)||selected?'#fff6b2':focus?gold:tone,3,focus?1.35:.65);
   box(p.x+5,p.y+2,p.w-10,2,tone,null,1);
   icon(s.human?0:13,mid(p),cy(p)-3,26);
   txt(s.human?L('Human','Игрок'):s.computer?L('Fixed AI','Только ИИ'):L('AI','ИИ'),mid(p),p.y+p.h-6,8.4,ivory,p.w-7);
   txt(s.name||tints[s.color],mid(n),cy(n),9.4,hot(n)?gold:ivory,n.w-5);
   const race=31-Math.clz32(s.race),known=race>=0&&race<6;
   box(f.x+1,f.y,f.w-2,f.h,fade(f.x,f.y,0,f.h,hot(f)&&s.canSwitch?'#425268':'#162945','#04111f'),hot(f)&&s.canSwitch?gold:focus?edge:'#5b606b',3,.8);
   if(known)keep(mid(f),cy(f),race);
   else{
     icon(15,mid(f),cy(f),34);
     box(mid(f)-7,cy(f)-8,14,16,'#30200de8','#f1cd7e',7,.65);
     txt('?',mid(f),cy(f)+.5,13.2,ivory)
   }
   if(s.canSwitch){
     for(const side of [-1,1])diamond(mid(f)+side*(f.w/2-5),cy(f),2.5,hot(f)?gold:'#98815d')
   }
   txt(known?factions[race]:s.race===64?L('Mixed','Разные'):L('Random','Случайно'),mid(f),f.y+f.h+9,9.6,s.canSwitch?ivory:dim,f.w-2);
   box(a.x+1,a.y,a.w-2,a.h,s.human?'#302919':'#0a1829',s.human?(hot(a)?gold:edge):'#455261',2,.65);
   if(s.human){
      txt(s.hand===2?'−30%':s.hand===1?'−15%':L('Equal','Равные'),mid(a),cy(a)+.4,9,gold,a.w-6)
   }
   else line(mid(a)-6,cy(a),mid(a)+6,cy(a),'#65717f',1)
 });
 button(b[1],L('Begin','Начать'),true);button(b[2],L('Cancel','Отмена'));
 txt(L('Rating','Рейтинг')+'  '+rating+'%',cx,cy(b[1]),12,gold,127);
 sheet.style.display='block'
}
function present(){
 if(!model||failed||!c||!window.HeirsMap?.royal||!window.HeirsMap?.icon)return;
 try{
  HeirsMedia.wake(sheet);
  if(sheet.width!==base.width*2||sheet.height!==base.height*2){
   sheet.width=base.width*2;sheet.height=base.height*2;stamp=''
  }
  scale=Math.min(sheet.width/model.W,sheet.height/model.H);
  left=(sheet.width-model.W*scale)*.5;top=(sheet.height-model.H*scale)*.5;
  const key=JSON.stringify(model)+'|'+model.boxes.findIndex(hot);
  if(key===stamp)return;
  stamp=key; paint();
 }catch(e){failed=true;hide();console.warn('Scenario drawing failed',e.message)}
}
return {begin,rect,player,hide,present,get active(){return sheet.style.display==='block'}};
})();
