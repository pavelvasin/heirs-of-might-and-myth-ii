// fheroes2 draws the terrain, counters, walls and interface in its indexed
// surface. This layer follows the engine's native ICN indices and depth order.
// All snapshots are owned bytes. Never retain a WebAssembly heap or pointer.
window.HeirsBattle = (() => {
    'use strict';
    let canvas, ctx, draft, scene, dirty = false, enabled = true;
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
        return !!(ctx && canvas.width && canvas.height);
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
        draft = scene = null;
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
        if (draft) draft.counters.push({ x, y, width, height });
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
                    row.fill(1, x1, x2);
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
            try { window.Muster?.show(scene, width, height, mem, ptr); }
            catch (error) { window.Muster?.hide(); warn(error); }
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
                window.HeirsLand?.draw(ctx,scene,mem,ptr,width);
                for (const a of scene.layers) {
                    if(!a.decoration){ paint(mem,ptr,width,a); continue; }
                    ctx.save();
                    try {
                        if(scene.flash?.mode || clipForeground(mem,ptr,width,a)) HeirsLand.paintProp(ctx,a.decoration);
                    } finally {ctx.restore()}
                }
            } finally {
                ctx.restore();
            }
            stats.frames++;
        } catch (e) {
            warn(e);
            reset();
            enabled = false;
        }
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
        begin, troop, prop, banners, reserve, flash, present, display, reset,
        get active() { return !!scene?.actors.length; },
        get units() { return (scene?.actors || []).map(({ id, frame, uid, count, x, y, h, flags, flip, name }) =>
            ({ id, frame, uid, count, x, y, h, flags, flip, name })); },
        get field() { return scene && { x: scene.x, y: scene.y, width: scene.width, height: scene.height }; },
        get stats() { return { ...stats, types: seen.size, enabled }; },
        setEnabled(value) { enabled = !!value; if (!enabled) reset(); }
    });
})();
