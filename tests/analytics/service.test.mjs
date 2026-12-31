import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { expire, handle } from '../../analytics/service.mjs';

const schema = readFileSync(new URL('../../analytics/schema.sql', import.meta.url), 'utf8');
const day = 86400, midnight = 20000 * day, now = midnight + 12 * 3600;
const origin = 'https://pavelvasin.github.io';
const base = 'https://stats.invalid/v1/';
const token = 'x'.repeat(43);
const id = n => n.toString(16).padStart(32, '0');
const sample = {
  v: 1, sid: id(1), uid: id(101), seq: 1, lang: 'en', active: 60, playing: 30,
  counts: { ready: 1, enter: 1, play: 1 }, maps: { 0: 1 }
};

function setup(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec(schema);
  // Exercise the real schema and SQL through the subset of D1 used by the worker.
  const DB = {
    prepare(query) {
      const statement = sql.prepare(query);
      return { bind: (...args) => ({
        run: () => statement.run(...args),
        all: () => ({ results: statement.all(...args) })
      }) };
    },
    batch: statements => statements.map(statement => statement.all())
  };
  const env = { DB, SALT: 'test-only', VIEW_HASH: createHash('sha256').update(token).digest('hex') };
  function post(data = {}, at = now, extra = {}) {
    const body = typeof data === 'string' ? data : JSON.stringify({ ...sample, ...data });
    const headers = {
      Origin: origin, 'Content-Type': 'text/plain;charset=UTF-8',
      'Content-Length': String(Buffer.byteLength(body)), ...extra
    };
    return handle(new Request(base + 'collect', { method: 'POST', headers, body }), env, at);
  }
  async function visit(data, at) {
    assert.equal((await post(data, at)).status, 204);
  }
  function get(params = '', auth = 'Bearer ' + token) {
    return handle(new Request(base + 'report' + params, {
      headers: auth ? { Authorization: auth } : {}
    }), env, now);
  }
  async function report(params) {
    const response = await get(params);
    assert.equal(response.status, 200);
    return response.json();
  }
  return { env, post, visit, get, report, rows: () => sql.prepare('SELECT * FROM visits').all() };
}

test('reports require the viewer token, constrain filters and disallow caching', async t => {
  const { env, get, post } = setup(t);
  for (const auth of ['', token, 'Bearer ' + 'y'.repeat(43)]) {
    const response = await get('', auth);
    assert.equal(response.status, 401);
    assert.equal(await response.text(), '');
  }
  assert.equal((await get('?days=14')).status, 400);
  assert.equal((await get('?lang=de')).status, 400);
  const response = await get();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.equal(response.headers.has('Access-Control-Allow-Origin'), false);
  env.LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await post()).status, 429);
  delete env.LIMIT;
  delete env.VIEW_HASH;
  assert.equal((await get()).status, 503);
  assert.equal((await post()).status, 503);
});

test('collection checks origin and encoding, honors opt-out and never writes rejected data', async t => {
  const { post, rows } = setup(t);
  for (const location of ['', origin + '.invalid', 'null']) {
    const response = await post({}, now, { Origin: location });
    assert.equal(response.status, 403);
    assert.equal(response.headers.has('Access-Control-Allow-Origin'), false);
  }
  assert.equal((await post({}, now, { 'Content-Type': 'application/json' })).status, 415);
  assert.equal((await post({}, now, { 'Content-Encoding': 'gzip' })).status, 413);
  assert.equal((await post(' '.repeat(3073))).status, 413);
  for (const header of ['DNT', 'Sec-GPC']) {
    assert.equal((await post({}, now, { [header]: '1' })).status, 204);
  }
  assert.deepEqual(rows(), []);
});

test('payloads must match the exact snapshot schema and bounded counters', async t => {
  const { post, rows } = setup(t);
  for (const data of [
    '{', 'null', '[]', { v: 2 }, { sid: id(1).slice(1) }, { uid: 'z'.repeat(32) },
    { lang: 'fr' }, { url: 'https://example.invalid' }, { seq: 0 }, { seq: 1000001 },
    { active: '60' }, { active: day + 1 }, { playing: -1 }, { playing: 61 },
    { counts: null }, { counts: [] }, { counts: { play: 1, custom: 1 } },
    { counts: { play: 100001 } }, { counts: { play: 1.5 } }, { maps: [] },
    { maps: { '01': 1 } }, { maps: { 97: 1 } }, { maps: { 0: -1 } },
    { maps: { 0: 1, 1: 1 } }, { counts: { play: 1001 }, maps: { 1: 1001 } }
  ]) assert.equal((await post(data)).status, 400, JSON.stringify(data));
  assert.deepEqual(rows(), []);
});

test('only salted pseudonyms reach storage and reports omit all identifiers', async t => {
  const { env, post, rows, get } = setup(t);
  const ip = '192.0.2.42';
  const response = await post({}, now, { 'CF-Connecting-IP': ip });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  const [row] = rows();
  assert.match(row.id, /^[a-f0-9]{64}$/);
  assert.match(row.visitor, /^[a-f0-9]{64}$/);
  const stored = JSON.stringify(row);
  const report = await (await get()).text();
  for (const secret of [ip, sample.sid, sample.uid, token, env.SALT]) {
    assert.equal(stored.includes(secret), false);
    assert.equal(report.includes(secret), false);
  }
  for (const value of [row.id, row.visitor]) assert.equal(report.includes(value), false);
  env.SALT = 'different-test-salt';
  assert.equal((await post()).status, 204);
  assert.equal(new Set(rows().map(r => r.id)).size, 2);
  assert.equal(new Set(rows().map(r => r.visitor)).size, 2);
});

test('newer snapshots replace totals once, stale or conflicting writes cannot refresh a visit', async t => {
  const { visit, rows, report } = setup(t);
  await visit({}, now - 2400);
  const update = {
    seq: 3, active: 90, playing: 50, counts: { ...sample.counts, resume: 1 }, maps: { 0: 2 }
  };
  await visit(update, now - 1801);
  const saved = rows();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].created, now - 2400);
  assert.equal(saved[0].seen, now - 1801);
  for (const change of [
    { seq: 3 }, { seq: 2 }, { uid: id(102) }, { lang: 'ru' }, { active: 89 }, { playing: 49 },
    { counts: { play: 1, resume: 1 } }, { counts: { ...update.counts, enter: 0 } },
    { maps: { 0: 1, 96: 1 } }, { maps: {} }
  ]) {
    await visit({ ...update, seq: 4, ...change });
    assert.deepEqual(rows(), saved);
  }
  const { totals, maps, online } = await report();
  assert.equal(totals.visits, 1);
  assert.equal(totals.starts, 2);
  assert.equal(totals.active, 90);
  assert.equal(totals.playing, 50);
  assert.deepEqual(maps, [{ map: 0, starts: 2, people: 1 }]);
  assert.equal(online, 0);
});

test('recent browsers use the last 30 minutes of reports, including visits across midnight', async t => {
  const { visit, report } = setup(t);
  await visit({}, midnight - 1);
  await visit({ seq: 2 }, now - 1800);
  await visit({ sid: id(2), uid: id(102) }, now - 1801);
  await visit({ sid: id(3), uid: id(103), lang: 'ru' }, now - 60);
  await visit({ sid: id(4), uid: id(103), lang: 'ru' }, now);
  assert.equal((await report('?days=1&lang=en')).online, 1);
  assert.equal((await report('?days=1&lang=ru')).online, 1);
  assert.equal((await report('?days=1')).online, 2);
  assert.equal((await report('?days=30')).online, 2);
});

test('UTC reporting windows count people once and preserve visit and play time denominators', async t => {
  const { visit, report } = setup(t);
  await visit({ sid: id(2) }, midnight - 6 * day - 1);
  await visit({ sid: id(3), active: 120 }, midnight - 6 * day);
  await visit({ sid: id(4) }, midnight - 1);
  const ru = { lang: 'ru', uid: id(102), maps: {} };
  await visit({ ...ru, sid: id(5), counts: { ready: 1, battle: 1 } }, midnight);
  await visit({ ...ru, sid: id(6), counts: { ready: 1 }, active: 20, playing: 0 }, now - 20);
  await visit({ sid: id(7), counts: { ready: 1, enter: 1, resume: 2 }, maps: { 0: 1, 96: 1 },
    active: 100, playing: 60 }, now - 90);
  await visit({ uid: id(103), lang: 'ru' }, now);

  const today = await report('?days=1');
  assert.equal(today.from, midnight);
  assert.equal(today.online, 3);
  const d = today.totals;
  assert.equal(d.visits, 4);
  assert.equal(d.people, 3);
  assert.equal(d.returning_people, 1); // Two visits today alone do not make a returning visitor.
  assert.equal(d.ready_people, 3);
  assert.equal(d.entered, 2);
  assert.equal(d.players, 3);
  assert.equal(d.game_visits, 3);
  assert.equal(d.active / d.visits, 60);
  assert.equal(d.active / d.people, 80);
  assert.equal(d.playing / d.game_visits, 40);
  assert.deepEqual(today.series, [
    { at_time: midnight, visits: 1, people: 1, players: 1, starts: 0 },
    { at_time: now - 3600, visits: 2, people: 2, players: 1, starts: 2 },
    { at_time: now, visits: 1, people: 1, players: 1, starts: 1 }
  ]);
  assert.deepEqual(today.maps, [{ map: 0, starts: 2, people: 2 }, { map: 96, starts: 1, people: 1 }]);

  const week = await report();
  assert.equal(week.from, midnight - 6 * day);
  assert.equal(week.days, 7);
  const w = week.totals;
  assert.equal(w.visits, 6);
  assert.equal(w.game_visits, 5);
  assert.equal(w.people, 3);
  assert.equal(w.players, 3);
  assert.equal(w.returning_people, 1);
  assert.equal(w.active / w.visits, 70);
  assert.equal(w.active / w.people, 140);
  assert.equal(w.playing / w.game_visits, 36);
  assert.equal(w.playing / w.players, 60);
  assert.deepEqual(week.series.map(item => item.at_time), [week.from, midnight - day, midnight]);
  assert.deepEqual(week.maps, [{ map: 0, starts: 4, people: 2 }, { map: 96, starts: 1, people: 1 }]);
  assert.equal((await report('?days=30')).totals.visits, 7);

  const filtered = await report('?days=7&lang=ru');
  assert.equal(filtered.online, 2);
  assert.equal(filtered.totals.people, 2);
  assert.equal(filtered.totals.returning_people, 0);
  assert.equal(filtered.totals.battle, 1);
  assert.equal(filtered.totals.resume, 0);
  assert.deepEqual(filtered.maps, [{ map: 0, starts: 1, people: 1 }]);
  assert.deepEqual(filtered.series, [{ at_time: midnight, visits: 3, people: 2, players: 2, starts: 1 }]);
});

test('expiry uses the visit start, preserves the 30-day boundary and leaves empty reports usable', async t => {
  const { env, visit, report, rows } = setup(t);
  const cutoff = now - 30 * day;
  await visit({}, cutoff - 1);
  await visit({ seq: 2 }, now);
  await visit({ sid: id(2) }, cutoff);
  await expire(env.DB, now);
  assert.deepEqual(rows().map(r => r.created), [cutoff]);
  await expire(env.DB, now + 1);
  assert.deepEqual(rows(), []);
  const { totals, maps, series, online } = await report('?days=30');
  assert.ok(Object.values(totals).every(n => n === 0));
  assert.deepEqual(maps, []);
  assert.deepEqual(series, []);
  assert.equal(online, 0);
});
