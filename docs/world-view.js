// The miniature and radar remain native windows into the same engine frame.
// No terrain or visibility data is replicated here, including in spell modes.
window.HeirsWorldView=(()=>{
 'use strict';
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
 canvas.id='world-view';canvas.hidden=true;
 canvas.style.cssText='position:absolute;inset:0;z-index:4;pointer-events:none';
 document.getElementById('table').append(canvas);
 const tr=(a,b)=>window.English===false?b:a,cream='#fff0c3',gold='#ebbe69';
 const modes=tr(['View World','Artifacts','Mines','Resources','Heroes','Towns','View All'],
                ['Обзор мира','Артефакты','Шахты','Ресурсы','Герои','Города','Весь мир']);
 let layout,scene,mist,held=0;
 function text(s,x,y,size,limit,color=cream,align='center'){
  c.font='bold '+size+'px Georgia,serif';c.textBaseline='middle';c.textAlign=align;
  c.fillStyle='#01070f';c.fillText(s,x,y+1,limit);c.fillStyle=color;c.fillText(s,x,y,limit)
 }
 function rule(x,y,w){
  const g=c.createLinearGradient(x-w/2,0,x+w/2,0);
  g.addColorStop(0,'#d8a95200');g.addColorStop(.5,'#fddb85');g.addColorStop(1,'#d8a95200');
  c.fillStyle=g;c.fillRect(x-w/2,y,w,1)
 }
 function frame([x,y,w,h]){
  c.strokeStyle='#34220e';c.lineWidth=3;c.strokeRect(x-1,y-1,w+2,h+2);
  c.strokeStyle=gold;c.lineWidth=.8;c.strokeRect(x-1,y-1,w+2,h+2)
 }
 function button([x,y,w,h],id,label){
  const down=held===id;
  c.save();c.translate(x,y+Number(down));
  const g=c.createLinearGradient(0,0,0,h);
  const colors=id===1?['#486685','#1c3853','#0c213b']:['#9c5137','#672927','#381517'];
  colors.forEach((col,i)=>g.addColorStop(down?1-i/2:i/2,col));
  c.beginPath();c.moveTo(5,0);c.lineTo(w-5,0);c.lineTo(w,5);c.lineTo(w,h-5);
  c.lineTo(w-5,h);c.lineTo(5,h);c.lineTo(0,h-5);c.lineTo(0,5);c.closePath();
  c.strokeStyle='#51330f';c.lineWidth=3;c.stroke();c.fillStyle=g;c.fill();
  c.strokeStyle=down?cream:gold;c.lineWidth=1;c.stroke();
  c.strokeStyle='#ffdb8c77';c.lineWidth=.45;c.strokeRect(3,3,w-6,h-6);
  text(label,w/2,h/2+1,13,w-12);c.restore()
 }
 function legend(x,y,w,h){
  const names=tr(['Town','Hero','Mine','Artifact','Resource'],['Город','Герой','Шахта','Артефакт','Ресурс']);
  for(let i=0;i<5;i++){
   c.save();c.translate(x+w*(i===4 ? .29 : (i%2)*.49+.075),y+h*(Math.floor(i/2)+.5)/3);
   c.fillStyle='#427ee8';c.strokeStyle=cream;c.lineWidth=.75;c.beginPath();
   if(i===0){c.moveTo(-4,6);c.lineTo(-4,-5);c.lineTo(5,-5);c.lineTo(3,-2);c.lineTo(5,1);c.lineTo(-4,1)}
   if(i===1){c.moveTo(-4,-5);c.lineTo(4,-5);c.quadraticCurveTo(5,3,0,6);c.quadraticCurveTo(-5,3,-4,-5)}
   if(i===2){c.fillStyle='#7a8290';c.moveTo(-6,4);c.lineTo(-3,-3);c.lineTo(0,-1);c.lineTo(3,-5);c.lineTo(6,4);c.closePath()}
   if(i===3){c.fillStyle='#60efff';for(let j=0;j<8;j++){const a=j*Math.PI/4,r=j%2?2:6;c.lineTo(r*Math.cos(a),r*Math.sin(a))}c.closePath()}
   if(i===4){c.fillStyle='#bebcb9';for(let j=0;j<8;j++){const a=(j+.5)*Math.PI/4;c.lineTo(5*Math.cos(a),5*Math.sin(a))}c.closePath()}
   c.fill();c.stroke();text(names[i],10,.5,10,w*.38,cream,'left');c.restore()
  }
 }
 function panel(){
  const {W,H,radar,zoom,exit,mode}=layout;
  const [rx,ry,rw,rh]=radar,mid=rx+rw/2,top=ry+rh;
  HeirsMap.royal(c,rx-8,0,W-rx+8,H);
  frame(radar);c.clearRect(...radar);
  text(modes[mode]||modes[0],mid,top+24,16,rw-8);rule(mid,top+39,rw-4);
  c.save();c.translate(mid,top+76);rule(0,0,rw-12);
  c.beginPath();c.arc(0,0,30,0,2*Math.PI);c.fillStyle='#03111d';c.fill();
  c.strokeStyle=gold;c.lineWidth=.6;c.stroke();c.clip();
  HeirsMap.icon(c,[5,9,7,6,0,2,5][mode]??5,-23,-23,46);c.restore();
  for(let i=0;i<3;i++){
   c.save();c.translate(mid+16*(i-1),zoom[1]-19);c.rotate(Math.PI/4);
   c.fillStyle=scene[4]===i?cream:'#27435b';c.strokeStyle=gold;c.lineWidth=.6;
   c.fillRect(-3,-3,6,6);c.strokeRect(-3,-3,6,6);c.restore()
  }
  button(zoom,1,tr('Zoom','Масштаб'));
  const y=zoom[1]+zoom[3]+4;
  legend(rx,y,rw,exit[1]-y-4);
  button(exit,2,tr('Exit','Выход'));
  if(H-exit[1]-exit[3]>88){
   const row=exit[1]+exit[3]+28;rule(mid,row,rw);
   text(tr('Drag to pan','Перетащи карту'),mid,row+22,11,rw-10,gold);
   text(tr('Scroll to zoom','Колесо для масштаба'),mid,row+42,11,rw-10,gold)
  }
 }
 function paint(){
  if(!scene)return;
  const {W,H,area,radar}=layout;
  HeirsMap.royal(c,0,0,radar[0]-8,H);
  if(mist.naturalWidth)c.drawImage(mist,...area);
  frame(area);frame(scene);c.clearRect(...scene.slice(0,4));panel();
  canvas.hidden=false
 }
 function open(data){
  if(!window.Gold?.pref?.hd||!window.HeirsMap)return;
  const [W,H,mode]=data,box=i=>Array.from(data.slice(i,i+4)),scale=devicePixelRatio>1.2?3:2;
  layout={W,H,mode,area:box(3),radar:box(7),zoom:box(11),exit:box(15)};
  HeirsMedia.wake(canvas,W*scale,H*scale);c.setTransform(scale,0,0,scale,0,0);
  if(!mist){mist=HeirsMedia.picture();mist.onload=paint;mist.src='world/mist.png'}
 }
 function view(...bounds){
  if(!layout||scene&&bounds.every((v,i)=>scene[i]===v))return;
  scene=bounds;paint()
 }
 function press(id){if(scene&&held!==id){held=id;panel()}}
 function close(){
  if(!layout)return;
  canvas.hidden=true;layout=scene=null;held=0;HeirsMedia.rest(canvas,0)
 }
 return {open,view,press,close,get active(){return !canvas.hidden}}
})();
