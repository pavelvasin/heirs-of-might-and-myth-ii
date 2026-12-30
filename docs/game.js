// The renderer has no write access to engine state. Game events arrive from C++.
const Gold = window.Gold = (() => {
'use strict';
const $=id=>document.getElementById(id);
let flashTimer, playing=false, packReady, activeTown='knight', activeUnit=-1;
const stored=(k,d)=>{try{return localStorage.getItem('enroth.'+k)??d}catch{return d}};
const remember=(k,v)=>{try{localStorage.setItem('enroth.'+k,v)}catch{}};
const pref={hd:stored('retina2026','1')==='1', magic:stored('magic','1')==='1', intro:stored('intro','0')==='1', sw:stored('sw','0')==='1',menuMusic:stored('menuMusic','1')==='1'};
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(flashTimer);flashTimer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
function loading(s,f){$('status').textContent=s;$('rail').firstChild.style.width=100*f+'%'}
function fail(e){
 console.error('Gold',e);
 const s=tr("Unable to start the game. ",'Не удалось запустить игру. ')+(e?.message || e);
 if(playing){show('<h2>'+tr("Game interrupted",'Игра прервана')+'</h2><p id="problem"></p><button id="again">'+tr("Back to title",'В меню')+'</button>');$('problem').textContent=s;$('again').onclick=()=>location.reload()}
 else loading(s,0);
}
function bytes(s){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
 const b=atob(s),a=new Uint8Array(b.length);
 for(let i=0;i<a.length;i++)a[i]=b.charCodeAt(i);return a
}
function load(index,base64){
 packReady=(async()=>{
  const gzip=new Blob([bytes(base64)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=new Uint8Array(await new Response(gzip).arrayBuffer());
  const fs=Module.FS;
  for(const [path,offset,length] of index){
   const dir=path.slice(0,path.lastIndexOf('/'));
   fs.mkdirTree(dir);
   fs.writeFile(path,data.subarray(offset,offset+length),{canOwn:true});
  }
  return data.length;
 })()
}
function script(file){
 return new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='Data/'+file;
  s.onload=()=>{s.remove();resolve()};s.onerror=()=>reject(new Error(tr('Missing file '+file,'Файл '+file+' недоступен')));document.body.appendChild(s)
 })
}
async function init(){
 const fs=Module.FS;
 try{
  fs.mkdirTree('/storage');fs.mount(Module.IDBFS,{autoPersist:true},'/storage');
  await new Promise((ok,no)=>fs.syncfs(true,e=>e?no(e):ok()));
 }catch(e){console.warn('Storage disabled',e);toast(tr("Saves available for this session only",'Сохранения доступны только до выхода из игры'))}
 Object.assign(Module.ENV,{HOME:'/storage',XDG_CONFIG_HOME:'/storage/conf',XDG_DATA_HOME:'/storage/local',FHEROES2_DATA:'/game'});
 fs.mkdirTree('/storage/conf/fheroes2');fs.mkdirTree('/storage/local/fheroes2');
 fs.mkdirTree('/storage/.fheroes2');const cfg='/storage/.fheroes2/fheroes2.cfg';
 let orig;try{orig=fs.readFile(cfg,{encoding:'utf8'})}catch{}orig ||= 'music = external\nmusic volume = 5\nsound volume = 5\nauto resolve battles = off\nauto spell casting = off';
 const keep=orig.split('\n').filter(x=>!/^\s*(videomode|first time game run|fullscreen|lang)\s*=/.test(x));
 keep.push('videomode = 960x600:960x600','first time game run = off','fullscreen = off','lang = '+(English?'':'ru'));
 fs.writeFile(cfg,keep.join('\n')+'\n');
 fs.writeFile('/fheroes2.cfg',keep.join('\n')+'\n');
 const total=Gold.parts.reduce((n,p)=>n+p[1],0);
 let done=0;
 for(const [name,size] of Gold.parts){
  packReady=null;await script(name);
  if(await packReady!==size)throw Error(tr('Invalid data — ','Данные повреждены — ')+name);
  done+=size;loading(tr('Enroth','Энрот')+'  ·  '+Math.round(done*100/total)+' %',done/total);
 }
 for(const key of ['data','music','anim']) {try {fs.symlink('/game/'+key,'/'+key)}catch(e){console.warn('alias',key,e.message)}}
 await Promise.all([Actors.ready]);
 $('play').disabled=false;loading(tr("97 scenarios   \u00b7   6 campaigns",'97 сценариев   ·   6 кампаний'),1);
 window.__amberReady=true
}
function file(path){return Module.FS.readFile(path.replace('/game/MUSIC/','/game/music/'))}
function begin(){
 if(playing||!window.__amberReady)return;
 playing=true;window.goldIntro=pref.intro;
 if(pref.sw)for(let n=5;n<=10;n++){
  const name='Track'+String(n).padStart(2,'0')+'.ogg';
  Module.FS.writeFile('/game/music/'+name,file('/sw/'+name));
 }
 Score.scene('off');$('title').hidden=$('corner').hidden=true;
 document.body.classList.add('play');$('stage').hidden=false;
 $('canvas').focus();window.View?.fit();update();
 try{Module.callMain([])}catch(e){fail(e)}
}
async function full(){
 const mac=window.webkit?.messageHandlers?.fullscreen;
 if(mac){mac.postMessage(1);return}
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
 }catch{toast(tr("Use your browser\u2019s full-screen command",'Разверните окно браузера на весь экран'))}
}
function show(html){
 const panel=$('scroll');panel.querySelector('article').innerHTML=html;
 if(!panel.open)panel.showModal();
}
function settings(){
 show('<h2>'+tr("Settings",'Настройки')+'</h2>'+[
  ['hd',tr("Retina",'Ретина'),tr("Redrawn world, formations and interface. Disable for the reference view.",'Новые рисунки мира, отрядов и интерфейса. Отключите для сравнения с оригиналом.')],
  ['magic',tr("Spell light",'Сияние заклинаний'),tr("Particle effects and flashes in battle.",'Частицы и вспышки над полем боя.')],
  ['sw',tr("The Succession Wars town themes",'Темы замков из «Войн за наследство»'),tr("Off selects the opera from The Price of Loyalty.",'При выключении звучит опера из «Цены верности».')],
  ['intro',tr("Play the opening movie",'Показать заставку'),tr("Press Esc to skip the movie.",'Заставку можно прервать клавишей Esc.')],
  ['menuMusic',tr("Title music",'Музыка главного меню'),tr("Adjust game audio in the in-game options.",'Звук самой игры меняется в её настройках.')]
 ].map(([k,title,desc])=>'<label><input type="checkbox" data-k="'+k+'" '+(pref[k]?'checked':'')+'>'+title+'<small>'+desc+'</small></label>').join('')+'<button id="accept">'+tr("Done",'Готово')+'</button>');
 $('scroll').querySelectorAll('input').forEach(b=>b.onchange=()=>toggle(b.dataset.k,b.checked));
 $('accept').onclick=()=>$('scroll').close()
}
function update(){
 Score.setVolume(pref.menuMusic?.7:0);
 $('sound').textContent=pref.menuMusic?'♫':'♩';
 $('sound').style.opacity=pref.menuMusic?'1':'.58';
 document.querySelector('[data-act=display]').innerText=pref.hd?'HD':'1×';
 window.View?.style(pref.hd)
}
function toggle(k,v=!pref[k]){pref[k]=v;remember(k==='hd'?'retina2026':k,+v);update()}
function guide(){if(English)return show('<h2>Field guide</h2><p><kbd>N</kbd> New game &nbsp; <kbd>L</kbd> Load game<br><kbd>S</kbd> Save &nbsp; <kbd>E</kbd> End turn</p><p><kbd>H</kbd> Next hero<br><kbd>T</kbd> Next town<br><kbd>Enter</kbd> Open selected hero or town<br><kbd>C</kbd> Cast a spell<br><kbd>I</kbd> Scenario information</p><small>Hold the right mouse button for details. On a trackpad, press with two fingers. Save from the in-game menu. Each browser and the Mac application keep separate saves.</small>');show('<h2>Путеводитель</h2><p><kbd>N</kbd> — новая игра &nbsp; <kbd>L</kbd> — загрузить<br><kbd>S</kbd> — сохранить &nbsp; <kbd>E</kbd> — завершить ход</p><p><kbd>H</kbd> — следующий герой<br><kbd>T</kbd> — следующий город<br><kbd>Enter</kbd> — открыть героя или город<br><kbd>C</kbd> — книга заклинаний<br><kbd>I</kbd> — условия победы</p><small>Удерживайте правую кнопку для справки. На трекпаде нажмите двумя пальцами. Оригинальные сценарии и ролики на английском. Для горячих клавиш выберите латинскую раскладку.</small><p><small>Сохраняйтесь в меню игры. Сохранения хранятся отдельно для Mac и каждого браузера.</small></p>')}
function home(){
 show('<h2>'+tr("Return to the title screen?",'Вернуться к обложке?')+'</h2><p>'+tr("Unsaved progress will be lost. Press S on the adventure map to save first.",'Несохранённый ход будет потерян. Нажмите S на карте приключений, чтобы сохранить игру.')+'</p><button id="cancel">'+tr("Stay",'Остаться')+'</button> <button id="leave">'+tr("Leave",'Выйти')+'</button>');
 $('cancel').onclick=()=>$('scroll').close();$('leave').onclick=()=>Module.FS.syncfs(false,()=>location.reload())
}
function realms(){window.Realms?.setVolume?.(pref.menuMusic?.75:0);window.Realms?.open(activeTown,playing)}
function beast(){window.Bestiary?.open(Math.max(0,activeUnit))}
const actions={expand:full,guide,home,town:realms,beast,display:()=>{toggle('hd');toast(pref.hd?tr("Retina",'Ретина'):tr("Original graphics",'Исходная графика'))}};
document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{actions[b.dataset.act]();if(!$('scroll').open&&!overlay())$('canvas').focus()});
$('scroll').querySelector('button').onclick=()=>$('scroll').close();
$('scroll').onclose=()=>{if(playing)$('canvas').focus()};
$('maps').onclick=()=>Atlas.open();$('settings').onclick=settings;
$('gallery').onclick=realms;$('beasts').onclick=beast;$('unit').onclick=beast;
$('sound').onclick=()=>{toggle('menuMusic');toast(pref.menuMusic?tr("Music on",'Музыка включена'):tr("Title music off",'Музыка меню выключена'))};
$('play').onclick=begin;$('full').onclick=full;
const overlay=()=>window.Grimoire?.isOpen||$('scroll').open||window.Realms?.isOpen||window.Bestiary?.isOpen||window.Atlas?.isOpen;
for(const ev of ['keydown','pointerdown'])addEventListener(ev,()=>Score.unlock(),{capture:true,once:true});
addEventListener('keydown',e=>{
 if(!playing&&!overlay()&&e.key==='Enter'&&e.target===document.body)begin();
 if(playing&&e.key==='F4'&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();full()}
},true);
$('canvas').oncontextmenu=e=>e.preventDefault();
update();
return{init,fail,file,bytes,load,pref,ended(){Module.FS.syncfs(false,()=>location.reload())},get playing(){return playing},get unit(){return activeUnit}};
})();
var Module={preRun:[()=>Object.assign(Module.ENV,{HOME:'/storage',XDG_CONFIG_HOME:'/storage/conf',XDG_DATA_HOME:'/storage/local',FHEROES2_DATA:'/game'})],canvas:document.getElementById('canvas'),noInitialRun:true,
 print:console.log,printErr:console.warn,onRuntimeInitialized(){Gold.init().catch(Gold.fail)},onAbort:Gold.fail};
