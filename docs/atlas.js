/* The atlas uses only local scenario metadata. It makes no changes to a game in progress. */
(() => {
  'use strict';
  const en = window.English !== false;
  const L = (english, russian) => en ? english : russian;
  const levels = [L('Easy','Лёгкая'), L('Normal','Обычная'), L('Hard','Трудная'), L('Expert','Экспертная'), L('Impossible','Невозможная')];
  const sizes = {36: L('Small','Малая'), 72: L('Medium','Средняя'), 108: L('Large','Большая'), 144: L('Extra large','Огромная')};
  const compass = `<svg class="at-compass" viewBox="0 0 80 80" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="40" cy="40" r="29"/><circle cx="40" cy="40" r="25" stroke-dasharray="1 3"/>
    <path d="M19 19L61 61M61 19L19 61"/><path d="M40 2L47 33L78 40L47 47L40 78L33 47L2 40L33 33Z" fill="#102635"/>
    <path d="M40 2V40L47 33ZM78 40H40L47 47ZM40 78V40L33 47ZM2 40H40L33 33Z" fill="currentColor"/>
    <circle cx="40" cy="40" r="4" fill="#172935"/></svg>`;
  const terrain = ['#275f77','#879760','#adc1bc','#527764','#773e35','#d0a565','#946d4f','#af8054','#dec896'];
  const biome = [L('Water','Вода'),L('Grass','Луга'),L('Snow','Снег'),L('Swamp','Болота'),L('Lava','Лава'),L('Desert','Пустыня'),L('Dirt','Земля'),L('Wasteland','Пустоши'),L('Beach','Пляж')];
  const mapSize = m => m.w + ' × ' + m.h;
  const seats = m => m.min === m.max ? String(m.min) : m.min + '–' + m.max;
  const plate = m => m.expansion ? 'The Price of Loyalty' : 'The Succession Wars';
  const number = n => n.toLocaleString(en?'en-US':'ru-RU');

  // Geometry is derived from cell coordinates, without loading any sprite sheets.
  function draw(canvas, m, markTowns) {
    const cells = atob(m.cells), w = m.w, h = m.h;
    const side = Math.min(1800, Math.max(720, Math.ceil(canvas.clientWidth * (devicePixelRatio || 1))));
    canvas.width = side; canvas.height = Math.ceil(side * h / w);
    const c = canvas.getContext('2d');
    c.scale(side / w, canvas.height / h);
    const at = (x,y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : cells.charCodeAt(x+y*w);
    const tile = (x,y) => at(x,y) & 15;
    const rng = (x,y) => ((Math.imul(x + w * y + 32, 2654435761) >>> 7) % 1009) / 1009;
    const areas = terrain.map(() => new Path2D()), waves = new Path2D(), shores = new Path2D();
    const tracks = [new Path2D(),new Path2D()], trees = new Path2D(), peaks = new Path2D(), snow = new Path2D();
    const census = terrain.map(() => 0);
    c.fillStyle = terrain[0]; c.fillRect(0,0,w,h);
    let runEnd=-1;
    for(let y=0; y<h; y++) for(let x=0; x<w; x++) {
      if(x===0) runEnd=-1;
      const bits=at(x,y), k=bits & 15, r=rng(x,y), cx=x+.5, cy=y+.5;
      census[k]++;
      if (k) {
        const p=areas[k];
        const top=!tile(x,y-1), bottom=!tile(x,y+1), left=!tile(x-1,y), right=!tile(x+1,y);
        const a=left&&top ? .47:0, b=right&&top ? .47:0, d=left&&bottom ? .47:0, e=right&&bottom ? .47:0;
        if (a || b || d || e) {
          p.moveTo(x+a,y); p.lineTo(x+1-b,y); p.quadraticCurveTo(x+1,y,x+1,y+b);
          p.lineTo(x+1,y+1-e); p.quadraticCurveTo(x+1,y+1,x+1-e,y+1);
          p.lineTo(x+d,y+1); p.quadraticCurveTo(x,y+1,x,y+1-d);
          p.lineTo(x,y+a); p.quadraticCurveTo(x,y,x+a,y); p.closePath();
        } else if (x>runEnd) {
          // Coalesce horizontal runs, keeping the last tile separate if it rounds a headland.
          runEnd=x;
          while(tile(runEnd+1,y)===k && (tile(runEnd+2,y) || (tile(runEnd+1,y-1) && tile(runEnd+1,y+1)))) runEnd++;
          p.rect(x,y,runEnd-x+1,1.035);
        }
        if(top) { shores.moveTo(x+a,y); shores.lineTo(x+1-b,y); }
        if(bottom) { shores.moveTo(x+d,y+1); shores.lineTo(x+1-e,y+1); }
        if(left) { shores.moveTo(x,y+a); shores.lineTo(x,y+1-d); }
        if(right) { shores.moveTo(x+1,y+b); shores.lineTo(x+1,y+1-e); }
      } else if(r<.13 && !tile(x+1,y)) {
        waves.moveTo(x,y+.5); waves.quadraticCurveTo(x+.4,y+.22,x+.8,y+.5); waves.quadraticCurveTo(x+1.15,y+.7,x+1.6,y+.5);
      }
      if (k && bits&16 && (x+2*y)%3===0) {
        peaks.moveTo(cx-.94,cy+.59); peaks.lineTo(cx,cy-1.05); peaks.lineTo(cx+.97,cy+.59); peaks.closePath();
        snow.moveTo(cx-.54,cy+.05); snow.lineTo(cx,cy-1.05); snow.lineTo(cx+.32,cy-.44);
        snow.lineTo(cx-.04,cy-.54); snow.closePath();
      } else if (k && bits&32 && (x+y)%2===0) {
        const t=.5+r*.38;
        trees.moveTo(cx-t,cy+.48); trees.lineTo(cx,cy-t); trees.lineTo(cx+t,cy+.48); trees.closePath();
      }
      for(let n=0;n<2;n++) {
        const mask=64<<n;
        if(!(bits&mask)) continue;
        for(const [u,v] of [[1,0],[0,1],[1,1],[-1,1]]) {
          if(!(at(x+u,y+v)&mask) || (u&&v&&((at(x+u,y)|at(x,y+v))&mask))) continue;
          tracks[n].moveTo(cx,cy); tracks[n].lineTo(cx+u,cy+v);
        }
      }
    }
    function ink(path,color,thickness) {
      c.strokeStyle=color; c.lineWidth=thickness; c.stroke(path);
    }
    c.lineJoin='round'; c.lineCap='round';
    ink(waves,'#a7d9d737',.12);
    ink(shores,'#7bc9c963',.98);
    for(let i=1;i<areas.length;i++) {
      c.fillStyle=terrain[i]; c.fill(areas[i]);
    }
    ink(shores,'#efd998bc',.16);
    ink(tracks[1],'#427782',.44); ink(tracks[1],'#90c6bd',.16);
    c.fillStyle='#264934de'; c.fill(trees); ink(trees,'#b6c37560',.10);
    c.fillStyle='#453e34db'; c.fill(peaks);
    c.fillStyle='#ecdfbccc'; c.fill(snow);
    ink(tracks[0],'#54443788',.48); ink(tracks[0],'#f2ce94cc',.23);
    const light=c.createRadialGradient(w*.38,h*.4,0,w*.44,h*.45,w*.78);
    light.addColorStop(0,'#fff8d014'); light.addColorStop(.65,'#12191812'); light.addColorStop(1,'#03101788');
    c.fillStyle=light; c.fillRect(0,0,w,h);
    if (markTowns) {
      const castle=new Path2D('M-7 6V-4H-4V-1H-2V-6H2V-1H4V-4H7V6H2V2Q0 0 -2 2V6Z');
      const town=new Path2D('M-5 5V-1H-7L0 -6L7 -1H5V5H1V1H-1V5Z');
      for(const [x,y,fort] of m.towns) {
        c.save(); c.translate(x+.5,y+.5); c.scale(w/400,w/400);
        const shape=fort?castle:town;
        ink(shape,'#20170c',2.7); c.fillStyle=fort?'#fff1ba':'#ffcc77'; c.fill(shape);
        c.restore();
      }
    }
    return census;
  }

  let dlg, selected, matches=[], redraw, resizeObserver, index=[], focusBefore;
  const q = selector => dlg.querySelector(selector);
  const text = (selector, value) => { q(selector).textContent = value; };
  function option(value,label) {
    const node=document.createElement('option');
    node.value=value; node.textContent=label;
    return node;
  }
  function show(m) {
    selected=m;
    q('.at-card').hidden=!m;
    q('.at-empty').hidden=!!m;
    if (!m) return;
    for (const row of q('.at-rows').children) {
      const active=row.map===m;
      row.setAttribute('aria-selected',String(active));
      if(active) { q('.at-rows').setAttribute('aria-activedescendant',row.id); row.scrollIntoView({block:'nearest'}); }
    }
    text('.at-title',m.name);
    text('.at-file',m.file);
    text('.at-pack',plate(m));
    text('.at-size',mapSize(m));
    text('.at-count',m.players);
    text('.at-seats',seats(m));
    text('.at-level',levels[m.level]);
    text('.at-victory',[L('Defeat all opponents','Разгромить всех противников'),L('Capture the specified town or castle','Захватить указанный город или замок'),L('Defeat the specified hero','Победить указанного героя'),
      m.goal?L('Find the specified artifact','Найти указанный артефакт'):L('Find the ultimate artifact','Найти величайший артефакт'),L('Defeat the opposing alliance','Разгромить вражеский союз'),
      L('Accumulate ','Собрать ')+number(m.goal*1000)+L(' gold',' золотых')][m.win]);
    q('.at-also').hidden=!m.normal || ![1,3,5].includes(m.win);
    q('.at-loss').hidden=m.loss===0;
    const days=en ? (m.limit===1 ? 'day' : 'days') : {one:'день',few:'дня',many:'дней'}[new Intl.PluralRules('ru').select(m.limit)] || 'дней';
    text('.at-condition',['',L('Hold the specified town or castle','Удержать указанный город или замок'),L('Keep the hero alive','Сохранить жизнь герою'),L('Win within ','Победить за ')+m.limit+' '+days][m.loss]);
    text('.at-desc',m.description);
    q('.at-desc').lang=/[а-яё]/i.test(m.description)?'ru':'en';
    q('details').open=false; q('details').hidden=!m.description;
    text('.at-go',m.name);
    q('.at-info').scrollTop=0;
    q('.at-img').setAttribute('aria-label',L('Terrain of “'+m.name+'”','Рельеф карты «'+m.name+'»'));
    paint();
  }
  function paint() {
    if (!dlg.open || !selected) return;
    const counters=draw(q('.at-img'),selected,q('.at-settlements').checked);
    const legend=q('.at-biomes'); legend.replaceChildren();
    counters.map((n,i)=>({n,i})).filter(t=>t.n>0).sort((a,b)=>b.n-a.n).slice(0,4).forEach(({n,i})=>{
      const item=document.createElement('span');
      item.style.setProperty('--swatch',terrain[i]);
      item.textContent=biome[i];item.title=number(n)+L(n===1?' tile':' tiles',' клеток');legend.append(item);
    });
  }

  function filter() {
    const f=new FormData(q('form'));
    const terms=String(f.get('find')).trim().toLowerCase().split(/\s+/);
    const people=Number(f.get('seats'));
    matches=index.filter(m => (!f.get('side') || Number(m.expansion)===Number(f.get('side')))
      && (!f.get('size') || m.w===Number(f.get('size')))
      && (!f.get('level') || m.level===Number(f.get('level')))
      && (!people || (m.min<=people && m.max>=people))
      && terms.every(term=>(m.name+' '+m.file+' '+m.description).toLowerCase().includes(term)));
    text('.at-found',matches.length+' / '+index.length);
    const list=q('.at-rows');list.replaceChildren();
    matches.forEach((m,i)=>{
      const row=document.createElement('div');
      row.id='at-row-'+i;row.map=m;row.setAttribute('role','option');
      const label=document.createElement('span');label.textContent=m.name;
      const meta=document.createElement('small');meta.textContent=m.w+' × '+m.h;
      row.append(label,meta); row.title=plate(m)+' · '+levels[m.level]; list.append(row);
    });
    if(!matches.length) list.removeAttribute('aria-activedescendant');
    show(matches.includes(selected)?selected:matches[0]);
  }
  function reset() {
    q('form').reset();filter();
    q('input[type=search]').focus();
  }
  function players(n) {
    if(en)return n===1?'One player':n+' players';
    return n===1?'Один игрок':n+' '+(n<=4?'игрока':'игроков');
  }
  function setup() {
    dlg=document.createElement('dialog');dlg.id='h2-atlas';
    dlg.lang=en?'en':'ru';dlg.setAttribute('aria-labelledby','at-heading');
    dlg.innerHTML=`
      <div class="at-frame">
        <div class="at-head">${compass}<div><small>Heirs of Might &amp; Myth II</small><h2 id="at-heading">${L('Scenario Atlas','Атлас сценариев')}</h2></div>
        <button class="at-close" type="button" aria-label="${L('Close atlas','Закрыть атлас')}" title="${L('Close atlas (Esc)','Закрыть атлас (Esc)')}">×</button></div>
        <form autocomplete="off">
          <label class="at-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg><input type="search" name="find" placeholder="${L('Find a scenario','Найти сценарий')}" aria-label="${L('Scenario name, file or description','Название, файл или текст описания')}"></label>
          <select name="side" aria-label="${L('Edition','Издание')}"><option value="">${L('Both editions','Оба издания')}</option><option value="0">The Succession Wars</option><option value="1">The Price of Loyalty</option></select>
          <select name="size" aria-label="${L('Map size','Размер карты')}"><option value="">${L('All sizes','Все размеры')}</option></select>
          <select name="level" aria-label="${L('Difficulty','Сложность')}"><option value="">${L('All difficulties','Любая сложность')}</option></select>
          <select name="seats" aria-label="${L('Human players','Число живых игроков')}"><option value="">${L('Players','Число игроков')}</option></select>
          <button type="button" class="at-reset">${L('Reset','Сбросить')}</button>
        </form>
        <div class="at-main">
          <div class="at-index">
            <div class="at-caption">${L('Scenarios','Сценарии')} <span class="at-found" aria-live="polite"></span></div>
            <div role="listbox" class="at-rows" tabindex="0" aria-label="${L('Scenarios','Сценарии')}"></div>
          </div>
          <div class="at-empty" hidden>${L('No scenarios match these filters.','Сценариев с такими параметрами нет.')}<button type="button" class="at-reset">${L('Clear filters','Сбросить фильтры')}</button></div>
          <div class="at-card">
            <div class="at-view">
              <div class="at-chart"><canvas class="at-img" role="img"></canvas></div>
              <div class="at-biomes"></div>
              <label class="at-switch"><input type="checkbox" class="at-settlements">${L('Show towns and castles','Показать города и замки')}</label>
            </div>
            <div class="at-info">
              <small class="at-pack"></small><h3 class="at-title"></h3><div class="at-file"></div>
              <dl><dt>${L('Map size','Размер')}</dt><dd class="at-size"></dd>
              <dt>${L('Difficulty','Сложность')}</dt><dd class="at-level"></dd>
              <dt>${L('Total players','Сторон')}</dt><dd class="at-count"></dd>
              <dt>${L('Human players','Игроков за ПК')}</dt><dd class="at-seats"></dd></dl>
              <div class="at-goal"><small>${L('Objective','Цель')}</small><p class="at-victory"></p><p class="at-also">${L('You can also win by defeating all opponents.','Можно также победить всех противников.')}</p></div>
              <div class="at-loss"><small>${L('Additional condition','Ограничение')}</small><p class="at-condition"></p></div>
              <details><summary>${L('In-game description','Описание из игры')}</summary><p class="at-desc"></p></details>
              <p class="at-route">${L('In the New Game menu, choose','В меню новой игры выберите сценарий')} ${L('“','«')}<strong class="at-go"></strong>${L('”','»')}.</p>
            </div>
          </div>
        </div>
      </div>`;
    document.body.append(dlg);
    for(const key of ['size','level','seats']) {
      const values=key==='size'?[...new Set(index.map(m=>m.w))].sort((a,b)=>a-b)
        :key==='level'?[...new Set(index.map(m=>m.level))].sort():[1,2,3,4,5,6];
      for(const v of values) q('select[name='+key+']').append(option(v,key==='size'?(sizes[v]||L('Map','Карта'))+' · '+v+' × '+v:key==='level'?levels[v]:players(v)));
    }
    q('form').addEventListener('input',filter);
    q('form').onsubmit=e=>{ e.preventDefault(); q('.at-rows').focus(); };
    q('.at-settlements').onchange=paint;
    q('.at-close').onclick=close;
    for(const b of dlg.querySelectorAll('.at-reset')) b.onclick=reset;
    q('.at-rows').onclick=e=>{
      const row=e.target.closest('[role=option]');
      if(row){show(row.map);q('.at-rows').focus({preventScroll:true});}
    };
    dlg.oncancel=e=>{e.preventDefault();close();};
    dlg.onclick=e=>{if(e.target===dlg)close();};
    dlg.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape') {e.preventDefault();close();return;}
      if(e.target.tagName==='SELECT')return;
      if(e.target.matches('input') && !['ArrowUp','ArrowDown'].includes(e.key))return;
      const i=matches.indexOf(selected);
      const nav={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:matches.length-1,PageUp:i-8,PageDown:i+8};
      if(matches.length && Object.hasOwn(nav,e.key)) {
        e.preventDefault();show(matches[Math.max(0,Math.min(nav[e.key],matches.length-1))]);
      }
    };
    resizeObserver=new ResizeObserver(()=>{cancelAnimationFrame(redraw);redraw=requestAnimationFrame(paint);});
    resizeObserver.observe(q('.at-chart'));
  }
  function open() {
    if(dlg?.open)return;
    focusBefore=document.activeElement;
    if(!dlg) {
      index=window.AtlasData||[];
      selected=index.find(m=>m.name==='Enroth')||index[0];setup();
    }
    dlg.showModal(); filter();window.Score?.scene('castle');
    q('[aria-selected=true]')?.scrollIntoView({block:'center'});
    q('input[type=search]').focus({preventScroll:true});
  }
  function close() {
    if(!dlg?.open)return;
    dlg.close();focusBefore?.focus?.({preventScroll:true});window.Score?.scene('map');
  }
  window.Atlas=Object.freeze({open,close,get isOpen(){return Boolean(dlg?.open);}});
})();
