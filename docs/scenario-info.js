// Read-only scenario report. The native dialog still owns every hit area,
// tooltip and button. HeirsInk supplies the same stack and clip as other dialogs.
window.HeirsScenario=(()=>{
 'use strict';
 let key=null;
 const owns=s=>key!==null&&s.k===key;
 function begin(p,x,y,w,h){key=[p,x,y,w,h].join('/')}
 function end(){if(key)window.HeirsInk?.release(key);key=null}

 const L=(en,ru)=>window.English?en:ru;
 const colors=['#4da8ff','#5cd69d','#fa6750','#ffcf58','#ff9842','#c884f1'];
 const gold='#f7ce84',ivory='#fff0cd',silver='#b9d2d9';
 const mid=b=>b.x+b.w/2;
 function label(c,str,x,y,width,size,ink,bold=false){
  c.font=(bold?'bold ':'')+size+'px Georgia,serif';
  c.fillStyle=ink;c.fillText(str,x,y,width)
 }
 // Conditions can include six long, localized player names. Scale lines to fit
 // instead of truncating a name, target or deadline.
 function prose(c,text,x,y,width,height){
  const words=text.trim().split(/\s+/);
  let rows,size;
  for(size=11.6;size>=8.5;size-=.5){
   c.font=size+'px Georgia,serif';
   rows=[];let line='';
   for(const word of words){
    const next=line?line+' '+word:word;
    if(line&&c.measureText(next).width>width){rows.push(line);line=word}
    else line=next
   }
   if(line)rows.push(line);
   if(rows.length*(size+1)<=height||size<=8.6)break
  }
  const step=Math.min(size+1.2,height/Math.max(1,rows.length));
  rows.forEach((line,i)=>label(c,line,x,y+(i-(rows.length-1)/2)*step,width,Math.min(step,size),ivory))
 }
 function rule(c,x,y,w,color){
  const g=c.createLinearGradient(x,y,x+w,y);
  g.addColorStop(0,'#d9ae5a00');g.addColorStop(.24,color);
  g.addColorStop(.76,color);g.addColorStop(1,'#d9ae5a00');
  c.fillStyle=g;c.fillRect(x,y,w,.65)
 }
 function heading(c,title,x,y){
  for(const left of [x-191,x+51])rule(c,left,y,140,'#c5a15fa6');
  label(c,title,x,y,98,11.5,gold,true)
 }
 function draw(c,s){
  if(!owns(s)||!window.HeirsMap||!window.HeirsPanels)return false;
  const map=window.HeirsMap,items=[...s.glyphs.values()];
  const one=kind=>items.find(v=>v.kind===kind);
  const name=one('scenario-name'),description=one('scenario-description'),ok=one('scenario-ok');
  if(!name||!description||!ok)return false;
  const x=mid(description),y=s.y;
  const action=(b,title)=>{
   const widget=[...s.controls.values()].find(k=>k.x===b.x&&k.y===b.y);
   HeirsPanels.button(c,widget||{...b,key:b.id,on:true},title)
  };
  c.save();
  try{
   map.royal(c,s.x,s.y,s.w,s.h);
   c.textAlign='center';c.textBaseline='middle';
   map.icon(c,10,name.x-18,name.y-4,25);
   label(c,name.title,mid(name),name.y+name.h/2,name.w-18,17.3,ivory,true);
   const about=one('scenario-about');
   if(about)action(about,L('About','Автор'));
   const labels=L(['Map difficulty','Game difficulty','Rating','Map size'],['Сложность карты','Сложность игры','Рейтинг','Размер карты']);
   rule(c,x-191,y+53,382,'#e1b66a96');
   for(const d of items.filter(g=>g.kind==='scenario-value')){
    label(c,labels[d.id],mid(d),d.y+11,d.w+2,10.5,silver);
    label(c,d.title,mid(d),d.y+28,d.w+2,13,gold,true);
    if(d.id){c.fillStyle='#daba7a55';c.fillRect(d.x-6,d.y+6,.6,26)}
   }
   rule(c,x-191,y+98,382,'#e1b66a96');
   prose(c,description.title,x,description.y+description.h/2-2,description.w+10,40);
   heading(c,L('Players','Игроки'),x,y+154);
   heading(c,L('Classes','Классы'),x,y+229);
   heading(c,L('Handicap','Штраф'),x,y+306);
   const roles=L(['AI','Fixed AI','Human'],['ИИ','Только ИИ','Игрок']);
   const players=items.filter(g=>g.kind==='scenario-player');
   const column=365/Math.max(1,players.length);
   for(const player of players){
    const px=mid(player),tint=colors[Math.floor(player.id/3)]||gold,role=player.id%3;
    const halo=c.createRadialGradient(px,player.y+22,0,px,player.y+22,29);
    halo.addColorStop(0,tint+'65');halo.addColorStop(1,tint+'00');
    c.fillStyle=halo;c.fillRect(px-30,player.y-7,60,58);
    map.flag(c,px-21,player.y+33,.75,tint,0);
    c.save();c.beginPath();c.arc(px+8,player.y+16,13,0,2*Math.PI);c.clip();
    map.icon(c,role===2?0:13,px-5,player.y+3,26);
    c.strokeStyle=tint;c.lineWidth=1.25;c.stroke();c.restore();
    label(c,roles[role],px,player.y+37,column-4,9.5,silver);
    label(c,player.title,px,player.y+50,column-4,11.5,ivory,true);
    rule(c,px-27,player.y+57,54,tint)
   }
   for(const town of items.filter(g=>g.kind==='scenario-town'||g.kind==='scenario-fallen')){
    const tx=mid(town),fallen=town.kind==='scenario-fallen';
    c.save();
    if(fallen)c.globalAlpha=.42;
    if(town.id>=1&&town.id<=32)map.town(c,town.id,true,tx-23,town.y-1,46,46);
    else map.icon(c,14,tx-18,town.y+3,36);
    c.restore();
    if(fallen){
     c.fillStyle='#110912df';c.fillRect(tx-26,town.y+26,52,14);
     label(c,L('Defeated','Выбыл'),tx,town.y+33,50,9.6,'#ffa999')
    }
    label(c,town.title,tx,town.y+53,column-4,10.6,fallen?silver:ivory);
   }
   const penalties=['',L('None','Нет'),'−15%','−30%'];
   for(const b of items.filter(g=>g.kind==='scenario-handicap')){
    const ty=b.y+b.h/2;
    if(b.id)label(c,penalties[b.id],mid(b),ty,column-4,10.4,gold,true);
    else rule(c,mid(b)-9,ty,18,'#a3b8c384')
   }
   for(const goal of items.filter(g=>g.kind==='scenario-condition')){
    const won=goal.id===0,cy=y+(won?357:400);
    rule(c,x-193,cy-21,386,'#d9b36d99');
    map.icon(c,won?12:8,goal.x-99,cy-13,26);
    label(c,won?L('Victory','Победа'):L('Defeat','Поражение'),goal.x-40,cy,57,11.4,won?gold:'#ffb5a1',true);
    prose(c,goal.title,mid(goal),cy,goal.w+8,39)
   }
   action(ok,L('OK','ОК'));
   return true
  }finally{c.restore()}
 }
 return{owns,begin,end,draw}
})();
