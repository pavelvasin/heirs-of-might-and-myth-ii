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
const frame=art('tracery'),scale=3;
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
 if(el.width!==w*scale||el.height!==h*scale){el.width=w*scale;el.height=h*scale}
 el.style.display='block';
 const c=el.getContext('2d');c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 c.textAlign='center';c.textBaseline='middle';c.imageSmoothingQuality='high';return c;
}
function hide(){
 if(layer)layer.style.display='none';if(toolbar)toolbar.style.display='none';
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
function drawSides(field,w,h){
 const {x,y,width:fw}=field,fh=h-2*y;
 const terrain=window.HeirsLand?.type||'field',sky=art(terrain);
 const alive=new Map();
 for(const a of field.actors)if(a.count&&!(a.flags&128))alive.set(a.uid,a);
 const order=[...alive.values()].sort((a,b)=>a.uid-b.uid);
 const sig=[terrain,window.English,sky.naturalWidth,frame.naturalWidth,w,h,x,y,...order.flatMap(a=>[a.uid,a.id,a.count,a.flags&560])].join('/');
 if(last===sig)return;last=sig;
 layer||=canvas('muster',2);const c=prepare(layer,w,h);
 c.save();c.beginPath();c.rect(0,0,w,h);c.rect(x,y,fw,fh);c.clip('evenodd');
 c.fillStyle='#0b121b';c.fillRect(0,0,w,h);
 if(sky.naturalWidth)c.drawImage(sky,0,0,w,h);
 c.fillStyle=gradient(c,0,h,['#070d19bc','#060e19a8','#030b17c9','#040713eb']);c.fillRect(0,0,w,h);
 c.shadowBlur=40;c.shadowColor='#000';c.fillStyle='#100e0c';c.fillRect(x-6,y-6,fw+12,fh+12);c.shadowBlur=0;
 relief(c,x-6,y-6,fw+12,fh+12,36);gold(c,x-2,y-2,fw+4,fh+4,true);
 const center=w/2;
 type(c,words('FIELD OF BATTLE','ПОЛЕ БИТВЫ'),center,y*.48,18,'#fae5b9',250);
 for(const d of [-1,1])rule(c,center+165*d,y*.46,61,'#277f79');
 for(let side=0;side<2;side++){
  const col=order.filter(a=>+!!(a.flags&512)===side),cw=side?w-x-fw:x,cx=side?w-cw/2+4:cw/2-4,span=cw-30;
  const hue=side?'#a9472e':'#317b9e';
  type(c,words(['Attackers','Defenders'],['Атакующие','Защитники'])[side],cx,y+8,16,'#ffdf9c');
  rule(c,cx,y+23,span/2,hue);
  const step=Math.min(92,(fh-30)/Math.max(1,col.length));
  col.forEach((a,i)=>{
   const top=y+32+step*i,focus=!!(a.flags&48),ch=step-5,left=cx-span/2;
   relief(c,left,top,span,ch,Math.min(23,ch*.29),focus);
   const tint=c.createRadialGradient(cx-span*.17,top+ch*.38,1,cx-span*.17,top+ch*.38,span*.56);
   tint.addColorStop(0,hue+'72');tint.addColorStop(1,hue+'00');c.fillStyle=tint;c.fillRect(left+2,top+2,span-4,ch-4);
   const iconH=Math.min(61,ch-22);
   if(iconH>8)Actors.fit(c,a.id,Sprites.units[a.id].seq[7]?.[0]||1,cx-span*.18,top+iconH/2+5,span*.56,iconH,!!side);
   type(c,String(a.count),cx+span*.25,top+Math.max(0,iconH)*.5+6,Math.min(21,ch*.38),'#fff4d8',span*.38);
   type(c,UnitNames[a.id],cx,top+ch-11,Math.min(12,ch*.25),'#f9dfae',span-20);
   jewel(c,cx,top+1,focus?3.3:2.2,focus?'#ecbc52':hue);
  });
 }
 c.restore();
}
function drawCommands(field,w,h,mem,ptr){
 const {x,y,width:fw,height:fh}=field,top=y+fh;
 if(h-y-top!==37||fw!==640||!mem||!ptr)return;
 const X=mouseX*w,Y=mouseY*h,inBar=Y>=top&&Y<top+37&&X>=x&&X<x+fw;
 let hover=!inBar?0:X<x+49?Y<top+18?1:2:X>=x+fw-49?3:4;
 let valid=0,stamp=0;
 for(let i=x+70;i<x+fw-70;i+=5){
  const a=mem[ptr+(top+10)*w+i],b=mem[ptr+(top+25)*w+i];
  if(a>=43&&a<=50)valid++;if(b>=49&&b<=58)valid++;
 }
 // The engine can draw dialogs without producing a new battle scene.
 // A dialog covering either rectangle takes precedence over the skin.
 const boxes=(window.HeirsInk?.boxes||[]).filter(r=>r.w<fw+20&&r.x+r.w>x&&r.x<x+fw);
 const hasDialog=(a,b)=>boxes.some(r=>r.y<=b&&r.y+r.h>a);
 const open=window.Muster.logOpen&&!hasDialog(top-130,top-1),bar=valid>100&&!hasDialog(top,top+36);
 if(open&&X>=x+612&&X<x+634){
  if(Y>=top-124&&Y<top-103)hover=5;
  if(Y>=top-27&&Y<top-6)hover=6;
 }
 const t=open?top-130:top;
 const lines=window.HeirsInk?.lines||window.Ink?.lines||[];
 const wordsHere=lines.filter(l=>l.text?.trim()&&l.y>=t&&l.y<top+37&&l.x>=x+8&&l.x<x+fw-10&&
   (l.y<top?Math.abs(l.x-(x+16))<8:Math.abs(l.x+l.w/2-x-fw/2)<8));
 // Fallback for status lines rendered before text interception was initialized.
 // Sweep grayscale glyphs only. The native wood background uses warm indices.
 if(bar)for(let j=t+2;j<top+36;j++){
  if(j<top&&j>=top-10)continue;
  const p=ptr+j*w+x;
  for(let i=50;i<590;i+=3){
   const a=mem[p+i];if(a>=10&&a<=26)stamp=Math.imul(stamp^((j<<12)+i),16777619);
  }
 }
 const sig=[bar,open,stamp,frame.naturalWidth,hover,held,window.English,...messages,...wordsHere.flatMap(l=>[l.x,l.y,l.text])].join('/');
 if(sig===lastBar)return;lastBar=sig;
 toolbar||=canvas('muster-orders',4);
 const c=prepare(toolbar,w,h);
 if(!bar)return;
 const cx=x+fw/2,ink='#f7e7c2';
 function button(id,l,b,bw,bh,label,sz){
  const hot=id===hover;c.fillStyle=gradient(c,b,bh,hot?['#836339','#362415','#614728']:['#303640','#111a20','#23242b']);
  c.fillRect(l,b,bw,bh);gold(c,l,b,bw,bh,hot);
  type(c,label,l+bw/2,b+bh/2+(hot&&held?1:.35),sz,hot?'#fff5c7':'#e7c996',bw-6);
 }
 function row(y0,hh,log){
  const left=x+(log?16:78),right=x+(log?607:562);
  const entries=wordsHere.filter(l=>l.y>=y0-1&&l.y<y0+hh-1);
  const full=!log&&messages[y0===top?0:1];
  if(full){
   c.save();c.textAlign='center';
   type(c,full,cx,y0+hh*.52,full.length>76?11.2:12.6,ink,fw-116);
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
 row(top,20,false);row(top+20,17,false);
 button(1,x,top,49,18,words('Auto','Авто'),11.8);
 button(2,x,top+18,49,19,words('Options','Опции'),10.4);
 button(3,x+fw-49,top,49,37,words('Skip','Пропуск'),12.4);
}
function show(field,w,h,mem,ptr){
 if(!field||!window.Gold?.pref.hd||field.x<122||field.y<30||w-field.x-field.width<122)return hide();
 drawSides(field,w,h);drawCommands(field,w,h,mem,ptr);
}
return {show,hide,status,logOpen:false};
})();
