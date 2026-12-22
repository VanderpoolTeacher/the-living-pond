// The Imagination Realm's sounds, all made here with the Web Audio API: no recordings, nothing to download.
// PondSound(ac, out) makes a set of instruments that play into out. game.js decides what plays, and when.
// The five notes are the ones in the strings of the wastelands. Any of them sound good together, in any order.
(function () {
  'use strict';
  var NOTES = { meadow: 261.63, stumpwood: 293.66, threadbare: 329.63, dustflats: 392, darklake: 440 };   // C D E G A
  var P = { C: 261.63, D: 293.66, E: 329.63, G: 392, A: 440 };
  function hz(n) { return P[n[0]] * Math.pow(2, (+n[1] || 4) - 4); }
  // the faraway flute: short, cheerful bits of tune, [note, beats]
  var FLUTE = [
    [['E5', 1], ['G5', 0.5], ['A5', 0.5], ['G5', 1], ['E5', 1], ['D5', 0.5], ['E5', 0.5], ['C5', 2]],
    [['G4', 0.5], ['A4', 0.5], ['C5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 1], ['C5', 0.5], ['D5', 0.5], ['E5', 2]],
    [['A5', 0.5], ['G5', 0.5], ['E5', 1], ['G5', 0.5], ['E5', 0.5], ['D5', 1], ['C5', 0.5], ['D5', 0.5], ['A4', 0.5], ['C5', 2]],
    [['C5', 0.5], ['E5', 0.5], ['G5', 1], ['G5', 0.5], ['A5', 0.5], ['G5', 0.5], ['E5', 0.5], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 2]]];
  // the lute in the tower: one slow, sad tune. It never gets to the end: it stops, waits, and starts over
  var LUTE = [['A4', 2], ['G4', 1], ['E4', 3], ['D4', 1], ['E4', 1], ['C4', 4], ['A3', 1], ['C4', 1], ['D4', 2], ['E4', 1], ['D4', 1], ['A3', 4]], STOPS = [5, 9, 6, 11];

  window.PondSound = function (ac, out) {
    var bufs = {}, turn = 0, tries = 0;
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
    return {
      notes: NOTES,
      // each one plays a bit of tune, and says how long it takes
      flute: function (at, to) { var L = FLUTE[turn++ % FLUTE.length], t = at; L.forEach(function (q) { blow(t, hz(q[0]), q[1] * 0.36 * 0.92, 0.17, to); t += q[1] * 0.36; }); return t - at; },
      lute: function (at, to) { var n = STOPS[tries++ % STOPS.length], t = at; LUTE.slice(0, n).forEach(function (q, i) { pluck(t, hz(q[0]), 0.5, to); if (i % 4 === 0) pluck(t + 0.03, hz(q[0]) / 2, 0.22, to); t += q[1] * 0.46; }); return t - at; },
      wind: function (to) {   // blows until it's stopped. set(strength, storm): both 0 to 1
        var s = ac.createBufferSource(), n = ac.sampleRate * 6, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), x = 0, i, w, fade = ac.sampleRate; for (i = 0; i < n; i++) { x = 0.985 * x + (Math.random() * 2 - 1) * 0.12; d[i] = x; } for (i = 0; i < fade; i++) { w = i / fade; d[n - fade + i] = d[n - fade + i] * Math.sqrt(1 - w) + d[i] * Math.sqrt(w); }   // so the loop has no click in it
        s.buffer = b; s.loop = true; s.loopStart = 1; s.loopEnd = 6; var f = ac.createBiquadFilter(), g = ac.createGain(), lo = ac.createBiquadFilter(), lg = ac.createGain(); f.type = 'bandpass'; f.Q.value = 1.3; f.frequency.value = 420; g.gain.value = 0; lo.type = 'lowpass'; lo.frequency.value = 130; lg.gain.value = 0; s.connect(f); f.connect(g); g.connect(to); s.connect(lo); lo.connect(lg); lg.connect(to); s.start();
        return { set: function (k, storm) { var t = ac.currentTime, gust = 0.6 + 0.3 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 1.9 + 1); g.gain.setTargetAtTime(k * gust, t, 0.7); f.frequency.setTargetAtTime(330 + 260 * gust + 220 * storm, t, 0.8); lg.gain.setTargetAtTime(k * storm * 0.42, t, 0.9); } };
      },
      drum: function (row, at, vol, to) {   // 0 boom, 1 tap, 2 tss
        if (row === 0) { tone(at, 150, 52, 0.34, 0.6 * vol, 'sine', to); hiss(at, 0.03, 0.18 * vol, 'lowpass', 900, 400, 0.8, to); } else if (row === 1) { tone(at, 330, 210, 0.13, 0.3 * vol, 'triangle', to); hiss(at, 0.06, 0.2 * vol, 'bandpass', 1700, 1100, 0.9, to); } else hiss(at, 0.13, 0.17 * vol, 'highpass', 5200, 6500, 0.7, to); },
      string: function (k, at, to) { pluck(at, NOTES[k], 0.75, to); pluck(at + 0.02, NOTES[k] * 2, 0.16, to); },
      fx: {
        start: function (at) { tone(at, 196, 196, 0.16, 0.16, 'triangle'); tone(at + 0.13, 261.6, 261.6, 0.3, 0.18, 'triangle'); },
        swing: function (at) { hiss(at, 0.16, 0.13, 'bandpass', 700, 2600, 1.2); },
        hit: function (at) { hiss(at, 0.09, 0.3, 'lowpass', 2600, 500); tone(at, 230, 85, 0.16, 0.34, 'triangle'); },
        spell: function (at) { [523.3, 659.3, 784, 1046.5].forEach(function (f, i) { tone(at + i * 0.055, f, f * 1.03, 0.28, 0.1, 'sine'); }); },
        guard: function (at) { tone(at, 1244, 1240, 0.22, 0.09, 'triangle'); tone(at, 1865, 1860, 0.14, 0.05, 'sine'); hiss(at, 0.05, 0.1, 'highpass', 3000); },
        ouch: function (at) { tone(at, 150, 62, 0.22, 0.4, 'triangle'); hiss(at, 0.07, 0.16, 'lowpass', 900, 300); },
        wham: function (at) { tone(at, 120, 38, 0.5, 0.55, 'triangle'); hiss(at, 0.3, 0.3, 'lowpass', 1400, 160); },
        wind_up: function (at) { tone(at, 130, 262, 0.55, 0.11, 'sawtooth', null, 0.3); },
        friend: function (at) { [392, 523.3, 659.3].forEach(function (f, i) { tone(at + i * 0.09, f, f, 0.35, 0.13, 'triangle'); }); },
        knights: function (at) { [0, 0.16, 0.32].forEach(function (d, i) { tone(at + d, 130 + i * 12, 60, 0.2, 0.36, 'triangle'); hiss(at + d, 0.05, 0.12, 'lowpass', 1200, 400); }); hiss(at + 0.5, 0.25, 0.12, 'highpass', 4200); },
        win: function (at) { [['G4', 0], ['C5', 0.12], ['E5', 0.24], ['G5', 0.36], ['E5', 0.5], ['G5', 0.62]].forEach(function (q, i) { tone(at + q[1], hz(q[0]), hz(q[0]), i === 5 ? 0.7 : 0.2, 0.15, 'triangle'); }); },
        puff: function (at) { hiss(at, 0.4, 0.16, 'bandpass', 2400, 600, 0.7); },   // in the wastelands even winning has no music in it
        lose: function (at) { [['E4', 0], ['D4', 0.22], ['C4', 0.44], ['A3', 0.7]].forEach(function (q) { tone(at + q[1], hz(q[0]), hz(q[0]), 0.4, 0.16, 'triangle'); }); }
      }
    };
  };
})();
