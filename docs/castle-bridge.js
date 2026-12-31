// The native town and construction loops send their actual controls, stock,
// selection, building conditions and available recruits. This is a presenter:
// selections and purchases always go through SDL and the original handlers.
window.HeirsCastle=(()=>{
'use strict';
const src=new URL('.',document.currentScript?.src||document.baseURI);
const images={},skins=['knight','barbarian','sorceress','warlock','wizard','necro'];
const L=(en,ru)=>window.English===false?ru:en;
const races=()=>L(['Knight','Barbarian','Sorceress','Warlock','Wizard','Necromancer'],
 ['Рыцарь','Варвар','Колдунья','Чернокнижник','Волшебник','Некромант']);
const white='#fff2cf',gold='#e6bd74',muted='#b7c3cd',edge='#a5824c',ink='#071524';
const utf=new TextDecoder(),rus=new TextDecoder('windows-1251'),latin=new TextDecoder('windows-1252');
const {min,max,sin,cos,floor}=Math,turn=Math.PI*2;
const index=n=>31-Math.clz32(n);
for(const name of [...skins,...skins.map(key=>'houses-'+key),'lords0','lords1','lords2','bounty','keeps']){
 const img=images[name]=HeirsMedia.picture();
 img.src=new URL((name==='bounty'||name==='keeps'?'world/':'art/')+name+'.webp',src)
}
let draft,view,stage,base,c,raf=0,live=false,enabled=true,painted=false,broken=false;
let inTownPoll=false,visits=0,departing=false,interrupted=null;
let W=1280,H=800,mouse=[-1,-1],targets=[],hint='',lastFrame=-90,prev='';
function packet(bytes,loc,len){
 if(!enabled||broken||window.Gold?.pref?.hd===false)return;
 const raw=new Int32Array(bytes.buffer,loc,len);
 const [op,a,b,d,e,f,g,h,i,j]=raw;
 function read(p){
  if(!p)return '';
  let end=p;while(end<p+512&&bytes[end])end++;
  const slice=bytes.subarray(p,end),v=utf.decode(slice);
  return v.includes('\ufffd')?(window.English===false?rus:latin).decode(slice):v
 }
 switch(op){
  case 0:draft={mode:a,build:a===1,stock:[],books:[[],[],[],[],[]],w:b,h:d,race:index(e),name:read(f),castle:!!g,date:read(h),funds:Array.from(raw.subarray(8)),
   controls:[],heroes:[],rows:[[],[]],spots:[],cards:[]};break;
  case 1:draft.controls[a]={pos:[b,d],active:!!e};break;
  case 2:draft.heroes[a]={name:read(b),pic:d,race:index(e),allowed:!!f};break;
  case 3:draft.rows[a][b]={id:d,count:e,selected:!!f,pos:[g,h],name:read(i)};break;
  case 4:draft.spots.push({id:index(a),actual:index(b),name:read(d),count:e,hint:read(f),areas:[]});break;
  case 5:if(d>0&&e>0)draft.spots.at(-1).areas.push([a,b,d,e]);break;
  case 6:draft.cards[a]={id:index(b),name:read(d),status:e,cost:Array.from(raw.subarray(5,12))};break;
  case 7:draft.guard={spread:!!a,stats:[b,d,e,f]};break;
  case 8:draft.alpha=a;draft.raising=index(b);draft.fade=d;draft.level=e;break;
  case 9:draft.books[a][b]={id:d,name:read(e),cost:f,pos:[g,h]};draft.level=i;break;
  case 10:draft.stock[a]={id:b,name:read(d),house:read(e),built:!!f,count:g,growth:h,attack:i,defense:j,
   low:raw[10],high:raw[11],hp:raw[12],speed:read(raw[13])};break;
  case 11:draft.offer={tile:tileFor[index(a)],name:read(b),requirement:read(d)};break;
  case 12:draft.status=a;draft.hireReasons=['',read(b),read(d)];break
 }
}
// Correspondence between the faction sheets and bit positions of the engine.
// Several ranks of one dwelling share a footprint. Search painted buildings
// in the engine's front-to-back order to avoid activating an adjacent roof.
const tileFor=[8,7,9,12,10,15,16,11,13,17,14,19,18,7,6,6,6,6,6,19,0,1,2,3,4,5,1,2,3,4,5,5];
// Coordinates on each painting, in the order of its 18 construction tiles,
// followed by the captain and the keep. The sepulchre is a wider illustration.
const halls={
 knight:{tone:'#f4d48e',wash:'#153360',focus:.38,points:[
  [323,196],[113,329],[226,281],[267,218],[661,327],[629,135],
  [174,124],[356,154],[504,186],[72,218],[384,242],[511,271],
  [391,324],[237,355],[472,117],[371,92],[544,111],[410,198],[178,251],[417,129]]},
 barbarian:{tone:'#ffbc78',wash:'#873812',focus:.31,points:[
  [148,241],[234,140],[71,353],[641,208],[551,260],[697,92],
  [275,87],[81,177],[176,178],[590,309],[502,249],[391,325],
  [161,351],[91,279],[390,89],[261,273],[454,92],[415,245],[369,170],[333,221]]},
 sorceress:{tone:'#bcf8ce',wash:'#175d48',focus:.4,points:[
  [118,148],[56,257],[376,139],[592,276],[693,311],[696,107],
  [241,136],[144,277],[651,167],[303,348],[483,316],[84,328],
  [213,220],[414,273],[291,175],[60,109],[328,213],[335,294],[538,141],[495,202]]},
 warlock:{tone:'#edc1fa',wash:'#652960',focus:.22,points:[
  [347,242],[630,219],[705,218],[140,189],[458,344],[246,86],
  [411,96],[532,175],[284,158],[337,339],[540,222],[442,179],
  [145,284],[228,243],[691,105],[343,145],[581,121],[447,251],[406,217],[491,131]]},
 wizard:{tone:'#afe6ff',wash:'#215a9c',focus:.32,points:[
  [218,329],[310,339],[114,258],[654,277],[335,100],[553,113],
  [498,185],[247,262],[312,222],[459,350],[63,181],[357,272],
  [448,241],[272,347],[166,199],[258,149],[559,242],[488,293],[417,167],[363,198]]},
 necro:{tone:'#98edcd',wash:'#124036',focus:.12,points:[
  [138,241],[155,101],[621,167],[378,226],[580,55],[676,213],
  [682,113],[78,111],[64,264],[268,161],[509,167],[566,265],
  [276,92],[211,245],[445,89],[47,186],[321,52],[503,237],[623,237],[442,154]]}
};
const hall=()=>halls[skins[view.race]]||halls.knight;
const blocks=status=>status!==undefined&&status!==1;
function reason(status){
 return L(['No more buildings available','Available','Already built today','Built','Castle required','Construction disabled','Too far from the sea','Upgrade unavailable','Requires other buildings','Insufficient resources'],
          ['Больше нечего строить','Доступно','Сегодня уже строили','Построено','Требуется замок','Строительство запрещено','Слишком далеко от моря','Улучшение недоступно','Нужны другие постройки','Недостаточно ресурсов'])[status]||''
}
const resourceNames=()=>L(['Wood','Mercury','Ore','Sulfur','Crystal','Gems','Gold'],['Дерево','Ртуть','Руда','Сера','Кристаллы','Самоцветы','Золото']);
const resources=[6,0,1,2,3,4,5];
function spotsFor(d){
 const seen=new Set(),out=[];
 const areas=[];
 for(const b of d.spots){
  const tile=tileFor[b.actual];
  if(tile==null||seen.has(tile)||!b.areas.length)continue;
  const canUse=(u,v,pad)=>!areas.some(([x,y,w,h])=>u>=x-pad&&u<x+w+pad&&v>=y-pad&&v<y+h+pad);
  let pos;
  search:for(const n of [1,5,17,49]){
   for(const [x,y,w,h] of b.areas)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const u=floor(x+(i+.5)*w/n),v=floor(y+(j+.5)*h/n);
    if(canUse(u,v,n>5?0:3)){pos=[u,v];break search}
   }
  }
  areas.push(...b.areas);
  if(!pos)continue;
  seen.add(tile);
  out.push({...b,tile,pos})
 }
 return out
}
function panel(x,y,w,h,fill,border,r=6){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(fill){c.fillStyle=fill;c.fill()}
 if(border){c.strokeStyle=border;c.lineWidth=1.2;c.stroke()}
}
function text(value,x,y,size,color=white,align='center',width=1200,bold=false){
 if(value===undefined||value===null||width<=0)return;
 c.fillStyle=color;c.font=(bold?'bold ':'')+size+'px Georgia, "Times New Roman", serif';
 c.textAlign=align;c.textBaseline='middle';c.fillText(String(value),x,y,width)
}
function gradient(x,y,w,h,top,bot){
 const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,top);g.addColorStop(1,bot);c.fillStyle=g;c.fillRect(x,y,w,h)
}
function photo(name,x,y,w,h,fy=.46){
 const im=images[name];if(!im?.naturalWidth)return;
 const ratio=max(w/im.width,h/im.height),sw=w/ratio,sh=h/ratio;
 c.drawImage(im,(im.width-sw)*.5,(im.height-sh)*fy,sw,sh,x,y,w,h)
}
function tile(name,id,x,y,w,h,cols=6,rows=3,target=c){
 const im=images[name];if(!im?.naturalWidth)return;
 const i=id%cols,j=floor(id/cols),sw=im.width/cols,sh=im.height/rows;
 target.drawImage(im,i*sw+2,j*sh+2,sw-4,sh-4,x,y,w,h)
}
function seal(k,id,x,y,r){
 tile(k,id,x-r,y-r,r*2,r*2,4,4)
}
function portrait(pic,x,y,r){
 if(pic<0||pic>=54){seal('keeps',view.race,x,y,r);return}
 if(pic>=36)pic=[37,38,39,36,41,42,43,44,45,46,47,40,48,50,49,52,53,51][pic-36];
 c.save();c.beginPath();c.arc(x,y,r,0,turn);c.clip();
 tile('lords'+floor(pic/18),pic%18,x-r,y-r,r*2,r*2);
 c.restore();c.strokeStyle=gold;c.lineWidth=2;c.stroke()
}
function region(x,y,w,h,to,label,notice){
 const pos=typeof to==='number'?view.controls[to]?.pos:to;
 if(!pos)return false;
 targets.push({x,y,w,h,pos,label});
 const selected=mouse[0]>=x&&mouse[0]<x+w&&mouse[1]>=y&&mouse[1]<y+h;
 if(selected&&notice)hint=notice;
 return selected
}
const palace=()=>hall().tone;
const regalia=HeirsMedia.picture(),tracery=HeirsMedia.picture();
regalia.src=new URL('art/regalia.png',src);tracery.src=new URL('art/tracery.png',src);
images.necro.src=new URL('art/ossuary.png',src);
let wing=0;
function resizeCity(){
 HeirsMedia.wake(stage);
 const bounds=base.getBoundingClientRect();
 wing=min(W*.28,max(0,(innerWidth*W/bounds.width-W)*.5));
 const ratio=min(3,max(2,(devicePixelRatio||1)*bounds.height/H));
 const pw=Math.round((W+wing*2)*ratio),ph=Math.round(H*ratio);
 if(stage.width!==pw||stage.height!==ph){
  stage.width=pw;stage.height=ph;
  stage.style.setProperty('width',(100+200*wing/W)+'%','important');stage.style.left=-100*wing/W+'%';stage.style.right='auto'
 }
 const host=document.getElementById('stage');
 if(host.dataset.town!==skins[view.race]){
  host.dataset.town=skins[view.race];
  host.style.background='linear-gradient(#020610ba,#020610ca),url("'+images[skins[view.race]].src+'") center / cover';
 }
 c.setTransform(pw/(W+wing*2),0,0,ph/H,wing*pw/(W+wing*2),0);
 c.fillStyle=ink;c.fillRect(-wing,0,W+2*wing,H);
 if(view.mode!==0){
  photo(skins[view.race],-wing,0,W+2*wing,H,hall().focus);
  gradient(-wing,0,W+2*wing,H,hall().wash+'71','#040914f7')
 }
}
function inset(x,y,w,h,glow=false,weight=1){
 c.save();
 if(glow){c.shadowBlur=16;c.shadowColor=palace()}
 const tex=view.race===5||view.race===3?tracery:images.filigree;
 if(!tex?.naturalWidth){panel(x,y,w,h,ink,edge,1);c.restore();return}
 const iw=tex.naturalWidth,ih=tex.naturalHeight,r=min(w*.28,h*.38,26*weight);
 const a=[0,iw*.149,iw*.851,iw],b=[0,ih*.316,ih*.684,ih],p=[x,x+r,x+w-r,x+w],q=[y,y+r,y+h-r,y+h];
 c.fillStyle='#060916';c.fillRect(x+.2,y+.2,w-.4,h-.4);c.shadowBlur=0;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)c.drawImage(tex,a[i],b[j],a[i+1]-a[i],b[j+1]-b[j],p[i],q[j],p[i+1]-p[i]+.25,q[j+1]-q[j]+.25);
 const wash=hall().wash;
 gradient(x+2,y+2,w-4,h-4,wash+'56',wash+'10');
 if(glow)gradient(x+1,y+1,w-2,h-2,palace()+'3c',palace()+'0f');
 c.restore()
}
images.filigree=HeirsMedia.picture();images.filigree.src=new URL('art/panel.png',src);
function mark(n,x,y,s){
 if(!regalia.naturalWidth)return;
 c.save();c.beginPath();c.arc(x,y,s*.49,0,turn);c.clip();
 const u=regalia.width/4,v=regalia.height/4;
 c.drawImage(regalia,u*(n%4),v*floor(n/4),u,v,x-s/2,y-s/2,s,s);c.restore()
}
function button(label,x,y,w,h,control,primary=false,notice=''){
 const over=region(x,y,w,h,control,label,notice),active=view.controls[control]?.active;
 c.save();
 if(!active)c.globalAlpha=.58;
 inset(x,y,w,h,over&&active,.91);
 if(primary)gradient(x+2,y+2,w-4,h-4,palace()+'35','#00000004');
 if(label==='‹'||label==='›'){
  const sign=label==='‹'?-1:1;
  c.translate(x+w/2,y+h/2);c.scale(sign,1);
  c.strokeStyle=active?palace():muted;c.fillStyle=c.strokeStyle;c.lineWidth=1.5;
  c.beginPath();c.moveTo(-13,0);c.lineTo(13,0);c.stroke();
  c.beginPath();c.moveTo(13,0);c.lineTo(2,-6);c.lineTo(5,0);c.lineTo(2,6);c.fill();
  for(const xx of [-12,-8,-4]){c.beginPath();c.moveTo(xx-4,-4);c.lineTo(xx,0);c.lineTo(xx-4,4);c.stroke()}
 }else text(label,x+w/2,y+h*.5+1,min(19,h*.4),primary?palace():white,'center',w-22);
 c.restore()
}
// Small enamel inlay, always drawn over the command it qualifies.
function badge(x,y,status,r=12){
 const open=status===1,built=status===3;
 const metal=open?'#b7edb2':built?'#eed299':'#ffb099';
 c.save();c.translate(x,y);c.scale(r/12,r/12);
 c.shadowColor='#000';c.shadowBlur=5;
 c.beginPath();c.arc(0,0,12,0,turn);
 const enamel=c.createLinearGradient(0,-12,0,12);
 enamel.addColorStop(0,open?'#24594e':built?'#5c471d':'#902d29');
 enamel.addColorStop(1,open?'#081c20':built?'#271909':'#35090f');
 c.fillStyle=enamel;c.fill();c.shadowBlur=0;c.lineWidth=1.1;c.strokeStyle=metal;c.stroke();
 c.beginPath();c.lineWidth=2.35;c.lineCap='round';c.lineJoin='round';
 if(open){c.moveTo(-5,0);c.lineTo(5,0);c.moveTo(0,-5);c.lineTo(0,5)}
 else if(built){c.moveTo(-5,0);c.lineTo(-1.5,3.8);c.lineTo(5,-4)}
 else{c.moveTo(-4.5,-4.5);c.lineTo(4.5,4.5);c.moveTo(4.5,-4.5);c.lineTo(-4.5,4.5)}
 c.strokeStyle=open?metal:built?'#fff2cb':'#ffe4c1';c.stroke();c.restore()
}
function header(keep){
 inset(-wing,0,W+wing*2,61,false,1.4);
 seal('keeps',view.race+(view.castle?0:8),43,30,26);
 if(blocks(view.status))badge(62,43,view.status);
 text(view.name,80,20,23,white,'left',198);
 text(races()[view.race],81,43,15,palace(),'left',198);
 const size=(W-334)/7;
 if(keep)region(6,0,255,61,keep.pos,'townOptions',blocks(view.status)?reason(view.status):L('Construction','Строительство'));
 const labels=resourceNames();
 for(const [i,num] of resources.entries()){
  const x=265+size*i;
  const g=c.createLinearGradient(0,8,0,53);g.addColorStop(0,'#dac08700');g.addColorStop(.5,'#dac08799');g.addColorStop(1,'#dac08700');
  c.fillStyle=g;c.fillRect(x,8,.85,45);
  seal('bounty',num,x+31,30.5,18.5);
  text(view.funds[num],x+54,32,18,white,'left',size-57)
  region(x,0,size,61,3,'resource'+num,labels[num]+'  ·  '+view.funds[num]+'   /   '+L('Daily income','Ежедневный доход'))
 }
}
// Half of each house's gold setting. Mirror around the cabochon so a
// longer muster count can widen the centre without stretching the ornament.
const settings={
 knight:['#377ace','#13294f','M-2 0Q3 0 11-6Q10-2 4 0L9-1Q7 2 3 2L6 3Q3 6-2 4Z'],
 barbarian:['#fa7243','#4e0d1c','M-2-2Q6 1 9-9Q11 1 3 4L6 5L0 7Z'],
 sorceress:['#70da94','#104232','M-2 0Q-1-5 10-7Q8 0 1 0Q4 0 7 4Q0 6-2 0Z'],
 warlock:['#bb69c6','#451b4b','M-2 1L4-6L11-8L8-3L9 1Q5-2 5 3Q2 1 2 6L-1 4Z'],
 wizard:['#68ccff','#10396d','M-1-5Q3 4 11-2Q9 3 3 3L5 6L-1 4ZM5-8L6-5L9-4L6-3L5-1L4-3L1-4L4-5Z'],
 necro:['#53d7b1','#113832','M-2 2Q3-4 6-10L6-4L10-7Q5-2 5 5L2 2L1 7Z']
};
for(const s of Object.values(settings))s[2]=new Path2D(s[2]);
const crown=new Path2D('M-8 3L-9-5L-5-2L-4-7L0-3L4-7L5-2L9-5L8 3Q0 0-8 3Z');
const glint=new Path2D('M0 -1Q.06 -.06 .82 0Q.06 .06 0 1Q-.06 .06 -.82 0Q-.06 -.06 0 -1Z');
function landmark(p,skin,t,over){
 const {x,y,b,keep}=p,stock=b.tile<6,closed=keep&&blocks(view.status);
 const [light,deep,leaf]=settings[skin];
 c.save();c.translate(x,y);
 if(view.raising===b.id)c.globalAlpha=.36+.64*view.fade/255;
 c.font='bold 15px Georgia, serif';c.textAlign='center';c.textBaseline='middle';
 const r=stock?13:keep?12:8.5,w=stock?max(r,c.measureText(String(b.count)).width/2+7):r;
 const halo=over?46:w+12,glow=c.createRadialGradient(0,0,r*.5,0,0,halo);
 glow.addColorStop(0,over?'#fffbdc':'#271202cc');glow.addColorStop(.48,over?'#ffcd6682':'#35190659');
 glow.addColorStop(1,over?'#ffb84000':'#35190600');
 c.fillStyle=glow;c.fillRect(-halo,-halo,2*halo,2*halo);
 if(over)c.scale(1.12,1.12);
 const metal=c.createLinearGradient(0,-r,0,r);
 for(const [at,color] of [[0,'#fff6bd'],[.26,'#eaa448'],[.45,'#fff4ba'],[.68,'#a55a22'],[.93,'#ffd67e'],[1,'#fff6bf']])metal.addColorStop(at,color);
 function goldwork(shape){
  c.lineJoin='round';c.lineWidth=1.9;c.strokeStyle='#492109dc';c.stroke(shape);
  c.fillStyle=metal;c.fill(shape)
 }
 for(const sign of [-1,1]){
  c.save();c.scale(sign,1);c.translate(w,0);
  if(!stock&&!keep)c.scale(.78,.78);
  goldwork(leaf);c.restore()
 }
 const bezel=new Path2D();bezel.ellipse(0,0,w,r,0,0,turn);goldwork(bezel);
 const enamel=c.createRadialGradient(-w*.17,-r*.8,0,0,-r*.28,r*1.45);
 enamel.addColorStop(0,closed?'#ff9673':light);enamel.addColorStop(stock ? .31 : .68,closed?'#841a25':deep);
 enamel.addColorStop(1,closed?'#d44d3b':light);
 c.beginPath();c.ellipse(0,0,w-2,r-2,0,0,turn);
 c.fillStyle=enamel;c.fill();c.strokeStyle='#5d3315';c.lineWidth=.85;c.stroke();
 c.beginPath();c.ellipse(-w*.28,-r*.53,w*.34,r*.12,-.39,0,turn);
 c.fillStyle=stock?'#fffdde54':'#fffde3ca';c.fill();
 if(keep){
  c.save();c.translate(0,-r);goldwork(crown);c.restore()
 }
 if(stock){
  c.fillStyle=b.count?'#fff9dd':'#d0c9b6';c.shadowColor='#180c05';c.shadowBlur=3;
  c.fillText(String(b.count),0,.9);c.shadowBlur=0
 }else if(closed){
  c.beginPath();c.moveTo(-4,-4);c.lineTo(4,4);c.moveTo(4,-4);c.lineTo(-4,4);
  c.strokeStyle='#fff2cf';c.lineCap='round';c.lineWidth=2.4;c.stroke()
 }else{
  c.save();c.scale(r*.61,r*.69);c.fillStyle='#fff5bc';c.fill(glint);c.restore()
 }
 if(over){
  c.translate(w*.75,-r*.66);const a=7+sin(t*.005);
  c.scale(a,a);c.fillStyle='#fffce4';c.fill(glint)
 }
 c.restore()
}
// Only the selected building gets a caption. Choose the side with room
// for the whole name, keeping the other markers and both command bars clear.
function landmarkName(p,pts,bottom){
 const title=p.b.name;
 c.save();c.font='19px Georgia, "Times New Roman", serif';c.textAlign='center';c.textBaseline='middle';
 const half=c.measureText(title).width/2+11;
 let best,score=Infinity;
 for(const offset of [0,-half*.65,half*.65])for(const sign of [1,-1]){
  const x=max(half+8,min(W-half-8,p.x+offset)),y=p.y+sign*39;
  if(y<83||y>bottom-22)continue;
  let crowd=0;
  for(const q of pts)if(q!==p&&Math.abs(q.x-x)<half+20&&Math.abs(q.y-y)<31)crowd+=q.b.tile<6||q.keep?3:1;
  if(crowd<score){best={x,y};score=crowd}
 }
 c.translate(best.x,best.y);
 c.save();c.scale(half+38,29);
 const mist=c.createRadialGradient(0,0,.28,0,0,1);
 mist.addColorStop(0,'#180f1ec9');mist.addColorStop(.55,'#221322a8');mist.addColorStop(1,'#24112200');
 c.fillStyle=mist;c.fillRect(-1,-1,2,2);c.restore();
 c.shadowColor='#1c0911';c.shadowBlur=5;c.lineWidth=2.3;c.strokeStyle='#210c119e';c.strokeText(title,0,0);
 c.fillStyle='#fff6d7';c.fillText(title,0,0);c.shadowBlur=0;
 const line=c.createLinearGradient(-half,0,half,0);
 line.addColorStop(0,'#f6ae5400');line.addColorStop(.5,'#ffe4a0');line.addColorStop(1,'#f6ae5400');
 c.strokeStyle=line;c.lineWidth=1;c.beginPath();c.moveTo(-half,11);c.quadraticCurveTo(0,16,half,11);c.stroke();
 c.translate(0,13.5);c.scale(5,4);c.fillStyle='#ffefb2';c.fill(glint);
 c.restore()
}
function homes(t,skin){
 const bottom=H-196,span=W+wing*2,hh=bottom-61;
 const img=images[skin],{focus,points}=hall();
 photo(skin,-wing,61,span,hh,focus);
 const height=skin==='necro'?304:475;
 const ratio=max(span/760,hh/height),left=W/2-380*ratio,top=61-(height*ratio-hh)*focus;
 if(img?.naturalWidth){
  c.save();c.beginPath();c.rect(-wing,61,span,hh);c.clip();
  c.translate(left,top);c.scale(760*ratio/640,760*ratio/640);
  window.Realms?.landmarks?.(c,skin,t/1000);c.restore()
 }
 gradient(-wing,bottom-68,span,68,'#02061000','#01061266');
 const ss=spotsFor(view);
 const pts=[];
 const nearest=(a,b)=>max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)/.74);
 // Keep both the sigil and its label on the interactive surface. When the
 // monitor clips an outer tower, move only that tower's sigil to a free spot.
 for(const b of ss.slice().sort((a,b)=>Number(b.tile===19)-Number(a.tile===19)||a.tile-b.tile)){
  const [u,v]=points[b.tile],x=min(W-72,max(72,left+u*ratio)),y=min(bottom-42,max(94,top+v*ratio));
  let p={x,y};
  if(pts.some(q=>nearest(p,q)<68)){
   search:for(let d=12;d<300;d+=12)for(let k=0;k<16;k++){
    const z={x:x+d*cos(k*turn/16),y:y+d*sin(k*turn/16)};
    if(z.x<72||z.x>W-72||z.y<94||z.y>bottom-42)continue;
    if(pts.every(q=>nearest(z,q)>=68)){p=z;break search}
   }
  }
  pts.push({...p,b,keep:b.tile===19})
 }
 header(ss.find(b=>b.tile===19));
 let hover;
 for(const p of pts){
  const {x,y,b,keep}=p;
  const sep=min(...pts.filter(q=>p!==q).map(q=>nearest(p,q)));
  const r=min(keep?116:81,sep*.485);
  const current=b.name+(b.tile<6?'  ·  '+b.count:'');
  const blocked=keep&&blocks(view.status);
  const notice=keep?L('Construction','Строительство')+(blocked?'  ·  '+reason(view.status):''):(b.hint||current);
  const rw=min(r,x-1,W-x-1),rh=min(r*.74,y-62,bottom-y-1);
  const over=region(x-rw,y-rh,2*rw,2*rh,b.pos,'house'+b.id,notice);
  if(over)hover=p;
  else landmark(p,skin,t,false)
 }
 if(hover){landmark(hover,skin,t,true);landmarkName(hover,pts,bottom)}
 inset(-wing,bottom,span,196,false,1.65);
 const hero=view.heroes[0],width=(W-414)/5;
 for(let j=0;j<2;j++){
  const y=bottom+12+j*76;
  c.save();if(j&&hero)c.globalAlpha=max(.15,view.alpha/255);
  const label=j?(hero?.name||L('Visiting','В гостях')):L('Garrison','Гарнизон');
  if(hero&&j)portrait(hero.pic,56,y+34,28);
  else{c.save();c.globalAlpha=j?.48:.92;
   if(j)mark(1,56,y+34,48);
   else seal('keeps',view.race+(view.castle?0:8),56,y+34,29);
   c.restore()}
  text(label,91,y+34,17,j&&!hero?'#938f99':palace(),'left',112);
  region(16,y,195,68,j?10:4,j?'visitor':'garrison',j&&hero?L('View hero','Показать героя')+'  ·  '+label:label);
  for(let i=0;i<5;i++){
   const unit=view.rows[j][i],x=217+i*width;
   const over=region(x,y,width-8,68,unit?.pos,'army'+j+i,unit?.count?unit.name+'  ·  '+unit.count:'');
   c.save();if(!unit?.count&&!over)c.globalAlpha=.68;
   inset(x,y,width-8,68,over||unit?.selected);c.restore();
   if(unit?.count){
    if(window.Actors?.fit)Actors.fit(c,unit.id,idle(unit.id,t),x+(width-27)/2,y+34,width-39,61);
    else text(unit.name,x+width/2-4,y+22,16,white,'center',width-14);
    c.save();c.shadowColor='#000';c.shadowBlur=4;text(unit.count,x+width-24,y+48,17,white,'right',57,true);c.restore()
   }
  }
  c.restore()
 }
 button('‹',W-180,bottom+20,73,49,1,false,L('Previous town','Предыдущий город'));
 button('›',W-95,bottom+20,73,49,2,false,L('Next town','Следующий город'));
 button(L('Leave','Выйти'),W-180,bottom+92,158,57,0,true);
 const progress=min(view.alpha??255,view.fade??255);
 if(progress<255){
  hint=view.fade<255?L('Building…','Идёт строительство…'):L('Welcoming the hero…','Встречаем героя…');
  c.fillStyle=palace();c.fillRect(W/2-91,H-7,182*progress/255,1.6)
 }
 text(hint||view.date,W/2,H-20,15,palace(),'center',W*.9);
 if(!hint&&blocks(view.status))text(reason(view.status),W-25,H-20,15,'#ffc1a4','right',W*.3)
}
function construction(t,skin){
 header();
 const gap=10,w=(W-102)/6,h=(H-303)/3;
 let hovered;
 const note=card=>card.name+'  ·  '+reason(card.status);
 for(let i=0;i<18;i++){
  const x=26+i%6*(w+gap),y=85+floor(i/6)*(h+gap),card=view.cards[i];
  if(!card){
   inset(x,y,w,h);c.save();c.globalAlpha=.5;seal('keeps',view.race,x+w/2,y+h*.4,h*.31);c.restore();
   text(L('Unavailable','Недоступно'),x+w/2,y+h-25,16,muted,'center',w-22);
   continue
  }
  const built=card.status===3,allow=card.status===1;
  const over=region(x,y,w,h,20+i,'build'+i,note(card));
  if(over)hovered=card;
  c.save();c.beginPath();c.roundRect(x,y,w,h,8);c.clip();
  tile('houses-'+skin,i,x,y,w,h);
  gradient(x,y+h*.46,w,h*.54,'#08132100','#030b16fa');
  if(!allow&&!built&&!over)panel(x,y,w,h,'#0811246f',null,0);
  c.restore();
  panel(x,y,w,h,null,over?'#fff2a0':built?gold:allow?palace():'#7d6746',8);
  badge(x+w-23,y+23,card.status,15);
  text(card.name,x+w*.5,y+h-23,19,white,'center',w-15,true)
 }
 const y=H-181,pw=(W-302)/3;
 for(let i=1;i<=2;i++){
  const hero=view.heroes[i],x=26+(i-1)*pw;
  if(!hero){inset(x,y,pw-11,108);continue}
  const over=region(x,y,pw-11,108,10+i,'recruit'+i,view.hireReasons?.[i]||hero.name);
  inset(x,y,pw-11,108,over);
  portrait(hero.pic,x+54,y+54,41);
  text(hero.name,x+110,y+37,21,white,'left',pw-137,true);
  text(races()[hero.race],x+110,y+70,17,palace(),'left',pw-137);
  if(!hero.allowed)badge(x+pw-34,y+22,5)
 }
 const x=26+2*pw,card=view.cards[18],guard=view.guard;
 const over=region(x,y,pw-11,108,38,'captain',card&&note(card));
 if(over)hovered=card;
 inset(x,y,pw-11,108,over);
 if(guard){
  text(card?.name,x+13,y+23,19,gold,'left',pw*.46,true);
  text(guard.stats.join(' · '),x+pw-25,y+23,17,white,'right',pw*.43);
  const half=(pw-44)/2;
  button(L('Spread','Широко'),x+11,y+49,half,46,5,guard.spread);
  button(L('Group','Плотно'),x+21+half,y+49,half,46,6,!guard.spread)
 }else{
  seal('keeps',view.race,x+55,y+54,45);
  text(card?.name||L('Captain','Капитан'),x+108,y+54,20,white,'left',pw-136,true);
  if(card)badge(x+pw-34,y+22,card.status)
 }
 button('‹',W-274,y,115,44,1,false,L('Previous town','Предыдущий город'));
 button('›',W-143,y,117,44,2,false,L('Next town','Следующий город'));
 button(L('Return to town','Вернуться в город'),W-274,y+57,248,52,0,true);
 const price=resources.filter(i=>hovered?.status!==3&&hovered?.cost[i]>0);
 const priceWidth=price.length*82;
 text(hint||(blocks(view.status)?reason(view.status):view.date),price.length?29:W*.5,H-34,18,palace(),price.length?'left':'center',W-60-priceWidth);
 for(const [i,num] of price.entries()){
  const start=W-priceWidth-26+82*i;
  seal('bounty',num,start+15,H-34,14);
  text(hovered.cost[num],start+34,H-33,16,hovered.cost[num]>view.funds[num]?'#ff9982':white,'left',45,true)
 }
}
function idle(id,t){
 const seq=window.Sprites?.units?.[id]?.seq,phase=t*.007+id*7.644;
 return seq?.[8+floor(phase/26)%5]?.[floor(phase%26)]??seq?.[7]?.[0]??0
}
function serviceBackground(skin,title,subtitle){
 header();
 text(title,W/2,106,32,white,'center',W-144,true);
 text(subtitle,W/2,139,17,palace(),'center',W-80)
}
function well(t,skin){
 serviceBackground(skin,L('Recruit creatures','Наём существ'),L('Population and weekly growth','Численность и недельный прирост'));
 const step=(W-40)/3,w=step-14,h=(H-272)/2;
 const labels=L(['Attack','Defense','Damage','HP','Speed'],['Атака','Защита','Урон','Здоровье','Скорость']);
 for(const [slot,a] of view.stock.entries()){
  const x=27+(slot%3)*step,y=165+floor(slot/3)*(h+14);
  const over=a.built&&region(x,y,w,h,20+slot,'unit'+slot,a.name);
  c.save();c.beginPath();c.roundRect(x,y,w,h,9);c.clip();
  tile('houses-'+skin,slot,x,y,w,h);gradient(x,y,w,h,'#07172c84','#03101dfe');
  if(!a.built)panel(x,y,w,h,'#050f1c7f');
  panel(x+w*.49,y+55,w*.48,h-110,'#071524be',null,7);
  const values=[a.attack,a.defense,a.low===a.high?a.low:a.low+'–'+a.high,a.hp,a.speed];
  for(let i=0;i<5;i++){
   const cy=y+53+(h-110)*(i+.5)/5;
   text(labels[i],x+w*.52,cy,16,muted,'left',w*.183);
   text(values[i],x+w*.944,cy,16,white,'right',w*.228,true)
  }
  c.save();if(!a.built)c.globalAlpha=.60;
  window.Actors?.fit(c,a.id,idle(a.id,t),x+w*.247,y+h/2,w*.446,h-99);
  c.restore();
  text(a.name,x+19,y+30,22,white,'left',w-40,true);
  text(a.house,x+w*.247,y+h-35,16,muted,'center',w*.45);
  if(a.built){
   text(L('Available','Доступно')+'  '+a.count,x+w*.73,y+h-37,18,gold,'center',w*.47,true);
   text('+'+a.growth+L(' / week',' в неделю'),x+w*.73,y+h-16,15,muted,'center',w*.44)
  }else text(L('Not built','Не построено'),x+w*.73,y+h-30,17,'#d79a81','center',w*.46);
  c.restore();panel(x,y,w,h,null,over?'#fff2ae':a.built?gold:'#806b53',9)
 }
 button(L('Hire all','Нанять всех'),27,H-74,240,52,7,true);
 button(L('Return to town','Вернуться в город'),W-273,H-74,246,52,0);
 text(hint||view.name,W/2,H-48,18,gold,'center',W-580)
}
function guild(t,skin){
 serviceBackground(skin,L('Mage Guild','Гильдия магов')+'  ·  '+['','I','II','III','IV','V'][view.level],view.date);
 const step=(H-250)/5,left=min(310,W*.238),height=step*5-9;
 const latin=['I','II','III','IV','V'],px=26,py=162;
 // The illuminated arch belongs to this faction's actual academy.
 c.save();c.beginPath();c.roundRect(px,py,left,height,[left/2,left/2,8,8]);c.clip();
 const im=images['houses-'+skin];
 if(im?.naturalWidth){
  const sw=im.width/6,sh=im.height/3,crop=min(sw-4,(sh-5)*left/height);
  c.drawImage(im,(sw-crop)/2,sh+2,crop,sh-5,px,py,left,height)
 }
 gradient(px,py+height*.48,left,height*.52,'#040a1700','#071524fc');
 c.globalCompositeOperation='screen';
 for(let k=0;k<53;k++){
  const dx=px+left*(.5+.43*cos(k*1.86+t*.00016)),dy=py+height*(1-(k*.479+t*.000071)%1);
  c.fillStyle=k%2?'#ffd876':'#b8f1ff';c.globalAlpha=.45+.35*sin(t*.005+8*k);
  c.beginPath();c.arc(dx,dy,.8+.54*(k%4),0,turn);c.fill()
 }
 c.restore();
 for(const gap of [0,5]){
  c.beginPath();c.roundRect(px+gap,py+gap,left-2*gap,height-2*gap,[left/2-gap,left/2-gap,6,6]);
  c.lineWidth=gap?1:2;c.strokeStyle=gap?'#fff3b066':gold;c.stroke()
 }
 text(view.name,px+left/2,py+height-45,26,white,'center',left-28,true);
 for(const [row,spells] of view.books.entries()){
  const top=162+(4-row)*step,cy=top+(step-9)*.5;
  const x0=46+left,span=W-x0-27,ww=(span-63)/spells.length,glyph=min(40,(step-19)/2,ww*.19);
  const open=row<view.level;
  panel(x0,top,span,step-9,open?'#0e263ddd':'#091829ac',open?edge:'#87704b77',7);
  text(latin[row],x0+33,cy,24,open?gold:'#c1b39e','center',54,true);
  for(const [i,s] of spells.entries()){
   const x=x0+63+i*ww,known=s.id>=0;
   const over=known&&region(x,top,ww-8,step-9,s.pos,'spell'+row+i,s.name);
   if(!known){
    c.fillStyle='#dcba7544';c.fillRect(x+8,cy,ww-16,1);
    panel(x+ww/2-18,cy-18,36,36,'#0a1b2b','#a18a615e',18);
    text('✧',x+ww/2,cy,24,'#b5ad99');continue
   }
   panel(x,top+6,ww-7,step-21,over?'#304761':'#081529',over?'#ffe4a0':'#b196667a',6);
   window.Sorcery?.icon(c,s.id,x+glyph+8,cy,glyph);
   const start=x+glyph*2+16,width=ww-glyph*2-32;
   text(s.name,start,cy-12,18,white,'left',width,true);
   text(s.cost+L(' mana',' маны'),start,cy+14,16,'#8ed6f6','left',width)
  }
 }
 button('‹',26,H-76,84,52,1,false,L('Previous town','Предыдущий город'));
 button('›',124,H-76,84,52,2,false,L('Next town','Следующий город'));
 button(L('Return to town','Вернуться в город'),W-273,H-76,246,52,0,true);
 text(hint||'',W/2,H-50,18,gold,'center',W-560)
}
function paragraph(source,width,maxHeight){
 const lines=[];
 let size=23;
 for(;size>=12;size--){
  c.font=size+'px Georgia, "Times New Roman", serif';lines.length=0;
  for(const part of source.trim().split(/\n+/)){
   let line='';
   for(const word of part.trim().split(/\s+/)){
    if(line&&c.measureText(line+' '+word).width>width){lines.push(line);line=''}
    line+=(line?' ':'')+word
   }
   if(line)lines.push(line)
  }
  if(lines.length*size*1.32<=maxHeight)break
 }
 return {lines,size,h:lines.length*size*1.32}
}
function offer(t,skin){
 gradient(-wing,0,W+2*wing,H,'#06091556','#06091112');
 const hero=view.heroes[0],slot=view.offer,req=slot?.requirement?.trim();
 const textBlock=paragraph(view.date+(req?'\n'+L('Requires','Требуется')+'   '+req.replace(/\n+/g,' · '):''),606,302);
 const buttons=!!view.controls[8],height=337+textBlock.h+(buttons?80:0),m=W/2,y=(H-height)/2;
 c.save();c.shadowColor='#041021';c.shadowBlur=33;
 inset(m-358,y,716,height,false,1.5);c.restore();
 panel(m-353,y+5,706,height-10,null,'#ebcf874d',5);
 c.save();c.beginPath();c.roundRect(m-353,y+5,706,238,6);c.clip();
 if(hero||slot?.tile>=18)photo(skin,m-353,y+5,706,238);
 else tile('houses-'+skin,slot.tile,m-353,y-142,706,557);
 gradient(m-353,y+5,706,238,'#08172814',ink);gradient(m-353,y+119,706,124,'#07152400',ink);
 c.restore();
 if(hero){portrait(hero.pic,m,y+100,76);region(m-80,y+23,160,149,10,'portrait')}
 else if(slot.tile>=18)seal('keeps',view.race,m,y+105,85);
 text(hero?.name||slot?.name,m,y+198,32,white,'center',623,true);
 c.fillStyle=edge;c.fillRect(m-145,y+227,290,1);
 textBlock.lines.forEach((line,i)=>text(line,m,y+247+(i+.5)*textBlock.size*1.32,textBlock.size,white,'center',606));
 const paid=[6,0,1,2,3,4,5].filter(i=>view.funds[i]>0);
 const step=min(128,624/max(1,paid.length));
 for(const [i,key] of paid.entries()){
  const x=m+(i-(paid.length-1)/2)*step,cy=y+284+textBlock.h;
  seal('bounty',key,x-22,cy,23);text(view.funds[key],x+4,cy+1,21,gold,'left',step*.5,true)
 }
 if(buttons){
  button(L('Cancel','Отмена'),m-239,y+height-84,223,55,0);
  button(hero?L('Recruit','Нанять'):L('Build','Построить'),m+16,y+height-84,223,55,8,true);
  if(!view.controls[8].active)badge(m+207,y+height-57,5)
 }
}
let pointed='';
function attach(){
 if(!stage){
  base=document.getElementById('canvas');stage=document.getElementById('cities');
  if(!stage||!base)return false;
  c=stage.getContext('2d')
 }
 stage.hidden=false;HeirsMedia.wake(stage);
 return true
}
// OpenDialog owns the presentation across fades and child event loops.
// A fade happens before the engine has even sent the first town record.
function enter(race){
 if(!enabled||window.Gold?.pref?.hd===false||!attach())return;
 if(visits++)return;
 window.HeirsStats?.event('town');
 departing=false;broken=false;
 base.parentElement.dataset.court='';
 if(painted)return;
 const landscape=document.getElementById('landscape');
 const haveMap=window.HeirsMap?.active&&landscape?.width>1;
 W=960;H=600;wing=0;
 stage.style.setProperty('width','100%','important');stage.style.left='0';stage.style.right='auto';
 HeirsMedia.wake(stage,haveMap?landscape.width:1920,haveMap?landscape.height:1200);
 c.setTransform(stage.width/W,0,0,stage.height/H,0,0);
 c.fillStyle=ink;c.fillRect(0,0,W,H);
 if(haveMap)c.drawImage(landscape,0,0,W,H);
 else photo(skins[index(race)],0,0,W,H);
 painted=true
}
function suspend(){
 live=false;inTownPoll=false;
 if(raf)cancelAnimationFrame(raf);
 raf=0;prev='';targets=[]
}
function leave(){
 if(!visits||--visits)return;
 suspend();departing=true;draft=null;interrupted=null
}
function handoff(){
 if(departing)clear()
}
function copyTo(target){
 if(!painted||!stage)return;
 const cut=stage.width*wing/(W+2*wing);
 target.drawImage(stage,cut,0,stage.width-cut*2,stage.height,0,0,target.canvas.width,target.canvas.height)
}
function clear(){
 suspend();departing=false;
 if(painted&&c){
  stage.hidden=true;HeirsMedia.rest(stage);delete base.parentElement.dataset.court;
  const host=document.getElementById('stage');delete host.dataset.town;host.style.removeProperty('background');
 }
 painted=false;targets=[];view=null;prev='';mouse=[-1,-1]
}
function paint(t){
 raf=0;
 if(!live||!draft||!enabled||broken||window.Gold?.pref?.hd===false)return;
 try{
  const key=draft.name+':'+draft.mode;
  if(key!==prev)mouse=[-1,-1];
  // Fires and waterfalls run at 20 frames a second. The other pages hold
  // still between idle poses, so repaint those on input and at pose rate.
  const pointer=mouse.join(),pace=draft.mode===0?42:pointer===pointed?125:23;
  if(t-lastFrame>=pace||prev!==key){
   pointed=pointer;
   view=draft;prev=key;lastFrame=t;
   W=max(1120,800*view.w/view.h);H=W*view.h/view.w;
   targets=[];hint='';
   resizeCity();
   painted=true;
   const skin=skins[view.race]||skins[0];
   [homes,construction,guild,well,offer,offer][view.mode](t,skin)
  }
  raf=requestAnimationFrame(paint)
 }catch(e){broken=true;suspend();console.error('City layer',e)}
}
function present(){
 if(!enabled||broken||!draft||window.Gold?.pref?.hd===false)return;
 if(!attach())return;
 if(interrupted){
  // On return from a child window, a purchase reduces both gold and
  // dwelling stock. A bulk purchase at the well is one action.
  const prior=interrupted;interrupted=null;
  if(prior.mode===draft.mode&&draft.funds[6]<prior.funds[6]){
   const bought=draft.mode===3?draft.stock.some((s,i)=>s.count<prior.stock[i]?.count):
    draft.spots.some(s=>s.actual>=20&&s.count<prior.spots.find(p=>p.actual===s.actual)?.count);
   if(bought)window.HeirsStats?.event('recruit')
  }
 }
 const changed=!live||!view||view.mode!==draft.mode||view.name!==draft.name||view.race!==draft.race;
 live=true;inTownPoll=true;
 if(changed){
  if(raf)cancelAnimationFrame(raf);
  prev='';paint(performance.now())
 }
}
function pause(){
 inTownPoll=false
}
// SDL can yield while submitting a frame, between consecutive polls of
// the same dialog. Only a new, unmarked native event loop owns a child UI.
function eventLoop(){
 if(!inTownPoll&&live){
  if(visits){interrupted=draft;suspend()}
  else clear()
 }
}
function aim(u,v){
 for(let i=targets.length-1;i>=0;i--){
  const a=targets[i];
  if(u>=a.x&&v>=a.y&&u<a.x+a.w&&v<a.y+a.h)return a.pos
 }
 // Inert point in the native status bar. Never discard a mouse-up during a drag.
 return [view.w/2,view.h/2+231]
}
function input(e){
 if(!painted||!live||!view||!base||e.target!==base)return;
 const r=base.getBoundingClientRect();
 if(!r.width||!r.height)return;
 function redirect(p){
  mouse=[(p.clientX-r.left)*W/r.width,(p.clientY-r.top)*H/r.height];
  const [u,v]=aim(...mouse);
  const ratio=min(base.width/view.w,base.height/view.h);
  const clientX=r.left+(.5+(u+.5-view.w*.5)*ratio/base.width)*r.width;
  const clientY=r.top+(.5+(v+.5-view.h*.5)*ratio/base.height)*r.height;
  for(const [key,value] of Object.entries({clientX,clientY,pageX:clientX+scrollX,pageY:clientY+scrollY,offsetX:clientX-r.left,offsetY:clientY-r.top})){
   try{Object.defineProperty(p,key,{value,configurable:true})}catch{}
  }
 }
 if(e.changedTouches){
  const seen=new Set();
  for(const list of [e.changedTouches,e.touches,e.targetTouches])for(const p of list){
   if(!seen.has(p)){seen.add(p);redirect(p)}
  }
 }else redirect(e)
}
for(const type of ['mousemove','mousedown','mouseup','click','dblclick','contextmenu','wheel','touchstart','touchend','touchmove'])
 addEventListener(type,input,{capture:true,passive:true});
return Object.freeze({packet,present,pause,eventLoop,enter,leave,handoff,copyTo,display(){},
 building(target,id,x,y,w,h){tile('houses-'+skins[view?.race??0],id,x,y,w,h,6,3,target)},
 get visiting(){return visits>0},get covered(){return painted},get active(){return live&&painted},get view(){return view},get targets(){return targets},
 forget(){broken=false;handoff()},
 setEnabled(value){enabled=!!value;if(!enabled){visits=0;clear()}}})
})();
