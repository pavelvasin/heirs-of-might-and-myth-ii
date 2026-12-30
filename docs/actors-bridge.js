// fheroes2 draws the battlefield in an indexed surface. The HD viewer keeps
// its animation indices and depth order, then places numbers in free space.
// All snapshots are owned bytes. Never retain a WebAssembly heap or pointer.
window.HeirsBattle = (() => {
    'use strict';
    let canvas, ctx, draft, scene, omenSlot, dirty = false, enabled = true;
    let scaleX = 0, scaleY = 0, offsetX = 0, offsetY = 0;
    const seen = new Set();
    const stats = { frames: 0, draws: 0, displays: 0, masked: 0, extended: 0, fallbacks: 0, errors: 0 };
    const warn = error => {
        if (stats.errors++ < 3) console.warn('Combat overlay', error);
    };

    function ready() {
        if (!enabled || !window.Actors || !window.Sprites || window.Gold?.pref?.hd === false) return false;
        if (!canvas?.isConnected) {
            canvas = document.getElementById('glass');
            ctx = canvas?.getContext('2d', { alpha: true });
            if (canvas) canvas.style.pointerEvents = 'none';
        }
        if (!ctx) return false;
        const base = document.getElementById('canvas');
        const w = base ? base.width * 2 : canvas.width, h = base ? base.height * 2 : canvas.height;
        if (canvas.width !== w || canvas.height !== h) {
            if (scene) scene.last = undefined;
            dirty = false;
        }
        HeirsMedia.wake(canvas, w, h);
        return !!(canvas.width && canvas.height);
    }

    function clear() {
        if (!dirty || !ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        dirty = false;
    }

    function reset() {
        window.Muster?.hide();
        clear();
        HeirsMedia.rest(canvas);
        window.HeirsLand?.reset?.();
        window.Actors?.endBattle?.();
        draft = scene = omenSlot = null;
        scaleX = scaleY = offsetX = offsetY = 0;
        seen.clear();
    }

    function begin(x, y, width, height) {
        try {
            if (!window.Gold?.pref.hd) reset();
            draft = ready() ? { x, y, width, height, actors: [], counters: [], layers: [], tails: new Set() } : null;
        } catch (e) {
            draft = null;
            warn(e);
        }
    }

    function prop(mem,ptr,kind,x,y,w,h,code,slot,action,frame,captain) {
        if (!draft || !window.HeirsLand?.prop) return false;
        const p=HeirsLand.prop(kind,x,y,w,h,code,slot,action,frame,captain,draft.tails);
        if (!p) return false;
        if (kind === 2) {
            // A morale event follows its owner's row, before the next row.
            // The same column may also contain a unit directly above it.
            const owner = draft.actors.slice().reverse().find(a => a.count && Math.abs(a.x - p.x) < 12);
            if (owner) {
                p.owner = owner.uid;
                p.slot = slot;
                // A redirected omen can end up outside the original image.
                // Keep a foreground sample for the whole destination range.
                const width = draft.width, height = draft.height;
                draft.layers.push({ decoration:p, left:0, top:0, width, height,
                    backdrop:mem.slice(ptr,ptr+width*height) });
                return true;
            }
        }
        const headroom=kind?26:4;
        const left=Math.max(0,Math.floor(p.x-p.w*.55-4)),top=Math.max(0,Math.floor(p.y-p.h-headroom));
        const width=Math.min(draft.width-left,Math.ceil(p.w*1.1+8)),height=Math.min(draft.height-top,Math.ceil(p.h+headroom+4));
        if (width<=0 || height<=0)return false;
        const backdrop=new Uint8Array(width*height);
        for(let j=0,a=ptr+top*draft.width+left;j<height;j++,a+=draft.width)
            backdrop.set(mem.subarray(a,a+width),j*width);
        draft.layers.push({decoration:p,left,top,width,height,backdrop});
        return true;
    }
    function banners(attacker,defender,phase,first,second){
        const mounts=draft?.layers.filter(a=>a.decoration?.kind===1);
        if(!mounts?.length||mounts.length!==Number(first)+Number(second))return false;
        for(const {decoration:p} of mounts)p.banner={index:p.reverse?defender:attacker,phase};
        return true
    }
    function reserve(x, y, width, height) {
        if (!draft) return;
        // RedrawTroopCount emits the bars in troop order. Reflection shifts
        // its lower edge 12px up (16px with a meter). Match the feet as well
        // as the direction, even when the unit has turned during retaliation.
        const owner = draft.actors.find(a => {
            if (!a.count || a.nativeBar) return false;
            const baseline = y + height + (a.flip ? 12 + height - 11 : 0);
            const reach = (x + width / 2 - a.x) * (a.flip ? -1 : 1) - (a.wide ? 22 : 0);
            return Math.abs(a.y - baseline) < 1 && reach >= 2 && reach < 44;
        });
        const bar = { x, y, width, height };
        if (owner) owner.nativeBar = bar;
        draft.counters.push(bar);
    }

    const live = a => a.count > 0 && !(a.flags & 128);
    const overlaps = (a, b) => a.left < b.right + 1 && a.right + 1 > b.left
        && a.top < b.bottom + 1 && a.bottom + 1 > b.top;
    const rect = (x, y, w, h) => ({ left:x, top:y, right:x+w, bottom:y+h });
    const propBox = p => rect(p.x - p.w/2, p.y - p.h, p.w, p.h);

    // The engine's 20 × 11 bar has a one-pixel border, a flat second scanline
    // identifying the spell tint, and an optional four-pixel HP strip. Never
    // erase a native popup or wall. A flying missile may cross the border.
    function readBar(bar, mem, start, stride) {
        const { x, y, width, height } = bar;
        bar.replaced = false;
        bar.cover = null;
        if (x < 0 || y < 0 || width !== 20 || (height !== 11 && height !== 15)
            || x + width > scene.width || y + height > scene.height) return;
        const pos = start + y*stride + x;
        const tone = mem[pos + stride + 1];
        const edge = tone === 118 ? 58 : 117;
        if (![141,94,118,188].includes(tone)) return;
        let damaged = 0;
        for (let i = 0; i < width; i++) {
            if (mem[pos+i] !== edge) damaged++;
            if (mem[pos+10*stride+i] !== edge) damaged++;
        }
        for (let j = 1; j < 10; j++) {
            if (mem[pos+j*stride] !== edge) damaged++;
            if (mem[pos+j*stride+width-1] !== edge) damaged++;
        }
        if (damaged) {
            // The plain bar uses ink 10, rim 117 and fill 140..151. Keep
            // foreign pixels (e.g. a missile tip) in both foreground masks.
            if (tone !== 141 || damaged > 5) return;
            const cover = new Uint8Array(11*width);
            let lost = 0;
            for (let j = 0; j < 11; j++) for (let i = 0; i < width; i++) {
                const v = mem[pos+j*stride+i];
                const rim = i === 0 || j === 0 || i === width-1 || j === 10;
                if (rim ? v !== edge : v !== 10 && (v < 140 || v > 151)) {
                    if (++lost > 16) return;
                    cover[j*width+i] = 1;
                }
            }
            bar.cover = cover;
        }
        bar.tone = tone;
        if (height === 15) {
            const hp = pos + 12*stride + 1;
            let fill = 1;
            while (fill < width-2 && mem[hp+fill] === mem[hp]) fill++;
            bar.health = fill / (width-2);
        }
        bar.replaced = true;
    }

    // Keep the standing silhouette inside its hex when two stacks touch.
    // Base spacing on the standing size, never on changing wing or sword
    // extents. Contact on a strike and overflight remain intentional.
    function formation(units) {
        for (const a of units) {
            a.baseHeight ??= a.h;
            a.h = a.baseHeight;
            const reach = Actors.measure(a.id) * a.baseHeight/2;
            for (const b of units) {
                if (a === b || (a.flags | b.flags) & 64) continue;
                const dx = Math.abs(a.x-b.x), dy = a.y-b.y;
                const span = reach + Actors.measure(b.id) * (b.baseHeight || b.h)/2;
                if (dx >= span + 3) continue;
                if (Math.abs(dy) < 1 && dx > 0) {
                    a.h = Math.min(a.h, a.baseHeight * Math.max(.74, (dx-4)/span));
                } else if (dy >= 36 && dx < span-3) {
                    a.h = Math.min(a.h, Math.max(a.baseHeight*.62, dy-3));
                }
            }
            a.bounds = Actors.bounds(a.id, a.frame, a.x, a.y, a.h, a.flip);
        }
    }

    function place(blocked, limit, x, y, w, h, candidates) {
        const tryAt = (cx, top) => {
            const l = Math.round(cx-w/2), t = Math.round(top);
            if (l < 2 || l+w > scene.width-2 || t < 3 || t+h > limit-2) return;
            const box = rect(l,t,w,h);
            if (!blocked.some(b => overlaps(box,b))) return box;
        };
        for (const [cx, top] of candidates) {
            const r = tryAt(cx,top);
            if (r) return r;
        }
        // Concentric search handles packed rows, top and bottom corners and
        // extremely large totals. Never clip text or obscure another number.
        for (let radius = 12; radius <= 252; radius += 12) {
            for (let d = 0; d <= radius; d += 12) {
                for (const sign of d ? [-1,1] : [1]) {
                    const r = tryAt(x+sign*d,y+radius) || tryAt(x+sign*d,y-radius)
                        || tryAt(x+radius,y+sign*d) || tryAt(x-radius,y+sign*d);
                    if (r) return r;
                }
            }
        }
    }

    function layout(mem, start, stride) {
        scene.badges = [];
        const units = scene.actors.filter(live);
        formation(units);
        const limit = scene.height - (window.Muster?.logOpen ? 130 : 0);
        // Defeat sets the count to zero at the start of the collapse.
        // Still reserve the falling silhouette for other stacks' badges.
        const blocked = scene.actors.map(a => live(a) ? a.bounds
            : Actors.bounds(a.id,a.frame,a.x,a.y,a.h,a.flip));
        const omens = [];
        for (const layer of scene.layers) {
            const p = layer.decoration;
            if (!p) continue;
            if (p.kind === 2) omens.push(p);
            else blocked.push(propBox(p));
        }
        for (const b of window.HeirsInk?.boxes || []) {
            if (b.w < scene.width && b.w > 15 && b.h > 15)
                blocked.push(rect(b.x-scene.x,b.y-scene.y,b.w,b.h));
        }
        if (window.HeirsLand?.ready?.()) {
            for (const bar of scene.counters) readBar(bar,mem,start,stride);
            for (const bar of scene.counters) {
                if (!bar.replaced) blocked.push(rect(bar.x,bar.y,bar.width,bar.height));
            }
            for (const a of units) {
                const bar = a.nativeBar;
                if (bar && !bar.replaced || a.y > limit + 1 || a.alpha < 128) continue;
                const { left, right, top, bottom } = a.bounds;
                const text = String(a.count >>> 0);
                const w = Math.max(21,Math.min(78,10+7*text.length)), h = bar?.health ? 19 : 16;
                const x = a.x, y = Math.max(a.y,bottom) + 2;
                const l = left - w/2 - 3, r = right + w/2 + 3;
                const sites = [[x,y],[a.flip?r:l,a.y-h],[a.flip?l:r,a.y-h],
                    [x,top-h-3],[x-12,y],[x+12,y],[l,a.y-h*2],[r,a.y-h*2]];
                const box = place(blocked,limit,x,y,w,h,sites);
                if (!box) continue;
                const side = !!(a.flags & 512);
                const anchorX = Math.max(left,Math.min(x,right));
                const badge = { ...box, uid:a.uid, text, side, anchorX, anchorY:a.y,
                    tone:bar?.tone, health:bar?.health };
                scene.badges.push(badge);
                blocked.push(badge);
            }
        }
        if (!omens.length) omenSlot = null;
        for (const p of omens) {
            const a = units.find(u => u.uid === p.owner);
            if (!a) continue;
            // Reserve the full wingspan throughout the stroke. A bird may
            // slide down only within its own clearance, not into the next row.
            const room = 59, y = a.y - a.h - room - 6;
            const offset = Math.ceil(Actors.measure(a.id)*a.h/2) + 41;
            const l = a.x-offset, r = a.x+offset;
            const sites = [[a.x,y],[a.x+8,y],[a.x-8,y],[a.x+16,y],[a.x-16,y],
                [l,y+25],[r,y+25],[l,y+45],[r,y+45],[l,a.y-room-4],[r,a.y-room-4]];
            if (omenSlot?.owner === a.uid) sites.unshift([omenSlot.x,omenSlot.top]);
            const slot = place(blocked,limit,a.x,y,62,room,sites);
            if (!slot) continue;
            blocked.push(slot);
            p.x = slot.left+31;
            omenSlot = { owner:a.uid, x:p.x, top:slot.top };
            p.y = slot.top+p.h+(p.row ? 1 : -1)*Math.min(13,p.slot*1.4)+(p.row ? 0 : 13);
            p.anchor = a;
        }
    }

    // A short pointer connects a displaced badge to its own stack. Paint
    // leaders first so they cannot cut across the face of another counter.
    function leader(x,y,box,color) {
        const l = Math.max(box.left,Math.min(box.right,x));
        const t = Math.max(box.top,Math.min(box.bottom,y));
        if (Math.hypot(l-x,t-y) < 4) return;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(l,t);
        ctx.strokeStyle='#09111be6';ctx.lineWidth=2;ctx.stroke();
        ctx.strokeStyle=color;ctx.lineWidth=.8;ctx.stroke();
    }
    function paintBadges() {
        for (const b of scene.badges) {
            leader(b.anchorX,b.anchorY,b,b.side?'#ffc683':'#aee1ff');
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 12px Georgia, serif';
        for (const b of scene.badges) {
            const {left:l,top:t,right:r,bottom:y} = b;
            const cx = (l+r)/2;
            const edge = b.side ? '#f1ad71' : '#92cef4';
            const body = b.side ? '#4e211c' : '#112a49';
            const aura = { 94:'#226844',118:'#886422',188:'#9b1d2b' }[b.tone];
            const face = ctx.createLinearGradient(l,t,l,y);
            face.addColorStop(0,aura || body);
            face.addColorStop(1,'#0b1118');
            ctx.beginPath();
            ctx.moveTo(l+3,t);ctx.lineTo(r-3,t);ctx.lineTo(r,t+3);ctx.lineTo(r,y-3);
            ctx.lineTo(r-3,y);ctx.lineTo(l+3,y);ctx.lineTo(l,y-3);ctx.lineTo(l,t+3);ctx.closePath();
            ctx.fillStyle=face;ctx.fill();
            ctx.lineWidth=2.4;ctx.strokeStyle='#090d18d9';ctx.stroke();
            ctx.lineWidth=1;ctx.strokeStyle=edge;ctx.stroke();
            ctx.fillStyle='#fff5db';ctx.fillText(b.text,cx,t+8.5,r-l-5);
            if (b.health) {
                ctx.fillStyle='#a13736';ctx.fillRect(l+3,y-4,r-l-6,2);
                ctx.fillStyle='#65df97';ctx.fillRect(l+3,y-4,Math.max(1,(r-l-6)*b.health),2);
            }
        }
    }

    // Full-field effects redraw an already composed battlefield. In those
    // frames a changed palette is illumination, not a foreground obstruction.
    function flash(mode, x = 0, y = 0) {
        const field = draft || scene;
        if (!field) return;
        field.flash = { mode, x, y };
        field.last = undefined;
    }

    function troop(mem, ptr, id, frame, x, y, flags, alpha, uid, count, mx, my, mw, mh) {
        if (!draft || !Actors.available(id)) return false;
        try {
            const unit = Sprites.units[id];
            // fheroes2 appends six shifted copies of the golem's stride
            // and a transition based on swordsman frame 3 (bin_info.cpp).
            // Movement coordinates already include the interpolated shift.
            const engineFrame = frame;
            if ((id === 40 || id === 41) && frame >= 40 && frame < 46) frame -= 34;
            if ((id === 5 || id === 6) && frame === 45) {
                frame = 3;
                y -= 1.15;
            }
            // fheroes2 corrects the Dwarves' fatal sequence to 49…55.
            // The seven painted collapse poses occupy ICN slots 47…53.
            // Keep the final fallen pose under the graveyard, too.
            if ((flags & 128) && (id === 21 || id === 22) && frame >= 49 && frame <= 55) frame -= 2;
            if (engineFrame !== frame) stats.extended++;
            if (!unit || !Actors.inspect(id, frame) || !Number.isFinite(x + y) || !ptr) {
                stats.fallbacks++;
                return false;
            }
            const wide = !!(flags & 2);
            const stand = unit.frames[unit.seq?.[7]?.[0] ?? 1];
            // The halfling standing frame includes an outlying registration
            // mark. Use the normal figure height rather than that image extent.
            const sourceHeight = id === 38 ? 55 : -(stand?.[1] || -66);
            const aspect = Math.max(0.4, Actors.measure(id));
            const h = Math.max(37, Math.min(101, sourceHeight * 1.03, (wide ? 101 : 51) / aspect));
            const reach = Math.ceil(h * 1.45 + 6);
            const left = Math.max(0, Math.floor(x - reach));
            const top = Math.max(0, Math.floor(y - h * 1.58 - 8));
            const width = Math.min(draft.width, Math.ceil(x + reach)) - left;
            const height = Math.min(draft.height, Math.ceil(y + h * .2 + 8)) - top;
            if (width <= 0 || height <= 0 || !alpha) return true;
            const backdrop = new Uint8Array(width * height);
            for (let j = 0, src = ptr + top * draft.width + left; j < height; j++, src += draft.width)
                backdrop.set(mem.subarray(src, src + width), j * width);
            draft.actors.push({
                id, frame, x, y, h, uid, flags, count, alpha,
                flip: !!(flags & 1), wide, name: window.UnitNames?.[id] || unit.key,
                left, top, width, height, backdrop, mx, my, mw, mh
            });
            draft.layers.push(draft.actors.at(-1));
            seen.add(id);
            return true;
        } catch (e) {
            warn(e);
            return false;
        }
    }

    // Respect anything drawn in front of this unit on the native surface,
    // including siege walls, popups and spell overlays. Consecutive pixels
    // become a single interval. Nearby units are layered in engine order.
    function clipForeground(mem, ptr, stride, a) {
        const { left, top, width, height, backdrop, mx, my, mw, mh } = a;
        const counters = scene.counters.filter(b => b.x < left + width && b.x + b.width > left
            && b.y < top + height && b.y + b.height > top);
        if (mw && mh) counters.push({ x: mx, y: my, width: mw, height: mh });
        const row = new Uint8Array(width);
        let path = null, blocked = 0;
        for (let j = 0; j < height; j++) {
            const y = top + j;
            const src = ptr + (scene.y + y) * stride + scene.x + left;
            let changed = 0;
            for (let i = 0, p = j * width; i < width; i++, p++) {
                const hide = mem[src + i] !== backdrop[p] ? 1 : 0;
                row[i] = hide;
                changed += hide;
            }
            for (const b of counters) {
                if (y < b.y || y >= b.y + b.height) continue;
                const x1 = Math.max(0, b.x - left), x2 = Math.min(width, b.x + b.width - left);
                if (x1 < x2) {
                    if (b.cover) {
                        const k = (y-b.y)*b.width + left-b.x;
                        for (let i=x1; i<x2; i++) row[i] = b.cover[k+i] || 0;
                    } else row.fill(b.replaced ? 0 : 1, x1, x2);
                    changed = 1;
                }
            }
            if (!changed) continue;
            if (!path) {
                path = new Path2D();
                path.rect(left, top, width, height);
            }
            for (let i = 0; i < width; i++) {
                if (!row[i]) continue;
                const start = i;
                while (i + 1 < width && row[i + 1]) i++;
                path.rect(left + start, y, i - start + 1, 1);
                blocked += i - start + 1;
            }
        }
        if (!path) return true;
        stats.masked++;
        // Large native modal windows can contain a few palette values that
        // happen to match the battlefield. Hide the fully covered unit.
        if (blocked > width * height * .92) return false;
        ctx.clip(path, 'evenodd');
        return true;
    }

    function paint(mem, ptr, stride, a) {
        const { id, frame, x, y, flags, h, wide, flip } = a;
        ctx.save();
        try {
            if (!scene.flash && !clipForeground(mem, ptr, stride, a)) return;
            ctx.globalAlpha = a.alpha / 255;
            const marked = flags & 16, selected = flags & 32, dead = flags & 128;
            if (!dead && (marked || selected)) {
                ctx.save();
                const ink = marked ? '#ffd394' : '#ffe575';
                ctx.beginPath();
                ctx.ellipse(x, y, wide ? 33 : 18, wide ? 6.2 : 5.1, 0, 0, Math.PI * 2);
                ctx.fillStyle = marked ? '#ea874446' : '#ffcd482a';
                ctx.fill();
                ctx.lineWidth = 1.15;
                ctx.shadowBlur = 3 * scaleY;
                ctx.shadowColor = ink;
                ctx.strokeStyle = ink;
                ctx.stroke();
                ctx.restore();
                ctx.shadowColor = ink;
                ctx.shadowBlur = 2.7 * scaleY;
            } else {
                ctx.shadowColor = '#100d2180';
                ctx.shadowBlur = 1.4 * scaleY;
                ctx.shadowOffsetY = 1.4 * scaleY;
            }
            if (scene.flash?.mode === 1) ctx.filter = 'brightness(1.65) saturate(.45)';
            else if (scene.flash?.mode === 2) ctx.filter = 'sepia(1) saturate(4.2) hue-rotate(-40deg)';
            else if (flags & 4) ctx.filter = 'grayscale(100%) brightness(1.16)';
            else if (flags & 8) {
                ctx.filter = 'grayscale(.9) sepia(1) hue-rotate(148deg) saturate(2)';
                ctx.globalAlpha *= .8;
            }
            if (Actors.draw(ctx, id, frame, x, y, h, flip)) stats.draws++;
            else stats.fallbacks++;
        } finally {
            ctx.restore();
        }
    }

    function display(mem, ptr, width, height) {
        if (!scene || !ctx || !enabled || !ptr || !width || !height) return;
        try {
            const { x, y, width: sw, height: sh } = scene;
            if (x < 0 || y < 0 || x + sw > width || y + sh > height || !scene.actors.length) {
                clear();
                return;
            }
            stats.displays++;
            // SDL_RenderSetLogicalSize fits the display, with letterboxing
            // when SDL's backing size differs from the logical resolution.
            const scale = Math.min(canvas.width / width, canvas.height / height);
            if (!scale) return;
            const dx = (canvas.width - width * scale) / 2;
            const dy = (canvas.height - height * scale) / 2;
            const start = ptr + y * width + x;
            let same = scaleX === scale && offsetX === dx && offsetY === dy && scene.last !== undefined;
            if (!scene.last) scene.last = new Uint8Array(sw * sh);
            // Display::render can also be called for a cursor or a dialog
            // without rebuilding the battlefield. Skip unchanged frames.
            for (let j = 0, p = start; j < sh; j++, p += width) {
                if (same) {
                    for (let i = 0, k = j * sw; i < sw; i++, k++) {
                        if (scene.last[k] !== mem[p + i]) { same = false; break; }
                    }
                }
                if (!same) scene.last.set(mem.subarray(p, p + sw), j * sw);
            }
            if (same && dirty) return;
            clear();
            scaleX = scaleY = scale;
            offsetX = dx;
            offsetY = dy;
            dirty = true;
            ctx.save();
            try {
                ctx.setTransform(scale, 0, 0, scale, dx + x * scale, dy + y * scale);
                ctx.beginPath();
                ctx.rect(0, 0, sw, sh);
                ctx.clip();
                if (scene.flash) ctx.translate(scene.flash.x, scene.flash.y);
                layout(mem,start,width);
                window.HeirsLand?.draw(ctx,scene,mem,ptr,width);
                for (const a of scene.layers) {
                    if(!a.decoration){ paint(mem,ptr,width,a); continue; }
                    ctx.save();
                    try {
                        if (scene.flash?.mode || clipForeground(mem,ptr,width,a)) {
                            const p = a.decoration;
                            if (p.anchor && Math.abs(p.x-p.anchor.x)>12)
                                leader(p.anchor.x,p.anchor.bounds.top,propBox(p),p.row?'#9cafff':'#ffe59b');
                            HeirsLand.paintProp(ctx,p);
                        }
                    } finally {ctx.restore()}
                }
                paintBadges();
            } finally {
                ctx.restore();
            }
            stats.frames++;
        } catch (e) {
            warn(e);
            // Drawing errors are not user preferences. Keep the current
            // scene and its pinned artwork for the next Display::render.
            // An exception inside a nested painter can leave a clip active.
            scene.last = undefined;
            canvas.width = canvas.width;
            dirty = false;
        }
    }

    // Side panels and the log depend on the open windows, so HeirsInk calls
    // this right after it has checked which windows are still on the screen.
    function orders(mem, ptr, width, height) {
        if (!scene?.actors.length || !ctx || !enabled || !ptr) return;
        try { window.Muster?.show(scene, width, height, mem, ptr); }
        catch (error) { window.Muster?.hide(); warn(error); }
    }

    function present(mem, ptr, width, height) {
        // Native multi-frame flashes and shakes reuse a single RedrawArmies
        // pass. Reset still occurs on every new battle or Interface teardown.
        if (draft) {
            scene = draft;
            draft = null;
        }
        display(mem, ptr, width, height);
    }

    return Object.freeze({
        begin, troop, prop, banners, reserve, flash, present, display, orders, reset,
        get active() { return !!scene?.actors.length; },
        get units() { return (scene?.actors || []).map(({ id, frame, uid, count, x, y, h, flags, flip, name }) =>
            ({ id, frame, uid, count, x, y, h, flags, flip, name })); },
        get field() { return scene && { x: scene.x, y: scene.y, width: scene.width, height: scene.height }; },
        get stats() { return { ...stats, types: seen.size, enabled }; },
        setEnabled(value) { enabled = !!value; if (!enabled) reset(); }
    });
})();
