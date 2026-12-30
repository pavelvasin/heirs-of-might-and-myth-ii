// The spellbook, practice gallery, guild and tooltips share one set of
// paintings. Only the animation queues belong to individual renderers.
window.createSpellRenderer=(()=>{
'use strict';
const art=new URL('art/',document.currentScript?.src||document.baseURI);
const sheets=[];
function load(index,small){
 return new Promise(done=>{
  const im=new Image();
  function finish(ok){
   clearTimeout(timer);im.onload=im.onerror=null;
   if(ok)sheets[index]=im;
   done(ok)
  }
  const timer=setTimeout(()=>finish(false),small?4000:12000);
  im.onload=()=>finish(im.naturalWidth>0);
  im.onerror=()=>finish(false);
  im.src=new URL('fable-spells-'+index+(small?'-small':'')+'.webp',art);
 })
}
const ready=Promise.all([0,1,2,3,4].map(async index=>await load(index,false)||load(index,true)));
return host=>{
const en="Fireball|Fireblast|Lightning Bolt|Chain Lightning|Teleport|Cure|Mass Cure|Resurrect|Resurrect True|Haste|Mass Haste|Slow|Mass Slow|Blind|Bless|Mass Bless|Stoneskin|Steelskin|Curse|Mass Curse|Holy Word|Holy Shout|Anti-Magic|Dispel Magic|Mass Dispel|Magic Arrow|Berzerker|Armageddon|Elemental Storm|Meteor Shower|Paralyze|Hypnotize|Cold Ray|Cold Ring|Disrupting Ray|Death Ripple|Death Wave|Dragon Slayer|Blood Lust|Animate Dead|Mirror Image|Shield|Mass Shield|Summon Earth Elemental|Summon Air Elemental|Summon Fire Elemental|Summon Water Elemental|Earthquake|View Mines|View Resources|View Artifacts|View Towns|View Heroes|View All|Identify Hero|Summon Boat|Dimension Door|Town Gate|Town Portal|Visions|Haunt|Set Earth Guardian|Set Air Guardian|Set Fire Guardian|Set Water Guardian".split('|');
const ru="Огненный шар|Огненный взрыв|Молния|Цепная молния|Телепорт|Лечение|Общее лечение|Воскрешение|Истинное воскрешение|Ускорение|Общее ускорение|Замедление|Общее замедление|Ослепление|Благословение|Общее благословение|Каменная кожа|Стальная кожа|Проклятие|Общее проклятие|Святое слово|Святой глас|Антимагия|Рассеивание|Общее рассеивание|Волшебная стрела|Берсерк|Армагеддон|Буря стихий|Метеоритный дождь|Паралич|Гипноз|Луч холода|Кольцо холода|Луч разрушения|Дыхание смерти|Волна смерти|Убийца драконов|Жажда крови|Оживление мертвецов|Зеркальный образ|Щит|Общий щит|Призыв духов земли|Призыв духов воздуха|Призыв духов огня|Призыв духов воды|Землетрясение|Поиск шахт|Поиск ресурсов|Поиск артефактов|Поиск городов|Поиск героев|Обзор мира|Разведка|Призыв корабля|Дверь измерений|Городские врата|Городской портал|Видения|Призраки|Стражи земли|Стражи воздуха|Стражи огня|Стражи воды".split('|');
const tau=2*Math.PI,{sin,cos,abs,min,max,sqrt,pow}=Math;
const name=id=>id===101?(window.English?'Petrify':'Окаменение'):id===102?(window.English?'Dispel good magic':'Снять благословения'):((window.English?en:ru)[id]||'');
const sat=n=>min(1,max(0,n)),smooth=n=>sat(n)**2*(3-2*sat(n)),ease=n=>1-(1-sat(n))**3;
const ramp=(v,a,b)=>sat((v-a)/(b-a));
const noise=(i,k=0)=>{let n=Math.imul((i|0)+7,0x9e3779b1)^Math.imul((k|0)+31,0x6d2b79f5);n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296};
const clampId=i=>i===102?23:i===101?16:i;
const themes={
 ember:['#311429','#9c2014','#ff631b','#ffdb61','#fffada'],
 sun:['#311b36','#ad571a','#ffa833','#fff2a9','#fffde7'],
 cloud:['#151946','#2c3ba6','#5795f9','#93efff','#f6ffff'],
 ice:['#0c244b','#1165a8','#31c8fa','#a4faff','#f1ffff'],
 leaf:['#072926','#136245','#3ce696','#abffc0','#efffcd'],
 violet:['#240f44','#552395','#b66cff','#f9bfff','#fff6ff'],
 iron:['#132339','#486487','#a5bed6','#cedefe','#fcfcff'],
 earth:['#271729','#66362b','#ef8145','#ffcb74','#fff2c8'],
 blood:['#2e0d1d','#620723','#fa2240','#ff8f67','#ffebbd'],
 pall:['#0d1e2e','#095275','#2fb19c','#b0ffcc','#edfffb']
};
const types=('ember ember cloud cloud violet leaf leaf sun sun ice ice earth earth blood sun sun earth iron violet violet sun sun violet ice ice cloud blood ember cloud ember iron violet ice ice violet pall pall ember blood pall cloud iron iron earth cloud ember ice earth earth leaf sun sun cloud violet cloud ice violet sun violet violet pall earth cloud ember ice').split(' ');
const colors=id=>themes[types[clampId(id)]]||themes.sun;
const masses=new Set([6,10,12,15,19,24,42]);
const arc=(c,x,y,r,w,p,a=0,b=tau,ry=r)=>{c.beginPath();c.ellipse(x,y,max(.001,r),max(.001,ry),0,a,b);c.lineWidth=w;c.strokeStyle=p;c.stroke()};
const ellipse=(c,x,y,r,ry,p)=>{c.beginPath();c.ellipse(x,y,abs(r),abs(ry),0,0,tau);c.fillStyle=p;c.fill()};
const stroke=(c,p,w,paint)=>{c.lineWidth=w;c.strokeStyle=paint;c.stroke(p)};
const paths=new Map();
const path=s=>{if(!paths.has(s))paths.set(s,new Path2D(s));return paths.get(s)};
const shape=(c,s,f,l,w)=>{const p=typeof s==='string'?path(s):s;if(f){c.fillStyle=f;c.fill(p,'evenodd')}if(l)stroke(c,p,w,l)};
const linear=(c,x0,y0,x1,y1,...stops)=>{const g=c.createLinearGradient(x0,y0,x1,y1);stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g};
const halo=(c,x,y,r,p,a=1)=>{
 if(a<=0||r<=0)return;
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,p);g.addColorStop(.3,p+'88');g.addColorStop(1,p+'00');const k=c.globalAlpha;c.globalAlpha*=sat(a);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.globalAlpha=k
};
const strokeLine=(c,x,y,u,v,w,p)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=w;c.strokeStyle=p;c.stroke()};
function star(c,x,y,r,paint,n=4,inner=.24,a=-Math.PI/2){
 c.beginPath();for(let j=0;j<2*n;j++){const b=a+tau*j/(2*n),d=r*(j%2?inner:1);c.lineTo(x+cos(b)*d,y+sin(b)*d)}c.closePath();c.fillStyle=paint;c.fill()
}
const symbols=('flame nova bolt fork portal cross cross phoenix seraph shoe shoe hour hour lid halo halo rock helm skull skull scroll trumpet barrier purge purge arrow axe eclipse tempest meteor chain eye icicle snow tear ripple wave dragon drop bones twin shield shield rock spiral flame ocean crack pick gem ring castle rider planet key boat portal gate gate eye ghost rock spiral flame ocean').split(' ');
// Each motif is a miniature relief in a 64-unit square. Positive and negative cuts
// are stored together so the same geometry is legible at 16pt and under magnification.
const motifs={
 flame:'M-3 -22Q-1 -13-9 -8Q-17-2-14 8Q-12 17-4 19Q-11 9-3 3L-1 9Q4 7 5-1Q13 9 5 19Q20 13 14-4L10 1Q13-12-3-22Z',
 nova:'M0-22L5-7L16-15L10-4L22-2L10 3L18 15L5 10L0 22L-4 10L-17 14L-10 3L-22-2L-9-6L-14-16L-4-8ZM0-5L5 0L0 7L-5 0Z',
 bolt:'M4-20L-15 4L-3 3L-9 22L15-5L3-4L13-20Z',
 fork:'M-4-20L-19 0L-11 0L-15 11L-1-4L-9-4L3-20ZM7-11L-5 7L1 7L-3 21L19 1L10 1L15-11Z',
 portal:'M-16 17V-5C-16-25 16-25 16-5V17L7 15V-4C7-15-7-15-7-4V15ZM-20 18L20 18L21 21H-21Z',
 cross:'M-5-17H5V-5H17V5H5V17H-5V5H-17V-5H-5Z M0-4L3 0L0 4L-3 0Z',
 phoenix:'M0-10L7-7L2-5L3 1Q7-6 21-13L18-4L11 0L18-1L13 6L7 6L11 9L3 9L0 21L-4 9L-11 10L-7 6L-13 6L-18-1L-11 0L-18-4L-21-13Q-6-7-3 1L-3-7Z',
 shoe:'M-6-3Q-14-7-19-19Q-7-17-2-11L7-13L2 3Q4 9 17 10L19 14Q6 18-10 14L-12 8L-9 3L-17 2L-20-4L-12-2L-17-7L-18-12Z',
 hour:'M-14-19H14V-15H-14ZM-11-12H11C11-6 6-2 3 0Q12 5 11 12H-11Q-12 5-3 0Q-11-5-11-12ZM-6-9Q0 4 6-9ZM-5 10L0 4L5 10ZM-14 15H14V19H-14Z',
 lid:'M-20-4Q0 10 20-4Q3 21-20-4ZM-13 6L-19 11L-15 5ZM-3 10L0 18L3 10ZM13 6L19 11L15 5Z',
 halo:'M0-17L4-6L16-1L5 3L0 19L-4 3L-16-1L-4-6Z',
 rock:'M-17-4L-7-17L7-17L18-3L11 15L-9 16ZM-12-4L-3-10L6-12L-4-14ZM-2-5L9-6L11 5L6 11L6-1Z',
 helm:'M-16-1Q-14-16-2-16L0-22L3-16Q17-14 16 0L13 15L5 19L6 6L12 1L3 3L1 15L-1 15L-3 3L-12 1L-6 6L-5 19L-13 15Z',
 skull:'M-14 2C-28-24 28-24 14 2L9 6L7 15L4 16L3 11L2 17H-2L-3 11L-4 16L-8 15L-9 6ZM-12-4Q-13 6-4 1L-3-1ZM12-4Q13 6 4 1L3-1ZM0 1L-2 6H2Z',
 scroll:'M-18-12Q-19-19-13-18H9Q17-18 16-11H11L8 10H15Q14 18 8 18H-14Q-20 18-18 10H-14L-10-12ZM-4-8L-5-5H6L7-8ZM-6-1L-7 2H3L4-1Z',
 trumpet:'M-20 8L4-7L9-17L19 2L7 1L-16 13ZM1 5Q1 16-8 13L-11 15Q1 22 5 3Z',
 barrier:'M0-20L17-12L14 8L0 20L-14 8L-17-12ZM0-12L-10-8L-8 4L0 13L8 4L10-8ZM-7-4L-3-7L7 4L3 7Z',
 purge:'M-6-20L-2-6L8-9L3-1L14 2L2 5L4 17L-4 9L-13 13L-9 2L-20-3L-7-5Z',
 arrow:'M-18 18L-16 9L-7 6L6-7L3-11L18-18L12-3L9-5L-4 9L-8 16Z',
 axe:'M-13 18L8-13L13-10L-8 21ZM-4-19Q2-16 10-16L1-5L-9-7ZM16-9Q12-4 7-3Q8 5 17 6Z',
 eclipse:'M-17-4A17 17 0 1 1 17-4Q8-12 0 0Q-7-12-17-4ZM0-2L6 2L1 8L-1 16L-7 4Z',
 tempest:'M-19-4Q-19-14-8-12Q1-25 11-12Q22-10 20-3H5L-7 0ZM1-1L-12 9H-2L-6 19L12 5H3L9-1Z',
 meteor:'M-15 15Q-24 6-11-3L17-18L3-4L21-10L0 6L10 2Q-5 24-15 15ZM-14 9Q-8 13-6 7Q-12 12-14 2Z',
 chain:'M-9-5C-18-17 7-30 9-13Q10-7 3-3V-8Q11-23-4-14Q-6-12-4-7ZM-9 7L-3 4Q-8 12-3 15Q7 17 5 8L10 5C18 21-13 27-9 7ZM-6 4L2-9L6-5L-1 9Z',
 eye:'M-21 0Q0-24 21 0Q0 24-21 0ZM-14 0Q0 16 14 0Q0-16-14 0ZM-5 0A5 5 0 1 0 5 0A5 5 0 1 0-5 0Z',
 icicle:'M-17 18L-12-2L0-11L17-17L11 0L2 11ZM-9 10L12-11L-6 1Z',
 tear:'M-12-20H5L-4-5L16-9L-8 20L1 2L-16 7Z',
 dragon:'M-18 11Q-16-1-10-6L-15-18L-2-10L7-20L5-10L17-3L16 6L4 3L14 12Q5 15-4 4Q-12 10-10 18ZM-3-7L4-5L2-2Z',
 drop:'M0-21C-4-12-15-4-13 7Q-9 21 4 18C24 12 9-7 0-21ZM-8-1Q-12 12-1 13Q-7 8-8-1Z',
 bones:'M-18-8Q-22-12-16-15Q-16-21-11-18L-10-13L14 10Q22 8 17 14Q18 21 12 17L10 13L-13-8ZM-11 4L-7 7L-11 15Q-15 23-17 15Q-22 12-17 9ZM8-11L12-16Q17-21 16-15Q22-11 16-8L9-5Z',
 twin:'M-3-17H-13L-19-2L-12 13L-3 16L-7 8L-7-7ZM3-17H13L19-2L12 13L3 16L7 8L7-7ZM0-8L4 1L0 12L-4 1Z',
 shield:'M0-20Q8-13 17-13Q18 8 0 21Q-18 8-17-13Q-8-13 0-20ZM0-14L-12-9Q-11 7 0 15Z',
 spiral:'M-20-6Q12-23 18-11Q21-6-1-3Q22-13-7-6ZM-15 0Q22-6 13 3Q9 6-8 8L6 2L-5 4ZM-9 10L9 7L-3 19Q4 11-9 10Z',
 ocean:'M-20 7Q-11 10-5-5Q4-25 19-8Q1-14 10 0Q3-3 4-7Q-5-2 1 4Q6 10 19 3Q12 16 2 12L-6 10Q-14 15-20 7Z',
 crack:'M-19 10L-8-10L-4-5L4-18L18 7L9 17L1 18L7 4L1 4L5-6L-5 6L-1 7L-7 18Z',
 pick:'M-15 17L2-7L-13-15Q6-19 17 5L7-3L-10 20Z',
 gem:'M-18-4L-8-15H9L19-4L0 19ZM0 13L7-4H-7ZM-6-7L6-7L0-13Z',
 ring:'M-7-14L0-20L7-14L3-9Q17-8 14 6Q11 18-1 17Q-15 16-15 2Q-15-8-3-9ZM-9 4A9 9 0 1 0 9 4A9 9 0 1 0-9 4Z',
 castle:'M-18 14L-16-7L-19-8L-13-18L-7-8L-10-7V-1H-5V-14L0-20L5-14V-1H10V-7L7-8L13-18L19-8L16-7L18 14H5V8Q0-3-5 8V14Z',
 rider:'M-14 17Q-5 9-9-3L-12-15L1-10L12-17L9-9Q19 0 17 6L10 10L0 1Q4 10 13 17ZM3-6L6-5L6-2Z',
 key:'M-14-4Q-23-8-13-16Q-4-22 0-10L-2-4L16 12L10 18L6 14L8 11L2 6L-1 9L-5 5L-2 1L-8-4ZM-14-11A4 4 0 1 0-6-11A4 4 0 1 0-14-11Z',
 boat:'M-21 6L20 4L12 14H-11ZM-3 2V-20Q-8-7-18 2ZM0 1V-19Q11-10 17-1Z',
 gate:'M-18 17V-13H-13V-7H-8V-13H-3V-7H3V-13H8V-7H13V-13H18V17H9V7Q9-10 0-10Q-9-10-9 7V17Z',
 ghost:'M-16 16L-12-5C-12-23 14-23 14-5Q14 11 20 14L8 10L6 17L-1 11L-6 19L-9 10ZM-9-5L-7 2L-3 0L-4-4ZM4-4L4 1L8 2L9-5Z'
};
motifs.seraph=motifs.phoenix;
function emblem(c,id,light,edge,bg){
 const symbol=symbols[clampId(id)];
 const s=motifs[symbol];
 c.lineJoin='round';c.lineCap='round';
 if(s)shape(c,s,light,edge,1);
 if(symbol==='snow'){
  for(let i=0;i<6;i++){c.rotate(tau/6);shape(c,'M0 0V-19 M-6-13L0-8L6-13',null,light,2.6)}star(c,0,0,6,light,6)
 }
 if(symbol==='wave'||symbol==='ripple'){
  for(let i=0;i<3;i++)arc(c,0,4-i,6+i*7,2,light,0,tau,3+i*4);
  if(id===36)star(c,0,-12,10,light,5);else shape(c,'M0-18Q-10-7 0-4Q10-7 0-18Z',light)
 }
 if([8,14,15].includes(id))arc(c,0,-14,10,2,light,0,tau,3);
 if([23,24,29,56,58].includes(id)){star(c,11,-14,5,light);star(c,17,-6,2.5,edge)}
 if([48,49,50,51,52,53,54,59].includes(id)){
  if(id===53){arc(c,0,0,15,2,light);arc(c,0,0,7,1.8,light,0,tau,15);arc(c,0,0,15,1.8,light,0,tau,5)}
  star(c,-14,-15,5,edge);star(c,15,12,4,light)
 }
 if([37,58,101].includes(id))shape(c,'M-12 18L11-17M-13 9L-4 16',null,light,2.6);
 if(id===102)arc(c,0,0,19,1.8,light);
}
// IDs 0–60 follow reading order on four 4×4 sheets. The last row also
// carries the two creature abilities. The four mine guards have a 2×2 sheet.
function icon(c,id,x,y,r){
 if(!(r>0)||!name(id))return false;
 const guard=id>=61&&id<=64;
 const slot=guard?id-61:id===101?61:id===102?62:id;
 const columns=guard?2:4,im=sheets[guard?4:Math.floor(slot/16)];
 c.save();c.translate(x,y);c.scale(r/32,r/32);
 const gold=linear(c,-13,-31,9,31,'#6f3416','#fff5ce','#c58436','#75401d','#ffeaa2','#8f4519');
 ellipse(c,0,.35,32,32,'#361b13');ellipse(c,0,0,31.3,31.3,gold);
 c.save();c.beginPath();c.arc(0,0,29.6,0,tau);c.clip();
 if(im){
  const size=im.naturalWidth/columns;
  const cell=[slot%columns*size+2,Math.floor(slot%16/columns)*size+2,size-4,size-4];
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  if(id===25){
   // Both ends of the diagonal arrow sit near the corners. Extend the
   // dark sky at the four sides to fit the whole shaft in a round setting.
   const d=21.6,[u,v,w]=cell;
   c.drawImage(im,u,v,2,w,-30,-d,9,2*d);
   c.drawImage(im,u+w-2,v,2,w,21,-d,9,2*d);
   c.drawImage(im,u,v,w,2,-d,-30,2*d,9);
   c.drawImage(im,u,v+w-2,w,2,-d,21,2*d,9);
   c.drawImage(im,...cell,-d,-d,2*d,2*d);
  }else c.drawImage(im,...cell,-30,-30,60,60)
 }else{
  // A softly lit empty setting while loading. Never flash a legacy glyph.
  const [bg,deep,bright,pale]=colors(id);
  c.fillStyle=linear(c,0,-30,0,30,deep,bg);c.fillRect(-30,-30,60,60);
  halo(c,0,0,27,bright,.65);halo(c,0,0,8,pale,.8)
 }
 const shade=c.createRadialGradient(0,0,21,0,0,30);
 shade.addColorStop(0,'#130b1800');shade.addColorStop(1,'#09051a99');
 c.fillStyle=shade;c.fillRect(-30,-30,60,60);c.restore();
 arc(c,0,0,29.5,.7,'#371d10');arc(c,0,0,30.8,.55,'#fff9cf',3.72,4.96);
 if(masses.has(id)){
  // Three points of light distinguish an army-wide spell at thumbnail size.
  for(const j of [-1,0,1]){
   const v=27-abs(j)*1.2;
   ellipse(c,j*7,v,3.3,3.3,'#432110');
   star(c,j*7,v,j===0?4.7:3.9,'#ffeb9f',4,.4)
  }
 }
 c.restore();
 return !!im
}
// ANIMATION_BRIDGE
// All stochastic-looking details below are stable functions of spell / sample / time.
// No calls are made to the game RNG, including for ricochets or target selection.
const effects=[],flights=[];
const castOnMap=i=>i>=48&&i<=64;
const debuffs=new Set([11,12,13,18,19,26,30,31,34,101]);
const choral=new Set([20,21,35,36]);
const wide=new Set([27,28,47,...choral]);
const now=()=>performance.now();
const lowMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const enabled=()=>host.Gold?.pref?.magic!==false;
let mapOrigin=null;
const origin=(x,y)=>{mapOrigin=[x,y]};
function enqueue(id,x,y,side,sx,sy,role,world=null){
 if(!enabled()||!name(id)||!Number.isFinite(x+y))return;
 const idSeed=(id<<11)+(x|0)*73+(y|0)*31;
 const life=wide.has(id)&&role==='cast'?1620:
  role==='target'&&id===3?610:role==='target'&&masses.has(id)?1100:
  id===2?760:id===29?1520:castOnMap(id)?1500:1050;
 if(effects.length>=72)effects.shift();
 effects.push({id,x,y,side,sx,sy,role,world,colors:colors(id),seed:idSeed,time:now(),life})
}
host.GoldSpell=(id,x,y,side=0,sx=-1,sy=-1)=>{
 // For a summon, chain, mirror or mass spell the engine sends separate recipients
 // *after* resistance checks, path choice, and placement on the combat grid.
 if(masses.has(id)||id===3||id===40||(id>=43&&id<=46))return;
 if(wide.has(id)){x=320;y=222}
 enqueue(id,x,y,side,sx,sy,'cast')
};
host.GoldSpellTarget=(id,x,y,side,sx=-1,sy=-1)=>enqueue(id,x,y,side,sx,sy,'target');
host.GoldJourney=(id,gx,gy,left,top,departure)=>{
 origin(left,top);
 enqueue(id,16+32*(gx-left),16+32*(gy-top),0,-1,-1,departure?'leave':'arrival',[gx,gy])
};
host.GoldFlight=(id,frame,count,sx,sy,tx,ty,x,y)=>{
 if(!Number.isFinite(sx+sy+tx+ty+x+y))return;
 const magical=id===43||id===44;
 let e=frame>0?flights.findLast?.(a=>a.id===id&&a.sx===sx&&a.sy===sy&&a.tx===tx&&a.ty===ty):null;
 if(!e){
  if(flights.length>=16)flights.shift();
  e={id,frame,count,sx,sy,tx,ty,x,y,time:now(),h:[],magical};
  flights.push(e)
 }
 const time=now();
 e.x=x;e.y=y;e.frame=frame;e.last=time;e.h.push({x,y,t:time});
 if(e.h.length>16)e.h.shift();
 if(frame+1>=count)e.done=time
};
function pulse(c,x,y,t,r,palette,k=1,outline=false){
 if(t<0||t>1)return;
 const [,deep,bright,pale,lit]=palette;
 c.save();c.globalAlpha*=k*pow(1-t,.68);
 const size=1+r*ease(t);
 if(outline)arc(c,x,y,size,2.8,palette[0],0,tau,size*.43);
 c.globalCompositeOperation='lighter';
 halo(c,x,y,size*1.2,deep,.38);
 arc(c,x,y,size,1.4*(1-t)+.3,bright,0,tau,size*.43);
 arc(c,x,y,size*.86,.8,pale,t*tau,t*tau+4,size*.37);
 arc(c,x,y,size,.75,lit,-t*tau,-t*tau+1.9,size*.43);
 c.restore()
}
function glint(c,x,y,r,palette){
 const [,,bright,pale,lit]=palette;
 c.save();c.globalCompositeOperation='lighter';
 halo(c,x,y,r*2.1,bright,.64);star(c,x,y,r,pale,4,.19);
 star(c,x,y,r*.5,lit,4,.12,-.77);c.restore()
}
function spray(c,p,t,R,n,seed,gravity=.94,up=.48){
 if(t<=0||t>=1)return;
 const [,,bright,pale,lit]=p;
 c.save();c.globalCompositeOperation='lighter';
 const a=c.globalAlpha;
 for(let i=0;i<n;i++){
  const j=seed+i*37;
  const q=ramp(t,noise(j)*.23,.58+.42*noise(j,5));
  if(q<=0||q>=1)continue;
  const ang=noise(j,1)*tau,v=R*(.36+.83*noise(j,2));
  const vx=v*cos(ang),vy=v*sin(ang)*.72-R*up;
  const x=vx*q,y=vy*q+R*gravity*q*q;
  const weight=(1-q)*(.48+1.7*noise(j,3));
  c.globalAlpha=a*sat(1.75-1.8*q);
  if(i%3===0)halo(c,x,y,weight*3.6,bright,.48);
  strokeLine(c,x,y,x-vx*.052,y-(vy+2*R*gravity*q)*.052,weight,i%4?bright:pale);
  if(i%4===1)star(c,x,y,weight*1.66,lit)
 }
 c.restore()
}
// Rotating astrolabe, with the same bevels as the book medallions.
function seal(c,p,t,r,tilt=.42){
 if(t<=0||t>=1)return;
 const [,deep,bright,pale,lit]=p;
 c.save();c.scale(1,tilt);c.globalCompositeOperation='lighter';
 c.globalAlpha*=sat(t*7)*sat((1-t)*4);
 c.rotate(t*1.25);const a=r*(.58+.42*ease(t*3));
 arc(c,0,0,a,.82,pale);arc(c,0,0,a*.75,.7,bright);
 arc(c,0,0,a*.65,.5,deep);
 for(let i=0;i<12;i++){
  c.rotate(tau/12);
  if(!(i%3))star(c,0,-a,a*.13,lit);
  else{
   strokeLine(c,0,-a*.95,0,-a*.81,.82,bright);
   strokeLine(c,0,-a*.86,(i%2?-1:1)*a*.06,-a*.92,.78,pale)
  }
 }
 c.rotate(-2.6*t);
 for(let j=0;j<3;j++){
  c.rotate(tau/3);arc(c,0,0,a*.91,1.35,bright,.38,1.46);
  strokeLine(c,0,-a*.68,.59*a,a*.34,.46,pale);
  glint(c,0,-a*.92,1.85,p)
 }
 c.restore()
}
function flare(c,p,t,r,seed,ground=false){
 if(t<0||t>=1)return;
 const [bg,deep,bright,pale,lit]=p;
 c.save();
 if(ground)pulse(c,0,4,t,r*1.28,p,.89);
 const s=r*(.13+.87*ease(t*2.7));
 c.globalAlpha*=1-smooth(ramp(t,.42,1));
 const a=c.globalAlpha;
 for(let i=0;i<11;i++){
  const j=seed+i,angle=tau*i/11;
  const x=cos(angle)*s*(.3+.49*noise(j)),y=sin(angle)*s*.45-s*(.15+.67*t);
  const d=s*(.19+.29*noise(j,1));
  c.globalAlpha=a*.42;
  ellipse(c,x,y,d,d*.9,bg);
  halo(c,x,y,d*1.65,deep,.9)
 }
 c.globalAlpha=a;
 halo(c,0,-s*.2,s*1.24,bright);
 // Pointed flames grow outwards, with edges cast back into the plume.
 for(let i=0;i<18;i++){
  const j=seed+i,dx=(i/17-.5)*s*1.52,dy=cos(i*3.2)*s*.14-s*.13;
  const h=s*(.27+.82*noise(j,10))*(1.1-.55*abs(dx)/s)*(1.36-.8*t);
  const w=s*(.11+.18*noise(j,2));
  const wind=s*(.14*sin(t*9+i*4.1)+dx/s*.3);
  const flame=new Path2D();flame.moveTo(dx-w,dy);
  flame.bezierCurveTo(dx-w,dy-h*.47,dx+wind*1.48,dy-h*.51,dx+wind,dy-h);
  flame.bezierCurveTo(dx+wind+w,dy-h*.68,dx+w,dy-h*.42,dx+w,dy);
  flame.quadraticCurveTo(dx,dy+w*.87,dx-w,dy);
  shape(c,flame,linear(c,dx,dy,dx+wind,dy-h,pale,bright,deep+'72'));
 }
 c.globalCompositeOperation='lighter';
 halo(c,0,0,s*.85,pale,.92);
 star(c,0,-s*.08,r*max(0,.95-t*2),lit,9,.33,t);
 c.restore();spray(c,p,t,r*1.5,32,seed,.79,.54)
}
// Keep the blast centred on the actual hit. An expanding rim leaves the unit
// visible while tongues of fire shorten as they approach the board's edge.
function fireblast(c,e,t){
 const {x,y,colors:p,seed}=e;
 const [,deep,bright,pale,lit]=p;
 const rx=min(94,x-4,636-x)*ease(t*3.4),ry=min(41,y-4,439-y)*ease(t*3.4);
 if(rx<=0||ry<=0)return;
 c.save();
 c.globalAlpha*=1-smooth(ramp(t,.49,1));
 halo(c,0,0,min(48,rx),bright,.55*(1-t));
 if(t<.22)glint(c,0,0,23-104*t,p);
 for(let j=0;j<20;j++){
  const a=j*tau/20,q=ramp(t,noise(j,seed)*.1,.45+.45*noise(seed,j));
  if(q<=0||q>=1)continue;
  const u=rx*cos(a),v=ry*sin(a);
  const tail=q*(.5+.43*noise(j,2));
  c.save();c.globalAlpha*=1-q;
  strokeLine(c,u*tail,v*tail,u*q,v*q,1.3,linear(c,u*tail,v*tail,u*q,v*q,bright+'00',pale));
  star(c,u*q,v*q,2.7*(1-q),lit);
  c.restore()
 }
 arc(c,0,0,rx,1.9,pale,0,tau,ry);
 arc(c,0,0,rx*.94,.85,bright,0,tau,ry*.94);
 // Start on the back rim, then paint the nearer, lower flames.
 for(let i=0;i<44;i++){
  const a=Math.PI+i*tau/44,j=seed+i;
  const u=cos(a)*rx,v=sin(a)*ry;
  const w=min(10,x+u-2,638-x-u,rx*.16);
  const h=min(y+v-4,(32-17*sin(a))*(.34+noise(j)*.94+.17*sin(t*21+j))*ease(t*5));
  if(w<=0||h<=0)continue;
  const sway=w*.8*sin(t*13+j);
  halo(c,u,v-3,min(2*w,h,x+u-1,639-x-u,y+v-4,445-y-v),bright,.43);
  const f=new Path2D();
  f.moveTo(u-w,v);
  f.bezierCurveTo(u-w,v-h*.49,u+sway,v-h*.51,u-sway,v-h);
  f.bezierCurveTo(u+w,v-h*.57,u+w,v-h*.38,u+w,v);
  f.quadraticCurveTo(u,v+3,u-w,v);
  shape(c,f,linear(c,u,v,u,v-h,pale+'da',bright+'e0',deep+'25'));
  const heart=new Path2D();
  heart.moveTo(u-w*.6,v);
  heart.quadraticCurveTo(u,v-h*.08,u+sway*.4,v-h*.58);
  heart.quadraticCurveTo(u+w*.33,v-h*.09,u+w*.75,v);
  shape(c,heart,linear(c,u,v,u,v-h*.58,lit+'ec',pale+'37'));
  const q=(t*2+noise(j,3))%1;
  star(c,u+sway,v-q*h,1.8*(1-q),pale);
 }
 c.restore()
}
function lightning(c,x0,y0,x1,y1,t,p,seed,branch=true){
 if(t<0||t>1)return;
 const [,deep,bright,pale,lit]=p;
 const dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy)||1;
 const dist=min(14,d*.085),steps=max(6,Math.ceil(d/10));
 const k=seed+Math.floor(t*13);
 const pts=[],trace=new Path2D();
 trace.moveTo(x0,y0);
 for(let i=1;i<steps;i++){
  const q=i/steps,u=(2*noise(i,k)-1)*dist+sin(15*q)*dist*.39;
  const x=x0+q*dx-u*dy/d,y=y0+q*dy+u*dx/d;
  pts.push([x,y]);trace.lineTo(x,y)
 }
 trace.lineTo(x1,y1);
 c.save();c.globalCompositeOperation='lighter';
 c.globalAlpha*=sat(3.7*(1-t))*(.68+.32*cos(37*t)**2);
 if(branch)for(let i=2;i<steps-1;i+=5){
  const [x,y]=pts[i],l=17+noise(i,k)*31,a=Math.atan2(dy,dx)+(i%2?1:-1)*(.4+.62*noise(k,i));
  lightning(c,x,y,x+l*cos(a),y+l*sin(a),t,p,k+i,false)
 }
 const w=branch?1:.31;
 stroke(c,trace,10*w,deep+'29');stroke(c,trace,6*w,bright+'65');stroke(c,trace,3.3*w,pale+'c0');stroke(c,trace,1.15*w,lit);
 halo(c,x1,y1,branch?31:5,bright,.81);star(c,x1,y1,branch?13:3,lit,6,.25,t*4);
 c.restore()
}
function beam(c,ax,ay,bx,by,t,p,r){
 const [,deep,bright,pale,lit]=p;
 if(t<0||t>=1)return;
 const dx=bx-ax,dy=by-ay,n=Math.hypot(dx,dy),len=n*ease(t*4);
 c.save();c.translate(ax,ay);c.rotate(Math.atan2(dy,dx));
 c.globalCompositeOperation='lighter';c.globalAlpha*=sat((1-t)*3);
 for(let j=0;j<3;j++){
  const ribbon=new Path2D();
  for(let i=0;i<=32;i++){
   const q=i/32;
   ribbon.lineTo(len*q,r*sin(tau*q*2.6+j*tau/3-14*t)*sin(q*Math.PI))
  }
  stroke(c,ribbon,5,deep+'74');stroke(c,ribbon,1.65,bright);stroke(c,ribbon,.75,pale)
 }
 strokeLine(c,0,0,len,0,8,bright+'43');strokeLine(c,0,0,len,0,1.4,lit);
 glint(c,len,0,15,p);glint(c,0,0,7,p);c.restore()
}
function crystal(c,x,y,angle,h,w,p){
 const [,deep,bright,pale,lit]=p;
 c.save();c.translate(x,y);c.rotate(angle);c.scale(w,h);
 shape(c,'M-1-.17L-.7-.64L0-1L1-.28L.4 0L-.5 0Z',linear(c,0,0,0,-1,deep+'b3',bright,pale));
 shape(c,'M0-1L1-.28L.3-.39Z',lit);
 shape(c,'M0-1L.3-.39L-.7-.64Z',pale);
 shape(c,'M-.7-.64L.3-.39L.36-.01L-.33-.1Z',bright);
 shape(c,'M-.7-.64L0-1L-.31-.54Z',lit);
 c.restore()
}
function ice(c,t,r,p,seed,ring=false){
 if(t<0||t>=1)return;
 const [,deep,bright,pale,lit]=p;
 c.save();c.globalAlpha*=sat(4*(1-t));
 const size=r*ease(t*3);
 if(ring){
  arc(c,0,0,size*1.12,5,bright+'49',0,tau,size*.92);arc(c,0,0,size,1.5,pale,0,tau,size*.82)
 }else halo(c,0,0,size*1.45,bright,.74);
 for(let i=0;i<22;i++){
  const a=i/22*tau,b=sin(a)*.67,k=noise(i,seed);
  const h=size*(ring?.31:.45+.62*k)*ease(t*3.2-k*.64);
  const x=cos(a)*size*(ring?1:.29),y=sin(a)*size*(ring?.82:.26);
  if(h<1)continue;
  crystal(c,x,y,ring?a+Math.PI*.5:b,h,2+h*.18,p);
  if(i%3===0)glint(c,x+h*sin(b),y-h*cos(b),3+k*2,p)
 }
 if(!ring)spray(c,p,t,r*2,19,seed,.45,.3);
 c.restore()
}
function comet(c,p,t,r,sx,sy,tx,ty,seed){
 if(t<0||t>=1)return;
 const [,deep,bright,pale,lit]=p;
 const dx=tx-sx,dy=ty-sy,angle=Math.atan2(dy,dx),length=Math.hypot(dx,dy);
 const q=t*t*.6+t*.4;
 c.save();c.translate(sx+dx*q,sy+dy*q);c.rotate(angle);
 const tail=min(q*length,r*9);
 const shapeOfTail=new Path2D();
 shapeOfTail.moveTo(0,r);shapeOfTail.lineTo(-tail,0);shapeOfTail.lineTo(0,-r);
 shape(c,shapeOfTail,linear(c,-tail,0,0,0,deep+'00',bright+'9c',pale));
 for(let i=0;i<8;i++){
  const y=r*(noise(i,seed)-.5)*1.7;
  strokeLine(c,-tail*noise(i,seed+1),y*.43,-r*.36,y,r*.12,pale+'d8')
 }
 halo(c,0,0,r*2.7,bright,.97);ellipse(c,0,0,r,r,lit);ellipse(c,r*.22,0,r*.81,r*.7,deep);
 c.rotate(t*7);star(c,0,0,r*.77,bright,5,.69);
 c.restore()
}
// A gate is a radial tunnel with a moving focus and counter-rotating crowns.
function gate(c,t,p,r,depart){
 const [bg,deep,bright,pale,lit]=p;
 c.save();c.globalAlpha*=sat((1-t)*5);
 const d=r*ease(t*5)*(1-smooth(ramp(t,.75,1)));
 if(d<.01){c.restore();return}
 c.translate(0,-d*.25);c.scale(.6,1);
 const fog=c.createRadialGradient(0,0,.02,0,0,d);
 fog.addColorStop(0,bg);fog.addColorStop(.6,deep+'75');fog.addColorStop(1,bright+'88');
 ellipse(c,0,0,d,d,fog);arc(c,0,0,d,1.5,pale);
 c.globalCompositeOperation='lighter';
 for(let i=1;i<=8;i++){
  const q=(i/8+(depart?t:1-t)*1.6)%1;
  const a=tau*(q*.6+t*.86)+(i%2)*Math.PI;
  arc(c,0,0,d*q,.8,bright,a,a+3.5);
  glint(c,d*q*cos(a),d*q*sin(a),1+q*3,p)
 }
 halo(c,0,0,d*.35,bright,.63);
 c.restore();pulse(c,0,r*.74,t,r*.93,p)
}
// Physical forms for healing, buffs and curses. Their silhouettes also carry the
// effect when bright terrain or a colour-vision deficiency obscures the palette.
function wings(c,t,p,r,holy){
 const [,deep,bright,pale,lit]=p;
 const spread=ease(t*3.4)*sat((1-t)*3);
 c.save();c.globalAlpha*=sat(4*t)*sat((1-t)*3);
 for(const s of [-1,1]){
  c.save();c.scale(s,1);c.translate(5,3);
  c.rotate((holy?-.32:-.13)-.36*sin(t*tau*1.8));
  for(let i=8;i>=0;i--){
   const q=i/8;
   const a=-1.28+.62*spread+q*.88+.2*cos(t*7+q);
   const l=r*(1-.42*q)*(.42+.58*spread);
   c.save();c.rotate(a);c.scale(l,l*.155);
   shape(c,'M0 0Q.18-1.36.6-.86L1-1Q.92-.2.57 0Q.43.44 0 0Z',linear(c,0,0,1,-1,deep,bright,pale,lit));
   shape(c,'M.04-.03Q.55-.62.95-.9L.32-.22Z',lit);
   c.restore()
  }
  c.restore()
 }
 c.restore()
}
function rays(c,p,t,r,n,tilt=0){
 const [,,bright,pale,lit]=p;
 c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=.74*sat(5*t)*sat((1-t)*4);
 c.rotate(tilt+t*.33);
 for(let i=0;i<n;i++){
  c.rotate(tau/n);
  const d=r*(.55+.45*noise(i,6)),w=d*(.046+noise(i,8)*.08);
  const s=new Path2D();s.moveTo(-w,0);s.lineTo(w,0);s.lineTo(.2,-d);s.closePath();
  shape(c,s,linear(c,0,0,0,-d,lit,pale+'98',bright+'00'))
 }
 c.restore()
}
function glowColumn(c,p,t,h,w,invert=false){
 c.save();c.globalCompositeOperation='lighter';
 c.globalAlpha*=sat(6*t)*sat((1-t)*4);
 c.translate(0,12);if(invert)c.scale(1,-1);
 const [,deep,bright,pale,lit]=p;
 for(let i=-4;i<=4;i++){
  const x=i*w*.33+1.6*sin(i+t*3),z=-h*(.54+.46*noise(i));
  const width=(i===0?.42:.08+.15*noise(i,7))*w;
  const prism=new Path2D();prism.moveTo(x-width,0);prism.lineTo(x+width,0);
  prism.lineTo(x+2*width,z);prism.lineTo(x-2*width,z);prism.closePath();
  shape(c,prism,linear(c,0,0,0,z,lit+'bb',bright+'68',deep+'0a'));
  const f=(t*2+noise(i,12))%1;
  star(c,x,z*f,w*.22*(1-f),pale)
 }
 c.restore()
}
function vines(c,t,p){
 const [,deep,bright,pale,lit]=p;
 for(const side of [-1,1]){
  c.save();c.scale(side,1);c.translate(4,15);
  for(let j=0;j<3;j++){
   const b=ease(t*2.1-j*.2),root=3+j*5,height=33+noise(j,side)*17;
   const stalk=new Path2D();
   for(let i=0;i<=22;i++){
    const u=b*i/22,x=root+19*sin(u*2.65),y=-height*u;
    stalk.lineTo(x,y);
    if(!(i%4)&&b>.26){
     c.save();c.translate(x,y);c.scale((i%8===0?1:-1)*b,b);c.rotate(-u*.46);
     shape(c,'M0 0Q-3-5 9-7Q7-1 0 0Z',linear(c,0,0,9,-7,deep,bright,pale));
     strokeLine(c,0,0,7,-5,.45,lit);c.restore()
    }
   }
   stroke(c,stalk,1.8,deep);stroke(c,stalk,.68,pale)
  }
  c.restore()
 }
}
function hourglass(c,t,p){
 const [,deep,bright,pale,lit]=p;
 c.save();c.translate(0,-17);c.rotate(Math.PI*(1-ease(t*3)));
 halo(c,0,0,32,deep,.85);
 shape(c,'M-11-14H11C10-6 1-6 1 0C1 6 10 6 11 14H-11C-10 6-1 6-1 0C-1-6-10-6-11-14Z',deep+'ab',lit,1.25);
 for(const side of [-1,1]){
  strokeLine(c,-12,side*14,12,side*14,3,pale);
  strokeLine(c,side*12,-14,side*12,14,.95,bright)
 }
 const d=9*(1-t);
 c.beginPath();c.moveTo(-d,-d-2);c.lineTo(0,0);c.lineTo(d,-d-2);c.fillStyle=pale;c.fill();
 c.beginPath();c.moveTo(-8,12);c.lineTo(0,11-t*8);c.lineTo(8,12);c.fill();
 for(let j=0;j<5;j++)ellipse(c,0,((t*3+j*.19)%1)*10,.69,1.2,lit);
 c.restore()
}
function gaze(c,t,p,closed){
 const [bg,deep,bright,pale,lit]=p;
 c.save();c.translate(0,-20);
 halo(c,0,0,38,deep,.7);
 c.scale(1,closed?max(.09,1-ease(ramp(t,.28,.63))):1);
 const eye=path('M-24 0Q0-25 24 0Q0 25-24 0Z');
 shape(c,eye,linear(c,0,-13,0,13,deep,lit,pale,deep),lit,1.4);
 c.clip(eye);ellipse(c,0,0,11,11,bright);
 for(let j=0;j<17;j++){c.rotate(tau/17);strokeLine(c,0,2,0,11,.8,j%2?deep:lit)}
 ellipse(c,0,0,5,10,bg);ellipse(c,-2,-3,2.6,2.6,lit);
 if(!closed){
  const spiral=new Path2D();
  for(let i=0;i<70;i++){const a=.28*i-9*t;spiral.lineTo(i*.16*cos(a),i*.16*sin(a))}
  stroke(c,spiral,1.1,pale)
 }
 c.restore()
}
function bulwark(c,t,p,physical){
 const [bg,deep,bright,pale,lit]=p;
 const u=ease(3.7*t);
 c.save();c.translate(0,-5);
 const rim=path('M0-31Q12-21 26-22Q28 8 0 28Q-28 8-26-22Q-12-21 0-31Z');
 c.scale(.55+.45*u,.5+.5*u);
 shape(c,rim,linear(c,-14,-27,19,16,lit+'9a',deep+'4e',bg+'22',bright+'9e'),pale,1.8);
 c.save();c.scale(.86,.86);shape(c,rim,null,bright,1);c.restore();
 c.clip(rim);
 if(physical){
  for(let y=-4;y<4;y++)for(let x=-3;x<=3;x++){
   c.save();c.translate(x*10+(y%2)*5,8*y+(1-u)*42);
   shape(c,'M0-5L5-2V3L0 6L-5 3V-2Z',y%2?deep+'87':bright+'4d',pale,.5);
   c.restore()
  }
  const sweep=t*85-45;
  strokeLine(c,sweep-20,30,sweep+20,-30,5,lit+'92')
 }else{
  c.translate(0,-3);c.rotate(t*.9);star(c,0,0,17,bright,7,.36);
  c.rotate(-t*1.7);star(c,0,0,12,lit,7,.42)
 }
 c.restore()
}
function scales(c,p,t,id){
 const [bg,deep,bright,pale,lit]=p;
 const steel=id===17;
 c.save();c.translate(0,17);
 for(let i=0;i<6;i++){
  const u=ease(t*3.6-i*.24);if(!u)continue;
  for(let j=0;j<9;j++){
   const a=tau*j/9+i*.25+t*.48;
   const x=sin(a)*(16+6*sin(i*.52)),y=cos(a)*6-8.3*i;
   c.save();c.translate(x,y+(1-u)*31);c.scale(u*(.35+.65*abs(cos(a))),u);
   c.globalAlpha*=.36+.4*abs(cos(a));
   shape(c,steel?'M-7-4H7V1L0 7L-7 1Z':'M-6-3L2-5L7-2L6 3L1 6L-7 2Z',linear(c,-6,0,6,2,deep,pale,bright,bg),bg,.65);
   if(steel)ellipse(c,0,0,.95,1,lit);c.restore()
  }
 }
 c.restore()
}
function haunt(c,t,p,n=5){
 const [bg,deep,bright,pale,lit]=p;
 for(let i=0;i<n;i++){
  const q=ramp(t,i/n*.42,.65+i/n*.35);if(q<=0||q>=1)continue;
  const a=i*tau/n+q*3.7;
  c.save();c.translate(27*cos(a)*(.4+.6*q),13-56*q+7*sin(a));c.scale(.52,.57);
  c.globalAlpha*=sin(q*Math.PI);c.rotate(.28*sin(a));
  halo(c,0,0,29,bright,.7);shape(c,motifs.ghost,linear(c,0,-17,0,18,lit,pale,bright+'00'),pale,.9);
  c.restore()
 }
}
function clockwork(c,t,p){
 const [bg,deep,bright,pale,lit]=p;
 for(const sign of [-1,1]){
  c.save();c.rotate(sign*.68);
  for(let i=-4;i<=4;i++){
   const a=ease(t*3.6-abs(i)*.22);if(a<.05)continue;
   const x=i*8.2;
   c.save();c.translate(x,(1-a)*40*sign);c.rotate(.1*i);
   const ry=i%2?2:4;
   arc(c,0,0,6,3,bg,0,tau,ry);arc(c,0,0,6,1.7,bright,0,tau,ry);
   arc(c,0,0,6,.9,lit,.6,2,ry);c.restore()
  }
  c.restore()
 }
}
function burstGlyph(c,id,t,p,r=16,x=0,y=-32){
 const q=ease(t*4)*sat((1-t)*3);
 if(!q)return;
 c.save();c.translate(x,y+5-10*t);c.scale(q*r/20,q*r/20);
 halo(c,0,0,34,p[0],.84);emblem(c,id,linear(c,0,-16,1,17,p[4],p[3],p[2],p[4]),p[3],p[0]);
 c.restore()
}
function status(c,e,t){
 const {colors:p,seed,id}=e;
 const [bg,deep,bright,pale,lit]=p;
 c.save();c.globalAlpha*=sat(8*t)*sat((1-t)*4);
 if(masses.has(id)){c.scale(.86,.86)}
 c.save();c.translate(0,13);seal(c,p,t,28);c.restore();
 switch(id){
  case 5:case 6:
   vines(c,t,p);glowColumn(c,p,t,55,11);burstGlyph(c,5,t,p,10);break;
  case 7:
   // Temporary resurrection uses the book's phoenix, rising from embers.
   glowColumn(c,themes.ember,t,74,12);
   spray(c,themes.ember,t,32,21,seed,.12,1.23);
   for(const sign of [-1,1]){
    c.save();c.scale(sign,1);c.translate(0,-6-33*t);
    c.scale(ease(3*t),1);
    for(let j=0;j<5;j++){
     const h=22-4*j+7*sin(t*11-j*.36),w=38-j*2;
     const plume=new Path2D();
     plume.moveTo(5,2+j);plume.bezierCurveTo(14,-13+j,31,-h+11,w,-h);
     plume.quadraticCurveTo(32,-h+14,5,2+j);
     shape(c,plume,linear(c,5,0,w,-h,deep,bright,pale,lit));
    }
    c.restore()
   }
   burstGlyph(c,7,t,themes.ember,19,0,-12-23*t);break;
  case 8:
   glowColumn(c,p,t,165,16);wings(c,t,p,52,true);
   burstGlyph(c,8,t,p,15,0,-42);break;
  case 9:case 10:
   wings(c,t,p,39,false);
   for(let j=0;j<5;j++){
    const a=(t*1.5+j*.21)%1;
    strokeLine(c,(a-.9)*56,-24+j*8,(a-.42)*56,-25+j*8,1.3,pale+'bd')
   }
   burstGlyph(c,9,t,p,10);break;
  case 11:case 12:hourglass(c,t,p);break;
  case 13:gaze(c,t,p,true);break;
  case 14:case 15:
   c.save();c.translate(0,-35);rays(c,p,t,39,17);arc(c,0,0,17,1.6,pale,0,tau,5);glint(c,0,0,8,p);c.restore();
   glowColumn(c,p,t,86,13);break;
  case 16:case 17:case 101:scales(c,p,t,id);if(id===101)clockwork(c,t,p);break;
  case 18:case 19:
   haunt(c,t,p,3);burstGlyph(c,18,t,p,21,0,-18);break;
  case 20:case 21:
   glowColumn(c,p,t,id===20?97:180,13);rays(c,p,t,38,11);break;
  case 22:case 41:case 42:bulwark(c,t,p,id!==22);break;
  case 23:case 24:case 102:
   for(let j=0;j<4;j++){const q=ramp(t,.11*j,.62+.11*j);pulse(c,0,12-42*q,q,32,p,1,id===102)}
   spray(c,p,t,47,22,seed,.13,.27);break;
  case 26:
   for(const s of [-1,1]){
    c.save();c.rotate(s*(1.14-ease(t*3)*.91));c.scale(s*1.3,1.3);
    emblem(c,26,bright,lit,bg);c.restore()
   }
   spray(c,p,t,34,24,seed);break;
  case 30:clockwork(c,t,p);break;
  case 31:gaze(c,t,p,false);break;
  case 35:case 36:case 39:
   haunt(c,t,p,5);if(id===39)burstGlyph(c,39,t,p,16);break;
  case 37:
   c.save();c.translate(0,-19);c.scale(1.45,1.45);
   shape(c,motifs.dragon,linear(c,-12,-18,15,19,deep,bright,pale),lit,.87);
   c.restore();
   if(t>.31){const x=38-72*ease((t-.31)*4);strokeLine(c,36,-54,x,20-x,4.4,pale);glint(c,x,20-x,10,p)}
   break;
  case 38:
   for(let j=0;j<8;j++){
    const u=(j/8+1.3*t)%1;
    c.save();c.translate(23*sin(j*13+u),14-47*u);c.scale(.25,.34);emblem(c,38,bright,pale,bg);c.restore()
   }
   burstGlyph(c,38,t,p,14,0,-24);break;
  case 40:
   for(const s of [-1,1]){
    c.save();c.translate(19*s*ease(t*3),-6);c.scale(s,1);
    const f=path('M-8-26L-1-16L6-21L10 0L0 25L-9 17Z');
    shape(c,f,linear(c,-7,0,7,1,deep+'c4',lit+'ae',bright+'75'),lit,1);c.restore()
   }break
 }
 c.restore()
}
function upheaval(c,t,p,r,seed,n){
 const [bg,deep,bright,pale,lit]=p;
 for(let i=0;i<n;i++){
  const q=ramp(t,.15*noise(i,seed),.6+.4*noise(i+7,seed));
  if(q<=0||q>=1)continue;
  const a=tau*i/n,x=cos(a)*(r*.67+q*r*.44),h=r*(1.45+.7*noise(i+2,seed));
  const y=sin(a)*r*.4-4*h*q*(1-q);
  const w=r*(.05+.14*noise(i,seed+1))*(1-q*q);
  c.save();c.translate(x,y);c.rotate(a+q*3.8);c.scale(w/15,w/15);
  shape(c,motifs.rock,linear(c,-8,-11,6,13,pale,bright,deep,bg),bg,1);c.restore()
 }
}
function elemental(c,id,p,t,seed,r){
 c.save();c.translate(0,13);seal(c,p,t,r);
 switch(id){
  case 43:case 61:upheaval(c,t,p,r,seed,17);pulse(c,0,0,t,r*1.6,p);break;
  case 44:case 62:
   for(let i=0;i<14;i++){
    const q=(t*1.22+i/14)%1,a=t*14+i;
    const R=r*(.18+.73*q);
    arc(c,sin(a)*4,-65*q,R,.8+2*q,p[3],a,a+3.8,R*.32)
   }break;
  case 45:case 63:flare(c,p,t,r,seed,true);break;
  case 46:case 64:
   for(let i=0;i<4;i++)pulse(c,0,0,ramp(t,i*.1,1),r,p);
   for(let i=0;i<8;i++){
    const x=(noise(i,seed)*2-1)*r,q=ramp(t,noise(i)*.28,1),y=-r*6*q*(1-q);
    const plume=new Path2D();plume.moveTo(0,0);plume.quadraticCurveTo(x*.45,y,x,y*.72);
    stroke(c,plume,2.7,p[2]+'9a');stroke(c,plume,.88,p[3]);ellipse(c,x,y*.72,1.8,2.7,p[4])
   }break
 }
 c.restore();burstGlyph(c,id,t,p,13,0,-38)
}
function fissure(c,x,y,t,p,seed,length){
 c.save();c.translate(x,y);c.globalAlpha*=sat(2.3*(1-t));
 const [bg,deep,bright,pale,lit]=p;
 for(let i=0;i<7;i++){
  c.rotate(tau/7);
  const f=new Path2D();f.moveTo(0,0);
  const reach=length*(.46+.68*noise(i,seed))*ease(t*2.5);
  for(let j=1;j<=9;j++)f.lineTo(reach*j/9,(noise(j+i*9,seed+1)-.5)*reach*.18);
  stroke(c,f,4,bg+'c0');stroke(c,f,1.4,bright);stroke(c,f,.55,pale)
 }
 c.restore()
}
function storm(c,e,t){
 const {id,colors:p,seed}=e;
 const [bg,deep,bright,pale,lit]=p;
 const a=c.globalAlpha;
 c.globalAlpha*=sin(Math.PI*t);
 if(id!==47){
  c.fillStyle=linear(c,0,-224,0,223,bg+'bc',deep+'38',bg+'36');
  c.fillRect(-320,-223,640,444)
 }
 if(id===27){
  // The fire front rolls from back to front in perspective.
  for(let i=0;i<24;i++){
   const q=ramp(t,.018*i,.56+.018*i),x=640*(noise(i,91)-.5),y=-191+17*i;
   if(q<=0||q>=1)continue;
   const r=25+noise(i,8)*31;
   comet(c,p,q*3,r*.37,x-95,y-245,x,y,i);
   if(q>.33){c.save();c.translate(x,y);flare(c,p,sat((q-.33)*1.5),r,i,true);c.restore()}
  }
 }else if(id===28){
  for(let j=0;j<4;j++){
   const element=[themes.cloud,themes.ice,themes.earth,themes.ember][j];
   for(let k=0;k<7;k++){
    const phase=(t*1.23+.25*j+.063*k)%1;
    const x=-310+phase*628,y=-172+j*100+sin(8*phase+9*j)*59+27*k/7;
    c.save();c.translate(x,y);c.scale(.83,.83);
    if(j===0&&k%2===0)lightning(c,55,-113,0,0,phase,element,k,false);
    if(j===1)crystal(c,0,0,1.97,28,6,element);
    if(j===2)upheaval(c,phase,element,19,seed+k,4);
    if(j===3)comet(c,element,phase,9,-53,-72,4,21,k);
    glint(c,0,0,4,element);c.restore()
   }
  }
 }else if(id===47){
  for(let j=0;j<5;j++){
   const q=ramp(t,j*.11,j*.11+.55);
   if(q>0&&q<1)fissure(c,78+noise(j)*62,-170+81*j,q,p,seed+j,93)
  }
 }else{
  // The mass front indicates the direction of the cast. Individual recipients
  // are tagged separately by GoldSpellTarget, including the undead-only cases.
  const count=id===21||id===36?3:1;
  for(let j=0;j<count;j++){
   const q=ramp(t,j*.12,1-(count-1-j)*.12);
   if(q===0||q===1)continue;
   const x=(q-.5)*(e.side?-798:798);
   for(let k=0;k<5;k++){
    const b=new Path2D();
    for(let i=0;i<=32;i++)b.lineTo(x+15*cos(i*.41+k*.87+t*8),i*14-223);
    stroke(c,b,13,bright+'35');stroke(c,b,1.2,pale+'a4')
   }
   if(id===21){
    // A hollow corona per voice avoids three additive opaque white centres.
    c.save();c.translate(x,-11);c.rotate(t*.34);
    halo(c,0,0,82,bright,.36);
    const gold=linear(c,0,-14,0,-88,lit+'bb',pale+'94',bright+'00');
    for(let i=0;i<24;i++){
     c.rotate(tau/24);
     strokeLine(c,0,-14,0,-(i%2?48:88),i%2?1:2.5,gold)
    }
    arc(c,0,0,14,1.35,pale);
    star(c,0,0,10,lit,8,.39);c.restore()
   }else if(id===20){
    c.save();c.translate(x,-11);rays(c,p,t,190,45);c.restore()
   }else{
    for(let i=0;i<11;i++){
     c.save();c.translate(x+18*sin(i*27+t*10),i*48-195);
     c.rotate(.25*cos(i*8+t*3));shape(c,motifs.ghost,linear(c,0,-14,0,14,pale,bright,deep+'00'));c.restore()
    }
   }
  }
 }
 c.globalAlpha=a
}
function cartography(c,e,t){
 const {id,colors:p,seed}=e;
 const [bg,deep,bright,pale,lit]=p;
 c.save();c.globalAlpha*=sat(t*6)*sat(4*(1-t));
 switch(id){
  case 55:{
   for(let j=0;j<4;j++)pulse(c,0,8,ramp(t,j*.1,1),53,p);
   const u=ease(t*2.8);
   c.save();c.beginPath();c.rect(-48,-60,96,71);c.clip();
   c.translate(0,(1-u)*36-8+sin(t*10)*2.8);c.rotate(.18*sin(t*12));c.scale(1.24,1.24);
   shape(c,motifs.boat,linear(c,0,-20,0,20,lit,pale,bright,deep),pale,.8);c.restore();
   spray(c,p,t,42,24,seed,1.5,.92);break
  }
  case 56:case 57:case 58:{
   const inward=e.role==='leave';
   gate(c,t,p,36,inward);
   if(id!==56){
    c.save();c.translate(0,-8);c.scale(1.44,1.8);
    shape(c,motifs.gate,linear(c,0,-15,2,16,pale,deep+'9e',bright+'70'),lit,.83);c.restore()
   }
   spray(c,p,inward?1-t:t,56,24,seed,.1,.36);break
  }
  case 60:haunt(c,t,p,8);glowColumn(c,p,t,74,16);break;
  case 61:case 62:case 63:case 64:
   elemental(c,id,p,t,seed,33);
   c.save();c.scale(.9,.9);shape(c,motifs.shield,null,pale,1.5);c.restore();break;
  default:{
   // Survey rings are centred on the casting hero. No fog-covered cell is queried.
   const r=24+131*ease(t*.92);
   seal(c,p,t,r,.86);arc(c,0,0,r*.55,.6,bright);
   c.save();c.rotate(t*2.65);
   for(let j=0;j<4;j++){
    c.rotate(tau/4);
    const pointer=new Path2D();pointer.moveTo(-r*.046,-r*.59);pointer.lineTo(0,-r*.8);pointer.lineTo(r*.046,-r*.59);
    shape(c,pointer,j%2?lit:bright);strokeLine(c,0,-r*.25,0,-r*.57,.65,pale)
   }
   c.restore();
   if(id===59)gaze(c,t,p,false);else burstGlyph(c,id,t,p,21,0,-33);
   if(id===53||id===59)rays(c,p,t,r,27);
   glint(c,0,0,9,p)
  }
 }
 c.restore()
}
function effect(c,e,t){
 const {id,colors:p,seed,x,y,role}=e;
 const [bg,deep,bright,pale,lit]=p;
 const sx=(e.sx<0?(e.side?594:46):e.sx)-x,sy=(e.sy<0?121:e.sy)-y;
 c.save();c.translate(x,y);c.globalAlpha*=sat(12*(1-t));
 if(lowMotion?.matches){
  c.globalAlpha*=.7*sin(Math.PI*t);icon(c,id,0,-22,14);c.restore();return
 }
 if(castOnMap(id)){cartography(c,e,t);c.restore();return}
 if(wide.has(id)&&role==='cast'){storm(c,e,t);c.restore();return}
 if(e.sx>=0&&role==='cast'&&t<.34){
  c.save();c.translate(sx,sy);seal(c,p,t/.34,17,1);glint(c,0,0,7,p);c.restore()
 }
 switch(id){
  case 0:case 1:{
   const R=id===0?56:94;
   if(t<.22)comet(c,p,t/.22,R*.18,sx,sy,0,0,seed);
   if(t>.19){
    const q=(t-.19)/.81;
    if(id===1)fireblast(c,e,q);else flare(c,p,q,R,seed,true);
   }
   break
  }
  case 2:case 3:
   lightning(c,sx,sy,0,0,t,p,seed);spray(c,p,t,39,24,seed);pulse(c,0,8,t,27,p);break;
  case 4:
   gate(c,t,p,38,role==='cast');
   spray(c,p,role==='cast'?1-t:t,47,18,seed,.25,.17);break;
  case 25:
   // Magic Arrow is drawn on the same flight samples as tower and creature shots.
   c.save();c.translate(sx,sy);seal(c,p,t,18,1);c.restore();break;
  case 29:
   for(let j=0;j<9;j++){
    const q=ramp(t,j*.064,.48+j*.064);
    if(q<=0||q>=1)continue;
    const angle=j*tau*.618,R=j===0?0:16+noise(j,seed)*37;
    const a=R*cos(angle),b=.78*R*sin(angle);
    comet(c,p,q*1.86,10,-112+a,-242+b,a,b,seed+j);
    if(q>.53){c.save();c.translate(a,b);flare(c,p,(q-.53)/.47,22,seed+j,true);c.restore()}
   }break;
  case 32:case 34:
   beam(c,sx,sy,0,0,t*1.64,p,id===32?4:6);
   if(t>.145){
    const q=ramp(t,.145,1);
    if(id===32)ice(c,q,34,p,seed);
    else{
     c.save();c.translate(0,-3);c.globalAlpha*=1-q;
     for(let j=0;j<6;j++){
      c.save();c.rotate(tau*j/6);c.translate(0,-q*38);c.rotate(.9*q);
      shape(c,'M0 0L-8-17L-3-22L12-21L8-11Z',linear(c,0,-22,0,-4,pale,bright,deep),lit,.7);
      c.restore()
     }
     c.restore();spray(c,p,q,35,23,seed)
    }
   }break;
  case 33:
   ice(c,t,45,p,seed,true);break;
  case 40:
   beam(c,sx,sy,0,0,t*1.26,p,4);status(c,e,t);break;
  case 43:case 44:case 45:case 46:elemental(c,id,p,t,seed,36);break;
  case 47:fissure(c,0,0,t,p,seed,51);upheaval(c,t,p,35,seed,12);break;
  default:status(c,e,t)
 }
 c.restore()
}
function flight(c,e,time){
 const {id,sx,sy,tx,ty,x,y,magical}=e;
 const dt=max(0,time-e.time);
 const theta=Math.atan2(ty-sy,tx-sx);
 const age=e.done?time-e.done:0;
 const a=1-ramp(age,12,134);
 const iceBolt=id===46||id===45;
 const arrow=id<0||id===1||id===2||id===23||id===24||id===29;
 const stone=id===17||id===18||id===38||id===-2;
 const hatchet=id===12||id===13;
 const druid=id===25||id===26,lich=id===54||id===55;
 const p=magical?themes.blood:druid?themes.leaf:lich?themes.pall:id===-3||iceBolt?themes.cloud:stone?themes.earth:themes.sun;
 const [bg,deep,bright,pale,lit]=p;
 c.save();
 if(magical){
  beam(c,sx,sy,tx,ty,dt/496,p,3);
 }else if(a>0){
  c.save();c.globalAlpha*=a;
  for(let j=1;j<e.h.length;j++){
   const pt=e.h[j],last=e.h[j-1],f=1-ramp(time-pt.t,0,112);
   if(f>0){
    strokeLine(c,last.x,last.y,pt.x,pt.y,1+3*f,bright+'4b');
    strokeLine(c,last.x,last.y,pt.x,pt.y,f,pale+'a2')
   }
  }
  c.translate(x,y);c.rotate(theta);
  if(stone){
   c.rotate(dt*.013);
   const z=id===-2?.64:id===38?.22:.44;
   c.scale(z,z);
   shape(c,motifs.rock,linear(c,-8,-14,8,16,pale,'#695341','#44312e','#1a1113'),'#180e18',1.7)
  }else if(hatchet){
   c.rotate(dt*.029);c.scale(.63,.63);
   shape(c,motifs.axe,linear(c,-12,-18,8,15,'#ffffff','#92a9ce','#744b23','#ffc156'),bg,1.9)
  }else if(iceBolt){
   lightning(c,-47,0,0,0,min(.7,dt/1000),p,92,false);glint(c,0,0,6,p)
  }else if(arrow){
   if(id===-3)glint(c,0,0,10,p);
   strokeLine(c,-23,0,0,0,2,bg);
   strokeLine(c,-23,0,0,0,.9,pale);
   shape(c,'M3 0L-4-3L-2 0L-4 3Z',lit,bg,.72);
   shape(c,'M-19 0L-23-3L-16-3L-12 0L-16 3L-23 3Z',id===-3?bright:'#fff0c4',bg,.64)
  }else{
   halo(c,0,0,19,bright,.93);ellipse(c,0,0,9,8,deep);
   if(lich){c.scale(.42,.42);shape(c,motifs.skull,pale)}
   else {glint(c,0,0,7,p);arc(c,0,0,8,.82,pale,dt*.01,dt*.01+4)}
  }
  c.restore()
 }
 if(e.done&&age>=0&&age<450){
  c.translate(tx,ty);
  const t=age/450;
  if(lich){
   pulse(c,0,0,t,49,p);haunt(c,t,p,4)
  }else if(stone){
   const r=id===-2?32:13;upheaval(c,t,p,r,88,9);pulse(c,0,0,t,r,p)
  }else{
   glint(c,0,0,(1-t)*(magical||id===-3?18:7),p);spray(c,p,t,22,15,61,.7,.24)
  }
 }
 c.restore()
}
function render(c,t,kind){
 if(!effects.length&&!flights.length)return;
 c.save();c.lineJoin='round';c.lineCap='round';
 c.beginPath();if(kind===4)c.rect(16,16,448,448);else c.rect(0,0,640,443);c.clip();
 for(let j=effects.length-1;j>=0;j--){
  const e=effects[j],q=max(0,t-e.time)/e.life;
  if(q>=1||!enabled()){effects.splice(j,1);continue}
  if(kind!==(castOnMap(e.id)?4:1))continue;
  if(e.world&&mapOrigin){e.x=16+32*(e.world[0]-mapOrigin[0]);e.y=16+32*(e.world[1]-mapOrigin[1])}
  effect(c,e,q)
 }
 for(let j=flights.length-1;j>=0;j--){
  const e=flights[j];
  if(t-e.last>(e.done?540:950)){flights.splice(j,1);continue}
  if(kind===1)flight(c,e,t)
 }
 c.restore()
}
function clear(){effects.length=0;flights.length=0}
return Object.freeze({name,icon,stamp:icon,ready,render,origin,clear,get active(){return !!(effects.length||flights.length)}});
};
})();
window.Sorcery=createSpellRenderer(window);
