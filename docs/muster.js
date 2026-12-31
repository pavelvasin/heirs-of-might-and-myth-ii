// Battle margins and status bar. Every canvas is transparent to pointer events.
// Drawing in native coordinates preserves the original hot zones and shortcuts.
window.Muster=(()=>{
'use strict';
const pictures=new Map();
const art=(name)=>{
 if(!pictures.has(name)){
  const image=HeirsMedia.picture();image.src='art/'+name+(['tracery','orchard','woodland'].includes(name)?'.png':'.webp');pictures.set(name,image);
 }
 return pictures.get(name);
};
const frame=art('tracery'),commands=art('commands'),scale=3;
let standards;
function prepareBanners(){
 standards=art('standards');
 return Promise.allSettled([standards.decode(),commands.decode()])
}
const messages=['',''];
function status(heap,ptr,len,upper){
 if(!heap){messages.fill('');return}
 const bytes=heap.subarray(ptr,ptr+len),raw=new TextDecoder().decode(bytes);
 messages[upper?0:1]=raw.includes('�')?new TextDecoder(window.English?'windows-1252':'windows-1251').decode(bytes):raw
}
let layer,toolbar,last='',lastBar='',mouseX=-1,mouseY=-1,held=false;
function point(ev){
 const r=document.getElementById('canvas')?.getBoundingClientRect();
 if(!r?.width)return;
 mouseX=(ev.clientX-r.left)/r.width;mouseY=(ev.clientY-r.top)/r.height;
 held=!!ev.buttons;
}
for(const ev of ['pointermove','pointerdown','pointerup'])window.addEventListener(ev,point,{passive:true});
function canvas(id,z){
 const el=document.createElement('canvas');el.id=id;
 el.style.cssText='display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:'+z;
 document.getElementById('glass').before(el);return el;
}
function prepare(el,w,h){
 HeirsMedia.wake(el,w*scale,h*scale);
 el.style.display='block';
 const c=el.getContext('2d');c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 c.textAlign='center';c.textBaseline='middle';c.imageSmoothingQuality='high';return c;
}
function hide(){
 if(layer){layer.style.display='none';HeirsMedia.rest(layer)}
 if(toolbar){toolbar.style.display='none';HeirsMedia.rest(toolbar)}
 last=lastBar='';
}
const words=(en,ru)=>window.English===false?ru:en;
function type(c,str,x,y,size,color,max=220,weight='normal'){
 c.font=weight+' '+size+'px Georgia, "Times New Roman", serif';c.fillStyle=color;
 c.shadowColor='#070405';c.shadowBlur=3;c.shadowOffsetY=2;c.fillText(str,x,y,max);
 c.shadowBlur=c.shadowOffsetY=0;
}
function gradient(c,y,h,stops){
 const g=c.createLinearGradient(0,y,0,y+h);
 stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
}
function gold(c,x,y,w,h,active=false){
 c.strokeStyle=gradient(c,y,h,active?['#fff4ac','#f1a34b','#ffd887']:['#ebcb93','#87613a','#cfb080']);
 c.lineWidth=active?1.15:.65;c.strokeRect(x+.4,y+.4,w-.8,h-.8);
}
// Nine-slice the engraving so that corner gems keep their proportions.
function relief(c,x,y,w,h,edge,focus=false){
 c.fillStyle='#0e121b';c.fillRect(x,y,w,h);
 if(frame.naturalWidth){
  const sw=frame.width,sh=frame.height,p=Math.floor(sh*.26);
  const e=Math.min(edge,w*.35,h*.45),dx=[x,x+e,x+w-e,x+w],dy=[y,y+e,y+h-e,y+h];
  const sx=[0,p,sw-p,sw],sy=[0,p,sh-p,sh];
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){
   if(edge>30&&i===1&&j===1)continue;
   c.drawImage(frame,sx[i],sy[j],sx[i+1]-sx[i],sy[j+1]-sy[j],dx[i],dy[j],dx[i+1]-dx[i],dy[j+1]-dy[j]);
  }
 }
 if(focus){c.fillStyle='#f9b95536';c.fillRect(x+1,y+1,w-2,h-2)}
 gold(c,x,y,w,h,focus);
}
function jewel(c,x,y,r,color){
 c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle=color;c.fillRect(-r,-r,r*2,r*2);
 c.lineWidth=.65;c.strokeStyle='#eac98e';c.strokeRect(-r,-r,r*2,r*2);c.restore();
}
function rule(c,x,y,r,col){
 const g=c.createLinearGradient(x-r,y,x+r,y);g.addColorStop(0,'#91663500');g.addColorStop(.5,'#eecb91');g.addColorStop(1,'#91663500');
 c.fillStyle=g;c.fillRect(x-r,y-.45,2*r,.9);jewel(c,x,y,2.5,col);
}
// Atlas cut lines lie in uninterrupted cloth. Preserve the aspect of the
// heraldry and the painted weapons, stretching only the quiet brocade.
function standard(c,side,l,width,h,rows){
 const head=Math.min(width*242/510,h*.145),naturalFoot=width*571/510;
 const foot=Math.min(naturalFoot,h*.33,Math.max(naturalFoot*.82,h-head-42-rows*50));
 c.fillStyle=side?'#3d0917':'#071732';c.fillRect(l,0,width,h);
 if(standards.naturalWidth){
  const sw=standards.naturalWidth/2,sy=standards.naturalHeight/1536;
  // With many stacks, trim the trailing folds instead of squashing the armour.
  const src=[0,242,965,965+571*foot/naturalFoot],dst=[0,head,h-foot,h];
  for(let i=0;i<3;i++){
   c.drawImage(standards,sw*side+1,src[i]*sy,sw-2,(src[i+1]-src[i])*sy,
    l,dst[i],width,dst[i+1]-dst[i]+(i===2?0:.4))
  }
 }
 return {head,foot};
}
function glyph(c,id,x,y,size){
 if(!commands.naturalWidth)return;
 const sx=[0,308,621,934,1247],sy=[0,308,627,926,1261],i=id%4,j=id>>2;
 c.drawImage(commands,sx[i],sy[j],sx[i+1]-sx[i],sy[j+1]-sy[j],x-size/2,y-size/2,size,size);
}
const creatureName=a=>window.UnitNames?.[a.id]||a.name||'';
const sideName=side=>words(['Attackers','Defenders'],['Атакующие','Защитники'])[side];
function unit(c,a,x,y,w,h,side){
 const pose=window.Sprites?.units?.[a.id]?.seq?.[7]?.[0]??1;
 if(w<=0||h<=0)return;
 c.save();c.translate(x,y);c.scale(w*.54,h*.54);
 const halo=c.createRadialGradient(0,0,0,0,0,1);
 halo.addColorStop(0,'#fff4c95a');halo.addColorStop(1,'#f4dd9f00');
 c.fillStyle=halo;c.fillRect(-1,-1,2,2);c.restore();
 const actors=window.Actors;
 if(!actors?.bounds||!actors.draw)return actors?.fit(c,a.id,pose,x,y,w,h,!!side);
 // Size the actual standing pose rather than the entire movement envelope.
 const box=actors.bounds(a.id,pose,0,0,1,!!side);
 const k=Math.min((w-1)/(box.right-box.left),(h-2)/(box.bottom-box.top));
 if(k>0&&Number.isFinite(k))actors.draw(c,a.id,pose,x-k*(box.right+box.left)/2,y-k*(box.bottom+box.top)/2,k,!!side);
}
function band(c,x,y,w,h,side,active,pointed){
 const accent=side?'#c4573c':'#428ec6',middle=x+w/2;
 const wash=c.createLinearGradient(x,0,x+w,0);
 wash.addColorStop(0,'#04071300');wash.addColorStop(.12,'#030711ae');
 wash.addColorStop(.5,active?'#78411599':pointed?'#275e74b0':'#0609135e');
 wash.addColorStop(.88,'#030711ae');wash.addColorStop(1,'#03071100');
 c.fillStyle=wash;c.fillRect(x,y,w,h);
 if(active||pointed){
  const trim=active?'#ffcd6d':'#b1eddc';
  const light=c.createRadialGradient(middle,y+h*.46,0,middle,y+h*.46,w*.62);
  light.addColorStop(0,active?'#ffbd635e':'#71c5e13d');light.addColorStop(1,'#ffcd6500');
  c.fillStyle=light;c.fillRect(x,y,w,h);
  c.save();c.translate(x,y);
  const bevel=Math.min(6,h*.22);
  c.beginPath();c.moveTo(bevel,0);c.lineTo(w-bevel,0);c.lineTo(w,bevel);
  c.lineTo(w,h-bevel);c.lineTo(w-bevel,h);c.lineTo(bevel,h);c.lineTo(0,h-bevel);
  c.lineTo(0,bevel);c.closePath();c.lineWidth=active?1.4:.95;c.strokeStyle=trim;
  c.shadowColor=trim;c.shadowBlur=active?8:4;c.stroke();
  if(active){
   for(const flip of [0,1]){
    c.save();c.translate(flip?w:0,h/2);c.scale(flip?-1:1,1);
    c.beginPath();c.moveTo(-2,-5);c.lineTo(4,0);c.lineTo(-2,5);c.closePath();
    c.fillStyle='#ffe5a1';c.fill();c.restore()
   }
  }
  c.restore()
 }else{
  c.save();c.globalAlpha=.74;rule(c,middle,y+h+1,w*.46,accent);c.restore()
 }
}
function roster(c,side,l,width,h,col){
 const {head,foot}=standard(c,side,l,width,h,col.length);
 const cx=l+width/2,span=width*.793,first=head+33;
 type(c,sideName(side),cx,head+9,Math.min(14,width*.1),'#fff1c4',span,'bold');
 rule(c,cx,head+23,span*.49,side?'#bc3f33':'#358bca');
 if(!col.length)return;
 const room=h-foot-first-3,step=Math.min(col.length===1?150:134,room/col.length);
 const start=first+(room-col.length*step)*.45;
 col.forEach((a,i)=>{
  // The engine marks the current stack with 32 and a previewed stack with 16.
  // Bit 256 is a spell pose on a target, not a transfer of control.
  const active=!!(a.flags&32),pointed=!active&&!!(a.flags&16);
  const gap=Math.min(7,step*.08),top=start+step*i,ch=step-gap,left=cx-span/2;
  const compact=ch<44,ink=active?'#fff7d9':'#f7eccc',count=String(a.count);
  band(c,left,top,span,ch,side,active,pointed);
  c.save();c.beginPath();c.rect(left,top,span,ch);c.clip();
  if(compact){
   const imageW=Math.min(span*.28,ch);
   const right=left+imageW+(span-imageW)*.5;
   unit(c,a,left+imageW/2+1,top+ch/2,imageW,ch-4,side);
   type(c,creatureName(a),right,top+ch*.28,Math.min(10.5,ch*.36),ink,span-imageW-6);
   type(c,count,right,top+ch*.72,Math.min(14,ch*.42),'#fff5d7',span-imageW-6,'bold');
  }else{
   const font=Math.min(13.4,span*.115,Math.max(10.5,ch*.21)),labelH=font+7,centerY=top+(ch-labelH)*.5+2;
   const large=ch>105,wide=count.length>3;
   if(large){
    unit(c,a,cx,top+ch*.32,span*.84,ch*.56,side);
    type(c,count,cx,top+ch*.715,22,'#fff5d7',span-16,'bold');
   }else{
    const imageW=span*(wide?.47:.56);
    unit(c,a,left+imageW*.5+3,centerY,imageW,ch-labelH-2,side);
    type(c,count,left+imageW+(span-imageW)*.46,centerY,Math.min(23,ch*.35),'#fff5d7',span-imageW-8,'bold')
   }
   type(c,creatureName(a),cx,top+ch-labelH*.52,font,ink,span-10,active?'bold':'normal');
  }
  c.restore();
 });
}
function heading(c,x,y,w,columns){
 const middle=x+w/2,t=(y-5)/2,depth=Math.min(1,(y-6)/49);
 const current=columns.flat().find(a=>a.flags&32);
 c.save();c.translate(middle,t);c.scale(1,depth);
 for(let side=0;side<2;side++){
  const d=side?1:-1,army=columns[side],total=army.reduce((n,a)=>n+a.count,0);
  const cx=d*(w/2-83),tint=side?'#ffae87':'#9ed1ff';
  type(c,words('Army size','Всего бойцов'),cx,-9,11.5,tint,140);
  type(c,String(total),cx,9,18.5,'#fff1ca',130,'bold');
  rule(c,d*(w/2-175),0,35,side?'#bd4b39':'#3989ac');
 }
 if(current){
  const right=!!(current.flags&512);
  type(c,words(right?'Defenders’ turn':'Attackers’ turn',right?'Ход защитников':'Ход атакующих'),0,-10,12.5,
   right?'#ffb698':'#b5ddff',195,'bold');
  type(c,creatureName(current)+'  × '+current.count,0,10,18.2,'#fff1c4',233,'bold')
 }else glyph(c,8,0,0,39);
 c.restore()
}
function shortcuts(c,x,y,w,h){
 if(h<22)return;
 const compact=h<38,mid=y+h*.51;
 const list=[
  [8,'A',words('Auto','Автобой')],
  [9,'O',words('Options','Опции')],
  [4,'C',words('Spell','Магия')],
  [2,words('Space','Пробел'),words('Skip','Пропуск')]
 ];
 for(const [i,[id,key,name]] of list.entries()){
  const cx=x+w*(i+.5)/4,keyW=key.length>1?41:18,keyH=compact?13:18;
  glyph(c,id,cx-52,mid,Math.min(h*.62,24));
  type(c,name,cx-9,mid+.2,compact?10.5:12.2,'#f8e9c8',55);
  const keyX=cx+(key.length>1?43:36);
  c.beginPath();c.roundRect(keyX-keyW/2,mid-keyH/2,keyW,keyH,3.1);
  c.fillStyle='#0c0c14';c.fill();c.strokeStyle='#bc9665';c.lineWidth=.75;c.stroke();
  type(c,key,keyX,mid+.25,compact?9.6:10.7,'#f6d395',keyW-4,'bold');
  if(i<3)jewel(c,cx+w/8,mid,1.7,'#91623b')
 }
}
function drawSides(field,w,h){
 const {x,y,width:fw}=field,fh=h-2*y;
 const alive=new Map();
 for(const a of field.actors)if(a.count&&!(a.flags&128))alive.set(a.uid,a);
 const order=[...alive.values()].sort((a,b)=>a.uid-b.uid);
 const sig=[window.English,window.Actors?.loaded,standards.naturalWidth,commands.naturalWidth,frame.naturalWidth,w,h,x,y,fw,fh,
  ...order.flatMap(a=>[a.uid,a.id,a.count,a.flags&560])].join('/');
 if(last===sig)return;last=sig;
 layer||=canvas('muster',2);const c=prepare(layer,w,h);
 c.save();c.beginPath();c.rect(0,0,w,h);c.rect(x,y,fw,fh);c.clip('evenodd');
 c.fillStyle=gradient(c,0,h,['#112338','#080e19','#0a101d']);c.fillRect(0,0,w,h);
 relief(c,x-5,0,fw+10,y-4,26);
 relief(c,x-5,y+fh+4,fw+10,h-y-fh-4,26);
 relief(c,x-5,y-5,fw+10,fh+10,36);gold(c,x-2,y-2,fw+4,fh+4,true);
 const columns=[[],[]];
 for(const a of order)columns[(a.flags&512)?1:0].push(a);
 roster(c,0,0,x-5,h,columns[0]);
 roster(c,1,x+fw+5,w-x-fw-5,h,columns[1]);
 heading(c,x,y,fw,columns);
 shortcuts(c,x,y+fh+5,fw,h-y-fh-5);
 c.restore();
}
let logged=[];
function drawCommands(field,w,h,mem,ptr){
 const {x,y,width:fw,height:fh}=field,top=y+fh;
 if(h-y-top!==37||fw!==640||!mem||!ptr){if(toolbar){toolbar.style.display='none';HeirsMedia.rest(toolbar)}lastBar='';return}
 const X=mouseX*w,Y=mouseY*h,inBar=Y>=top&&Y<top+37&&X>=x&&X<x+fw;
 let hover=!inBar?0:X<x+49?Y<top+18?1:2:X>=x+fw-49?3:4;
 let stamp=0;
 // The engine can draw dialogs without producing a new battle scene.
 // A dialog covering either rectangle takes precedence over the skin.
 const boxes=(window.HeirsInk?.boxes||[]).filter(r=>r.w<fw+20&&r.x+r.w>x&&r.x<x+fw);
 const open=window.Muster.logOpen,cuts=boxes.filter(r=>r.y<top+37&&r.y+r.h>(open?top-130:top));
 const covered=(i,j)=>cuts.some(r=>i>=r.x&&i<r.x+r.w&&j>=r.y&&j<r.y+r.h);
 // Orders are issued only for a live battle scene. Respect overlapping
 // dialogs using their geometry, independent of the native toolbar artwork.
 const bar=!cuts.some(r=>r.x<=x&&r.x+r.w>=x+fw&&r.y<=top&&r.y+r.h>=top+37);
 if(open&&X>=x+612&&X<x+634){
  if(Y>=top-124&&Y<top-103)hover=5;
  if(Y>=top-27&&Y<top-6)hover=6;
 }
 const t=open?top-130:top;
 const lines=window.HeirsInk?.lines||window.Ink?.lines||[];
 let wordsHere=lines.filter(l=>l.text?.trim()&&l.y>=t&&l.y<top+37&&l.x>=x+8&&l.x<x+fw-10&&
   (l.y<top?Math.abs(l.x-(x+16))<8:Math.abs(l.x+l.w/2-x-fw/2)<8));
 // Fallback for status lines rendered before text interception was initialized.
 // Sweep grayscale glyphs only.
 if(bar)for(let j=t+2;j<top+36;j++){
  if(j<top&&j>=top-10)continue;
  const p=ptr+j*w+x;
  for(let i=50;i<590;i+=3){
   if(cuts.length&&covered(x+i,j))continue;
   const a=mem[p+i];if(a>=10&&a<=26)stamp=Math.imul(stamp^((j<<12)+i),16777619);
  }
 }
 // A window hides a part of the log, and the engine cannot add a line meanwhile.
 if(cuts.length)wordsHere=wordsHere.filter(l=>l.y>=top).concat(logged);
 else logged=wordsHere.filter(l=>l.y<top);
 const sig=[w,h,x,top,bar,open,cuts.map(r=>[r.x,r.y,r.w,r.h]).join(),stamp,commands.naturalWidth,frame.naturalWidth,hover,held,window.English,...messages,...wordsHere.flatMap(l=>[l.x,l.y,l.text])].join('/');
 if(sig===lastBar)return;lastBar=sig;
 toolbar||=canvas('muster-orders',4);
 const c=prepare(toolbar,w,h);
 if(!bar&&!cuts.length)return;
 const cx=x+fw/2,ink='#f7e7c2';
 function button(id,l,b,bw,bh,label,sz){
  const hot=id===hover,down=hot&&held,dy=down?1:0;
  const colors=id===3?['#893728','#4e1b18','#7b2921']:id===1?
   ['#325584','#192b48','#23406b']:['#21555c','#0c2c35','#174047'];
  c.fillStyle=gradient(c,b,bh,hot?(down?['#381f17','#694b25','#4b2b20']:['#a57540','#573318','#926336']):colors);
  c.fillRect(l,b,bw,bh);gold(c,l,b,bw,bh,hot);
  const ink=hot?'#fffcda':'#ffebc5';
  if(id===3){
   // The whole 49 × 37 box skips. The arrow and legend have no listeners.
   c.save();c.translate(l+bw/2,b+10+dy);
   c.lineWidth=2;c.lineCap='round';c.lineJoin='round';c.strokeStyle=ink;
   for(const u of [-6,0]){
    c.beginPath();c.moveTo(u,-4);c.lineTo(u+5,0);c.lineTo(u,4);c.stroke()
   }
   c.restore();
   type(c,label,l+bw/2,b+25+dy,sz,ink,bw-5,'bold');
  }else if(id<3){
   glyph(c,id===1?8:9,l+8,b+bh/2+dy,12);
   type(c,label,l+31,b+bh/2+dy+.35,sz,ink,bw-18,'bold');
  }else type(c,label,l+bw/2,b+bh/2+dy+.35,sz,ink,bw-6);
 }
 function row(y0,hh,log){
  const left=x+(log?16:78),right=x+(log?607:562);
  const entries=wordsHere.filter(l=>l.y>=y0-1&&l.y<y0+hh-1);
  const full=!log&&messages[y0===top?0:1];
  if(full){
   c.save();c.textAlign='center';
   type(c,full,cx,y0+hh*.52,full.length>76?11.2:12.6,ink,fw-154);
   c.restore()
  }else if(entries.length){
   c.save();c.textAlign=log?'left':'center';
   for(const line of entries)type(c,line.text,log?left+4:cx,y0+hh*.52,log?12:12.6,ink,right-left-7);
   c.restore();
  }else{
   c.fillStyle=ink;
   for(let j=y0;j<y0+hh;j++)for(let i=left;i<right;i++){
    const color=mem[ptr+j*w+i];
    if(color>=10&&color<=26){c.globalAlpha=(31-color)/21;c.fillRect(i,j,1,1)}
   }
   c.globalAlpha=1;
  }
 }
 if(open){
  relief(c,x,t,fw,130,29);for(let i=0;i<6;i++)row(t+16+17*i,17,true);
  button(5,x+612,t+6,22,21,'▲',10);button(6,x+612,top-27,22,21,'▼',10);
  c.fillStyle='#bd9b6288';c.fillRect(x+622,t+27,1,76);
 }
 relief(c,x+48,top,fw-96,37,16,hover===4);
 glyph(c,1,x+64,top+18.5,21);
 c.save();c.translate(x+fw-64,top+18.5);if(open)c.scale(1,-1);
 c.beginPath();c.moveTo(-4.5,1.5);c.lineTo(0,-2);c.lineTo(4.5,1.5);
 c.lineWidth=1.4;c.strokeStyle=hover===4?'#fff8cf':'#d9b883';c.stroke();c.restore();
 row(top,20,false);row(top+20,17,false);
 button(1,x,top,49,18,words('Auto','Авто'),11.8);
 button(2,x,top+18,49,19,words('Options','Опции'),10.4);
 button(3,x+fw-49,top,49,37,words('Skip','Пропуск'),12.4);
 for(const r of cuts)c.clearRect(r.x,r.y,r.w,r.h);
 if(!bar)c.clearRect(x,top,fw,37)
}
function show(field,w,h,mem,ptr){
 if(!standards)prepareBanners();
 if(!field||!window.Gold?.pref.hd||field.x<122||field.y<30||w-field.x-field.width<122)return hide();
 drawSides(field,w,h);drawCommands(field,w,h,mem,ptr);
}
// Actors requests this once per battle, never for summoned reinforcements.
function prepareBattle(){
 window.HeirsStats?.event('battle');
 return prepareBanners()
}
return {show,hide,prepare:prepareBattle,status,logOpen:false};
})();
