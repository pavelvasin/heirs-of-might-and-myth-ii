// The renderer has no write access to engine state. Game events arrive from C++.
const Gold = window.Gold = (() => {
'use strict';
const $=id=>document.getElementById(id);
let persistent=false,flashTimer, playing=false, activeTown='knight', activeUnit=-1;
const stored=(k,d)=>{try{return localStorage.getItem('enroth.'+k)??d}catch{return d}};
const remember=(k,v)=>{try{localStorage.setItem('enroth.'+k,v)}catch{}};
const pref={hd:true, magic:stored('magic','1')==='1', intro:stored('intro','0')==='1', sw:stored('sw','0')==='1',
 menuMusic:stored('menuMusic','1')==='1'};
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(flashTimer);flashTimer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
function loading(s,f){$('status').textContent=s;$('rail').firstChild.style.width=100*f+'%'}
function fail(e){
 window.HeirsStats?.event('error');
 window.Chancery?.arrived?.();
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
 const source=document.currentScript;
 source.unpacked=(async()=>{
  const gzip=new Blob([bytes(base64)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=new Uint8Array(await new Response(gzip).arrayBuffer());
  const fs=Module.FS;
  for(const [path,offset,length] of index){
   const dir=path.slice(0,path.lastIndexOf('/'));
   fs.mkdirTree(dir);
   fs.writeFile(path,data.subarray(offset,offset+length),{canOwn:true});
  }
  return data.length;
 })();
 source.unpacked.catch(()=>{})
}
async function init(){
 const fs=Module.FS;
 try{
  fs.mkdirTree('/storage');fs.mount(Module.IDBFS,{autoPersist:true},'/storage');
  await new Promise((ok,no)=>fs.syncfs(true,e=>e?no(e):ok()));
  persistent=true;
 }catch(e){console.warn('Storage disabled',e);toast(tr("Saves available for this session only",'Сохранения доступны только до выхода из игры'))}
 Object.assign(Module.ENV,{HOME:'/storage',XDG_CONFIG_HOME:'/storage/conf',XDG_DATA_HOME:'/storage/local',FHEROES2_DATA:'/game'});
 fs.mkdirTree('/storage/conf/fheroes2');fs.mkdirTree('/storage/local/fheroes2');
 fs.mkdirTree('/storage/.fheroes2');const cfg='/storage/.fheroes2/fheroes2.cfg';
 let orig;try{orig=fs.readFile(cfg,{encoding:'utf8'})}catch{}orig ||= 'music = external\nmusic volume = 5\nsound volume = 5\nauto resolve battles = off\nauto spell casting = off';
 const keep=orig.split('\n').filter(x=>!/^\s*(videomode|first time game run|fullscreen|lang)\s*=/.test(x));
 // Migrate the old default once. A subsequent speed picked in Options wins.
 const speed=keep.findIndex(line=>/^\s*heroes speed\s*=/.test(line));
 if(speed<0)keep.push('heroes speed = 9');
 else if(stored('ride-v2','')!=='1'&&/\=\s*5\s*$/.test(keep[speed]))keep[speed]='heroes speed = 9';
 remember('ride-v2','1');
 keep.push('videomode = 960x600:960x600','first time game run = off','fullscreen = off','lang = '+(English?'':'ru'));
 fs.writeFile(cfg,keep.join('\n')+'\n');
 fs.writeFile('/fheroes2.cfg',keep.join('\n')+'\n');
 // An engine that can wait for a movie gets it on request. An older build needs all of them now.
 fs.mkdirTree('/game/anim');
 window.HeirsMusic?.init();
 const parts=Gold.parts.filter(([name])=>!(Module.reels&&Gold.reels?.[name]));
 const total=parts.reduce((n,p)=>n+p[1],0);
 let done=0;
 await HeirsMedia.each(parts,3,async([name,size])=>{
  await HeirsMedia.volume(name,size);
  done+=size;loading(tr('Enroth','Энрот')+'  ·  '+Math.round(done*100/total)+' %',done/total);
 });
 for(const key of ['data','music','anim']) {try {fs.symlink('/game/'+key,'/'+key)}catch(e){console.warn('alias',key,e.message)}}
 await Promise.all([Actors.ready,window.HeirsTreasury?.ready,window.HeirsMap?.ready,window.HeirsPanels?.ready,window.Sorcery?.ready]);
 $('play').disabled=false;loading(tr("97 scenarios   \u00b7   6 campaigns",'97 сценариев   ·   6 кампаний'),1);
 window.__amberReady=true;release();window.HeirsStats?.event('ready');
 if(window.HeirsSaves)$('saves').disabled=false
}
// Decoded copies live in WebAssembly and in the file system now.
function release(){
 Module.wasmBinary=null;window.wasmBinary=null;Module.getPreloadedPackage=null;
 for(const el of document.querySelectorAll('script[src*="Data/wasm.js"],script[src*="Data/data.js"]'))el.remove()
}
function file(path){if(/\.ogg$/i.test(path))return HeirsMusic.preview(path);return Module.FS.readFile(path)}
function begin(){
 if(playing||!window.__amberReady)return;
 window.HeirsStats?.event('enter');
 playing=true;window.goldIntro=pref.intro;
 HeirsMusic.begin(pref.sw);
 if(!pref.intro)window.Chancery?.arrive?.('Heirs of Might & Myth II');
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
// Only the online edition offers statistics. Keep the preference separate
// from exported saves and from settings that affect the game engine.
const privacy=$('statsPrivacy');
function privacyState(){
 const stats=window.HeirsStats;
 privacy.hidden=!stats?.available;
 privacy.textContent=stats?.enabled?tr('Statistics on · Manage','Статистика включена · Настроить'):tr('Statistics off · Manage','Статистика отключена · Настроить');
 const input=$('scroll').querySelector('#shareStats');
 if(input)input.checked=!!stats?.enabled
}
function statOption(){
 return window.HeirsStats?.available?
  '<label><input id="shareStats" type="checkbox">'+tr('Share game statistics','Передавать статистику игры')+
  '<small>'+tr('We count visits, game actions, maps and active time using a random browser ID for up to 30 days. Turning this off stops collection and clears the ID. Saves and names stay on your device.',
  'Для подсчёта визитов, действий, карт и времени игры используется случайный код браузера сроком до 30 дней. Отключение останавливает сбор и удаляет код. Имена и сохранения остаются на устройстве.')+'</small></label>':''
}
function wirePrivacy(){
 const input=$('scroll').querySelector('#shareStats');
 if(input)input.onchange=()=>{window.HeirsStats.setEnabled(input.checked);privacyState()};
 privacyState()
}
privacy.onclick=()=>{
 show('<h2>'+tr('Game statistics','Статистика игры')+'</h2>'+statOption()+'<button id="accept">'+tr('Done','Готово')+'</button>');
 wirePrivacy();$('accept').onclick=()=>$('scroll').close()
};
addEventListener('heirsstatschange',privacyState);
privacyState();
function settings(){
 show('<h2>'+tr("Settings",'Настройки')+'</h2>'+[

  ['magic',tr("Spell light",'Сияние заклинаний'),tr("Particle effects and flashes in battle.",'Частицы и вспышки над полем боя.')],
  ['sw',tr("The Succession Wars town themes",'Темы замков из «Войн за наследство»'),tr("Choose the alternate arrangement for each of the six towns.",'Включает вторую аранжировку для каждого из шести городов.')],
  ['intro',tr("Play the opening movie",'Показать заставку'),tr("Press Esc to skip the movie.",'Заставку можно прервать клавишей Esc.')],
  ['menuMusic',tr("Title music",'Музыка главного меню'),tr("Adjust game audio in the in-game options.",'Звук самой игры меняется в её настройках.')]
 ].map(([k,title,desc])=>'<label><input type="checkbox" data-k="'+k+'" '+(pref[k]?'checked':'')+'>'+title+'<small>'+desc+'</small></label>').join('')+statOption()+'<button id="accept">'+tr("Done",'Готово')+'</button>');
 $('scroll').querySelectorAll('input[data-k]').forEach(b=>b.onchange=()=>toggle(b.dataset.k,b.checked));
 wirePrivacy();
 $('accept').onclick=()=>$('scroll').close()
}
function update(){
 Score.setVolume(pref.menuMusic?.7:0);
 $('sound').textContent=pref.menuMusic?'♫':'♩';
 $('sound').style.opacity=pref.menuMusic?'1':'.58';
 document.querySelector('[data-act=display]').innerText='±';
 window.View?.style(pref.hd)
}
function toggle(k,v=!pref[k]){pref[k]=v;remember(k==='hd'?'retina2026':k,+v);update()}
function guide(){if(English)return show('<h2>Field guide</h2><p><kbd>N</kbd> New game &nbsp; <kbd>L</kbd> Load game<br><kbd>S</kbd> Save &nbsp; <kbd>E</kbd> End turn</p><p><kbd>H</kbd> Next hero<br><kbd>T</kbd> Next town<br><kbd>Enter</kbd> Open selected hero or town<br><kbd>C</kbd> Cast a spell<br><kbd>I</kbd> Scenario information</p><small>Hold the right mouse button for details. On a trackpad, press with two fingers. Save from the in-game menu. Each browser and the Mac application keep separate saves.</small>');show('<h2>Путеводитель</h2><p><kbd>N</kbd> — новая игра &nbsp; <kbd>L</kbd> — загрузить<br><kbd>S</kbd> — сохранить &nbsp; <kbd>E</kbd> — завершить ход</p><p><kbd>H</kbd> — следующий герой<br><kbd>T</kbd> — следующий город<br><kbd>Enter</kbd> — открыть героя или город<br><kbd>C</kbd> — книга заклинаний<br><kbd>I</kbd> — условия победы</p><small>Удерживайте правую кнопку для справки. На трекпаде нажмите двумя пальцами. Оригинальные сценарии и ролики на английском. Для горячих клавиш выберите латинскую раскладку.</small><p><small>Сохраняйтесь в меню игры. Сохранения хранятся отдельно для Mac и каждого браузера.</small></p>')}
async function sync(){
 if(!persistent)return;
 // Wait for the IDBFS auto-persist queue before requesting a confirmed flush.
 const fs=Module.FS,mount=fs.lookupPath('/storage').node.mount;
 const start=performance.now();
 while(mount.idbPersistState){
  if(performance.now()-start>15000)throw Error('Storage timeout');
  await new Promise(done=>setTimeout(done,25))
 }
 await new Promise((resolve,reject)=>fs.syncfs(false,e=>e?reject(e):resolve()))
}
function ended(){
 sync().then(()=>location.reload(),()=>{
  show('<h2>'+tr('Unable to save changes','Ошибка записи')+'</h2><p>'+tr('Check available storage. You can download a copy before leaving.','Проверьте свободное место. Можно скачать копию перед выходом.')+'</p><button id="backup">'+tr('Download saves','Скачать сохранения')+'</button> <button id="retry">'+tr('Retry','Повторить')+'</button>');
  $('backup').onclick=()=>HeirsSaves.open();$('retry').onclick=ended
 })
}
function home(){
 show('<h2>'+tr("Return to the title screen?",'Вернуться к обложке?')+'</h2><p>'+tr("Unsaved progress will be lost. Press S on the adventure map to save first.",'Несохранённый ход будет потерян. Нажмите S на карте приключений, чтобы сохранить игру.')+'</p><button id="cancel">'+tr("Stay",'Остаться')+'</button> <button id="leave">'+tr("Leave",'Выйти')+'</button>');
 $('cancel').onclick=()=>$('scroll').close();$('leave').onclick=ended
}
function realms(){window.Realms?.setVolume?.(pref.menuMusic?.75:0);window.Realms?.open(activeTown,playing)}
function beast(){window.Bestiary?.open(Math.max(0,activeUnit))}
const actions={expand:full,guide,home,town:realms,beast,display:()=>toast(tr('Map zoom   +   −     Reset   0','Масштаб карты   +   −     Сброс   0'))};
document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{actions[b.dataset.act]();if(!$('scroll').open&&!overlay())$('canvas').focus()});
$('scroll').querySelector('button').onclick=()=>$('scroll').close();
$('scroll').onclose=()=>{if(playing)$('canvas').focus()};
for(const [button,action] of Object.entries({maps:'atlas',gallery:'gallery',beasts:'bestiary',incantations:'grimoire',settings:'settings'})){
 $(button).addEventListener('click',()=>window.HeirsStats?.event(action))
}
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
return{init,fail,toast,show,sync,ended,get persistent(){return persistent},file,bytes,load,pref,get playing(){return playing},get unit(){return activeUnit}};
})();
var Module={preRun:[()=>Object.assign(Module.ENV,{HOME:'/storage',XDG_CONFIG_HOME:'/storage/conf',XDG_DATA_HOME:'/storage/local',FHEROES2_DATA:'/game'})],canvas:document.getElementById('canvas'),noInitialRun:true,
 print:console.log,printErr:console.warn,onRuntimeInitialized(){Gold.init().catch(Gold.fail)},onAbort:Gold.fail};

// Movies take 220 MB when unpacked and most games show two or three of them.
// The engine asks for a file by name and sleeps until its volume is unpacked.
window.HeirsReels=(()=>{
 'use strict';
 const KEEP=2,resident=new Map(),stats={loads:0,evictions:0,failures:0};
 let pending=0,idle=0;
 const holder=file=>Object.keys(Gold.reels||{}).find(name=>Gold.reels[name].includes(file));
 function evict(limit){
  while(resident.size>limit){
   const [name,files]=resident.entries().next().value;resident.delete(name);stats.evictions++;
   // Files of one volume share one buffer. It is freed when the last one is gone.
   for(const file of files)try{Module.FS.unlink('/game/anim/'+file)}catch{}
  }
 }
 function want(name){
  const file=name.toUpperCase(),volume=Module.reels&&holder(file);
  if(file==='WIN.SMK'||file==='LOSE.SMK')window.HeirsStats?.event(file==='WIN.SMK'?'victory':'defeat');
  if(!volume)return;
  clearTimeout(idle);idle=setTimeout(()=>{if(!pending)evict(0)},60000);
  if(resident.has(volume)){
   const files=resident.get(volume);resident.delete(volume);resident.set(volume,files);return
  }
  const size=Gold.parts.find(part=>part[0]===volume)[1];
  const notice=setTimeout(()=>!document.getElementById('arriving')&&Gold.toast(tr('Loading the movie…','Загружаю ролик…')),500);
  pending++;evict(KEEP-1);
  HeirsMedia.volume(volume,size).then(()=>{stats.loads++;resident.set(volume,Gold.reels[volume])},error=>{
   stats.failures++;console.warn('Movie',file,error.message);
   Gold.toast(tr('The movie could not be loaded','Не удалось загрузить ролик'))
  }).finally(()=>{clearTimeout(notice);pending--})
 }
 let choosing=false,again=false;
 function retry(){
  choosing=true;again=false;window.Chancery?.arrived();
  Gold.show('<h2>'+tr('Campaign selection','Выбор кампании')+'</h2><p>'+tr('Could not open the campaign film. Check the game files or your connection.','Не удалось открыть ролик выбора кампании. Проверьте файлы игры или соединение.')+'</p><button id="replay">'+tr('Retry','Повторить')+'</button> <button id="back">'+tr('Back','Назад')+'</button>');
  const panel=document.getElementById('scroll');
  panel.addEventListener('close',()=>{choosing=false},{once:true});
  panel.querySelector('#replay').onclick=()=>{again=true;panel.close()};
  panel.querySelector('#back').onclick=()=>panel.close()
 }
 return{want,stats,retry,get choosing(){return +choosing},get again(){return +again},get pending(){return pending>0},get resident(){return [...resident.keys()]}}
})();
