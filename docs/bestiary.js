/* Gold creature index. All animation clocks below are cosmetic, separate from combat. */
(() => {
  'use strict';
  const en = window.English !== false;
  const L = (english, russian) => en ? english : russian;
  const units=window.Sprites?.units || [], stats=window.UnitStats || [], names=window.UnitNames || [];
  const factions=[L('Knight','Рыцарь'),L('Barbarian','Варвар'),L('Sorceress','Колдунья'),L('Warlock','Чернокнижник'),L('Wizard','Чародей'),L('Necromancer','Некромант'),L('Neutral','Нейтральные')];
  const scenes=['knight','barbarian','sorceress','warlock','wizard','necro','valley'];
  const faction=id=>[11,20,29,38,47,57,66].findIndex(last=>id<last);
  const sets=new Map();
  function track(id,mode) {
    const key=id+'/'+mode;
    if(sets.has(key))return sets.get(key);
    const unit=units[id], table=unit.seq;
    const stand=table[7][0] ?? 1;
    let order=[], tick=130;
    const delta=[2,4,6,8,10,13,16,18,22,24,26,33,41,44,49,51,53,55].includes(id)
      ? stats[id].speed-stats[id-1].speed : id>=62 ? stats[id].speed-stats[64].speed : 0;
    if(mode==='idle') {
      for(const seq of table.slice(8,8+unit.idleCount)) {
        if(unit.delay)order.push(stand,stand,stand);
        order.push(...seq);
      }
      tick=150;
    } else if(mode==='all') {
      order=unit.frames.map((_,n)=>n);
    } else if(mode==='walk') {
      order=table[2].slice();
      if(!order.length)order=table[5].slice();
      tick=unit.walk*(1-delta*.12)/Math.max(1,order.length);
    } else if(mode==='death') {
      order=[...table[13],...Array(5).fill(table[13].at(-1))];
    } else {
      const n=Number(mode);
      order=[...table[n],...table[n+1]];
      tick=unit.attack*(id===2 ? .78 : 1-delta*.08)/Math.max(1,order.length);
      order.push(stand,stand,stand);
    }
    if(!order.length)order=[stand];
    const value={id,order,tick:Math.max(42,Math.min(190,tick))};
    sets.set(key,value);return value
  }
  function render(ctx,m,n,x,y,width,height,left,hd,grounded=false){
    return Actors.fit(ctx,m.id,n,x,y-(grounded?height*.49:0),width,height,left);
  }
  window.drawUnit=function(ctx,id,x,y,maxWidth,maxHeight,timeMs=0,faceLeft=false) {
    if(!units[id])return false;
    const m=track(Number(id),'idle');
    const number=m.order[Math.floor(Math.max(0,timeMs)/m.tick)%m.order.length];
    return render(ctx,m,number,x,y,maxWidth,maxHeight,faceLeft,true);
  };

  let panel,selected=0, animation, mode='idle', paused=false, elapsed=0, tempo=1, flipped=false, hd=true;
  let lastRender='',lastTime, timer, previous, matches=[];
  const q=sel=>panel.querySelector(sel);
  const text=(sel,content)=>{q(sel).textContent=content;};
  const modes=[['idle',L('Idle','Ожидание')],['walk',L('Move','Движение')],['20',L('Attack','Атака')],['16',L('Attack up','Атака вверх')],['24',L('Attack down','Атака вниз')],
    ['30',L('Shoot','Выстрел')],['28',L('Shoot up','Выстрел вверх')],['32',L('Shoot down','Выстрел вниз')],['22',L('Breath','Дыхание')],['18',L('Breath up','Дыхание вверх')],
    ['26',L('Breath down','Дыхание вниз')],['14',L('Hit','Ранение')],['death',L('Death','Гибель')],['all',L('All frames','Все кадры')]];
  const numeral=n=>String(n).padStart(2,'0');
  function paint() {
    if(!panel.open||!animation)return;
    const canvas=q('.be-picture');
    const scale=Math.min(3,window.devicePixelRatio||1);
    const w=Math.round(canvas.clientWidth*scale),h=Math.round(canvas.clientHeight*scale);
    if(!w || !h)return;
    const slot=Math.floor(elapsed/animation.tick)%animation.order.length;
    const frame=animation.order[slot];
    const tag=[selected,w,h,frame,mode,hd,flipped,slot].join('/');
    if(lastRender===tag&&Actors.available(selected))return;
    lastRender=tag;
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
    const drawn=render(ctx,animation,frame,w/2,h*.84,w*.88,h*.69,flipped,hd,true);
    q('.be-blank').hidden=drawn;
    q('.be-slider').value=slot;
    text('.be-number',numeral(slot+1)+' / '+numeral(animation.order.length));
  }
  function loop(time) {
    if(!panel.open)return;
    if(!paused && lastTime)elapsed+=Math.min(150,time-lastTime)*tempo;
    lastTime=time;paint();timer=requestAnimationFrame(loop);
  }
  function pause(value) {
    paused=value;
    const btn=q('.be-pause');
    btn.title=paused?L('Play','Воспроизвести'):L('Pause','Пауза');btn.setAttribute('aria-label',btn.title);
    btn.innerHTML=paused?'<svg viewBox="0 0 24 24"><path d="M6 3L22 12 6 21Z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M5 4H10V20H5ZM14 4H19V20H14Z"/></svg>';
  }
  function setMode(next) {
    mode=next;animation=track(selected,mode);
    q('.be-mode').value=mode;
    elapsed=0;lastTime=0;
    q('.be-slider').max=animation.order.length-1;
    pause(false);paint();
  }
  function seek(position) {
    pause(true);
    const n=animation.order.length;
    elapsed=((position+n)%n+.01)*animation.tick;
    paint();
  }
  function step(direction) {seek(Number(q('.be-slider').value)+direction);}
  function choose(id) {
    if(!units[id])return;
    selected=id;
    const group=faction(id),u=units[id],s=stats[id];
    panel.dataset.group=group;
    text('.be-name',names[id]||u.key);
    text('.be-clan',factions[group]);
    text('.be-id',numeral(id+1)+' / '+units.length);
    q('.be-picture').setAttribute('aria-label',names[id]||u.key);
    q('.be-scene').style.setProperty('--be-art','url("art/'+scenes[group]+'.webp")');
    const data=[
      [L('Attack','Атака'),s.attack],[L('Defense','Защита'),s.defense],[L('Damage','Урон'),s.min===s.max?s.min:s.min+'–'+s.max],[L('Hit points','Здоровье'),s.hp],
      [L('Speed','Скорость'),s.speed],[L('Shots','Выстрелы'),s.shots||'—']
    ];
    const list=q('.be-stats');list.replaceChildren();
    for(const [name,val] of data) {
      const dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=name;dd.textContent=val;list.append(dt,dd);
    }
    const tags=[s.shots?L('Ranged','Стрелок'):L('Melee','Ближний бой'),s.flying&&L('Flying','Полёт'),s.wide&&L('Two hexes','Две клетки'),s.undead&&L('Undead','Нежить'),s.breath&&L('Line attack','Удар по линии')].filter(Boolean);
    text('.be-tags',tags.join('  ·  '));
    const selector=q('.be-mode');selector.replaceChildren();
    for(const [value,label] of modes) {
      if(!Number.isNaN(Number(value)) && !u.seq[Number(value)].length)continue;
      selector.add(new Option(label,value));
    }
    for(const item of q('.be-list').children) {
      const active=Number(item.dataset.id)===selected;
      item.setAttribute('aria-selected',String(active));
      if(active) {
        q('.be-list').setAttribute('aria-activedescendant',item.id);
        item.scrollIntoView({block:'nearest'});
      }
    }
    setMode([...selector.options].some(opt=>opt.value===mode)?mode:'idle');
  }

  function filter() {
    const search=q('.be-search').value.trim().toLowerCase().replaceAll('ё','е');
    const group=q('.be-house').value;
    matches=units.map((u,i)=>i).filter(i=>(group==='' || faction(i)===Number(group))
      && (names[i]+' '+units[i].key).toLowerCase().replaceAll('ё','е').includes(search));
    const list=q('.be-list');list.replaceChildren();
    for(const id of matches) {
      const item=document.createElement('div');
      item.id='be-unit-'+id;item.dataset.id=id;item.setAttribute('role','option');
      const thumbnail=document.createElement('canvas');thumbnail.width=104;thumbnail.height=100;
      thumbnail.setAttribute('aria-hidden','true');
      const view=track(id,'idle');
      render(thumbnail.getContext('2d'),view,units[id].seq[7][0],52,50,94,90,false,true);
      item.append(thumbnail,document.createTextNode(names[id]||units[id].key));
      list.append(item);
    }
    text('.be-results',matches.length+' / '+units.length);
    q('.be-missing').hidden=!!matches.length;
    q('.be-body').hidden=!matches.length;
    if(matches.length)choose(matches.includes(selected)?selected:matches[0]);
    else {animation=null;list.removeAttribute('aria-activedescendant');}
  }
  function reset() {
    q('.be-search').value='';q('.be-house').value='';filter();
  }
  function setup() {
    panel=document.createElement('dialog');panel.id='h2-bestiary';panel.lang=en?'en':'ru';panel.setAttribute('aria-labelledby','be-heading');
    panel.innerHTML=`<div class="be-frame">
      <div class="be-header">
        <svg viewBox="0 0 64 72" class="be-crest" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="M32 3L56 12V33Q56 54 32 68Q8 54 8 33V12ZM32 8L51 15V33Q51 50 32 62Q13 50 13 33V15Z"/>
          <path d="M23 46L38 45L30 39L28 34L22 33L19 29L25 24L28 17L31 22L40 17L38 23L45 28L42 38L46 46L40 43L40 50H22Z" fill="currentColor"/>
          <path d="M26 27L30 27L28 29Z" stroke="none" fill="#081523"/>
        </svg>
        <div><small>Heirs of Might &amp; Myth II</small><h2 id="be-heading">${L('Bestiary','Бестиарий')}</h2></div>
        <button type="button" class="be-close" aria-label="${L('Close bestiary','Закрыть бестиарий')}" title="${L('Close (Esc)','Закрыть (Esc)')}">×</button>
      </div>
      <div class="be-layout">
        <div class="be-index">
          <input type="search" class="be-search" aria-label="${L('Find a creature','Найти существо')}" placeholder="${L('Find a creature','Найти существо')}">
          <select class="be-house" aria-label="${L('Castle','Замок')}"><option value="">${L('All castles','Все замки')}</option></select>
          <small>${L('Creatures','Существа')} <span class="be-results" aria-live="polite"></span></small>
          <div class="be-list" role="listbox" tabindex="0" aria-label="${L('Choose a creature','Выберите существо')}"></div>
        </div>
        <div class="be-missing" hidden>${L('No creatures found.','Ничего не найдено.')}<button class="be-reset">${L('Clear search','Сбросить поиск')}</button></div>
        <div class="be-body">
          <div class="be-scene">
            <div class="be-light"></div>
            <svg class="be-seal" viewBox="-102 -102 204 204" aria-hidden="true" fill="none" stroke="currentColor">
              <circle r="100"/><circle r="97" stroke-dasharray="1 4"/><circle r="89"/>
              <path d="M0 -84L73 42H-73ZM0 84L73 -42H-73ZM-84 0L42 73V-73ZM84 0L-42 73V-73Z"/>
              <circle r="60" stroke-width="2" stroke-dasharray="1 5"/>
            </svg>
            <canvas class="be-picture" role="img"></canvas>
            <span class="be-blank" hidden>${L('Empty frame','Пустой кадр')}</span>
            <div class="be-tools">
              <button hidden disabled class="be-hd" aria-pressed="true" title="${L('Smooth edges','Сглаживать контуры')}">HD</button>
              <button class="be-flip" aria-pressed="false" title="${L('Mirror','Развернуть')}" aria-label="${L('Mirror','Развернуть')}">⇄</button>
            </div>
          </div>
          <div class="be-description">
            <small><span class="be-clan"></span><span class="be-id"></span></small>
            <h3 class="be-name" aria-live="polite"></h3>
            <p class="be-tags"></p>
            <dl class="be-stats"></dl>
            <small>${L('Animation','Анимация')}</small>
            <div class="be-choice">
              <select class="be-mode" aria-label="${L('Animation','Анимация')}"></select>
              <select class="be-rate" aria-label="${L('Playback speed','Скорость воспроизведения')}"><option value="0.25">¼×</option><option value="0.5">½×</option><option value="1" selected>1×</option><option value="1.5">${L('1.5×','1,5×')}</option><option value="2">2×</option></select>
            </div>
            <div class="be-control">
              <button class="be-prev" title="${L('Previous frame','Предыдущий кадр')}" aria-label="${L('Previous frame','Предыдущий кадр')}"><svg viewBox="0 0 24 24"><path d="M3 4H6V20H3ZM20 4L7 12L20 20Z"/></svg></button>
              <button class="be-pause"></button>
              <button class="be-next" title="${L('Next frame','Следующий кадр')}" aria-label="${L('Next frame','Следующий кадр')}"><svg viewBox="0 0 24 24"><path d="M18 4H21V20H18ZM4 4L17 12L4 20Z"/></svg></button>
              <output class="be-number"></output>
            </div>
            <input type="range" class="be-slider" min="0" max="1" value="0" step="1" aria-label="${L('Animation frame','Кадр анимации')}">
          </div>
        </div>
      </div>
    </div>`;
    document.body.append(panel);
    factions.forEach((name,i)=>q('.be-house').add(new Option(name,i)));
    q('.be-close').onclick=close;
    q('.be-list').onclick=e=>{const item=e.target.closest('[role=option]');if(item){choose(Number(item.dataset.id));q('.be-list').focus({preventScroll:true});}};
    q('.be-house').onchange=q('.be-search').oninput=filter;
    q('.be-reset').onclick=reset;
    q('.be-mode').onchange=e=>setMode(e.target.value);
    q('.be-rate').onchange=e=>tempo=Number(e.target.value);
    q('.be-hd').onclick=e=>{hd=!hd;e.currentTarget.setAttribute('aria-pressed',String(hd));paint();};
    q('.be-flip').onclick=e=>{flipped=!flipped;e.currentTarget.setAttribute('aria-pressed',String(flipped));paint();};
    q('.be-slider').oninput=e=>seek(Number(e.target.value));
    q('.be-next').onclick=()=>step(1);q('.be-prev').onclick=()=>step(-1);
    q('.be-pause').onclick=()=>pause(!paused);
    panel.onclick=e=>{if(e.target===panel)close();};
    panel.oncancel=e=>{e.preventDefault();close();};
    panel.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape'){e.preventDefault();close();return;}
      if(!animation || e.target.tagName==='SELECT' || e.target.type==='range')return;
      if(e.key==='ArrowUp'||e.key==='ArrowDown') {
        e.preventDefault();
        choose(matches[(matches.indexOf(selected)+(e.key==='ArrowUp'?-1:1)+matches.length)%matches.length]);return;
      }
      if(e.target.type==='search')return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
      if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();pause(!paused);}
    };
  }
  function open(id=0) {
    if(!units.length)return false;
    if(!panel)setup();
    if(!panel.open) {
      previous=document.body.classList.contains('play') ? document.getElementById('canvas') : document.activeElement;
      panel.showModal();
      if(!window.Gold?.playing)window.Score?.scene('battle');
      timer=requestAnimationFrame(loop);
    }
    selected=units[id]?Number(id):0;
    mode='idle';flipped=false;lastRender='';
    q('.be-flip').setAttribute('aria-pressed','false');
    reset();q('.be-list').focus({preventScroll:true});
    q('[aria-selected=true]')?.scrollIntoView({block:'center'});
    return true;
  }
  function close() {
    if(!panel?.open)return;
    panel.close();cancelAnimationFrame(timer);previous?.focus?.({preventScroll:true});
    if(!window.Gold?.playing)window.Score?.scene('map');
  }
  window.Bestiary=Object.freeze({open,close,get isOpen(){return !!panel?.open;}});
})();
