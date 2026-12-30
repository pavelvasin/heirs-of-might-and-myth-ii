// Run this function in the isolated build tab after loading Actors and Sprites.
// The input contains rectangle geometry, never ICN streams or artwork.
function prepare(rgb){
 const brush=document.createElement('canvas'),sprite=document.createElement('canvas');
 brush.width=624;brush.height=520;
 const c=brush.getContext('2d',{willReadFrequently:true}),q=sprite.getContext('2d',{willReadFrequently:true});
 const transparent=255;
 const colors=Array.from({length:244},(_,i)=>i+10).filter(i=>i<=213||i>=222&&i<=230||i>=236&&i<=237||i>=242);
 const match=new Uint8Array(64**3);
 for(let a=0;a<match.length;a++){
  const r=(a&63)*4,g=((a>>6)&63)*4,b=(a>>12)*4;
  let best=Number.MAX_SAFE_INTEGER,ink=36;
  for(const k of colors){
   const t=rgb[k],dr=r-t[0],dg=g-t[1],db=b-t[2];
   const score=(512+r)*dr*dr+1024*dg*dg+(767-r)*db*db;
   if(score<best){best=score;ink=k}
  }
  match[a]=ink;
 }
 function map(v){return Math.max(0,Math.min(63,(v+2)>>2))}
 function index(data,w,h,shadow){
  const out=new Uint8Array(w*h).fill(transparent);
  // A mild unsharp luminance correction preserves glints on tiny helmets.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const j=x+y*w,k=4*j,a=data[k+3];
   if(a<94){
      if(shadow&&a>17&&y>h*.74)out[j]=a>65?3:a>42?4:5;
      continue;
   }
   const luma=(i)=>data[i]*.28+data[i+1]*.55+data[i+2]*.17;
   const y0=luma(k);
   let mean=0,n=0;
   for(const t of [-4,4,-4*w,4*w])if(data[k+t+3]>122){mean+=luma(k+t);n++}
   const light=(n?Math.min(30,Math.max(-25,(y0-mean/n)*.41)):0);
   const tone=(v)=>map((v+(v-y0)*.14+light+6)*(a>=181?1:.77));
   out[j]=match[tone(data[k])+(tone(data[k+1])<<6)+(tone(data[k+2])<<12)];
  }
  return out;
 }
 function draw(id,frame,geom,flip=false,base=false,mini=false,icon=false){
  const {x,y,w,h}=geom;
  if(w*h<=1)return new Uint8Array(w*h).fill(transparent);
  c.clearRect(0,0,brush.width,brush.height);
  if(!Actors.draw(c,id,frame,312,390,208,flip))throw Error('Failed actor '+id+'/'+frame);
  const pixels=c.getImageData(0,0,brush.width,brush.height).data;
  let l=brush.width,r=0,t=brush.height,b=0;
  for(let row=0,k=3;row<brush.height;row++)for(let col=0;col<brush.width;col++,k+=4){
   if(pixels[k]<108)continue;
   l=Math.min(l,col);r=Math.max(r,col);t=Math.min(t,row);b=Math.max(b,row);
  }
  if(l>=r||t>=b)throw Error('Empty silhouette '+id+'/'+frame);
  const sw=r-l+1,sh=b-t+1;
  let scale=Math.min(w/sw,h/sh);
  if(base)scale=Math.min(scale,base.height/sh,base.width/sw);
  const dw=Math.max(1,Math.round(sw*scale)),dh=Math.max(1,Math.round(sh*scale));
  let ox=Math.floor((w-dw)*.5),oy=h-dh;
  if(mini){
   // All miniatures share a footpoint in the adventure map tile.
   const anchor=flip?-15:-1;
   ox=Math.max(0,Math.min(w-dw,Math.round(anchor-x-dw*.5)));
   oy=Math.max(0,Math.min(h-dh,-y+1-dh));
  }
  sprite.width=w;sprite.height=h;
  q.imageSmoothingEnabled=true;q.imageSmoothingQuality='high';
  q.drawImage(brush,l,t,sw,sh,ox,oy,dw,dh);
  return index(q.getImageData(0,0,w,h).data,w,h,!icon);
 }
 function miniatures(id,frames,unit){
   const alive=unit.seq.slice(8,13).flat();
   const swings=unit.seq[20],attack=swings[swings.length-1]??1;
   // Ghost and genie base sprites are only tiny floor shadows. The moving
   // six contain the entire floating figure, so measure the overlays too.
   const body=frames.slice(1,7);
   const common={height:Math.round(Math.max(frames[0].h,Math.min(...body.map(f=>f.h)))*.95),
                 width:Math.max(frames[0].w,Math.min(...body.map(f=>f.w)))};
   const result=[];
   result.push(draw(id,1,frames[0],false,common,true));
   for(let i=1;i<=6;i++){
     const k=alive.length?alive[Math.floor((i-1)*alive.length/6)]:1;
     result.push(draw(id,k,frames[i],false,common,true));
   }
   if(frames[1].w>1){
     // In MINIMON the base plate and one of six moving overlays are
     // superimposed. Keep only common body pixels on the base, plus shadow.
     const {x,y,w,h}=frames[0];
     for(let j=0;j<w*h;j++){
      const px=x+j%w,py=y+Math.floor(j/w);
      const shared=frames.slice(1,7).every((f,k)=>{
       if(px<f.x||px>=f.x+f.w||py<f.y||py>=f.y+f.h)return false;
       const v=result[k+1][px-f.x+(py-f.y)*f.w];
       return v>=10&&v!==transparent;
      });
      if(!shared)result[0][j]=transparent;
      const shadowCenter=Math.min(-2,x+w*.65);
      const d=((px-shadowCenter)/(Math.min(w*.42,14)))**2+(py/2.2)**2;
      if(d<1&&result[0][j]===transparent)result[0][j]=d<.4?3:5;
     }
   }
   result.push(draw(id,attack,frames[7],false,false,true));
   result.push(draw(id,attack,frames[8],true,false,true));
   return result;
 }
 function emblem(index,geom){
   // Random-monster editor slots. The six medallions retain no legacy art.
   const {w,h}=geom;
   sprite.width=w;sprite.height=h;
   q.fillStyle='#40291e';q.strokeStyle='#d7bd75';q.lineWidth=1.6;
   q.beginPath();q.moveTo(3,5);q.lineTo(16,2);q.lineTo(29,5);q.lineTo(27,20);q.lineTo(16,30);q.lineTo(5,20);q.closePath();q.fill();q.stroke();
   q.fillStyle='#fff2ba';q.font='bold 18px serif';q.textAlign='center';q.fillText(['?','I','II','III','IV','★'][index],16,21);
   return indexColor(q.getImageData(0,0,w,h).data,w,h,false)
 }
 const indexColor=index;
 window.planPaint=({id,all,portrait,small,mini,extras})=>{
   const unit=Sprites.units[id];
   if(!Actors.available(id))throw Error('No artwork '+id);
   const pieces=all.map((g,f)=>draw(id,f,g));
   pieces.push(draw(id,1,portrait),draw(id,1,small,false,false,false,true));
   pieces.push(...miniatures(id,mini,unit));
   if(extras)pieces.push(...extras.map((g,k)=>emblem(k,g)));
   let binary='';
   for(const vals of pieces)for(let p=0;p<vals.length;p+=4096)binary+=String.fromCharCode(...vals.subarray(p,p+4096));
   return btoa(binary);
 };
}
module.exports=prepare;
