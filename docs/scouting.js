// The game already decided which facts this player can see. Numerical
// strengths never cross this bridge for a limited scouting report.
window.HeirsScout=(()=>{
 'use strict';
 const utf=new TextDecoder(),legacy=new TextDecoder(window.English?'windows-1252':'windows-1251');
 const read=(a,p)=>{
  let end=p;while(end<a.length&&a[end])end++;
  const bytes=a.subarray(p,end),s=utf.decode(bytes);return s.includes('\ufffd')?legacy.decode(bytes):s
 };
 const iris=document.createElement('canvas'),c=iris.getContext('2d');
 iris.id='scouting';iris.hidden=true;iris.setAttribute('role','tooltip');
 iris.style.cssText='position:absolute;z-index:6;pointer-events:none;filter:drop-shadow(0 5px 9px #010411ab)';
 document.getElementById('table').append(iris);
 const colors=['#2872ef','#1fa452','#c12e31','#f6c332','#df6b26','#8d3baf'];
 const colorsText=['#a8ddff','#b9ffba','#ffad9e','#ffe082','#ffc08b','#e0b2ff'];
 const cream='#fff1cd',gold='#ffdb89';
 const clamp=(v,l,r)=>Math.max(l,Math.min(v,r));
 let state;
 function begin(kind,px,py,x,y,a,p,id,race,side){
  const map=window.HeirsMap;
  if(!map?.active||map.dialog||!window.Gold?.pref?.hd||window.HeirsHero?.active||window.HeirsCastle?.active||window.HeirsBattle?.active)return false;
  const m=map.scene;
  if(!m)return false;
  const ax=m.left+m.width/2,ay=m.top+m.height/2;
  if(x>=m.left&&x<m.left+m.width&&y>=m.top&&y<m.top+m.height){
   x=ax+(x-ax)*m.zoom;y=ay+(y-ay)*m.zoom
  }
  state={kind,px,py,x,y,name:read(a,p),id,type:clamp(Math.round(Math.log2(race||1)),0,5),side,body:'',troops:[]};
  return true
 }
 function frame(w,h){
  const {x,y,px,py}=state,m=HeirsMap.scene;
  const scale=devicePixelRatio>=1.4?3:2;
  const fixed=px>0&&py>0;
  const left=clamp(fixed?px-w:x+w+24<m.left+m.width?x+20:x-20-w,6,m.w-w-6);
  const top=clamp(fixed?py:y-h/2,8,m.h-h-8);
  iris.width=w*scale;iris.height=h*scale;
  Object.assign(iris.style,{left:left*100/m.w+'%',top:top*100/m.h+'%'});
  // The engine stylesheet otherwise stretches every canvas to the full table.
  iris.style.setProperty('width',w*100/m.w+'%','important');
  iris.style.setProperty('height',h*100/m.h+'%','important');
  c.scale(scale,scale);HeirsMap.royal(c,0,0,w,h);
  c.textAlign='center';c.textBaseline='middle'
 }
 function text(str,x,y,size,tint=cream,width=160,weight=''){
  c.font=weight+' '+size+'px Georgia,serif';c.fillStyle=tint;c.fillText(str,x,y,width)
 }
 function rule(x,y,r){
  const g=c.createLinearGradient(x-r,y,x+r,y);
  g.addColorStop(0,'#dbac5500');g.addColorStop(.5,'#ffd991');g.addColorStop(1,'#dbac5500');
  c.fillStyle=g;c.fillRect(x-r,y,r*2,.65);c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillRect(-1.5,-1.5,3,3);c.restore()
 }
 function site(){
  const paragraphs=state.body.trim().split(/\n+/).map(p=>p.trim()).filter(Boolean);
  const title=paragraphs.shift()||'',lines=[];
  c.font='12px Georgia,serif';
  for(const part of paragraphs){
   let line='';
   for(const word of part.split(/\s+/)){
    const s=line?line+' '+word:word;
    if(line&&c.measureText(s).width>212){lines.push(line);line=word}
    else line=s
   }
   if(line)lines.push(line)
  }
  const unit=state.id-1,portrait=unit>=0&&unit<Actors.count?84:0;
  const w=clamp(Math.ceil(Math.max(c.measureText(title).width*1.3,...lines.map(s=>c.measureText(s).width)))+48,portrait?202:164,264);
  const dy=Math.min(15,504/Math.max(1,lines.length));
  const h=lines.length?Math.ceil(58+dy*lines.length):53;
  frame(w,h+portrait);
  if(portrait){
   const pose=Sprites.units[unit]?.seq?.[7]?.[0]??1;
   Actors.fit(c,unit,pose,w/2,50,w-50,78);
   c.translate(0,portrait)
  }
  text(title,w/2,lines.length?22:h/2,15,gold,w-44,'bold');
  if(lines.length)rule(w/2,35,w*.35);
  lines.forEach((s,i)=>text(s,w/2,47+i*dy,Math.min(12,dy*.86),cream,w-27))
 }
 function report(){
  const {id,kind,type,side,name,troops,stats:d,unknown}=state;
  const town=kind===2,wide=troops.length>=4,w=wide?316:256,mid=w/2;
  const base=d?160:town?115:99,rowHeight=troops.length?79:39;
  frame(w,base+rowHeight);
  text(name+(d?.level?tr('  ·  Level ','  ·  Ур. ')+d.level:''),mid,19,15,gold,w-52,'bold');
  const cx=d?53:mid,cy=d?69:60,size=d?65:54;
  if(town)HeirsMap.keep(c,type,id,cx-29,cy-29,58);
  else if(id){
   c.save();c.beginPath();c.arc(cx,cy,size/2,0,Math.PI*2);c.clip();
   HeirsMap.portrait(c,{id},cx-size/2,cy-size/2,size,size);
   c.restore();c.strokeStyle=colorsText[side]||gold;c.lineWidth=1.2;c.stroke()
  }else HeirsMap.icon(c,0,cx-23,cy-23,46);
  if(side>=0){
   if(d)HeirsMap.flag(c,cx+12,cy+42,.61,colors[side],0);
   else for(const dir of [-1,1])HeirsMap.flag(c,cx+dir*36,cy+17,.72,colors[side],0,dir)
  }
  if(town)text(tr('Defenders','Защитники'),mid,100,12,colorsText[side]||gold);
  if(d){
   const pairs=[[tr('Attack','Атака'),d.attack],[tr('Defense','Защита'),d.defense],[tr('Spell power','Сила магии'),d.power],[tr('Knowledge','Знания'),d.knowledge],[tr('Spell points','Мана'),d.mana+'/'+d.maxMana]];
   if(d.level)pairs.push([tr('Movement','Ход'),d.move+'/'+d.maxMove]);
   pairs.forEach(([k,v],i)=>{
    c.textAlign='left';text(k,99,44+14*i,11.5,'#d1dfee',w-180);
    c.textAlign='right';text(v,w-20,44+14*i,11.5,cream,68)
   });
   c.textAlign='center';
   const sign=n=>n>0?'+'+n:n;
   text(tr('Morale  ','Боевой дух  ')+(d.undead?'—':sign(d.morale)),w*.28,140,11.5,d.undead?'#8a9bb7':cream,105);
   text(tr('Luck  ','Удача  ')+sign(d.luck),w*.72,140,11.5,cream,105)
  }
  rule(mid,base-4,w*.43);
  if(!troops.length)text(unknown?tr('Unknown','Неизвестно'):tr('None','Нет'),mid,base+12,12);
  const unitWidth=Math.min(78,(w-28)/troops.length);
  troops.forEach(([unit,count],i)=>{
   const x=mid+(i-(troops.length-1)/2)*unitWidth;
   const pose=window.Sprites.units[unit]?.seq?.[7]?.[0]??1;
   if(!Actors.fit(c,unit,pose,x,base+23,unitWidth-6,46))text(UnitNames[unit],x,base+23,11,cream,unitWidth-4);
   text(count,x,base+56,11.6,gold,unitWidth-4)
  })
 }
 function close(){iris.hidden=true;state=null}
 window.addEventListener('blur',close);
 return{begin,close,get active(){return !iris.hidden},add:(a,p)=>{state.body+=read(a,p)},stack:(unit,a,p)=>state.troops.push([unit,read(a,p)]),
  unknown:()=>{state.unknown=true},
  details(level,attack,defense,power,knowledge,mana,maxMana,move,maxMove,luck,morale,undead){
   state.stats={level,attack,defense,power,knowledge,mana,maxMana,move,maxMove,luck,morale,undead}
  },
  show(){
   if(!state)return;
   if(state.kind)report();else site();
   iris.setAttribute('aria-label',state.body||[state.name,...state.troops.map(([n,v])=>UnitNames[n]+' '+v)].join(', '));
   iris.hidden=false
  }
 }
})();
