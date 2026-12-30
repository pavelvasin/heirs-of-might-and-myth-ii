// Static court and moat under the grid. The engine emits the movable parts in
// board order, including the drawbridge before the first stack on its deck.
window.HeirsSiege=(()=>{
'use strict';
const images=['siege','catapult','courtyard'].map(key=>{
 const i=HeirsMedia.picture();i.src='art/'+key+'.webp';return i
});
const [stone,sling,tiles]=images;
const crops=[
 [[17,34,165,182],[8,211,168,360],[15,395,166,541],[17,571,165,720],[14,744,167,898],[14,917,169,1081]],
 [[200,36,345,182],[192,213,349,361],[196,398,347,540],[201,575,346,720],[203,752,347,896],[196,926,349,1077]],
 [[381,108,524,182],[376,260,531,363],[376,457,531,543],[378,642,531,719],[378,816,527,894],[378,992,524,1076]],
 [[572,14,687,189],[561,198,700,362],[573,371,686,542],[575,554,685,723],[575,729,685,896],[572,907,688,1082]],
 [[751,11,872,191],[747,198,881,363],[751,374,870,542],[744,552,869,727],[757,731,870,897],[753,912,870,1082]],
 [[935,43,1061,187],[926,222,1061,363],[933,407,1058,543],[933,577,1064,722],[936,761,1057,895],[933,921,1062,1077]],
 [[1089,2,1260,192],[1089,193,1260,363],[1090,365,1258,542],[1089,550,1261,725],[1089,726,1261,895],[1087,898,1262,1080]],
 [[1277,44,1438,187],[1278,229,1439,364],[1280,413,1439,544],[1278,588,1438,723],[1282,763,1438,896],[1277,945,1439,1078]]
];
const walls={8:[461,109],29:[421,191],73:[421,358],96:[461,441]};
const towers={19:[443,153],40:[399,237],62:[399,321],85:[443,405]};
let scene=null,court=null;
function piece(c,row,col,x,y,w,h){
 const [l,t,r,b]=crops[col][row];
 c.drawImage(stone,l,t,r-l,b-t,x-w/2,y-h,w,h)
}
function start(race,moat,fortified){
 const row=Math.log2(race);
 if(!Number.isInteger(row)||row<0||row>5||images.some(im=>!im.naturalWidth))return false;
 scene={race,row,moat,fortified,parts:{}};court=null;return true
}
function reset(){scene=null;court=null}
function build(){
 const paper=document.createElement('canvas');paper.width=1920;paper.height=1329;
 const c=paper.getContext('2d'),row=scene.row;
 c.scale(3,3);
 const bank=new Path2D('M433 68 L348 231 Q333 259 352 300 L440 474');
 c.save();
 c.clip(new Path2D('M465 76 L374 242 L374 291 L463 462 H650 V76 Z'));
 c.drawImage(tiles,3,3,506,506,324,71,350,390);
 c.fillStyle=['#ffe19820','#be53142e','#33671942','#41152577','#14618842','#07162977'][row];c.fillRect(320,64,320,380);
 c.restore();
 if(scene.moat){
  for(const [width,color] of [[42,'#3c220c99'],[39,'#a89662'],[36,'#443520'],[33,'#112728']]){
   c.strokeStyle=color;c.lineWidth=width;c.stroke(bank)
  }
  const water=document.createElement('canvas');water.width=600;water.height=1329;
  const m=water.getContext('2d');m.scale(3,3);m.translate(-288,0);
  m.lineWidth=30;m.stroke(bank);m.globalCompositeOperation='source-in';
  m.drawImage(tiles,515,4,505,503,223,47,342,406);
  c.drawImage(water,288,0,200,443);
  for(const side of [-1,1]){
   c.save();c.translate(15*side,0);c.lineWidth=1;c.strokeStyle='#b9ffffb0';c.setLineDash([3,1,2,5,4,6]);c.stroke(bank);c.restore()
  }
 }
 c.save();c.translate(39,0);c.strokeStyle='#23171870';c.lineWidth=22;c.shadowColor='#23130e';c.shadowBlur=30;c.stroke(bank);c.restore();
 c.save();c.shadowColor='#281406bf';c.shadowBlur=14;c.shadowOffsetY=8;
 for(let i=0;i<3;i++)piece(c,row,0,494+i*64,90,78,53);
 piece(c,row,3,470,89,42,72);piece(c,row,3,614,89,42,72);c.restore();
 return paper
}
function floor(c){if(scene)c.drawImage(court||(court=build()),0,0)}
function prop(kind,x,y,w,h,code,slot,state,frame){
 if(!scene)return;
 const base={kind,slot,state,frame,row:scene.row};
 if(kind===4)return {...base,x:x+w/2,y:y+h/2+30,w:84,h:78,hit:!!code};
 scene.parts[slot]={state,frame};
 if(walls[slot]){
  const [cx,foot]=walls[slot];
  return {...base,x:cx,y:foot+36,w:60,h:133}
 }
 if(towers[slot]){
  const [cx,foot]=towers[slot];
  return {...base,x:cx,y:foot,w:state===2?49:44,h:state===2?87:state?72:48}
 }
 if(slot===-1)return {...base,x:602,y:313,w:76,h:state?110:69};
 if(slot===77)return {...base,x:54,y:397,w:97,h:91};
 if(slot===50)return {...base,x:361,y:288,w:101,h:90};
 if(slot===-2)return {...base,x:398,y:238,w:53,h:49}
}
function impact(c,p){
 const t=p.frame/Math.max(1,p.state-1);
 c.globalAlpha*=1-t;
 for(let i=0;i<12;i++){
  const a=i*2.4+p.slot,r=(p.hit?11:8)*(1+t)*(1+.25*Math.cos(i));
  const x=p.x+Math.sin(a)*19*t,y=p.y-26+Math.cos(a)*14*t-25*t;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,t<.3&&i%3===1?'#fff2aa':'#dac29c');g.addColorStop(.56,'#90786c99');g.addColorStop(1,'#3a251400');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  if(p.hit)c.drawImage(stone,393,136,25,20,p.x+31*t*Math.cos(a),p.y-23-89*t*(1-t)+18*t*Math.sin(a),6,5)
 }
}
function paint(c,p){
 const {slot,state,frame,row,x,y,w,h}=p;
 c.save();
 if(p.kind===4){impact(c,p);c.restore();return}
 c.shadowColor='#180f09b0';c.shadowOffsetY=4;c.shadowBlur=7;
 if(walls[slot]){
  c.translate(x,y-36);c.transform(slot<50?-1:1,1.15,0,1,0,0);
  const hp=scene.fortified?3:2;
  piece(c,row,state===0?2:state<hp?1:0,0,0,54,state?52:20)
 }else if(towers[slot])piece(c,row,state===2?4:state?3:5,x,y,w,h);
 else if(slot===-1)piece(c,row,state?6:7,x,y,w,h);
 else if(slot===77){
  c.drawImage(sling,(frame%5)*396.6+1,Math.floor(frame/5)*396.5+1,394,371,x-w/2,y-h,w,h)
 }else if(slot===50){
  if(!state||frame===24){
   c.drawImage(tiles,4,516,142,505,311,243,24,41);
   c.drawImage(tiles,288,516,220,505,360,243,44,41)
  }else if(frame===21)c.drawImage(tiles,3,516,505,505,311,243,98,41);
  else if(frame===22){
   c.translate(397,274);c.transform(1,.55,0,1,0,0);c.drawImage(tiles,3,516,505,505,-55,-36,55,44)
  }else c.drawImage(tiles,516,516,504,504,375,213,34,68)
 }else if(slot===-2){
  piece(c,row,0,x,227,44,32)
 }
 c.restore()
}
return {images,start,reset,prop,floor,paint,get state(){return scene}}
})();
