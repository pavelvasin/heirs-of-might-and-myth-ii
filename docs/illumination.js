// Native windows own all hit boxes. Keep the landscape painted beneath the
// whole window, even when a confirmation is opened above another dialog.
window.HeirsPanels=(()=>{
 'use strict';
 const L=(a,b)=>window.English?a:b;
 const art={};
 let revision=0;
 const pictures=new Map();
 function load(name){
  if(!pictures.has(name))pictures.set(name,new Promise(done=>{
   const im=art[name]=HeirsMedia.picture();
   im.onload=()=>{revision++;done(true)};
   im.onerror=()=>{pictures.delete(name);done(false)};
   im.src='art/'+name+'.webp'
  }));
  return pictures.get(name)
 }
 const ready=Promise.all(['commands','enamel','necro','field','chronicle'].map(load));
 let waiting=false;
 function prepareWeek(week,unit){
  const images=[load(week===27?'necro':week===14?'hedgehog':'calendar')];
  if(unit<0&&week>=1&&week<=25&&week!==14)images.push(load('seasons'));
  waiting=true;
  Promise.all(images).finally(()=>{waiting=false})
 }
 const items={};
 function group(first,icons,en,ru){
  L(en,ru).split('|').forEach((title,i)=>items[first+i]={title,icon:icons[i]})
 }
 group(16,[0,1,2,3,4,5],'New game|Load game|Restart|Save game|Quick save|Quit','Новая игра|Загрузить|Заново|Сохранить|Быстрое сохранение|Выйти');
 group(32,[6,1,7,8,9,10,7,7,7,7,7,7,6,1],'Standard game|Campaign|Multiplayer|Battle only|Settings|Cancel|Hot seat|2 players|3 players|4 players|5 players|6 players|Original campaign|Expansion campaign','Одиночная игра|Кампания|Сетевая игра|Быстрый бой|Настройки|Отмена|За одним ПК|2 игрока|3 игрока|4 игрока|5 игроков|6 игроков|Основная кампания|Дополнение');
 group(48,[12,13,14,15],'View world|Puzzle map|Info|Dig','Обзор мира|Мозаика|Сценарий|Копать');
 group(64,[0,1,6,3,10,5,8],'New map|Load map|Play map|Save map|Main menu|Quit|Auto playtest','Новая карта|Загрузить|Играть|Сохранить|В меню|Выйти|Автотест');
 group(80,[0,1,5,10,3,11,12,12,12,12],'New map|Load map|Main menu|Back|From scratch|Random|36 × 36|72 × 72|108 × 108|144 × 144','Новая карта|Загрузить|В меню|Назад|С нуля|Случайная|36 × 36|72 × 72|108 × 108|144 × 144');
 const trim=[83,367,655],typefaces=['#132b60','#094333','#671327','#38124b','#693914','#19464c'];
 function enamel(c,i,x,y,w,h){
  const img=art.enamel;
  if(img.naturalWidth)c.drawImage(img,i%2*768,trim[i>>1],768,266,x,y,w,h);
  else{c.fillStyle=typefaces[i];c.fillRect(x,y,w,h);c.strokeStyle='#ffce7e';c.strokeRect(x,y,w,h)}
 }
 function glyph(c,i,x,y,size){
  const im=art.commands;
  if(!im.naturalWidth)return;
  const sx=[0,308,621,934,1247],sy=[0,308,627,926,1261],j=i%4,k=i>>2;
  c.drawImage(im,sx[j],sy[k],sx[j+1]-sx[j],sy[k+1]-sy[k],x,y,size,size)
 }
 function caption(c,s,x,y,w,n,ink='#ffefc0',style=''){
  c.textAlign='center';c.textBaseline='middle';c.shadowColor='#05020b';c.shadowBlur=4;
  c.font=style+' '+n+'px Georgia,serif';c.fillStyle=ink;
  c.fillText(s,x,y,w);c.shadowBlur=0
 }
 function button(c,control,label){
  const {x,y,w,h,key,on,pressed}=control,cmd=items[key],title=cmd?.title||label;
  if(!title)return;
  const ink=on?'#ffefc0':'#c2b9a5';
  const color=!on?5:[0,3,7,9,21,37,69,83].includes(key)?2:[1,2,6,19,20,67].includes(key)?1:0;
  c.save();
  if(!on)c.globalAlpha=.65;
  const shift=pressed?1:0;
  c.translate(x+w/2,y+h/2+shift);
  if(pressed)c.scale(.97,.96);
  enamel(c,color,-w/2-2,-h/2-1,w+4,h+2);
  if(cmd){
   const dim=Math.min(h*.60,w*.263),left=-w*.375;
   glyph(c,cmd.icon,left,-dim/2,dim);
   const tx=(left+dim+w*.36)/2,tw=w*.75-dim-1;
   const lines=title.length>8&&title.includes(' ')&&h>=36?title.split(/ (?=[^ ]+$)/):[title];
   const n=Math.min(13.4,h*.246,Math.max(10,w*.119));
   lines.forEach((s,i)=>caption(c,s,tx,(i-(lines.length-1)/2)*n*1.02,tw,n,ink,'bold'));
  }else caption(c,title,0,.3,w*.72,Math.min(h*.51,13.5),ink,'bold');
  c.restore()
 }
 function wrap(c,body,span,size){
  c.font=size+'px Georgia,serif';const rows=[];
  for(const part of body.split(/\n+/)){
   let row='';
   for(const token of part.trim().split(/\s+/)){
    const next=(row?row+' ':'')+token;
    if(row&&c.measureText(next).width>span){rows.push(row);row=token}else row=next
   }
   if(row)rows.push(row)
  }
  return rows
 }
 // Hand-fitted cells. The animal art uses a looser grid than the buttons.
 const bounds=[
  [5,13,149,140],[157,8,137,145],[298,15,113,138],[423,35,130,117],[562,14,135,139],
  [5,155,135,146],[145,165,134,134],[279,162,137,138],[416,165,142,135],[559,151,137,148],
  [2,304,140,136],[144,308,138,129],[281,329,136,106],[422,326,122,111],[546,300,149,141],
  [0,446,140,110],[135,444,137,111],[274,442,144,114],[421,447,135,110],[562,442,136,117],
  [5,561,131,123],[136,565,150,116],[281,594,130,85],[410,560,151,123],[562,569,136,111]
 ];
 function animal(c,n,x,y,size){
  const im=art.seasons;if(!im?.naturalWidth||!bounds[n])return;
  const [sx,sy,w,h]=bounds[n],r=im.naturalWidth/700,scale=size/Math.max(w,h);
  c.drawImage(im,sx*r,sy*r,w*r,h*r,x-w*scale/2,y-h*scale,w*scale,h*scale)
 }
 function almanac(c,panel,ok,creature){
  const {headline,message,week,unit}=panel.almanac;
  const [title,...body]=message.trim().split(/\n\s*\n/);
  const cx=ok.x+ok.w/2,w=464,x=cx-w/2,bottom=Math.max(panel.y+panel.h+2,ok.y+ok.h+26);
  const effect=wrap(c,body.join('\n'),w-54,13.5);
  const textEnd=creature?creature.y-11:ok.y-17;
  const split=textEnd-17*(effect.length-1)-53;
  const y=Math.max(15,Math.min(split-200,panel.y-6)),h=bottom-y;
  c.save();
  c.fillStyle='#03081863';c.fillRect(0,0,960,600);
  HeirsMap.royal(c,x,y,w,h);
  c.beginPath();c.rect(x+4,y+4,w-8,h-8);c.clip();
  const plague=week===27;
  const im=plague?art.necro:week===14?art.hedgehog:art.calendar;
  const height=split-y+18;
  if(im.naturalWidth){
   const scale=Math.max((w-8)/im.naturalWidth,height/im.naturalHeight);
   c.save();c.beginPath();c.rect(x+4,y+4,w-8,height);c.clip();
   c.drawImage(im,cx-im.naturalWidth*scale/2,y+4+(height-im.naturalHeight*scale)*.42,im.naturalWidth*scale,im.naturalHeight*scale);
   if(plague){c.fillStyle='#1b092d6e';c.fillRect(x,y,w,height)}
   else if(week!==14&&week>=1&&week<=25)animal(c,week-1,cx,y+height*.83,Math.min(height*.53,128));
   const sky=c.createLinearGradient(0,split-54,0,split+22);
   sky.addColorStop(0,'#07142300');sky.addColorStop(.78,'#071423ec');sky.addColorStop(1,'#071423');
   c.fillStyle=sky;c.fillRect(x,split-54,w,76);
   c.restore()
  }
  caption(c,headline,cx,split,395,24,'#ffe297','bold');
  caption(c,title.trim(),cx,split+29,w-48,16.5,'#fff2cd','italic');
  effect.forEach((v,i)=>caption(c,v,cx,split+53+i*17,w-44,13.5,'#dbeafa'));
  if(creature&&unit>=0){
   const pose=Sprites.units[unit]?.seq?.[7]?.[0]??1;
   Actors.fit(c,unit,pose,creature.x+creature.w/2,creature.y+creature.h/2,creature.w,creature.h)
  }
  button(c,ok,L('OK','ОК'));
  c.restore()
 }
 // Dialog::ArmyInfo has a 520 × 256 active area. Its origin includes the
 // faction and vertical offsets. Keep button and spell hit areas in place.
 function army(ctx,s){
  const c=ctx,stats=new Map(),traits=[],durations=[],effects=s.effects||[];
  let name='';
  // DrawMonsterStats emits a colon and two text runs per row. Use the
  // displayed values, including hero bonuses, remaining HP and ammunition.
  for(const run of s.lines||[]){
   const x=run.x-s.x,y=run.y-s.y,t=run.text.trim();
   if(!t||t===':')continue;
   if(x<266){
    if(y<90)name=t;
    else if(y<221)traits.push(t);
   }else if(y<184){
    const row=Math.round((y-39)/16);
    if(!stats.has(row))stats.set(row,['','']);
    const pair=stats.get(row),column=x<400?0:1;
    pair[column]+=(pair[column]?' ':'')+t
   }else if(/^\d+$/.test(t))durations.push({x:run.x,t})
  }
  const rows=[...stats.keys()].sort((a,b)=>a-b).map(i=>stats.get(i));
  const count=s.count>0?'× '+s.count:'';
  const undead=(s.id>=47&&s.id<=56)||s.id===59;
  const im=undead?art.necro:art.field;
  const gold=undead?'#e1d1ff':'#ffe3a4',accent=undead?'#93e4d0':'#edc789';
  c.save();c.translate(s.x,s.y);
  c.shadowBlur=0;c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  HeirsMap.royal(c,-22,-15,564,286);
  if(s.mirror)traits.unshift(L('Mirror image','Зеркальная копия'));
  let fs=13,body=wrap(c,traits.join(' '),263,fs);
  while(body.length>4&&fs>11)body=wrap(c,traits.join(' '),263,--fs);
  const leading=Math.min(fs+2.5,76/Math.max(1,body.length));
  const foot=253-body.length*leading,base=foot-(count?31:7);
  // The background covers the entire portrait, with a dark wash just
  // behind the lettering. Clip weapon trails before the first stat column.
  c.save();c.beginPath();c.rect(-17,-10,282,276);c.clip();
  if(im?.naturalWidth){
   const k=Math.max(282/im.naturalWidth,276/im.naturalHeight);
   const w=im.naturalWidth*k,h=im.naturalHeight*k;
   c.drawImage(im,124-w/2,128-h/2,w,h)
  }
  const wash=c.createLinearGradient(0,-10,0,266);
  wash.addColorStop(0,'#041023ef');wash.addColorStop(.1,'#061327bd');
  wash.addColorStop(.26,'#08152e19');wash.addColorStop(.5,'#09173312');
  wash.addColorStop((base+10)/276,'#060c20b0');wash.addColorStop(1,'#050d1cfc');
  c.fillStyle=wash;c.fillRect(-17,-10,282,276);
  const pose=s.pose??window.Sprites?.units?.[s.id]?.seq?.[7]?.[0]??1;
  if(s.mirror)c.globalAlpha=.63;
  Actors.fit(c,s.id,pose,124,(32+base)/2,262,base-32,!!s.flip);
  c.restore();
  caption(c,name||window.UnitNames?.[s.id]||'',124,13,258,21,gold,'bold');
  if(count){
   c.font='bold 17px Georgia,serif';
   const gap=Math.min(82,c.measureText(count).width/2+12);
   c.fillStyle=accent+'ae';
   for(const d of [-1,1])c.fillRect(124+d*gap,foot-15,d*(106-gap),.72);
   caption(c,count,124,foot-15,141,17,gold,'bold')
  }
  body.forEach((t,i)=>caption(c,t,124,foot+(i+.5)*leading,264,Math.min(fs,leading-.7),'#f3f2eb'));

  const seam=c.createLinearGradient(0,-10,0,266);
  seam.addColorStop(0,'#67492e');seam.addColorStop(.48,'#ffe1a1');seam.addColorStop(1,'#754c2a');
  c.fillStyle=seam;c.fillRect(264,-10,1.2,276);
  caption(c,L('Attributes','Характеристики'),399,13,241,17,gold,'bold');
  c.fillStyle=accent+'9e';c.fillRect(282,28,234,.75);
  const upgrade=[...(s.controls?.values()||[])].some(v=>v.key===10);
  const limit=effects.length?180:upgrade?185:s.withButtons?212:250;
  const step=Math.min(28,(limit-32)/Math.max(1,rows.length));
  const size=Math.min(14.5,step*.77);
  c.textBaseline='middle';
  for(let i=0;i<rows.length;i++){
   const [label,value]=rows[i],y=33+(i+.5)*step;
   c.font='bold '+size+'px Georgia,serif';
   const w=Math.min(120,c.measureText(value).width+2);
   c.fillStyle=gold;c.textAlign='right';c.fillText(value,516,y,w);
   c.font=size+'px Georgia,serif';c.textAlign='left';c.fillStyle='#e1ebf5';
   c.fillText(label,282,y,224-w);
   if(i+1<rows.length){c.fillStyle='#b3d2ef22';c.fillRect(282,y+step/2,234,.65)}
  }

  // DrawBattleStats reverses the draw order for a crowded row. Durations
  // follow the same order as the active spells. Untimed effects omit text.
  const timed=durations.length===effects.length;
  for(let i=0;i<effects.length;i++){
   const e=effects[i],x=e.x+e.w/2-s.x,y=e.y+e.h/2-s.y;
   let r=Math.min(15,e.w/2+1,e.h/2+1);
   for(const other of effects)if(other!==e)r=Math.min(r,Math.abs(other.x+other.w/2-s.x-x)/2-.6);
   r=Math.max(5,r);
   // The built-in Petrify is Spell::PETRIFY - 1 here and 101 in Sorcery.
   Sorcery.icon(c,e.id===71?101:e.id,x,y,r);
   const run=timed?durations[i]:durations.find(t=>!t.used&&Math.abs(t.x-e.x-e.w)<=13);
   if(run){
    run.used=true;
    const dx=x+(r>10?r*.68:0),dy=Math.min(213,y+r*.78);
    c.font='bold 11px Georgia,serif';c.textAlign='center';c.textBaseline='middle';
    c.lineJoin='round';c.lineWidth=3;c.strokeStyle='#051021';
    c.strokeText(run.t,dx,dy,2*r);c.fillStyle='#fff0c2';c.fillText(run.t,dx,dy,2*r)
   }
  }
  c.restore()
 }
 // Values are supplied by the current offer, including the hero's bonus.
 // Both skill illustrations retain the engine's full descriptions on click.
 function skillEffect(id,[rank,v,cost]){
  switch(id){
   case 1:return L('Rough terrain penalty −'+v+'%','Штраф за трудную местность −'+v+'%');
   case 2:return L('Ranged damage +'+v+'%\nNo penalty for shooting past obstacles.','Урон стрелков +'+v+'%\nСтрельба через препятствия без штрафа.');
   case 3:return L('Land movement +'+v+'%','Дальность хода по суше +'+v+'%');
   case 4:return L('Scouting radius +'+v,'Радиус обзора +'+v);
   case 5:return L('About '+v+'% of a weaker army may join.\nSurrender costs '+cost+'% of troop value.','До '+v+'% более слабого отряда могут присоединиться.\nЦена сдачи — '+cost+'% стоимости армии.');
   case 6:return L('Sea movement +'+v+'%','Дальность хода по морю +'+v+'%');
   case 7:return L('Army morale +'+v,'Боевой дух армии +'+v);
   case 8:return L('Learn spells up to level '+v,'Доступны заклинания до '+v+'-го уровня');
   case 9:return L('Daily mana recovery +'+v,'Восстановление маны за день +'+v);
   case 10:return L('Army luck +'+v,'Удача армии +'+v);
   case 11:return rank===3?L('Extra catapult shot. Each hit destroys a wall except fortified Knight walls.','Дополнительный выстрел. Каждый сносит стену, кроме укреплённых стен рыцаря.'):
    (rank===2?L('Extra catapult shot.\n','Дополнительный выстрел.\n'):'')+L('More accurate and damaging catapult shots.','Катапульта стреляет точнее и наносит больше урона.');
   case 12:return L(v+'% chance to learn an enemy spell cast in combat, up to level '+(rank+1)+'.','Шанс '+v+'% изучить применённое врагом заклинание до '+(rank+1)+'-го уровня.');
   case 13:return L('Raise '+v+'% of the fallen as skeletons.','После боя '+v+'% павших становятся скелетами.');
   case 14:return L('Gold per day +'+v,'Золото за день +'+v);
   default:return ''
  }
 }
 function promotion(c,panel,relics,regalia){
  const p=panel.promotion,choices=[...panel.glyphs.values()].filter(t=>t.kind==='secondary'||t.kind==='primary').sort((a,b)=>a.x-b.x);
  const hero=p.button,ok=[...panel.controls.values()].find(t=>t.key===1);
  const split=!!hero,cx=split?hero.x+hero.w/2:ok.x+ok.w/2,w=split?538:416,x=cx-w/2;
  const row=choices[0]?.y??ok.y-78;
  // Use the current hero's localized effects, including bonuses. Fit both
  // columns to the same size so neither choice gets more visual weight.
  let fs=14,lines=[],depth=0;
  if(split){
   do{
    lines=choices.map((g,i)=>wrap(c,skillEffect(g.id,p.effects[i]),221,fs));
    depth=Math.max(1,...lines.map(v=>v.length))*(fs+2);
    if(depth<=row-158||fs<=10.5)break;
    fs-=.5
   }while(true);
  }
  const action=split?hero.y+hero.h+10:ok.y+ok.h;
  const y=Math.max(11,Math.min(panel.y-3,row-depth-(split?179:134)));
  const bottom=Math.min(595,Math.max(panel.y+panel.h+3,action+27));
  const horizon=split?row-depth-48:row-24;
  c.save();c.fillStyle='#02071987';c.fillRect(0,0,960,600);
  HeirsMap.royal(c,x,y,w,bottom-y);
  const im=art.chronicle;
  c.save();c.beginPath();c.rect(x+4,y+4,w-8,horizon-y+5);c.clip();
  if(im.naturalWidth){
   const height=horizon-y+4;
   const scale=Math.max(w/im.naturalWidth,height/im.naturalHeight);
   c.drawImage(im,x,y+(height-im.naturalHeight*scale)*.42,im.naturalWidth*scale,im.naturalHeight*scale);
  }
  const shade=c.createLinearGradient(x,0,x+w,0);
  shade.addColorStop(0,'#09132270');shade.addColorStop(.28,'#081326e7');shade.addColorStop(.58,'#081326c9');shade.addColorStop(1,'#0e203200');
  c.fillStyle=shade;c.fillRect(x,y,w,horizon-y+11);
  const mist=c.createLinearGradient(0,horizon-32,0,horizon+9);
  mist.addColorStop(0,'#07152600');mist.addColorStop(1,'#071526');
  c.fillStyle=mist;c.fillRect(x,horizon-32,w,41);
  c.restore();
  const mid=(y+horizon)/2+2,diam=Math.max(24,Math.min(90,horizon-y-12)),px=x+24;
  c.fillStyle='#cf9b52';c.fillRect(px-1.5,mid-diam/2-1.5,diam+3,diam+3);
  HeirsMap.portrait(c,p,px,mid-diam/2,diam,diam);
  const mx=cx+5;
  caption(c,p.name+'  ·  '+L('Level ','Уровень ')+p.level,mx,mid-22,230,20,'#ffeab1','bold');
  caption(c,p.primary+'  +1',mx,mid+3,227,17,'#fff2cc');
  caption(c,L('Skills  ','Навыки  ')+p.used+' / '+p.capacity,mx,mid+24,220,12.5,'#e5f4ff');
  if(split){
   caption(c,L('Choose a skill','Выберите навык'),cx,horizon+18,245,16,'#ffde93','italic');
   c.fillStyle='#c497576c';
   for(const sx of [x+22,cx+96])c.fillRect(sx,horizon+18,w/2-118,.7);
   c.fillRect(cx,horizon+34,.65,hero.y-horizon-44)
  }
  for(let i=0;i<choices.length;i++){
   const g=choices[i],r=p.extend||0;
   const l=g.x-(i===0?r:0),u=g.w+r,m=l+u/2,gy=g.y+g.h/2,primary=g.kind==='primary';
   if(split){
    const description=lines[i]||[],t=lines[i]?.length||0;
    description.forEach((line,j)=>caption(c,line,m+(i?8:-8),row-9-depth/2+(j-(t-1)/2)*(fs+2),224,fs,'#f3efdf'))
   }
   const glow=c.createRadialGradient(m,gy,1,m,gy,u*.53);
   glow.addColorStop(0,'#224357');glow.addColorStop(1,'#091a2d');
   c.fillStyle=glow;c.fillRect(l,g.y,u,g.h);
   c.strokeStyle='#b78945';c.lineWidth=.85;c.strokeRect(l,g.y,u,g.h);
   const sheet=primary?regalia:relics,n=primary?4:6,id=primary?[8,13,14,9][g.id]:window.HeirsHero?.skillTile(g.id);
   const size=split?Math.min(60,g.h-6):g.h-7;
   c.save();c.globalCompositeOperation='lighten';
   if(sheet.naturalWidth&&Number.isInteger(id)){
    const a=sheet.naturalWidth/n,b=sheet.naturalHeight/n;
    c.drawImage(sheet,id%n*a+1,Math.floor(id/n)*b+1,a-2,b-2,split?l+4:m-size/2,gy-size/2,size,size)
   }
   c.restore();
   if(split){
    caption(c,window.HeirsHero?.skillName?.(g.id)||g.title,m+30,gy-9,u-75,16,'#ffe0a4','bold');
    caption(c,g.detail,m+30,gy+12,u-75,13,'#ffefd8')
   }else if(!primary){
    caption(c,g.title,l-65,gy,117,15,'#ffe2a4','bold');
    caption(c,g.detail,l+u+65,gy,117,14,'#ffefd8')
   }
  }
  if(hero){
   const size=Math.min(hero.w,hero.h);
   c.fillStyle='#19374a';c.beginPath();c.arc(cx,hero.y+size/2,size/2,0,2*Math.PI);c.fill();
   c.strokeStyle='#edc77b';c.stroke();HeirsMap.icon(c,0,cx-size/2+2,hero.y+2,size-4);
   caption(c,L('Hero','Герой'),cx,hero.y+size+8,54,10.5)
  }
  c.restore()
 }
 return{army,promotion,ready,prepareWeek,get waiting(){return waiting},get revision(){return revision},button,almanac,items};
})();
