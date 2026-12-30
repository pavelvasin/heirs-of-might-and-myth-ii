// Practice grimoire. A separate effect queue with no engine calls, map writes,
// gameplay timers or resource deductions. Reuses the live renderer.
window.Grimoire=(()=>{
 'use strict';
 const descriptions=[
 [
  "Causes a giant fireball to strike the selected area, damaging all nearby creatures.",
  "Огненный шар поражает цель и все соседние клетки."
 ],
 [
  "An improved version of fireball, fireblast affects two hexes around the center point of the spell, rather than one.",
  "Усиленный огненный шар. Поражает всех в радиусе двух клеток от центра взрыва."
 ],
 [
  "Causes a bolt of electrical energy to strike the selected creature.",
  "Разряд молнии бьёт по выбранному отряду."
 ],
 [
  "Causes a bolt of electrical energy to strike a selected creature, then strike the nearest creature with half damage, then strike the NEXT nearest creature with half again damage, and so on, until it becomes too weak to be harmful.  Warning:  This spell can hit your own creatures!",
  "Молния бьёт по выбранному отряду и перескакивает на ближайший. С каждым скачком урон падает вдвое, пока разряд не иссякнет. Берегитесь, молния может задеть и ваши войска!"
 ],
 [
  "Teleports the creature you select to any open position on the battlefield.",
  "Переносит выбранный отряд на любое свободное место поля боя."
 ],
 [
  "Removes all negative spells cast upon one of your units, and restores up to 5 HP per level of spell power.",
  "Снимает с отряда все вредные чары и восстанавливает до 5 единиц здоровья за каждое очко силы магии."
 ],
 [
  "Removes all negative spells cast upon your forces, and restores up to 5 HP per level of spell power, per creature.",
  "Снимает вредные чары со всей вашей армии и восстанавливает каждому до 5 единиц здоровья за очко силы магии."
 ],
 [
  "Resurrects creatures from a damaged or dead unit until end of combat.",
  "Возвращает павших воинов к жизни до конца боя, даже если погиб весь отряд."
 ],
 [
  "Resurrects creatures from a damaged or dead unit permanently.",
  "Навсегда возвращает павших воинов к жизни, даже если погиб весь отряд."
 ],
 [
  "Increases the speed of any creature by two.",
  "Повышает скорость выбранного отряда на 2."
 ],
 [
  "Increases the speed of all of your creatures by two.",
  "Повышает скорость всех ваших отрядов на 2."
 ],
 [
  "Slows target to half movement rate.",
  "Вдвое снижает скорость выбранного отряда."
 ],
 [
  "Slows all enemies to half movement rate.",
  "Вдвое снижает скорость всех вражеских отрядов."
 ],
 [
  "Clouds the affected creatures' eyes, preventing them from moving.",
  "Застилает глаза существ пеленой тьмы. Ослеплённый отряд не может двигаться."
 ],
 [
  "Causes the selected creatures to inflict maximum damage.",
  "Выбранный отряд наносит максимальный урон."
 ],
 [
  "Causes all of your units to inflict maximum damage.",
  "Все ваши отряды наносят максимальный урон."
 ],
 [
  "Magically increases the defense skill of the selected creatures.",
  "Повышает защиту выбранного отряда."
 ],
 [
  "Increases the defense skill of the targeted creatures.  This is an improved version of Stoneskin.",
  "Повышает защиту отряда сильнее, чем заклинание каменной кожи."
 ],
 [
  "Causes the selected creatures to inflict minimum damage.",
  "Выбранный отряд наносит минимальный урон."
 ],
 [
  "Causes all enemy troops to inflict minimum damage.",
  "Все вражеские отряды наносят минимальный урон."
 ],
 [
  "Damages all undead in the battle.",
  "Наносит урон всей нежити на поле боя."
 ],
 [
  "Damages all undead in the battle.  This is an improved version of Holy Word.",
  "Усиленное святое слово. Наносит урон всей нежити на поле боя."
 ],
 [
  "Prevents harmful magic against the selected creatures.",
  "Защищает отряд от вредоносных чар."
 ],
 [
  "Removes all magic spells from a single target.",
  "Снимает все заклинания с выбранной цели."
 ],
 [
  "Removes all magic spells from all creatures.",
  "Снимает все заклинания со всех отрядов."
 ],
 [
  "Causes a magic arrow to strike the selected target.",
  "Выпускает в выбранную цель волшебную стрелу."
 ],
 [
  "Causes a creature to attack its nearest neighbor.",
  "Заставляет отряд напасть на ближайшего соседа."
 ],
 [
  "Holy terror strikes the battlefield, causing severe damage to all creatures.",
  "Небесная кара обрушивается на поле боя и наносит огромный урон всем отрядам."
 ],
 [
  "Magical elements pour down on the battlefield, damaging all creatures.",
  "Разгул стихий наносит урон всем отрядам на поле боя."
 ],
 [
  "A rain of rocks strikes an area of the battlefield, damaging all nearby creatures.",
  "Каменный ливень обрушивается на выбранный участок поля боя и поражает все отряды вблизи."
 ],
 [
  "The targeted creatures are paralyzed, unable to move or retaliate.",
  "Лишает отряд способности двигаться и отвечать на удары."
 ],
 [
  "Brings a single enemy unit under your control for one combat round if its hits are less than 25 times the caster's spell power.",
  "На один раунд подчиняет вражеский отряд, если его здоровье меньше силы магии героя, умноженной на 25."
 ],
 [
  "Drains body heat from a single enemy unit.",
  "Вытягивает тепло из тел воинов одного вражеского отряда."
 ],
 [
  "Drains body heat from all units surrounding the center point, but not including the center point.",
  "Леденит всех вокруг выбранной клетки. Сама клетка в центре остаётся невредимой."
 ],
 [
  "Reduces the defense rating of an enemy unit by three.",
  "Снижает защиту вражеского отряда на 3."
 ],
 [
  "Damages all living (non-undead) units in the battle.",
  "Наносит урон всем живым существам на поле боя. Нежить невосприимчива."
 ],
 [
  "Damages all living (non-undead) units in the battle.  This spell is an improved version of Death Ripple.",
  "Усиленное дыхание смерти. Наносит урон всем живым существам, кроме нежити."
 ],
 [
  "Greatly increases a unit's attack skill vs. Dragons.",
  "Значительно повышает атаку отряда в бою с драконами."
 ],
 [
  "Increases a unit's attack skill.",
  "Повышает атаку выбранного отряда."
 ],
 [
  "'Resurrects' creatures from a damaged or dead undead unit permanently.",
  "Навсегда возвращает в строй павшую нежить, даже если уничтожен весь отряд."
 ],
 [
  "Creates an illusionary unit that duplicates one of your existing units.  This illusionary unit does the same damages as the original, but will vanish if it takes any damage.",
  "Создаёт точную копию вашего отряда. Она наносит такой же урон, но исчезает от любого повреждения."
 ],
 [
  "Halves damage received from ranged attacks for a single unit.",
  "Вдвое уменьшает урон от стрельбы по выбранному отряду."
 ],
 [
  "Halves damage received from ranged attacks for all of your units.",
  "Вдвое уменьшает урон от стрельбы по всем вашим отрядам."
 ],
 [
  "Summons Earth Elementals to fight for your army.",
  "Призывает на вашу сторону элементалей земли."
 ],
 [
  "Summons Air Elementals to fight for your army.",
  "Призывает на вашу сторону элементалей воздуха."
 ],
 [
  "Summons Fire Elementals to fight for your army.",
  "Призывает на вашу сторону элементалей огня."
 ],
 [
  "Summons Water Elementals to fight for your army.",
  "Призывает на вашу сторону элементалей воды."
 ],
 [
  "Damages castle walls.",
  "Разрушает стены замка."
 ],
 [
  "Causes all mines across the land to become visible.",
  "Открывает все шахты на карте."
 ],
 [
  "Causes all resources across the land to become visible.",
  "Показывает все ресурсы на карте."
 ],
 [
  "Causes all artifacts across the land to become visible.",
  "Показывает все артефакты на карте."
 ],
 [
  "Causes all towns and castles across the land to become visible.",
  "Показывает все города и замки."
 ],
 [
  "Causes all Heroes across the land to become visible.",
  "Показывает всех героев на карте."
 ],
 [
  "Causes the entire land to become visible.",
  "Открывает всю карту."
 ],
 [
  "Allows the caster to view detailed information on enemy Heroes.",
  "Позволяет изучить подробные сведения о вражеских героях."
 ],
 [
  "Summons the nearest unoccupied, friendly boat to an adjacent shore location.  A friendly boat is one which you just built or were the most recent player to occupy.",
  "Пригоняет к ближайшему берегу свободный корабль, который вы построили или которым пользовались последним. Из подходящих кораблей выбирается ближайший."
 ],
 [
  "Allows the caster to magically transport to a nearby location.",
  "Переносит героя в выбранное место неподалёку."
 ],
 [
  "Returns the caster to any town or castle currently owned.",
  "Переносит героя в принадлежащий вам город или замок."
 ],
 [
  "Returns the hero to the town or castle of choice, provided it is controlled by you.",
  "Переносит героя в выбранный вами город или замок под вашим контролем."
 ],
 [
  "Visions predicts the likely outcome of an encounter with a neutral army camp.",
  "Предсказывает вероятный исход встречи с нейтральной армией."
 ],
 [
  "Haunts a mine you control with Ghosts.  This mine stops producing resources.  (If I can't keep it, nobody will!)",
  "Заселяет вашу шахту призраками. Добыча прекращается. Не достанется мне, так пусть не достанется никому!"
 ],
 [
  "Sets Earth Elementals to guard a mine against enemy armies.",
  "Элементали земли встают на защиту шахты от вражеских армий."
 ],
 [
  "Sets Air Elementals to guard a mine against enemy armies.",
  "Элементали воздуха встают на защиту шахты от вражеских армий."
 ],
 [
  "Sets Fire Elementals to guard a mine against enemy armies.",
  "Элементали огня встают на защиту шахты от вражеских армий."
 ],
 [
  "Sets Water Elementals to guard a mine against enemy armies.",
  "Элементали воды встают на защиту шахты от вражеских армий."
 ]
];
 const catalog=[...Array(65).keys(),101,102],solo=!!document.querySelector('[data-grimoire]');
 const menu=document.getElementById('incantations'),host={},fx=createSpellRenderer(host),L=(a,b)=>window.English?a:b;
 const sheet=document.createElement('dialog');sheet.id='grimoire';
 document.body.append(sheet);
 const folder=new URL('art/',document.currentScript.src);
 let index=3,canvas,c,heading,copy,counter,controls,list,back,started=-10000,frame,paused=false;
 const scenes=['field','lava','snow','swamp','sea'],images=[];
 function scene(index){
  if(!images[index]){
   const im=HeirsMedia.picture();im.src=new URL(scenes[index]+'.webp',folder);
   images[index]=im
  }
  return images[index]
 }
 const css=document.createElement('style');
 css.textContent=`
 #grimoire{border:1px solid #b6995a;padding:0;box-shadow:0 2px 48px #000c;width:min(95vw,1660px);height:min(91vh,1050px);max-width:none;max-height:none;background:radial-gradient(ellipse at 35% -23%,#264f67 0%,#101e31 52%,#050b14 85%);color:#f9e9c9;box-sizing:border-box;margin:auto;font:18px Georgia,serif;overflow:auto}
 #grimoire::backdrop{background:#020713df;backdrop-filter:blur(8px)}
 #grimoire *{box-sizing:border-box}
 #grimoire button{font:inherit;background:#17293c;color:#efd8aa;border:1px solid #967947;cursor:pointer;border-radius:5px;min-width:38px;padding:.4em .8em}
 #grimoire button:hover,#grimoire button:focus-visible{border-color:#ffe6a6;background:#29435c}
 #grimoire header{display:flex;align-items:center;padding:1.8vh 2.4vw;gap:.8em;border-bottom:1px solid #bda16e77}
 #grimoire strong{font-weight:400;font-size:clamp(19px,3.6vh,42px);color:#ffdf9c;margin-right:auto}
 #grimoire main{position:static;display:grid;height:calc(100% - 9vh - 12px);grid-template-columns:minmax(280px,30%) 1fr;gap:2vw;padding:2vh 2.25vw 2vh 1vw}
 #grimoire nav{overflow:auto;scrollbar-color:#b5925b transparent;align-content:start;display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding-right:.8vw}
 #grimoire nav button{padding:0;border-color:transparent;background-color:transparent;aspect-ratio:1}
 #grimoire nav button:hover,#grimoire nav button[aria-pressed=true]{background-color:#8060315c;border-color:#c6a45d}
 #grimoire nav canvas{display:block;width:100%}
 #grimoire article{display:flex;flex-direction:column;align-items:center;min-height:0}
 #grimoire article canvas{display:block;max-width:100%;min-height:0;flex:1;object-fit:contain}
 #grimoire h2{font-size:clamp(20px,3.5vh,40px);margin:1.6vh auto .5vh;font-weight:400;color:#f9d48c}
 #grimoire p{font:clamp(14px,2vh,23px)/1.26 Georgia,serif;text-align:center;margin:.7vh auto 1.8vh;height:3.9em;overflow:auto;max-width:850px}
 #grimoire small{color:#efc678;letter-spacing:.12em}
 #grimoire footer{display:flex;gap:10px}
 @media(max-width:810px){#grimoire main{grid-template-columns:160px 1fr}#grimoire nav{grid-template-columns:repeat(2,1fr)}#grimoire{font-size:14px}#grimoire p{max-height:98px;overflow:auto}}
 `;
 document.head.append(css);
 function cue(t){
  started=t;fx.clear();const id=catalog[index];
  if(id>=48&&id<=64){host.GoldJourney(id,11,12,4,5,0);return}
  host.GoldSpell(id,430,285,0,134,214);
  if(id===3){
   host.GoldSpellTarget(id,460,172,0,125,243);
   host.GoldSpellTarget(id,370,282,0,460,172);
   host.GoldSpellTarget(id,506,358,0,370,282)
  }else if([6,10,12,15,19,24,42].includes(id)){
   for(const [x,y] of [[460,172],[370,282],[506,358]])host.GoldSpellTarget(id,x,y,0,125,243)
  }else if([4,21,35,36,40,43,44,45,46,47].includes(id))host.GoldSpellTarget(id,430,285,0,134,214)
 }
 function update(n){
  index=(n+catalog.length)%catalog.length;const id=catalog[index];
  heading.textContent=fx.name(id);
  copy.textContent=descriptions[id]?.[window.English?0:1]||L('Creature ability','Особая способность существа');
  counter.textContent=(index+1)+' / '+catalog.length;
  [...list.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index?'true':'false'));
  list.children[index].scrollIntoView({block:'nearest'});
  back=scene(id>=48&&id<=64?4:[0,1,27,29].includes(id)?1:[30,31,32].includes(id)?2:[18,19,26,35].includes(id)?3:0);
  cue(performance.now());draw(started+310)
 }
 function figure(id,x,y,w,h,t,flip){
  const seq=Sprites.units[id].seq[8]||[];
  Actors.fit(c,id,seq[Math.floor(t/165)%(seq.length+15)]??1,x,y-h*.44,w,h,flip)
 }
 function draw(t){
  const id=catalog[index],map=id>=48&&id<=64;
  if(!paused&&t-started>(id===3||id===2?1070:1850))cue(t);
  c.setTransform(3,0,0,3,0,0);c.fillStyle='#102333';c.fillRect(0,0,640,410);
  if(back.complete&&back.naturalWidth){
   const s=Math.max(640/back.width,410/back.height),w=s*back.width,h=s*back.height;
   c.drawImage(back,(640-w)/2,(410-h)/2,w,h)
  }
  const g=c.createLinearGradient(0,0,0,410);g.addColorStop(0,'#09163834');g.addColorStop(.6,'#0b122961');g.addColorStop(1,'#030820a8');
  c.fillStyle=g;c.fillRect(0,0,640,410);c.save();
  if(map){
   c.translate(80,-22);figure(36,240,262,202,154,t,false);fx.render(c,t,4)
  }else{
   figure(44,125,277,126,135,t,false);
   if(id===3||[6,10,12,15,19,24,42].includes(id)){
    figure(37,460,172,182,126,t,true);
    figure(33,370,282,108,127,t,true);
    figure(31,506,358,170,137,t,true)
   }else figure([43,44,45,46].includes(id)?id+19:id%2?28:36,430,288,242,177,t,true);
   fx.render(c,t,1)
  }
  c.restore();c.strokeStyle='#e6c087c0';c.lineWidth=1;c.strokeRect(4,4,632,402)
 }
 function loop(t){if(!sheet.open)return;if(!paused)draw(t);frame=requestAnimationFrame(loop)}
 function construct(){
  sheet.innerHTML='<header><strong></strong><small></small><button></button></header><main><nav></nav><article><canvas width="1920" height="1230"></canvas><h2></h2><p></p><footer><button>‹</button><button></button><button>›</button></footer></article></main>';
  sheet.querySelector('strong').textContent=L('The Grimoire','Гримуар');
  const backButton=sheet.querySelector('header button');
  backButton.textContent=solo?L('Русский','English'):L('Close','Закрыть');
  backButton.onclick=()=>{if(solo){window.English=!window.English;construct()}else sheet.close()};
  list=sheet.querySelector('nav');canvas=sheet.querySelector('article canvas');c=canvas.getContext('2d');
  heading=sheet.querySelector('h2');copy=sheet.querySelector('p');counter=sheet.querySelector('small');
  controls=[...sheet.querySelectorAll('footer button')];
  controls[0].onclick=()=>update(index-1);controls[2].onclick=()=>update(index+1);
  const caption=()=>controls[1].textContent=paused?L('Play','Пуск'):L('Pause','Пауза');
  controls[1].onclick=()=>{paused=!paused;if(!paused)cue(performance.now());caption()};caption();
  catalog.forEach((id,i)=>{
   const b=document.createElement('button'),im=document.createElement('canvas');im.height=im.width=164;
   const drawIcon=()=>fx.icon(im.getContext('2d'),id,82,82,73);
   if(!drawIcon())fx.ready.then(()=>{if(im.isConnected&&im.width>1)drawIcon()});
   b.title=fx.name(id);b.setAttribute('aria-label',b.title);b.append(im);list.append(b);b.onclick=()=>update(i)
  });
  update(index)
 }
 sheet.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();update(index+(e.key==='ArrowRight'?1:-1))}
  e.stopPropagation()
 },true);
 sheet.oncancel=e=>{if(solo)e.preventDefault()};
 sheet.onclose=()=>{
  if(sheet.open)return;
  cancelAnimationFrame(frame);fx.clear();
  for(const im of sheet.querySelectorAll('canvas'))im.width=im.height=1;
  sheet.replaceChildren();
  canvas=c=heading=copy=counter=controls=list=back=null;images.length=0;
  if(window.Gold?.playing)document.getElementById('canvas').focus()
 };
 function open(){if(sheet.open)return;paused=false;sheet.showModal();construct();frame=requestAnimationFrame(loop)}
 if(menu){menu.textContent=L('Grimoire','Гримуар');menu.onclick=open}
 if(solo)Actors.ready.then(open);
 return {open,get isOpen(){return sheet.open}}
})();
