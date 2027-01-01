// The Imagination Realm's sounds, all made here with the Web Audio API: no recordings, nothing to download.
// PondSound(ac, out) makes a set of instruments that play into out. game.js decides what plays, and when.
// The five notes are the ones in the strings of the wastelands. Any of them sound good together, in any order.
(function () {
  'use strict';
  var NOTES = { meadow: 261.63, stumpwood: 293.66, threadbare: 329.63, dustflats: 392, darklake: 440 };   // C D E G A
  var P = { C: 261.63, D: 293.66, E: 329.63, G: 392, A: 440 };
  function hz(n) { return P[n[0]] * Math.pow(2, (+n[1] || 4) - 4); }
  // the faraway flute makes its tunes up as it goes, so no two are alike: a little idea, the same idea again a bit higher or lower,
  // and then a way home. Only notes that sound good together, [note, beats]
  var LADDER = ['G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5'], BEATS = [[1, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [1.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1], [1, 1, 0.5, 0.5], [2, 0.5, 0.5]], HOMES = [2, 2, 0, 4];
  function newTune() {
    var pick = function (L) { return L[Math.floor(Math.random() * L.length)]; }, on = function (k) { return LADDER[Math.max(0, Math.min(6, k))]; }, B = pick(BEATS), at = 1 + Math.floor(Math.random() * 4), way = [], k = 0, up = pick([-1, 1, 1, 2]), out = [];
    B.forEach(function (b, i) { way.push(k); k += pick(k > 1 ? [-1, -1, -2, 1] : k < -1 ? [1, 1, 2, -1] : [1, 1, -1, 2, 0]); }); B.forEach(function (b, i) { out.push([on(at + way[i]), b]); }); B.forEach(function (b, i) { out.push([on(at + up + way[i]), b]); });
    var home = pick(HOMES); out.push([on(home + pick([1, 2])), 0.5], [on(home + pick([-1, 1])), 0.5], [on(home), 2]); return out;
  }
  // the lute in the tower: one slow, sad tune. It never gets to the end: it stops, waits, and starts over
  var LUTE = [['A4', 2], ['G4', 1], ['E4', 3], ['D4', 1], ['E4', 1], ['C4', 4], ['A3', 1], ['C4', 1], ['D4', 2], ['E4', 1], ['D4', 1], ['A3', 4]], STOPS = [5, 9, 6, 11];

  window.PondSound = function (ac, out) {
    var bufs = {}, tries = 0;
    function noise() { if (bufs.noise) return bufs.noise; var n = ac.sampleRate * 2, b = bufs.noise = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
    function env(at, up, vol, dur, to) { var g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + up); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); g.connect(to || out); return g; }
    function tone(at, f0, f1, dur, vol, type, to, up) { var o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur); o.connect(env(at, up || 0.008, vol, dur, to)); o.start(at); o.stop(at + dur + 0.05); }
    function hiss(at, dur, vol, type, f0, f1, q, to) { var s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise(); s.loop = true; f.type = type; f.Q.value = q || 0.8; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1 || f0, at + dur); s.connect(f); f.connect(env(at, Math.min(0.03, dur / 4), vol, dur, to)); s.start(at); s.stop(at + dur + 0.05); }
    // a plucked string, worked out sample by sample: a burst of noise goes round and round, and gets softer every time
    function string(f) {
      var k = Math.round(f * 10); if (bufs[k]) return bufs[k]; var sr = ac.sampleRate, n = Math.floor(sr * 2.6), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), per = sr / f - 0.5, N = Math.floor(per), fr = per - N, ring = new Float32Array(N + 1), i, last = 0, top = 0;
      for (i = 0; i <= N; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; ring[i] = last; }
      for (i = 0; i < n; i++) { var a = i < N + 1 ? ring[i] : d[i - N], z = i < N + 1 ? ring[(i + 1) % (N + 1)] : d[i - N - 1], v = i < N + 1 ? a : (a * (1 - fr) + z * fr); if (i >= N + 2) { var a2 = d[i - N - 1], z2 = d[i - N - 2]; v = (v + (a2 * (1 - fr) + z2 * fr)) * 0.4985; } d[i] = v; }
      for (i = 0; i < n; i++) { d[i] *= Math.min(1, (n - i) / (sr * 0.3)); top = Math.max(top, Math.abs(d[i])); } for (i = 0; i < n; i++) d[i] /= top || 1; bufs[k] = b; return b;
    }
    function pluck(at, f, vol, to) { var s = ac.createBufferSource(), g = ac.createGain(), l = ac.createBiquadFilter(); s.buffer = string(f); l.type = 'lowpass'; l.frequency.value = 2600; g.gain.value = vol; s.connect(l); l.connect(g); g.connect(to || out); s.start(at); }
    function blow(at, f, dur, vol, to) {   // a flute: a soft start, a little wobble, a little breath
      var g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.07); g.gain.setValueAtTime(vol, at + Math.max(0.08, dur - 0.09)); g.gain.linearRampToValueAtTime(0.0001, at + dur + 0.05); g.connect(to); v.frequency.value = 5; vg.gain.setValueAtTime(0, at); vg.gain.linearRampToValueAtTime(f * 0.006, at + Math.min(0.5, dur)); v.connect(vg); v.start(at); v.stop(at + dur + 0.1);
      [[1, 1], [2, 0.16], [3, 0.05]].forEach(function (h) { var o = ac.createOscillator(), hg = ac.createGain(); o.frequency.value = f * h[0]; hg.gain.value = h[1]; vg.connect(o.frequency); o.connect(hg); hg.connect(g); o.start(at); o.stop(at + dur + 0.1); }); hiss(at, dur, vol * 0.05, 'bandpass', f * 2, f * 2, 3, to);
    }
    // ---- battles: every sound is built in layers (a crack, a body, a ring, a tail) and goes through a little grit and a stone-hall echo
    function battle() {
      var bus = ac.createGain(), grit = ac.createWaveShaper(), dry = ac.createGain(), wet = ac.createGain(), hall = ac.createConvolver(), curve = new Float32Array(1024), i, n = Math.floor(ac.sampleRate * 0.9), ir = ac.createBuffer(2, n, ac.sampleRate);
      for (i = 0; i < 1024; i++) { var x = i / 511.5 - 1; curve[i] = Math.tanh(x * 1.7) / Math.tanh(1.7); } for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch), lp = 0; for (i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.45; d[i] = lp * Math.pow(1 - i / n, 3.2); } }
      grit.curve = curve; hall.buffer = ir; dry.gain.value = 0.85; wet.gain.value = 0.26; bus.connect(grit); grit.connect(dry); dry.connect(out); grit.connect(hall); hall.connect(wet); wet.connect(out);
      var vary = function (f, k) { return f * (1 + (Math.random() * 2 - 1) * (k || 0.06)); };   // never quite the same twice
      function thump(at, f0, f1, dur, vol) { tone(at, vary(f0), f1, dur, vol, 'sine', bus, 0.003); tone(at, vary(f0) * 1.5, f1 * 1.4, dur * 0.5, vol * 0.4, 'triangle', bus, 0.002); }
      function crack(at, vol, f) { hiss(at, 0.035, vol, 'highpass', f || 2400, f || 2400, 0.7, bus); }
      function crunch(at, dur, vol, f0, f1) { hiss(at, dur, vol, 'lowpass', f0, f1, 1.1, bus); }
      function ring(at, fs, dur, vol) { fs.forEach(function (f, i) { tone(at, vary(f, 0.015), f * 0.995, dur * (1 - i * 0.13), vol / (1 + i * 0.6), 'sine', bus, 0.002); }); }   // metal: notes that don't belong together
      function whoosh(at, dur, vol, lo, hi) { hiss(at, dur * 0.55, vol, 'bandpass', lo, hi, 1.4, bus); hiss(at + dur * 0.4, dur * 0.6, vol * 0.7, 'bandpass', hi, lo * 1.3, 1.2, bus); }
      function brass(at, names, dur, vol) { names.forEach(function (nm) { [-1, 1].forEach(function (k) { var o = ac.createOscillator(), f = ac.createBiquadFilter(), F = hz(nm); o.type = 'sawtooth'; o.frequency.value = F * (1 + k * 0.004); f.type = 'lowpass'; f.Q.value = 1; f.frequency.setValueAtTime(F * 1.5, at); f.frequency.linearRampToValueAtTime(F * 6, at + 0.06); f.frequency.exponentialRampToValueAtTime(F * 2, at + dur); o.connect(f); f.connect(env(at, 0.02, vol / names.length, dur, bus)); o.start(at); o.stop(at + dur + 0.05); }); }); }
      function sparkle(at, k, vol) { for (var i = 0; i < k; i++) { var f = hz(['C6', 'D6', 'E6', 'G6', 'A6'][Math.floor(Math.random() * 5)]) * (Math.random() < 0.4 ? 2 : 1); tone(at + i * 0.045 + Math.random() * 0.02, f, f, 0.22, vol, 'sine', bus, 0.003); } }
      var F = {
        blip: function (at) { tone(at, 660, 660, 0.05, 0.09, 'square', bus, 0.002); },
        start: function (at) { whoosh(at, 0.34, 0.5, 300, 3400); brass(at + 0.2, ['A3', 'E4'], 0.16, 0.5); brass(at + 0.38, ['C4', 'G4'], 0.42, 0.6); thump(at + 0.2, 110, 55, 0.2, 0.4); thump(at + 0.38, 110, 45, 0.34, 0.5); },
        boss: function (at) { whoosh(at, 0.5, 0.5, 200, 2200); [0.3, 0.72, 0.9].forEach(function (d) { thump(at + d, 95, 36, 0.45, 0.75); }); ring(at + 0.3, [98, 147, 233, 311, 523], 1.9, 0.26); brass(at + 0.9, ['A2', 'E3', 'C4'], 0.95, 0.75); },
        swing: function (at) { whoosh(at, 0.24, 0.55, 520, 3600); },
        knock: function (at, who, last) {   // a hammer on a nail: who: 0 or 1, two hammers. The nail rings higher as it goes in
          var f = (who ? 300 : 380) * (0.96 + Math.random() * 0.08) * (last ? 1.18 : 1); tone(at, f, f * 0.55, 0.075, last ? 0.2 : 0.15, 'triangle', bus, 0.002); tone(at, f * 5.4, f * 5.1, 0.05, 0.03, 'sine', bus, 0.002); hiss(at, 0.03, 0.09, 'bandpass', 1900, 1200, 1, bus); },
        dream: function (at) {   // drifting off: a harp running up into the clouds, a soft wind, and one warm note underneath
          ['C4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'].forEach(function (n, i) { var f = hz(n), a = at + i * 0.085 + i * i * 0.004; tone(a, f, f, 1.1, 0.07, 'triangle', bus, 0.004); tone(a, f * 2, f * 2, 0.7, 0.02, 'sine', bus, 0.004); }); hiss(at, 1.9, 0.07, 'bandpass', 300, 3200, 0.8, bus); [hz('C3'), hz('G3'), hz('E4')].forEach(function (f) { tone(at + 0.1, f, f, 2.6, 0.07, 'sine', bus, 0.6); }); },
        wake: function (at) { ['E6', 'C6', 'A5', 'G5', 'E5', 'C5'].forEach(function (n, i) { var f = hz(n); tone(at + i * 0.11, f, f, 0.8, 0.05, 'triangle', bus, 0.004); }); },
        munch: function (at) { [0, 0.2, 0.4].forEach(function (d) { hiss(at + d, 0.07, 0.14, 'bandpass', 1500, 700, 1.2, bus); }); },
        clink: function (at) { [2100, 2850].forEach(function (f, i) { tone(at + i * 0.09, f, f, 0.32, 0.05, 'sine', bus, 0.002); tone(at + i * 0.09, f * 2.7, f * 2.7, 0.14, 0.02, 'sine', bus, 0.002); }); },
        thunder: function (at) { hiss(at, 0.5, 0.2, 'lowpass', 420, 160, 0.6, bus); hiss(at + 0.25, 2.6, 0.42, 'lowpass', 190, 60, 0.7, bus); [0.3, 0.85, 1.5].forEach(function (d, i) { tone(at + d, 62 - i * 6, 34, 0.9, 0.34 - i * 0.08, 'sine', bus, 0.08); }); },   // a long way off: no crack, only the roll
        splash: function (at) { hiss(at, 1.5, 0.34, 'lowpass', 1500, 420, 0.7, bus); hiss(at + 0.06, 0.5, 0.2, 'bandpass', 2600, 900, 0.8, bus); [0.12, 0.3, 0.46, 0.7].forEach(function (d, i) { tone(at + d, 420 + i % 2 * 180, 760 + i * 70, 0.11, 0.07, 'sine', bus); }); },   // water: a rush, and then a few bubbles (1.94)
        horn: function (at) { [0, 0.24].forEach(function (d) { [349, 440].forEach(function (f) { tone(at + d, f, f, 0.2, 0.1, 'sawtooth', bus, 0.01); tone(at + d, f / 2, f / 2, 0.2, 0.07, 'square', bus, 0.01); }); }); },   // honk, honk
        whoop: function (at) { [0, 0.5].forEach(function (d) { tone(at + d, 600, 1400, 0.42, 0.07, 'triangle', bus, 0.05); }); },   // a siren, a long way off
        squeak: function (at) { tone(at, vary(760, 0.1), 1180, 0.09, 0.06, 'triangle', bus, 0.01); tone(at + 0.07, 1120, 820, 0.12, 0.05, 'triangle', bus, 0.01); },   // a tight grip on a brass pole
        mat: function (at, big) { thump(at, big ? 120 : 90, 38, big ? 0.42 : 0.22, big ? 0.7 : 0.35); hiss(at, big ? 0.55 : 0.22, big ? 0.3 : 0.12, 'lowpass', big ? 1500 : 900, 180, 0.7, bus); },   // landing on something soft. big: all the way in
        drill: function (at) { for (var i = 0; i < 9; i++) ring(at + i * 0.11, [1568, 2093], 0.3, 0.08); },   // the bell at the fire station
        whiff: function (at) { whoosh(at, 0.32, 0.4, 420, 2400); tone(at + 0.12, 520, 210, 0.22, 0.12, 'triangle', bus); },
        hit: function (at) { crack(at, 0.55); thump(at, 190, 58, 0.17, 0.75); crunch(at, 0.13, 0.5, 3600, 380); ring(at + 0.004, [2140, 3190, 4370], 0.2, 0.07); },
        smash: function (at) { F.hit(at); thump(at + 0.01, 120, 30, 0.42, 0.7); crunch(at + 0.03, 0.34, 0.42, 1900, 140); },   // a strong one: while it's dizzy, or the last hit
        spell: function (at) { ['A4', 'C5', 'E5', 'A5', 'C6'].forEach(function (nm, i) { var f = hz(nm); tone(at + i * 0.034, f, f * 1.01, 0.2, 0.17, 'triangle', bus); tone(at + i * 0.034, f * 2.01, f * 2.02, 0.12, 0.06, 'sine', bus); }); hiss(at, 0.24, 0.12, 'highpass', 3000, 8000, 0.8, bus); },
        zap: function (at) { tone(at, 1700, 110, 0.2, 0.3, 'sawtooth', bus, 0.002); crack(at, 0.4, 3200); thump(at, 230, 60, 0.18, 0.55); hiss(at, 0.22, 0.3, 'bandpass', 5200, 700, 1.6, bus); sparkle(at + 0.05, 5, 0.06); },
        guard: function (at) { crack(at, 0.3, 1800); thump(at, 260, 120, 0.1, 0.45); ring(at, [523, 1377, 2214, 3290, 4120], 0.55, 0.24); },
        ouch: function (at) { crack(at, 0.3, 1500); thump(at, 165, 48, 0.24, 0.8); crunch(at, 0.12, 0.4, 1300, 220); tone(at + 0.03, 540, 230, 0.17, 0.16, 'square', bus, 0.004); },
        wham: function (at) { crack(at, 0.6, 1400); thump(at, 125, 26, 0.75, 1); crunch(at, 0.55, 0.75, 2600, 90); crunch(at + 0.12, 0.6, 0.35, 700, 70); ring(at + 0.02, [82, 131, 207], 0.9, 0.2); tone(at + 0.05, 620, 160, 0.32, 0.16, 'square', bus, 0.004); },
        wind_up: function (at) { [0, 7].forEach(function (c) { var o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70 + c, at); o.frequency.exponentialRampToValueAtTime(230 + c * 3, at + 0.75); f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(180, at); f.frequency.exponentialRampToValueAtTime(2400, at + 0.75); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.3, at + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.85); l.frequency.setValueAtTime(8, at); l.frequency.linearRampToValueAtTime(22, at + 0.75); lg.gain.value = 0.1; l.connect(lg); lg.connect(g.gain); o.connect(f); f.connect(g); g.connect(bus); o.start(at); l.start(at); o.stop(at + 0.9); l.stop(at + 0.9); }); [0.86, 1].forEach(function (d) { tone(at + d, 988, 988, 0.09, 0.16, 'square', bus, 0.002); }); },   // and two quick beeps: guard!
        friend: function (at) { whoosh(at, 0.26, 0.35, 600, 4200); [['C5', 0.08], ['E5', 0.15], ['G5', 0.22], ['C6', 0.29]].forEach(function (q) { tone(at + q[1], hz(q[0]), hz(q[0]), 0.26, 0.2, 'triangle', bus); tone(at + q[1], hz(q[0]) * 2, hz(q[0]) * 2, 0.14, 0.05, 'square', bus); }); sparkle(at + 0.3, 6, 0.05); },
        knights: function (at) { [0, 0.13, 0.26].forEach(function (d) { thump(at + d, 140, 52, 0.16, 0.6); crunch(at + d, 0.07, 0.3, 2400, 600); }); brass(at + 0.02, ['C4', 'G4', 'E4'], 0.4, 0.6); brass(at + 0.42, ['C4', 'G4', 'C5'], 0.6, 0.75); [0.44, 0.53, 0.62].forEach(function (d) { crack(at + d, 0.4); ring(at + d, [1730, 2590, 3820, 4910], 0.36, 0.13); }); },
        down: function (at) { tone(at, 420, 58, 0.5, 0.22, 'square', bus, 0.004); crunch(at + 0.16, 0.42, 0.42, 1800, 160); sparkle(at + 0.3, 12, 0.06); },   // the creature goes up in glitter
        win: function (at) { [['G4', 0, 0.13], ['G4', 0.14, 0.13], ['G4', 0.28, 0.13], ['C5', 0.42, 0.34], ['A4', 0.76, 0.2], ['C5', 0.97, 0.2]].forEach(function (q) { brass(at + q[1], [q[0]], q[2] + 0.06, 0.36); }); brass(at + 1.18, ['C4', 'G4', 'E5'], 1.1, 0.9); [0, 0.42, 1.18].forEach(function (d) { thump(at + d, 110, 48, 0.28, 0.5); }); sparkle(at + 1.2, 8, 0.05); },
        coins: function (at) { [0, 0.09, 0.2].forEach(function (d) { tone(at + d, 1976, 1976, 0.06, 0.12, 'square', bus, 0.002); tone(at + d + 0.055, 2637, 2637, 0.24, 0.12, 'square', bus, 0.002); }); },
        potion: function (at) { [330, 440, 392, 523].forEach(function (f, i) { tone(at + i * 0.09, f * 0.7, f * 1.35, 0.075, 0.24, 'sine', bus, 0.01); }); [['C5', 0.4], ['E5', 0.48], ['G5', 0.56]].forEach(function (q) { tone(at + q[1], hz(q[0]), hz(q[0]), 0.35, 0.15, 'triangle', bus); }); },
        run: function (at) { for (var i = 0; i < 5; i++) { thump(at + i * 0.085, 210 - i * 14, 90, 0.06, 0.32 - i * 0.045); crunch(at + i * 0.085, 0.04, 0.2 - i * 0.03, 2600, 900); } },
        puff: function (at) { F.down(at); },   // in the wastelands even winning has no music in it
        lose: function (at) { [['E4', 0, 0.3], ['D4', 0.32, 0.3], ['C4', 0.64, 0.34]].forEach(function (q) { brass(at + q[1], [q[0]], q[2], 0.4); }); brass(at + 1.02, ['A2', 'E3', 'A3'], 1.3, 0.7); thump(at + 1.02, 90, 32, 0.8, 0.6); },
        // a voice for every creature: big ones are low, little ones are high, and each has its own way of saying it. how: 0 hello, 1 when it strikes
        cry: function (at, kind, size, how) {
          var h = 7, i, base, type, k; for (i = 0; i < kind.length; i++) h = (h * 31 + kind.charCodeAt(i)) % 99991; base = 620 / Math.pow(Math.max(1, size / 9), 0.62) * (0.85 + h % 30 / 100); type = ['sawtooth', 'square', 'triangle'][h % 3]; k = how ? 1 : 1 + h % 3; var dur = (how ? 0.17 : 0.2) * (1 + Math.min(1, size / 110)), up = h % 5 < 2;
          for (i = 0; i < k; i++) { var o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createOscillator(), vg = ac.createGain(), a = at + i * dur * 0.82, b = base * (1 + i * (up ? 0.16 : -0.1)); o.type = type; o.frequency.setValueAtTime(b * (up ? 0.8 : 1.25), a); o.frequency.exponentialRampToValueAtTime(b * (up ? 1.35 : 1), a + dur * 0.35); o.frequency.exponentialRampToValueAtTime(b * 0.62, a + dur); v.type = 'square'; v.frequency.value = 18 + h % 40; vg.gain.value = b * (0.04 + h % 7 * 0.018); v.connect(vg); vg.connect(o.frequency); f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(b * 2, a); f.frequency.exponentialRampToValueAtTime(b * 4.4, a + dur * 0.4); f.frequency.exponentialRampToValueAtTime(b * 1.6, a + dur); o.connect(f); f.connect(env(a, 0.012, 0.5, dur, bus)); o.start(a); v.start(a); o.stop(a + dur + 0.05); v.stop(a + dur + 0.05); }
          if (size > 60) crunch(at, dur * k, 0.2, 500, 120); }
      };
      return F;
    }
    return {
      notes: NOTES,
      // each one plays a bit of tune, and says how long it takes
      flute: function (at, to) { var L = newTune(), t = at; L.forEach(function (q) { blow(t, hz(q[0]), q[1] * 0.36 * 0.92, 0.17, to); t += q[1] * 0.36; }); return t - at; },
      lute: function (at, to) { var n = STOPS[tries++ % STOPS.length], t = at; LUTE.slice(0, n).forEach(function (q, i) { pluck(t, hz(q[0]), 0.5, to); if (i % 4 === 0) pluck(t + 0.03, hz(q[0]) / 2, 0.22, to); t += q[1] * 0.46; }); return t - at; },
      chirp: function (row, at, vol, to, len) { var f = NOTES[['meadow', 'stumpwood', 'threadbare', 'dustflats', 'darklake'][row]], n = len || 0.45; tone(at, f * 0.94, f, n, 0.2 * vol, 'triangle', to, 0.04); tone(at + 0.02, f * 2, f * 2, n * 0.7, 0.05 * vol, 'sine', to, 0.05); },   // a small dragon, singing
      hum: function (row, at, vol, to, len) { var f = NOTES[['meadow', 'stumpwood', 'threadbare', 'dustflats', 'darklake'][row]] / 2, n = len || 0.5; tone(at, f * 0.98, f, n, 0.3 * vol, 'triangle', to, 0.07); tone(at, f * 2, f * 2, n * 0.8, 0.05 * vol, 'sine', to, 0.07); },   // Kreos humming, very softly
      strum: function (row, at, vol, to) { var f = NOTES[['meadow', 'stumpwood', 'threadbare', 'dustflats', 'darklake'][row]]; pluck(at, f, 0.75 * vol, to); pluck(at + 0.02, f / 2, 0.25 * vol, to); },   // one note on the lute: C D E G A
      siren: function (to, kind, K) {   // goes until it's stopped. kind: 'wail', 'yelp', or 'hold' for one steady note. Soft to start with, and never louder than the rest of the game
        var t = ac.currentTime + 0.02, o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), far = ac.createGain(), l = null, lg; o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 0.8; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.7);
        [o, o2].forEach(function (q) { q.frequency.value = kind === 'hold' ? K.note : (K.low + K.high) / 2; q.connect(f); }); f.connect(g); g.connect(far); far.connect(to);
        if (kind !== 'hold') { l = ac.createOscillator(); lg = ac.createGain(); var w = ac.createPeriodicWave(new Float32Array([0, -1]), new Float32Array([0, 0]), { disableNormalization: true }); l.setPeriodicWave(w); l.frequency.value = K[kind] / 60; lg.gain.value = (K.high - K.low) / 2; l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); l.start(t); }   // from low to high and back, the same as sirenPitch in model.js
        o.start(t); o2.start(t); return { bend: function (k) { [o, o2].forEach(function (q) { q.detune.setTargetAtTime(1200 * Math.log2(k), ac.currentTime, 0.03); }); }, loud: function (k) { far.gain.setTargetAtTime(k, ac.currentTime, 0.05); }, stop: function () { var n = ac.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.06); [o, o2, l].forEach(function (q) { if (q) q.stop(n + 0.4); }); } };
      },
      wind: function (to) {   // blows until it's stopped. set(strength, storm): both 0 to 1
        var s = ac.createBufferSource(), n = ac.sampleRate * 6, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), x = 0, i, w, fade = ac.sampleRate; for (i = 0; i < n; i++) { x = 0.985 * x + (Math.random() * 2 - 1) * 0.12; d[i] = x; } for (i = 0; i < fade; i++) { w = i / fade; d[n - fade + i] = d[n - fade + i] * Math.sqrt(1 - w) + d[i] * Math.sqrt(w); }   // so the loop has no click in it
        s.buffer = b; s.loop = true; s.loopStart = 1; s.loopEnd = 6; var f = ac.createBiquadFilter(), g = ac.createGain(), lo = ac.createBiquadFilter(), lg = ac.createGain(); f.type = 'bandpass'; f.Q.value = 1.3; f.frequency.value = 420; g.gain.value = 0; lo.type = 'lowpass'; lo.frequency.value = 130; lg.gain.value = 0; s.connect(f); f.connect(g); g.connect(to); s.connect(lo); lo.connect(lg); lg.connect(to); s.start();
        return { set: function (k, storm) { var t = ac.currentTime, gust = 0.6 + 0.3 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 1.9 + 1); g.gain.setTargetAtTime(k * gust, t, 0.7); f.frequency.setTargetAtTime(330 + 260 * gust + 220 * storm, t, 0.8); lg.gain.setTargetAtTime(k * storm * 0.42, t, 0.9); } };
      },
      drum: function (row, at, vol, to) {   // 0 boom, 1 tap, 2 tss
        if (row === 0) { tone(at, 150, 52, 0.34, 0.6 * vol, 'sine', to); hiss(at, 0.03, 0.18 * vol, 'lowpass', 900, 400, 0.8, to); } else if (row === 1) { tone(at, 330, 210, 0.13, 0.3 * vol, 'triangle', to); hiss(at, 0.06, 0.2 * vol, 'bandpass', 1700, 1100, 0.9, to); } else hiss(at, 0.13, 0.17 * vol, 'highpass', 5200, 6500, 0.7, to); },
      tambourine: function (row, at, vol, to) {   // 0 shake, 1 ching, 2 roll: lots of little jingles, a hair apart
        var jing = function (t, v, d) { [6230, 7480, 8610, 9750].forEach(function (f, i) { tone(t + i * 0.006, f, f * 0.99, d * (1 - i * 0.12), 0.024 * v, 'sine', to, 0.003); }); hiss(t, d * 0.7, 0.09 * v, 'highpass', 6000, 7600, 0.8, to); };
        if (row === 0) jing(at, 1.7 * vol, 0.11); else if (row === 1) { hiss(at, 0.05, 0.22 * vol, 'bandpass', 1500, 900, 0.9, to); jing(at, 2 * vol, 0.32); } else for (var i = 0; i < 6; i++) jing(at + i * 0.04, (0.7 + i * 0.2) * vol, 0.08); },
      pipe: function (row, at, vol, to, len) { blow(at, [523.25, 587.33, 659.25, 783.99, 880][row], len || 0.4, 0.26 * vol, to); },   // Sir Rowan's flute: C D E G A. len: seconds
      horn: function (row, at, vol, to, len) {   // Sir Hale's horn, an octave below the strings: it swells up, holds, and lets go slowly
        var F = [130.81, 146.83, 164.81, 196, 220][row], n = len || 0.6, f = ac.createBiquadFilter(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(); f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(F * 1.6, at); f.frequency.linearRampToValueAtTime(F * 6.5, at + 0.16); f.frequency.linearRampToValueAtTime(F * 4, at + n);
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.22 * vol, at + 0.09); g.gain.setValueAtTime(0.2 * vol, at + Math.max(0.1, n - 0.1)); g.gain.linearRampToValueAtTime(0.0001, at + n + 0.14); f.connect(g); g.connect(to); v.frequency.value = 4.6; vg.gain.setValueAtTime(0, at); vg.gain.linearRampToValueAtTime(F * 0.005, at + Math.max(0.3, n)); v.connect(vg); v.start(at); v.stop(at + n + 0.2);
        [[1, 'sawtooth', 0.5], [1.004, 'sawtooth', 0.4], [2, 'triangle', 0.3], [0.5, 'sine', 0.35]].forEach(function (h) { var o = ac.createOscillator(), hg = ac.createGain(); o.type = h[1]; o.frequency.setValueAtTime(F * h[0] * 0.97, at); o.frequency.linearRampToValueAtTime(F * h[0], at + 0.07); hg.gain.value = h[2]; vg.connect(o.frequency); o.connect(hg); hg.connect(f); o.start(at); o.stop(at + n + 0.2); }); },
      fiddle: function (row, at, vol, to, len) {   // Dame Wren's fiddle, between the horn and the flute: a bow that leans in, a warm box, a shimmer
        var F = NOTES[['meadow', 'stumpwood', 'threadbare', 'dustflats', 'darklake'][row]], n = len || 0.6, g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(), lp = ac.createBiquadFilter(), b1 = ac.createBiquadFilter(), b2 = ac.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, at); lp.frequency.linearRampToValueAtTime(3400, at + 0.14); b1.type = 'peaking'; b1.frequency.value = 460; b1.gain.value = 7; b1.Q.value = 2; b2.type = 'peaking'; b2.frequency.value = 2700; b2.gain.value = 5; b2.Q.value = 1.4; g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.085 * vol, at + 0.1); g.gain.setValueAtTime(0.08 * vol, at + Math.max(0.11, n - 0.08)); g.gain.linearRampToValueAtTime(0.0001, at + n + 0.12);
        v.frequency.value = 5.6; vg.gain.setValueAtTime(0, at); vg.gain.linearRampToValueAtTime(F * 0.009, at + Math.min(0.45, n)); v.connect(vg); v.start(at); v.stop(at + n + 0.2); [1, 1.003].forEach(function (h) { var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F * h; vg.connect(o.frequency); o.connect(lp); o.start(at); o.stop(at + n + 0.2); }); lp.connect(b1); b1.connect(b2); b2.connect(g); g.connect(to); hiss(at, 0.09, 0.02 * vol, 'bandpass', 2600, 1800, 1, to); },
      string: function (k, at, to) { pluck(at, NOTES[k], 0.75, to); pluck(at + 0.02, NOTES[k] * 2, 0.16, to); },
      fx: battle()
    };
  };
})();
