// Cumulative snapshots for the published game only. Nothing is queued on disk.
(() => {
 'use strict';
 const endpoint = 'https://heirs-ii-stats.infraviolet.workers.dev/v1/collect';
 const published = location.origin === 'https://pavelvasin.github.io' &&
  /^\/heirs-of-might-and-myth-ii\/(?:index\.html)?$/.test(location.pathname);
 const disabled = 'enroth.stats.disabled', visitor = 'enroth.stats.visitor';
 const DAY = 86400000, IDLE = 120000;
 // Include loading and the first actions in one request. Subsequent events
 // only change local counters, never the next upload deadline.
 const FIRST = 30000, INTERVAL = 15 * 60000;
 const events = new Set(['ready','enter','play','resume','battle','town','turn','move','save',
  'spell','recruit','victory','defeat','atlas','gallery','bestiary','grimoire','settings','error']);
 let visit;

 function available() {
  return published && !navigator.globalPrivacyControl &&
   ![navigator.doNotTrack, navigator.msDoNotTrack, window.doNotTrack].some(v => /^(1|yes)$/i.test(v));
 }
 window.HeirsStats = {
  event, menu, setEnabled,
  get available() { return available() },
  get enabled() { return !!visit && available() }
 };
 if (!published) return;

 function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
 }
 function visitorId() {
  const now = Date.now(), ttl = 30 * DAY;
  const [id, expiry] = (localStorage.getItem(visitor) || '').split(':');
  if (/^[a-f0-9]{32}$/.test(id) && +expiry > now && +expiry <= now + ttl) return [id,+expiry];
  const uid = randomId(), until = now + ttl;
  localStorage.setItem(visitor, uid + ':' + until);
  return [uid,until];
 }
 function stop(clearId = true) {
  if (visit) clearTimeout(visit.timer);
  visit = null;
  if (clearId) try { localStorage.removeItem(visitor) } catch {}
 }
 function sync() {
  const wasOn = !!visit;
  try {
   if (!available() || localStorage.getItem(disabled) === '1') stop();
   else if (visit) {
    // Never revive a removed ID or delete a replacement issued in another tab.
    if (localStorage.getItem(visitor) !== visit.uid + ':' + visit.expiry) stop(false);
    else if (visit.expiry <= Date.now()) stop();
   } else {
    const now = performance.now(), [uid,expiry] = visitorId();
    visit = {
     sid:randomId(), uid, expiry, seq:0, counts:Object.create(null), maps:Object.create(null),
     active:0, playing:0, inGame:false, foreground:!document.hidden && document.hasFocus(),
     last:now, input:now, next:now+FIRST, timer:null, dirty:true
    };
    schedule();
   }
  } catch { stop() }
  if (wasOn !== !!visit) window.dispatchEvent(new Event('heirsstatschange'));
 }
 function setEnabled(value) {
  if (!published) return;
  if (value === false) {
   stop();
   try { localStorage.setItem(disabled,'1') } catch {}
   window.dispatchEvent(new Event('heirsstatschange'));
  } else if (value === true && available()) {
   try { localStorage.removeItem(disabled) } catch { return }
   sync();
  }
 }

 // Charge elapsed time to the preceding state, clipping even a delayed tick at idle.
 function tick(now) {
  const v = visit;
  if (v.foreground) {
   const elapsed = Math.max(0, Math.min(now, v.input + IDLE) - v.last);
   const delta = Math.min(elapsed, DAY - v.active);
   v.active += delta;
   if (v.inGame) v.playing += delta;
  }
  v.last = now;
 }
 function foreground(on) {
  if (!visit) return;
  const now = performance.now();
  tick(now);
  if (on && !visit.foreground) {
   visit.input = now;
   schedule();
  }
  visit.foreground = on;
 }
 function activity() {
  if (!visit?.foreground) return;
  const now = performance.now();
  if (now >= visit.input + IDLE) {
   tick(now);
   schedule();
  }
  visit.input = now;
 }
 function menu() {
  if (!visit?.inGame) return;
  tick(performance.now());
  visit.inGame = false;
 }
 function event(name, mapId) {
  const v = visit;
  if (!v || !events.has(name) || v.counts[name] >= 100000) return;
  const now = performance.now();
  tick(now);
  v.counts[name] = (v.counts[name] || 0) + 1;
  if (name === 'play' || name === 'resume') {
   v.inGame = true;
   if (Number.isInteger(mapId) && mapId >= 0 && mapId <= 96)
    v.maps[mapId] = Math.min((v.maps[mapId] || 0) + 1, 1000);
  } else if (name === 'battle') v.inGame = true;
  else if (name === 'victory' || name === 'defeat' || name === 'error') v.inGame = false;
  v.dirty = true;
  schedule();
 }
 function schedule() {
  if (visit.timer !== null || document.hidden) return;
  visit.timer = setTimeout(flush, Math.max(0, visit.next - performance.now()));
 }
 function flush() {
  const v = visit;
  if (!v) return;
  sync(); // Recheck privacy before sending, even after a suspended tab wakes.
  if (v !== visit) return;
  clearTimeout(v.timer);
  v.timer = null;
  const now = performance.now();
  tick(now);
  v.next = now + INTERVAL;
  if (v.foreground && now < v.input + IDLE && v.active < DAY) schedule();
  const active = Math.floor(v.active / 1000), playing = Math.floor(v.playing / 1000);
  if (!v.dirty && active === v.lastActive && playing === v.lastPlaying) return;
  v.dirty = false;
  v.lastActive = active;
  v.lastPlaying = playing;
  const seq = ++v.seq;
  const body = JSON.stringify({
   v:1, sid:v.sid, uid:v.uid, seq, lang:window.English === false ? 'ru' : 'en',
   active, playing, counts:v.counts, maps:v.maps
  });
  // Retry only at the next regular opportunity, including page exit.
  function failed() { if (visit === v && v.seq === seq) v.dirty = true }
  try {
   fetch(endpoint, {
    method:'POST', headers:{'Content-Type':'text/plain'}, body,
    credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', keepalive:true
   }).then(r => { if (r && !r.ok) failed() }, failed);
  } catch { failed() }
 }

 for (const type of ['pointerdown','pointermove','keydown','wheel','touchstart'])
  window.addEventListener(type, activity, {capture:true, passive:true});
 window.addEventListener('blur', () => foreground(false));
 window.addEventListener('focus', () => foreground(!document.hidden));
 function resume() { foreground(!document.hidden && document.hasFocus()) }
 function hide() {
  foreground(false);
  if (!visit) return;
  clearTimeout(visit.timer);
  visit.timer = null;
  // First hide covers short visits on mobile. Rapid tab switches cannot
  // bypass the interval. A real page exit still sends unsent progress.
  if (!visit.seq || performance.now() >= visit.next) flush();
 }
 window.addEventListener('pagehide', () => { foreground(false); flush() });
 window.addEventListener('pageshow', resume);
 document.addEventListener('visibilitychange', () => document.hidden ? hide() : resume());
 window.addEventListener('storage', e => {
  if (e.key === disabled || (visit && (e.key === visitor || e.key === null))) sync();
 });
 sync();
})();
