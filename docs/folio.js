// SPDX-License-Identifier: GPL-2.0-or-later
// The engine owns the modal window, all hit testing, eligibility, mana and
// casts. This surface only paints the current visible spread at display DPI.
window.HeirsFolio = (() => {
    'use strict';
    const base = document.getElementById('canvas');
    const table = document.getElementById('table');
    const sheet = document.createElement('canvas');
    sheet.id = 'folio';
    sheet.setAttribute('aria-hidden', 'true');
    sheet.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:8;pointer-events:none;display:none';
    table.append(sheet);
    const c = sheet.getContext('2d');
    const parchment = HeirsMedia.picture();
    const realm = HeirsMedia.picture();
    realm.onload=()=>{ if (page && !paused) paint(); };
    const L = (en,ru) => window.English ? en : ru;
    const tau = Math.PI * 2;
    const gold = '#ffd888', ink = '#432311', red = '#81261e';
    let page = null, paused = false, dirty = false, hover = null;
    let W = 0, H = 0, scale = 1, left = 0, top = 0;
    let pointer = null;
    const centerX = obj => obj.x + obj.w / 2;
    const centerY = obj => obj.y + obj.h / 2;
    // A small compositor layer carries the orbiting light. No per-frame
    // redraws of the codex and no animation work outside the modal.
    const flare = document.createElement('canvas');
    flare.width = flare.height = 256;
    flare.setAttribute('aria-hidden', 'true');
    flare.style.cssText = 'display:none;position:absolute;pointer-events:none;z-index:8';
    table.append(flare);
    const motes=flare.getContext('2d');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let drift=null;
    function kindle(x,y,r) {
        if (!motes || !flare.animate || reduced.matches) return;
        if (!drift) {
            motes.translate(128,128);
            for(let j=0;j<3;j++) {
                motes.rotate(j===0?-.5:2.11);
                const g=motes.createRadialGradient(0,-92,0,0,-92,33);
                g.addColorStop(0,'#fffde3');g.addColorStop(.16,'#ffed96c9');g.addColorStop(1,'#f4a11a00');
                motes.fillStyle=g;motes.fillRect(-34,-126,68,68);
                for(let i=1;i<12;i++) {
                    motes.save();motes.rotate(-i*.058);
                    motes.globalAlpha=1-i/12;
                    motes.fillStyle='#fff6ae';
                    motes.beginPath();motes.arc(0,-92,3.3-i*.23,0,tau);motes.fill();
                    motes.restore();
                }
                motes.fillStyle='#fffde5';
                motes.fill(new Path2D('M0 -110 Q1 -94 13 -92 Q1 -90 0 -74 Q-1 -90 -13 -92 Q-1 -94 0 -110'));
            }
            drift=flare.animate([{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:14900,iterations:Infinity});
        }
        const side=r*scale*256/92;
        flare.style.left=(left+x*scale-side/2)*100/sheet.width+'%';
        flare.style.top=(top+y*scale-side/2)*100/sheet.height+'%';
        flare.style.setProperty('width',side*100/sheet.width+'%','important');
        flare.style.setProperty('height',side*100/sheet.height+'%','important');
        flare.style.display='block';
        if(drift.playState==='paused')drift.play();
    }
    function extinguish() {
        flare.style.display='none';
        if(drift)drift.pause();
    }
    function begin(x,y,w,h,points,maxPoints,filter,cast,start,total) {
        page = {x,y,w,h,points,maxPoints,filter,cast,start,total,spells:[],controls:[]};
        if (!cast) {
            const family=['knight','barbarian','sorceress','warlock','wizard','necro'][window.HeirsHero?.view?.race] || 'dusk';
            const src=family==='necro'?'art/ossuary.png':'art/'+family+'.webp';
            if (realm.getAttribute('src')!==src) realm.src=src;
        }
        paused = false;
        dirty = true;
        hover = null;
    }
    function control(id,x,y,w,h) {
        if (page) page.controls.push({id,x,y,w,h});
    }
    function spell(gameId,level,cost,uses,enabled,x,y,w,h) {
        // Spell::NONE is zero. The painter starts with Fireball at zero.
        if (page) page.spells.push({id:gameId-1,level,cost,uses,enabled,x,y,w,h});
    }
    function close() {
        extinguish();
        page = hover = snapshot = null;
        dirty = paused = false;
        sheet.style.display = 'none';
        HeirsMedia.rest(sheet);
    }
    // The engine composites native modal dialogs into its indexed framebuffer.
    // During that modal loop reveal only its changed scanlines. This keeps the
    // current illuminated spread behind a popup and leaves popup pixels live.
    let snapshot = null, popupShown = false;
    function revealDialog(heap,ptr,w,h) {
        if (popupShown || !snapshot || w!==W || h!==H) return;
        const mid = w>>1, center = h>>1;
        const lo = Math.max(0,mid-196), hi=Math.min(w,mid+196);
        const changed = (x,y) => heap[ptr+y*w+x]!==snapshot[y*w+x];
        let leftEdge=mid,rightEdge=mid;
        for(let y=center-6;y<=center+6;y++) {
            for(let x=lo;x<hi;x++) {
                if(changed(x,y)) {
                    leftEdge=Math.min(leftEdge,x);
                    rightEdge=Math.max(rightEdge,x);
                }
            }
        }
        // Other render updates may arrive first. Leave the original visible
        // until a centered panel is present.
        if (mid-leftEdge<60 || rightEdge-mid<60) return;
        // The game draws the panel symmetrically but casts its shadow to
        // the lower left. Mirror the right edge to keep that shadow hidden.
        const radius=Math.min(mid-leftEdge,rightEdge-mid+1);
        leftEdge=mid-radius;
        rightEdge=mid+radius-1;
        let first=h, last=-1;
        const spans=[];
        for(let y=0;y<h;y++) {
            let pixels=0;
            for(let x=rightEdge-5;x<=rightEdge;x++) if(changed(x,y))pixels++;
            if(pixels>=4) { first=Math.min(first,y);last=Math.max(last,y); }
        }
        if(last-first<30 || first>center || last<center) return;
        // The scrollwork above the frame is not rectangular.
        for(let y=Math.max(0,first-42);y<first;y++) {
            let start=-1,tail=-1;
            for(let x=leftEdge;x<=rightEdge;x++) {
                if(!changed(x,y)) continue;
                if(start>=0 && x-tail>4) {
                    if(tail>start) spans.push([start,y,tail-start+1]);
                    start=-1;
                }
                if(start<0)start=x;
                tail=x;
            }
            if(start>=0 && tail>start) spans.push([start,y,tail-start+1]);
        }
        for(let y=first;y<=last;y++) spans.push([leftEdge,y,rightEdge-leftEdge+1]);
        c.fillStyle='#02061168';
        c.fillRect(0,0,W,H);
        c.save();
        c.setTransform(1,0,0,1,0,0);
        for(const [x,y,n] of spans) {
            const l=Math.floor(left+x*scale), t=Math.floor(top+y*scale);
            c.clearRect(l,t,Math.ceil(left+(x+n)*scale)-l,Math.ceil(top+(y+1)*scale)-t);
        }
        c.restore();
        sheet.style.display='block';
        popupShown=true;
    }
    function suspend(value) {
        extinguish();
        popupShown=false;
        paused = value;
        sheet.style.display = 'none';
        dirty = !!page;
        if (!value && page) paint();
    }
    function display(heap,ptr,w,h) {
        if (!page) return;
        HeirsMedia.wake(sheet);
        if (paused) { revealDialog(heap,ptr,w,h); return; }
        if (W !== w || H !== h || sheet.width !== base.width*2 || sheet.height !== base.height*2) {
            W = w;
            H = h;
            sheet.width = base.width * 2;
            sheet.height = base.height * 2;
            scale = Math.min(sheet.width/w, sheet.height/h);
            left = (sheet.width - w*scale)/2;
            top = (sheet.height - h*scale)/2;
            dirty = true;
        }
        if (dirty) {
            snapshot=heap.slice(ptr,ptr+w*h);
            paint();
        }
    }
    function updateHover() {
        if (!page || paused || !pointer) return null;
        const bounds = base.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return null;
        const x = ((pointer.x-bounds.left)*sheet.width/bounds.width-left)/scale;
        const y = ((pointer.y-bounds.top)*sheet.height/bounds.height-top)/scale;
        const contains = v => x>=v.x && x<v.x+v.w && y>=v.y && y<v.y+v.h;
        return page.controls.find(contains) || page.spells.find(contains) || null;
    }
    base.addEventListener('pointermove',event => {
        pointer = {x:event.clientX,y:event.clientY};
        if (page && !paused && updateHover() !== hover) paint();
    },{passive:true});
    base.addEventListener('pointerleave',() => {
        pointer = null;
        if (page && hover && !paused) paint();
    },{passive:true});
    function text(str,x,y,size,color=ink,width=200,style='bold') {
        c.fillStyle = color;
        c.font = style + ' ' + size + 'px Georgia, "Times New Roman", serif';
        c.textBaseline = 'middle';
        c.textAlign = 'center';
        c.fillText(str,x,y,width);
    }
    function radial(x,y,r,...colors) {
        const g = c.createRadialGradient(x,y,0,x,y,r);
        colors.forEach((v,i) => g.addColorStop(i/(colors.length-1),v));
        return g;
    }
    function stripe(x,y,w,h,...colors) {
        const g = c.createLinearGradient(x,y,x+w,y+h);
        colors.forEach((v,i) => g.addColorStop(i/(colors.length-1),v));
        return g;
    }
    function finish(fill,stroke,width) {
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
    }
    function disc(x,y,r,fill,stroke,width=.7) {
        c.beginPath();c.arc(x,y,r,0,tau);finish(fill,stroke,width);
    }
    function shape(path,fill,stroke,width=.7) {
        const p = new Path2D(path);
        if (fill) { c.fillStyle=fill;c.fill(p); }
        if (stroke) { c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p); }
    }
    function line(x0,y0,x1,y1,tone,width=.65) {
        c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);finish(null,tone,width);
    }
    function star(x,y,r,fill) {
        c.save(); c.translate(x,y); c.scale(r,r);
        shape('M0 -1 Q.12 -.1 .76 0 Q.12 .1 0 1 Q-.12 .1 -.76 0 Q-.12 -.1 0 -1',fill);
        c.restore();
    }
    function rule(x,y,r,color='#955b31') {
        line(x-r,y,x-4,y,color,.48);
        line(x+4,y,x+r,y,color,.48);
        star(x,y,4,color);
        disc(x-r,y,1,color); disc(x+r,y,1,color);
    }
    function cartouche(x,y,w,h,hi=false) {
        const xx=x-w/2, yy=y-h/2;
        c.save(); c.translate(xx,yy);
        c.beginPath();c.moveTo(0,h/2);c.lineTo(7,0);c.lineTo(w-7,0);c.lineTo(w,h/2);
        c.lineTo(w-7,h);c.lineTo(7,h);c.closePath();
        finish(stripe(0,0,0,h,hi?'#436371':'#304151','#071723','#112832'),'#38231a',2.2);
        finish(null,stripe(0,0,0,h,'#fff1ad','#b17a38','#e5bd70'),1);
        star(8,h/2,3.5,gold);star(w-8,h/2,3.5,gold);
        c.restore();
    }
    function dial(x,y,r,alpha) {
        c.save(); c.translate(x,y); c.globalAlpha*=alpha;
        const hue='#89502a';
        for (const k of [1,.97,.83,.68,.63]) disc(0,0,r*k,null,hue,k===1?.8:.45);
        for (let i=0;i<96;i++) {
            c.rotate(tau/96);
            line(0,-r*.97,0,-r*(i%8===0?.8:i%2===0?.89:.94),hue,i%8===0?.85:.38);
            if (i%8===0) {
                star(0,-r*.74,3.2,hue);
                line(0,-r*.68,r*.34,r*.589,hue,.42);
                line(0,-r*.68,-r*.34,r*.589,hue,.42);
            }
        }
        c.restore();
    }
    const roman = ['','I','II','III','IV','V'];
    function spellName(s) { return window.Sorcery.name(s.id); }
    function cost(s) { return s.uses ? '×'+s.uses : String(s.cost); }
    function emblem(s,x,y,r) {
        c.save();
        if (!s.enabled) { c.filter='grayscale(85%)'; c.globalAlpha=.7; }
        c.shadowColor='#35170882'; c.shadowBlur=2.5*scale; c.shadowOffsetY=scale*1.4;
        disc(x,y,r,'#392018');
        c.shadowColor='transparent';
        window.Sorcery.icon(c,s.id,x,y,r);
        c.restore();
    }
    function entry(s) {
        const x=centerX(s);
        const y=page.y+49+78*Math.floor((page.spells.indexOf(s)%6)/2);
        const hot = s===hover;
        if (hot) {
            disc(x,y,34,radial(x,y,34,'#fff8bd','#ffe87db3','#ffb74200'));
            dial(x,y,23.7,.8);
        }
        const r=Math.min(hot?20.6:19.5,s.w*.6+2,s.h*.49+1);
        emblem(s,x,y,r);
        const bx=x+r*.8, by=y+r*.69;
        disc(bx,by,7.5,'#3f2717','#f5ce77',.85);
        disc(bx,by,6.2,s.enabled?'#143864':'#663b34','#bb965a',.45);
        text(cost(s),bx,by+.45,8.7,'#ffebbf',12);
        const label=spellName(s);
        const color=!s.enabled?'#7c5b43':hot?red:ink;
        c.font='bold 10.3px Georgia, "Times New Roman", serif';
        const words=label.split(' ');
        if (words.length>1 && c.measureText(label).width>84) {
            const split=words.length===3 && words[0].length>6?1:Math.ceil(words.length/2);
            text(words.slice(0,split).join(' '),x,y+27,9.6,color,73);
            text(words.slice(split).join(' '),x,y+37.4,9.6,color,73);
        }
        else text(label,x,y+28,10.3,color,73);
    }
    function showcase(s,x,y) {
        const title = page.filter===2 ? L('Battle magic','Боевая магия') : L('Adventure magic','Походная магия');
        text(title,x,y-105,13,red,159,'italic bold');
        rule(x,y-93,58);
        dial(x,y-14,67,.68);
        dial(x,y-14,49,.27);
        if (!s) {
            star(x,y-14,40,'#89452699');
            text(L('No spells learned','Нет заклинаний'),x,y+74,12.5,ink,152,'italic');
            return;
        }
        emblem(s,x,y-14,39);
        text(spellName(s),x,y+68,14,ink,169);
        const details = [L('Level ','Уровень ')+roman[s.level],s.uses?L('Uses ','Заряды ')+s.uses:L('Mana ','Мана ')+s.cost];
        text(details.join('   ·   '),x,y+85,10.5,red,165,'normal');
        rule(x,y+98,46);
    }
    function ribbon(obj) {
        const id=obj.id, hot=hover===obj, active=id===page.filter+2;
        const x=centerX(obj), y=centerY(obj);
        c.save();c.translate(x,y);
        const velvet=hot?'#c35b1f':id===5?'#922519':id===2?'#1a488c':id===3?'#155347':'#662942';
        if (id>=2) {
            const h=obj.h/2, w=obj.w/2+.8;
            c.beginPath();
            c.moveTo(-w,-h-2);c.lineTo(w,-h-2);c.lineTo(w,h+5);
            c.lineTo(0,h-.4);c.lineTo(-w,h+5);c.closePath();
            finish(stripe(-w,0,2*w,0,'#150e10',velvet,velvet,velvet,'#150e10'),'#44210a',2.5);
            finish(null,hot?'#fff3c3':'#e6b56f',1.1);
            line(-w+2,-h,w-2,-h,'#5d3d2b',1);
            for(const sign of [-1,1]) {
                line(sign*(w-2.4),-h+1,sign*(w-2.4),h+.5,'#f6ce89a8',.5);
                line(sign*(w-2.4),h+.5,0,h-4,'#f6ce89a8',.5);
            }
            star(0,-h+7,4,active?'#fff9bd':gold);
            if(id!==2) star(0,h-9,active?5:3,active?'#fff9bd':gold);
            if(active || hot) disc(0,0,22,radial(0,0,22,'#ffce52bd','#f0972100'));
        }
        const r=Math.min(13.2,obj.w/2-.35);
        disc(0,0,r+.9,'#4b2916');
        disc(0,0,r,stripe(0,-r,0,2*r,'#fff5bd','#885222','#f4c463','#8d4020'));
        disc(0,0,r-1.8,radial(-4,-5,r*1.48,hot?'#ffdb64':id===5?'#ef6947':id===2?'#62b8fe':'#437988',velvet,'#140d1c'),'#422219',.8);
        const bright=active?'#fff9ae':'#fff2bb';
        if (id<2) {
            if(id===1)c.scale(-1,1);
            shape('M5 -7 L-6 0 L5 7 L2 0 Z',bright,'#57341e',.45);
        }
        else if (id===2) {
            text(String(page.points),0,.4,10.7,'#edfbff',18);
            text(String(page.maxPoints),0,17,9,'#ffe7b4',18);
        }
        else if(id===3) {
            shape('M-6 6 Q-10 -5 6 -7 Q8 7 -5 6 Z','#9debb4',bright,.9);
            shape('M-8 8 Q-4 3 4 -5 M-2 2 L-3 -3 M0 0 L4 0',null,'#194333',1);
        }
        else if(id===4) {
            for(const sign of [-1,1]) {
                c.save();c.scale(sign,1);
                shape('M-7 -7 L-3 -5 L4 4 L2 5 L-6 -4 Z','#f3ebd4','#43351c',.6);
                line(4,4,7,7,gold,1.5);line(1,6,6,1,gold,1.4); c.restore();
            }
        }
        else {
            line(-4.5,-4.5,4.5,4.5,bright,2);
            line(-4.5,4.5,4.5,-4.5,bright,2);
        }
        c.restore();
    }
    function caption() {
        if (hover && 'cost' in hover) {
            const extra=hover.enabled?'':L('Unavailable','Недоступно');
            return [spellName(hover),L('Level ','Уровень ')+roman[hover.level],
                hover.uses?L('Uses ','Заряды ')+hover.uses:L('Mana ','Мана ')+hover.cost,extra].filter(Boolean).join('   ·   ');
        }
        if (hover) {
            return [L('Previous page','Назад'),L('Next page','Далее'),
                L('Spell points','Очки магии')+'   '+page.points+' / '+page.maxPoints,
                L('Adventure spells','Походная магия'),L('Combat spells','Боевая магия'),
                L('Close spellbook','Закрыть книгу')][hover.id];
        }
        if(!page.spells.length && page.controls.some(s=>s.id===4)) return L('Use the crossed swords to view combat spells','Скрещённые мечи открывают боевую магию');
        return page.cast?L('Choose a spell to cast','Выберите заклинание'):L('Select a spell to inspect it','Выберите заклинание для просмотра');
    }
    function paint() {
        if (!page || !W || paused || !c || !window.Sorcery || !parchment.naturalWidth) return;
        try {
            const {x,y,w,spells,controls} = page;
            const cx=x+w/2;
            const cy=y+127;
            hover=updateHover();
            dirty=false;
            c.setTransform(1,0,0,1,0,0);
            c.clearRect(0,0,sheet.width,sheet.height);
            c.setTransform(scale,0,0,scale,left,top);
            c.lineJoin='round'; c.lineCap='round';
            c.imageSmoothingQuality='high';
            if (!page.cast) {
                c.fillStyle='#102434'; c.fillRect(0,0,W,H);
                if (realm.complete && realm.naturalWidth) {
                    const k=Math.max(W/realm.naturalWidth,H/realm.naturalHeight);
                    c.drawImage(realm,(W-k*realm.naturalWidth)/2,(H-k*realm.naturalHeight)/2,k*realm.naturalWidth,k*realm.naturalHeight);
                }
            }
            c.fillStyle=radial(cx,cy,Math.hypot(W,H)*.55,'#0b111694','#071325c9','#030711ec');
            c.fillRect(0,0,W,H);
            c.save();
            c.shadowColor='#000d';c.shadowBlur=scale*24;c.shadowOffsetY=scale*8;
            c.drawImage(parchment,cx-279,cy-174,558,348);
            c.restore();
            const title=page.filter===2?L('Combat spells','Боевая магия'):L('Adventure spells','Походная магия');
            cartouche(cx,y-44,195,27);
            text(title,cx,y-43,14,'#ffe8bd',164);
            const leaf=Math.floor(page.start/12)+1;
            const leaves=Math.max(1,Math.ceil(page.total/12));
            const runningTitle = page.filter===2 ? L('The art of war','Искусство войны') : L('The art of travel','Искусство странствий');
            text(runningTitle,cx-111,y+2,11.2,red,138,'italic');
            rule(cx-111,y+12,50);
            if(spells.length>6) {
                text(L('Folio ','Лист ')+leaf+'   /   '+leaves,cx+111,y+2,11.2,red,135,'italic');
                rule(cx+111,y+12,50);
            }
            else {
                showcase(spells.includes(hover)?hover:spells[0],cx+113,cy+1);
            }
            for(const s of spells) entry(s);
            if (!spells.length) {
                dial(cx-111,cy,65,.65);
                star(cx-111,cy,42,'#92493087');
            }
            if(spells.length<=6 && leaves>1) text(leaf+' / '+leaves,cx-110,y+258,10,red,80,'italic');
            for(const obj of controls) ribbon(obj);
            cartouche(cx,y+370,294,23,!!hover);
            text(caption(),cx,y+370.5,11.8,'#fce5ae',265,'normal');
            sheet.style.display='block';
            if (spells.length<=6 && spells.length) kindle(cx+113,cy-13,46);
            else if (spells.includes(hover) && hover.enabled) kindle(centerX(hover),y+49+78*Math.floor((spells.indexOf(hover)%6)/2),21.5);
            else extinguish();
        } catch(e) {
            // A missing image or unsupported API must never block native input.
            close();
            console.warn('Folio drawing failed',e.message);
        }
    }
    parchment.onload=() => { if (page) paint(); };
    parchment.src='art/codex.webp';
    return {begin, control, spell, close, suspend, display, get active(){return !!page && !paused;}};
})();
