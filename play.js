/* The Living Pond — play sessions, and a log of how somebody plays.
 *
 * Only for the private Claude copy. The public page doesn't load this file, so nothing is recorded there.
 * The page loads this instead of game.js:
 *   <script src="play.js" data-game="game.js" data-test-key="living-pond-dev-121"></script>
 * It asks which game to open, then loads game.js. Each game (session) has its own save, and everything the
 * player does goes in its log. Both are kept on this device and, when Claude's storage answers, in the artifact:
 *   sessions/<id>               name, day, coins, minutes played, and the save itself
 *   sessions/<id>/log/<run>-<n> up to 200 log lines each. A run is one time the game was opened
 *   sessions/<id>/days/<...>    the whole save at the start of each run and each morning
 *
 * A log line: i number, t real time (ms), d day, c clock, w where, k kind, and then by kind:
 *   start, end      the game was opened or closed      act   n action, a details, ok, m what the game said, r result, ch what changed [before, after]
 *   tap, drag       what was tapped, or where (0-100)  keys  which keys, for how long (ms)
 *   walk            [seconds, x, y] on the way         where, tab  went somewhere, opened a panel
 *   says, dialog, screen, bubble  words the player saw choose  the button picked in a dialog
 *   typed           a name or other words              day   a night went by: news, ch
 *   journal, change  a new journal line, or something that changed outside an action
 *   idle, away, back  no input for 30 seconds or more, and leaving or coming back to the page
 */
(function () {
  'use strict';
  var M = window.LivingPond, me = document.currentScript, GAME = me.dataset.game, TESTKEY = me.dataset.testKey || '';
  var $ = function (id) { return document.getElementById(id); };
  var store = (function () { try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); return localStorage; } catch (e) { return null; } })();
  var get = function (k) { try { return store && store.getItem(k); } catch (e) { return null; } };
  var put = function (k, v) { try { if (!store) return false; store.setItem(k, v); return true; } catch (e) { return false; } };
  var drop = function (k) { try { if (store) store.removeItem(k); } catch (e) {} };
  var INDEX = 'living-pond-sessions-v1', LOGKEY = 'living-pond-log/';
  var CHUNK = 200, CHUNKSIZE = 90000;
  var db = null, dbState = 'waiting';   // waiting, on, off
  var LOCAL = {}, CLOUD = {}, CUR = null, G = null;
  try { (JSON.parse(get(INDEX)) || []).forEach(function (q) { if (q && typeof q.id === 'string') LOCAL[q.id] = q; }); } catch (e) {}
  function saveIndex() { put(INDEX, JSON.stringify(Object.keys(LOCAL).map(function (k) { return LOCAL[k]; }))); }
  function keyOf(id) { return LOCAL[id] && LOCAL[id].key || 'living-pond-session/' + id; }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // ---------- sending: one write at a time, the newest copy of each document ----------
  var OUT = {}, sending = false, wait = 0, lastErr = '';
  function send(path, body, done) { OUT[path] = { body: body, done: done }; pump(); }
  function pump() {
    if (!db || sending) return; var path = Object.keys(OUT)[0]; if (!path) return;
    var job = OUT[path]; delete OUT[path]; sending = true;
    var p; try { p = db.doc(path).set(job.body); } catch (e) { p = Promise.reject(e); }
    p.then(function () { sending = false; wait = 0; lastErr = ''; if (job.done) job.done(); foot(); pump(); }, function (e) {
      sending = false; lastErr = e && e.code || 'error'; if (!OUT[path]) OUT[path] = job;   // try again later, unless there's a newer copy by now
      wait = Math.min(60000, wait ? wait * 2 : 3000); foot(); setTimeout(pump, wait);
    });
  }

  // ---------- the log ----------
  var RUN = '', SEQ = 0, NUM = 0, LINES = [], SIZE = 0, DIRTY = false, SENT = 0;
  function now() { return Date.now(); }
  function chunkPath() { return CUR.id + '/log/' + RUN + '-' + String(SEQ).padStart(4, '0'); }
  function line(k, o) {
    if (!CUR || !G || ENDED) return null; var S = G.state(), v = G.view(), e = { i: NUM++, t: now(), d: S.day, c: v.clock, w: v.where, k: k };
    for (var q in o) if (o[q] !== undefined) e[q] = o[q];
    LINES.push(e); SIZE += JSON.stringify(e).length; DIRTY = true;
    if (LINES.length >= CHUNK || SIZE > CHUNKSIZE) { flush(); SEQ++; LINES = []; SIZE = 0; }
    return e;
  }
  function flush() {
    if (!DIRTY || !LINES.length) return; DIRTY = false; var path = chunkPath(), n = LINES.length, body = { session: CUR.id, run: RUN, seq: SEQ, from: LINES[0].t, to: LINES[n - 1].t, count: n, lines: JSON.parse(JSON.stringify(LINES)) };
    if (!put(LOGKEY + path, JSON.stringify(body))) drop(LOGKEY + path);   // never leave an older copy behind
    send('sessions/' + path, body, function () { SENT = Math.max(SENT, now()); if (!(CUR && path === chunkPath() && DIRTY)) drop(LOGKEY + path); });
  }
  // what was still on this device when the page closed, or was never sent
  function leftovers() {
    if (!store) return; var L = []; for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k && k.indexOf(LOGKEY) === 0) L.push(k); }
    L.forEach(function (k) { var b; try { b = JSON.parse(get(k)); } catch (e) {} if (!b) return; var path = 'sessions/' + k.slice(LOGKEY.length); if (!OUT[path] && !(CUR && k === LOGKEY + chunkPath())) send(path, b, function () { drop(k); }); });
  }

  // ---------- what changed ----------
  var FLAT = {}, REF = null, JTOP = null, SNAP = '';
  function flat(S) {
    var o = {}; (function go(v, p, depth) {
      if (v && typeof v === 'object' && depth < 8) { for (var k in v) { if (!depth && /^(time|journal|books|money|day|schema)$/.test(k)) continue; go(v[k], p ? p + '.' + k : k, depth + 1); } }
      else o[p] = typeof v === 'number' ? Math.round(v * 100) / 100 : typeof v === 'string' ? v.slice(0, 80) : v;
    })(S, '', 0); return o;
  }
  function changes(a, b, quiet) {
    var ch = {}, n = 0, k, skip = quiet ? /^(pond|fish|ducks|trees|garden|flowers|today|realm\.(x|y)$)/ : /^realm\.(x|y)$/;
    var add = function (k, x, y) { if (skip.test(k)) return; if (n++ < 60) ch[k] = [x === undefined ? null : x, y === undefined ? null : y]; };
    for (k in b) if (a[k] !== b[k]) add(k, a[k], b[k]); for (k in a) if (!(k in b)) add(k, a[k], undefined);
    if (n > 60) ch.more = n - 60; return n ? ch : undefined;
  }
  function journal(S) {
    var J = S.journal || [], top = J[0], i; if (top === JTOP) return; for (i = 0; i < J.length && J[i] !== JTOP; i++);
    var fresh = JTOP ? J.slice(0, Math.min(i, 12)) : []; JTOP = top; fresh.reverse().forEach(function (q) { line('journal', { m: q.text }); });
  }
  function snap(why) { var S = G.state(), text = JSON.stringify(S); send('sessions/' + CUR.id + '/days/' + RUN + '-' + String(NUM).padStart(6, '0'), { session: CUR.id, run: RUN, at: now(), day: S.day, why: why, state: text }); }
  // catch up with anything that changed on its own (small games keep their own score, the clock moves on)
  function settle() {
    var S = G.state(); if (S !== REF) { var was = SNAP; if (REF && was) send('sessions/' + CUR.id + '/days/' + RUN + '-' + String(NUM).padStart(6, '0') + '-before', { session: CUR.id, run: RUN, at: now(), why: 'before a new farm was started or loaded', state: was }); if (REF) line('change', { m: 'A different farm was started or loaded' }); REF = S; FLAT = flat(S); JTOP = (S.journal || [])[0]; if (was) snap('a new farm was started or loaded'); SNAP = JSON.stringify(S); return; }
    var f = flat(S), ch = changes(FLAT, f, true); FLAT = f; if (ch) line('change', { ch: ch }); journal(S);
  }
  function plain(r) { var o = {}, n = 0; for (var k in r) if (!/^(ok|msg|undo)$/.test(k) && r[k] !== undefined && typeof r[k] !== 'function' && n++ < 12) { var v = r[k]; o[k] = v && typeof v === 'object' ? JSON.stringify(v).slice(0, 200) : v; } return n ? o : undefined; }
  function watch() {
    var act0 = M.act, last = null;
    M.act = function (s, name) {
      if (!G || s !== G.state()) return act0.apply(M, arguments);   // the buttons try every action on a copy first
      settle(); var from = REF, r = act0.apply(M, arguments);
      try {
        r = r || {}; var f = flat(s), ch = changes(FLAT, f), a = [].slice.call(arguments, 2); FLAT = f;
        if (name === 'realmStep' && !r.news && !r.healed && !r.msg) return r;   // a step in the Imagination Realm: walk has it
        var key = name + JSON.stringify(a) + r.msg; if (!r.ok && last && last.key === key && LINES[LINES.length - 1] === last.e) { last.e.again = (last.e.again || 0) + 1; last.e.t2 = now(); DIRTY = true; return r; }
        flushKeys(); var e = line('act', { n: name, a: a.length ? JSON.parse(JSON.stringify(a)) : undefined, ok: !!r.ok, m: r.msg, r: plain(r), ch: ch }); last = { key: key, e: e }; journal(s);
      } catch (err) { oops(err); }
      return r;
    };
    ['nextDay', 'debugJump', 'closeMarket', 'undoHelp'].forEach(function (name) {
      var f0 = M[name]; if (!f0) return; M[name] = function (s) {
        if (!G || s !== G.state()) return f0.apply(M, arguments); settle(); var day = s.day, r = f0.apply(M, arguments);
        try { var f = flat(s), ch = changes(FLAT, f), miles = r && r.milestones && r.milestones.length ? r.milestones.map(function (m) { return m.name; }) : undefined; FLAT = f;
          line(name === 'nextDay' ? 'day' : 'act', name === 'nextDay' ? { from: day, news: r && r.news && r.news.length ? r.news.slice(0, 12) : undefined, milestones: miles, ch: ch } : { n: name, a: [].slice.call(arguments, 1).map(String), ok: r ? r.ok !== false : true, m: r && (r.msg || typeof r === 'string' && r) || undefined, ch: ch });
          journal(s); if (name === 'nextDay') snap('morning'); } catch (err) { oops(err); }
        return r;
      };
    });
  }
  var OOPS = 0; function oops(err) { if (OOPS++ < 5) line('note', { m: 'The log missed something: ' + (err && err.message) }); }

  // ---------- hands: taps, keys, typing ----------
  var LASTIN = 0, KEYS = null, DOWN = {}, PD = null;
  function input() { var t = now(); if (LASTIN && t - LASTIN > 30000 && !document.hidden) line('idle', { ms: t - LASTIN }); LASTIN = t; }
  function flushKeys() { if (!KEYS) return; var K = KEYS; KEYS = null; line('keys', { seq: K.seq }); }
  function words(el) { return String(el.getAttribute('aria-label') || el.textContent || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 120); }
  function spot(e, el) { var b = el.getBoundingClientRect(); return [Math.round((e.clientX - b.left) / b.width * 1000) / 10, Math.round((e.clientY - b.top) / b.height * 1000) / 10]; }
  function hands() {
    var on = function (t, f) { document.addEventListener(t, function (e) { if (!CUR || !G) return; try { f(e); } catch (err) { oops(err); } }, true); };
    on('click', function (e) {
      input(); flushKeys(); if (e.target.closest('#play-foot')) return;
      var el = e.target.closest('button,a,input,select,label,[role="button"],[role="tab"],.mp,[data-go]'), o = {};
      if (el) {
        if (/^(INPUT|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|button|submit)$/.test(el.type)) return;
        o.what = words(el); if (el.id) o.id = el.id; var D = {}, n = 0; for (var k in el.dataset) if (n++ < 6 && k !== 'why') D[k] = String(el.dataset[k]).slice(0, 80); if (n) o.data = D;
        if (el.getAttribute('aria-disabled') === 'true') o.blocked = el.dataset.why || true;
        if (el.closest('#dialog-actions')) return line('choose', { title: $('dialog-title').textContent, what: o.what });
      } else { var c = e.target.closest('canvas,.place-view,#scene,.panel,.dialog-box') || e.target; o.on = c.id || String(c.className && c.className.baseVal === undefined ? c.className : c.tagName).slice(0, 40); o.at = spot(e, c); }
      if (e.detail === 0) o.byKey = true; line('tap', o);
    });
    on('pointerdown', function (e) { input(); PD = { x: e.clientX, y: e.clientY, t: now(), el: e.target, at: null }; var c = e.target.closest('canvas,.dialog-box,.panel'); if (c) { PD.c = c; PD.at = spot(e, c); } });
    on('pointerup', function (e) { var P = PD; PD = null; if (!P || !P.at || Math.hypot(e.clientX - P.x, e.clientY - P.y) < 14) return; line('drag', { on: P.c.id || P.c.className, from: P.at, to: spot(e, P.c), ms: now() - P.t }); });
    on('keydown', function (e) { input(); if (e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || DOWN[e.key]) return; DOWN[e.key] = now(); });
    on('keyup', function (e) { var t = DOWN[e.key]; delete DOWN[e.key]; if (!t) return; if (!KEYS) KEYS = { seq: [] }; KEYS.seq.push([e.key === ' ' ? 'Space' : e.key, now() - t]); KEYS.at = now(); if (KEYS.seq.length >= 40) flushKeys(); });
    on('change', function (e) { var t = e.target; input(); if (t.type === 'file') return; if (/^(checkbox|radio)$/.test(t.type)) return line('tap', { what: words(t.closest('label') || t), id: t.id || undefined, set: t.checked }); line('typed', { id: t.id || t.name || undefined, m: String(t.value).slice(0, 200) }); });
    document.addEventListener('visibilitychange', function () { if (!CUR || !G) return; flushKeys(); if (document.hidden) { line('away'); HID = now(); } else { line('back', { ms: HID ? now() - HID : undefined }); HID = 0; LASTIN = now(); } push(true); });
    window.addEventListener('pagehide', function () { if (!CUR || !G || ENDED) return; flushKeys(); closeWalk(); line('end'); push(true); });
  }
  var HID = 0, ENDED = false;

  // ---------- eyes: the words on the screen ----------
  function eyes() {
    var seen = function (id, f, opt) { var el = $(id); if (el) new MutationObserver(function () { try { f(el); } catch (err) { oops(err); } }).observe(el, opt); }, all = { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] };
    seen('toast', function (el) { if (el.textContent) line('says', { m: el.textContent.slice(0, 600) }); }, { childList: true });
    var dl = ''; seen('dialog', function (el) {
      if (el.hidden) { dl = ''; return; } var ti = $('dialog-title').textContent, tx = $('dialog-text').textContent, k = ti + '|' + tx; if (k === dl) return; dl = k;
      line('dialog', { title: ti, m: tx.slice(0, 1200), options: [].map.call($('dialog-actions').querySelectorAll('button'), words) });
    }, all);
    var hr = ''; seen('hero', function (el) { if (el.hidden) { if (hr) line('screen', { closed: hr }); hr = ''; return; } var h = el.querySelector('h2,h3'), ti = h ? h.textContent.slice(0, 120) : 'A screen'; if (ti === hr) return; hr = ti; line('screen', { title: ti }); }, all);
    var sp = ''; seen('speech', function (el) { var t = el.hidden ? '' : $('speech-text').textContent; if (t && t !== sp) line('bubble', { m: t.slice(0, 600) }); sp = t; }, all);
    seen('game-over', function (el) { if (!el.hidden) line('screen', { title: 'Game over: ' + $('go-text').textContent }); }, { attributes: true, attributeFilter: ['hidden'] });
  }

  // ---------- feet: where Kreos is ----------
  var WALK = null, SEEN = {};
  function closeWalk() { var W = WALK; WALK = null; if (W && W.p.length > 1) line('walk', { from: W.t, in: W.w, p: W.p }); }
  function step() {
    if (!CUR || !G || document.hidden) return; var v = G.view(), t = now(); if (KEYS && t - KEYS.at > 2500) flushKeys();
    if (v.where !== SEEN.where) { closeWalk(); if (SEEN.where) line('where', { from: SEEN.where, to: v.where }); SEEN.where = v.where; }
    if (v.tab !== SEEN.tab) { if (SEEN.tab) line('tab', { from: SEEN.tab, to: v.tab }); SEEN.tab = v.tab; }
    if (v.x === undefined) { closeWalk(); return; } var x = Math.round(v.x * 10) / 10, y = Math.round(v.y * 10) / 10;
    if (WALK) { var q = WALK.p[WALK.p.length - 1]; if (q[1] !== x || q[2] !== y) { WALK.p.push([Math.round((t - WALK.t) / 1000), x, y]); WALK.at = t; if (WALK.p.length >= 60) closeWalk(); } else if (t - WALK.at > 3000) closeWalk(); }
    if (!WALK) WALK = { t: t, at: t, w: v.where, p: [[0, x, y]] };
  }

  // ---------- saving the game itself ----------
  var SAVEDAT = 0, CLOUDAT = 0, PLAYED = 0, TICK = 0, NEEDS = false;
  function metaNow() { var S = G.state(), m = LOCAL[CUR.id]; m.updated = SAVEDAT; m.day = S.day; m.coins = S.coins; m.played = PLAYED; return m; }
  function push(hard) {   // hard: the page may be about to go
    if (!CUR || !G) return; flush(); if (!NEEDS || !hard && now() - CLOUDAT < 20000) return; NEEDS = false; CLOUDAT = now(); var m = metaNow(); saveIndex();
    send('sessions/' + CUR.id, { name: m.name, created: m.created, updated: m.updated, day: m.day, coins: m.coins, played: Math.round(m.played), kind: m.kind, runs: m.runs, run: RUN, state: SNAP });
  }
  function tick() { if (!CUR || !G) return; var t = now(); if (!document.hidden && t - LASTIN < 120000) PLAYED += Math.min(5000, t - TICK); TICK = t; try { settle(); } catch (err) { oops(err); } push(false); foot(); }

  var API = window.LivingPondPlay = {
    key: '', raw: null, fresh: true, test: false,
    // game.js calls this once, before it draws anything. state(): the farm. view(): where, tab, clock and maybe x and y
    attach: function (g) { G = g; },
    ready: function () {
      var S = G.state(); REF = S; FLAT = flat(S); JTOP = (S.journal || [])[0]; SNAP = JSON.stringify(S); TICK = LASTIN = now();
      line('start', { name: LOCAL[CUR.id].name, kind: LOCAL[CUR.id].kind, run: LOCAL[CUR.id].runs, version: ($('ver') || {}).textContent, size: [innerWidth, innerHeight], touch: navigator.maxTouchPoints > 0 }); snap('the game was opened');
      eyes(); hands(); NEEDS = true; SAVEDAT = now(); setInterval(tick, 2500); setInterval(function () { try { step(); } catch (err) { oops(err); } }, 1000); push(true); foot();
    },
    saved: function (S, text) { if (!CUR || S !== G.state()) return; SAVEDAT = now(); NEEDS = true; if (S === REF) SNAP = text; }
  };

  // ---------- the footer: who's playing, and the way back to the list ----------
  function foot() {
    var f = $('play-foot'); if (!f || !CUR) return; var left = Object.keys(OUT).length;
    f.querySelector('span').textContent = 'Playing: ' + LOCAL[CUR.id].name + ' · ' + (dbState === 'off' ? 'log kept on this device only' : dbState === 'waiting' ? 'log connecting…' : lastErr ? 'log waiting to save' : 'log saving' + (left > 3 ? ' (' + left + ' to go)' : ''));
  }
  function footer() {
    var f = document.createElement('p'); f.id = 'play-foot'; f.innerHTML = '<span></span> <button type="button" class="btn" id="play-switch">Switch game</button> <button type="button" class="btn" id="play-log">Download the log</button>'; document.querySelector('footer.ver').after(f); foot();
    $('play-switch').onclick = function () { this.disabled = true; flushKeys(); closeWalk(); line('end', { m: 'Switched games' }); push(true); ENDED = true; var t0 = now(), go = function () { if (now() - t0 > 6000 || !db || !sending && !Object.keys(OUT).length) return location.reload(); setTimeout(go, 150); }; go(); };
    $('play-log').onclick = function () { var b = this; b.disabled = true; download().then(function (m) { b.textContent = m; }, function () { b.textContent = 'That didn’t work'; }).then(function () { setTimeout(function () { b.disabled = false; b.textContent = 'Download the log'; }, 3500); }); };
  }
  function download() {
    flushKeys(); flush(); var id = CUR.id, name = LOCAL[id].name, chunks = {};
    if (store) for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k.indexOf(LOGKEY + id + '/') === 0) try { chunks[k.split('/').pop()] = JSON.parse(get(k)); } catch (e) {} }
    var cur = LINES.slice(), seq = RUN + '-' + String(SEQ).padStart(4, '0');
    return (db ? db.collection('sessions/' + id + '/log').limit(1000).get() : Promise.resolve({ docs: [] })).then(function (q) {
      q.docs.forEach(function (d) { var b = d.data(); if (!chunks[d.id] || chunks[d.id].count < b.count) chunks[d.id] = b; }); if (cur.length) chunks[seq] = { lines: cur };
      var lines = []; Object.keys(chunks).sort().forEach(function (k) { chunks[k].lines.forEach(function (e) { lines.push(Object.assign({ run: k.split('-')[0] }, e)); }); });
      var file = 'living-pond-log-' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game') + '.json', text = JSON.stringify({ session: id, name: name, lines: lines });
      return (window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null)).then(function (dl) {
        if (dl) return dl.save({ filename: file, data: text }).then(function () { return 'Saved ' + lines.length + ' lines'; });
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = file; document.body.appendChild(a); a.click(); a.remove(); return 'Saved ' + lines.length + ' lines';
      });
    });
  }

  // ---------- which game? ----------
  var box = document.createElement('div'); box.id = 'play-pick';
  var css = document.createElement('style'); css.textContent = '#play-pick{position:fixed;inset:0;z-index:9999;overflow:auto;background:#0b3b4a;display:flex;padding:16px}#play-pick .play-box{margin:auto;width:min(560px,100%);background:#fff8e8;color:#23303a;border:3px solid #0b2a36;border-radius:14px;padding:20px;box-sizing:border-box}#play-pick h2{margin:0 0 4px}#play-pick h3{margin:18px 0 6px}#play-pick p{margin:4px 0 10px}#play-pick ul{list-style:none;margin:0;padding:0}#play-pick li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid #d9cba8}#play-pick li b{display:block;overflow-wrap:anywhere}#play-pick li small{color:#54616b}#play-pick form{display:flex;gap:8px;flex-wrap:wrap}#play-pick input{flex:1 1 180px;min-width:0;font:inherit;padding:10px;border:2px solid #0b2a36;border-radius:8px;background:#fff;color:#23303a}#play-pick .plain{background:none;border:0;padding:6px 0;font:inherit;color:#0b5a70;text-decoration:underline;cursor:pointer}#play-pick li .btn{flex:none}#play-foot{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;justify-content:center;flex:none;margin:0;padding:2px 8px 6px;font-size:12px}#play-foot .btn{margin:0;width:auto;min-height:0;font-size:12px;padding:3px 10px;border-width:2px}';
  document.head.appendChild(css);
  function merged() { var o = {}; [LOCAL, CLOUD].forEach(function (L) { for (var k in L) if (!o[k] || (L[k].updated || 0) > (o[k].updated || 0)) o[k] = L[k]; }); return Object.keys(o).map(function (k) { return Object.assign({ id: k }, o[k]); }).sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }); }
  function ago(q) { var m = Math.round((q.played || 0) / 60000), s = 'Day ' + (q.day || 1) + ' · ' + (q.coins || 0) + ' coins · ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + m % 60 + ' min') + ' played'; return q.updated ? s + ' · last played ' + new Date(q.updated).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : s; }
  function list() {
    var ul = $('play-list'); if (!ul || CUR) return; ul.textContent = ''; var busy = dbState === 'waiting' && !SLOWDB, L = merged();
    L.forEach(function (q) { var li = document.createElement('li'), d = document.createElement('div'), n = document.createElement('b'), s = document.createElement('small'), b = document.createElement('button'); n.textContent = q.name; s.textContent = ago(q); d.append(n, s); b.className = 'btn go'; b.textContent = 'Play'; b.setAttribute('aria-label', 'Play ' + q.name); b.disabled = busy; b.onclick = function () { open(q.id); }; li.append(d, b); ul.append(li); });
    $('play-none').hidden = !!L.length; $('play-new-go').disabled = busy;
    $('play-state').textContent = busy ? 'Looking for saved games…' : dbState === 'on' ? 'Games and their logs are saved with this page, so you can carry on from another device.' : 'Claude’s storage isn’t answering, so games and logs are kept on this device for now.';
  }
  function fail(m) { $('play-err').textContent = m; }
  function open(id) {
    var c = CLOUD[id], l = LOCAL[id], raw = l ? get(keyOf(id)) : null; if (c && c.state && (!raw || (c.updated || 0) > (l.updated || 0))) raw = c.state;
    if (!raw && (l || c) && (l || c).day) return fail('That game’s save isn’t on this device, and Claude’s storage hasn’t sent it yet. Try again in a moment.');
    if (raw) { var v; try { v = M.validate(JSON.parse(raw)); } catch (e) { v = { ok: false }; } if (!v.ok) return fail('That save can’t be opened by this version of the game. Nothing was changed.'); }
    var m = LOCAL[id] = Object.assign({ created: now() }, l, c ? { name: c.name, created: c.created, kind: c.kind, played: Math.max(c.played || 0, l && l.played || 0), runs: Math.max(c.runs || 0, l && l.runs || 0) } : {}, { id: id }); m.runs = (m.runs || 0) + 1; PLAYED = m.played || 0;
    if (raw) put(keyOf(id), raw); saveIndex(); start(id, raw);
  }
  function make(name, kind) { var id = newId(); LOCAL[id] = { id: id, name: name.trim().slice(0, 40), kind: kind, created: now(), updated: now(), runs: 1, played: 0 }; saveIndex(); start(id, null); }
  function start(id, raw) {
    var m = LOCAL[id]; CUR = { id: id }; RUN = now().toString(36); API.key = keyOf(id); API.raw = raw; API.fresh = m.kind !== 'test'; API.test = m.kind === 'test';
    box.remove(); watch(); footer(); var s = document.createElement('script'); s.src = GAME; document.body.appendChild(s);
  }
  var SLOWDB = false;
  function pick() {
    if (TESTKEY && get(TESTKEY) && !Object.keys(LOCAL).some(function (k) { return LOCAL[k].key === TESTKEY; })) {   // the farm that was here before there were sessions
      var id = newId(), day = 0, coins = 0; try { var S = JSON.parse(get(TESTKEY)); day = S.day; coins = S.coins; } catch (e) {} LOCAL[id] = { id: id, name: 'Test farm', kind: 'test', key: TESTKEY, created: now(), updated: now(), day: day, coins: coins, runs: 0, played: 0 }; saveIndex();
    }
    box.innerHTML = '<div class="play-box" role="dialog" aria-modal="true" aria-labelledby="play-title"><h2 id="play-title">Who’s playing?</h2><p id="play-state" aria-live="polite"></p><ul id="play-list"></ul><p id="play-none" hidden>No games yet. Start the first one below.</p>' +
      '<h3>Start a new game from day 1</h3><form id="play-new"><input id="play-name" maxlength="40" autocomplete="off" aria-label="Player’s name" placeholder="Player’s name"><button class="btn go" id="play-new-go">Start</button></form><button type="button" class="plain" id="play-test">Or open a new test farm: day 22, with the debug box</button><p id="play-err" role="alert"></p></div>';
    document.body.appendChild(box); list();
    $('play-new').onsubmit = function (e) { e.preventDefault(); var n = $('play-name').value; if (!n.trim()) { fail('Type the player’s name first.'); $('play-name').focus(); return; } make(n, 'zero'); };
    $('play-test').onclick = function () { make('Test farm ' + new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }), 'test'); };
  }
  pick(); setTimeout(function () { SLOWDB = true; list(); }, 10000);
  var TRIES = 0;
  function connect() { (window.claude && window.claude.use ? window.claude.use('db') : Promise.resolve(null)).then(function (d) {
    if (!d) { dbState = 'off'; list(); foot(); return; } var took = function (q) { q.docs.forEach(function (x) { CLOUD[x.id] = x.data(); }); };
    return d.collection('sessions').limit(200).get().then(function (q) {
      took(q);
      if (CUR) {   // picked before the storage answered. If the copy there is newer, keep it before anything is written over it
        var c = CLOUD[CUR.id]; if (c && c.state && c.run !== RUN) OUT['sessions/' + CUR.id + '/days/' + RUN + '-other'] = { body: { session: CUR.id, run: RUN, at: now(), day: c.day, why: 'the copy that was here before', state: c.state } };
        var o = {}, other = 'sessions/' + CUR.id + '/days/' + RUN + '-other'; if (OUT[other]) o[other] = OUT[other]; for (var k in OUT) o[k] = OUT[k]; OUT = o;
      }
      db = d; dbState = 'on'; list(); foot(); leftovers(); pump();
    });
  }).catch(function () { if (TRIES++ < 6) return setTimeout(connect, 4000 * TRIES); dbState = 'off'; list(); foot(); }); }
  connect();
})();
