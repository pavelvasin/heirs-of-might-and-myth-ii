// WebAssembly presentation adapter for fheroes2. All positions are logical display
// pixels. Damage, target eligibility, timing and movement stay with the game.
window.HeirsFX = (() => {
    'use strict';
    const host = {};
    let painter, surface, context, raf = 0, previous = -1, dirty = false;
    let scene = 0, board, camera, focus, failed = false, enabled = true;
    let emitted = 0, frames = 0, last = null;

    function ready() {
        if (!enabled || window.Gold?.pref?.magic === false || failed || !window.createSpellRenderer) return false;
        if (!surface || !surface.isConnected) {
            surface = document.getElementById('magic');
            context = surface?.getContext('2d', { alpha: true });
        }
        if (!context || !surface.width || !surface.height) return false;
        if (!painter) painter = window.createSpellRenderer(host);
        return true;
    }
    function clear() {
        if (!dirty || !context) return;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, surface.width, surface.height);
        dirty = false;
        if (!painter?.active) HeirsMedia.rest(surface, 6000);
    }
    function reset() {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        painter?.clear();
        clear();
        HeirsMedia.rest(surface, 6000);
        previous = -1;
        focus = null;
        board = null;
        scene = 0;
    }
    function enter(kind) {
        if (scene && scene !== kind) reset();
        scene = kind;
    }
    function schedule() {
        if (!raf) raf = requestAnimationFrame(t => { raf = 0; present(t); });
    }
    function present(time = performance.now()) {
        if (!painter?.active) { clear(); return; }
        if (!ready()) { reset(); return; }
        if (time < previous + 7) { schedule(); return; }
        previous = time;
        const view = scene === 1 ? board : camera;
        if (!view) { reset(); return; }
        // The layer has pixels only while an effect is running.
        const base = document.getElementById('canvas');
        HeirsMedia.wake(surface, base.width * 2, base.height * 2);
        clear();
        const c = context;
        c.save();
        try {
            // SDL fits the logical framebuffer inside its canvas, including
            // letterboxing after a resize. Keep the combat hexes square.
            const scale = Math.min(surface.width / view.screenW, surface.height / view.screenH);
            c.setTransform(scale, 0, 0, scale, (surface.width - scale * view.screenW) / 2, (surface.height - scale * view.screenH) / 2);
            c.beginPath();
            c.rect(view.x, view.y, view.width, view.height);
            c.clip();
            if (scene === 1) {
                c.translate(view.x, view.y);
            } else {
                // Reproject throughout scrolling and teleport fades. The existing map
                // renderer works in a local 15 by 15 tile region about the subject.
                const scale = view.tile / 32;
                c.translate(view.ox + (focus.x + .5) * view.tile, view.oy + (focus.y + .5) * view.tile);
                c.scale(scale, scale);
                c.translate(-240, -240);
            }
            dirty = true;
            painter.render(c, time, scene);
            frames++;
        } catch (e) {
            failed = true;
            console.error('Magic rendering disabled', e);
        } finally {
            c.restore();
        }
        if (painter.active && !failed) schedule();
        else clear();
    }
    function note(type, id, x, y) {
        last = { type, id, x, y };
        emitted++;
        schedule();
    }

    // Native spell numbers 1..65 match the order of the illustrated catalogue.
    // PETRIFY and the creature version of DISPEL are translated at the call site.
    function index(raw) {
        if (raw === 101 || raw === 102) return raw;
        return raw >= 1 && raw <= 65 ? raw - 1 : -1;
    }
    function battle(x, y, width, height, screenW, screenH) {
        if (!ready() || !(width > 0 && height > 0 && screenW > 0 && screenH > 0)) return false;
        enter(1);
        board = { x, y, width, height, screenW, screenH };
        return true;
    }
    function spell(raw, recipient, x, y, side, sx, sy) {
        const id = index(raw);
        if (id < 0 || scene !== 1 || !board || !ready()) return false;
        if (recipient) host.GoldSpellTarget(id, x, y, side, sx, sy);
        else host.GoldSpell(id, x, y, side, sx, sy);
        note(recipient ? 'target' : 'cast', id, x, y);
        return true;
    }
    function missile(shooter, frame, count, sx, sy, tx, ty, x, y) {
        if (scene !== 1 || !board || !ready() || count < 1) return false;
        const id = shooter > 0 ? shooter - 1 : shooter;
        host.GoldFlight(id, frame, count, sx, sy, tx, ty, x, y);
        note('missile', id, x, y);
        return true;
    }
    function map(x, y, width, height, ox, oy, tile, screenW, screenH) {
        if (!(width > 0 && height > 0 && tile > 0 && screenW > 0 && screenH > 0)) return;
        camera = { x, y, width, height, ox, oy, tile, screenW, screenH };
    }
    function journey(raw, x, y, departure) {
        const id = index(raw);
        // Native adventures emit one accepted effect, plus a departure for
        // transfers. Count the arrival even when the user disabled effects.
        if (!departure && id >= 48 && id <= 64) window.HeirsStats?.event('spell');
        if (id < 48 || id > 64 || !camera || !ready()) return false;
        enter(4);
        focus = { x, y };
        host.GoldJourney(id, x, y, x - 7, y - 7, !!departure);
        note(departure ? 'departure' : 'arrival', id, x, y);
        return true;
    }
    return Object.freeze({
        ready, battle, spell, missile, map, journey, present, reset,
        get active() { return !!painter?.active; },
        get enabled() { return enabled; },
        set enabled(value) { enabled = !!value; if (!enabled) reset(); },
        get stats() { return { emitted, frames, last: last && { ...last }, failed }; }
    });
})();
