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
 const line={p,x:s.x,y:s.t+y0,w:x2-s.x,h:y1-y0+1,text:s.text,height:s.height,changes:new Int32Array(changes),k};
 strips.set(k,line);stats.captures++;
 if(strips.size>380)strips.delete(strips.keys().next().value)
}
function panel(a,p,x,y,w,h,bg){
 if(x<0||y<0||w<16||h<16||x+w>W||y+h>H)return;
 const k=[p,x,y,w,h].join('/');
 const surface=take(a,p,x,y,w,h);
 frames.set(k,{p,x,y,w,h,bg,surface,k,controls:new Map(),shades:new Map(),glyphs:new Map(),id:++stats.panels});
 if(frames.size>12)frames.delete(frames.keys().next().value)
}
const keys=window.English?['Cancel','OK','Accept','Decline','Learn','Trade','Yes','No','Exit','Dismiss','Upgrade','Restart','Min','Max','Keyboard']:['Отмена','ОК','Принять','Отклонить','Изучить','Обмен','Да','Нет','Выход','Распустить','Улучшить','Сначала','Мин','Макс','Клавиши'];
const texture=HeirsMedia.picture();texture.src='art/tracery.png';
function enclosing(p,x,y,w,h){
 return Array.from(frames.values()).reverse().find(s=>s.p===p&&s.x<=x&&s.y<=y&&s.x+s.w>=x+w&&s.y+s.h>=y+h)
}
function shade(a,p,x,y,w,h){
 const s=enclosing(p,x,y,w,h);
 if(!s||w<=0||h<=0)return;
 for(let i=0;i<h;i++){
  const row=p+(y+i)*W+x;
  s.surface.set(a.subarray(row,row+w),(y-s.y+i)*s.w+x-s.x)
 }
 s.shades.set(x+'/'+y,{x,y,w,h});s.id=++stats.panels
}
function control(a,p,x,y,w,h,key,on,pressed){
 const s=enclosing(p,x,y,w,h);
 if(!s||w<9||h<9)return;
 const k=Math.round(x/6)+'/'+Math.round(y/6);
 const sample=take(a,p,x,y,w,h);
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
 let end=p;while(end<p+256&&bytes[end])end++;
 const data=bytes.subarray(p,end),word=utf.decode(data);
 return word.includes('\ufffd')?(window.English?en:ru).decode(data):word
}
// A widget may be immediately covered by a child popup. Reuse the
// exact source sample, never a guessed position or a localized prompt.
function glyph(a,p,x,y,w,h,kind,id,title,detail){
 const s=enclosing(p,x,y,w,h);
 if(!s||w<8||h<8||id<0)return;
 s.glyphs.set(x+'/'+y,{x,y,w,h,kind:caption(a,kind),id,title:caption(a,title),detail:caption(a,detail),sample:take(a,p,x,y,w,h)});
 last=''
}
function intact(a,p,{x,y,w,h,sample}){
 for(let j=0;j<h;j++){
  const row=p+(y+j)*W+x;
  for(let i=0;i<w;i++)if(a[row+i]!==sample[j*w+i])return false
 }
 return true
}
function heraldry(active){
 for(const glyph of active){
  const {x,y,w,h,kind,id,title,detail}=glyph;
  let atlas=relics,cell,cols=6;
  switch(kind){
   case 'relic':cell=window.HeirsHero?.relicTile(id);break;
   case 'secondary':cell=window.HeirsHero?.skillTile(id);break;
   case 'resource':atlas=goods;cols=4;cell=id;break;
   case 'primary':atlas=regalia;cols=4;cell=[8,13,14,9][id];break;
   case 'luck':cell=32;break;
   case 'morale':atlas=regalia;cols=4;cell=5;break;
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
  }else if(kind==='spell')Sorcery.icon(ctx,id,cx,cy,side/2);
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
  if(kind==='luck'||kind==='morale'){
   ctx.font='bold 18px Georgia, serif';ctx.fillStyle=id?'#9ff2bd':'#ff8978';
   ctx.fillText(id?'+':'−',x+w-9,y+h-9,15)
  }
  stats.glyphs++;ctx.restore()
 }
}
function recruits(a,p,x,y,id,count,buy,ptr,choice,minimum){
 const s=enclosing(p,x,y,299,272);
 if(!s||s.w!==331||s.h!==304||id<0||id>=66)return;
 s.offer={x,y,id,count,buy,coin:Array.from(new Int32Array(a.buffer,ptr,21)),choice,minimum};
 last=''
}
function hirePanel(s){
 const {x,y,id,count,buy,coin,choice,minimum}=s.offer;
 if(!goods.naturalWidth||!window.Actors?.fit)return;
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
  const a=goods.width/4,b=goods.height/4;
  c.drawImage(goods,a*(i%4)+3,b*Math.floor(i/4)+3,a-6,b-6,x-r,y-r,r*2,r*2)
 };
 HeirsMap.royal(c,-16,-16,s.w,s.h);
 text(UnitNames[id],149,10,18,259,'#ffda92');
 plate(22,25,82,88);
 const seq=window.Sprites?.units?.[id]?.seq;
 Actors.fit(c,id,seq?.[7]?.[0]??0,63,69,76,79);
 text(L('Available','Доступно')+'   '+count,63,124,11,118);
 if(choice){text('‹',12,72,22,14);text('›',112,72,22,14)}
 text(L('Cost per creature','Цена за существо'),201,35,12,159,'#fee1ac');
 plate(131,47,144,70);
 const pay=[6,0,1,2,3,4,5].filter(i=>coin[i]);
 for(let j=0;j<pay.length;j++){
  const i=pay[j],cx=202+(j-(pay.length-1)/2)*65;
  icon(i,cx,71,19);text(coin[i],cx,99,13,61)
 }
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
 plate(18,233,96,25,buy>0);text(keys[1],66,246,12,80,buy?'#fff3cb':'#867b68');
 plate(185,233,96,25);text(keys[0],233,246,12,80);c.restore()
}

function decorate(a,p,s){
 ctx.save();
 for(const {x,y,w,h,key,on,pressed,sample} of s.controls.values()){
  let tested=0,match=0;
  for(let i=1;i<w;i+=4)for(let j=1;j<h;j+=4){
   tested++;if(a[p+(y+j)*W+x+i]===sample[j*w+i])match++
  }
  if(match<tested*.89)continue;
  ctx.fillStyle='#060e17';ctx.fillRect(x-5,y-1,w+6,h+6);
  if(texture.naturalWidth)ctx.drawImage(texture,x-1,y-1,w+2,h+2);
  ctx.fillStyle=pressed?'#a9803a88':!on?'#18212ae9':[0,3,7,9].includes(key)?'#76281855':'#14577565';
  ctx.fillRect(x+1,y+1,w-2,h-2);
  ctx.fillStyle=on?'#ffebbf':'#928a78';ctx.font=(key===14?10:13)+'px Georgia,serif';ctx.textBaseline='middle';
  ctx.textAlign='center';ctx.fillText(keys[key],x+w/2,y+h/2+(pressed?1.5:.5),w-12)
 }
 ctx.restore()
}

function verify(a,p,s){
 if(p!==s.p)return false;
 if(s.surface){
  let hit=0,count=0;
  for(let i=1;i<18;i++){
   const u=Math.floor(i*s.w/19),v=Math.floor(i*s.h/19);
   if(s.bg===2){
    for(const [r,t] of [[u,Math.floor(.32*s.h)],[u,Math.floor(.62*s.h)],[45,v],[s.w-45,v]]){
     count++;if(a[p+(s.y+t)*W+s.x+r]===s.surface[t*s.w+r])hit++
    }
    continue
   }
   for(const [r,t] of [[u,5],[u,s.h-6],[5,v],[s.w-6,v]]){
    count++;if(a[p+(s.y+t)*W+s.x+r]===s.surface[t*s.w+r])hit++
   }
  }
  return hit>count*(s.bg===2?.52:.73)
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
let anchor=0,clip=null,master=null;
function backdrop(a,p,w,h){
 if(w!==W||h!==H)return;
 anchor=p;master=a.slice(p,p+w*h);stats.base=master[0];
 mat.width=2*W;mat.height=2*H;
 cut.width=W;cut.height=H;clip=brush.createImageData(W,H)
}
function floor(a,p,w,h){
 if(!anchor)return;
 if(w!==W||h!==H||!dusk.naturalWidth){mat.hidden=true;return}
 let matches=0;
 for(let i=11;i<master.length;i+=1731)if(a[p+i]===master[i])matches++;
 stats.matches=matches;if(matches<36){mat.hidden=true;return}
 mat.hidden=false;
 const data=clip.data;
 for(let j=0;j<H;j++){
  for(let i=0,idx=W*j;i<W;i++,idx++){
   const id=master[idx];
   // Ignore isolated matching palette values within an opaque dialog.
   data[4*idx+3]=a[p+idx]===id&&((i>0&&a[p+idx-1]===id)||(i<W-1&&a[p+idx+1]===id))?255:0
  }
 }
 brush.putImageData(clip,0,0);
 mctx.globalCompositeOperation='source-over';mctx.drawImage(dusk,0,0,W*2,H*2);mctx.fillStyle='#0409185a';mctx.fillRect(0,0,W*2,H*2);
 mctx.globalCompositeOperation='destination-in';mctx.imageSmoothingEnabled=false;mctx.drawImage(cut,0,0,W*2,H*2)
}

function display(a,p,w,h,rx,ry,rw,rh,pal){
 try{
 ticks++;floor(a,p,w,h);
 lines=[];boxes=[];
 for(const [key,s] of strips){if(verify(a,p,s))lines.push(s);else strips.delete(key)}
 for(const [key,s] of frames){if(verify(a,p,s))boxes.push(s);else frames.delete(key)}
 const enabled=w===W&&h===H&&window.Gold?.pref?.hd!==false;
 const map=window.HeirsMap,combat=window.HeirsBattle?.active;
 const show=enabled&&boxes.length&&!window.HeirsCastle?.active&&!window.HeirsHero?.active&&!window.HeirsFolio?.active&&(!map?.active||!!map.dialog);
 if(!show){paper.hidden=true;last='';return}
 const stack=boxes.filter(s=>!(combat&&s.w===672&&s.h===512)&&s.w>64&&s.h>55&&s.w*s.h<.9*W*H);
 if(!stack.length){paper.hidden=true;last='';return}
 paint(a,p,pal,stack);
 }catch(e){paper.hidden=true;if(!stats.errors++)console.warn('Window lettering',e)}
}
function paint(a,p,pal,stack){
 const s=stack.at(-1),{x,y,w,h}=s;
 const words=lines.filter(v=>v.x>=x+7&&v.x+v.w<=x+w-5&&v.y>=y+6&&v.y+v.h<=y+h-4);
 let signature=s.id+'|'+words.map(v=>[v.text,v.x,v.y].join('/')).join('|');
 const active=[];
 for(const glyph of s.glyphs.values()){
  const visible=intact(a,p,glyph);
  // The sparse window sample below can miss a small occlusion of an icon.
  signature+=visible?'1':'0';
  if(visible)active.push(glyph)
 }
 for(let r=0;r<h;r+=5)for(let j=0;j<w;j+=5)signature+=String.fromCharCode(a[p+(y+r)*W+x+j]);
 if(signature===last&&!paper.hidden)return;
 last=signature;
 const scale=devicePixelRatio>=1.4?3:2;
 if(paper.width!==W*scale||paper.height!==H*scale){paper.width=W*scale;paper.height=H*scale}
 paper.hidden=false;ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,W,H);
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
  if(same<all*.68||v.text.length===1&&v.w<=3)continue;
  rows.push(v);
  for(let k=0;k<z.length;k+=3){
   const pos=z[k],at=(Math.floor(pos/W)-y)*w+(pos%W-x);
   curr[at]=z[k+2]
  }
 }
 for(let i=0;i<curr.length;i++)pixels[i*4+3]=curr[i]===s.surface[i]?255:0;
 mc.putImageData(data,0,0);
 window.HeirsMap.royal(ctx,x,y,w,h);
 underpaint(s);ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,x,y,w,h);ctx.globalCompositeOperation='source-over';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#010207';ctx.shadowBlur=1.6*scale;
 for(const v of rows){
  const size=Math.min(22,Math.max(9,v.height*1.13));
  ctx.font=size+'px Georgia, serif';
  ctx.fillStyle=v.y<y+42?'#ffe099':'#fff0cd';
  ctx.fillText(v.text,v.x+v.w/2,v.y+v.h*.55,v.w+.8)
 }
 ctx.shadowBlur=0;heraldry(active);decorate(a,p,s);if(s.offer)hirePanel(s);
 const city=window.HeirsCastle?.backdrop;
 if(!window.HeirsBattle?.active&&city?.width&&stack.some(v=>v.w===672&&v.h===512)&&s.w<672){
  ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(x,y,w,h);ctx.clip('evenodd');
  ctx.drawImage(city,0,0,W,H);ctx.fillStyle='#0405128a';ctx.fillRect(0,0,W,H);ctx.restore()
 }
 stats.repairs++
}
return{start,finish,panel,control,shade,backdrop,glyph,recruits,display,stats,get lines(){return lines},get boxes(){return boxes}};
})();
