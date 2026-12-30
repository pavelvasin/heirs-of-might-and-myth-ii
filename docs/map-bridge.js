// Map surface uses the live visibility mask, not the scenario atlas.
// Underlying objects, roads and selection are left in the engine's own layers.
window.HeirsMap=(()=>{
'use strict';
const canvas=document.createElement('canvas');canvas.id='landscape';
Object.assign(canvas.style,{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',zIndex:1});
document.getElementById('canvas').after(canvas);
const c=canvas.getContext('2d'),paint=document.createElement('canvas'),p=paint.getContext('2d');
const mask=document.createElement('canvas'),mc=mask.getContext('2d');
const paper=new Image(),mist=new Image();paper.src='world/ground.webp';mist.src='world/clouds.webp';
const thresholds=[30,92,146,208,262,321,361,415,432];
let next,scene,dirty=false,active=false,signature='',extra,stats={frames:0,hidden:0,changes:0};
function ground(heap,ptr,w,h,info,nx,ny,x0,y0,x,y,left,top,width,height){
 next={w,h,nx,ny,x0,y0,x,y,left,top,width,height,base:heap.slice(ptr,ptr+w*h),cells:new Int32Array(heap.buffer,info,nx*ny).slice()};
}
function seal(heap,ptr){
 if(!next)return;
 scene=next;next=null;
 scene.after=heap.slice(ptr,ptr+scene.w*scene.h);dirty=true
}
function tiles(s){
 const {x0,y0,nx,ny,cells,x,y,w,h}=s;
 const id=[w,h,x,y,x0,y0,nx,ny,cells.join('.')].join(':');
 if(signature===id)return;signature=id;stats.changes++;
 paint.width=w*2;paint.height=h*2;p.setTransform(2,0,0,2,0,0);
 extra=[];
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const v=cells[j*nx+i],a=x+i*32,b=y+j*32;
  if(v===-2)continue;
  const k=v<0?-1:thresholds.findIndex(t=>(v&1023)<t),im=k<0?mist:paper;
  const cols=k<0?1:3,step=k<0?13:6,sw=im.naturalWidth/cols,sh=im.naturalHeight/cols;
  const col=k<0?0:k%3,row=k<0?0:Math.floor(k/3);
  const xi=x0+i,yi=y0+j,fx=Math.floor(xi/step)&1,fy=Math.floor(yi/step)&1;
  const ax=fx?step-1-xi%step:xi%step,ay=fy?step-1-yi%step:yi%step;
  p.save();p.translate(a+(fx?32:0),b+(fy?32:0));p.scale(fx?-1:1,fy?-1:1);
  p.drawImage(im,col*sw+3+ax*(sw-6)/step,row*sh+3+ay*(sh-6)/step,(sw-6)/step,(sh-6)/step,0,0,32.1,32.1);
  p.restore();
  if(v>=0){
   p.save();p.globalAlpha=.25;
   const fx0=(xi%8+8)%8,fy0=(yi%8+8)%8;
   p.drawImage(mist,fx0*mist.naturalWidth/8,fy0*mist.naturalHeight/8,mist.naturalWidth/8,mist.naturalHeight/8,a,b,32.1,32.1);p.restore()
  }
  if(v<0){p.fillStyle='#061322a0';p.fillRect(a,b,32,32)}
  else if(v>>10 && v>>10<=66)extra.push([(v>>10)-1,a+16,b+14])
 }
}
function clear(){if(active){c.clearRect(0,0,canvas.width,canvas.height);active=false;stats.hidden++}}
function display(heap,ptr,w,h){
 const s=scene;
 if(!s||w!==s.w||h!==s.h||!Gold.pref.hd||!paper.naturalWidth||!mist.naturalWidth){clear();return}
 const {left,top,width,height,x,y,base,after,nx,cells}=s;
 if(!dirty&&!active)return;
 if(!dirty){
  let changed=0;
  for(let j=top+2;j<top+height;j+=9)for(let i=left+2;i<left+width;i+=9){
    const n=j*w+i;if(after[n]!==heap[ptr+n]&&++changed>19){clear();return}
  }
  return
 }
 dirty=false;
 if(canvas.width!==w*2||canvas.height!==h*2){canvas.width=2*w;canvas.height=2*h;mask.width=w;mask.height=h}
 tiles(s);
 const alpha=mc.createImageData(width,height),rgba=alpha.data;
 let changed=0;
 for(let j=top,k=3;j<top+height;j++){
  const row=Math.floor((j-y)/32)*nx;
  for(let i=left;i<left+width;i++,k+=4){
   const n=j*w+i;if(after[n]!==heap[ptr+n]){changed++;continue}
   const cell=cells[row+Math.floor((i-x)/32)];
   if(cell===-1){
    const col=Math.floor((i-x)/32),r=Math.floor((j-y)/32),fx=(i-x)&31,fy=(j-y)&31;
    let d=32;
    if(cells[row+col-1]>=0)d=Math.min(d,fx);if(cells[row+col+1]>=0)d=Math.min(d,31-fx);
    if(cells[row+col-nx]>=0)d=Math.min(d,fy);if(cells[row+col+nx]>=0)d=Math.min(d,31-fy);
    rgba[k]=Math.min(225,Math.max(8,d*9))
   }
   else if(cell>=0&&base[n]===after[n])rgba[k]=151;
  }
 }
 if(changed>width*height*.035){clear();return}
 mc.clearRect(0,0,w,h);mc.putImageData(alpha,left,top);
 c.clearRect(0,0,2*w,2*h);c.drawImage(paint,0,0);
 c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0,2*w,2*h);c.globalCompositeOperation='source-over';
 c.save();c.scale(2,2);c.beginPath();c.rect(left,top,width,height);c.clip();
 for(const [id,tx,ty] of extra){
  const g=c.createRadialGradient(tx,ty,0,tx,ty,24);g.addColorStop(0,'#11231af4');g.addColorStop(1,'#11231a00');c.fillStyle=g;c.fillRect(tx-25,ty-25,50,50);
  window.drawUnit(c,id,tx,ty,46,48,performance.now());
 }
 c.restore();active=true;stats.frames++
}
return{ground,seal,display,get active(){return active},stats}
})();
