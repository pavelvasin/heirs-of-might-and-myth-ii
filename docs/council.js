// The native overview still owns selection, scrolling, transfers, inspection
// and recruitment. Mirror just the rows being drawn by the active player.
window.HeirsCouncil=(()=>{
 'use strict';
 let model;
 function open(owner){
  model={rows:[],income:[],revision:0};
  HeirsInk.council(owner,model)
 }
 function list(towns,top,total){
  if(model)Object.assign(model,{towns,top,total,rows:[],revision:model.revision+1})
 }
 function hero(x,y,id,items,chosen,move,mana){
  model?.rows.push({x,y,id,items,chosen,move,mana,armies:[]})
 }
 function town(x,y,race,castle,a,title,id,...stats){
  model?.rows.push({x,y,race,castle,id,stats,name:HeirsInk.caption(a,title),armies:[],homes:[]})
 }
 function army(x,y,w,h,slots,selected){
  model?.rows.at(-1)?.armies.push({x,y,w,h,slots,selected})
 }
 function dwelling(x,y,unit,count,growth){
  model?.rows.at(-1)?.homes?.push({x,y,unit,count,growth})
 }
 function funds(day,towers,gold,...stock){
  if(model)Object.assign(model,{day,towers,gold,stock})
 }
 function income(i,value){if(model)model.income[i]=value}
 const L=(en,ru)=>window.English?en:ru;
 function draw(c,s,icons,sky){
  const m=s.council,X=s.x+16,Y=s.y+16,ivory='#fff2c6',gold='#f6ce80';
  function rect(x,y,w,h,fill,edge){
   if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
   if(edge){c.strokeStyle=edge;c.lineWidth=.7;c.strokeRect(x+.45,y+.45,w-.9,h-.9)}
  }
  function label(t,x,y,w,n=12,ink=ivory){
   c.fillStyle=ink;c.font='bold '+n+'px Georgia,serif';c.textAlign='center';c.textBaseline='middle';
   c.shadowColor='#02070a';c.shadowBlur=3;c.fillText(String(t),x,y,w);c.shadowBlur=0
  }
  function icon(kind,id,x,y,w,h,detail){
   if(id>=0)icons([{kind,id,x,y,w,h,detail}]);
   else rect(x,y,w,h,'#0716278a','#a588554a')
  }
  function troop(id,count,x,y,w,h,selected=false,growth=0){
   rect(x,y,w,h,selected?'#604425d9':'#061529ae',selected?'#fff8b8':'#ba905184');
   if(id<0)return;
   c.save();
   if(count<0)c.globalAlpha=.5;
   const top=growth?8:1;
   Actors.fit(c,id,Sprites.units[id]?.seq?.[7]?.[0]??1,x+w/2,y+top+(h-top-12)/2,w-4,h-top-12);
   c.restore();
   label(count<0?'×':count,x+w/2,y+h-7,w-3,11,count<0?'#ef896c':ivory);
   if(growth)label('+'+growth,x+w/2,y+6,w-2,10,'#a8ea97')
  }
  c.save();
  if(sky.naturalWidth)c.drawImage(sky,0,0,960,600);
  else rect(0,0,960,600,'#081729');
  rect(0,0,960,600,'#03091799');
  HeirsMap.royal(c,s.x,s.y,s.w,s.h);
  label(L('Kingdom overview','Обзор королевства'),480,24,520,23,gold);
  if(sky.naturalWidth){
   c.save();c.globalAlpha=.24;c.drawImage(sky,X+6,Y+17,616,343);c.restore()
  }
  const columns=m.towns?[[102,L('Town & captain','Город и командир')],[276,L('Garrison','Гарнизон')],[501,L('Recruit','Найм')]]:
    [[130,L('Hero & army','Герой и армия')],[306,L('Skills','Навыки')],[501,L('Artifacts','Артефакты')]];
  for(const [x,title] of columns)label(title,X+x,Y+8,139,12,gold);
  rect(X+6,Y+16,616,1,'#b1945f');
  for(const row of m.rows){
   const {x,y,id}=row;
   rect(X+6,y+1,616,83,'#081726e0','#a4844b99');
   if(m.towns){
    icon('town',row.race*2+row.castle,x+17,y+19,48,29);
    if(id>0)icon('lord',id,x+90,y+16,28,27);
    else if(id<0)HeirsMap.icon(c,0,x+90,y+16,27);
    if(id)label(row.stats.join(' · '),x+105,y+51,79,10);
    label(row.name,x+72,y+70,137,13,gold);
    for(const h of row.homes)troop(h.unit,h.count,h.x,h.y,39,52,false,h.growth)
   }else{
    icon('lord',id,x+5,y+2,28,27);
    label(row.move,x+44,y+10,22,9,'#acfda6');label(row.mana,x+44,y+22,20,9,'#83e0fd');
    for(let i=0;i<4;i++){
     const px=x+56+35*i;icon('primary',i,px,y+2,26,26);
     label(row.items[i],px+28,y+19,16,11)
    }
    for(let i=0;i<8;i++){
     const px=x+206+i%4*33,py=y+3+Math.floor(i/4)*42,skill=row.items[4+2*i];
     icon('secondary',skill||-1,px,py,33,34);
     if(skill)label(['','Ⅰ','Ⅱ','Ⅲ'][row.items[5+2*i]],px+26,py+27,13,10,gold)
    }
    for(let i=0;i<14;i++){
     const px=x+348+i%7*35,py=y+3+Math.floor(i/7)*42;
     icon('relic',row.items[20+i],px,py,34,34);
     if(i===row.chosen)rect(px,py,34,34,'#ffd24e42','#fff9ac')
    }
   }
   for(const a of row.armies)for(let i=0;i<5;i++){
    const w=a.w/5;troop(a.slots[2*i],a.slots[2*i+1],a.x+i*w,a.y,w,a.h,a.selected===i)
   }
  }
  if(m.total>4){
   const size=320*4/m.total;
   rect(X+628,Y+18,9,320,'#060a12','#997343');
   rect(X+629,Y+18+(320-size)*m.top/(m.total-4),7,size,'#b99152','#ffe2a1');
   for(const [y,k] of [[8,-1],[349,1]]){
    c.fillStyle=gold;c.beginPath();c.moveTo(X+626,Y+y-4*k);c.lineTo(X+639,Y+y-4*k);c.lineTo(X+632,Y+y+4*k);c.fill()
   }
  }
  rect(X+4,Y+362,531,95,'#0d2134bd','#b09b6280');
  label(L('Mines','Добыча'),X+39,Y+385,61,11,gold);
  label(L('Treasury','Запасы'),X+39,Y+434,61,11,gold);
  for(let i=0;i<7;i++){
   const x=X+102+i*66;
   icon('resource',i,x-14,Y+367,28,28);
   label(m.income[i],x,Y+406,64,12);
   label(m.stock[i],x,Y+434,64,14,gold)
  }
  rect(X+4,Y+420,531,.6,'#bf9a65aa');
  label(L('Lighthouses','Маяки')+'  '+m.towers,X+81,Y+470,125,12);
  label(L('Gold per day','Золота в день')+'  '+m.gold,X+255,Y+470,186,12,gold);
  label(L('Day ','День ')+m.day,X+400,Y+470,95);
  for(const [i,name] of [L('Heroes','Герои'),L('Towns','Города'),L('Exit','Выход')].entries()){
   const selected=m.towns===i;
   HeirsPanels.button(c,{key:i===2?0:selected?1:8,on:true,pressed:selected,x:X+541,y:Y+[363,408,455][i],w:96,h:i===2?23:39},name)
  }
  c.restore()
 }
 return {open,list,hero,town,army,dwelling,funds,income,draw}
})();
