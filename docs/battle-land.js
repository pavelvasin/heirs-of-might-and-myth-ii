// Land is composed between the indexed battle surface and the actor layer.
// The engine provides successive coverage samples for castles, the grid,
// obstacles and reachable cells. Leave foreground occlusion and dialogs intact.
window.HeirsLand=(()=>{
'use strict';
const keys=['sea','field','snow','swamp','lava','desert','dirt','waste','beach','snow','orchard','woodland'];
const images=keys.map(name=>{const im=HeirsMedia.picture();im.src='art/'+name+(['woodland','orchard'].includes(name)?'.png':'.webp');return im});
const make=()=>document.createElement('canvas'),mask=make(),paper=make(),brush=mask.getContext('2d'),c=paper.getContext('2d');
let terrain=-1,w=0,h=0,layers=[],pixels=null;
const stats={frames:0,errors:0};
function base(mem,p,width,height,key){
 terrain=key;w=width;h=height;layers=[mem.slice(p,p+w*h)];
 mask.width=w;mask.height=h;pixels=brush.createImageData(w,h);
 paper.width=w*3;paper.height=h*3;
}
function take(mem,p,i){if(w&&p)layers[i]=mem.slice(p,p+w*h)}
function draw(ctx,scene,heap,ptr,stride){
 const [ref,objects,grid,hover,full]=layers,im=images[terrain];
 if(!ref||!im?.naturalWidth||!grid||!full||!hover||!window.Gold.pref.hd)return;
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
  c.globalCompositeOperation='source-over';c.clearRect(0,0,paper.width,paper.height);
  if(flash?.mode===1)c.filter='brightness(1.55) saturate(.6)';
  else if(flash?.mode===2)c.filter='sepia(1) saturate(3) hue-rotate(-42deg)';
  if(terrain===9){c.save();c.translate(paper.width,0);c.scale(-1,1);c.drawImage(im,0,0,paper.width,paper.height);c.restore()}
  else c.drawImage(im,0,0,paper.width,paper.height);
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
return {base,take,draw,stats,get type(){return keys[terrain]},get size(){return [w,h]}}
})();
