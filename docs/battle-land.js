// Land is composed between the indexed battle surface and the actor layer.
// The engine provides successive coverage samples for castles, the grid,
// obstacles and reachable cells. Leave foreground occlusion and dialogs intact.
window.HeirsLand=(()=>{
'use strict';
const keys=['sea','field','snow','swamp','lava','desert','dirt','waste','beach','snow','orchard','woodland'];
const images=keys.map(name=>{const im=HeirsMedia.picture();im.src='art/'+name+(['woodland','orchard'].includes(name)?'.png':'.webp');return im});
const make=()=>document.createElement('canvas'),mask=make(),paper=make(),brush=mask.getContext('2d'),c=paper.getContext('2d');
let terrain=-1,w=0,h=0,layers=[],pixels=null;
const stats={frames:0,errors:0,commanders:0,obstacles:0,omens:0,siege:0};
const omen=HeirsMedia.picture();omen.src='art/omens.webp';
const sheets=['art/barricades.webp','art/wrecks.webp','world/profile.webp','world/keeps.webp'].map(path=>{
 const im=HeirsMedia.picture();im.src=path;return im
});
// A slow first connection must not leave the old fringe under a later
// painted hillside. Retry handling belongs to HeirsMedia.picture().
const imagesReady=Promise.all([...images,omen,...sheets,...HeirsSiege.images].map(im=>im.complete||new Promise(resolve=>{
 im.addEventListener('load',()=>resolve(true),{once:true});
 im.addEventListener('error',()=>resolve(false),{once:true})
})));
let ridgeEnabled=false;
const coversEdges=key=>!!(images[key]?.naturalWidth&&window.Gold?.pref?.hd&&window.HeirsBattle?.stats.enabled);
const propsReady=()=>window.Gold?.pref.hd&&window.HeirsBattle?.stats.enabled&&sheets.every(i=>i.naturalWidth>0);
function ridge(){ridgeEnabled=!!propsReady();return ridgeEnabled}
// Match the native 11x9 board. Only a leading cell emits a wide obstacle.
const wide=new Set([4,5,7,11,14,15,17,18,19,20,22,25,30,31]);
const objectArt=[20,22,0,16,14,30,27,26,2,11,18,1,3,24,26,30,27,4,25,1,31,5,9,17,10,21,8,4,0,28,30,29];
function prop(kind,x,y,w,h,code,slot,action,frame,captain,tails){
 if(!propsReady())return;
 if(kind===3||kind===4)return HeirsSiege.prop(kind,x,y,w,h,code,slot,action,frame);
 const cx=x+w/2,foot=y+h;
 if(kind===2){
  if(!omen.naturalWidth)return;
  const col=[0,1,2,3,2,1][slot%6],size=[36,49,62,49][col];
  return {kind,col,x:cx,y:Math.max(40,y+Math.min(47,h)),w:size,h:46,row:code?0:1}
 }
 if(kind===1){
  const row=Math.round(Math.log2(code));
  if(row<0||row>5||!Number.isFinite(row))return;
  const cast=action>=1&&action<=6;
  // The original commander's anchor may be only 30px from the edge.
  // Keep the whole mount on the field, including after horizontal reflection.
  const s=Math.max(51,Math.min(74,h*1.14));
  const center=Math.max(s/2+3,Math.min(640-s/2-3,cx));
  return {kind,im:captain?3:2,row:captain?row>>2:row,col:captain?row%4:cast?1:action===10?3:0,
    x:center,y:foot+2,w:s,h:s,reverse:!!slot,cast,frame}
 }
 if(code===64&&(!ridgeEnabled||tails.has(slot)))return;
 const index=code-128,big=wide.has(index);
 if(big)tails.add(slot+1);
 const snow=terrain===2||terrain===9;
 const art=code===64?(snow?9:terrain===7?5:terrain===11?3:terrain===1&&slot%4===0?2:1):objectArt[index];
 if(art==null)return;
 const width=big?w*1.94:code===64?w*1.14:w*.98;
 const high=[0,4,8,10,11,20,24].includes(art);
 return {kind,im:art>>4,col:art%4,row:(art%16)>>2,x:cx+(big?w/2:0),y:Math.min(441,foot-2),w:width,
  h:big?Math.min(width,high?77:58):high?53:code===64?32:39,reverse:(slot%3===0&&art!==16),code}
}
function paintProp(ctx,p){
 if(p.kind>=3){HeirsSiege.paint(ctx,p);stats.siege++;return}
 if(p.kind===2){
  const [a,b]=[[42,360],[411,818],[825,1356],[1348,1771]][p.col];
  const sx=omen.naturalWidth/1774,sh=omen.naturalHeight/2;
  ctx.drawImage(omen,a*sx,p.row*sh+2,(b-a)*sx,sh-4,p.x-p.w/2,p.y-p.h,p.w,p.h);
  stats.omens++;return
 }
 const im=sheets[p.im],sw=im.naturalWidth/4,sh=im.naturalHeight/(p.im===2?6:4);
 ctx.save();ctx.translate(p.x,p.y);
 if(p.reverse)ctx.scale(-1,1);
 ctx.fillStyle='rgba(29,17,14,.33)';ctx.beginPath();ctx.ellipse(0,-4,p.w*.42,4,0,0,Math.PI*2);ctx.fill();
 if(p.banner){
  const color=['#2872ef','#1fa452','#c12e31','#f6c332','#df6b26','#8d3baf'][p.banner.index]||'#868686';
  HeirsMap.flag(ctx,-p.w*.24,-p.h*.46,p.h*.015,color,p.banner.phase*180)
 }
 ctx.drawImage(p.im===2?HeirsMedia.mounted(im):im,sw*p.col+2,sh*p.row+2,sw-4,sh-4,-p.w/2,-p.h,p.w,p.h);
 if(p.cast){
  const r=8+(p.frame%4)*1.8,g=ctx.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,'#fff');g.addColorStop(.3,'#8ce3ffbf');g.addColorStop(1,'#68bfff00');
  ctx.translate(p.w*.33,-p.h*.62);ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2)
 }
 ctx.restore();stats[p.kind?'commanders':'obstacles']++
}
function base(mem,p,width,height,key){
 HeirsSiege.reset();
 ridgeEnabled=false;
 terrain=key;w=width;h=height;layers=[mem.slice(p,p+w*h)];
 mask.width=w;mask.height=h;pixels=brush.createImageData(w,h);
 paper.width=w*3;paper.height=h*3;
}
function take(mem,p,i){if(w&&p)layers[i]=mem.slice(p,p+w*h)}
function reset(){
 HeirsSiege.reset();
 terrain=-1;w=h=0;ridgeEnabled=false;
 layers=[];pixels=null;
 // Release both backing stores now. A later base() resizes both canvases.
 mask.width=mask.height=paper.width=paper.height=1
}
function ready(){
 return !!(images[terrain]?.naturalWidth&&layers[0]&&layers[2]&&layers[3]&&layers[4]&&window.Gold?.pref.hd);
}
function draw(ctx,scene,heap,ptr,stride){
 const [ref,objects,grid,hover,full]=layers,im=images[terrain];
 if(!ready())return;
 const sw=Math.min(w,scene.width),sh=Math.min(h,scene.height),data=pixels.data;
 try{
  const flash=scene.flash;
  const shakeX=flash?.x||0,shakeY=flash?.y||0;
  const start=ptr+(scene.y+shakeY)*stride+scene.x+shakeX;
  for(let j=0;j<sh;j++){
   for(let i=0,a=start+j*stride,k=j*w;i<sw;i++,k++,a++){
    const offset=4*k;
    const exposed=(heap[a]===hover[k]||flash?.mode>0)&&full[k]===grid[k]&&objects[k]===ref[k];
    data[offset+3]=exposed?255:0
   }
  }
  // The indexed surface still contains its original counters. Restore the
  // underlying terrain here, before any sprites are painted. Leave native
  // popups, the siege wall and any uncovered counter untouched.
  for(const b of scene.counters||[]){
   if(!b.replaced)continue;
   for(let j=b.y;j<b.y+b.height;j++)for(let i=b.x;i<b.x+b.width;i++){
    if(b.cover?.[(j-b.y)*b.width+i-b.x])continue;
    const k=j*w+i;
    if(full[k]===grid[k]&&objects[k]===ref[k])data[4*k+3]=255;
   }
  }
  c.globalCompositeOperation='source-over';c.clearRect(0,0,paper.width,paper.height);
  if(flash?.mode===1)c.filter='brightness(1.55) saturate(.6)';
  else if(flash?.mode===2)c.filter='sepia(1) saturate(3) hue-rotate(-42deg)';
  if(terrain===1){
   // Preserve the tops of the towers and move the far bank above row one.
   // Split in the grass so there is no visible seam at the waterline.
   const cut=Math.round(im.naturalHeight*.30),bank=Math.round(paper.height*.22);
   c.drawImage(im,0,0,im.naturalWidth,cut,0,0,paper.width,bank);
   c.drawImage(im,0,cut,im.naturalWidth,im.naturalHeight-cut,0,bank,paper.width,paper.height-bank);
  }
  else if(terrain===9){c.save();c.translate(paper.width,0);c.scale(-1,1);c.drawImage(im,0,0,paper.width,paper.height);c.restore()}
  else c.drawImage(im,0,0,paper.width,paper.height);
  HeirsSiege.floor(c);
  c.filter='none';
  brush.putImageData(pixels,0,0);c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0,paper.width,paper.height);
  for(let i=0,a=0;i<sw*sh;i++,a+=4){
   const reach=full[i]!==hover[i],edge=objects[i]!==grid[i];
   data[a]=reach?6:22;data[a+1]=reach?24:29;data[a+2]=reach?38:32;
   data[a+3]=reach?104:edge?102:0
  }
  brush.putImageData(pixels,0,0);c.globalCompositeOperation='source-atop';c.drawImage(mask,0,0,paper.width,paper.height);
  const shade=c.createLinearGradient(0,0,0,paper.height);
  shade.addColorStop(0,'#07112100');shade.addColorStop(.59,'#07152509');shade.addColorStop(1,'#20120b45');
  c.fillStyle=shade;c.fillRect(0,0,paper.width,paper.height);
  ctx.drawImage(paper,0,0,w,h);stats.frames++
 }catch(e){if(!stats.errors++)console.warn('Landscape',e)}
}
return {siege:(...args)=>propsReady()&&HeirsSiege.start(...args),get siegeState(){return HeirsSiege.state},
 base,take,ready,imagesReady,reset,draw,stats,ridge,prop,paintProp,propsReady,coversEdges,get type(){return keys[terrain]},get size(){return [w,h]}}
})();
