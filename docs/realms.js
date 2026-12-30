// Painting-space coordinates are normalized to a 640 × 400 artboard.
// The wide ossuary has its own aspect ratio, also used in the town screen.
(() => {
  'use strict';
  const English = window.English === true;
  const tr = (en,ru) => English ? en : ru;
  const towns = [
    { id:'knight', title:tr('Knight’s Castle','Замок рыцаря'), army:tr('Pikeman · Cavalry · Paladin','Копейщик · Всадник · Паладин'), cd:8, glow:'#ffe699',
      icon:'M23 38L20 24L27 29L32 20L37 29L44 24L41 38ZM24 42H40M32 28V35M29 32H35' },
    { id:'barbarian', title:tr('Barbarian’s Stronghold','Крепость варвара'), army:tr('Wolf · War Troll · Cyclops','Волк · Боевой тролль · Циклоп'), cd:9, glow:'#ffac55',
      icon:'M20 18L43 44M44 18L21 44M21 19Q15 28 20 32L28 24ZM43 19Q49 28 44 32L36 24Z' },
    { id:'sorceress', title:tr('Sorceress’s Grove','Роща колдуньи'), army:tr('Druid · Unicorn · Phoenix','Друид · Единорог · Феникс'), cd:5, glow:'#edff9b',
      icon:'M32 46V25M32 39Q13 37 18 21Q32 24 32 39ZM32 39Q51 37 46 21Q32 24 32 39ZM32 30Q23 24 32 13Q41 24 32 30Z' },
    { id:'warlock', title:tr('Warlock’s Citadel','Цитадель чернокнижника'), army:tr('Griffin · Minotaur · Black Dragon','Грифон · Минотавр · Чёрный дракон'), cd:6, glow:'#ff9154',
      icon:'M32 45L28 34L23 35L24 30L17 31L18 25L13 21Q24 16 32 33Q40 16 51 21L46 25L47 31L40 30L41 35L36 34ZM32 15L35 21L32 26L29 21Z' },
    { id:'wizard', title:tr('Wizard’s Towers','Башни чародея'), army:tr('Steel Golem · Archmage · Titan','Стальной голем · Архимаг · Титан'), cd:10, glow:'#b0efff',
      icon:'M32 13L44 26L32 46L20 26ZM32 13L27 26L32 46L37 26ZM20 26H44M15 35V41M12 38H18M48 17V23M45 20H51' },
    { id:'necro', title:tr('Necromancer’s Castle','Замок некроманта'), army:tr('Vampire · Lich · Bone Dragon','Вампир · Лич · Костяной дракон'), cd:7, glow:'#8cffa7',
      icon:'M38 16A14 14 0 1 0 45 37A14 14 0 0 1 38 16ZM42 20L43 25L48 26L43 27L42 32L41 27L36 26L41 25Z' }
  ];
  const base = document.currentScript?.src || document.baseURI;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = (path, view='0 0 24 24', klass='') =>
    '<svg aria-hidden="true" class="'+klass+'" viewBox="'+view+'" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const arrow = svg('M40 9H3M12 2Q8 7 2 9Q8 11 12 16M22 9L26 6L30 9L26 12Z','0 0 42 18');
  const crest = 'M32 3Q43 10 56 10L55 30Q53 48 32 60Q11 48 9 30L8 10Q21 10 32 3ZM32 7Q42 13 52 13L51 30Q49 45 32 55Q15 45 13 30L12 13Q22 13 32 7Z';
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  const q = selector => dialog.querySelector('.rg-'+selector);
  const hint = (node, text) => { node.title = text; node.setAttribute('aria-label', text); };
  const button = (cls,title,path) => '<button type="button" class="rg-'+cls+'" title="'+title+'" aria-label="'+title+'">'+path+'</button>';

  let dialog, ctx, before, position = 0, fromGame = false, renderId, last = 0;
  let artID = 0, loaded = '', painting, zoom = 1, panX = 0, panY = 0, drag;
  let W = 0, H = 0, left = 0, top = 0, scale = 1, dpr = 1;
  const sparks = [];
  function layout() {
    if (!dialog?.open) return;
    W = dialog.clientWidth; H = dialog.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(10500000 / (W * H)));
    const canvas = q('lights');
    const width = Math.round(W*dpr), height = Math.round(H*dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
    }
    const artH = loaded === 'necro' ? 256 : 400;
    const fit = Math.min(W/640,H/artH), cover = Math.max(W/640,H/artH);
    const cropLimit = W < H ? 1.24 : loaded === 'necro' ? 1.57 : 1.32;
    scale = Math.min(cover, fit * cropLimit) * zoom;
    const dx = (W-640*scale)/2, dy = (H-artH*scale)/2;
    panX = clamp(panX, Math.min(0,dx), Math.max(0,-dx));
    panY = clamp(panY, Math.min(0,dy), Math.max(0,-dy));
    left = dx+panX; top = dy+panY;
    if (W < H && zoom === 1) top = Math.min(top, Math.max(76,H*.43-artH*.5*scale));
    for (const img of dialog.querySelectorAll('.rg-layer img')) {
      if (!painting?.contains(img)) continue;
      img.style.width = 640*scale+'px'; img.style.height = artH*scale+'px';
      img.style.transform = 'translate('+left+'px,'+top+'px)';
    }
    q('stage').classList.toggle('rg-zoomed',zoom > 1);
    if (loaded) draw(performance.now()/1000);
  }
  function magnify(level,x=W/2,y=H/2) {
    const next = clamp(level,1,3.2);
    const ratio = next/zoom;
    panX = (x-W/2)*(1-ratio)+panX*ratio;
    panY = (y-H/2)*(1-ratio)+panY*ratio;
    zoom = next;
    if (zoom <= 1.001) { zoom = 1; panX = 0; panY = 0; }
    hint(q('zoom'),zoom>1?tr('Show the entire panorama','Показать панораму целиком'):tr('Zoom in','Рассмотреть детали'));
    q('zoom').innerHTML = svg('M14 14L21 21M16.5 9.5A7 7 0 1 1 2.5 9.5A7 7 0 1 1 16.5 9.5M6 9.5H13'+(zoom>1?'':'M9.5 6V13'));
    layout();
  }

  // A persistent player per edition is unnecessary. Release blob URLs after
  // fading out the old track, even when the user skips several towns at once.
  let music, edition = 0, volume = .6, playing = true, waitForMusic;
  const records = [tr('The Price of Loyalty','Цена верности'),tr('The Succession Wars','Войны за наследство')];
  function stopMusic() {
    clearTimeout(waitForMusic);
    const item = music;
    music = null;
    if (!item) return;
    const start = performance.now(), level = item.el.volume;
    clearInterval(item.fade);
    const fade = setInterval(() => {
      const progress = clamp((performance.now()-start)/380,0,1);
      item.el.volume = level*(1-progress);
      if (progress === 1 || item.el.paused || document.hidden) {
        clearInterval(fade);
        item.el.pause(); item.el.removeAttribute('src'); item.el.load();
        URL.revokeObjectURL(item.url);
      }
    },25);
  }
  function updatePlayer() {
    const el = music?.el;
    const active = el && !el.paused;
    if (q('play').dataset.active !== String(!!active)) {
      q('play').dataset.active = String(!!active);
      q('play').innerHTML = svg(active?'M8 5V19M16 5V19':'M6 4L19 12L6 20Z');
      hint(q('play'),active?tr('Pause music','Приостановить музыку'):tr('Play the castle theme','Слушать музыку замка'));
    }
    const seconds = Math.floor(el?.currentTime || 0);
    q('time span').textContent = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    const ratio = el?.duration ? el.currentTime / el.duration : 0;
    q('seek').value = Math.round(ratio*1000);
    q('seek').style.setProperty('--pos',100*ratio+'%');
  }
  function resumeSong() {
    const item = music;
    if (!item || document.hidden || !playing || !volume) return;
    item.el.play().catch(() => {
      if (music === item) updatePlayer();
    });
  }
  function song(tries=0) {
    stopMusic();
    if (fromGame || !dialog.open) return;
    const town = towns[position];
    const path = (edition ? '/sw/' : '/game/MUSIC/')+'Track'+String(town.cd).padStart(2,'0')+'.ogg';
    q('edition span').textContent = records[edition];
    hint(q('edition'),tr('Switch soundtrack to '+records[1-edition], 'Сменить музыку на «'+records[1-edition]+'»'));
    q('unavailable').hidden = true;
    q('track').hidden = false;
    updatePlayer();
    let bytes;
    try { bytes = window.Gold?.file(path); } catch { /* Pack is still opening. */ }
    if (!bytes?.length) {
      q('play').disabled = true;
      q('seek').disabled = true;
      if (tries<80) waitForMusic = setTimeout(()=>song(tries+1),400);
      else q('player').hidden = true;
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], {type:'audio/ogg'}));
    const el = new Audio(url);
    const item = music = {el,url};
    el.loop = true; el.volume = 0;
    q('play').disabled = false; q('seek').disabled = false;
    for (const evt of ['play','pause','timeupdate','loadedmetadata']) {
      el.addEventListener(evt,()=>{ if (music===item) updatePlayer(); });
    }
    el.onerror = () => {
      if (music !== item) return;
      q('unavailable').hidden = false; q('track').hidden = true; q('play').disabled = true;
    };
    const start = performance.now();
    item.fade = setInterval(()=>{
      const x = Math.min(1,(performance.now()-start)/530);
      el.volume = volume*x;
      if (x>=1) clearInterval(item.fade);
    },25);
    resumeSong();
  }
  function setVolume(level) {
    if (!Number.isFinite(Number(level))) return;
    volume = clamp(Number(level),0,1);
    if (!music) return;
    music.el.volume = volume;
    if (!volume) music.el.pause(); else resumeSong();
  }

  // Every effect is anchored to landmarks in a particular painting.
  const τ = Math.PI*2, sin = Math.sin, cos = Math.cos;
  function glow(x,y,r,color,a) {
    if (a<=0) return;
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color); g.addColorStop(1,color+'00');
    ctx.fillStyle = g; ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  function dot(x,y,r,color,a) {
    ctx.globalAlpha = clamp(a,0,1); ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x,y,r,0,τ); ctx.fill();
  }
  function streak(x,y,u,v,width,color,a) {
    ctx.globalAlpha = clamp(a,0,1); ctx.lineWidth = width; ctx.strokeStyle = color;
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); ctx.stroke();
  }
  function gleam(x,y,t,r) {
    const a = Math.max(0,sin(t)) ** 9;
    glow(x,y,r,'#fff1ad',a*.4);
    streak(x-r*a,y,x+r*a,y,.54,'#fffbe4',a);
    streak(x,y-r*a,x,y+r*a,.54,'#fffbe4',a);
  }
  function fire(x,y,r,t,green=false) {
    const color = green ? '#79ff91' : '#ff8c27';
    const pulse = .85+.1*sin(7*t+x)+.05*sin(19*t);
    glow(x,y,r*1.9,color,.34*pulse);
    for (let i=0;i<15;i++) {
      const a = (t*.57+i*.618)%1;
      dot(x+r*((i%4-1.5)*.129+sin(9*a+i)*a*.35),y-r*(a*1.8-.06),r*(.08-.06*a),color,1-a);
    }
  }
  function fall(x,y,w,h,t) {
    for (let i=0;i<19;i++) {
      const a = (t*1.15+i*.618)%1, k=x+w*((i*.413)%1);
      streak(k,y+h*a,k+.45,y+h*(a+.088),.65,'#e6fbff',.45*sin(Math.PI*a));
    }
  }
  function pool(x,y,w,h,t) {
    for (let i=0;i<46;i++) {
      const a = (t*.3+i*.938)%1;
      const u = x+w*(.97*sin(i*8)+.03*sin(t+i)), v=y+h*cos(i*7);
      streak(u,v,u+1+3*a,v,.55,'#fffbd3',sin(a*Math.PI)*.47);
    }
  }
  function birds(x,y,w,h,t,color) {
    ctx.globalCompositeOperation = 'source-over';
    for (let i=0;i<6;i++) {
      const a = (t*.048+i*.035)%1, wing=1.32*sin(t*7+i*7), s=.72+.09*i;
      ctx.save(); ctx.translate(x+w*a, y+h*a+sin(a*τ+i)*3+i*1.23);
      ctx.rotate(.13*cos(t+i));ctx.scale(s,s);
      ctx.globalAlpha = .69*Math.min(1,7*a,7*(1-a)); ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0,.4);
      ctx.quadraticCurveTo(-1,-1,-2.95,wing-.36);
      ctx.quadraticCurveTo(-.98,-1.62,0,-.38);
      ctx.quadraticCurveTo(.96,-1.5,3,wing-.33);
      ctx.quadraticCurveTo(.82,-.88,0,.4); ctx.fill(); ctx.restore();
    }
    ctx.globalCompositeOperation = 'screen';
  }
  function sigil(x,y,r,t,color,opacity) {
    ctx.save();ctx.translate(x,y);ctx.rotate(t*.24);
    ctx.lineWidth=.38;ctx.strokeStyle=color;ctx.globalAlpha=opacity;
    ctx.beginPath();ctx.arc(0,0,r,0,τ);ctx.stroke();
    for(let i=0;i<8;i++){
      ctx.rotate(τ/8);
      streak(0,-r,.71*r,.71*r,.35,color,opacity*.75);
      dot(0,-r,.6,color,opacity);
    }
    ctx.restore();
  }
  function landmarks(surface, name, t) {
    const faction = towns.find(town=>town.id===name);
    if (!surface || !faction || reduced.matches) return;
    const previous=ctx;
    ctx=surface;
    ctx.save();
    try { illuminate(faction,t); }
    finally { ctx.restore(); ctx=previous; }
  }
  function illuminate(faction,t) {
    const id = faction.id, light = faction.glow;
    ctx.globalCompositeOperation='screen';
    if (id==='knight') {
      birds(386,14,160,17,t,'#372630');
      glow(69,119,39,light,.24+.08*sin(t)); gleam(149,100,t,9); gleam(324,197,t*1.65,7);
      fall(316,225,16,15,t); fall(302,247,41,15,t+.18); fall(287,269,75,20,t);
      pool(318,296,61,13,t); glow(351,102,16,'#fff6b0',.22+.11*sin(t*2));
    } else if (id==='barbarian') {
      birds(395,52,141,5,t,'#321e20'); glow(444,63,45,'#ff932f',.28+.07*sin(t));
      fire(143,334,17,t); fire(227,151,5,t); fire(340,165,5,t);
      fall(450,142,28,12,t); fall(511,292,23,17,t); pool(511,344,22,8,t);
    } else if (id==='sorceress') {
      fall(151,155,12,32,t);fall(180,215,10,29,t);fall(165,278,45,12,t);
      fall(221,311,45,15,t); fall(297,310,27,13,t);pool(341,360,110,12,t);
      glow(420,163,20,'#ffcb88',.29+.16*sin(t*1.3));sigil(420,163,12,t,'#ffc3fa',.7);
      glow(515,242,35,'#7affa6',.26+.13*sin(t*1.6));gleam(614,23,t*1.8,12);
    } else if (id==='wizard') {
      glow(357,85,38,'#66c6ff',.31+.17*sin(2*t)); gleam(358,66,t*1.9,10);
      glow(172,59,31,'#ffae76',.24); gleam(286,44,t,7);
      fire(134,251,6,t); fire(79,251,5,t); pool(428,338,17,8,t);
      for(let i=0;i<84;i++) dot((i*101.9+t*7+5*sin(i+t))%640,(i*89.21+t*(12+i%11))%400,.36+(i%4)*.16,'#ffffff',.75);
    } else if (id==='necro') {
      birds(542,54,-89,-29,t,'#16131c');
      glow(522,20,42,'#c6d8ec',.18+.08*sin(t));
      for(const [x,y,r] of [[326,111,5],[425,111,5],[616,111,4]]) fire(x,y,r,t,true);
      for(const x of [362,387]) glow(x,62,11,'#65e2ac',.46+.17*sin(t*1.9));
      glow(376,116,16,light,.30+.11*sin(t));glow(134,91,12,light,.27+.11*sin(t+.4));
      for(let i=0;i<8;i++)glow(461+sin(t*.24+i)*59,189+13*cos(i*5+t*.5),40,'#72deb9',.065);
    } else if (id==='warlock') {
      fire(81,77,8,t);fire(120,241,5,t);fire(574,264,12,t);fire(607,83,10,t);
      for (const [x,y] of [[448,243],[506,254],[357,192]]) fire(x,y,4,t);
      const flash = Math.max(0,cos(t*.89))**165;
      glow(530,37,71,'#c0adff',flash*.36);
      streak(547,16,528,38,.93,'#eeeaff',flash);streak(528,38,530,32,1,'#ffffff',flash);
      streak(530,32,510,49,.95,'#eeeaff',flash);
    }
    for(let i=0;i<49;i++){
      const a=(t*(.048+.004*(i%9))+i*.618)%1;
      const x=(73.498*i+6*sin(t*.72+i))%640, y=(i*91.735)%321+91-a*56;
      const opacity=sin(a*Math.PI)*(.52+.28*sin(i+t*1.56));
      if(id==='necro'||id==='sorceress')glow(x,y,2.25,light,opacity*.55);
      dot(x,y,.32+.34*(i%3)/2,light,opacity);
    }
    if(id==='necro'||id==='warlock'||id==='wizard'){
      for(let i=0;i<27;i++)gleam((i*79)%636,((i*17)%73),t*.94+i,1.92);
    }
  }
  function draw(t) {
    if (!loaded || !ctx) return;
    ctx.resetTransform(); ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    if (reduced.matches) return;
    ctx.save();
    ctx.setTransform(scale*dpr,0,0,scale*dpr,left*dpr,top*dpr);
    ctx.beginPath();ctx.rect(0,0,640,loaded==='necro'?256:400);ctx.clip();
    landmarks(ctx,loaded,t);
    ctx.globalCompositeOperation='screen';
    for(let i=sparks.length-1;i>=0;i--){
      const p=sparks[i],a=t-p.start;
      if(a>1.14){sparks.splice(i,1);continue;}
      const alpha=clamp(1-a/1.14,0,1);
      sigil(p.x,p.y,4+22*(1-alpha**3),a*3,light,alpha);
      glow(p.x,p.y,19,light,alpha*.52);
      for(let k=0;k<21;k++){
        const r=(7+k%6*7)*Math.sqrt(Math.max(0,a));
        dot(p.x+r*cos(k*2.4+a),p.y+r*sin(k*2.4+a)-11*a,.8*alpha,light,alpha);
      }
    }
    ctx.restore();
  }
  function frame(now) {
    if(!dialog.open || reduced.matches) return;
    if(now-last>=31){last=now;draw(now/1000);}
    renderId=requestAnimationFrame(frame);
  }
  function show(index) {
    position = (index+towns.length)%towns.length;
    const town = towns[position], id = ++artID;
    q('gems').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',i===position?'true':'false'));
    q('name').textContent = town.title;
    q('army').textContent = town.army;
    q('seal').innerHTML = svg(crest+town.icon,'0 0 64 64','rg-crest');
    if (!reduced.matches) q('caption').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:450});
    const url = new URL(town.id==='necro'?'art/ossuary.png':'art/'+town.id+'.webp',base).href;
    const image = HeirsMedia.picture();
    image.alt = town.title;
    image.onload = () => {
      if (!dialog.open || id !== artID) return;
      const layer = document.createElement('div');
      layer.className = 'rg-layer';
      layer.style.setProperty('--painting','url("'+url+'")');
      layer.append(image);
      const old = painting;
      painting = layer; q('panel').append(layer);
      loaded = town.id; sparks.length = 0;
      magnify(1);
      layer.getBoundingClientRect();
      layer.classList.add('rg-visible');
      if (old) setTimeout(()=>old.remove(),850);
      if (!reduced.matches) q('lights').animate([{opacity:0},{opacity:1}],{duration:790});
    };
    image.src = url;
    song();
  }
  function hideUI(hide) {
    q('ui').classList.toggle('rg-hidden',hide);
    q('ui').inert = hide;
    if (hide) q('stage').focus({preventScroll:true});
  }
  function setup() {
    dialog = document.createElement('dialog');
    dialog.id='h2-realms'; dialog.lang=tr('en','ru');
    dialog.setAttribute('aria-label',tr('Six Castles of Enroth','Шесть замков Энрота'));
    dialog.innerHTML = `
      <div class="rg-stage" tabindex="-1" aria-label="${tr('Panorama. Use the arrow keys to browse castles, plus and minus to zoom, and H to hide the controls.','Панорама. Стрелки листают замки, плюс и минус меняют масштаб, H скрывает подписи.')}">
        <div class="rg-panel"></div><canvas class="rg-lights" aria-hidden="true"></canvas>
      </div>
      <div class="rg-ui">
        <div class="rg-shade"></div>
        <div class="rg-actions">
          ${button('zoom rg-round',tr('Zoom in','Рассмотреть детали'),'')}
          ${button('hide rg-round',tr('Hide controls (H). Click the painting to show them again','Скрыть подписи (H). Нажмите на картину, чтобы вернуть их'),svg('M1.5 12Q12 -1 22.5 12Q12 25 1.5 12ZM15.5 12A3.5 3.5 0 1 1 8.5 12A3.5 3.5 0 1 1 15.5 12'))}
          ${button('close rg-round',tr('Close gallery (Esc)','Закрыть галерею (Esc)'),svg('M5 5L19 19M19 5L5 19'))}
        </div>
        <div class="rg-footer">
          <div class="rg-caption" aria-live="polite" aria-atomic="true">
            <span class="rg-seal"></span><div><h2 class="rg-name"></h2><p class="rg-army"></p></div>
          </div>
          <div class="rg-nav" role="group" aria-label="${tr('Select a castle','Выбрать замок')}">
            ${button('prev rg-arrow',tr('Previous castle (←)','Предыдущий замок (←)'),arrow)}
            <div class="rg-gems">${towns.map(t=>button('gem',t.title,'')).join('')}</div>
            ${button('next rg-arrow',tr('Next castle (→)','Следующий замок (→)'),arrow)}
          </div>
          <div class="rg-player">
            ${button('play rg-round',tr('Play the castle theme','Слушать музыку замка'),'')}
            <div class="rg-track">
              ${button('edition',tr('Switch soundtrack','Сменить музыку'),'<span></span>'+svg('M3 8H20L16 4M21 16H4L8 20'))}
              <div class="rg-time"><input class="rg-seek" type="range" min="0" max="1000" value="0" aria-label="${tr('Playback position','Позиция в записи')}"><span>0:00</span></div>
            </div>
            <span class="rg-unavailable" hidden>${tr('This browser cannot play Ogg audio','Браузер не поддерживает Ogg')}</span>
          </div>
        </div>
      </div>`;
    document.body.append(dialog);
    ctx = q('lights').getContext('2d');
    q('close').onclick = close;
    q('prev').onclick = () => show(position-1);
    q('next').onclick = () => show(position+1);
    q('gems').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>show(i));
    q('hide').onclick = () => hideUI(true);
    q('zoom').onclick = () => magnify(zoom>1?1:1.78);
    q('edition').onclick = () => { edition=1-edition; song(); };
    q('play').onclick = () => {
      if (!music) return;
      playing = music.el.paused;
      if (playing) {
        if (!volume) setVolume(.62);
        resumeSong();
      } else music.el.pause();
    };
    q('seek').oninput = e => {
      if (music?.el.duration) {
        music.el.currentTime = e.target.value/1000*music.el.duration;
        updatePlayer();
      }
    };
    dialog.oncancel = e => {e.preventDefault();close();};
    dialog.onkeydown = e => {
      e.stopPropagation();
      if (e.key==='Escape') {e.preventDefault();close();return;}
      if (e.target.matches('input') || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key==='ArrowLeft') show(position-1);
      else if (e.key==='ArrowRight') show(position+1);
      else if (e.key==='Home') show(0);
      else if (e.key==='End') show(towns.length-1);
      else if (e.code==='KeyH') hideUI(!q('ui').inert);
      else if (e.key==='+' || e.key==='=') magnify(zoom*1.27);
      else if (e.key==='-') magnify(zoom/1.27);
      else if (e.key==='0') magnify(1);
      else if (e.code==='Space' && !e.target.closest('button') && !fromGame) q('play').click();
      else return;
      e.preventDefault();
    };
    const stage = q('stage');
    stage.onwheel = e => {
      e.preventDefault();
      magnify(zoom*Math.exp(-clamp(e.deltaY,-170,170)*.0023),e.clientX,e.clientY);
    };
    stage.ondblclick = e => magnify(zoom>1?1:1.78,e.clientX,e.clientY);
    stage.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      stage.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,px:panX,py:panY};
      if(zoom>1) stage.classList.add('rg-grab');
    };
    stage.onpointermove = e => {
      if (!drag || !e.isPrimary || zoom===1) return;
      panX = drag.px+e.clientX-drag.x; panY = drag.py+e.clientY-drag.y;
      layout();
    };
    stage.onpointerup = e => {
      if (!drag || !e.isPrimary) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      drag=null; stage.classList.remove('rg-grab');
      if (zoom===1 && Math.abs(dx)>54 && Math.abs(dx)>Math.abs(dy)) show(position-Math.sign(dx));
      else if (Math.hypot(dx,dy)<6) {
        if(q('ui').inert) hideUI(false);
        else if(!reduced.matches){
          if(sparks.length>6)sparks.shift();
          sparks.push({x:(e.clientX-left)/scale,y:(e.clientY-top)/scale,start:performance.now()/1000});
        }
      }
    };
    stage.onpointercancel = () => {drag=null;stage.classList.remove('rg-grab');};
    window.addEventListener('resize',layout);
    reduced.addEventListener('change',()=>{
      if (!dialog.open) return;
      cancelAnimationFrame(renderId);layout();frame(performance.now());
    });
    document.addEventListener('visibilitychange',()=>{
      if (!dialog.open || !music) return;
      if (document.hidden) music.el.pause(); else resumeSong();
    });
  }
  function open(faction='knight',game=false) {
    if (!dialog) setup();
    if (dialog.open) return;
    fromGame=Boolean(game);
    before=document.activeElement;
    if (!fromGame) window.Score?.scene('off');
    q('player').hidden = fromGame;
    edition = window.Gold?.pref?.sw ? 1 : 0;
    hideUI(false);
    dialog.showModal(); layout();
    q('stage').focus({preventScroll:true});
    show(Math.max(0,towns.findIndex(t=>t.id===faction)));
    frame(performance.now());
  }
  function close() {
    if (!dialog?.open) return;
    cancelAnimationFrame(renderId); stopMusic();
    dialog.close(); artID++; loaded=''; painting=null; drag=null;
    q('panel').replaceChildren(); q('stage').classList.remove('rg-grab');
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    if (!fromGame) window.Score?.scene('map');
    const restore = fromGame ? document.getElementById('canvas') : before;
    restore?.focus?.({preventScroll:true});
  }
  window.Realms = Object.freeze({open,close,setVolume,landmarks,get isOpen(){return !!dialog?.open;}});
})();
