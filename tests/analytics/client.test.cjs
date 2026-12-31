'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {Script} = require('node:vm');
const {webcrypto} = require('node:crypto');
const script = new Script(readFileSync(join(__dirname,'../../docs/analytics.js'),'utf8'));
const url = 'https://pavelvasin.github.io/heirs-of-might-and-myth-ii/';
const disabled = 'enroth.stats.disabled', visitor = 'enroth.stats.visitor';
const DAY = 86400000;
const FIRST = 30000, INTERVAL = 15 * 60000;

// Isolated page with a monotonic clock, simulated visibility and no real network.
function open({href=url, storage=new Map(), age=0, english=true, privacy={}, blocked=false,
               focused=true, onFetch}={}) {
 let now = 0, serial = 0;
 const timers = new Map(), calls = [], listeners = {}, messages = [];
 const listen = (name, callback) => { listeners[name] = callback };
 function advance(ms) {
  const end = now + ms;
  for (;;) {
   const timer = [...timers.values()].sort((a,b) => a.at - b.at)[0];
   if (!timer || timer.at > end) break;
   now = timer.at;
   timers.delete(timer.id);
   timer.fn();
  }
  now = end;
 }
 const page = {
  location:new URL(href), navigator:privacy, English:english, crypto:webcrypto,
  document:{hidden:false, hasFocus:() => focused, addEventListener:listen},
  addEventListener:listen, Event, dispatchEvent:event => messages.push(event.type),
  performance:{now:() => now}, Date:{now:() => 1800000000000 + age + now},
  setTimeout(fn,delay) {
   const id = ++serial;
   timers.set(id,{fn,at:now+delay,id});
   return id;
  },
  clearTimeout:id => timers.delete(id),
  localStorage:{
   getItem(key) { if (blocked === 'read') throw Error('Denied'); return storage.get(key) ?? null },
   setItem(key,value) { if (blocked) throw Error('Full'); storage.set(key,value) },
   removeItem(key) { if (blocked === 'read') throw Error('Denied'); storage.delete(key) }
  },
  fetch(target,options) {
   calls.push({target,options,data:JSON.parse(options.body)});
   return onFetch ? onFetch() : Promise.resolve();
  }
 };
 page.window = page;
 script.runInNewContext(page);
 return {
  stats:page.HeirsStats, advance, calls, messages, latest:() => calls.at(-1).data,
  fire(name,props={}) {
   if (name === 'focus' || name === 'blur') focused = name === 'focus';
   if (name === 'visibilitychange') page.document.hidden = props.hidden;
   listeners[name]?.(props);
  }
 };
}

test('restricted to the published game, with browser privacy signals taking priority', () => {
 for (const opts of [
  {href:'file:///game/index.html'}, {href:'http://localhost:9000/'},
  {href:url.replace('https:','http:')}, {href:url.replace('github.io','github.io.example.org')},
  {href:url+'other/'}, {href:url.replace('-ii/', '-iii/')},
  {privacy:{doNotTrack:'1'}}, {privacy:{msDoNotTrack:'yes'}}, {privacy:{globalPrivacyControl:true}}
 ]) {
  const storage = new Map(), p = open({...opts,storage});
  assert.equal(p.stats.available,false);
  p.stats.setEnabled(true);
  p.stats.event('play',1);
  p.advance(60000);
  p.fire('pagehide');
  assert.equal(p.stats.enabled,false);
  assert.equal(p.calls.length,0);
  assert.equal(storage.size,0);
 }
});

test('early visit, cumulative batches and strict payload accepted by collector', async () => {
 const {valid} = await import('../../analytics/service.mjs');
 const p = open({href:url+'index.html?private=secret#title', english:false});
 p.advance(FIRST-1);
 assert.equal(p.calls.length,0);
 p.advance(1);
 const {target,options,data} = p.calls[0];
 assert.match(target,/^https:\/\/[^/]+\/v1\/collect$/);
 assert.equal(options.method,'POST');
 assert.equal(options.headers['Content-Type'],'text/plain');
 assert.equal(options.credentials,'omit');
 assert.equal(options.referrerPolicy,'no-referrer');
 assert.equal(options.keepalive,true);
 assert.equal(options.redirect,'error');
 assert.equal(valid(data),true);
 assert.deepEqual(data,{v:1,uid:data.uid,sid:data.sid,seq:1,lang:'ru',active:30,playing:0,counts:{},maps:{}});
 const names = ('ready enter play resume battle town turn move save spell recruit victory defeat '+
                'atlas gallery bestiary grimoire settings error').split(' ');
 for (const name of names) p.stats.event(name,0);
 for (const name of ['__proto__','constructor','secret',null,{}]) p.stats.event(name,23);
 for (const id of [-1,97,1.5,'2','secret',{},NaN,96]) p.stats.event('play',id);
 for (let i=0;i<300;i++) p.stats.event('move');
 p.fire('pointerdown',{x:9999,y:8888});
 p.fire('keydown',{key:'secret'});
 p.advance(INTERVAL-1);
 assert.equal(p.calls.length,1);
 p.advance(1);
 assert.equal(p.calls.length,2);
 const batch = p.latest();
 assert.equal(valid(batch),true);
 assert.equal(batch.seq,2);
 assert.equal(batch.sid,data.sid);
 assert.deepEqual(batch.maps,{0:2,96:1});
 assert.deepEqual(batch.counts,{...Object.fromEntries(names.map(n => [n,1])),play:9,move:301});
 assert.doesNotMatch(p.calls[1].options.body,/secret|github\.io/);
 p.advance(INTERVAL*2);
 assert.equal(p.latest().seq,2);
 assert.equal(p.latest().counts.move,301);
});

test('one busy hour takes four uploads and a final snapshot with every move', () => {
 const p=open();
 p.stats.event('play',16);
 for(let i=0;i<3600;i++) {
  p.fire('keydown');
  p.stats.event('move');
  p.advance(1000);
 }
 assert.deepEqual(p.calls.map(c=>c.data.active),[30,930,1830,2730]);
 p.fire('visibilitychange',{hidden:true});
 p.fire('pagehide');
 assert.equal(p.calls.length,5);
 assert.equal(p.latest().playing,3600);
 assert.deepEqual(p.latest().counts,{play:1,move:3600});
 assert.deepEqual(p.latest().maps,{16:1});
});

test('switching tabs cannot force rapid uploads and hiding pauses timers', () => {
 const p=open();
 p.advance(3000);
 p.fire('visibilitychange',{hidden:true});
 assert.equal(p.calls.length,1);
 for(let i=0;i<25;i++) {
  p.fire('visibilitychange',{hidden:false});
  p.stats.event('town');
  p.advance(3000);
  p.fire('visibilitychange',{hidden:true});
  p.advance(3000);
 }
 p.advance(INTERVAL*3);
 assert.equal(p.calls.length,1);
 p.fire('visibilitychange',{hidden:false});
 p.advance(1);
 assert.equal(p.calls.length,2);
 assert.equal(p.latest().counts.town,25);
 assert.equal(p.latest().active,78);
 p.stats.event('save');
 p.fire('visibilitychange',{hidden:true});
 p.fire('pagehide');
 assert.equal(p.calls.length,3);
 assert.equal(p.latest().counts.save,1);
});

test('one session per page and a random browser ID with fixed 30-day expiry', () => {
 const storage = new Map();
 function load(age) {
  const p = open({storage,age});
  p.advance(FIRST);
  return p.latest();
 }
 const first = load(0), next = load(29*DAY), fresh = load(30*DAY);
 assert.notEqual(first.uid,first.sid);
 assert.equal(first.uid,next.uid);
 assert.notEqual(first.sid,next.sid);
 assert.notEqual(first.uid,fresh.uid);
 assert.equal(fresh.lang,'en');
 storage.set(visitor,'invalid');
 assert.match(load(31*DAY).uid,/^[0-9a-f]{32}$/);
});

test('a tab left open cannot reuse an expired, removed or replaced ID', () => {
 const storage = new Map();
 const old = open({storage});
 const nearExpiry = open({storage,age:30*DAY-FIRST-1000});
 nearExpiry.advance(FIRST+1500);
 nearExpiry.fire('pagehide');
 assert.equal(nearExpiry.calls.length,1);
 assert.equal(nearExpiry.stats.enabled,false);
 assert.equal(storage.has(visitor),false);
 const fresh = open({storage,age:30*DAY});
 const newId = storage.get(visitor);
 old.fire('storage',{key:visitor});
 old.advance(3000);
 assert.equal(old.calls.length,0);
 assert.equal(storage.get(visitor),newId);
 storage.clear();
 fresh.fire('storage',{key:null});
 fresh.advance(3000);
 assert.equal(fresh.calls.length,0);
 assert.equal(storage.size,0);
});

test('time excludes blur, hidden tabs and idle gaps, and stops playing on a result', () => {
 const p = open({focused:false});
 p.advance(8000);
 p.fire('focus');
 p.stats.event('enter');
 p.advance(5000);
 p.stats.event('play',1);
 p.advance(7000);
 p.fire('blur');
 p.advance(60000);
 p.fire('visibilitychange',{hidden:true});
 assert.equal(p.latest().active,12);
 assert.equal(p.latest().playing,7);
 const last = p.calls.length;
 p.fire('pagehide');
 p.advance(100000);
 assert.equal(p.calls.length,last);
 p.fire('pageshow');
 p.fire('visibilitychange',{hidden:false});
 p.fire('focus');
 p.advance(INTERVAL);
 assert.equal(p.latest().active,132);
 assert.equal(p.latest().playing,127);
 const idle = p.calls.length;
 p.advance(60000);
 assert.equal(p.calls.length,idle);
 p.fire('pointermove');
 p.advance(3000);
 p.stats.event('victory');
 p.advance(8000);
 p.fire('pagehide');
 assert.equal(p.latest().active,143);
 assert.equal(p.latest().playing,130);
 assert.equal(p.latest().sid,p.calls[0].data.sid);
});

test('returning to the menu pauses play until another game actually starts', () => {
 const p = open();
 p.stats.event('play',2);
 p.advance(7000);
 p.stats.menu();
 p.advance(10000);
 p.stats.menu();
 p.advance(8000);
 p.stats.event('resume',2);
 p.advance(3000);
 p.fire('pagehide');
 assert.equal(p.latest().playing,10);
 assert.equal(p.latest().active,28);
 assert.deepEqual(p.latest().counts,{play:1,resume:1});
 assert.deepEqual(p.latest().maps,{2:2});
 p.stats.setEnabled(false);
 p.stats.menu();
});

test('standalone battles count as play and pagehide flushes even before the first batch', () => {
 const p = open();
 p.stats.event('battle');
 p.advance(500);
 p.fire('pagehide');
 assert.equal(p.calls.length,1);
 assert.equal(p.latest().counts.battle,1);
 p.advance(20000);
 p.fire('pageshow');
 p.advance(2500);
 p.fire('pagehide');
 assert.equal(p.latest().playing,3);
 assert.equal(p.latest().active,3);
 assert.deepEqual(p.latest().maps,{});
});

test('opt-out stops other tabs, clears IDs and discards queued actions until a fresh opt-in', () => {
 const storage = new Map();
 const a = open({storage}), b = open({storage,age:FIRST});
 a.advance(FIRST);
 b.stats.event('play',4);
 a.stats.setEnabled(false);
 b.fire('storage',{key:disabled});
 assert.equal(storage.has(visitor),false);
 const c = open({storage});
 for (const p of [a,b,c]) {
  assert.equal(p.stats.available,true);
  assert.equal(p.stats.enabled,false);
  p.stats.event('battle');
  p.advance(40000);
  p.fire('pagehide');
 }
 assert.deepEqual([a.calls.length,b.calls.length,c.calls.length],[1,0,0]);
 a.stats.setEnabled(true);
 b.fire('storage',{key:disabled});
 a.advance(FIRST);
 b.advance(FIRST);
 assert.equal(a.latest().uid,b.latest().uid);
 assert.notEqual(a.latest().sid,a.calls[0].data.sid);
 assert.notEqual(a.latest().uid,a.calls[0].data.uid);
 assert.deepEqual(b.latest().counts,{});
 assert.equal(b.messages.at(-1),'heirsstatschange');
 // A suspended page can wake up before the storage event arrives.
 a.stats.setEnabled(false);
 b.stats.event('enter');
 b.fire('pagehide');
 assert.equal(b.calls.length,1);
});

test('storage failures and unavailable networks cannot disrupt the game', () => {
 for (const blocked of ['read','write']) {
  const p = open({blocked});
  p.stats.setEnabled(false);
  p.stats.setEnabled(true);
  p.stats.event('enter');
  p.advance(30000);
  assert.equal(p.calls.length,0);
 }
 for (const onFetch of [() => { throw Error('Offline') }, () => Promise.reject(Error('Offline'))]) {
  const p = open({onFetch});
  p.stats.event('resume',7);
  p.advance(FIRST);
  p.stats.event('move');
  p.fire('pagehide');
  assert.equal(p.latest().seq,2);
  assert.equal(p.latest().counts.resume,1);
  assert.equal(p.latest().playing,30);
 }
});

test('failed deliveries wait for the next scheduled opportunity or exit', async () => {
 const p=open({onFetch:()=>Promise.resolve({ok:false})});
 p.advance(FIRST);
 await Promise.resolve();
 p.fire('blur');
 p.advance(60000);
 assert.equal(p.calls.length,1);
 p.fire('pagehide');
 assert.equal(p.calls.length,2);
 assert.equal(p.latest().active,30);
 assert.equal(p.latest().seq,2);
});

test('high event volume and long sessions stay inside collector limits', async () => {
 const {valid} = await import('../../analytics/service.mjs');
 const p = open();
 for (let i=0;i<100001;i++) p.stats.event('play',i%97);
 for (let i=0;i<961;i++) {
  p.fire('wheel');
  p.advance(90000);
 }
 p.fire('pagehide');
 assert.equal(p.latest().counts.play,100000);
 assert.equal(p.latest().maps['0'],1000);
 assert.equal(p.latest().active,86400);
 assert.equal(p.latest().playing,86400);
 assert.equal(valid(p.latest()),true);
 assert.ok(p.calls.at(-1).options.body.length <= 3072);
});
