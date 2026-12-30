// Adventure map. Read-only presentation adapter for the indexed engine.
// The projected grid and pointer transforms are inverses. No orders, routes,
// visibility or account balances are simulated here.
window.HeirsMap=(()=>{
'use strict';
const tr=(en,ru)=>window.English===false?ru:en;
const src=new URL('world/',document.currentScript?.src||document.baseURI);
const art={},images=['ground','clouds','wild','groves','biomes','bounty','sites','keeps','ride','riders','stride','profile','pennants'];
let revision=0,land=null,mini=null,point=null,buttons=[],hover=null;
const ready=Promise.all(images.map(key=>new Promise(done=>{
 const el=art[key]=HeirsMedia.picture();
 // Terrain art is drawn only when the ground changes. Keep it decoded.
 el.onload=()=>{if(['ground','wild','groves','biomes','sites'].includes(key))art[key]=HeirsMedia.still(el);revision++;done(true)};el.onerror=()=>{console.warn('Missing world illustration',key);done(false)};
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
 if(el)HeirsMedia.wake(el);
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
// Blend the overlapping margins once. No mirrored crests or shells,
// pixel readback or external texture, including on file://.
const repeats={};
function seamless(T,id){
 if(repeats[id]?.size===T)return repeats[id].tile;
 const d=T*(id?5:7),g=T,im=art.ground,sw=im.naturalWidth/3,sh=im.naturalHeight/3;
 const tile=buffer(d,d),c=tile.getContext('2d'),strip=buffer(g,d+g),s=strip.getContext('2d');
 const sample=(ctx,x,y)=>ctx.drawImage(im,id%3*sw+4,floor(id/3)*sh+4,sw-8,sh-8,x,y,d+g,d+g);
 sample(c,0,0);sample(s,-d,0);
 s.globalCompositeOperation='destination-in';
 s.fillStyle=surface(s,0,0,g,0,['#fff','#fff0']);s.fillRect(0,0,g,d+g);
 c.drawImage(strip,0,0);
 const end=buffer(d,g),e=end.getContext('2d');
 sample(e,0,-d);e.drawImage(strip,0,-d);
 e.globalCompositeOperation='destination-in';e.fillStyle=surface(e,0,0,0,g,['#fff','#fff0']);e.fillRect(0,0,d,g);
 c.drawImage(end,0,0);
 if(!id){c.fillStyle='#03264035';c.fillRect(0,0,d,d)}
 repeats[id]={size:T,tile};return tile
}
function coastPattern(brush,T,id){
 const pattern=brush.createPattern(seamless(T,id),'repeat');
 const origin=new DOMMatrix().translate((3-m.ox)*T,(3-m.oy)*T);
 pattern.setTransform(id?origin.rotate(17):origin.skewY(-7).skewX(16));
 brush.fillStyle=pattern;brush.fillRect(0,0,Ncells*T,Ncells*T)
}
function grain(x,y){
 const a=floor(x),b=floor(y),u=x-a,v=y-b;
 return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v-.5
}
// Each patch runs between four tile centres. Signed distance and detail
// use world coordinates, so panning never regenerates or shifts the surf.
function breaker(T,X,Y,bits){
 const image=new ImageData(2*T,T),px=image.data;
 const a=bits&1,b=(bits>>1)&1,c=(bits>>2)&1,d=bits>>3;
 for(let j=0;j<T;j++){
  const v=(j+.5)/T,y=Y+v;
  const left=a+(c-a)*v,right=b+(d-b)*v;
  for(let i=0;i<T;i++){
   const u=(i+.5)/T,x=X+u,index=(2*T*j+i)*4;
   const f=left+(right-left)*u-.5;
   if(f<-.34)continue;
   if(f>.48){px[index+3]=255;continue}
   const fine=hash(X*T+i,Y*T+j),fleck=grain(24*x,24*y);
   const bend=.23*grain(x*1.7,y*1.7)+.105*grain(4*x,4*y)+.039*grain(11*x,11*y);
   const dist=f+bend+.021*fleck+.009*(fine-.5);
   px[index+3]=255*clamp(dist*T+.5,0,1);
   const k=index+4*T;
   if(dist<0){
    // The darker, wet lip of the sand breaks up just above the swash.
    const tide=clamp(1+dist*10+fleck*.5,0,1);
    px[k]=99;px[k+1]=49;px[k+2]=21;px[k+3]=tide*(133+fine*61);
    continue
   }
   const curl=grain(x*6+8,y*6+3),wash=grain(x*16,y*16+9);
   const deep=clamp(1-dist*2.27+curl*.2,0,1);
   const crest=dist-.024+fleck*.035;
   const lace=dist-.153+curl*.118+wash*.038;
   const rim=clamp(1.13-abs(crest)*36+fine*.41+curl*.72,0,1);
   const spray=clamp(1-abs(lace)*26+fleck*1.7,0,1)*clamp(.42+curl*2+fine*.42,0,1);
   const foam=max(rim,spray,clamp((.115-dist)*9+wash*.9+fine*.83-.58,0,1));
   const glint=fine*18+wash*50;
   px[k]=23+deep*44+foam*181+glint;
   px[k+1]=156+deep*52+foam*62+glint;
   px[k+2]=181+deep*18+foam*55+glint;
   px[k+3]=max(foam*255,deep*(189+glint))
  }
 }
 return image
}
// Bounded atlas of paired water masks and coloured foam. No work per
// animation frame. Draw all stamps only after uploads (WebKit).
let coast;
function paintSea(layer,brush,T,kind){
 const size=Ncells*T;
 if(!coast||coast.t!==T)coast={t:T,keys:new Map(),pages:[],limit:64};
 const {keys,pages}=coast,tiles=[];
 brush.globalCompositeOperation='source-over';brush.clearRect(0,0,size,size);
 brush.fillStyle='#fff';
 for(let j=0;j<Ncells-1;j++)for(let i=0;i<Ncells-1;i++){
  const n=j*Ncells+i;
  const corners=[kind[n],kind[n+1],kind[n+Ncells],kind[n+Ncells+1]];
  if(!corners.includes(0))continue;
  const x=(i+.5)*T,y=(j+.5)*T;
  if(!corners.some(t=>t>0)){brush.fillRect(x,y,T,T);continue}
  let bits=0;
  for(let z=0;z<4;z++){
   const v=corners[z];
   if(v===0||v<0&&(corners[z^1]===0||corners[z^2]===0))bits|=1<<z
  }
  const X=m.ox+i-3,Y=m.oy+j-3,key=((Y*512+X)*16+bits);
  // Touch every visible entry before allocating. This pins the entire view
  // even when the incoming column is scanned before the outgoing one.
  const pos=keys.get(key);
  if(pos){keys.delete(key);keys.set(key,pos)}
  tiles.push({x,y,key,pos,bits,X,Y})
 }
 // Grow only to the largest visible working set, in pages of 64 stamps.
 // Retain a one-cell margin for changes at the fog and viewport edges.
 coast.limit=max(coast.limit,Math.ceil((tiles.length+Ncells*2)/64)*64);
 for(const t of tiles){
  if(t.pos)continue;
  let pos;
  if(keys.size===coast.limit){
   const first=keys.keys().next().value;
   pos=keys.get(first);keys.delete(first)
  }else{
   const i=keys.size,page=floor(i/64);
   if(!pages[page])pages[page]=scratch('breakers'+page,16*T,8*T);
   pos={atlas:pages[page],x:i%8*2*T,y:floor(i%64/8)*T}
  }
  keys.set(t.key,pos);t.pos=pos;
  pos.atlas.putImageData(breaker(T,t.X,t.Y,t.bits),pos.x,pos.y)
 }
 for(const t of tiles)brush.drawImage(t.pos.atlas.canvas,t.pos.x,t.pos.y,T,T,t.x,t.y,T,T);
 brush.globalCompositeOperation='source-in';
 coastPattern(brush,T,0);
 layer.drawImage(brush.canvas,0,0);
 for(const t of tiles)layer.drawImage(t.pos.atlas.canvas,t.pos.x+T,t.pos.y,T,T,t.x,t.y,T,T)
}
// A low-resolution coverage field blends the painted swatches, not the
// underlying objects. All noise is measured in map space for stable panning.
// Every noise term is a sine or cosine of (a*u+b*v). Split it into a table over
// columns and a table over rows, so that a pixel costs products only.
const waveU=[4,9,9,26,2,10,12,21],waveV=[3,11,18,28,4,8,19,27];
function waves(rates,n,step,origin){
 const table=new Float64Array(n*16);
 for(let i=0,k=0;i<n;i++){
  const at=(i+.5)*step+origin;
  for(const rate of rates){table[k++]=sin(at*rate);table[k++]=cos(at*rate)}
 }
 return table
}
function contours(){
 const K=8,N=Ncells*K;
 const A=waves(waveU,N,1/K,m.ox),B=waves(waveV,N,1/K,m.oy);
 const kind=Int8Array.from(m.blocks,q=>q.obj===104||q.lake?0:q.b);
 const types=[...new Set(kind.filter(b=>b>0))].sort((a,b)=>a-b);
 const weights=new Float32Array(9),fog=new ImageData(N,N);
 const masks=types.map(()=>new ImageData(N,N)),alpha=masks.map(m=>m.data),slots=[];
 types.forEach((kind,i)=>slots[kind]=i);
 // Blocks have three cells of empty padding. Terrain can feather less
 // than one cell beyond its bounds, so the outer two stay transparent.
 const visible=fog.data,endX=(m.nx+4)*K,endY=(m.ny+4)*K;
 for(let y=2*K;y<endY;y++)for(let x=2*K,i=(y*N+x)*4+3;x<endX;x++,i+=4){
  const sx=(x+.5)/K,sy=(y+.5)/K,a=x*16,b=y*16;
  const xx=sx-.5+.083*(A[a]*B[b+1]+A[a+1]*B[b])+.04*(A[a+3]*B[b+3]+A[a+2]*B[b+2])
   +.027*(A[a+4]*B[b+5]+A[a+5]*B[b+4])+.02*(A[a+7]*B[b+7]-A[a+6]*B[b+6]);
  const yy=sy-.5+.092*(A[a+9]*B[b+9]+A[a+8]*B[b+8])+.047*(A[a+10]*B[b+11]+A[a+11]*B[b+10])
   +.019*(A[a+13]*B[b+13]-A[a+12]*B[b+12])+.015*(B[b+14]*A[a+15]-B[b+15]*A[a+14]);
  const tx=floor(xx),ty=floor(yy),fx=xx-tx,fy=yy-ty;
  // Most pixels lie inside one terrain: full cover, no fog, no surf.
  const top=ty*Ncells+tx,bottom=top+Ncells,same=kind[top];
  if(same===kind[top+1]&&same===kind[bottom]&&same===kind[bottom+1]){
   if(same>=0)visible[i]=255;
   if(same>0)alpha[slots[same]][i]=255;
   continue
  }
  // An exposed beach has only one land mask under the painted water.
  if(types.length===1&&same>=0&&kind[top+1]>=0&&kind[bottom]>=0&&kind[bottom+1]>=0&&fx&&fy){
   visible[i]=alpha[0][i]=255;
   continue
  }
  weights.fill(0);let known=0;
  for(let j=0;j<=1;j++)for(let k=0;k<=1;k++){
   const terrain=kind[(j?bottom:top)+k];
   if(terrain<0)continue;
   const part=(k?fx:1-fx)*(j?fy:1-fy);known+=part;weights[terrain]+=part;
  }
  if(!known)continue;
  const visibility=clamp((known-.18)*1.49,0,1);
  visible[i]=255*visibility*visibility*(3-2*visibility);
  let total=0;
  for(let j=0;j<types.length;j++){
   const amp=weights[types[j]],part=amp*amp*amp*amp;
   total+=part;if(part)alpha[j][i]=255*part/total
  }
 }
 // In WebKit a queued drawImage can sample the next putImageData from the
 // same backing store. The black fog matte must never replace the surf.
 const use=(image,key)=>{
  const h=scratch(key,N,N);
  h.putImageData(image,0,0);
  return h.canvas
 };
 return {types,masks,fog,kind,use}
}
function underpaint(T){
 const {types,masks,fog,kind:biomes,use}=contours(),D=Ncells*T;
 const w=(m.nx+6)*T,h=(m.ny+6)*T;
 const layer=scratch('biomes',w,h),brush=scratch('brush',w,h);
 layer.clearRect(0,0,D,D);
 for(let i=0;i<types.length;i++){
  let kind=types[i];
  brush.globalCompositeOperation='source-over';
  brush.fillStyle=palette[kind];brush.fillRect(0,0,D,D);
  if(kind===8)coastPattern(brush,T,kind);
  else swatch(brush,kind,T,4,m.ox-3,m.oy-3);
  brush.fillStyle=['#06294041','#16432020','#bce9ff12','#113a341b','#35203e1b','#cd8f411c','#6b462622','#ac74351b','#c08d5422'][kind];
  brush.fillRect(0,0,D,D);
  brush.globalCompositeOperation='destination-in';
  brush.drawImage(use(masks[i],'mask'+kind),0,0,D,D);
  layer.drawImage(brush.canvas,0,0);
 }
 return {layer,brush,T,biomes,fog,use,key:m.signature,rev:revision}
}
function details(paint){
 const {layer,brush,T,biomes,fog,use}=paint,D=Ncells*T,effects=[];
 if(biomes.includes(0))paintSea(layer,brush,T,biomes);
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
 paths(layer,T,true,effects,32,32);paths(layer,T,false);
 layer.globalCompositeOperation='destination-in';
 layer.drawImage(use(fog,'visibility'),0,0,D,D);
 paint.effects=effects;return paint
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
   upper.add((q.y+4)*Ncells+q.x+3);upper.add((q.y+4)*Ncells+q.x+4)
  }
 }
 function put(q,a,b,j){
  let begin=anchors[a],end=anchors[b],mid=j?anchors[j]:null;
  let x=q.x+3,y=q.y+3;
  const pts=[];
  const shoulder=p=>p&&upper.has((y+p[1])*Ncells+x+p[0]) ? .36 : 0;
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
// The hand-painted cells have uneven gutters. Bound each silhouette separately
// and align its roots or foothills with the tile, preserving its aspect ratio.
const groveRects=[
 [8,39,334,314],[353,15,608,314],[621,25,935,314],[974,10,1215,314],
 [4,350,344,621],[355,316,587,621],[592,334,936,621],[938,324,1250,621],
 [5,703,319,919],[325,625,619,919],[625,668,930,919],[937,629,1250,919],
 [7,927,315,1207],[318,960,621,1207],[624,934,934,1207],[936,929,1251,1207],
 [6,14,318,302],[340,9,594,302],[629,8,911,302],[923,15,1249,302],
 [23,316,301,609],[311,320,626,609],[632,315,924,609],[930,314,1249,609],
 [24,620,292,917],[316,633,605,917],[625,625,927,917],[945,665,1246,917],
 [12,937,308,1218],[319,934,628,1218],[632,940,919,1218],[952,935,1231,1218]
].map(rect=>rect.map(n=>Math.round(n*1024/1254)));
// 0–15 are in groves, 16–31 in biomes. A -1 keeps the original
// species. Unsupported terrain and all interactive landmarks keep theirs too.
const sceneryTypes={
 0:[0,1,2,3,-1],           // broadleaf woods
 1:[16,17,18,19,-1],       // conifers
 2:[4,5,6,7,-1],           // autumn
 3:[20,21,22,20,-1],       // snow
 4:[24,25,26,27,-1],       // palms
 5:[30,31,-1,30,31],       // bare branches
 6:[28,29,30,28,-1],       // wetland
 8:[15,23,-1,15,23],       // summits
 9:[8,9,10,11,-1],         // boulders
 10:[12,13,14,11,-1],      // escarpments
 13:[11,9,-1,11,-1]        // barren spires
};
// On alternating cells, exclude the four neighbouring first choices.
// Five variants guarantee a free choice without looking up any terrain,
// including at the edge of visibility and during a camera move.
function sceneryIndex(x,y){
 const pick=(i,j)=>floor(hash(i,j,83)*5);
 let n=pick(x,y);
 if((x+y)&1){
  const used=(1<<pick(x-1,y))|(1<<pick(x+1,y))|(1<<pick(x,y-1))|(1<<pick(x,y+1));
  const step=1+floor(hash(x,y,84)*4);
  while(used&(1<<n))n=(n+step)%5
 }
 return n
}
function site(c,k,id,x,y,w,flip=false){
 if(k==='groves'||k==='biomes'){
  const [l,t,r,b]=groveRects[id],s=w/max(b-t,r-l);
  const width=(r-l)*s,height=(b-t)*s;
  shadow(c,x+1,y-2,width*.88);
  c.drawImage(art[k],l,t,r-l,b-t,x-width/2,y-height,width,height);
  return
 }
 const h=w*(k==='ride'?.71:1);
 shadow(c,x+2,y-2,w);
 sprite(c,k,id,x-w*.5,y-h,w,h,flip)
}
function rebuild(W,H,ratio,paint){
 const u=32,v=32,w=(m.nx+6)*u,h=(m.ny+6)*v;
 const c=scratch('map',w*ratio,h*ratio),el=c.canvas;
 const props=[],{layer,effects}=paint;
 c.imageSmoothingQuality='high';
 c.clearRect(0,0,el.width,el.height);
 c.drawImage(layer.canvas,0,0,el.width,el.height);
 c.setTransform(el.width/w,0,0,el.height/h,0,0);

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
   const wx=q.x+m.ox,wy=q.y+m.oy;
   x+=u*(a-.5)*.26;y+=v*(z-.5)*.27;
   scale*=.79+hash(wx,wy,85)*.28;
   const accent=hash(wx,wy,86);
   if(id===10&&q.b===1&&accent<.09)id=8;
   if(q.b===1&&(id<=2||id===9||id===10)&&accent>.68){
    const low=id<=2||accent<.86?15:1;
    props.push({x:x+.31*u*(z>.47?1:-1),y:y+.47*v,k:'wild',id:low,width:(.32+.26*z)*u,flip:a>.5})
   }
   const shape=sceneryTypes[id]?.[sceneryIndex(wx,wy)]??-1;
   const sheet=shape<16?'groves':'biomes';
   if(shape>=0&&art[sheet]?.naturalWidth){k=sheet;id=shape}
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
 return {el,effects,w,h,ox:m.ox,oy:m.oy,nx:m.nx,ny:m.ny,color:m.color,key:m.signature,rev:revision,W,H,ratio}
}
// Both a completed pass and an interrupted pan can retire these buffers.
function releasePaint(){
 if(!painting)return;
 painting=null;
 for(const name of ['biomes','brush','visibility'])HeirsMedia.rest(stores[name],2500);
 for(let i=1;i<=8;i++)HeirsMedia.rest(stores['mask'+i],2500);
}
// Gilded silk. The hoist stays on the pole while the outer hem moves.
// Keep the fabric behind the rider, including the east-facing poses.
const sideColors=['#2872ef','#1fa452','#c12e31','#f6c332','#df6b26','#8d3baf'];
function flag(c,x,y,size,color,t,wind=1){
 if(!color)return;
 c.save();c.translate(x,y);c.scale(size*wind,size);
 const pole=c.createLinearGradient(-.92,0,.92,0);
 ['#332014','#9f6e38','#fff0ba','#915832','#271711'].forEach((k,i)=>pole.addColorStop(i/4,k));
 c.fillStyle=pole;c.fillRect(-.92,-42,1.84,42);
 for(const dy of [-41,-39,-27,-25,-4])c.fillRect(-1.4,dy,2.8,.84);
 const tip=c.createLinearGradient(-1.9,-45,1.7,-44);
 tip.addColorStop(0,'#795328');tip.addColorStop(.47,'#fff5c8');tip.addColorStop(.56,'#dca851');tip.addColorStop(1,'#79411d');
 c.fillStyle=tip;c.beginPath();c.moveTo(0,-48);c.lineTo(1.72,-43);c.lineTo(0,-41);c.lineTo(-1.72,-43);c.closePath();c.fill();
 const row=max(banners.indexOf(color),sideColors.indexOf(color)),im=art.pennants;
 if(row!==-1&&im?.naturalWidth){
  const frame=[0,1,2,3,2,1][floor(t/145)%6];
  const sx=im.naturalWidth/1254,sy=im.naturalHeight/1254;
  const top=[62,265,468,671,872,1078][row],left=[16,329,641,953][frame];
  c.drawImage(im,(left-3)*sx,(top-22)*sy,303*sx,179*sy,0,-42.65,28.4,16.8)
 }else{
  c.fillStyle=color;c.beginPath();c.moveTo(.55,-40);c.bezierCurveTo(9,-42,16,-35,26,-39);
  c.lineTo(17,-32);c.lineTo(23,-27);c.bezierCurveTo(14,-25,10,-30,.55,-27);c.closePath();
  c.fill();c.strokeStyle=tip;c.lineWidth=.8;c.stroke()
 }
 c.restore()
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
let parked=0,painting=null;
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
   magnify(e.key==='0'?1.24:zoom+(e.key==='-'?-.12:.12))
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
  hashIn(q.obj+(q.live?128:0)+(q.block?256:0)+(q.road?512:0));hashIn((q.set<<16)+(q.frame<<8)+q.over);hashIn(q.flow+80*q.track)
 }
 for(const a of d.actors)if(a.town)hashIn(a.x+512*a.y+65536*a.type+1048576*a.color+33554432*a.pic);
 d.signature=[d.ox,d.oy,d.nx,d.ny,d.color,sig].join('.')
}
function route(x,y,left){if(draft)draft.path.push({x,y,left})}
function seal(heap,p){
 if(!draft)return;
 m=draft;draft=null;
 if(!prev||prev.length!==m.w*m.h)prev=new Uint8Array(m.w*m.h);
 prev.set(heap.subarray(p,p+prev.length));redraw=true;
}
function view(heap,p,w,h,rect){
 if(!m||w!==m.w||h!==m.h)return;
 ui=rect;redraw=true;
 // The HUD needs just the indexed overview. Reuse its backing store
 // and recolour it only when one of those particular pixels changed.
 const [x,y,r,rh]=rect;
 let dirty=!baseline||baseline.length!==r*rh||mini?.width!==r||mini?.height!==rh;
 if(dirty)baseline=new Uint8Array(r*rh);
 for(let j=0,k=0;j<rh;j++){
  const row=p+(y+j)*w+x;
  for(let i=0;i<r;i++,k++){
   const v=heap[row+i];
   if(baseline[k]!==v){baseline[k]=v;dirty=true}
  }
 }
 if(dirty){
  const radar=scratch('overview',r,rh),mm=radar.createImageData(r,rh);
  const colors=[[124,138,96],[179,146,91],[43,132,163],[150,150,117]];
  for(let i=0,q=0;i<baseline.length;i++,q+=4){
   const n=baseline[i];if(n<8||n===36||n===37)continue;
   const col=colors[n<72?0:n<124?1:n<179?2:3];
   mm.data[q]=col[0];mm.data[q+1]=col[1];mm.data[q+2]=col[2];mm.data[q+3]=195
  }
  radar.putImageData(mm,0,0);mini=radar.canvas
 }
}
function hide(){
 if(!shown)return;
 shown=false;releasePaint();stats.hidden++;canvas.hidden=true;canvas.style.display='none';cancelAnimationFrame(timer);timer=0;tip=null;
 // A town or a battle needs the memory more than a map nobody sees.
 HeirsMedia.rest(canvas);clearTimeout(parked);
 parked=setTimeout(()=>{
  if(shown)return;
  land=null;HeirsMedia.rest(stores.map,0);
  if(coast)for(const ctx of coast.pages)HeirsMedia.rest(ctx.canvas,0);
  coast=null
 },8000)
}
function worldCoords(x,y){return [m.x+(x-m.ox+.5)*32,m.y+(y-m.oy+.5)*32]}
// The engine gives us every step and the count still reachable today.
// Dashes follow those exact cells. Round only the corners inside a cell.
function drawRoute(){
 const hero=m.focus;
 if(!hero||hero.town||!m.path.length)return;
 const origin=worldCoords(hero.x,hero.y);
 origin[0]+=hero.dx||0; origin[1]+=(hero.dy||0)+5;
 const pts=[origin,...m.path.map(p=>worldCoords(p.x,p.y))];
 const target=pts.at(-1),today=m.path.at(-1).left>0;
 c.save();c.lineCap='round';c.lineJoin='round';
 const fresh=['#356341','#99cd63','#fff7b3'],later=['#863620','#d76335','#ffdfa0'];
 const lerp=(p,q,len)=>{
  const dx=q[0]-p[0],dy=q[1]-p[1],s=min(.46,len/(Math.hypot(dx,dy)||1));
  return [p[0]+s*dx,p[1]+s*dy]
 };
 const trail=new Path2D(),beyond=new Path2D();
 let prev=null,start=lerp(origin,pts[1],13);
 for(let i=1;i<pts.length;i++){
  const p=pts[i],next=pts[i+1],path=m.path[i-1].left>0?trail:beyond;
  if(prev!==path)path.moveTo(...start);
  if(!next)path.lineTo(...lerp(p,pts[i-1],10));
  else{
   path.lineTo(...lerp(p,pts[i-1],5));
   start=lerp(p,next,5);path.quadraticCurveTo(...p,...start)
  }
  prev=path
 }
 for(const [p,inks] of [[trail,fresh],[beyond,later]]){
  c.setLineDash([2.25,4.75]);
  for(const [w,ink] of [[3.1,'#211507bf'],[2.3,inks[0]],[1.9,inks[1]],[.84,inks[2]]]){
   c.strokeStyle=ink;c.lineWidth=w;c.stroke(p)
  }
 }
 c.setLineDash([]);
 c.translate(...target);
 const inks=today?fresh:later;
 const inlay=surface(c,0,-8,0,8,[inks[2],inks[1],inks[0],inks[1],inks[2]]);
 const rim=surface(c,-6,-6,6,6,['#fff8c4','#c79142','#fff0a6','#ad7738']);
 // Two crossed tapered strokes, with flared, engraved tips.
 c.rotate(Math.PI/4);
 const mark=new Path2D();
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2,u=Math.cos(a),v=Math.sin(a);
  for(const [x,y] of [[-1.28,-1.28],[-1.72,-7.35],[-2.2,-8.85],[0,-8.12],[2.2,-8.85],[1.72,-7.35],[1.28,-1.28]]){
   if(!i&&x===-1.28)mark.moveTo(u*x-v*y,v*x+u*y);
   else mark.lineTo(u*x-v*y,v*x+u*y)
  }
 }
 mark.closePath();
 c.strokeStyle='#26170bdf';c.lineWidth=2; c.stroke(mark);
 c.fillStyle=inlay;c.fill(mark);c.strokeStyle=rim;c.lineWidth=.75;c.stroke(mark);
 ellipse(c,0,0,1.4,1.4,'#543219','#ffe0a4',.55);
 ellipse(c,-.22,-.22,.79,.79,inks[2]);
 c.restore()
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
 flag(ctx,x+(flip?1:-1)*12.5,y-8,.92,banners[hero.color]||gold,t,flip?1:-1);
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
// Keep the old texture in world coordinates while a neighbouring viewport
// is prepared. The final pass reuses the large map buffer, so no extra
// Retina-sized canvas is required. Never defer a side change or a jump.
function refreshGround(){
 const retina=devicePixelRatio>1,T=retina?52:40,ratio=retina?3.25:2.4;
 if(land?.key===m.signature&&land.rev===revision&&land.ratio===ratio){releasePaint();return}
 const defer=shown&&!modal&&land&&land.color===m.color&&land.rev===revision&&land.ratio===ratio
  &&land.nx===m.nx&&land.ny===m.ny&&abs(m.ox-land.ox)<=1&&abs(m.oy-land.oy)<=1
  &&(m.ox!==land.ox||m.oy!==land.oy);
 if(!painting||painting.key!==m.signature||painting.rev!==revision||painting.T!==T){
  releasePaint();painting=underpaint(T);
  if(defer)return
 }
 if(!painting.effects){
  details(painting);
  if(defer)return
 }
 land=rebuild(m.w,m.h,ratio,painting);releasePaint();stats.changes++
}
function renderField(t){
 const {x,y,width,height,left,top}=m;
 const z=m.zoom||1,ox=left+width/2,oy=top+height/2;
 c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
 if(special.mist.naturalWidth)c.drawImage(special.mist,left,top,width,height);
 else c.drawImage(art.clouds,left,top,width,height);
 c.translate(ox,oy);c.scale(z,z);c.translate(-ox,-oy);
 c.save();c.translate(x-96,y-96);
 refreshGround();
 c.translate((land.ox-m.ox)*32,(land.oy-m.oy)*32);
 c.drawImage(land.el,0,0,land.w,land.h);
 for(const e of land.effects){
  c.save();c.translate(e.x,e.y);if(e.kind!=='flow')c.scale(.55,.55);c.translate(-e.x,-e.y);ambient(c,e,t);c.restore()
 }
 c.restore();
 drawRoute();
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
 // UNKNOWN_COND also covers buildings disabled by the scenario or terrain.
 tr('Construction unavailable','Строительство недоступно')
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
 if(mini)c.drawImage(mini,x,y);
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
 const day=ui[12]===1;
 if(day){
  // STATUS_DAY is also the initial state with a selected hero. Keep
  // the five army slots on screen, with the seven-day strip below.
  c.save();c.globalAlpha=.63;c.drawImage(art.clouds,x+2,sy+6,r-4,sh-7);c.restore();
  label(c,tr('Month ','Мес. ')+m.month+'  ·  '+tr('Week ','Нед. ')+m.week,center,sy+16,11,gold,'center',r-8);
  const gap=(r-6)/7,cy=sy+sh-12;
  for(let i=1;i<=7;i++){
   const px=x+3+(i-.5)*gap;
   if(i===m.day){light(c,px,cy,13,'#efb755',.62);ellipse(c,px,cy,8,8,'#593713','#f5d590',.8)}
   label(c,String(i),px,cy+.5,10.5,i===m.day?paper:i<m.day?'#a8b7bf':gold,'center',gap-2,i===m.day)
  }
  if(!focus?.army)label(c,tr('Day ','День ')+m.day,center,sy+sh/2,16,paper,'center',r-6)
  else forces(x,sy+26,r,Math.min(44,sh-49),focus)
 }else label(c,calendar,center,sy+16,10.3,gold,'center',r-6);
 if(ui[12]===2){
  label(c,tr('Towns ','Города ')+m.towns.length+'  ·  '+tr('Gold ','Золото ')+m.funds[6],center,sy+34,11,paper,'center',r-5);
  for(let i=0;i<6;i++){
   const dx=x+(i+.5)*r/6;
   sprite(c,'bounty',i,dx-10,sy+43,20,20);
   label(c,String(m.funds[i]),dx,sy+73,10,paper,'center',r/6-1,true)
  }
 }else if(!day&&focus?.army&&ui[12]!==5){
  forces(x,sy+26,r,Math.min(46,sh-46),focus);
  const gained=ui[12]===4&&ui[13]?stock[Math.log2(ui[13])]:null;
  const subtitle=gained?'+'+ui[14]+' '+gained:tip?.title||restriction(focus)||focus.name;
  label(c,subtitle,center,sy+sh-11,11,gained?'#bce699':paper,'center',r-6)
 }else if(!day)label(c,ui[12]===5?tr('Rival turn','Ход противника'):tip?.title||tr('Day ','День ')+m.day,center,sy+47,15,paper,'center',r-6);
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
 HeirsMedia.wake(canvas,scale*w,scale*h);
 if(!shown){clearTimeout(parked);if(!modal)window.HeirsCastle?.forget?.()}
 c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 royal(c,0,0,w,h);renderField(t);
 c.strokeStyle='#d3aa61';c.lineWidth=.85;c.strokeRect(left-.5,top-.5,width+1,height+1);
 hud(t);
 if(modal){
  // A window may reach over the panel on the right, so `modal` can be a part of it.
  const near=modal,hole=window.HeirsInk?.boxes.findLast(s=>near.x>s.x-29&&near.y>s.y-29&&near.x+near.w<s.x+s.w+29&&near.y+near.h<s.y+s.h+29&&near.h>s.h-40)||modal;
  c.clearRect(hole.x,hole.y,hole.w,hole.h)
 }
 shown=true;canvas.hidden=false;canvas.style.display='block';redraw=!!painting;stats.frames++;
 if(document.getElementById('arriving'))window.Chancery?.arrived?.()
}
let lastTime=0;
const held=()=>window.HeirsScout?.active||window.HeirsInk?.inspecting;
function draw(){
 if(!shown)return;timer=requestAnimationFrame(draw);
 if(held()||modal||document.hidden)return;
 const t=performance.now();if(t-lastTime<76&&!redraw)return;
 lastTime=t;
 try{render(t)}catch(err){hide();console.error('map animation',err)}
}
function display(heap,ptr,w,h){
 if(held())return;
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
// Coat of arms of a town, or its castle, for windows drawn by HeirsInk.
function town(c,race,castle,x,y,w,h){
 const i=31-Math.clz32(race);
 sprite(c,'keeps',i+(castle?0:8),x,y,w,h)
}
return{ready,begin,town,ground,piece,army,orders,pose,route,seal,view,display,stats,royal,icon,portrait,flag,
 keep(ctx,type,castle,x,y,size){sprite(ctx,'keeps',type+(castle?0:8),x,y,size,size)},
 get controls(){return {disabled,pressed,movement}},get active(){return shown},get scene(){return m},get ui(){return ui},get dialog(){return modal}};
})();
