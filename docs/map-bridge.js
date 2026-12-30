// Adventure map. Read-only presentation adapter for the indexed engine.
// The projected grid and pointer transforms are inverses. No orders, routes,
// visibility or account balances are simulated here.
window.HeirsMap=(()=>{
'use strict';
const tr=(en,ru)=>window.English===false?ru:en;
const src=new URL('world/',document.currentScript?.src||document.baseURI);
const art={},images=['ground','clouds','wild','bounty','sites','keeps','ride','riders','stride','profile'];
let revision=0,land=null,mini=null,radarHash=0,point=null,buttons=[],hover=null;
const ready=Promise.all(images.map(key=>new Promise(done=>{
 const el=art[key]=HeirsMedia.picture();
 el.onload=()=>{revision++;done(true)};el.onerror=()=>{console.warn('Missing world illustration',key);done(false)};
 el.src=new URL(key+'.webp',src).href;
})));
const gold='#ddb869',paper='#fff1c5',silver='#c9dce7';
const palette=['#164e83','#56964b','#e7eef6','#465f48','#653a39','#cea559','#885832','#996344','#e9c689'];
const banners=['#4da8ff','#5cd69d','#fa6750','#ffcf58','#ff9842','#c884f1'];
const climates=tr(['Sea','Meadow','Snow','Marsh','Lava','Desert','Earth','Wasteland','Beach'],['Море','Луг','Снег','Болото','Лава','Пустыня','Земля','Пустошь','Пляж']);
const faction=tr(['Knight','Barbarian','Sorceress','Warlock','Wizard','Necromancer'],['Рыцарь','Варвар','Колдунья','Чернокнижник','Чародей','Некромант']);
const stock=tr(['Wood','Mercury','Ore','Sulfur','Crystal','Gems','Gold'],['Дерево','Ртуть','Руда','Сера','Кристаллы','Самоцветы','Золото']);
const utf=new TextDecoder(),win=new TextDecoder('windows-1251'),latin=new TextDecoder('windows-1252');
const min=Math.min,max=Math.max,abs=Math.abs,floor=Math.floor,sin=Math.sin,cos=Math.cos,TAU=2*Math.PI;
const clamp=(n,a,b)=>max(a,min(b,n));
const hash=(x,y,k=0)=>{let a=Math.imul((x*491+y*733+k*619)|0,0x49f5d319);a=Math.imul(a^(a>>>16),0x2c1b3c6d);return ((a^(a>>>16))>>>0)/4294967296};
const buffer=(w,h)=>{let a=document.createElement('canvas');a.width=Math.round(w);a.height=Math.round(h);return a};
// Keep the backing stores during multi-cell moves. Resizing at every step
// would leave several large Retina textures waiting for garbage collection.
const stores={};
function scratch(name,w,h,alpha=true){
 let el=stores[name];w=Math.round(w);h=Math.round(h);
 if(!el||el.width!==w||el.height!==h)el=stores[name]=buffer(w,h);
 const ctx=el.getContext('2d',{alpha});
 ctx.resetTransform();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 return ctx
}
const surface=(c,ax,ay,bx,by,colors)=>{let v=c.createLinearGradient(ax,ay,bx,by);colors.forEach((k,i)=>v.addColorStop(i/(colors.length-1),k));return v};
let m=null;
let Ncells=32;
function cell(x,y){return x>=-3&&x<Ncells-3&&y>=-3&&y<Ncells-3?m.blocks[(y+3)*Ncells+x+3]:null}
const atlas={
 ride:{x:[0,101,199,307,410],y:[0,75,148,213,273]},
 bounty:{x:[0,103,206,307,410],y:[0,102,202,305,405]},
 keeps:{x:[0,103,205,308,410],y:[0,102,204,303,410]}
};
function sprite(c,k,id,x,y,w,h,flip=false){
 let im=art[k];if(!im?.naturalWidth||id<0||id>15)return;
 const i=id%4,j=floor(id/4),a=atlas[k],xs=a?.x||[0,1,2,3,4],ys=a?.y||[0,1,2,3,4];
 const X=im.naturalWidth/xs[4],Y=im.naturalHeight/ys[4];
 const t=k==="wild"?9:3,sx=xs[i]*X+t,sy=ys[j]*Y+t,sw=(xs[i+1]-xs[i])*X-2*t,sh=(ys[j+1]-ys[j])*Y-2*t;
 if(flip){c.save();c.translate(x+w,y);c.scale(-1,1);x=y=0}
 c.drawImage(im,sx,sy,sw,sh,x,y,w,h);
 if(flip)c.restore()
}
function ellipse(c,x,y,rx,ry,fill,edge,size=1){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.strokeStyle=edge;c.lineWidth=size;c.stroke()}
}
function light(c,x,y,r,col,a=1){
 c.save();let f=c.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,col);f.addColorStop(1,'transparent');
 c.globalAlpha*=a;c.fillStyle=f;c.fillRect(x-r,y-r,r*2,r*2);c.restore()
}
function shadow(c,x,y,w){
 c.save();c.translate(x,y);c.scale(1,.29);light(c,0,0,w*.58,'#050c0b',.89);c.restore()
}
function label(c,s,x,y,n=15,color=paper,align='center',maxWidth=1000,bold=false){
 c.font=(bold?'600 ':'')+n+'px Georgia, "Times New Roman", serif';
 c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y,maxWidth)
}
function line(c,x1,y1,x2,y2,k,w=1){
 c.strokeStyle=k;c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
}
function box(c,x,y,w,h,color,stroke,r=4){
 c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
 if(color){c.fillStyle=color;c.fill()}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke()}
}
function diamond(c,x,y,r,col){
 c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.7,y);c.lineTo(x,y+r);c.lineTo(x-r*.7,y);c.closePath();c.fillStyle=col;c.fill()
}
// A continuous reflected swatch avoids seams at the edge of a hand-painted tile.
function swatch(c,k,T,S,originX,originY){
 const im=k===-1?art.clouds:art.ground;
 if(!im.naturalWidth)return;
 let segments=k===-1?1:3,sw=im.naturalWidth/segments,sh=im.naturalHeight/segments;
 let sx=k===-1?0:k%3*sw,sy=k===-1?0:floor(k/3)*sh;
 let a=floor(originX/S),b=floor(originY/S);
 for(let j=b;j<=(originY+Ncells)/S;j++)for(let i=a;i<=(originX+Ncells)/S;i++){
  let x=(i*S-originX)*T,y=(j*S-originY)*T,size=T*S;
  c.save();c.translate(x+(i&1?size:0),y+(j&1?size:0));c.scale(i&1?-1:1,j&1?-1:1);
  c.drawImage(im,sx+4,sy+4,sw-8,sh-8,-.5,-.5,size+1,size+1);c.restore()
 }
}
// A low-resolution coverage field blends the painted swatches, not the
// underlying objects. All noise is measured in map space for stable panning.
function contours(){
 const K=8,N=Ncells*K;
 const kind=m.blocks.map(q=>q.obj===104||q.lake?0:q.b);
 const types=[...new Set(kind.filter(b=>b>=0))].sort((a,b)=>a-b);
 const weights=new Float32Array(9),fog=new ImageData(N,N),beach=new ImageData(N,N);
 const masks=types.map(()=>new ImageData(N,N));
 for(let y=0,i=3;y<N;y++)for(let x=0;x<N;x++,i+=4){
  const sx=(x+.5)/K,sy=(y+.5)/K,u=sx+m.ox,v=sy+m.oy;
  const xx=sx-.5+.083*sin(u*4+v*3)+.04*cos(v*11-u*9)+.027*sin(v*18+u*9)+.02*cos(v*28+u*26);
  const yy=sy-.5+.092*cos(u*2-v*4)+.047*sin(v*8+u*10)+.019*cos(v*19+u*12)+.015*sin(v*27-u*21);
  const tx=floor(xx),ty=floor(yy),fx=xx-tx,fy=yy-ty;
  weights.fill(0);let known=0;
  for(let j=0;j<=1;j++)for(let k=0;k<=1;k++){
   const terrain=kind[clamp(ty+j,0,Ncells-1)*Ncells+clamp(tx+k,0,Ncells-1)];
   if(terrain<0)continue;
   const part=(k?fx:1-fx)*(j?fy:1-fy);known+=part;weights[terrain]+=part;
  }
  if(!known)continue;
  const visibility=clamp((known-.18)*1.49,0,1);
  fog.data[i]=255*visibility*visibility*(3-2*visibility);
  if(weights[0]>0&&weights[0]<known-.03){
   const surf=weights[0]/known,bright=clamp(1-abs(surf-.57)*13,0,1);
   beach.data[i-3]=56+bright*178;
   beach.data[i-2]=175+bright*77;
   beach.data[i-1]=198+bright*54;
   beach.data[i]=clamp(1-abs(surf-.61)*4,0,1)*(153+bright*92)
  }
  let total=0;
  for(let j=0;j<types.length;j++){
   const amp=weights[types[j]],part=amp*amp*amp*amp;
   total+=part;if(part)masks[j].data[i]=255*part/total
  }
 }
 const h=scratch('mask',N,N),matte=h.canvas;
 const use=image=>{h.putImageData(image,0,0);return matte};
 return {types,masks,fog,beach,use}
}
// Use coverage bands on WebKit. This keeps opaque pixels in the texture
// canvas instead of compositing a succession of alpha-only masks into it.
const bands=false;
function composite(ctx,source,field,D){
 const N=field.width,s=D/N,bytes=field.data;
 for(const cutoff of [68,190]){
  const path=new Path2D();
  for(let y=0;y<N;y++){
   let start=-1;
   for(let x=0,j=4*N*y+3;x<=N;x++,j+=4){
    if(x<N&&bytes[j]>=cutoff){
     if(start===-1)start=x
    }else if(start!==-1){
     path.rect(start*s,y*s,(x-start)*s,s);start=-1
    }
   }
  }
  ctx.save();ctx.clip(path);ctx.globalAlpha=cutoff===68?.55:1;
  ctx.drawImage(source,0,0,D,D);ctx.restore()
 }
}
function terrain(c,T,effects,u,v){
 const {types,masks,fog,beach,use}=contours(),D=Ncells*T;
 c.clearRect(0,0,D,D);
 
 const layer=scratch('biomes',D,D),brush=scratch('brush',D,D);
 layer.clearRect(0,0,D,D);
 for(let i=0;i<types.length;i++){
  let kind=types[i];
  brush.globalCompositeOperation='source-over';
  brush.fillStyle=palette[kind];brush.fillRect(0,0,D,D);
  swatch(brush,kind,T,kind===0?6:4,m.ox-3,m.oy-3);
  brush.fillStyle=['#06294041','#16432020','#bce9ff12','#113a341b','#35203e1b','#cd8f411c','#6b462622','#ac74351b','#c08d5422'][kind];
  brush.fillRect(0,0,D,D);
  if(bands){composite(layer,brush.canvas,masks[i],D);continue}
  brush.globalCompositeOperation='destination-in';
  brush.drawImage(use(masks[i]),0,0,D,D);
  layer.drawImage(brush.canvas,0,0);
 }
 if(types[0]===0)layer.drawImage(use(beach),0,0,D,D);
 for(const q of m.blocks){
  let {x,y,b}=q;if(b<0)continue;
  const xx=(x+3.5)*T,yy=(y+3.5)*T;
  let n=hash(x+m.ox,y+m.oy);
  light(layer,xx,yy,T*.98,n>.56?'#fff8a9':'#081c17',.21*abs(n-.45));
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   if(cell(x+dx,y+dy)?.b<0)light(layer,xx+dx*T*.53,yy+dy*T*.53,T*.84,'#0b2339',.76)
  }
  if(b===1||b===3){
   for(let j=0;j<9;j++){
    let a=hash(x+m.ox,y+m.oy,j*11+6),z=hash(x+m.ox,y+m.oy,j*7+5);
    if(a<.33)continue;
    let px=xx+(a-.6)*T,py=yy+(z-.5)*T;
    line(layer,px,py,px-1,py-3,'#173d2b80',1);
    ellipse(layer,px,py-3,T*.011,T*.014,z>.7?'#ffdc73':z<.23?'#fff2b4':'#91b952')
   }
  }
 }
 paths(layer,T,true,effects,u,v);paths(layer,T,false);
 if(bands){composite(c,layer.canvas,fog,D);return}
 layer.globalCompositeOperation='destination-in';
 layer.drawImage(use(fog),0,0,D,D);
 c.drawImage(layer.canvas,0,0)
}
// Paths use the actual 32 road joins and 13 stream joins from the level.
// Each letter is an edge anchor in the original cell. Quadratics are sampled
// densely so gravel, rushes and flowing glints follow the local tangent.
const anchors={A:[0,0],B:[.5,0],C:[1,0],D:[0,.5],E:[.5,.5],F:[1,.5],G:[0,1],H:[.5,1],I:[1,1]};
const roadShapes=['BH','AC','GI','BH GI','AC BH','BC BH','HI BH','BCI','','CEH','','','AEH','AB BH','HG BH','','BEG','AI','CG','AEG','CEI','AC GI','','','','','BH','AC','GI','AI','CG','BH'];
const brookShapes=['DEH','FEH','DF','BH','BEF','DF','DF BH','BED','BED BEF','BH EF','BH DE','DF EH','BH'];

function paths(c,T,water,effects,u,v){
 const pieces=[],bridges=[];
 // Horizontal roads originally span two cells, each with a thin half
 // of the road. Pin the shared axis nearer the active cell.
 const upper=new Set();
 if(!water)for(const q of m.blocks){
  if(q.track===2||q.track===28||q.track===3||q.track===6||q.track===14){
   upper.add((q.y+4)*32+q.x+3);upper.add((q.y+4)*32+q.x+4)
  }
 }
 function put(q,a,b,j){
  let begin=anchors[a],end=anchors[b],mid=j?anchors[j]:null;
  let x=q.x+3,y=q.y+3;
  const pts=[];
  const shoulder=p=>p&&upper.has((y+p[1])*32+x+p[0]) ? .36 : 0;
  const startLift=shoulder(begin),endLift=shoulder(end),lift=shoulder(mid);
  for(let step=0;step<=24;step++){
   const h=step/24,v=1-h;
   const interp=s=>mid?v*v*begin[s]+2*h*v*mid[s]+h*h*end[s]:v*begin[s]+h*end[s];
   let px=x+interp(0),py=y+interp(1);
   py-=mid?v*v*startLift+2*h*v*lift+h*h*endLift:v*startLift+h*endLift;
   // Displacement is world-space continuous, including cell boundaries.
   let xx=px+m.ox,yy=py+m.oy;
   const bend=water?.084:.044;
   const xx1=px+bend*(sin(xx*3.1+yy*2.6)+.4*cos(5.5*yy+2*xx));
   const yy1=py+bend*(cos(xx*2+yy*3.5)+.3*sin(5.4*xx-yy*.4));
   pts.push([xx1*T,yy1*T]);
  }
  return pts
 }
 for(const q of m.blocks){
  if(q.b<0)continue;
  let f=water?q.flow:q.track;if(f<0)continue;
  const route=(water?brookShapes:roadShapes)[f]||'';
  for(const s of route.split(' ')){
   if(!s)continue;
   const p=put(q,s[0],s[s.length-1],s.length>2?s[1]:null);
   pieces.push({p,q,f});
   if(water)effects.push({kind:'flow',x:0,y:0,z:hash(q.x+m.ox,q.y+m.oy),line:p.map(s=>[s[0]*u/T,s[1]*v/T])});
   if(!water&&q.flow>=0){
    const a=p[0],b=p[p.length-1];
    bridges.push([p[12][0],p[12][1],Math.atan2(b[1]-a[1],b[0]-a[0])])
   }
  }
 }
 c.save();c.lineCap='round';c.lineJoin='round';
 // Hue shifts from dark recess through lower bank to the crown of the road.
 const layers=water?[
  ['#142f1d88',.42],['#233b24',.316],['#5b6439',.285],['#8a7949',.24],['#183942',.206],['#19667f',.175],['#329baf',.104],['#8bd6d9',.044]
 ]:[
  ['#1b2d1a55',.405],['#644523cc',.318],['#906837',.27],['#bd9056',.23],['#d7ac6b',.152],['#c6985b',.07]
 ];
 for(const [col,size] of layers){
  c.lineWidth=T*size;c.strokeStyle=col;c.beginPath();
  for(const {p} of pieces){c.moveTo(...p[0]);for(let j=1;j<p.length;j++)c.lineTo(...p[j])}
  c.stroke()
 }
 for(const {p,q,f} of pieces){
  for(let j=1;j<p.length-1;j++){
   const a=p[j-1],b=p[j+1],v=p[j];
   const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),tx=cos(angle),ty=sin(angle);
   const seed=(q.x+m.ox)*237+q.y+m.oy;
   let u=hash(seed,j,f+2),z=hash(seed,j+12,f+6),n=hash(seed,j+14,f+5);
   const put=(offset,drift)=>[v[0]-ty*offset*T+tx*drift*T,v[1]+tx*offset*T+ty*drift*T];
   if(water){
    let [x,y]=put((n-.5)*.143,(u-.5)*.067);
    line(c,x,y,x+tx*z*5,y+ty*z*5,u>.42?'#c6fcff82':'#15374d87',.7+u*.57);
   }else{
    let [x,y]=put((n-.5)*.2,(u-.5)*.06);
    ellipse(c,x,y,.5+z*1.7,.3+u*1.27,u>.63?'#ffe5a282':'#6f503069');
    for(let s of [-1,1]){
     let [a,b]=put(s*.071,0),[v,w]=put(s*.071,.05);
     line(c,a,b,v,w,z<.34?'#8053258d':'#81553262',1.6)
    }
   }
   for(let side of [-1,1]){
    const d=hash(seed+side,j,f);
    let [x,y]=put(side*(.114+d*.10),(n-.5)*.051);
    let radius=1.1+u*2.4;
    if(z>.48||d<.43){
     ellipse(c,x,y+1,radius,radius*.74,'#352a1ccc');
     ellipse(c,x,y,radius,radius*.7,water?(d<.5?'#79807a':'#606849'):(d<.5?'#9d7442':'#647037'));
     ellipse(c,x-1,y-.6,radius*.66,.56,'#e4c984b0')
    }
    if(d>.45){
     for(let j=-1;j<2;j++)line(c,x+j,y+1,x+side*(n*4+j*2),y-2-u*6,j?'#2d551c':'#aac243',1.12)
    }
   }
  }
 }
 for(const [x,y,a] of bridges){
  c.save();c.translate(x,y);c.rotate(a);
  box(c,-16,-12,34,25,'#142317ab',null,2);
  for(let i=-3;i<=3;i++){
   box(c,i*4,-10,4.5,20,i%2?'#97532a':'#bd7f48','#492b1f',1);
   line(c,i*4+1.4,-8,i*4+1.3,5,'#dea56788')
  }
  for(let j of [-9,9]){
   line(c,-14,j,15,j,'#442717',3.5);line(c,-14,j-1,15,j-1,'#e7be78',1);
   for(let k of [-13,13])ellipse(c,k,j,2.5,2,'#9b6a39','#37241b')
  }
  c.restore()
 }
 c.restore()
}
const sites={1:2,5:14,7:8,9:7,10:12,13:3,14:3,15:12,16:3,17:3,21:9,22:5,23:1,25:6,26:10,30:2,32:15,34:11,36:8,37:11,38:10,40:4,43:15,50:1,63:11,64:1,65:12,66:8,69:2,72:3,73:11,76:8,78:1,79:6,80:13,82:7,83:13,84:10,85:2,87:14,88:3,89:2,91:15,94:10,95:7,97:13,120:11,121:12,122:8,123:14};
const castles={12:13,20:3,31:15,58:6,59:10,60:2,61:7,62:6,68:10,70:15,71:6,74:15,75:15,77:5,86:4,96:6,119:14};
const finds={2:14,3:13,4:15,6:7,8:8,11:9,33:7,41:9,45:9,46:6,67:11,90:0,92:15,93:13};
function tilePick(q){
 let {b,obj:o,set:f,over,live,frame}=q;
 if(q.lake)return null;
 if(o===24||o===35||o===42||o===55||o===19||o===44||o===104)return null;
 if(live&&o===27)return ['bounty',clamp(frame>>1,0,6),.94];
 if(o===67&&live)return ['sites',6,1.2];
 if(o===85&&live)return ['sites',12,1.5];
 if(o===99&&b===8)return ['wild',4,1.42];
 if(o===29&&f===41&&frame===217&&!live&&!m.blocks.some(t=>t.live&&t.obj===29&&abs(t.x-q.x)<=2&&abs(t.y-q.y)<=1))return ['sites',0,1.48];
 if(live&&o===29)return ['sites',0,1.82];
 if(live&&o===68)return ['wild',7,2.16];
 if(live&&o===36)return ['keeps',14,1.67];
 if(live&&o===41)return ['bounty',9+((frame>>1)%4),.89];
 if(live&&o===43)return ['ride',6,1.46];
 if(live&&o in finds)return ['bounty',finds[o],.92];
 if(live&&o in sites)return ['sites',sites[o],[2,3,38,39,66,67,80].includes(o)?1.15:1.73];
 if(live&&o in castles)return ['keeps',castles[o],1.9];
 if(o===106||o===107)return ['wild',5,1.13];
 if(o===101)return ['wild',12,1.44];
 if(o===113||o===102||o===105)return ['wild',15,.8];
 if(o===103||o===110||o===115)return ['wild',b===2?14:9,.91];
 let tree=[33,34,42,43,44,49].find(i=>f===i||over===i);
 if(tree||o===99)return ['wild',({33:4,34:5,42:3,43:1,44:2,49:0})[tree]??(b===2?3:b===3?6:0),1.46];
 let peak=[22,23,24,25,26,27,31,32].find(i=>f===i||over===i);
 if(peak||o===100)return ['wild',({22:8,23:10,24:13,25:11,26:9,27:10,31:13,32:10})[peak]??10,1.66];
 if(live&&![0,18,28,56,98].includes(o))return ['sites',6,1.08];
 if([35,36,37,38].includes(f))return null;
 if(o===57||o===108||o===109||o===111)return ['wild',o===109?4:9,.79];
 if((q.flags&8)&&!(q.flags&128)&&!q.road&&!q.stream&&!live&&o===0&&f>20)
  return ['wild',b===2?14:b===5?11:b===4?13:b===1?15:9,.65];
 return null
}
function site(c,k,id,x,y,w,flip=false){
 const h=w*(k==='ride'?.71:1);
 shadow(c,x+2,y-2,w);
 sprite(c,k,id,x-w*.5,y-h,w,h,flip)
}
function rebuild(W,H,T){
 const ratio=T,u=32,v=32;
 const w=Ncells*u,h=Ncells*v;
 const c=scratch('map',w*ratio,h*ratio,true),el=c.canvas;
 c.imageSmoothingQuality='high';
 const p=devicePixelRatio>1?52:40,props=[],effects=[];c.scale(el.width/(Ncells*p),el.height/(Ncells*p));terrain(c,p,effects,u,v);

 c.setTransform(el.width/(Ncells*u),0,0,el.height/(Ncells*v),0,0);

 for(const q of m.blocks){
  if(q.b<0)continue;
  let x=(q.x+3.5)*u,y=(q.y+3.5)*v;
  const a=hash(q.x+m.ox,q.y+m.oy,11);
  const z=hash(q.x+m.ox,q.y+m.oy,12);
  let obj=tilePick(q);if(!obj && q.b===1 && q.block && q.obj===0 && q.set>0)obj=['wild',15,.82];
  if(q.b===0||q.obj===104)effects.push({kind:'sea',x,y,z});
  if(q.obj===39){
   if(q.live)effects.push({kind:'vortex',x,y,z});
   continue
  }
  if(q.obj===81||q.obj===114||q.obj===108||q.obj===112){
   const molten=q.obj===112;
   ellipse(c,x,y,.46*u,.34*v,'#37261d','#69502c',2.3);
   ellipse(c,x,y+2,.42*u,.27*v,molten?'#ec6712':'#0f1919','#855532',1);
   if(molten)effects.push({kind:'camp',x,y,z});
   continue
  }
  if(!obj||q.set===12||q.obj===35)continue;
  let [k,id,scale]=obj;
  if(k==='wild'&&!q.live){
   x+=u*(a-.5)*.36;y+=v*(z-.5)*.33;
   scale*=.76+z*.38;
   if(id===0&&a>.6)id=1;
   if(id===2&&a>.62)id=a>.83?1:0;
   if(id===1&&a>.72)id=0;
   if(id===10&&a>.59)id=9;
   if(id===10&&a<.11)id=8;
   if(q.b===1&&[0,1,2,9,10].includes(id)){
    const low=id<=2?15:(z>.4?1:15);
    props.push({x:x+.31*u*(z>.47?1:-1),y:y+.47*v,k:'wild',id:low,width:(.32+.31*z)*u,flip:a>.5})
   }
  }
  const bottom=y+v*.4;
  props.push({x,y:bottom,k,id,width:scale*min(u,v*1.34),flip:k==='wild'&&a>.5});
  if(q.owner>=-1){
   effects.push({kind:'banner',x:x+u*.45,y:bottom-v*.92,color:banners[q.owner]||'#d7d4bf',mine:true});
   if(q.mine>=0&&q.mine<=6)props.push({x:x+u*.27,y:bottom+2,k:'bounty',id:q.mine,width:min(u*.46,v*.58)})
  }
  if(k==='bounty')effects.push({kind:id===8?'camp':'shine',x,y,z});
  if(k==='sites'&&[0,2,3,12].includes(id))effects.push({kind:'smoke',x:x+u*.1,y:bottom-v*1.45,z});
  if(k==='keeps'&&id===14)effects.push({kind:'portal',x,y:y-v*.5,z});
 }
 for(const t of m.towns.concat(m.actors.filter(q=>q.town&&q.slot<0))){
  if(!t)continue;
  const x=(t.x-m.ox+3.5)*u,y=(t.y-m.oy+3.44)*v;
  if(!cell(t.x-m.ox,t.y-m.oy))continue;
  const size=min(u*4.1,v*4.22);
  props.push({x,y:y+v*.57,k:'keeps',id:clamp(t.type,0,5)+(t.pic?0:8),width:size});
  effects.push({kind:'banner',x:x+size*.38,y:y-v*.2,color:banners[t.color],town:t});
 }
 props.sort((a,b)=>a.y-b.y);
 for(const p of props)site(c,p.k,p.id,p.x,p.y,p.width,p.flip);
 return {el,effects,w:u*Ncells,h:v*Ncells,u,v,key:m.signature,rev:revision,W,H,ratio}
}
function flag(c,x,y,size,color,t){
 if(!color)return;
 c.save();c.translate(x,y);c.scale(size,size);
 line(c,0,0,0,-43,'#281d19',3.4);line(c,0,0,0,-43,'#edcc73',1.3);diamond(c,0,-44,3,'#ffe08e');
 const a=sin(t*.005+x)*3;
 c.beginPath();c.moveTo(0,-41);c.bezierCurveTo(11,-45+a,13,-37-a,27,-42+a);c.lineTo(20,-34+a);
 c.lineTo(28,-26+a);c.bezierCurveTo(15,-21-a,12,-31+a,0,-25);c.closePath();
 c.fillStyle=surface(c,0,0,23,0,['#132238',color,color,'#182336',color]);c.fill();c.strokeStyle='#f8da8d';c.lineWidth=.8;c.stroke();
 diamond(c,9,-34,4,'#fff5c3');c.restore()
}
function ambient(c,e,t){
 const {kind,x,y,z}=e,s=t*.001+z*11;
 if(kind==='banner'){flag(c,x,y,e.mine ? .67 : .96,e.color,t);return}
 if(kind==='vortex'){
  c.save();c.translate(x,y);c.scale(1,.66);c.rotate(-s);
  light(c,0,0,40,'#02131b');
  for(let i=0;i<4;i++){
   c.beginPath();
   for(let k=0;k<40;k++){
    let a=i*TAU/4+k*.085,r=3+k*.84;
    c.lineTo(cos(a)*r,sin(a)*r)
   }
   c.strokeStyle=i%2?'#c4f6eca8':'#75d9f5aa';c.lineWidth=2;c.stroke()
  }
  c.restore();return
 }
 if(kind==='flow'){
  const stride=(s*.26%1)*20,j=floor(stride),k=stride-j;
  const [a,b]=e.line[j],[d,h]=e.line[j+1],[f,g]=e.line[j+3];
  line(c,a+(d-a)*k,b+(h-b)*k,f,g,'#c3f8ff99',.94);
  if(j>8&&j<18)light(c,f,g,3,'#e3ffff',.53);
  return
 }
 if(kind==='sea'){
  c.globalAlpha=.13+.10*sin(s*1.4);
  for(let i=0;i<3;i++){const dx=sin(i*5+s)*8+i*11;line(c,x-15+dx,y-10+i*8,x-8+dx,y-11+i*8,'#d0f6ff',.9)}
  c.globalAlpha=1
 }else if(kind==='shine'){
  const g=max(0,sin(s*2.6))**12;
  if(g<.02)return;
  const ox=x+6*cos(s),oy=y-13;
  light(c,ox,oy,18,'#ffd770',g*.9);
  c.globalAlpha=g;line(c,ox,oy-11,ox,oy+11,'#fff6b6',1.6);line(c,ox-7,oy,ox+7,oy,'#fff6b6',1.2);c.globalAlpha=1
 }else if(kind==='camp'||kind==='portal'){
  light(c,x,y,28+4*sin(s*13),kind==='camp'?'#ff9d12':'#85f5ff',.38);
  for(let i=0;i<7;i++){let p=(s*.7+i/7)%1;ellipse(c,x+sin(i*5+p*6)*13,y-p*35,1.4-p,1.4-p,kind==='camp'?'#ffc53e':'#6eefff')}
 }else if(kind==='smoke'){
  for(let i=0;i<5;i++){let p=(s*.36+i/5)%1;light(c,x-20*p+sin(8*p+i)*3,y-41*p,6+13*p,'#e9e2cc',.23*(1-p))}
 }
}
function roamingFrame(q,t){
 // Original idle sequences 8–12, with a position-based offset so neighbouring
 // patrols are independent. The engine remains the only source of movement.
 const seq=window.Sprites?.units?.[q.frame]?.seq;
 if(!seq)return 0;
 const phase=t*.007+hash(m.ox+q.x,m.oy+q.y,39)*124;
 const frames=seq[8+floor(phase/26)%5],i=floor(phase%26);
 return frames?.[i]??seq[7]?.[0]??0
}
// Live scenery. Tile ownership, visibility, animation and all hit targets come from GameArea.
const canvas=document.createElement('canvas'),input=document.getElementById('canvas'),c=canvas.getContext('2d');
canvas.id='landscape';canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
input.after(canvas);
const stats={frames:0,changes:0,hidden:0,errors:0};
const special={};
for(const [key,file] of Object.entries({mist:'world/mist.png',panel:'art/panel.png',icons:'art/regalia.png',a:'art/lords0.webp',b:'art/lords1.webp',d:'art/lords2.webp'})){
 const im=special[key]=HeirsMedia.picture();im.src=file;im.onload=()=>{revision++;redraw=true}
}
let draft=null,shown=false,redraw=false,baseline=null,prev=null,ui=null,timer=0,tip=null,modal=null,player=null;
const decode=p=>{if(!p)return '';let a=Module.HEAPU8||window.HEAPU8;if(!a)return '';let end=p;while(end<p+190&&a[end])end++;let s=a.subarray(p,end),v=utf.decode(s);return v.includes('�')?(window.English?latin:win).decode(s):v};
const idx=a=>a?clamp(Math.round(Math.log2(a)),0,5):0;
// Magnify only the adventure viewport. Route commands still come from
// GameArea and all interactive coordinates are projected back before SDL.
let zoom=1.24;
function magnify(value){
 zoom=Math.max(1,Math.min(1.72,Math.round(value*100)/100));
 if(m)m.zoom=zoom;redraw=true;
}
function worldInput(e){
 if(!shown||!m||modal||window.HeirsCastle?.active||window.HeirsBattle?.active||window.HeirsHero?.active||window.HeirsFolio?.active)return;
 if(e.type==='keydown'){
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&['+','=','-','0'].includes(e.key)&&e.target===input){
   e.preventDefault();e.stopImmediatePropagation();
   magnify(e.key==='0'?1:zoom+(e.key==='-'?-.12:.12))
  }
  return
 }
 if(e.target!==input||zoom===1)return;
 const box=input.getBoundingClientRect();
 function remap(p){
  let {left,top,width,height,w,h}=m;
  let x=(p.clientX-box.left)*w/box.width,y=(p.clientY-box.top)*h/box.height;
  if(x<left||x>=left+width||y<top||y>=top+height)return;
  const a=left+width/2,b=top+height/2;
  const X=box.left+(a+(x-a)/zoom)*box.width/w,Y=box.top+(b+(y-b)/zoom)*box.height/h;
  for(const [k,v] of Object.entries({clientX:X,clientY:Y,pageX:X+scrollX,pageY:Y+scrollY,offsetX:X-box.left,offsetY:Y-box.top})){
   try{Object.defineProperty(p,k,{value:v,configurable:true})}catch{}
  }
 }
 if(e.changedTouches){
  const all=new Set([...e.changedTouches,...e.touches,...e.targetTouches]);all.forEach(remap)
 }else remap(e)
}
for(const type of ['keydown','mousemove','mousedown','mouseup','click','dblclick','contextmenu','touchstart','touchend','touchmove'])
 addEventListener(type,worldInput,{capture:true,passive:type!=='keydown'});

function begin(d,stock){
 const [w,h,nx,ny,ox,oy,x,y,left,top,width,height,mw,mh,day,week,month,color]=d;
 draft={zoom,w,h,nx,ny,ox,oy,x,y,left,top,width,height,mw,mh,day,week,month,color,funds:stock,actors:[],heroes:[],towns:[],blocks:[],path:[]}
}
function piece(town,x,y,race,color,id,kind,ptr,current,own,dx=0,dy=0,dir=0,move=0,maxMove=0,mana=0,maxMana=0,step=0,level=0){
 if(!draft||(!own&&draft.actors.some(p=>p.x===x&&p.y===y&&p.town===town)))return;
 const p={x,y,town,id,type:idx(race),pic:kind,color,ptr,current,slot:-1,dx,dy,dir,move,maxMove,mana,maxMana,step,level};
 draft.actors.push(p);
 if(own){const list=town?draft.towns:draft.heroes;p.slot=list.length;list.push(p)}
 if(current)draft.focus=p
}
function army(stacks,build){
 const who=draft?.actors.at(-1);
 if(!who||who.slot<0)return;
 who.army=Array.from({length:5},(_,i)=>stacks[i*2+1]?{unit:stacks[i*2],count:stacks[i*2+1]}:null);
 if(who.town)who.build=build
}
function ground(heap,ptr){
 const d=draft;
 if(!d)return;
 const read=p=>{if(!p)return '';let j=p;while(j<p+128&&heap[j])j++;const a=heap.subarray(p,j),s=utf.decode(a);return s.includes('�')?(window.English?latin:win).decode(a):s};
 for(const a of d.actors){a.name=read(a.ptr);delete a.ptr}
 const a=new Int32Array(heap.buffer,ptr,d.nx*d.ny*11);
 Ncells=Math.max(d.nx,d.ny)+6;
 let sig=0;const hashIn=n=>sig=Math.imul(sig^n,16777619);
 const thresholds=[30,92,146,208,262,321,361,415,432];
 for(let j=-3;j<Ncells-3;j++)for(let i=-3;i<Ncells-3;i++){
  const k=11*(j*d.nx+i),exists=i>=0&&j>=0&&i<d.nx&&j<d.ny;
  let b=exists&&a[k]>=0?thresholds.findIndex(v=>a[k]<v):-1;
  const q={x:i,y:j,b,owner:-2,mine:-1};d.blocks.push(q);
  hashIn(b);if(b<0)continue;
  q.obj=a[k+1]&127;q.live=a[k+1]>=128;q.set=a[k+2];q.frame=a[k+3];q.over=a[k+4];
  q.lake=q.obj===100&&q.set===51&&q.frame>=54&&q.frame<=62;q.track=a[k+5];q.flow=a[k+6];q.road=!!a[k+7];q.stream=q.flow>=0;q.block=!a[k+10];q.name=read(a[k+9]);
  if(q.obj===24){q.set=12;q.live=true}
  hashIn(q.obj);hashIn((q.set<<16)+(q.frame<<8)+q.over);hashIn(q.flow+80*q.track)
 }
 for(const a of d.actors)if(a.town)hashIn(a.x+512*a.y+65536*a.type+1048576*a.color+33554432*a.pic);
 d.signature=[d.ox,d.oy,d.nx,d.ny,sig].join('.')
}
function route(x,y,left){if(draft)draft.path.push({x,y,left})}
function seal(heap,p){
 if(!draft)return;
 m=draft;draft=null;
 prev=heap.slice(p,p+m.w*m.h);redraw=true;
}
function view(heap,p,w,h,rect){
 if(!m||w!==m.w||h!==m.h)return;
 ui=rect;baseline=heap.slice(p,p+w*h);redraw=true
}
function hide(){
 if(!shown)return;
 shown=false;stats.hidden++;canvas.hidden=true;canvas.style.display='none';cancelAnimationFrame(timer);timer=0;tip=null
}
function worldCoords(x,y){return [m.x+(x-m.ox+.5)*32,m.y+(y-m.oy+.5)*32]}
function drawRoute(t){
 let from=m.focus?.town?null:m.focus;
 for(let i=0;i<m.path.length;i++){
  const step=m.path[i],[x,y]=worldCoords(step.x,step.y),ink=step.left>0?'#d6ffa0':'#ff8450';
  if(from){
   const [a,b]=worldCoords(from.x,from.y);c.save();c.translate(x,y);c.rotate(Math.atan2(y-b,x-a));
   const g=sin(t*.005-i*.5);c.translate(g*1.3,0);
   for(let q=-1;q<=0;++q){
    c.beginPath();c.moveTo(q*9-3,-4);c.lineTo(q*9+2,0);c.lineTo(q*9-3,4);
    c.strokeStyle='#142921';c.lineWidth=4;c.stroke();c.strokeStyle=ink;c.lineWidth=2;c.stroke()
   }c.restore()
  }
  if(i===m.path.length-1){ellipse(c,x,y,12,12,null,'#312d15',3);ellipse(c,x,y,12,12,null,ink,1.6)}
  from=step
 }
}
// Keys are the engine's one-hot Direction constants. Mirror only the west
// views. An in-place turn (index >= 45) has no stride or tile displacement.
const angles={1:1,2:0,4:1,8:4,16:2,32:3,64:2,128:4};
function pose(hero){
 const dir=hero.dir,angle=angles[dir]??4,flip=dir===1||dir===64||dir===128;
 const walking=hero.step<45&&(hero.dx!==0||hero.dy!==0||hero.step%9>0);
 const phase=walking?Math.floor(Math.max(Math.abs(hero.dx),Math.abs(hero.dy))/4):0;
 if(hero.pic)return {sheet:'ride',col:6,flip,walking};
 if(angle===4)return {sheet:'profile',col:walking?[1,1,2,2,2,3,3,3][phase%8]:0,flip,walking};
 return {sheet:walking&&phase>=3&&phase<7?'stride':'riders',col:angle,flip,walking}
}
function rider(ctx,hero,x,y,t){
 const {sheet,col,flip,walking}=pose(hero);
 flag(ctx,x+(flip?1:-1)*16,y-7,.82,banners[hero.color]||gold,t);
 const img=art[sheet];
 if(hero.pic||!img?.naturalWidth){
  site(ctx,'ride',hero.pic?6:hero.type+(walking&&hero.step%4<2?8:0),x,y,hero.pic?51:55,flip);
  return
 }
 const sw=img.naturalWidth/4,sh=img.naturalHeight/6,size=sheet==='profile'?51:44;
 shadow(ctx,x,y-2,37);
 ctx.save();ctx.translate(x,y+1);if(flip)ctx.scale(-1,1);
 ctx.drawImage(HeirsMedia.mounted(img),sw*col+1,sh*hero.type+1,sw-2,sh-2,-size/2,-size,size,size);
 ctx.restore()
}
function renderField(t){
 const {x,y,width,height,left,top}=m;
 const z=m.zoom||1,ox=left+width/2,oy=top+height/2;
 c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
 if(special.mist.naturalWidth)c.drawImage(special.mist,left,top,width,height);
 else c.drawImage(art.clouds,left,top,width,height);
 c.translate(ox,oy);c.scale(z,z);c.translate(-ox,-oy);
 c.save();c.translate(x-96,y-96);
 // A sub-tile pan changes the native ROI before the hero reaches the next
 // square. Keep the last map texture anchored to the world for those frames.
 const transit=land&&land.rev===revision&&m.focus&&!m.focus.town&&(m.focus.dx||m.focus.dy)
   &&abs(m.ox-land.ox)<=1&&abs(m.oy-land.oy)<=1&&land.side===Ncells;
 if(!transit&&(!land||land.key!==m.signature||land.rev!==revision)){
  land=rebuild(m.w,m.h,devicePixelRatio>1?3.25:2.4);stats.changes++;
  land.ox=m.ox;land.oy=m.oy;land.side=Ncells;
 }
 c.translate((land.ox-m.ox)*32,(land.oy-m.oy)*32);
 c.drawImage(land.el,0,0,Ncells*32,Ncells*32);
 for(const e of land.effects){
  c.save();c.translate(e.x,e.y);if(e.kind!=='flow')c.scale(.55,.55);c.translate(-e.x,-e.y);ambient(c,e,t);c.restore()
 }
 c.restore();
 drawRoute(t);
 for(const q of m.blocks){
  if(q.b<0||q.obj!==24||q.frame>=66)continue;
  let a=x+(q.x+.5)*32,b=y+(q.y+.91)*32;
  shadow(c,a,b,36);
  Actors.fit(c,q.frame,roamingFrame(q,t),a,b-17,43,40,q.x>m.nx/2)
 }
 for(const hero of m.actors){
  if(hero.town)continue;
  let [a,b]=worldCoords(hero.x,hero.y);a+=hero.dx;b+=hero.dy+12;
  if(a<left-40||a>left+width+40||b<top-20||b>top+height+56)continue;
  if(hero.current){
   light(c,a,b-14,33,'#ffe687',.55);ellipse(c,a,b-2,18,7,'#ffd65a55','#362410',2.7);
   ellipse(c,a,b-2,18,7,null,'#ffeca3',1.25);
   for(let n=0;n<4;n++){const v=t*.00135+TAU*n/4;diamond(c,a+18*cos(v),b-2+7*sin(v),2,'#fff8c1')}
  }
  rider(c,hero,a,b,t);
 }
 if(tip?.q){let q=tip.q;box(c,x+q.x*32+1,y+q.y*32+1,30,30,'#f4e49a1c','#ffe8a2bb',6)}
 c.restore()
}
function royal(c,x,y,w,h){
 c.fillStyle='#071522';c.fillRect(x,y,w,h);const im=special.panel;
 if(!im.naturalWidth)return;
 const W=im.naturalWidth,H=im.naturalHeight;
 const ax=[0,186,W-186,W],ay=[0,148,H-148,H],r=min(w*.25,h*.28,35),bx=[x,x+r,x+w-r,x+w],by=[y,y+r*.8,y+h-r*.8,y+h];
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)
 c.drawImage(im,ax[i],ay[j],ax[i+1]-ax[i],ay[j+1]-ay[j],bx[i],by[j],bx[i+1]-bx[i]+.25,by[j+1]-by[j]+.25);
}
function icon(ctx,id,x,y,s){
 const im=special.icons;if(!im.naturalWidth)return;
 const w=im.naturalWidth/4,h=im.naturalHeight/4;
 ctx.drawImage(im,(id%4)*w,Math.floor(id/4)*h,w,h,x,y,s,s)
}
function portrait(c,a,x,y,w,h){
 let n=Math.max(0,(a.id||1)-1)%54;if(n>=36)n=[37,38,39,36,41,42,43,44,45,46,47,40,48,50,49,52,53,51][n-36];const img=special[['a','b','d'][floor(n/18)]];
 if(!img.naturalWidth)return;let u=img.naturalWidth/6,v=img.naturalHeight/3;
 c.drawImage(img,(n%6)*u+2,(floor(n/6)%3)*v+2,u-4,v-4,x,y,w,h)
}
const commands=tr(['Next hero','Move','Kingdom','Cast spell','End turn','Adventure','File','Options'],['Герой','В путь','Королевство','Магия','Конец хода','Мир','Файл','Игра']);
let disabled=0,pressed=0,movement=0;
function orders(off,down,mode){
 if(off!==disabled||down!==pressed||movement!==mode)redraw=true;
 disabled=off;pressed=down;movement=mode
}
function orderTitle(i){
 if(i===1&&movement)return movement===1?tr('Visit again','Посетить снова'):tr('Clear path','Отменить путь');
 if(disabled&(1<<i))return [tr('No moves left','Нет ходов'),tr('Select a destination','Укажи цель'),'',tr('No spells available','Нет доступных заклинаний')][i]||commands[i];
 return commands[i]
}
function restriction(a){
 if(!a?.town||a.build===1||a.build==null)return '';
 return a.build===2?tr('Already built today','Сегодня уже строили'):
 a.build===9?tr('Insufficient resources','Мало ресурсов'):
 a.build===8?tr('Missing prerequisite','Нужна другая постройка'):
 a.build===0?tr('Fully built','Всё построено'):tr('Construction unavailable','Строительство недоступно')
}
function mark(x,y,status){
 const ink=status===9?'#eebe67':'#ffc7af';
 ellipse(c,x,y,6.4,6.4,'#360e1b','#deb171',.8);
 c.save();c.lineCap='round';
 for(const s of [-1,1])line(c,x-2.7,y-2.7*s,x+2.7,y+2.7*s,ink,1.8);
 c.restore()
}
function forces(x,y,w,h,actor){
 const unitWidth=w/5;
 for(let i=0;i<5;i++){
  const stack=actor.army[i],cx=x+(i+.5)*unitWidth;
  const bg=surface(c,cx,y,cx,y+h,['#243c4e','#112332','#061322']);
  box(c,cx-unitWidth/2+.8,y,unitWidth-1.6,h,bg,stack?'#a28555':'#34424d',2);
  if(!stack){diamond(c,cx,y+h/2,2.5,'#d4ac5c55');continue}
  const standing=window.Sprites.units[stack.unit]?.seq?.[7]?.[0]??1;
  Actors.fit(c,stack.unit,standing,cx,y+(h-11)*.5+1,unitWidth-1,h-11);
  line(c,cx-unitWidth*.38,y+h-12,cx+unitWidth*.38,y+h-12,'#b8945080',.6);
  label(c,String(stack.count),cx,y+h-5.8,10.5,paper,'center',unitWidth-2,true)
 }
}
function hud(t){
 const {w,h,left,top,width,height}=m;
 const [x,y,r,rh,iy,ih,by,bh,sy,sh,fh,ft]=ui;
 const base=x-9;
 c.fillStyle='#091626';c.fillRect(base,0,w-base,h);
 royal(c,base+1,1,w-base-2,h-2);
 c.save();c.globalAlpha=.49;c.drawImage(art.clouds,x,y,r,rh);c.restore();
 // Paint the explored radar exactly where the native click target lies.
 if(baseline){
  const colors=['#213c57','#7f9964','#a2b9b2','#7ca998','#bb8675','#eccb89','#b19371','#c57b55','#d9b475'];
  const radar=scratch('overview',r,rh);radar.clearRect(0,0,r,rh);
  const mm=radar.createImageData(r,rh);
  for(let j=0,q=0;j<rh;j++)for(let i=0;i<r;i++,q+=4){
   const n=baseline[(j+y)*w+x+i];if(n<8||n===36||n===37)continue;
   const col=n<72?[124,138,96]:n<124?[179,146,91]:n<179?[43,132,163]:[150,150,117];
   mm.data[q]=col[0];mm.data[q+1]=col[1];mm.data[q+2]=col[2];mm.data[q+3]=195
  }radar.putImageData(mm,0,0);c.drawImage(radar.canvas,x,y)
 }
 const ux=r/m.mw,uy=rh/m.mh;
 for(const a of m.actors)ellipse(c,x+(a.x+.5)*ux,y+(a.y+.5)*uy,a.town?2:1.5,1.8,banners[a.color]||paper,'#ffd781',.45);
 c.strokeStyle='#ffd67d';c.lineWidth=.85;c.strokeRect(x+ux*(m.ox+(left-m.x)/32),y+uy*(m.oy+(top-m.y)/32),ux*width/32,uy*height/32);
 c.strokeStyle='#b88e4c';c.strokeRect(x-.5,y-.5,r+1,rh+1);
 for(let col=0;col<2;col++){
  const px=x+col*r/2,list=col?m.towns:m.heroes;
  label(c,tr(...(col?['Towns','Города']:['Heroes','Герои'])),px+29,iy-7,9,gold);
  const count=Math.max(1,Math.round(ih/32));
  for(let k=0;k<count;k++){
   const py=iy+k*32,a=list[k+(col?ft:fh)];
   if(!a){
    if(k<3){box(c,px,py,55,30,'#0b1a2c75','#92784953',2);diamond(c,px+27,py+15,3.5,'#a47c444c')}
    continue
   }
   box(c,px,py,55,30,a.current?'#654625':'#183246',a.current?'#ffdda1':'#9f8149',2);
   if(col){
    sprite(c,'keeps',a.type+(a.pic?0:8),px+12,py-.5,32,31);
    if(restriction(a))mark(px+49,py+5.5,a.build)
   }
   else{
    portrait(c,a,px+13,py+1,29,28);
    for(const [dx,n,mx,color]of[[5,a.move,a.maxMove,'#91d95c'],[46,a.mana,a.maxMana,'#6be9ff']]){
     box(c,px+dx,py+3,4,24,'#020a12','#aa8d60',1);const level=clamp(n/(mx||1),0,1)*23;
     c.fillStyle=color;c.fillRect(px+dx+.6,py+26.5-level,3,level)
    }
   }
  }
  const bx=px+62;line(c,bx,iy+15,bx,iy+ih-15,'#795c38',1.6);
  for(let dy of [6,ih-8]){let yy=iy+dy,idx=dy<10?-1:1;c.fillStyle='#c39c5e';c.beginPath();c.moveTo(bx-4,yy-idx*2);c.lineTo(bx,yy+idx*2.4);c.lineTo(bx+4,yy-idx*2);c.fill()}
 }
 if(m.towns.length<4&&m.heroes.length<4){
  const a=m.focus,dy=by-73;
  if(a&&iy+32*Math.max(m.towns.length,m.heroes.length)<dy-2){
   c.save();c.globalAlpha=.84;c.drawImage(art.clouds,x+4,dy,r-8,66);c.restore();
   line(c,x+5,dy,x+r-5,dy,'#a88a4d');label(c,a.name,x+r/2,dy+15,14,paper,'center',r-12);
   label(c,a.town?faction[a.type]:tr('Level ','Уровень ')+a.level+'  ·  '+faction[a.type],x+r/2,dy+33,10,gold,'center',r-12);
   if(!a.town)label(c,tr('Move ','Ход ')+a.move+'   ·   '+tr('Mana ','Мана ')+a.mana,x+r/2,dy+50,9,silver,'center',r-6)
  }
 }
 for(let i=0;i<8;i++){
  const sx=x+(i%4)*r/4,py=by+floor(i/4)*bh/2,s=r/4;
  box(c,sx+1,py+1,s-2,bh/2-2,'#071624',tip?.cmd===i?'#fff5b0':'#ad874f',2);
  const shift=pressed&(1<<i)?1.7:0;
  c.save();if(disabled&(1<<i))c.globalAlpha=.42;
  icon(c,i===1&&movement===1?2:i,sx+2+shift,py+2+shift,s-4);
  if(i===1&&movement===2)mark(sx+s-7,py+7,2);
  c.restore();
  if(tip?.cmd===i)box(c,sx+1,py+1,s-2,bh/2-2,'#fff1ac21','#ffe7b2',2)
 }
 const center=x+r/2,focus=m.focus,calendar=tr('Month ','Мес. ')+m.month+'  ·  '+tr('Week ','Нед. ')+m.week+'  ·  '+tr('Day ','День ')+m.day;
 line(c,x+5,sy+5,x+r-5,sy+5,'#c79b50');
 label(c,calendar,center,sy+16,10.3,gold,'center',r-6);
 if(ui[12]===2){
  label(c,tr('Towns ','Города ')+m.towns.length+'  ·  '+tr('Gold ','Золото ')+m.funds[6],center,sy+34,11,paper,'center',r-5);
  for(let i=0;i<6;i++){
   const dx=x+(i+.5)*r/6;
   sprite(c,'bounty',i,dx-10,sy+43,20,20);
   label(c,String(m.funds[i]),dx,sy+73,10,paper,'center',r/6-1,true)
  }
 }else if(focus?.army&&ui[12]!==5){
  forces(x,sy+26,r,Math.min(46,sh-46),focus);
  const gained=ui[12]===4&&ui[13]?stock[Math.log2(ui[13])]:null;
  const subtitle=gained?'+'+ui[14]+' '+gained:tip?.title||restriction(focus)||focus.name;
  label(c,subtitle,center,sy+sh-11,11,gained?'#bce699':paper,'center',r-6)
 }else label(c,ui[12]===5?tr('Rival turn','Ход противника'):tip?.title||tr('Day ','День ')+m.day,center,sy+47,15,paper,'center',r-6);
 const gap=(width-10)/7;
 for(let i=0;i<7;i++){
  const dx=left+5+i*gap;sprite(c,'bounty',i,dx+14,-.5,17,17);
  label(c,String(m.funds[i]),dx+37,7.7,10.6,paper,'left',gap-40)
 }
 const city=m.towns.find(a=>a.current);label(c,tip?.title||city?.name||m.focus?.name||'Heirs of Might & Myth',left+width/2,h-8,10.6,paper,'center',width-18)
}

function render(t){
 const {w,h,left,top,width,height}=m;
 const scale=window.devicePixelRatio>1.2?3:2;
 if(canvas.width!==scale*w||canvas.height!==scale*h){canvas.width=scale*w;canvas.height=scale*h}
 c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 royal(c,0,0,w,h);renderField(t);
 c.strokeStyle='#d3aa61';c.lineWidth=.85;c.strokeRect(left-.5,top-.5,width+1,height+1);
 hud(t);
 if(modal){
  const hole=window.HeirsInk?.boxes.find(s=>Math.abs(s.x-modal.x)<29&&Math.abs(s.w-modal.w)<40&&Math.abs(s.h-modal.h)<40)||modal;
  c.clearRect(hole.x,hole.y,hole.w,hole.h)
 }
 shown=true;canvas.hidden=false;canvas.style.display='block';redraw=false;stats.frames++
}
let lastTime=0;
function draw(){
 if(!shown)return;timer=requestAnimationFrame(draw);
 const t=performance.now();if(t-lastTime<76&&!redraw)return;
 lastTime=t;
 try{render(t)}catch(err){hide();console.error('map animation',err)}
}
function display(heap,ptr,w,h){
 if(!m||!ui||!baseline||!prev||m.w!==w||m.h!==h||!Gold.pref.hd||!art.ground.naturalWidth||!art.keeps.naturalWidth||window.HeirsBattle?.active){hide();return}
 let x1=w,y1=h,x2=0,y2=0,n=0;
 const {left,top,width,height}=m;
 for(let j=top+1;j<top+height-1;j+=4){
  for(let i=left+1;i<left+width-1;i+=4){
   const k=j*w+i;if(prev[k]===heap[ptr+k])continue;
   if(++n>width*height*.046){hide();return}
   x1=min(i,x1);x2=max(i,x2);y1=min(j,y1);y2=max(j,y2)
  }
 }
 const rect=n>4?{x:x1-5,y:y1-5,w:x2-x1+11,h:y2-y1+11}:null;
 if(rect&&rect.w*rect.h>width*height*.91){hide();return}
 if(rect||modal)redraw=true;modal=rect;
 if(!redraw&&shown)return;
 try{render(performance.now());if(!timer)timer=requestAnimationFrame(draw)}
 catch(e){if(!stats.errors++)console.error('world painter',e);hide()}
}
input.addEventListener('mousemove',e=>{
 if(!shown||!m||!ui||modal)return;
 const r=input.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*m.w,y=(e.clientY-r.top)/r.height*m.h;
 const [ux,uy,uw,uh,iy,ih,by,bh]=ui;
 if(x>=ux&&x<ux+uw&&y>=by&&y<by+bh){const cmd=floor(4*(x-ux)/uw)+4*floor(2*(y-by)/bh);tip={cmd,title:orderTitle(cmd)}}
 else if(x>=ux&&x<ux+uw&&y>=iy&&y<iy+ih){const col=x>=ux+uw/2;const a=(col?m.towns:m.heroes)[floor((y-iy)/32)+(col?ui[11]:ui[10])];tip={title:restriction(a)||a?.name}}
 else if(x>=ux&&x<ux+uw&&y>=ui[8]+26&&y<ui[8]+72){
  if(ui[12]===2)tip={title:stock[floor(6*(x-ux)/uw)]};
  else{const stack=m.focus?.army?.[floor(5*(x-ux)/uw)];tip=stack?{title:UnitNames[stack.unit]+' · '+stack.count}:null}
 }
 else{
  const i=floor((x-m.x)/32),j=floor((y-m.y)/32),q=cell(i,j);
  const a=m.actors.find(a=>a.x===m.ox+i&&a.y===m.oy+j);
  tip=q?.b>=0?{q,title:a?.name||(q.obj===24?UnitNames[q.frame]:q.name)||climates[q.b]}:null
 }
},{capture:true});
input.addEventListener('mouseleave',()=>{tip=null});
return{begin,ground,piece,army,orders,pose,route,seal,view,display,stats,royal,icon,portrait,flag,get controls(){return {disabled,pressed,movement}},get active(){return shown},get scene(){return m},get ui(){return ui},get dialog(){return modal}};
})();
