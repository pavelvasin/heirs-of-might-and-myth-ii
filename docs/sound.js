// Enroth · orchestral and lounge arrangements and synthesized game sounds
(() => {
  'use strict';

  // Keep music on native HTML audio elements. Web Audio media sources and
  // fetch() can be silent when a game is opened from an opaque file:// origin.
  const tracks = new Map();
  const names = ['map', 'castle', 'battle'];
  const base = document.currentScript?.src || document.baseURI;
  let current = 'map', volume = .65, lounge = false, unlocked = false, frame = 0;
  let ctx, effects, noise;

  function play(player) {
    if (!player.paused || player.error) return;
    player.play().catch(() => {
      // Switching scenes may abort a pending play. A later gesture can retry.
    });
  }

  // Load just the chosen edition on the first gesture. Older tracks stay
  // paused so the title can resume after a visit to the atlas or bestiary.
  function selected(arranged = lounge) {
    if (current === 'off' || window.Gold?.playing) return;
    const key = arranged ? current + '-lounge' : current;
    if (!tracks.has(key)) {
      const url = new URL('audio/' + key + '.mp3', base);
      if (arranged && /^https?:$/.test(url.protocol)) url.search = '?v=139';
      const player = new Audio(url.href);
      player.loop = true;
      player.volume = 0;
      if (arranged) player.addEventListener('error', () => mix(180), {once:true});
      tracks.set(key, player);
    }
    const track = tracks.get(key);
    return arranged && track.error ? selected(false) : track;
  }

  function mix(duration = 240) {
    const audible = unlocked && volume > 0 && !document.hidden && document.hasFocus();
    if (effects) effects.gain.setTargetAtTime(audible ? volume : 0, ctx.currentTime, .015);
    if (!unlocked) return;
    cancelAnimationFrame(frame);
    const next = audible && selected();
    // The album, gallery and game have separate clocks. Release the old
    // player synchronously before the next one can start, even mid-fade.
    for (const player of tracks.values()) {
      if (player === next) continue;
      player.volume = 0;
      player.pause();
    }
    if (!next) return;
    play(next);
    const start = performance.now(), from = next.volume, to = volume * .64;
    function step(now) {
      const x = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1;
      next.volume = from + (to - from) * Math.sin(x * Math.PI / 2);
      if (x < 1) frame = requestAnimationFrame(step);
    }
    step(start);
  }

  function initEffects() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    effects = ctx.createGain();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.knee.value = 9;
    limit.ratio.value = 5;
    effects.connect(limit).connect(ctx.destination);

    // A shared short stereo impulse gives the spell tones a room to ring in.
    let seed = 19379;
    const rand = () => ((seed = seed * 16807 % 2147483647) / 1073741824 - 1);
    const room = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * .74), ctx.sampleRate);
    for (let i = 0; i < ir.numberOfChannels; i++) {
      const data = ir.getChannelData(i);
      for (let k = 0; k < data.length; k++) data[k] = rand() * (1 - k / data.length) ** 4;
    }
    room.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = .21;
    effects.connect(room).connect(wet).connect(limit);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let j = 0; j < data.length; j++) data[j] = rand();
  }

  function unlock() {
    if (!unlocked) {
      unlocked = true;
      try { initEffects(); } catch { effects = null; }
      mix(450);
    } else if (volume && !document.hidden && document.hasFocus()) {
      const player = selected();
      if (player) play(player);
    }
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function scene(name) {
    if ((!names.includes(name) && name !== 'off') || name === current) return;
    current = name;
    if (unlocked && volume && name === 'battle' && !window.Gold?.playing) selected().currentTime = 0;
    mix();
  }

  function setVolume(value, arranged = lounge) {
    const level = Number(value);
    if (!Number.isFinite(level)) return;
    volume = Math.max(0, Math.min(1, level));
    const changed = lounge !== arranged;
    lounge = arranged;
    mix(volume ? (changed ? 180 : 75) : 0);
  }

  // Frequencies are in Hz. Each source stops itself, including scheduled tails.
  function voice(wave, hz, end, at, life, amount, attack = .007, pan = 0) {
    const airy = wave === 'noise';
    const src = airy ? ctx.createBufferSource() : ctx.createOscillator();
    const out = ctx.createGain();
    let pitch;
    if (airy) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.1;
      src.buffer = noise;
      src.connect(filter).connect(out);
      pitch = filter.frequency;
    } else {
      src.type = wave;
      pitch = src.frequency;
      src.connect(out);
    }
    pitch.setValueAtTime(hz, at);
    if (end !== hz) pitch.exponentialRampToValueAtTime(end, at + life);
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(amount, at + attack);
    out.gain.exponentialRampToValueAtTime(.00001, at + life);
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      out.connect(panner).connect(effects);
    } else out.connect(effects);
    src.start(at);
    src.stop(at + life + .01);
  }

  let lastStep = -1;
  function fx(id) {
    if (!effects || !volume || document.hidden) return;
    const t = ctx.currentTime + .007;
    const thump = (time, f, strength, life) => {
      voice('sine', f, f * .34, t + time, life, strength, .002);
      voice('noise', f * 9, f * 3, t + time, life * .78, strength * 1.8, .002);
    };
    const ring = (time, f, a, life, pan = 0) => {
      voice('sine', f, f, t + time, life, a, .005, pan);
      voice('sine', f * 2.013, f * 2, t + time, life * .54, a * .32, .003, pan);
      voice('sine', f * 3.81, f * 3.81, t + time, life * .24, a * .12, .003, pan);
    };
    const phrase = (notes, interval, a, life) => notes.forEach((hz, i) =>
      ring(i * interval, hz, a, life, i % 2 ? .18 : -.18));
    switch (id) {
      case 'click':
        thump(0, 510, .064, .067);
        ring(.013, 987.77, .029, .14);
        break;
      case 'steps':
        if (t - lastStep < .115) return;
        lastStep = t;
        thump(0, 154, .105, .12);
        thump(.071, 228, .057, .084);
        break;
      case 'build':
        thump(0, 160, .2, .27);
        thump(.19, 214, .17, .31);
        ring(.2, 885, .072, .53);
        ring(.32, 1320, .061, .81);
        break;
      case 'hit':
        thump(0, 170, .29, .38);
        voice('noise', 4020, 130, t, .29, .37, .003);
        break;
      case 'arrow':
        voice('triangle', 382, 110, t, .13, .128, .002);
        voice('noise', 5200, 1120, t, .38, .197, .041, .29);
        break;
      case 'fly':
        voice('noise', 370, 1450, t, .43, .23, .095, -.35);
        voice('noise', 1190, 232, t + .16, .53, .21, .081, .35);
        break;
      case 'sword':
        voice('noise', 560, 4850, t, .22, .3, .075);
        thump(.104, 185, .18, .21);
        ring(.1, 1180, .076, .58);
        ring(.1, 1778, .053, .4);
        break;
      case 'magic':
        voice('noise', 630, 6000, t, .91, .16, .21);
        voice('sine', 138, 1120, t, .58, .084, .084);
        phrase([440, 659, 880, 1109, 1319, 1760], .055, .069, .78);
        break;
      case 'heal':
        voice('sine', 293.66, 293.66, t, 1.59, .105, .21);
        phrase([587.33, 739.99, 880, 1174.66], .132, .068, 1.31);
        break;
      case 'day': phrase([392, 587.33, 783.99, 987.77], .145, .081, 1.31); break;
      case 'collect': phrase([739.99, 1108.73, 1479.98], .067, .069, .55); break;
      case 'win':
        phrase([293.66, 440, 587.33, 739.99, 880, 1174.66], .128, .103, 1.52);
        voice('triangle', 146.83, 146.83, t + .51, 1.68, .118, .056);
        break;
      case 'loss':
        [293.66, 261.63, 220, 146.83].forEach((f, i) =>
          voice('triangle', f, f * .993, t + .23 * i, 1.48, .111, .095));
        break;
    }
  }

  // The engine needs the SDL callback to keep advancing while the tab is
  // hidden (e.g. movie timing). Mute the output without suspending its clock.
  let processor, output;
  function gameAudio() {
    const node = window.Module?.SDL2?.audio?.scriptProcessorNode;
    if (!node) return;
    if (node !== processor) {
      const gate = node.context.createGain();
      node.disconnect(node.context.destination);
      node.connect(gate);
      gate.connect(node.context.destination);
      output?.disconnect();
      processor = node;
      output = gate;
    }
    output.gain.value = !document.hidden && document.hasFocus() ? 1 : 0;
  }

  function focusChanged() {
    gameAudio();
    mix();
  }
  window.addEventListener('blur', focusChanged);
  window.addEventListener('focus', focusChanged);
  document.addEventListener('visibilitychange', focusChanged);
  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(frame);
    for (const player of tracks.values()) player.pause();
    if (output) output.gain.value = 0;
  });
  window.addEventListener('pageshow', e => { if (e.persisted) focusChanged(); });
  window.Score = Object.freeze({ unlock, scene, setVolume, fx, gameAudio });
})();
