// Use a disposable adventure map page. This exercises drawing and teardown
// from synthetic engine callbacks. It does not check C++ input dispatch.
const assert=require('node:assert/strict')
module.exports=async function exercisePanels(p,shot=async()=>{}){
await p.evaluate(async()=>{
 await HeirsPanels.ready;
 const I=HeirsInk,show=I.display;I.display=()=>{};
 window.restoreRenderer=()=>{I.display=show;delete window.renderMock;delete window.restoreRenderer};
 const a=new Uint8Array(690000),p=11;
 let offset=600000,serial=22;
 const enc=t=>{
  const b=new TextEncoder().encode(t),v=offset;
  a.set(b,v);offset+=b.length+1;return v
 },draw=()=>show(a,p,960,600),clear=()=>{if(I.inspecting)I.unit();I.release(111);I.release(110);a.fill(++serial,p,p+960*600);draw()};
 const ctrl=(k,x,y,w=96,h=25,on=1)=>I.control(a,p,x,y,w,h,k,on,0)
 const panel=(...args)=>I.panel(a,p,...args,110)
 const ru=!window.English;
 window.renderMock=async n=>{
  clear();
  if(n==='file'||n==='cancel'){
   panel(243,182,474,236,1)
   for(let i=0;i<6;i++)ctrl(16+i,291+i%3*134,213+Math.floor(i/3)*76,111,55)
   ctrl(0,432,366)
   if(n==='cancel'){I.panel(a,p,319,185,306,211,2,111);ctrl(6,371,325);ctrl(7,494,325)}
  }else if(n==='load'){
   panel(661,8,211,461,1);for(let i=0;i<3;i++)ctrl(32+i,704,47+i*66,124,55,i!==1);
   ctrl(37,704,374,124,55)
  }else if(['new','hotseat','players','campaign'].includes(n)){
   panel(661,8,211,461,1)
   const select=(k,i)=>ctrl(k,704,47+i*66,124,55)
   for(let i=0;i<5;i++)select(32+i,i)
   select(37,5)
   if(n==='campaign'){select(44,0);select(45,1)}
   else if(n!=='new'){
    select(38,0)
    if(n==='players')for(let i=0;i<5;i++)select(39+i,i)
   }
  }else if(n==='plague'){
   I.almanac(a,enc(ru?'Новый месяц!':'New Month!'),enc(ru?'Астрологи объявили месяц Чумы.\n\nЧисленность всех существ сократилась вдвое.':'Astrologers proclaim the Month of the Plague.\n\nAll populations are halved.'),27,-1)
   panel(319,155,306,272,2);ctrl(1,432,356,95,25)
  }else if(n==='troop'){
   I.almanac(a,enc(ru?'Новая неделя!':'New Week!'),enc(ru?'Астрологи объявили неделю Мечников.\n\nПрирост мечников +5.':'Astrologers proclaim the Week of the Swordsmen.\n\nSwordsmen growth +5.'),26,5)
   panel(319,109,306,364,2);I.glyph(a,p,441,309,78,75,enc('unit'),5,0,0)
   ctrl(1,432,405,95,25)
  }else if(n==='week'||n==='rabbit'){
   I.almanac(a,enc(ru?'Новая неделя!':'New Week!'),enc(ru?'Астрологи объявили неделю '+(n==='week'?'Ежа':'Кролика')+'.\n\nВо всех жилищах выросло население.':'Astrologers proclaim the Week of the '+(n==='week'?'Hedgehog':'Rabbit')+'.\n\nAll dwellings increase population.'),n==='week'?14:2,-1)
   panel(319,155,306,272,2);ctrl(1,432,356,95,25)
  }else if(n==='level'||n==='single'||n==='none'){
   I.promotion(a,enc(ru?'Амвросий':'Ambrose'),6,3,enc(ru?'Атака':'Attack Skill'),3,8)
   panel(319,111,306,360,2)
   const gl=(x,id,t,d,kind='secondary')=>I.glyph(a,p,x,314,80,70,enc(kind),id,enc(t),enc(d))
   if(n==='level'){
    gl(382,2,ru?'Стрельба':'Archery',ru?'Базовая':'Basic')
    gl(503,5,ru?'Дипломатия':'Diplomacy',ru?'Базовая':'Basic')
    ctrl(4,364,400);ctrl(4,500,400)
    const ext=I.heroButton(p,462,390,35,35,1,10,40,1,25,40)
    if(ext!==116)throw Error('No extended targets')
   }else{
    if(n==='single')gl(440,2,ru?'Стрельба':'Archery',ru?'Базовая':'Basic')
    else gl(440,0,'Attack Skill','+1','primary')
    ctrl(1,432,400)
   }
  }else if(n==='unit'||n==='effect'){
   const x=207,y=159,combat=n==='effect',id=5;
   I.unit(x,y,id,10,0,combat,1,combat);
   const line=(t,dx,dy)=>I.start(a,p,960,600,x+dx,y+dy,enc(t),new TextEncoder().encode(t).length,12)
   line(ru?'Мечники':'Swordsmen',93,34)
   const labels=ru?['Атака','Защита','Урон','Здоровье','Скорость','Боевой дух','Удача']:['Attack Skill','Defense Skill','Damage','Hit Points','Speed','Morale','Luck'];
   const values=['7','9','4–6','25',ru?'Средняя (4)':'Average (4)',ru?'Обычный':'Normal',ru?'Обычная':'Normal']
   for(const [i,label] of labels.entries()){line(label,314,39+i*16);line(':',400,39+i*16);line(values[i],406,39+i*16)}
   if(combat){
    for(let j=0;j<3;j++){I.unitEffect(x+335+j*42,y+183,32,32,[17,23,7][j]);line(String(4-j),367+42*j,209)}
   }
   I.unitPose(Sprites.units[id].seq[7]?.[0]??1);ctrl(8,x+405,y+221)
  }
  while(HeirsPanels.waiting)await new Promise(resolve=>setTimeout(resolve,16));
  draw();return [n,I.stats.errors,I.boxes.length,document.getElementById('lettering').hidden,I.inspecting,ru]
 }
})
try{
 for (const it of ['week','rabbit','plague','troop','level','single','none','file','cancel','load','new','hotseat','players','campaign','unit','effect','off']){
 const result=await p.evaluate(n=>renderMock(n),it)
 const [,errors,boxes,hidden,inspecting]=result
 assert.equal(errors,0,it)
 assert.equal(hidden,it==='off',it)
 assert.equal(inspecting,it==='unit'||it==='effect',it)
 assert.equal(boxes,it==='cancel'?2:inspecting||hidden?0:1,it)
 if(['new','hotseat','players','campaign'].includes(it)){
  const keys=await p.evaluate(()=>[...HeirsInk.boxes.at(-1).controls.keys()].sort((a,b)=>a-b))
  assert.deepEqual(keys,{new:[32,33,34,35,36,37],hotseat:[37,38],players:[37,39,40,41,42,43],campaign:[37,44,45]}[it])
 }
 await shot('-'+it)
 console.log(result)
}
}finally{await p.evaluate(()=>window.restoreRenderer())}
}
