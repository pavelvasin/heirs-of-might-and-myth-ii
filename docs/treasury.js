// Artwork shared by the inventory, adventure map, spoils and battle dialogs.
// Item indices are zero based here. The four editor entries have no item.
window.HeirsTreasury=(()=>{
 'use strict';
 const art=['treasures-0','treasures-1','treasures-2','treasures-3','endings','controls','elements'].map(n=>{
  const im=HeirsMedia.picture();im.src='art/'+n+'.webp';return im
 });
 const ready=Promise.all(art.map(im=>im.complete||new Promise(r=>{
  im.addEventListener('load',()=>r(true),{once:true});im.addEventListener('error',()=>r(false),{once:true})
 })));
 const gold='#f7cf7a',ivory='#fff1cb';
 function tile(id){
  if(!Number.isInteger(id)||id<0||id>103||(id>=82&&id<86))return -1;
  // The five elemental items occupy their own smaller page.
  if(id<50)return id;
  if(id<55)return 95+id-50;
  return id<82?id-5:id-9
 }
 function stamp(c,im,box,x,y,size){
  if(!im?.naturalWidth)return false;
  const [l,t,r,b]=box,s=size/Math.max(r-l,b-t),w=(r-l)*s,h=(b-t)*s;
  c.save();c.globalCompositeOperation='lighten';
  c.drawImage(im,l,t,r-l,b-t,x-w/2,y-h/2,w,h);c.restore();return true
 }
 function draw(c,id,x,y,size){
  const n=tile(id);if(n<0)return false;
  if(n>=95){
   const im=art[6],u=im.naturalWidth/3,v=im.naturalHeight/2,l=(n-95)%3*u,t=Math.floor((n-95)/3)*v;
   return stamp(c,im,[l+4,t+4,l+u-4,t+v-4],x,y,size)
  }
  const u=192*(n%5),v=192*Math.floor(n%25/5);
  return stamp(c,art[Math.floor(n/25)],[u+2,v+2,u+190,v+190],x,y,size)
 }
 function token(c,id,x,y,w){
  const r=w*.52;
  c.save();c.shadowColor='#110a04cc';c.shadowBlur=4;c.shadowOffsetY=2;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#4b3247');g.addColorStop(.87,'#151528');g.addColorStop(.9,'#ffe9a0');g.addColorStop(1,'#62370d');
  c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.restore();
  draw(c,id,x,y,.82*w)
 }
 // Handmade gutters between the icons are not on a uniform grid.
 const boxes=[
  [2,0,276,248],[284,0,511,247],[512,0,788,249],[790,0,1005,246],[1010,0,1254,248],
  [0,254,263,483],[251,258,502,483],[514,249,759,482],[760,250,998,482],[1006,250,1254,483],
  [5,483,237,718],[247,486,504,718],[508,483,734,725],[739,486,1001,711],[1006,485,1254,723],
  [0,730,240,954],[248,724,488,954],[496,730,750,956],[776,714,966,956],[968,728,1254,956],
  [0,961,242,1254],[241,960,477,1254],[477,958,714,1254],[714,957,988,1254],[990,958,1254,1254]
 ];
 function control(c,id,x,y,size){
  if(!art[5].naturalWidth)return;
  const scale=art[5].naturalWidth/1254;
  stamp(c,art[5],boxes[id].map(a=>a*scale),x,y,size)
 }
 function frame(c,x,y,w,h,pressed=false){
  const g=c.createLinearGradient(x,y,x,y+h);
  g.addColorStop(0,pressed?'#110f1f':'#23364d');g.addColorStop(1,pressed?'#534125':'#070f20');
  c.fillStyle=g;c.fillRect(x,y,w,h);
  c.lineWidth=.8;c.strokeStyle=pressed?gold:'#ac8043';c.strokeRect(x+.5,y+.5,w-1,h-1);
  c.lineWidth=.4;c.strokeStyle='#f4d59279';c.strokeRect(x+2,y+2,w-4,h-4)
 }
 function text(c,s,x,y,w,sz,color=ivory,align='center'){
  c.fillStyle=color;c.font='bold '+sz+'px Georgia,serif';c.textAlign=align;c.textBaseline='middle';
  c.fillText(s,x,y,w)
 }
 function commander(c,{x,y,w,h,id,title,detail}){
  const values=detail.split(',').map(Number);
  const [,,,,,,mana,maxMana,race,,captain,mask,pressed]=values;
  const labels=window.English?['Attack','Defense','Spell Power','Knowledge','Morale','Luck','Mana']:
    ['Атака','Защита','Сила магии','Знания','Боевой дух','Удача','Мана'];
  HeirsMap.royal(c,x,y,w,h);text(c,title,x+w/2,y+19,w-52,14,gold);
  frame(c,x+11,y+35,106,106);
  if(captain)HeirsMap.town(c,Math.log2(race),1,x+14,y+39,98,98);
  else HeirsMap.portrait(c,{id},x+14,y+38,100,100);
  for(let i=0;i<7;i++){
   const yy=y+43+14.6*i,val=i===6?mana+'/'+maxMana:(i>=4&&values[i]>0?'+':'')+values[i];
   text(c,labels[i],x+126,yy,76,10.9,ivory,'left');
   text(c,val,x+w-14,yy,i===6?62:31,11.7,i===6?'#8cdcff':gold,'right')
  }
  for(let i=0;i<4;i++){
   const bx=x+15+i*59,by=y+148,on=mask&(1<<i),down=pressed&(1<<i);
   c.save();c.globalAlpha=on?1:.38;frame(c,bx,by,43,48,down);
   control(c,i+5,bx+21.5,by+24+(down?2:0),36);c.restore()
  }
 }
 function paint(c,g){
  const {kind,x,y,w,h,id,detail}=g,cx=x+w/2,cy=y+h/2;
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  if(kind==='commander')commander(c,g);
  if(kind==='outcome'){
   const im=art[4],u=im.naturalWidth/2,v=im.naturalHeight/3;
   frame(c,x,y,w,h);
   if(u&&v)c.drawImage(im,id%2*u+3,Math.floor(id/2)*v+3,u-6,v-6,x+2,y+2,w-4,h-4)
  }
  if(kind==='option'){
   const off=id&32,pic=[0,1,off?9:2,3,4,22,15,17,16,20,19,23,12,11,13,10,14][id&31]??14;
   frame(c,x,y,w,h);if(off)c.globalAlpha=.53;
   control(c,pic,cx,cy,Math.min(w,h)*.84)
  }
  if(kind==='scroll'){
   frame(c,x,y,w,h);
   for(const down of [0,1])text(c,down?'▼':'▲',cx,down?y+h-8:y+8,w-3,10,gold);
   const height=Math.min(+detail,h-32);
   frame(c,x-1,y+Math.max(16,Math.min(id,h-height-16)),w+2,height,true)
  }
  if(kind==='trophy'){frame(c,x,y,w,h);draw(c,id-1,cx,cy,Math.min(w,h)*.9)}
  if(kind==='casualty'){
   frame(c,x,y,w,h-11);
   Actors.fit(c,id,window.Sprites?.units?.[id]?.seq?.[7]?.[0]??1,cx,y+(h-11)/2,w-6,h-15);
   text(c,detail,cx,y+h-5,w,11,gold)
  }
  c.restore()
 }
 return {draw,tile,token,paint,ready}
})();
