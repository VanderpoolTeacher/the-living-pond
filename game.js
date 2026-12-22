/* The Living Pond — interface, saving and drawing.
 * All farm rules live in model.js (window.LivingPond). This file only calls its
 * actions, shows the results, saves after each success, and draws the pond.
 */
(function () {
  'use strict';
  var M = window.LivingPond;
  // #preview starts a restored farm on day 22 in its own save slot, for playtesting Year One
  var PREVIEW = location.hash === '#preview';
  // the "/" season-jump box is for testing: only in the preview or with #debug in the address
  var DEBUG = PREVIEW || location.hash === '#debug';
  var KEY = PREVIEW ? 'living-pond-preview-v1' : 'living-pond-save-v1', PREFS = 'living-pond-prefs-v1';
  var S, tab = 'pond', saveMode = 'none';
  // songs: the record each music player has on (the pond's record player, the house's, the garage boombox, the market DJ)
  var SONG_START = { pond: 0, home: 5, garage: 3, market: 4 };
  var prefs = { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, music: false, songs: Object.assign({}, SONG_START) };
  var $ = function (id) { return document.getElementById(id); };

  // ---------- storage ----------
  function storage() { try { var k = '__t'; localStorage.setItem(k, k); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } }
  var store = storage();
  function save() {
    if (!store) { saveMode = 'session'; return statusText(); }
    try { store.setItem(KEY, JSON.stringify(S)); saveMode = 'saved'; } catch (e) { saveMode = 'failed'; }
    statusText();
  }
  function statusText() {
    $('save-status').textContent = { saved: 'Saved on this device', session: 'Not saving: this browser blocks storage', failed: 'Save failed. Export your save from the Guide tab', none: 'Not saved yet' }[saveMode];
  }
  function load() {
    try { var p = store && JSON.parse(store.getItem(PREFS)); if (p && typeof p.reducedMotion === 'boolean') prefs.reducedMotion = p.reducedMotion; if (p && typeof p.music === 'boolean') prefs.music = p.music; if (p && p.songs && typeof p.songs === 'object') Object.keys(SONG_START).forEach(function (k) { var i = p.songs[k]; if (i === Math.floor(i) && i >= 0 && i < SONGS.length) prefs.songs[k] = i; }); } catch (e) {}
    try {
      var raw = store && store.getItem(KEY);
      if (raw) { var v = M.validate(JSON.parse(raw)); if (v.ok) { S = v.state; saveMode = 'saved'; return; } }
    } catch (e) {}
    S = PREVIEW ? M.demo() : M.newState();
    if (!store) saveMode = 'session';
  }
  function savePrefs() { try { store && store.setItem(PREFS, JSON.stringify(prefs)); } catch (e) {} }

  // ---------- helpers ----------
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function probe(name) {
    var copy = JSON.parse(JSON.stringify(S));
    return M.act.apply(null, [copy, name].concat([].slice.call(arguments, 1)));
  }
  var uid = 0;
  // A button that is disabled with its reason shown, when the model would refuse it.
  // {coin} in a label becomes a spinning gold coin
  var COIN = '<span class="coin" aria-hidden="true"></span><span class="sr"> coins</span>';
  function lab(t) { return esc(t).replace(/\{coin\}/g, COIN).replace(/\{auto:([^}]*)\}/g, '<span class="auto-tag" title="This upgrade does it for you every night, so you only need to do it by hand if you want to.">$1</span>'); }
  // a little tag on a chore's button when an upgrade already does it every night
  function auto(id, text) { return S.upgrades && S.upgrades[id] ? ' {auto:' + text + '}' : ''; }
  function btn(label, name, args, cls) {
    args = args || [];
    var r = nightBlocked(name, args) ? { ok: false, msg: NIGHT_MSG } : probe.apply(null, [name].concat(args));
    var id = 'b-' + name + '-' + args.join('-');
    if (r.ok) return '<button class="btn ' + (cls || '') + '" id="' + esc(id) + '" data-act="' + esc(name) + '" data-args="' + esc(JSON.stringify(args)) + '">' + lab(label) + '</button>';
    // Unavailable: dimmed, still tappable, and a tap explains why (no hover-only tips on touch screens).
    var w = 'w' + (++uid);
    return '<button class="btn off" id="' + esc(id) + '" aria-disabled="true" aria-describedby="' + w + '" data-why="' + esc(r.msg) + '">' + lab(label) +
      '</button><span class="sr" id="' + w + '">' + esc(r.msg) + '</span>';
  }
  function toggle(label, name, arg, on) {
    var id = 't-' + name + '-' + arg;
    return '<label class="toggle"><input type="checkbox" id="' + id + '" data-toggle="' + name + '" data-arg="' + arg + '"' + (on ? ' checked' : '') + '> ' + esc(label) + '</label>';
  }
  function word(k, v) {
    if (k === 'sediment') return v > 50 ? ['High', 'bad'] : v > 30 ? ['Building', 'warn'] : ['Low', 'good'];
    if (k === 'phyto') return v > 80 ? ['Blooming', 'warn'] : v < 15 ? ['Scarce', 'warn'] : ['Healthy', 'good'];
    if (k === 'zoo') return v < 15 ? ['Scarce', 'warn'] : ['Healthy', 'good'];
    if (k === 'oxygen') return v < 45 ? ['Low', 'bad'] : v < 55 ? ['Slipping', 'warn'] : ['Good', 'good'];
    if (k === 'water') return v < 60 ? ['Low', 'warn'] : ['Good', 'good'];
    return v < 50 ? ['Poor', 'bad'] : v < 65 ? ['Fair', 'warn'] : ['Good', 'good'];
  }
  // what each reading means and how to fix it, shown when the player hovers, focuses or taps a meter
  function meterTip(k, v) {
    var w = word(k, v)[0], winter = M.season(S).id === 'winter';
    var T = {
      phyto: {
        Scarce: 'Plant plankton is food for silver carp, and they are eating it faster than it grows. To fix: sell a pair of silver carp (Fish tab), and let the ducks onto the pond (their droppings feed it).' + (winter ? ' It barely grows in winter; clearing snow off the ice lets light in so it can grow.' : ''),
        Blooming: 'Too much plant plankton uses up oxygen and lowers fish welfare. To fix: add silver carp to eat it, and keep the ducks off the water for a while.',
        Healthy: 'Plant plankton is tiny plant food floating in the water. Silver carp eat it. Keep it between 15 and 80.'
      },
      zoo: {
        Scarce: 'Animal plankton is food for bighead carp, and they are eating it faster than it grows. It feeds on plant plankton, so keep that healthy. To fix: sell a pair of bighead carp (Fish tab) until it recovers.',
        Healthy: 'Animal plankton is tiny animals that eat plant plankton. Bighead carp eat them. Keep it above 15.'
      },
      oxygen: {
        Low: 'Fish can get sick when oxygen is low. To fix: run the aerator today' + (winter ? ' (it keeps a hole in the ice)' : '') + ', and recover mud. Too many fish, dead fish and a plankton bloom all use it up.',
        Slipping: 'Oxygen is getting low. Run the aerator today. Lots of sediment and a plankton bloom use it up.',
        Good: 'Fish need oxygen. The aerator, the solar aerator upgrade and Efikas stirring the water all add to it.'
      },
      sediment: {
        High: 'Mud on the bottom uses up oxygen and lowers fish welfare. To fix: recover mud' + (winter ? ' once the ice is gone' : ' today') + ', or buy the mud pump at the market. Uneaten feed, leaves and dead fish add to it.',
        Building: 'Mud is building up on the bottom. Recover mud soon, or buy the mud pump at the market.',
        Low: 'Sediment is mud on the pond bottom. Uneaten feed, leaves and dead fish add to it.'
      },
      water: {
        Low: 'The pond is low. To fix: top up the water, or buy the rain barrel at the market to do it every night.',
        Good: 'Water evaporates every day, faster in summer and on hot days.'
      },
      welfare: {
        Poor: 'Fish welfare is how well the fish are doing. It drops with low water, low oxygen, lots of sediment and a plankton bloom, and with dead fish left in the pond. Fix the readings marked in yellow or red first.',
        Fair: 'Fish welfare is slipping. Check the readings marked in yellow or red and fix those.',
        Good: 'Fish welfare is how well the fish are doing overall.'
      }
    };
    return (T[k] && T[k][w]) || '';
  }
  function meter(k, label) {
    var v = Math.round(S.pond[k]), w = word(k, v), tip = meterTip(k, v), id = 'tip-' + k;
    return '<div class="meter' + (tip ? ' has-tip' : '') + '"' + (tip ? ' tabindex="0" aria-describedby="' + id + '"' : '') + '><span class="dot ' + w[1] + '">' + v + '</span><span>' + label + '<span class="word">' + w[0] + (tip && w[1] !== 'good' ? ' <span class="tip-i" aria-hidden="true">?</span>' : '') + '</span></span>' +
      (tip ? '<span class="tip" role="tooltip" id="' + id + '">' + esc(tip) + '</span>' : '') + '</div>';
  }

  // ---------- panels (compact: everything should fit beside the pond on one screen) ----------
  var LS = null;   // farm as of the last finished job, for labels
  function SV() { return LS ? { flags: LS.flags, today: LS.today, ducks: LS.ducks, trees: LS.trees, pond: S.pond, litter: LS.litter, inv: LS.inv || S.inv, coins: LS.coins === undefined ? S.coins : LS.coins } : S; }
  // The next suggestion waits until the current job is nearly done.
  var objShown = null;
  function nextReady() {
    if (!JQ.length) return true;
    if (JQ.length > 1) return false;
    return KW.mode === 'back' || (KW.mode === 'work' && KW.until - KW.last < 1 && !jobBusy());
  }
  function showObjective(force) {
    var ready = nextReady(), key = RPG() ? 'realm:' + questText() : S.fantasy.carry ? 'egg' : ready ? 'next:' + M.objective(S) : 'busy:' + JQ[0].name;
    if (!force && key === objShown) return; objShown = key;
    if (RPG()) { $('objective').innerHTML = '<b>Quest:</b> ' + esc(questText()); return; }
    if (S.fantasy.carry) { $('objective').innerHTML = '<b>Kreos suggests:</b> Take the mysterious egg home, quick, while it’s still warm!'; return; }
    $('objective').innerHTML = ready ? '<b>Kreos suggests:</b> ' + esc(M.objective(S)) : '<b>Kreos is busy:</b> ' + esc(doing(JQ[0].name, JQ[0].args).toLowerCase()) + '…';
  }
  function pondPanel() {
    if (!S.flags.filled) {
      return '<div class="card" id="sec-restore"><h3>Restore the pond</h3><p>The basin is dry. The inlet is blocked and the bank has a gap. Materials: ' + SV().inv.materials + '</p>' +
        btn(SV().flags.inletClear ? 'Inlet cleared' : 'Clear the blocked inlet', 'clearInlet', [], 'go') +
        btn(SV().flags.bankRepaired ? 'Bank repaired' : 'Repair the bank (' + M.BALANCE.bankCost + ' materials)', 'repairBank', [], 'go') +
        btn(SV().flags.filling ? 'Filling… ' + Math.round(S.pond.water) + '% (fish at 50%)' : 'Open the gate and fill the pond', 'fillPond', [], 'go') + '</div>' + yardCard();
    }
    var wt = M.waterTemp(S);
    return '<div class="card"><h3>Pond condition <span class="temp ' + wt.level + '" title="' + wt.label + ': air ' + wt.air + '°F, water ' + wt.f + '°F' + (wt.underIce ? ' under the ice (deep water stays near 39°F, so fish make it through winter)' : '') + (M.snowDepth(S) >= 0.5 ? ', snow ' + Math.round(M.snowDepth(S)) + ' in on the ground' : '') + '" aria-label="Air ' + wt.air + ' degrees, water ' + wt.f + ' degrees Fahrenheit, ' + wt.label + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a2 2 0 0 1 4 0v9.3a4.5 4.5 0 1 1-4 0z" fill="#fff" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="17" r="2.6" fill="currentColor"/><path d="M12 15V8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>Air <b>' + wt.air + '°F</b> · Water <b>' + wt.f + '°F</b></span></h3><div class="meters">' +
      meter('water', 'Water') + meter('oxygen', 'Oxygen') + meter('phyto', 'Plant plankton') + meter('zoo', 'Animal plankton') +
      meter('sediment', 'Sediment') + meter('welfare', 'Welfare') + '</div></div>' +
      careCard() + deadCard() + treasureCard();
  }
  // the treasure map from the garage marks an X by the pond's back gate
  function treasureCard() {
    if (!M.treasureReady(S) || JQ.some(function (j) { return j.name === 'digTreasure'; })) return '';
    return '<div class="card" id="sec-treasure"><h3>Treasure map</h3><p>The map from the garage has a big red X by the back gate of the pond. Something might be buried there.</p><div class="row">' + btn('Dig at the X', 'digTreasure', [], 'go') + '</div></div>';
  }
  // the woods, through the back gate of the pond: a few clearings to wander through, with a cave in the farthest one
  var DIRNAME = { n: 'north', e: 'east', s: 'south', w: 'west' };
  function forestPanel() {
    var dug = !!S.house.dug, T = M.woodsTile(S), Wm = M.woodsMap(S.cave.seed), start = T.id === Wm.start;
    var ds = ['n', 'w', 'e'].filter(function (d) { return T.doors[d] !== undefined; }).concat(T.doors.s !== undefined ? ['s'] : []);
    var h = '<div class="card" id="sec-woods"><h3>The woods <small>' + (S.woods.found ? 'cave found' : 'exploring') + '</small></h3><p>' +
      (T.cave ? 'A rocky slope, and in it the dark mouth of a cave.' : start ? 'Tall old trees, a soft path covered in needles, and birdsong. Paths lead off between the trees.' : 'A quiet clearing among the trees. Paths lead on.') +
      ' Tap where Kreos should walk, or use the arrow keys. He’s quicker on the paths than in among the trees.</p>' +
      (dug && !S.woods.found ? '<p>The brass compass from the tin chest points deeper into the trees. What could be out there?</p>' : '') +
      '<div class="row">' + ds.map(function (d) { return '<button class="btn" data-woods="' + d + '">Walk ' + DIRNAME[d] + '</button>'; }).join('') + '</div>' +
      '<div class="row links">' + (start ? '<button class="btn go" data-woods="s">Back through the gate to the pond</button>' : '<button class="btn go" data-go="pond">Head back to the pond</button>') + '</div></div>';
    return h + (T.cave ? caveDoorCard() : '') + (T.cave ? '' : stickCard());
  }
  var PUTDOWN = '<button class="btn" data-ui="putstick">Put down the stick</button>';
  function stickCard() { return '<div class="row links">' + (S.woods.stick ? PUTDOWN : '<button class="btn" data-ui="stick">Pick up a stick</button>') + '</div>'; }
  // at the cave mouth: with a stick, play a warrior or a magician, or just go in and look around
  function caveDoorCard() {
    var c = S.cave, light = S.gear.lantern ? 'a lantern' : S.gear.flashlight ? 'a flashlight' : '';
    return '<div class="card" id="sec-cave"><h3>The cave <small>' + (c.chest ? 'treasure found' : 'treasure somewhere inside') + (S.fantasy.egg || S.fantasy.carry ? '' : ' · something warm, deep down') + '</small></h3><p>' + (S.woods.stick ? 'Kreos has a good, straight stick. Inside the cave, it can be a sword or a magic wand. Or he can just go in and look around. Who will Kreos be?' : 'Kreos can go in and look around. With a stick from the ground in his hand, he could be a warrior or a magician.') + '</p>' +
      '<div class="row">' + (S.woods.stick ? btn('Go in as a warrior', 'enterCave', ['warrior'], 'go') + btn('Go in as a magician', 'enterCave', ['magician'], 'go') : '<button class="btn go" data-ui="stick">Pick up a stick</button>') + btn('Just explore', 'enterCave', ['explorer']) + (S.woods.stick ? PUTDOWN : '') + '</div>' +
      '<p class="care-note">' + (light ? 'Kreos has ' + light + ' for the dark rooms deep inside.' : 'The deeper rooms are pitch dark. A lantern or flashlight from the hardware store at the shopping center would help.') +
      (S.gear.sleepingbag ? ' With his sleeping bag, he can camp in the cave overnight.' : ' At bedtime Kreos has to come out, unless he has a sleeping bag to camp in there.') + '</p></div>';
  }
  function hearts(n, max) { var h = ''; for (var i = 0; i < max; i++) h += i < n ? '❤️' : '🤍'; return '<span class="hearts" aria-label="' + n + ' of ' + max + ' hearts">' + h + '</span>'; }
  function cavePanel() {
    var c = S.cave, R = M.caveRoom(S); if (!R) return caveDoorCard();
    var real = c.role === 'explorer', f = M.caveFoe(S), K = f && M.CREATURES[f], mv = M.MOVES[c.role];
    var F = S.fantasy, P = M.buddy(S), potion = F.potions && c.hp < M.maxHp(S) ? btn('Drink a fizzy potion (' + F.potions + ' left)', 'drinkPotion', []) : '';
    var h = '<div class="card" id="sec-cave"><h3>' + (real ? 'Kreos the explorer' : 'Kreos the ' + (c.role === 'magician' ? 'magician' : 'warrior') + '<span class="sr">, ' + c.hp + ' of ' + M.maxHp(S) + ' hearts</span> <small>level ' + M.level(S) + '</small>') + '</h3>' +
      (real ? '' : '<p class="fantasy-line"><span title="Fantasy coins: they only buy make-believe things">✨ <b>' + F.coins + '</b> fantasy coins</span>' + (P ? ' · <b>' + esc(P.name) + '</b> is with Kreos' : '') + '</p>') +
      '<div class="row links">' + btn('Leave the cave', 'leaveCave', [], 'go') + (real ? '' : HEROBTN) + '</div>';
    var miss = M.missChance(S);
    if (f) {
      if (c.wind || c.dizzy) h += '<p><b>' + (c.wind ? 'It’s winding up for a big move. Guard!' : 'It’s dizzy! The next hit will be a strong one.') + '</b></p>';
      h += (miss ? '<p>It’s ' + (miss < 0.3 ? 'dim' : miss < 0.45 ? 'dark' : 'very dark') + ' in here, even with ' + (S.gear.lantern ? 'the lantern' : 'the flashlight') + '. About ' + Math.round(miss * 10) + ' in 10 ' + (c.role === 'warrior' ? 'swings' : 'spells') + ' will miss.</p>' : '') + '<p><b>' + K.name + '</b> ' + hearts(c.foeHp, M.foeHp(S, f)).replace(/❤️/g, '💎').replace(/🤍/g, '▫️') + '<br>' + esc(K.text.charAt(0).toUpperCase() + K.text.slice(1)) + '.' + (K.weak ? ' <small>' + (K.weak === c.role ? 'Weak to ' + c.role + 's!' : 'Tough against ' + c.role + 's.') + '</small>' : '') + '</p>' +
        '<div class="row">' + btn(mv.attack.name, 'caveFight', ['attack'], 'go') + btn(mv.guard.name, 'caveFight', ['guard'], S.cave.wind ? 'go' : '') + (P ? btn('Summon ' + P.name + ' (' + M.palPower(P) + ')', 'caveFight', ['summon'], 'summon') : '') + potion + '</div>';
    } else {
      if (M.atTrader(S)) h += '<p>By the daylight, the <b>Sparkle Trader</b> has set up a cardboard stall covered in gems. Creature pieces and fantasy coins go a long way here.</p><div class="row"><button class="btn" data-tabto="trader">Visit the Sparkle Trader</button></div>';
      if (potion) h += '<div class="row">' + potion + '</div>';
      if (R.chest && !real) h += '<p>' + (c.chest ? 'The chest is empty now. The treasure is Kreos’s!' : 'A glittering treasure chest!') + '</p>' + (c.chest ? '' : '<div class="row">' + btn('Open the chest', 'openChest', [], 'go') + '</div>');
      if (M.eggHere(S)) h += '<p>In a nest of dry leaves lies something big, scaly and warm. Is that… an egg?</p><div class="row">' + btn('Pick up the mysterious egg', 'takeEgg', [], 'go') + '</div>';
      if (S.fantasy.carry) h += '<p>🥚 Kreos is carrying the <b>mysterious egg</b>, wrapped in his scarf. Take it home!</p>';
      var ds = ['n', 'w', 'e', 's'].filter(function (d) { return R.doors[d] !== undefined; });
      h += '<p>' + (R.id === M.caveMap(c.seed).start ? 'Daylight comes in from the way out, at the bottom. ' : '') + (real ? 'Cold rock, drips, and echoes. ' : '') + 'Tunnels lead ' + ds.map(function (d) { return DIRNAME[d]; }).join(', ').replace(/, ([^,]*)$/, ' and $1') + '. Tap the floor or a tunnel to walk, or use the arrow keys.</p><div class="row">' +
        ds.map(function (d) { var N = M.caveMap(c.seed).rooms[R.doors[d]], seen = M.caveKnown(S, N.id); return btn('Go ' + DIRNAME[d] + (N.dark && !M.hasLight(S) ? ' (dark)' : !real && seen && M.roomFoe(S, N) ? ' (' + M.CREATURES[N.foe].name + ')' : ''), 'caveMove', [d]); }).join('') + '</div>';
    }
    return h + '</div>';
  }
  // the Sparkle Trader's stall and Kreos's companions (issue #70)
  var PALNAME = '';
  function cardCanvas(kind, parts, w) { return '<canvas class="cc" data-creature="' + kind + '" data-parts="' + (parts || []).join(',') + '" width="' + (w || 120) + '" height="' + Math.round((w || 120) * 0.75) + '" aria-hidden="true"></canvas>'; }
  // a creature trading card: laid out like a character card (name, picture, what it does, numbers), in a border of
  // creature scales with gems in the corners, in the creature's own colour, so it's plain that it isn't a character
  // the creatures this bestiary and these stacks show: the realm's own while he's there, the woods cave's otherwise,
  // and any other kind he already has a companion or pieces of
var BSET = null;
  function beastSets() {
    var F = S.fantasy, V = [].concat.apply([], M.VAULTS.map(function (v) { return v.foes.concat([v.boss]); })).concat(['thrall'], [].concat.apply([], Object.keys(M.PATH_MINIS).map(function (k) { return M.PATH_MINIS[k].concat([M.PATH_GATE[k]]); })), ['cliffgoat', 'galehawk', 'snowsprite', 'rockslide', 'summitroc', 'glowworm', 'rockgnawer', 'dripling', 'stonesentinel', 'forgeimp', 'runeflitter', 'hollowking']), G = M.REALM_BEASTS.filter(function (k) { return M.CREATURES[k].tough && M.CREATURES[k].trek !== 'wastes'; }), Ws = M.REALM_BEASTS.filter(function (k) { return M.CREATURES[k].trek === 'wastes'; }), w = M.REALM_BEASTS.filter(function (k) { return V.indexOf(k) < 0 && G.indexOf(k) < 0 && Ws.indexOf(k) < 0; });
    var rest = M.BESTIARY.filter(function (k) { return F.pieces[k] > 0 || F.pals.some(function (P) { return P.kind === k; }); }), L = [['The lands', w.slice(0, 5)], ['The cave', w.slice(5)], ['Star dungeons', V], ['Tough ones', G]]; if (S.realm && S.realm.waste) L.push(['Wastelands', Ws]); if (rest.length) L.push(['Others', rest]); return L;
  }
  function beasts() {
    var F = S.fantasy; if (!RPG()) return M.BEASTS.filter(function (k) { return M.BESTIARY.indexOf(k) >= 0 || F.pieces[k] > 0 || F.pals.some(function (P) { return P.kind === k; }); });
    var L = beastSets(); if (BSET === null || !L[BSET]) { var B = tab === 'pals' && M.buddy(S), m = S.realm.map; BSET = B ? Math.max(0, L.map(function (q) { return q[1].indexOf(B.kind) >= 0; }).indexOf(true)) : /^d/.test(m) ? 1 : /^[vk]/.test(m) ? 2 : m === 'wastes' ? 4 : 0; } return L[BSET][1];
  }
  function setChips() { if (!RPG()) return ''; beasts(); return '<div class="chips sets" role="group" aria-label="Which creatures">' + beastSets().map(function (q, i) { return '<button class="chip" id="bs-' + i + '" data-bset="' + i + '" aria-pressed="' + (i === BSET) + '">' + q[0] + '</button>'; }).join('') + '</div>'; }
  function gold(n) { return RPG() ? 'gold' : 'fantasy coin' + (n === 1 ? '' : 's'); }
  function creatureCard(k, o) {
    var n = M.BEASTS.indexOf(k) + 1;
    return '<div class="tcard k-' + k + '"><i class="g1"></i><i class="g2"></i><i class="g3"></i><i class="g4"></i><div class="tc-in"><header><b>' + o.name + '</b></header><div class="tc-art">' + cardCanvas(k, o.parts, 240) + '<span>' + o.role + '</span></div><small>' + o.sub + '</small><p>' + o.text + '</p><dl>' + o.stats.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl><footer><span>Creature card</span><span>No. ' + n + '</span></footer></div></div>';
  }
  function traderPanel() {
    var F = S.fantasy, at = M.atTrader(S);
    var h = '<div class="card" id="sec-trader"><h3>The Sparkle Trader <small>✨ ' + F.coins + ' ' + gold(F.coins) + '</small></h3>' +
      '<p>' + (at ? '“Welcome, brave ' + S.cave.role + '! ' + (RPG() ? 'What will it be today?' : 'Fantasy coins only, please.') + '”' : 'The stall is by the cave entrance, where the daylight comes in. Head back there to shop and build.') + '</p><ul class="list">' +
      M.PART_ORDER.map(function (k) { var T = M.PARTS[k]; return '<li><b>' + T.name + '</b> (✨ ' + T.cost + ')' + (F.parts[k] ? ' <small>you have ' + F.parts[k] + '</small>' : '') + ': ' + T.text + '</li>'; }).join('') +
      '<li><b>' + M.POTION.name + '</b> (✨ ' + M.POTION.cost + ' each): ' + M.POTION.text + '</li></ul>' +
      '<div class="potions"><p class="have">🧪 Kreos has <b>' + F.potions + '</b> fizzy potion' + (F.potions === 1 ? '' : 's') + '</p><div class="row">' + [1, 5, 10].map(function (n) { return btn('Buy ' + n + ' (✨ ' + n * M.POTION.cost + ')', 'buyFantasy', ['potion', n], F.coins < n * M.POTION.cost ? 'dim' : ''); }).join('') +
        (Math.floor(F.coins / M.POTION.cost) > 1 ? btn('Buy all I can: ' + Math.min(999 - F.potions, Math.floor(F.coins / M.POTION.cost)) + ' (✨ ' + Math.min(999 - F.potions, Math.floor(F.coins / M.POTION.cost)) * M.POTION.cost + ')', 'buyFantasy', ['potion', 'max']) : '') + '</div></div>' +
      '<div class="row">' + M.PART_ORDER.map(function (k) { var T = k === 'potion' ? M.POTION : M.PARTS[k]; return btn('Buy ' + T.name.toLowerCase() + ' (✨ ' + T.cost + ')', 'buyFantasy', [k]); }).join('') + '</div></div>';
    return h;
  }
  // the companions: one stack for each kind of creature, all five always on show. Pick a stack to see its top card,
  // flip through the cards in it, and build another one (design: everything fits on one screen)
  var PICK = { kind: null, at: 0 };
  function ST(kind) { return M.STYLES[M.palStyle(kind)]; }   // how a companion helps in battle
  function palsPanel() {
    var F = S.fantasy, at = M.atTrader(S), B = F.pals[F.buddy], of = function (k) { return F.pals.map(function (P, i) { return i; }).filter(function (i) { return F.pals[i].kind === k; }); };
    if (!PICK.kind) { PICK.kind = B && beasts().indexOf(B.kind) >= 0 ? B.kind : !RPG() && F.pals.length ? F.pals[0].kind : beasts().filter(function (k) { return F.met[k]; })[0] || beasts()[0]; PICK.at = B && PICK.kind === B.kind ? of(B.kind).indexOf(F.buddy) : 0; }
    if (beasts().indexOf(PICK.kind) < 0) { PICK.kind = beasts()[0]; PICK.at = 0; }
    var k = PICK.kind, K = M.CREATURES[k], met = F.met[k] || of(k).length, list = of(k), n = list.length; PICK.at = n ? (PICK.at % n + n) % n : 0;
    var h = '<div class="card" id="sec-pals"><h3>Kreos’s companions <small>' + (F.pals.length ? F.pals.length + (B ? ' · ' + esc(B.name) + ' is coming along' : '') : 'none yet') + '</small></h3>' + setChips() + '<div class="stacks' + (beasts().length > 10 ? ' lots' : beasts().length > 5 ? ' many' : '') + '">' +
      beasts().map(function (q) { var m = of(q).length, known = F.met[q] || m, nm = known ? M.CREATURES[q].name.split(' ').pop() : '???';
        return '<button class="stack k-' + q + (known ? '' : ' unmet') + (m ? ' n' + Math.min(3, m) : ' none') + '" id="st-' + q + '" data-stack="' + q + '" aria-pressed="' + (q === k) + '" aria-label="' + nm + ', ' + m + ' card' + (m === 1 ? '' : 's') + '">' + (known ? cardCanvas(q, m ? F.pals[of(q)[q === k ? PICK.at : 0]].parts : [], 96) : '<span class="unknown" aria-hidden="true">?</span>') + '<b>' + nm + '</b>' + (m ? '<em>×' + m + '</em>' : '') + '</button>'; }).join('') + '</div>';
    var i = list[PICK.at], P = F.pals[i], on = P && F.buddy === i, kit = P ? P.parts.map(function (p) { return M.PARTS[p].name; }).join(', ') : '';
    h += '<div class="picked"><div class="tslot' + (on ? ' on' : '') + '">' + (P ? creatureCard(k, { name: esc(P.name), parts: P.parts, role: ST(k).icon + ' ' + ST(k).name, sub: K.name, text: 'Hits for ' + M.palHit(P) + ' when summoned. ' + M.palText(P) + (kit ? ' Wears: ' + kit + '.' : ''), stats: [['Level', M.palLevel(P)], ['Hits', M.palHit(P)], ['Parts', P.parts.length + '/' + M.PART_ORDER.length]] }) :
      '<div class="tcard empty k-' + k + (met ? '' : ' unmet') + '"><div class="tc-in"><header><b>' + (met ? K.pal.name + '?' : '???') + '</b></header><span class="unknown" aria-hidden="true">' + (met ? '+' : '?') + '</span><p>' + (met ? 'A spot for a ' + K.name.toLowerCase() + ' companion. ' + ST(k).icon + ' ' + ST(k).name + '.' : (RPG() ? 'Not met yet. Keep exploring!' : 'Not met yet. Keep exploring as a warrior or a magician.')) + '</p></div></div>') + '</div><div class="pick-do">';
    if (n > 1) h += '<div class="flip"><button class="btn" id="st-prev" data-flip="-1" aria-label="Previous card">‹</button><b>' + (PICK.at + 1) + ' of ' + n + '</b><button class="btn" id="st-next" data-flip="1" aria-label="Next card">›</button></div>';
    if (P) { var pl = M.palLevel(P), top = pl >= M.PAL_LV.max, a0 = M.PAL_LV.need[pl - 1], b0 = M.PAL_LV.need[pl], pc = top ? 100 : Math.round(((P.xp || 0) - a0) / (b0 - a0) * 100), stable = M.realmNear(S) === 'stable';
      h += '<div class="pal-grow"><p><b>Level ' + pl + '</b>' + (top ? ', as strong as can be!' : ' · ' + ((b0 - (P.xp || 0))) + ' more experience for level ' + (pl + 1)) + '</p><div class="xpbar" role="progressbar" aria-label="' + esc(P.name) + '’s experience" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div>' +
        (top ? '' : stable ? btn('Train ' + esc(P.name) + ' ✨ ' + M.trainCost(P), 'trainPal', [i]) : '<p class="note">Companions grow by helping win battles, or by training at a village stable.</p>') + '</div>'; }
    if (P) h += (on ? '<span class="tag">Coming along</span>' : btn('Bring ' + esc(P.name) + ' along', 'pickBuddy', [i], 'go')) + M.PART_ORDER.filter(function (p) { return F.parts[p] && P.parts.indexOf(p) < 0; }).map(function (p) { return btn('Add ' + M.PARTS[p].name.toLowerCase(), 'palPart', [i, p]); }).join('');
    if (met) h += '<div class="makeone"><p><b>' + F.pieces[k] + '</b> ' + (F.pieces[k] === 1 ? K.piece : K.pl) + '. ' + M.PALS.cost + ' make a companion' + (at ? '.' : (RPG() ? ', with the Sparkle Trader’s help.' : ', at the Sparkle Trader’s table by the cave entrance.')) + '</p>' + (at && F.pieces[k] >= M.PALS.cost ? '<input aria-label="Name your companion" id="pal-name" class="toy-name" maxlength="' + M.PALS.nameMax + '" autocomplete="off" placeholder="Name it (optional)" value="' + esc(PALNAME) + '">' + btn('Build ' + (n ? 'another' : 'one'), 'buildPal', [k], P ? '' : 'go') : '') + '</div>';
    return h + '</div></div></div>';
  }
  // the bestiary: a card for every creature Kreos has met, and ??? for the ones still out there
  var BOOK = null;
  function bestiaryPanel() {
    var F = S.fantasy, all = beasts(), full = RPG() ? M.REALM_BEASTS : all, n = full.filter(function (k) { return F.met[k]; }).length, k = all.indexOf(BOOK) >= 0 ? BOOK : all.filter(function (q) { return F.met[q]; })[0] || all[0], K = M.CREATURES[k], met = F.met[k];
    var h = '<div class="card" id="sec-bestiary"><h3>Bestiary <small>' + n + ' of ' + full.length + ' creatures</small></h3><p>' + (RPG() ? 'Every creature Kreos meets in the realm gets a card here.' : 'Every make-believe creature Kreos meets in the cave gets a card here.') + '</p>' + setChips() + '<div class="stacks' + (all.length > 10 ? ' lots' : all.length > 5 ? ' many' : '') + '">' +
      all.map(function (q) { var m = F.met[q], nm = m ? M.CREATURES[q].name.split(' ').pop() : '???'; return '<button class="stack k-' + q + (m ? '' : ' unmet') + '" id="bk-' + q + '" data-book="' + q + '" aria-pressed="' + (q === k) + '">' + (m ? cardCanvas(q, [], 96) : '<span class="unknown" aria-hidden="true">?</span>') + '<b>' + nm + '</b></button>'; }).join('') + '</div><div class="picked"><div class="tslot">';
    if (!met) return h + '<div class="tcard unmet"><div class="tc-in"><header><b>???</b></header><span class="unknown" aria-hidden="true">?</span><p>Not met yet.</p></div></div></div><div class="pick-do"><p>' + (K.boss ? RPG() && k !== 'dragon' ? 'Something big is in charge behind one of the star doors.' : 'Something big waits in the deepest part of the cave.' : K.tough ? 'Only turns up once Kreos is strong.' : (RPG() ? 'Keep exploring to meet this one.' : 'Keep exploring as a warrior or a magician to meet this one.')) + '</p></div></div></div>';
    return h + creatureCard(k, { name: K.name, role: K.boss ? 'Boss' : K.tough ? 'Tough one' : 'Creature', sub: K.weak ? 'Weak to ' + K.weak + 's' : 'No weakness', text: esc(K.text.charAt(0).toUpperCase() + K.text.slice(1)) + '.', stats: [['Hearts', M.foeHp(S, k)], ['Hits', M.foeHit(S, k)], ['Beaten', F.won[k] || 0]] }) +
      '</div><div class="pick-do"><p><b>What it drops:</b> some ' + gold(2) + (K.boss ? ', and always a few ' + K.pl : ', and often a ' + K.piece) + '. Now and then there’s a potion, and once in a while something rare.</p><p><b>As a companion:</b> ' + M.PALS.cost + ' ' + K.pl + ' make one. ' + ST(k).icon + ' <b>' + ST(k).name + '</b>, with power ' + K.pal.power + '.</p></div></div></div>';
  }
  function drawCards() {
    document.querySelectorAll('canvas[data-creature]').forEach(function (c) {
      var x = c.getContext('2d'), k = c.dataset.creature, w = c.width, wy = k === 'wyrm', BIG = { dragon: 0.5, knight: 0.56, stalker: 0.56, trunk: 0.5, crinkle: 0.5, flurry: 0.5, snapper: 0.5, rumble: 0.5, rustler: 0.6, stormkite: 0.54, brute: 0.56, whirl: 0.56, ogre: 0.52, lurker: 0.52, cragjaw: 0.54, shade: 0.52, gilded: 0.54, thrall: 0.5, thornhound: 0.5, lanternmoth: 0.5, squire: 0.44, mossback: 0.5, hollowstag: 0.42, scarab: 0.5, jackal: 0.46, cobra: 0.46, sphinxcat: 0.5, obelisk: 0.4, frostwolf: 0.46, iciclebat: 0.5, snowowl: 0.5, mammoth: 0.46, glacierram: 0.46, bogfrog: 0.5, mireeel: 0.46, heron: 0.44, lilycroc: 0.44, bogwisp: 0.44, mole: 0.5, badger: 0.48, goldbeetle: 0.5, rockhare: 0.48, cairn: 0.4, cliffgoat: 0.46, galehawk: 0.44, snowsprite: 0.5, rockslide: 0.46, glowworm: 0.46, rockgnawer: 0.48, dripling: 0.5, stonesentinel: 0.38, forgeimp: 0.5, runeflitter: 0.5, summitroc: 0.34, hollowking: 0.32, wiltling: 0.5, dustbunny: 0.5, stumpgrump: 0.5, twigstrider: 0.44, loosethread: 0.5, ragcrow: 0.46, dusttwister: 0.48, crackcrawler: 0.42, inkblot: 0.5, gloomfin: 0.44, graybull: 0.36, hollowstump: 0.36, greatsnarl: 0.4, dustserpent: 0.36, silentbell: 0.38, stormheart: 0.38 };
      x.clearRect(0, 0, w, c.height); x.save(); x.scale(w / 160, w / 160); x.lineJoin = 'round'; x.lineCap = 'round';
      drawCreature(x, k, wy ? 66 : 80, 106, 0, wy ? 0.42 : BIG[k] || 0.58, -1, 1, c.dataset.parts ? c.dataset.parts.split(',') : []); x.restore();
    });
  }
  // the shop next door: how close it is to opening. Nobody says what it is until the tip
  function shopBar() { var q = S.grocery, goal = M.GROCERY.goal, n = Math.min(goal, q.total); return '<div class="xpbar shopbar" role="progressbar" aria-label="Sold at the market" aria-valuemin="0" aria-valuemax="' + goal + '" aria-valuenow="' + n + '"><i style="width:' + Math.round(n / goal * 100) + '%"></i></div><p class="note"><b>' + n + ' of ' + goal + '</b> coins sold at the market</p>'; }
  function shopNews() {
    var q = S.grocery; if (q.open) return '<div class="card"><h3>Next door</h3><p>The grocery store is open! It sells seeds, and buys what Kreos grows. One more shop is coming soon.</p><div class="row"><button class="btn go" data-tab-go="grocery">Go into the grocery store</button></div></div>';
    if (q.tip) return '<div class="card"><h3>Next door <small>opens tomorrow</small></h3><p>It’s going to be a grocery store! The shelves are going in right now.</p></div>';
    return '<div class="card"><h3>Something new is coming <small>next door</small></h3><p>The sign in the window says: “We go where the good food is.” The more Kreos sells at the market, the sooner it opens.</p>' + shopBar() + '</div>';
  }
  function groceryNews() { dialog('Oulik has news', '“Kreos! Did you hear? A grocery store is opening at the shopping center tomorrow. The grocer has been watching your stall, and wants food and flowers grown right here. You have all that grass beside your house… You could plant a garden!”', [{ label: 'A garden!', go: true }], 'chars/oulik.png'); }
  function cropName(k) { return M.CROPS[k].name; }
  function groceryPanel() {
    if (!M.groceryOpen(S)) return shopNews();
    var G = S.garden, o = G.order, se = M.season(S), have = M.CROP_ORDER.filter(function (k) { return G.crops[k] > 0; }), sow = M.cropsFor(S), h = '<div class="card" id="sec-grocery"><h3>Grocery store <small>Coins ' + Math.floor(S.coins) + '</small></h3>';
    if (o) { var ready = Object.keys(o.items).some(function (k) { return G.crops[k] > 0 && (o.got[k] || 0) < o.items[k]; });
      h += '<div class="order"><p><b>The grocer’s order</b> <small>' + (o.until - S.day) + ' days left · pays ' + M.orderPays(o) + ' coins</small></p><ul class="list">' + Object.keys(o.items).map(function (k) { var gt = o.got[k] || 0; return '<li>' + (gt >= o.items[k] ? '✔ ' : '') + M.many(o.items[k], k) + ' <small>' + gt + ' handed over, ' + (G.crops[k] || 0) + ' in Kreos’s basket</small></li>'; }).join('') + '</ul><div class="row">' + (ready ? btn('Hand over what Kreos has', 'fillOrder', [], 'go') : '<span class="note">Grow these, and the grocer pays half again as much, plus a bonus.</span>') + '</div></div>'; }
    else h += '<p class="note">' + (G.veg || G.flowers ? se.id === 'winter' ? 'No orders in winter. The grocer will have a new list in spring.' : 'The grocer will have a new order soon.' : '“Build a garden beside your house, and I’ll buy what you grow!” says the grocer.') + '</p>';
    h += '<h4>Sell</h4>' + (have.length ? have.map(function (k) { return '<div class="shop-row"><p><b>' + cropName(k) + '</b><br>' + M.many(G.crops[k], k) + ' · <b>' + M.cropPrice(S, k) + '</b> coins each</p><div class="row">' + btn('Sell 1', 'sellCrop', [k, 1]) + btn('Sell all', 'sellCrop', [k, 'all'], 'go') + '</div></div>'; }).join('') + '<p class="note">Selling a lot of one thing in a day fills the shelf and lowers its price.</p>' : '<p>Nothing in the basket. Pick what’s ripe in the garden and bring it here.</p>') + '</div>';
    return h + '<div class="card" id="sec-seeds"><h3>Seeds <small>for planting in ' + se.name.toLowerCase() + '</small></h3>' + (sow.length ? sow.map(function (k) { var C = M.CROPS[k], d = Math.ceil(C.need / (M.pondFeeds(S) ? 3 : 2)); return '<div class="shop-row"><p><b>' + C.name + '</b> <small>' + (C.kind === 'veg' ? 'vegetable' : 'flower') + (G.seeds[k] ? ' · Kreos has ' + G.seeds[k] : '') + '</small><br>About ' + d + ' days. Each bed gives ' + M.many(C.gives, k) + ', ' + C.price + ' coins each.</p><div class="row">' + btn('1 bed (' + C.seed + ')', 'buySeeds', [k, 1]) + btn('6 beds (' + C.seed * 6 + ')', 'buySeeds', [k, 6], 'go') + '</div></div>'; }).join('') : '<p>The ground is frozen, so there are no seeds on the shelf. They’ll be back in spring.</p>') + '</div>' +
      '<div class="row links"><button class="btn" data-go="garden">Go to the garden</button><button class="btn" data-go="market">Go to the market</button></div>';
  }
  var SEED = { veg: null, flowers: null };   // which seeds are picked for planting
  function seedFor(kind) { var L = M.cropsFor(S, kind).filter(function (k) { return S.garden.seeds[k] > 0; }); if (L.indexOf(SEED[kind]) < 0) SEED[kind] = L[0] || null; return SEED[kind]; }
  function gardenPanel() {
    var wx = M.weather(S), rain = wx && wx.id === 'rain', winter = M.season(S).id === 'winter', h = '<div class="card"><h3>Kreos’s garden <small>mud ' + Math.floor(S.inv.mud) + ' · materials ' + S.inv.materials + '</small></h3><p>' + (winter ? 'The ground is frozen. The beds rest until spring.' : (rain ? 'It’s raining, so the garden is watering itself. ' : S.garden.barn && S.garden.barn.done ? 'The barn’s rain barrel waters the beds every day. ' : 'Plants only grow on days they get water. Tap where Kreos should walk, or use the arrow keys. ') + (M.pondFeeds(S) ? '<b>The pond is healthy</b>, so its water feeds the plants too: they grow half again as fast.' : 'Get the pond’s welfare up to ' + M.GROCERY.healthy + ', and its water will feed the plants too.')) + '</p></div>';
    M.GARDEN_ORDER.forEach(function (kind) {
      var D = M.GARDENS[kind], G = S.garden[kind]; if (!G) { h += '<div class="card" id="sec-' + kind + '"><h3>' + D.name + '</h3><p>' + D.text + '</p><div class="row">' + btn('Build it (' + D.materials + ' materials, ' + D.coins + ' {coin})', 'buildGarden', [kind], 'go') + '</div>' + (S.inv.materials < D.materials ? '<p class="note">The market’s home goods stall sells building materials.</p>' : '') + '</div>'; return; }
      var sd = seedFor(kind), seeds = M.cropsFor(S, kind).filter(function (k) { return S.garden.seeds[k] > 0; }), empty = G.beds.some(function (b) { return !b; }), grow = G.beds.filter(function (b) { return b && !M.bedReady(b); }), ripe = G.beds.some(M.bedReady), dry = !rain && grow.some(function (b) { return !b.w; });
      h += '<div class="card" id="sec-' + kind + '"><h3>' + D.name + '</h3>' + (winter ? '' : seeds.length ? '<div class="chips" role="group" aria-label="Seeds to plant">' + seeds.map(function (k) { return '<button class="chip" id="sd-' + k + '" data-seed="' + k + '" aria-pressed="' + (k === sd) + '">' + cropName(k) + ' <small>×' + S.garden.seeds[k] + '</small></button>'; }).join('') + '</div>' : empty ? '<p class="note">No seeds to plant. The grocery store sells them.</p>' : '') +
        '<div class="beds">' + G.beds.map(function (b, i) { var r = M.bedReady(b), pc = b ? Math.min(100, Math.round(b.g / M.CROPS[b.k].need * 100)) : 0, lab = b ? cropName(b.k) : 'Empty'; return '<button class="bed' + (r ? ' ripe' : '') + '" id="bed-' + kind + i + '" data-bed="' + kind + ':' + i + '" aria-label="Bed ' + (i + 1) + ': ' + lab + (b ? r ? ', ripe' : ', about ' + M.bedDays(S, b) + ' days left' + (b.w || rain ? ', watered' : ', dry') : '') + '"><b>' + lab + '</b><small>' + (b ? r ? 'Pick me!' : M.bedDays(S, b) + (M.bedDays(S, b) === 1 ? ' day' : ' days') + (b.w || rain ? ' 💧' : '') + (b.c ? ' +mud' : '') : winter ? 'resting' : sd ? 'tap to plant' : '') + '</small>' + (b ? '<i style="width:' + pc + '%"></i>' : '') + '</button>'; }).join('') + '</div>' +
        '<div class="row">' + (ripe ? btn('Pick what’s ripe', 'pickGarden', [kind], 'go') : '') + (dry ? btn('Water', 'waterGarden', [kind], ripe ? '' : 'go') : '') + (empty && sd ? btn('Plant every empty bed', 'plantAll', [kind, sd]) : '') + (grow.some(function (b) { return !b.c; }) ? btn('Add pond mud (1)', 'feedGarden', [kind]) : '') + '</div></div>'; });
    h += barnCard(); var bask = M.CROP_ORDER.filter(function (k) { return S.garden.crops[k] > 0; }); if (bask.length) h += '<div class="card"><h3>In the basket</h3><p>' + bask.map(function (k) { return M.many(S.garden.crops[k], k); }).join(', ') + '.</p></div>';
    return h + '<div class="row links"><button class="btn go" data-go="shops">Go to the shops</button><button class="btn" data-go="pond">Go to the pond</button><button class="btn" data-go="home">Go home</button></div>';
  }
  function barnWords() { var b = S.garden.barn, st = M.barnStep(S), wx = M.weather(S), left = M.BARN.days - (b ? b.n : 0); return st === 4 ? 'The barn’s rain barrel waters the garden every day.' : (wx && /^(rain|snow)$/.test(wx.id) ? 'Slim and Kwaai are waiting for dry weather. ' : M.BARN.steps[st] + ' ') + 'About ' + left + ' more dry day' + (left === 1 ? '' : 's') + '.'; }
  function barnCard() {
    var B = M.BARN, b = S.garden.barn, st = M.barnStep(S); if (!b) return '<div class="card" id="sec-barn"><h3>A barn <small>something to save up for</small></h3><p>Slim and Kwaai will put up a big red barn, a little every dry day. Its roof catches rain, so the garden beds get watered every day, even when Kreos forgets.</p><div class="row">' + btn('Build a barn (' + B.materials + ' materials, ' + B.coins + ' {coin})', 'buyBarn', [], 'go') + '</div></div>';
    return '<div class="card" id="sec-barn"><h3>The barn <small>' + (st === 4 ? 'finished' : 'being built') + '</small></h3><p>' + barnWords() + (st === 4 ? ' Pond water from a healthy pond still makes plants grow faster.' : '') + '</p>' + (st === 4 ? '' : '<div class="xpbar shopbar" role="progressbar" aria-label="How far along the barn is" aria-valuemin="0" aria-valuemax="' + B.days + '" aria-valuenow="' + b.n + '"><i style="width:' + Math.round(b.n / B.days * 100) + '%"></i></div>') + '</div>';
  }
  function bedTap(kind, i) {   // a bed, in the picture or in the list: plant it, water it or pick it
    var G = S.garden[kind]; if (!G) return doAct('buildGarden', [kind]); var b = G.beds[i]; if (!b) { var k = seedFor(kind); return k ? doAct('plantBed', [kind, i, k]) : toast(M.season(S).id === 'winter' ? 'The ground is frozen. The beds rest until spring.' : 'No seeds to plant. The grocery store sells them.'); }
    return M.bedReady(b) ? doAct('pickBed', [kind, i]) : !b.w ? doAct('waterGarden', [kind]) : toast(cropName(b.k) + ': about ' + M.bedDays(S, b) + ' more day' + (M.bedDays(S, b) > 1 ? 's' : '') + '.');
  }
  function hardwarePanel() {
    var h = '<div class="card" id="sec-hardware"><h3>Hardware store <small>Coins ' + Math.floor(S.coins) + '</small></h3><p>Nails, string, glue, paint, and lights for dark places.</p><ul class="list">';
    M.GEAR_ORDER.forEach(function (k) { var G = M.GEAR[k]; h += '<li><b>' + G.name + '</b> (' + G.cost + ' coins): ' + G.text + '</li>'; });
    h += '</ul><div class="row">' + M.GEAR_ORDER.map(function (k) { var G = M.GEAR[k]; return S.gear[k] ? '<button class="btn off" aria-disabled="true" data-why="Kreos already has one.">' + G.name + ': yours</button>' : btn('Buy the ' + G.name.toLowerCase() + ' (' + G.cost + ')', 'buyGear', [k], 'go'); }).join('') + '</div></div>';
    return h + shopNews() +
      '<div class="row links"><button class="btn" data-go="market">Go to the market</button></div>';
  }
  function deadCard() {
    var netting = JQ.some(function (j) { return j.name === 'netDead' || j.name === 'buryDead'; });
    if (!S.dead.length && !netting) return '';
    if (netting) return '<div class="card warn-card" id="sec-dead"><h3>Dead fish</h3><p>Kreos is netting the dead fish out to bury it.</p></div>';
    var d = S.dead[0], age = S.day - d.day, nm = M.SPECIES[d.k].name.toLowerCase();
    var state = age <= 1 ? 'sank to the bottom and is starting to rot' : age <= 4 ? 'is floating, bloated, and rotting' : 'is breaking up and sinking into the mud';
    return '<div class="card warn-card" id="sec-dead"><h3>Dead fish</h3><p>' + (S.dead.length > 1 ? S.dead.length + ' dead fish are in the pond. The oldest, a ' + nm + ', ' : 'A dead ' + nm + ' ') + state + '. Rotting fish use up oxygen, give off ammonia, feed algae, and can spread sickness.</p>' +
      '<div class="row">' + btn(S.dead.length > 1 ? 'Net them out and bury them' : 'Net it out and bury it', 'netDead', [], 'go') + '</div></div>';
  }
  // growth icons: an outline that fills from the bottom as the fish (or tree) grows
  var ICON_N = 0;
  function fishIcon(k, m, sick) {
    var L = sick ? { side: '#9fb07a', back: '#5d6b3a' } : FISH[k], id = 'gi' + (ICON_N++), y = 18 - 16 * Math.min(1, m / 100), done = m >= 100 && !sick;
    var body = 'M3 9 Q9 2 19 4 Q25 5 28 9 Q25 13 19 14 Q9 16 3 9 Z M3 9 L0 4 L0 14 Z';
    return '<svg class="gicon' + (done ? ' done' : '') + '" viewBox="-1 0 31 18" width="31" height="18" aria-hidden="true"><title>' + M.SPECIES[k].name + ': ' + (sick ? 'sick, ' : '') + (m >= 100 ? 'fully grown' : Math.floor(m) + '% grown') + '</title><defs><clipPath id="' + id + '"><rect x="-1" y="' + y.toFixed(1) + '" width="32" height="18"/></clipPath></defs>' +
      '<path d="' + body + '" fill="' + L.side + '" clip-path="url(#' + id + ')"/><path d="' + body + '" fill="none" stroke="' + L.back + '" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<circle cx="23.5" cy="8" r="1.2" fill="' + L.back + '"/></svg>';
  }
  function treeIcon(m) {
    var id = 'gi' + (ICON_N++), y = 22 - 21 * Math.min(1, m / 100), crown = 'M11 2 C4 2 2 7 3 10 C1 13 4 16 8 15 L14 15 C18 16 21 13 19 10 C20 7 18 2 11 2 Z', trunk = 'M9.5 15 L12.5 15 L13 21 L9 21 Z';
    return '<svg class="gicon" viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><title>Mulberry: ' + (m >= 100 ? 'fully grown' : Math.floor(m) + '% grown') + '</title><defs><clipPath id="' + id + '"><rect x="0" y="' + y.toFixed(1) + '" width="22" height="22"/></clipPath></defs>' +
      '<g clip-path="url(#' + id + ')"><path d="' + crown + '" fill="#3f9a36"/><path d="' + trunk + '" fill="#7a5230"/></g><path d="' + crown + '" fill="none" stroke="#246a24" stroke-width="1.3"/><path d="' + trunk + '" fill="none" stroke="#5a3a1e" stroke-width="1.1"/></svg>';
  }
  function fishPanel() {
    var h = '<div class="card"><h3>Fish <small>' + M.totalFish(S) + ' of ' + M.CAPACITY + ' · bought and sold in pairs</small></h3>';
    M.ORDER.forEach(function (k) {
      var sp = M.SPECIES[k], f = S.fish[k];
      h += '<div class="sp"><canvas data-fish="' + k + '" width="112" height="72" aria-hidden="true"></canvas>' +
        '<div class="sp-name"><b>' + sp.name + '</b><span class="gicons" aria-label="' + (f.n ? f.n + ' fish, ' + f.each.filter(function (m) { return m >= 100; }).length + ' fully grown' : 'none yet') + '">' + (f.n ? f.each.slice().sort(function (a, b) { return a - b; }).map(function (m, i) { return fishIcon(k, m, i < f.sick); }).join('') + (f.sick ? '<b class="sick-tag">sick</b>' : '') : 'none yet') + '</span></div>' +
        '<div class="row">' + btn('+2 (' + sp.cost + ')', 'stock', [k], 'go') + btn('Sell 2 (' + sp.price * 2 + ')', 'sellFish', [k]) + '</div></div>';
    });
    return h + '</div>';
  }
  function feedPanel() {
    var B = M.BALANCE, h = '<div class="card" id="sec-feed"><h3>Daily feeding <small>set once, carries over</small></h3>' +
      toggle('Pellets for common carp (' + M.pelletNeed(S) + ' a day)', 'setFeed', 'common', S.today.feedCommon) +
      toggle('Grass for grass carp (' + M.grassNeed(S) + ' a day)', 'setFeed', 'grass', S.today.feedGrass) +
      (S.ducks.built ? toggle('Pellets for ducks (' + M.duckFeed(S) + ' a day' + (M.season(S).id === 'winter' ? ': more in winter, to keep warm' : '') + ')', 'setFeed', 'ducks', S.today.feedDucks) : '') + '</div>';
    h += '<div class="card" id="sec-plot"><h3>Supplies <small>pellets ' + SV().inv.pellets + ' · grass ' + SV().inv.grass + '</small></h3><div class="row">' +
      btn((SV().today.grass ? 'Grass gathered' : 'Gather grass (free)') + auto('cart', 'Grass cart: auto'), 'gatherGrass') +
      btn('Buy ' + B.pelletPack.amount + ' pellets (' + B.pelletPack.cost + ')', 'buyPellets') +
      (M.canRescue(S) ? btn('Ask a neighbor', 'rescue') : '') + '</div></div>';
    return h;
  }
  function farmPanel() { return yardCard() + farmPanelMain(); }
  function yardCard() {
    if (S.day < 2) return '';
    var left = M.LITTER.map(function (L, i) { return i; }).filter(function (i) { return !S.litter[i] && !JQ.some(function (j) { return j.name === 'pickUp' && j.args[0] === i; }); });
    var shownLeft = M.LITTER.filter(function (L, i) { return !(SV().litter || S.litter)[i]; }).length;
    if (!shownLeft) return '';
    return '<div class="card" id="sec-yard"><h3>Tidy the yard <small>' + shownLeft + ' left · sticks are building materials, cans and bottles recycle for a coin</small></h3><div class="row">' +
      (left.length ? btn('Pick up the next piece', 'pickUp', [left[0]], 'go') : '<p>Kreos is on it…</p>') + '</div></div>';
  }
  function farmPanelMain() {
    var d = SV().ducks, B = M.BALANCE;
    var h = '<div class="card" id="sec-ducks"><h3>Duck house' + (d.built ? ' <small>' + d.n + ' ducks · ' + SV().ducks.nest + ' in the nest · ' + Math.max(0, S.inv.eggs - Math.max(0, SV().ducks.nest - S.ducks.nest)) + ' collected</small>' : '') + '</h3><div class="row">';
    if (!d.built) h += btn('Build the duck house (' + B.duckHouse.cost + ')', 'buildDucks', [], 'go');
    else h += toggle('Ducks on the pond', 'duckAccess', 'x', d.access) + btn('Collect eggs' + auto('nest', 'Nest: auto'), 'collectEggs') + btn('Sell eggs (' + B.sell.eggs + ' each)', 'sellEggs');
    h += '</div></div><div class="card" id="sec-trees"><h3>Mulberry <small>mud ' + SV().inv.mud + ' · leaves ' + SV().inv.leaves + (SV().inv.berries || M.berrySeason(S) ? ' · mulberries ' + Math.floor(SV().inv.berries) : '') + '</small></h3>' +
      (M.berriesSpoilingTonight(S) ? '<p class="warn-text"><b>' + M.berriesSpoilingTonight(S) + ' cups of mulberries go soft tonight.</b> Sell them at the market today.</p>' : '');
    SV().trees.forEach(function (t, i) {
      h += '<div class="tree-row"><span class="tree-name"><b>Site ' + (i + 1) + '</b> ' + (!t.planted && S.trees[i].planted ? 'planting…' : t.planted ? (t.growth < 100 ? treeIcon(t.growth) + ' growing' : t.leaf >= 100 ? treeIcon(100) + ' leaves ready' : treeIcon(100) + ' leaves growing back') + (t.fert ? ' · mud' : S.trees[i].fert ? ' · spreading mud…' : '') : 'empty') + '</span><div class="row">' +
        (t.planted ? btn('Spread mud', 'fertilize', [i]) + btn('Pick leaves', 'harvestTree', [i]) + (S.trees[i].growth >= 100 && M.berrySeason(S) ? btn('Pick mulberries', 'pickBerries', [i]) : '') : btn('Plant (' + B.tree.cost + ')', 'plantTree', [i], 'go')) + '</div></div>';
    });
    return h + (S.inv.leaves ? btn('Sell ' + S.inv.leaves + ' leaves (' + B.sell.leaves + ' each)', 'sellLeaves') : '') + '</div>';
  }
  var FIMG = {};

  // ---------- Year One: market and home (docs/design-year-one.md) ----------
  function lockedCard(place) {
    return '<div class="card"><h3>' + place + ' <small>opens after “A living pond”</small></h3><p>Bring the pond back to life first. Once it stays healthy on its own, Kreos can head to the market to sell, buy pond upgrades that do daily chores, and fix up a plain little house.</p></div>';
  }
  function marketPanel() {   // Sell: only what Kreos has to sell today; the rest is one line
    if (!M.townOpen(S)) return lockedCard('The market');
    var h = '<div class="card" id="sec-stall"><h3>Sell <small>' + (M.marketDay(S) ? 'market day: +1 a unit' : 'prices recover overnight') + '</small></h3>', none = [], rows = '';
    M.GOODS_ORDER.forEach(function (g) {
      var G = M.GOODS[g], have = M.stock(S, g);
      if (G.fish && !S.fish[G.fish].n) return;   // only fish you keep
      if (have < 1) return none.push(G.name.toLowerCase());
      var soft = g === 'berries' ? M.berriesSpoilingTonight(S) : 0;
      rows += '<div class="shop-row"><p><b>' + G.name + '</b><br>' + have + (G.fish ? ' grown pair' + (have > 1 ? 's' : '') : '') + ' · <b>' + M.price(S, g) + '</b> coins ' + (G.fish ? 'a pair' : 'each') +
        (soft ? '<br><b class="warn-text">' + soft + ' go soft tonight</b>' : '') + '</p><div class="row">' +
        (G.fish ? btn('Sell a pair', 'sellGood', [g, 1], 'go') : btn('Sell 1', 'sellGood', [g, 1]) + btn('Sell all', 'sellGood', [g, 'all'], 'go')) + '</div></div>';
    });
    h += (rows || '<p>Nothing to sell right now. Collect eggs, pick leaves and berries, or grow your fish.</p>') + (none.length ? '<p class="note">None ready: ' + none.join(', ') + '.</p>' : '') + '<p class="note">Selling a lot of one thing in a day lowers its price.</p>';
    return h + (S.market.earned ? '<p><b>Sold today: ' + S.market.earned + ' coins.</b></p>' : '') + '</div>' + (S.grocery.tip ? '' : '<div class="card"><h3>Something new is coming <small>at the shopping center</small></h3><p>Every sale brings it closer.</p>' + shopBar() + '</div>') +
      '<div class="row links"><button class="btn" data-music="dj">Ask DJ Efikas for a song</button></div>';
  }
  function suppliesPanel() {   // Cogi's stall: upgrades for the pond, and the standing pellet order
    var h = '<div class="card" id="sec-upgrades"><h3>Pond upgrades <small>each does a chore every day</small></h3>', own = [];
    M.UPGRADE_ORDER.forEach(function (k) {
      var U = M.UPGRADES[k]; if (S.upgrades[k]) return own.push(U.name);
      h += '<div class="shop-row"><p><b>' + U.name + '</b><br>' + U.does + '</p><div class="row">' + btn('Buy ' + U.cost + ' {coin}', 'buyUpgrade', [k], 'go') + '</div></div>';
    });
    if (own.length) h += '<p><span class="owned">Working</span> ' + own.join(', ') + '.' + (own.length === M.UPGRADE_ORDER.length ? ' You have them all!' : '') + '</p>';
    var DL = S.delivery.packs, per = M.pelletsPerDay(S), pk = M.BALANCE.pelletPack;
    h += '</div><div class="card" id="sec-delivery"><h3>Pellet delivery <small>' + (DL ? 'on: ' + DL * pk.amount + ' for ' + DL * pk.cost + ' coins' : 'off') + '</small></h3><p>Comes in the morning when you have less than 2 days of feed. You have ' + Math.floor(S.inv.pellets) + (per ? ' and use about ' + per + ' a day.' : '.') + '</p><div class="row">';
    [1, 2, 3].forEach(function (n) { h += DL === n ? '<span class="owned">' + n * pk.amount + ' pellets</span>' : btn(n * pk.amount + ' (' + n * pk.cost + ' {coin})', 'setDelivery', [n], DL ? '' : 'go'); });
    return h + (DL ? btn('Stop', 'setDelivery', [0]) : '') + '</div></div>';
  }
  function homegoodsPanel() {   // Oulik's stall: building materials and things for the house
    var lc = M.BALANCE.lumber.cost, keep = S.delivery.materials, own = [], tiles = '';
    M.DECOR_ORDER.forEach(function (k) {
      var D = M.DECOR[k]; if (S.house.owned[k]) return own.push(D.name);
      tiles += '<div class="tile"><p><b>' + D.name + '</b><br>Cozy +' + D.cozy + '</p>' + btn('Buy ' + D.cost + ' {coin}', 'buyDecor', [k]) + '</div>';
    });
    return '<div class="card" id="sec-homegoods"><h3>Home goods <small>for the house and workshop</small></h3><div class="shop-row"><p><b>Building materials</b><br>You have ' + SV().inv.materials + '.</p><div class="row">' + btn('1 (' + lc + ' {coin})', 'buyMaterials', [1]) + btn('3 (' + lc * 3 + ' {coin})', 'buyMaterials', [3], 'go') + '</div></div>' +
      '<div class="shop-row" id="sec-supplies"><p><b>Buy automatically</b><br>' + (keep ? 'Tops you up to ' + keep + ' each morning, ' + lc + ' coins each.' : 'Pick how many to keep. Coins are taken each morning.') + '</p><div class="row">' +
      '<button class="chip" id="s-0" data-supplies="0" aria-pressed="' + !keep + '">Off</button>' + M.BALANCE.delivery.keep.map(function (n) { return '<button class="chip" id="s-' + n + '" data-supplies="' + n + '" aria-pressed="' + (keep === n) + '">Keep ' + n + '</button>'; }).join('') + '</div></div>' +
      (tiles ? '<div class="tiles">' + tiles + '</div>' : '') + (own.length ? '<p><span class="owned">Owned</span> ' + own.join(', ') + '.</p>' : '') + '</div>';
  }
  function toysPanel() { return toyStallCards(); }
  function notesPanel() { return notebookCard() || '<div class="card"><h3>Kreos’s notebook</h3><p>Nothing in it yet. Put a toy on the stall and stay at the market. Your friends will come by and tell you what people want.</p></div>'; }
  // ---------- the toy stall (design section 9) ----------
  function toyStallCards() {
    var h = '<div class="card" id="sec-toystall"><h3>Toy stall <small>' + (M.marketDay(S) ? 'market day: more shoppers' : 'shoppers come by all day') + '</small></h3>';
    if (!S.house.workshop) return h + '<p>Make toys in a workshop to sell here. Clear out the garage beside the house to open one.</p></div>';
    if (!S.toys.length) h += '<p>No toys to sell yet. Make some in the garage workshop.</p>';
    else if (!S.toys.some(function (t) { return t.stall; })) h += '<p>Set a price and put toys out. You’ll see what sold each night.</p>';
    S.toys.forEach(function (t) {
      h += '<div class="toy-row">' + toyCanvas(t) + '<p><b>' + esc(t.name) + '</b><br>Worth ' + t.value + ' · <span class="price-tag">' + t.price + ' ' + COIN + '</span>' + (t.stall ? '<br><span class="owned">at the market</span>' : '') + '</p><div class="row">' +
        btn('−1', 'setToyPrice', [t.id, t.price - 1]) + btn('+1', 'setToyPrice', [t.id, t.price + 1]) +
        (t.stall ? btn('Take back', 'stallToy', [t.id, false]) : btn('Put on stall', 'stallToy', [t.id, true], 'go')) + '</div></div>';
    });
    var fd = M.friendsDue(S).map(friendName);
    if (fd.length) h += '<p><b>' + fd.join(' and ').replace(/ and (?=.* and )/g, ', ') + '</b> ' + (fd.length > 1 ? 'are' : 'is') + ' coming by to see your toys.</p>';
    else if (!S.toys.some(function (t) { return t.stall; }) && S.toys.length) h += '<p>Put a toy out and your friends will come and tell you what they think.</p>';
    if (S.market.buzz) h += '<p>Your friends are talking about your toys! Shoppers will pay up to ' + S.market.buzz + ' more today.</p>';
    h += '</div>';
    var T = S.toySales;
    if (T) {
      h += '<div class="card" id="sec-toysales"><h3>Toy sales <small>day ' + M.dayOfYear({ day: T.day }) + '</small></h3>' +
        '<p><b>Shoppers who came:</b> ' + T.shoppers.map(function (x) { return esc(x.name) + ' the ' + esc(x.animal); }).join(', ') + '.</p>';
      h += T.sold.length ? '<ul class="list">' + T.sold.map(function (x) { return '<li><b>Sold:</b> ' + esc(x.name) + ' to ' + esc(x.buyer) + ' the ' + esc(x.animal) + ' for ' + x.price + ' coins.</li>'; }).join('') + '</ul><p><b>Earned ' + T.earned + ' coins.</b></p>' : '<p>Nothing sold that day.</p>';
      if (T.unsold.length) h += '<ul class="list">' + T.unsold.map(function (x) { return '<li><b>Didn’t sell:</b> ' + esc(x.name) + ' (' + x.price + ' coins). ' + esc(x.note) + '</li>'; }).join('') + '</ul>';
      h += '</div>';
    }
    return h;
  }
  // ---------- places and the map (Year One) ----------
  // every tab should fit beside the scene on one screen: when a panel outgrows that, split it into tabs (design section 53)
  var TABS = { pond: ['pond', 'fish', 'feed', 'farm', 'friends', 'guide'], home: ['home', 'lore', 'guide'], garage: ['garage', 'guide'], workshop: ['garage', 'shelf', 'notes', 'guide'], market: ['market', 'toys', 'supplies', 'homegoods', 'notes', 'guide'], forest: ['forest', 'bestiary', 'guide'], cave: ['cave', 'pals', 'trader', 'bestiary', 'guide'], shops: ['hardware', 'grocery', 'guide'], garden: ['garden', 'guide'], village: ['village', 'trader', 'kit', 'smith', 'pals', 'bestiary', 'lore'] };
  function tabsAt() {
    if (MAP.open) return ['map', 'guide'];   // out on the map: nothing inside the place he left can be used
    var p = placeOf(), t = TABS[p === 'garage' && S.house.workshop ? 'workshop' : p];
    return t.filter(function (id) { return id === 'grocery' ? M.groceryOpen(S) : id === 'lore' ? M.loreCount(S) > 0 : id === 'pals' ? M.makeBelieve(S) : id === 'trader' ? M.atTrader(S) && !(S.realm && S.realm.foe) : id === 'kit' || id === 'smith' ? M.realmNear(S) === id && !S.realm.foe : id === 'bestiary' ? Object.keys(S.fantasy.met).length > 0 || S.fantasy.pals.length > 0 : true; });   // companions are make-believe; the bestiary shows up once Kreos meets a creature
  }
  var MAP = { open: false };
  function placeOf() { return S.place || 'pond'; }
  // the map has the same light as the world outside: dawn, day, dusk and night, changing while it's open. The
  // labels stay bright. After dark the house, the shops and the market glow.
  var MAPLIGHTS = [[432, 186, 46], [694, 296, 34], [736, 296, 34], [602, 440, 40], [646, 440, 40], [692, 440, 40]], MAPSKY = { at: 0, open: null };
  function mapSky(now) {
    if (now - MAPSKY.at < 250) return; MAPSKY.at = now;
    var open = M.marketOpen(S); if (MAPSKY.open !== null && MAPSKY.open !== open) { $('map').dataset.on = ''; placeView(); } MAPSKY.open = open;   // the market opened or closed
    var r = $('map-sky'), K = skyColor(skyTime(lightTime())), lum = (K[0] + K[1] + K[2]) / 765; if (!r) return;
    r.setAttribute('fill', 'rgb(' + K.join(',') + ')'); $('map-lights').setAttribute('opacity', Math.max(0, Math.min(1, (0.8 - lum) / 0.3)).toFixed(2));
  }
  // the map: the pond, the house and the market, joined by footpaths
  function mapSVG() {
    var here = placeOf(), open = M.townOpen(S), F = 'font-family="Avenir Next, Montserrat, system-ui, sans-serif"';
    var o = '<svg viewBox="0 0 800 560" preserveAspectRatio="xMidYMid meet"><image href="' + mapImage() + '" x="0" y="0" width="800" height="560"/>' +
      '<rect id="map-sky" width="800" height="560" fill="#fff" style="mix-blend-mode:multiply;pointer-events:none"/>' +
      '<defs><radialGradient id="map-glow"><stop offset="0" stop-color="#ffdf8a" stop-opacity=".95"/><stop offset=".45" stop-color="#ffb84d" stop-opacity=".4"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient></defs>' +
      '<g id="map-lights" opacity="0" fill="url(#map-glow)" style="mix-blend-mode:screen;pointer-events:none">' + MAPLIGHTS.map(function (l) { return '<ellipse cx="' + l[0] + '" cy="' + l[1] + '" rx="' + l[2] + '" ry="' + l[2] * 0.72 + '"/>'; }).join('') + '</g>';
    function place(id, x, y, label, art, small) {   // small: the house and garage sit close together
      var R = small ? 58 : 92, pw = Math.max(small ? 60 : 80, label.length * 5.8);   // wide enough for "(closed)"
      var locked = id !== 'pond' && id !== 'forest' && id !== 'cave' && !open, atCave = here === 'forest' && S.woods.found && M.woodsTile(S).cave, me = id === 'cave' ? here === id || atCave : here === id && !(id === 'forest' && atCave);   // one pin only
      return '<g class="mp' + (locked ? ' locked' : '') + '" data-go="' + id + '" tabindex="0" role="button" aria-label="' + label + (me ? ', you are here' : locked ? ', opens after A living pond' : ', go here') + '"><circle class="ring" cx="' + x + '" cy="' + y + '" r="' + R + '" fill="rgba(255,255,255,0)"/>' + art +
        (locked ? '<text x="' + x + '" y="' + (y + 10) + '" text-anchor="middle" font-size="40">🔒</text>' : '') +
        '<rect class="pill" x="' + (x - pw) + '" y="' + (y + 66) + '" width="' + pw * 2 + '" height="34" rx="17" fill="' + (me ? '#8c52ff' : '#fff') + '" stroke="#000" stroke-width="3"/><text x="' + x + '" y="' + (y + 89) + '" text-anchor="middle" ' + F + ' font-size="16" font-weight="900" fill="' + (me ? '#fff' : '#18202b') + '">' + label.toUpperCase() + '</text>' +
        (me ? '<g class="here" style="pointer-events:none"><path d="M' + x + ' ' + (y + 68) + 'c-14-17-14-36 0-36s14 19 0 36z" fill="#ff3131" stroke="#000" stroke-width="3"/><circle cx="' + x + '" cy="' + (y + 46) + '" r="5" fill="#fff"/></g>' : '') + '</g>';
    }
    o += place('pond', 240, 300, 'Pond', '');
    o += place('forest', woodsAt()[0], woodsAt()[1], 'Woods', '', true);
    if (S.woods && S.woods.found) o += place('cave', MAPAT.cave[0], MAPAT.cave[1], 'Cave', '', true);
    o += place('home', MAPAT.home[0], MAPAT.home[1], 'Home', '', true);
    o += place('garage', MAPAT.garage[0], MAPAT.garage[1], 'Garage', '', true);
    if (M.groceryOpen(S)) o += place('garden', MAPAT.garden[0], MAPAT.garden[1], 'Garden', '', true);
    o += place('shops', MAPAT.shops[0], MAPAT.shops[1], 'Shops' + (open && !M.marketOpen(S) ? ' (closed)' : ''), '', true);
    o += place('market', 640, 425, 'Market' + (open && !M.marketOpen(S) ? ' (closed)' : ''), '');
    return o + '</svg><button class="map-close" id="map-close">Close</button>';
  }
  // the place's name over the scene; on a narrow screen where it would wrap, just "Pond", "House" or "Market"
  var SHORT_TITLE = { pond: 'Pond', home: 'House', garage: 'Garage', market: 'Market', garden: 'Garden', forest: 'Woods', cave: 'Cave', shops: 'Shops', village: 'Village' };
  function fitTitle() {
    var h = $('place-title'), p = placeOf();
    h.textContent = p === 'village' && S.realm ? placeName() : M.PLACES[p].title; h.style.whiteSpace = '';
    var one = parseFloat(getComputedStyle(h).lineHeight) || h.getBoundingClientRect().height;
    if (p !== 'village' && h.getBoundingClientRect().height > one * 1.4) h.textContent = SHORT_TITLE[p];
  }
  function placeView() {
    var p = placeOf(), pv = $('place-view');
    fitTitle();
    pv.hidden = true; pv.innerHTML = '';   // the house and the market are drawn on the scene canvas now, like the pond
    document.body.classList.toggle('rpg', RPG()); if (RPG() && document.fonts && !placeView.font) { placeView.font = true; document.fonts.load('700 20px "Jersey 15"'); }
    var mp = $('map'); mp.hidden = !MAP.open; $('map-btn').setAttribute('aria-expanded', MAP.open ? 'true' : 'false');
    if (MAP.open && !mp.dataset.on) { mp.innerHTML = mapSVG(); mp.dataset.on = '1'; if (LOOK) { MAPSKY.at = -1e9; MAPSKY.open = M.marketOpen(S); mapSky(0); } }
    if (!MAP.open) { mp.dataset.on = ''; mp.innerHTML = ''; }
    var allowed = tabsAt();
    document.querySelectorAll('.tabs button').forEach(function (b) { b.hidden = allowed.indexOf(b.dataset.tab) < 0; });
  }
  // beside the open map: where he can go, instead of what he can do where he was
  function mapPanel() {
    var here = placeOf(), open = M.townOpen(S), shut = open && !M.marketOpen(S) ? ' (closed)' : '';
    var all = [['pond', 'The pond'], ['forest', 'The woods']].concat(S.woods && S.woods.found ? [['cave', 'The cave']] : [], open ? [['home', 'Home'], ['garage', 'The garage']].concat(M.groceryOpen(S) ? [['garden', 'The garden']] : [], [['market', 'The market' + shut], ['shops', 'The shops' + shut]]) : []);
    var IN = { home: 'Back inside the house', garage: 'Back inside the garage', cave: 'Back inside the cave', pond: 'Back to the pond', forest: 'Back to the woods', market: 'Back to the market', shops: 'Back to the shops', garden: 'Back to the garden' };
    return '<div class="card" id="sec-map"><h3>Out and about</h3><p>Kreos is outside. Where should he go?</p><div class="row"><button class="btn go" data-ui="closemap">' + IN[here] + '</button></div><div class="row">' +
      all.filter(function (a) { return a[0] !== here; }).map(function (a) { return '<button class="btn" data-go="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div></div>';
  }
  function toggleMap(open) {
    if (S.cave.dream) { if (!S.realm.foe && !OVER) { RW.map = open !== false && !RW.map; KEYS = {}; RW.path = []; } return; }   // the realm has its own map
    if (open !== MAP.open) { if (open) MAP.tab = tab; MAP.open = open; tab = open ? 'map' : MAP.tab || tab; render(); } else placeView(); if (open) { var g = $('map').querySelector('.mp[data-go="' + placeOf() + '"]'); if (g) g.focus(); } else $('map-btn').focus(); }
  function goTo(id) {
    if (id === placeOf()) { toggleMap(false); return toast('Kreos is already here.'); }
    var r = probe('travel', id); if (!r.ok) return toast(r.msg);
    if (id === 'garage' && isNight(S.time || 0)) return toast('Kreos is asleep. The garage can wait until morning.');
    if ((id === 'forest' || id === 'cave') && isNight(S.time || 0)) return toast('It is too dark in the woods now. Kreos can go in the morning.');
    if (JQ.length) release();
    garageStop();
    var from = placeOf(); hkReset();
    if (id === 'garage') { HK.x = from === 'home' ? HDOOR[0] : 610; HK.y = from === 'home' ? 372 : 430; }   // in through the house door, or in from the yard
    if (id === 'home' && from === 'garage') { HK.x = 64; HK.y = 350; }
    if (id === 'forest') HK.dir = 1;
    MAP.open = false; doAct('travel', [id]); tab = tabsAt()[0]; render('tab-' + tab);
    if (id === 'forest' && placeOf() === 'forest') woodsStartAt(woodsGatePt());   // in through the gate at the bottom
    if (id === 'cave' && placeOf() === 'forest') { woodsStartAt(woodsCavePt()); advance(r.steps * HOUR / 12); save(); render(); }   // straight to the cave, but the walk still takes as long
    if (placeOf() === 'pond') backAtPond();
    if (id === 'pond' && from === 'forest' && placeOf() === 'pond') { KW.mode = 'glide'; KW.gx = BGATE.x; KW.gy = BGATE.y + 4; settleGlide(performance.now() / 1000, true); }   // back through the gate
  }
  $('map-btn').addEventListener('click', function () { toggleMap(!MAP.open); });
  $('map').addEventListener('click', function (e) { if (e.target.closest('#map-close')) return toggleMap(false); var g = e.target.closest('.mp'); if (g) goTo(g.dataset.go); });
  $('map').addEventListener('keydown', function (e) { var g = e.target.closest('.mp'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); goTo(g.dataset.go); } if (e.key === 'Escape') toggleMap(false); });

  var ARRANGE = false;
  function homePanel() {
    if (!M.townOpen(S)) return lockedCard('Kreos’s house');
    if (placeOf() !== 'home') return '<div class="card"><h3>Kreos’s house</h3><p>Open the map and walk home.</p></div>';
    var reps = M.openRepairs(S), owned = M.DECOR_ORDER.filter(function (k) { return S.house.owned[k]; });
    var h = '<div class="card" id="sec-house"><h3>Kreos’s house <small>cozy ' + M.cozy(S) + ' · materials ' + SV().inv.materials + '</small></h3>' +
      (owned.length ? '' : '<p>Plain and nondescript for now. Buy home goods at the market to make it Kreos’s own.</p>') +
      (S.fantasy.egg ? isNight(S.time || 0) ? '<div class="row"><button class="btn go" data-ui="egg">Touch the ' + M.eggName(S) + '</button></div>' : '<p>The ' + M.eggName(S) + ' is on the dresser in his bedroom. It glows at night.' + (S.fantasy.knows ? '' : ' What could it be?') + '</p>' : '');
    // what Kreos owns is already out in the room, so the list only opens when the player wants to move things
    if (owned.length) {
      var away = owned.filter(function (k) { return !S.house.placed[k]; }).length;
      var sleeping = isNight(S.time || 0);
      h += '<div class="row">' + (S.house.placed.shelf ? '<button class="btn' + (sleeping ? ' off" aria-disabled="true' : '') + '" data-read="1">Read a book</button>' : '') + (S.house.placed.records && !sleeping ? '<button class="btn" data-music="records">Play a record</button>' : '') + '<button class="btn" id="b-arrange" data-ui="arrange" aria-expanded="' + ARRANGE + '">' + (ARRANGE ? 'Done' : 'Rearrange') + '</button><span class="note">' + (ARRANGE ? 'Purple is out in the room. Tap to store it or put it back.' : away ? away + ' in storage' : '') + '</span></div>';
      if (ARRANGE) h += '<div class="chips" role="group" aria-label="Things for the house">' + owned.map(function (k) { return '<button class="chip" id="d-' + k + '" data-decor="' + k + '" aria-pressed="' + !!S.house.placed[k] + '">' + M.DECOR[k].name + '</button>'; }).join('') + '</div>';
    }
    h += '</div>';
    if (reps.length) {
      h += '<div class="card warn-card" id="sec-repairs"><h3>Repairs <small>each open repair costs ' + 15 + ' cozy</small></h3><p>Short on building materials? The market’s home goods stall sells them.</p>';
      reps.forEach(function (r) { h += '<div class="shop-row"><p><b>' + r.name + '</b><br>' + r.text + '</p><div class="row">' + btn('Fix (' + r.materials + ' materials, ' + r.coins + ' {coin})', 'fixRepair', [r.id], 'go') + '</div></div>'; });
      h += '</div>';
    }
    return h + '<div class="row links"><button class="btn go" data-go="pond">Go to the pond</button><button class="btn" data-go="garage">Go to the garage</button></div>';
  }

  // ---------- the garage toy workshop (design section 8) ----------
  // the toy being designed: kept on screen only, until Kreos makes it
  var DRAFT = { body: 'boat', wheels: false, paint: 'red', deco: 'none', extras: [], name: '' };
  function draftSpec() { return { body: DRAFT.body, wheels: DRAFT.wheels, paint: DRAFT.paint, deco: DRAFT.deco, extras: DRAFT.extras.slice(), name: DRAFT.name }; }
  function chip(group, val, label, on, why) {
    return '<button class="chip' + (why ? ' off' : '') + '" id="c-' + group + '-' + esc(val) + '" data-draft="' + group + '" data-val="' + esc(val) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (why ? ' aria-disabled="true" data-why="' + esc(why) + '"' : '') + '>' + esc(label) + '</button>';
  }
  function toyCanvas(t, big) { return '<canvas class="toy-pic' + (big ? ' big' : '') + '" width="' + (big ? 168 : 84) + '" height="' + (big ? 108 : 54) + '" data-toy="' + esc(JSON.stringify(t)) + '" role="img" aria-label="' + esc(toyWords(t)) + '"></canvas>'; }
  function toyWords(t) {
    var T = M.TOY, w = [T.paints[t.paint].name.toLowerCase() + ' ' + T.bodies[t.body].toLowerCase()];
    if (t.wheels) w.push('wheels'); if (t.deco !== 'none') w.push(T.decos[t.deco].name.toLowerCase());
    (t.extras || []).forEach(function (k) { w.push(T.extras[k].name.toLowerCase()); });
    return w.join(', ');
  }
  function workshopCards() {
    var T = M.TOY, G = M.GARAGE;
    if (!S.house.workshop && S.house.kit) return '<div class="card" id="sec-setup"><h3>Setting up the workshop <small>' + S.house.setup + ' of ' + M.SETUP.length + ' in place</small></h3><p>Everything is paid for and waiting outside. Kreos brings it in one piece at a time.</p><div class="row">' +
      (garageBusy('bringIn') ? '<p>Kreos is on it…</p>' : btn('Bring in the rest', 'bringIn', [], 'go')) + '</div></div>';
    if (!S.house.workshop) return M.junkLeft(S) ? '' : '<div class="card" id="sec-setup"><h3>The garage is clear!</h3><p>There’s room for a workbench now. Set one up to open a toy workshop. Toys sell at the market for more than the parts cost.</p>' +
      '<div class="row">' + btn('Set up the workshop (' + G.materials + ' materials, ' + G.coins + ' {coin})', 'fixGarage', [], 'go') + '</div></div>';
    var x = M.toySpec(draftSpec()), v = M.toyValue(x), c = M.toyCost(x);
    var h = '<div class="card" id="sec-workshop"><h3>Toy workshop <small>shelf ' + S.toys.length + '/' + T.maxToys + '</small></h3>' +
      '<div class="builder"><div class="builder-pic">' + toyCanvas(x, true) + '<p class="toy-worth">Worth about <b>' + v.value + '</b> ' + COIN + '</p>' +
      '<p class="toy-why">' + v.parts.map(function (p) { return esc(p.label) + ' ' + (p === v.parts[0] ? '' : '+') + p.value + (p.pond ? ' <span class="pond-tag">pond</span>' : ''); }).join(' · ') + '</p>' +
      '<p class="toy-why"><b>Uses:</b> 1 of your ' + Math.floor(SV().inv.materials) + ' building materials' + (c.coins ? ', ' + c.coins + ' coin' + (c.coins > 1 ? 's' : '') : '') + Object.keys(c.use).map(function (k) { return ', 1 ' + ({ berries: 'cup of mulberries', feathers: 'feather', scales: 'fish scales', reeds: 'reed' })[k]; }).join('') + '.</p>' +
      '<input aria-label="Name the toy" id="toy-name" class="toy-name" maxlength="' + T.nameMax + '" autocomplete="off" placeholder="' + esc(x.name) + '" value="' + esc(DRAFT.name) + '">' +
      (garageBusy('makeToy') ? '<p>Kreos is building it…</p>' : btn('Make this toy', 'makeToy', [draftSpec()], 'go')) + '</div><div class="builder-parts">' +
      '<p class="part-label" id="pl-body">Body</p><div class="chips" role="group" aria-labelledby="pl-body">' + T.bodyOrder.map(function (b) { return chip('body', b, T.bodies[b], DRAFT.body === b); }).join('') + '</div>' +
      '<p class="part-label" id="pl-wheels">Wheels</p><div class="chips" role="group" aria-labelledby="pl-wheels">' + chip('wheels', 'no', 'No wheels', !DRAFT.wheels) + chip('wheels', 'yes', 'Wheels +' + T.wheels.value, DRAFT.wheels) + '</div>' +
      '<p class="part-label" id="pl-paint">Paint</p><div class="chips" role="group" aria-labelledby="pl-paint">' + T.paintOrder.map(function (p) { var P = T.paints[p], no = P.pond && Math.floor(S.inv[P.pond] || 0) < 1; return chip('paint', p, P.name + (P.pond ? ' (' + Math.floor(S.inv[P.pond] || 0) + ' cups)' : ''), DRAFT.paint === p, no ? 'Mulberry dye is made from a cup of mulberries. Pick them in July and August.' : ''); }).join('') + '</div>' +
      '<p class="part-label" id="pl-decoration">Decoration</p><div class="chips" role="group" aria-labelledby="pl-decoration">' + T.decoOrder.map(function (d) { return chip('deco', d, T.decos[d].name, DRAFT.deco === d); }).join('') + '</div>' +
      '<p class="part-label" id="pl-pond">Pond materials <small>optional</small></p><div class="chips" role="group" aria-labelledby="pl-pond">' + T.extraOrder.map(function (k) { var E = T.extras[k], have = Math.floor(S.inv[E.inv] || 0); return chip('extras', k, E.name + ' (' + have + ')', DRAFT.extras.indexOf(k) >= 0, have < 1 && DRAFT.extras.indexOf(k) < 0 ? 'Kreos has none yet. ' + E.from : ''); }).join('') + '</div>' +
      '</div></div></div>';
    return h;
  }
  function shelfPanel() {
    var h = '<div class="card" id="sec-shelf"><h3>Toy shelf <small>' + (S.toys.length ? S.toys.length + ' made' : 'empty') + '</small></h3>';
    if (!S.toys.length) h += '<p>Toys you make wait here until you put them on the toy stall at the market.</p>';
    S.toys.forEach(function (t) { h += '<div class="toy-row">' + toyCanvas(t) + '<p><b>' + esc(t.name) + '</b><br>Worth ' + t.value + ' · priced ' + t.price + (t.stall ? '<br><span class="owned">at the market</span>' : '') + '</p></div>'; });
    return h + '</div>' + findCard();
  }
  // a toy drawn in the workshop and on the stall: body, wheels, paint, decoration and pond materials
  var TOY_PAINT = { plain: ['#e3c393', '#b48a55'], red: ['#ef5a4a', '#a8281d'], yellow: ['#ffd84a', '#c99a00'], blue: ['#4f8fe0', '#1f4f99'], green: ['#4fbf68', '#1f7a35'], mulberry: ['#8a3b7a', '#4e1745'] };
  function drawToy(c, t, W2, H2) {
    var P = TOY_PAINT[t.paint] || TOY_PAINT.plain, k = Math.min(W2 / 112, H2 / 72), ex = t.extras || [];
    c.clearRect(0, 0, W2, H2); c.save(); c.translate(W2 / 2, H2 / 2 + 4 * k); c.scale(k, k);
    c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 2.2; c.strokeStyle = '#1b1b1b';
    var fill = function () { var g = c.createLinearGradient(0, -24, 0, 22); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); c.fillStyle = g; c.fill(); c.stroke(); };
    var area = { x: -26, y: -8, w: 52, h: 16 };   // where the pattern goes
    c.fillStyle = 'rgba(0,0,0,.15)'; c.beginPath(); c.ellipse(0, 25, 34, 4, 0, 0, 7); c.fill();
    if (t.body === 'boat') {
      if (ex.indexOf('sail') >= 0) { c.beginPath(); c.moveTo(2, -30); c.lineTo(2, -2); c.lineTo(24, -4); c.closePath(); c.fillStyle = '#d7cf8a'; c.fill(); c.stroke(); c.strokeStyle = 'rgba(110,100,40,.6)'; c.lineWidth = 1; for (var r = -26; r < -4; r += 4) { c.beginPath(); c.moveTo(3, r); c.lineTo(3 + (r + 30) * 0.75, r + 1); c.stroke(); } c.strokeStyle = '#1b1b1b'; c.lineWidth = 2.2; }
      else { c.beginPath(); c.moveTo(2, -26); c.lineTo(16, -21); c.lineTo(2, -16); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(0, -30); c.lineTo(0, 0); c.stroke();
      c.beginPath(); c.moveTo(-34, -2); c.lineTo(34, -2); c.lineTo(24, 14); c.lineTo(-24, 14); c.closePath(); fill(); area = { x: -30, y: -1, w: 60, h: 14 };
    } else if (t.body === 'duck') {
      c.beginPath(); c.ellipse(-4, 4, 26, 14, 0, 0, 7); fill();
      c.beginPath(); c.arc(18, -12, 10, 0, 7); fill();
      c.beginPath(); c.moveTo(27, -13); c.lineTo(37, -10); c.lineTo(27, -7); c.closePath(); c.fillStyle = '#ff9a2e'; c.fill(); c.stroke();
      c.fillStyle = '#1b1b1b'; c.beginPath(); c.arc(21, -14, 1.8, 0, 7); c.fill(); area = { x: -26, y: -4, w: 40, h: 16 };
    } else if (t.body === 'car') {
      c.beginPath(); c.moveTo(-14, -6); c.lineTo(-8, -18); c.lineTo(12, -18); c.lineTo(18, -6); c.closePath(); fill();
      c.fillStyle = '#cfeefb'; c.beginPath(); c.rect(-6, -15, 7, 8); c.rect(4, -15, 8, 8); c.fill(); c.lineWidth = 1.4; c.stroke(); c.lineWidth = 2.2;
      c.beginPath(); c.rect(-32, -6, 64, 18); fill(); area = { x: -30, y: -4, w: 60, h: 14 };
    } else if (t.body === 'top') {
      c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -20); c.stroke();
      c.beginPath(); c.moveTo(-28, -6); c.quadraticCurveTo(0, -26, 28, -6); c.lineTo(0, 22); c.closePath(); fill(); area = { x: -22, y: -12, w: 44, h: 12 };
    } else {   // kite
      c.beginPath(); c.moveTo(14, 12); c.quadraticCurveTo(24, 20, 30, 16); c.quadraticCurveTo(36, 12, 42, 18); c.stroke();
      c.beginPath(); c.moveTo(0, -30); c.lineTo(22, -4); c.lineTo(0, 18); c.lineTo(-22, -4); c.closePath(); fill();
      c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -30); c.lineTo(0, 18); c.moveTo(-22, -4); c.lineTo(22, -4); c.stroke(); c.lineWidth = 2.2; area = { x: -14, y: -12, w: 28, h: 16 };
    }
    // the pattern, kept inside the body
    c.save(); c.beginPath(); c.rect(area.x, area.y, area.w, area.h); c.clip();
    if (t.deco === 'stripes') { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; for (var sx = area.x - 20; sx < area.x + area.w + 20; sx += 9) { c.beginPath(); c.moveTo(sx, area.y + area.h); c.lineTo(sx + 10, area.y); c.stroke(); } }
    if (t.deco === 'dots') { c.fillStyle = 'rgba(255,255,255,.9)'; for (var dx = area.x + 5; dx < area.x + area.w; dx += 10) for (var dy = area.y + 4; dy < area.y + area.h; dy += 8) { c.beginPath(); c.arc(dx + (dy % 16 ? 4 : 0), dy, 2, 0, 7); c.fill(); } }
    if (t.deco === 'stars') { c.fillStyle = '#fff6a8'; for (var st = 0; st < 3; st++) { var cx = area.x + area.w * (st + 0.5) / 3, cy = area.y + area.h / 2; c.beginPath(); for (var j = 0; j < 10; j++) { var rr = j % 2 ? 2 : 5, a = -Math.PI / 2 + j * Math.PI / 5; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.closePath(); c.fill(); } }
    c.restore();
    if (t.deco === 'face') { var fx = area.x + area.w / 2, fy = area.y + area.h / 2; c.fillStyle = '#1b1b1b'; c.beginPath(); c.arc(fx - 5, fy - 2, 1.8, 0, 7); c.arc(fx + 5, fy - 2, 1.8, 0, 7); c.fill(); c.lineWidth = 1.6; c.beginPath(); c.arc(fx, fy, 5, 0.3, Math.PI - 0.3); c.stroke(); c.lineWidth = 2.2; }
    if (ex.indexOf('feathers') >= 0) { [[-14, -10, -0.5], [-8, -12, -0.2], [-2, -11, 0.15]].forEach(function (f) { c.save(); c.translate(f[0], f[1] - (t.body === 'kite' ? 6 : t.body === 'boat' ? 4 : 0)); c.rotate(f[2]); c.beginPath(); c.ellipse(0, -7, 3, 8, 0, 0, 7); c.fillStyle = '#f7f3ea'; c.fill(); c.lineWidth = 1.2; c.stroke(); c.beginPath(); c.moveTo(0, 1); c.lineTo(0, -14); c.stroke(); c.restore(); }); }
    if (ex.indexOf('glitter') >= 0) { c.fillStyle = '#e9fbff'; [[-20, -2], [-8, 6], [6, -4], [18, 4], [26, -6], [-28, 8], [12, 10]].forEach(function (g) { c.beginPath(); c.moveTo(g[0], g[1] - 3); c.lineTo(g[0] + 1, g[1]); c.lineTo(g[0], g[1] + 3); c.lineTo(g[0] - 1, g[1]); c.closePath(); c.fill(); c.beginPath(); c.moveTo(g[0] - 3, g[1]); c.lineTo(g[0], g[1] + 1); c.lineTo(g[0] + 3, g[1]); c.lineTo(g[0], g[1] - 1); c.closePath(); c.fill(); }); }
    if (t.wheels) { [-20, 20].forEach(function (wx) { c.beginPath(); c.arc(wx, 16, 7, 0, 7); c.fillStyle = '#2b2b2b'; c.fill(); c.stroke(); c.fillStyle = '#bdbdbd'; c.beginPath(); c.arc(wx, 16, 2.6, 0, 7); c.fill(); }); }
    c.restore();
  }
  function drawToys() { document.querySelectorAll('canvas[data-toy]').forEach(function (cv2) { try { drawToy(cv2.getContext('2d'), JSON.parse(cv2.dataset.toy), cv2.width, cv2.height); } catch (e) {} }); }

  function forecast() {
    var c = M.validate(JSON.parse(JSON.stringify(S))); if (!c.ok) return '';
    var t = c.state, o = S.pond.oxygen, w = S.pond.welfare; M.nextDay(t);
    var d = function (a, b) { var x = Math.round(b - a); return x > 0 ? 'up ' + x : x < 0 ? 'down ' + (-x) : 'steady'; };
    return 'Tomorrow: oxygen ' + d(o, t.pond.oxygen) + ', welfare ' + d(w, t.pond.welfare) + '. ' + M.report(t).text;
  }
  function friendsPanel() {
    var v = shownVisitor(), helping = JQ.some(function (j) { return j.name === 'helpVisitor'; }), h = '<div class="card" id="sec-visitor"><h3>Visitor</h3>';
    if (v) {
      var have = Math.floor(S.inv[v.req.inv]);
      h += '<div class="friend"><img src="' + furl(v.friend.id) + '" alt=""><p>' + (v.greet ? '<span class="greet">“' + esc(v.greet) + '”</span><br>' : '') + '<b>' + v.friend.name + '</b> the ' + v.friend.animal + ' needs <b>' + v.req.qty + ' ' + v.req.label + '</b>. You have ' + have + '.</p></div>' +
        (helping ? '<p>Kreos is on the way with the ' + v.req.label + '…</p>' : '<div class="row">' + btn('Give ' + v.req.qty + ' ' + v.req.label + '  +' + v.req.reward + ' {coin}', 'helpVisitor', [], 'go') + '</div>');
    } else h += '<p>' + (S.today.helped ? 'You helped today’s visitor. Someone new comes tomorrow.' : (!S.milestones.residents ? 'Visitors come once your first fish settle in.' : (S.time || 0) >= M.visitorLeaves(S) ? M.visitorOfDay(S).name + ' has gone home. Someone new comes tomorrow.' : M.visitorOfDay(S).name + ' is coming by at ' + (S.day % 2 ? 'noon' : '9 AM') + '.')) + '</p>';
    h += '</div><div class="card" id="sec-friends"><h3>Friends <small>one friend can help each day</small></h3>';
    var unmet = M.FRIENDS.filter(function (f) { return !S.friends[f.id]; });
    M.FRIENDS.forEach(function (f) {
      var met = S.friends[f.id]; if (!met) return;
      var vd = M.visitorOfDay(S); if (vd && vd.id === f.id) return;   // today's visitor spends the whole day as a visitor, not as a helper
      h += '<div class="friend' + (met ? '' : ' unmet') + '"><img src="' + furl(f.id) + '" alt=""><p><b>' + f.name + '</b> <span class="trait">' + f.trait + '</span><br>' +
        (!met ? 'Not met yet. Help ' + f.name + ' on a visit.' : f.id === 'cogi' ? esc(S.flags.filled ? forecast() : 'Cogi will forecast once the pond has water.') : M.friendHelpFor(S, f.id).text) + '</p>' +
        (met && f.id !== 'cogi' ? btn(M.friendHelpFor(S, f.id).label, 'friendHelp', [f.id]) : '') + '</div>';
    });
    if (unmet.length) h += '<div class="friends-unmet">' + unmet.map(function (f) { return '<img src="' + furl(f.id) + '" alt="' + f.name + '">'; }).join('') + '<span>' + (unmet.length === 5 ? 'Help visitors to make friends.' : 'Not met yet.') + '</span></div>';
    return h + '</div>';
  }
  // the money log: what brought coins in and where they went this week, then day by day (design section 52)
  function moneyCard() {
    var m = M.moneySummary(S, 7), days = S.money.filter(function (d) { return d.day > S.day - 7 && Object.keys(d.items).length; });
    var h = '<div class="card" id="sec-money"><h3>Money log <small>last 7 days</small></h3>';
    if (!days.length) return h + '<p>Nothing yet this week. Every time Kreos earns or spends coins, it shows up here.</p></div>';
    var diff = m.earned - m.spent, top = Math.max(m.from.length ? m.from[0].coins : 0, m.to.length ? m.to[0].coins : 0);
    var bars = function (title, list, cls) { return list.length ? '<h4>' + title + '</h4><ul class="money-bars ' + cls + '">' + list.map(function (x) { return '<li><span>' + esc(x.name) + '</span><i><b style="width:' + Math.max(3, Math.round(x.coins / top * 100)) + '%"></b></i><em>' + x.coins + '</em></li>'; }).join('') + '</ul>' : ''; };
    h += '<dl class="money-sum"><div><dt>Came in</dt><dd>' + m.earned + '</dd></div><div><dt>Went out</dt><dd>' + m.spent + '</dd></div><div><dt>' + (diff < 0 ? 'Down by' : 'Up by') + '</dt><dd class="' + (diff < 0 ? 'down' : 'up') + '">' + Math.abs(diff) + '</dd></div></dl>';
    h += bars('What brought in coins', m.from, 'in') + bars('Where coins went', m.to, 'out') + '<h4>Day by day</h4><div class="money-days">';
    days.forEach(function (d) {
      var ks = Object.keys(d.items).sort(function (a, b) { return d.items[b] - d.items[a]; }), sum = ks.reduce(function (a, k) { return a + d.items[k]; }, 0);
      h += '<p><b>Day ' + M.dayOfYear({ day: d.day }) + (d.day === S.day ? ' (today)' : '') + ':</b> ' + d.start + ' → <b>' + (d.start + sum) + '</b> coins<br>' + ks.map(function (k) { return '<span class="' + (d.items[k] > 0 ? 'up' : 'down') + '">' + esc(M.MONEY[k]) + ' ' + (d.items[k] > 0 ? '+' : '−') + Math.abs(d.items[k]) + '</span>'; }).join(', ') + '</p>';
    });
    return h + '</div></div>';
  }
  // tap the coins at the top to see the log
  function openMoney() { if (MAP.open) toggleMap(false); tab = 'guide'; GUIDE = 'money'; render(); $('panel').scrollTop = 0; $('panel').scrollIntoView({ block: 'nearest' }); }
  (function () {
    var b = $('r-coins'); b.tabIndex = 0; b.setAttribute('role', 'button'); b.title = 'See the money log';
    b.addEventListener('click', openMoney); b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMoney(); } });
  })();
  // the guide is five short pages, picked with the buttons at the top
  var GUIDE = 'how', GUIDES = [['how', 'How it works'], ['goals', 'Goals'], ['money', 'Money'], ['journal', 'Journal'], ['settings', 'Settings']], OLDER = false;
  function guidePanel() {
    var h = '<div class="chips guide-nav" role="group" aria-label="Guide pages">' + GUIDES.map(function (g) { return '<button class="chip" id="g-' + g[0] + '" data-guide="' + g[0] + '" aria-pressed="' + (GUIDE === g[0]) + '">' + g[1] + '</button>'; }).join('') + '</div>';
    return h + { how: guideHow, goals: guideGoals, money: moneyCard, journal: guideJournal, settings: guideSettings }[GUIDE]();
  }
  function guideHow() {
    var h = '<div class="card"><h3>Kreos’s notes</h3><p>Every part of this farm feeds another. Fish leftovers become sediment. Sediment becomes mud. Mud grows mulberry trees. Nothing is free, though: sunlight, water, feed and your care keep it going.</p></div>';
    h += '<div class="card"><h3>Who eats what</h3><ul class="list">' + M.ORDER.map(function (k) { return '<li><b>' + M.SPECIES[k].name + ':</b> ' + M.SPECIES[k].role + '</li>'; }).join('') +
      '<li><b>Ducks:</b> eat pellets and lay eggs. On the pond they feed the plankton, but use oxygen and add sediment.</li></ul>' +
      '<p>Pond scores run from 0 to 100. This is a game: the numbers are made up to show how the parts connect; it is not a guide to raising real fish.</p></div>';
    return h;
  }
  function guideGoals() {
    return '<div class="card"><h3>Milestones</h3><ul class="list">' + M.MILESTONES.map(function (m) {
      return '<li>' + (S.milestones[m.id] ? '<span class="done">Done:</span> ' : '') + '<b>' + m.name + '.</b> ' + m.goal + '</li>';
    }).join('') + '</ul></div>';
  }
  function guideJournal() {   // the newest few; older ones on request
    var J = S.journal, n = OLDER ? J.length : Math.min(9, J.length);
    return '<div class="card"><h3>Journal</h3><div class="journal">' + J.slice(0, n).map(function (j) { return '<p><b>Day ' + j.day + '.</b> ' + esc(j.text) + '</p>'; }).join('') + '</div>' + (n < J.length ? '<div class="row"><button class="btn" id="b-older" data-ui="older">Show older</button></div>' : '') + '</div>';
  }
  function guideSettings() {
    return '<div class="card"><h3>Settings</h3>' +
      '<label class="toggle"><input type="checkbox" id="t-motion" data-pref="reducedMotion"' + (prefs.reducedMotion ? ' checked' : '') + '> Reduce motion</label>' +
      '<p>A day takes about 3 minutes: dawn, day, dusk and night. Each job moves the clock on about an hour, so busy days go faster. Sleep skips to the next morning. Time stops while the game is closed or hidden.</p>' +
      '<div class="row"><button class="btn" id="b-export" data-ui="export">Export save</button><button class="btn" id="b-import" data-ui="import">Import save</button></div>' +
      '<div class="row"><button class="btn" id="b-restart" data-ui="restart">Start a new pond</button></div></div>';
  }

  // when coins go up, gold coins fly from where you tapped up to the coin counter
  var lastCoins = null, lastTap = null;
  document.addEventListener('pointerdown', function (e) { lastTap = [e.clientX, e.clientY]; }, true);
  function coinFly(now) {
    var gain = lastCoins === null ? 0 : now - lastCoins; lastCoins = now; if (gain <= 0) return;
    var badge = $('r-coins'), br = badge.getBoundingClientRect(), to = [br.left + br.width / 2, br.top + br.height / 2];
    var from = lastTap || [innerWidth / 2, innerHeight / 2];
    badge.classList.remove('bump'); void badge.offsetWidth;
    if (prefs.reducedMotion) { badge.classList.add('bump'); return; }
    var n = Math.min(8, Math.max(3, Math.round(gain / 3)));
    for (var i = 0; i < n; i++) (function (i) {
      var el = document.createElement('span'); el.className = 'coin fly'; el.setAttribute('aria-hidden', 'true');
      var jx = (Math.random() - 0.5) * 40, jy = (Math.random() - 0.5) * 30;
      el.style.left = (from[0] + jx) + 'px'; el.style.top = (from[1] + jy) + 'px'; document.body.appendChild(el);
      setTimeout(function () { el.style.transform = 'translate(' + (to[0] - from[0] - jx) + 'px,' + (to[1] - from[1] - jy) + 'px) scale(.7)'; el.style.opacity = '0.2'; }, 30 + i * 70);
      setTimeout(function () { el.remove(); if (i === n - 1) badge.classList.add('bump'); }, 760 + i * 70);
    })(i);
  }
  function render(focusId) {
    tricksTray();
    var active = focusId || (document.activeElement && document.activeElement.id);
    coinFly(SV().coins); $('r-coins').textContent = SV().coins; $('r-coins').setAttribute('aria-label', SV().coins + ' coins. Open the money log.');   // coins change when Kreos finishes the job, not when it is asked for
    $('r-day').textContent = M.dayOfYear(S);
    var se = M.season(S); $('r-season').innerHTML = '<b>' + se.name + '</b>' + (M.year(S) > 1 ? ' · year ' + M.year(S) : ''); $('r-season').className = 'season-badge ' + se.id; $('r-season').title = 'Day ' + M.dayOfYear(S) + ' of ' + M.YEAR;
    $('r-fish').textContent = M.totalFish(S) + '/' + M.CAPACITY;
    $('r-welfare').textContent = S.flags.filled ? Math.round(S.pond.welfare) : '—';
    $('r-welfare').className = 'badge ' + (S.flags.filled ? word('welfare', Math.round(S.pond.welfare))[1] : 'green');   // same color as the Pond condition dot
    showObjective(true);
    if (tabsAt().indexOf(tab) < 0) tab = tabsAt()[0];
    placeView(); syncMusic();
    var rep = M.report(S); if (RPG()) rep = { text: placeName() + '. ' + (M.inVillage(S) ? 'It’s safe here.' : S.realm.map === 'world' ? 'Creatures are about!' : S.realm.map === 'castle' ? S.realm.royal > 2 ? 'All is peaceful here.' : 'The ruler is waiting on the throne.' : M.missChance(S) ? 'It’s dark. Some swings will miss.' : 'Creatures are about!'), level: 'ok' }; $('report').textContent = rep.text; $('report').className = 'report ' + rep.level;
    document.querySelectorAll('.tabs button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'); });
    $('panel').setAttribute('aria-labelledby', 'tab-' + tab);
    uid = 0;
    $('panel').innerHTML = { map: mapPanel, village: villagePanel, grocery: groceryPanel, garden: gardenPanel, lore: lorePanel, kit: kitPanel, smith: smithPanel, trader: traderPanel, pond: pondPanel, fish: fishPanel, feed: feedPanel, farm: farmPanel, friends: friendsPanel, market: marketPanel, toys: toysPanel, supplies: suppliesPanel, homegoods: homegoodsPanel, notes: notesPanel, home: homePanel, garage: garagePanel, shelf: shelfPanel, forest: forestPanel, cave: cavePanel, pals: palsPanel, bestiary: bestiaryPanel, hardware: hardwarePanel, guide: guidePanel }[tab]();
    var view = tab + (tab === 'guide' ? GUIDE : ''); if (view !== render.view) { $('panel').scrollTop = 0; render.view = view; }   // a new tab starts at the top
    document.querySelectorAll('canvas[data-fish]').forEach(function (c) { var x = c.getContext('2d'); x.clearRect(0, 0, 112, 72); x.save(); x.translate(58, 36); x.scale(1.9, 1.9); drawFish(x, c.dataset.fish, -2, 0, 1, 0, 0.8, 0.4); x.restore(); });
    drawCards();
    drawToys();
    if (active && $(active)) $(active).focus();
    else if (active && /^(b|t)-/.test(active)) $('panel').focus();
  }

  var toastTimer;
  function toast(msg) {
    if (RPG()) msg = msg.replace(/fantasy coins?/g, 'gold').replace(/ \(New in the bestiary!\)/, ' New in the bestiary!');
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3600);
  }
  // once Kreos has gone home for the night, jobs out at the pond wait for the morning
  // (settings such as the feed checkboxes, and Sleep, still work)
  var NIGHT_MSG = 'Kreos has gone home for the night. Sleep until morning, or do it tomorrow.';
  function nightBlocked(name, args) {
    return placeOf() === 'pond' && name !== 'setFeed' && !!spotFor(name, args) && (isNight(S.time || 0) || KW.mode === 'away' || KW.leaving);
  }
  function doAct(name, args, now) {   // now: Kreos has already done the work for it in the garage
    if (!now && placeOf() === 'garage' && GARAGE_DOING[name]) return garageDo(name, args);
    // the ducks-on-the-pond checkbox works right away, even while Kreos is busy: the ducks go by themselves
    if (name === 'duckAccess') {
      var rd = M.act(S, 'duckAccess', args[0]); toast(rd.msg);
      if (rd.ok) { [VS, LS].forEach(function (v) { if (v && v.ducks) v.ducks.access = S.ducks.access; }); save(); }
      render(); return;
    }
    if (nightBlocked(name, args)) return toast(NIGHT_MSG);
    var before = snapshot(), was = placeOf();
    var r = M.act.apply(null, [S, name].concat(args || []));
    if (r.ok && placeOf() !== was && name !== 'travel') {   // into or out of the cave
      tab = tabsAt()[0]; if (placeOf() === 'forest') woodsStartAt(woodsCavePt());
      if (placeOf() === 'home') hkReset();
      if (placeOf() === 'village') { hkReset(); HK.path = []; HK.phase = 'idle'; HK.free = false; HK.then = null; HK.dir = 1; RW.key = null; RW.name = ''; RW.banner = -99; RW.fight = false; RW.map = false; RW.hot = null; CFX = { at: -99 }; LOOT = null; }
      if (placeOf() === 'cave') { CFX = { at: -99 }; HK.x = CIN.n[0]; HK.y = CIN.n[1]; HK.path = []; HK.phase = 'idle'; HK.free = false; HK.dir = 1; }
      save(); render('tab-' + tab); if (/^(cave|village|forest|garden)$/.test(placeOf())) $('panel').focus({ preventScroll: true });   // so the arrow keys walk, and don't flip through the tabs
      toast(r.msg); if (r.tip) groceryNews(); return;
    }
    if (r.ok && name === 'caveMove') advance(HOUR / 6 / slowBy());
    if (r.ok && name === 'friendHelp' && !prefs.reducedMotion) { startHelper(args[0], r.msg); advance(HOUR); save(); render(); return; }
    if (!r.ok || prefs.reducedMotion || !spotFor(name, args)) toast(r.msg);
    if (r.ok) {
      // the clock moves on an hour when Kreos finishes the job, not when it is asked for
      var owesHour = name !== 'setFeed' && name !== 'travel' && !/^(enterCave|pickStick|putStick|leaveCave|caveFight|caveMove|openChest|takeEgg|buyFantasy|buildPal|palPart|pickBuddy|drinkPotion|buyKit|wearKit|toggleCharm|realm\w+|wakeUp)$/.test(name) && name !== 'fixGarage' && name !== 'placeDecor' && name !== 'setDelivery' && name !== 'setSupplies' && name !== 'setToyPrice', queued = !prefs.reducedMotion && !!spotFor(name, args);
      if (owesHour && !queued) advance(/^(cleanJunk|bringIn)$/.test(name) ? HOUR / 3 : /^(plantBed|pickBed|buySeeds|sellCrop|fillOrder)$/.test(name) ? HOUR / 12 : /^(plantAll|waterGarden|feedGarden|pickGarden|sellGood|buyUpgrade|buyDecor|buyMaterials|stallToy|buyGear)$/.test(name) ? HOUR / 4 : HOUR); save();   // a stall purchase or sale takes a quarter of an hour; a piece of junk or of the workshop, 20 minutes in all (the clock waits while Kreos carries it)
      if (prefs.reducedMotion) { kreosGo(name, args); release(); }
      else if (spotFor(name, args)) {
        // hold back this job's result until Kreos gets to it, also when it's asked for while Kreos is finishing another
        if (!VS) VS = before; if (!LS) LS = before;
        if (/^(stock|sellFish)$/.test(name) && !FV) FV = before.fishN;
        if (name === 'pickUp' && !LITV) LITV = before.litter;
        JQ.push({ name: name, args: args, after: snapshot(), msg: r.msg, undo: r.undo, hour: owesHour });
        if (JQ.length === 1) kreosGo(name, args);
        toast(doing(name, args) + '…' + (JQ.length > 1 ? ' (next in line)' : ''));
      } else if (!JQ.length) reveal(null);
    }
    if (r.ok && name === 'buyBarn') { GK.job = null; gkGo(250, 236); }
    if (r.ok && r.tip) groceryNews();
    if (r.ok && /^(plantBed|pickBed|plantAll|waterGarden|feedGarden|pickGarden|buildGarden)$/.test(name)) gardenJob(name, args);
    if (r.ok && name === 'buildPal') PALNAME = '';
    if (r.ok && name === 'drinkPotion') fxSound('potion');
    if (r.ok && name === 'realmForge') { if (prefs.reducedMotion) RW.got = { at: performance.now() / 1000, what: 'forged', name: 'Starforged Armor!' }; else RW.forge = { at: performance.now() / 1000 }; RW.say = null; }
    if (r.ok && name === 'makeToy') { DRAFT.name = ''; DRAFT.extras = DRAFT.extras.filter(function (k) { return Math.floor(S.inv[M.TOY.extras[k].inv] || 0) >= 1; }); }
    render();
    if (r.ok && r.find) { if (GJ) GJ.find = r.find; else showFind(r.find); }
    if (r.ok && name === 'digTreasure' && prefs.reducedMotion) showTreasure();
    if (r.ok && r.boombox) { if (GJ) GJ.boombox = true; else if (r.find) BOOMNEXT = true; else showBoombox(); }   // in the garage, Kreos carries it to the shelf first
    maybeComplete();
    // after netting, Kreos buries the fish at a mulberry (fish feed the tree) or by the crop bed
    if (r.ok && name === 'netDead') {
      var ti = -1; S.trees.forEach(function (tr, i) { if (tr.planted && (ti < 0 || (S.trees[ti].fert && !tr.fert))) ti = i; });
      doAct('buryDead', [ti]);
    }
  }

  // ---------- dialog ----------
  function dialog(title, text, actions, img) {
    var d = $('dialog'), back = document.activeElement;
    var im = $('dialog-img'); if (img) { im.src = img; im.alt = title; im.hidden = false; } else im.hidden = true;
    $('dialog-title').textContent = title; $('dialog-text').textContent = text;
    var box = $('dialog-actions'); box.innerHTML = '';
    actions.forEach(function (a, i) {
      var b = document.createElement('button'); b.className = 'btn' + (a.go ? ' go' : ''); b.textContent = a.label;
      b.onclick = function () { d.hidden = true; if (back && back.focus) back.focus(); a.run && a.run(); };
      box.appendChild(b); if (i === 0) setTimeout(function () { b.focus(); }, 0);
    });
    d.hidden = false;
  }
  function restart() {
    dialog('Start a new pond?', 'This replaces your current farm. Export your save first if you want to keep it.', [
      { label: 'Keep this pond' },
      { label: 'Start over', go: true, run: function () { S = M.newState(); tab = 'pond'; save(); render(); toast('A dry basin again. A fresh start.'); startIntro(); } }
    ]);
  }
  // ---------- day 1: Cogi visits and explains what's going on ----------
  var INTRO = { on: false, at: 0, out: -1, id: 'cogi' };
  var INTRO_LINES = [
    'Hi, I’m Cogi! I live just down the stream. This old fish pond has been dry for years.',
    'See the branches piled in the inlet? They block the stream, so no water can get in. The bank has a broken spot too.',
    'Kreos can fix it. Clear the inlet first, then patch the bank and open the gate. The pond takes about two days to fill, so be patient.',
    'Once there’s water, fish, ducks and mulberry trees can all help each other. Nothing goes to waste. I’ll come back to see how it’s going!'
  ];
  // once water is running in, Oulik comes by to talk about the fish and the farm
  var FISH_LINES = [
    'Good morning! I’m Oulik. I saw water running into your pond all night. It will be ready for fish soon.',
    'When the pond is half full, start with a pair of common carp. They eat pellets and root around in the mud on the bottom.',
    'Later, more carp can join. Grass carp eat the grass you gather. Silver and bighead carp eat the tiny plants and animals floating in the water.',
    'Around the pond, ducks lay eggs and mulberry trees grow leaves. Mud from the pond bottom feeds the trees. On a good farm, nothing goes to waste.',
    'Watch the water, though. Too many fish and it runs low on air. See you around!'
  ];
  // the first morning of each season, a friend comes by to say what it brings (once per pond; spring from year 2)
  var SEASON_TALKS = {
    summer: { id: 'efikas', title: 'Efikas stops by: summer is here', end: 'Thanks, Efikas!', lines: [
      'Splash! Summer’s here, Kreos. The water gets warm, and warm water holds less air.',
      'On hot days the pond dries out faster and the oxygen drops. Top up the water and run the aerator every day.',
      'Plankton grows fast in the heat, and your mulberries ripen. Pick them and sell them at the market.',
      'And watch for fireflies at night. See you in the water!'] },
    fall: { id: 'slim', title: 'Slim stops by: fall is here', end: 'Thanks, Slim!', lines: [
      'Hey, Kreos. Fall is here. Feel that chill in the air?',
      'Your mulberry leaves will turn orange and red, then fall. Leaves in the pond rot into sediment, so skim them off.',
      'Winter is coming, and the bank grass goes to sleep under the snow. Store plenty of grass for your grass carp now.',
      'The fish grow a bit slower as it cools. I’m off to eat everything in sight before my long nap!'] },
    winter: { id: 'cogi', title: 'Cogi stops by: winter is here', end: 'Thanks, Cogi!', lines: [
      'Brr! Winter is here, Kreos. I can feel it in my shell. Let me tell you what’s coming.',
      'The stream and the pond bottom freeze, so topping up and digging mud wait for spring. Falling snow keeps the water up. The bank grass sleeps under the snow too, so your grass carp live on the grass you stored. Fish eat less and hardly grow until it warms up.',
      'On freezing nights, ice covers the pond and cuts off fresh air. Run the aerator to keep a hole open. On snowy days, sweep the snow off the ice so light gets in.',
      'Snow piles up with every snowfall and melts when spring comes. Bundle up, and I’ll see you around!'] },
    spring: { id: 'oulik', title: 'Oulik stops by: spring is here', end: 'Thanks, Oulik!', lines: [
      'Spring! The ice is melting, and the frogs are back.',
      'The stream runs again, so you can top up and dig mud. The bank grass and the mulberry leaves grow back.',
      'The ducks lay more as the days get longer. A whole new year on the farm, Kreos!'] }
  };
  function maybeSeasonTalk() {
    var se = M.season(S).id, T = SEASON_TALKS[se];
    if (!T || S.seasonTalks[se] || (se === 'spring' && M.year(S) < 2) || INTRO.on || !S.flags.filled || placeOf() !== 'pond' || SLEEP.start || JQ.length || !$('dialog').hidden || isNight(S.time || 0) || (S.time || 0) < 0.04) return;
    startTalk(T.id, T.lines, T.title, function () { S.seasonTalks[se] = true; if (se === 'winter') S.winterTalkSeen = true; }, T.end);
  }
  function startTalk(id, lines, title, done, endLabel) {
    INTRO.on = true; INTRO.id = id; INTRO.at = performance.now() / 1000; INTRO.out = -1;
    setTimeout(function () { talkPage(0); }, prefs.reducedMotion ? 0 : 2600);
    function talkPage(i) {
      var last = i === lines.length - 1;
      dialog(title, lines[i], [{ label: last ? endLabel : 'Next', go: true, run: function () {
        if (!last) return talkPage(i + 1);
        done(); save(); INTRO.out = performance.now() / 1000;
      } }], furl(id));
    }
  }
  function startIntro() {
    if (S.introSeen || INTRO.on) return;
    startTalk('cogi', INTRO_LINES, 'Cogi stops by', function () { S.introSeen = true; }, 'Let’s get started');
  }
  function maybeFishTalk() {
    // first thing the morning after the gate opens (day 2 in a normal start)
    if (S.fishTalkSeen || INTRO.on || placeOf() !== 'pond' || !(S.flags.filling || S.flags.filled) || S.day <= Math.floor(S.flags.fillAt || 0) || SLEEP.start || JQ.length || !$('dialog').hidden || isNight(S.time || 0) || (S.time || 0) < 0.04) return;
    startTalk('oulik', FISH_LINES, 'Oulik stops by', function () { S.fishTalkSeen = true; }, 'Thanks, Oulik!');
  }
  function drawIntro(c, t, nowS) {
    if (!INTRO.on) return false;
    var inP = prefs.reducedMotion ? 1 : Math.min(1, (nowS - INTRO.at) / 2.4), outP = INTRO.out < 0 ? 0 : prefs.reducedMotion ? 1 : Math.min(1, (nowS - INTRO.out) / 2.4);
    if (outP >= 1) { INTRO.on = false; return false; }
    var ease = function (p) { return p * p * (3 - 2 * p); };
    var x = 880 - 410 * ease(inP) + 410 * ease(outP), y = 540;
    var walking = (inP < 1 || INTRO.out >= 0) && !prefs.reducedMotion;
    drawFriend(c, INTRO.id, x, y, t, 1.1, { walk: walking ? t * 7 : undefined, flip: INTRO.out >= 0 ? 1 : -1, wave: !walking && $('dialog').hidden === false });
    return true;
  }
  function maybeComplete() {
    if (S.milestones.living && !S.completeSeen) {
      S.completeSeen = true; save();
      dialog('A living pond!', 'Four kinds of carp, a duck flock and mulberry trees all feed each other, and the pond stayed healthy for ' + M.BALANCE.healthy.days + ' days in a row. Nothing wasted. Look: monarch butterflies have found your pond! The market and Kreos’s house are open now: tap Map to walk there.', [
        { label: 'Keep growing', go: true }, { label: 'Start a new pond', run: restart }
      ]);
    }
  }

  // ---------- export / import ----------
  function exportSave() {
    var blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'living-pond-day-' + S.day + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Save exported.');
  }
  $('import-file').addEventListener('change', function (e) {
    var f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 200000) return toast('That file is too big to be a save.');
    var rd = new FileReader();
    rd.onload = function () {
      var v; try { v = M.validate(JSON.parse(rd.result)); } catch (err) { v = { ok: false, msg: 'That file is not a save.' }; }
      if (!v.ok) return toast(v.msg + ' Your farm was not changed.');
      S = v.state; save(); render(); toast('Save loaded: day ' + S.day + '.');
    };
    rd.readAsText(f);
  });

  // ---------- events ----------
  document.querySelector('.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]'); if (!b) return; tab = b.dataset.tab; render(b.id);
  });
  document.querySelector('.tabs').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var tabs = tabsAt(), i = tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1);
    tab = tabs[(i + tabs.length) % tabs.length]; render('tab-' + tab);
  });
  $('panel').addEventListener('click', function (e) {
    var gb = e.target.closest('[data-bed]'); if (gb) { var gp = gb.dataset.bed.split(':'); bedTap(gp[0], +gp[1]); return; }
    var gs = e.target.closest('[data-seed]'); if (gs) { SEED[M.CROPS[gs.dataset.seed].kind] = gs.dataset.seed; return render(gs.id); }
    var gt = e.target.closest('[data-tab-go]'); if (gt) { tab = gt.dataset.tabGo; return render('tab-' + tab); }
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.getAttribute('aria-disabled') === 'true') return toast(b.dataset.why);
    if (b.dataset.draft) return pickPart(b.dataset.draft, b.dataset.val, b.id);
    if (b.dataset.party) { var pn = b.dataset.party; doAct('setParty', [+pn]); render('tab-' + tab); var pb = document.querySelector('[data-party="' + pn + '"]'); if (pb) pb.focus(); return; }
    if (b.dataset.act === 'makeToy') { doAct('makeToy', [draftSpec()]); return; }
    if (b.dataset.go) return goTo(b.dataset.go);
    if (b.dataset.tabto) { tab = b.dataset.tabto; return render('tab-' + tab); }
    if (b.dataset.act === 'buildPal') { var had = S.fantasy.pals.length, bk = JSON.parse(b.dataset.args)[0]; doAct('buildPal', [bk, PALNAME]); if (S.fantasy.pals.length > had) { PALNAME = ''; PICK.kind = bk; PICK.at = S.fantasy.pals.filter(function (P) { return P.kind === bk; }).length - 1; render('st-' + bk); } return; }   // the new one goes on top
    if (b.dataset.guide) { GUIDE = b.dataset.guide; OLDER = false; return render(b.id); }
    if (b.dataset.supplies) { if (b.getAttribute('aria-pressed') !== 'true') doAct('setSupplies', [+b.dataset.supplies]); return render(b.id); }
    if (b.dataset.ui === 'egg') return touchEgg();
    if (b.dataset.ui === 'hero') return heroMenu();
    if (b.dataset.ui === 'realmmap') return toggleMap(true); if (b.dataset.ui === 'realmrun') return realmRunGo(); if (b.dataset.ui === 'realmtalk') return realmTalk(RW.people[+b.dataset.who]);
    if (b.dataset.stack) { if (PICK.kind === b.dataset.stack) PICK.at++; else { PICK.kind = b.dataset.stack; PICK.at = 0; } return render(b.id); }   // tapping the same stack again flips to the next card
    if (b.dataset.bset) { BSET = +b.dataset.bset; BOOK = null; PICK.kind = null; return render(b.id); }
    if (b.dataset.book) { BOOK = b.dataset.book; return render(b.id); }
    if (b.dataset.flip) { PICK.at += +b.dataset.flip; return render(b.id); }
    if (b.dataset.ui === 'putstick') { if (placeOf() === 'forest' && !SLEEP.start && (HK.phase === 'idle' || HK.free)) { var sx = HK.x + (HK.dir || 1) * 34; doAct('putStick', [wFree(sx, HK.y + 8) ? sx : HK.x, HK.y + 8]); } return; }
    if (b.dataset.ui === 'stick') { if (placeOf() === 'forest' && !SLEEP.start && (HK.phase === 'idle' || HK.free)) fetchStick(nearStick()); return; }
    if (b.dataset.ui === 'closemap') return toggleMap(false);
    if (b.dataset.ui === 'arrange') { ARRANGE = !ARRANGE; return render(b.id); }
    if (b.dataset.decor) { doAct('placeDecor', [b.dataset.decor, b.getAttribute('aria-pressed') !== 'true']); return render(b.id); }
    if (b.dataset.ui === 'older') { OLDER = true; return render(); }
    if (b.dataset.act === 'caveFight') { caveFightGo(JSON.parse(b.dataset.args)[0]); return; }
    if (b.dataset.act === 'caveMove') { caveGo(JSON.parse(b.dataset.args)[0]); return; }
    if (b.dataset.woods) { woodsGo(b.dataset.woods); return; }
    if (b.dataset.act === 'cleanJunk') { doAct('cleanJunk', JSON.parse(b.dataset.args).concat([Math.random()])); return; }   // the roll that may turn up the treasure
    if (b.dataset.act) doAct(b.dataset.act, JSON.parse(b.dataset.args));
    else if (b.dataset.ui === 'export') exportSave();
    else if (b.dataset.ui === 'import') $('import-file').click();
    else if (b.dataset.ui === 'restart') restart();
  });
  // the workshop builder: picking parts redraws the toy; typing a name doesn't redraw, so the cursor stays put
  function pickPart(group, val, id) {
    if (group === 'body') DRAFT.body = val;
    else if (group === 'wheels') DRAFT.wheels = val === 'yes';
    else if (group === 'paint') DRAFT.paint = val;
    else if (group === 'deco') DRAFT.deco = val;
    else if (group === 'extras') { var i = DRAFT.extras.indexOf(val); if (i >= 0) DRAFT.extras.splice(i, 1); else DRAFT.extras.push(val); }
    render(id);
  }
  $('panel').addEventListener('input', function (e) {
    if (e.target.id === 'pal-name') { PALNAME = e.target.value.slice(0, M.PALS.nameMax); return; }
    if (e.target.id !== 'toy-name') return;
    DRAFT.name = e.target.value.slice(0, M.TOY.nameMax);
  });
  $('panel').addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.pref) { prefs[t.dataset.pref] = t.checked; savePrefs(); return; }
    if (t.dataset.toggle === 'setFeed') doAct('setFeed', [t.dataset.arg, t.checked]);
    else if (t.dataset.toggle === 'duckAccess') doAct('duckAccess', [t.checked]);
  });
  var LASTK = null;
  function endDay() {
    var before = {}; M.ORDER.forEach(function (k) { before[k] = S.fish[k].n; });
    release(); var r = M.nextDay(S);
    S.time = Math.max(S.time || 0, kreosOut() - 0.01);   // wake just before Kreos heads out: no long dark winter mornings to wait through
    save(); render();
    var died = M.ORDER.filter(function (k) { return S.fish[k].n < before[k]; });
    if (died.length) { toast('A sick ' + M.SPECIES[died[0]].name.toLowerCase() + ' died overnight and sank. Net it out before it rots and fouls the water' + (placeOf() === 'pond' ? '. Tap it, or use the Pond tab.' : ': Kreos is needed at the pond.')); maybeComplete(); return; }
    toast(r.milestones.length ? 'Milestone: ' + r.milestones.map(function (m) { return m.name; }).join(', ') + '!' : r.news && r.news.length ? r.news.join(' ') : 'Day ' + (S.day - 1) + ' done. ' + M.report(S).text);
    maybeComplete();
  }
  var SLEEP = { start: 0, done: false, ff: 0, indoors: false };
  var EXIT = { x: 860, y: 200, lookX: 900 };
  function goToSleep() {
    if (SLEEP.start) return;
    if (prefs.reducedMotion) { endDay(); return; }
    release(); startSleep();
  }
  // called when Kreos reaches the bed spot
  function startSleep() { SLEEP.start = performance.now() / 1000; SLEEP.done = false; SLEEP.ff = Math.max(4, fireflyCount(skyTime(S.time || 0))); SLEEP.indoors = placeOf() !== 'pond' && placeOf() !== 'forest'; }   // where he fell asleep, since the new day may start somewhere else
  function stepSleep(c) {
    if (!SLEEP.start) return;
    var e = performance.now() / 1000 - SLEEP.start, a = e < 1.2 ? 0 : e < 2.6 ? (e - 1.2) / 1.4 : e < 6.4 ? 1 : Math.max(0, 1 - (e - 6.4) / 1.6);
    if (e >= 2.6 && !SLEEP.done) {
      SLEEP.done = true; release(); endDay();
      // while it's dark: Kreos is already gone for the night, ducks are inside, light is set
      KW.mode = 'away'; KW.leaving = false; KW.side = EXIT; KW.at = EXIT; KW.off = 1; KW.a = angleTo(EXIT.x, EXIT.y); KW.goal = KW.a;
      DN.inside = true; DN.start = -99; DK.start = -99; LT.v = S.time || 0;
    }
    if (a > 0) { c.fillStyle = 'rgba(10,12,35,' + a.toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    // outdoors the fireflies stay a while against the dark, then fade out before morning (none indoors)
    var fa = e < 3.4 ? 1 : Math.max(0, 1 - (e - 3.4) / 2.4); if (fa > 0 && !prefs.reducedMotion && !SLEEP.indoors) fireflies(c, performance.now() / 1000, SLEEP.ff, fa);
    if (e > 8) SLEEP.start = 0;
  }
  $('next-day').addEventListener('click', goToSleep);

  // ---------- the clock ----------
  // A day runs dawn → day → dusk → night in about 3 minutes if the player does nothing.
  // Each job moves the clock on an hour. The clock stops while the game is hidden or a
  // message is open, so nothing happens while the player is away.
  var DAY_SECONDS = 180, HOUR = 1 / 24, clockLast = performance.now(), clockSaved = 0, clockText = '';
  function clockLabel(tm) { var h = Math.floor(5 + tm * 24) % 24; return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
  function phaseName(tm) { var s = sun(); return tm < s.rise - 0.04 ? 'Night' : tm < s.rise + 0.03 ? 'Dawn' : tm < s.set - 0.04 ? 'Day' : tm < s.set + 0.05 ? 'Dusk' : 'Night'; }
  var lastPct = -1;
  // news from the pond only pops up while Kreos is at the pond. Away from it, the news waits, and the latest of it
  // is shown when he gets back (it's in the journal either way)
  var AWAY_NEWS = [];
  function pondNews(msg) { if (placeOf() === 'pond') return toast(msg); AWAY_NEWS.push(msg); if (AWAY_NEWS.length > 3) AWAY_NEWS.shift(); }
  function backAtPond() { if (!AWAY_NEWS.length) return; var m = AWAY_NEWS.slice(-2).join(' '); AWAY_NEWS = []; setTimeout(function () { toast('While Kreos was away: ' + m); }, 900); }
  function advance(dt) {
    var news = M.flow(S, dt);
    if (news.length) { pondNews(news.join(' ')); save(); render(); }
    else if (S.flags.filling && Math.floor(S.pond.water / 5) !== lastPct) { lastPct = Math.floor(S.pond.water / 5); render(); }
    S.time = (S.time || 0) + dt;
    if (S.time >= 1) {
      S.time = 0.999; var dreaming = S.cave.dream; endDay();
      if (dreaming) { LOOT = null; hkReset(); tab = tabsAt()[0]; save(); render('tab-' + tab); toast('The sun came up, and Kreos woke from his dream.'); }
    }
    var closed = null;   // closing time: the stallholders walk off, then Kreos goes home
    if (placeOf() === 'shops' && !M.marketOpen(S) && M.townOpen(S)) closed = M.closeMarket(S);
    if (placeOf() === 'market' && !M.marketOpen(S) && M.townOpen(S)) {
      if (prefs.reducedMotion || CLOSE.done) { closed = M.closeMarket(S); CLOSE.at = 0; CLOSE.done = false; }
      else if (!CLOSE.at) CLOSE.at = performance.now() / 1000;
    }
    if (closed) { toast(closed); MAP.open = false; tab = tabsAt()[0]; save(); render('tab-' + tab); }
  }
  var VIS = { here: null, at: -99, out: -99, last: null };
  function shownVisitor() { if (isNight(S.time || 0) || INTRO.on) return null; var v = Object.assign({}, S, { today: SV().today }); return M.visitor(v); }
  // time goes slower in the Imagination Realm: in the egg's dream, and in the cave as a warrior or a magician
  var SLOW = 6, DREAMSLOW = 40;   // a whole night's adventure fits in what's left of the day
  function slowBy() { return S.cave.dream ? DREAMSLOW : M.makeBelieve(S) ? SLOW : 1; }
  function tickClock(nowMs) {
    var dt = Math.min(0.25, (nowMs - clockLast) / 1000); clockLast = nowMs;
    var night = (S.time || 0) >= kreosHome() - 0.02 && !SLEEP.start && !S.cave.dream && !DREAM; if ($('next-day').hidden === night) $('next-day').hidden = !night;
    if (!document.hidden && $('dialog').hidden && $('hero').hidden && !SLEEP.start && !DREAM) {
      if (!(GJ && /^(cleanJunk|bringIn)$/.test(GJ.name))) advance(dt / DAY_SECONDS / slowBy());   // each trip in or out of the garage has its own set time, so the whole clear-out fits in a day
      if (nowMs - clockSaved > 10000) { clockSaved = nowMs; save(); }
    }
    maybeFishTalk(); maybeSeasonTalk();
    // 7 PM: the visitor heads home. A help Kreos hasn't finished is called off and nothing is traded.
    if ((S.time || 0) >= M.visitorLeaves(S)) for (var qi = JQ.length - 1; qi >= 0; qi--) if (JQ[qi].name === 'helpVisitor' && JQ[qi].undo && !JQ[qi].finished) {
      var gone = JQ.splice(qi, 1)[0]; M.undoHelp(S, gone.undo); pondNews('It’s getting late, so the visitor headed home before Kreos could help.');
      if (qi === 0) { KW.job = null; LS = null; if (JQ.length) kreosGo(JQ[0].name, JQ[0].args); else { reveal(null); KW.mode = 'idle'; KW.until = performance.now() / 1000 + 0.5; } }
      save(); render();
    }
    var sv = shownVisitor(), vNow = !!sv; if (vNow !== VIS.here) { var first = VIS.here === null; VIS.here = vNow;
      if (vNow) { VIS.last = sv.friend.id; if (!first) { VIS.at = performance.now() / 1000; if (placeOf() === 'pond') toast(sv.friend.name + ' is walking over: “' + sv.greet + '”'); } }
      else if (!first && VIS.last) VIS.out = performance.now() / 1000;
      render(); }
    // the visitor changed while one was here (Efikas went off to swim in the pond): the next friend walks over
    else if (sv && VIS.here && VIS.last && sv.friend.id !== VIS.last) { VIS.last = sv.friend.id; VIS.at = performance.now() / 1000; if (placeOf() === 'pond') toast(sv.friend.name + ' is walking over for a visit instead.'); render(); }
    var txt = clockLabel(S.time);
    if (txt !== clockText) { clockText = txt; $('r-time').textContent = txt; $('r-time').setAttribute('aria-label', phaseName(S.time) + ', ' + txt); }
  }
  document.addEventListener('visibilitychange', function () { clockLast = performance.now(); if (document.hidden) save(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('dialog').hidden) { var b = $('dialog-actions').querySelector('button'); b && b.click(); }
  });

  // ---------- debug: jump to a season ----------
  // Press "/" (outside a text box), type a season name or a day of the year (1-365) and press Enter. For testing seasonal content.
  // Or the name of any game object to get it free: "lantern", "eggs 20", "coins 500", "map", "solar", "rug". "items" lists them all.
  var dbg = document.createElement('form'); dbg.className = 'debug-box'; dbg.hidden = true;
  dbg.innerHTML = '<label for="debug-input">Debug</label><input id="debug-input" autocomplete="off" spellcheck="false" placeholder="a season, a day, snow, or a thing like lantern or fantasy coins 50 (items lists them)">';
  document.body.appendChild(dbg);
  var dbgIn = dbg.querySelector('input');
  function debugBox(open) { dbg.hidden = !open; if (open) { dbgIn.value = ''; dbgIn.focus(); } }
  document.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === '/' && DEBUG && !typing && dbg.hidden) { e.preventDefault(); debugBox(true); }
  });
  dbgIn.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); debugBox(false); } });
  dbg.addEventListener('submit', function (e) {
    e.preventDefault();
    var r = M.debugJump(S, dbgIn.value);
    toast(r.msg);
    if (r.ok) { SLEEP.start = 0; release(); clockText = ''; save(); render(); debugBox(false); }
    else dbgIn.select();
  });

  // ---------- music ----------
  // Off until the player turns it on. Browsers only allow sound after a tap, so a
  // remembered "on" waits for the first tap anywhere before it starts.
  var audio = $('music'), mbtn = $('music-btn');
  audio.volume = 0.5;
  // a small playlist: when one song ends, the next one starts, round and round
  var SONGS = [
    { file: 'music/spring-breeze.mp3', name: 'Spring Breeze' },
    { file: 'music/spring-breeze-2.mp3', name: 'Morning Mist' },
    { file: 'music/spring-breeze-3.mp3', name: 'Lily Pad Shuffle' },
    { file: 'music/dragonfly-drift.mp3', name: 'Dragonfly Drift' },
    { file: 'music/duck-pond-stroll.mp3', name: 'Duck Pond Stroll' },
    { file: 'music/firefly-lullaby.mp3', name: 'Firefly Lullaby' }
  ], song = 0;
  audio.loop = false;
  // The music is diegetic (design section 55): it always comes from something in the place that plays it. The record
  // player by the pond, the house's record player (bought at home goods), the boombox found in the garage, and the DJ
  // at the market. Each plays its own song. Where nothing plays music (the house before the record player, the garage
  // before the boombox, the market once the DJ packs up, the woods, the cave), it is quiet.
  function musicSpot() {
    var p = placeOf();
    if (p === 'home') return S.house.placed.records && !isNight(S.time || 0) ? 'home' : null;
    if (p === 'garage') return M.hasBoombox(S) ? 'garage' : null;
    if (p === 'market') return marketLit() ? null : 'market';
    return SONG_START[p] !== undefined ? p : null;
  }
  // why it's quiet here, for when the music button is pressed
  function whyQuiet() {
    var p = placeOf();
    if (p === 'forest') return 'There’s no music in the woods, just ' + (/Dusk|Night/.test(phaseName(S.time || 0)) ? 'the crickets, an owl' : 'the birds') + ' and the wind. The music comes back when Kreos heads out.';
    if (p === 'village') return S.realm && S.realm.map === 'wastes' ? S.realm.beaten.wastesboss ? 'Somewhere far above, a lute is playing.' + (M.played(S.realm, 'meadow') ? ' And from the meadow, a drum.' : '') + (M.played(S.realm, 'dustflats') ? ' And over the flats, a tambourine.' : '') + (M.played(S.realm, 'stumpwood') ? ' And in the wood, a flute.' : '') + (M.played(S.realm, 'threadbare') ? ' And from the hill, a horn.' : '') : 'There’s no music out here. Only the wind.' : 'A faraway flute plays. It’s hard to tell from where.';
    if (p === 'cave') return 'There’s no music in the cave. The music comes back when Kreos heads out.';
    if (p === 'home') return isNight(S.time || 0) ? 'Kreos is asleep, so the record player is off until morning.' : 'There’s nothing to play music on in the house yet. The home goods stall at the market sells a record player.';
    if (p === 'garage') return 'Nothing in the garage plays music yet. Keep clearing out the junk.';
    if (p === 'market') return 'DJ Efikas has packed up for the night, so the market is quiet.';
    return 'There’s nothing playing music here.';
  }
  var HEARD = false, SYNCED = 0;
  function quietHere() { return !musicSpot(); }
  function cue(i) { if (song === i && audio.getAttribute('src') === SONGS[i].file) return; song = i; audio.src = SONGS[i].file; }
  // after a move, a new record, or a new day: the right song for this place, playing or paused
  function syncMusic() {
    var sp = musicSpot(); if (sp) cue(prefs.songs[sp]);
    rainSound(); natureSound(); realmSound();
    if (!HEARD) return;   // browsers only play sound after the first tap
    if (!prefs.music || quietHere()) { if (!audio.paused) audio.pause(); }
    else if (audio.paused) startMusic();
  }
  // Rain you can hear: soft noise from the Web Audio API on rainy days, loud outdoors, muffled indoors, none in
  // the cave. It goes with the music button, so turning the music off turns everything quiet.
  var RAINS = null, RAIN_AT = { pond: 1, market: 1, forest: 1, shops: 1, garden: 1, home: 0.3, garage: 0.3 };
  function rainSound() {
    var lvl = HEARD && prefs.music && rainingOut() ? RAIN_AT[placeOf()] || 0 : 0;
    if (!RAINS && !lvl) return;
    if (!RAINS) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = new AC(), len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len; i++) {   // pink-ish noise, with now and then a louder drop
        var w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18 + (Math.random() < 0.0004 ? (Math.random() - 0.5) * 0.9 : 0);
      }
      var src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
      var g = ac.createGain(); g.gain.value = 0;
      src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(ac.destination); src.start();
      RAINS = { ac: ac, lp: lp, g: g };
    }
    var now = RAINS.ac.currentTime;
    if (lvl && RAINS.ac.state === 'suspended') RAINS.ac.resume();
    RAINS.lp.frequency.setTargetAtTime(lvl < 1 ? 1100 : 5200, now, 0.3);   // through a wall it's a duller patter
    RAINS.g.gain.setTargetAtTime(lvl * 0.22, now, 0.6);
  }
  // The woods have no music, but you can hear them: birds calling in the daytime, crickets and an owl at night,
  // and a soft wind in the trees. Made with the Web Audio API, a little at a time; it goes with the music button too.
  var NATURE = null;
  function natureSound() {
    var on = HEARD && prefs.music && placeOf() === 'forest';
    if (!NATURE && !on) return;
    if (!NATURE) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = new AC(), out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
      var len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), b = 0;
      for (var i = 0; i < len; i++) { b = 0.995 * b + (Math.random() * 2 - 1) * 0.05; d[i] = b; }   // brown-ish noise: wind
      var wind = ac.createBufferSource(); wind.buffer = buf; wind.loop = true;
      var wl = ac.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 500; var wg = ac.createGain(); wg.gain.value = 0.5;
      wind.connect(wl); wl.connect(wg); wg.connect(out); wind.start();
      NATURE = { ac: ac, out: out, wg: wg, next: { bird: 0, cricket: 0, cricket2: 0, owl: 0 }, timer: 0 };
    }
    var N = NATURE, ac = N.ac, now = ac.currentTime;
    if (on && ac.state === 'suspended') ac.resume();
    N.out.gain.setTargetAtTime(on ? 0.5 : 0, now, 0.5);
    if (on && !N.timer) N.timer = setInterval(natureTick, 250);
    if (!on && N.timer) { clearInterval(N.timer); N.timer = 0; }
  }
  // The Imagination Realm (sound.js): a cheerful flute, far away; only the wind in the wastelands; the storm, the closer Kreos gets;
  // and once the storm is gone, the lute at the top of the tower. It all goes with the music button, battle sounds too
  var RS = null;
  function realmAudio() {
    if (!HEARD || !prefs.music || !window.PondSound) return null; if (RS) { if (RS.ac.state === 'suspended') RS.ac.resume(); return RS; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; var ac = new AC(), all = ac.createDynamicsCompressor(), lay = function (v, wet) { var g = ac.createGain(); g.gain.value = v; g.connect(all); if (wet) { var d = ac.createDelay(1), b = ac.createGain(), l = ac.createBiquadFilter(); d.delayTime.value = 0.31; b.gain.value = 0.38; l.type = 'lowpass'; l.frequency.value = 1800; g.connect(d); d.connect(l); l.connect(b); b.connect(d); b.connect(all); } return g; };
    all.connect(ac.destination); RS = { ac: ac, fx: lay(0.8), flute: lay(0, true), lute: lay(0, true), meadow: lay(0), dustflats: lay(0), stumpwood: lay(0, true), threadbare: lay(0, true), windy: lay(1), next: { flute: 0, lute: 0 }, timer: 0 }; RS.snd = window.PondSound(ac, RS.fx); return RS;
  }
  function realmMix() {   // how loud everything is where Kreos stands
    var Z = { flute: 0, lute: 0, wind: 0, storm: 0, band: 0, parts: {} }; if (!HEARD || !prefs.music || placeOf() !== 'village' || !S.realm || OVER) return Z; var R = S.realm, x = RW.x || R.x, y = RW.y || R.y, fight = !!R.foe;
    if (R.map !== 'wastes') { Z.flute = (R.map === 'world' || R.map === 'castle' || R.map === 'stargate' || R.map === 'farside' ? 0.5 : R.map === 'heights' ? 0.3 : 0.16) * (fight || CUT ? 0.35 : 1); return Z; }   // fainter underground
    var W0 = M.WASTE, gone = !!R.beaten.wastesboss, ds = Math.max(0, Math.hypot(x - W0.storm[0], y - W0.storm[1]) - W0.storm[2]), dt = Math.hypot(x - W0.tower[0] - 0.5, y - W0.tower[1] - 1); Z.storm = gone ? 0 : Math.max(0, 1 - ds / 26); Z.wind = (0.42 + 0.5 * Z.storm) * (fight ? 0.6 : 1); if (gone) { Z.lute = Math.pow(Math.max(0, 1 - Math.max(0, dt - 3) / 34), 1.6) * 0.9; Z.wind *= 1 - 0.75 * Z.lute; } var sk = M.songHere(S); rmap().things.forEach(function (q) {   // the closest player is the loudest, and the others can be heard from far away: the band comes together
      if (q.type !== 'string' || !M.played(R, q.region)) return; var sd = Math.hypot(x - q.x, y - q.y), v = (sk === q.region ? Math.max(0.4, 1 - sd / 34) : sk ? 0.26 : Math.max(0, 0.3 - sd / 120)) * (fight ? 0.6 : 1); Z.parts[q.region] = v; Z.band = Math.max(Z.band, v); }); if (sk) Z.wind *= 0.25; return Z;
  }
  function realmSound() {
    var Z = realmMix(), on = Z.flute + Z.wind + Z.lute + Z.band > 0; if (!RS && !on) return; var R = RS || realmAudio(); if (!R) return; if (on && R.ac.state === 'suspended') R.ac.resume();
    if (on && !R.timer) R.timer = setInterval(realmTick, 300); realmTick();
  }
  function realmTick() {
    var R = RS, Z = realmMix(), t = R.ac.currentTime; ['flute', 'lute'].forEach(function (k) { R[k].gain.setTargetAtTime(Z[k], t, k === 'flute' && !Z[k] ? 0.25 : 0.7); if (Z[k] > 0.01 && t > R.next[k]) R.next[k] = t + 0.1 + R.snd[k](t + 0.1, R[k]) + (k === 'flute' ? 3.5 + Math.random() * 5 : 2.6); });
    M.BAND_READY.forEach(function (k) { R[k].gain.setTargetAtTime(BANDUI ? 0 : (Z.parts[k] || 0) * 0.8, t, 0.5); }); if (Z.band > 0.01 && !BANDUI) { if (!BEAT.t0 || BEAT.next < t) { BEAT.next = Math.max(t + 0.05, BEAT.next || 0); if (!BEAT.t0) BEAT.t0 = BEAT.next; } while (BEAT.next < t + 0.7) { BEAT.log.push([BEAT.next, BEAT.bar]); if (BEAT.log.length > 4) BEAT.log.shift(); M.BAND_READY.forEach(function (k) { if (Z.parts[k] > 0.01) playBar(k, S.realm.band[k].part, BEAT.next, R[k], BEAT.bar); }); BEAT.bar++; BEAT.next += 8 * STEP; } }
    if (Z.wind && !R.wind) R.wind = R.snd.wind(R.windy); if (R.wind) R.wind.set(Z.wind, Z.storm); if (!(Z.flute + Z.wind + Z.lute + Z.band)) { clearInterval(R.timer); R.timer = 0; }
  }
  // the band. A bar is 8 steps; each row of a part is one number with a bit for each step (see BAND in model.js)
  var STEP = 0.25, BEAT = { t0: 0, next: 0, log: [], bar: 0 };
  function stepsOf(k) { return M.BAND[k].steps || 8; }
  function noteLen(part, r, i, n, max) { var L = 1; while (L < (max || 3) && !part.some(function (v) { return v >> (i + L) % n & 1; })) L++; return L * STEP * 0.92; }   // a tune holds each note until the next one comes, up to a point
  function voice(k, r, at, vol, to, len) { RS.snd[M.BAND[k].voice || M.BAND[k].tool](r, at, vol, to, len); }
  function playBar(k, part, at, to, bar) { var n = stepsOf(k), off = n > 8 ? (bar % (n / 8)) * 8 : 0; for (var i = 0; i < 8; i++) part.forEach(function (row, r) { if (row >> (i + off) & 1) voice(k, r, at + i * STEP, 1, to, M.BAND[k].tune ? noteLen(part, r, i + off, n, M.BAND[k].hold) : 0); }); }
  function beatNow(k) {   // which rows sound right now, for the drumsticks. With the sound off, the beat goes on all the same
    var P = S.realm.band[k] && S.realm.band[k].part, n = stepsOf(k); if (!P || prefs.reducedMotion) return 0; var u; if (RS && RS.timer && prefs.music && BEAT.log.length) { var t = RS.ac.currentTime, L = BEAT.log.filter(function (q) { return q[0] <= t; }).pop(); u = L ? (t - L[0]) / STEP : -1; if (u >= 8) u = -1; if (u >= 0 && n > 8) u += (L[1] % (n / 8)) * 8; } else u = performance.now() / 1000 / STEP % n;
    if (u < 0 || u >= n || u % 1 > 0.45) return 0; var i = Math.floor(u); if (k !== 'meadow') return P.some(function (v) { return v >> i & 1; }) ? 1 : 0; return (P[0] >> i & 1 ? 1 : 0) | (P[1] >> i & 1 || P[2] >> i & 1 ? 2 : 0);
  }
  function fxSound(k, wait, a, b, d) { var R = realmAudio(); if (R && R.snd.fx[k]) R.snd.fx[k](R.ac.currentTime + 0.02 + (wait || 0), a, b, d); }
  function cry(kind, how, wait) { fxSound('cry', wait, kind, M.CREATURES[kind].hp, how); }
  function battleSound(X, wind) {   // what one turn sounds like, timed to the picture
    var gray = S.realm && S.realm.map === 'wastes' && placeOf() === 'village' && !M.songHere(S), mage = S.cave.role === 'magician', strong = X.won || X.strong, hitAt = STRIKE.at + STRIKE.len * 0.5;
    if (X.move === 'attack') { if (X.missed) fxSound('whiff'); else { fxSound(mage ? 'spell' : 'swing'); fxSound(mage ? 'zap' : strong ? 'smash' : 'hit', mage ? 0.3 : 0.2); } } if (X.move === 'summon') { fxSound('friend'); fxSound(strong ? 'smash' : 'hit', 0.42); } if (X.move === 'knights') { fxSound('knights'); fxSound('smash', 0.7); }
    if (X.won) { fxSound('down', 0.4); if (!gray) fxSound('win', 0.85); fxSound('coins', gray ? 1.1 : 2.2); return; }
    if (X.struck && X.foe) cry(X.foe, 1, hitAt - 0.2); if (X.move === 'guard' && !X.took) fxSound('guard', X.struck || X.guarded ? hitAt : 0.05); if (X.took > 0) fxSound(X.struck > 1 ? 'wham' : 'ouch', hitAt); else if (X.struck) fxSound('guard', hitAt); if (wind) fxSound('wind_up', 0.7);
  }
  function natureTick() {
    var N = NATURE, ac = N.ac, t = ac.currentTime, nx = N.next, ph = phaseName(S.time || 0), night = ph === 'Dusk' || ph === 'Night', r = Math.random;   // the crickets start up at dusk
    N.wg.gain.setTargetAtTime(0.35 + 0.25 * Math.sin(t / 5), t, 1);   // gusts come and go
    var tone = function (at, f0, f1, dur, vol, pan, type) {
      var o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(N.out); } else g.connect(N.out);
      o.start(at); o.stop(at + dur + 0.05);
    };
    if (!night) {
      if (t >= nx.bird) {   // a bird calls from somewhere in the trees: a whistle, a trill, or a fee-bee
        var pan = r() * 1.6 - 0.8, k = Math.floor(r() * 3), at = t + 0.05, v = 0.05 + r() * 0.04;
        if (k === 0) { tone(at, 2600, 3500, 0.13, v, pan); tone(at + 0.2, 3500, 2500, 0.16, v, pan); }
        else if (k === 1) for (var i = 0; i < 7; i++) tone(at + i * 0.06, i % 2 ? 4300 : 3800, i % 2 ? 4100 : 3900, 0.045, v * 0.8, pan);
        else { tone(at, 4000, 3900, 0.24, v, pan); tone(at + 0.3, 3400, 3300, 0.28, v, pan); }
        nx.bird = t + 1.5 + r() * 4;
      }
    } else {
      [['cricket', 4400, -0.5, 0.7], ['cricket2', 4700, 0.6, 0.9]].forEach(function (c) {   // crickets chirping, each at its own pace
        if (t < nx[c[0]]) return; for (var j = 0; j < 3; j++) tone(t + 0.05 + j * 0.045, c[1], c[1], 0.025, 0.018, c[2]);
        nx[c[0]] = t + c[3] * (0.85 + r() * 0.3);
      });
      if (t >= nx.owl) {   // an owl: hoo, hoo-hoo
        if (nx.owl) { var op = r() * 1.2 - 0.6; tone(t + 0.1, 400, 370, 0.4, 0.06, op); tone(t + 0.7, 410, 380, 0.18, 0.05, op); tone(t + 0.95, 400, 360, 0.32, 0.055, op); }
        nx.owl = t + 7 + r() * 9;
      }
    }
  }
  function pickSong(i, announce) {
    var sp = musicSpot(); if (sp) { prefs.songs[sp] = i; savePrefs(); }
    cue(i); audio.currentTime = 0;
    if (!prefs.music) { prefs.music = true; savePrefs(); showMusic(true); }
    if (!quietHere()) startMusic();
    if (announce) toast('Now playing: ' + SONGS[i].name);
  }
  function nextSong(announce) { pickSong((song + 1) % SONGS.length, announce); }
  audio.addEventListener('ended', function () { nextSong(false); });
  function toggleMusic() {
    prefs.music = !prefs.music; savePrefs(); showMusic(prefs.music);
    if (!prefs.music) { realmSound(); return audio.pause(); } if (placeOf() === 'village') realmSound();
    if (quietHere()) return toast(whyQuiet() + (placeOf() === 'village' ? '' : ' The music is on for when there is.'));
    syncMusic(); toast('Now playing: ' + SONGS[song].name);
  }
  function showMusic(on) { mbtn.setAttribute('aria-pressed', on ? 'true' : 'false'); mbtn.setAttribute('aria-label', on ? 'Music on. Tap to turn off.' : 'Music off. Tap to turn on.'); }
  function startMusic() {
    var p = audio.play();
    if (p && p.catch) p.catch(function (e) { if (e && e.name === 'AbortError') return; prefs.music = false; showMusic(false); toast('The music could not start in this browser.'); });
  }
  // the record list, from the house's record player, the garage boombox or the market DJ
  function songPicker(title, text) {
    var on = prefs.music && !audio.paused;
    dialog(title, text, SONGS.map(function (S2, i) { return { label: (on && i === song ? '♪ ' : '') + S2.name, go: on && i === song, run: function () { pickSong(i, true); } }; })
      .concat(on ? [{ label: 'Stop the music', run: function () { toggleMusic(); } }] : [{ label: 'Not now' }]));
  }
  mbtn.addEventListener('click', toggleMusic);
  function firstTap() {
    document.removeEventListener('pointerdown', firstTap, true); HEARD = true;
    syncMusic();
  }
  document.addEventListener('pointerdown', firstTap, true);

  // ---------- the scene ----------
  var cv = $('scene'), cx = cv.getContext('2d'), W = 800, H = 560;
  var POND = { x: 410, y: 300, rx: 250, ry: 140 };
  // ---- the seasonal look (design sections 30 to 32): the model says how far each season has come
  // in (LOOK); here that becomes colours, snow, leaves, ice and weather on screen.
  var LOOK = null;
  function seasonParams(L) {
    var w = L ? L.w : { summer: 0, fall: 0, winter: 0 };
    return { dh: -12 * w.summer - 40 * w.fall - 46 * w.winter, sat: 1 - 0.06 * w.summer - 0.1 * w.fall - 0.55 * w.winter, lit: 0.02 * w.summer - 0.04 * w.winter, snow: L ? L.snow : 0 };
  }
  function lookKey(L) { if (!L) return ''; var q = function (v) { return Math.round(v * 20); }; return [q(L.w.summer), q(L.w.fall), q(L.w.winter), q(L.snow)].join('.'); }
  // repaint only the green parts of the cached land (grass, leaves, the vegetable bed), so the path,
  // fence and duck house keep their colours; snow settles on the grass
  function recolor(cv2, L, sc0, ox, oy) {   // (sc0, ox, oy: for a piece of a bigger picture, so the snow lines up across the pieces)
    var P = seasonParams(L); if (!P.dh && P.sat === 1 && !P.lit && !P.snow) return;
    var c = cv2.getContext('2d'), im = c.getImageData(0, 0, cv2.width, cv2.height), a = im.data, sc = sc0 || cv2.width / W;
    for (var i = 0; i < a.length; i += 4) {
      var r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
      if (d < 0.05 || mx !== gg && !(mx === r && gg > b && r - gg < 0.12)) continue;
      var h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; h *= 60; if (h < 0) h += 360;
      if (h < 48 || h > 178) continue;
      var wt = h < 66 ? (h - 48) / 18 : h > 160 ? (178 - h) / 18 : 1;
      var l = (mx + mn) / 2, s = d / (1 - Math.abs(2 * l - 1));
      h += P.dh * wt; s = Math.min(1, s * (1 + (P.sat - 1) * wt)); l = Math.min(1, l + P.lit * wt);
      var C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs((h / 60) % 2 - 1)), m0 = l - C / 2, hh = ((h % 360) + 360) % 360, R, G, Bb;
      if (hh < 60) { R = C; G = X; Bb = 0; } else if (hh < 120) { R = X; G = C; Bb = 0; } else if (hh < 180) { R = 0; G = C; Bb = X; } else { R = 0; G = X; Bb = C; }
      R = (R + m0) * 255; G = (G + m0) * 255; Bb = (Bb + m0) * 255;
      if (P.snow) {
        var px = (i / 4) % cv2.width / sc + (ox || 0), py = Math.floor(i / 4 / cv2.width) / sc + (oy || 0);
        var n = 0.5 + 0.22 * Math.sin(px * 0.011 + Math.sin(py * 0.019) * 2.2) + 0.16 * Math.sin(py * 0.023 + px * 0.006 + 1.3) + 0.12 * Math.sin((px - py) * 0.031 + 0.7);
        var cover = Math.max(0, Math.min(1, (P.snow * 1.25 - n) / 0.06 + 0.5)) * wt;
        if (cover > 0) { var sh = 236 + 16 * Math.max(0, Math.min(1, (n - 0.3) * 1.6)); R += (sh - 6 - R) * cover; G += (sh - 2 - G) * cover; Bb += (Math.min(255, sh + 6) - Bb) * cover; }
      }
      a[i] = R; a[i + 1] = G; a[i + 2] = Bb;
    }
    c.putImageData(im, 0, 0);
  }
  // mix two #rrggbb colours
  function mix(a, b, k) { if (k <= 0) return a; var p = function (h, i) { return parseInt(h.slice(i, i + 2), 16); }; var o = '#'; for (var i = 1; i < 7; i += 2) { var v = Math.round(p(a, i) + (p(b, i) - p(a, i)) * Math.min(1, k)); o += (v < 16 ? '0' : '') + v.toString(16); } return o; }
  var AUTUMN = ['#b8452a', '#d0702a', '#e0a038', '#ecc24a'];
  // fallen leaves on the grass and floating on the pond: fixed spots, so they don't jump around
  var LEAFSPOTS = (function () { var seed = 11, out = [], fl = []; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    while (out.length < 70) { var x = 20 + rnd() * 760, y = 70 + rnd() * 480, e = Math.pow((x - POND.x) / (POND.rx + 40), 2) + Math.pow((y - POND.y) / (POND.ry + 34), 2); if (e > 1 && !(y > 500 && x > 380 && x < 620)) out.push({ x: x, y: y, r: rnd() * 6.3, c: Math.floor(rnd() * 4), o: rnd() }); }
    while (fl.length < 14) { var a = rnd() * 6.3, k = Math.sqrt(rnd()) * 0.8; fl.push({ a: a, k: k, r: rnd() * 6.3, c: Math.floor(rnd() * 4), o: rnd() }); }
    return { ground: out, water: fl }; })();
  function groundLeaves(c) {
    var n = Math.round(LEAFSPOTS.ground.length * LOOK.fallen * (1 - LOOK.snow * 0.9)); if (!n) return;
    LEAFSPOTS.ground.slice(0, n).forEach(function (p) { mulberryLeaf(c, p.x, p.y, 6.5, p.r, AUTUMN[p.c], 'rgba(90,40,10,.35)'); });
  }
  function seasonWater(c, t, on) {
    if (!LOOK) return;
    var w = LOOK.w, lv = 0.9 + 0.1 * shownWater() / 100;
    c.save(); shorePath(c, lv, POND.y + 4, 0); c.clip();
    if (w.winter > 0) { c.fillStyle = 'rgba(200,214,228,' + (0.22 * w.winter).toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    if (w.summer > 0) { c.fillStyle = 'rgba(110,150,50,' + (0.1 * w.summer).toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    if (w.fall > 0) { c.fillStyle = 'rgba(120,85,40,' + (0.1 * w.fall).toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    var nf = V.today.skimmed ? 0 : Math.round(LEAFSPOTS.water.length * LOOK.floating);
    LEAFSPOTS.water.slice(0, nf).forEach(function (p, i) { var a = p.a + (prefs.reducedMotion ? 0 : t * 0.01 * (i % 2 ? 1 : -1)); mulberryLeaf(c, POND.x + Math.cos(a) * POND.rx * p.k, POND.y + Math.sin(a) * POND.ry * p.k, 7, p.r + (prefs.reducedMotion ? 0 : Math.sin(t * 0.5 + i) * 0.2), AUTUMN[p.c], 'rgba(90,40,10,.3)'); });
    // ice grows from the banks inward over cold nights (see iceCover); the running aerator keeps a hole open once the ice reaches it
    var ic = M.iceCover(S);
    if (ic > 0) {
      var inner = lv * (1 - ic), sn = V.today.cleared ? 0 : LOOK.snow;
      c.beginPath(); shorePath(c, lv + 0.02, POND.y + 4, 0);
      if (inner > 0.02) shorePathInto(c, inner, POND.y + 4);   // leave open water in the middle
      var hole = V.today.aerated && ic > 0.42, hk = hole ? holeGrowth() : 0; if (hole) holePath(c, hk);
      var ig = c.createLinearGradient(0, POND.y - POND.ry, 0, POND.y + POND.ry); ig.addColorStop(0, sn > 0.3 ? 'rgba(246,250,253,.94)' : 'rgba(236,245,252,.9)'); ig.addColorStop(1, sn > 0.3 ? 'rgba(222,235,245,.92)' : 'rgba(196,220,238,.88)');
      c.fillStyle = ig; c.fill('evenodd');
      if (inner > 0.02) {   // the thin, glassy inner edge of the ice
        c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); shorePathInto(c, inner, POND.y + 4); c.stroke();
        c.strokeStyle = 'rgba(200,225,240,.5)'; c.lineWidth = 6; c.beginPath(); shorePathInto(c, inner * 1.04, POND.y + 4); c.stroke();
      }
      if (ic > 0.6) {   // cracks only on the ice itself, not over open water or the aerator's hole
        c.save(); c.beginPath(); shorePath(c, lv + 0.02, POND.y + 4, 0); if (inner > 0.02) shorePathInto(c, inner, POND.y + 4); if (hole) holePath(c, hk * 1.08); c.clip('evenodd');
        c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.2;
        [[-150, -40, -60, 10, 20, -20], [40, 50, 120, 20, 180, 60], [-80, 70, 0, 40, 60, 90], [120, -70, 60, -30, -10, -60]].forEach(function (k) { c.beginPath(); c.moveTo(POND.x + k[0], POND.y + k[1]); c.lineTo(POND.x + k[2], POND.y + k[3]); c.lineTo(POND.x + k[4], POND.y + k[5]); c.stroke(); });
        c.restore();
      }
      if (hole) {   // a slushy white rim, a thinner glassy edge, and a few chunks of broken ice bobbing in the open water
        c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 3; c.beginPath(); holePath(c, hk); c.stroke();
        c.strokeStyle = 'rgba(190,220,240,.55)'; c.lineWidth = 5; c.beginPath(); holePath(c, hk * 1.12); c.stroke();
        c.fillStyle = 'rgba(232,244,252,.9)'; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1;
        [[-17, -4, 5, 0.4], [14, 6, 4, 2.1], [-4, 9, 3, 1.2]].forEach(function (k, n) {
          if (hk < 0.5 && n) return;   // a small new hole has room for one chunk
          var bx = AER.x + k[0] * hk + (prefs.reducedMotion ? 0 : Math.sin(t * 0.7 + n * 2) * 1.5), by = AER.y + 8 + k[1] * hk + (prefs.reducedMotion ? 0 : Math.cos(t * 0.6 + n) * 1);
          c.beginPath(); for (var q = 0; q < 5; q++) { var qa = k[3] + q / 5 * Math.PI * 2, qr = k[2] * (0.7 + ((q * 7 + n * 3) % 5) / 8); c.lineTo(bx + Math.cos(qa) * qr, by + Math.sin(qa) * qr * 0.6); } c.closePath(); c.fill(); c.stroke();
        });
      }
    }
    c.restore();
    // ice across the stream mouth, so the stream's ice and the pond's ice meet without a gap
    var fz = streamFrozen(), pts = stream();
    if (fz > 0) {   // ice across the stream mouth too, so stream ice and pond ice meet without a gap
      var mo2 = pts[pts.length - 1], mg = c.createRadialGradient(mo2.x - 6, mo2.y, 4, mo2.x - 6, mo2.y, 40);
      var ic2 = LOOK.snow > 0.3 ? '244,249,253' : '214,234,248';
      mg.addColorStop(0, 'rgba(' + ic2 + ',' + (0.92 * fz).toFixed(3) + ')'); mg.addColorStop(0.7, 'rgba(' + ic2 + ',' + (0.85 * fz).toFixed(3) + ')'); mg.addColorStop(1, 'rgba(' + ic2 + ',0)');
      c.fillStyle = mg; c.beginPath(); c.ellipse(mo2.x - 4, mo2.y, 42, 26, 0, 0, Math.PI * 2); c.fill();
    }
    drawSkated(c);   // old skate lines in the ice, until snow covers them
  }
  // rain and heat haze over the whole scene, on those days
  function weatherFx(c, t) {
    var wx = M.weather(S); if (!wx || isNight(S.time || 0)) return;
    if (wx.id === 'rain') {
      c.fillStyle = 'rgba(70,90,120,.12)'; c.fillRect(0, 0, W, H);
      if (prefs.reducedMotion) return;
      c.strokeStyle = 'rgba(220,235,250,.55)'; c.lineWidth = 1.2; c.beginPath();
      for (var i = 0; i < 90; i++) { var x = (i * 97 + t * 60) % (W + 60) - 30, y = (i * 53 + t * 420) % (H + 40) - 20; c.moveTo(x, y); c.lineTo(x - 5, y + 16); }
      c.stroke();
    } else if (wx.id === 'snow') {
      c.fillStyle = 'rgba(150,165,185,.12)'; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(255,255,255,.9)';
      for (var f = 0; f < 120; f++) {   // flakes drift down and sway; with reduced motion they hang still
        var sp = 18 + (f % 5) * 6, fx = (f * 131 + (prefs.reducedMotion ? 0 : Math.sin(t * 0.8 + f) * 12 + t * 8)) % W, fy = (f * 71 + (prefs.reducedMotion ? 0 : t * sp)) % H, fr = 1.2 + (f % 3) * 0.7;
        c.beginPath(); c.arc(fx, fy, fr, 0, 7); c.fill();
      }
    } else if (wx.id === 'hot') {
      c.fillStyle = 'rgba(255,190,80,.08)'; c.fillRect(0, 0, W, H);
      if (prefs.reducedMotion) return;
      c.strokeStyle = 'rgba(255,250,235,.16)'; c.lineWidth = 2;
      for (var j = 0; j < 6; j++) { var yy = 140 + j * 60; c.beginPath(); for (var xx = 0; xx <= W; xx += 20) c.lineTo(xx, yy + Math.sin(xx / 40 + t * 2 + j) * 3); c.stroke(); }
    }
  }
  var SPOTS = [
    { id: 'inlet', x: 115, y: 262, r: 55, tab: 'pond', sec: 'sec-restore' },
    { id: 'bank', x: 590, y: 420, r: 55, tab: 'pond', sec: 'sec-restore' },
    { id: 'ducks', x: 120, y: 110, r: 70, tab: 'farm', sec: 'sec-ducks' },
    { id: 'plot', x: 660, y: 100, r: 70, tab: 'feed', sec: 'sec-plot' },
    { id: 'tree0', x: 90, y: 446, r: 50, tab: 'farm', sec: 'sec-trees' },
    { id: 'tree1', x: 260, y: 505, r: 50, tab: 'farm', sec: 'sec-trees' },
    { id: 'tree2', x: 735, y: 324, r: 50, tab: 'farm', sec: 'sec-trees' },
    { id: 'aerator', x: POND.x + 120, y: POND.y - 50, r: 40, tab: 'pond', sec: 'sec-care' },
    { id: 'visitor', x: 470, y: 510, r: 55, tab: 'friends', sec: 'sec-visitor' },
    { id: 'pond', x: POND.x, y: POND.y, r: 200, tab: 'fish', sec: null }
  ];
  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth || 1, px = Math.round(Math.min(w * dpr, Math.max(Math.min(w * dpr, 640), 1600 * SHARP)));
    if (cv.width === px && cv.height === Math.round(px * 0.7)) return; cv.width = px; cv.height = Math.round(px * 0.7);
  }
  // if the picture can't keep up on this computer, draw it with fewer dots (never below 640 across) until it can
  var SHARP = 1, FRAMES = { last: 0, t: [], wait: 0 };
  function keepPace(now) {
    var d = now - FRAMES.last; FRAMES.last = now; if (document.hidden || d > 400) { FRAMES.t = []; return; }
    if (FRAMES.wait > 0) { FRAMES.wait--; return; } FRAMES.t.push(d); if (FRAMES.t.length < 50) return;
    var mid = FRAMES.t.sort(function (a, b) { return a - b; })[25]; FRAMES.t = []; if (mid > 24 && cv.width > 640) { SHARP = Math.max(0.4, cv.width / 1600 * 0.78); FRAMES.wait = 25; resize(); }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('resize', fitTitle);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  // Kreos's bookshelf: short passages from classics that are in the public domain
  var BOOKS = [
    { title: 'Walden', by: 'Henry David Thoreau', year: 1854, text: 'A lake is the landscape’s most beautiful and expressive feature. It is earth’s eye; looking into which the beholder measures the depth of his own nature.' },
    { title: 'The Wind in the Willows', by: 'Kenneth Grahame', year: 1908, text: 'Believe me, my young friend, there is nothing—absolutely nothing—half so much worth doing as simply messing about in boats.' },
    { title: 'The Secret Garden', by: 'Frances Hodgson Burnett', year: 1911, text: 'If you look the right way, you can see that the whole world is a garden.' },
    { title: 'Anne of Green Gables', by: 'L. M. Montgomery', year: 1908, text: 'Isn’t it nice to think that tomorrow is a new day with no mistakes in it yet?' },
    { title: 'Alice’s Adventures in Wonderland', by: 'Lewis Carroll', year: 1865, text: '“Curiouser and curiouser!” cried Alice (she was so much surprised, that for the moment she quite forgot how to speak good English).' },
    { title: 'The Velveteen Rabbit', by: 'Margery Williams', year: 1922, text: '“Real isn’t how you are made,” said the Skin Horse. “It’s a thing that happens to you.”' },
    { title: 'The Wonderful Wizard of Oz', by: 'L. Frank Baum', year: 1900, text: 'No matter how dreary and gray our homes are, we people of flesh and blood would rather live there than in any other country, be it ever so beautiful. There is no place like home.' },
    { title: 'Peter Pan', by: 'J. M. Barrie', year: 1911, text: 'All children, except one, grow up.' }
  ];
  var READING = false, SHELF = null, LAST_BOOK = -1;
  // the full shelf (thousands of passages) loads the first time Kreos takes a book down
  function loadShelf(done) {
    if (SHELF) return done();
    if (window.KREOS_BOOKS) { SHELF = window.KREOS_BOOKS; return done(); }
    var sc = document.createElement('script'); sc.src = 'books.js?v=' + $('ver').textContent;
    sc.onload = function () { SHELF = window.KREOS_BOOKS || []; done(); };
    sc.onerror = function () { SHELF = []; done(); };
    document.head.appendChild(sc);
  }
  // pick a book first, then a passage
  function pickPassage() {
    var shelves = [{ title: null, list: BOOKS }].concat((SHELF || []).map(function (b) { return { title: b.title, by: b.by, year: b.year, list: b.passages }; }));
    // bigger books come up more often (by the square root of their size), so a short book doesn't repeat itself
    var wts = shelves.map(function (sh, k) { return k === LAST_BOOK && shelves.length > 1 ? 0 : Math.sqrt(sh.list.length) * (sh.title ? 1 : 2); }), tot = wts.reduce(function (a, b) { return a + b; }, 0), pick = Math.random() * tot, i = 0;
    while (i < wts.length - 1 && pick >= wts[i]) { pick -= wts[i]; i++; } LAST_BOOK = i;
    var sh = shelves[i], it = sh.list[Math.floor(Math.random() * sh.list.length)];
    return sh.title ? { title: sh.title, by: sh.by, year: sh.year, text: it } : it;
  }
  function openBook(c, x, y, k) {   // an open book held up in front of Kreos
    c.save(); c.translate(x, y); c.scale(k, k);
    c.fillStyle = 'rgba(40,25,10,.2)'; c.beginPath(); c.ellipse(0, 14, 26, 4, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(-26, -14); c.lineTo(0, -10); c.lineTo(26, -14); c.lineTo(28, 12); c.lineTo(0, 16); c.lineTo(-28, 12); c.closePath(); c.fillStyle = '#c8423a'; c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    [-1, 1].forEach(function (sd) {
      c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(sd * 12, -15, sd * 24, -12); c.lineTo(sd * 25, 10); c.quadraticCurveTo(sd * 12, 7, 0, 13); c.closePath(); c.fillStyle = lin(c, 0, 0, sd * 25, 0, '#e8e0cc', '#fbf8f0'); c.fill(); c.strokeStyle = 'rgba(120,100,70,.5)'; c.lineWidth = 0.6; c.stroke();
      c.strokeStyle = 'rgba(80,70,60,.35)'; c.lineWidth = 0.8; for (var ln = 0; ln < 4; ln++) { c.beginPath(); c.moveTo(sd * 4, -6 + ln * 4.5); c.lineTo(sd * 20, -8 + ln * 4.5); c.stroke(); }
    });
    c.restore();
  }
  // Reading is acted out every time: Kreos walks to the bookshelf, takes a book down, walks round to the
  // armchair and sits, and the book opens once he is settled. Closing it, he gets up and walks back.
  var HSPOT = [530, 508], HSHELF = [712, 352], HCHAIR = [640, 480];
  var HK = { x: HSPOT[0], y: HSPOT[1], path: [], phase: 'idle', until: 0, then: null, last: 0, dir: 1, carry: false };
  function hkGo(pts, then) { if (prefs.reducedMotion) { var e = pts[pts.length - 1]; HK.x = e[0]; HK.y = e[1]; HK.phase = 'idle'; return then && then(); } HK.path = pts.slice(); HK.phase = 'walk'; HK.then = then; }
  function hkPause(sec, then) { HK.phase = 'pause'; HK.until = performance.now() / 1000 + (prefs.reducedMotion ? 0 : sec); HK.then = then; }
  function hkReset() { HK.x = HSPOT[0]; HK.y = HSPOT[1]; HK.path = []; HK.phase = 'idle'; HK.then = null; HK.carry = false; HK.box = false; HK.free = false; READING = false; }
  // what Kreos can't walk through in the house: the furniture that's out, as footprints on the floor
  function hkObstacles() {
    var P = S.house.placed, o = [{ r: [78, 358, 304, 462] }];   // the dining table and its chairs
    if (P.plant) o.push({ e: [515, 341, 20, 7] });
    if (P.shelf) o.push({ r: [662, 296, 774, 334] });
    if (P.lamp) o.push({ e: [752, 404, 18, 6] });
    if (P.records) o.push({ r: [552, 326, 670, 352] });
    if (P.chair) o.push({ r: [552, 396, 704, 456] });
    if (M.openRepairs(S).some(function (r) { return r.id === 'roof'; })) o.push({ r: [456, 380, 496, 406] });   // the bucket under the leak
    return o;
  }
  var HBOX = [24, 324, W - 24, H - 12];   // the open floor
  // tap the floor and Kreos walks there, round the furniture; tap a piece of furniture and he stops beside it
  function hkWalk(x, y) {
    var g = placeOf() === 'garage', wd = placeOf() === 'forest'; if ((!g && !wd && placeOf() !== 'home') || isNight(S.time || 0) || SLEEP.start) return;
    if (g && (GJ || GQ.length)) return toast('Kreos is busy. Tap again in a moment.');
    if (READING || HK.carry || (HK.phase !== 'idle' && !HK.free)) return toast('Kreos is busy with a book. Tap again in a moment.');
    if (wd) return woodsWalkTo(x, y);   // (woods coordinates)
    HK.free = true; hkGo(findPath([HK.x, HK.y], [x, y], g ? garageObstacles() : hkObstacles(), g ? GBOX : HBOX), function () { HK.free = false; });
  }
  function hkStep() {
    var now = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, now - HK.last)); HK.last = now;
    if (HK.phase === 'walk') {
      var tg = HK.path[0], dx = tg[0] - HK.x, dy = tg[1] - HK.y, d = Math.hypot(dx, dy), step = (GJ ? 290 : 170) * (placeOf() === 'forest' ? woodsPace(HK.x, HK.y) : 1) * dt;   // brisker when there's a job to do in the garage
      if (Math.abs(dx) > 1) HK.dir = dx < 0 ? -1 : 1;
      if (d <= step) { HK.x = tg[0]; HK.y = tg[1]; HK.path.shift(); if (!HK.path.length) { HK.phase = 'idle'; var f = HK.then; HK.then = null; if (f) f(); } }
      else { HK.x += dx / d * step; HK.y += dy / d * step; }
    } else if (HK.phase === 'pause' && now >= HK.until) { HK.phase = 'idle'; var g = HK.then; HK.then = null; if (g) g(); }
  }
  function hkScale(y) { return 0.95 + Math.max(0, Math.min(1, (y - 350) / (HSPOT[1] - 350))) * 0.35; }
  function homeKreos(c, t) {   // Kreos in the living room, wherever he is on his way
    var k = hkScale(HK.y), walking = HK.phase === 'walk';
    drawKreos(c, HK.x, HK.y, t, k, walking ? { walk: t * 7, flip: HK.dir } : { flip: HK.phase === 'pause' ? 1 : undefined, wave: HK.phase === 'idle' && !READING && !HK.carry && (t % 12) < 1.3 });
    if (READING) openBook(c, HK.x, HK.y - 60 * k, k * 0.95);
    else if (HK.carry) { c.save(); c.translate(HK.x + HK.dir * 22 * k, HK.y - 46 * k); c.rotate(HK.dir * 0.15); c.fillStyle = '#c8423a'; c.fillRect(-6 * k, -8 * k, 12 * k, 16 * k); c.fillStyle = '#fbf8f0'; c.fillRect(-6 * k + 2, -8 * k + 1, 2, 14 * k); c.restore(); }
  }
  function readBook() {
    if (isNight(S.time || 0) || SLEEP.start) return toast('Kreos is asleep. He can read in the morning.');
    if (placeOf() !== 'home') return toast('The books are at home. Open the map and go home first.');
    if ((HK.phase !== 'idle' && !HK.free) || READING) return;
    HK.free = false;
    loadShelf(function () {});   // start loading the shelf while he walks over
    var chair = !!S.house.placed.chair, fromChair = HK.x === HCHAIR[0] && HK.y === HCHAIR[1], atSpot = HK.x === HSPOT[0] && HK.y === HSPOT[1];
    // from wherever he was tapped to, he finds a way round the furniture to the shelf
    hkGo(fromChair ? [[744, 440], HSHELF] : atSpot ? [[540, 362], HSHELF] : findPath([HK.x, HK.y], [540, 362], hkObstacles(), HBOX).concat([HSHELF]), function () {
      hkPause(0.8, function () {
        HK.carry = true;
        hkGo(chair ? [[744, 440], HCHAIR] : [[540, 362], HSPOT], function () { HK.carry = false; READING = true; loadShelf(showPassage); });
      });
    });
  }
  function showPassage() {
    if (placeOf() !== 'home' || isNight(S.time || 0)) return hkReset();
    var B2 = pickPassage(), chair = !!S.house.placed.chair;
    dialog('Kreos reads ' + B2.title, B2.text + '\n\n— ' + B2.by + ', ' + B2.title + ' (' + B2.year + ')', [
      { label: 'Close', run: function () { READING = false; if (chair) hkGo([HSPOT]); } },
      { label: 'Another book', go: true, run: function () { READING = false; setTimeout(readBook, 0); } }
    ]);
  }
  // the front door in the living room (on the wall, moved down by ROOM_DY): tap it to open the map
  function onDoor(x, y) { return placeOf() === 'home' && !isNight(S.time || 0) && x > 246 + DOOR_DX && x < 346 + DOOR_DX && y > 52 + ROOM_DY && y < 252 + ROOM_DY; }
  function marketSpot(x, y) {
    if (placeOf() !== 'market' || y < 170 || y > 450) return null;
    if (y > 366) return x > 30 && x < 265 && S.toys.some(function (t) { return t.stall; }) ? 'toys' : null;
    for (var i = 0; i < 3; i++) if (x > STALLS[i].x - 8 && x < STALLS[i].x + 216) return ['market', 'supplies', 'homegoods'][i];
    return null;
  }
  // the garage door at the other end of the kitchen: Kreos walks over and goes through
  function onHouseGarageDoor(x, y) { return placeOf() === 'home' && !isNight(S.time || 0) && x > 12 && x < 114 && y > 52 + ROOM_DY && y < 252 + ROOM_DY; }
  function throughGarageDoor() {
    if (SLEEP.start) return;
    if (READING || HK.carry || (HK.phase !== 'idle' && !HK.free)) return toast('Kreos is busy with a book. Tap again in a moment.');
    HK.free = true; hkGo(findPath([HK.x, HK.y], [64, 332], hkObstacles(), HBOX), function () { HK.free = false; goTo('garage'); });
  }
  function onRecords(x, y) { return placeOf() === 'home' && !isNight(S.time || 0) && S.house.placed.records && Math.abs(x - RECP.x) < 62 && y > RECP.y - 80 && y < RECP.y + 6; }
  function playRecord() {
    if (placeOf() !== 'home' || !S.house.placed.records || isNight(S.time || 0) || SLEEP.start) return;
    if (READING || HK.carry || (HK.phase !== 'idle' && !HK.free)) return toast('Kreos is busy with a book. Tap again in a moment.');
    HK.free = true; hkGo(findPath([HK.x, HK.y], [RECP.x + 76, RECP.y + 22], hkObstacles(), HBOX), function () { HK.free = false; HK.dir = -1; songPicker('Kreos’s record player', 'Kreos flips through the records. Which one?'); });
  }
  function onDJ(x, y) { return placeOf() === 'market' && Math.abs(x - DJ.x) < 100 && y > DJ.y - 120 && y < DJ.y + 10; }
  function askDJ() {
    if (placeOf() !== 'market') return;
    if (marketLit() || (FB && FB.id === 'efikas')) return toast(marketLit() ? 'DJ Efikas has packed up for the night. Back tomorrow!' : 'DJ Efikas stepped away for a moment. Try again soon.');
    songPicker('DJ Efikas', 'Hey Kreos! What should I spin for the market?');
  }
  function onShelf(x, y) { return placeOf() === 'home' && !isNight(S.time || 0) && S.house.placed.shelf && x > 660 && x < 776 && y > 128 && y < 334; }
  cv.addEventListener('mousemove', function (e) {
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    x = roomX(x);   // the living room is drawn flipped
    cv.style.cursor = onEgg(x, y) || (battleAt(x, y) >= 0 && battleAt(x, y) < 4) || onHero(x, y) || onPal(x, y) || onRealm(x, y) || onStick(x, y) || onBackGate(x, y) || onX(x, y) || onWoodsGate(x, y) || onCave(x, y) || onMapBoard(x, y) || marketSpot(x, y) || onShelf(x, y) || onRecords(x, y) || onDJ(x, y) || onBoombox(x, y) || onDoor(x, y) || onHouseGarageDoor(x, y) || onGarageDoor(x, y) || onHouseDoor(x, y) || onFind(x, y) || junkAt(x, y) >= 0 ? 'pointer' : '';
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-read]')) readBook();
    var mu = e.target.closest('[data-music]'); if (mu) ({ records: playRecord, boombox: useBoombox, dj: askDJ })[mu.dataset.music]();
  });
  cv.addEventListener('click', function (e) {
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    x = roomX(x);   // the living room is drawn flipped
    if (placeOf() === 'garage') return garageTap(x, y);
    if (placeOf() === 'forest') return woodsTap(x, y);
    if (placeOf() === 'cave') return caveTap(x, y);
    if (placeOf() === 'village') return realmTap(x, y);
    if (placeOf() === 'garden') return gardenTap(x, y);
    if (placeOf() === 'shops') { if (y > 120 && y < 420 && x > 340 && x < 560) { if (M.groceryOpen(S)) { tab = 'grocery'; return render('tab-grocery'); } return toast(S.grocery.tip ? 'The grocery store opens tomorrow.' : 'Something new is coming. Every sale at the market brings it closer.'); } if (y > 120 && y < 420 && x > 60 && x < 330) { tab = 'hardware'; return render('tab-hardware'); } return; }
    if (onEgg(x, y)) return touchEgg();
    if (onMapBoard(x, y)) return toggleMap(true);
    var ms = marketSpot(x, y); if (ms) { tab = ms; return render('tab-' + tab); }   // tapping a stall opens its tab
    if (placeOf() !== 'pond') { if (onShelf(x, y)) readBook(); else if (onRecords(x, y)) playRecord(); else if (onDJ(x, y)) askDJ(); else if (onHouseGarageDoor(x, y)) throughGarageDoor(); else if (onDoor(x, y) && HK.phase === 'idle' && !READING) toggleMap(true); else hkWalk(x, y); return; }   // pond taps don't reach through the house or the market
    // the record player: tap it to play or stop; tap the song name to skip
    if (Math.abs(x - RP.x) < 60 && y > RP.y + 24 && y < RP.y + 44 && prefs.music && !audio.paused) return musicJob('skip');
    if (Math.hypot((x - RP.x) / 40, (y - RP.y) / 26) < 1) return musicJob('toggle');
    // tapping litter or a stick sends Kreos to pick it up
    var li = litterAt(x, y); if (li >= 0) return doAct('pickUp', [li]);
    // the X from the treasure map: Kreos digs there
    if (onX(x, y)) return doAct('digTreasure');
    // the back gate: Kreos walks over and goes through, into the woods
    if (onBackGate(x, y)) return toWoods();
    // tapping a dead fish sends Kreos with the net
    if (S.dead.length && deadAt(x, y)) return doAct('netDead');
    // tapping Kreos opens the Tricks menu
    if (LASTK && Math.abs(x - LASTK.x) < 32 * LASTK.k && y < LASTK.y + 6 && y > LASTK.y - 112 * LASTK.k) {
      if (!TRICKS.some(function (tr) { return S.tricksSeen[tr.id]; })) return toast('Kreos doesn’t know any tricks yet.');
      return toggleTray(!TRAY.open);
    }
    for (var i = 0; i < SPOTS.length; i++) {
      var s = SPOTS[i];
      if (s.id === 'visitor' && !M.visitor(S)) continue;
      if (s.id === 'pond' ? inWater(x, y) : Math.hypot(x - s.x, y - s.y) < s.r) {
        tab = (s.id === 'pond' && !S.flags.filled) ? 'pond' : s.tab; render('tab-' + tab);
        var sec = s.sec && $(s.sec); if (sec) sec.scrollIntoView({ block: 'nearest', behavior: prefs.reducedMotion ? 'auto' : 'smooth' });
        // and Kreos heads over, to where he stands for jobs there (the water: to its edge)
        var ti = /^tree(\d)$/.exec(s.id), st = ti ? [TREES[+ti[1]][0] + 32, TREES[+ti[1]][1] + 24] : s.id === 'ducks' ? [170, 163] : s.id === 'pond' ? [x, y] : pathPoint(angleTo(s.x, s.y));
        return walkKreos(st[0], st[1], true);
      }
    }
    walkKreos(x, y);   // open ground: Kreos walks there
  });

  // Cozy farm-game look: a tilted 3/4 view, soft light from the top left, a shadow
  // under everything, rounded shapes with thin warm outlines. Original art.
  var INK = '#3b2a1a';
  var kreosImg = new Image(); kreosImg.src = 'kreos.png';
  var COLORS = { common: ['#f7952e', '#c0601a'], silver: ['#e4ecf2', '#9aa8bd'], grass: ['#9acd3a', '#5f8a1c'], bighead: ['#8d95a0', '#545d6a'] };
  function shape(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 2; c.strokeStyle = INK; c.stroke(); }
  function shadow(c, x, y, rx, ry) { c.fillStyle = 'rgba(40,60,20,.28)'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
  function lin(c, x0, y0, x1, y1, a, b) { var g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function rad(c, x, y, r, a, b) { var g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  // Carp seen from the side, as in the farm-game view. The body flexes in a travelling wave,
  // the tail beats, the fins paddle. Turning around, the fish narrows through the turn.
  var FISH = {
    common:  { len: 46, deep: 0.30, hump: 0.36, back: '#6e4210', side: '#d08a2c', belly: '#f7d58a', fin: '#b8641e', dorsal: [0.30, 0.68, 0.14], barbels: true, eyeY: -0.08 },
    silver:  { len: 44, deep: 0.27, hump: 0.40, back: '#56677e', side: '#c2ced9', belly: '#f6f9fb', fin: '#9fb0c2', dorsal: [0.42, 0.56, 0.12], shine: true, eyeY: 0.10 },
    grass:   { len: 52, deep: 0.21, hump: 0.42, back: '#44521c', side: '#8f9e4e', belly: '#dfe3b4', fin: '#6f7f3a', dorsal: [0.40, 0.54, 0.12], bigScales: true, eyeY: -0.05 },
    bighead: { len: 48, deep: 0.30, hump: 0.30, back: '#363e48', side: '#7a8390', belly: '#d0d4da', fin: '#58616e', dorsal: [0.42, 0.56, 0.12], blotches: true, bigHead: true, eyeY: 0.14 }
  };
  function drawFish(c, k, x, y, size, heading, phase, swim) {
    var F = FISH[k], L = F.len * size, H = F.deep * L, N = 16;
    phase = phase || 0; swim = swim === undefined ? 0.6 : swim;
    var face = Math.cos(heading), sx = (face < 0 ? -1 : 1) * Math.max(0.28, Math.abs(face));
    var tilt = Math.max(-0.35, Math.min(0.35, Math.sin(heading) * 0.4)) * (face < 0 ? -1 : 1);
    c.save(); c.translate(x, y); c.rotate(tilt); c.scale(sx, 1);
    // spine: snout at +L/2, tail stalk at -L/2, a small wave growing toward the tail
    function spineY(u) { return swim * 0.05 * L * u * u * Math.sin(phase - u * 3); }
    function topY(u) { var p = u < F.hump ? Math.sin(u / F.hump * Math.PI / 2) : Math.cos((u - F.hump) / (1 - F.hump) * Math.PI / 2 * 0.92); return -H * (0.12 + 0.88 * Math.pow(Math.max(0, p), 0.8)) * 0.55; }
    function botY(u) { var hb = F.bigHead ? 0.30 : 0.42, p = u < hb ? Math.sin(u / hb * Math.PI / 2) : Math.cos((u - hb) / (1 - hb) * Math.PI / 2 * 0.92); return H * (0.12 + 0.88 * Math.pow(Math.max(0, p), 0.9)) * 0.45; }
    function px(u) { return L * (0.5 - u); }
    function snoutRound(u) { return u < 0.06 ? Math.sqrt(u / 0.06) : 1; }
    // tail: forked, beating (seen side-on the beat shows as the fin swinging and narrowing)
    var tu = 0.97, tx = px(tu), ty = spineY(tu) + (topY(tu) + botY(tu)) / 2, beat = Math.sin(phase - 3.3) * swim;
    var tl = L * 0.24 * (0.75 + 0.25 * Math.cos(phase * 1 - 3.3)), th = H * 0.62;
    c.beginPath(); c.moveTo(tx + 2, ty - H * 0.07);
    c.quadraticCurveTo(tx - tl * 0.5, ty - th * 0.5 + beat * 3, tx - tl, ty - th + beat * 5);
    c.quadraticCurveTo(tx - tl * 0.62, ty + beat * 4, tx - tl, ty + th + beat * 5);
    c.quadraticCurveTo(tx - tl * 0.5, ty + th * 0.5 + beat * 3, tx + 2, ty + H * 0.07);
    c.closePath(); c.fillStyle = F.fin; c.globalAlpha *= 0.92; c.fill(); c.globalAlpha /= 0.92;
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.6; for (var ry = -3; ry <= 3; ry++) { c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx - tl * 0.85, ty + ry * th * 0.27 + beat * 4); c.stroke(); }
    // dorsal fin
    var d0 = F.dorsal[0], d1 = F.dorsal[1], dh = F.dorsal[2] * L;
    c.beginPath(); c.moveTo(px(d0), spineY(d0) + topY(d0) + 1);
    c.lineTo(px(d0 + 0.03), spineY(d0) + topY(d0) - dh); c.quadraticCurveTo(px((d0 + d1) / 2), spineY((d0 + d1) / 2) + topY((d0 + d1) / 2) - dh * 0.45, px(d1), spineY(d1) + topY(d1) + 1);
    c.closePath(); c.fillStyle = F.fin; c.fill();
    // anal and pelvic fins
    [[0.70, 0.08], [0.50, 0.09]].forEach(function (f, j) { var u = f[0], fx = px(u), fy = spineY(u) + botY(u) - 1, wav = Math.sin(phase * 1.2 + j) * 1.5; c.beginPath(); c.moveTo(fx + L * 0.05, fy); c.quadraticCurveTo(fx, fy + f[1] * L + wav, fx - L * 0.05, fy + f[1] * L * 0.8 + wav); c.lineTo(fx - L * 0.04, fy); c.closePath(); c.fillStyle = F.fin; c.fill(); });
    // body
    c.beginPath();
    for (var i = 0; i <= N; i++) { var u = i / N * 0.97, r = snoutRound(u); c.lineTo(px(u), spineY(u) + topY(u) * r); }
    for (var j = N; j >= 0; j--) { var u2 = j / N * 0.97, r2 = snoutRound(u2); c.lineTo(px(u2), spineY(u2) + botY(u2) * r2); }
    c.closePath();
    var g = c.createLinearGradient(0, -H * 0.55, 0, H * 0.45);
    g.addColorStop(0, F.back); g.addColorStop(0.42, F.side); g.addColorStop(0.75, F.side); g.addColorStop(1, F.belly);
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    // scales: offset rows of small arcs, plus a highlight along the upper side
    var sr = L * (F.bigScales ? 0.045 : 0.034);
    c.strokeStyle = F.bigScales ? 'rgba(30,40,10,.35)' : 'rgba(255,255,255,.22)'; c.lineWidth = 0.7;
    for (var row = -4; row <= 4; row++) for (var col = 0; col < 1 / 0.045; col++) {
      var uu = 0.16 + col * 0.045 + (row % 2 ? 0.022 : 0); if (uu > 0.92) continue;
      c.beginPath(); c.arc(px(uu), spineY(uu) + row * sr * 1.3, sr, -1.9, 1.9, true); c.stroke();
    }
    if (F.blotches) { c.fillStyle = 'rgba(25,30,36,.35)'; [[0.3, -0.12], [0.45, 0.02], [0.6, -0.1], [0.72, 0.05], [0.52, -0.2]].forEach(function (b) { c.beginPath(); c.ellipse(px(b[0]), spineY(b[0]) + b[1] * H, L * 0.04, L * 0.03, 0.3, 0, Math.PI * 2); c.fill(); }); }
    var shx = F.shine ? px(0.2 + ((phase * 0.04) % 1) * 0.6) : 0;
    c.fillStyle = 'rgba(255,255,255,' + (F.shine ? .4 : .18) + ')'; c.beginPath(); c.ellipse(F.shine ? shx : px(0.4), -H * 0.18, L * (F.shine ? 0.08 : 0.25), H * 0.07, 0, 0, Math.PI * 2); c.fill();
    // lateral line
    c.strokeStyle = 'rgba(40,30,10,.3)'; c.lineWidth = 0.8; c.beginPath(); for (var ll = 0.2; ll <= 0.92; ll += 0.04) c.lineTo(px(ll), spineY(ll) - H * 0.04 * Math.sin(ll * 3)); c.stroke();
    c.restore();
    c.lineWidth = 1; c.strokeStyle = 'rgba(30,20,10,.55)'; c.stroke();
    // gill cover, pectoral fin, eye, mouth, barbels
    var gu = F.bigHead ? 0.27 : 0.2;
    c.strokeStyle = 'rgba(30,20,10,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px(gu) + 2, spineY(gu) + topY(gu) * 0.6); c.quadraticCurveTo(px(gu) - 3, 0, px(gu) + 2, spineY(gu) + botY(gu) * 0.7); c.stroke();
    var pu = gu + 0.04, pf = Math.sin(phase * 1.4) * 0.35;
    c.save(); c.translate(px(pu), spineY(pu) + H * 0.12); c.rotate(2.6 + pf); c.beginPath(); c.ellipse(L * 0.06, 0, L * 0.07, L * 0.025, 0, 0, Math.PI * 2); c.fillStyle = F.fin; c.globalAlpha *= 0.9; c.fill(); c.restore();
    var ex = px(0.08), ey = F.eyeY * H, er = Math.max(1.2, L * 0.035);
    c.beginPath(); c.arc(ex, ey, er, 0, Math.PI * 2); c.fillStyle = '#f3ead2'; c.fill();
    c.beginPath(); c.arc(ex + er * 0.15, ey, er * 0.62, 0, Math.PI * 2); c.fillStyle = '#111'; c.fill();
    c.beginPath(); c.arc(ex + er * 0.35, ey - er * 0.3, er * 0.22, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    c.strokeStyle = 'rgba(40,20,10,.6)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(px(0.005), H * 0.05); c.lineTo(px(0.04), H * 0.08); c.stroke();
    if (F.barbels) { c.strokeStyle = 'rgba(120,70,20,.9)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(px(0.02), H * 0.08); c.quadraticCurveTo(px(0.0), H * 0.2, px(0.04), H * 0.24); c.stroke(); }
    c.restore();
  }
  // Each fish wanders on its own: drifts, turns, sometimes darts, and now and then rises to
  // the surface and leaves a ring. Positions are kept between frames, not saved.
  var school = [], rings = [], lastT = 0;
  function seeded(i) { var x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); }
  function updateSchool(t) {
    var want = [];
    M.ORDER.forEach(function (sp) { for (var n = 0; n < fishN(sp); n++) want.push(sp); });
    if (school.length > want.length) school.length = want.length;
    for (var i = 0; i < want.length; i++) {
      if (!school[i] || school[i].k !== want[i]) {
        var a = seeded(i) * Math.PI * 2, r = 0.2 + seeded(i + 50) * 0.5;
        school[i] = { k: want[i], x: Math.cos(a) * r, y: Math.sin(a) * r, h: (seeded(i + 9) < 0.5 ? 0 : Math.PI) + (seeded(i + 11) - 0.5) * 0.6, v: 0.05, turn: 0, phase: seeded(i + 3) * 6, dart: 0, depth: seeded(i + 7) };
      }
    }
    var dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    // fish that bump too close get startled: both dart away from each other, then calm down
    for (var p1 = 0; p1 < school.length; p1++) for (var p2 = p1 + 1; p2 < school.length; p2++) {
      var A = school[p1], Bf = school[p2], dx = (A.x - Bf.x) * POND.rx, dy = (A.y - Bf.y) * POND.ry, dd = Math.hypot(dx, dy);
      if (dd < 26 && t > (A.calm || 0) && t > (Bf.calm || 0)) {
        var away = Math.atan2(dy / POND.ry, dx / POND.rx);
        A.h = away + (Math.random() - 0.5) * 0.6; Bf.h = away + Math.PI + (Math.random() - 0.5) * 0.6;
        A.dart = Bf.dart = 0.7; A.turn = Bf.turn = 0; A.calm = Bf.calm = t + 3 + Math.random() * 2;
        rings.push({ x: (A.x + Bf.x) / 2, y: (A.y + Bf.y) / 2, t: t });   // a little splash where they scattered
      }
    }
    school.forEach(function (f, i) {
      if (Math.random() < dt * 0.6) f.turn = (Math.random() - 0.5) * 1.2;
      if (Math.random() < dt * 0.04) f.h += Math.PI * 0.9;   // now and then, turn around
      if (f.dart <= 0 && Math.random() < dt * 0.05) f.dart = 0.8;
      f.dart = Math.max(0, f.dart - dt);
      var rr = Math.hypot(f.x, f.y);
      if (rr > 0.72) {                                   // steer back from the stones
        var toC = Math.atan2(-f.y, -f.x), diff = Math.atan2(Math.sin(toC - f.h), Math.cos(toC - f.h));
        f.turn = diff * 2.5;
      }
      var cruise = f.k === 'grass' ? 0.07 : f.k === 'bighead' ? 0.045 : 0.055, target = cruise * (f.dart > 0 ? 3 : 1);
      f.v += (target - f.v) * Math.min(1, dt * 3);
      f.h += f.turn * dt;
      if (rr <= 0.72) { var hz = Math.cos(f.h) >= 0 ? 0 : Math.PI; f.h += Math.atan2(Math.sin(hz - f.h), Math.cos(hz - f.h)) * dt * 1.2; }  // carp cruise level
      f.x += Math.cos(f.h) * f.v * dt; f.y += Math.sin(f.h) * f.v * dt * 0.9;
      f.phase += dt * (6 + f.v * 120);
      f.depth += (seeded(i + Math.floor(t / 6)) - f.depth) * dt * 0.3;
      if (Math.random() < dt * 0.025) rings.push({ x: f.x, y: f.y, t: t });
    });
    rings = rings.filter(function (r) { return t - r.t < 1.6; });
  }
  var FCV = null;   // offscreen layer for the fish, so they can be tinted by the water
  function drawSchool(c, t, rm) {
    var lvl = 0.9 + 0.1 * shownWater() / 100, rx = POND.rx * lvl, ry = POND.ry * lvl, cy = POND.y + 4;
    if (!rm) updateSchool(t); else if (school.length !== M.ORDER.reduce(function (a, k) { return a + fishN(k); }, 0)) { lastT = t; updateSchool(t); }
    if (!FCV) FCV = document.createElement('canvas');
    if (FCV.width !== c.canvas.width || FCV.height !== c.canvas.height) { FCV.width = c.canvas.width; FCV.height = c.canvas.height; }
    var fc = FCV.getContext('2d'); fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, FCV.width, FCV.height); fc.setTransform(c.getTransform()); fc.lineJoin = 'round'; fc.lineCap = 'round';
    school.slice().sort(function (a, b) { return a.depth - b.depth; }).forEach(function (f) {
      var px = POND.x + f.x * rx, py = cy + f.y * ry, size = 0.8 + 0.45 * S.fish[f.k].mat / 100;
      var deep = 0.35 + 0.55 * (1 - f.depth);           // deeper fish look fainter and bluer
      if (f.depth < 0.5) SWIM.push({ x: px, y: py, r: FISH[f.k].len * size * 0.35, fish: true });
      c.fillStyle = 'rgba(10,50,80,.18)'; c.beginPath(); c.ellipse(px + 4, py + 14, FISH[f.k].len * size * 0.4 * Math.max(0.35, Math.abs(Math.cos(f.h))), FISH[f.k].len * size * 0.07, 0, 0, Math.PI * 2); c.fill();
      fc.globalAlpha = 0.55 + 0.45 * deep;
      drawFish(fc, f.k, px, py, size, f.h, rm ? 0 : f.phase, rm ? 0 : 0.6 + f.dart);
      fc.globalAlpha = 1;
    });
    // the fish are under the water: wash them with the water's blue so they sit in it, not on it
    fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-atop';
    fc.fillStyle = 'rgba(22,105,155,.42)'; fc.fillRect(0, 0, FCV.width, FCV.height); fc.globalCompositeOperation = 'source-over';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(FCV, 0, 0); c.restore();
    rings.forEach(function (r) {
      var p = (t - r.t) / 1.6; c.globalAlpha = 0.7 * (1 - p); c.strokeStyle = '#fff'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(POND.x + r.x * rx, cy + r.y * ry, 6 + p * 26, 2.5 + p * 10, 0, 0, Math.PI * 2); c.stroke();
    });
    c.globalAlpha = 1;
  }
  // ---- everything else, drawn with the same care as the carp: soft light from the top left,
  // gradients for form, fine texture, thin soft outlines, small living movements ----
  var SOFT = 'rgba(40,28,14,.55)';
  function rng(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function stoneShape(c, x, y, rx, ry, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2, k = 0.82 + r() * 0.3; c.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); }
    c.closePath();
  }
  function stone(c, x, y, rx, ry, r, moss) {
    c.fillStyle = 'rgba(30,40,20,.25)'; c.beginPath(); c.ellipse(x + 2, y + ry * 0.7, rx, ry * 0.6, 0, 0, Math.PI * 2); c.fill();
    stoneShape(c, x, y, rx, ry, r);
    var tone = 150 + Math.floor(r() * 50), g = c.createRadialGradient(x - rx * .4, y - ry * .5, 1, x, y, rx * 1.1);
    g.addColorStop(0, 'rgb(' + (tone + 60) + ',' + (tone + 60) + ',' + (tone + 62) + ')'); g.addColorStop(0.6, 'rgb(' + tone + ',' + tone + ',' + (tone + 6) + ')'); g.addColorStop(1, 'rgb(' + (tone - 55) + ',' + (tone - 52) + ',' + (tone - 45) + ')');
    c.fillStyle = g; c.fill(); c.lineWidth = 0.9; c.strokeStyle = 'rgba(40,40,46,.55)'; c.stroke();
    if (r() < 0.35) { c.strokeStyle = 'rgba(60,60,66,.4)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x - rx * .3, y - ry * .2); c.lineTo(x + rx * .1, y + ry * .1); c.lineTo(x + rx * .3, y - ry * .05); c.stroke(); }
    if (moss && r() < 0.4) { c.fillStyle = 'rgba(90,140,50,.55)'; c.beginPath(); c.ellipse(x - rx * .2, y - ry * .45, rx * .45, ry * .25, -0.2, 0, Math.PI * 2); c.fill(); }
  }
  function plank(c, x, y, w, h, light, dark, r, vertical) {
    c.beginPath(); c.rect(x, y, w, h);
    c.fillStyle = vertical ? lin(c, x, 0, x + w, 0, light, dark) : lin(c, 0, y, 0, y + h, light, dark); c.fill();
    c.strokeStyle = 'rgba(60,35,15,.35)'; c.lineWidth = 0.7;
    for (var i = 0; i < 2; i++) {
      c.beginPath();
      if (vertical) { var gx = x + w * (0.3 + 0.4 * r()); c.moveTo(gx, y + 1); c.bezierCurveTo(gx + 1.5, y + h * .3, gx - 1.5, y + h * .6, gx + 0.5, y + h - 1); }
      else { var gy = y + h * (0.3 + 0.4 * r()); c.moveTo(x + 1, gy); c.bezierCurveTo(x + w * .3, gy + 1.2, x + w * .6, gy - 1.2, x + w - 1, gy + 0.4); }
      c.stroke();
    }
    c.lineWidth = 0.8; c.strokeStyle = SOFT; c.strokeRect(x, y, w, h);
  }

  // --- fence: posts with caps and grain, two rails with nails, a shadow on the grass
  function fence(c, x0, x1, y, n, gap) {   // gap: [x0, x1] left open for a gate
    var r = rng(11);
    c.fillStyle = 'rgba(30,60,10,.18)'; c.fillRect(x0, y + 2, x1 - x0, 5);
    for (var k = 0; k < 2; k++) {
      if (gap) { plank(c, x0, y - 22 + k * 11, gap[0] - x0, 6, '#d8ad75', '#9c6c3a', r, false); plank(c, gap[1], y - 22 + k * 11, x1 - gap[1], 6, '#d8ad75', '#9c6c3a', r, false); }
      else plank(c, x0, y - 22 + k * 11, x1 - x0, 6, '#d8ad75', '#9c6c3a', r, false);
    }
    for (var i = 0; i <= n; i++) {
      var px = x0 + (x1 - x0) * i / n - 4;
      c.fillStyle = 'rgba(30,60,10,.25)'; c.beginPath(); c.ellipse(px + 7, y + 3, 7, 2.5, 0, 0, Math.PI * 2); c.fill();
      plank(c, px, y - 28, 8, 31, '#e2b882', '#8e5f30', r, true);
      c.beginPath(); c.moveTo(px, y - 28); c.lineTo(px + 4, y - 32); c.lineTo(px + 8, y - 28); c.closePath(); c.fillStyle = '#c99a63'; c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
      c.fillStyle = '#5a5a60'; c.beginPath(); c.arc(px + 4, y - 19, 0.9, 0, 7); c.arc(px + 4, y - 8, 0.9, 0, 7); c.fill();
    }
  }

  // --- the back gate, between two fence posts at the top of the yard: through it are the woods (north of the pond)
  var BGATE = { x0: 452, x1: 493, x: 472, y: 64 };   // x, y: where Kreos stands to go through
  function backGate(c) {
    var r = rng(29), x0 = BGATE.x0 + 1, x1 = BGATE.x1 - 1, y = 44, n = 5, w = (x1 - x0) / n;
    c.fillStyle = 'rgba(30,60,10,.22)'; c.fillRect(x0, y + 1, x1 - x0, 4);
    for (var i = 0; i < n; i++) {   // palings with pointed tops
      var px = x0 + i * w + 0.5; plank(c, px, y - 30, w - 1.5, 31, '#e8c592', '#8e5f30', r, true);
      c.beginPath(); c.moveTo(px, y - 30); c.lineTo(px + (w - 1.5) / 2, y - 35); c.lineTo(px + w - 1.5, y - 30); c.closePath(); c.fillStyle = '#d6aa72'; c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    }
    plank(c, x0 - 1, y - 24, x1 - x0 + 2, 5, '#c99a63', '#86603a', r, false); plank(c, x0 - 1, y - 9, x1 - x0 + 2, 5, '#c99a63', '#86603a', r, false);
    c.save(); c.beginPath(); c.rect(x0, y - 20, x1 - x0, 12); c.clip(); c.strokeStyle = '#a77a48'; c.lineWidth = 4; c.beginPath(); c.moveTo(x0 + 2, y - 8); c.lineTo(x1 - 2, y - 20); c.stroke(); c.restore();
    c.fillStyle = '#4a4d52'; c.fillRect(x1 - 6, y - 17, 5, 3); c.beginPath(); c.arc(x1 - 3, y - 15.5, 1.6, 0, 7); c.fill();   // the latch
    c.fillStyle = '#2f3238'; c.fillRect(x0 - 1, y - 22, 4, 2); c.fillRect(x0 - 1, y - 7, 4, 2);   // hinges
  }
  // the edge of the woods, seen over the fence: old trees in a row along the top of the yard
  function woodsEdge(c) {
    var r = rng(37);
    for (var i = 0; i < 22; i++) {
      var x = 20 + i * 37 + (r() - 0.5) * 16, y = 14 + r() * 8, k = 0.8 + r() * 0.5, pine = r() < 0.45;
      if (pine) { [[0, -6, 18], [0, -16, 14], [0, -25, 10]].forEach(function (p, j) { c.beginPath(); c.moveTo(x - p[2] * k, y + p[1] * k + 8); c.lineTo(x, y + p[1] * k - 12 * k); c.lineTo(x + p[2] * k, y + p[1] * k + 8); c.closePath(); c.fillStyle = ['#2c5e2c', '#346a32', '#3d7838'][j]; c.fill(); }); }
      else { [[0, 0, 20], [-13, 6, 14], [13, 6, 14], [0, -12, 14]].forEach(function (p, j) { c.fillStyle = j === 3 ? '#4f8c3c' : '#3f7a34'; c.beginPath(); c.arc(x + p[0] * k, y + p[1] * k, p[2] * k, 0, 7); c.fill(); }); }
    }
    var g = c.createLinearGradient(0, 0, 0, 40); g.addColorStop(0, 'rgba(20,50,20,.25)'); g.addColorStop(1, 'rgba(20,50,20,0)'); c.fillStyle = g; c.fillRect(0, 0, W, 40);
  }
  // the X on the treasure map: a red cross scratched in the grass by the back gate, until Kreos digs there
  var XSPOT = [384, 98];
  function onX(x, y) { return placeOf() === 'pond' && M.treasureReady(S) && Math.hypot(x - XSPOT[0], (y - XSPOT[1]) * 1.4) < 26; }
  function onBackGate(x, y) { return placeOf() === 'pond' && x > BGATE.x0 - 8 && x < BGATE.x1 + 8 && y > 4 && y < 58; }
  function treasureX(c, t) {
    if (S.house.find !== 'map' || (S.house.dug && !JQ.some(function (j) { return j.name === 'digTreasure' && !j.finished; }))) return;   // stays until Kreos has dug
    var x = XSPOT[0], y = XSPOT[1], p = prefs.reducedMotion ? 0 : (Math.sin(t * 2.4) + 1) / 2;
    c.fillStyle = 'rgba(90,60,25,.35)'; c.beginPath(); c.ellipse(x, y, 20, 7, 0, 0, 7); c.fill();
    c.lineCap = 'round'; c.strokeStyle = 'rgba(120,10,10,.5)'; c.lineWidth = 7; c.beginPath(); c.moveTo(x - 11, y - 5); c.lineTo(x + 11, y + 5); c.moveTo(x + 11, y - 5); c.lineTo(x - 11, y + 5); c.stroke();
    c.strokeStyle = '#e02a2a'; c.lineWidth = 4.5; c.stroke();
    c.strokeStyle = 'rgba(255,240,160,' + (0.25 + 0.35 * p).toFixed(2) + ')'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, 22 + p * 4, 8 + p * 1.5, 0, 0, 7); c.stroke();
  }
  // the chest's own moment, like a find in the garage
  function showTreasure() {
    var T = M.TREASURE, cv2 = document.createElement('canvas'); cv2.width = 288; cv2.height = 216; var c = cv2.getContext('2d'); c.scale(2, 2); c.lineJoin = 'round'; c.lineCap = 'round';
    var g = c.createRadialGradient(72, 56, 4, 72, 56, 64); g.addColorStop(0, '#fff3b8'); g.addColorStop(1, 'rgba(255,220,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 144, 108);
    tinChest(c, 72, 88);
    dialog('Treasure!', T.text, [{ label: 'Later' }, { label: 'Go into the woods', go: true, run: function () { if (!isNight(S.time || 0)) goTo('forest'); else toast('It is too dark in the woods now. Kreos can go in the morning.'); } }], cv2.toDataURL());
  }
  function tinChest(c, x, y) {   // an open tin chest with coins and a brass compass
    c.save(); c.translate(x, y); c.strokeStyle = SOFT; c.lineWidth = 1;
    c.fillStyle = 'rgba(40,30,15,.3)'; c.beginPath(); c.ellipse(2, 2, 40, 7, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(-32, -44); c.lineTo(32, -44); c.lineTo(28, -64); c.lineTo(-28, -64); c.closePath(); c.fillStyle = lin(c, 0, -64, 0, -44, '#a9b4bd', '#6e7a84'); c.fill(); c.stroke();   // the lid, open
    c.beginPath(); c.rect(-34, -30, 68, 30); c.fillStyle = lin(c, 0, -30, 0, 0, '#9aa6b0', '#5d6872'); c.fill(); c.stroke();
    for (var i = 0; i < 9; i++) { c.beginPath(); c.ellipse(-24 + i * 6, -31 - (i % 3) * 2, 5, 2.4, 0, 0, 7); c.fillStyle = i % 2 ? '#f4c542' : '#e0a92c'; c.fill(); c.strokeStyle = '#9c6c12'; c.stroke(); }
    c.beginPath(); c.arc(14, -38, 9, 0, 7); c.fillStyle = '#c9963a'; c.fill(); c.strokeStyle = '#7a5418'; c.stroke(); c.beginPath(); c.arc(14, -38, 6.5, 0, 7); c.fillStyle = '#fbf3dc'; c.fill();
    c.strokeStyle = '#d63a3a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(14, -38); c.lineTo(14, -44); c.stroke();
    c.fillStyle = '#4a4f55'; c.fillRect(-36, -24, 72, 3); c.fillRect(-5, -26, 10, 8);
    c.restore();
  }

  // --- barn duck house: plank walls, shaded side, shingled roof, braced door, round window
  // snow on the fence: a lumpy line along each rail and a mound on each post, deeper as the snow builds
  function fenceSnow(c, sn) {
    var d = Math.min(1, (sn - 0.12) / 0.6), th = 1.5 + 3.5 * d;
    c.save(); c.fillStyle = '#fbfdff'; c.strokeStyle = 'rgba(170,190,215,.6)'; c.lineWidth = 0.8;
    [22, 33].forEach(function (ry, k) {
      if (k && d < 0.5) return;   // the lower rail only catches snow once it is deep
      c.beginPath(); c.moveTo(14, ry + 0.5);
      for (var x = 14; x <= 786; x += 8) c.lineTo(x, ry - th * (k ? 0.6 : 1) - Math.sin(x * 0.37) * 0.9 * d);
      c.lineTo(786, ry + 0.5); c.closePath(); c.fill(); c.stroke();
    });
    for (var fp = 0; fp <= 16; fp++) { var px = 14 + 772 * fp / 16; c.beginPath(); c.ellipse(px, 12 - 1.5 * d, 5 + 1.5 * d, 1.8 + 2.6 * d, 0, Math.PI, 0); c.lineTo(px + 5, 13); c.lineTo(px - 5, 13); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  }
  // snow on the duck house's sloped roof, coming further down as it builds, with an icicle or two
  function roofSnow(c, x, y, sn) {
    // a roof catches snow fast: the whole slope is white once the ground is a little under half covered, hanging just over the eave
    var f = Math.min(1.04, 0.5 + 0.54 * Math.min(1, (sn - 0.12) / 0.33)), ax = x + 40, ay = y - 17, bx = x + 64, by = y - 29, dx = 48 * f, dy = 37 * f;
    c.save(); c.fillStyle = '#fbfdff'; c.strokeStyle = 'rgba(170,190,215,.7)'; c.lineWidth = 0.8;
    // a band of snow from the ridge down the slope
    c.beginPath(); c.moveTo(ax - 2, ay + 1); c.lineTo(bx + 1, by - 2); c.quadraticCurveTo(bx + dx + 4, by + dy - 2, bx + dx, by + dy + 2); c.lineTo(ax + dx, ay + dy + 2); c.quadraticCurveTo(ax + dx * 0.5, ay + dy * 0.5 + 3, ax - 2, ay + 1); c.closePath(); c.fill(); c.stroke();
    if (f > 1) { c.beginPath(); c.moveTo(ax + dx - 2, ay + dy + 1); c.quadraticCurveTo(ax + dx + 26, ay + dy + 2, bx + dx + 2, by + dy + 1); c.quadraticCurveTo(bx + dx + 3, by + dy + 6, bx + dx - 2, by + dy + 5); c.quadraticCurveTo(ax + dx + 24, ay + dy + 7, ax + dx - 3, ay + dy + 5); c.closePath(); c.fill(); c.stroke(); }   // a soft lip of snow over the eave
    // a cap of snow on the front gable
    c.beginPath(); c.moveTo(x - 8, y + 21); c.lineTo(x + 40, y - 17); c.lineTo(x + 88, y + 21); c.lineTo(x + 84, y + 22); c.lineTo(x + 40, y - 11); c.lineTo(x - 4, y + 22); c.closePath(); c.fill(); c.stroke();
    if (sn > 0.5) { c.fillStyle = 'rgba(220,238,250,.95)'; [[x + 8, y + 22], [x + 72, y + 22], [x + 100, y + 14]].forEach(function (p, i) { c.beginPath(); c.moveTo(p[0] - 2, p[1]); c.lineTo(p[0] + 2, p[1]); c.lineTo(p[0], p[1] + 6 + i * 2); c.closePath(); c.fill(); }); }
    c.restore();
  }
  function duckHouse(c, x, y) {
    var r = rng(23);
    c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(x + 52, y + 64, 66, 11, 0, 0, Math.PI * 2); c.fill();
    // side wall in shade
    c.save(); c.beginPath(); c.moveTo(x + 80, y + 18); c.lineTo(x + 104, y + 6); c.lineTo(x + 104, y + 50); c.lineTo(x + 80, y + 62); c.closePath(); c.clip();
    for (var s = 0; s < 4; s++) plank(c, x + 80 + s * 6, y, 6, 64, '#b0392f', '#7e2620', r, true);
    c.restore();
    c.beginPath(); c.moveTo(x + 80, y + 18); c.lineTo(x + 104, y + 6); c.lineTo(x + 104, y + 50); c.lineTo(x + 80, y + 62); c.closePath(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    // front wall
    for (var p = 0; p < 8; p++) plank(c, x + p * 10, y + 18, 10, 44, p % 2 ? '#d9463a' : '#e04e40', '#b7372d', r, true);
    // gable
    c.save(); c.beginPath(); c.moveTo(x - 2, y + 19); c.lineTo(x + 40, y - 12); c.lineTo(x + 82, y + 19); c.closePath(); c.clip();
    for (var q = 0; q < 9; q++) plank(c, x - 2 + q * 10, y - 14, 10, 34, '#e04e40', '#b7372d', r, true);
    c.restore();
    c.beginPath(); c.arc(x + 40, y + 6, 6.5, 0, 7); c.fillStyle = lin(c, 0, y, 0, y + 12, '#2b1a10', '#5a3a22'); c.fill(); c.strokeStyle = '#f6f1e6'; c.lineWidth = 2.2; c.stroke();
    // white trim
    c.strokeStyle = '#f6f1e6'; c.lineWidth = 3.2; c.beginPath(); c.moveTo(x - 6, y + 21); c.lineTo(x + 40, y - 14); c.lineTo(x + 86, y + 21); c.stroke();
    c.lineWidth = 2.6; c.beginPath(); c.moveTo(x + 1, y + 20); c.lineTo(x + 1, y + 62); c.moveTo(x + 79, y + 20); c.lineTo(x + 79, y + 62); c.stroke();
    // roof: shingle rows on the sloped side
    for (var row = 0; row < 5; row++) {
      var t0 = row / 5, t1 = (row + 1) / 5;
      var ax = x + 40 + 24 * t0, ay = y - 14 - 12 * t0 + 34 * 0, bx = x + 88 + 24 * t0, by = y + 20 - 12 * t0;
      var ax2 = x + 40 + 24 * t1, ay2 = y - 14 - 12 * t1, bx2 = x + 88 + 24 * t1, by2 = y + 20 - 12 * t1;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax2, ay2); c.lineTo(bx2, by2); c.lineTo(bx, by); c.closePath();
      c.fillStyle = lin(c, ax, ay, bx, by, row % 2 ? '#7c4a2e' : '#8a5434', '#553020'); c.fill();
      c.strokeStyle = 'rgba(40,20,10,.5)'; c.lineWidth = 0.8; c.stroke();
      for (var sh = 1; sh < 6; sh++) { var f = sh / 6 + (row % 2) * 0.08; c.beginPath(); c.moveTo(ax + (bx - ax) * f, ay + (by - ay) * f); c.lineTo(ax2 + (bx2 - ax2) * f, ay2 + (by2 - ay2) * f); c.stroke(); }
    }
    c.beginPath(); c.moveTo(x + 40, y - 14); c.lineTo(x + 64, y - 26); c.lineWidth = 3; c.strokeStyle = '#4a2a18'; c.stroke();
    // door: dark inside, white X brace
    c.beginPath(); c.moveTo(x + 24, y + 62); c.lineTo(x + 24, y + 42); c.arc(x + 40, y + 42, 16, Math.PI, 0); c.lineTo(x + 56, y + 62); c.closePath();
    c.fillStyle = c.createRadialGradient(x + 40, y + 52, 2, x + 40, y + 52, 22); c.fillStyle.addColorStop(0, '#120a05'); c.fillStyle.addColorStop(1, '#3d2414'); c.fill();
    c.strokeStyle = '#f6f1e6'; c.lineWidth = 2.6; c.stroke();
    c.lineWidth = 2.2; c.beginPath(); c.moveTo(x + 27, y + 46); c.lineTo(x + 53, y + 60); c.moveTo(x + 53, y + 46); c.lineTo(x + 27, y + 60); c.stroke();
    // ramp and base stones
    c.save(); c.translate(x + 40, y + 62); plank(c, -11, 0, 22, 12, '#c99a63', '#8e5f30', r, true); c.restore();
    for (var b = 0; b < 6; b++) stone(c, x + 6 + b * 16 + (b > 2 ? 10 : 0), y + 64, 6, 3.5, r, false);
  }
  function buildSite(c) {
    var r = rng(5);
    c.fillStyle = 'rgba(120,90,50,.35)'; c.beginPath(); c.ellipse(125, 125, 56, 24, 0, 0, 7); c.fill();
    [[78, 100], [172, 100], [78, 150], [172, 150]].forEach(function (p) { plank(c, p[0] - 2, p[1] - 14, 4, 16, '#d8ad75', '#9c6c3a', r, true); });
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(78, 90); c.lineTo(172, 90); c.lineTo(172, 140); c.lineTo(78, 140); c.closePath(); c.stroke();
  }

  // --- hay bale: straw texture and twine
  function hay(c, x, y) {
    var r = rng(77);
    c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(x + 20, y + 26, 24, 5, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + 36, y); c.quadraticCurveTo(x + 40, y, x + 40, y + 4); c.lineTo(x + 40, y + 22); c.quadraticCurveTo(x + 40, y + 26, x + 36, y + 26); c.lineTo(x + 4, y + 26); c.quadraticCurveTo(x, y + 26, x, y + 22); c.lineTo(x, y + 4); c.quadraticCurveTo(x, y, x + 4, y); c.closePath();
    c.fillStyle = lin(c, 0, y, 0, y + 26, '#f7da7a', '#c99a32'); c.fill(); c.save(); c.clip();
    for (var i = 0; i < 70; i++) { var sx = x + r() * 40, sy = y + r() * 26; c.strokeStyle = r() < 0.5 ? 'rgba(150,110,30,.6)' : 'rgba(255,240,170,.7)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 4 + r() * 5, sy + (r() - 0.5) * 2); c.stroke(); }
    c.restore(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    c.strokeStyle = '#8a5a2a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 12, y); c.lineTo(x + 12, y + 26); c.moveTo(x + 28, y); c.lineTo(x + 28, y + 26); c.stroke();
  }

  // --- crop bed for the grass carp's fodder: wooden frame, crumbly soil, furrows
  function bedBase(c, wet) {
    var r = rng(31);
    c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(666, 150, 84, 11, 0, 0, 7); c.fill();
    c.beginPath(); c.rect(592, 66, 148, 72); c.fillStyle = lin(c, 0, 66, 0, 138, wet ? '#6a4326' : '#8a6a44', wet ? '#4c2e18' : '#74563a'); c.fill();
    for (var i = 0; i < 260; i++) { c.fillStyle = r() < 0.5 ? 'rgba(30,15,5,.35)' : 'rgba(190,150,100,.3)'; c.beginPath(); c.arc(592 + r() * 148, 66 + r() * 72, 0.6 + r() * 1.2, 0, 7); c.fill(); }
    for (var f = 0; f < 4; f++) { var fy = 80 + f * 17; c.fillStyle = 'rgba(20,10,4,.35)'; c.beginPath(); c.ellipse(666, fy + 4, 66, 3, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(170,120,70,.35)'; c.beginPath(); c.ellipse(666, fy - 1, 64, 2, 0, 0, 7); c.fill(); }
    plank(c, 586, 60, 160, 7, '#d8ad75', '#9c6c3a', r, false);
    plank(c, 586, 136, 160, 12, '#c99a63', '#7e532a', r, false);
    plank(c, 586, 60, 7, 88, '#d8ad75', '#9c6c3a', r, true);
    plank(c, 739, 60, 7, 88, '#c99a63', '#7e532a', r, true);
  }
  function bedPlants(c, t, wet) {
    if (wet && LOOK && LOOK.w.winter > 0.5) { if (LOOK.snow > 0.2) for (var r2 = 0; r2 < 4; r2++) { c.fillStyle = 'rgba(248,251,255,' + Math.min(1, LOOK.snow * 1.3).toFixed(2) + ')'; c.beginPath(); c.ellipse(666, 84 + r2 * 17, 66, 5, 0, 0, 7); c.fill(); } return; }   // the garden rests in winter
    for (var row = 0; row < 4; row++) for (var q = 0; q < 7; q++) {
      var px = 606 + q * 19 + (row % 2) * 4, py = 82 + row * 17, sway = Math.sin(t * 1.4 + q * 0.7 + row) * 1.6;
      if (!wet) { c.fillStyle = '#9a7a4a'; c.beginPath(); c.ellipse(px, py, 2.2, 1.4, 0, 0, 7); c.fill(); continue; }
      for (var b = -3; b <= 3; b++) {
        var bx = px + b * 1.3, tipx = px + b * 3.2 + sway * (1 + Math.abs(b) * 0.2), tipy = py - 13 + Math.abs(b) * 1.6;
        c.beginPath(); c.moveTo(bx - 0.9, py); c.quadraticCurveTo(bx + b * 1.2 - 1, py - 7, tipx, tipy); c.quadraticCurveTo(bx + b * 1.2 + 1, py - 6, bx + 0.9, py); c.closePath();
        c.fillStyle = lin(c, 0, tipy, 0, py, b % 2 ? '#a6e36a' : '#8fd558', '#2f7a28'); c.fill();
      }
    }
  }

  // --- pond rim: sand ring, irregular stones, and the basin (wet or cracked dry mud)
  // --- natural shoreline: a slightly wandering edge, a sandy beach that fades into the grass,
  // a darker band of wet sand at the waterline, stones in clusters, grass tufts on the bank
  function wobble(a) { return 1 + 0.035 * Math.sin(3 * a + 1) + 0.02 * Math.sin(7 * a + 2.3) + 0.01 * Math.sin(13 * a + 0.4); }
  function shorePath(c, k, cy, dx) {
    c.beginPath();
    for (var i = 0; i <= 120; i++) { var a = i / 120 * Math.PI * 2, f = wobble(a); c.lineTo(POND.x + Math.cos(a) * (POND.rx * k * f + (dx || 0)), cy + Math.sin(a) * (POND.ry * k * f + (dx || 0) * 0.6)); }
    c.closePath();
  }
  // the hole starts small when the aerator starts and slowly widens over about six hours of game time
  function holeGrowth() { var since = Math.max(0, (S.time || 0) - (V.today.aeratedAt || 0)); return 0.22 + 0.78 * Math.min(1, since / 0.25); }
  // the open hole the aerator keeps in the ice: a lopsided, bumpy shape that shifts a little each day
  function holePath(c, k) {
    var seed = (S.day % 7) * 0.9, n = 40;
    for (var i = 0; i <= n; i++) {
      var a = -i / n * Math.PI * 2;
      var r = 1 + 0.2 * Math.sin(3 * a + 1.1 + seed) + 0.12 * Math.sin(5 * a + 0.4 - seed * 0.7) + 0.09 * Math.sin(9 * a + 2.3 + seed * 1.3) + 0.05 * Math.sin(17 * a + seed);
      var px = AER.x + 5 + Math.cos(a) * 34 * r * k, py = AER.y + 8 + Math.sin(a) * 20 * r * k + Math.cos(a) * 3;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
  }
  // adds a smaller shore-shaped loop to the current path, wound the other way (for rings)
  function shorePathInto(c, k, cy) {
    for (var i = 0; i <= 120; i++) { var a = -i / 120 * Math.PI * 2, f = wobble(a), px = POND.x + Math.cos(a) * POND.rx * k * f, py = cy + Math.sin(a) * POND.ry * k * f; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.closePath();
  }
  function shorePoint(a, k, cy) { var f = wobble(a); return [POND.x + Math.cos(a) * POND.rx * k * f, cy + Math.sin(a) * POND.ry * k * f]; }
  function inGap(x, y) { return x > 548 && x < 636 && y > 388; }
  function rim(c, wet, repaired) {
    var r = rng(41), cy = POND.y + 4;
    c.fillStyle = 'rgba(30,60,10,.18)'; shorePath(c, 1.0, cy + 16, 34); c.fill();
    // beach
    shorePath(c, 1.0, cy + 4, 26);
    c.fillStyle = lin(c, 0, cy - POND.ry - 30, 0, cy + POND.ry + 40, '#e3cf98', '#c9ab70'); c.fill();
    c.save(); c.clip(); for (var i = 0; i < 700; i++) { c.fillStyle = r() < 0.5 ? 'rgba(140,110,60,.3)' : 'rgba(255,246,214,.4)'; c.beginPath(); c.arc(POND.x + (r() - 0.5) * 2 * (POND.rx + 40), cy + (r() - 0.5) * 2 * (POND.ry + 34), 0.5 + r(), 0, 7); c.fill(); } c.restore();
    // wet sand / exposed mud just above the water
    shorePath(c, 1.0, cy + 1, 7); c.fillStyle = wet ? 'rgba(120,92,52,.55)' : 'rgba(150,118,72,.5)'; c.fill();
    // basin
    shorePath(c, 1.0, cy, 0);
    if (wet) { c.fillStyle = lin(c, 0, cy - POND.ry, 0, cy + POND.ry, '#6b5233', '#8a6a42'); c.fill(); }
    else {
      c.fillStyle = lin(c, 0, cy - POND.ry, 0, cy + POND.ry, '#8f6c42', '#b48e5c'); c.fill(); c.save(); c.clip();
      for (var d = 0; d < 300; d++) { c.fillStyle = r() < 0.5 ? 'rgba(60,40,20,.3)' : 'rgba(220,190,140,.3)'; c.beginPath(); c.arc(POND.x + (r() - 0.5) * 2 * POND.rx, cy + (r() - 0.5) * 2 * POND.ry, 0.6 + r() * 1.4, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(70,45,20,.7)'; c.lineWidth = 1.4;
      for (var k = 0; k < 26; k++) { var x0 = POND.x + (r() - 0.5) * 1.8 * POND.rx, y0 = cy + (r() - 0.5) * 1.8 * POND.ry; c.beginPath(); c.moveTo(x0, y0); for (var s = 0; s < 4; s++) { x0 += (r() - 0.5) * 50; y0 += (r() - 0.5) * 26; c.lineTo(x0, y0); } c.stroke(); }
      c.restore();
      [[230, 240], [520, 380], [600, 260], [330, 200], [460, 400]].forEach(function (w) { for (var j = -3; j <= 3; j++) { c.beginPath(); c.moveTo(w[0] + j * 2.5, w[1] + 6); c.quadraticCurveTo(w[0] + j * 4, w[1] - 4, w[0] + j * 6, w[1] - 12); c.strokeStyle = j % 2 ? '#9a8a4a' : '#7d6c38'; c.lineWidth = 1.6; c.stroke(); } });
    }
    // grass creeping over the outer edge of the beach
    for (var g = 0; g < 150; g++) {
      var ga = r() * Math.PI * 2, gp = shorePoint(ga, 1.0, cy + 4), gx = gp[0] + Math.cos(ga) * (24 + r() * 8), gy = gp[1] + Math.sin(ga) * (16 + r() * 5);
      for (var b = -2; b <= 2; b++) { c.beginPath(); c.moveTo(gx + b * 1.6, gy + 2); c.quadraticCurveTo(gx + b * 2.4, gy - 3, gx + b * 3.4, gy - 6 - r() * 3); c.strokeStyle = r() < 0.5 ? (wet ? '#5fae35' : '#a99a55') : (wet ? '#79c447' : '#c2b06a'); c.lineWidth = 1.3; c.stroke(); }
    }
    // stones in clusters, some half in the water, plus a few loners
    var list = [], clusters = [0.2, 0.75, 1.3, 2.05, 2.6, 3.3, 3.95, 4.55, 5.05, 5.7];
    clusters.forEach(function (ca, ci) {
      var n = 3 + Math.floor(r() * 4);
      for (var j = 0; j < n; j++) { var a = ca + (r() - 0.5) * 0.28, k = 1.0 + r() * 0.09, p = shorePoint(a, k, cy + 2); list.push({ x: p[0], y: p[1], rx: 5 + r() * 9, ry: 3.5 + r() * 4.5 }); }
    });
    for (var l = 0; l < 10; l++) { var la = r() * Math.PI * 2, lp = shorePoint(la, 1.05 + r() * 0.06, cy + 2); list.push({ x: lp[0], y: lp[1], rx: 3 + r() * 4, ry: 2 + r() * 2.5 }); }
    list.sort(function (p, q) { return p.y - q.y; });
    list.forEach(function (st) { if (!repaired && inGap(st.x, st.y)) return; stone(c, st.x, st.y, st.rx, st.ry, r, true); });
    if (!repaired) {
      // the breach: the bank washed out between two angles of the shoreline
      c.beginPath();
      for (var ga2 = 0.62; ga2 <= 1.0; ga2 += 0.02) { var q1 = shorePoint(ga2, 0.98, cy); c.lineTo(q1[0], q1[1]); }
      for (var gb = 1.0; gb >= 0.62; gb -= 0.02) { var q2 = shorePoint(gb, 1.13 + 0.03 * Math.sin(gb * 40), cy + 6); c.lineTo(q2[0], q2[1]); }
      c.closePath(); c.fillStyle = lin(c, 0, 400, 0, 470, '#7a5a36', '#9a7a4e'); c.fill();
      c.save(); c.clip(); for (var cr2 = 0; cr2 < 160; cr2++) { c.fillStyle = r() < 0.5 ? 'rgba(50,32,16,.4)' : 'rgba(210,180,130,.4)'; c.beginPath(); c.arc(548 + r() * 95, 392 + r() * 80, 0.6 + r() * 1.6, 0, 7); c.fill(); } c.restore();
      for (var pb = 0; pb < 7; pb++) stone(c, 566 + r() * 60, 446 + r() * 18, 2.5 + r() * 2.5, 1.8 + r(), r, false);
    }
  }
  function steppingStones(c) { var r = rng(61); [[250, 150], [282, 141], [314, 136]].forEach(function (p) { stone(c, p[0], p[1], 13, 6.5, r, true); }); }
  function treeSite(c, x, y, fert) {
    var r = rng(x * 7 + y);
    c.fillStyle = 'rgba(30,60,10,.25)'; c.beginPath(); c.ellipse(x + 3, y + 21, 32, 9, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(x, y + 16, 29, 11, 0, 0, 7); c.fillStyle = lin(c, 0, y + 5, 0, y + 27, fert ? '#5a3a20' : '#a77a4a', fert ? '#3a2412' : '#74502c'); c.fill();
    c.save(); c.clip(); for (var i = 0; i < 70; i++) { c.fillStyle = r() < 0.5 ? 'rgba(30,15,5,.4)' : 'rgba(210,170,120,.35)'; c.beginPath(); c.arc(x + (r() - 0.5) * 58, y + 16 + (r() - 0.5) * 22, 0.6 + r() * 1.3, 0, 7); c.fill(); } c.restore();
    c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
  }

  // Static scenery is painted once into its own canvas and redrawn only when the farm changes.
  var CLEAR_LEN = 6.5;   // seconds Kreos spends pulling the dam apart, one branch at a time
  var VS = null, V = null, DAMFADE = -99, FILL = 0, STREAMX = 1e4, FILL_S = 16;
  // fish shown in the pond: new fish slip in (and sold fish leave) only when Kreos finishes that job
  var FV = null, LITV = null;   // LITV: litter shown, so a piece stays until Kreos has finished picking it up
  function fishCounts() { var o = {}; M.ORDER.forEach(function (k) { o[k] = S.fish[k].n; }); return o; }
  function fishN(k) { return FV ? FV[k] : S.fish[k].n; }
  function snapshot() { return JSON.parse(JSON.stringify({ flags: S.flags, today: S.today, ducks: S.ducks, trees: S.trees, pond: { water: S.pond.water }, dead: S.dead, litter: S.litter, fishN: fishCounts(), inv: S.inv, coins: S.coins })); }
  // The water line shown on screen. A top-up raises it slowly, and only while the gate is
  // open; drops (evaporation overnight) show at once.
  var WL = { v: null, last: 0 };
  function shownWater() { return WL.v === null ? S.pond.water : WL.v; }
  function stepWater() {
    var now = performance.now() / 1000, dt = Math.min(0.1, now - WL.last); WL.last = now;
    var target = (VS && VS.pond ? VS.pond.water : S.pond.water);
    if (WL.v === null || target < WL.v || prefs.reducedMotion) WL.v = target;
    else if (target > WL.v && GATE.g > 0.6) WL.v = Math.min(target, WL.v + dt * 3);
  }
  // Jobs wait in line for Kreos. Each job's change appears when Kreos gets there, and
  // Kreos finishes it (including its animation) before starting the next one.
  var DOING = { clearInlet: 'Clearing the inlet', repairBank: 'Repairing the bank', fillPond: 'Opening the gate', topUp: 'Topping up the water', aerate: 'Starting the aerator',
    recoverMud: 'Recovering mud', skimLeaves: 'Skimming leaves', clearSnow: 'Clearing snow off the ice', stock: 'Adding fish', sellFish: 'Catching fish to sell', buyPellets: 'Buying pellets', gatherGrass: 'Gathering grass', buildDucks: 'Building the duck house',
    sellEggs: 'Selling eggs', collectEggs: 'Collecting eggs', plantTree: 'Planting a mulberry', fertilize: 'Spreading mud', harvestTree: 'Picking leaves', pickBerries: 'Picking mulberries', sellLeaves: 'Selling leaves', helpVisitor: 'Helping the visitor', friendHelp: 'Getting help from a friend', netDead: 'Netting the dead fish', pickUp: 'Tidying up', buryDead: 'Burying the fish', digTreasure: 'Digging at the X' };
  function doing(name, args) { if (name === 'duckAccess') return args && args[0] ? 'Letting the ducks onto the pond' : 'Bringing the ducks off the pond'; return DOING[name] || 'Working'; }
  var PLANT = [-99, -99, -99];
  var JQ = [], BUILD = { at: -99, len: 5 };
  function building() { return performance.now() / 1000 - BUILD.at < BUILD.len; }
  function reveal(next) {
    var to = next || S, now = performance.now() / 1000;
    if (VS && !VS.flags.inletClear && to.flags.inletClear) DAMFADE = now;
    if (VS && !VS.ducks.built && to.ducks.built) BUILD.at = now;
    // the water starts running when Kreos opens the gate, not when the job was tapped
    if (VS && !VS.flags.filling && !VS.flags.filled && to.flags.filling && S.flags.filling && !S.flags.filled) { S.flags.fillAt = S.day + (S.time || 0); S.pond.water = 0; }
    if (VS) VS.trees.forEach(function (t0, i) { if (!t0.planted && to.trees[i].planted) PLANT[i] = now; });
    VS = next || null;
    render();
  }
  function release() { FV = null; LITV = null; JQ = []; KW.job = null; LS = null; reveal(null); }
  // Jobs whose change IS the animation (the gate wheel, the dam coming apart, the duck house going up, a tree
  // being planted, ducks walking to the water, the aerator starting) show it when Kreos arrives. Every other
  // job's result appears only when Kreos has finished the animation.
  var SHOW_ON_ARRIVAL = /^(fillPond|topUp|clearInlet|repairBank|buildDucks|plantTree|duckAccess|aerate|music)$/;
  function arrive() { if (JQ.length) { if (SHOW_ON_ARRIVAL.test(JQ[0].name)) reveal(JQ.length > 1 ? JQ[0].after : null); if (JQ[0].run) { JQ[0].run(); JQ[0].run = null; } } }
  // Kreos walks over to the record player to start, stop, or change the song (no time passes)
  function musicJob(kind) {
    var run = function () { if (kind === 'skip') nextSong(true); else toggleMusic(); };
    if (prefs.reducedMotion) return run();
    if (JQ.some(function (j) { return j.name === 'music'; })) return toast('Kreos is already heading to the record player.');
    if (!VS) VS = snapshot(); if (!LS) LS = snapshot();
    JQ.push({ name: 'music', args: [kind], after: snapshot(), msg: null, run: run });
    if (JQ.length === 1) kreosGo('music', [kind]);
    toast((kind === 'skip' ? 'Changing the song' : prefs.music && !audio.paused ? 'Stopping the music' : 'Putting on a record') + '…' + (JQ.length > 1 ? ' (next in line)' : ''));
  }
  // The job is complete the moment Kreos's work animation ends (before walking back to the path): the
  // clock moves on, the result shows in the scene and in the labels, and the result message appears.
  function finishJob() {
    var j = JQ[0]; if (!j || j.finished) return; j.finished = true;
    var rest = JQ.slice(1);
    if (j.hour) { advance(HOUR); save(); }
    if (j.name === 'pickUp') LITV = rest.some(function (q) { return q.name === 'pickUp'; }) ? j.after.litter : null;
    if (/^(stock|sellFish)$/.test(j.name)) FV = rest.some(function (q) { return /^(stock|sellFish)$/.test(q.name); }) ? j.after.fishN : null;
    LS = rest.length ? j.after : null;
    if (!SHOW_ON_ARRIVAL.test(j.name)) reveal(rest.length ? j.after : null);
    render();   // counters and coins change the moment the job is done
    if (j.msg) toast(j.msg + (rest.length ? ' Now: ' + doing(rest[0].name, rest[0].args).toLowerCase() + '…' : ''));
    if (j.name === 'digTreasure') showTreasure();
  }
  function nextJob() {
    finishJob();
    KW.job = null; JQ.shift();
    if (JQ.length) kreosGo(JQ[0].name, JQ[0].args); else reveal(null);
  }
  // true while the current job's animation is still playing
  function jobBusy() {
    var now = performance.now() / 1000, j = KW.job;
    if (!j) return false;
    if (j === 'fillPond') return GATE.g < 0.95;
    if (j === 'topUp') return GATE.g < 0.95 || shownWater() < (VS ? VS.pond.water : S.pond.water) - 0.3;
    if (j === 'duckAccess') return now - DK.start < DK.len(V.ducks.n);
    if (j === 'clearInlet') return now - DAMFADE < CLEAR_LEN;
    if (j === 'buildDucks') return building();
    if (j === 'plantTree') return PLANT.some(function (a) { return now - a < 4; });
    return false;
  }
  var sceneCache = {}, sceneKey = {};
  function scenery(wet) {
    var up = V.ducks.built && !building();
    var key = [cv.width, cv.height, wet, up, V.flags.bankRepaired, wet ? lookKey(LOOK) : '', LOOK && LOOK.w.winter < 0.2 && LOOK.leafCover > 0.6].concat(V.trees.map(function (t) { return t.planted + '' + t.fert; })).join('|');
    if (key === sceneKey[wet]) return sceneCache[wet];
    var g = document.createElement('canvas'); g.width = cv.width; g.height = cv.height;
    var c = g.getContext('2d'), s = cv.width / W; c.drawImage(ground(wet), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    woodsEdge(c);
    fence(c, 14, 786, 44, 16, [BGATE.x0, BGATE.x1]);
    backGate(c);
    if (wet && LOOK && LOOK.snow > 0.12) fenceSnow(c, LOOK.snow);
    bedBase(c, wet);
    streamBed(c, wet);
    rim(c, wet, V.flags.bankRepaired);
    if (up) { duckHouse(c, 72, 84); if (wet && LOOK && LOOK.snow > 0.12) roofSnow(c, 72, 84, LOOK.snow); } else buildSite(c);
    hay(c, 186, 92);
    steppingStones(c);
    [[90, 446], [260, 495], [735, 324]].forEach(function (p, i) { treeSite(c, p[0], p[1], V.trees[i].planted && V.trees[i].fert); });
    if (wet) recolor(g, LOOK);
    sceneCache[wet] = g; sceneKey[wet] = key; return g;
  }

  // --- water: depth, sky reflection, moving caustic light, glints, murk
  // the spreading water during the first fill: a lumpy, uneven puddle rather than a neat oval
  function blobPath(c, E, grow) {
    c.beginPath();
    for (var k = 0; k <= 72; k++) {
      var th = k / 72 * Math.PI * 2, w = 1 + 0.13 * Math.sin(3 * th + 0.7) + 0.08 * Math.sin(5 * th + 2.1) + 0.05 * Math.sin(8 * th + 4.0);
      c.lineTo(E[0] + Math.cos(th) * (E[2] * w + grow), E[1] + Math.sin(th) * (E[3] * w + grow * E[3] / E[2]));
    }
    c.closePath();
  }
  function water(c, t) {
    var lvl = 0.9 + 0.1 * shownWater() / 100, rx = POND.rx * lvl, ry = POND.ry * lvl, cy = POND.y + 4;
    var murk = Math.min(1, S.pond.sediment / 80 + Math.max(0, S.pond.phyto - 70) / 60);
    c.save(); shorePath(c, lvl, cy, 0); c.clip();
    var g = c.createLinearGradient(0, cy - ry, 0, cy + ry);
    g.addColorStop(0, '#16749e'); g.addColorStop(0.45, '#2aa6d2'); g.addColorStop(1, '#79d6ef');
    c.fillStyle = g; c.fillRect(POND.x - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 2 + 40);
    var d = c.createRadialGradient(POND.x, cy + 10, 10, POND.x, cy, rx); d.addColorStop(0, 'rgba(4,50,80,.32)'); d.addColorStop(1, 'rgba(4,50,80,0)');
    c.fillStyle = d; c.fillRect(POND.x - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 2 + 40);
    c.strokeStyle = 'rgba(200,250,255,.13)'; c.lineWidth = 1.6;
    for (var i = 0; i < 22; i++) {
      var bx = POND.x - rx + ((i * 97 + t * 9) % (rx * 2)), by = cy - ry + ((i * 53) % (ry * 2)), w = 18 + (i % 4) * 6;
      c.beginPath(); for (var k = 0; k <= 10; k++) { var a = k / 10 * Math.PI * 2; c.lineTo(bx + Math.cos(a) * w * (0.8 + 0.25 * Math.sin(a * 3 + t * 1.3 + i)), by + Math.sin(a) * w * 0.4 * (0.8 + 0.25 * Math.cos(a * 2 + t + i))); } c.stroke();
    }
    var sky = c.createLinearGradient(0, cy - ry, 0, cy - ry * 0.4); sky.addColorStop(0, 'rgba(255,255,255,.3)'); sky.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sky; c.fillRect(POND.x - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 0.7);
    // a soft light rim where water meets sand
    shorePath(c, lvl, cy, 0); c.lineWidth = 5; c.strokeStyle = 'rgba(190,235,240,.35)'; c.stroke();
    if (murk > 0) { c.fillStyle = 'rgba(70,120,60,' + (murk * 0.45) + ')'; c.fillRect(POND.x - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 2 + 40); }
    c.restore();
    shorePath(c, lvl, cy, 0); c.lineWidth = 1; c.strokeStyle = 'rgba(90,70,40,.35)'; c.stroke();
    return { rx: rx, ry: ry, cy: cy, lvl: lvl };
  }
  // algae bloom: too much plant plankton turns the water pea-green, with scum drifting on top
  // A dead fish left in the pond: it sinks on the first day, floats up bloated and pale for
  // a few days with flies and an oily sheen, then sinks again as it rots away.
  function deadPos(d, i) {
    var h = (d.day * 61 + i * 97 + M.ORDER.indexOf(d.k) * 17) % 240, v = (d.day * 29 + i * 47) % 100;
    return [POND.x - 130 + h, POND.y - 45 + v];
  }
  function deadAt(x, y) {
    var list = (V || S).dead || [];
    for (var i = 0; i < list.length; i++) { var q = deadPos(list[i], i); if (Math.hypot(x - q[0], (y - q[1]) * 1.4) < 30) return true; }
    return false;
  }
  function floaters(c, t) {
    var list = (V || S).dead || []; if (!list.length) return;
    list.forEach(function (d, i) {
      var age = S.day - d.day, q = deadPos(d, i), L = FISH[d.k], drift = prefs.reducedMotion ? 0 : t;
      var x = q[0] + Math.sin(drift * 0.12 + i) * 10, y = q[1] + Math.sin(drift * 0.3 + i * 2) * 1.5;
      c.save(); c.translate(x, y);
      if (age <= 1 || age >= 5) {   // on the bottom: a dim shape seen through the water
        var sz = age >= 5 ? 0.8 : 1;
        c.globalAlpha = age >= 5 ? 0.22 : 0.32; c.scale(sz, sz); c.rotate(0.4);
        c.fillStyle = '#20343a'; c.beginPath(); c.ellipse(0, 0, 18, 6, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.moveTo(-16, 0); c.lineTo(-25, -6); c.lineTo(-25, 6); c.closePath(); c.fill();
        if (!prefs.reducedMotion) { var bp = (t * 0.4 + i * 0.3) % 1; c.globalAlpha = 0.7 * (1 - bp); c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.arc(6, -8 - bp * 22, 1.6 + bp, 0, Math.PI * 2); c.stroke(); }
        c.restore(); return;
      }
      var bloat = 1 + 0.09 * Math.min(age - 1, 3);
      // oily sheen spreading on the water around it
      c.globalAlpha = 0.35; c.strokeStyle = '#e9d9ff'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 3, 30 * bloat, 8 * bloat, 0, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 0.18; c.fillStyle = '#c9e7a0'; c.beginPath(); c.ellipse(0, 3, 30 * bloat, 8 * bloat, 0, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1; c.rotate(Math.sin(drift * 0.5 + i) * 0.12); c.scale(bloat, bloat);
      // belly up, swollen and pale
      c.fillStyle = age >= 3 ? '#d8d3c4' : L.belly; c.beginPath(); c.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(60,60,50,.45)'; c.lineWidth = 0.8; c.stroke();
      c.fillStyle = age >= 3 ? '#b9b2a0' : L.fin; c.beginPath(); c.moveTo(-16, 0); c.lineTo(-25, -6); c.lineTo(-25, 6); c.closePath(); c.fill();
      c.strokeStyle = '#2f3541'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(9, -3); c.lineTo(13, 1); c.moveTo(13, -3); c.lineTo(9, 1); c.stroke();
      c.restore();
      // flies once it starts to smell
      if (age >= 3) {
        c.fillStyle = '#1c1c1c';
        for (var fl = 0; fl < 2 + Math.min(age - 3, 2) * 2; fl++) {
          var fa = prefs.reducedMotion ? fl * 1.7 : t * (3 + fl * 0.7) + fl * 1.7;
          c.beginPath(); c.arc(x + Math.cos(fa) * (14 + fl * 3), y - 16 + Math.sin(fa * 1.3) * 7, 1.4, 0, Math.PI * 2); c.fill();
        }
      }
    });
  }
  // litter and sticks lying around the yard until Kreos tidies them
  function litterAt(x, y) {
    if (S.day < 2) return -1;
    var got = LITV || (V || S).litter || [];
    for (var i = 0; i < M.LITTER.length; i++) { if (got[i] || S.litter[i]) continue; var L = M.LITTER[i]; if (Math.hypot(x - L.x, (y - L.y) * 1.3) < 22) return i; }
    return -1;
  }
  function litter(c) {
    if (S.day < 2) return;   // the litter turns up on day 2
    var got = LITV || (V || S).litter || [];
    M.LITTER.forEach(function (L, i) {
      if (got[i]) return; var x = L.x, y = L.y, r = rng(900 + i);
      c.save(); c.translate(x, y);
      c.fillStyle = 'rgba(20,60,10,.22)'; c.beginPath(); c.ellipse(1, 3, 14, 3.5, 0, 0, Math.PI * 2); c.fill();
      if (L.kind === 'stick') {
        c.rotate((r() - 0.5) * 0.8); c.strokeStyle = '#6b4622'; c.lineWidth = 3.2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-15, 1); c.lineTo(15, -1); c.stroke(); c.lineWidth = 2; c.beginPath(); c.moveTo(4, 0); c.lineTo(10, -7); c.stroke();
        c.strokeStyle = '#a77548'; c.lineWidth = 1; c.beginPath(); c.moveTo(-13, 0); c.lineTo(12, -1.5); c.stroke();
      } else if (L.kind === 'can') {
        c.rotate(0.3); c.fillStyle = '#d63a3a'; c.fillRect(-7, -4, 14, 8); c.fillStyle = '#c9d0d8'; c.beginPath(); c.ellipse(7, 0, 2, 4, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff'; c.fillRect(-3, -1.5, 6, 3);
      } else if (L.kind === 'bottle') {
        c.rotate(-0.25); c.fillStyle = 'rgba(70,160,90,.85)'; c.beginPath(); c.ellipse(-2, 0, 9, 4, 0, 0, Math.PI * 2); c.fill(); c.fillRect(6, -1.6, 7, 3.2);
        c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(-7, -2.5, 8, 1.2);
      } else {
        c.fillStyle = i % 2 ? '#f2c14e' : '#4aa3df'; c.beginPath(); for (var k = 0; k < 9; k++) { var a = k / 9 * Math.PI * 2, rr = 4.5 + r() * 3.5; c.lineTo(Math.cos(a) * rr * 1.3, Math.sin(a) * rr * 0.8); } c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.8; c.stroke();
      }
      c.restore();
    });
  }
  // Monarch butterflies arrive once the pond is a living ecosystem. They drift between the trees and
  // flowers by day and roost out of sight at night.
  var MONARCH_HOME = [[90, 380], [260, 430], [735, 260], [655, 130], [480, 470], [150, 200]];
  function monarchs(c, t) {
    if (!S.milestones.living || isNight(S.time || 0) || (LOOK && LOOK.w.spring + LOOK.w.summer < 0.5)) return;   // monarchs leave in fall
    for (var i = 0; i < 6; i++) {
      var h = MONARCH_HOME[i], tt = prefs.reducedMotion ? i : t * (0.35 + i * 0.04) + i * 2.1;
      var x = h[0] + Math.sin(tt) * 46 + Math.sin(tt * 2.3 + i) * 14, y = h[1] + Math.sin(tt * 1.7 + 1) * 22 + Math.cos(tt * 3.1) * 6 - 20;
      var dir = Math.cos(tt) >= 0 ? 1 : -1, flap = prefs.reducedMotion ? 1 : 0.25 + 0.75 * Math.abs(Math.sin(t * 9 + i * 1.3));
      c.save(); c.translate(x, y); c.scale(dir, 1);
      c.fillStyle = 'rgba(20,60,10,.15)'; c.beginPath(); c.ellipse(0, 26, 4 * flap + 1, 1.3, 0, 0, Math.PI * 2); c.fill();
      [[-1, 1], [1, 1]].forEach(function (sd) {
        c.save(); c.scale(sd[0] * flap, 1);
        // forewing and hindwing: orange with black veins and a black, white-spotted edge
        c.fillStyle = '#1b1b1b'; c.beginPath(); c.moveTo(0, -1); c.quadraticCurveTo(7, -9, 10, -5); c.quadraticCurveTo(10, 0, 1, 1); c.fill();
        c.fillStyle = '#f28c1c'; c.beginPath(); c.moveTo(0.6, -1); c.quadraticCurveTo(6.4, -7.6, 8.8, -4.6); c.quadraticCurveTo(8.6, -0.6, 1, 0.6); c.fill();
        c.fillStyle = '#1b1b1b'; c.beginPath(); c.moveTo(0, 0.5); c.quadraticCurveTo(7, 1, 7, 5); c.quadraticCurveTo(4, 7, 0.5, 2); c.fill();
        c.fillStyle = '#e8781a'; c.beginPath(); c.moveTo(0.6, 1); c.quadraticCurveTo(6, 1.6, 6, 4.6); c.quadraticCurveTo(3.8, 6, 1, 2.2); c.fill();
        c.strokeStyle = '#1b1b1b'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(1, -0.5); c.lineTo(8, -4.5); c.moveTo(1, 0); c.lineTo(6, -6); c.moveTo(1, 1.5); c.lineTo(5.5, 4.5); c.stroke();
        c.fillStyle = '#fff'; [[9.2, -4.6], [8.4, -6.2], [6.6, 4.6], [4.6, 5.8]].forEach(function (d) { c.beginPath(); c.arc(d[0], d[1], 0.45, 0, Math.PI * 2); c.fill(); });
        c.restore();
      });
      c.fillStyle = '#111'; c.beginPath(); c.ellipse(0, 0.5, 0.9, 3.4, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(0, -2.6); c.lineTo(-1.4, -5.4); c.moveTo(0, -2.6); c.lineTo(1.4, -5.4); c.stroke();
      c.restore();
    }
  }
  // a little record player in the corner: tap it to play or stop, tap the song name to skip
  var RP = { x: 742, y: 488 };
  function recordPlayer(c, t) {
    var x = RP.x, y = RP.y, on = prefs.music && !audio.paused, spin = on && !prefs.reducedMotion ? t * 3.5 : 0;
    c.fillStyle = 'rgba(20,60,10,.3)'; c.beginPath(); c.ellipse(x + 3, y + 22, 40, 9, 0, 0, Math.PI * 2); c.fill();
    if (rainingOut()) umbrella(c, x, y, t);   // a gag: in the rain the record player gets its own umbrella
    c.fillStyle = '#8a5a2e'; c.fillRect(x - 36, y + 2, 72, 18);                       // cabinet front
    c.fillStyle = '#b98550'; c.beginPath(); c.moveTo(x - 36, y + 2); c.lineTo(x - 30, y - 20); c.lineTo(x + 30, y - 20); c.lineTo(x + 36, y + 2); c.closePath(); c.fill();   // top
    c.fillStyle = '#6b4622'; for (var k = 0; k < 3; k++) { c.beginPath(); c.arc(x - 24 + k * 8, y + 11, 2.2, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#1d1f24'; c.beginPath(); c.ellipse(x - 4, y - 9, 21, 8.5, 0, 0, Math.PI * 2); c.fill();       // record
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 0.8; [16, 12].forEach(function (rr) { c.beginPath(); c.ellipse(x - 4, y - 9, rr, rr * 0.4, 0, spin, spin + 2.2); c.stroke(); });
    c.fillStyle = '#e8434f'; c.beginPath(); c.ellipse(x - 4, y - 9, 6, 2.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(x - 4 + Math.cos(spin) * 3.5, y - 9 + Math.sin(spin) * 1.4, 1.3, 0.8, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#c9d0d8'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 26, y - 16); c.lineTo(x + 24, y - 8); c.lineTo(on ? x + 8 : x + 18, on ? y - 7 : y - 3); c.stroke();   // tone arm
    if (on && !prefs.reducedMotion) { c.fillStyle = '#8c52ff'; c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'center'; for (var n = 0; n < 2; n++) { var nf = (t * 0.5 + n / 2) % 1; c.globalAlpha = 1 - nf; c.fillText(n ? '♫' : '♪', x - 14 + n * 22, y - 22 - nf * 26); } c.globalAlpha = 1; }
    // song name tag (tap to skip)
    var label = on ? SONGS[song].name + '  ›' : 'Tap to play';
    c.font = '800 10px "Avenir Next", system-ui, sans-serif'; var tw = c.measureText(label).width + 14;
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.roundRect ? c.roundRect(x - tw / 2, y + 26, tw, 16, 8) : c.rect(x - tw / 2, y + 26, tw, 16); c.fill();
    c.fillStyle = '#18202b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x, y + 34.5); c.textBaseline = 'alphabetic';
  }
  // music notes rising from whatever is playing. flip: -1 in the living room, which is drawn mirrored
  function musicNotes(c, x, y, t, flip) {
    if (prefs.reducedMotion) return;
    c.save(); c.font = '700 14px system-ui, sans-serif'; c.textAlign = 'center';
    for (var n = 0; n < 2; n++) { var nf = (t * 0.5 + n / 2) % 1; c.globalAlpha = 1 - nf; c.fillStyle = n ? '#ff5a6e' : '#8c52ff'; c.save(); c.translate(x - 12 + n * 24 + Math.sin(t * 2 + n) * 4, y - nf * 30); c.scale(flip || 1, 1); c.fillText(n ? '♫' : '♪', 0, 0); c.restore(); }
    c.restore();
  }
  function playingHere() { return prefs.music && !audio.paused; }
  // the house's record player: a wooden console with a speaker grille, a turntable on top and a few records leaning on it
  var RECP = { x: 605, y: 346 };   // in the living room's unflipped layout, against the back wall behind the armchair
  function homeRecordPlayer(c, t) {
    var x = RECP.x, y = RECP.y, on = playingHere(), spin = on && !prefs.reducedMotion ? t * 3.5 : 0, r = rng(61);
    c.fillStyle = 'rgba(40,25,10,.28)'; c.beginPath(); c.ellipse(x, y + 1, 54, 6, 0, 0, 7); c.fill();
    c.fillStyle = '#5a3a1e'; [[x - 40, y - 8], [x + 36, y - 8]].forEach(function (l) { c.fillRect(l[0], l[1], 4, 9); });   // legs
    plank(c, x - 48, y - 50, 96, 44, '#b47a44', '#7e4e26', r, false);   // the cabinet
    c.fillStyle = lin(c, 0, y - 46, 0, y - 10, '#e9d6b4', '#c9b08a'); c.fillRect(x - 42, y - 44, 40, 32);   // speaker cloth
    c.strokeStyle = 'rgba(110,80,45,.35)'; c.lineWidth = 0.8; for (var g = 0; g < 7; g++) { c.beginPath(); c.moveTo(x - 41 + g * 6, y - 44); c.lineTo(x - 41 + g * 6, y - 12); c.stroke(); }
    c.strokeStyle = 'rgba(70,40,15,.5)'; c.lineWidth = 1; c.strokeRect(x + 4, y - 44, 18, 32); c.strokeRect(x + 24, y - 44, 18, 32);   // two little doors
    c.fillStyle = '#ffd27a'; [[x + 19, y - 28], [x + 27, y - 28]].forEach(function (k) { c.beginPath(); c.arc(k[0], k[1], 1.8, 0, 7); c.fill(); });
    c.fillStyle = '#d9a86a'; c.fillRect(x - 50, y - 54, 100, 6);   // the top
    // records leaning against the side
    [['#3fa7c9', -2], ['#ff5a6e', 2], ['#ffd23f', 6]].forEach(function (rc, i) { c.save(); c.translate(x + 56 + i * 3, y); c.rotate(-0.12 + i * 0.05); c.fillStyle = rc[0]; c.fillRect(-1, -30, 7, 30); c.restore(); });
    // the turntable
    c.fillStyle = '#3a3f48'; c.fillRect(x - 38, y - 62, 64, 9); c.fillStyle = '#4b515c'; c.beginPath(); c.ellipse(x - 6, y - 62, 32, 7, 0, 0, 7); c.fill();
    c.fillStyle = '#16181d'; c.beginPath(); c.ellipse(x - 8, y - 64, 25, 6, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 0.8; [19, 13].forEach(function (rr) { c.beginPath(); c.ellipse(x - 8, y - 64, rr, rr * 0.24, 0, spin, spin + 2.4); c.stroke(); });
    c.fillStyle = '#ff5a6e'; c.beginPath(); c.ellipse(x - 8, y - 64, 6, 1.6, 0, 0, 7); c.fill();
    c.strokeStyle = '#d6dbe2'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 22, y - 66); c.lineTo(x + 20, y - 62); c.lineTo(on ? x + 4 : x + 16, on ? y - 63 : y - 58); c.stroke();
    if (on) musicNotes(c, x - 8, y - 72, t, -1);
  }
  // the old-school boombox found in the garage: two big speakers, a tape deck, a handle and an antenna
  function boombox(c, x, y, k, t, on) {
    c.save(); c.translate(x, y); c.scale(k, k);
    c.fillStyle = 'rgba(25,20,15,.3)'; c.beginPath(); c.ellipse(0, 1, 46, 6, 0, 0, 7); c.fill();
    c.strokeStyle = '#9aa3ae'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(24, -40); c.lineTo(40, -70); c.stroke(); c.fillStyle = '#c9d0d8'; c.beginPath(); c.arc(40, -70, 2, 0, 7); c.fill();   // antenna
    c.strokeStyle = '#2a2e35'; c.lineWidth = 5; c.beginPath(); c.moveTo(-26, -40); c.lineTo(-22, -52); c.lineTo(22, -52); c.lineTo(26, -40); c.stroke();   // handle
    c.beginPath(); if (c.roundRect) c.roundRect(-44, -42, 88, 42, 6); else c.rect(-44, -42, 88, 42); c.fillStyle = lin(c, 0, -42, 0, 0, '#c43a3a', '#8a1f24'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    var pump = on && !prefs.reducedMotion ? Math.max(0, Math.sin(t * 8.4)) * 1.6 : 0;
    [-27, 27].forEach(function (sx) {
      c.fillStyle = '#23262c'; c.beginPath(); c.arc(sx, -20, 14.5, 0, 7); c.fill();
      c.fillStyle = '#3a3f48'; c.beginPath(); c.arc(sx, -20, 10 + pump, 0, 7); c.fill();
      c.fillStyle = '#c9d0d8'; c.beginPath(); c.arc(sx, -20, 3.4, 0, 7); c.fill();
    });
    c.fillStyle = '#1d2026'; c.fillRect(-10, -34, 20, 13); c.fillStyle = '#fbf0d4'; c.fillRect(-8, -32, 16, 9);   // tape
    c.fillStyle = '#3a3f48'; [-4, 4].forEach(function (rx) { c.beginPath(); c.arc(rx, -27.5, 2.2, 0, 7); c.fill(); });
    c.fillStyle = '#ffd23f'; for (var b = 0; b < 4; b++) c.fillRect(-9 + b * 5, -16, 3.6, 4);   // buttons
    c.fillStyle = on ? '#7cf06a' : '#3a5a34'; c.beginPath(); c.arc(0, -6, 1.8, 0, 7); c.fill();
    c.restore();
    if (on) musicNotes(c, x, y - 76 * k, t);
  }
  // the DJ booth at the front of the market: Efikas behind two turntables, with a speaker on each side
  var DJ = { x: 400, y: 548 };
  function djBooth(c, t, here) {
    var x = DJ.x, y = DJ.y, on = playingHere(), bop = on && !prefs.reducedMotion ? Math.abs(Math.sin(t * 4.2)) * 3 : 0, spin = on && !prefs.reducedMotion ? t * 3.5 : 0;
    [-1, 1].forEach(function (sd) {   // the speakers
      var sx = x + sd * 78; c.fillStyle = 'rgba(30,25,15,.3)'; c.beginPath(); c.ellipse(sx, y + 1, 20, 4, 0, 0, 7); c.fill();
      c.fillStyle = '#2a2e35'; c.fillRect(sx - 16, y - 54, 32, 54);
      c.fillStyle = '#3a3f48'; c.beginPath(); c.arc(sx, y - 18, 11 + (on && !prefs.reducedMotion ? Math.max(0, Math.sin(t * 8.4 + sd)) * 1.5 : 0), 0, 7); c.fill(); c.beginPath(); c.arc(sx, y - 42, 6, 0, 7); c.fill();
      c.fillStyle = '#8c52ff'; c.beginPath(); c.arc(sx, y - 18, 3, 0, 7); c.fill();
    });
    if (here) {
      drawFriend(c, 'efikas', x, y - 26 - bop, t, 0.92, { wave: !on && (t % 9) < 1.2 });
      // headphones over the head
      var hy = y - 26 - bop + KP.headY * 0.92;
      c.strokeStyle = '#2a2e35'; c.lineWidth = 4; c.beginPath(); c.arc(x, hy + 2, 27, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
      c.fillStyle = '#ff5a6e'; [-1, 1].forEach(function (sd) { c.beginPath(); c.ellipse(x + sd * 26, hy + 8, 5.5, 8, 0, 0, 7); c.fill(); c.strokeStyle = '#2a2e35'; c.lineWidth = 1.2; c.stroke(); });
    }
    // the table: a purple front with the DJ sign, two decks on top
    c.fillStyle = 'rgba(30,25,15,.3)'; c.beginPath(); c.ellipse(x, y + 1, 60, 6, 0, 0, 7); c.fill();
    c.fillStyle = '#3a3f48'; c.fillRect(x - 56, y - 36, 112, 7);
    [-28, 28].forEach(function (dx) {
      c.fillStyle = '#16181d'; c.beginPath(); c.ellipse(x + dx, y - 37, 18, 4.5, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 0.8; c.beginPath(); c.ellipse(x + dx, y - 37, 12, 3, 0, spin + dx, spin + dx + 2.2); c.stroke();
      c.fillStyle = dx < 0 ? '#ffd23f' : '#3fa7c9'; c.beginPath(); c.ellipse(x + dx, y - 37, 4, 1.2, 0, 0, 7); c.fill();
    });
    c.beginPath(); if (c.roundRect) c.roundRect(x - 54, y - 30, 108, 30, 4); else c.rect(x - 54, y - 30, 108, 30); c.fillStyle = lin(c, 0, y - 30, 0, y, '#a77bff', '#6b34d9'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#fff'; c.font = '900 13px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(here ? 'DJ EFIKAS' : 'BACK TOMORROW', x, y - 14.5); c.textBaseline = 'alphabetic';
    if (on) musicNotes(c, x, y - 110, t);
  }
  function rainingOut() { var wx = M.weather(S); return !!(wx && wx.id === 'rain' && !isNight(S.time || 0)); }
  // a little striped beach umbrella stuck in the grass behind the pond's record player, rocking in the wind
  function umbrella(c, x, y, t) {
    var sway = prefs.reducedMotion ? 0 : Math.sin(t * 1.3) * 0.05, R = 44, n = 6;
    c.save(); c.translate(x + 30, y - 8); c.rotate(-0.45 + sway);   // the pole, planted behind the cabinet
    c.strokeStyle = '#6b4a26'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -54); c.stroke();
    c.translate(0, -54); c.rotate(0.45);   // the canopy stays nearly level
    var dome = function () {
      c.beginPath(); c.moveTo(-R, 0); c.bezierCurveTo(-R, -22, -R * 0.45, -30, 0, -30); c.bezierCurveTo(R * 0.45, -30, R, -22, R, 0);
      for (var k = n - 1; k >= 0; k--) { var xa = -R + (k + 1) * 2 * R / n, xb = xa - 2 * R / n; c.quadraticCurveTo((xa + xb) / 2, -7, xb, 0); }
      c.closePath();
    };
    c.fillStyle = 'rgba(20,40,60,.16)'; c.beginPath(); c.ellipse(0, 4, R, 5, 0, 0, 7); c.fill();
    c.save(); dome(); c.clip();
    for (var i = 0; i < n; i++) { c.beginPath(); c.moveTo(0, -46); c.lineTo(-R + i * 2 * R / n, 2); c.lineTo(-R + (i + 1) * 2 * R / n, 2); c.closePath(); c.fillStyle = i % 2 ? '#ffd23f' : '#8c52ff'; c.fill(); }
    c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.ellipse(-14, -20, 16, 5, -0.25, 0, 7); c.fill();
    c.restore();
    dome(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#6b4a26'; c.beginPath(); c.arc(0, -31, 2.6, 0, 7); c.fill();
    if (!prefs.reducedMotion) { c.fillStyle = 'rgba(200,225,245,.85)'; for (var d = 0; d < 4; d++) { var f = (t * 1.4 + d / 4) % 1, dx = [-40, -15, 16, 40][d]; c.globalAlpha = 1 - f; c.beginPath(); c.ellipse(dx, 2 + f * 26, 1.4, 2.4, 0, 0, 7); c.fill(); } c.globalAlpha = 1; }   // drips off the edge
    c.restore();
  }
  function algae(c, t) {
    var bloom = Math.max(0, Math.min(1, (S.pond.phyto - 65) / 30)); if (bloom <= 0) return;
    var lvl = 0.9 + 0.1 * shownWater() / 100, rx = POND.rx * lvl, ry = POND.ry * lvl, cy = POND.y + 4;
    c.save(); shorePath(c, lvl, cy, 0); c.clip();
    // fresh stream water flows in clear and mixes into the green, so the mouth fades rather than meeting it at a hard line
    var st = stream(), mo = st[st.length - 1], A0 = 0.2 + bloom * 0.45;
    var g = c.createRadialGradient(mo.x, mo.y, 0, mo.x, mo.y, 150);
    g.addColorStop(0, 'rgba(96,150,40,0)'); g.addColorStop(0.35, 'rgba(96,150,40,' + (A0 * 0.35).toFixed(3) + ')'); g.addColorStop(1, 'rgba(96,150,40,' + A0.toFixed(3) + ')');
    c.fillStyle = g; c.fillRect(POND.x - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 2 + 40);
    var n = Math.round(6 + bloom * 16);
    for (var i = 0; i < n; i++) {
      var bx = POND.x - rx + ((i * 131 + t * 3) % (rx * 2)), by = cy - ry * 0.85 + ((i * 71) % (ry * 1.7)), w = 10 + (i % 5) * 7 * (0.6 + bloom * 0.6);
      if (Math.hypot(bx - mo.x, (by - mo.y) * 1.6) < 80) continue;   // no scum where the stream comes in
      c.fillStyle = i % 3 ? 'rgba(128,170,48,' + (0.35 + bloom * 0.4).toFixed(3) + ')' : 'rgba(170,196,70,' + (0.3 + bloom * 0.4).toFixed(3) + ')';
      c.beginPath(); for (var k = 0; k <= 12; k++) { var a = k / 12 * Math.PI * 2, rr = w * (0.75 + 0.3 * Math.sin(a * 3 + i + t * 0.4)); c.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr * 0.45); } c.fill();
    }
    c.restore();
  }
  function surface(c, t, wv) {
    c.save(); shorePath(c, wv.lvl, wv.cy, 0); c.clip();
    // slow wave lines and sparkling glints on top of the fish
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.2;
    for (var w = 0; w < 9; w++) { var wy = wv.cy - wv.ry * 0.8 + w * wv.ry * 0.2, off = (t * 12 + w * 40) % 80; c.beginPath(); for (var x = POND.x - wv.rx - 80 + off; x < POND.x + wv.rx; x += 80) { c.moveTo(x, wy); c.quadraticCurveTo(x + 20, wy - 3, x + 40, wy); } c.stroke(); }
    for (var k = 0; k < 12; k++) {
      var gx = POND.x - wv.rx * 0.8 + ((k * 89) % (wv.rx * 1.6)), gy = wv.cy - wv.ry * 0.7 + ((k * 41) % (wv.ry * 1.4)), a = 0.5 + 0.5 * Math.sin(t * 2.2 + k * 1.9);
      c.fillStyle = 'rgba(255,255,255,' + (a * 0.8) + ')'; c.beginPath(); c.ellipse(gx, gy, 5 + a * 5, 1.2, 0, 0, 7); c.fill();
    }
    c.restore();
  }
  // --- lily pads with veins and a pink flower, bobbing
  // Pads get nudged by ducks paddling into them and fish rising under them, spin a little,
  // ripple, and drift slowly back to their place.
  var SWIM = [], LASTSWIM = [], PADS = [0, 1, 2, 3].map(function () { return { dx: 0, dy: 0, vx: 0, vy: 0, sp: 0, vs: 0, hit: 0, px: 0, py: 0, last: 0, ring: -9 }; });
  function padPhysics(P, now) {
    var dt = Math.min(0.1, Math.max(0, now - P.last)); P.last = now; if (!dt) return;
    LASTSWIM.forEach(function (w) {
      var ex = P.px - w.x, ey = (P.py - w.y) / 0.55, d = Math.hypot(ex, ey), R = 20 + w.r;
      if (d < R && d > 0.01) {
        var push = (R - d) * (w.fish ? 2.2 : 4);
        P.vx += ex / d * push * dt * 8; P.vy += ey / d * push * dt * 8 * 0.55; P.vs += (ex > 0 ? 1 : -1) * push * dt * 0.05;
        if (P.hit < 0.2) P.ring = now; P.hit = Math.min(1, P.hit + dt * 4);
      }
    });
    P.vx += -P.dx * 0.6 * dt - P.vx * 1.6 * dt; P.vy += -P.dy * 0.6 * dt - P.vy * 1.6 * dt; P.vs += -P.sp * 0.8 * dt - P.vs * 1.5 * dt;
    P.dx = Math.max(-30, Math.min(30, P.dx + P.vx * dt)); P.dy = Math.max(-16, Math.min(16, P.dy + P.vy * dt)); P.sp += P.vs * dt;
    P.hit = Math.max(0, P.hit - dt * 0.8);
  }
  function lily(c, x, y, rot, t, i, flower) {
    var P = PADS[i], now = performance.now() / 1000;
    if (!prefs.reducedMotion) padPhysics(P, now);
    x += P.dx; y += P.dy; rot += P.sp;
    // drifts slowly on the water, turns a little, bobs; flowers sway and breathe
    x += Math.sin(t * 0.13 + i * 2.1) * 4 + Math.sin(t * 0.31 + i) * 1.2;
    y += Math.cos(t * 0.11 + i * 1.3) * 2 + Math.sin(t * 0.9 + i * 1.7) * 0.6;
    P.px = x; P.py = y;
    var bob = Math.sin(t * 0.4 + i) * 0.12 + Math.sin(t * 1.1 + i) * 0.03 + Math.sin(now * 9) * 0.1 * P.hit;
    var hr = now - P.ring; if (hr < 1.4) { var q = hr / 1.4; c.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - q)).toFixed(3) + ')'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(x, y + 1, 18 + q * 30, (18 + q * 30) * 0.55, 0, 0, 7); c.stroke(); }
    var ph = (t * 0.18 + i * 0.27) % 1;
    c.strokeStyle = 'rgba(255,255,255,' + (0.35 * (1 - ph)).toFixed(3) + ')'; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y + 1, 20 + ph * 16, (20 + ph * 16) * 0.55, 0, 0, 7); c.stroke();
    c.save(); c.translate(x, y); c.scale(1, 0.55); c.rotate(rot + bob);
    c.fillStyle = 'rgba(5,40,60,.25)'; c.beginPath(); c.arc(3, 5, 19, 0, 7); c.fill();
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 19, 0.25, Math.PI * 2 - 0.05); c.closePath();
    var g = c.createRadialGradient(-6, -6, 2, 0, 0, 20); g.addColorStop(0, '#9be36e'); g.addColorStop(0.7, '#4fae3c'); g.addColorStop(1, '#2f7d2a'); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(200,255,160,.6)'; c.lineWidth = 1.2; c.stroke();
    c.strokeStyle = 'rgba(30,90,30,.45)'; c.lineWidth = 0.8; for (var v = 0; v < 9; v++) { var a = 0.4 + v * 0.66; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); c.stroke(); }
    c.restore();
    if (flower) {
      var fx = x + 2 + Math.sin(t * 0.7 + i) * 0.8, fy = y - 4, sway = Math.sin(t * 0.6 + i * 1.4) * 0.12 + Math.sin(now * 7 + i) * 0.35 * P.hit, open = 1 + Math.sin(t * 0.5 + i) * 0.1;
      c.save(); c.translate(fx, fy); c.rotate(sway);
      for (var p = 0; p < 8; p++) { var pa = p / 8 * Math.PI * 2 + 0.2; c.save(); c.rotate(pa); c.beginPath(); c.ellipse(0, -5 * open, 2.6, 6 * open, 0, 0, 7); c.fillStyle = lin(c, 0, -11, 0, 0, '#fff0f6', '#ff8fbf'); c.fill(); c.restore(); }
      c.beginPath(); c.arc(0, 0, 2.6, 0, 7); c.fillStyle = '#ffd23f'; c.fill(); c.restore();
    }
  }

  // --- cattails: long leaves and velvety brown heads, swaying
  function cattails(c, x, y, t, i) {
    var sw = Math.sin(t * 1.1 + i) * 2.5;
    for (var l = 0; l < 5; l++) {
      var lx = x + (l - 2) * 3, tip = lx + (l - 2) * 7 + sw, th = y - 30 - (l % 3) * 8;
      c.beginPath(); c.moveTo(lx - 1.5, y); c.quadraticCurveTo(lx + (l - 2) * 2, y - 18, tip, th); c.quadraticCurveTo(lx + (l - 2) * 2 + 2, y - 16, lx + 1.5, y); c.closePath();
      c.fillStyle = lin(c, 0, th, 0, y, '#8fcf5a', '#2f6a22'); c.fill();
    }
    for (var s = 0; s < 2; s++) {
      var sx = x + (s ? 4 : -3), top = y - 48 - s * 8, hx = sx + sw * 1.3;
      c.strokeStyle = '#4f7a2a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx, y); c.quadraticCurveTo(sx + sw * 0.5, (y + top) / 2, hx, top); c.stroke();
      c.beginPath(); c.ellipse(hx, top + 9, 3.6, 9, sw * 0.02, 0, 7); c.fillStyle = lin(c, hx - 4, 0, hx + 4, 0, '#9a6234', '#4e2c14'); c.fill();
      c.strokeStyle = '#6a7a3a'; c.lineWidth = 1; c.beginPath(); c.moveTo(hx, top); c.lineTo(hx + sw * 0.3, top - 7); c.stroke();
    }
  }
  // --- the inlet is a small winding stream from the left edge into the pond
  var streamPts = null;
  function stream() {
    if (streamPts) return streamPts;
    var P = [[-14, 196], [70, 186], [80, 300], [212, 298]], pts = [];
    for (var i = 0; i <= 60; i++) {
      var u = i / 60, m = 1 - u;
      var x = m * m * m * P[0][0] + 3 * m * m * u * P[1][0] + 3 * m * u * u * P[2][0] + u * u * u * P[3][0];
      var y = m * m * m * P[0][1] + 3 * m * m * u * P[1][1] + 3 * m * u * u * P[2][1] + u * u * u * P[3][1];
      pts.push({ x: x, y: y, u: u, w: 12 + 9 * u * u + 2 * Math.sin(u * 17) });
    }
    pts.forEach(function (p, i) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; p.nx = -dy / d; p.ny = dx / d; p.tx = dx / d; p.ty = dy / d; });
    return (streamPts = pts);
  }
  var midRockList = null;
  function midRocks() {
    if (midRockList) return midRockList;
    var pts = stream(), list = [];
    [[5, -0.35, 7], [8, 0.3, 8], [12, -0.1, 5], [17, -0.4, 6], [29, -0.5, 6], [33, -0.3, 5],  [45, -0.45, 6], [49, -0.1, 6]].forEach(function (m) { var p = pts[m[0]]; list.push({ x: p.x + p.nx * p.w * m[1], y: p.y + p.ny * p.w * m[1] * 0.8, rx: m[2], ry: m[2] * 0.6, p: p }); });
    return (midRockList = list);
  }
  function band(c, k, extra) {
    var pts = stream(); c.beginPath();
    pts.forEach(function (p) { c.lineTo(p.x + p.nx * (p.w * k + extra), p.y + p.ny * (p.w * k + extra) * 0.8); });
    for (var i = pts.length - 1; i >= 0; i--) { var p = pts[i]; c.lineTo(p.x - p.nx * (p.w * k + extra), p.y - p.ny * (p.w * k + extra) * 0.8); }
    c.closePath();
  }
  function streamBed(c, wet) {
    var r = rng(113), pts = stream();
    c.fillStyle = 'rgba(30,60,10,.2)'; band(c, 1, 14); c.fill();
    band(c, 1, 8); c.fillStyle = lin(c, 0, 170, 0, 320, '#d9c08a', '#b8975e'); c.fill();
    band(c, 1, 3); c.fillStyle = wet ? '#8a6a42' : '#9c7a4c'; c.fill();
    band(c, 1, 0); c.fillStyle = wet ? '#6b5233' : '#a88a5c'; c.fill();
    c.save(); band(c, 1, 0); c.clip();
    for (var i = 0; i < 160; i++) { var p = pts[Math.floor(r() * pts.length)], o = (r() - 0.5) * 2 * p.w; c.fillStyle = r() < 0.5 ? 'rgba(70,50,30,.45)' : 'rgba(225,205,165,.5)'; c.beginPath(); c.ellipse(p.x + p.nx * o, p.y + p.ny * o * 0.8, 1 + r() * 2, 0.8 + r() * 1.2, 0, 0, 7); c.fill(); }
    c.restore();
    for (var sb = 0; sb < 12; sb++) { var q = pts[Math.floor(r() * (pts.length - 4))], side = r() < 0.5 ? -1 : 1, off = q.w * (1.05 + r() * 0.3) * side; stone(c, q.x + q.nx * off, q.y + q.ny * off * 0.8, 3 + r() * 4, 2 + r() * 2.5, r, true); }
    // the streambed: rocks and pebbles packed along the bottom, seen through the water
    c.save(); band(c, 1, 0); c.clip();
    var bed = [];
    for (var bi = 0; bi < 140; bi++) { var bp = pts[Math.floor(r() * (pts.length - 2))], o = (r() - 0.5) * 2 * bp.w * 0.95; bed.push({ x: bp.x + bp.nx * o, y: bp.y + bp.ny * o * 0.8, rx: 2.5 + r() * 6, ry: 1.8 + r() * 3.5 }); }
    bed.sort(function (p, q) { return p.y - q.y; }).forEach(function (k) { stone(c, k.x, k.y, k.rx, k.ry, r, r() < 0.3); });
    c.restore();

    for (var g = 0; g < 70; g++) {
      var p2 = pts[Math.floor(r() * pts.length)], sd = r() < 0.5 ? -1 : 1, o2 = (p2.w + 11 + r() * 6) * sd, gx = p2.x + p2.nx * o2, gy = p2.y + p2.ny * o2 * 0.8;
      for (var b = -2; b <= 2; b++) { c.beginPath(); c.moveTo(gx + b * 1.6, gy + 2); c.quadraticCurveTo(gx + b * 2.4, gy - 3, gx + b * 3.4, gy - 6 - r() * 3); c.strokeStyle = r() < 0.5 ? '#5fae35' : '#79c447'; c.lineWidth = 1.3; c.stroke(); }
    }
  }
  // A little wooden sluice gate across the stream. Closed most of the time; when the
  // player tops up the water (or first fills the pond) the board winds up on its wheel,
  // water spills under it, and the stream runs into the pond. It closes again next day.
  var GATE_I = 23, GATE = { g: 0, last: 0, fillUntil: 0 };
  function gate(c, wet) {
    var now = performance.now() / 1000, dt = Math.min(0.05, Math.max(0, now - GATE.last)); GATE.last = now;
    var want = (V.today.topped && wet) || V.flags.filling ? 1 : 0;
    GATE.g = prefs.reducedMotion ? want : GATE.g + Math.sign(want - GATE.g) * Math.min(Math.abs(want - GATE.g), dt * 0.35);
    var g = GATE.g, p = stream()[GATE_I], w = p.w + 5, lift = g * 18;
    var L = [p.x + p.nx * w, p.y + p.ny * w * 0.8], R = [p.x - p.nx * w, p.y - p.ny * w * 0.8];
    if (L[0] > R[0]) { var tmp = L; L = R; R = tmp; }
    // water spilling under the raised board
    if (wet && g > 0.05) for (var f = 0; f < 14; f++) {
      var u = (now * 0.9 + f / 14) % 1, o = ((f * 0.41) % 1 - 0.5) * 1.6, x = p.x + p.nx * p.w * o * 0.9 + p.tx * (3 + u * 18), y = p.y + p.ny * p.w * o * 0.72 + p.ty * (3 + u * 18);
      c.globalAlpha = g * (1 - u) * 0.9; c.fillStyle = '#f2fbff'; c.beginPath(); c.ellipse(x, y, 3.2 - u * 1.5, 1.8 - u * 0.8, 0, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    function post(q) { c.fillStyle = lin(c, q[0] - 3, 0, q[0] + 3, 0, '#a8763f', '#5e3d1c'); c.fillRect(q[0] - 3, q[1] - 30, 6, 33); c.fillStyle = '#c99a5e'; c.fillRect(q[0] - 3, q[1] - 31, 6, 2.5); }
    // the board: two planks between the posts, raised by the wheel
    var top = -14 - lift, bot = 2 - lift;
    c.beginPath(); c.moveTo(L[0] + 2, L[1] + bot); c.lineTo(R[0] - 2, R[1] + bot); c.lineTo(R[0] - 2, R[1] + top); c.lineTo(L[0] + 2, L[1] + top); c.closePath();
    c.fillStyle = lin(c, 0, p.y + top, 0, p.y + bot, '#b98550', '#7a5228'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = 'rgba(60,35,15,.5)'; c.beginPath(); c.moveTo(L[0] + 2, L[1] + (top + bot) / 2); c.lineTo(R[0] - 2, R[1] + (top + bot) / 2); c.stroke();
    if (wet && g < 0.95) { c.fillStyle = 'rgba(60,160,205,.55)'; c.beginPath(); c.moveTo(L[0] + 2, L[1] + bot); c.lineTo(R[0] - 2, R[1] + bot); c.lineTo(R[0] - 2, R[1] + bot - 3 * (1 - g)); c.lineTo(L[0] + 2, L[1] + bot - 3 * (1 - g)); c.fill(); }
    post(L); post(R);
    // crossbeam, screw and hand wheel
    c.lineCap = 'round'; c.strokeStyle = '#6b4622'; c.lineWidth = 5; c.beginPath(); c.moveTo(L[0], L[1] - 28); c.lineTo(R[0], R[1] - 28); c.stroke();
    c.strokeStyle = '#a8763f'; c.lineWidth = 2; c.stroke();
    var mx = (L[0] + R[0]) / 2, my = (L[1] + R[1]) / 2;
    c.strokeStyle = '#59616b'; c.lineWidth = 2; c.beginPath(); c.moveTo(mx, my + top); c.lineTo(mx, my - 36); c.stroke();
    var spin = g * 9, wy = my - 38;
    c.strokeStyle = '#3e454d'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(mx, wy, 8, 3.2, 0, 0, 7); c.stroke();
    c.lineWidth = 1.3; for (var k = 0; k < 3; k++) { var a = spin + k * Math.PI / 3; c.beginPath(); c.moveTo(mx - Math.cos(a) * 8, wy - Math.sin(a) * 3.2); c.lineTo(mx + Math.cos(a) * 8, wy + Math.sin(a) * 3.2); c.stroke(); }
    c.fillStyle = '#d23a2a'; c.beginPath(); c.arc(mx + Math.cos(spin) * 8, wy + Math.sin(spin) * 3.2, 2, 0, 7); c.fill();
  }
  var BRIDGE_I = null;
  function bridge(c) {
    var pts = stream();
    if (BRIDGE_I === null) BRIDGE_I = 37;   // partway up the stream, between the gate and the pond
    var p = pts[BRIDGE_I], w = p.w + 18, hw = 17, lift = 8;
    function at(o, a) { return [p.x + p.nx * o + p.tx * a, p.y + p.ny * o * 0.8 + p.ty * a]; }
    // shadow on the water
    var S1 = at(-w, -hw), S2 = at(-w, hw), S3 = at(w, hw), S4 = at(w, -hw);
    c.fillStyle = 'rgba(10,40,60,.25)'; c.beginPath(); c.moveTo(S1[0] + 3, S1[1] + 6); c.lineTo(S2[0] + 3, S2[1] + 6); c.lineTo(S3[0] + 3, S3[1] + 6); c.lineTo(S4[0] + 3, S4[1] + 6); c.fill();
    // planks across the span, arched slightly
    var N = 11;
    for (var k = 0; k < N; k++) {
      var o0 = -w + (2 * w) * k / N, o1 = -w + (2 * w) * (k + 1) / N, m0 = 1 - Math.pow((o0 / w), 2), m1 = 1 - Math.pow((o1 / w), 2);
      var A = at(o0, -hw), B = at(o0, hw), C = at(o1, hw), D = at(o1, -hw);
      c.beginPath(); c.moveTo(A[0], A[1] - lift * m0); c.lineTo(B[0], B[1] - lift * m0); c.lineTo(C[0], C[1] - lift * m1); c.lineTo(D[0], D[1] - lift * m1); c.closePath();
      c.fillStyle = k % 2 ? '#b98550' : '#a8763f'; c.fill(); c.strokeStyle = 'rgba(70,40,15,.6)'; c.lineWidth = 0.8; c.stroke();
    }
    // rails with posts on both sides
    [-hw, hw].forEach(function (a) {
      c.strokeStyle = '#6b4622'; c.lineWidth = 3;
      for (var k = 0; k <= 4; k++) { var o = -w + w * k / 2, m = 1 - Math.pow(o / w, 2), q = at(o, a); c.beginPath(); c.moveTo(q[0], q[1] - lift * m); c.lineTo(q[0], q[1] - lift * m - 14); c.stroke(); }
      c.beginPath(); for (var j = 0; j <= 10; j++) { var o2 = -w + (2 * w) * j / 10, m2 = 1 - Math.pow(o2 / w, 2), q2 = at(o2, a); if (!j) c.moveTo(q2[0], q2[1] - lift * m2 - 14); else c.lineTo(q2[0], q2[1] - lift * m2 - 14); }
      c.strokeStyle = '#8a5a2e'; c.lineWidth = 3; c.stroke();
    });
  }
  // how frozen the stream is: it ices up as winter sets in and with the pond's ice, and thaws with it in spring
  function streamFrozen() {
    if (!LOOK) return 0;
    return Math.max(0, Math.min(1, Math.max(M.iceCover(S) * 1.3, (LOOK.w.winter - 0.5) * 2.2)));
  }
  function inlet(c, t, wet, clear) {
    var pts = stream(), r = rng(17), fz = wet ? streamFrozen() : 0, flowA = 1 - fz;
    if (wet) {
      c.save(); band(c, 0.88, 0); c.clip(); c.beginPath(); c.rect(-40, 0, STREAMX + 40, 600); c.clip();
      // the stream's water fades out where it runs into the pond, so the pond's own color (blue, or green in a bloom) takes over smoothly
      var sg = c.createLinearGradient(0, 0, 214, 0); sg.addColorStop(0, 'rgba(60,175,220,.5)'); sg.addColorStop(0.8, 'rgba(40,150,198,.8)'); sg.addColorStop(1, 'rgba(40,150,198,.8)');
      c.fillStyle = sg; c.fillRect(-20, 150, 240, 190);
      c.fillStyle = 'rgba(180,235,250,.12)'; for (var sh = 0; sh < 8; sh++) { var sp3 = pts[(sh * 7 + Math.floor(t * 0.4)) % pts.length]; c.beginPath(); c.ellipse(sp3.x, sp3.y, 10, 3, 0, 0, 7); c.fill(); }
      // flow: streaks carried down the stream
      for (var k = 0; k < 34; k++) {
        var u = ((t * 0.05 + k * 0.137) % 1), idx = Math.floor(u * (pts.length - 2)), p = pts[idx], lane = ((k * 0.37) % 1 - 0.5) * 1.4 * p.w;
        if (idx > GATE_I && GATE.g < 0.4) continue;
        var x = p.x + p.nx * lane, y = p.y + p.ny * lane * 0.8, len = 6 + (k % 3) * 3;
        if (flowA <= 0.02) break;
        c.strokeStyle = 'rgba(255,255,255,' + ((0.18 + 0.2 * Math.sin(u * Math.PI)) * flowA).toFixed(3) + ')'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x - p.tx * len, y - p.ty * len); c.quadraticCurveTo(x, y - 1.5, x + p.tx * len, y + p.ty * len); c.stroke();
      }
      // ice over the stream: bluish-white with cracks, snowy on top in deep winter
      if (fz > 0) {
        var sn2 = LOOK.snow;
        c.fillStyle = sn2 > 0.3 ? 'rgba(244,249,253,' + (0.92 * fz).toFixed(3) + ')' : 'rgba(214,234,248,' + (0.88 * fz).toFixed(3) + ')';
        c.fillRect(-20, 150, 300, 200);   // the whole stream band, right out to where it meets the pond
        c.strokeStyle = 'rgba(255,255,255,' + (0.8 * fz).toFixed(3) + ')'; c.lineWidth = 1.1;
        [[6, 0.3, 14, -0.2], [18, -0.4, 26, 0.3], [33, 0.2, 41, -0.35], [47, -0.2, 55, 0.25]].forEach(function (k) { var a = pts[k[0]], b = pts[k[2]]; c.beginPath(); c.moveTo(a.x + a.nx * a.w * k[1], a.y + a.ny * a.w * k[1] * 0.8); c.lineTo((a.x + b.x) / 2 + 4, (a.y + b.y) / 2 - 3); c.lineTo(b.x + b.nx * b.w * k[3], b.y + b.ny * b.w * k[3] * 0.8); c.stroke(); });
      }
      c.restore();
      var rr = rng(7);
      midRocks().forEach(function (k, i) {
        var curl = Math.sin(t * 0.8 + i) * 0.5;
        c.strokeStyle = 'rgba(255,255,255,' + (0.45 * flowA).toFixed(3) + ')'; c.lineWidth = 1;
        c.beginPath(); c.ellipse(k.x + k.p.tx * 3, k.y + k.p.ty * 3 + 1, k.rx + 3, k.ry + 2, 0, -0.6 + curl * 0.2, Math.PI + 0.6); c.stroke();
        stone(c, k.x, k.y, k.rx, k.ry, rng(500 + i), true);
      });
      // ripples spreading where it meets the pond
      var m = pts[pts.length - 1];
      for (var q = (STREAMX < 1e4 ? 2 : 0); q < 2; q++) { var ph = (t * 0.25 + q / 2) % 1; c.globalAlpha = 0.5 * (1 - ph) * flowA; c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(m.x + 10 + ph * 20, m.y, 8 + ph * 26, 3 + ph * 9, 0, -1.3, 1.3); c.stroke(); }
      c.globalAlpha = 1;
    }
    // reeds along the banks
    [[12, -1], [30, 1], [44, -1]].forEach(function (rd, i) { var p = pts[rd[0]], o = (p.w + 8) * rd[1]; cattails(c, p.x + p.nx * o, p.y + p.ny * o * 0.8 + 6, t, i + 5); });
    gate(c, wet);
    bridge(c);
    var damP = clear ? Math.max(0, Math.min(1, (performance.now() / 1000 - DAMFADE) / CLEAR_LEN)) : 0, damA = damP >= 1 ? 0 : 1, branchesLeft = Math.ceil(8 * (1 - Math.min(1, damP / 0.85)));
    if (!clear || damA > 0) {
      c.save(); c.globalAlpha = damP > 0.85 ? Math.max(0, 1 - (damP - 0.85) / 0.15) : 1;
      // a dam of fallen branches and leaves near the mouth
      var dm = pts[46];
      c.fillStyle = lin(c, 0, dm.y - 10, 0, dm.y + 14, '#6a4a26', '#3e2a14'); c.beginPath(); c.ellipse(dm.x, dm.y + 2, 20, 11, 0.5, 0, 7); c.fill();
      for (var b = 0; b < 8; b++) {
        if (b >= branchesLeft) { r(); r(); r(); r(); continue; }   // already pulled out (keep the random sequence stable)
        var bx = dm.x + (r() - 0.5) * 30, by = dm.y + (r() - 0.5) * 18, len = 28 + r() * 24, ang = 1.2 + (r() - 0.5) * 1.4;
        c.save(); c.translate(bx, by); c.rotate(ang); c.beginPath(); c.moveTo(-len / 2, -2.4); c.lineTo(len / 2, -1.2); c.lineTo(len / 2, 1.2); c.lineTo(-len / 2, 2.4); c.closePath();
        c.fillStyle = lin(c, 0, -3, 0, 3, '#9a6a3a', '#4e3018'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.6; c.stroke();
        c.beginPath(); c.moveTo(len * 0.1, 0); c.lineTo(len * 0.3, -7); c.stroke();
        c.fillStyle = b % 2 ? '#5f9a32' : '#8a8a2a'; c.beginPath(); c.ellipse(len / 3, -5, 4, 2, 0.6, 0, 7); c.fill(); c.beginPath(); c.ellipse(-len / 4, 4, 3.5, 1.8, -0.4, 0, 7); c.fill(); c.restore();
      }
      c.restore();
    }
  }
  // --- trees: textured mulberry crowns made of leaf clusters, swaying; berries when grown
  var crowns = {};
  function crown(id) {
    if (crowns[id]) return crowns[id];
    var r = rng(id * 131 + 7), list = [];
    for (var i = 0; i < 26; i++) { var a = r() * Math.PI * 2, d = Math.sqrt(r()); list.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.85 - 0.05, s: 0.32 + r() * 0.2 }); }
    list.sort(function (p, q) { return p.y - q.y; });
    // mulberry leaves filling the crown: lit from the upper left, so leaves there are paler and drawn on top
    var leaves = [];
    for (var j = 0; j < 170; j++) {
      var b = r() * Math.PI * 2, dd = Math.pow(r(), 0.6) * 1.08, lx = Math.cos(b) * dd, ly = Math.sin(b) * dd * 0.82 - 0.05;
      leaves.push({ x: lx, y: ly, rot: b + Math.PI / 2 + (r() - 0.5) * 1.6, s: 0.8 + r() * 0.5, shade: Math.max(0, Math.min(1, 0.5 - ly * 0.55 - lx * 0.3 + (r() - 0.5) * 0.5)), ord: r() });
    }
    leaves.sort(function (p, q) { return p.shade - q.shade; });
    var twigs = []; for (var k = 0; k < 9; k++) twigs.push({ h: 0.35 + k * 0.075, side: k % 2 ? 1 : -1, ang: 0.5 + r() * 0.5, len: 6 + r() * 4 });
    var berries = []; for (var q = 0; q < 16; q++) { var e = r() * Math.PI * 2, f = Math.sqrt(r()) * 0.8; berries.push({ x: Math.cos(e) * f, y: Math.sin(e) * f * 0.8 + 0.1, ripe: r() }); }
    return (crowns[id] = { list: list, leaves: leaves, twigs: twigs, berries: berries });
  }
  // one mulberry leaf: broad, heart-shaped at the base, with a pointed tip and a midrib
  function mulberryLeaf(c, x, y, L, rot, fill, edge) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(-0.75 * L, 0.1 * L, -0.62 * L, -0.72 * L, 0, -L);
    c.bezierCurveTo(0.62 * L, -0.72 * L, 0.75 * L, 0.1 * L, 0, 0);
    c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = 0.9; c.stroke(); }
    c.strokeStyle = 'rgba(20,60,20,.35)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(0, -0.05 * L); c.lineTo(0, -0.85 * L); c.stroke();
    c.restore();
  }
  // Bare-tree branches, worked out once per tree from its spot so each tree has its own shape:
  // how many limbs, where they leave the trunk, their angles, lengths, bends and forks.
  var BARE = {};
  function bareLimbs(i) {
    if (BARE[i]) return BARE[i];
    var seed = 97 + i * 7919; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var n = 4 + Math.floor(r() * 4), lean = (r() - 0.5) * 0.5, out = [];
    for (var k = 0; k < n; k++) {
      var side = k % 2 ? 1 : -1, spread = 0.25 + r() * 0.95;
      out.push({ h: 0.62 + r() * 0.42, a: -Math.PI / 2 + lean + side * spread * (k === n - 1 ? 0.3 : 1), len: 0.55 + r() * 0.6, w: 0.7 + r() * 0.5, bend: (r() - 0.5) * 0.6,
        forks: [0, 1, 2].slice(0, 1 + Math.floor(r() * 3)).map(function () { return { at: 0.35 + r() * 0.5, a: (r() > 0.5 ? 1 : -1) * (0.35 + r() * 0.5), len: 0.3 + r() * 0.35 }; }) });
    }
    return (BARE[i] = out);
  }
  // one limb: a slightly bent line that splits into smaller twigs; snow lines its upper side
  function limb(c, x0, y0, a, len, w, bend, forks, depth, snowy, g) {
    var mx = x0 + Math.cos(a) * len * 0.5 + Math.cos(a + Math.PI / 2) * bend * len * 0.3, my = y0 + Math.sin(a) * len * 0.5 + Math.sin(a + Math.PI / 2) * bend * len * 0.3;
    var ex = x0 + Math.cos(a + bend * 0.4) * len, ey = y0 + Math.sin(a + bend * 0.4) * len;
    c.strokeStyle = depth ? '#76532f' : '#6b4a2a'; c.lineWidth = Math.max(0.8, w);
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
    if (snowy && depth < 2) { c.strokeStyle = 'rgba(250,252,255,' + Math.min(1, LOOK.snow).toFixed(2) + ')'; c.lineWidth = Math.max(1, w * 0.6); c.beginPath(); c.moveTo((x0 + mx) / 2, (y0 + my) / 2 - w * 0.6); c.quadraticCurveTo(mx, my - w * 0.7, ex, ey - w * 0.5); c.stroke(); }
    if (depth >= 2) return;
    forks.forEach(function (f, k) {
      var fx = x0 + (ex - x0) * f.at, fy = y0 + (ey - y0) * f.at;
      limb(c, fx, fy, a + f.a, len * f.len, w * 0.55, -bend * 0.5, depth ? [] : [{ at: 0.6, a: -f.a * 0.6, len: 0.5 }], depth + 1, snowy, g);
    });
    // a little split at the tip
    limb(c, ex, ey, a - 0.35, len * 0.28, w * 0.45, 0, [], 2, false, g); limb(c, ex, ey, a + 0.3, len * 0.24, w * 0.45, 0, [], 2, false, g);
  }
  function tree(c, x, y, t, i, time) {
    if (!t.planted) return;
    // grows from a sapling to about twice Kreos's height when full grown
    var pg = Math.min(1, Math.max(0.05, (performance.now() / 1000 - PLANT[i]) / 4)), m = (0.9 + 1.05 * Math.min(100, t.growth) / 100) * pg; c.save(); c.translate(x, y + 19); c.scale(m, m); c.translate(-x, -(y + 19));
    var g = 0.35 + 0.65 * t.growth / 100, R = 36 * g, trunkH = 44 * g, sway = Math.sin(time * 0.8 + i) * 1.8 * g;
    // the shadow shrinks to the trunk's as the leaves fall, and is a cool blue-grey on snow instead of dark green
    var shCov = LOOK ? LOOK.leafCover : 1, shSnow = LOOK ? Math.min(1, LOOK.snow * 1.5) : 0;
    c.fillStyle = 'rgba(' + Math.round(30 + 60 * shSnow) + ',' + Math.round(60 + 45 * shSnow) + ',' + Math.round(10 + 130 * shSnow) + ',' + (0.3 - 0.12 * (1 - shCov)).toFixed(3) + ')';
    c.beginPath(); c.ellipse(x + 10, y + 20, R * (0.4 + 0.8 * shCov), R * (0.16 + 0.16 * shCov), 0, 0, 7); c.fill();
    var sapling = t.growth < 30;
    if (sapling) {   // a slender whip of a stem
      c.strokeStyle = '#6b4a26'; c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + 18); c.quadraticCurveTo(x + 1, y + 18 - trunkH * 0.6, x + sway, y + 14 - trunkH - 8); c.stroke();
    } else {
    // trunk with root flare, bark lines and two limbs
    c.beginPath(); c.moveTo(x - 8 * g - 3, y + 19); c.quadraticCurveTo(x - 4 * g, y + 12, x - 4 * g, y + 18 - trunkH); c.lineTo(x + 4 * g, y + 18 - trunkH); c.quadraticCurveTo(x + 4 * g, y + 12, x + 8 * g + 3, y + 19); c.closePath();
    c.fillStyle = lin(c, x - 8, 0, x + 8, 0, '#a77548', '#5a3a1e'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = 'rgba(50,30,12,.45)'; c.lineWidth = 0.7; for (var b = -1; b <= 1; b++) { c.beginPath(); c.moveTo(x + b * 2 * g, y + 16); c.bezierCurveTo(x + b * 2 * g + 1, y + 5, x + b * 2 * g - 1, y - 5, x + b * 2 * g, y + 18 - trunkH); c.stroke(); }
    c.strokeStyle = '#7a5230'; c.lineWidth = 3 * g; c.beginPath(); c.moveTo(x, y + 18 - trunkH * 0.7); c.lineTo(x - R * 0.45 + sway, y + 18 - trunkH - R * 0.2); c.moveTo(x, y + 18 - trunkH * 0.6); c.lineTo(x + R * 0.5 + sway, y + 18 - trunkH - R * 0.1); c.stroke();
    }
    var cr = crown(i), cx0 = x + sway, cy0 = y + 18 - trunkH - R * 0.55;
    var full = t.growth < 100 ? 1 : 0.55 + 0.45 * (t.leaf === undefined ? 1 : t.leaf) / 100, gp = Math.min(1, t.growth / 100), young = t.growth < 100;
    // the season: leaves turn in fall and drop toward winter, then bud again in spring
    var cover = LOOK ? LOOK.leafCover : 1, turn = LOOK ? LOOK.leafTurn : 0;
    // a sapling is a thin stem with a few leaves on short twigs; past that the crown fills in leaf by leaf
    var LS2 = young ? Math.max(g, 0.75) : g;
    if (sapling) {
      var nT = Math.min(cr.twigs.length, 3 + Math.round(gp / 0.3 * 6)), topY = y + 18 - trunkH;
      cr.twigs.slice(0, nT).forEach(function (tw, n) {
        var keep = (n * 0.618) % 1 < cover;
        var by = y + 18 - trunkH * tw.h - 6, bx = x + sway * tw.h, ex = bx + tw.side * Math.cos(tw.ang) * tw.len, ey = by - Math.sin(tw.ang) * tw.len;
        c.strokeStyle = '#6b4a26'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke();
        if (keep) mulberryLeaf(c, ex, ey, 11, tw.side * (Math.PI / 2 - tw.ang + 0.4) + Math.sin(time * 1.3 + n) * 0.12, mix(n % 3 ? '#3f9435' : '#56a944', AUTUMN[n % 4], turn), '#245a20');
      });
      if (cover > 0.2) mulberryLeaf(c, x + sway, topY - 10, 10, Math.sin(time * 1.1) * 0.1, mix('#6dbb4c', AUTUMN[2], turn), '#245a20');   // the leading shoot
    } else {
      var vis = (young ? Math.min(1, 0.25 + (gp - 0.3) / 0.7 * 0.75) : full) * cover;
      // dark inner leaves first, so the crown reads as solid without gaps
      cr.list.forEach(function (p, n) { if (vis < 0.05 || (n * 0.618) % 1 > vis + 0.05) return; c.fillStyle = mix('#2f6f2a', '#7a3a18', turn); c.beginPath(); c.arc(cx0 + p.x * R, cy0 + p.y * R, p.s * R * 1.05, 0, 7); c.fill(); });
      cr.leaves.forEach(function (l) {
        if (l.ord > vis) return;
        var col = mix(l.shade < 0.3 ? '#3b8c35' : l.shade < 0.55 ? '#4f9f40' : l.shade < 0.8 ? '#66b84c' : '#86cf62', AUTUMN[Math.floor(l.shade * 3.99)], turn);
        mulberryLeaf(c, cx0 + l.x * R, cy0 + l.y * R, (5.5 + 2.5 * l.s) * Math.max(LS2, 0.7), l.rot + Math.sin(time * 1.2 + l.rot * 3) * 0.08, col);
      });
    }
    // ripe mulberries hang singly: long, bumpy berries from red to deep purple
    // while a grown tree drops its leaves, a few drift down from the crown, swaying as they fall
    if (!sapling && t.growth >= 100 && turn > 0.3 && cover > 0.02 && cover < 0.98 && !prefs.reducedMotion) {
      var nfall = 3 + Math.round(5 * Math.min(1, (1 - cover) * 2)), gy = y + 18;
      for (var fl = 0; fl < nfall; fl++) {
        var ph = (time * 0.12 + fl / nfall + i * 0.37) % 1, sx0 = cx0 + (((fl * 0.618 + i * 0.3) % 1) - 0.5) * R * 1.6, sy0 = cy0 + (((fl * 0.414) % 1) - 0.3) * R;
        var lx = sx0 + Math.sin(ph * 9 + fl) * 10 + ph * 18, ly = sy0 + (gy - sy0 + 6) * ph;
        c.save(); c.globalAlpha = ph > 0.85 ? (1 - ph) / 0.15 : 1; mulberryLeaf(c, lx, ly, 6, Math.sin(ph * 12 + fl) * 1.4, AUTUMN[fl % 4], 'rgba(90,40,10,.35)'); c.restore();
      }
    }
    // a bare tree shows its branches, each tree its own shape; in deep winter snow sits on top of them
    if (!sapling && cover < 0.6) {
      var ba = 1 - cover / 0.6, top0 = y + 18 - trunkH, snowy = LOOK && LOOK.snow > 0.3;
      c.save(); c.globalAlpha = Math.min(1, ba * 1.4); c.lineCap = 'round';
      bareLimbs(i).forEach(function (b) {
        var sx = x + sway * b.h, sy = y + 18 - trunkH * b.h;
        limb(c, sx, sy, b.a, b.len * R * 1.25, 2.8 * g * b.w, b.bend, b.forks, 0, snowy, g);
      });
      c.restore();
    }
    // they show only while fruit is ripening in berry season, and darken as it ripens
    var fr = (t.fruit || 0) / 100;
    if (t.growth >= 100 && fr > 0 && cover > 0.5) cr.berries.forEach(function (bb, bi) {
      if (bi / cr.berries.length > 0.2 + fr * 0.8) return;
      var bx = cx0 + bb.x * R, by = cy0 + bb.y * R, rp = bb.ripe * 0.5 + fr * 0.5, col = rp > 0.75 ? '#3d0f30' : rp > 0.5 ? '#7a1f4f' : rp > 0.3 ? '#c0394f' : '#e8e2a8';
      c.strokeStyle = '#4c6b2a'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(bx, by - 5); c.lineTo(bx, by - 2.6); c.stroke();
      c.fillStyle = col; c.beginPath(); c.ellipse(bx, by, 1.9, 3.2, 0, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(bx - 0.6, by - 1.2, 0.6, 0, 7); c.fill(); c.beginPath(); c.arc(bx + 0.5, by + 0.6, 0.45, 0, 7); c.fill();
    });
    c.restore();
  }

  // --- ducks: white farm ducks with wing feathers, orange bill and feet; waddle, peck, dabble
  function duck(c, x, y, dir, swim, time, i, travel) {   // travel: going on or off the pond, so no dabbling
    if (swim) SWIM.push({ x: x, y: y, r: 12 });
    var bob = swim ? Math.sin(time * 1.6 + i) * 1.2 : 0, step = swim ? 0 : Math.sin(time * 6 + i * 2);
    var peck = !swim && Math.sin(time * 0.7 + i * 1.7) > 0.85, dab = swim && !travel && Math.sin(time * 0.45 + i * 2.3) > 0.92;
    if (!swim) { c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(x, y + 10, 12, 3, 0, 0, 7); c.fill(); }
    c.save(); c.translate(x, y + bob); c.scale(dir, 1);
    if (swim) { c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.beginPath(); c.ellipse(0, 6, 15 + Math.sin(time * 2 + i) * 1.5, 3.5, 0, 0, 7); c.stroke(); }
    if (dab) { c.rotate(-1.1); }
    else c.rotate(step * 0.05);
    if (!swim) {
      [-1, 1].forEach(function (s, j) { var lift = (j ? step : -step) * 2; c.strokeStyle = '#e8891c'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(s * 3, 5); c.lineTo(s * 3 + lift * 0.5, 10 - Math.max(0, lift)); c.stroke(); c.beginPath(); c.moveTo(s * 3 + lift * 0.5 - 1, 10 - Math.max(0, lift)); c.lineTo(s * 3 + lift * 0.5 + 4, 10.5 - Math.max(0, lift)); c.lineTo(s * 3 + lift * 0.5 + 1, 9 - Math.max(0, lift)); c.closePath(); c.fillStyle = '#ff9a1f'; c.fill(); });
    }
    // body: round chest, tail lifted at the back
    c.beginPath(); c.moveTo(9, -2); c.bezierCurveTo(12, 6, 2, 9, -6, 7); c.bezierCurveTo(-11, 6, -13, 2, -15, -4); c.bezierCurveTo(-11, -3, -8, -6, -2, -6); c.bezierCurveTo(4, -6, 8, -5, 9, -2); c.closePath();
    c.fillStyle = lin(c, 0, -7, 0, 8, '#ffffff', '#d7dce3'); c.fill(); c.strokeStyle = 'rgba(80,80,90,.55)'; c.lineWidth = 0.8; c.stroke();
    if (swim) { c.fillStyle = 'rgba(60,160,210,.45)'; c.fillRect(-16, 4, 28, 6); }
    // wing with feather edges
    c.beginPath(); c.moveTo(5, -3); c.bezierCurveTo(1, -5, -8, -4, -11, -1); c.lineTo(-7, 1); c.lineTo(-5, 3.5); c.lineTo(-2, 2.5); c.lineTo(1, 3.6); c.bezierCurveTo(4, 2, 6, 0, 5, -3); c.closePath();
    c.fillStyle = lin(c, 0, -5, 0, 4, '#f5f7fa', '#c5ccd6'); c.fill(); c.strokeStyle = 'rgba(90,95,110,.5)'; c.lineWidth = 0.6; c.stroke();
    c.beginPath(); c.moveTo(-1, -1); c.lineTo(-6, 0.5); c.moveTo(2, -1.5); c.lineTo(-3, 0); c.stroke();
    if (!dab) {
      // neck and head
      var hx = peck ? 13 : 8, hy = peck ? 2 : -11;
      c.beginPath(); c.moveTo(4, -4); c.quadraticCurveTo(hx - 3, hy + 4, hx - 1, hy + 2); c.lineTo(hx + 3, hy + 3); c.quadraticCurveTo(hx, hy + 8, 8, -2); c.closePath(); c.fillStyle = '#f4f6f9'; c.fill();
      c.beginPath(); c.arc(hx, hy, 5.2, 0, 7); c.fillStyle = c.createRadialGradient(hx - 2, hy - 2, 0.5, hx, hy, 5.5); c.fillStyle.addColorStop(0, '#ffffff'); c.fillStyle.addColorStop(1, '#dde2e8'); c.fill(); c.strokeStyle = 'rgba(80,80,90,.5)'; c.lineWidth = 0.7; c.stroke();
      c.beginPath(); c.moveTo(hx + 4, hy - 0.5); c.quadraticCurveTo(hx + 10, hy - 1, hx + 10.5, hy + 1.2); c.quadraticCurveTo(hx + 8, hy + 2.8, hx + 4, hy + 2); c.closePath(); c.fillStyle = lin(c, 0, hy - 1, 0, hy + 3, '#ffbf3a', '#e8851a'); c.fill();
      c.strokeStyle = 'rgba(150,70,10,.6)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(hx + 4.5, hy + 0.9); c.lineTo(hx + 10, hy + 1.1); c.stroke();
      c.beginPath(); c.arc(hx + 1.6, hy - 1.4, 1.1, 0, 7); c.fillStyle = '#1a1a1a'; c.fill(); c.beginPath(); c.arc(hx + 1.9, hy - 1.8, 0.4, 0, 7); c.fillStyle = '#fff'; c.fill();
    }
    c.restore();
  }
  // grass with mowed stripes, tufts and flowers: drawn once per size, then reused
  var groundCache = null, groundKey = '';
  function ground(wet) {
    var bloom = !LOOK || (LOOK.w.winter < 0.2 && LOOK.leafCover > 0.6);   // wildflowers come and go with the season
    var key = cv.width + 'x' + cv.height + (wet ? 'w' : 'd') + (bloom ? 'b' : '');
    if (groundKey === key) return groundCache;
    var g = document.createElement('canvas'); g.width = cv.width; g.height = cv.height;
    var c = g.getContext('2d'), s = cv.width / W; c.setTransform(s, 0, 0, s, 0, 0);
    c.fillStyle = lin(c, 0, 0, 0, H, wet ? '#8fd84e' : '#c9c27a', wet ? '#6bbf3a' : '#b5a862'); c.fillRect(0, 0, W, H);
    c.save(); c.globalAlpha = .12; c.fillStyle = '#ffffff';
    for (var k = -H; k < W; k += 64) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 32, 0); c.lineTo(k + 32 + H * .6, H); c.lineTo(k + H * .6, H); c.closePath(); c.fill(); }
    c.restore();
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 90; i++) {
      var x = rnd() * W, y = rnd() * H;
      c.strokeStyle = wet ? '#4f9a28' : '#8f8448'; c.lineWidth = 2;
      for (var j = -1; j <= 1; j++) { c.beginPath(); c.moveTo(x + j * 3, y); c.quadraticCurveTo(x + j * 4, y - 5, x + j * 6, y - 9); c.stroke(); }
    }
    if (wet && bloom) for (var f = 0; f < 26; f++) {
      var fx = rnd() * W, fy = rnd() * H, col = ['#fff6a8', '#ffffff', '#ff9ec7', '#ffd23f'][f % 4];
      for (var p = 0; p < 5; p++) { c.beginPath(); c.arc(fx + Math.cos(p * 1.26) * 3, fy + Math.sin(p * 1.26) * 3, 2.4, 0, Math.PI * 2); c.fillStyle = col; c.fill(); }
      c.beginPath(); c.arc(fx, fy, 1.8, 0, Math.PI * 2); c.fillStyle = '#f0a020'; c.fill();
    }
    groundCache = g; groundKey = key; return g;
  }
  // Floating fountain aerator: always on the pond. A dark float with a cable to a wooden
  // power post on the bank. Off, it bobs quietly; on, it throws up a fountain that falls in
  // an umbrella of drops, with foam, bubbles and spreading rings.
  var AER = { x: POND.x + 120, y: POND.y - 46 };
  function aerator(c, t, on, stirred, wet) {
    var ax = AER.x, ay = AER.y, bob = wet && !prefs.reducedMotion ? Math.sin(t * 1.4) * 1.2 : 0;
    if (stirred) {   // Efikas swims laps, half under the water
      var ea = prefs.reducedMotion ? 0 : t * 0.5, ex = POND.x - 60 + Math.cos(ea) * 140, ey = POND.y + 20 + Math.sin(ea) * 60;
      c.save(); c.beginPath(); c.rect(ex - 60, ey - 120, 120, 120); c.clip(); drawFriend(c, 'efikas', ex, ey + 40, t, 0.75, { flip: Math.sin(ea) > 0 ? -1 : 1 }); c.restore();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(ex, ey, 26, 6, 0, 0, Math.PI * 2); c.stroke();
    }
    // power post on the far bank and the cable
    var post = shorePoint(-0.55, 1.12, POND.y + 4), r = rng(303);
    c.strokeStyle = 'rgba(25,25,28,.85)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(ax + 6, ay + bob + 2); c.bezierCurveTo(ax + 30, ay + 8, post[0] - 20, post[1] + 10, post[0], post[1] - 6); c.stroke();
    c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(post[0] + 4, post[1] + 2, 9, 3, 0, 0, 7); c.fill();
    plank(c, post[0] - 3, post[1] - 30, 6, 32, '#d8ad75', '#8e5f30', r, true);
    c.beginPath(); c.rect(post[0] - 7, post[1] - 26, 14, 11); c.fillStyle = lin(c, 0, post[1] - 26, 0, post[1] - 15, '#8f9aa4', '#58626c'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.beginPath(); c.arc(post[0], post[1] - 20.5, 2, 0, 7); c.fillStyle = on ? '#5dff6a' : '#3a3f44'; c.fill();
    if (on) { c.fillStyle = 'rgba(120,255,140,.35)'; c.beginPath(); c.arc(post[0], post[1] - 20.5, 4.5, 0, 7); c.fill(); }
    if (wet && on) {
      for (var k = 0; k < 3; k++) { var ph = prefs.reducedMotion ? k / 3 : (t * 0.5 + k / 3) % 1; c.globalAlpha = 0.5 * (1 - ph); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(ax, ay + 4, 22 + ph * 70, 7 + ph * 24, 0, 0, 7); c.stroke(); }
      c.globalAlpha = 1;
      for (var b = 0; b < 10; b++) { var bp = prefs.reducedMotion ? b / 10 : (t * 0.7 + b * 0.137) % 1, bx = ax - 40 + (b * 37) % 80, by = ay + 30 - bp * 26, br = 1.2 + bp * 2.5; c.globalAlpha = 1 - bp; c.beginPath(); c.arc(bx, by, br, 0, 7); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.8; c.stroke(); }
      c.globalAlpha = 1;
    } else if (wet) { c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1; c.beginPath(); c.ellipse(ax, ay + 4, 20 + bob * 2, 6, 0, 0, 7); c.stroke(); }
    // float: dark green drum with a lid, half sunk
    c.save(); c.translate(ax, ay + bob);
    c.beginPath(); c.ellipse(0, 2, 17, 6.5, 0, 0, 7); c.fillStyle = lin(c, 0, -4, 0, 9, '#5e7a5a', '#26382a'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    c.beginPath(); c.ellipse(0, -1, 13, 4.5, 0, 0, 7); c.fillStyle = lin(c, 0, -6, 0, 3, '#8aa585', '#4a6248'); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-5, -3, 5, 1.2, -0.1, 0, 7); c.fill();
    c.beginPath(); c.ellipse(0, -2, 3.2, 1.6, 0, 0, 7); c.fillStyle = '#2a3330'; c.fill();
    if (wet) { c.fillStyle = 'rgba(40,130,180,.5)'; c.beginPath(); c.ellipse(0, 5, 17.5, 3.4, 0, 0, Math.PI); c.fill(); }
    c.restore();
    if (!(wet && on)) return;
    // the fountain: a wavering jet, then drops falling in an umbrella
    var top = ay - 44 + Math.sin(t * 5) * 2;
    var jet = c.createLinearGradient(0, top, 0, ay); jet.addColorStop(0, 'rgba(255,255,255,.95)'); jet.addColorStop(1, 'rgba(200,240,255,.6)');
    c.beginPath(); c.moveTo(ax - 2.5, ay - 2); c.quadraticCurveTo(ax - 1.5 + Math.sin(t * 7) * 0.8, (top + ay) / 2, ax - 1, top); c.lineTo(ax + 1, top); c.quadraticCurveTo(ax + 1.5 + Math.sin(t * 7) * 0.8, (top + ay) / 2, ax + 2.5, ay - 2); c.closePath(); c.fillStyle = jet; c.fill();
    for (var s = 0; s < 16; s++) {
      var ang = (s / 16) * Math.PI * 2, vx = Math.cos(ang) * 26, vz = Math.sin(ang) * 9;
      for (var q = 0; q < 6; q++) {
        var u = prefs.reducedMotion ? q / 6 : ((t * 1.3 + q / 6 + s * 0.071) % 1);
        var dx = vx * u, dy = top + (ay - top) * u * u + vz * u * 0.6;
        c.globalAlpha = 0.9 - u * 0.5; c.fillStyle = s % 3 ? '#eafaff' : '#ffffff'; c.beginPath(); c.arc(ax + dx, dy, 1.6 - u * 0.6, 0, 7); c.fill();
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.75)'; for (var f = 0; f < 10; f++) { var fa = f / 10 * Math.PI * 2 + t; c.beginPath(); c.ellipse(ax + Math.cos(fa) * 22, ay + 3 + Math.sin(fa) * 7, 4, 1.6, 0, 0, 7); c.fill(); }
  }
  // Kreos, full body, flat-shapes style (Michael's pick from kreos-style-options, option F):
  // simple geometric shapes, flat colors, no outlines, a long shadow. Grin without a tongue.
  // Breathes and sways; every few seconds raises an arm to wave.
  var KP = { headY: -82, hrx: 28, hry: 25, earDx: 29, earDy: -12, earR: 16, bodyTop: -58, bodyW: 28, bodyBot: -4, footDx: 10, frx: 10, fry: 5.5, shX: 20, shY: -51, armLen: 27, armW: 6.5 };
  var KC = { fur: '#8b929c', dark: '#6b737e', belly: '#c9cdd3', muzzle: '#eceef1', pink: '#f08c98', mouth: '#2f3541', nose: '#2f3541', lens: '#222833' };
  // the things Kreos holds or throws during a trick, in Kreos's own coordinates
  function trickProps(c, id, te, p, bob, armR, armL, TAU, tk) {
    if (id === 'read') {   // an open book held in both paws; a page turns now and then
      var by = p.shY + 22 + bob * 0.4, flipP = (te % 2.2) / 2.2;
      c.fillStyle = '#3d6fd1'; c.beginPath(); c.moveTo(-22, by - 12); c.lineTo(0, by - 8); c.lineTo(22, by - 12); c.lineTo(22, by + 6); c.lineTo(0, by + 10); c.lineTo(-22, by + 6); c.closePath(); c.fill();
      c.fillStyle = '#fffaf0'; c.beginPath(); c.moveTo(-19, by - 10); c.lineTo(0, by - 6); c.lineTo(0, by + 7); c.lineTo(-19, by + 3); c.closePath(); c.fill(); c.beginPath(); c.moveTo(19, by - 10); c.lineTo(0, by - 6); c.lineTo(0, by + 7); c.lineTo(19, by + 3); c.closePath(); c.fill();
      if (flipP < 0.3) { var fx = 19 - flipP / 0.3 * 38; c.fillStyle = '#f1e8d6'; c.beginPath(); c.moveTo(0, by - 6); c.lineTo(fx, by - 10 - Math.sin(flipP / 0.3 * Math.PI) * 5); c.lineTo(fx, by + 3 - Math.sin(flipP / 0.3 * Math.PI) * 5); c.lineTo(0, by + 7); c.closePath(); c.fill(); }
      c.strokeStyle = 'rgba(80,80,90,.35)'; c.lineWidth = 0.8; for (var q = 0; q < 3; q++) { c.beginPath(); c.moveTo(-16, by - 5 + q * 4); c.lineTo(-4, by - 2 + q * 4); c.moveTo(4, by - 2 + q * 4); c.lineTo(16, by - 5 + q * 4); c.stroke(); }
    }
    if (id === 'juggle') {   // three pond stones in a looping cascade over Kreos's head
      for (var i = 0; i < 3; i++) {
        var f = (te * 0.75 + i / 3) % 1, half = f < 0.5, u = (f % 0.5) * 2, sx = half ? -26 + 52 * u : 26 - 52 * u, sy = p.headY - 26 - Math.sin(u * Math.PI) * (half ? 40 : 12);
        c.fillStyle = ['#c7ccd3', '#a9b0ba', '#dfe3e8'][i]; c.beginPath(); c.ellipse(sx, sy, 7, 6, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(sx - 1.5, sy - 1.5, 1.4, 0, TAU); c.fill();
      }
    }
    if (id === 'skip' && !(tk && tk.skate)) {   // a flat stone flies out over the water and skips three times
      var cyc = (te % 2.6) / 2.6;
      if (cyc >= 0.35) {
        var dir = tk.dir || [1, 0], R = tk.reach || 150, R0 = 24, fl = (cyc - 0.35) / 0.65, h = Math.floor(fl * 3), hf = fl * 3 - h, ht = [40, 16, 7][Math.min(2, h)];
        var along = function (q) { var d = R0 + (R - R0) * q; return [dir[0] * d, -8 + dir[1] * d]; };
        if (fl < 0.98) { var sp = along(fl); c.fillStyle = '#9aa2ad'; c.beginPath(); c.ellipse(sp[0], sp[1] - Math.sin(hf * Math.PI) * ht, 6, 3, 0, 0, TAU); c.fill(); }
        for (var r = 1; r <= Math.min(3, h); r++) { var rp = along(r / 3), age = fl - r / 3; c.strokeStyle = 'rgba(255,255,255,' + Math.max(0, 0.9 - age * 2.4).toFixed(2) + ')'; c.lineWidth = 2; c.beginPath(); c.ellipse(rp[0], rp[1], 7 + age * 40, 2.5 + age * 12, 0, 0, TAU); c.stroke(); }
      } else { var hx = p.shX + Math.cos(armR) * (p.armLen + 2), hy = p.shY + bob * 0.4 + Math.sin(armR) * (p.armLen + 2); c.fillStyle = '#9aa2ad'; c.beginPath(); c.ellipse(hx, hy, 5, 2.4, 0, 0, TAU); c.fill(); }
    }
    if (id === 'skip' && tk && tk.skate) {   // skates go on one foot at a time at the bridge, and come off the same way; a little ice spray at the turns
      var on = skatesOn(te), KS = SKATE; if (!on) return;
      [-1, 1].forEach(function (s, j) {
        if (on < 2 && j !== (te < KS.toSeat ? 0 : 1)) return;   // first one on is the left; first one off is the left too
        var fx = s * p.footDx;
        c.fillStyle = '#1c1c20'; c.beginPath(); c.ellipse(fx, -p.fry - 1, p.frx + 1.5, p.fry + 3, 0, 0, TAU); c.fill();   // black boot
        c.strokeStyle = '#e8e8ec'; c.lineWidth = 1; c.beginPath(); c.moveTo(fx - 3, -p.fry - 3); c.lineTo(fx + 3, -p.fry - 3); c.moveTo(fx - 3, -p.fry); c.lineTo(fx + 3, -p.fry); c.stroke();   // laces
        c.strokeStyle = '#b9c2cc'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(fx - p.frx - 2, 1.5); c.lineTo(fx + p.frx + 3, 1.5); c.stroke();   // blade
      });
      if (te > KS.outOn && te < KS.figEnd) { var turn = Math.abs(Math.cos((te - KS.outOn) / (KS.figEnd - KS.outOn) * TAU)); c.fillStyle = 'rgba(255,255,255,.9)'; for (var sp2 = 0; sp2 < 5; sp2++) { var a2 = sp2 * 1.3 + te * 3; c.globalAlpha = Math.max(0, 1 - turn * 1.8); c.beginPath(); c.arc(Math.cos(a2) * 16, -2 - Math.abs(Math.sin(a2)) * 7, 1.6, 0, TAU); c.fill(); } c.globalAlpha = 1; }
      return;
    }
    if (id === 'dance' && tk && tk.angel) return;
    if (id === 'dance') {   // music notes floating up
      c.fillStyle = '#8c52ff'; c.font = '700 16px system-ui, sans-serif'; c.textAlign = 'center';
      for (var n = 0; n < 3; n++) { var nf = (te * 0.5 + n / 3) % 1; c.globalAlpha = 1 - nf; c.fillText(n % 2 ? '♫' : '♪', (n - 1) * 24 + Math.sin(te * 2 + n) * 6, p.headY - 30 - nf * 40); }
      c.globalAlpha = 1;
    }
  }
  // ---- a friend comes to help: walks in from the right, does the job at its spot, walks back out ----
  var HELPER = null, HELP_T = { walkIn: 3, work: 2.6, walkOut: 2.6 };
  function helperJob(id) {
    var se = M.season(S).id;
    if (id === 'oulik') return se === 'winter' ? { at: [150, 150], fx: 'straw' } : { at: [640, 140], fx: 'grass' };
    if (id === 'slim') return se === 'winter' ? { at: [POND.x - 40, POND.y + 20], fx: 'sweep' } : se === 'fall' ? { at: [560, 440], fx: 'rake' } : { at: [560, 440], fx: 'mud' };
    if (id === 'efikas') return se === 'winter' && M.iceCover(S) > 0 ? { at: [AER.x - 40, AER.y + 30], fx: 'ice' } : { at: [POND.x + 60, POND.y + 40], fx: 'stir' };
    return { at: [610, 150], fx: 'none' };   // Kwaai drops off pellets at the feed plot
  }
  if (DEBUG) window.livingPondDebug = { kreosPos: function () { return kreosPos(); }, angels: function () { return angelsToday().length; } };
  function startHelper(id, msg) {
    var f = M.FRIENDS.filter(function (x) { return x.id === id; })[0], job = helperJob(id);
    // friends come in from the nearer side of the farm and walk at an easy pace (about Kreos's)
    var from = [job.at[0] < 400 ? -70 : 870, job.at[1] + 30], walk = Math.max(3, Math.hypot(job.at[0] - from[0], job.at[1] - from[1]) / 75);
    HELPER = { id: id, at: performance.now() / 1000, msg: msg, job: job, done: false, from: from, T: { walkIn: walk, work: HELP_T.work, walkOut: walk } };
    toast(f.name + ' is on the way to help…');
  }
  function drawHelper(c, t, nowS) {
    if (!HELPER) return;
    var H = HELPER, e = nowS - H.at, T = H.T, to = H.job.at, from = H.from, x, y, walk, flip = -1, working = false;
    var ease = function (q) { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };
    if (e < T.walkIn) { var q = ease(e / T.walkIn); x = from[0] + (to[0] - from[0]) * q; y = from[1] + (to[1] - from[1]) * q; walk = t * 7; flip = to[0] < from[0] ? -1 : 1; }
    else if (e < T.walkIn + T.work) { x = to[0]; y = to[1]; working = true; }
    else if (e < T.walkIn + T.work + T.walkOut) { var q2 = ease((e - T.walkIn - T.work) / T.walkOut); x = to[0] + (from[0] - to[0]) * q2; y = to[1] + (from[1] - to[1]) * q2; walk = t * 7; flip = from[0] > to[0] ? 1 : -1; }
    else { HELPER = null; return; }
    if (working && !H.done) { H.done = true; toast(H.msg); }   // the result shows once the job is done
    var we = e - T.walkIn, k = kAt(y) * 1.05;
    if (working || we > T.work) helperFx(c, H.job.fx, to, we, working, t);
    drawFriend(c, H.id, x, y + (working ? Math.abs(Math.sin(we * 6)) * -3 : 0), t, k, { walk: walk, flip: flip });
  }
  // what the helper leaves or does at the spot
  function helperFx(c, fx, at, we, working, t) {
    var x = at[0], y = at[1], A = Math.min(1, we / 0.6);
    c.save();
    if (fx === 'grass' || fx === 'straw') {   // bundles appear one by one
      var col = fx === 'grass' ? ['#5fa83a', '#3f7d24'] : ['#e2c45a', '#b8963a'];
      for (var b = 0; b < (working ? Math.ceil(A * 3) : 3); b++) { var bx = x + 26 + b * 13, by = y + 4 - (b % 2) * 4; c.fillStyle = col[0]; c.beginPath(); c.ellipse(bx, by, 7, 4, 0.3, 0, 7); c.fill(); c.strokeStyle = col[1]; c.lineWidth = 1.5; c.beginPath(); c.moveTo(bx - 3, by - 3); c.lineTo(bx + 3, by + 3); c.stroke(); }
    } else if (fx === 'mud' || fx === 'rake') {   // mud flung up from the bank, or a pile of raked leaves
      if (fx === 'rake') { for (var l = 0; l < 10 * A; l++) { mulberryLeaf(c, x + 22 + (l % 4) * 7, y + 2 - Math.floor(l / 4) * 4, 6, l, AUTUMN[l % 4], 'rgba(90,40,10,.35)'); } }
      else { c.fillStyle = '#6b4a2a'; c.beginPath(); c.ellipse(x + 30, y + 4, 14 * A, 6 * A, 0, 0, 7); c.fill(); if (working) for (var m = 0; m < 4; m++) { var ph = (we * 1.8 + m / 4) % 1; c.globalAlpha = 1 - ph; c.beginPath(); c.arc(x + 14 + m * 6, y - 10 - ph * 22, 3, 0, 7); c.fill(); } }
    } else if (fx === 'sweep') {   // puffs of snow swept off the ice
      if (working) { c.fillStyle = '#fff'; for (var p2 = 0; p2 < 6; p2++) { var ph2 = (we * 1.5 + p2 / 6) % 1; c.globalAlpha = 0.9 * (1 - ph2); c.beginPath(); c.arc(x - 20 - ph2 * 30, y + 6 - ph2 * 12 + (p2 % 3) * 3, 4 + ph2 * 4, 0, 7); c.fill(); } }
    } else if (fx === 'stir' || fx === 'ice') {   // ripples where Efikas swims laps, or shards where the horn breaks the ice
      if (fx === 'stir') { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.5; for (var r = 0; r < 3; r++) { var ph3 = (we * 0.8 + r / 3) % 1; c.globalAlpha = 1 - ph3; c.beginPath(); c.ellipse(x - 30, y + 6, 10 + ph3 * 40, 4 + ph3 * 14, 0, 0, 7); c.stroke(); } }
      else if (working) { c.fillStyle = 'rgba(235,246,252,.95)'; c.strokeStyle = 'rgba(150,180,205,.9)'; c.lineWidth = 1; for (var s3 = 0; s3 < 6; s3++) { var a3 = s3 * 1.05 + 0.3, d3 = 8 + A * 18; c.beginPath(); c.moveTo(x - 30 + Math.cos(a3) * d3, y + Math.sin(a3) * d3 * 0.5); c.lineTo(x - 30 + Math.cos(a3 + 0.3) * (d3 + 6), y + Math.sin(a3 + 0.3) * (d3 + 6) * 0.5); c.lineTo(x - 30 + Math.cos(a3 - 0.2) * (d3 + 4), y + Math.sin(a3 - 0.2) * (d3 + 4) * 0.5); c.closePath(); c.fill(); c.stroke(); } }
    }
    c.restore();
  }
  // ---- winter tricks ----
  // Ice skating, worked out from where Kreos started: walk to the nearest mulberry, sit and lace up
  // the skates, walk to the pond's edge, glide out, skate a figure-eight, and glide back.
  // Kreos sits on the footbridge over the stream to lace up his skates
  function skateSeat() { var b = stream()[37]; return [b.x, b.y + 4]; }
  // walk to the bridge, sit and lace up, step out and glide a figure-eight, glide back to the bank,
  // walk to the bridge in skates, sit and take them off, walk back
  var SKATE = { walkTo: 3, laced: 5.6, toEdge: 7.4, outOn: 8.2, figEnd: 14.6, ashore: 15.6, toSeat: 17, unlaced: 19.4, back: 21 };
  // which skates are on: 0, 1 (the first foot) or 2, as they go on and come off one at a time
  function skatesOn(te) { var S2 = SKATE; return te < S2.walkTo + 0.9 ? 0 : te < S2.walkTo + 1.8 ? 1 : te < S2.toSeat + 0.9 ? 2 : te < S2.toSeat + 1.8 ? 1 : 0; }
  function kAt(y) { return 0.95 + 0.22 * Math.max(0, Math.min(1, (y - (POND.y - POND.ry - 40)) / ((POND.ry + 40) * 2))); }   // a little bigger nearer the front
  function skateRoute(x0, y0, te) {
    var S2 = SKATE, seat = skateSeat(), tree = { x: seat[0], y: seat[1] };   // laces up on the bridge
    var ang = Math.atan2(tree.y - POND.y, tree.x - POND.x), edge = [POND.x + Math.cos(ang) * POND.rx * 0.86, POND.y + Math.sin(ang) * POND.ry * 0.86];
    var C = [POND.x, POND.y - 6], A = POND.rx * 0.24, Bh = A * 0.5;
    var fig = function (th) { return skateFig(C, A, Bh, th); };   // a figure-eight seen on the ice
    var lerp = function (a, b, q) { q = Math.max(0, Math.min(1, q)); q = q * q * (3 - 2 * q); return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; };
    var pos, walking = false, sitting = false, trail = null, prev;
    if (te < S2.walkTo) { pos = lerp([x0, y0], [tree.x, tree.y], te / S2.walkTo); prev = lerp([x0, y0], [tree.x, tree.y], (te - 0.05) / S2.walkTo); walking = true; }
    else if (te < S2.laced) { pos = [tree.x, tree.y]; prev = pos; sitting = true; }
    else if (te < S2.toEdge) { pos = lerp([tree.x, tree.y], edge, (te - S2.laced) / (S2.toEdge - S2.laced)); prev = lerp([tree.x, tree.y], edge, (te - 0.05 - S2.laced) / (S2.toEdge - S2.laced)); walking = true; }
    else if (te < S2.outOn) { pos = lerp(edge, fig(0), (te - S2.toEdge) / (S2.outOn - S2.toEdge)); prev = lerp(edge, fig(0), (te - 0.05 - S2.toEdge) / (S2.outOn - S2.toEdge)); }
    else if (te < S2.figEnd) { var th = (te - S2.outOn) / (S2.figEnd - S2.outOn) * Math.PI * 2; pos = fig(th); prev = fig(th - 0.03); trail = { fig: fig, upto: th, C: C, A: A, B: Bh }; }
    else {
      trail = { fig: fig, upto: Math.PI * 2, C: C, A: A, B: Bh }; SKATED = { day: S.day, made: S.time || 0, C: C, A: A, B: Bh };
      var seg = function (a, b, t0, t1, tt) { return lerp(a, b, (tt - t0) / (t1 - t0)); }, sp = [tree.x, tree.y];
      if (te < S2.ashore) { pos = seg(fig(0), edge, S2.figEnd, S2.ashore, te); prev = seg(fig(0), edge, S2.figEnd, S2.ashore, te - 0.05); }                 // glide back to the bank
      else if (te < S2.toSeat) { pos = seg(edge, sp, S2.ashore, S2.toSeat, te); prev = seg(edge, sp, S2.ashore, S2.toSeat, te - 0.05); walking = true; }   // clomp back to the bridge in skates
      else if (te < S2.unlaced) { pos = sp; prev = pos; sitting = true; }                                                                                   // sit and take them off
      else { pos = seg(sp, [x0, y0], S2.unlaced, S2.back, te); prev = seg(sp, [x0, y0], S2.unlaced, S2.back, te - 0.05); walking = true; }
    }
    var dx = pos[0] - prev[0], st = walking ? Math.sin(te * 9) : 0;
    return { x: pos[0], y: pos[1], k: kAt(pos[1]), flip: Math.abs(dx) > 0.01 ? (dx >= 0 ? 1 : -1) : 0, walking: walking, sitting: sitting, step: st, lift: walking ? [Math.max(0, st) * 4, Math.max(0, -st) * 4] : [0, 0], trail: trail };
  }
  // the lines the blades cut in the ice; they stay until snow covers them (or the ice thaws)
  var SKATED = null;
  function skatedFade() {
    if (!SKATED || M.iceCover(S) < 0.95) return 0;
    var snowing = function (d) { var s2 = Object.assign({}, S, { day: d }), w = M.weather(s2); return w && w.id === 'snow'; };
    for (var d = SKATED.day + 1; d < S.day; d++) if (snowing(d)) return 0;   // a snowfall since then has covered them
    if (!snowing(S.day)) return 1;
    var since = S.day === SKATED.day ? (S.time || 0) - SKATED.made : (S.time || 0);   // fading under today's snow over about six hours
    return Math.max(0, 1 - since / 0.25);
  }
  function drawSkated(c) {
    var f = skatedFade(); if (f <= 0 || (KW.trick && KW.trick.skate)) return;
    var K = SKATED; skateTrail(c, { trail: { upto: Math.PI * 2, fig: function (th) { return skateFig(K.C, K.A, K.B, th); } } }, f);
  }
  // A skater's figure eight: two circles that touch in the middle, drawn flat on the ice the way the
  // pond is seen (twice as wide as deep). th runs 0..2π: the first half is the left circle (clockwise),
  // the second half the right one (the other way), passing smoothly through the middle.
  function skateFig(C, r, ry, th) {
    var q = ((th / (Math.PI * 2)) % 1 + 1) % 1, phi = (q < 0.5 ? q : q - 0.5) * 2 * Math.PI * 2;
    return q < 0.5 ? [C[0] - r + r * Math.cos(phi), C[1] + ry * Math.sin(phi)] : [C[0] + r - r * Math.cos(phi), C[1] + ry * Math.sin(phi)];
  }
  function skateTrail(c, R, alpha) {
    c.save(); c.globalAlpha = alpha === undefined ? 1 : alpha; c.strokeStyle = 'rgba(150,180,205,.55)'; c.lineWidth = 1.4; c.beginPath();
    for (var q = 0; q <= R.trail.upto; q += 0.05) { var pt = R.trail.fig(q); if (q) c.lineTo(pt[0], pt[1] + 2); else c.moveTo(pt[0], pt[1] + 2); }
    c.stroke(); c.restore();
  }
  // Snow angel: Kreos walks over beside the record player, falls back into the snow, sweeps his arms,
  // gets up and walks back. The angel stays in the snow and slowly fills in.
  // each snow angel that day goes in a fresh patch of snow beside the last one, so they all stay
  var ANGEL_SPOTS = [[0, 0], [-82, 8], [-164, 2], [-41, 44], [-123, 48]];
  function angelSpot(n) { var o = ANGEL_SPOTS[n % ANGEL_SPOTS.length]; return [RP.x - 60 + o[0], RP.y + 16 + o[1]]; }
  function angelsToday() { return ANGELS.filter(function (a) { return a.day === S.day; }); }
  var ANGEL_SPOT = angelSpot(0), ANGEL_T = { there: 2.4, up: 7.6, back: 10 };
  function angelRoute(x0, y0, te) {
    var A = (KW.trick && KW.trick.spot) || ANGEL_SPOT, T = ANGEL_T, ease = function (q) { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }, pos, walking = false, dir = 0;
    if (te < T.there) { var q = ease(te / T.there); pos = [x0 + (A[0] - x0) * q, y0 + (A[1] - y0) * q]; walking = true; dir = A[0] - x0; }
    else if (te < T.up) pos = A;
    else { var q2 = ease((te - T.up) / (T.back - T.up)); pos = [A[0] + (x0 - A[0]) * q2, A[1] + (y0 - A[1]) * q2]; walking = true; dir = x0 - A[0]; }
    var st = walking ? Math.sin(te * 9) : 0;
    return { x: pos[0], y: pos[1], k: kAt(pos[1]), flip: walking ? (dir >= 0 ? 1 : -1) : 1, walking: walking, step: st, lift: walking ? [Math.max(0, st) * 4, Math.max(0, -st) * 4] : [0, 0], te: te - T.there };
  }
  function angelPhase(te) {
    if (te < 0) return { lie: 0, armR: 1.25, armL: Math.PI - 1.25, printed: false };
    var lie = te < 0.7 ? te / 0.7 : te < 4.2 ? 1 : te < 5 ? 1 - (te - 4.2) / 0.8 : 0;
    // the arms sweep the whole way, from down at the sides up over the head and back
    var sweep = te > 0.7 && te < 4.2 ? 0.5 - 0.5 * Math.cos((te - 0.7) * 3.6) : 0;
    return { lie: lie, armR: 1.3 - sweep * 2.9, armL: Math.PI - 1.3 + sweep * 2.9, printed: te > 0.75 };
  }
  // how far the arms have swept so far (0 = at his sides, 1 = over his head): the print follows them
  function angelReach(te) { if (te < 0.7) return 0; var half = Math.PI / 3.6; return te - 0.7 >= half ? 1 : 0.5 - 0.5 * Math.cos((te - 0.7) * 3.6); }
  var ANGELS = [];   // the day's snow angels stay in the snow, each filling in on its own
  // The print is Kreos's own shape lying on his back: round head with both ears, his pear-shaped
  // body, two feet, and the two "wings" his arms swept from his sides up over his head.
  function angelPrint(c, te, fade) {
    if (!angelPhase(te).printed) return;
    var p = KP, TAU = Math.PI * 2, grow = angelReach(te);   // the wings reach as far as his arms have swept
    c.save(); c.globalAlpha = Math.min(1, (te - 0.75) / 0.3) * (fade === undefined ? 1 : fade);
    c.translate(0, -12); c.rotate(-Math.PI / 2);                         // the same lying-down turn as Kreos
    // a classic snow angel with Kreos's round head and ears: two fan-shaped wings where the arms
    // swept (from down at the sides up toward the head) and a flared skirt where the legs swept
    var sil = new Path2D(), hy = p.headY;
    [-1, 1].forEach(function (s) {
      var ox = s * (p.shX + 4), oy = p.shY + 2, R = p.armLen + 12, a0 = 1.25, a1 = 1.25 - 2.55 * grow, N = 18;   // grows with his arm; stops beside the head
      var pt = function (a) { return [ox + s * Math.cos(a) * R, oy + Math.sin(a) * R]; };
      sil.moveTo(ox, oy);
      for (var i = 0; i <= N; i++) { var q = pt(a0 + (a1 - a0) * i / N); sil.lineTo(q[0], q[1]); }
      sil.closePath();
    });
    sil.moveTo(-p.bodyW * 0.7, p.bodyTop + 4);   // skirt
    sil.bezierCurveTo(-p.bodyW * 0.9, p.bodyTop + 26, -p.bodyW * 1.5, p.bodyBot - 4, -p.bodyW * 1.35, p.bodyBot + 4);
    sil.quadraticCurveTo(0, p.bodyBot + 14, p.bodyW * 1.35, p.bodyBot + 4);
    sil.bezierCurveTo(p.bodyW * 1.5, p.bodyBot - 4, p.bodyW * 0.9, p.bodyTop + 26, p.bodyW * 0.7, p.bodyTop + 4);
    sil.quadraticCurveTo(0, p.bodyTop - 4, -p.bodyW * 0.7, p.bodyTop + 4); sil.closePath();
    sil.moveTo(p.hrx, hy); sil.ellipse(0, hy, p.hrx, p.hry, 0, 0, TAU);   // head
    [-1, 1].forEach(function (s) { var ex = s * p.earDx * 0.9, ey = hy + p.earDy - 4, er = p.earR * 0.7; sil.moveTo(ex + er, ey); sil.arc(ex, ey, er, 0, TAU); });
    // one soft hollow: fill all the parts together, then a faint rim drawn only on the outside
    c.fillStyle = 'rgb(214,226,241)'; c.fill(sil, 'nonzero');
    c.globalCompositeOperation = 'destination-over'; c.strokeStyle = 'rgba(150,172,204,.45)'; c.lineWidth = 2; c.stroke(sil);
    c.restore();
  }
  // winter clothes: a knitted scarf at the neck and a woolly hat with a bobble (design section 31)
  var WRAP = { kreos: ['#d8344a', '#f5f0e6'], cogi: ['#2f8fd8', '#ffd23f'], oulik: ['#8c52ff', '#f5f0e6'], slim: ['#2fa36b', '#f5f0e6'], efikas: ['#ff9a3c', '#ffffff'], kwaai: ['#1f6fb5', '#f5f0e6'] };
  var DRESS_WINTER = false;   // set while drawing the winter pictures of friends
  function wintry() { return DRESS_WINTER || (!INDOORS_DRAW && ((S && M.season(S).id === 'winter') || (LOOK && LOOK.w.winter > 0.5))); }   // hat and scarf come off indoors
  function scarf(c, p, bob, col) {
    var y0 = p.bodyTop + bob * 0.4 + 3, w = p.bodyW * 0.72;
    c.save(); c.fillStyle = col[0];
    c.beginPath(); c.moveTo(-w, y0 - 4); c.quadraticCurveTo(0, y0 + 5, w, y0 - 4); c.lineTo(w, y0 + 4); c.quadraticCurveTo(0, y0 + 13, -w, y0 + 4); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(w * 0.35, y0 + 4); c.lineTo(w * 0.75, y0 + 4); c.lineTo(w * 0.85, y0 + 24); c.lineTo(w * 0.45, y0 + 26); c.closePath(); c.fill();   // the hanging end
    c.strokeStyle = col[1]; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.5, y0 + 14); c.lineTo(w * 0.8, y0 + 13); c.moveTo(w * 0.53, y0 + 20); c.lineTo(w * 0.83, y0 + 19); c.stroke();
    c.restore();
  }
  // rain clothes: a bright raincoat with sleeves, rubber boots and a sou'wester hat, outdoors on a rainy day
  var RAIN = { kreos: '#ffd23f', cogi: '#ff7a6b', oulik: '#5ec2f0', slim: '#ffa63a', efikas: '#b98cf0', kwaai: '#6fd16a' };
  var INDOORS_DRAW = false;   // set while drawing inside the house
  function rainy() { if (INDOORS_DRAW || DRESS_WINTER || !S) return false; var wx = M.weather(S); return !!(wx && wx.id === 'rain'); }
  function raincoat(c, p, col) {
    var w = p.bodyW, tp = p.bodyTop, bt = p.bodyBot, dk = mix(col, '#000000', 0.25);
    c.beginPath(); c.moveTo(-w * 0.62, tp); c.bezierCurveTo(-w * 1.12, tp + (bt - tp) * 0.25, -w * 1.18, bt - 6, -w * 1.08, bt + 3);
    c.lineTo(w * 1.08, bt + 3); c.bezierCurveTo(w * 1.18, bt - 6, w * 1.12, tp + (bt - tp) * 0.25, w * 0.62, tp); c.quadraticCurveTo(0, tp - 4, -w * 0.62, tp); c.closePath();
    c.fillStyle = lin(c, -w, 0, w, 0, mix(col, '#ffffff', 0.18), dk); c.fill(); c.strokeStyle = 'rgba(40,30,10,.45)'; c.lineWidth = 1.2; c.stroke();
    c.strokeStyle = dk; c.lineWidth = 1.4; c.beginPath(); c.moveTo(2, tp + 2); c.lineTo(2, bt + 2); c.stroke();   // the front edge
    [tp + 12, tp + 24, tp + 36].forEach(function (yy) { c.fillStyle = '#3b2a1a'; c.fillRect(-4, yy - 1.6, 4, 3.2); });   // toggles
    c.fillStyle = mix(col, '#ffffff', 0.3); [-1, 1].forEach(function (s2) { c.beginPath(); c.moveTo(0, tp - 1); c.lineTo(s2 * w * 0.62, tp - 1); c.lineTo(s2 * w * 0.3, tp + 11); c.closePath(); c.fill(); });   // collar
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-w * 0.55, tp + (bt - tp) * 0.4, 3, (bt - tp) * 0.28, 0.1, 0, 7); c.fill();   // shine
  }
  function boots(c, p, step, lift, walking, col) {
    [-1, 1].forEach(function (s2, j) {
      var fx = s2 * p.footDx + (walking ? (j ? -step : step) * 3 : 0), fy = -p.fry + 2.5 - lift[j];
      c.beginPath(); if (c.roundRect) c.roundRect(fx - p.frx + 1, fy - 13, (p.frx - 1) * 2, 17, [4, 4, 5, 5]); else c.rect(fx - p.frx + 1, fy - 13, (p.frx - 1) * 2, 17);
      c.fillStyle = lin(c, fx - p.frx, 0, fx + p.frx, 0, mix(col, '#ffffff', 0.15), mix(col, '#000000', 0.25)); c.fill(); c.strokeStyle = 'rgba(40,30,10,.45)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(fx - p.frx + 2, fy - 13, (p.frx - 2) * 2, 2.5);
    });
  }
  function souwester(c, hrx, hry, col, brimY) {
    var by = brimY === undefined ? -hry * 0.45 : brimY, top = Math.min(-hry - 4, by - 15), w = hrx * 0.84;
    c.save();
    c.beginPath(); c.ellipse(0, by + 2, hrx * 1.22, 7, 0, 0, 7); c.fillStyle = mix(col, '#000000', 0.15); c.fill(); c.strokeStyle = 'rgba(40,30,10,.45)'; c.lineWidth = 1; c.stroke();   // wide brim
    c.beginPath(); c.moveTo(-w, by + 1); c.bezierCurveTo(-w, top - 2, w, top - 2, w, by + 1); c.closePath(); c.fillStyle = lin(c, -w, 0, w, 0, mix(col, '#ffffff', 0.2), mix(col, '#000000', 0.1)); c.fill(); c.stroke();
    c.strokeStyle = mix(col, '#000000', 0.3); c.lineWidth = 1; c.beginPath(); c.moveTo(-w * 0.9, by - 3); c.quadraticCurveTo(0, by - 6, w * 0.9, by - 3); c.stroke();
    c.restore();
  }
  // brimY: where the brim sits (default: just above the brow); Kreos's sits higher, above his sunglasses
  // pretend-play hats for the cave: a magician's pointed hat, or a warrior's cardboard helmet with a plume
  function costumeHat(c, role) {
    var TAU = Math.PI * 2;
    if (role === 'explorer') return;   // just exploring: plain old Kreos
    if (role === 'magician') {
      c.beginPath(); c.ellipse(0, -22, 34, 7, 0, 0, TAU); c.fillStyle = '#4a2088'; c.fill(); c.strokeStyle = '#2e1356'; c.lineWidth = 1.5; c.stroke();
      c.beginPath(); c.moveTo(-22, -24); c.quadraticCurveTo(-8, -60, 10, -86); c.quadraticCurveTo(14, -60, 22, -24); c.closePath(); c.fillStyle = '#6b34b8'; c.fill(); c.stroke();
      c.fillStyle = '#ffe14a'; [[-4, -40, 5], [8, -58, 4], [2, -30, 3]].forEach(function (q) { c.beginPath(); for (var si = 0; si < 10; si++) { var rr = si % 2 ? q[2] * 0.4 : q[2], an = si * Math.PI / 5; c.lineTo(q[0] + Math.cos(an) * rr, q[1] + Math.sin(an) * rr); } c.fill(); });
      sparkle(c, 10, -88, 5, 1);
    } else {
      c.fillStyle = '#d23a30'; c.beginPath(); c.moveTo(-4, -46); c.bezierCurveTo(6, -78, 34, -74, 40, -56); c.quadraticCurveTo(24, -62, 10, -44); c.closePath(); c.fill(); c.strokeStyle = '#7e1c16'; c.lineWidth = 1.2; c.stroke();   // plume
      var hg = c.createLinearGradient(-30, -50, 30, -18); hg.addColorStop(0, 'rgba(244,247,250,.75)'); hg.addColorStop(0.45, 'rgba(170,180,192,.6)'); hg.addColorStop(1, 'rgba(93,104,116,.7)');
      c.beginPath(); c.moveTo(-31, -16); c.bezierCurveTo(-32, -54, 32, -54, 31, -16); c.closePath(); c.save(); c.clip(); c.fillStyle = cardFill(c); c.fillRect(-34, -56, 68, 42); c.fillStyle = hg; c.fillRect(-34, -56, 68, 42); c.restore(); c.strokeStyle = '#3c444d'; c.lineWidth = 2; c.stroke();
      gem(c, -14, -34, 3.5, '#4fd1ff'); gem(c, 14, -34, 3.5, '#ff4fa3');
      c.fillStyle = '#c9a23a'; c.fillRect(-32, -21, 64, 6); c.strokeRect(-32, -21, 64, 6); c.fillRect(-2.5, -48, 5, 28);   // brass rim and crest
      c.fillStyle = '#8f99a5'; c.beginPath(); c.moveTo(-3.5, -15); c.lineTo(3.5, -15); c.lineTo(2.5, -3); c.lineTo(-2.5, -3); c.closePath(); c.fill(); c.stroke();   // nose guard
      [-22, -12, 12, 22].forEach(function (rx) { c.fillStyle = '#e8eef2'; c.beginPath(); c.arc(rx, -18, 1.5, 0, TAU); c.fill(); });
    }
  }
  function woollyHat(c, hrx, hry, col, brimY) {
    var by = brimY === undefined ? -hry * 0.45 : brimY, top = Math.min(-hry - 6, by - 16), w = hrx * 0.86;
    c.save(); c.fillStyle = col[0];
    c.beginPath(); c.moveTo(-w, by); c.bezierCurveTo(-w, top - 4, w, top - 4, w, by); c.closePath(); c.fill();
    c.fillStyle = col[1]; c.beginPath(); c.moveTo(-w - 2, by); c.lineTo(w + 2, by); c.lineTo(w + 2, by + 7); c.lineTo(-w - 2, by + 7); c.closePath(); c.fill();   // turned-up brim
    c.beginPath(); c.arc(0, top - 3, 6, 0, Math.PI * 2); c.fill();   // bobble
    c.restore();
  }
  function drawKreos(c, x, y, t, k, pose) {
    var kRain = !pose.costume && rainy(), kWint = !pose.costume && wintry();   // no rain gear or woolly hat in the cave: it's dry underground, and he's dressed up
    pose = pose || {};
    var p = KP, rm = prefs.reducedMotion, TAU = Math.PI * 2;
    var bob = rm ? 0 : Math.sin(t * 2), br = rm ? 0 : Math.sin(t * 2) * 0.9;
    var waving = !rm && pose.wave, armR = waving ? -0.6 + Math.sin(t * 11) * 0.3 : 1.25, armL = Math.PI - 1.25;
    var step = pose.walk !== undefined ? Math.sin(pose.walk) : 0, lift = [0, 0];
    if (pose.walk !== undefined) { armR = 1.25 + step * 0.45; armL = Math.PI - 1.25 + step * 0.45; lift = [Math.max(0, step) * 4, Math.max(0, -step) * 4]; bob = -Math.abs(step) * 1.6; }
    if (pose.work) { var hit = Math.sin(t * 12); armR = 0.55 + hit * 0.35; armL = Math.PI - 0.55 - hit * 0.35; bob = 2 + Math.abs(hit) * 1.2; }
    var tilt = rm ? 0 : Math.sin(t * 0.8) * 0.04 + (waving ? 0.07 : 0);
    function fill(col) { c.fillStyle = col; c.fill(); }
    function arm(s, ang) {
      var L = p.armLen, w = p.armW; c.save(); c.translate(s * p.shX, p.shY); c.rotate(ang);
      c.beginPath(); c.moveTo(0, -w); c.bezierCurveTo(L * 0.4, -w - 1.2, L * 0.8, -w, L, -w * 0.8); c.arc(L, 0, w * 0.8, -Math.PI / 2, Math.PI / 2); c.bezierCurveTo(L * 0.8, w, L * 0.4, w + 1.2, 0, w); c.closePath(); fill(kRain ? RAIN.kreos : KC.fur);
      c.beginPath(); c.arc(L + 1, 0, w * 0.75, 0, TAU); fill(KC.dark); c.restore();
    }
    if (pose.can !== undefined) { waving = false; armR = pose.walk !== undefined ? 0.75 + step * 0.08 : 0.75 - pose.can * 0.6; }   // one arm out in front, holding the watering can
    if (pose.sleep) { bob = 0; tilt = 0; waving = false; armR = 1.25; armL = Math.PI - 1.25; }
    var tk = pose.trick && !rm && pose.walk === undefined && !pose.work && !pose.sleep ? pose.trick : null, te = tk ? tk.e : 0, spinA = 0, hop = 0;
    var yoyo = tk && tk.id === 'yoyo';
    if (tk) waving = false;
    if (yoyo) { armR = 0.55 + Math.max(0, Math.sin(te * 2.6)) * 0.35; tilt = 0.06; }
    if (tk && tk.id === 'read') { armR = 0.95; armL = Math.PI - 0.95; tilt = 0; bob = 3; }
    if (tk && tk.id === 'cartwheel') { var cw = Math.min(1, te / 3); spinA = TAU * 2 * (cw * cw * (3 - 2 * cw)); hop = Math.sin(cw * Math.PI * 2) * 10; armR = -0.05; armL = Math.PI + 0.05; tilt = 0; }
    if (tk && tk.id === 'juggle') { armR = -0.75 + 0.3 * Math.sin(te * 7); armL = Math.PI + 0.75 - 0.3 * Math.sin(te * 7 + Math.PI); tilt = 0; }
    if (tk && tk.id === 'skip') { var sw = (te % 2.6) / 2.6; armR = sw < 0.25 ? -1.3 + sw * 4 * 0.4 : sw < 0.35 ? -0.9 + (sw - 0.25) * 10 * 2.2 : 1.25; tilt = sw < 0.35 ? -0.08 : 0; }
    var skate = tk && tk.id === 'skip' && tk.skate, angel = tk && tk.id === 'dance' && tk.angel, flipNow = 0;
    if (skate) { /* position, steps and arms come from skateRoute() below */ }
    else if (angel) { var AR = angelRoute(x, y, te), ap = angelPhase(AR.te); x = AR.x; y = AR.y; k = AR.k; flipNow = AR.flip; if (AR.walking) { step = AR.step; lift = AR.lift; armR = 1.25 + step * 0.45; armL = Math.PI - 1.25 + step * 0.45; bob = -Math.abs(step) * 1.6; } else { armR = ap.armR; armL = ap.armL; tilt = 0; bob = 0; } var angelTe = AR.te; }
    else if (tk && tk.id === 'dance') { var dn = te * 5; tilt = 0.18 * Math.sin(dn); bob = -Math.abs(Math.sin(dn)) * 5; armR = -0.85 + 0.45 * Math.sin(dn); armL = Math.PI + 0.85 - 0.45 * Math.sin(dn + Math.PI); }
    if (skate) { var SR = skateRoute(x, y, te); x = SR.x; y = SR.y; k = SR.k; flipNow = SR.flip; step = SR.step; lift = SR.lift; if (SR.walking) { armR = 1.25 + step * 0.45; armL = Math.PI - 1.25 + step * 0.45; bob = -Math.abs(step) * 1.6; } if (SR.sitting) { var tug = Math.sin(te * 11); bob = 9; armR = 1.75 + tug * 0.18; armL = Math.PI - 1.75 + tug * 0.18; tilt = 0.22; /* bent over, tugging the laces */ } if (SR.trail) skateTrail(c, SR); }
    c.save(); c.translate(x, y); c.scale(k * (flipNow || pose.flip || 1), k); if (pose.work) c.rotate(0.08);
    if (angel && !AR.walking) { angelPrint(c, angelTe); if (angelPhase(angelTe).printed && !ANGELS.some(function (a) { return a.at === KW.trick.at; })) ANGELS = angelsToday().concat([{ x: x, y: y, k: k, flip: flipNow || 1, day: S.day, made: S.time || 0, at: KW.trick.at }]); }   // drawn with Kreos while he's there; after that it stays put (below)
    if (spinA || hop) { c.translate(0, -50 - hop); c.rotate(spinA); c.translate(0, 50); } if (pose.sleep) { c.translate(0, -12); c.rotate(-Math.PI / 2); }
    if (angel) { var lie = angelPhase(angelTe).lie; c.translate(0, -12 * lie); c.rotate(-Math.PI / 2 * lie); }
    // round shadow under the feet, shrinking a little as the feet lift
    c.fillStyle = 'rgba(20,60,10,.28)'; c.beginPath(); c.ellipse(0, 1, 27 - Math.max(lift[0], lift[1]) * 0.6, 7, 0, 0, TAU); c.fill();
    [-1, 1].forEach(function (s, j) { c.beginPath(); c.ellipse(s * p.footDx + (pose.walk !== undefined ? (j ? -step : step) * 3 : 0), -p.fry + 2.5 - lift[j], p.frx, p.fry, 0, 0, TAU); fill(KC.dark); });
    if (kRain) boots(c, p, step, lift, pose.walk !== undefined, mix(RAIN.kreos, '#e04e40', 0.5));
    c.save(); c.translate(0, bob * 0.4);
    var w = p.bodyW, tp = p.bodyTop, bt = p.bodyBot;
    if (pose.costume === 'warrior' && pose.shieldBack) {   // his hands are full (a light and the sword), so the shield goes on his back, peeking out behind him
      var sbx = w * 0.95 * (flipNow || pose.flip || 1), sby = tp + 6, sbr = w * 0.62; c.beginPath(); c.arc(sbx, sby, sbr, 0, TAU); c.save(); c.clip(); c.fillStyle = cardFill(c); c.fillRect(sbx - sbr, sby - sbr, sbr * 2, sbr * 2); c.fillStyle = 'rgba(160,40,30,.45)'; c.fillRect(sbx - sbr, sby - sbr, sbr * 2, sbr * 2); c.restore();
      c.strokeStyle = '#59626c'; c.lineWidth = 3.5; c.stroke(); c.strokeStyle = '#5a3a1e'; c.lineWidth = 3; c.beginPath(); c.moveTo(-w * 0.5, tp + 6); c.lineTo(w * 0.6, bt - 10); c.stroke();   // and its strap across his chest
    }
    if (pose.costume === 'magician') {   // a starry cape behind him
      c.beginPath(); c.moveTo(-w * 0.5, tp + 4); c.quadraticCurveTo(-w * 1.5, bt - 4, -w * 1.25, bt + 6); c.lineTo(w * 1.25, bt + 6); c.quadraticCurveTo(w * 1.5, bt - 4, w * 0.5, tp + 4); c.closePath();
      c.fillStyle = '#5b2a9e'; c.fill(); c.strokeStyle = '#2e1356'; c.lineWidth = 1.5; c.stroke();
      [[-w * 1.05, bt - 10], [w * 1.0, bt - 18], [-w * 0.8, tp + 22], [w * 0.85, tp + 26]].forEach(function (q) { c.fillStyle = '#ffe14a'; c.beginPath(); for (var si = 0; si < 10; si++) { var rr = si % 2 ? 1.6 : 4, an = si * Math.PI / 5; c.lineTo(q[0] + Math.cos(an) * rr, q[1] + Math.sin(an) * rr); } c.fill(); });
    }
    c.beginPath(); c.moveTo(-w * 0.57, tp + 2); c.bezierCurveTo(-w * 1.07, tp + (bt - tp) * 0.25, -w * 1.1, bt - 8, -w * 0.53, bt - 1); c.quadraticCurveTo(0, bt + 4, w * 0.53, bt - 1); c.bezierCurveTo(w * 1.1, bt - 8, w * 1.07, tp + (bt - tp) * 0.25, w * 0.57, tp + 2); c.quadraticCurveTo(0, tp - 5 - br, -w * 0.57, tp + 2); c.closePath(); fill(KC.fur);
    var bw = w * 0.42, bt0 = tp + 6, bb = bt - 7;
    c.beginPath(); c.moveTo(-bw * 0.8, bt0); c.bezierCurveTo(-bw * 1.3, bt0 + (bb - bt0) * 0.4, -bw, bb, 0, bb); c.bezierCurveTo(bw, bb, bw * 1.3, bt0 + (bb - bt0) * 0.4, bw * 0.8, bt0); c.quadraticCurveTo(0, bt0 - 3, -bw * 0.8, bt0); c.closePath(); fill(KC.belly);
    if (kRain) raincoat(c, p, RAIN.kreos);
    if (pose.costume === 'warrior') {   // a steel breastplate over a red tunic, with a belt
      c.beginPath(); c.moveTo(-w * 0.78, bt0 + 2); c.lineTo(w * 0.78, bt0 + 2); c.lineTo(w * 0.86, bb + 4); c.quadraticCurveTo(0, bb + 10, -w * 0.86, bb + 4); c.closePath(); c.fillStyle = '#b8322a'; c.fill();
      var bp = c.createLinearGradient(-bw, bt0, bw, bb); bp.addColorStop(0, '#eef2f6'); bp.addColorStop(0.5, '#a3adb8'); bp.addColorStop(1, '#66717d');
      c.beginPath(); c.moveTo(-bw * 1.05, bt0 - 1); c.bezierCurveTo(-bw * 1.4, bt0 + (bb - bt0) * 0.5, -bw * 0.9, bb - 6, 0, bb - 4); c.bezierCurveTo(bw * 0.9, bb - 6, bw * 1.4, bt0 + (bb - bt0) * 0.5, bw * 1.05, bt0 - 1); c.quadraticCurveTo(0, bt0 - 5, -bw * 1.05, bt0 - 1); c.closePath(); c.fillStyle = bp; c.fill(); c.strokeStyle = '#3c444d'; c.lineWidth = 1.6; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, bt0 + 2); c.lineTo(0, bb - 8); c.stroke();
      c.fillStyle = '#5a3a1e'; c.fillRect(-w * 0.84, bb - 4, w * 1.68, 5); c.fillStyle = '#d8b44a'; c.fillRect(-4, bb - 5, 8, 7);
    } else if (pose.costume === 'magician') {   // a long starry robe with a golden sash
      c.beginPath(); c.moveTo(-w * 0.6, tp + 4); c.quadraticCurveTo(-w * 1.15, bt - 10, -w * 0.95, bt + 4); c.quadraticCurveTo(0, bt + 10, w * 0.95, bt + 4); c.quadraticCurveTo(w * 1.15, bt - 10, w * 0.6, tp + 4); c.quadraticCurveTo(0, tp - 2, -w * 0.6, tp + 4); c.closePath();
      c.fillStyle = '#4b2190'; c.fill(); c.strokeStyle = '#2e1356'; c.lineWidth = 1.5; c.stroke();
      c.strokeStyle = '#ffd54a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-w * 0.15, tp + 4); c.lineTo(-w * 0.15, bt + 6); c.moveTo(w * 0.15, tp + 4); c.lineTo(w * 0.15, bt + 6); c.stroke();
      c.fillStyle = '#ffd54a'; c.fillRect(-w * 0.9, (tp + bt) / 2 + 4, w * 1.8, 4);
      [[-w * 0.55, tp + 16, 3.5], [w * 0.5, tp + 24, 3], [-w * 0.45, bt - 6, 3], [w * 0.6, bt - 10, 3.5]].forEach(function (q) { c.beginPath(); for (var si = 0; si < 10; si++) { var rr = si % 2 ? q[2] * 0.4 : q[2], an = si * Math.PI / 5; c.lineTo(q[0] + Math.cos(an) * rr, q[1] + Math.sin(an) * rr); } c.fill(); });
    }
    arm(-1, armL); if (!waving) arm(1, armR); if (pose.can !== undefined) waterCan(c, p.shX + Math.cos(armR) * p.armLen, p.shY + Math.sin(armR) * p.armLen, pose.can);
    if (pose.costume === 'warrior' && !pose.shieldBack) {   // a round cardboard shield on his arm, painted, with an iron boss
      var shx = -w * 0.95 * (flipNow || pose.flip || 1), shy = (tp + bt) / 2 + 2, sr = w * 0.62; c.beginPath(); c.arc(shx, shy, sr, 0, TAU); c.save(); c.clip(); c.fillStyle = cardFill(c); c.fillRect(shx - sr, shy - sr, sr * 2, sr * 2); c.fillStyle = 'rgba(160,40,30,.45)'; c.fillRect(shx - sr, shy - sr, sr * 2, sr * 2); c.restore();
      c.strokeStyle = 'rgba(60,35,15,.6)'; c.lineWidth = 1; for (var pl = -2; pl <= 2; pl++) { var px = shx + pl * sr * 0.38; c.beginPath(); c.moveTo(px, shy - Math.sqrt(Math.max(0, sr * sr - Math.pow(px - shx, 2)))); c.lineTo(px, shy + Math.sqrt(Math.max(0, sr * sr - Math.pow(px - shx, 2)))); c.stroke(); }
      c.beginPath(); c.arc(shx, shy, sr, 0, TAU); c.strokeStyle = '#59626c'; c.lineWidth = 3.5; c.stroke();
      var bo = c.createRadialGradient(shx - 2, shy - 2, 1, shx, shy, sr * 0.3); bo.addColorStop(0, '#f0f3f6'); bo.addColorStop(1, '#6a747e'); c.fillStyle = bo; c.beginPath(); c.arc(shx, shy, sr * 0.28, 0, TAU); c.fill();
    }
    c.restore();
    if (kWint && !kRain) scarf(c, p, bob, WRAP.kreos);
    c.save(); c.translate(0, p.headY + bob); c.rotate(tilt);
    [-1, 1].forEach(function (s) {
      c.beginPath(); c.arc(s * p.earDx, p.earDy, p.earR, 0, TAU); fill(KC.fur);
      c.beginPath(); c.ellipse(s * (p.earDx + 1), p.earDy + 1, p.earR * 0.53, p.earR * 0.63, s * 0.2, 0, TAU); fill(KC.pink);
    });
    c.beginPath(); c.ellipse(0, 0, p.hrx, p.hry, 0, 0, TAU); fill(KC.fur);
    var f = p.hrx / 27; c.scale(f, f);
    c.beginPath(); c.ellipse(0, 12, 15, 10, 0, 0, TAU); fill(KC.muzzle);
    c.beginPath(); c.moveTo(-11, 9); c.quadraticCurveTo(0, 22, 11, 9); c.quadraticCurveTo(0, 13, -11, 9); c.closePath(); fill(KC.mouth);
    c.beginPath(); c.moveTo(-6, -4); c.bezierCurveTo(-8, 6, -5, 10, 0, 10); c.bezierCurveTo(5, 10, 8, 6, 6, -4); c.quadraticCurveTo(0, -7, -6, -4); c.closePath(); fill(KC.nose);
    [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 3, -12); c.lineTo(s * 22, -13); c.quadraticCurveTo(s * 23, -2, s * 16, 0); c.quadraticCurveTo(s * 6, 1, s * 4, -6); c.closePath(); fill(KC.lens); });
    c.beginPath(); c.moveTo(-4, -10); c.lineTo(4, -10); c.strokeStyle = KC.lens; c.lineWidth = 2.2; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(-18, -12); c.lineTo(-12, -12); c.lineTo(-16, -2); c.lineTo(-20, -2); c.fill(); c.beginPath(); c.moveTo(8, -12); c.lineTo(14, -12); c.lineTo(10, -2); c.lineTo(6, -2); c.fill();
    if (pose.costume) costumeHat(c, pose.costume); else if (kRain) souwester(c, 25, 24, RAIN.kreos, -22); else if (kWint) woollyHat(c, 25, 24, WRAP.kreos, -22);   // brim above the sunglasses (their top edge is at -13)
    c.restore();
    if (waving) { c.save(); c.translate(0, bob * 0.4); arm(1, armR); c.restore(); }
    if (tk) trickProps(c, tk.id, te, p, bob, armR, armL, TAU, tk);
    if (yoyo) {   // string from the paw down to the yo-yo, which drops and climbs back
      var hx = p.shX + Math.cos(armR) * (p.armLen + 2), hy = p.shY + bob * 0.4 + Math.sin(armR) * (p.armLen + 2);
      var ph = (te * 0.42) % 1, drop = 8 + 44 * Math.sin(ph * Math.PI), yx = hx + 1, yy = hy + drop, spin = te * 14;
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(hx, hy); c.lineTo(yx, yy); c.stroke();
      c.beginPath(); c.arc(yx, yy, 8.5, 0, TAU); c.fillStyle = '#e8434f'; c.fill();
      c.beginPath(); c.arc(yx, yy, 3.2, 0, TAU); c.fillStyle = '#ffd23f'; c.fill();
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.4; c.beginPath(); c.arc(yx, yy, 6, spin, spin + 1.4); c.stroke();
    }
    c.restore();
  }
  // ---------- friends, drawn flat in the same style as Kreos: no outlines, round shapes ----------
  var FC = {
    cogi:   { fur: '#9fd63a', dark: '#6fa524', belly: '#f4d35e', muzzle: '#c4ec6e', inner: '#f4d35e', shell: '#2f8fd8', shellDk: '#2370b0', ears: 'none' },
    oulik:  { fur: '#b5a596', dark: '#8a7b6e', belly: '#ece2d6', muzzle: '#ece2d6', inner: '#f08c98', stripe: '#6e6157', ears: 'cat' },
    slim:   { fur: '#3e3a37', dark: '#2a2725', belly: '#3e3a37', muzzle: '#c8925a', inner: '#5a524d', vee: '#e8a04e', ears: 'round' },
    efikas: { fur: '#2f9fb3', dark: '#237b8c', belly: '#e9f6f8', muzzle: '#2f9fb3', inner: '#2f9fb3', spot: '#237b8c', horn: '#e7c58f', hornDk: '#b8915a', ears: 'none' },
    kwaai:  { fur: '#f39a3b', dark: '#c9721f', belly: '#fbe9cf', muzzle: '#fbe9cf', inner: '#fbe9cf', stripe: '#2f3541', ears: 'round' }
  };
  function drawFriend(c, id, x, y, t, k, pose) {
    pose = pose || {};
    var C = FC[id], TAU = Math.PI * 2, rm = prefs.reducedMotion, p = KP;
    var step = pose.walk !== undefined ? Math.sin(pose.walk) : 0, lift = [Math.max(0, step) * 4, Math.max(0, -step) * 4];
    var bob = pose.walk !== undefined ? -Math.abs(step) * 1.6 : rm ? 0 : Math.sin(t * 2 + 1);
    var armR = 1.25 + step * 0.45, armL = Math.PI - 1.25 + step * 0.45, wave = !rm && pose.wave;
    if (wave) armR = -0.6 + Math.sin(t * 11) * 0.3;
    var big = id === 'slim' ? 1.12 : 1;
    function fill(col) { c.fillStyle = col; c.fill(); }
    function arm(s, ang) {
      var L = p.armLen * (id === 'efikas' ? 0.6 : 1), w = p.armW * (id === 'efikas' ? 1.3 : 1);
      c.save(); c.translate(s * p.shX, p.shY); c.rotate(ang);
      c.beginPath(); c.moveTo(0, -w); c.bezierCurveTo(L * 0.4, -w - 1.2, L * 0.8, -w, L, -w * 0.8); c.arc(L, 0, w * 0.8, -Math.PI / 2, Math.PI / 2); c.bezierCurveTo(L * 0.8, w, L * 0.4, w + 1.2, 0, w); c.closePath(); fill(rainy() ? RAIN[id] : C.fur);
      if (id === 'kwaai' && !rainy()) { c.strokeStyle = C.stripe; c.lineWidth = 2; for (var q = 1; q <= 2; q++) { c.beginPath(); c.moveTo(L * q / 3.2, -w * 0.9); c.lineTo(L * q / 3.2 + 2, w * 0.2); c.stroke(); } }
      c.beginPath(); c.arc(L + 1, 0, w * 0.75, 0, TAU); fill(id === 'oulik' ? C.inner : C.dark); c.restore();
    }
    c.save(); c.translate(x, y); c.scale(k * big * (pose.flip || 1), k * big);
    c.fillStyle = 'rgba(20,60,10,.28)'; c.beginPath(); c.ellipse(0, 1, 27, 7, 0, 0, TAU); c.fill();
    // tails and the turtle's shell sit behind the body
    if (id === 'oulik') { c.strokeStyle = C.fur; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(18, -14); c.quadraticCurveTo(44, -16, 40, -44 + (rm ? 0 : Math.sin(t * 2) * 3)); c.stroke(); c.strokeStyle = C.stripe; c.lineWidth = 7; c.beginPath(); c.moveTo(40.5, -38); c.lineTo(40, -44 + (rm ? 0 : Math.sin(t * 2) * 3)); c.stroke(); }
    if (id === 'kwaai') { c.strokeStyle = C.fur; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(18, -12); c.quadraticCurveTo(46, -10, 42, -36); c.stroke(); c.strokeStyle = C.stripe; c.lineWidth = 3; [[30, -12], [40, -20], [42, -30]].forEach(function (s) { c.beginPath(); c.arc(s[0], s[1], 4, 0, Math.PI); c.stroke(); }); }
    if (id === 'efikas') { c.save(); c.translate(26, -10); c.rotate(-0.5 + (rm ? 0 : Math.sin(t * 2) * 0.1)); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(14, -4, 22, -18); c.quadraticCurveTo(20, -4, 30, 2); c.quadraticCurveTo(16, 6, 0, 6); fill(C.fur); c.restore(); }
    if (id === 'cogi') { c.beginPath(); c.ellipse(0, -36 + bob * 0.4, 42, 34, 0, 0, TAU); fill(C.shell); [[-34, -44], [34, -44], [-36, -24], [36, -24], [-24, -60], [24, -60]].forEach(function (s) { c.beginPath(); c.ellipse(s[0], s[1] + bob * 0.4, 7, 6, 0, 0, TAU); fill(C.shellDk); }); }
    // feet (the narwhal rests on a round tail base instead)
    if (id !== 'efikas') [-1, 1].forEach(function (s, j) { c.beginPath(); c.ellipse(s * p.footDx + (pose.walk !== undefined ? (j ? -step : step) * 3 : 0), -p.fry + 2.5 - lift[j], p.frx, p.fry, 0, 0, TAU); fill(C.dark); });
    if (rainy() && id !== 'efikas') boots(c, p, step, lift, pose.walk !== undefined, mix(RAIN[id], '#3b2a1a', 0.35));
    else { c.beginPath(); c.ellipse(0, -4, 22, 6, 0, 0, TAU); fill(C.dark); }
    c.save(); c.translate(0, bob * 0.4);
    var w = p.bodyW, tp = p.bodyTop, bt = p.bodyBot;
    c.beginPath(); c.moveTo(-w * 0.57, tp + 2); c.bezierCurveTo(-w * 1.07, tp + (bt - tp) * 0.25, -w * 1.1, bt - 8, -w * 0.53, bt - 1); c.quadraticCurveTo(0, bt + 4, w * 0.53, bt - 1); c.bezierCurveTo(w * 1.1, bt - 8, w * 1.07, tp + (bt - tp) * 0.25, w * 0.57, tp + 2); c.quadraticCurveTo(0, tp - 4, -w * 0.57, tp + 2); fill(C.fur);
    var bw = w * 0.42, bt0 = tp + 6, bb = bt - 7;
    c.beginPath(); c.moveTo(-bw * 0.8, bt0); c.bezierCurveTo(-bw * 1.3, bt0 + (bb - bt0) * 0.4, -bw, bb, 0, bb); c.bezierCurveTo(bw, bb, bw * 1.3, bt0 + (bb - bt0) * 0.4, bw * 0.8, bt0); c.quadraticCurveTo(0, bt0 - 3, -bw * 0.8, bt0); fill(C.belly);
    if (id === 'cogi') { c.strokeStyle = '#d9b23a'; c.lineWidth = 1.5; [bt0 + 10, bt0 + 20, bt0 + 30].forEach(function (yy) { c.beginPath(); c.moveTo(-bw * 0.9, yy); c.lineTo(bw * 0.9, yy); c.stroke(); }); }
    if (id === 'slim') { c.beginPath(); c.moveTo(-16, tp + 6); c.lineTo(0, tp + 20); c.lineTo(16, tp + 6); c.lineTo(10, tp + 6); c.lineTo(0, tp + 13); c.lineTo(-10, tp + 6); c.closePath(); fill(C.vee); }
    if (id === 'efikas') [[-14, tp + 18], [16, tp + 26], [-18, tp + 36]].forEach(function (s) { c.beginPath(); c.arc(s[0], s[1], 4, 0, TAU); fill(C.spot); });
    if (id === 'kwaai' || id === 'oulik') { c.strokeStyle = C.stripe; c.lineWidth = 2.5; [-1, 1].forEach(function (s) { [tp + 12, tp + 24].forEach(function (yy) { c.beginPath(); c.moveTo(s * w * 0.95, yy); c.quadraticCurveTo(s * w * 0.75, yy + 3, s * w * 0.6, yy + 2); c.stroke(); }); }); }
    if (rainy()) raincoat(c, p, RAIN[id]);
    arm(-1, armL); if (!wave) arm(1, armR);
    c.restore();
    if (wintry() && !rainy()) scarf(c, p, bob, WRAP[id] || WRAP.kreos);
    // head
    c.save(); c.translate(0, p.headY + bob + (id === 'efikas' ? 10 : 0)); c.rotate(rm ? 0 : Math.sin(t * 0.8 + 2) * 0.04);
    if (C.ears === 'cat') [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 10, -20); c.lineTo(s * 24, -34); c.lineTo(s * 27, -10); fill(C.fur); c.beginPath(); c.moveTo(s * 14, -18); c.lineTo(s * 23, -28); c.lineTo(s * 24, -13); fill(C.inner); });
    if (C.ears === 'round') [-1, 1].forEach(function (s) { c.beginPath(); c.arc(s * 22, -18, 10, 0, TAU); fill(C.fur); c.beginPath(); c.arc(s * 22, -17, 5.5, 0, TAU); fill(C.inner); });
    var hrx = id === 'efikas' ? 25 : id === 'cogi' ? 24 : 27, hry = id === 'cogi' ? 23 : 25;
    c.beginPath(); c.ellipse(0, 0, hrx, hry, 0, 0, TAU); fill(C.fur);
    if (id === 'efikas') { c.save(); c.translate(4, -20); c.rotate(0.35); c.beginPath(); c.moveTo(-4, 0); c.lineTo(0, -30); c.lineTo(4, 0); fill(C.horn); c.strokeStyle = C.hornDk; c.lineWidth = 1.2; for (var hq = 1; hq < 4; hq++) { c.beginPath(); c.moveTo(-3.4 + hq * 0.8, -hq * 7); c.lineTo(3.4 - hq * 0.8, -hq * 7 - 2); c.stroke(); } c.restore(); c.beginPath(); c.arc(-12, -10, 3.5, 0, TAU); fill(C.spot); c.beginPath(); c.arc(14, -4, 3, 0, TAU); fill(C.spot); }
    if (id === 'oulik' || id === 'kwaai') { c.strokeStyle = C.stripe; c.lineWidth = 3; c.lineCap = 'round'; [-6, 0, 6].forEach(function (dx) { c.beginPath(); c.moveTo(dx, -24); c.lineTo(dx * 0.8, -15); c.stroke(); }); if (id === 'kwaai') [-1, 1].forEach(function (s) { [0, 6].forEach(function (dy) { c.beginPath(); c.moveTo(s * 26, -2 + dy); c.lineTo(s * 17, 1 + dy); c.stroke(); }); }); }
    if (id !== 'efikas' && id !== 'cogi') { c.beginPath(); c.ellipse(0, 10, 13, 9, 0, 0, TAU); fill(C.muzzle); }
    // eyes: dark ovals with a light glint
    [-1, 1].forEach(function (s) { if (id === 'slim') { c.beginPath(); c.arc(s * 9, -4, 6, 0, TAU); fill('#6a625c'); } c.beginPath(); c.ellipse(s * 9, -4, 3.6, 4.6, 0, 0, TAU); fill(id === 'slim' ? '#111' : '#2f3541'); c.beginPath(); c.arc(s * 9 + 1.2, -5.6, 1.3, 0, TAU); fill('#fff'); });
    if (id === 'kwaai') { c.strokeStyle = '#2f3541'; c.lineWidth = 1.6; c.lineCap = 'round'; [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 13, -11.5); c.quadraticCurveTo(s * 9, -15.5, s * 5, -12.5); c.stroke(); }); }   // soft, friendly arches
    if (id === 'oulik' || id === 'cogi') [-1, 1].forEach(function (s) { c.beginPath(); c.ellipse(s * 15, 6, 4, 2.6, 0, 0, TAU); fill(id === 'oulik' ? C.inner : '#f08c98'); });
    // nose and mouth
    if (id !== 'efikas' && id !== 'cogi') { c.beginPath(); c.moveTo(-4, 5); c.lineTo(4, 5); c.lineTo(0, 9); c.closePath(); fill(id === 'slim' ? '#2a2725' : '#e46a74'); }
    c.strokeStyle = '#2f3541'; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath();
    if (id === 'oulik' || id === 'kwaai') { c.moveTo(-5, 12); c.quadraticCurveTo(-2.5, 15, 0, 11); c.quadraticCurveTo(2.5, 15, 5, 12); }
    else if (id === 'slim') { c.moveTo(-4, 14); c.quadraticCurveTo(0, 16, 4, 14); }
    else { c.moveTo(-6, 8); c.quadraticCurveTo(0, 14, 6, 8); }
    c.stroke();
    if (rainy() && id !== 'efikas') souwester(c, hrx, hry, RAIN[id]); else if (wintry() && id !== 'efikas') woollyHat(c, hrx, hry, WRAP[id] || WRAP.kreos);   // Efikas's horn stays out in the cold
    c.restore();
    if (wave) { c.save(); c.translate(0, bob * 0.4); arm(1, armR); c.restore(); }
    c.restore();
  }
  // a picture of each friend for the panels and dialogs, made from the same drawing
  var FURL = {};
  var WURL = {};   // winter pictures (scarf and hat)
  function furl(id) { return (wintry() ? WURL[id] : 0) || FURL[id]; }
  function friendPictures() {
    M.FRIENDS.forEach(function (f) {
      var cv2 = document.createElement('canvas'); cv2.width = 200; cv2.height = 240; var c2 = cv2.getContext('2d');
      DRESS_WINTER = false; var keepLook = LOOK; LOOK = null;
      c2.scale(2, 2); drawFriend(c2, f.id, 50, 114, 0, 0.82, {}); FURL[f.id] = cv2.toDataURL('image/png');
      // the same friend in a scarf and woolly hat, for winter
      var cv3 = document.createElement('canvas'); cv3.width = 200; cv3.height = 240; var c3 = cv3.getContext('2d');
      DRESS_WINTER = true; c3.scale(2, 2); drawFriend(c3, f.id, 50, 118, 0, 0.8, {}); WURL[f.id] = cv3.toDataURL('image/png');
      DRESS_WINTER = false; LOOK = keepLook;
    });
  }
  // ---------- pass-the-time tricks: the yo-yo to start, then one from each friend ----------
  var TRICKS = [
    { id: 'yoyo', name: 'Yo-yo', icon: '🪀', len: 7, from: null },
    { id: 'read', name: 'Read a book', icon: '📖', len: 6, from: 'cogi' },
    { id: 'cartwheel', name: 'Cartwheel', icon: '🤸', len: 3.4, from: 'oulik' },
    { id: 'juggle', name: 'Juggle stones', icon: '🤹', len: 6, from: 'slim' },
    { id: 'skip', name: 'Skip stones', icon: '🪨', len: 5.5, from: 'efikas' },
    { id: 'dance', name: 'Dance', icon: '💃', len: 6, from: 'kwaai' }
  ];
  function trickKnown(tr) { return !tr.from || !!S.friends[tr.from]; }
  // on a completely frozen pond, Kwaai's dance becomes ice skating
  // winter versions: on a completely frozen pond rock skipping becomes ice skating; when the ground
  // is completely white, dancing becomes making a snow angel
  function skating() { return !!LOOK && M.iceCover(S) >= 0.95; }
  function snowAngels() { return !!LOOK && M.snowCover(S) >= 1; }
  function trickLook(tr) {
    if (tr.id === 'skip' && skating()) return { id: tr.id, name: 'Ice skate', icon: '⛸️', len: 21 };
    if (tr.id === 'dance' && snowAngels()) return { id: tr.id, name: 'Snow angel', icon: '❄️', len: 10 };
    return tr;
  }
  function friendName(id) { return M.FRIENDS.filter(function (f) { return f.id === id; })[0].name; }
  var TRAY = { open: false, timer: 0 };
  function toggleTray(open) {
    TRAY.open = open; clearTimeout(TRAY.timer); $('tricks').dataset.key = ''; tricksTray();
    if (open) TRAY.timer = setTimeout(function () { toggleTray(false); }, 8000);
  }
  function tricksTray() {
    var box = $('tricks'), seen = TRICKS.filter(function (tr) { return S.tricksSeen[tr.id]; });
    box.hidden = !seen.length || !TRAY.open; if (box.hidden) return;
    var key = TRICKS.map(function (tr) { return S.tricksSeen[tr.id] ? 1 : trickKnown(tr) ? 2 : 0; }).join('') + (skating() ? 's' : '') + (snowAngels() ? 'a' : '');
    if (box.dataset.key === key) return; box.dataset.key = key;
    box.innerHTML = '<span>Tricks</span>' + TRICKS.map(function (tr) {
      var tl = trickLook(tr); if (S.tricksSeen[tr.id]) return '<button class="trick" data-trick="' + tr.id + '" title="' + tl.name + '" aria-label="' + tl.name + '">' + tl.icon + '</button>';
      return '<button class="trick" aria-disabled="true" title="' + (trickKnown(tr) ? 'Kreos will try this soon' : 'Help ' + friendName(tr.from) + ' to learn this') + '" aria-label="Locked trick">?</button>';
    }).join('');
  }
  $('tricks').addEventListener('click', function (e) {
    var b = e.target.closest('[data-trick]'); if (!b) { var l = e.target.closest('.trick'); if (l) toast(l.title + '.'); return; }
    playTrick(b.dataset.trick, false); toggleTray(false);
  });
  function playTrick(id, first, there) {
    var tr = TRICKS.filter(function (x) { return x.id === id; })[0], t = performance.now() / 1000;
    if (!first) {
      if (prefs.reducedMotion) return toast('Tricks are off while reduced motion is on.');
      if (JQ.length || KW.job) return toast('Kreos is busy. Try again when the job is done.');
      if (KW.mode === 'away' || KW.leaving || isNight(S.time || 0)) return toast('Kreos has gone home for the night.');
      if (KW.mode !== 'idle' && KW.mode !== 'stroll') return toast('Kreos is on the way somewhere. Try again in a moment.');
    }
    // to skip stones Kreos first walks round to the far (back) side of the pond, so the stones fly out
    // across the water in front of Kreos instead of over Kreos
    var look = trickLook(tr);
    if (!first && KW.off > 0 && KW.at) { KW.pending = id; KW.repick = true; KW.trick = null; KW.wave = 0; KW.goal = KW.a; KW.mode = 'stroll'; return; }   // off the path (he walked to a tapped spot): back onto it first
    // snow angel and skating: Kreos walks round the bank to the spot first, never across the pond
    var bankTo = !there && look.len ? (look.name === 'Snow angel' ? angelSpot(angelsToday().length) : look.name === 'Ice skate' ? skateSeat() : null) : null;
    if (bankTo) { var ga = angleTo(bankTo[0], bankTo[1]), gap = Math.atan2(Math.sin(ga - KW.a), Math.cos(ga - KW.a));
      if (Math.abs(gap) > 0.15) { KW.pending = id; KW.trick = null; KW.wave = 0; KW.goal = KW.a + gap; KW.mode = 'stroll'; return; } }
    if (id === 'skip' && !look.len && !there && Math.sin(KW.a) > -0.8) { KW.pending = 'skip'; KW.trick = null; KW.wave = 0; KW.goal = -Math.PI / 2 + (Math.cos(KW.a) >= 0 ? 0.25 : -0.25); KW.mode = 'stroll'; return; }
    KW.mode = 'idle'; KW.goal = KW.a; KW.wave = 0; KW.trick = { id: id, at: t + 0.3, skate: id === 'skip' && look.name === 'Ice skate', angel: id === 'dance' && look.name === 'Snow angel' };
    if (KW.trick.angel) KW.trick.spot = angelSpot(angelsToday().length); KW.until = t + 0.3 + (look.len || tr.len);
    if (id === 'skip' && !KW.trick.skate) { var kp = kreosPos(), dx = POND.x - kp[0], dy = POND.y - kp[1], dl = Math.hypot(dx, dy) || 1; KW.flip = dx >= 0 ? 1 : -1; KW.trick.dir = [Math.abs(dx) / dl, dy / dl]; KW.trick.reach = Math.min(170, dl * 0.75); }
  }
  // once a trick is known, Kreos tries it once alone; after that it waits for a tap
  function newTrick() {
    if (prefs.reducedMotion) return null;
    var tr = TRICKS.filter(function (x) { return trickKnown(x) && !S.tricksSeen[x.id]; })[0]; if (!tr) return null;
    S.tricksSeen[tr.id] = true; save(); tricksTray();
    toast(tr.from ? friendName(tr.from) + ' taught Kreos a new trick: ' + trickLook(tr).name.toLowerCase() + '! Tap Kreos to pick a trick any time.' : 'Kreos is passing the time with a ' + tr.name.toLowerCase() + '. Tap Kreos to play it again.');
    return tr.id;
  }
  // Kreos walks the path around the pond. When the player does a job, Kreos walks to that
  // spot and works there for a moment; otherwise Kreos strolls, pauses, and sometimes waves.
  var KW = { a: -1.8, goal: -1.8, mode: 'idle', until: 0, phase: 0, flip: 1, last: 0, wave: 0 };

  // ---------- tap to walk (pond and house) ----------
  // Tap a spot and Kreos walks there in a straight line. If something is in the way (a tree, the
  // duck house, the water, a table), he stops just short of it. Obstacles are footprints on the
  // ground: { r: [x0, y0, x1, y1] } boxes, { e: [cx, cy, rx, ry] } ellipses, or { water: true }.
  var KFOOT = { x: 16, y: 6 };   // room Kreos needs around his feet
  function inWater(x, y, k) {   // k > 1 takes in a strip of the bank too
    var dx = (x - POND.x) / POND.rx, dy = (y - POND.y) / POND.ry, a = Math.atan2(dy, dx);
    return dx * dx + dy * dy < Math.pow(wobble(a) * (k || 0.98), 2);
  }
  function hits(x, y, o) {
    if (o.water) return inWater(x, y, 1.05);   // he keeps his feet on the bank
    if (o.r) return x > o.r[0] - KFOOT.x && x < o.r[2] + KFOOT.x && y > o.r[1] - KFOOT.y && y < o.r[3] + KFOOT.y;
    var ex = (x - o.e[0]) / (o.e[2] + KFOOT.x), ey = (y - o.e[1]) / (o.e[3] + KFOOT.y); return ex * ex + ey * ey < 1;
  }
  // walk the straight line from a to b and return how far Kreos gets before bumping into something.
  // Anything he is already standing in is ignored, so he can always step away from it.
  function reach(a, b, obs) {
    var live = obs.filter(function (o) { return !hits(a[0], a[1], o); });
    var d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 3)), last = [a[0], a[1]];
    for (var i = 1; i <= n; i++) {
      var p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
      if (live.some(function (o) { return hits(p[0], p[1], o); })) return { pt: last, blocked: true };
      last = p;
    }
    return { pt: last, blocked: false };
  }
  function clampTo(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  var WATER = { water: true };
  // what Kreos can't walk through at the pond
  function pondObstacles() {
    var o = [WATER,
      { r: [56, 30, 184, 150] },    // the duck house (or its build site)
      { r: [180, 40, 232, 122] },   // the hay bale
      { r: [582, 30, 752, 152] },   // the crop bed
      { r: [702, 462, 786, 514] }   // the record player
    ];
    TREES.forEach(function (tr, i) { if (S.trees[i] && S.trees[i].planted) o.push({ e: [tr[0], tr[1] + 12, 20, 8] }); });
    stream().forEach(function (p, i) { if (Math.abs(i - 37) > 7) o.push({ e: [p.x, p.y, p.w, p.w * 0.8] }); });   // the stream, except at the footbridge
    return o;
  }
  // Kreos has arrived somewhere off the path: he stands there a while before he wanders again
  function settleGlide(t, stay) {
    if (KW.mode !== 'glide') return;
    KW.a = KW.goal = angleTo(KW.gx, KW.gy); KW.at = { x: KW.gx, y: KW.gy }; KW.off = 1; KW.side = null;
    KW.mode = 'idle'; KW.until = t + (stay ? 10 + Math.random() * 6 : 0.5);
    if (KW.toWoods) { KW.toWoods = false; setTimeout(function () { if (placeOf() === 'pond') goTo('forest'); }, 0); }
  }
  // tap the back gate: Kreos walks up to it and goes through into the woods
  function toWoods() {
    if (isNight(S.time || 0) || KW.mode === 'away' || KW.leaving) return toast('It is too dark in the woods now. Kreos can go in the morning.');
    if (JQ.length || KW.job) return toast('Kreos is busy. Tap the gate again when the job is done.');
    if (prefs.reducedMotion) return goTo('forest');
    walkKreos(BGATE.x, BGATE.y, true); KW.toWoods = KW.mode === 'glide';
  }
  // Finding a way: the ground is cut into small squares and Kreos takes the shortest way through the open
  // ones, then the corners are smoothed off. If the tapped spot is inside something (or can't be reached),
  // he goes to the nearest open spot to it instead, so he stops right beside it.
  var GRID = 10;
  function findPath(a, b, obs, box) {
    var live = obs.filter(function (o) { return !hits(a[0], a[1], o); });
    var cols = Math.ceil(W / GRID), rows = Math.ceil(H / GRID), n = cols * rows, open = new Uint8Array(n), dist = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
    for (var r = 0; r < rows; r++) for (var q = 0; q < cols; q++) {
      var x = (q + 0.5) * GRID, y = (r + 0.5) * GRID;
      open[r * cols + q] = x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && !live.some(function (o) { return hits(x, y, o); }) ? 1 : 0;
    }
    var cell = function (p) { return clampTo(Math.floor(p[1] / GRID), 0, rows - 1) * cols + clampTo(Math.floor(p[0] / GRID), 0, cols - 1); };
    var mid = function (k) { return [(k % cols + 0.5) * GRID, (Math.floor(k / cols) + 0.5) * GRID]; };
    var s0 = cell(a); open[s0] = 1; dist[s0] = 0;
    var heap = [s0];   // a small binary heap on dist
    var push = function (k) { heap.push(k); var i = heap.length - 1; while (i) { var pi = (i - 1) >> 1; if (dist[heap[pi]] <= dist[k]) break; heap[i] = heap[pi]; i = pi; } heap[i] = k; };
    var pop = function () { var top = heap[0], last = heap.pop(); if (heap.length) { var i = 0; for (;;) { var l = 2 * i + 1, rr = l + 1, m = i; if (l < heap.length && dist[heap[l]] < dist[last] && (rr >= heap.length || dist[heap[l]] <= dist[heap[rr]])) m = l; else if (rr < heap.length && dist[heap[rr]] < dist[last]) m = rr; if (m === i) break; heap[i] = heap[m]; i = m; } heap[i] = last; } return top; };
    var done = new Uint8Array(n);
    while (heap.length) {
      var k = pop(); if (done[k]) continue; done[k] = 1;
      var kq = k % cols, kr = Math.floor(k / cols);
      for (var dr = -1; dr <= 1; dr++) for (var dq = -1; dq <= 1; dq++) {
        if (!dr && !dq) continue; var nq = kq + dq, nr = kr + dr; if (nq < 0 || nr < 0 || nq >= cols || nr >= rows) continue;
        var m = nr * cols + nq; if (!open[m] || done[m]) continue;
        if (dr && dq && (!open[kr * cols + nq] || !open[nr * cols + kq])) continue;   // no squeezing past a corner
        var nd = dist[k] + (dr && dq ? 1.414 : 1); if (nd < dist[m]) { dist[m] = nd; from[m] = k; push(m); }
      }
    }
    // the goal: the tapped spot if it's open and reachable, else the reachable square nearest to it
    var g = cell(b), end = [b[0], b[1]];
    if (!(done[g] && b[0] >= box[0] && b[0] <= box[2] && b[1] >= box[1] && b[1] <= box[3] && !live.some(function (o) { return hits(b[0], b[1], o); }))) {
      var bd = Infinity; for (var c2 = 0; c2 < n; c2++) if (done[c2]) { var p2 = mid(c2), d2 = Math.hypot(p2[0] - b[0], p2[1] - b[1]); if (d2 < bd) { bd = d2; g = c2; } }
      end = mid(g);
    }
    var pts = [end]; for (var k2 = from[g]; k2 >= 0 && k2 !== s0; k2 = from[k2]) pts.unshift(mid(k2)); pts.unshift([a[0], a[1]]);
    // smooth: from each corner, walk straight to the farthest point in plain sight
    var out = [pts[0]], at = 0;
    while (at < pts.length - 1) { var nx = pts.length - 1; while (nx > at + 1 && reach(pts[at], pts[nx], live).blocked) nx--; out.push(pts[nx]); at = nx; }
    out.shift(); return out.filter(function (p, i) { return i === out.length - 1 || Math.hypot(p[0] - a[0], p[1] - a[1]) > 0.5; });
  }
  function walkKreos(x, y, quiet) {
    if (placeOf() !== 'pond' || INTRO.on || SLEEP.start) return;
    if (KW.mode === 'away' || KW.leaving || isNight(S.time || 0)) return quiet || toast('Kreos has gone home for the night.');
    if (JQ.length || KW.job || /toWork|out|work|back/.test(KW.mode)) return quiet || toast('Kreos is busy. Tap again when the job is done.');
    var t = performance.now() / 1000, cur = kreosPos(), pts = findPath(cur, [x, y], pondObstacles(), [20, 58, W - 20, H - 14]);
    KW.pending = null; KW.repick = false; KW.trick = null; KW.wave = 0; KW.toWoods = false; if (TRAY.open) toggleTray(false);
    KW.gx = cur[0]; KW.gy = cur[1]; KW.pts = pts; KW.mode = 'glide';
    if (prefs.reducedMotion) { var e = pts[pts.length - 1]; KW.gx = e[0]; KW.gy = e[1]; settleGlide(t, true); }
  }
  // the Care card's jobs change with the season (design section 33)
  function careCard() {
    var se = M.season(S).id, T = SV().today, winter = se === 'winter';
    var h = '<div class="card" id="sec-care"><h3>Care <small>' + M.season(S).name.toLowerCase() + ' jobs · free, once a day each · mud ' + SV().inv.mud + '</small></h3><div class="row">';
    if (!winter) h += btn((T.topped ? 'Topped up' : 'Top up water') + auto('barrel', 'Rain barrel: auto'), 'topUp');
    h += btn((T.aerated ? 'Aerator on' : winter ? 'Aerate (keeps a hole in the ice)' : 'Aerate') + auto('solar', 'Solar: auto'), 'aerate');
    if (!winter) h += btn((T.mud ? 'Mud recovered' : 'Recover mud') + auto('pump', 'Mud pump: auto'), 'recoverMud');
    if (se === 'fall') h += btn(T.skimmed ? 'Leaves skimmed' : 'Skim leaves', 'skimLeaves');
    if (winter) h += btn(T.cleared ? 'Snow cleared' : 'Clear snow off the ice', 'clearSnow');
    h += '</div>';
    if (winter) h += '<p class="care-note">The stream and the pond bottom are frozen: topping up and recovering mud wait for spring.</p>';
    return h + '</div>';
  }
  var ACT_SPOT = { netDead: 'pond', buryDead: 'plot', clearInlet: 'inlet', fillPond: 'inlet', topUp: 'inlet', repairBank: 'bank', aerate: 'aerator', recoverMud: 'pond', skimLeaves: 'pond', clearSnow: 'pond', stock: 'pond', sellFish: 'pond',
    setFeed: 'plot', buyPellets: 'plot', gatherGrass: 'plot', buildDucks: 'ducks', sellEggs: 'ducks', collectEggs: 'ducks', sellLeaves: 'tree0', helpVisitor: 'visitor', rescue: 'visitor' };   // friendHelp: the friend comes over and does it (see HELPER)
  var PATH_SCALE = null;   // average ground covered per unit of path angle
  function pathScale() {
    if (PATH_SCALE === null) { var tot = 0, N = 200; for (var i = 0; i < N; i++) { var a0 = -Math.PI + i / N * 2 * Math.PI, p0 = pathPoint(a0), p1 = pathPoint(a0 + 2 * Math.PI / N); tot += Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); } PATH_SCALE = tot / (2 * Math.PI); }
    return PATH_SCALE;
  }
  function rawPath(a) { var f = wobble(a); return [POND.x + Math.cos(a) * (POND.rx * f + 22), POND.y + 4 + Math.sin(a) * (POND.ry * f + 16)]; }
  function pathPoint(a) {
    var f = wobble(a), x = POND.x + Math.cos(a) * (POND.rx * f + 22), y = POND.y + 4 + Math.sin(a) * (POND.ry * f + 16);
    // near the stream, the path curves up the bank to the footbridge and back
    var a0 = Math.atan2((298 - POND.y) / POND.ry, (212 - POND.x) / POND.rx), d = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)), span = 0.42;
    if (Math.abs(d) < span) {
      // walk onto the bridge at one end, across the deck, and off the other end
      var b = stream()[37], L = b.w + 12, E1 = [b.x + b.nx * L, b.y + b.ny * L * 0.8], E2 = [b.x - b.nx * L, b.y - b.ny * L * 0.8];
      var lo = rawPath(a0 - span), sw = Math.hypot(E1[0] - lo[0], E1[1] - lo[1]) < Math.hypot(E2[0] - lo[0], E2[1] - lo[1]);
      var from = sw ? E1 : E2, to = sw ? E2 : E1, u = Math.min(1, Math.max(0, (d / span + 0.6) / 1.2));
      var tx = from[0] + (to[0] - from[0]) * u, ty = from[1] + (to[1] - from[1]) * u;
      var ad = Math.abs(d) / span, wgt = ad < 0.6 ? 1 : Math.pow(Math.cos((ad - 0.6) / 0.4 * Math.PI / 2), 2); x += (tx - x) * wgt; y += (ty - y) * wgt;
    }
    return [x, y];
  }
  function angleTo(x, y) { return Math.atan2((y - POND.y) / POND.ry, (x - POND.x) / POND.rx); }
  // the spot beside the gate's hand wheel, on the bank on the pond side of the stream
  function gateStand() {
    var p = stream()[GATE_I], o = p.w + 22, A = [p.x + p.nx * o, p.y + p.ny * o * 0.8], B = [p.x - p.nx * o, p.y - p.ny * o * 0.8];
    var q = A[0] > B[0] ? A : B; return { x: q[0], y: q[1] + 8, lookX: p.x };
  }
  // jobs done away from the pond path: the gate's hand wheel, and the duck house door
  var TREES = [[90, 446], [260, 495], [735, 324]];
  function sideFor(name, args) {
    if (/topUp|fillPond/.test(name)) return gateStand();
    if (name === 'clearInlet') { var dp = stream()[46], o = dp.w + 20, q1 = [dp.x + dp.nx * o, dp.y + dp.ny * o * 0.8], q2 = [dp.x - dp.nx * o, dp.y - dp.ny * o * 0.8], q = q1[1] < q2[1] ? q1 : q2; return { x: q[0], y: q[1] - 4, lookX: dp.x }; }
    if (/sellEggs|collectEggs|buildDucks|duckAccess/.test(name)) return { x: 170, y: 163, lookX: 112 };
    if (name === 'pickUp') { var Lp = M.LITTER[args[0]]; return { x: Lp.x + (Lp.x > 700 ? -20 : 20), y: Lp.y + 6, lookX: Lp.x }; }
    if (name === 'music') return { x: RP.x - 50, y: RP.y + 14, lookX: RP.x };
    if (name === 'digTreasure') return { x: XSPOT[0] + 26, y: XSPOT[1] + 6, lookX: XSPOT[0] };
    if (name === 'buryDead' && !(args && args[0] >= 0)) return null;
    if (/plantTree|fertilize|harvestTree|pickBerries|buryDead/.test(name)) { var tr = TREES[(args && args[0]) || 0]; return { x: tr[0] + 32, y: tr[1] + 24, lookX: tr[0] }; }
    return null;
  }
  function spotFor(name, args) {
    var side = sideFor(name, args); if (side) return side;
    var id = ACT_SPOT[name] || (/Tree|fertilize/.test(name) ? 'tree' + (args && args[0] || 0) : null);
    return SPOTS.filter(function (x) { return x.id === id; })[0] || null;
  }
  function kreosGo(name, args) {
    var side = sideFor(name, args), sp = spotFor(name, args); if (!sp) return false;
    KW.toWoods = false; settleGlide(performance.now() / 1000, false);
    KW.pending = null; KW.job = name; KW.leaving = false; KW.side = side; KW.goal = angleTo(sp.x, sp.y); KW.mode = 'toWork'; KW.long = /clearInlet|repairBank|fillPond|buildDucks|plantTree/.test(name); KW.lookX = side ? side.lookX : sp.x;
    if (prefs.reducedMotion) { KW.a = KW.goal; KW.at = side; KW.off = side ? 1 : 0; KW.mode = 'work'; KW.until = performance.now() / 1000 + 2.5; }
    return true;
  }
  function kreosPos() {
    if (KW.mode === 'glide') return [KW.gx, KW.gy];
    var pt = pathPoint(KW.a), o = KW.off || 0;
    if (!o || !KW.at) return pt;
    return [pt[0] + (KW.at.x - pt[0]) * o, pt[1] + (KW.at.y - pt[1]) * o];
  }
  // once Kreos has walked off the pond for the night, the game follows him home, where he goes to sleep
  function bedtimeHome() {
    if (placeOf() !== 'pond' || !M.townOpen(S) || MAP.open) return;
    var r = M.act(S, 'travel', 'home'); if (!r.ok) return;
    toast('Kreos walked home and went to bed.'); tab = tabsAt()[0]; save(); render('tab-' + tab);
  }
  function updateKreos(t) {
    var night = isNight(S.time || 0);
    if (night && !KW.leaving && !JQ.length && (KW.mode === 'idle' || KW.mode === 'stroll')) { KW.pending = null; KW.side = EXIT; if (!(KW.off > 0)) KW.at = null; KW.goal = angleTo(EXIT.x, EXIT.y); KW.mode = 'toWork'; KW.leaving = true; KW.lookX = EXIT.lookX; }
    if (!night && KW.mode === 'away') { KW.mode = 'back'; }
    if (prefs.reducedMotion && night && KW.leaving) { KW.mode = 'away'; KW.leaving = false; KW.at = EXIT; KW.off = 1; bedtimeHome(); }
    var dt = Math.min(0.1, Math.max(0, t - KW.last)); KW.last = t;
    var d = Math.atan2(Math.sin(KW.goal - KW.a), Math.cos(KW.goal - KW.a)), before = kreosPos()[0], OFF = 0.9;
    if (KW.mode === 'idle' && t > KW.until) { KW.goal = KW.a + (Math.random() - 0.5) * 2.4; KW.mode = 'stroll'; }
    if (KW.mode === 'stroll' || KW.mode === 'toWork') {
      if (KW.off > 0) { KW.off = Math.max(0, KW.off - dt * OFF); KW.phase += dt * 10; }   // step back onto the path first
      else if (Math.abs(d) < 0.02) {
        if (KW.mode === 'toWork') {
          if (KW.side) { KW.at = KW.side; KW.mode = 'out'; }
          else { KW.mode = 'work'; KW.until = t + (KW.job === 'clearInlet' ? CLEAR_LEN + 0.4 : KW.long ? 4.5 : 2.5); arrive(); }
        }
        else if (KW.pending) { var pk = KW.pending, rp = KW.repick; KW.pending = null; KW.repick = false; KW.mode = 'idle'; playTrick(pk, true, !rp); }
        else { KW.mode = 'idle'; KW.until = t + 3 + Math.random() * 4; KW.trick = null; KW.wave = Math.random() < 0.4 ? t + 1 : 0; var nt = !JQ.length && !night && !INTRO.on ? newTrick() : null; if (nt) playTrick(nt, true); }
      } else {
        var speed = KW.mode === 'toWork' ? 0.42 : 0.2;
        // walk at an even pace on screen: where the path bends out over the bridge, one step of angle covers much
        // more ground, so take smaller steps there (this used to make Kreos zip along that stretch)
        var stretch = Math.hypot(pathPoint(KW.a + 0.01)[0] - pathPoint(KW.a - 0.01)[0], pathPoint(KW.a + 0.01)[1] - pathPoint(KW.a - 0.01)[1]) / 0.02;
        speed *= Math.max(0.15, Math.min(1.6, pathScale() / Math.max(1, stretch)));
        KW.a += Math.sign(d) * Math.min(Math.abs(d), speed * dt); KW.phase += dt * (KW.mode === 'toWork' ? 11 : 8);
      }
    } else if (KW.mode === 'out') {
      KW.off = Math.min(1, (KW.off || 0) + dt * OFF); KW.phase += dt * 10;
      if (KW.off >= 1 && KW.leaving) { KW.mode = 'away'; KW.leaving = false; bedtimeHome(); }
      else if (KW.off >= 1) { KW.mode = 'work'; KW.until = t + (KW.job === 'clearInlet' ? CLEAR_LEN + 0.4 : KW.long ? 4.5 : 3.6); arrive(); }
    } else if (KW.mode === 'back') {
      KW.off = Math.max(0, KW.off - dt * OFF); KW.phase += dt * 10;
      if (KW.off <= 0) { KW.mode = 'idle'; KW.until = t + 2; KW.side = null; if (KW.job) nextJob(); }
    } else if (KW.mode === 'glide') {   // tapped somewhere: walk straight there
      var gto = KW.pts[0], gdx = gto[0] - KW.gx, gdy = gto[1] - KW.gy, gd = Math.hypot(gdx, gdy), gst = 95 * dt; KW.phase += dt * 11;
      if (gd <= gst) { KW.gx = gto[0]; KW.gy = gto[1]; KW.pts.shift(); if (!KW.pts.length) settleGlide(t, true); }
      else { KW.gx += gdx / gd * gst; KW.gy += gdy / gd * gst; }
    }
    var pt = kreosPos();
    if (KW.mode !== 'work' && KW.mode !== 'sleep') { var dx = pt[0] - before; if (Math.abs(dx) > 0.01) KW.flip = dx > 0 ? 1 : -1; }
    if (KW.mode === 'work' && !KW.bed) { if (KW.lookX !== undefined) KW.flip = KW.lookX >= pt[0] ? 1 : -1; if (t > KW.until && !jobBusy()) { if (KW.job) finishJob(); if (KW.off > 0) KW.mode = 'back'; else { KW.mode = 'idle'; KW.until = t + 2; if (KW.job) nextJob(); } } }
    if (!JQ.length && VS && KW.mode !== 'toWork' && KW.mode !== 'out') reveal(null);
    if (KW.mode === 'away') return null;
    var walking = KW.mode === 'stroll' || KW.mode === 'toWork' || KW.mode === 'out' || KW.mode === 'back' || KW.mode === 'glide';
    // size by depth: on the path it follows the path; off it, it follows how far down the screen he is
    var kPath = 0.95 + 0.22 * (Math.sin(KW.a) + 1) / 2, kY = 0.95 + 0.22 * (clampTo((pt[1] - POND.y - 4) / (POND.ry + 16), -1.1, 1.6) + 1) / 2;
    var kk = KW.mode === 'glide' ? kY : kPath + (kY - kPath) * Math.min(1, KW.off || 0);
    return { x: pt[0], y: pt[1], k: kk, pose: { walk: walking ? KW.phase : undefined, work: KW.mode === 'work', flip: KW.flip, wave: KW.mode === 'idle' && KW.wave && t > KW.wave && t < KW.wave + 1.8, trick: KW.mode === 'idle' && !JQ.length && KW.trick && t > KW.trick.at && t < KW.until - 0.2 ? { id: KW.trick.id, e: t - KW.trick.at, dir: KW.trick.dir, reach: KW.trick.reach, skate: KW.trick.skate, angel: KW.trick.angel } : undefined } };
  }
  // Ducks going onto the pond: one by one they waddle from the yard to the bank and paddle out
  // to their place on the water. Coming off, the reverse. Starts when Kreos opens the yard.
  // ducks paddle a wide wandering loop that takes them past the lily pads
  // each duck wanders on its own meandering course around the pond (several slow waves
  // with odd-numbered speeds, so the paths never line up or repeat in an obvious way)
  function duckWander(da) {
    var u = 0.5 * Math.sin(da * 0.83 + 1.3) + 0.3 * Math.sin(da * 1.91 + 4.1) + 0.2 * Math.sin(da * 3.07 + 0.4);
    var v = 0.5 * Math.cos(da * 1.13 + 2.2) + 0.3 * Math.sin(da * 2.29 + 5.3) + 0.2 * Math.cos(da * 3.71 + 1.7);
    return [POND.x - 10 + u * POND.rx * 0.66, POND.y + 8 + v * POND.ry * 0.58];
  }
  // a duck stops paddling while its head is under (the dabble in duck() uses the same timing),
  // so its course is driven by swimming time only: total time minus time spent dabbling
  var DAB_A = Math.asin(0.92), DAB_W = Math.PI - 2 * DAB_A;
  function duckDa(t, i) {
    var ph = t * 0.45 + i * 2.3, k = Math.floor(ph / (2 * Math.PI)), rr = ph - k * 2 * Math.PI;
    var dabbed = (k * DAB_W + Math.min(DAB_W, Math.max(0, rr - DAB_A))) / 0.45;
    return (t - dabbed) * 0.2 + i * 1.6 + i * i * 7.3;
  }
  function duckSwimX(da) { return duckWander(da)[0]; }
  function duckSwimY(da) { return duckWander(da)[1]; }
  var DK = { access: null, start: -99, len: function (n) { return 5 + n * 0.8; } };
  // Night: everyone goes to bed. Ducks walk into the duck house at nightfall and come out
  // at dawn (to the pond again if they're allowed on it); Kreos walks off the farm.
  // Kreos's working day follows the daylight: out around sunrise, home about three hours after
  // sunset (never later than about 10 PM). Winter days are short; summer evenings are long.
  function kreosOut() { return Math.max(0.03, sun().rise - 0.03); }
  function kreosHome() { return Math.min(0.72, sun().set + 0.125); }
  function isNight(tm) { return tm >= kreosHome() || tm < kreosOut(); }
  var DN = { inside: null, start: -99, len: function (n) { return 5 + n * 0.7; } }, DOOR = [112, 150];
  function ducksBedtime(c, t, nowS, acc) {
    var a = angleTo(110, 190), w = wobble(a), E = [POND.x + Math.cos(a) * POND.rx * w * 0.93, POND.y + Math.sin(a) * POND.ry * w * 0.93], list = [];
    for (var i = 0; i < V.ducks.n; i++) {
      var u = Math.max(0, Math.min(1, (nowS - DN.start - i * 0.7) / 5));
      var da = duckDa(t, i), route = acc ? [[duckSwimX(da), duckSwimY(da), 1], [E[0], E[1], 1], [E[0] - 10, E[1] - 12, 0], [DOOR[0], DOOR[1], 0]] : [[64 + i * 30, 178 + (i % 2) * 9, 0], [DOOR[0], DOOR[1], 0]];
      if (!DN.inside) { route = route.slice().reverse(); }
      var segs = [], tot = 0; for (var k = 1; k < route.length; k++) { var d = Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]); segs.push(d); tot += d; }
      var e = u * u * (3 - 2 * u), go = e * tot, j = 0; while (j < segs.length - 1 && go > segs[j]) { go -= segs[j]; j++; }
      var f = segs[j] ? Math.min(1, go / segs[j]) : 1, A = route[j], B = route[j + 1], x = A[0] + (B[0] - A[0]) * f, y = A[1] + (B[1] - A[1]) * f;
      var nearDoor = Math.hypot(x - DOOR[0], y - DOOR[1]); if (nearDoor < 6) continue;   // inside the house
      list.push({ x: x, y: y, dir: B[0] >= A[0] ? 1 : -1, swim: A[2] && B[2], i: i, s: Math.min(1, nearDoor / 30) });
    }
    list.sort(function (p, q) { return p.y - q.y; }).forEach(function (d) { c.save(); c.translate(d.x, d.y); c.scale(0.6 + 0.4 * d.s, 0.6 + 0.4 * d.s); c.translate(-d.x, -d.y); duck(c, d.x, d.y, d.dir, d.swim, t * 3, d.i, true); c.restore(); });
  }
  function ducksMoving(c, t, nowS) {
    var a = angleTo(110, 190), w = wobble(a), E = [POND.x + Math.cos(a) * POND.rx * w * 0.93, POND.y + Math.sin(a) * POND.ry * w * 0.93];
    var list = [];
    for (var i = 0; i < V.ducks.n; i++) {
      var u = Math.max(0, Math.min(1, (nowS - DK.start - i * 0.8) / 5)); if (!DK.access) u = 1 - u;
      var L = [64 + i * 30 + Math.sin(t * 0.35 + i * 1.9) * 10, 178 + (i % 2) * 9];
      var da = duckDa(t, i), Wp = [duckSwimX(da), duckSwimY(da)];
      var x, y, swim, ph;
      if (u < 0.5) { ph = u / 0.5; ph = ph * ph * (3 - 2 * ph); x = L[0] + (E[0] - L[0]) * ph; y = L[1] + (E[1] - L[1]) * ph; swim = false; }
      else { ph = (u - 0.5) / 0.5; ph = ph * ph * (3 - 2 * ph); x = E[0] + (Wp[0] - E[0]) * ph; y = E[1] + (Wp[1] - E[1]) * ph; swim = true; }
      var goingIn = DK.access, tx = u < 0.5 ? (goingIn ? E[0] - L[0] : L[0] - E[0]) : (goingIn ? Wp[0] - E[0] : E[0] - Wp[0]);
      list.push({ x: x, y: y, dir: tx >= 0 ? 1 : -1, swim: swim, i: i });
      if (swim && ph < 0.25) { c.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - ph * 4)) + ')'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, y + 4, 10 + ph * 40, 3 + ph * 12, 0, 0, 7); c.stroke(); }
    }
    list.sort(function (p, q) { return p.y - q.y; }).forEach(function (d) { duck(c, d.x, d.y, d.dir, d.swim, t * 3, d.i, true); });
  }
  // The light follows the clock smoothly: when a job jumps the clock an hour, or a new day
  // starts, the light eases to the new time instead of snapping.
  var LT = { v: null, last: 0 };
  function lightTime() {
    var now = performance.now() / 1000, dt = Math.min(0.1, now - LT.last); LT.last = now;
    var target = S.time || 0;
    if (LT.v === null || prefs.reducedMotion) return (LT.v = target);
    if (target < LT.v - 0.5) target += 1;            // passing midnight → dawn: keep going forward
    var gap = target - LT.v;
    LT.v += gap * Math.min(1, dt * 1.2);
    if (LT.v >= 1) LT.v -= 1;
    return LT.v;
  }
  // light for the time of day: warm dawn, clear day, orange dusk, blue night with fireflies
  // keyframes are multiply colors: white = full daylight
  var SKY = [[0, 120, 115, 175], [0.05, 255, 190, 185], [0.1, 255, 232, 210], [0.14, 255, 255, 255], [0.56, 255, 255, 255], [0.62, 255, 185, 120], [0.67, 200, 140, 165], [0.73, 85, 100, 165], [0.95, 75, 90, 160], [1, 120, 115, 175]];
  // Daylight follows the year: the sun is up from about 6 AM to 9 PM in midsummer and
  // about 8 AM to 5 PM in midwinter. The sky keyframes above are the spring/fall day;
  // the morning and the evening are shifted so dawn and dusk land at the season's sunrise
  // and sunset. Only the light changes: Kreos's working day and visitor hours stay the same.
  function sun() {
    return M.daylight(S);   // as times of day (0 = 5 AM); the model also uses it for friends' hours
  }
  function skyTime(tm) {
    if (tm >= 0.95) return tm;                                      // the last of the night, same all year
    var s = sun();
    if (tm < 0.35) return Math.max(0, tm - (s.rise - 0.07));        // dawn moves with sunrise
    return Math.min(0.95, tm - (s.set - 0.645));                    // dusk moves with sunset
  }
  // the light at a time of day, as a color to multiply by: white is full daylight
  function skyColor(tm) {
    var i = 1; while (i < SKY.length - 1 && SKY[i][0] < tm) i++;
    var a = SKY[i - 1], b = SKY[i], f = (tm - a[0]) / ((b[0] - a[0]) || 1), mix = function (k) { return Math.round(a[k] + (b[k] - a[k]) * f); };
    return [mix(1), mix(2), mix(3)];
  }
  function tint(c, tm, t) {
    tm = skyTime(tm);
    var K = skyColor(tm), R = K[0], G = K[1], Bl = K[2], al = 1 - (R + G + Bl) / 765; if (al < 0.004) return;
    c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(' + R + ',' + G + ',' + Bl + ')'; c.fillRect(0, 0, W, H); c.restore();
    // fireflies: the first one appears at dusk, then more and more as night goes on. None in the morning.
    if (!SLEEP.start && !INDOORS) fireflies(c, t, fireflyCount(tm), 1);
  }
  function fireflyCount(tm) { return tm >= 0.62 ? Math.min(1, (tm - 0.62) / 0.22) * 18 : 0; }
  // fireflies are a warm-weather thing: late spring through summer, fading out in early fall
  function fireflySeason() { var d = M.dayOfYear(S); return d < 50 || d > 215 ? 0 : d < 60 ? (d - 50) / 10 : d > 200 ? (215 - d) / 15 : 1; }
  function fireflies(c, t, nf, alpha) {
    nf *= fireflySeason(); if (nf <= 0) return;
    for (var k = 0; k < Math.ceil(nf); k++) {
      var fade = Math.min(1, nf - k) * alpha;
      var fx = (k * 137 + Math.sin(t * 0.3 + k) * 40) % W, fy = 120 + (k * 89) % 420 + Math.sin(t * 0.5 + k * 2) * 14, glow = 0.5 + 0.5 * Math.sin(t * 2 + k * 1.7);
      if (fx < 0) fx += W;
      var g = c.createRadialGradient(fx, fy, 0, fx, fy, 7); g.addColorStop(0, 'rgba(255,245,150,' + (0.9 * glow * fade) + ')'); g.addColorStop(1, 'rgba(255,245,150,0)');
      c.fillStyle = g; c.beginPath(); c.arc(fx, fy, 7, 0, 7); c.fill();
    }
  }
  function zzz(c, kz, now) {
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < 3; i++) { var u = (now * 0.5 + i / 3) % 1; c.globalAlpha = Math.sin(u * Math.PI); c.font = '900 ' + (10 + u * 10) + 'px "Avenir Next", system-ui, sans-serif'; c.fillText('z', kz.x - 100 * kz.k + u * 18, kz.y - 40 - u * 40); }
    c.globalAlpha = 1;
  }
  function workBits(c, kz, t) {
    for (var i = 0; i < 5; i++) { var u = (t * 1.5 + i / 5) % 1, x = kz.x + kz.pose.flip * (22 + i * 3) * kz.k, y = kz.y - 10 - u * 22; c.globalAlpha = 1 - u; c.fillStyle = i % 2 ? '#fff6c8' : '#c9a66a'; c.beginPath(); c.arc(x + Math.sin(u * 6 + i) * 4, y, 2.2 - u, 0, Math.PI * 2); c.fill(); }
    c.globalAlpha = 1;
  }
  // ---------- the house, the market and the map, drawn like the pond ----------
  // Same cozy farm-game look as the pond: a tilted 3/4 view, soft light from the top left, a shadow
  // under everything, planks and stones with grain, thin warm outlines, the season's colours
  // (recolor, LOOK) and the time of day (tint). Kreos and the friends are the same drawings as at the pond.
  var PLACE_CACHE = {}, GLOWS = [], LIGHTS = [], INDOORS = false;
  var TOWN_TREE = { planted: true, growth: 100, leaf: 100, fruit: 0, fert: true };
  function townTree(c, x, y, i, t) { if (PLANT[i] === undefined) PLANT[i] = -99; tree(c, x, y, TOWN_TREE, i, t); }
  function placeLayer(id, draw) {
    var key = [cv.width, cv.height, lookKey(LOOK), id === 'home' ? JSON.stringify(S.house.placed) + isNight(S.time || 0) : id === 'bedroom' ? S.day : id === 'garage' ? !!S.house.workshop + '' + S.house.setup + isNight(S.time || 0) : id === 'garden' ? !!S.garden.barn : id === 'shops' ? S.grocery.tip + '/' + S.grocery.open + M.marketDay(S) : M.marketDay(S)].join('|');
    var hit = PLACE_CACHE[id]; if (hit && hit.key === key) return hit.cv;
    var g = document.createElement('canvas'); g.width = cv.width; g.height = cv.height;
    var c = g.getContext('2d'), s = cv.width / W; c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    GLOWS = []; draw(c, g); PLACE_CACHE[id] = { key: key, cv: g, glows: GLOWS }; return g;
  }
  // a small plank building seen like the duck house: front wall with a gable, a shaded side wall and a shingled roof
  // x, y: top left of the front wall
  function cottage(c, x, y, w, h, col, seed, sign) {
    var r = rng(seed), d = Math.round(w * 0.3), rise = d * 0.5, gh = w * 0.4, sn = LOOK ? LOOK.snow : 0;
    c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(x + w * 0.62, y + h + 2, w * 0.78, 10, 0, 0, 7); c.fill();
    c.save(); c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w + d, y - rise); c.lineTo(x + w + d, y + h - rise); c.lineTo(x + w, y + h); c.closePath(); c.clip();
    for (var s = 0; s < Math.ceil(d / 6) + 1; s++) plank(c, x + w + s * 6, y - rise - 2, 6, h + rise + 4, mix(col[1], '#000000', 0.08), mix(col[1], '#000000', 0.35), r, true);
    c.restore();
    var n = Math.ceil(w / 10);
    for (var p = 0; p < n; p++) plank(c, x + p * w / n, y, w / n, h, p % 2 ? mix(col[0], '#000000', 0.04) : col[0], col[1], r, true);
    c.save(); c.beginPath(); c.moveTo(x - 2, y + 1); c.lineTo(x + w / 2, y - gh); c.lineTo(x + w + 2, y + 1); c.closePath(); c.clip();
    for (var q = 0; q < n + 1; q++) plank(c, x - 2 + q * w / n, y - gh - 2, w / n, gh + 4, col[0], col[1], r, true);
    c.restore();
    // roof: shingle rows from the ridge to the eave, down the side
    var rx0 = x + w / 2, ry0 = y - gh - 2, ex = x + w + 6, ey = y + 2, ax2, ay2, bx2, by2;
    for (var row = 0; row < 5; row++) {
      var t0 = row / 5, t1 = (row + 1) / 5, ax = rx0 + d * t0, ay = ry0 - rise * t0, bx = ex + d * t0, by = ey - rise * t0;
      ax2 = rx0 + d * t1; ay2 = ry0 - rise * t1; bx2 = ex + d * t1; by2 = ey - rise * t1;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax2, ay2); c.lineTo(bx2, by2); c.lineTo(bx, by); c.closePath();
      c.fillStyle = lin(c, ax, ay, bx, by, row % 2 ? col[2] : mix(col[2], '#ffffff', 0.08), mix(col[2], '#000000', 0.35)); c.fill();
      c.strokeStyle = 'rgba(40,20,10,.45)'; c.lineWidth = 0.8; c.stroke();
      for (var sh = 1; sh < 7; sh++) { var f = sh / 7 + (row % 2) * 0.06; c.beginPath(); c.moveTo(ax + (bx - ax) * f, ay + (by - ay) * f); c.lineTo(ax2 + (bx2 - ax2) * f, ay2 + (by2 - ay2) * f); c.stroke(); }
    }
    // the front roof slope over the gable
    c.beginPath(); c.moveTo(x - 7, y + 3); c.lineTo(rx0, ry0); c.lineTo(ex, ey); c.lineTo(ex - 3, ey + 4); c.lineTo(rx0, ry0 + 6); c.lineTo(x - 4, y + 7); c.closePath();
    c.fillStyle = mix(col[2], '#000000', 0.15); c.fill();
    c.beginPath(); c.moveTo(rx0, ry0); c.lineTo(rx0 + d, ry0 - rise); c.lineWidth = 3; c.strokeStyle = mix(col[2], '#000000', 0.45); c.stroke();
    if (sn > 0.12) {   // snow on the roof and along the gable
      var sf = Math.min(1, (sn - 0.12) / 0.35);
      c.fillStyle = '#fbfdff'; c.strokeStyle = 'rgba(170,190,215,.7)'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(rx0 - 1, ry0); c.lineTo(rx0 + d + 1, ry0 - rise - 1); c.lineTo(rx0 + d + (bx2 - (rx0 + d)) * sf, ry0 - rise + (by2 - ry0 + rise) * sf); c.lineTo(rx0 + (ex - rx0) * sf, ry0 + (ey - ry0) * sf); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(x - 6, y + 3); c.lineTo(x + w / 2, y - gh - 4); c.lineTo(x + w + 6, y + 3); c.lineTo(x + w + 2, y + 5); c.lineTo(x + w / 2, y - gh + 2); c.lineTo(x - 2, y + 5); c.closePath(); c.fill(); c.stroke();
    }
    c.strokeStyle = '#f6f1e6'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 5, y + 2); c.lineTo(x + w / 2, y - gh - 3); c.lineTo(x + w + 5, y + 2); c.stroke();
    // windows and a door; the windows glow warm at night
    var winW = Math.min(22, w * 0.2), dw = Math.min(22, w * 0.22);
    [[x + w * 0.12, y + h * 0.22], [x + w * 0.88 - winW, y + h * 0.22]].forEach(function (wp) { win(c, wp[0], wp[1], winW, winW * 1.05); });
    win(c, x + w / 2 - 6, y - gh * 0.55, 12, 10);
    c.beginPath(); c.rect(x + w / 2 - dw / 2, y + h - dw * 1.5, dw, dw * 1.5); c.fillStyle = lin(c, 0, y + h - dw * 1.5, 0, y + h, '#8a5a33', '#5a3a1e'); c.fill(); c.strokeStyle = '#f6f1e6'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(x + w / 2 + dw * 0.28, y + h - dw * 0.7, 1.6, 0, 7); c.fill();
    if (sign) {
      var sw = Math.max(46, sign.length * 7.2);
      c.save(); c.translate(x + w / 2, y + h * 0.04); plank(c, -sw / 2, -1, sw, 14, '#f3e3bf', '#d8bf8e', r, false);
      c.fillStyle = INK; c.font = '800 9px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sign.toUpperCase(), 0, 6.5); c.restore();
    }
  }
  // the garage beside the house: a low plank shed with a wide door (later Kreos's toy workshop)
  function garage(c, x, y, w, h, seed) {
    var r = rng(seed), d = Math.round(w * 0.3), rise = d * 0.5, sn = LOOK ? LOOK.snow : 0;
    c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(x + w * 0.6, y + h + 2, w * 0.75, 8, 0, 0, 7); c.fill();
    c.save(); c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w + d, y - rise); c.lineTo(x + w + d, y + h - rise); c.lineTo(x + w, y + h); c.closePath(); c.clip();
    for (var s2 = 0; s2 < Math.ceil(d / 6) + 1; s2++) plank(c, x + w + s2 * 6, y - rise - 2, 6, h + rise + 4, '#a88a62', '#6e5434', r, true);
    c.restore();
    var n = Math.ceil(w / 9); for (var p = 0; p < n; p++) plank(c, x + p * w / n, y, w / n, h, p % 2 ? '#c9ad84' : '#d2b68c', '#8e724c', r, true);
    // flat roof with a slight lip
    c.beginPath(); c.moveTo(x - 4, y + 1); c.lineTo(x + w + 4, y + 1); c.lineTo(x + w + d + 4, y - rise); c.lineTo(x + d - 4, y - rise); c.closePath();
    c.fillStyle = lin(c, x, y - rise, x + w, y, '#7a5a3e', '#4e3622'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    if (sn > 0.12) { c.globalAlpha = Math.min(1, (sn - 0.12) / 0.3); c.fillStyle = '#fbfdff'; c.fill(); c.globalAlpha = 1; }
    // the wide door with cross bracing
    var dx = x + w * 0.14, dw = w * 0.72, dy = y + h * 0.2, dh = h * 0.8;
    c.beginPath(); c.rect(dx, dy, dw, dh); c.fillStyle = lin(c, 0, dy, 0, dy + dh, '#9a6a3e', '#6e4628'); c.fill(); c.strokeStyle = '#f6f1e6'; c.lineWidth = 1.8; c.stroke();
    c.lineWidth = 1.2; c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx + dw, dy + dh); c.moveTo(dx + dw, dy); c.lineTo(dx, dy + dh); c.moveTo(dx + dw / 2, dy); c.lineTo(dx + dw / 2, dy + dh); c.stroke();
  }
  function win(c, x, y, w, h) {
    c.beginPath(); c.rect(x, y, w, h); c.fillStyle = lin(c, x, y, x + w, y + h, '#d6f0fb', '#7fb5cf'); c.fill();
    c.strokeStyle = '#f6f1e6'; c.lineWidth = 2.2; c.stroke(); c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.moveTo(x + 2, y + 2); c.lineTo(x + w * 0.4, y + 2); c.lineTo(x + 2, y + h * 0.4); c.closePath(); c.fill();
    var m = c.getTransform(), s = cv.width / W;   // where the window is, in the 800×560 scene
    GLOWS.push([(m.a * x + m.e) / s, (m.d * y + m.f) / s, m.a * w / s, m.d * h / s]);
  }
  function cobbles(c, seed, x0, y0, x1, y1) {
    var r = rng(seed);
    for (var y = y0, row = 0; y < y1; y += 12, row++) for (var x = x0 + (row % 2) * 9; x < x1; x += 18) {
      var tone = 186 + Math.floor(r() * 30), rx = 7.5 + r() * 1.5, ry = 4.6 + r() * 0.8;
      stoneShape(c, x, y, rx, ry, r); c.fillStyle = 'rgb(' + tone + ',' + (tone - 14) + ',' + (tone - 40) + ')'; c.fill();
      c.strokeStyle = 'rgba(110,85,50,.4)'; c.lineWidth = 0.8; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.ellipse(x - rx * 0.25, y - ry * 0.35, rx * 0.45, ry * 0.3, 0, 0, 7); c.fill();
    }
  }
  // a market stall: back posts, a plank counter with a sign, and a striped awning with a scalloped edge
  // x: left end, y: front edge of the counter top
  function stallBack(c, x, y, seed) {
    var r = rng(seed);
    c.fillStyle = 'rgba(30,40,20,.28)'; c.beginPath(); c.ellipse(x + 104, y + 52, 118, 13, 0, 0, 7); c.fill();
    plank(c, x + 14, y - 128, 7, 112, '#c99a63', '#8e5f30', r, true); plank(c, x + 187, y - 128, 7, 112, '#c99a63', '#8e5f30', r, true);
  }
  function stallFront(c, x, y, cols, label, seed) {
    var r = rng(seed), sn = LOOK ? LOOK.snow : 0;
    c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x + 212, y); c.lineTo(x + 202, y - 16); c.lineTo(x + 6, y - 16); c.closePath();
    c.fillStyle = lin(c, 0, y - 16, 0, y, '#ecc795', '#d3a46c'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    for (var p = 0; p < 13; p++) plank(c, x - 4 + p * 16, y, 16, 48, p % 2 ? '#c98a4b' : '#d0935a', '#8e5f30', r, true);
    c.fillStyle = 'rgba(60,35,15,.18)'; c.fillRect(x - 4, y, 208, 5);
    if (label) {
      var sw = Math.max(90, label.length * 8.4);
      c.save(); c.translate(x + 104, y + 24); c.fillStyle = 'rgba(40,25,10,.25)'; c.fillRect(-sw / 2 + 2, -11, sw, 24);
      plank(c, -sw / 2, -13, sw, 24, '#fbf0d4', '#e2cc9c', r, false);
      c.fillStyle = INK; c.font = '800 12px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 0, -0.5); c.restore();
    }
    plank(c, x - 2, y - 104, 8, 152, '#d8ad75', '#8e5f30', r, true); plank(c, x + 202, y - 104, 8, 152, '#d8ad75', '#8e5f30', r, true);
    var ay = y - 104, bk = ay - 34;
    for (var k = 0; k < 8; k++) {
      var f0 = k / 8, f1 = (k + 1) / 8, fx = function (f, back) { return back ? x + 10 + f * 188 : x - 14 + f * 236; };
      c.beginPath(); c.moveTo(fx(f0, 1), bk); c.lineTo(fx(f1, 1), bk); c.lineTo(fx(f1, 0), ay); c.lineTo(fx(f0, 0), ay); c.closePath();
      c.fillStyle = lin(c, 0, bk, 0, ay, k % 2 ? '#fffaf0' : mix(cols[0], '#ffffff', 0.18), k % 2 ? '#e8dfcf' : cols[1]); c.fill();
    }
    c.beginPath(); c.moveTo(x + 10, bk); c.lineTo(x + 198, bk); c.lineTo(x + 222, ay); c.lineTo(x - 14, ay); c.closePath(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    if (sn > 0.12) { var sk = Math.min(1, (sn - 0.12) / 0.35); c.fillStyle = 'rgba(251,253,255,.96)'; c.beginPath(); c.moveTo(x + 8, bk - 2); c.lineTo(x + 200, bk - 2); c.lineTo(x + 200 + 22 * sk, bk + 34 * sk * 0.9); c.lineTo(x + 8 - 22 * sk, bk + 34 * sk * 0.9); c.closePath(); c.fill(); c.strokeStyle = 'rgba(170,190,215,.6)'; c.lineWidth = 0.8; c.stroke(); }
    for (var v = 0; v < 8; v++) {
      var vx = x - 14 + v * 29.5; c.beginPath(); c.moveTo(vx, ay); c.lineTo(vx + 29.5, ay); c.lineTo(vx + 29.5, ay + 4); c.quadraticCurveTo(vx + 14.75, ay + 18, vx, ay + 4); c.closePath();
      c.fillStyle = v % 2 ? '#f6efe0' : cols[1]; c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    }
    c.fillStyle = 'rgba(30,20,10,.12)'; c.fillRect(x + 6, ay + 4, 196, 10);
  }
  function bunting(c, x0, x1, y, sag) {
    c.strokeStyle = '#6b4a26'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); c.stroke();
    var n = Math.round((x1 - x0) / 30), cols = ['#e04e40', '#ffd23f', '#3fa7c9', '#f0a020', '#8c52ff'];
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, px = x0 + (x1 - x0) * u, py = y + sag * 4 * u * (1 - u);
      c.beginPath(); c.moveTo(px - 9, py); c.lineTo(px + 9, py); c.lineTo(px, py + 20); c.closePath(); c.fillStyle = lin(c, px - 9, py, px + 9, py + 20, mix(cols[i % 5], '#ffffff', 0.2), mix(cols[i % 5], '#000000', 0.2)); c.fill();
      c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    }
  }
  function basket(c, x, y, w) {
    c.fillStyle = 'rgba(40,25,10,.25)'; c.beginPath(); c.ellipse(x + 2, y + 2, w * 0.55, 3, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(x - w / 2, y - 12); c.lineTo(x + w / 2, y - 12); c.lineTo(x + w * 0.4, y); c.lineTo(x - w * 0.4, y); c.closePath(); c.fillStyle = lin(c, 0, y - 12, 0, y, '#d9a85a', '#9c6c2a'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = 'rgba(90,55,15,.5)'; c.lineWidth = 0.7; for (var k = 1; k < 3; k++) { c.beginPath(); c.moveTo(x - w * (0.5 - k * 0.03), y - 12 + k * 4); c.lineTo(x + w * (0.5 - k * 0.03), y - 12 + k * 4); c.stroke(); }
  }
  function egg(c, x, y) { c.fillStyle = '#fbf6ea'; c.beginPath(); c.ellipse(x, y, 3.6, 4.6, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(120,100,70,.45)'; c.lineWidth = 0.6; c.stroke(); c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x - 1, y - 1.8, 1, 0, 7); c.fill(); }
  function barrel(c, x, y, w, h, r) {
    c.fillStyle = 'rgba(40,25,10,.25)'; c.beginPath(); c.ellipse(x + w / 2 + 2, y + h, w * 0.55, 3.5, 0, 0, 7); c.fill();
    for (var s = 0; s < 4; s++) plank(c, x + s * w / 4, y, w / 4, h, '#a8784a', '#6e4a28', r, true);
    c.strokeStyle = '#5a5a60'; c.lineWidth = 2; [0.2, 0.8].forEach(function (f) { c.beginPath(); c.moveTo(x, y + h * f); c.lineTo(x + w, y + h * f); c.stroke(); });
    c.fillStyle = lin(c, 0, y - 4, 0, y + 4, '#3a8fb8', '#1f5f80'); c.beginPath(); c.ellipse(x + w / 2, y, w / 2, 4, 0, 0, 7); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
  }
  function lampShape(c, x, y, h, on) {
    c.strokeStyle = '#4a3a2a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); c.stroke();
    c.fillStyle = lin(c, 0, y - 3, 0, y + 3, '#6a5a4a', '#3a2a1a'); c.beginPath(); c.ellipse(x, y, h * 0.14, h * 0.035, 0, 0, 7); c.fill();
    var sw = h * 0.2, sh = h * 0.2, sy = y - h - sh * 0.4;
    c.beginPath(); c.moveTo(x - sw * 0.55, sy); c.lineTo(x + sw * 0.55, sy); c.lineTo(x + sw, sy + sh); c.lineTo(x - sw, sy + sh); c.closePath();
    c.fillStyle = lin(c, x - sw, 0, x + sw, 0, on ? '#fff3b0' : '#ffe27a', on ? '#ffc93f' : '#d9a520'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
  }
  function rolledRug(c, x, y) {
    c.fillStyle = 'rgba(40,25,10,.25)'; c.beginPath(); c.ellipse(x + 30, y + 2, 34, 3, 0, 0, 7); c.fill();
    c.beginPath(); c.rect(x, y - 16, 60, 16); c.fillStyle = lin(c, 0, y - 16, 0, y, '#f08a52', '#b8452a'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = '#ffd27a'; c.lineWidth = 2; [18, 42].forEach(function (k) { c.beginPath(); c.moveTo(x + k, y - 16); c.lineTo(x + k, y); c.stroke(); });
    c.beginPath(); c.ellipse(x + 60, y - 8, 4, 8, 0, 0, 7); c.fillStyle = '#d0603a'; c.fill(); c.strokeStyle = '#ffd27a'; c.lineWidth = 1; c.beginPath(); c.ellipse(x + 60, y - 8, 2, 4.5, 0, 0, 7); c.stroke();
  }
  function plantPot(c, x, y, k, t) {   // a potted fern: a terracotta pot and arching fronds of small leaflets
    c.save(); c.translate(x, y); c.scale(k, k);
    c.fillStyle = 'rgba(40,25,10,.25)'; c.beginPath(); c.ellipse(3, 1, 20, 4.5, 0, 0, 7); c.fill();
    [-2.3, -1.85, -1.4, -0.95, -0.55, -2.65, -0.25].forEach(function (a, n) {
      var len = 42 + (n % 3) * 8, sw = prefs.reducedMotion ? 0 : Math.sin(t * 0.9 + n) * 0.03;
      var ex = Math.cos(a + sw) * len, ey = -26 + Math.sin(a + sw) * len * 0.9;
      c.strokeStyle = '#3f7a2a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -24); c.quadraticCurveTo(ex * 0.4, ey - 18, ex, ey + 6); c.stroke();
      for (var q = 1; q <= 7; q++) {
        var f = q / 8, bx = 2 * (1 - f) * f * ex * 0.4 + f * f * ex, by = (1 - f) * (1 - f) * -24 + 2 * (1 - f) * f * (ey - 18) + f * f * (ey + 6), L = 9 - q * 0.8;
        mulberryLeaf(c, bx, by, L, a + 0.9, q % 2 ? '#56a944' : '#4f9f40'); mulberryLeaf(c, bx, by, L, a + 2.3, q % 2 ? '#3f9435' : '#66b84c');
      }
    });
    c.beginPath(); c.moveTo(-16, -24); c.lineTo(16, -24); c.lineTo(12, 0); c.lineTo(-12, 0); c.closePath(); c.fillStyle = lin(c, -16, 0, 16, 0, '#e08a52', '#a8481e'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    c.beginPath(); c.rect(-18, -28, 36, 6); c.fillStyle = lin(c, 0, -28, 0, -22, '#ec9a62', '#b8562a'); c.fill(); c.stroke();
    c.restore();
  }

  // --- the market: a cobbled square in front of the shops, three stalls, friends keeping shop and shopping
  var STALLS = [{ x: 42, cols: ['#e04e40', '#b7372d'], label: 'Kreos’s stall' }, { x: 300, cols: ['#3fa7c9', '#1f7a9c'], label: 'Pond supply' }, { x: 558, cols: ['#f0a020', '#c07810'], label: 'Home goods' }];
  var STALL_Y = 318;
  var MKT = { lit: null, at: -99 };
  var SHOP = {}, SHOP_SPOTS = [[480, 452], [404, 418], [662, 440], [180, 500], [560, 506], [600, 466], [112, 534], [586, 470]];   // none behind the DJ booth   // shoppers: where they are, and places to stop and look
  var CLOSE = { at: 0, done: false };   // closing time: everyone walks off before Kreos goes home   // when the market lights came on, for the shoppers heading home
  // the market's lights: lantern posts at the front of the square and strings of bulbs from post to post
  var POSTS = [[22, 520], [286, 540], [514, 540], [778, 520]];
  var STRINGS = [[[22, 404], [286, 424], 34], [[286, 424], [514, 424], 40], [[514, 424], [778, 404], 34], [[150, 152], [420, 150], 22], [[530, 150], [790, 152], 22]];
  function marketLit() { var tm = S.time || 0; return tm >= M.daylight(S).set - 0.02 || tm < M.daylight(S).rise; }
  function lanternPost(c, x, y, lit) {
    c.fillStyle = 'rgba(30,40,20,.3)'; c.beginPath(); c.ellipse(x + 4, y + 2, 16, 4, 0, 0, 7); c.fill();
    c.fillStyle = lin(c, x - 4, 0, x + 4, 0, '#4a4a52', '#22222a'); c.fillRect(x - 3, y - 116, 6, 116);
    c.fillStyle = '#2a2a32'; c.fillRect(x - 8, y - 6, 16, 6); c.fillRect(x - 6, y - 122, 12, 6);
    c.beginPath(); c.moveTo(x - 9, y - 122); c.lineTo(x + 9, y - 122); c.lineTo(x + 7, y - 142); c.lineTo(x - 7, y - 142); c.closePath();
    c.fillStyle = lit ? lin(c, 0, y - 142, 0, y - 122, '#fff6c8', '#ffc84a') : lin(c, 0, y - 142, 0, y - 122, '#dfe8ec', '#a9bcc6'); c.fill();
    c.strokeStyle = '#22222a'; c.lineWidth = 2; c.stroke(); c.beginPath(); c.moveTo(x, y - 142); c.lineTo(x, y - 122); c.lineWidth = 1; c.stroke();
    c.beginPath(); c.moveTo(x - 11, y - 142); c.lineTo(x, y - 152); c.lineTo(x + 11, y - 142); c.closePath(); c.fillStyle = '#2a2a32'; c.fill();
    if (LOOK && LOOK.snow > 0.3) { c.fillStyle = '#fbfdff'; c.beginPath(); c.ellipse(x, y - 149, 9, 3, 0, 0, 7); c.fill(); }
    if (lit) LIGHTS.push([x, y - 132, 70, 1]);
  }
  function stringLights(c, t, lit) {
    STRINGS.forEach(function (S2, n) {
      var a = S2[0], b = S2[1], sag = S2[2], k = Math.max(4, Math.round((b[0] - a[0]) / 26));
      c.strokeStyle = 'rgba(40,30,20,.8)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag * 2, b[0], b[1]); c.stroke();
      for (var i = 1; i < k; i++) {
        var u = i / k, px = a[0] + (b[0] - a[0]) * u, py = a[1] + (b[1] - a[1]) * u + sag * 4 * u * (1 - u) + 3;
        var cols = ['#ffd86a', '#ff9a5a', '#fff1b0', '#ffc24a'], col = cols[(i + n) % 4], tw = prefs.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(t * 2.3 + i * 1.7 + n);
        c.fillStyle = '#2a2a32'; c.fillRect(px - 1.5, py - 4, 3, 3);
        c.beginPath(); c.ellipse(px, py + 1.5, 3, 4, 0, 0, 7); c.fillStyle = lit ? col : 'rgba(235,240,240,.9)'; c.fill(); c.strokeStyle = 'rgba(60,40,20,.5)'; c.lineWidth = 0.6; c.stroke();
        if (lit) LIGHTS.push([px, py + 1.5, 16, tw]);
      }
    });
  }
  function marketBack(c, g) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(ground(true), 0, 0); c.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    fence(c, 14, 786, 44, 16);
    c.save(); c.beginPath(); c.ellipse(400, 380, 420, 230, 0, 0, 7); c.fillStyle = 'rgba(30,60,10,.18)'; c.fill(); c.restore();
    c.save(); c.beginPath(); c.ellipse(400, 382, 404, 216, 0, 0, 7); c.clip();
    c.fillStyle = lin(c, 0, 170, 0, 560, '#e3cf9e', '#d2b884'); c.fillRect(0, 160, W, 400);
    cobbles(c, 41, -10, 178, 820, 570);
    c.restore();
    if (LOOK && LOOK.snow > 0.12) {   // snow on the square, trodden down in front of the stalls
      var a = Math.min(0.92, (LOOK.snow - 0.12) * 1.6);
      c.save(); c.beginPath(); c.ellipse(400, 382, 404, 216, 0, 0, 7); c.clip(); c.fillStyle = 'rgba(248,251,255,' + a.toFixed(3) + ')'; c.fillRect(0, 160, W, 400);
      c.fillStyle = 'rgba(200,196,182,' + (a * 0.45).toFixed(3) + ')'; c.beginPath(); c.ellipse(400, 440, 330, 70, 0, 0, 7); c.fill(); c.restore();
    }
    cottage(c, 24, 92, 118, 62, ['#f2d9a8', '#c9a46a', '#8a5434'], 31, 'Bakery');
    cottage(c, 240, 98, 100, 56, ['#b9d3e6', '#7fa3c0', '#6b4a3a'], 37, 'Books');
    cottage(c, 586, 90, 120, 64, ['#eab3ae', '#c07a74', '#7c4a2e'], 43, 'Café');
    var r = rng(9); c.fillStyle = 'rgba(30,60,10,.28)'; c.beginPath(); c.ellipse(470, 158, 60, 7, 0, 0, 7); c.fill();
    plank(c, 422, 96, 7, 62, '#c99a63', '#8e5f30', r, true); plank(c, 512, 96, 7, 62, '#c99a63', '#8e5f30', r, true);
    plank(c, 408, 96, 126, 32, '#e2b882', '#b58450', r, false);
    c.fillStyle = INK; c.font = '900 17px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MARKET', 471, 113);
    hay(c, 154, 128); barrel(c, 360, 120, 22, 30, rng(5));
    STALLS.forEach(function (st, i) { stallBack(c, st.x, STALL_Y, 50 + i); });
    if (g) recolor(g, LOOK);
  }
  function marketFront(c) {
    STALLS.forEach(function (st, i) { stallFront(c, st.x, STALL_Y, st.cols, st.label, 70 + i); });
    var r = rng(19), y = STALL_Y - 8, sx = STALLS[1].x, hx = STALLS[2].x;
    barrel(c, sx + 30, y - 34, 30, 34, r);
    c.beginPath(); c.rect(sx + 104, y - 22, 56, 20); c.fillStyle = lin(c, 0, y - 22, 0, y, '#c98a4b', '#8e5f30'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    for (var gr = 0; gr < 9; gr++) { c.strokeStyle = gr % 2 ? '#4f9a28' : '#6dbb4c'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx + 108 + gr * 6, y - 22); c.quadraticCurveTo(sx + 106 + gr * 6, y - 34, sx + 104 + gr * 6 + (gr % 3) * 2, y - 40); c.stroke(); }
    [sx + 114, sx + 150].forEach(function (wx) { c.fillStyle = '#3b2a1a'; c.beginPath(); c.arc(wx, y, 6, 0, 7); c.fill(); c.fillStyle = '#8a8f96'; c.beginPath(); c.arc(wx, y, 2, 0, 7); c.fill(); });
    lampShape(c, hx + 40, y, 50, false); rolledRug(c, hx + 74, y); plantPot(c, hx + 172, y + 2, 0.55, 0);
    bunting(c, 0, 800, 172, 14);
  }
  // the toys for sale, on a low display in front of Kreos's stall: six to a step, each with its price
  function toyDisplay(c, mid) {
    var toys = S.toys.filter(function (x) { return x.stall; }); if (!toys.length) return;
    var rows = Math.ceil(toys.length / 6), r = rng(161), gap = 36, w = 226, x = mid - w / 2;
    c.fillStyle = 'rgba(40,30,15,.3)'; c.beginPath(); c.ellipse(mid + 4, 390 + (rows - 1) * 38 + 16, w * 0.54, 8, 0, 0, 7); c.fill();
    for (var q = 0; q < rows; q++) {
      var y = 390 + q * 38, line = toys.slice(q * 6, q * 6 + 6), x0 = mid - (line.length - 1) * gap / 2;
      c.beginPath(); c.moveTo(x + 5, y - 8); c.lineTo(x + w - 5, y - 8); c.lineTo(x + w, y); c.lineTo(x, y); c.closePath(); c.fillStyle = '#ecc795'; c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
      plank(c, x, y, w, q === rows - 1 ? 15 : 38, '#d8a866', '#a3733e', r, false);
      line.forEach(function (toy, i) {
        var tx = x0 + i * gap; c.drawImage(toyPix(toy), tx - 26, y - 33, 52, 33.4);
        c.fillStyle = '#fffaf0'; c.beginPath(); if (c.roundRect) c.roundRect(tx - 11, y + 1, 22, 13, 3); else c.rect(tx - 11, y + 1, 22, 13); c.fill(); c.strokeStyle = 'rgba(60,35,15,.5)'; c.lineWidth = 0.8; c.stroke();
        c.fillStyle = '#18202b'; c.font = '800 11px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(toy.price, tx, y + 8);
      });
    }
  }
  // ---------- a friend comes over to look at the toys (design section 51) ----------
  // One at a time, today's friends walk to the toy display, look, and say what they think. Cogi and Oulik step
  // out from their stalls; a friend already strolling round the square comes from wherever they are.
  var FB = null, FBAT = 0, TAPPED = 0, FBSPOT = [290, 446], FBSTALL = { cogi: [288, 392], oulik: [536, 392], efikas: [DJ.x, DJ.y - 30] };
  document.addEventListener('pointerdown', function () { TAPPED = performance.now() / 1000; }, true);
  function stepToyFriend(nowS, dt, lit, md) {
    if (!FB) {
      var due = M.friendsDue(S); if (!due.length) { FBAT = nowS; return; }
      // wait a few seconds, and never pop up while the player is tapping
      if (lit || MAP.open || SLEEP.start || !$('dialog').hidden || nowS - FBAT < 4 || nowS - TAPPED < 1.5) return;
      var id = due[0], P = SHOP[id], at = FBSTALL[id] || (P ? [P.x, P.y] : [W + 60, 470]);
      FB = { id: id, x: at[0], y: at[1], from: at, to: FBSPOT, phase: 'in', dir: -1, toy: null, until: 0 };
      if (prefs.reducedMotion) { FB.x = FBSPOT[0]; FB.y = FBSPOT[1]; }
      toast(friendName(id) + ' is coming over to look at the toys.'); return;
    }
    if (FB.phase === 'in' || FB.phase === 'out') {
      var g = FB.phase === 'in' ? FBSPOT : FB.back, dx = g[0] - FB.x, dy = g[1] - FB.y, d = Math.hypot(dx, dy), st = (prefs.reducedMotion ? 1e4 : 105) * dt;
      if (Math.abs(dx) > 1) FB.dir = dx < 0 ? -1 : 1;
      if (d > st) { FB.x += dx / d * st; FB.y += dy / d * st; return; }
      FB.x = g[0]; FB.y = g[1];
      if (FB.phase === 'in') { FB.phase = 'look'; FB.dir = -1; FB.until = nowS + (prefs.reducedMotion ? 0.3 : 1.6); return; }
      if (SHOP[FB.id]) Object.assign(SHOP[FB.id], { x: FB.x, y: FB.y, tx: null, wait: 2 }); FB = null; FBAT = nowS; return;
    }
    if (FB.phase === 'look' && nowS >= FB.until && nowS - TAPPED > 1 && $('dialog').hidden && !MAP.open && !SLEEP.start) toyTalk();
  }
  function toyTalk() {
    var F = FB, r = M.act(S, 'friendLook', F.id), nm = friendName(F.id);
    var leave = function () { F.phase = 'out'; F.back = F.from[0] > W ? F.from : FBSTALL[F.id] || [F.x + 130, F.y + 14]; save(); render(); };
    if (!r.ok) return leave();   // the toys sold or were taken back while the friend was on the way
    F.phase = 'talk'; save(); render();
    var tip = function () { if (!r.tip) return leave(); dialog(nm + ' has a tip', r.tip + ' It’s in your notebook now.', [{ label: 'Thanks, ' + nm + '!', go: true, run: leave }], furl(F.id)); };
    var next = function () { setTimeout(tip, 0); };
    if (r.kind === 'offer') return dialog(nm + ' looks at ' + r.name, '“' + r.msg + '”', [
      { label: 'Sell it for ' + r.offer, go: true, run: function () { var k = M.act(S, 'takeOffer', F.id, r.toy); toast(k.msg); if (k.ok) F.toy = r.pix; save(); render(); next(); } },
      { label: 'Keep my price', run: function () { toast('Kreos kept the price. Maybe someone else will pay it.'); next(); } }
    ], furl(F.id));
    if (r.kind === 'buy') F.toy = r.pix;
    dialog(r.kind === 'buy' ? nm + ' buys ' + r.name + '!' : nm + ' looks at ' + r.name, '“' + r.msg + '”', [{ label: r.kind === 'buy' ? 'Sold!' : 'Good to know', go: true, run: next }], furl(F.id));
  }
  // what Kreos has learned about who likes what, from the friends' own words and their tips
  function notebookCard() {
    var f = M.FRIENDS.filter(function (x) { return S.notebook.friends[x.id]; }), sh = M.SHOPPERS.filter(function (x) { return S.notebook.shoppers[x.id]; }); if (!f.length && !sh.length) return '';
    var today = M.shoppersToday(S).map(function (x) { return x.id; });
    var row = function (x, name, here) { return '<li><b>' + esc(name) + ':</b> ' + esc(M.KINDS[x.likes]) + ', ' + esc(M.WANTS[x.wants]) + '. About ' + x.budget + ' coins.' + (here ? ' <span class="owned">here today</span>' : '') + '</li>'; };
    return '<div class="card" id="sec-notebook"><h3>Kreos’s notebook <small>what people want</small></h3>' + (f.length ? '<p><b>Friends</b></p><ul class="list">' + f.map(function (x) { return row(M.TASTES[x.id], x.name, false); }).join('') + '</ul>' : '') +
      (sh.length ? '<p><b>Shoppers</b></p><ul class="list">' + sh.map(function (x) { return row(x, x.name + ' the ' + x.animal, today.indexOf(x.id) >= 0); }).join('') + '</ul>' : '') + '</div>';
  }
  // the "You are here" board at the front of the square: a little map of the farm and town. Tap it to open the real one.
  var BOARD = { x: 684, y: 544, w: 124, h: 84 };
  function onMapBoard(x, y) { return placeOf() === 'market' && Math.abs(x - BOARD.x) < BOARD.w / 2 + 10 && y > BOARD.y - 136 && y <= BOARD.y + 4; }
  function mapBoard(c) {
    var r = rng(171), x = BOARD.x - BOARD.w / 2, w = BOARD.w, h = BOARD.h, top = BOARD.y - 128;
    c.fillStyle = 'rgba(40,30,15,.32)'; c.beginPath(); c.ellipse(BOARD.x + 4, BOARD.y, w * 0.56, 7, 0, 0, 7); c.fill();
    [x + 6, x + w - 16].forEach(function (px) { plank(c, px, top + 10, 10, 118, '#b98a54', '#7e5a34', r, true); });
    plank(c, x - 4, top, w + 8, 24, '#d8a866', '#a3733e', r, false); plank(c, x - 4, top + 24, w + 8, h, '#c08c52', '#85592e', r, false);
    c.fillStyle = INK; c.font = '800 14px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('You are here', BOARD.x, top + 12.5);
    // the map itself, in the same places as on the real one
    var mx = x + 3, my = top + 29, mw = w - 6, mh = h - 10, at = function (u, v) { return [mx + u * mw, my + v * mh]; };
    c.save(); c.beginPath(); c.rect(mx, my, mw, mh); c.clip(); c.fillStyle = '#a9d672'; c.fillRect(mx, my, mw, mh);
    var pond = at(0.22, 0.66), home = at(0.52, 0.34), gar = at(0.72, 0.34), mkt = at(0.76, 0.74);
    c.strokeStyle = '#ecd9a4'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(pond[0], pond[1]); c.lineTo(home[0], home[1] + 10); c.lineTo(mkt[0], mkt[1]); c.stroke();
    c.beginPath(); c.ellipse(pond[0], pond[1], 17, 11, -0.1, 0, 7); c.fillStyle = '#4fa8d0'; c.fill(); c.strokeStyle = '#b5673a'; c.lineWidth = 2; c.stroke();
    var hut = function (p, k, wall, roof) { c.fillStyle = wall; c.fillRect(p[0] - 8 * k, p[1] - 4 * k, 16 * k, 10 * k); c.beginPath(); c.moveTo(p[0] - 11 * k, p[1] - 4 * k); c.lineTo(p[0], p[1] - 13 * k); c.lineTo(p[0] + 11 * k, p[1] - 4 * k); c.closePath(); c.fillStyle = roof; c.fill(); };
    hut(home, 1, '#fbf0d4', '#d0503c'); hut(gar, 0.75, '#e2c08a', '#8a5a30');
    for (var i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#e0564a'; c.fillRect(mkt[0] - 14 + i * 7, mkt[1] - 2, 7, 7); } c.fillStyle = '#a3733e'; c.fillRect(mkt[0] - 14, mkt[1] + 5, 28, 6);
    c.restore(); c.strokeStyle = 'rgba(60,35,15,.6)'; c.lineWidth = 1.5; c.strokeRect(mx, my, mw, mh);
    // the red pin, on the market
    c.beginPath(); c.arc(mkt[0], mkt[1] - 17, 7, Math.PI * 0.85, Math.PI * 0.15); c.lineTo(mkt[0], mkt[1] - 2); c.closePath(); c.fillStyle = '#e02a2a'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(mkt[0], mkt[1] - 17, 2.4, 0, 7); c.fill();
  }
  function marketScene(c, t, nowS) {
    var s = cv.width / W, md = M.marketDay(S), lit = marketLit();
    LIGHTS = [];
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('market-back', marketBack), 0, 0); GLOWS = PLACE_CACHE['market-back'].glows; c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    if (LOOK && LOOK.fallen) groundLeaves(c);
    townTree(c, 196, 170, 10, t); townTree(c, 762, 176, 11, t);
    // When the lights come on the shoppers head home first, then Oulik and Cogi close their stalls and follow.
    // Kreos keeps his stall open until closing time, then walks off last.
    if (MKT.lit === null) { MKT.lit = lit; MKT.at = -99; }
    if (lit !== MKT.lit) { MKT.lit = lit; MKT.at = lit ? nowS : -99; }
    var nShop = md ? 3 : 2, vendorsAt = lit ? MKT.at + nShop * 1.4 + 2.5 : 0;
    function leaving(order, x, out) {   // where a stallholder is while leaving: null once gone
      var ce = order === 2 ? (CLOSE.at ? nowS - CLOSE.at : -1) : (lit ? nowS - vendorsAt : -1);
      if (prefs.reducedMotion && ce >= 0) ce = 99;
      if (ce < 0) return { x: x, pose: null };
      var e = ce - (order === 2 ? 0 : order * 1.4); if (e < 0) return { x: x, pose: null };
      if (e < 1.1) return { x: x, pose: { flip: out, wave: true } };
      var nx = x + out * (e - 1.1) * 130; return nx < -70 || nx > W + 70 ? null : { x: nx, pose: { flip: out, walk: t * 7 } };
    }
    var kr = leaving(2, STALLS[0].x + 104, -1), cg = leaving(1, STALLS[1].x + 104, 1), ou = leaving(0, STALLS[2].x + 104, 1);
    if (kr) drawKreos(c, kr.x, STALL_Y + 22, t, 1, kr.pose || { wave: (t % 11) < 1.3 }); else if (CLOSE.at) CLOSE.done = true;
    if (cg && !(FB && FB.id === 'cogi')) drawFriend(c, 'cogi', cg.x, STALL_Y + 26, t, 0.95, cg.pose || { flip: -1 });
    if (ou && !(FB && FB.id === 'oulik')) drawFriend(c, 'oulik', ou.x, STALL_Y + 22, t, 0.95, ou.pose || {});
    c.drawImage(placeLayer('market-front', function (cc) { marketFront(cc); }), 0, 0, W, H);
    var eggs = Math.min(8, Math.floor(S.inv.eggs)), leaves = Math.min(5, Math.floor(S.inv.leaves)), kx = STALLS[0].x, ky = STALL_Y - 6;
    if (eggs) { basket(c, kx + 46, ky, 46); for (var e = 0; e < eggs; e++) egg(c, kx + 30 + (e % 4) * 10, ky - 13 - Math.floor(e / 4) * 4); }
    for (var l = 0; l < leaves; l++) mulberryLeaf(c, kx + 130 + l * 12, ky - 2, 11, -0.3 + l * 0.15, mix('#4f9f40', AUTUMN[1], LOOK ? LOOK.leafTurn : 0), '#245a20');
    toyDisplay(c, STALLS[0].x + 104);
    // shoppers in the square; more of them on market day, and they head home after dark
    // shoppers browse the square: each strolls to a spot in front of a stall or across the square, stops to
    // look (sometimes waving), then moves on. More of them on market day. When the lights come on they head
    // home one by one from wherever they are: a wave goodbye, then a walk off the nearest side.
    var ids = ['kwaai', 'slim'], dt = Math.min(0.1, Math.max(0, nowS - (MKT.last || nowS))); MKT.last = nowS;   // Efikas is the market's DJ now, so isn't one of the shoppers
    stepToyFriend(nowS, dt, lit, md);
    var people = ids.map(function (id, i) {
      var P = SHOP[id] || (SHOP[id] = { x: [232, 560, 712][i], y: [470, 488, 462][i], tx: null, ty: null, wait: 1 + i * 1.5, dir: i ? -1 : 1, wave: false });
      if (!lit && !prefs.reducedMotion) {
        if (P.tx === null) {
          P.wait -= dt;
          if (P.wait <= 0) { var sp = SHOP_SPOTS[Math.floor(Math.random() * SHOP_SPOTS.length)]; P.tx = sp[0] + (Math.random() - 0.5) * 40; P.ty = sp[1] + (Math.random() - 0.5) * 16; }
        } else {
          var dx = P.tx - P.x, dy = P.ty - P.y, d = Math.hypot(dx, dy), st = 62 * dt;
          if (Math.abs(dx) > 1) P.dir = dx < 0 ? -1 : 1;
          if (d <= st) { P.x = P.tx; P.y = P.ty; P.tx = null; P.wait = 2 + Math.random() * 4; P.wave = Math.random() < 0.3; }
          else { P.x += dx / d * st; P.y += dy / d * st; }
        }
      }
      return { id: id, P: P, i: i };
    }).filter(function (o) { return !(FB && FB.id === o.id); }).concat(FB ? [{ toyFriend: true, P: FB }] : []).sort(function (a2, b2) { return a2.P.y - b2.P.y; });
    people.forEach(function (o) {
      var P = o.P;
      if (o.toyFriend) {
        drawFriend(c, P.id, P.x, P.y, t, 1, P.phase === 'in' || P.phase === 'out' ? { flip: P.dir, walk: t * 7 } : { flip: -1 });
        if (P.toy) c.drawImage(toyPix(P.toy), P.x + P.dir * 6 - 34, P.y - 58, 68, 44);   // carrying the new toy home
        return;
      }
      if (!lit) return drawFriend(c, o.id, P.x, P.y, t, 1, P.tx !== null ? { flip: P.dir, walk: t * 7 } : { flip: P.dir, wave: P.wave && (t + o.i * 3) % 6 < 1.2 });
      var e = prefs.reducedMotion ? 99 : nowS - MKT.at - o.i * 1.4, out = P.x < 400 ? -1 : 1;
      if (e < 0) return drawFriend(c, o.id, P.x, P.y, t, 1, { flip: P.dir });
      if (e < 1.1) return drawFriend(c, o.id, P.x, P.y, t, 1, { flip: out, wave: true });   // bye!
      var x = P.x + out * (e - 1.1) * 130; if (x < -70 || x > W + 70) return;
      drawFriend(c, o.id, x, P.y, t, 1, { flip: out, walk: t * 7 });
    });
    djBooth(c, t, !lit && !(FB && FB.id === 'efikas'));
    stringLights(c, t, lit);
    POSTS.forEach(function (p) { lanternPost(c, p[0], p[1], lit); });
    c.drawImage(placeLayer('market-board', function (cc) { mapBoard(cc); }), 0, 0, W, H);
    if (md) {
      c.save(); c.translate(471, 140); c.rotate(-0.04);
      c.beginPath(); c.moveTo(-58, 0); c.lineTo(58, 0); c.lineTo(50, 9); c.lineTo(58, 18); c.lineTo(-58, 18); c.lineTo(-50, 9); c.closePath(); c.fillStyle = lin(c, 0, 0, 0, 18, '#a77bff', '#6b34d9'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
      c.fillStyle = '#fff'; c.font = '900 11px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MARKET DAY!', 0, 9.5); c.restore();
    }
    if (lit) {   // closing time sign on Kreos's counter
      var h = M.marketHours(S); c.save(); c.translate(kx + 168, ky - 22); plank(c, -34, -10, 68, 20, '#fbf0d4', '#e2cc9c', rng(3), false);
      c.fillStyle = INK; c.font = '800 9px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Open till ' + M.timeLabel(h.close), 0, 0.5); c.restore();
    }
  }

  // --- Kreos's house: one open room, kitchen on the left, dining in the middle, living room on the right.
  // It starts plain and fills up as he decorates.
  // The living room is laid out left to right as: garage door, kitchen, front door, window and bookshelf, and then the
  // whole picture is flipped, so on screen the kitchen and the garage door are on the right. Every position in the room's
  // code (furniture, Kreos, taps) is in the unflipped layout; roomX() turns a place on screen into one in the layout.
  var DOOR_DX = 112, KITCHEN_DX = 106;
  function roomX(x) { return placeOf() === 'home' && !isNight(S.time || 0) ? W - x : x; }
  var HW = { x: 590, y: 44, w: 150, h: 150 };   // the living-room window (on the wall, before ROOM_DY)
  var ROOM_DY = 48;   // how far the wall's furniture sits below where it was first drawn
  function roomBack(c) {
    var P = S.house.placed, warm = P.painting || P.curtains, r = rng(83);
    var FY = 300; roomShell(c, warm, true);
    c.save(); c.translate(0, ROOM_DY);   // everything on the back wall sits on the new, lower floor line
    var wx = HW.x, wy = HW.y, ww = HW.w, wh = HW.h;
    c.fillStyle = 'rgba(80,55,25,.18)'; c.fillRect(wx + 6, wy + 8, ww + 10, wh + 10);
    c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip(); outside(c, wx, wy, ww, wh); c.restore();
    var r2 = rng(85); plank(c, wx - 10, wy - 10, ww + 20, 10, '#f3ead8', '#d4c3a2', r2, false); plank(c, wx - 10, wy + wh, ww + 20, 10, '#f3ead8', '#d4c3a2', r2, false);
    plank(c, wx - 10, wy, 10, wh, '#f3ead8', '#d4c3a2', r2, true); plank(c, wx + ww, wy, 10, wh, '#f3ead8', '#d4c3a2', r2, true);
    plank(c, wx + ww / 2 - 3, wy, 6, wh, '#f3ead8', '#d4c3a2', r2, true); plank(c, wx, wy + wh / 2 - 3, ww, 6, '#f3ead8', '#d4c3a2', r2, false);
    plank(c, wx - 18, wy + wh + 8, ww + 36, 9, '#e2d2b2', '#b9a27a', r2, false);
    c.save(); c.translate(KITCHEN_DX, 0); kitchen(c, r); c.restore(); garageDoor(c);
    // the front door: painted panels in a trimmed frame, a glass window up top, brass knob and kick plate
    c.save(); c.translate(DOOR_DX, 0); frontDoor(c, r); c.restore();
    if (P.painting) {
      c.save(); c.translate(310, 24); c.scale(0.75, 0.75);
      c.fillStyle = 'rgba(60,40,15,.25)'; c.fillRect(214, 66, 120, 86);
      var pg = c.createLinearGradient(208, 58, 328, 146); pg.addColorStop(0, '#e9c06a'); pg.addColorStop(1, '#a8742a'); c.fillStyle = pg; c.fillRect(208, 58, 120, 86); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.strokeRect(208, 58, 120, 86);
      c.save(); c.beginPath(); c.rect(218, 68, 100, 66); c.clip(); c.fillStyle = lin(c, 0, 68, 0, 100, '#bfe6f6', '#e8f6fb'); c.fillRect(218, 68, 100, 66);
      c.fillStyle = '#7cc64a'; c.fillRect(218, 98, 100, 40); c.fillStyle = '#e3cf98'; c.beginPath(); c.ellipse(268, 116, 40, 13, 0, 0, 7); c.fill();
      c.fillStyle = lin(c, 0, 104, 0, 128, '#16749e', '#79d6ef'); c.beginPath(); c.ellipse(268, 116, 35, 10, 0, 0, 7); c.fill();
      c.fillStyle = '#3f8c35'; c.beginPath(); c.arc(234, 92, 10, 0, 7); c.arc(242, 88, 8, 0, 7); c.fill(); c.fillStyle = '#6b4a26'; c.fillRect(236, 96, 3, 8);
      c.fillStyle = '#d9463a'; c.fillRect(296, 94, 12, 9); c.beginPath(); c.moveTo(294, 94); c.lineTo(302, 87); c.lineTo(310, 94); c.fill(); c.restore();
      c.restore();
    }
    if (P.curtains) {
      c.strokeStyle = '#6b4a26'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(wx - 34, wy - 18); c.lineTo(wx + ww + 34, wy - 18); c.stroke();
      [[wx - 34, 1], [wx + ww + 34, -1]].forEach(function (cu) {
        var x0 = cu[0], s = cu[1];
        for (var f = 0; f < 5; f++) { var fx0 = x0 + s * f * 11, fx1 = fx0 + s * 11; c.beginPath(); c.moveTo(fx0, wy - 18); c.lineTo(fx1, wy - 18); c.quadraticCurveTo(fx1 - s * 6, wy + 90, fx1 + s * 2, wy + wh + 24); c.lineTo(fx0 + s * 2, wy + wh + 24); c.quadraticCurveTo(fx0 - s * 4, wy + 90, fx0, wy - 18); c.closePath();
          c.fillStyle = lin(c, Math.min(fx0, fx1), 0, Math.max(fx0, fx1), 0, f % 2 ? '#e0564a' : '#c8423a', f % 2 ? '#b0302a' : '#9c2a24'); c.fill(); }
        c.fillStyle = '#ffd27a'; c.fillRect(Math.min(x0, x0 + s * 55), wy + 84, 55, 6);
      });
    }
    c.restore();
    c.save(); c.translate(DOOR_DX, 0); doormat(c); c.restore();
    if (P.rug) {
      c.fillStyle = 'rgba(60,35,15,.22)'; c.beginPath(); c.ellipse(634, 462, 160, 56, 0, 0, 7); c.fill();
      ['#b8452a', '#f2b45a', '#e0703c', '#d9c08a', '#b8452a', '#f2b45a', '#e0703c'].forEach(function (col, k) {
        var f = 1 - k * 0.13; c.beginPath(); c.ellipse(630, 456, 156 * f, 52 * f, 0, 0, 7); c.fillStyle = col; c.fill();
        c.strokeStyle = 'rgba(90,40,15,.35)'; c.lineWidth = 0.8; c.setLineDash([3, 3]); c.stroke(); c.setLineDash([]);
      });
    }
  }
  // the view out of the window: sky, the yard in the season's colours, a mulberry and the weather
  function outside(c, x, y, w, h) {
    var w8 = LOOK ? LOOK.w : { summer: 0, fall: 0, winter: 0 }, sn = LOOK ? LOOK.snow : 0, cover = LOOK ? LOOK.leafCover : 1, turn = LOOK ? LOOK.leafTurn : 0;
    c.fillStyle = lin(c, 0, y, 0, y + h * 0.7, w8.winter > 0.5 ? '#c9dbe8' : '#8fd0f0', '#e8f6fb'); c.fillRect(x, y, w, h);
    var gcol = mix(mix(mix('#7cc64a', '#a8c44a', w8.summer), '#b8a24a', w8.fall), '#f4f8fc', Math.min(1, sn * 1.4));
    c.fillStyle = mix(gcol, '#7aa0b8', 0.25); c.beginPath(); c.ellipse(x + w * 0.3, y + h * 0.72, w * 0.7, h * 0.22, 0, 0, 7); c.fill();
    c.fillStyle = gcol; c.fillRect(x, y + h * 0.74, w, h);
    var tx = x + w * 0.68, ty = y + h * 0.78;
    c.fillStyle = '#6b4a26'; c.fillRect(tx - 3, ty - 40, 6, 42);
    if (cover > 0.1) { c.globalAlpha = Math.min(1, cover * 1.3); [[0, -60, 26], [-18, -48, 18], [18, -50, 19], [0, -42, 20]].forEach(function (p, i) { c.fillStyle = mix(i % 2 ? '#3f8c35' : '#56a944', AUTUMN[i % 4], turn); c.beginPath(); c.arc(tx + p[0], ty + p[1], p[2], 0, 7); c.fill(); }); c.globalAlpha = 1; }
    if (cover < 0.6) { c.strokeStyle = '#6b4a2a'; c.lineWidth = 2; [[-22, -70], [20, -74], [0, -84], [-30, -50], [28, -54]].forEach(function (b) { c.beginPath(); c.moveTo(tx, ty - 38); c.quadraticCurveTo(tx + b[0] * 0.3, ty - 60, tx + b[0], ty + b[1]); c.stroke(); }); }
    if (sn > 0.3) { c.fillStyle = 'rgba(250,252,255,.9)'; c.beginPath(); c.ellipse(tx, ty - 84, 10, 3, 0, 0, 7); c.fill(); }
    if (isNight(S.time || 0)) {   // after dark: a night sky and a few stars
      c.fillStyle = 'rgba(14,22,60,.78)'; c.fillRect(x, y, w, h);
      var st = rng(7); c.fillStyle = 'rgba(255,255,230,.85)'; for (var k = 0; k < 10; k++) { c.beginPath(); c.arc(x + st() * w, y + st() * h * 0.6, 0.9 + st() * 0.8, 0, 7); c.fill(); }
    }
  }
  function roomFront(c, t) {
    var P = S.house.placed, rep = M.openRepairs(S).map(function (r) { return r.id; }), r = rng(87);
    c.save(); c.translate(0, ROOM_DY);
    if (rep.indexOf('pipe') >= 0) {
      c.save(); c.translate(DOOR_DX, 0);
      c.strokeStyle = '#8fa6b6'; c.lineWidth = 9; c.beginPath(); c.moveTo(244, 0); c.lineTo(244, 240); c.stroke(); c.strokeStyle = '#c9dce8'; c.lineWidth = 3; c.beginPath(); c.moveTo(242, 0); c.lineTo(242, 240); c.stroke();
      c.fillStyle = 'rgba(235,246,252,.95)'; [[244, 120, 8], [244, 132, 6]].forEach(function (f) { c.beginPath(); c.ellipse(f[0], f[1], f[2], f[2] * 1.4, 0, 0, 7); c.fill(); });
      c.fillStyle = 'rgba(220,238,250,.95)'; [[238, 140, 10], [246, 142, 14], [252, 139, 7]].forEach(function (k) { c.beginPath(); c.moveTo(k[0] - 2, k[1]); c.lineTo(k[0] + 2, k[1]); c.lineTo(k[0], k[1] + k[2]); c.closePath(); c.fill(); });
      c.restore();
    }
    if (rep.indexOf('screen') >= 0) {
      c.save(); c.translate(DOOR_DX, 0);
      c.fillStyle = 'rgba(60,40,20,.55)'; c.beginPath(); c.moveTo(286, 104); c.lineTo(302, 112); c.lineTo(294, 128); c.lineTo(282, 120); c.closePath(); c.fill();
      var fx = 310 + Math.sin(t * 3) * 22, fy = 190 + Math.cos(t * 4.4) * 16; c.fillStyle = '#1c1c1c'; c.beginPath(); c.arc(fx, fy, 1.8, 0, 7); c.fill();
      c.restore();
    }
    if (rep.indexOf('gutter') >= 0) {
      c.save(); c.translate(50, 0);
      [[556, 46], [576, 44], [606, 47], [646, 45], [672, 46]].forEach(function (p, i) { mulberryLeaf(c, p[0], p[1] + 6, 9, 2.6 + i, AUTUMN[i % 4], 'rgba(90,40,10,.35)'); });
      var dp = (t * 0.6) % 1; c.fillStyle = 'rgba(120,170,200,.8)'; c.beginPath(); c.ellipse(620, 50 + dp * 130, 1.6, 3, 0, 0, 7); c.fill();
      c.restore();
    }
    c.restore();
    // the furniture and Kreos, drawn back to front by where they stand on the floor, so Kreos can walk
    // behind the table and the armchair as well as in front of them
    var items = [];
    if (P.shelf) items.push({ y: 330, d: function () { bookshelf(c, 676, 330); } });   // stands out on the floor, in front of the curtain
    if (P.plant) items.push({ y: 341, d: function () { plantPot(c, 512, 340, 1.0, t); } });
    if (P.records) items.push({ y: RECP.y, d: function () { homeRecordPlayer(c, t); } });
    if (P.lamp) items.push({ y: 404, d: function () { c.fillStyle = 'rgba(40,25,10,.25)'; c.beginPath(); c.ellipse(752, 404, 22, 5, 0, 0, 7); c.fill(); lampShape(c, 750, 402, 130, isNight(S.time || 0)); } });
    if (rep.indexOf('roof') >= 0) items.push({ y: 406, d: function () {
      var dr = (t * 0.8) % 1; c.fillStyle = 'rgba(80,140,190,.25)'; c.beginPath(); c.ellipse(476, 2, 22, 6, 0, 0, 7); c.fill();
      c.fillStyle = '#5aa7d8'; c.beginPath(); c.ellipse(476, 6 + dr * 368, 2.2, 3.6, 0, 0, 7); c.fill();
      barrel(c, 458, 380, 36, 26, r);
    } });
    items.push({ y: 460, d: function () { diningTable(c); } });
    if (!(READING && P.chair)) items.push({ y: HK.y, d: function () { homeKreos(c, t); } });   // reading in the armchair, he's drawn with the chair
    if (P.chair) items.push({ y: 456, d: function () {
      var ax = 556, ay = 326;
      c.fillStyle = 'rgba(40,25,10,.3)'; c.beginPath(); c.ellipse(ax + 72, ay + 128, 86, 12, 0, 0, 7); c.fill();
      var soft = function (x, y, w, h, rr, a, b) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, rr); else c.rect(x, y, w, h); c.fillStyle = rad(c, x + w * 0.5, y + h * 0.45, Math.max(w, h) * 0.75, a, b); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke(); };
      soft(ax + 14, ay, 116, 84, 22, '#58cdb4', '#24806c');
      if (READING) drawKreos(c, ax + 72, ay + 96, t, 1.0, {});   // settled into the chair; the seat cushion hides his legs
      soft(ax + 12, ay + 70, 120, 40, 14, '#4cc2a8', '#24806c');
      soft(ax - 4, ay + 46, 30, 76, 13, '#4cc2a8', '#1f6e5c'); soft(ax + 118, ay + 46, 30, 76, 13, '#3fb59a', '#1a6252');
      c.fillStyle = '#5a3a1e'; [[ax + 6, ay + 120], [ax + 134, ay + 120]].forEach(function (l) { c.fillRect(l[0], l[1], 6, 10); });
      if (READING) openBook(c, ax + 72, ay + 62, 1);
    } });
    items.sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { o.d(); });
  }
  // rain or snow falling outside, seen through a window or the garage door
  var KW_WIN = { x: 156, y: 78, w: 70, h: 70 };   // the little window over the kitchen sink (see kitchen)
  function weatherOut(c, t, x, y, w, h) {
    var wx = M.weather(S); if (!wx || prefs.reducedMotion || (wx.id !== 'rain' && wx.id !== 'snow') || isNight(S.time || 0)) return;
    var rain = wx.id === 'rain', n = Math.max(12, Math.min(60, Math.round(w * h / 750)));
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1; c.fillStyle = '#fff';
    for (var i = 0; i < n; i++) {
      var px = x + (i * 37 + t * (rain ? 20 : 8)) % w, py = y + (i * 53 + t * (rain ? 300 : 26)) % (h + 10) - 10;
      c.beginPath(); if (rain) { c.moveTo(px, py); c.lineTo(px - 3, py + 10); c.stroke(); } else { c.arc(px + Math.sin(t + i) * 3, py, 1.8, 0, 7); c.fill(); }
    }
    c.restore();
  }
  function homeScene(c, t, nowS) {
    var s = cv.width / W, night = isNight(S.time || 0), P = S.house.placed;
    LIGHTS = []; GLOWS = [];
    if (night) {   // bedtime: Kreos is tucked up in bed
      if (HK.phase !== 'idle' || HK.x !== HSPOT[0]) hkReset();
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('bedroom', bedroomBack), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
      LIGHTS.push([560 + 33, 44 + ROOM_DY + 32, 46, 0.6 * (1 - Math.cos(moonPhase() * Math.PI * 2)) / 2 + 0.1]);   // moonlight in the window
      if (S.fantasy.egg) dragonEgg(c, EGGAT[0], EGGAT[1], t);
      nightstand(c); bed(c); drawKreos(c, 384, 352, t, 1.05, { sleep: true }); quilt(c); zzz(c, { x: 408, y: 334, k: 1.05 }, nowS);   // rising from his head on the pillow
      return;
    }
    hkStep();
    c.setTransform(1, 0, 0, 1, 0, 0); var layer = placeLayer('home', roomBack); c.setTransform(-1, 0, 0, 1, cv.width, 0); c.drawImage(layer, 0, 0); c.setTransform(-s, 0, 0, s, cv.width, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    weatherOut(c, t, HW.x, HW.y + ROOM_DY, HW.w, HW.h); weatherOut(c, t, KW_WIN.x + KITCHEN_DX, KW_WIN.y + ROOM_DY, KW_WIN.w, KW_WIN.h);
    roomFront(c, t);
    if (night) { var kx = 640, ky = 474, kk = 1.1; /* asleep on the rug */ drawKreos(c, kx, ky, t, kk, { sleep: true }); zzz(c, { x: kx, y: ky, k: kk }, nowS); }
    if (P.lamp && night) LIGHTS.push([750, 290, 300, 0.9]);
  }
  // ---------- the garage: full of junk at first, then a toy workshop (design sections 8 and 49) ----------
  // Back wall, left to right: the door to the house, the toy shelf, the pegboard over the workbench, and the big door to
  // the yard. Before the workshop opens there is only junk. Junk is cleared like the litter at the pond:
  // tap a piece (or use the button) and Kreos walks over, picks it up and carries it out of the door.
  // The shelves, pegboard and workbench are drawn as if they started at the left wall and then moved over by GDX,
  // to leave room for the door to the house.
  var GDX = 106, HDOOR = [64, 352], GDOOR = { x: 584, y: 78, w: 184, h: 222 }, GSTAND = [292 + GDX, 378], GOUT = [676, 352], GYARD = [[676, 304], [692, 288], [830, 286]], WEB_S = 1.8, GBOX = [24, 346, W - 24, H - 12];
  var GQ = [], GJ = null;   // jobs waiting, and the one Kreos is doing: { name, args, stage: 'go' | 'work' | 'carry' | 'back' | 'bring' }
  var GARAGE_DOING = { cleanJunk: 'Clearing out the junk', fixGarage: 'Building the workbench', makeToy: 'Building the toy', bringIn: 'Bringing in the workshop' };
  function garageStop() { var was = GJ; GQ = []; GJ = null; if (was) { hkReset(); if (was.boombox) BOOMNEXT = !!was.find; if (was.find) showFind(was.find); else if (was.boombox) showBoombox(); } }
  var BOOMNEXT = false;   // a treasure and the boombox turned up together: the boombox's moment follows the treasure's
  function garageBusy(name, arg) { return (GJ ? [GJ] : []).concat(GQ).some(function (j) { return j.name === name && (arg === undefined || j.args[0] === arg); }); }
  function garageDo(name, args) {
    var r = probe.apply(null, [name].concat(args || [])); if (!r.ok) return toast(r.msg);
    if (garageBusy(name, name === 'cleanJunk' ? args[0] : undefined)) return toast('Kreos is already on it.');
    if (name === 'fixGarage' || name === 'bringIn') {   // pay once, then every piece that's left is fetched in turn
      if (name === 'fixGarage') doAct(name, args, true);
      for (var n = S.house.setup; n < M.SETUP.length; n++) if (prefs.reducedMotion) doAct('bringIn', [n], true); else GQ.push({ name: 'bringIn', args: [n], stage: 'go' });
      return render();
    }
    if (prefs.reducedMotion) return doAct(name, args, true);
    GQ.push({ name: name, args: args || [], stage: 'go' });
    toast(GARAGE_DOING[name] + '…' + (GJ || GQ.length > 1 ? ' (next in line)' : '')); render();
  }
  function garageStep() {
    if (GJ || !GQ.length || !$('dialog').hidden || SLEEP.start || isNight(S.time || 0) || (HK.phase !== 'idle' && !HK.free)) return;
    var j = GJ = GQ.shift(), J = j.name === 'cleanJunk' ? M.JUNK[j.args[0]] : null;
    var mine = function (f) { return function () { if (GJ === j) f(); }; };   // a job that was called off does nothing more
    var walk = function (to, then) { hkGo(findPath([HK.x, HK.y], to, garageObstacles(), GBOX), mine(then)); };
    var end = function () { GJ = null; HK.free = false; render(); };
    // the work is done and counted; anything new (a treasure, a toy) is carried to its place before it shows there
    var finish = function (then) {
      j.stage = 'back'; doAct(j.name, j.args, true);
      if (j.name === 'makeToy' && S.toys.length) j.toy = S.toys[S.toys.length - 1];
      then();
    };
    var settle = function () {
      if (j.find) return walk([114 + GDX, 360], function () { var f = j.find; end(); if (j.boombox) BOOMNEXT = true; showFind(f); });
      if (j.boombox) { end(); return showBoombox(); }
      if (j.toy) return walk([116 + GDX, 364], end);
      end();
    };
    HK.free = false;
    if (j.name === 'bringIn') {
      var id = M.SETUP[j.args[0]].id, K = KIT[id], put = function () { j.stage = 'bring'; walk(K.at, function () { hkPause(0.8, mine(function () { finish(end); HK.box = id === 'jars'; })); }); };   // the empty box goes out on the next trip
      if (id === 'toolbox') return walk([222, 352], function () { hkPause(0.5, mine(put)); });   // it's already indoors, by the wall
      return walk(GOUT, function () { hkGo(GYARD, mine(function () { HK.box = false; hkPause(0.4, mine(function () { j.stage = 'bring'; hkGo([GYARD[1], GYARD[0], GOUT], mine(put)); })); })); });
    }
    walk(J ? [J.x + (J.x < 400 ? 26 : -26), Math.max(GBOX[1] + 2, J.y + 4)] : GSTAND, function () {
      j.stage = 'work'; j.at = performance.now() / 1000; HK.dir = J ? (J.x >= HK.x ? 1 : -1) : 1;
      hkPause(J ? (J.sweep ? WEB_S : 0.5) : 2.6, mine(function () {
        if (!J || J.sweep) return finish(settle);
        j.stage = 'carry';
        if (J.kind === 'toolbox') return walk([222, 352], function () { finish(settle); });   // kept: set down by the wall
        // out of the big door, round the corner and out of sight, then back empty-handed
        walk(GOUT, function () { hkGo(GYARD, mine(function () { hkPause(0.4, mine(function () { finish(function () { hkGo([GYARD[1], GYARD[0], GOUT], mine(settle)); }); })); })); });
      }));
    });
  }
  function garageObstacles() { return (inPlace('bench') ? [{ r: [222 + GDX, 300, 474 + GDX, 358] }] : []).concat(inPlace('paint1') ? [{ r: [24 + GDX, 300, (inPlace('paint2') ? 182 : 106) + GDX, 350] }] : []); }
  function junkHidden(i) { return S.house.junk[i] || (GJ && GJ.name === 'cleanJunk' && GJ.args[0] === i && GJ.stage === 'carry'); }
  function junkAt(x, y) {
    if (placeOf() !== 'garage' || S.house.workshop) return -1;
    var best = -1, bd = 1; M.JUNK.forEach(function (J, i) { if (junkHidden(i)) return; var d = Math.hypot((x - J.x) / 44, (y - (J.y - (J.sweep ? 0 : 16))) / 36); if (d < bd) { bd = d; best = i; } }); return best;
  }
  function onGarageDoor(x, y) { return placeOf() === 'garage' && x > GDOOR.x && x < GDOOR.x + GDOOR.w && y > GDOOR.y && y < GDOOR.y + GDOOR.h; }
  function onHouseDoor(x, y) { return placeOf() === 'garage' && x > 12 && x < 114 && y > 100 && y < 300; }
  function onFind(x, y) { return placeOf() === 'garage' && !!S.house.find && Math.abs(x - 114 - GDX) < 32 && y > SHELF_Y - 50 && y < SHELF_Y + 8; }
  var FINDTAP = -99;
  // the boombox sits where the box of wrapping paper was; it shows as soon as Kreos lifts the box off it
  var BOOM = { x: 742, y: 490 };
  function boomboxOut() { return M.hasBoombox(S) || M.JUNK.some(function (J, i) { return J.boombox && junkHidden(i); }); }
  function onBoombox(x, y) { return placeOf() === 'garage' && M.hasBoombox(S) && Math.abs(x - BOOM.x) < 50 && y > BOOM.y - 76 && y < BOOM.y + 8; }
  function showBoombox() {
    var cv2 = document.createElement('canvas'); cv2.width = 288; cv2.height = 216; var c = cv2.getContext('2d'); c.scale(2, 2); c.lineJoin = 'round'; c.lineCap = 'round';
    var g = c.createRadialGradient(72, 56, 4, 72, 56, 64); g.addColorStop(0, '#fff3b8'); g.addColorStop(1, 'rgba(255,220,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 144, 108);
    boombox(c, 72, 100, 1.2, 0, false);
    dialog('An old-school boombox!', 'It was under the box of wrapping paper. Kreos pressed play, and it still works! Tap the boombox any time to change the music in the garage.', [{ label: 'Pick a song', go: true, run: function () { setTimeout(useBoombox, 0); } }, { label: 'Later' }], cv2.toDataURL());
  }
  function useBoombox() {
    if (placeOf() !== 'garage' || !M.hasBoombox(S)) return;
    if (GJ || GQ.length || (HK.phase !== 'idle' && !HK.free)) return toast('Kreos is busy. Tap again in a moment.');
    HK.free = true; hkGo(findPath([HK.x, HK.y], [BOOM.x - 62, BOOM.y + 6], garageObstacles(), GBOX), function () { HK.free = false; HK.dir = 1; songPicker('The boombox', 'Kreos pops in a tape. Which song?'); });
  }
  function garageTap(x, y) {
    var i = junkAt(x, y); if (i >= 0) return doAct('cleanJunk', [i, Math.random()]);
    if (onBoombox(x, y)) return useBoombox();
    if (onFind(x, y)) { FINDTAP = performance.now() / 1000; return toast(M.FINDS[S.house.find].tap); }
    if (onHouseDoor(x, y)) {
      if (GJ || GQ.length) return toast('Kreos is busy. Tap again in a moment.');
      HK.free = true; return hkGo(findPath([HK.x, HK.y], HDOOR, garageObstacles(), GBOX), function () { HK.free = false; goTo('home'); });
    }
    if (onGarageDoor(x, y)) return GJ ? toast('Kreos is busy. Tap again in a moment.') : toggleMap(true);
    hkWalk(x, y);
  }
  // the treasure's own moment: a picture and a few words
  function showFind(id) {
    var F = M.FINDS[id], cv2 = document.createElement('canvas'); cv2.width = 288; cv2.height = 216; var c = cv2.getContext('2d'); c.scale(2, 2); c.lineJoin = 'round'; c.lineCap = 'round';
    var g = c.createRadialGradient(72, 56, 4, 72, 56, 64); g.addColorStop(0, '#fff3b8'); g.addColorStop(1, 'rgba(255,220,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 144, 108);
    drawFind(c, id, 72, 92, 1.75, 0.6);
    dialog('Kreos found something!', F.name + '. ' + F.text + ' It’s on top of the garage shelves now. Tap it any time.', [{ label: 'Wow!', go: true, run: function () { if (BOOMNEXT) { BOOMNEXT = false; setTimeout(showBoombox, 0); } } }], cv2.toDataURL());
  }
  function findCard() { var F = S.house.find ? M.FINDS[S.house.find] : null; return F ? '<div class="card" id="sec-find"><h3>Found in the garage</h3><p><b>' + esc(F.name) + '.</b> ' + esc(F.text) + '</p></div>' : ''; }
  function garagePanel() {
    if (!M.townOpen(S)) return lockedCard('The garage');
    var left = M.junkLeft(S), h = '';
    if (left) {
      var next = M.JUNK.map(function (J, i) { return i; }).filter(function (i) { return !S.house.junk[i] && !garageBusy('cleanJunk', i); });
      h += '<div class="card" id="sec-garage"><h3>Clear out the garage <small>' + left + ' left</small></h3><p>Tap the junk to pick it up. Old boards are building materials, and cans and bottles recycle for a coin. Check the boxes and the shelf: there might be something good!</p><div class="row">' +
        (next.length ? btn('Clear the next piece', 'cleanJunk', [next[0]], 'go') : '<p>Kreos is on it…</p>') + '</div></div>';
    }
    return h + workshopCards() + (S.house.workshop ? '' : findCard()) + '<div class="row links">' + (M.hasBoombox(S) ? '<button class="btn" data-music="boombox">Change the music</button>' : '') + '<button class="btn" data-go="home">Go to the house</button></div>';
  }

  // one piece of junk, standing on (x, y); i keeps two of a kind from looking the same
  function drawJunk(c, kind, x, y, i, k, t) {
    var r = rng(700 + i * 13); c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth = 1; c.strokeStyle = SOFT;
    var shadow = function (w) { c.fillStyle = 'rgba(30,25,20,.3)'; c.beginPath(); c.ellipse(2, 1, w, w * 0.2, 0, 0, 7); c.fill(); };
    if (kind === 'planks') {
      shadow(44); [[-40, -8, -0.05], [-36, -15, 0.04], [-42, -22, -0.09]].forEach(function (b, n) { c.save(); c.translate(b[0], b[1]); c.rotate(b[2]); plank(c, 0, 0, 80 - n * 6, 8, ['#c79a62', '#b98a54', '#d3a870'][n], '#86603a', r, false); c.fillStyle = '#5c5f66'; c.beginPath(); c.arc(6, 4, 1.2, 0, 7); c.arc(70 - n * 6, 4, 1.2, 0, 7); c.fill(); c.restore(); });
    } else if (kind === 'box') {
      shadow(32); c.beginPath(); c.moveTo(24, -36); c.lineTo(34, -42); c.lineTo(34, -8); c.lineTo(24, 0); c.closePath(); c.fillStyle = '#a5794a'; c.fill(); c.stroke();
      c.beginPath(); c.rect(-28, -36, 52, 36); c.fillStyle = lin(c, -28, -36, 24, 0, '#dcb27c', '#bd8d57'); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-28, -36); c.lineTo(-18, -42); c.lineTo(34, -42); c.lineTo(24, -36); c.closePath(); c.fillStyle = '#6b4a2a'; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-28, -36); c.lineTo(-40, -47); c.lineTo(12, -48); c.lineTo(24, -36); c.closePath(); c.fillStyle = '#e6c08c'; c.fill(); c.stroke();
      c.fillStyle = 'rgba(240,225,190,.75)'; c.fillRect(-7, -36, 9, 36); if (i % 2) { c.fillStyle = 'rgba(90,60,30,.25)'; c.beginPath(); c.ellipse(-14, -3, 13, 5, 0, 0, 7); c.fill(); }
    } else if (kind === 'chair') {
      shadow(30); c.rotate(-0.12); var leg = function (a, b, d, e) { c.strokeStyle = SOFT; c.lineWidth = 7; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); c.strokeStyle = '#a8703c'; c.lineWidth = 5; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };
      leg(-18, -26, -20, 0); leg(16, -26, 18, -6); leg(-18, -28, -24, -68); leg(14, -30, 10, -70); leg(-23, -62, 10, -64); leg(-21, -46, 12, -48);
      c.lineWidth = 1; c.strokeStyle = SOFT; c.beginPath(); c.moveTo(-26, -24); c.lineTo(20, -24); c.lineTo(26, -32); c.lineTo(-18, -32); c.closePath(); c.fillStyle = '#c48a50'; c.fill(); c.stroke(); c.save(); c.translate(30, -2); c.rotate(0.3); c.fillStyle = '#a8703c'; c.fillRect(-14, -5, 30, 5); c.restore();
    } else if (kind === 'cans') {
      shadow(30); [[-18, 0, '#4f8fe0'], [10, 0, '#e0564a'], [-4, -22, '#ffd84a']].forEach(function (p) {
        c.beginPath(); c.rect(p[0] - 12, p[1] - 22, 24, 21); c.fillStyle = lin(c, p[0] - 12, 0, p[0] + 12, 0, '#d7dce0', '#8d959c'); c.fill(); c.stroke(); c.fillStyle = p[2]; c.fillRect(p[0] - 11, p[1] - 16, 22, 10); c.fillRect(p[0] - 6, p[1] - 7, 3, 5);
        c.beginPath(); c.ellipse(p[0], p[1] - 22, 12, 3.6, 0, 0, 7); c.fillStyle = mix(p[2], '#ffffff', 0.25); c.fill(); c.stroke(); });
    } else if (kind === 'tire') {
      shadow(34); c.beginPath(); c.ellipse(0, -13, 34, 15, 0, 0, 7); c.fillStyle = '#2c2f33'; c.fill(); c.beginPath(); c.rect(-34, -22, 68, 9); c.fill(); c.beginPath(); c.ellipse(0, -22, 34, 15, 0, 0, 7); c.fillStyle = '#3d4147'; c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, -22, 18, 7.5, 0, 0, 7); c.fillStyle = '#17181a'; c.fill(); c.strokeStyle = '#5c6169'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -22, 26, 11, 0, 0, 7); c.stroke();
    } else if (kind === 'papers') {
      shadow(28); for (var n = 0; n < 7; n++) { c.save(); c.translate((r() - 0.5) * 6, -4 - n * 4); c.rotate((r() - 0.5) * 0.08); c.fillStyle = n % 2 ? '#e6e0d0' : '#f4f0e4'; c.fillRect(-25, -4, 50, 5); c.strokeStyle = 'rgba(90,80,60,.45)'; c.lineWidth = 0.7; c.strokeRect(-25, -4, 50, 5); c.restore(); }
      c.strokeStyle = 'rgba(80,80,80,.6)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-18, -35); c.lineTo(12, -35); c.stroke(); c.save(); c.translate(34, -3); c.rotate(0.35); c.fillStyle = '#efeadb'; c.fillRect(-12, -5, 26, 7); c.restore();
    } else if (kind === 'toolbox') { shadow(34); toolbox(c, 0, 0); }
    else if (kind === 'clutter') {   // an old lantern leaning on a few books
      shadow(30); [['#7a4a3a', 34, 8], ['#4a6a7a', 30, 7], ['#8a7a3a', 32, 7]].forEach(function (b, n) { var by = -n * 8 - b[2]; c.beginPath(); c.rect(-30 + n * 2, by, b[1], b[2]); c.fillStyle = b[0]; c.fill(); c.stroke(); c.fillStyle = '#e8dfc8'; c.fillRect(-29 + n * 2 + b[1] - 3, by + 1.5, 2, b[2] - 3); });
      c.beginPath(); c.rect(10, -6, 24, 6); c.fillStyle = '#5c6268'; c.fill(); c.stroke(); c.beginPath(); c.ellipse(22, -18, 10, 13, 0, 0, 7); c.fillStyle = 'rgba(205,220,210,.75)'; c.fill(); c.stroke(); c.beginPath(); c.rect(13, -37, 18, 7); c.fillStyle = '#5c6268'; c.fill(); c.stroke(); c.lineWidth = 2; c.strokeStyle = '#4a4f55'; c.beginPath(); c.arc(22, -38, 10, Math.PI, 0); c.stroke();
    } else if (kind === 'bottles') {
      shadow(34); [[-20, '#3f9a5a'], [-7, '#a8702c'], [6, '#4f9fc0'], [19, '#3f9a5a']].forEach(function (b) { c.fillStyle = b[1]; c.beginPath(); c.rect(b[0] - 5, -34, 10, 22); c.rect(b[0] - 2, -45, 4, 12); c.fill(); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(b[0] - 3, -32, 2, 16); });
      for (var q = 0; q < 2; q++) plank(c, -31, -23 + q * 12, 62, 10, '#c79a62', '#8e6a40', r, false); plank(c, -31, -26, 6, 26, '#b98a54', '#7e5a34', r, true); plank(c, 25, -26, 6, 26, '#b98a54', '#7e5a34', r, true);
    } else if (kind === 'leaves') { for (var l = 0; l < 22; l++) { var a = r() * 6.3, d = Math.sqrt(r()); mulberryLeaf(c, Math.cos(a) * 38 * d, Math.sin(a) * 11 * d - (1 - d) * 9, 8, r() * 6.3, AUTUMN[l % 4], 'rgba(90,40,10,.35)'); } }
    else if (kind === 'cobweb') {
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1; for (var s = 0; s < 6; s++) { var an = s / 5 * Math.PI; c.beginPath(); c.moveTo(0, -26); c.lineTo(Math.cos(an) * 46, -26 + Math.sin(an) * 44); c.stroke(); }
      for (var w = 1; w < 4; w++) { c.beginPath(); for (var e = 0; e < 6; e++) { var ae = e / 5 * Math.PI, px = Math.cos(ae) * 13 * w, py = -26 + Math.sin(ae) * 12 * w; if (e) c.quadraticCurveTo(Math.cos(ae - 0.31) * 10.5 * w, -26 + Math.sin(ae - 0.31) * 9.6 * w, px, py); else c.moveTo(px, py); } c.stroke(); }
      var sy = 26 + Math.sin(t * 1.2) * 7; c.beginPath(); c.moveTo(0, -10); c.lineTo(0, sy); c.stroke(); c.fillStyle = '#33302e'; c.beginPath(); c.arc(0, sy + 4, 4, 0, 7); c.fill(); c.strokeStyle = '#33302e'; for (var g = -1; g <= 1; g++) { c.beginPath(); c.moveTo(-8, sy + 2 + g * 4); c.lineTo(8, sy + 6 - g * 4); c.stroke(); }
    }
    c.restore();
  }
  function toolbox(c, x, y) {
    c.strokeStyle = SOFT; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 14, y - 26); c.lineTo(x - 14, y - 36); c.lineTo(x + 14, y - 36); c.lineTo(x + 14, y - 26); c.stroke(); c.lineWidth = 1;
    c.beginPath(); c.rect(x - 30, y - 18, 60, 18); c.fillStyle = lin(c, 0, y - 18, 0, y, '#d63a3a', '#96201e'); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - 32, y - 18); c.lineTo(x - 24, y - 28); c.lineTo(x + 24, y - 28); c.lineTo(x + 32, y - 18); c.closePath(); c.fillStyle = '#ea5a4c'; c.fill(); c.stroke(); c.fillStyle = '#d8dde2'; c.fillRect(x - 18, y - 21, 7, 8); c.fillRect(x + 11, y - 21, 7, 8);
  }
  // the six treasures, standing on (x, y), about 40 tall at k = 1. e: seconds since it was tapped
  function drawFind(c, id, x, y, k, e) {
    var on = e >= 0 && e < 2.4, wig = on && !prefs.reducedMotion ? Math.sin(e * 9) : 0; c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = SOFT; c.lineWidth = 1;
    if (id === 'robot') {
      c.rotate(wig * 0.05); c.fillStyle = '#8d979f'; c.fillRect(-9, -5, 7, 5); c.fillRect(2, -5, 7, 5);
      c.beginPath(); c.rect(-11, -25, 22, 20); c.fillStyle = lin(c, -11, 0, 11, 0, '#7fd0cf', '#3f8f95'); c.fill(); c.stroke(); c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(-4, -15, 3, 0, 7); c.fill(); c.fillStyle = '#e0564a'; c.beginPath(); c.arc(5, -15, 3, 0, 7); c.fill();
      c.strokeStyle = '#6c757c'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(-12, -21); c.lineTo(-18, -12); c.moveTo(12, -21); c.lineTo(19, on ? -30 - wig * 3 : -12); c.stroke(); c.strokeStyle = SOFT; c.lineWidth = 1;
      c.beginPath(); c.rect(-9, -39, 18, 13); c.fillStyle = lin(c, -9, 0, 9, 0, '#d5dce1', '#97a2aa'); c.fill(); c.stroke(); c.fillStyle = '#ffe45a'; c.beginPath(); c.arc(-4, -33, 2.6, 0, 7); c.arc(4, -33, 2.6, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#4a5258'; c.fillRect(-4, -29, 8, 1.4);
      c.beginPath(); c.moveTo(0, -39); c.lineTo(0, -44); c.stroke(); c.fillStyle = '#e0564a'; c.beginPath(); c.arc(0, -45, 2, 0, 7); c.fill();
    } else if (id === 'telescope') {
      c.strokeStyle = '#6b4622'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, -20); c.lineTo(-13, 0); c.moveTo(0, -20); c.lineTo(13, 0); c.moveTo(0, -20); c.lineTo(1, -1); c.stroke(); c.strokeStyle = SOFT; c.lineWidth = 1;
      c.translate(0, -22); c.rotate(-0.42 + wig * 0.06); [[-25, 14, 7], [-11, 16, 9], [5, 22, 12]].forEach(function (s) { c.beginPath(); c.rect(s[0], -s[2] / 2, s[1], s[2]); c.fillStyle = lin(c, 0, -6, 0, 6, '#f6d67c', '#a87822'); c.fill(); c.stroke(); }); c.beginPath(); c.ellipse(27, 0, 2.6, 6, 0, 0, 7); c.fillStyle = '#c3ebfa'; c.fill(); c.stroke();
    } else if (id === 'fossil') {
      c.beginPath(); c.moveTo(-25, -3); c.lineTo(-23, -24); c.lineTo(-8, -33); c.lineTo(16, -30); c.lineTo(25, -14); c.lineTo(20, 0); c.lineTo(-14, 0); c.closePath(); c.fillStyle = lin(c, 0, -33, 0, 0, '#dcccab', '#ab9670'); c.fill(); c.stroke();
      c.strokeStyle = '#6f573a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-16, -16); c.lineTo(10, -16); for (var b = -10; b < 9; b += 4) { var bh = 6.5 - Math.abs(b) * 0.28; c.moveTo(b, -16); c.lineTo(b - 2.5, -16 - bh); c.moveTo(b, -16); c.lineTo(b - 2.5, -16 + bh); } c.moveTo(-16, -16); c.lineTo(-21, -22); c.moveTo(-16, -16); c.lineTo(-21, -10); c.stroke(); c.beginPath(); c.ellipse(13, -16, 5.5, 4.6, 0, 0, 7); c.stroke(); c.fillStyle = '#6f573a'; c.beginPath(); c.arc(14.5, -17, 1.2, 0, 7); c.fill();
    } else if (id === 'radio') {
      c.strokeStyle = '#8d979f'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(16, -28); c.lineTo(25, -44); c.stroke(); c.strokeStyle = SOFT; c.beginPath(); if (c.roundRect) c.roundRect(-25, -29, 50, 29, 8); else c.rect(-25, -29, 50, 29); c.fillStyle = lin(c, 0, -29, 0, 0, '#b8713a', '#74401c'); c.fill(); c.stroke();
      c.beginPath(); c.arc(-10, -14, 10, 0, 7); c.fillStyle = '#ead7ad'; c.fill(); c.stroke(); c.strokeStyle = 'rgba(100,60,25,.6)'; for (var g = -6; g <= 6; g += 3) { c.beginPath(); c.moveTo(-18, -14 + g); c.lineTo(-2, -14 + g); c.stroke(); } c.fillStyle = '#ffe9a3'; c.fillRect(5, -23, 15, 7); c.fillStyle = '#d63a3a'; c.fillRect(12 + wig * 3, -23, 1.6, 7); c.fillStyle = '#f2dfb4'; c.beginPath(); c.arc(8, -8, 3, 0, 7); c.arc(17, -8, 3, 0, 7); c.fill();
      if (on) { c.fillStyle = '#5a35b0'; c.font = '700 14px sans-serif'; c.textAlign = 'center'; c.fillText('♪', -6 + wig * 3, -32 - e * 7); c.fillText('♫', 14 - wig * 3, -38 - e * 5); }
    } else if (id === 'map') {
      c.rotate(-0.06); c.beginPath(); c.moveTo(-27, -36); c.quadraticCurveTo(-13, -40, 0, -36); c.quadraticCurveTo(14, -32, 27, -37); c.lineTo(26, -1); c.quadraticCurveTo(12, 3, 0, -1); c.quadraticCurveTo(-14, -4, -26, 0); c.closePath(); c.fillStyle = lin(c, -27, 0, 27, 0, '#f1dca8', '#d3b474'); c.fill(); c.stroke();
      c.fillStyle = '#6fb6cc'; c.beginPath(); c.ellipse(-10, -16, 10, 6, 0, 0, 7); c.fill(); c.strokeStyle = '#7a5230'; c.lineWidth = 1.4; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(-2, -12); c.quadraticCurveTo(8, -6, 14, -18); c.stroke(); c.setLineDash([]); c.strokeStyle = '#d02a2a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(11, -29); c.lineTo(19, -21); c.moveTo(19, -29); c.lineTo(11, -21); c.stroke(); c.fillStyle = '#5b9a4a'; c.beginPath(); c.arc(-18, -29, 3.4, 0, 7); c.arc(-11, -31, 3, 0, 7); c.fill();
    } else {
      c.beginPath(); c.moveTo(-23, -2); c.lineTo(-25, -18); c.lineTo(-12, -32); c.lineTo(9, -34); c.lineTo(24, -20); c.lineTo(22, -3); c.lineTo(8, 0); c.lineTo(-12, 0); c.closePath(); c.fillStyle = '#8d8a88'; c.fill(); c.stroke(); c.beginPath(); c.ellipse(0, -17, 17, 11.5, -0.1, 0, 7); c.fillStyle = '#eee2f5'; c.fill();
      [[-11, -13, -0.7, 10], [-5, -10, -0.3, 13], [2, -9, 0.1, 14], [8, -11, 0.5, 11], [0, -17, -0.15, 11], [11, -15, 0.9, 7]].forEach(function (g, n) { c.save(); c.translate(g[0], g[1]); c.rotate(g[2]); c.beginPath(); c.moveTo(-3.4, 1); c.lineTo(-3, -g[3] * 0.6); c.lineTo(0, -g[3]); c.lineTo(3, -g[3] * 0.6); c.lineTo(3.4, 1); c.closePath(); c.fillStyle = lin(c, -3, 0, 3, 0, ['#c79af2', '#9a5fe0'][n % 2], '#6a35b0'); c.fill(); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.7; c.stroke(); c.restore(); });
    }
    c.restore();
    if (on) { c.fillStyle = '#fff6c0'; for (var sp = 0; sp < 5; sp++) { var sa = sp * 1.26 + e, rr = (26 + e * 5) * k, sx = x + Math.cos(sa) * rr, sy = y - 20 * k + Math.sin(sa) * rr * 0.8, z = (2.4 - e) * 2.2 * Math.min(1, k); c.beginPath(); c.moveTo(sx, sy - z); c.lineTo(sx + z * 0.3, sy); c.lineTo(sx, sy + z); c.lineTo(sx - z * 0.3, sy); c.closePath(); c.fill(); c.beginPath(); c.moveTo(sx - z, sy); c.lineTo(sx, sy + z * 0.3); c.lineTo(sx + z, sy); c.lineTo(sx, sy - z * 0.3); c.closePath(); c.fill(); } }
  }

  function garageBack(c) {
    var r = rng(131), FY = 300, u = S.house.workshop ? 1 : S.house.setup / M.SETUP.length;   // u: brighter with each piece brought in
    for (var i = 0; i < 27; i++) plank(c, i * 30, 0, 30, FY, mix(['#b7a283', '#ad987a', '#bca98b'][i % 3], ['#e2c79c', '#dabd90', '#e6cda6'][i % 3], u), mix('#95815f', '#c4a373', u), r, true);
    plank(c, 0, 0, W, 14, mix('#8f7552', '#b98a54', u), '#6b4a2a', r, false); plank(c, 0, FY - 12, W, 12, mix('#8f7552', '#b98a54', u), '#6b4a2a', r, false);
    // a concrete floor with a few cracks
    c.fillStyle = lin(c, 0, FY, 0, H, mix('#8c8a84', '#a9aaa6', u), mix('#aeaba3', '#cfcfc9', u)); c.fillRect(0, FY, W, H - FY);
    for (var d = 0; d < 260; d++) { c.fillStyle = d % 2 ? 'rgba(255,255,255,.14)' : 'rgba(50,50,50,.1)'; c.beginPath(); c.arc(r() * W, FY + r() * 260, 0.6 + r() * 1.1, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(70,70,66,.35)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 404); c.lineTo(W, 404); c.moveTo(390, FY); c.lineTo(366, H); c.stroke();
    c.lineWidth = 1; c.beginPath(); c.moveTo(560, 560); c.lineTo(572, 524); c.lineTo(560, 500); c.lineTo(580, 470); c.moveTo(100, 420); c.lineTo(128, 432); c.lineTo(134, 452); c.stroke();
    c.fillStyle = lin(c, 0, FY, 0, FY + 50, 'rgba(40,30,20,.35)', 'rgba(40,30,20,0)'); c.fillRect(0, FY, W, 50);
    // the big door, rolled up, with the yard outside and daylight on the floor
    var D = GDOOR; c.save(); c.beginPath(); c.rect(D.x, D.y, D.w, D.h); c.clip(); outside(c, D.x, D.y, D.w, D.h); c.restore();
    for (var sl = 0; sl < 3; sl++) plank(c, D.x - 2, D.y - 8 + sl * 13, D.w + 4, 13, '#a87444', '#7a4e2a', r, false);
    plank(c, D.x - 14, D.y - 12, 14, D.h + 12, '#f3ead8', '#cdbb98', r, true); plank(c, D.x + D.w, D.y - 12, 14, D.h + 12, '#f3ead8', '#cdbb98', r, true); plank(c, D.x - 14, D.y - 24, D.w + 28, 14, '#f3ead8', '#cdbb98', r, false);
    c.beginPath(); c.moveTo(D.x, FY); c.lineTo(D.x + D.w, FY); c.lineTo(D.x + D.w - 60, H); c.lineTo(D.x - 190, H); c.closePath(); c.fillStyle = lin(c, 0, FY, 0, H, 'rgba(255,246,210,.42)', 'rgba(255,246,210,0)'); c.fill();
    // the door to the house, the same one as in the kitchen
    c.save(); c.translate(0, FY - 252); garageDoor(c); c.restore();
    c.save(); c.translate(GDX, 0);
    // one shelf from the start; the rest of the shelves and the pegboard are brought in later
    if (inPlace('shelves')) wallShelves(c); else oneShelf(c, u);
    if (inPlace('pegboard')) pegboard(c);
    else { c.lineWidth = 2; c.strokeStyle = 'rgba(70,50,30,.2)'; c.strokeRect(262, 96, 52, 70); c.strokeRect(330, 110, 52, 70); }   // pale marks where things once hung
    c.restore();
  }
  // the shelf is at about Kreos's height; the rest of the shelves go under it, down to the floor
  var SHELF_Y = 160, SHELF_ROW = 44;
  function oneShelf(c, u) {
    var r = rng(133), y = SHELF_Y, L = mix('#a98f68', '#d8a866', u), D = mix('#7d6443', '#a3733e', u);
    c.fillStyle = 'rgba(60,35,15,.22)'; c.fillRect(26, y + 8, 186, 7); c.strokeStyle = '#55493a'; c.lineWidth = 4;
    [46, 186].forEach(function (x) { c.beginPath(); c.moveTo(x, y + 8); c.lineTo(x, y + 34); c.moveTo(x, y + 30); c.lineTo(x + (x < 100 ? 16 : -16), y + 9); c.stroke(); });
    plank(c, 20, y, 192, 8, L, D, r, false);
  }
  function wallShelves(c) {   // the treasure stands on top, and below there's room for 12 toys
    var r = rng(135), y = SHELF_Y, h = SHELF_ROW * 3;
    c.fillStyle = 'rgba(60,35,15,.25)'; c.fillRect(32, y + 8, 186, h); plank(c, 24, y, 184, h, '#8f6236', '#6b4626', r, true);
    for (var sh = 0; sh < 4; sh++) plank(c, 20, y + sh * SHELF_ROW, 192, 8, '#d8a866', '#a3733e', r, false); plank(c, 20, y, 8, h + 8, '#d8a866', '#a3733e', r, true); plank(c, 204, y, 8, h + 8, '#d8a866', '#a3733e', r, true);
  }
  function pegboard(c) {
    // the pegboard and its tools
    c.fillStyle = 'rgba(60,35,15,.25)'; c.fillRect(240, 92, 168, 100); c.fillStyle = lin(c, 0, 84, 0, 184, '#e9cf9e', '#d6b67e'); c.fillRect(234, 84, 168, 100); c.strokeStyle = '#8e5f30'; c.lineWidth = 4; c.strokeRect(234, 84, 168, 100);
    c.fillStyle = 'rgba(90,60,25,.45)'; for (var py = 95; py < 180; py += 11) for (var px = 245; px < 396; px += 11) { c.beginPath(); c.arc(px, py, 1.1, 0, 7); c.fill(); }
    var tool = function (x, y, a, f) { c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = SOFT; c.lineWidth = 1; f(); c.restore(); }, steel = function () { return lin(c, -20, 0, 20, 0, '#e3e8ec', '#929ca4'); };
    tool(262, 98, 0, function () { c.fillStyle = '#c07a3c'; c.fillRect(-3, 8, 6, 56); c.strokeRect(-3, 8, 6, 56); c.fillStyle = steel(); c.beginPath(); c.moveTo(-14, 0); c.lineTo(12, 0); c.lineTo(12, 11); c.lineTo(-8, 11); c.closePath(); c.fill(); c.stroke(); });
    tool(306, 100, 0, function () { c.beginPath(); c.moveTo(-11, 16); c.lineTo(11, 16); c.lineTo(5, 72); c.lineTo(-3, 72); c.closePath(); c.fillStyle = steel(); c.fill(); c.stroke(); c.fillStyle = '#d63a3a'; c.beginPath(); c.rect(-12, -4, 24, 20); c.fill(); c.stroke(); c.fillStyle = '#e2c690'; c.fillRect(-6, 1, 12, 9); });
    tool(344, 98, 0, function () { c.fillStyle = '#f0a020'; c.fillRect(-5, 0, 10, 24); c.strokeRect(-5, 0, 10, 24); c.fillStyle = '#aeb7bd'; c.fillRect(-1.6, 24, 3.2, 34); });
    tool(378, 102, 0, function () { c.strokeStyle = SOFT; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 14); c.lineTo(0, 60); c.stroke(); c.strokeStyle = '#b9c2c9'; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 14); c.lineTo(0, 60); c.stroke(); c.lineWidth = 6; c.beginPath(); c.arc(0, 6, 8, 0.6, Math.PI - 0.6, true); c.stroke(); });
  }
  // a toy picture for the shelf or the bench, drawn once per design
  var TOYPIX = {};
  function toyPix(t) {
    var key = JSON.stringify([t.body, t.wheels, t.paint, t.deco, t.extras]), p = TOYPIX[key]; if (p) return p;
    p = document.createElement('canvas'); p.width = 168; p.height = 108; drawToy(p.getContext('2d'), t, 168, 108); return (TOYPIX[key] = p);
  }
  function workbench(c, bare) {   // bare: on its way in, with nothing on it
    var r = rng(141), x = 226, y = 256, w = 244;
    c.fillStyle = 'rgba(30,25,20,.32)'; c.beginPath(); c.ellipse(x + w / 2, 348, w * 0.54, 9, 0, 0, 7); c.fill();
    [x + 6, x + w - 18].forEach(function (lx) { plank(c, lx, y + 30, 12, 62, '#c08c52', '#85592e', r, true); }); plank(c, x + 14, y + 66, w - 28, 8, '#b98a54', '#85592e', r, false);
    c.beginPath(); c.moveTo(x + 10, y); c.lineTo(x + w - 10, y); c.lineTo(x + w, y + 20); c.lineTo(x, y + 20); c.closePath(); c.fillStyle = lin(c, 0, y, 0, y + 20, '#d9a868', '#eec488'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke(); plank(c, x, y + 20, w, 12, '#cf9a5a', '#96683a', r, false);
    if (!bare && inPlace('toolbox')) toolbox(c, x + 54, y + 64);
    // spare wood under the bench: up to eight boards, one for each building material
    var n = bare ? 0 : Math.min(8, Math.floor(SV().inv.materials)); for (var b = 0; b < n; b++) plank(c, x + 104 + (b % 2) * 3, y + 60 - b * 4.4, 112, 5, '#e0b378', '#a3733e', r, false);
  }
  function benchJars(c) {
    var x = 226, y = 256;
    // a jar for each pond material, filling up as Kreos saves them
    [['feathers', '#f7f3ea'], ['scales', '#8fdcec'], ['reeds', '#a9b04a'], ['berries', '#8a3b7a']].forEach(function (j, i) {
      var jx = x + 30 + i * 26, jy = y + 14, have = Math.floor(S.inv[j[0]] || 0), u = Math.min(1, have / 6), jr = rng(150 + i);
      if (have) { c.save(); c.beginPath(); c.rect(jx - 9, jy - 26, 18, 25); c.clip(); var m = 2 + Math.ceil(u * 12); for (var q = 0; q < m; q++) { var fx = jx - 7 + jr() * 14, fy = jy - 3 - (q / 14) * 22; c.fillStyle = q % 3 ? j[1] : mix(j[1], '#ffffff', 0.35); c.beginPath(); if (j[0] === 'reeds') c.rect(jx - 7 + q * 1.1, jy - 22 + jr() * 4, 1.8, 22); else if (j[0] === 'feathers') c.ellipse(fx, fy, 2.2, 6, jr() * 3, 0, 7); else c.arc(fx, fy, j[0] === 'berries' ? 3 : 2.2, 0, 7); c.fill(); } c.restore(); }
      c.fillStyle = 'rgba(210,236,245,.35)'; c.strokeStyle = 'rgba(80,110,125,.75)'; c.lineWidth = 1.2; c.beginPath(); if (c.roundRect) c.roundRect(jx - 10, jy - 27, 20, 27, 4); else c.rect(jx - 10, jy - 27, 20, 27); c.fill(); c.stroke(); c.fillStyle = '#c9934f'; c.fillRect(jx - 8, jy - 32, 16, 6); c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(jx - 7, jy - 23, 2, 17);
    });
  }
  var CANS = [[46, '#ef5a4a'], [84, '#ffd84a'], [122, '#4f8fe0'], [160, '#4fbf68']];
  function paintCan(c, x, y, col, held) {
    c.save(); c.translate(x, y); if (!held) { c.fillStyle = 'rgba(30,25,20,.3)'; c.beginPath(); c.ellipse(1, 1, 17, 4, 0, 0, 7); c.fill(); }
    c.strokeStyle = SOFT; c.lineWidth = 1; if (held) { c.strokeStyle = '#6c757c'; c.lineWidth = 1.8; c.beginPath(); c.arc(0, -27, 13, Math.PI, 0); c.stroke(); c.strokeStyle = SOFT; c.lineWidth = 1; }
    c.beginPath(); c.rect(-14, -27, 28, 27); c.fillStyle = lin(c, -14, 0, 14, 0, '#e3e8ec', '#929ca4'); c.fill(); c.stroke(); c.fillStyle = col; c.fillRect(-13, -20, 26, 12); c.beginPath(); c.ellipse(0, -27, 14, 4, 0, 0, 7); c.fill(); c.stroke(); c.restore();
  }
  // the box the jars come in: full on the way in, empty on the way back out
  function jarBox(c, full) {
    c.strokeStyle = SOFT; c.lineWidth = 1;
    c.beginPath(); c.rect(-30, -26, 60, 8); c.fillStyle = '#6b4a2a'; c.fill(); c.stroke();
    if (full) [-21, -7, 7, 21].forEach(function (x) { c.beginPath(); c.rect(x - 6, -35, 12, 16); c.fillStyle = 'rgba(214,238,246,.95)'; c.fill(); c.stroke(); c.fillStyle = '#c9934f'; c.fillRect(x - 5, -39, 10, 5); c.strokeRect(x - 5, -39, 10, 5); });
    c.beginPath(); c.rect(-30, -20, 60, 34); c.fillStyle = lin(c, -30, -20, 30, 14, '#dcb27c', '#bd8d57'); c.fill(); c.stroke(); c.fillStyle = 'rgba(240,225,190,.75)'; c.fillRect(-5, -20, 10, 34);
  }
  // the pieces of the workshop: where each one's middle is, how it's drawn, how big it looks in Kreos's arms, and where he stands to put it down
  var KIT = {
    bench: { mid: [348, 300], k: 0.5, at: [348 + GDX, 378], draw: function (c) { workbench(c, true); } }, toolbox: { mid: [280, 306], k: 0.9, at: [290 + GDX, 378], draw: function (c) { toolbox(c, 280, 320); } },
    pegboard: { mid: [318, 134], k: 0.52, at: [318 + GDX, 378], draw: function (c) { pegboard(c); } }, shelves: { mid: [116, 230], k: 0.5, at: [116 + GDX, 362], draw: function (c) { wallShelves(c); } },
    jars: { box: true, at: [292 + GDX, 378] }, paint1: { cans: [0, 1], at: [66 + GDX, 364] }, paint2: { cans: [2, 3], at: [142 + GDX, 364] }
  };
  function kitIndex(id) { for (var i = 0; i < M.SETUP.length; i++) if (M.SETUP[i].id === id) return i; return 99; }
  function inPlace(id) { return !!S.house.workshop || S.house.setup > kitIndex(id); }
  function bringing() { return GJ && GJ.name === 'bringIn' && GJ.stage === 'bring' ? KIT[M.SETUP[GJ.args[0]].id] : null; }
  function broom(c, hx, hy, ex, ey) { c.strokeStyle = '#8e5f30'; c.lineWidth = 4; c.beginPath(); c.moveTo(hx, hy); c.lineTo(ex, ey); c.stroke(); c.fillStyle = '#e0b04a'; c.beginPath(); c.ellipse(ex, ey, 14, 7, 0, 0, 7); c.fill(); }
  function garageKreos(c, t) {
    var k = hkScale(HK.y) * (1 - 0.16 * Math.max(0, Math.min(1, (330 - HK.y) / 42))), walking = HK.phase === 'walk', working = !!GJ && GJ.stage === 'work', J = GJ && GJ.name === 'cleanJunk' ? M.JUNK[GJ.args[0]] : null, i = J ? GJ.args[0] : 0;
    drawKreos(c, HK.x, HK.y, t, k, walking ? { walk: t * 7, flip: HK.dir } : { work: working, flip: working ? HK.dir : undefined, wave: !GJ && (t % 12) < 1.3 });
    if (J && GJ.stage === 'carry') {
      if (J.kind === 'leaves') { broom(c, HK.x + HK.dir * 20 * k, HK.y - 44 * k, HK.x + HK.dir * 40 * k + Math.sin(t * 9) * 4, HK.y - 2); drawJunk(c, 'leaves', HK.x + HK.dir * 58 * k, HK.y - 2, i, 0.9 * k, t); }   // swept along in front
      else drawJunk(c, J.kind, HK.x + HK.dir * 8, HK.y - 20 * k, i, 0.82 * k, t);
    }
    var K = bringing();
    if (K && K.cans) K.cans.forEach(function (n, i) { c.save(); c.translate(HK.x + (i ? 31 : -31) * k, HK.y - 2 * k); c.scale(0.86 * k, 0.86 * k); paintCan(c, 0, walking ? Math.sin(t * 7 + i * 3) * 2 : 0, CANS[n][1], true); c.restore(); });   // one in each hand
    else if (K && K.box || HK.box) { c.save(); c.translate(HK.x + HK.dir * 3, HK.y - 34 * k); c.scale(0.85 * k, 0.85 * k); jarBox(c, !!K); c.restore(); }
    else if (K) { c.save(); c.translate(HK.x + HK.dir * 4, HK.y - 44 * k); c.scale(K.k * k, K.k * k); c.translate(-K.mid[0], -K.mid[1]); K.draw(c); c.restore(); }
    if (GJ && GJ.stage === 'back' && GJ.find) drawFind(c, GJ.find, HK.x + HK.dir * 4, HK.y - 22 * k, 0.95 * k, -1);
    if (GJ && GJ.stage === 'back' && GJ.toy) c.drawImage(toyPix(GJ.toy), HK.x - 38 * k + HK.dir * 4, HK.y - 62 * k, 76 * k, 49 * k);
    if (working && J && J.sweep) {   // a broom, reaching up for the cobwebs
      var up = J.kind === 'cobweb', sw = Math.sin(t * 9) * 10, hx = HK.x + HK.dir * 24 * k, hy = HK.y - 44 * k, ex = up ? J.x + sw : hx + HK.dir * 22 + sw, ey = up ? J.y + 10 : HK.y + 2;
      broom(c, hx, hy, ex, ey);
    }
    if (working) workBits(c, { x: HK.x, y: HK.y - (J ? 0 : 50), k: k, pose: { flip: HK.dir } }, t);
  }
  function garageScene(c, t, nowS) {
    var s = cv.width / W, ws = !!S.house.workshop; LIGHTS = []; GLOWS = [];
    if (isNight(S.time || 0) && !GJ && !SLEEP.start && !MAP.open) {   // nightfall: Kreos finishes the job in hand and walks home to bed
      GQ = []; var go = M.act(S, 'travel', 'home'); if (go.ok) { hkReset(); toast('Kreos walked home and went to bed.'); tab = 'home'; save(); render('tab-home'); }
    }
    hkStep(); garageStep();
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('garage', garageBack), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    weatherOut(c, t, GDOOR.x, GDOOR.y + 31, GDOOR.w, GDOOR.h - 31);   // below the rolled-up door
    if (S.house.find && !(GJ && GJ.find)) drawFind(c, S.house.find, 114 + GDX, SHELF_Y + 2, 1.05, nowS - FINDTAP);
    var items = [{ y: HK.y, d: function () {
      c.save(); if (HK.y < 306) { c.beginPath(); c.rect(GDOOR.x, GDOOR.y, GDOOR.w, GDOOR.h + 8); c.clip(); }   // out in the yard: only seen through the door
      garageKreos(c, t); c.restore();
    } }];
    items.push({ y: 344, d: function () { CANS.forEach(function (p, i) { if (inPlace(i < 2 ? 'paint1' : 'paint2')) paintCan(c, p[0] + GDX, 340, p[1]); }); } });
    if (inPlace('bench')) items.push({ y: 350, d: function () { c.save(); c.translate(GDX, 0); workbench(c); if (inPlace('jars')) benchJars(c); if (GJ && GJ.name === 'makeToy' && GJ.stage === 'work') { var x = M.toySpec(GJ.args[0]); c.drawImage(toyPix(x), 354, 214, 84, 54); } c.restore(); } });
    if (ws) {
      var shelf = S.toys.filter(function (x) { return !x.stall && !(GJ && GJ.toy && GJ.toy.id === x.id); }).slice(0, M.TOY.maxToys);   // toys on the stall are at the market
      shelf.forEach(function (toy, i) { c.drawImage(toyPix(toy), 24 + GDX + (i % 4) * 43, SHELF_Y + 9 + Math.floor(i / 4) * SHELF_ROW, 56, 36); });
    } else {
      var left = 0; M.JUNK.forEach(function (J, i) { if (!S.house.junk[i]) left++; if (junkHidden(i)) return; items.push({ y: J.y, d: function () { var gone = J.sweep && GJ && GJ.name === 'cleanJunk' && GJ.args[0] === i && GJ.stage === 'work' ? Math.min(1, (nowS - GJ.at) / WEB_S) : 0; c.globalAlpha = 1 - gone; drawJunk(c, J.kind, J.x, J.y, i, J.up ? 0.78 : 1.12, t); c.globalAlpha = 1; } }); });
      if (S.house.junk[7] && !inPlace('toolbox') && bringing() !== KIT.toolbox) items.push({ y: 330, d: function () { c.fillStyle = 'rgba(30,25,20,.3)'; c.beginPath(); c.ellipse(224, 331, 34, 6, 0, 0, 7); c.fill(); toolbox(c, 222, 330); } });   // the toolbox waits by the wall for its workbench
    }
    if (boomboxOut()) items.push({ y: BOOM.y, d: function () { boombox(c, BOOM.x, BOOM.y, 1, t, musicSpot() === 'garage' && playingHere()); } });
    items.sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { o.d(); });
    if (!ws && left) {   // dim and dusty, brighter with every piece that goes
      var f = left / M.JUNK.length; c.fillStyle = 'rgba(46,38,30,' + (0.06 + 0.2 * f).toFixed(3) + ')'; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(255,244,205,.55)'; for (var m = 0; m < Math.round(26 * f); m++) { var mx = 470 + (m * 61 + t * 5) % 290, my = 110 + (m * 47 + t * (4 + m % 4)) % 400; c.beginPath(); c.arc(mx + Math.sin(t * 0.6 + m) * 8, my, 1.3, 0, 7); c.fill(); }
    }
  }
  // the kitchen: a fridge, a stove, base cabinets with a counter and a sink under a small window, cupboards above
  // the walls and floor of a room: plaster, molding, wainscoting and floorboards in perspective
  function roomShell(c, warm, tiles) {
    var r = rng(83), FY = 300;
    // the back wall: soft plaster with faint stripes, crown molding at the top, wainscoting below a chair rail
    c.fillStyle = lin(c, 0, 0, 0, FY, warm ? '#f6e8cb' : '#efe8da', warm ? '#ead4ac' : '#ddd3c0'); c.fillRect(0, 0, W, FY);
    c.fillStyle = 'rgba(120,90,50,.045)'; for (var sx = 0; sx < W; sx += 28) c.fillRect(sx, 0, 12, FY);
    var lt = c.createRadialGradient(620, 120, 10, 620, 120, 560); lt.addColorStop(0, 'rgba(255,250,235,.4)'); lt.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = lt; c.fillRect(0, 0, W, FY);
    plank(c, 0, 0, W, 10, '#f7f1e4', '#d9ccb2', r, false); c.fillStyle = 'rgba(80,55,25,.14)'; c.fillRect(0, 10, W, 4);
    c.fillStyle = lin(c, 0, 226, 0, FY, warm ? '#d9c29a' : '#d6cbb4', warm ? '#c9ae82' : '#c4b79c'); c.fillRect(0, 226, W, FY - 226);
    for (var px = 6; px < W; px += 66) { c.strokeStyle = 'rgba(90,65,35,.22)'; c.lineWidth = 1.2; c.strokeRect(px, 236, 56, 52); c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(px + 1, 288); c.lineTo(px + 1, 237); c.lineTo(px + 56, 237); c.stroke(); }
    plank(c, 0, 222, W, 7, '#efe4cf', '#c9b896', r, false);
    plank(c, 0, FY - 12, W, 12, '#efe4cf', '#c2b08c', r, false);
    // the floor: long boards running into the room, toward a point above the middle of the wall
    var VX = 400, VY = -380, fx = function (xw, y) { return VX + (xw - VX) * (y - VY) / (FY - VY); };
    for (var xw = -760, k = 0; xw < 1560; xw += 30, k++) {
      c.beginPath(); c.moveTo(xw, FY); c.lineTo(xw + 30, FY); c.lineTo(fx(xw + 30, H), H); c.lineTo(fx(xw, H), H); c.closePath();
      var tone = ['#cf965a', '#c88e52', '#d49c60', '#c38a4f'][k % 4]; c.fillStyle = lin(c, 0, FY, 0, H, mix(tone, '#000000', 0.12), tone); c.fill();
      c.strokeStyle = 'rgba(110,70,35,.35)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(xw, FY); c.lineTo(fx(xw, H), H); c.stroke();
      for (var j = 0; j < 3; j++) { var jy = FY + 14 + ((k * 37 + j * 89) % 240); if (jy > H) continue; c.beginPath(); c.moveTo(fx(xw, jy), jy); c.lineTo(fx(xw + 30, jy), jy); c.stroke(); }
    }
    // kitchen tiles under the kitchen side
    var TE = 356; if (tiles) {
    c.save(); c.beginPath(); c.moveTo(-10, FY); c.lineTo(TE, FY); c.lineTo(fx(TE, H), H); c.lineTo(fx(-10, H) - 400, H); c.closePath(); c.clip();
    for (var ty = FY, row = 0; ty < H; row++) {
      var th = 16 + row * 5;
      for (var tx = -300, q = 0; tx < TE; tx += 32, q++) { c.beginPath(); c.moveTo(fx(tx, ty), ty); c.lineTo(fx(tx + 32, ty), ty); c.lineTo(fx(tx + 32, ty + th), ty + th); c.lineTo(fx(tx, ty + th), ty + th); c.closePath(); c.fillStyle = (q + row) % 2 ? '#f2ede2' : '#c9d6da'; c.fill(); c.strokeStyle = 'rgba(120,120,110,.35)'; c.lineWidth = 0.8; c.stroke(); }
      ty += th;
    }
    c.restore();
    c.strokeStyle = 'rgba(120,90,50,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(TE, FY); c.lineTo(fx(TE, H), H); c.stroke();
    }
    var fl = c.createLinearGradient(0, FY, 0, FY + 60); fl.addColorStop(0, 'rgba(60,35,15,.35)'); fl.addColorStop(1, 'rgba(60,35,15,0)'); c.fillStyle = fl; c.fillRect(0, FY, W, 60);
    // daylight from the living-room window falling across the floor
    if (!isNight(S.time || 0)) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,240,200,.08)'; c.beginPath(); c.moveTo(590, FY); c.lineTo(740, FY); c.lineTo(690, H); c.lineTo(470, H); c.closePath(); c.fill(); c.restore(); }
  }
  // Kreos's bedroom, shown at night: a bed with a quilt, a nightstand with a lamp, a window on the night sky
  function bedroomBack(c) {
    var r = rng(93), P = S.house.placed;
    roomShell(c, true, false);
    c.save(); c.translate(0, ROOM_DY);
    var wx = 560, wy = 44, ww = 130, wh = 130;
    c.fillStyle = 'rgba(80,55,25,.18)'; c.fillRect(wx + 6, wy + 8, ww + 10, wh + 10);
    c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip(); outside(c, wx, wy, ww, wh); moon(c, wx + 33, wy + 32, 17); c.restore();
    plank(c, wx - 10, wy - 10, ww + 20, 10, '#f3ead8', '#d4c3a2', r, false); plank(c, wx - 10, wy + wh, ww + 20, 10, '#f3ead8', '#d4c3a2', r, false);
    plank(c, wx - 10, wy, 10, wh, '#f3ead8', '#d4c3a2', r, true); plank(c, wx + ww, wy, 10, wh, '#f3ead8', '#d4c3a2', r, true);
    plank(c, wx + ww / 2 - 3, wy, 6, wh, '#f3ead8', '#d4c3a2', r, true); plank(c, wx, wy + wh / 2 - 3, ww, 6, '#f3ead8', '#d4c3a2', r, false);
    // blue curtains
    c.strokeStyle = '#6b4a26'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(wx - 30, wy - 16); c.lineTo(wx + ww + 30, wy - 16); c.stroke();
    [[wx - 30, 1], [wx + ww + 30, -1]].forEach(function (cu) { for (var f = 0; f < 4; f++) { var x0 = cu[0] + cu[1] * f * 10, x1 = x0 + cu[1] * 10; c.beginPath(); c.moveTo(x0, wy - 16); c.lineTo(x1, wy - 16); c.quadraticCurveTo(x1 - cu[1] * 5, wy + 80, x1 + cu[1] * 2, wy + wh + 20); c.lineTo(x0 + cu[1] * 2, wy + wh + 20); c.quadraticCurveTo(x0 - cu[1] * 3, wy + 80, x0, wy - 16); c.closePath(); c.fillStyle = f % 2 ? '#3f6fb8' : '#335c9c'; c.fill(); } });
    // a framed picture of the market over the bed
    c.fillStyle = 'rgba(60,40,15,.25)'; c.fillRect(296, 70, 110, 76); c.fillStyle = lin(c, 290, 62, 400, 140, '#e9c06a', '#a8742a'); c.fillRect(290, 62, 110, 76);
    c.fillStyle = lin(c, 0, 70, 0, 130, '#bfe6f6', '#f4f8fb'); c.fillRect(298, 70, 94, 60); ['#e04e40', '#3fa7c9', '#f0a020'].forEach(function (col, k) { c.fillStyle = col; c.fillRect(304 + k * 30, 100, 24, 8); c.fillStyle = '#c98a4b'; c.fillRect(306 + k * 30, 108, 20, 14); });
    c.restore();
    // a rug beside the bed
    c.fillStyle = 'rgba(60,35,15,.2)'; c.beginPath(); c.ellipse(420, 500, 210, 40, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(416, 496, 206, 38, 0, 0, 7); c.fillStyle = '#6a8fc8'; c.fill(); c.beginPath(); c.ellipse(416, 496, 180, 30, 0, 0, 7); c.strokeStyle = '#f3e3bf'; c.lineWidth = 3; c.stroke();
    // the dresser by the wall
    c.fillStyle = 'rgba(40,25,10,.28)'; c.beginPath(); c.ellipse(700, 334, 70, 8, 0, 0, 7); c.fill();
    plank(c, 640, 220, 120, 112, '#b8834f', '#7a4e28', r, false);
    [0, 1, 2].forEach(function (k) { plank(c, 648, 228 + k * 34, 104, 30, '#c99a63', '#8e5f30', r, false); c.fillStyle = '#e8c86a'; c.beginPath(); c.arc(700, 243 + k * 34, 3, 0, 7); c.fill(); });
    plantPot(c, 728, 220, 0.45, 0);
  }
  // the moon through the bedroom window: its phase follows a 29.5-day cycle of game days
  function moonPhase() { return ((S.day - 1) % 29.53) / 29.53; }   // 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter
  function moon(c, x, y, R) {
    var ph = moonPhase(), lit = (1 - Math.cos(ph * Math.PI * 2)) / 2;
    var halo = c.createRadialGradient(x, y, R * 0.8, x, y, R * 3.2); halo.addColorStop(0, 'rgba(255,248,210,' + (0.35 * lit + 0.05).toFixed(3) + ')'); halo.addColorStop(1, 'rgba(255,248,210,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(x, y, R * 3.2, 0, 7); c.fill();
    c.fillStyle = 'rgba(60,70,110,.55)'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();   // the dark part, faintly visible
    // the lit part: one half of the disc, plus or minus an ellipse for the terminator
    var waxing = ph < 0.5, ex = R * Math.abs(Math.cos(ph * Math.PI * 2)), gib = lit > 0.5;
    c.save(); c.beginPath();
    c.arc(x, y, R, -Math.PI / 2, Math.PI / 2, !waxing);   // right half while waxing, left half while waning
    c.ellipse(x, y, ex, R, 0, Math.PI / 2, -Math.PI / 2, waxing ? !gib : gib);
    c.closePath(); c.fillStyle = rad(c, x, y, R, '#fffbe6', '#efe2b0'); c.fill();
    c.clip(); c.fillStyle = 'rgba(190,175,130,.45)';
    [[-4, -4, 3], [4, 3, 2.2], [-2, 6, 1.6], [5, -5, 1.4], [-6, 2, 1.2]].forEach(function (k) { c.beginPath(); c.arc(x + k[0] * R / 13, y + k[1] * R / 13, k[2] * R / 13, 0, 7); c.fill(); });
    c.restore();
  }
  function bed(c) {   // drawn in two parts so Kreos lies between the mattress and the quilt
    var r = rng(95), x = 236, y = 368, w = 330;
    c.fillStyle = 'rgba(40,25,10,.3)'; c.beginPath(); c.ellipse(x + w / 2, y + 92, w * 0.6, 14, 0, 0, 7); c.fill();
    plank(c, x - 14, y - 116, 22, 206, '#9a6a3e', '#6e4628', r, true);   // headboard
    c.beginPath(); c.moveTo(x - 14, y - 116); c.quadraticCurveTo(x - 3, y - 132, x + 8, y - 116); c.fillStyle = '#9a6a3e'; c.fill();
    plank(c, x, y + 12, w, 40, '#b8834f', '#7a4e28', r, false);   // bed frame
    [x + 4, x + w - 14].forEach(function (lx) { plank(c, lx, y + 50, 10, 38, '#9a6a3e', '#6e4628', r, true); });
    c.beginPath(); if (c.roundRect) c.roundRect(x + 4, y - 14, w - 8, 30, 10); else c.rect(x + 4, y - 14, w - 8, 30); c.fillStyle = lin(c, 0, y - 14, 0, y + 16, '#fbf8f0', '#ddd6c6'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    c.beginPath(); c.ellipse(x + 52, y - 22, 44, 17, -0.05, 0, 7); c.fillStyle = rad(c, x + 52, y - 22, 46, '#ffffff', '#e2ddd2'); c.fill(); c.stroke();   // pillow
    plank(c, x + w - 8, y - 46, 20, 136, '#9a6a3e', '#6e4628', r, true);   // footboard
  }
  function quilt(c) {
    var x = 236, y = 368, w = 330, k = 0;
    // tucked up to his chin: the quilt's top edge runs from just under his face to the foot of the bed
    c.beginPath(); c.moveTo(x + 96, y - 66); c.quadraticCurveTo(x + 190, y - 80, x + w - 10, y - 34); c.lineTo(x + w - 6, y + 34); c.quadraticCurveTo(x + 210, y + 44, x + 92, y + 32); c.quadraticCurveTo(x + 80, y - 20, x + 96, y - 66); c.closePath();
    c.save(); c.clip(); for (var qx = x + 90; qx < x + w; qx += 26, k++) for (var qy = y - 60, m = 0; qy < y + 44; qy += 26, m++) { c.fillStyle = ['#e04e40', '#ffd23f', '#3fa7c9', '#f3e3bf', '#7cc64a'][(k + m * 2) % 5]; c.fillRect(qx, qy, 26, 26); }
    c.restore(); c.strokeStyle = SOFT; c.lineWidth = 1.2; c.stroke();
    c.beginPath(); c.moveTo(x + 96, y - 66); c.quadraticCurveTo(x + 80, y - 20, x + 92, y + 32); c.lineWidth = 7; c.strokeStyle = '#fbf8f0'; c.stroke();   // the folded-down sheet
  }
  // tapping the egg at night: Kreos picks who to be, the egg's light swallows the room, and he's in the Imagination Realm
  var EGGAT = [676, 222], DREAM = null;
  function onEgg(x, y) { return placeOf() === 'home' && S.fantasy.egg && isNight(S.time || 0) && !SLEEP.start && !DREAM && Math.abs(x - EGGAT[0]) < 34 && y > EGGAT[1] - 66 && y < EGGAT[1] + 10; }
  function touchEgg() {
    if (DREAM || SLEEP.start || placeOf() !== 'home' || !S.fantasy.egg) return;
    if (!isNight(S.time || 0)) return toast('The ' + M.eggName(S) + ' only glows at night.');
    var go = function (role) { return function () { if (prefs.reducedMotion) return doAct('enterDream', [role]); DREAM = { at: performance.now() / 1000, role: role }; }; };
    dialog('The egg is glowing', 'It feels warm, and it’s humming a little. Kreos’s eyes are getting heavy… Who will he be in the Imagination Realm?', [{ label: 'A warrior', go: true, run: go('warrior') }, { label: 'A magician', go: true, run: go('magician') }, { label: 'Not tonight' }]);
  }
  function dreamSwirl(c, nowS) {
    if (!DREAM) return; var e = nowS - DREAM.at, len = 1.1;
    if (!DREAM.gone && e >= len) { DREAM.gone = true; doAct('enterDream', [DREAM.role]); SCN.at = -99; }
    if (e > len + 0.9) { DREAM = null; return; }
    var u = Math.min(1, e / len), a = e < len ? 1 : 1 - (e - len) / 0.9, r = 20 + u * u * 900, x = EGGAT[0], y = EGGAT[1] - 28;
    c.save(); c.globalAlpha = Math.max(0, a); var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#fffdf0'); g.addColorStop(0.55, '#d9c2ff'); g.addColorStop(0.85, 'rgba(122,82,224,.9)'); g.addColorStop(1, 'rgba(122,82,224,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (var i = 0; i < 40; i++) { var an = i * 2.4 + e * 3, d = ((i * 37) % 100) / 100 * r; sparkle(c, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.8, 6 + i % 5, 1); }
    c.restore();
  }
  // the mysterious dragon egg, on a cushion on the bedroom dresser (issue #73): bedazzled cardboard, with a slow glow
  function dragonEgg(c, x, y, t) {
    var pulse = prefs.reducedMotion ? 0.6 : 0.6 + 0.4 * Math.sin(t * 1.6);
    LIGHTS.push([x, y - 26, 80, 0.5 + 0.25 * pulse]);
    c.save(); c.lineWidth = 1.2; c.strokeStyle = SOFT;
    c.beginPath(); c.ellipse(x, y - 5, 25, 7, 0, 0, 7); c.fillStyle = lin(c, 0, y - 12, 0, y + 2, '#d65a7a', '#8e2f4e'); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x, y - 54); c.bezierCurveTo(x + 15, y - 54, x + 21, y - 32, x + 19, y - 21); c.bezierCurveTo(x + 17, y - 5, x - 17, y - 5, x - 19, y - 21); c.bezierCurveTo(x - 21, y - 32, x - 15, y - 54, x, y - 54); c.closePath();
    c.fillStyle = lin(c, x - 18, y - 50, x + 18, y - 6, '#8ff0d2', '#5a3fb0'); c.fill(); c.stroke();
    c.save(); c.clip(); c.strokeStyle = 'rgba(30,20,80,.45)'; c.lineWidth = 1;   // scales
    for (var j = 0; j < 7; j++) for (var i = -3; i <= 3; i++) { c.beginPath(); c.arc(x + i * 9 + (j % 2 ? 4.5 : 0), y - 50 + j * 7, 4.8, 0.15, Math.PI - 0.15); c.stroke(); }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(x - 7, y - 40, 3, 7, 0.35, 0, 7); c.fill();
    [['#ffd23f', 6, -36], ['#ff6ad5', -4, -24], ['#5ec2f0', 8, -20]].forEach(function (g) { c.fillStyle = g[0]; c.beginPath(); c.arc(x + g[1], y + g[2], 2.3, 0, 7); c.fill(); });   // glued-on gems
    sparkle(c, x + 17, y - 48, 6, pulse); sparkle(c, x - 21, y - 34, 4, 1.2 - pulse);
    c.restore();
  }
  function nightstand(c) {
    var r = rng(97), x = 150, y = 340;
    c.fillStyle = 'rgba(40,25,10,.28)'; c.beginPath(); c.ellipse(x + 34, y + 70, 42, 6, 0, 0, 7); c.fill();
    plank(c, x, y, 68, 68, '#b8834f', '#7a4e28', r, false); plank(c, x + 6, y + 12, 56, 24, '#c99a63', '#8e5f30', r, false);
    c.fillStyle = '#e8c86a'; c.beginPath(); c.arc(x + 34, y + 24, 2.6, 0, 7); c.fill();
    lampShape(c, x + 34, y, 48, true); LIGHTS.push([x + 34, y - 52, 200, 0.85]);
    c.fillStyle = '#3fa7c9'; c.fillRect(x + 50, y - 10, 12, 10); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 56, y - 5, 3.4, 0, 7); c.fill();   // alarm clock
  }
  function frontDoor(c, r) {
    var x = 258, y = 64, w = 76, h = 188, col = '#3f7f6e', dk = '#2a5a4c';
    // the trim around the door, then a shadow so the door sits back in its frame
    plank(c, x - 12, y - 12, w + 24, 12, '#f3ead8', '#cdbb98', r, false);
    plank(c, x - 12, y, 12, h, '#f3ead8', '#cdbb98', r, true); plank(c, x + w, y, 12, h, '#f3ead8', '#cdbb98', r, true);
    c.fillStyle = 'rgba(40,30,15,.3)'; c.fillRect(x, y, w, h);
    c.beginPath(); c.rect(x + 2, y + 2, w - 2, h - 2); c.fillStyle = lin(c, x, 0, x + w, 0, mix(col, '#ffffff', 0.12), col); c.fill();
    c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x + w - 6, y + 2, 4, h - 2);
    // the window: glass with a screen behind it, divided into four
    var gx = 268, gy = 84, gw = 56, gh = 72;
    c.beginPath(); c.rect(gx - 3, gy - 3, gw + 6, gh + 6); c.fillStyle = dk; c.fill();
    c.beginPath(); c.rect(gx, gy, gw, gh); c.fillStyle = lin(c, gx, gy, gx + gw, gy + gh, '#d6eef8', '#94c2d8'); c.fill();
    c.strokeStyle = 'rgba(60,60,70,.18)'; c.lineWidth = 0.5; for (var m = gx + 2; m < gx + gw; m += 3) { c.beginPath(); c.moveTo(m, gy); c.lineTo(m, gy + gh); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(gx + 3, gy + 3); c.lineTo(gx + 26, gy + 3); c.lineTo(gx + 3, gy + 30); c.closePath(); c.fill();
    c.strokeStyle = dk; c.lineWidth = 3; c.beginPath(); c.moveTo(gx + gw / 2, gy); c.lineTo(gx + gw / 2, gy + gh); c.moveTo(gx, gy + gh / 2); c.lineTo(gx + gw, gy + gh / 2); c.stroke();
    // two raised panels below
    [[268, 172], [268, 212]].forEach(function (pn) {
      c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(pn[0], pn[1], 56, 32);
      c.fillStyle = lin(c, 0, pn[1], 0, pn[1] + 30, mix(col, '#ffffff', 0.18), mix(col, '#000000', 0.06)); c.fillRect(pn[0] + 2, pn[1] + 2, 52, 28);
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(pn[0] + 2, pn[1] + 30); c.lineTo(pn[0] + 2, pn[1] + 2); c.lineTo(pn[0] + 54, pn[1] + 2); c.stroke();
    });
    // brass knob, keyhole plate, kick plate and hinges
    c.fillStyle = lin(c, 0, 236, 0, 250, '#e8c86a', '#a8822a'); c.fillRect(x + 4, 244, w - 6, 8);
    c.fillStyle = '#b8902e'; c.fillRect(x + w - 14, 158, 6, 20);
    c.beginPath(); c.arc(x + w - 11, 164, 4.6, 0, 7); c.fillStyle = rad(c, x + w - 11, 164, 5, '#fff0b0', '#b8902e'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = '#3b2a1a'; c.fillRect(x + w - 12, 171, 2, 4);
    c.fillStyle = '#8a8f96'; c.fillRect(x + 1, 90, 3, 12); c.fillRect(x + 1, 220, 3, 12);
  }
  // the door to the garage, at the kitchen end: planks with a cross brace, like the garage's own door on the map
  function garageDoor(c) {
    var r = rng(93), x = 26, y = 64, w = 74, h = 188;
    plank(c, x - 12, y - 12, w + 24, 12, '#f3ead8', '#cdbb98', r, false); plank(c, x - 12, y, 12, h, '#f3ead8', '#cdbb98', r, true); plank(c, x + w, y, 12, h, '#f3ead8', '#cdbb98', r, true);
    for (var i = 0; i < 5; i++) plank(c, x + i * w / 5, y, w / 5, h, i % 2 ? '#b07a48' : '#bb8652', '#80532e', r, true);
    c.strokeStyle = SOFT; c.lineWidth = 11; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x + 6, y + h - 20); c.lineTo(x + w - 6, y + 62); c.stroke(); c.strokeStyle = '#d3a066'; c.lineWidth = 9; c.beginPath(); c.moveTo(x + 6, y + h - 20); c.lineTo(x + w - 6, y + 62); c.stroke(); c.lineCap = 'round';
    [y + 52, y + h - 24].forEach(function (by) { plank(c, x + 2, by, w - 4, 11, '#d8a86e', '#9c6c3a', r, false); });
    c.beginPath(); c.arc(x + w - 11, y + 98, 4.6, 0, 7); c.fillStyle = rad(c, x + w - 11, y + 98, 5, '#fff0b0', '#b8902e'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
  }
  function doormat(c) {   // on the floor in front of the door
    var y = 314; c.beginPath(); c.moveTo(262, y); c.lineTo(342, y); c.lineTo(346, y + 16); c.lineTo(256, y + 16); c.closePath();
    c.fillStyle = lin(c, 0, y, 0, y + 16, '#b9864a', '#8e5f30'); c.fill(); c.strokeStyle = 'rgba(60,35,15,.5)'; c.lineWidth = 1; c.stroke();
    c.strokeStyle = 'rgba(255,230,180,.45)'; c.lineWidth = 0.8; for (var k = 0; k < 8; k++) { c.beginPath(); c.moveTo(268 + k * 10, y + 3); c.lineTo(266 + k * 10.6, y + 13); c.stroke(); }
  }
  // the bookshelf as a piece of furniture standing on the floor: a side panel shows its depth
  function bookshelf(c, x, yb) {
    var r = rng(84), w = 96, h = 196, y = yb - h, d = 12;
    c.fillStyle = 'rgba(40,25,10,.3)'; c.beginPath(); c.ellipse(x + w / 2 - 4, yb + 2, w * 0.66, 8, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - d, y + d * 0.6); c.lineTo(x - d, yb - 2); c.lineTo(x, yb); c.closePath(); c.fillStyle = lin(c, x - d, 0, x, 0, '#5a3a20', '#7a5030'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w - d, y + d * 0.6); c.lineTo(x - d, y + d * 0.6); c.closePath(); c.fillStyle = '#b8834f'; c.fill(); c.stroke();
    plank(c, x, y, w, h, '#9a6a3e', '#6e4628', r, true);
    for (var sh = 0; sh < 4; sh++) {
      var sy = y + 10 + sh * 46; c.fillStyle = lin(c, 0, sy, 0, sy + 38, '#3a2412', '#5e3c22'); c.fillRect(x + 7, sy, w - 14, 38);
      var px = x + 9, stop = x + w - 9 - (sh === 1 ? 28 : sh === 3 ? 20 : 0);
      for (var k = 0; px < stop - 6; k++) {
        var bw = Math.min(stop - px, 7 + ((k * 7 + sh * 3) % 5)), bh = 25 + ((k * 5 + sh) % 10), col = ['#1d3fbf', '#f0a020', '#d7263d', '#2fa58f', '#8c52ff', '#e0703c'][(k + sh * 2) % 6], lean = (k + sh) % 7 === 3;
        c.save(); if (lean) { c.translate(px, sy + 38); c.rotate(-0.18); c.translate(-px, -(sy + 38)); }
        c.fillStyle = lin(c, px, 0, px + bw, 0, mix(col, '#ffffff', 0.25), mix(col, '#000000', 0.25)); c.fillRect(px, sy + 38 - bh, bw, bh);
        c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(px + 1, sy + 42 - bh, bw - 2, 1.5); c.restore(); px += bw + (lean ? 4 : 1);
      }
      plank(c, x + 4, sy + 38, w - 8, 6, '#b8834f', '#7a4e28', r, false);
    }
    plantPot(c, x + w - 24, y + 102, 0.3, 0);
    c.fillStyle = '#e8d6b0'; c.beginPath(); c.arc(x + w - 20, y + 186 - 4, 7, 0, 7); c.fill();   // a little globe on the bottom shelf
    c.fillStyle = '#3fa7c9'; c.beginPath(); c.arc(x + w - 20, y + 186 - 4, 6, 0, 7); c.fill(); c.fillStyle = '#7cc64a'; c.beginPath(); c.arc(x + w - 22, y + 180, 2.6, 0, 7); c.arc(x + w - 17, y + 186, 2, 0, 7); c.fill();
  }
  function kitchen(c, r) {
    // the window over the sink, with the season outside
    var kx = 156, ky = 78, kw = 70, kh = 70;
    c.save(); c.beginPath(); c.rect(kx, ky, kw, kh); c.clip(); outside(c, kx - 60, ky, kw + 120, kh + 40); c.restore();
    plank(c, kx - 6, ky - 6, kw + 12, 6, '#f3ead8', '#d4c3a2', r, false); plank(c, kx - 6, ky + kh, kw + 12, 6, '#f3ead8', '#d4c3a2', r, false);
    plank(c, kx - 6, ky, 6, kh, '#f3ead8', '#d4c3a2', r, true); plank(c, kx + kw, ky, 6, kh, '#f3ead8', '#d4c3a2', r, true); plank(c, kx + kw / 2 - 2, ky, 4, kh, '#f3ead8', '#d4c3a2', r, true);
    // cupboards above the stove
    for (var u = 0; u < 2; u++) { plank(c, 78 + u * 36, 62, 34, 64, '#e8dcc4', '#bfae8c', r, true); c.fillStyle = '#8a7350'; c.fillRect(78 + u * 36 + (u ? 4 : 26), 112, 3, 9); }
    // the fridge
    c.fillStyle = 'rgba(40,25,10,.25)'; c.fillRect(20, 58, 56, 198);
    c.beginPath(); if (c.roundRect) c.roundRect(14, 52, 56, 200, 7); else c.rect(14, 52, 56, 200); c.fillStyle = lin(c, 14, 0, 70, 0, '#f4f7f8', '#cdd6da'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    c.beginPath(); c.moveTo(14, 118); c.lineTo(70, 118); c.stroke(); c.fillStyle = '#8f9aa0'; c.fillRect(60, 80, 4, 26); c.fillRect(60, 130, 4, 36);
    // base cabinets and the counter top
    for (var b = 0; b < 5; b++) plank(c, 74 + b * 34, 200, 34, 52, b % 2 ? '#d8c6a2' : '#e2d0ac', '#a8916a', r, true);
    [1, 3].forEach(function (b) { c.fillStyle = '#8a7350'; c.fillRect(74 + b * 34 + 15, 214, 4, 3); });
    c.fillStyle = lin(c, 0, 192, 0, 202, '#9aa6ac', '#6c787e'); c.fillRect(70, 192, 178, 10); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(70, 192, 178, 2);
    // the stove: oven door and four burners
    c.beginPath(); c.rect(78, 204, 62, 46); c.fillStyle = lin(c, 0, 204, 0, 250, '#3b3f44', '#24272b'); c.fill(); c.beginPath(); c.rect(86, 214, 46, 24); c.fillStyle = 'rgba(255,170,80,.15)'; c.fill(); c.strokeStyle = '#8f9aa0'; c.lineWidth = 1.4; c.stroke();
    c.fillStyle = '#8f9aa0'; c.fillRect(88, 208, 42, 2.5);
    [[90, 196], [106, 195], [122, 196], [136, 195]].forEach(function (k) { c.strokeStyle = '#2a2d31'; c.lineWidth = 2; c.beginPath(); c.ellipse(k[0], k[1], 6, 2, 0, 0, 7); c.stroke(); });
    // a kettle on the stove and the sink with its tap
    c.beginPath(); c.ellipse(106, 188, 9, 7, 0, 0, 7); c.fillStyle = lin(c, 97, 0, 115, 0, '#e85a4a', '#a83228'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = '#3b2a1a'; c.lineWidth = 1.6; c.beginPath(); c.arc(106, 182, 5, Math.PI, 0); c.stroke();
    c.fillStyle = 'rgba(40,50,60,.35)'; c.beginPath(); c.ellipse(191, 196, 22, 3.5, 0, 0, 7); c.fill();
    c.strokeStyle = '#9aa6ac'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(191, 193); c.lineTo(191, 178); c.quadraticCurveTo(191, 172, 198, 174); c.stroke();
  }
  // the dining table: a long plank table with chairs on both sides and a lamp hanging over it
  function diningTable(c) {
    var r = rng(89), tx = 90, ty = 386, tw = 200;
    function backChair(x) {   // a chair on the far side: only its back shows over the table
      plank(c, x, ty - 62, 6, 60, '#b8834f', '#7a4e28', r, true); plank(c, x + 30, ty - 62, 6, 60, '#b8834f', '#7a4e28', r, true);
      for (var k = 0; k < 3; k++) plank(c, x + 2, ty - 58 + k * 14, 32, 6, '#c99a63', '#8e5f30', r, false);
    }
    function frontChair(x) {   // a chair on the near side, seen from behind
      plank(c, x, ty + 20, 40, 9, '#c99a63', '#8e5f30', r, false);
      [x + 2, x + 33].forEach(function (lx) { plank(c, lx, ty + 28, 5, 40, '#9a6a3e', '#6e4628', r, true); });
      plank(c, x, ty - 14, 6, 82, '#b8834f', '#7a4e28', r, true); plank(c, x + 34, ty - 14, 6, 82, '#b8834f', '#7a4e28', r, true);
      for (var k = 0; k < 3; k++) plank(c, x + 2, ty - 10 + k * 13, 36, 6, '#c99a63', '#8e5f30', r, false);
    }
    c.fillStyle = 'rgba(40,25,10,.25)'; c.beginPath(); c.ellipse(tx + tw / 2 + 8, ty + 74, tw * 0.62, 12, 0, 0, 7); c.fill();
    backChair(tx + 34); backChair(tx + tw - 70);
    [tx + 12, tx + tw - 20].forEach(function (lx) { plank(c, lx, ty + 10, 9, 62, '#9a6a3e', '#6e4628', r, true); });
    c.beginPath(); c.moveTo(tx - 8, ty + 12); c.lineTo(tx + tw + 8, ty + 12); c.lineTo(tx + tw - 4, ty - 10); c.lineTo(tx + 4, ty - 10); c.closePath(); c.fillStyle = lin(c, 0, ty - 10, 0, ty + 12, '#dcaa6e', '#b8834f'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    for (var g = 1; g < 4; g++) { c.strokeStyle = 'rgba(120,75,35,.25)'; c.beginPath(); c.moveTo(tx + 4 + g * 2, ty - 10 + g * 5.5); c.lineTo(tx + tw - 4 - g * 2, ty - 10 + g * 5.5); c.stroke(); }
    plank(c, tx - 8, ty + 12, tw + 16, 9, '#b8834f', '#7a4e28', r, false);
    // a runner, a jug of water, a bowl of fruit and two plates
    c.beginPath(); c.moveTo(tx + 70, ty - 9); c.lineTo(tx + 130, ty - 9); c.lineTo(tx + 136, ty + 11); c.lineTo(tx + 64, ty + 11); c.closePath(); c.fillStyle = 'rgba(255,250,240,.92)'; c.fill();
    [tx + 40, tx + tw - 40].forEach(function (px) { c.fillStyle = '#fbf8f0'; c.beginPath(); c.ellipse(px, ty + 1, 13, 4.5, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(120,100,70,.4)'; c.lineWidth = 0.7; c.stroke(); });
    c.beginPath(); c.moveTo(tx + 80, ty - 30); c.lineTo(tx + 94, ty - 30); c.lineTo(tx + 97, ty + 3); c.lineTo(tx + 77, ty + 3); c.closePath(); c.fillStyle = lin(c, tx + 77, 0, tx + 97, 0, '#9fd6ea', '#3a8fb8'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.8; c.stroke();
    c.beginPath(); c.ellipse(tx + 118, ty - 1, 16, 7, 0, 0, Math.PI); c.fillStyle = '#f0a020'; c.fill(); c.stroke();
    ['#e04e40', '#ffd23f', '#7cc64a', '#e04e40'].forEach(function (col, k) { c.fillStyle = col; c.beginPath(); c.arc(tx + 108 + k * 7, ty - 4 - (k % 2) * 3, 4.4, 0, 7); c.fill(); });
    frontChair(tx + 30); frontChair(tx + tw - 70);
    // the hanging lamp
    var lx2 = tx + tw / 2, ly = 190; c.strokeStyle = '#3b2a1a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(lx2, 0); c.lineTo(lx2, ly); c.stroke();
    c.beginPath(); c.moveTo(lx2 - 8, ly); c.lineTo(lx2 + 8, ly); c.lineTo(lx2 + 26, ly + 22); c.lineTo(lx2 - 26, ly + 22); c.closePath(); c.fillStyle = lin(c, lx2 - 26, 0, lx2 + 26, 0, '#3fa58f', '#24806c'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 0.9; c.stroke();
    c.fillStyle = isNight(S.time || 0) ? '#fff3b0' : '#f3e6c0'; c.beginPath(); c.ellipse(lx2, ly + 22, 24, 4, 0, 0, 7); c.fill();
    if (isNight(S.time || 0)) LIGHTS.push([lx2, ly + 30, 170, 0.8]);
  }

  // lights after dark: lamps and lanterns make warm pools through the night tint; lit windows at the market
  function placeGlow(c) {
    var tm = S.time || 0, dark = placeOf() === 'market' ? marketLit() : isNight(tm);
    if (!dark) return;
    c.save(); c.globalCompositeOperation = 'lighter';
    if (placeOf() === 'market') GLOWS.forEach(function (gw) { c.fillStyle = 'rgba(255,190,90,.45)'; c.fillRect(gw[0], gw[1], gw[2], gw[3]); });
    LIGHTS.forEach(function (L) {
      var g = c.createRadialGradient(L[0], L[1], 0, L[0], L[1], L[2]); g.addColorStop(0, 'rgba(255,214,130,' + (0.55 * L[3]).toFixed(3) + ')'); g.addColorStop(0.35, 'rgba(255,190,100,' + (0.2 * L[3]).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,180,90,0)');
      c.fillStyle = g; c.beginPath(); c.arc(L[0], L[1], L[2], 0, 7); c.fill();
    });
    if (placeOf() === 'market') POSTS.forEach(function (p) {   // a pool of light on the cobbles under each lantern
      var g = c.createRadialGradient(p[0], p[1] - 6, 0, p[0], p[1] - 6, 110); g.addColorStop(0, 'rgba(255,200,110,.28)'); g.addColorStop(1, 'rgba(255,200,110,0)');
      c.fillStyle = g; c.beginPath(); c.ellipse(p[0], p[1] - 6, 110, 40, 0, 0, 7); c.fill();
    });
    c.restore();
  }
  // ---------- the woods: through the back gate, north of the pond ----------
  // One big wood that Kreos walks through and the view follows: old trees everywhere, with needle paths winding
  // between a few clearings (M.woodsMap lays them out once per farm, a grid of clearings joined by paths).
  // The back gate is at the bottom; the cave is in the rocks by the farthest clearing, waiting to be found.
  // Broadleaf trees follow the season like the ones on the map; pines stay green and hold the snow.
  // Everything is in woods coordinates: the whole wood is cols*W by rows*H, and each clearing's square of it is W x H.
  function WMAP() { return M.woodsMap(S.cave.seed); }
  function woodsHere() { return M.woodsTile(S); }
  function wSize() { var cx = 0, cy = 0; WMAP().tiles.forEach(function (T) { cx = Math.max(cx, T.x + 1); cy = Math.max(cy, T.y + 1); }); return [cx * W, cy * H]; }
  function wTileAt(wx, wy) { var tx = Math.floor(wx / W), ty = Math.floor(wy / H), r = null; WMAP().tiles.forEach(function (T) { if (T.x === tx && T.y === ty) r = T; }); return r; }
  var WL_CACHE = {};
  // the layout of the whole wood: clearings, the paths between them, the gate, the cave, trees, ferns and stones
  function woodsLayout() {
    var seed = S.cave.seed; if (WL_CACHE[seed]) return WL_CACHE[seed];
    var Wm = WMAP(), sz = wSize(), r = rng(1 + seed % 2147483000), L = { sz: sz, ctr: [], paths: [], trees: [], deco: [], buckets: {} };
    Wm.tiles.forEach(function (T) { L.ctr[T.id] = [T.x * W + 400 + (r() - 0.5) * 200, T.y * H + 330 + (r() - 0.5) * 110]; });
    var S0 = Wm.tiles[Wm.start], Tc = Wm.tiles[Wm.cave];
    L.ctr[S0.id][1] = Math.min(L.ctr[S0.id][1], S0.y * H + 320);
    L.gate = [S0.x * W + 400, sz[1]];
    L.cave = [L.ctr[Tc.id][0] + 120, L.ctr[Tc.id][1] - 60];   // the cave mouth, in the rocks up the slope from the clearing
    L.caveFront = [L.cave[0] - 40, L.cave[1] + 52];   // where Kreos stands to look in
    var addPath = function (a, b, bend) {
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, ctl = [mx - dy / d * bend, my + dx / d * bend], pts = [];
      for (var u = 0; u <= 1.0001; u += 0.02) pts.push([(1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * ctl[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * ctl[1] + u * u * b[1]]);
      L.paths.push({ d: 'M' + a[0] + ' ' + a[1] + 'Q' + ctl[0] + ' ' + ctl[1] + ' ' + b[0] + ' ' + b[1], pts: pts });
    };
    Wm.tiles.forEach(function (T) { ['e', 's'].forEach(function (d) { if (T.doors[d] !== undefined) addPath(L.ctr[T.id], L.ctr[T.doors[d]], (r() - 0.5) * 160); }); });
    addPath(L.ctr[S0.id], [L.gate[0], sz[1] + 20], (r() - 0.5) * 120);   // down to the gate
    addPath(L.ctr[Tc.id], L.caveFront, 20);   // up to the cave
    L.near = function (x, y, gap) {   // close to a path or a clearing?
      for (var i = 0; i < L.paths.length; i++) { var P = L.paths[i].pts; for (var j = 0; j < P.length; j++) if (Math.abs(x - P[j][0]) < gap && Math.hypot(x - P[j][0], (y - P[j][1]) * 1.3) < gap) return true; }
      return L.ctr.some(function (c) { return Math.hypot((x - c[0]) / 1.5, y - c[1]) < gap + 50; });
    };
    var nearCave = function (x, y) { return Math.abs(x - L.cave[0]) < 210 && y > L.cave[1] - 200 && y < L.cave[1] + 170; };
    var nearGate = function (x, y) { return Math.abs(x - L.gate[0]) < 160 && y > sz[1] - 190; };
    // trees: all over, thick at the top where the wood goes on, never on the paths
    for (var n = 0; n < 5000 && L.trees.length < 330; n++) {
      var x = -40 + r() * (sz[0] + 80), y = 40 + r() * (sz[1] - 50), k = 1 + r() * 0.45;
      if (L.near(x, y, 66) || nearCave(x, y) || nearGate(x, y)) continue;
      var gap = y < 150 ? 46 : 84;
      if (L.trees.some(function (o) { return Math.abs(x - o[0]) < gap && Math.hypot(x - o[0], (y - o[1]) * 1.7) < gap; })) continue;
      L.trees.push([x, y, y < 150 ? k * 0.85 : k, r() < 0.5 ? 1 : 0, Math.floor(r() * 6)]);
    }
    L.trees.forEach(function (o) { var key = Math.floor(o[0] / 100) + ',' + Math.floor(o[1] / 100); (L.buckets[key] = L.buckets[key] || []).push(o); });
    // the little things on the ground
    for (var f = 0; f < 140; f++) { var fx = r() * sz[0], fy = 160 + r() * (sz[1] - 200), k2 = r(), kind = k2 < 0.6 ? 'fern' : k2 < 0.85 ? 'stone' : k2 < 0.93 ? 'log' : 'shrooms'; if (L.near(fx, fy, kind === 'log' ? 90 : 46) || nearCave(fx, fy) || nearGate(fx, fy)) continue; L.deco.push([kind, fx, fy, r() * 1000]); }
    return (WL_CACHE[seed] = L);
  }
  // where Kreos can stand: anywhere between the trees, inside the wood, not in the rocks of the cave or through the fence
  function wFree(x, y) {
    var L = woodsLayout(), sz = L.sz;
    if (x < 36 || x > sz[0] - 36 || y < 150 || y > sz[1] - 4) return false;
    if (y > sz[1] - 34 && Math.abs(x - L.gate[0]) > 40) return false;   // the fence, but for the gate
    if (Math.abs(x - L.cave[0]) < 140 && y > L.cave[1] - 160 && y < L.cave[1] + 14) return false;   // the rocks around the cave
    var bx = Math.floor(x / 100), by = Math.floor(y / 100);
    for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var b = L.buckets[(bx + i) + ',' + (by + j)]; if (b) for (var q = 0; q < b.length; q++) { var o = b[q], rx = 22 * o[2], ry = 10 * o[2]; if (Math.pow((x - o[0]) / rx, 2) + Math.pow((y - o[1]) / ry, 2) < 1) return false; } }
    return true;
  }
  // walking is quick on the paths and in the clearings, and slow in among the trees
  var PACE = { path: 1.3, trees: 0.6 };
  function woodsPace(x, y) { return woodsLayout().near(x, y, 34) ? PACE.path : PACE.trees; }
  // a way between two spots, round the trees: a grid search, then straightened out wherever the way is clear
  var WGRID = { seed: null }, WG = 20;
  function wGrid() {
    if (WGRID.seed === S.cave.seed) return WGRID; var sz = wSize(), cols = Math.ceil(sz[0] / WG), rows = Math.ceil(sz[1] / WG), free = new Uint8Array(cols * rows), L = woodsLayout(), onPath = new Uint8Array(cols * rows);
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) { var x = i * WG + WG / 2, y = j * WG + WG / 2; free[j * cols + i] = wFree(x, y) ? 1 : 0; onPath[j * cols + i] = L.near(x, y, 30) ? 1 : 0; }
    WGRID = { seed: S.cave.seed, cols: cols, rows: rows, free: free, onPath: onPath }; return WGRID;
  }
  function wClear(a, b) { var d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 8); for (var i = 1; i <= n; i++) if (!wFree(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; }
  function wRoute(a, b) {
    var G = wGrid(), C = G.cols, cell = function (p) { return Math.max(0, Math.min(G.rows - 1, Math.floor(p[1] / WG))) * C + Math.max(0, Math.min(C - 1, Math.floor(p[0] / WG))); };
    var snap = function (id) { if (G.free[id]) return id; var x0 = id % C, y0 = Math.floor(id / C); for (var r = 1; r < 8; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var x = x0 + dx, y = y0 + dy; if (x >= 0 && y >= 0 && x < C && y < G.rows && G.free[y * C + x]) return y * C + x; } return -1; };
    var s0 = snap(cell(a)), g0 = snap(cell(b)); if (s0 < 0 || g0 < 0) return null;
    var gx = g0 % C, gy = Math.floor(g0 / C), cost = new Float32Array(C * G.rows).fill(1e9), from = new Int32Array(C * G.rows).fill(-1), heap = [[0, s0]]; cost[s0] = 0;
    var push = function (it) { heap.push(it); var i = heap.length - 1; while (i > 0) { var p = (i - 1) >> 1; if (heap[p][0] <= it[0]) break; heap[i] = heap[p]; i = p; } heap[i] = it; };
    var pop = function () { var top = heap[0], last = heap.pop(); if (heap.length) { var i = 0; for (;;) { var l = 2 * i + 1, rr = l + 1, m = i; if (l < heap.length && heap[l][0] < (m === i ? last[0] : heap[m][0])) m = l; if (rr < heap.length && heap[rr][0] < (m === i ? last[0] : heap[m][0])) m = rr; if (m === i) break; heap[i] = heap[m]; i = m; } heap[i] = last; } return top; };
    var found = false;
    while (heap.length) {
      var it = pop(), id = it[1]; if (id === g0) { found = true; break; }
      var x = id % C, y = Math.floor(id / C), base = cost[id];
      if (it[0] - Math.hypot(x - gx, y - gy) * 0.8 > base + 1e-3) continue;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; var nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= C || ny >= G.rows) continue; var nid = ny * C + nx; if (!G.free[nid]) continue;
        if (dx && dy && (!G.free[y * C + nx] || !G.free[ny * C + x])) continue;
        var nc = base + (dx && dy ? 1.414 : 1) * (G.onPath[nid] ? 0.8 : 0.8 * PACE.path / PACE.trees);   // the quickest way, not the shortest: usually along the paths
        if (nc < cost[nid]) { cost[nid] = nc; from[nid] = id; push([nc + Math.hypot(nx - gx, ny - gy) * 0.8, nid]); }
      }
    }
    if (!found) return null;
    var cells = []; for (var c = g0; c >= 0; c = from[c]) cells.unshift([(c % C) * WG + WG / 2, Math.floor(c / C) * WG + WG / 2]);
    var end = wFree(b[0], b[1]) ? [b[0], b[1]] : cells[cells.length - 1]; cells[cells.length - 1] = end;
    var out = [], at = [a[0], a[1]], i = 0;
    var time = function (p, q) { var d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(d / 12)), sum = 0; for (var u = 0; u < n; u++) { var m = (u + 0.5) / n, cx = Math.floor((p[0] + (q[0] - p[0]) * m) / WG), cy = Math.floor((p[1] + (q[1] - p[1]) * m) / WG); sum += d / n / (G.onPath[cy * C + cx] ? PACE.path : PACE.trees); } return sum; };
    while (i < cells.length - 1) { var j = i + 1, spent = time(at, cells[j]); while (j + 1 < cells.length && wClear(at, cells[j + 1]) && time(at, cells[j + 1]) <= (spent + time(cells[j], cells[j + 1])) * 1.02) { spent = Math.min(spent + time(cells[j], cells[j + 1]), time(at, cells[j + 1])); j++; } out.push(cells[j]); at = cells[j]; i = j; }
    if (!out.length) out.push(end);
    return out;
  }
  // a walk to a spot anywhere in the woods
  function woodsWalkTo(wx, wy, then) {
    var pts = wRoute([HK.x, HK.y], [wx, wy]); if (!pts) return toast('The trees are too thick that way.');
    HK.free = true; hkGo(pts, function () { HK.free = false; if (then) then(); });
  }
  // keep the game's idea of which clearing Kreos is in up to date as he walks through the wood (a few steps past the line, so it doesn't flicker)
  function woodsTrack() {
    var at = S.woods.at, T = wTileAt(HK.x, HK.y);
    if (!T && HK.phase === 'walk') return;   // (out through the gate)
    if (!T) { var Tc = WMAP().tiles[at], c0 = woodsLayout().ctr[Tc.id]; HK.x = c0[0]; HK.y = c0[1]; return; }
    if (T.id === at) return;
    var O = WMAP().tiles[at], m = 24; if (HK.x > O.x * W - m && HK.x < O.x * W + W + m && HK.y > O.y * H - m && HK.y < O.y * H + H + m) return;
    var r = M.act(S, 'woodsEnter', T.id); if (!r.ok) return;
    advance(HOUR / 12); save(); render();
    if (r.found) { tab = 'forest'; render('tab-forest'); toast('What’s that in the rocks? A cave! Tap it to go in.'); }
  }
  var WCAM = { x: 0, y: 0, snap: true };
  function woodsCam() {
    var sz = wSize(), tx = Math.max(0, Math.min(sz[0] - W, HK.x - W / 2)), ty = Math.max(0, Math.min(sz[1] - H, HK.y - H * 0.62));
    if (WCAM.snap || prefs.reducedMotion) { WCAM.x = tx; WCAM.y = ty; WCAM.snap = false; } else { WCAM.x += (tx - WCAM.x) * 0.12; WCAM.y += (ty - WCAM.y) * 0.12; }
  }
  function woodsPt(x, y) { return [x + WCAM.x, y + WCAM.y]; }   // a tap on the screen, in the woods
  function woodsGatePt() { var g = woodsLayout().gate; return [g[0], g[1] - 46]; }
  function woodsCavePt() { return woodsLayout().caveFront.slice(); }
  function woodsStartAt(p) { HK.x = p[0]; HK.y = p[1]; HK.path = []; HK.phase = 'idle'; HK.free = false; WCAM.snap = true; WCAM.fresh = true; }
  // trees are drawn once each kind into a little picture of their own (coloured for the season), then placed all over
  var WSPR = {};
  function woodsSprite(key, w, h, ax, ay, draw) {
    var s = cv.width / W * 1.5, full = key + '|' + lookKey(LOOK) + '|' + cv.width, hit = WSPR[key]; if (hit && hit.key === full) return hit;
    var g = document.createElement('canvas'); g.width = Math.ceil(w * s); g.height = Math.ceil(h * s);
    var c = g.getContext('2d'); c.setTransform(s, 0, 0, s, ax * s, ay * s); c.lineJoin = 'round'; c.lineCap = 'round'; draw(c);
    recolor(g, LOOK, s, 0, 0); return (WSPR[key] = { key: full, cv: g, w: w, h: h, ax: ax, ay: ay });
  }
  function woodsTree(c, o) {   // o: x, y (foot of the trunk), size, pine?, which broadleaf
    var sp = o[3] ? woodsSprite('pine', 200, 200, 100, 186, function (cc) { pineTree(cc, 0, 0, 1, 0); }) : woodsSprite('leafy' + o[4], 210, 170, 100, 156, function (cc) { mapTree(cc, 0, 0, 3.4, 600 + o[4] * 7); });
    var m = o[2] * (o[3] ? 0.9 : 1); c.drawImage(sp.cv, o[0] - sp.ax * m, o[1] - sp.ay * m, sp.w * m, sp.h * m);
  }
  function pineTree(c, x, y, k, i) {
    var sn = LOOK ? LOOK.snow : 0;
    c.fillStyle = 'rgba(20,45,15,.3)'; c.beginPath(); c.ellipse(x + 14 * k, y + 3 * k, 46 * k, 12 * k, 0, 0, 7); c.fill();
    c.fillStyle = lin(c, x - 6 * k, 0, x + 6 * k, 0, '#8a5a34', '#4e321b'); c.fillRect(x - 6 * k, y - 34 * k, 12 * k, 36 * k);
    [[-22, 58, '#2a5a2c'], [-58, 48, '#31672f'], [-90, 38, '#3a7535'], [-118, 26, '#468440']].forEach(function (L, j) {
      var by = y + L[0] * k, hw = L[1] * k, h = 54 * k;
      c.beginPath(); c.moveTo(x - hw, by); c.quadraticCurveTo(x - hw * 0.4, by - h * 0.45, x, by - h); c.quadraticCurveTo(x + hw * 0.4, by - h * 0.45, x + hw, by);
      c.quadraticCurveTo(x, by + 8 * k, x - hw, by); c.closePath(); c.fillStyle = L[2]; c.fill();
      c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(x, by - h); c.quadraticCurveTo(x - hw * 0.4, by - h * 0.45, x - hw, by); c.lineTo(x - hw * 0.6, by + 2 * k); c.closePath(); c.fill();
      if (sn > 0.2) { c.fillStyle = 'rgba(250,252,255,' + Math.min(0.95, sn).toFixed(2) + ')'; c.beginPath(); c.moveTo(x - hw * 0.8, by - 3 * k); c.quadraticCurveTo(x - hw * 0.35, by - h * 0.4, x, by - h + 2 * k); c.quadraticCurveTo(x + hw * 0.35, by - h * 0.4, x + hw * 0.8, by - 3 * k); c.quadraticCurveTo(x, by - h * 0.3, x - hw * 0.8, by - 3 * k); c.fill(); }
    });
  }
  // a cave in a rocky bank, up the slope from the farthest clearing. It leads to a small make-believe dungeon.
  // (caveMouth0 draws it around CAVE; the woods move it to its spot in the wood)
  var CAVE = { x: 600, y: 300 };
  function caveMouth(c) {
    c.save(); c.translate(CAVE.x, CAVE.y); c.scale(1.4, 1.4); c.translate(-CAVE.x, -CAVE.y); caveMouth0(c); c.restore();
  }
  function caveMouth0(c) {
    var x = CAVE.x, y = CAVE.y, r = rng(61);
    c.fillStyle = 'rgba(120,90,50,.45)'; c.beginPath(); c.ellipse(x - 30, y + 26, 70, 16, -0.25, 0, 7); c.fill();   // a trodden patch of dirt at the way in
    c.fillStyle = 'rgba(25,35,20,.35)'; c.beginPath(); c.ellipse(x, y + 4, 96, 18, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(x - 96, y); c.quadraticCurveTo(x - 90, y - 70, x - 30, y - 92); c.quadraticCurveTo(x + 20, y - 108, x + 64, y - 80); c.quadraticCurveTo(x + 100, y - 52, x + 96, y); c.closePath();
    c.fillStyle = lin(c, 0, y - 104, 0, y, '#9a9890', '#6b6a62'); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1.2; c.stroke();
    for (var i = 0; i < 9; i++) { c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.ellipse(x - 70 + r() * 140, y - 20 - r() * 64, 10 + r() * 12, 5 + r() * 4, r() - 0.5, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(110,160,60,.75)'; c.beginPath(); c.ellipse(x - 20, y - 96, 40, 9, -0.1, 0, 7); c.fill(); c.beginPath(); c.ellipse(x + 48, y - 80, 26, 7, 0.4, 0, 7); c.fill();   // moss on top
    c.beginPath(); c.moveTo(x - 34, y + 1); c.quadraticCurveTo(x - 36, y - 50, x, y - 56); c.quadraticCurveTo(x + 36, y - 50, x + 34, y + 1); c.closePath();
    var g = c.createRadialGradient(x, y - 10, 4, x, y - 20, 50); g.addColorStop(0, '#000000'); g.addColorStop(0.7, '#050606'); g.addColorStop(1, '#1c1f1f'); c.fillStyle = g; c.fill(); c.strokeStyle = '#3a3934'; c.lineWidth = 4; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 38, y - 4); c.quadraticCurveTo(x - 40, y - 56, x, y - 62); c.quadraticCurveTo(x + 40, y - 56, x + 38, y - 4); c.stroke();   // a light rim of rock around the hole
    [[-44, 2, 12], [40, 3, 10], [-58, 4, 8]].forEach(function (p) { stone(c, x + p[0], y + p[1], p[2], p[2] * 0.6, r, true); });
  }
  function fern(c, x, y, k, r) {
    c.fillStyle = 'rgba(20,50,10,.22)'; c.beginPath(); c.ellipse(x, y + 2, 22 * k, 5 * k, 0, 0, 7); c.fill();
    for (var i = 0; i < 6; i++) { var a = -Math.PI / 2 + (i - 2.5) * 0.42, L = (22 + r() * 8) * k; c.strokeStyle = i % 2 ? '#4f9a3a' : '#3d8530'; c.lineWidth = 2.4 * k; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.8, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.55 + 4 * k); c.stroke(); }
  }
  function onCave(x, y) { if (placeOf() !== 'forest') return false; var w = woodsPt(x, y), C = woodsLayout().cave; return Math.abs(w[0] - C[0]) < 110 && w[1] > C[1] - 140 && w[1] < C[1] + 30; }
  function onWoodsGate(x, y) { if (placeOf() !== 'forest') return false; var w = woodsPt(x, y), g = woodsLayout().gate; return w[1] > g[1] - 50 && Math.abs(w[0] - g[0]) < 70; }
  // the ground of the wood, in pieces the size of the screen so it can be drawn once and kept: grass, moss,
  // the needle paths and clearings, ferns, stones and logs, the cave in its rocks, and the fence along the bottom
  var WCHUNK = null;   // the piece being drawn: its top left corner in the wood
  function woodsGround(c, g) {
    var L = woodsLayout(), ox = WCHUNK[0], oy = WCHUNK[1], sz = L.sz, sn = LOOK ? LOOK.snow : 0, r = rng(5 + ox * 7 + oy * 13);
    var vis = function (x, y, m) { return x > ox - m && x < ox + W + m && y > oy - m && y < oy + H + m; };
    c.translate(-ox, -oy);
    c.fillStyle = '#7cc848'; c.fillRect(ox, oy, W, H);
    c.save(); c.globalAlpha = 0.1; c.fillStyle = '#ffffff';   // the same soft stripes as the fields, carried on across the wood
    var k0 = Math.floor((ox - 0.6 * (oy + H)) / 64) * 64; for (var k = k0; k < ox + W; k += 64) { c.beginPath(); c.moveTo(k + 0.6 * oy, oy); c.lineTo(k + 32 + 0.6 * oy, oy); c.lineTo(k + 32 + 0.6 * (oy + H), oy + H); c.lineTo(k + 0.6 * (oy + H), oy + H); c.closePath(); c.fill(); }
    c.restore();
    L.trees.forEach(function (o) { if (vis(o[0], o[1], 260)) { c.fillStyle = 'rgba(40,96,34,.22)'; c.beginPath(); c.ellipse(o[0] + 10, o[1] - 6, 110 * o[2], 60 * o[2], 0, 0, 7); c.fill(); } });   // moss and shade under the trees
    for (var i = 0; i < 70; i++) { var x = ox + r() * W, y = oy + r() * H; c.strokeStyle = '#4f9a28'; c.lineWidth = 2; for (var j = -1; j <= 1; j++) { c.beginPath(); c.moveTo(x + j * 3, y); c.quadraticCurveTo(x + j * 4, y - 5, x + j * 6, y - 9); c.stroke(); } }
    if (oy < 240) { c.fillStyle = lin(c, 0, 0, 0, 240, '#244a22', 'rgba(36,74,34,0)'); c.fillRect(ox, 0, W, 240); }   // the wood goes on, darker, past the top
    var paths = L.paths.map(function (P) { return new Path2D(P.d); });
    paths.forEach(function (P) { c.strokeStyle = 'rgba(90,60,30,.25)'; c.lineWidth = 74; c.stroke(P); });
    L.ctr.forEach(function (p) { c.fillStyle = 'rgba(90,60,30,.25)'; c.beginPath(); c.ellipse(p[0], p[1], 110, 56, 0, 0, 7); c.fill(); });
    paths.forEach(function (P) { c.strokeStyle = '#b8956a'; c.lineWidth = 64; c.stroke(P); });
    L.ctr.forEach(function (p) { c.fillStyle = '#b8956a'; c.beginPath(); c.ellipse(p[0], p[1], 104, 50, 0, 0, 7); c.fill(); });
    paths.forEach(function (P) { c.strokeStyle = 'rgba(240,215,170,.35)'; c.lineWidth = 24; c.stroke(P); });
    L.paths.forEach(function (P) { P.pts.forEach(function (p) { if (!vis(p[0], p[1], 40)) return; for (var n = 0; n < 6; n++) { var nx = p[0] + (r() - 0.5) * 54, ny = p[1] + (r() - 0.5) * 40; c.strokeStyle = r() < 0.5 ? '#8a6238' : '#c9a170'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(nx, ny); c.lineTo(nx + (r() - 0.5) * 8, ny + (r() - 0.5) * 3); c.stroke(); } }); });   // needles
    L.deco.forEach(function (d) {
      var x = d[1], y = d[2], q = rng(1 + Math.floor(d[3])); if (!vis(x, y, 90)) return;
      if (d[0] === 'fern') fern(c, x, y, 0.8 + q() * 0.5, q);
      else if (d[0] === 'stone') stone(c, x, y, 10 + q() * 7, 6 + q() * 3, q, true);
      else if (d[0] === 'log') { c.save(); c.translate(x, y); c.rotate((q() - 0.5) * 0.3); c.fillStyle = 'rgba(30,50,15,.3)'; c.beginPath(); c.ellipse(4, 12, 74, 9, 0, 0, 7); c.fill();
        c.fillStyle = lin(c, 0, -10, 0, 12, '#9a6a3e', '#5e3c1e'); c.beginPath(); c.rect(-66, -10, 132, 22); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
        c.fillStyle = '#d9b27a'; c.beginPath(); c.ellipse(66, 1, 6, 11, 0, 0, 7); c.fill(); c.stroke(); c.strokeStyle = '#a8794a'; c.beginPath(); c.ellipse(66, 1, 3, 6, 0, 0, 7); c.stroke();
        c.fillStyle = 'rgba(110,160,60,.7)'; c.beginPath(); c.ellipse(-20, -9, 22, 4, 0, 0, 7); c.fill(); c.restore(); }
      else for (var mu = 0; mu < 7; mu++) { var a = mu / 7 * 6.28, ux = x + Math.cos(a) * 34, uy = y + Math.sin(a) * 14; c.fillStyle = '#efe6d2'; c.fillRect(ux - 1.5, uy - 6, 3, 7); c.fillStyle = mu % 2 ? '#d64a3a' : '#e8b04a'; c.beginPath(); c.ellipse(ux, uy - 7, 6, 4, 0, Math.PI, 0); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(ux - 2, uy - 8, 1, 0, 7); c.fill(); }
    });
    if (vis(L.cave[0], L.cave[1], 200)) { c.save(); c.translate(L.cave[0] - CAVE.x, L.cave[1] - CAVE.y); caveMouth(c); c.restore(); }
    if (oy + H >= sz[1]) {   // the fence and the open back gate along the bottom (the pond is behind it)
      var fr = rng(91), gx = L.gate[0], y0 = sz[1] - 4;
      [[ox - 20, gx - 48], [gx + 48, ox + W + 20]].forEach(function (seg) { if (seg[1] <= seg[0]) return; for (var k2 = 0; k2 < 2; k2++) plank(c, seg[0], y0 - 22 + k2 * 11, seg[1] - seg[0], 6, '#d8ad75', '#9c6c3a', fr, false);
        for (var px = Math.ceil(seg[0] / 48) * 48 + 8; px <= seg[1] - 8; px += 48) plank(c, px, y0 - 30, 9, 32, '#e2b882', '#8e5f30', fr, true); });
      if (vis(gx, y0, 80)) { plank(c, gx - 54, y0 - 34, 10, 38, '#e2b882', '#8e5f30', fr, true); plank(c, gx + 44, y0 - 34, 10, 38, '#e2b882', '#8e5f30', fr, true);
        c.save(); c.translate(gx + 54, y0); c.transform(0.45, -0.22, 0, 1, 0, 0);   // the gate, swung open toward the woods
        for (var gi = 0; gi < 5; gi++) plank(c, 2 + gi * 8, -32, 7, 32, '#e8c592', '#8e5f30', fr, true); plank(c, 0, -26, 42, 5, '#c99a63', '#86603a', fr, false); plank(c, 0, -11, 42, 5, '#c99a63', '#86603a', fr, false);
        c.restore(); }
    }
    if (sn > 0.12) { c.fillStyle = 'rgba(248,251,255,' + Math.min(0.6, (sn - 0.12) * 0.9).toFixed(2) + ')'; c.fillRect(ox, Math.max(oy, 150), W, H); }
    c.setTransform(1, 0, 0, 1, 0, 0); recolor(g, LOOK, cv.width / W, ox, oy);
  }
  // the little map of the woods in the corner: clearings Kreos has been to, the paths, the cave once found, and Kreos
  function woodsMini(c) {
    var Wm = WMAP(), Lw = woodsLayout(), cs = 22, x0 = 18, y0 = 16, seen = S.woods.seen || {}, sc = cs / W, sy = cs / H, cols = Lw.sz[0] / W, rows = Lw.sz[1] / H;
    c.save(); c.fillStyle = 'rgba(30,50,20,.7)'; c.strokeStyle = '#cfe8a0'; c.lineWidth = 2; c.beginPath(); c.rect(x0 - 8, y0 - 8, cols * cs + 16, rows * cs + 16); c.fill(); c.stroke();
    var known = function (T) { return seen[T.id] || T.id === S.woods.at; };
    c.strokeStyle = 'rgba(232,210,160,.9)'; c.lineWidth = 2.5;
    Wm.tiles.forEach(function (T) { if (!known(T)) return; Object.keys(T.doors).forEach(function (d) { var a = Lw.ctr[T.id], b = Lw.ctr[T.doors[d]]; c.beginPath(); c.moveTo(x0 + a[0] * sc, y0 + a[1] * sy); c.lineTo(x0 + (a[0] + b[0]) / 2 * sc, y0 + (a[1] + b[1]) / 2 * sy); c.stroke(); }); });
    Wm.tiles.forEach(function (T) { if (!known(T)) return; var p = Lw.ctr[T.id];
      c.fillStyle = '#5f9a44'; c.beginPath(); c.arc(x0 + p[0] * sc, y0 + p[1] * sy, 4, 0, 7); c.fill();
      if (T.cave && S.woods.found) { c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(x0 + Lw.cave[0] * sc, y0 + Lw.cave[1] * sy + 2, 4.5, Math.PI, 0); c.fill(); }
      if (T.id === Wm.start) { c.fillStyle = '#e2b882'; c.fillRect(x0 + Lw.gate[0] * sc - 4, y0 + Lw.sz[1] * sy - 3, 8, 3); } });
    c.fillStyle = '#8c52ff'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(x0 + HK.x * sc, y0 + HK.y * sy, 3.6, 0, 7); c.fill(); c.stroke();   // Kreos
    c.restore();
  }
  // arrow keys (or WASD) walk Kreos around the woods and the cave; walking off along a path goes on to the next place
  var KEYS = {};
  document.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable, k = { ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e', w: 'n', s: 's', a: 'w', d: 'e', W: 'n', S: 's', A: 'w', D: 'e' }[e.key];
    if (CUT && !typing && $('dialog').hidden && $('hero').hidden) {   // a cut scene: Enter or Space goes on, Escape skips it
      if (e.key === 'Escape') { e.preventDefault(); return cutEnd(); } if ((e.key === 'Enter' || e.key === ' ') && !(e.target.closest && e.target.closest('button,a'))) { e.preventDefault(); return e.repeat ? null : cutNext(); } if (k) { e.preventDefault(); return; }
    }
    if (battleOn() && !typing && $('dialog').hidden && $('hero').hidden && !(e.target.closest && e.target.closest('.tabs'))) {   // pick from the command window
      if (k) { e.preventDefault(); var nb = BCUR + { w: -1, e: 1, n: -3, s: 3 }[k]; if (nb >= 0 && nb < battleMenu().length) { BCUR = nb; fxSound('blip'); } return; }
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target.closest && e.target.closest('button,a'))) { e.preventDefault(); battlePick(BCUR); return; }
    }
    if (RPG() && !typing && !OVER && !DREAM && $('dialog').hidden && $('hero').hidden && !S.realm.foe) {   // Enter or Space talks and opens; M is the map
      if (e.key === 'm' || e.key === 'M' || (e.key === 'Escape' && RW.map)) { e.preventDefault(); return toggleMap(!RW.map); }
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target.closest && e.target.closest('button,a'))) { e.preventDefault(); return RW.map ? toggleMap(false) : realmUse(); }
      if (RW.map) return;
    }
    if (!k || typing || (placeOf() !== 'forest' && placeOf() !== 'cave' && placeOf() !== 'village' && placeOf() !== 'garden') || !$('dialog').hidden || !$('hero').hidden || MAP.open) return;
    if (e.target.closest && e.target.closest('.tabs')) return;   // arrows still move between tabs
    e.preventDefault(); KEYS[k] = true;
  });
  document.addEventListener('keyup', function (e) { var k = { ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e', w: 'n', s: 's', a: 'w', d: 'e', W: 'n', S: 's', A: 'w', D: 'e' }[e.key]; if (k) KEYS[k] = false; });
  window.addEventListener('blur', function () { KEYS = {}; });
  var KW_LAST = 0;
  function keyWalk() {
    var now = performance.now() / 1000, dt = Math.min(0.1, now - KW_LAST); KW_LAST = now;
    var dx = (KEYS.e ? 1 : 0) - (KEYS.w ? 1 : 0), dy = (KEYS.s ? 1 : 0) - (KEYS.n ? 1 : 0); if (!dx && !dy) return;
    var cave = placeOf() === 'cave'; if (HK.phase !== 'idle' && !HK.free) return;
    if (HK.phase === 'walk' && HK.free && !HK.then) { HK.phase = 'idle'; HK.path = []; } else if (HK.phase === 'walk') return;
    var sp = 190 * (placeOf() === 'forest' ? woodsPace(HK.x, HK.y) : 1) * dt, L = Math.hypot(dx, dy), nx = HK.x + dx / L * sp, ny = HK.y + dy / L * sp * 0.75;
    if (dx) HK.dir = dx;
    if (!cave) {
      var g = woodsLayout().gate; if (dy > 0 && ny > g[1] - 8 && Math.abs(nx - g[0]) < 44) { KEYS = {}; return goTo('pond'); }   // out through the gate
      if (wFree(nx, ny)) { HK.x = nx; HK.y = ny; } else if (wFree(nx, HK.y)) HK.x = nx; else if (wFree(HK.x, ny)) HK.y = ny;
      HK.walkT = now; return;
    }
    // into a tunnel: on to the next room
    var ex = ['n', 'e', 'w', 's'].filter(function (d) { var R = M.caveRoom(S); return R && caveExits(R).indexOf(d) >= 0 && Math.hypot(nx - CEDGE[d][0], ny - CEDGE[d][1]) < 40 && ({ n: dy < 0, s: dy > 0, e: dx > 0, w: dx < 0 })[d]; })[0];
    if (ex) { KEYS = {}; return caveGo(ex); }
    var box = CBOX, ob = caveObst(), free = function (x, y) { return x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && !ob.some(function (o) { return hits(x, y, o); }); };
    if (free(nx, ny)) { HK.x = nx; HK.y = ny; } else if (free(nx, HK.y)) HK.x = nx; else if (free(HK.x, ny)) HK.y = ny;
    HK.walkT = now;
  }
  // a walk button: along the path to the next clearing that way (or out through the gate)
  function woodsGo(d) {
    if (placeOf() !== 'forest' || SLEEP.start) return;
    if (HK.phase !== 'idle' && !HK.free) return;
    var T = woodsHere(), Lw = woodsLayout();
    if (d === 's' && T.id === WMAP().start) { var g = Lw.gate; return woodsWalkTo(g[0], g[1] - 20, function () { HK.free = false; HK.path = [[g[0], g[1] + 6]]; HK.phase = 'walk'; HK.then = function () { goTo('pond'); }; }); }
    if (T.doors[d] === undefined) return toast('The trees are too thick that way.');
    var p = Lw.ctr[T.doors[d]]; woodsWalkTo(p[0], p[1]);
  }
  // a good, straight stick lies in every clearing (where the one Kreos carries lay is empty until he leaves it at the gate)
  function woodsSticks() {
    var L = woodsLayout(), dn = S.woods.down; if (L.sticks) return dn ? L.sticks.map(function (K, i) { return i === dn.id ? [dn.x, dn.y, 0.12] : K; }) : L.sticks;   // (the one he put down lies where he left it)
    var r = rng(77 + S.cave.seed % 2147483000);
    L.sticks = WMAP().tiles.map(function (T) {
      var c = T.cave ? L.caveFront : L.ctr[T.id];
      for (var i = 0; i < 80; i++) { var a = r() * 6.28, d = 66 + i * 0.6 + r() * 50, x = c[0] + Math.cos(a) * d * 1.3, y = c[1] + Math.abs(Math.sin(a)) * d * 0.6 * (T.cave ? 1 : Math.sin(a) < 0 ? -1 : 1);
        if (wFree(x, y) && !L.trees.some(function (o) { return Math.abs(o[0] - x) < 62 * o[2] && y < o[1] + 12 && y > o[1] - 190 * o[2]; })) return [x, y, (r() - 0.5) * 0.9]; }   // not hidden behind a tree
      return [c[0] + 46, c[1] + 12, 0.3];
    });
    return woodsSticks();
  }
  // the stick in this clearing, or the one he put down if that's closer
  function nearStick() { var K = woodsSticks(), a = S.woods.at, dn = S.woods.down, far = function (i) { return Math.hypot(K[i][0] - HK.x, K[i][1] - HK.y); }; return dn && far(dn.id) < far(a) ? dn.id : a; }
  function stickAt(wx, wy) { if (S.woods.stick) return -1; var K = woodsSticks(); for (var i = 0; i < K.length; i++) if (Math.abs(wx - K[i][0]) < 34 && Math.abs(wy - K[i][1]) < 22) return i; return -1; }
  function onStick(x, y) { if (placeOf() !== 'forest' || MAP.open) return false; var w = woodsPt(x, y); return stickAt(w[0], w[1]) >= 0; }
  function fetchStick(i) {
    var K = woodsSticks()[i], sd = HK.x < K[0] ? -1 : 1, px = wFree(K[0] + sd * 20, K[1]) ? K[0] + sd * 20 : K[0];
    woodsWalkTo(px, K[1], function () { if (placeOf() !== 'forest') return; HK.dir = -sd; doAct('pickStick', [i]); });
  }
  function heldStick(c, t, walking) {
    var d = HK.dir || 1, h = kreosHand(HK.x, HK.y, 0.95, d, t, walking ? t * 7 : undefined, d); c.save(); c.translate(h.x, h.y); c.rotate(-0.75 + h.swing * 0.8); c.translate(-12, 0); stickArt(c, 64); c.restore();
  }
  function stickArt(c, len) {   // lying along x, from the thick end
    c.lineCap = 'round'; c.strokeStyle = '#4c2f16'; c.lineWidth = 6.5; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.5, -2.5, len, 0); c.stroke();
    c.strokeStyle = '#a8703c'; c.lineWidth = 4.2; c.stroke(); c.strokeStyle = 'rgba(255,225,180,.55)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(4, -1.6); c.quadraticCurveTo(len * 0.5, -4, len - 4, -1.4); c.stroke();
    c.strokeStyle = '#4c2f16'; c.lineWidth = 4; c.beginPath(); c.moveTo(len * 0.66, -1); c.lineTo(len * 0.78, -11); c.stroke(); c.strokeStyle = '#a8703c'; c.lineWidth = 2.2; c.stroke();
  }
  function woodsTap(x, y) {
    var w = woodsPt(x, y);
    if (onCave(x, y)) { var cp = woodsCavePt(); woodsWalkTo(cp[0], cp[1]); tab = 'forest'; render('tab-forest'); var sc = $('sec-cave'); if (sc) sc.scrollIntoView({ block: 'nearest', behavior: prefs.reducedMotion ? 'auto' : 'smooth' }); return toast('A dark cave in the rocks. Cool air drifts out. ' + (S.woods.stick ? 'Go in as a warrior, a magician, or just explore.' : 'Go in and explore, or find a stick to play a warrior or a magician.')); }
    var sk = stickAt(w[0], w[1]); if (sk >= 0 && !isNight(S.time || 0) && !SLEEP.start && (HK.phase === 'idle' || HK.free)) return fetchStick(sk);
    if (onWoodsGate(x, y)) return woodsGo('s');
    if (isNight(S.time || 0) || SLEEP.start || (HK.phase !== 'idle' && !HK.free)) return;
    woodsWalkTo(w[0], w[1]);
  }
  var WBUILT = {};
  function woodsScene(c, t, nowS) {
    var s = cv.width / W, Lw = woodsLayout(), seed = S.cave.seed; LIGHTS = []; GLOWS = [];
    if (!isNight(S.time || 0)) woodsScene.camp = false;
    else if (S.gear.sleepingbag && !SLEEP.start && !woodsScene.camp) { woodsScene.camp = true; var cb = Lw.ctr[S.woods.at]; HK.x = cb[0] + 40; HK.y = cb[1] + 16; HK.path = []; HK.phase = 'idle'; HK.free = false; WCAM.fresh = true; WCAM.snap = true;   // in the open middle of the clearing
    toast('Bedtime! Kreos rolled out his sleeping bag and camped under the trees.'); goToSleep(); }
    if (isNight(S.time || 0) && !S.gear.sleepingbag && !SLEEP.start && !MAP.open && !woodsScene.leaving) {   // dusk: Kreos heads back to the gate and home to the pond (a sleeping bag lets him camp instead)
      woodsScene.leaving = true; HK.free = false; HK.phase = 'idle';
      toast('It’s getting dark, so Kreos headed back through the woods to the gate.');
      setTimeout(function () { woodsScene.leaving = false; if (placeOf() === 'forest' && isNight(S.time || 0)) goTo('pond'); }, prefs.reducedMotion ? 0 : 1200);
    }
    if (nowS - (woodsScene.lastT || -9) > 0.5 && !WCAM.fresh) { var Tn = WMAP().tiles[S.woods.at]; woodsStartAt(Tn.cave ? woodsCavePt() : Lw.ctr[Tn.id].slice()); }   // back in the woods some other way (or the page was reloaded): stand in this clearing
    WCAM.fresh = false; woodsScene.lastT = nowS;
    if (!SLEEP.start) { hkStep(); keyWalk(); woodsTrack(); } woodsCam();
    // the ground, a screen-sized piece at a time, each drawn once and kept (one more is got ready each frame, so walking on doesn't stutter)
    Object.keys(PLACE_CACHE).forEach(function (k) { var m = /^wood-(\d+)-/.exec(k); if (m && +m[1] !== seed) delete PLACE_CACHE[k]; });
    var built = false, want = lookKey(LOOK) + '|' + cv.width + '|' + seed;
    c.setTransform(1, 0, 0, 1, 0, 0);
    WMAP().tiles.forEach(function (T) {
      var ox = T.x * W, oy = T.y * H, id = 'wood-' + seed + '-' + T.id, inView = ox < WCAM.x + W && ox + W > WCAM.x && oy < WCAM.y + H && oy + H > WCAM.y;
      if (!inView && (built || WBUILT[id] === want)) return;
      WCHUNK = [ox, oy]; var g = placeLayer(id, woodsGround); WCHUNK = null;
      if (WBUILT[id] !== want) { WBUILT[id] = want; built = built || !inView; }
      if (inView) c.drawImage(g, Math.round((ox - WCAM.x) * s), Math.round((oy - WCAM.y) * s), g.width + 1, g.height + 1);   // (a pixel over, so no hairline shows between pieces)
    });
    c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    if (LOOK && LOOK.fallen) groundLeaves(c);
    // the trees and Kreos, back to front, so he walks behind the trees below him and in front of the ones above
    // (a tree in front of him goes see-through, so he never gets lost behind it)
    c.setTransform(s, 0, 0, s, -WCAM.x * s, -WCAM.y * s);
    var x0 = WCAM.x - 130, x1 = WCAM.x + W + 130, y0 = WCAM.y - 20, y1 = WCAM.y + H + 200, items = [];
    Lw.trees.forEach(function (o) { if (o[0] > x0 && o[0] < x1 && o[1] > y0 && o[1] < y1) items.push(o); });
    woodsSticks().forEach(function (K, i) {
      if (S.woods.stick === i + 1 || K[0] < WCAM.x - 60 || K[0] > WCAM.x + W + 60 || K[1] < WCAM.y - 40 || K[1] > WCAM.y + H + 40) return;
      c.save(); c.translate(K[0], K[1]); c.fillStyle = 'rgba(20,50,10,.28)'; c.beginPath(); c.ellipse(0, 6, 30, 5, 0, 0, 7); c.fill(); c.rotate(K[2]); c.translate(-27, 0); stickArt(c, 54); c.restore();
      if (!S.woods.stick) sparkle(c, K[0] + 20, K[1] - 10, 8, prefs.reducedMotion ? 0.8 : Math.max(0, Math.sin(t * 2.2 + i)));   // a glint, so it catches the eye
    });
    var bag = SLEEP.start && S.gear.sleepingbag; if (!bag) items.push(null);
    items.sort(function (a, b) { return (a ? a[1] : HK.y) - (b ? b[1] : HK.y); });
    var stepping = HK.phase === 'walk' || performance.now() / 1000 - (HK.walkT || 0) < 0.12;
    items.forEach(function (o) { var fade = o && !bag && o[1] > HK.y && Math.abs(o[0] - HK.x) < 80 * o[2] && o[1] - 190 * o[2] < HK.y - 20; if (fade) c.globalAlpha = 0.5; if (o) woodsTree(c, o); c.globalAlpha = 1; if (!o) drawKreos(c, HK.x, HK.y, t, 0.95, stepping ? { walk: t * 7, flip: HK.dir } : S.woods.stick ? { flip: HK.dir || 1 } : { wave: (t % 12) < 1.3 }); if (!o && S.woods.stick) heldStick(c, t, stepping); });
    if (bag) sleepingBag(c, HK.x, HK.y, 0.95, t, nowS);   // camping: always in view, in front of the trees
    c.setTransform(s, 0, 0, s, 0, 0);
    woodsMini(c);
  }
  woodsScene.leaving = false;

  // ---------- the cave: one room at a time, in bedazzled cardboard (issues #60, #61) ----------
  function teamBox() {   // once all five are home: tap a knight to bring them along, or tap again to leave them at the castle
    if (!M.allKnightsHome(S.realm)) return ''; var team = M.partyOf(S);
    return '<div class="team"><p><b>Star Knights</b> <small>' + (team.length ? team.length + ' coming along' : 'none coming along') + (S.realm.map === 'wastes' ? '. Out here, the team stays together.' : '. Take all, some or none.') + '</small></p>' +
      M.KNIGHT_HELP.map(function (k, n) { if (M.inBand(S.realm, n)) return '<p class="inband">♪ <b>' + esc(k.name) + '</b><small>in the band, playing in ' + M.wasteThe(M.bandRegion(n)) + '</small></p>'; var on = team.indexOf(n) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-party="' + n + '" aria-pressed="' + on + '">' + (on ? '✔ ' : '') + esc(k.name) + '<small>' + esc(k.short) + '</small></button>'; }).join('') + '</div>';
  }
  var CFX = { at: -99 }, CARD = new Image(); CARD.src = 'cardboard.jpg';
  var CDOOR = { n: [400, 214], e: [748, 338], w: [52, 338], s: [400, 548] }, CKREOS = [330, 452], CFOE = [560, 400];
  // walking in the cave: tap the floor and Kreos walks there; tap a tunnel and he walks into it; arrow keys work too
  var CBOX = [70, 300, W - 70, 540], CEDGE = { n: [400, 304], e: [724, 400], w: [76, 400], s: [400, 536] }, CIN = { n: [400, 506], s: [400, 320], e: [104, 412], w: [696, 412] };
  var TRADER = [610, 318];   // the Sparkle Trader's stall, against the back wall of the first room
  function traderHere() { return M.atTrader(S); }
  function caveObst() { var R = M.caveRoom(S), o = []; if (!R) return o; if (traderHere()) o.push({ e: [TRADER[0], TRADER[1] + 6, 96, 20] }); if (M.caveFoe(S)) o.push({ e: [CFOE[0] + (M.caveFoe(S) === 'wyrm' ? 60 : 0), CFOE[1], 70, 22] }); if (R.chest) o.push({ e: M.caveFoe(S) ? [650, 300, 50, 16] : [CFOE[0], CFOE[1] + 30, 56, 18] }); return o; }
  // the tunnels out of this room; the first room also has the way out, back to the woods
  function caveOut(R, d) { return d === 's' && R.id === M.caveMap(S.cave.seed).start && R.doors.s === undefined; }
  function caveExits(R) { return ['n', 'e', 'w', 's'].filter(function (d) { return R.doors[d] !== undefined || caveOut(R, d); }); }
  function caveBusy() { return HK.phase !== 'idle' && !HK.free; }
  function caveGo(d) {
    if (placeOf() !== 'cave' || caveBusy()) return;
    var R = M.caveRoom(S), out = R && caveOut(R, d);
    if (!out) { var r = probe('caveMove', d, 0.9); if (!r.ok) return toast(r.msg); }
    var then = function () { HK.free = false; if (placeOf() !== 'cave') return;
      if (out) return doAct('leaveCave');
      caveAct('caveMove', [d]); if (placeOf() !== 'cave') return;
      HK.x = CIN[d][0]; HK.y = CIN[d][1]; HK.path = []; HK.phase = 'idle';
      if (M.caveFoe(S)) { HK.free = true; hkGo(findPath([HK.x, HK.y], CKREOS, caveObst(), CBOX), function () { HK.free = false; }); }   // something's here: Kreos steps up, stick ready
    };
    if (prefs.reducedMotion) return then();
    HK.free = true; hkGo(findPath([HK.x, HK.y], CEDGE[d], caveObst(), CBOX).concat([[CEDGE[d][0] + { e: 30, w: -30, n: 0, s: 0 }[d], CEDGE[d][1] + { n: -14, s: 14, e: 0, w: 0 }[d]]]), then);
  }
  // a fight move: Kreos first walks up to the creature if he's across the room
  function caveFightGo(move) {
    if (RPG()) return S.realm.foe && !OVER && caveAct('caveFight', [move]);
    if (placeOf() !== 'cave' || caveBusy()) return;
    if (Math.hypot(HK.x - CKREOS[0], HK.y - CKREOS[1]) < 60 || prefs.reducedMotion) { HK.x = CKREOS[0]; HK.y = CKREOS[1]; return caveAct('caveFight', [move]); }
    HK.free = true; hkGo(findPath([HK.x, HK.y], CKREOS, caveObst(), CBOX), function () { HK.free = false; caveAct('caveFight', [move]); });
  }
  function caveAct(name, args) {
    var wasDizzy = !!S.cave.dizzy && args[0] === 'attack';
    var f = M.caveFoe(S), hp = S.cave.foeHp, me = S.cave.hp, had = { coins: S.fantasy.coins, pieces: Object.assign({}, S.fantasy.pieces), parts: Object.assign({}, S.fantasy.parts), xp: S.fantasy.xp, level: M.level(S), potions: S.fantasy.potions }, spot = { room: S.cave.at, x: HK.x, y: HK.y, dream: !!S.cave.dream };
    doAct(name, args.concat([Math.random()], name === 'caveFight' ? [[0, 1, 2, 3, 4, 5].map(function () { return Math.random(); })] : []));
    if (name === 'caveFight' && f && (spot.dream ? S.realm.retry : placeOf() !== 'cave')) { LOOT = null; CFX = { at: -99 }; fxSound('wham'); fxSound('lose', 0.5); return gameOver(f, spot); }   // out of hearts
    LOOT = null; if (name === 'caveFight' && (spot.dream || placeOf() === 'cave')) lootDrop(had);
    if (name === 'caveFight' && (spot.dream || placeOf() === 'cave')) CFX = { missed: args[0] === 'attack' && hp === S.cave.foeHp && f === M.caveFoe(S), at: performance.now() / 1000, move: args[0], foe: f, dealt: hp - S.cave.foeHp, took: me - S.cave.hp, struck: S.cave.struck || 0, won: f && !M.caveFoe(S) ? f : null, strong: wasDizzy }; if (name === 'caveFight' && CFX.move === args[0]) battleSound(CFX, S.cave.wind);
    if (name === 'caveMove') CFX = { at: -99 };
  }
  function realmRunGo() {
    if (!S.realm || !S.realm.foe) return; var f = M.caveFoe(S), me = S.cave.hp, r = realmDo('realmRun', [Math.random()]); if (!r.ok) return; fxSound('run'); if (!r.ran) fxSound('ouch', 0.5); LOOT = null; CFX = r.ran ? { at: -99 } : { at: performance.now() / 1000, move: 'run', foe: f, dealt: 0, took: me - S.cave.hp, won: null };
  }
  // out of hearts: the hearts drop off, Kreos tips over, the creature does a little victory dance, then "Game over"
  // with Try again. The model already put him back in the woods; time stands still while this is up.
  var OVER = null;
  function gameOver(f, spot) {
    OVER = { at: performance.now() / 1000, foe: f, room: spot.room, x: spot.x, y: spot.y, role: S.cave.role, place: placeOf(), dream: spot.dream };
    $('go-woods').textContent = spot.dream ? 'Stay in the village' : 'Back to the woods';
    var el = $('game-over'); $('go-text').textContent = M.tidy('The ' + M.CREATURES[f].name) + ' won this round. Kreos keeps all his ' + (spot.dream ? 'gold' : 'coins') + ' and creature pieces.';
    $('next-day').hidden = true; $('toast').classList.remove('show'); if (!spot.dream) $('place-title').textContent = M.PLACES.cave.title; el.hidden = false;
    var me = OVER; setTimeout(function () { if (OVER === me) $('go-again').focus(); }, prefs.reducedMotion ? 0 : 1900);
  }
  function overEnd() { OVER = null; $('game-over').hidden = true; fitTitle(); }
  $('go-again').addEventListener('click', function () { if (!OVER) return; var role = OVER.role, dream = OVER.dream; overEnd(); if (dream) { realmDo('realmRetry'); $('panel').focus({ preventScroll: true }); } else doAct('enterCave', [role]); });
  $('go-woods').addEventListener('click', function () { overEnd(); render(); if (RPG()) $('panel').focus({ preventScroll: true }); });
  $('game-over').addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); overEnd(); } });
  function bigHeart(c, x, y, k) {
    c.beginPath(); c.moveTo(x, y + 13 * k); c.bezierCurveTo(x - 24 * k, y - 2 * k, x - 14 * k, y - 20 * k, x, y - 7 * k); c.bezierCurveTo(x + 14 * k, y - 20 * k, x + 24 * k, y - 2 * k, x, y + 13 * k); c.closePath();
    c.fillStyle = '#ff3b5c'; c.fill(); c.strokeStyle = '#3a0a18'; c.lineWidth = 2.5; c.stroke(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(x - 7 * k, y - 8 * k, 2.6 * k, 4 * k, 0.6, 0, 7); c.fill();
  }
  // Kreos's hearts, in the upper right corner of the cave: lost ones turn dark, and the one just lost pops
  var HS = 62 / 34;   // the hearts panel is as tall as the creature's name and life bar panel (62), everything in it scaled alike
  // the hearts panel is always as tall as the creature's name and life bar panel (62). Up to six hearts sit in one row;
  // more than that go in two rows, a bit smaller
  function heartRows() { return M.maxHp(S) > 6 ? 2 : 1; }
  function heartK() { return heartRows() > 1 ? 0.68 : 0.52 * HS; }   // how big each heart is drawn
  function heartAt(i) { var n = M.maxHp(S), two = heartRows() > 1, per = two ? Math.ceil(n / 2) : n, gap = two ? 31 : 24 * HS, row = two ? Math.floor(i / per) : 0, col = i - row * per;
    return [W - 10 - (two ? 20 : 16 * HS) - (per - 1 - col) * gap, two ? 12 + 18.5 + row * 25 : 12 + 31]; }
  // Kreos's hearts as shown: they only go when the creature's blow lands, not the moment Kreos acts
  function landAt() { return CFX.struck > 0 && !prefs.reducedMotion ? STRIKE.at + STRIKE.len * 0.5 : 0; }
  function shownHp(nowS) { var e = nowS - CFX.at; return CFX.took > 0 && e >= 0 && e < landAt() ? Math.min(M.maxHp(S), S.cave.hp + CFX.took) : S.cave.hp; }
  function heartsHud(c, nowS) {
    var n = M.maxHp(S), hp = shownHp(nowS), e = nowS - CFX.at - landAt(), low = hp <= 2 && !prefs.reducedMotion;
    c.save(); c.fillStyle = 'rgba(18,8,34,.6)'; c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.beginPath(); var x0 = heartAt(0)[0] - (heartRows() > 1 ? 21 : 17 * HS), hh = 62; if (c.roundRect) c.roundRect(x0, 12, W - 10 - x0, hh, 8); else c.rect(x0, 12, W - 10 - x0, hh); c.fill(); c.stroke();
    for (var i = 0; i < n; i++) {
      var p = heartAt(i), full = i < hp, gone = !full && CFX.took > 0 && e >= 0 && i < hp + CFX.took && e < 0.6;
      c.save(); if (!full) { c.globalAlpha = 0.35; c.filter = 'grayscale(1) brightness(.55)'; } bigHeart(c, p[0], p[1], heartK() * (full && low ? 1 + Math.sin(nowS * 7) * 0.1 : 1)); c.restore();
      if (gone && !prefs.reducedMotion) { c.save(); c.globalAlpha = 1 - e / 0.6; bigHeart(c, p[0], p[1] + e * 30, heartK() * (1 + e * 2)); c.restore(); }
    }
    c.restore();
  }
  function overScene(c, t, nowS) {
    var s = c.canvas.width / W, e = prefs.reducedMotion ? 9 : nowS - OVER.at, keep = S.cave.at, f = OVER.foe; LIGHTS = []; GLOWS = [];
    S.cave.at = OVER.room;   // just for drawing the room he lost in
    if (OVER.dream) { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(battleLayer(RW.land), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round'; S.cave.at = keep; } else try {
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('cave-' + S.cave.seed + '-' + OVER.room + '-magic', caveBack), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
      var R = M.caveRoom(S); caveExits(R).forEach(function (d) { caveDoor(c, d, R); });
    } finally { S.cave.at = keep; }
    var hop = prefs.reducedMotion || e < 0.7 ? 0 : Math.abs(Math.sin((e - 0.7) * 5)) * 26;
    drawCreature(c, f, CFOE[0] + (f === 'wyrm' ? 40 : 0), CFOE[1] - hop, t, f === 'wyrm' ? 0.9 : 1, -1, 1);
    // Kreos wobbles, then flops onto his back
    var u = Math.max(0, Math.min(1, (e - 0.35) / 0.5)), fall = u * u, wob = e < 0.35 ? Math.sin(e * 40) * 0.07 : u === 1 && e < 1.3 ? Math.sin((e - 0.85) * 22) * 0.05 * (1.3 - e) : 0, k = 0.8 + 0.3 * Math.max(0, Math.min(1, (OVER.y - 300) / 240));
    c.save(); c.translate(OVER.x, OVER.y); c.rotate(-Math.PI / 2 * 0.94 * fall + wob); c.translate(-OVER.x, -OVER.y + fall * 4); drawKreos(c, OVER.x + fall * 12 * k, OVER.y, t, k, { flip: 1, costume: OVER.role }); c.restore();
    c.fillStyle = 'rgba(12,4,28,' + (0.6 * Math.min(1, e / 1.3)).toFixed(2) + ')'; c.fillRect(0, 0, W, H);
    if (u === 1) for (var i = 0; i < 4; i++) { var a = (prefs.reducedMotion ? 0 : t * 3) + i * Math.PI / 2; sparkle(c, OVER.x - 100 * k + Math.cos(a) * 34, OVER.y - 48 * k + Math.sin(a) * 10, 11, 1); }   // seeing stars
    if (e < 2.2) for (var h = 0; h < 6; h++) { var d = e - 0.25 - h * 0.12, hx = heartAt(h)[0], hy = heartAt(h)[1]; if (d > 0) { hy += d * d * 700 - d * 120; hx += (h - 2.5) * d * 22; } if (hy < H + 30) { c.save(); c.translate(hx, hy); c.rotate(d > 0 ? (h - 2.5) * d * 0.9 : 0); bigHeart(c, 0, 0, heartK()); c.restore(); } }
  }
  // what a beaten creature leaves behind: its piece and fantasy coins burst out, bounce on the floor, then fly to
  // Kreos one after another. They're already his (the model counted them); this only shows it.
  var LOOT = null, LOOT_T = { pop: 0.35, up: 0.55, rest: 0.95, gap: 0.12, fly: 0.4, say: 1.5 };
  function lootDrop(had) {
    var F = S.fantasy, n = F.coins - had.coins, it = [];
    M.BEASTS.forEach(function (k) { for (var i = 0; i < F.pieces[k] - had.pieces[k]; i++) it.push(k); });
    if (n <= 0 && !it.length) return;
    var say = []; if (F.xp > had.xp) say.push('+' + (F.xp - had.xp) + ' experience'); if (M.level(S) > had.level) say.unshift('Level ' + M.level(S) + '!');
    if (it.length) say.push((it.length > 1 ? '+' + it.length + ' ' : '+1 ') + (it.length > 1 ? M.CREATURES[it[0]].pl : M.CREATURES[it[0]].piece));
    M.PART_ORDER.forEach(function (k) { if (F.parts[k] > had.parts[k]) { it.push(k); say.push('Rare! ' + M.PARTS[k].name); } });
    if (F.potions > had.potions) { it.push('potion'); say.push('+1 ' + M.POTION.name.toLowerCase()); }
    for (var c = 0; c < Math.min(n, 8); c++) it.push('coin');
    if (n > 0) say.push('+' + n + ' ' + gold(n));
    var r = rng(Math.floor(Math.random() * 1e6));
    LOOT = { at: performance.now() / 1000, say: say, items: it.map(function (k, i) { var a = (i + 0.5) / it.length; return { k: k, x: CFOE[0] - 120 + a * 210 + (r() - 0.5) * 22, y: CFOE[1] + 8 + r() * 46, h: 90 + r() * 60, spin: (r() - 0.5) * 8 }; }) };
  }
  function lootArt(c, k, r) {   // r: about half its size
    c.save(); c.scale(r / 14, r / 14); c.lineJoin = 'round'; c.strokeStyle = '#3a2412'; c.lineWidth = 1.8;
    if (k === 'coin') {   // gold card with a star punched in it
      c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fillStyle = lin(c, -8, -10, 8, 10, '#ffe98a', '#e79a1c'); c.fill(); c.stroke();
      c.fillStyle = '#8c52ff'; c.beginPath(); for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? 2.9 : 6.8; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill();
    } else if (k === 'potion') {   // a fizzy pink potion
      c.beginPath(); c.moveTo(-4, -13); c.lineTo(-4, -5); c.bezierCurveTo(-13, 0, -13, 14, 0, 14); c.bezierCurveTo(13, 14, 13, 0, 4, -5); c.lineTo(4, -13); c.closePath(); c.fillStyle = lin(c, 0, -10, 0, 14, '#ffe3f3', '#ff4fa3'); c.fill(); c.stroke(); c.fillStyle = '#a3733e'; c.fillRect(-5, -16, 10, 5); c.strokeRect(-5, -16, 10, 5);
      c.fillStyle = '#fff'; [[-4, 6, 2], [3, 2, 1.6], [4, 9, 1.4]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], b[2], 0, 7); c.fill(); });
    } else if (k === 'horn') {
      c.beginPath(); c.moveTo(-8, 13); c.lineTo(0, -15); c.lineTo(8, 13); c.closePath(); c.fillStyle = lin(c, -8, 0, 8, 0, '#fff0a0', '#e79a1c'); c.fill(); c.stroke(); c.lineWidth = 1.4; c.beginPath(); c.moveTo(-6, 6); c.lineTo(5, 2); c.moveTo(-4, -1); c.lineTo(3, -4); c.stroke(); gem(c, 0, -14, 3.5, GEMS[0]);
    } else if (k === 'wings') {
      [-1, 1].forEach(function (d) { c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(d * 4, -12, d * 16, -16, d * 17, -6); c.bezierCurveTo(d * 16, 2, d * 8, 6, 0, 8); c.closePath(); c.fillStyle = lin(c, 0, -14, 0, 8, '#ffffff', '#b9c6e8'); c.fill(); c.stroke(); });
    } else if (k === 'heart') {
      bigHeart(c, 0, 1, 0.72); c.fillStyle = '#8a1424'; [[-3, -2], [3, -2], [-3, 4], [3, 4]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], 1.5, 0, 7); c.fill(); });
    } else if (k === 'eyes') {
      [-8, 8].forEach(function (x) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, 0, 8, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#111'; c.beginPath(); c.arc(x + 2, 3, 4, 0, 7); c.fill(); });
    } else if (k === 'sprite') {   // a foil wing
      c.beginPath(); c.moveTo(-12, 12); c.bezierCurveTo(-16, -8, 2, -20, 14, -14); c.bezierCurveTo(16, -4, 8, 2, 4, 3); c.bezierCurveTo(6, 10, -4, 14, -12, 12); c.closePath(); c.fillStyle = lin(c, -12, 12, 14, -14, '#cfe0ff', '#ffc8ec'); c.fill(); c.stroke();
      c.lineWidth = 1; c.beginPath(); c.moveTo(-11, 11); c.lineTo(9, -10); c.moveTo(-8, 8); c.lineTo(3, 2); c.stroke();
    } else if (k === 'slime') {   // a blob of gem goo
      c.beginPath(); c.moveTo(-14, 10); c.bezierCurveTo(-16, -4, -6, -14, 0, -14); c.bezierCurveTo(7, -14, 16, -3, 14, 10); c.bezierCurveTo(8, 14, -8, 14, -14, 10); c.closePath(); c.fillStyle = lin(c, 0, -14, 0, 12, '#b4ffd0', '#36b56e'); c.fill(); c.stroke(); gem(c, 0, 1, 5, GEMS[2]);
      c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-6, -6, 2, 3.4, 0.5, 0, 7); c.fill();
    } else if (k === 'gargoyle') {   // a stone-grey horn
      c.beginPath(); c.moveTo(-11, 12); c.quadraticCurveTo(-8, -8, 12, -15); c.quadraticCurveTo(8, 2, 5, 13); c.quadraticCurveTo(-3, 16, -11, 12); c.closePath(); c.fillStyle = lin(c, -10, 10, 10, -12, '#77788e', '#d9dae8'); c.fill(); c.stroke();
      c.lineWidth = 1.2; c.beginPath(); c.moveTo(-9, 4); c.quadraticCurveTo(0, 8, 7, 4); c.moveTo(-5, -3); c.quadraticCurveTo(2, 0, 8, -4); c.stroke();
    } else if (k === 'golem') {   // a chunk of moss
      c.beginPath(); c.moveTo(-14, 4); c.lineTo(-8, 13); c.lineTo(9, 13); c.lineTo(14, 3); c.lineTo(9, -8); c.lineTo(-8, -9); c.closePath(); c.fillStyle = '#a77b4c'; c.fill(); c.stroke();
      c.fillStyle = '#5fae45'; [[-9, -5, 6], [0, -9, 7], [8, -4, 6], [-2, -3, 6]].forEach(function (m) { c.beginPath(); c.arc(m[0], m[1], m[2], 0, 7); c.fill(); }); gem(c, 3, 5, 3.4, GEMS[4]);
    } else if (k === 'puff') { pipeCleaner(c, [[-10, 11], [-6, -4], [3, 2], [10, -12]], '#ff8a3a');
    } else if (k === 'stalker' || k === 'spider') { paperStraw(c, -11, 12, k === 'spider' ? 2 : 11, k === 'spider' ? -4 : -12, k === 'spider' ? '#ff9a2a' : '#e8334a'); if (k === 'spider') paperStraw(c, 1, -6, 13, 2, '#ff9a2a');
    } else if (k === 'toad') { c.fillStyle = '#ff5a7a'; for (var tq = 0; tq < 5; tq++) { c.beginPath(); c.rect(-14 + tq * 5.5, -9 + tq * 3, 7, 10); c.fill(); c.stroke(); }
    } else if (k === 'cactus') { pipeCleaner(c, [[-10, -8], [10, 8]], '#ffe9a0'); pipeCleaner(c, [[10, -8], [-10, 8]], '#ffe9a0');
    } else if (k === 'yeti') { paperFringe(c, -12, -12, 12, -12, 5, 22, '#ffffff');
    } else if (k === 'bat') { [-12, -4, 4].forEach(function (x, i) { c.beginPath(); c.moveTo(x, -10 + i * 2); c.lineTo(x + 8, -13 + i * 3); c.lineTo(x + 8, 10 - i * 2); c.lineTo(x, 13 - i * 2); c.closePath(); c.fillStyle = i % 2 ? '#7a3ab8' : '#a86ae0'; c.fill(); c.stroke(); });
    } else if (k === 'ghost') { googly(c, 0, 0, 13, 0);
    } else if (k === 'knight') { tapeStrip(c, 0, 0, 30, 11, -0.6);
    } else if (k === 'stormkite') { c.beginPath(); c.moveTo(5, -15); c.lineTo(-10, 2); c.lineTo(0, 2); c.lineTo(-5, 15); c.lineTo(11, -3); c.lineTo(1, -3); c.closePath(); c.fillStyle = '#ffe066'; c.fill(); c.stroke();
    } else if (k === 'whirl') { c.beginPath(); c.ellipse(0, 0, 13, 7, -0.3, 0, 7); c.lineWidth = 7; c.strokeStyle = '#3a2412'; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#ecbc68'; c.stroke();
    } else if (k === 'lurker' || k === 'shade') { c.beginPath(); c.moveTo(-12, 12); c.lineTo(-4, -14); c.lineTo(13, -4); c.lineTo(4, 13); c.closePath(); c.fillStyle = k === 'shade' ? '#42346e' : '#4a7a60'; c.fill(); c.stroke(); c.beginPath(); c.moveTo(-4, -14); c.lineTo(4, 13); c.stroke();
    } else if (k === 'thornhound') { pipeCleaner(c, [[-10, 10], [0, -12], [10, 10]], '#d8e08a'); c.fillStyle = '#8c5c34'; c.beginPath(); c.moveTo(-8, 10); c.lineTo(0, -6); c.lineTo(8, 10); c.closePath(); c.fill();
    } else if (k === 'lanternmoth') { c.save(); c.shadowColor = '#ffd27a'; c.shadowBlur = 10; c.fillStyle = '#ffd678'; c.beginPath(); c.ellipse(0, 0, 9, 14, 0.4, 0, 7); c.fill(); c.restore(); c.strokeStyle = '#7a5a2a'; c.lineWidth = 1.5; c.stroke();
    } else if (k === 'squire') { c.fillStyle = '#2a1648'; c.beginPath(); c.moveTo(-12, -6); c.lineTo(12, -6); c.lineTo(9, 6); c.lineTo(-9, 6); c.closePath(); c.fill(); c.fillStyle = '#e0a0ff'; c.fillRect(-7, -2, 4, 2); c.fillRect(3, -2, 4, 2);
    } else if (k === 'mossback') { c.fillStyle = '#c4b28c'; c.beginPath(); c.arc(0, 2, 12, Math.PI, 0); c.fill(); paperLeaf(c, -2, -6, 10, -0.4, '#4a8a3a');
    } else if (k === 'hollowstag') { pipeCleaner(c, [[0, 12], [2, -4], [-8, -14]], '#6a4a2a'); pipeCleaner(c, [[2, -4], [12, -12]], '#6a4a2a');
    } else if (k === 'thrall') { c.beginPath(); c.moveTo(-14, -8); c.lineTo(10, -8); c.lineTo(2, 4); c.lineTo(-12, 8); c.closePath(); c.fillStyle = '#2a1648'; c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#e0a0ff'; c.fillRect(-8, -4, 5, 2); c.strokeStyle = '#c88cff'; c.beginPath(); c.moveTo(8, -6); c.lineTo(-2, 6); c.stroke();   // a piece of the cracked mask
    } else if (k === 'gilded') { c.beginPath(); for (var gs = 0; gs < 10; gs++) { var ga = gs * Math.PI / 5 - Math.PI / 2, gq = gs % 2 ? 6 : 14; c.lineTo(Math.cos(ga) * gq, Math.sin(ga) * gq); } c.closePath(); c.fillStyle = '#ffd23f'; c.fill(); c.stroke();
    } else if (/^(brute|ogre|cragjaw)$/.test(k)) { c.beginPath(); c.moveTo(-9, 12); c.quadraticCurveTo(-8, -8, 8, -15); c.quadraticCurveTo(8, 4, 6, 13); c.closePath(); c.fillStyle = { brute: '#d8e08a', ogre: '#bfe8ff', cragjaw: '#d8d0c4' }[k]; c.fill(); c.stroke();
    } else if (k === 'sprout') { paperLeaf(c, -13, 6, 28, -0.5, '#62c25a');
    } else if (k === 'tangler') { pipeCleaner(c, [[-11, 10], [8, 8], [8, -8], [-6, -8], [-4, 2]], '#62c25a');
    } else if (k === 'trunk' || k === 'roller' || k === 'bubbler') { c.beginPath(); c.arc(0, 0, 12, 0, 7); c.fillStyle = { trunk: '#9a6238', roller: '#a0a0b0', bubbler: '#8ad8e0' }[k]; c.fill(); c.stroke(); c.fillStyle = k === 'trunk' ? '#3a2412' : 'rgba(255,255,255,.7)'; (k === 'trunk' ? [[-4, -4], [4, -4], [-4, 4], [4, 4]] : [[-4, -5]]).forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], k === 'trunk' ? 2 : 3, 0, 7); c.fill(); });
    } else if (k === 'wrapling') { tapeStrip(c, 0, -4, 28, 9, -0.4, '#f4e8c8'); tapeStrip(c, 1, 6, 24, 8, 0.3, '#d8bc88');
    } else if (k === 'crinkle' || k === 'flurry' || k === 'rustler') { paperStraw(c, -11, 11, 11, -11, { crinkle: '#e8a020', flurry: '#4ac0f0', rustler: '#3f8a3a' }[k]);
    } else if (k === 'spinner') { [0, 1, 2].forEach(function (q) { var a = q * Math.PI / 3; pipeCleaner(c, [[-Math.cos(a) * 12, -Math.sin(a) * 12], [Math.cos(a) * 12, Math.sin(a) * 12]], '#e8f6ff'); });
    } else if (k === 'rumble') { c.beginPath(); c.rect(-12, -11, 24, 22); c.fillStyle = '#8c7860'; c.fill(); c.stroke(); googly(c, -4, -2, 4, 0); googly(c, 6, -2, 4, 1);
    } else if (/^(drifter|imp|snapper|whirligig)$/.test(k)) { c.beginPath(); c.moveTo(-13, k === 'imp' ? -11 : 11); c.lineTo(13, k === 'imp' ? -11 : 11); c.lineTo(k === 'whirligig' ? 10 : 0, k === 'imp' ? 14 : -14); c.closePath(); c.fillStyle = { drifter: '#e6b254', imp: '#8accf4', snapper: '#fff8e8', whirligig: '#ff6482' }[k]; c.fill(); c.stroke();
    } else if (k === 'dragon') { c.beginPath(); c.moveTo(0, -15); c.bezierCurveTo(14, -10, 13, 6, 0, 15); c.bezierCurveTo(-13, 6, -14, -10, 0, -15); c.closePath(); c.fillStyle = lin(c, -10, -12, 10, 12, '#ffb84a', '#c2282e'); c.fill(); c.stroke();
    } else {   // a jewelled wyrm scale
      c.beginPath(); c.moveTo(0, -15); c.bezierCurveTo(13, -10, 14, 4, 0, 16); c.bezierCurveTo(-14, 4, -13, -10, 0, -15); c.closePath(); c.fillStyle = lin(c, -10, -12, 10, 12, '#d8b8ff', '#5a2fb8'); c.fill(); c.stroke(); gem(c, 0, -1, 5.5, GEMS[1]);
    }
    c.restore();
  }
  function lootDraw(c, t, nowS) {
    if (!LOOT) return; var T = LOOT_T, e = nowS - LOOT.at, n = LOOT.items.length, all = T.pop + T.up + T.rest + n * T.gap + T.fly, still = prefs.reducedMotion;
    if (e > all + T.say) { LOOT = null; return; }
    var kx = HK.x, ky = HK.y - 62;
    LOOT.items.forEach(function (it, i) {
      var go = T.pop + T.up + T.rest + i * T.gap, x = it.x, y = it.y, a = 1, k = it.k === 'coin' ? 13 : 24, rot = 0;
      if (still) { if (e > all) return; }
      else if (e < T.pop) return;
      else if (e < T.pop + T.up) { var u = (e - T.pop) / T.up; x = CFOE[0] + (it.x - CFOE[0]) * u; y = CFOE[1] - 60 + (it.y - CFOE[1] + 60) * u - Math.sin(u * Math.PI) * it.h; rot = it.spin * (1 - u); }
      else if (e < go) { var b = e - T.pop - T.up; y -= Math.abs(Math.sin(b * 9)) * 22 * Math.max(0, 1 - b / 0.7); }
      else if (e < go + T.fly) { var v = (e - go) / T.fly; v = v * v; x += (kx - x) * v; y += (ky - y) * v - Math.sin(v * Math.PI) * 40; k *= 1 - 0.45 * v; rot = v * 4; }
      else { if (e < go + T.fly + 0.25) sparkle(c, kx, ky, 18 * (1 - (e - go - T.fly) / 0.25) + 4, 0.9); return; }
      if (e < go || still) { c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, it.y + k * 0.8, k * 0.8, k * 0.25, 0, 0, 7); c.fill(); }
      var g = c.createRadialGradient(x, y, 2, x, y, k * 1.9); g.addColorStop(0, 'rgba(255,240,170,.55)'); g.addColorStop(1, 'rgba(255,240,170,0)'); c.fillStyle = g; c.fillRect(x - k * 2, y - k * 2, k * 4, k * 4);
      c.save(); c.translate(x, y); c.rotate(rot); lootArt(c, it.k, k); c.restore();
      if (!still) sparkle(c, x + k * 0.8, y - k * 0.8, 6, 0.5 + 0.5 * Math.sin(t * 6 + i));
    });
    // then what he got, in words, over his head
    var se = still ? e : e - (T.pop + T.up + T.rest + T.fly); if (se < 0) return;
    var fade = Math.min(1, se / 0.2) * Math.max(0, Math.min(1, (all + T.say - e) / 0.4));
    var SAY = LOOT.say, hx0 = HK.x, hy0 = HK.y;
    post(c, function (c) {
    c.save(); c.globalAlpha = fade; c.font = '900 ' + (FLAT ? 22 : 19) + 'px ' + gameFont(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    var wide = Math.max.apply(null, SAY.map(function (l) { return c.measureText(l).width; })) / 2 + 10, lx = Math.max(wide, Math.min(W - wide, hx0)), ly = Math.max(86, hy0 - 178 - Math.max(0, SAY.length - 2) * 24) - (still ? 0 : Math.min(16, se * 14));
    SAY.forEach(function (l, i) { c.strokeStyle = 'rgba(20,8,40,.9)'; c.lineWidth = 5; c.strokeText(l, lx, ly + i * 24); c.fillStyle = /^Level/.test(l) ? '#7dffb0' : i === SAY.length - 1 && /coin|gold/.test(l) ? '#ffd95a' : '#fff'; c.fillText(l, lx, ly + i * 24); });
    c.restore();
    });
  }
  var EGGCAVE = [610, 372];
  function caveTap(x, y) {
    var R = M.caveRoom(S); if (!R) return;
    var f = M.caveFoe(S);
    if (!f && M.eggHere(S) && Math.abs(x - EGGCAVE[0]) < 46 && y > EGGCAVE[1] - 70 && y < EGGCAVE[1] + 18) { HK.free = true; return hkGo(findPath([HK.x, HK.y], [EGGCAVE[0] - 62, EGGCAVE[1] + 14], caveObst(), CBOX), function () { HK.free = false; doAct('takeEgg'); }); }
    var bi = battleAt(x, y); if (bi >= 0) return battlePick(bi);
    if (onHero(x, y)) return heroMenu();
    if (onPal(x, y)) return palTap();
    if (f && Math.hypot(x - CFOE[0], y - CFOE[1] + 50) < 100) return caveFightGo('attack');
    if (traderHere() && Math.abs(x - TRADER[0]) < 100 && y > TRADER[1] - 130 && y < TRADER[1] + 30) { HK.free = true; tab = 'trader'; render('tab-trader'); toast('“Welcome, welcome! Pieces, parts and potions!” said the Sparkle Trader.'); return hkGo(findPath([HK.x, HK.y], [TRADER[0] - 40, TRADER[1] + 60], caveObst(), CBOX), function () { HK.free = false; }); }
    if (R.chest && !S.cave.chest && !f && Math.hypot(x - CFOE[0], y - CFOE[1]) < 80) { HK.free = true; return hkGo(findPath([HK.x, HK.y], [CFOE[0] - 80, CFOE[1] + 20], caveObst(), CBOX), function () { HK.free = false; doAct('openChest'); }); }
    for (var d in CDOOR) if (caveExits(R).indexOf(d) >= 0 && Math.hypot(x - CDOOR[d][0], (y - CDOOR[d][1]) * (d === 'n' ? 0.7 : 1)) < 80) return caveGo(d);
    if (caveBusy() || battleOn()) return;
    HK.free = true; hkGo(findPath([HK.x, HK.y], [x, y], caveObst(), CBOX), function () { HK.free = false; });   // just walk there
  }
  function cardFill(c) { return CARD.complete && CARD.naturalWidth ? c.createPattern(CARD, 'repeat') : '#b88a56'; }
  // a glued-on rhinestone: a faceted gem with a white glint
  var GEMS = ['#ff4fa3', '#4fd1ff', '#b56bff', '#5cf28a', '#ffd23f', '#ff6b4a'];
  function gem(c, x, y, r, col) {
    c.beginPath(); for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2 + 0.5; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, 7); c.fill();
  }
  function sparkle(c, x, y, r, a) { if (a <= 0) return; c.save(); c.globalAlpha *= a; c.fillStyle = '#fffbe0'; c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill(); c.restore(); }
  // a cut-out cardboard shape: corrugated texture, a darker cut edge and a little shadow
  var PAINTED = false, GILD = null;
  function cutout(c, path, tint) {
    if (GILD) tint = GILD;
    if (FLAT) {   // in the pixel world: three plain shades and a dark outline
      var m = tint && /(\d+),\s*(\d+),\s*(\d+)/.exec(tint), col = m ? '#' + [1, 2, 3].map(function (q) { return ('0' + (+m[q]).toString(16)).slice(-2); }).join('') : '#b0703c';
      c.save(); c.clip(path); c.fillStyle = mix(col, '#1a0a40', 0.45); c.fillRect(-2000, -2000, 4000, 4000); c.translate(-5, -6); c.fillStyle = col; c.fill(path); c.translate(-9, -10); c.fillStyle = mix(col, '#ffffff', 0.35); c.globalAlpha *= 0.8; c.fill(path); c.restore();
      if (PAINTED) { c.strokeStyle = '#1a1030'; c.lineWidth = 9; c.stroke(path); c.strokeStyle = '#d8a468'; c.lineWidth = 5; c.stroke(path); return; }   // bare cardboard shows round the painted edge
      c.strokeStyle = '#1a1030'; c.lineWidth = 4; c.stroke(path); return;
    }
    c.save(); c.fillStyle = 'rgba(20,10,5,.35)'; c.translate(4, 5); c.fill(path); c.restore();
    c.save(); c.clip(path); c.fillStyle = cardFill(c); c.fillRect(-2000, -2000, 4000, 4000); if (tint) { c.fillStyle = tint; c.fillRect(-2000, -2000, 4000, 4000); } c.restore();
    c.strokeStyle = '#6e4a26'; c.lineWidth = 2.5; c.stroke(path); c.strokeStyle = 'rgba(255,240,210,.35)'; c.lineWidth = 1; c.setLineDash([4, 5]); c.stroke(path); c.setLineDash([]);
  }
  // the creatures, all made up: bedazzled cardboard cut-outs. x, y: their feet. e: seconds since hit (-1: not hit)
  // parts: the bits Kreos stuck on a companion he built (horn, wings, heart, eyes)
  var PAL_AT = { sprite: { head: [0, -135], body: [0, -70] }, slime: { head: [0, -84], body: [0, -40] }, gargoyle: { head: [0, -126], body: [0, -50] }, golem: { head: [0, -112], body: [0, -34] }, wyrm: { head: [138, -88], body: [-10, -70] } };
  // --- the realm's creatures: cardboard, painted, and decorated with what's in the Super Cool Kit: colored paper,
  // paper straws, pipe cleaners, googly eyes and tape
  function googly(c, x, y, r, t, rim) { var w = prefs.reducedMotion ? 0.6 : t * 3 + x; c.fillStyle = rim || '#fff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 2; c.stroke(); if (rim) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 0.72, 0, 7); c.fill(); } c.fillStyle = '#111'; c.beginPath(); c.arc(x + Math.cos(w) * r * 0.3, y + r * 0.25 + Math.sin(w * 1.3) * r * 0.15, r * 0.52, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + Math.cos(w) * r * 0.3 - r * 0.15, y + r * 0.05, r * 0.15, 0, 7); c.fill(); }
  function pipeCleaner(c, pts, col) {   // a fuzzy wire through these points
    c.lineCap = 'round'; c.strokeStyle = '#1a1230'; c.lineWidth = 9; c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); c.strokeStyle = col; c.lineWidth = 6; c.stroke(); c.strokeStyle = mix(col, '#ffffff', 0.45); c.lineWidth = 2;
    for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 5)), ux = -(b[1] - a[1]) / L, uy = (b[0] - a[0]) / L; c.beginPath(); for (var k = 0; k <= n; k++) { var x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n, h = 5.5; c.moveTo(x - ux * h, y - uy * h); c.lineTo(x + ux * h, y + uy * h); } c.stroke(); }
  }
  function paperStraw(c, x1, y1, x2, y2, col) { c.lineCap = 'butt'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = '#1a1230'; c.lineWidth = 12; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 8.5; c.stroke(); c.setLineDash([7, 7]); c.strokeStyle = col; c.stroke(); c.setLineDash([]); c.lineCap = 'round'; }
  function tapeStrip(c, x, y, w, h, a, col) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col || 'rgba(225,232,245,.85)'; c.fillRect(-w / 2, -h / 2, w, h); c.strokeStyle = 'rgba(26,18,48,.5)'; c.lineWidth = 1.5; c.strokeRect(-w / 2, -h / 2, w, h); c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(-w / 2, -h / 2 + 1, w, h * 0.3); c.restore(); }
  function paperFringe(c, x1, y1, x2, y2, n, len, col) { for (var i = 0; i < n; i++) { var u = i / (n - 1), x = x1 + (x2 - x1) * u, y = y1 + (y2 - y1) * u; c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.lineTo(x + 2, y + len + i % 3 * 4); c.closePath(); c.fillStyle = i % 2 ? col : mix(col, '#1a2a50', 0.18); c.fill(); c.strokeStyle = 'rgba(26,18,48,.55)'; c.lineWidth = 1.2; c.stroke(); } }
  var BEAST = {
    puff: function (c, t, bob) { var i, a, P = new Path2D(); for (i = 0; i < 11; i++) { a = i / 11 * 6.283 + 0.2; pipeCleaner(c, [[Math.cos(a) * 34, -48 + bob + Math.sin(a) * 34], [Math.cos(a + 0.12) * 60, -48 + bob + Math.sin(a + 0.12) * 56]], ['#ff8a3a', '#ff5aa0', '#4ac0f0'][i % 3]); } P.arc(0, -48 + bob, 42, 0, 7); cutout(c, P, 'rgba(255,208,60,.82)'); c.fillStyle = 'rgba(255,120,60,.55)'; [[-24, -34, 7], [24, -34, 7]].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1] + bob, q[2], 0, 7); c.fill(); }); googly(c, -14, -58 + bob, 12, t); googly(c, 15, -56 + bob, 10, t + 1); c.strokeStyle = '#1a1230'; c.lineWidth = 3.5; c.beginPath(); c.arc(0, -42 + bob, 10, 0.2, 2.9); c.stroke(); },
    stalker: function (c, t, bob) { var st = prefs.reducedMotion ? 0 : Math.sin(t * 4) * 5; paperStraw(c, -14, -62, -40, 0 + Math.min(0, st), '#e8334a'); paperStraw(c, 14, -62, 40, 0 + Math.min(0, -st), '#2f78d8'); paperStraw(c, -6, -58, -14, 0, '#2f78d8'); paperStraw(c, 8, -58, 16, 0, '#e8334a'); var B = new Path2D('M0 -118C20 -106 22 -70 0 -48C-22 -70 -20 -106 0 -118Z'); cutout(c, B, 'rgba(90,180,70,.82)'); [[-12, -100], [-10, -84], [-6, -68]].forEach(function (q) { tapeStrip(c, 0, q[1], 30 + q[0], 5, 0, 'rgba(255,224,102,.95)'); }); paperStraw(c, -16, -100, -52 + st, -82, '#ff9a2a'); paperStraw(c, 16, -100, 52 + st, -82, '#ff9a2a'); var Hd = new Path2D('M-22 -138L22 -138L0 -108Z'); cutout(c, Hd, 'rgba(120,205,90,.82)'); pipeCleaner(c, [[-10, -138], [-20, -156], [-30, -158]], '#ff5aa0'); pipeCleaner(c, [[10, -138], [20, -156], [30, -158]], '#ff5aa0'); googly(c, -14, -132, 9, t); googly(c, 14, -132, 9, t + 2); },
    toad: function (c, t, bob) { var B = new Path2D('M-60 0C-76 -40 -44 -76 0 -76C44 -76 76 -40 60 0Z'), tg = prefs.reducedMotion ? 0.4 : Math.max(0, Math.sin(t * 1.4)); [-1, 1].forEach(function (d) { var F = new Path2D(); F.ellipse(d * 56, -10, 20, 13, 0, 0, 7); cutout(c, F, 'rgba(50,130,110,.82)'); }); cutout(c, B, 'rgba(70,165,135,.82)'); ['#ffe066', '#ff8ac0', '#ffe066', '#b48cff', '#ff8ac0'].forEach(function (q, i) { c.fillStyle = q; c.beginPath(); c.arc([-40, -22, 6, 30, 44][i], [-34, -62, -66, -54, -28][i], [7, 5, 6, 7, 5][i], 0, 7); c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 1.5; c.stroke(); }); c.strokeStyle = '#1a1230'; c.lineWidth = 4; c.beginPath(); c.moveTo(-38, -28); c.quadraticCurveTo(0, -10, 38, -28); c.stroke(); c.fillStyle = '#ff5a7a'; c.strokeStyle = '#8a1a3a'; c.lineWidth = 2; for (var i = 0; i < 5; i++) { c.beginPath(); c.rect(-9 - i * 9 * tg, -20 + i * 4, 12, 9); c.fill(); c.stroke(); } googly(c, -28, -76, 14, t); googly(c, 28, -76, 14, t + 1.5); },
    cactus: function (c, t, bob) { var B = new Path2D('M-24 0L-24 -100C-24 -132 24 -132 24 -100L24 0Z'), L = new Path2D('M-20 -44L-44 -44C-58 -44 -58 -60 -58 -84C-58 -96 -42 -96 -42 -84L-42 -62L-20 -62Z'), R = new Path2D('M20 -58L44 -58C58 -58 58 -74 58 -98C58 -110 42 -110 42 -98L42 -76L20 -76Z'); [L, R, B].forEach(function (q) { cutout(c, q, 'rgba(60,160,80,.82)'); }); [[-12, -110], [12, -100], [-14, -44], [12, -28], [-12, -18], [-50, -76], [50, -90], [14, -60]].forEach(function (q, i) { pipeCleaner(c, [[q[0] - 6, q[1] - 5], [q[0] + 6, q[1] + 5]], '#ffe9a0'); }); ['#ff5aa0', '#ff9a2a', '#ff5aa0', '#ff9a2a', '#ff5aa0'].forEach(function (q, i) { var a = i * 1.2566; c.fillStyle = q; c.beginPath(); c.ellipse(Math.cos(a) * 10, -132 + Math.sin(a) * 9, 9, 6, a, 0, 7); c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 1.5; c.stroke(); }); googly(c, -9, -84, 9, t); googly(c, 10, -84, 9, t + 1); c.strokeStyle = '#1a1230'; c.lineWidth = 4; c.beginPath(); c.moveTo(-18, -99); c.lineTo(-3, -93); c.moveTo(18, -99); c.lineTo(3, -93); c.moveTo(-9, -62); c.quadraticCurveTo(0, -70, 9, -62); c.stroke(); },
    yeti: function (c, t, bob) { var sw = prefs.reducedMotion ? 0 : Math.sin(t * 2) * 5, B = new Path2D('M-50 0C-64 -60 -46 -128 0 -132C46 -128 64 -60 50 0Z'), A = new Path2D('M-44 -92C-84 -84 -88 -40 -74 -22L-54 -28C-58 -50 -50 -66 -38 -70Z'), A2 = new Path2D('M44 -92C84 -84 88 -40 74 -22L54 -28C58 -50 50 -66 38 -70Z'); cutout(c, A, 'rgba(150,200,240,.85)'); cutout(c, A2, 'rgba(150,200,240,.85)'); cutout(c, B, 'rgba(170,215,248,.85)'); for (var y = 0; y < 5; y++) paperFringe(c, -46 + Math.abs(y - 2) * 2, -38 - y * 13 + 10, 46 - Math.abs(y - 2) * 2, -38 - y * 13 + 10, 9, 15, '#ffffff'); var F = new Path2D(); F.ellipse(0, -102, 30, 21, 0, 0, 7); cutout(c, F, 'rgba(90,120,200,.82)'); googly(c, -12, -106, 9, t); googly(c, 12, -106, 9, t + 1); c.fillStyle = '#fff'; [-9, 5].forEach(function (x) { c.beginPath(); c.moveTo(x, -94); c.lineTo(x + 5, -94); c.lineTo(x + 2.5, -84); c.fill(); }); paperStraw(c, -22, -126, -34, -150, '#4ac0f0'); paperStraw(c, 22, -126, 34, -150, '#4ac0f0'); },
    bat: function (c, t, bob) { var y = -84 + bob * 2.5, f = prefs.reducedMotion ? 0 : Math.sin(t * 9) * 16; [-1, 1].forEach(function (d) { for (var i = 0; i < 5; i++) { var x1 = d * (14 + i * 15), x2 = d * (29 + i * 15); c.beginPath(); c.moveTo(x1, y - 18 - f * i / 5 - i * 5); c.lineTo(x2, y - 22 - f * (i + 1) / 5 - i * 5); c.lineTo(x2, y + 20 - f * (i + 1) / 5 - i * 8 + (i % 2 ? 8 : 0)); c.lineTo(x1, y + 20 - f * i / 5 - i * 8 + (i % 2 ? 0 : 8)); c.closePath(); c.fillStyle = i % 2 ? '#7a3ab8' : '#a86ae0'; c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 2.5; c.stroke(); } }); var B = new Path2D(); B.ellipse(0, y, 25, 28, 0, 0, 7); cutout(c, B, 'rgba(90,60,150,.85)'); var E = new Path2D('M-20 ' + (y - 18) + 'L-24 ' + (y - 48) + 'L-5 ' + (y - 27) + 'Z M20 ' + (y - 18) + 'L24 ' + (y - 48) + 'L5 ' + (y - 27) + 'Z'); cutout(c, E, 'rgba(120,80,190,.85)'); googly(c, -10, y - 6, 9, t); googly(c, 10, y - 6, 9, t + 1); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-8, y + 9); c.lineTo(-3, y + 9); c.lineTo(-5.5, y + 18); c.moveTo(8, y + 9); c.lineTo(3, y + 9); c.lineTo(5.5, y + 18); c.fill(); pipeCleaner(c, [[-8, y + 26], [-10, y + 38]], '#ff9a2a'); pipeCleaner(c, [[8, y + 26], [10, y + 38]], '#ff9a2a'); },
    spider: function (c, t, bob) { var i; [-1, 1].forEach(function (d) { for (i = 0; i < 4; i++) { var st = prefs.reducedMotion ? 0 : Math.sin(t * 6 + i * 1.6 + d) * 5, kx = d * (50 + i * 7), ky = -86 + i * 15 + st; paperStraw(c, d * 22, -50, kx, ky, ['#e8334a', '#ff9a2a', '#2f78d8', '#4ab06a'][i]); paperStraw(c, kx, ky, d * (62 + i * 9 - 10 * (3 - i)), 0 - (3 - i) * 5, ['#e8334a', '#ff9a2a', '#2f78d8', '#4ab06a'][i]); } }); var B = new Path2D(); B.ellipse(0, -58 + bob, 38, 33, 0, 0, 7); cutout(c, B, 'rgba(70,50,90,.88)'); tapeStrip(c, 0, -80 + bob, 34, 7, 0.1, 'rgba(255,90,160,.95)'); tapeStrip(c, 2, -38 + bob, 40, 7, -0.08, 'rgba(255,224,102,.95)'); [[-16, -62, 9], [16, -62, 9], [0, -70, 7], [-5, -52, 5], [8, -50, 5], [-26, -52, 4], [27, -50, 4]].forEach(function (q, i) { googly(c, q[0], q[1] + bob, q[2], t + i); }); },
    ghost: function (c, t, bob) { var y = bob * 2.4 - 12, w = prefs.reducedMotion ? 0 : Math.sin(t * 2.4) * 5, B = new Path2D('M-48 ' + (y - 2) + 'L-50 ' + (y - 74) + 'C-48 ' + (y - 142) + ' 48 ' + (y - 142) + ' 50 ' + (y - 74) + 'L48 ' + (y - 2) + 'L' + (32 + w) + ' ' + (y - 18) + 'L' + (16 + w) + ' ' + y + 'L' + w + ' ' + (y - 18) + 'L' + (-16 + w) + ' ' + y + 'L' + (-32 + w) + ' ' + (y - 18) + 'Z'); cutout(c, B, 'rgba(225,235,255,.85)'); [[-18, -88, 15], [18, -90, 12], [0, -112, 8], [-34, -58, 7], [32, -62, 9], [-8, -52, 6], [12, -40, 8], [-26, -30, 5], [-30, -110, 6], [34, -34, 5], [26, -116, 5]].forEach(function (q, i) { googly(c, q[0], q[1] + y + 4, q[2], t + i * 0.7); }); var M2 = new Path2D(); M2.ellipse(2, y - 64, 7, 9, 0, 0, 7); c.fillStyle = '#1a1230'; c.fill(M2); },
    knight: function (c, t, bob) { paperStraw(c, 66, 4, 66, -146, '#e8334a'); var tip = new Path2D('M56 -144L66 -172L76 -144Z'); cutout(c, tip, 'rgba(200,210,225,.88)'); [-24, 24].forEach(function (x) { var L = new Path2D(); L.rect(x - 12, -32, 24, 32); cutout(c, L, 'rgba(70,90,140,.85)'); }); var B = new Path2D(); B.rect(-42, -96, 84, 68); cutout(c, B, 'rgba(90,120,190,.85)'); var A = new Path2D(); A.rect(40, -90, 30, 22); cutout(c, A, 'rgba(70,90,140,.85)'); tapeStrip(c, 0, -88, 88, 9, 0); tapeStrip(c, 0, -38, 88, 9, 0); tapeStrip(c, 0, -63, 9, 58, 0); var H2 = new Path2D(); H2.rect(-30, -140, 60, 46); cutout(c, H2, 'rgba(120,150,215,.85)'); c.fillStyle = '#1a1230'; c.fillRect(-24, -126, 48, 18); googly(c, -11, -117, 8, t); googly(c, 11, -117, 8, t + 1); tapeStrip(c, 0, -137, 64, 8, 0); pipeCleaner(c, [[0, -140], [-6, -158], [-20, -166], [-34, -160]], '#e8334a'); var S2 = new Path2D('M-74 -92L-34 -92L-34 -58Q-36 -34 -54 -26Q-72 -34 -74 -58Z'); cutout(c, S2, 'rgba(230,180,50,.88)'); tapeStrip(c, -54, -62, 34, 7, 0.7, 'rgba(232,51,74,.95)'); tapeStrip(c, -54, -62, 34, 7, -0.7, 'rgba(232,51,74,.95)'); },
    dragon: function (c, t, bob) {
      var rm = prefs.reducedMotion, fl = rm ? 0 : Math.sin(t * 3) * 9, red = 'rgba(205,45,50,.86)', gold = 'rgba(245,180,50,.88)', i;
      [-1, 1].forEach(function (d) { var Wg = new Path2D('M' + d * 34 + ' -96L' + d * 104 + ' ' + (-176 - fl) + 'L' + d * 136 + ' ' + (-112 - fl) + 'L' + d * 106 + ' ' + (-116 - fl * 0.6) + 'L' + d * 100 + ' ' + (-82 - fl * 0.4) + 'L' + d * 72 + ' -92L' + d * 40 + ' -56Z'); cutout(c, Wg, gold); paperStraw(c, d * 38, -92, d * 102, -172 - fl, '#e8334a'); });
      for (i = 5; i >= 0; i--) { var T2 = new Path2D(); T2.arc(52 + i * 15, -18 - Math.sin(i * 0.7) * 14, 19 - i * 2.3, 0, 7); cutout(c, T2, i % 2 ? gold : red); } var Tt = new Path2D('M128 -24L152 -40L148 -10Z'); cutout(c, Tt, gold);
      [-30, 30].forEach(function (x) { var F = new Path2D(); F.ellipse(x, -9, 22, 13, 0, 0, 7); cutout(c, F, red); [-12, 0, 12].forEach(function (q) { c.fillStyle = '#fff2c0'; c.beginPath(); c.moveTo(x + q - 4, -3); c.lineTo(x + q + 4, -3); c.lineTo(x + q, 6); c.fill(); }); });
      var B = new Path2D('M-52 -8C-66 -70 -40 -112 0 -114C40 -112 66 -70 52 -8Z'); cutout(c, B, red); for (i = 0; i < 4; i++) { var Bl = new Path2D(); Bl.rect(-26 + i * 2, -34 - i * 19, 52 - i * 4, 15); cutout(c, Bl, gold); }
      for (i = 0; i < 9; i++) { var a = -2.75 + i * 0.295; paperStraw(c, Math.cos(a) * 30, -142 + Math.sin(a) * 26, Math.cos(a) * 60, -142 + Math.sin(a) * 54, ['#ff9a2a', '#ffe066', '#e8334a'][i % 3]); }
      var Hd = new Path2D('M-40 -158C-40 -184 40 -184 40 -158L32 -122C18 -106 -18 -106 -32 -122Z'); cutout(c, Hd, red); var Sn = new Path2D('M-26 -140L26 -140L20 -112L-20 -112Z'); cutout(c, Sn, gold); c.fillStyle = '#1a1230'; [-9, 9].forEach(function (x) { c.beginPath(); c.arc(x, -130, 3.5, 0, 7); c.fill(); }); pipeCleaner(c, [[-28, -128], [-52, -120], [-64, -132]], '#ffe066'); pipeCleaner(c, [[28, -128], [52, -120], [64, -132]], '#ffe066');
      googly(c, -18, -156, 13, t); googly(c, 18, -156, 13, t + 1); c.strokeStyle = '#1a1230'; c.lineWidth = 5; c.beginPath(); c.moveTo(-34, -176); c.lineTo(-8, -166); c.moveTo(34, -176); c.lineTo(8, -166); c.stroke();
      for (i = 0; i < 5; i++) { var ph = rm ? 0.5 : (t * 1.3 + i * 0.2) % 1; c.save(); c.globalAlpha *= 1 - ph; c.translate(-20 - ph * 66, -114 + ph * 26 + Math.sin(i * 2) * 8); c.rotate(i + ph * 2); c.fillStyle = ['#ff7a2a', '#ffe066', '#ff4a3a'][i % 3]; c.beginPath(); c.moveTo(-9, 7); c.lineTo(0, -12); c.lineTo(9, 7); c.closePath(); c.fill(); c.restore(); }   // paper flames
    }
  };
  var REALM_AT = { puff: { head: [0, -92], body: [0, -44] }, stalker: { head: [0, -140], body: [0, -84] }, toad: { head: [0, -86], body: [0, -44] }, cactus: { head: [0, -130], body: [0, -50] }, yeti: { head: [0, -132], body: [0, -60] }, bat: { head: [0, -112], body: [0, -78] }, spider: { head: [0, -92], body: [0, -54] }, ghost: { head: [0, -142], body: [0, -70] }, knight: { head: [0, -142], body: [0, -62] }, dragon: { head: [0, -180], body: [0, -66] } };
  Object.keys(REALM_AT).forEach(function (k) { PAL_AT[k] = REALM_AT[k]; });
  // --- behind the star doors: three creatures for each dungeon, the third its boss
  function pth(d) { return new Path2D(d); } function disc(x, y, rx, ry) { var P = new Path2D(); P.ellipse(x, y, rx, ry || rx, 0, 0, 7); return P; } function boxy(x, y, w, h) { var P = new Path2D(); P.rect(x, y, w, h); return P; }
  function brows(c, x, y, w, up) { c.strokeStyle = '#1a1230'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - w, y - up); c.lineTo(x - w * 0.25, y); c.moveTo(x + w, y - up); c.lineTo(x + w * 0.25, y); c.stroke(); }
  function teeth(c, x1, x2, y, n, h) { c.fillStyle = '#fff8e8'; c.strokeStyle = '#1a1230'; c.lineWidth = 2; for (var i = 0; i < n; i++) { var w = (x2 - x1) / n, x = x1 + i * w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w / 2, y + h); c.closePath(); c.fill(); c.stroke(); } }
  function paperLeaf(c, x, y, r, a, col) { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.5, -r * 0.5, r, 0); c.quadraticCurveTo(r * 0.5, r * 0.5, 0, 0); c.fillStyle = col; c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 2.5; c.stroke(); c.beginPath(); c.moveTo(r * 0.12, 0); c.lineTo(r * 0.8, 0); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.5; c.stroke(); c.restore(); }
  function sway(t, v, k) { return prefs.reducedMotion ? 0 : Math.sin(t * v) * k; }
  var VBEAST = {
    sprout: function (c, t, bob) { var i, w = sway(t, 2, 0.08); pipeCleaner(c, [[0, -20], [-8, -6], [-26, 0]], '#8a5a2a'); pipeCleaner(c, [[0, -20], [10, -8], [28, 0]], '#8a5a2a'); for (i = 0; i < 7; i++) paperLeaf(c, 0, -46 + bob, 60, -Math.PI + i * Math.PI / 6 + w * (i - 3), i % 2 ? '#3f9a4a' : '#62c25a'); cutout(c, disc(0, -44 + bob, 34, 32), 'rgba(120,200,80,.85)'); googly(c, -12, -54 + bob, 10, t); googly(c, 13, -52 + bob, 8, t + 1); c.fillStyle = '#1a1230'; c.beginPath(); c.arc(0, -34 + bob, 15, 0, Math.PI); c.fill(); teeth(c, -13, 13, -34 + bob, 4, 7); },
    tangler: function (c, t, bob) { var i, a, w = sway(t, 3, 8), V = ['#3f9a4a', '#62c25a', '#8ad86a']; for (i = 0; i < 6; i++) { a = -2.9 + i * 0.52; pipeCleaner(c, [[Math.cos(a) * 20, -52 + Math.sin(a) * 20], [Math.cos(a) * 52 + w, -56 + Math.sin(a) * 44], [Math.cos(a) * 66 - w, -44 + Math.sin(a) * 66]], V[i % 3]); } [-30, 0, 30].forEach(function (x, j) { pipeCleaner(c, [[x * 0.5, -30], [x - w * 0.4, -14], [x * 1.4, 0]], V[j]); }); cutout(c, disc(0, -52, 30), 'rgba(60,130,70,.88)'); for (i = 0; i < 3; i++) { c.strokeStyle = V[i]; c.lineWidth = 5; c.beginPath(); c.arc(0, -52, 25 - i * 7, i * 1.3 + 0.4, i * 1.3 + 2.4); c.stroke(); } googly(c, -11, -58, 10, t); googly(c, 12, -58, 10, t + 2); brows(c, 0, -68, 22, 8); },
    trunk: function (c, t, bob) { var i, w = sway(t, 1.6, 6); [-1, 1].forEach(function (d) { paperStraw(c, d * 44, -96, d * 88, -128 - w * d, '#8a5a2a'); paperStraw(c, d * 86, -126 - w * d, d * 110, -104 - w * d, '#8a5a2a'); for (i = 0; i < 3; i++) paperLeaf(c, d * 84, -128 - w * d, 30, -1.57 + (i - 1) * 0.8, i % 2 ? '#62c25a' : '#3f9a4a'); }); [-46, -16, 16, 46].forEach(function (x) { cutout(c, pth('M' + (x - 16) + ' 2L' + x + ' -30L' + (x + 16) + ' 2Z'), 'rgba(110,70,40,.88)'); }); cutout(c, pth('M-58 -8C-50 -60 -50 -110 -56 -150L56 -150C50 -110 50 -60 58 -8Z'), 'rgba(150,98,56,.88)'); c.strokeStyle = 'rgba(70,38,20,.7)'; c.lineWidth = 3; [[-40, -20, -36, -66], [38, -18, 34, -60], [-38, -134, -36, -116], [40, -132, 37, -112]].forEach(function (q) { c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[2], q[3]); c.stroke(); }); for (i = 0; i < 11; i++) paperLeaf(c, -50 + i * 10, -148, 34, -2.6 + i * 0.205, ['#3f9a4a', '#62c25a', '#ff9a3a'][i % 3]); googly(c, -22, -104, 16, t); googly(c, 22, -104, 16, t + 1); brows(c, 0, -118, 42, 12); cutout(c, disc(0, -82, 11, 9), 'rgba(190,130,80,.9)'); c.fillStyle = '#2a1420'; c.beginPath(); c.ellipse(0, -50, 32, 14 + Math.abs(sway(t, 2.4, 5)), 0, 0, 7); c.fill(); teeth(c, -26, 26, -59, 5, 10); },
    wrapling: function (c, t, bob) { var i, w = sway(t, 2.4, 5); [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 22 + ' -74L' + d * 62 + ' ' + (-84 + w * d) + 'L' + d * 62 + ' ' + (-66 + w * d) + 'L' + d * 24 + ' -54Z'), 'rgba(236,220,180,.9)'); }); cutout(c, pth('M-30 0L-34 -60C-34 -120 34 -120 34 -60L30 0L8 0L4 -22L-4 -22L-8 0Z'), 'rgba(236,220,180,.9)'); for (i = 0; i < 7; i++) tapeStrip(c, (i % 2 ? 3 : -3), -12 - i * 14, 62 - Math.abs(i - 3) * 2, 8, i % 2 ? 0.14 : -0.12, i % 3 ? 'rgba(250,240,212,.95)' : 'rgba(214,188,136,.95)'); c.fillStyle = '#1a1230'; c.fillRect(-25, -92, 50, 17); googly(c, -11, -84, 8, t); googly(c, 11, -84, 8, t + 1); tapeStrip(c, 34, -24 + w, 30, 8, 0.9, 'rgba(250,240,212,.95)'); },
    drifter: function (c, t, bob) { var y = bob * 2 - 14; cutout(c, pth('M0 ' + (y - 100) + 'L54 ' + y + 'L-54 ' + y + 'Z'), 'rgba(230,178,84,.9)'); c.strokeStyle = 'rgba(140,90,34,.8)'; c.lineWidth = 3; [[-26, -24, 26, -24], [-38, -8, -8, -8], [12, -8, 40, -8]].forEach(function (q) { c.beginPath(); c.moveTo(q[0], y + q[1]); c.lineTo(q[2], y + q[3]); c.stroke(); }); googly(c, 0, y - 50, 17, t); c.strokeStyle = '#1a1230'; c.lineWidth = 4; c.beginPath(); c.moveTo(-22, y - 66); c.quadraticCurveTo(0, y - 80, 22, y - 66); c.stroke(); ['#3a8ad8', '#e8334a', '#3a8ad8'].forEach(function (q, i) { tapeStrip(c, (i - 1) * 16, y - 16, 10, 6, 0, q); }); paperFringe(c, -44, y + 2, 44, y + 2, 8, 12, '#f4d490'); },
    crinkle: function (c, t, bob) { var i, w = sway(t, 1.7, 7); for (i = 0; i < 6; i++) [-1, 1].forEach(function (d) { paperStraw(c, d * (28 + i * 3), -158 + i * 13, d * (52 + i * 6), -150 + i * 17, i % 2 ? '#2f6fd8' : '#e8a020'); }); [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 48 + ' -96L' + d * 92 + ' ' + (-84 - w * d) + 'L' + d * 100 + ' ' + (-34 - w * d) + 'L' + d * 80 + ' ' + (-34 - w * d) + 'L' + d * 70 + ' ' + (-66 - w * d) + 'L' + d * 46 + ' -68Z'), 'rgba(240,226,190,.9)'); tapeStrip(c, d * 84, -58 - w * d, 26, 8, d * 0.2, 'rgba(214,188,136,.95)'); }); cutout(c, pth('M-48 0L-58 -84C-52 -116 52 -116 58 -84L48 0Z'), 'rgba(240,226,190,.9)'); for (i = 0; i < 6; i++) tapeStrip(c, i % 2 ? 4 : -4, -12 - i * 15, 100, 9, i % 2 ? 0.1 : -0.1, i % 2 ? 'rgba(250,242,216,.95)' : 'rgba(214,188,136,.95)'); cutout(c, disc(0, -138, 36, 38), 'rgba(240,226,190,.9)'); tapeStrip(c, 0, -164, 70, 13, 0, '#e8b020'); cutout(c, pth('M-8 -168L0 -192L8 -168Z'), 'rgba(60,130,230,.9)'); c.fillStyle = '#1a1230'; c.fillRect(-29, -153, 58, 22); googly(c, -13, -142, 10, t); googly(c, 13, -142, 10, t + 1); brows(c, 0, -153, 28, 5); tapeStrip(c, 0, -118, 62, 9, 0.12, 'rgba(250,242,216,.95)'); paperStraw(c, 0, -102, 0, -78, '#2f6fd8'); cutout(c, disc(0, -60, 13), 'rgba(232,176,32,.95)'); },
    imp: function (c, t, bob) { var y = bob; paperStraw(c, -14, -82 + y, -32, -114 + y, '#4ac0f0'); paperStraw(c, 14, -82 + y, 32, -114 + y, '#4ac0f0'); pipeCleaner(c, [[-30, -60 + y], [-54, -48 + y], [-58, -68 + y]], '#bfe8ff'); pipeCleaner(c, [[30, -60 + y], [54, -48 + y], [58, -68 + y]], '#bfe8ff'); cutout(c, pth('M-40 ' + (-90 + y) + 'L40 ' + (-90 + y) + 'L0 0Z'), 'rgba(120,196,244,.88)'); cutout(c, pth('M-18 ' + (-88 + y) + 'L18 ' + (-88 + y) + 'L0 ' + (-112 + y) + 'Z'), 'rgba(220,242,255,.9)'); googly(c, -14, -72 + y, 10, t); googly(c, 14, -72 + y, 10, t + 1); brows(c, 0, -84 + y, 26, 7); c.fillStyle = '#1a1230'; c.beginPath(); c.arc(0, -54 + y, 14, 0, Math.PI); c.fill(); teeth(c, -12, 12, -54 + y, 4, 6); },
    spinner: function (c, t, bob) { var i, a0 = prefs.reducedMotion ? 0.2 : t * 1.1, y = -66 + bob * 2; for (i = 0; i < 6; i++) { var a = a0 + i * Math.PI / 3, X = Math.cos(a), Y = Math.sin(a); pipeCleaner(c, [[X * 22, y + Y * 22], [X * 58, y + Y * 58]], '#e8f6ff'); pipeCleaner(c, [[X * 42 - Y * 14, y + Y * 42 + X * 14], [X * 34, y + Y * 34], [X * 42 + Y * 14, y + Y * 42 - X * 14]], '#8cd0ff'); } cutout(c, disc(0, y, 26), 'rgba(190,230,255,.9)'); googly(c, -9, y - 4, 9, t); googly(c, 10, y - 4, 9, t + 1); c.strokeStyle = '#1a1230'; c.lineWidth = 3.5; c.beginPath(); c.arc(0, y + 8, 7, 0.2, 2.9); c.stroke(); },
    flurry: function (c, t, bob) { var i, w = sway(t, 1.8, 8); [-1, 1].forEach(function (d) { paperStraw(c, d * 44, -92, d * 96, -112 + w * d, '#8a5a2a'); paperStraw(c, d * 88, -110 + w * d, d * 104, -134 + w * d, '#8a5a2a'); paperStraw(c, d * 92, -110 + w * d, d * 116, -106 + w * d, '#8a5a2a'); }); cutout(c, disc(0, -38, 66, 40), 'rgba(214,234,250,.92)'); cutout(c, disc(0, -92, 50, 38), 'rgba(228,242,254,.92)'); for (i = 0; i < 7; i++) paperStraw(c, -30 + i * 10, -164, (-30 + i * 10) * 1.35, -188 - (i % 2 ? 0 : 12), i % 2 ? '#4ac0f0' : '#2f6fd8'); cutout(c, disc(0, -144, 37, 33), 'rgba(240,249,255,.94)'); tapeStrip(c, 0, -168, 64, 10, 0, '#8cd0ff'); googly(c, -14, -150, 12, t); googly(c, 14, -150, 12, t + 1); brows(c, 0, -162, 32, 8); cutout(c, pth('M-5 -144L5 -144L-30 -130Z'), 'rgba(255,140,50,.95)'); c.fillStyle = '#1a1230'; c.beginPath(); c.arc(4, -128, 13, 0, Math.PI); c.fill(); teeth(c, -8, 16, -128, 4, 6); paperFringe(c, -44, -112, 44, -112, 9, 18, '#4a8ae0'); [[0, -86], [0, -60], [0, -34]].forEach(function (q) { cutout(c, disc(q[0], q[1], 6), 'rgba(50,70,120,.95)'); }); },
    bubbler: function (c, t, bob) { var y = bob; [[0, -24, 36, 24], [-8, -58, 28, 25], [8, -90, 21, 20]].forEach(function (q, i) { cutout(c, disc(q[0] + sway(t + i, 2.2, 3), q[1] + y, q[2], q[3]), ['rgba(70,150,170,.88)', 'rgba(90,180,190,.88)', 'rgba(130,214,212,.88)'][i]); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(q[0] - q[2] * 0.4, q[1] + y - q[3] * 0.4, 5, 8, 0.6, 0, 7); c.fill(); }); googly(c, -2, -94 + y, 9, t); googly(c, 17, -92 + y, 7, t + 1); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-4, -54 + y, 8, 6, 0, 0, 7); c.fill(); for (var i = 0; i < 4; i++) { var u = prefs.reducedMotion ? i * 0.25 : (t * 0.5 + i * 0.25) % 1; c.strokeStyle = 'rgba(190,244,240,' + (1 - u).toFixed(2) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(-34 + i * 22, -30 - u * 90, 5 + i % 2 * 3, 0, 7); c.stroke(); } },
    rustler: function (c, t, bob) { var i, w = sway(t, 3, 5); for (i = 0; i < 9; i++) { var k = i - 4; paperStraw(c, k * 5, -46, k * 10, 0, i % 2 ? '#3f8a3a' : '#8ab83a'); paperStraw(c, k * 5, -46, k * 11 + w, -118 - (i * 37 % 23), i % 2 ? '#8ab83a' : '#3f8a3a'); } [-3, 2].forEach(function (k) { cutout(c, disc(k * 11 + w, -126, 7, 16), 'rgba(130,80,44,.92)'); }); pipeCleaner(c, [[-26, -48], [0, -42], [26, -48]], '#c8803a'); googly(c, -12, -72, 12, t); googly(c, 13, -70, 10, t + 1); brows(c, 0, -86, 24, 7); },
    snapper: function (c, t, bob) { var i, op = prefs.reducedMotion ? 10 : 8 + Math.abs(Math.sin(t * 1.8)) * 12; [-30, 30].forEach(function (x, i) { pipeCleaner(c, [[x * 0.8, -106], [x * 1.2 + sway(t + i, 2, 4), -140], [x * 1.5 + sway(t + i, 2, 7), -166]], '#8ab83a'); }); cutout(c, pth('M-84 0C-96 -70 -56 -122 0 -122C56 -122 96 -70 84 0Z'), 'rgba(84,130,70,.9)'); [[-52, -86, 9], [44, -92, 11], [8, -108, 7], [-20, -100, 5], [66, -60, 7], [-70, -54, 6]].forEach(function (q) { cutout(c, disc(q[0], q[1], q[2]), 'rgba(150,190,90,.95)'); }); c.fillStyle = '#2a1020'; c.beginPath(); c.ellipse(0, -44, 64, 22 + op, 0, 0, 7); c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#e8507a'; c.beginPath(); c.ellipse(0, -30 + op * 0.4, 34, 12, 0, 0, 7); c.fill(); teeth(c, -50, 50, -58 - op * 0.75, 8, 18); c.save(); c.scale(1, -1); teeth(c, -44, 44, 28 - op * 0.75, 7, 14); c.restore(); googly(c, -46 + sway(t, 2, 7), -172, 17, t); googly(c, 46 + sway(t + 1, 2, 7), -172, 17, t + 1); paperFringe(c, -76, -6, 76, -6, 14, 12, '#5f9a4a'); },
    roller: function (c, t, bob) { var a = prefs.reducedMotion ? 0.3 : Math.sin(t * 1.3) * 0.6, i; cutout(c, disc(0, -50, 48), 'rgba(140,140,150,.9)'); c.save(); c.translate(0, -50); c.rotate(a); for (i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.fillStyle = i % 2 ? '#6a6a7c' : '#b8b8c8'; c.fillRect(30, -6, 11, 12); } googly(c, -14, -6, 12, t); googly(c, 14, -6, 12, t + 1); brows(c, 0, -20, 28, 6); c.fillStyle = '#1a1230'; c.fillRect(-15, 14, 30, 7); c.fillStyle = '#fff8e8'; [-12, -3, 6].forEach(function (x) { c.fillRect(x, 14, 6, 5); }); c.restore(); },
    whirligig: function (c, t, bob) { var hop = prefs.reducedMotion ? 0 : -Math.abs(Math.sin(t * 3)) * 10, a0 = prefs.reducedMotion ? 0.3 : t * 2.4, i; paperStraw(c, 0, hop, 0, -70 + hop, '#e8334a'); c.save(); c.translate(0, -82 + hop); c.rotate(a0); for (i = 0; i < 4; i++) { c.rotate(Math.PI / 2); cutout(c, pth('M0 0L52 -8L30 -38Z'), ['rgba(255,100,130,.9)', 'rgba(255,208,70,.9)', 'rgba(90,180,240,.9)', 'rgba(130,210,100,.9)'][i]); } c.restore(); cutout(c, disc(0, -82 + hop, 19), 'rgba(255,244,214,.95)'); googly(c, -7, -85 + hop, 7, t); googly(c, 8, -85 + hop, 7, t + 1); c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.beginPath(); c.arc(0, -76 + hop, 6, 0.2, 2.9); c.stroke(); },
    rumble: function (c, t, bob) { var w = sway(t, 1.8, 1), cols = ['rgba(140,120,96,.92)', 'rgba(112,140,100,.92)', 'rgba(150,130,160,.92)']; [-1, 1].forEach(function (d) { cutout(c, boxy(d > 0 ? 62 : -96, -96 + w * 7 * d, 34, 30), cols[2]); paperStraw(c, d * 52, -84, d * 64, -82 + w * 7 * d, '#8a5a2a'); cutout(c, boxy(d > 0 ? 70 : -102, -62 + w * 10 * d, 32, 36), cols[0]); }); [[64, 60, 0], [52, 56, -60], [40, 50, -116]].forEach(function (q, i) { var x = w * (i + 1) * 3 * (i % 2 ? -1 : 1); cutout(c, boxy(x - q[0], q[2] - q[1], q[0] * 2, q[1]), cols[i]); tapeStrip(c, x, q[2] - q[1] + 5, q[0] * 2 - 10, 8, 0.02); var ey = q[2] - q[1] * 0.55; googly(c, x - 15, ey, 11 - i, t + i); googly(c, x + 15, ey, 11 - i, t + i + 1); brows(c, x, ey - 11, 28, 7); c.fillStyle = '#1a1230'; c.fillRect(x - 17, q[2] - 18, 34, 9); teeth(c, x - 15, x + 15, q[2] - 18, 5, 6); }); cutout(c, pth('M-18 -166L0 -190L18 -166Z'), 'rgba(112,170,90,.95)'); }
  };
  Object.keys(VBEAST).forEach(function (k) { BEAST[k] = VBEAST[k]; });
  var VAULT_AT = { sprout: { head: [0, -84], body: [0, -40] }, tangler: { head: [0, -82], body: [0, -48] }, trunk: { head: [0, -160], body: [0, -70] }, wrapling: { head: [0, -106], body: [0, -50] }, drifter: { head: [0, -112], body: [0, -44] }, crinkle: { head: [0, -176], body: [0, -60] }, imp: { head: [0, -108], body: [0, -48] }, spinner: { head: [0, -92], body: [0, -60] }, flurry: { head: [0, -178], body: [0, -80] }, bubbler: { head: [8, -110], body: [0, -44] }, rustler: { head: [0, -110], body: [0, -54] }, snapper: { head: [0, -122], body: [0, -60] }, roller: { head: [0, -98], body: [0, -44] }, whirligig: { head: [0, -102], body: [0, -70] }, rumble: { head: [0, -168], body: [0, -80] }, thrall: { head: [0, -140], body: [0, -62] }, thornhound: { head: [-96, -100], body: [10, -70] }, lanternmoth: { head: [0, -126], body: [0, -94] }, squire: { head: [0, -132], body: [0, -60] }, mossback: { head: [-120, -60], body: [0, -80] }, hollowstag: { head: [-80, -200], body: [0, -96] }, scarab: { head: [-84, -60], body: [0, -60] }, jackal: { head: [-110, -110], body: [0, -64] }, cobra: { head: [-10, -176], body: [0, -60] }, sphinxcat: { head: [-56, -132], body: [10, -50] }, obelisk: { head: [0, -200], body: [0, -100] }, frostwolf: { head: [-100, -112], body: [0, -66] }, iciclebat: { head: [0, -140], body: [0, -110] }, snowowl: { head: [0, -140], body: [0, -60] }, mammoth: { head: [-74, -126], body: [0, -80] }, glacierram: { head: [-90, -126], body: [0, -76] }, bogfrog: { head: [-6, -110], body: [0, -50] }, mireeel: { head: [-60, -176], body: [0, -80] }, heron: { head: [-26, -186], body: [0, -96] }, lilycroc: { head: [-90, -66], body: [0, -50] }, bogwisp: { head: [0, -200], body: [0, -100] }, mole: { head: [-16, -126], body: [0, -60] }, badger: { head: [-4, -164], body: [0, -70] }, goldbeetle: { head: [-70, -56], body: [0, -60] }, rockhare: { head: [-56, -126], body: [0, -60] }, cairn: { head: [0, -220], body: [0, -100] }, cliffgoat: { head: [-86, -110], body: [0, -70] }, galehawk: { head: [-34, -150], body: [0, -100] }, snowsprite: { head: [0, -150], body: [0, -110] }, rockslide: { head: [4, -130], body: [0, -50] }, glowworm: { head: [-62, -76], body: [0, -40] }, rockgnawer: { head: [-20, -112], body: [0, -50] }, dripling: { head: [0, -160], body: [0, -50] }, stonesentinel: { head: [0, -200], body: [0, -100] }, forgeimp: { head: [0, -150], body: [0, -60] }, runeflitter: { head: [0, -150], body: [0, -100] }, summitroc: { head: [-50, -180], body: [0, -100] }, hollowking: { head: [0, -270], body: [0, -110] }, wiltling: { head: [-30, -150], body: [0, -60] }, dustbunny: { head: [-10, -108], body: [0, -46] }, stumpgrump: { head: [0, -112], body: [0, -50] }, twigstrider: { head: [0, -176], body: [0, -130] }, loosethread: { head: [0, -112], body: [0, -54] }, ragcrow: { head: [-46, -146], body: [0, -76] }, dusttwister: { head: [0, -160], body: [0, -80] }, crackcrawler: { head: [-86, -62], body: [0, -40] }, inkblot: { head: [0, -108], body: [0, -50] }, gloomfin: { head: [-10, -142], body: [0, -90] }, graybull: { head: [-90, -176], body: [0, -100] }, hollowstump: { head: [0, -212], body: [0, -100] }, greatsnarl: { head: [0, -200], body: [0, -96] }, dustserpent: { head: [-50, -214], body: [0, -90] }, silentbell: { head: [0, -214], body: [0, -110] }, stormheart: { head: [0, -196], body: [0, -110] } };
  Object.keys(VAULT_AT).forEach(function (k) { PAL_AT[k] = VAULT_AT[k]; });
  // --- the tough ones: bigger, and few
  var TBEAST = {
    stormkite: function (c, t, bob) { var y = bob * 2.5 - 8, w = sway(t, 2.2, 8); pipeCleaner(c, [[0, y - 34], [-16 + w, y - 22], [8 + w, y - 14], [-8, y - 2], [18 - w, y + 6]], '#ffe066'); [-1, 1].forEach(function (d) { paperFringe(c, d * 30, y - 84, d * 64, y - 92, 4, 22, d > 0 ? '#4ac0f0' : '#ff5aa0'); }); cutout(c, pth('M0 ' + (y - 160) + 'L66 ' + (y - 96) + 'L0 ' + (y - 30) + 'L-66 ' + (y - 96) + 'Z'), 'rgba(70,80,170,.9)'); cutout(c, pth('M0 ' + (y - 160) + 'L66 ' + (y - 96) + 'L0 ' + (y - 96) + 'Z'), 'rgba(110,130,220,.9)'); paperStraw(c, 0, y - 156, 0, y - 34, '#ffe066'); cutout(c, pth('M8 ' + (y - 148) + 'L-16 ' + (y - 122) + 'L0 ' + (y - 122) + 'L-10 ' + (y - 104) + 'L20 ' + (y - 130) + 'L4 ' + (y - 130) + 'Z'), 'rgba(255,220,70,.98)'); googly(c, -20, y - 92, 13, t); googly(c, 20, y - 92, 13, t + 1); brows(c, 0, y - 106, 38, 11); c.fillStyle = '#1a1230'; c.beginPath(); c.arc(0, y - 72, 15, 0, Math.PI); c.fill(); teeth(c, -13, 13, y - 72, 4, 8); },
    brute: function (c, t, bob) { var w = sway(t, 1.8, 6), i; [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 40 + ' -112C' + d * 92 + ' -112 ' + d * 100 + ' -60 ' + d * 92 + ' ' + (-24 + w * d) + 'L' + d * 62 + ' ' + (-24 + w * d) + 'C' + d * 66 + ' -56 ' + d * 60 + ' -72 ' + d * 38 + ' -74Z'), 'rgba(46,104,58,.9)'); cutout(c, disc(d * 78, -20 + w * d, 23, 20), 'rgba(84,150,70,.9)'); [[-12, -34], [4, -38], [16, -26]].forEach(function (q) { pipeCleaner(c, [[d * 78 + q[0], q[1] + w * d], [d * 78 + q[0] * 1.5, q[1] - 14 + w * d]], '#d8e08a'); }); cutout(c, disc(d * 26, -8, 20, 12), 'rgba(46,104,58,.9)'); }); cutout(c, pth('M-52 -12C-70 -70 -52 -138 0 -142C52 -138 70 -70 52 -12Z'), 'rgba(58,124,64,.9)'); for (i = 0; i < 9; i++) { var a = -2.9 + i * 0.335; pipeCleaner(c, [[Math.cos(a) * 46, -92 + Math.sin(a) * 44], [Math.cos(a) * 66, -92 + Math.sin(a) * 66]], '#d8e08a'); } [[-34, -40, 0.4], [26, -34, 2.4], [-8, -28, 1.2], [36, -60, 2.9]].forEach(function (q) { paperLeaf(c, q[0], q[1], 22, q[2], '#8ad86a'); }); googly(c, -18, -102, 13, t); googly(c, 18, -102, 13, t + 1); brows(c, 0, -114, 38, 13); c.fillStyle = '#1a1230'; c.fillRect(-28, -82, 56, 18); teeth(c, -26, 26, -82, 5, 11); },
    whirl: function (c, t, bob) { var i, n = 7; for (i = 0; i < n; i++) { var u = i / (n - 1), r0 = 16 + u * 50, x = sway(t + i * 0.5, 3, 9) * (1 - u * 0.4), y = -8 - u * 128; cutout(c, disc(x, y, r0, 12 + u * 5), i % 2 ? 'rgba(236,188,104,.92)' : 'rgba(204,146,70,.92)'); tapeStrip(c, x - r0 * 0.3, y + 3, r0 * 0.7, 5, 0.06, 'rgba(255,236,180,.95)'); } var hx = sway(t + 2.5, 3, 6); googly(c, hx - 19, -98, 14, t); googly(c, hx + 19, -98, 14, t + 1); brows(c, hx, -112, 38, 13); c.fillStyle = '#4a2a10'; c.beginPath(); c.ellipse(hx, -72, 17, 10, 0, 0, 7); c.fill(); for (i = 0; i < 6; i++) { var a = (prefs.reducedMotion ? i : t * 3 + i * 1.05); c.fillStyle = '#f4d490'; c.fillRect(Math.cos(a) * 74 - 4, -70 + Math.sin(a * 1.3) * 50, 8, 8); } },
    ogre: function (c, t, bob) { var w = sway(t, 1.5, 7); paperStraw(c, 70, -50 + w, 92, -112 + w, '#8a5a2a'); cutout(c, pth('M74 ' + (-108 + w) + 'L86 ' + (-168 + w) + 'L112 ' + (-150 + w) + 'L112 ' + (-104 + w) + 'Z'), 'rgba(170,226,255,.94)'); [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 44 + ' -104C' + d * 92 + ' -100 ' + d * 90 + ' -56 ' + d * 82 + ' ' + (-34 + (d > 0 ? w : -w)) + 'L' + d * 56 + ' ' + (-34 + (d > 0 ? w : -w)) + 'L' + d * 44 + ' -66Z'), 'rgba(60,110,180,.9)'); cutout(c, boxy(d * 26 - 17, -26, 34, 27), 'rgba(50,92,156,.9)'); }); cutout(c, pth('M-58 -16C-70 -60 -60 -112 0 -116C60 -112 70 -60 58 -16Z'), 'rgba(76,134,206,.9)'); cutout(c, disc(0, -46, 34, 26), 'rgba(160,206,244,.92)'); paperFringe(c, -52, -112, 52, -112, 10, 20, '#ffffff'); cutout(c, pth('M-36 -158C-30 -176 30 -176 36 -158L38 -118C20 -104 -20 -104 -38 -118Z'), 'rgba(86,148,218,.9)'); paperStraw(c, -22, -114, -26, -140, '#4ac0f0'); paperStraw(c, 22, -114, 26, -140, '#4ac0f0'); googly(c, -14, -146, 11, t); googly(c, 14, -146, 11, t + 1); brows(c, 0, -158, 32, 10); c.fillStyle = '#1a1230'; c.fillRect(-15, -126, 30, 8); teeth(c, -13, 13, -126, 4, 6); tapeStrip(c, 0, -20, 106, 10, 0, '#c8803a'); },
    lurker: function (c, t, bob) { var w = sway(t, 1.6, 5), y = bob; pipeCleaner(c, [[36, -84 + y], [62, -98 + w], [70, -84 + w]], '#8a5a2a'); c.fillStyle = 'rgba(200,255,120,.3)'; c.beginPath(); c.arc(70, -64 + w, 30, 0, 7); c.fill(); cutout(c, boxy(58, -82 + w, 24, 30), 'rgba(70,64,50,.92)'); c.fillStyle = '#d8ff7a'; c.fillRect(63, -76 + w, 14, 18); cutout(c, pth('M-50 0C-58 -70 -44 -150 4 -168C48 -150 58 -70 50 0L34 -12L18 0L0 -12L-18 0L-34 -12Z'), 'rgba(52,84,70,.92)'); cutout(c, pth('M-30 -70C-34 -128 34 -128 30 -70C18 -58 -18 -58 -30 -70Z'), 'rgba(20,28,30,.96)'); googly(c, -13, -90 + y * 0.5, 11, t, '#d8ff7a'); googly(c, 13, -90 + y * 0.5, 11, t + 1, '#d8ff7a'); [[-30, -34, 0.3], [16, -28, -0.3], [-6, -46, 0.1]].forEach(function (q) { tapeStrip(c, q[0], q[1], 26, 8, q[2], 'rgba(120,160,90,.95)'); }); paperFringe(c, -44, -14, 44, -14, 8, 16, '#6a9a4a'); },
    cragjaw: function (c, t, bob) { var op = prefs.reducedMotion ? 6 : Math.abs(Math.sin(t * 1.7)) * 12; [-40, 40].forEach(function (x) { cutout(c, disc(x, -8, 24, 13), 'rgba(96,90,84,.92)'); }); cutout(c, pth('M-72 -50L-84 -24L-60 -6L60 -6L84 -24L72 -50Z'), 'rgba(124,116,106,.92)'); c.fillStyle = '#3a1418'; c.fillRect(-64, -76 - op, 128, 34 + op); c.save(); c.scale(1, -1); teeth(c, -62, 62, 44, 7, 20); c.restore(); cutout(c, pth('M-78 ' + (-72 - op) + 'L-70 ' + (-126 - op) + 'L-34 ' + (-152 - op) + 'L30 ' + (-154 - op) + 'L68 ' + (-128 - op) + 'L80 ' + (-72 - op) + 'Z'), 'rgba(146,138,126,.92)'); teeth(c, -70, 70, -72 - op, 8, 20); [[-46, -136], [-8, -150], [34, -142]].forEach(function (q) { cutout(c, disc(q[0], q[1] - op, 17, 10), 'rgba(98,160,74,.95)'); }); googly(c, -26, -104 - op, 15, t); googly(c, 28, -104 - op, 15, t + 1); brows(c, 0, -120 - op, 48, 13); c.strokeStyle = 'rgba(50,40,36,.8)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-60, -90 - op); c.lineTo(-50, -102 - op); c.lineTo(-54, -114 - op); c.moveTo(58, -88 - op); c.lineTo(52, -98 - op); c.stroke(); },
    shade: function (c, t, bob) { var y = bob * 2 - 10, w = sway(t, 2, 10); [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 20 + ' ' + (y - 110) + 'L' + d * 96 + ' ' + (y - 150 - w) + 'L' + d * 70 + ' ' + (y - 96) + 'L' + d * 92 + ' ' + (y - 54 + w * 0.5) + 'L' + d * 24 + ' ' + (y - 60) + 'Z'), d > 0 ? 'rgba(44,34,74,.95)' : 'rgba(34,26,60,.95)'); }); cutout(c, pth('M0 ' + (y - 166) + 'L40 ' + (y - 104) + 'L22 ' + (y - 20) + 'L0 ' + y + 'L-22 ' + (y - 20) + 'L-40 ' + (y - 104) + 'Z'), 'rgba(28,22,52,.97)'); cutout(c, pth('M0 ' + (y - 166) + 'L40 ' + (y - 104) + 'L0 ' + (y - 92) + 'Z'), 'rgba(66,52,112,.95)'); [[-16, -112, 10], [16, -112, 10], [0, -92, 7], [-12, -72, 6], [13, -70, 7], [0, -52, 5], [-62, -108, 6], [62, -108, 6]].forEach(function (q, i) { googly(c, q[0], y + q[1], q[2], t + i, '#ff5a7a'); }); tapeStrip(c, 0, y - 34, 26, 6, 0.3, 'rgba(180,140,255,.9)'); },
    // the knights' path under the Rootwork: its own mini bosses
    thornhound: function (c, t, bob) { c.save(); c.scale(-1, 1); try { thornhoundArt(c, t, bob); } finally { c.restore(); } },   // faces left, toward Kreos
    lanternmoth: function (c, t, bob) { var f = prefs.reducedMotion ? 0.5 : (Math.sin(t * 7) + 1) / 2, y = bob * 1.5 - 30, glow = 0.55 + 0.3 * f, i;
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 10 + ' ' + (y - 96) + 'C' + d * (70 + f * 20) + ' ' + (y - 170 + f * 20) + ' ' + d * (130 + f * 10) + ' ' + (y - 140) + ' ' + d * (110 + f * 8) + ' ' + (y - 84) + 'C' + d * 90 + ' ' + (y - 60) + ' ' + d * 40 + ' ' + (y - 66) + ' ' + d * 10 + ' ' + (y - 74) + 'Z'), d > 0 ? 'rgba(120,96,150,.92)' : 'rgba(104,82,136,.92)');
        cutout(c, pth('M' + d * 10 + ' ' + (y - 66) + 'C' + d * 60 + ' ' + (y - 60) + ' ' + d * 84 + ' ' + (y - 40) + ' ' + d * 66 + ' ' + (y - 12) + 'C' + d * 40 + ' ' + (y - 12) + ' ' + d * 20 + ' ' + (y - 40) + ' ' + d * 10 + ' ' + (y - 50) + 'Z'), 'rgba(90,70,120,.92)');
        googly(c, d * 74, y - 116 + f * 6, 13, t, '#ffd23f'); googly(c, d * 50, y - 40, 8, t + 1, '#ffd23f'); });
      c.save(); c.shadowColor = 'rgba(255,210,110,' + glow.toFixed(2) + ')'; c.shadowBlur = 30; cutout(c, disc(0, y - 64, 22, 46), 'rgba(255,214,120,.95)'); c.restore();
      for (i = 0; i < 4; i++) c.fillRect && (c.fillStyle = 'rgba(160,90,30,.6)', c.fillRect(-20, y - 96 + i * 18, 40, 2));
      pipeCleaner(c, [[-6, y - 108], [-22, y - 140], [-34, y - 146]], '#3a2a5a'); pipeCleaner(c, [[6, y - 108], [22, y - 140], [34, y - 146]], '#3a2a5a');
      googly(c, -9, y - 96, 7, t); googly(c, 9, y - 96, 7, t + 1); },
    squire: function (c, t, bob) { c.save(); c.scale(1.3, 1.3); try { squireArt(c, t); } finally { c.restore(); } },
    mossback: function (c, t, bob) { c.save(); c.scale(-1, 1); try { mossbackArt(c, t, bob); } finally { c.restore(); } },   // faces left, toward Kreos
    hollowstag: function (c, t, bob) { c.save(); c.scale(-1, 1); try { hollowstagArt(c, t, bob); } finally { c.restore(); } },   // faces left, toward Kreos
    // the road to the tower: over the mountain
    cliffgoat: function (c, t, bob) { var w = sway(t, 2.2, 4); [[-40, 1], [-18, -1], [26, 1], [46, -1]].forEach(function (q) { cutout(c, boxy(q[0] - 6, -40, 12, 40 - q[1] * w * 0.3), 'rgba(120,100,80,.95)'); });
      cutout(c, pth('M-56 -44C-64 -96 56 -100 70 -56C74 -40 60 -34 -56 -44Z'), 'rgba(236,228,206,.96)'); paperFringe(c, -50, -50, 66, -48, 12, 12, '#f4f0e4');
      cutout(c, pth('M-50 -70C-62 -110 -100 -112 -114 -88L-110 -66C-92 -58 -66 -58 -50 -70Z'), 'rgba(236,228,206,.97)'); paperFringe(c, -112, -66, -92, -60, 4, 14, '#f4f0e4');
      c.strokeStyle = '#8a6a3a'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.arc(-74, -112, 16, Math.PI * 0.9, Math.PI * 2.2); c.stroke(); c.strokeStyle = '#1a1230'; c.lineWidth = 2; c.stroke();
      googly(c, -92, -92, 8, t, '#ffd23f'); brows(c, -92, -100, 12, -4); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-112, -76, 4, 3, 0, 0, 7); c.fill(); },
    galehawk: function (c, t, bob) { var f = prefs.reducedMotion ? 0.5 : (Math.sin(t * 5) + 1) / 2, y = bob * 2 - 40;
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 10 + ' ' + (y - 70) + 'C' + d * 60 + ' ' + (y - 120 + f * 40) + ' ' + d * 120 + ' ' + (y - 110 + f * 50) + ' ' + d * 140 + ' ' + (y - 80 + f * 40) + 'L' + d * 100 + ' ' + (y - 62) + 'L' + d * 80 + ' ' + (y - 54) + 'L' + d * 40 + ' ' + (y - 50) + 'Z'), 'rgba(110,130,170,.94)'); });
      cutout(c, pth('M30 ' + (y - 60) + 'L70 ' + (y - 40) + 'L60 ' + (y - 70) + 'Z'), 'rgba(90,110,150,.95)'); cutout(c, disc(0, y - 64, 32, 22), 'rgba(140,160,196,.96)'); cutout(c, disc(-34, y - 84, 20, 18), 'rgba(236,240,248,.97)');
      cutout(c, pth('M-50 ' + (y - 88) + 'L-70 ' + (y - 80) + 'L-52 ' + (y - 74) + 'Z'), 'rgba(255,200,60,.97)'); googly(c, -38, y - 90, 7, t, '#ffd23f'); brows(c, -38, y - 98, 12, -5); },
    snowsprite: function (c, t, bob) { var y = bob * 2 - 50, sp = prefs.reducedMotion ? 0 : t * 1.5, i;
      for (i = 0; i < 6; i++) { var a = sp + i * 1.05; c.save(); c.translate(Math.cos(a) * 46, y - 60 + Math.sin(a) * 30); c.rotate(a); c.strokeStyle = '#ffffff'; c.lineWidth = 3; for (var k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.stroke(); c.rotate(Math.PI / 3); } c.restore(); }
      cutout(c, disc(0, y - 60, 30, 32), 'rgba(220,240,255,.96)'); cutout(c, disc(30, y - 30, 12, 12), 'rgba(255,255,255,.97)');
      googly(c, -10, y - 66, 8, t, '#3ae0ff'); googly(c, 10, y - 66, 8, t + 1, '#3ae0ff'); c.strokeStyle = '#3a6aa8'; c.lineWidth = 3; c.beginPath(); c.arc(0, y - 52, 10, 0.2, Math.PI - 0.2); c.stroke(); },
    rockslide: function (c, t, bob) { var rl = prefs.reducedMotion ? 0 : t * 1.4;
      [[-40, -30, 30], [10, -26, 34], [52, -22, 24], [-14, -70, 30], [30, -66, 26], [4, -104, 24]].forEach(function (q, i) { c.save(); c.translate(q[0], q[1] + Math.sin(rl + i) * 2); c.rotate(rl * (i % 2 ? 0.2 : -0.2)); cutout(c, pth('M' + (-q[2]) + ' 0L' + (-q[2] * 0.5) + ' ' + (-q[2] * 0.8) + 'L' + (q[2] * 0.6) + ' ' + (-q[2] * 0.7) + 'L' + q[2] + ' 0L' + (q[2] * 0.4) + ' ' + (q[2] * 0.7) + 'L' + (-q[2] * 0.6) + ' ' + (q[2] * 0.6) + 'Z'), i % 2 ? 'rgba(140,130,118,.96)' : 'rgba(120,112,100,.96)'); c.restore(); });
      googly(c, -24, -78, 9, t, '#ffd23f'); googly(c, -4, -78, 9, t + 1, '#ffd23f'); brows(c, -14, -88, 26, -6); c.fillStyle = '#1a1230'; c.fillRect(-26, -62, 24, 5); },
    // under the mountain
    glowworm: function (c, t, bob) { var i, n = 7, glow = prefs.reducedMotion ? 0.8 : 0.6 + 0.35 * Math.sin(t * 3);
      for (i = n - 1; i >= 0; i--) { var x = -60 + i * 22, y = -20 - Math.sin(i * 0.9 + (prefs.reducedMotion ? 0 : t * 2)) * 8 - (i === 0 ? 20 : 0); if (i === n - 1) { c.save(); c.shadowColor = 'rgba(160,255,140,' + glow.toFixed(2) + ')'; c.shadowBlur = 24; cutout(c, disc(x, y, 20, 18), 'rgba(170,255,150,.95)'); c.restore(); } else cutout(c, disc(x, y, i === 0 ? 26 : 20, i === 0 ? 24 : 18), i % 2 ? 'rgba(196,140,110,.96)' : 'rgba(214,160,126,.96)'); }
      googly(c, -70, -48, 9, t, '#ffd23f'); googly(c, -52, -50, 9, t + 1, '#ffd23f'); c.fillStyle = '#1a1230'; c.fillRect(-78, -30, 26, 5); teeth(c, -76, -54, -30, 4, 6); },
    rockgnawer: function (c, t, bob) { var ch = prefs.reducedMotion ? 0 : Math.abs(Math.sin(t * 5)) * 5;
      [-30, 26].forEach(function (x) { cutout(c, disc(x, -10, 16, 10), 'rgba(110,90,80,.95)'); }); cutout(c, disc(0, -56, 54, 48), 'rgba(150,120,100,.96)'); cutout(c, disc(-30, -40, 26, 22), 'rgba(196,170,150,.96)');
      cutout(c, boxy(-52, -36 + ch, 10, 22), 'rgba(255,250,230,.98)'); cutout(c, boxy(-40, -36 + ch, 10, 22), 'rgba(255,250,230,.98)');
      googly(c, -36, -80, 10, t, '#ffd23f'); googly(c, -6, -82, 10, t + 1, '#ffd23f'); [[-46, -102], [8, -104]].forEach(function (q) { cutout(c, disc(q[0], q[1], 10, 10), 'rgba(150,120,100,.96)'); }); c.fillStyle = '#e8507a'; c.beginPath(); c.ellipse(-56, -52, 6, 5, 0, 0, 7); c.fill(); },
    dripling: function (c, t, bob) { var sq = prefs.reducedMotion ? 0 : Math.sin(t * 3) * 6;
      cutout(c, pth('M0 ' + (-150 - sq) + 'C30 -100 ' + (54 + sq) + ' -60 ' + (50 + sq) + ' -30C46 0 -46 0 ' + (-50 - sq) + ' -30C' + (-54 - sq) + ' -60 -30 -100 0 ' + (-150 - sq) + 'Z'), 'rgba(90,170,230,.9)');
      c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(-18, -90, 6, 14, 0.3, 0, 7); c.fill(); googly(c, -16, -56, 9, t, '#fff'); googly(c, 12, -56, 9, t + 1, '#fff'); c.strokeStyle = '#1a4a7a'; c.lineWidth = 3; c.beginPath(); c.arc(-2, -38, 9, 0.3, Math.PI - 0.3); c.stroke();
      [[-60, -10], [64, -6]].forEach(function (q, i) { cutout(c, disc(q[0], q[1] - (prefs.reducedMotion ? 0 : Math.abs(Math.sin(t * 2 + i)) * 10), 7, 9), 'rgba(90,170,230,.9)'); }); },
    stonesentinel: function (c, t, bob) { var w = sway(t, 1.1, 3), glow = prefs.reducedMotion ? 0.8 : 0.6 + 0.3 * Math.sin(t * 2.5);
      [-1, 1].forEach(function (d) { cutout(c, boxy(d * 22 - 12, -40 - (d > 0 ? w : -w) * 0.3, 24, 40), 'rgba(150,140,124,.96)'); cutout(c, boxy(d * 58 - 12, -120 + d * w, 24, 64), 'rgba(160,150,132,.96)'); });
      cutout(c, boxy(-46, -140, 92, 104), 'rgba(176,166,146,.97)'); for (var i = 0; i < 3; i++) tapeStrip(c, 0, -120 + i * 30, 70, 3, 0, 'rgba(90,80,64,.6)');
      cutout(c, boxy(-30, -196, 60, 54), 'rgba(186,176,156,.97)'); paperFringe(c, -30, -152, 30, -152, 8, 22, '#d8d0c0');
      c.save(); c.shadowColor = 'rgba(120,220,255,' + glow.toFixed(2) + ')'; c.shadowBlur = 16; c.fillStyle = 'rgba(160,230,255,' + (0.6 + glow * 0.4).toFixed(2) + ')'; c.fillRect(-22, -180, 14, 6); c.fillRect(4, -180, 14, 6); [-30, -6, 20].forEach(function (x) { c.fillRect(x, -100, 12, 3); }); c.restore(); },
    forgeimp: function (c, t, bob) { var fl = prefs.reducedMotion ? 0.5 : (Math.sin(t * 9) + 1) / 2, y = bob - 20;
      c.save(); c.shadowColor = 'rgba(255,140,40,.9)'; c.shadowBlur = 30; cutout(c, pth('M0 ' + (y - 130 - fl * 14) + 'C20 ' + (y - 100) + ' 40 ' + (y - 80) + ' 36 ' + (y - 40) + 'C30 ' + (y - 4) + ' -30 ' + (y - 4) + ' -36 ' + (y - 40) + 'C-40 ' + (y - 80) + ' -20 ' + (y - 100) + ' 0 ' + (y - 130 - fl * 14) + 'Z'), 'rgba(255,120,40,.94)'); c.restore();
      cutout(c, disc(0, y - 46, 22, 24), 'rgba(255,200,60,.96)'); [-1, 1].forEach(function (d) { pipeCleaner(c, [[d * 30, y - 50], [d * 54, y - 70 + d * fl * 6], [d * 60, y - 84]], '#c23a1a'); });
      googly(c, -10, y - 60, 8, t, '#fff'); googly(c, 10, y - 60, 8, t + 1, '#fff'); brows(c, 0, y - 70, 24, -6); c.fillStyle = '#7a1a0a'; c.fillRect(-10, y - 42, 20, 4); },
    runeflitter: function (c, t, bob) { var f = prefs.reducedMotion ? 0.5 : (Math.sin(t * 8) + 1) / 2, y = bob * 2 - 60;
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 16 + ' ' + (y - 40) + 'L' + d * (70 + f * 10) + ' ' + (y - 80 + f * 30) + 'L' + d * 60 + ' ' + (y - 20) + 'Z'), 'rgba(236,222,190,.95)'); for (var k = 0; k < 3; k++) { c.fillStyle = 'rgba(122,63,224,.7)'; c.fillRect(d * (30 + k * 10) - 3, y - 50 + k * 6, 6, 2); } });
      cutout(c, boxy(-20, y - 70, 40, 50), 'rgba(244,234,206,.97)'); c.save(); c.shadowColor = '#b07aff'; c.shadowBlur = 12; c.strokeStyle = '#7a3fe0'; c.lineWidth = 3; c.beginPath(); c.moveTo(-10, y - 60); c.lineTo(0, y - 40); c.lineTo(10, y - 60); c.moveTo(-8, y - 32); c.lineTo(8, y - 32); c.stroke(); c.restore();
      googly(c, -8, y - 78, 7, t, '#ffd23f'); googly(c, 8, y - 78, 7, t + 1, '#ffd23f'); },
    // the wastelands
    wiltling: function (c, t, bob) { var w = sway(t, 1.4, 6), i; pipeCleaner(c, [[8, 0], [14, -50], [4 + w, -100], [-26 + w, -112]], '#7c8478'); paperLeaf(c, 12, -44, 44, -0.5, '#8a9286'); paperLeaf(c, 10, -30, 40, 3.5, '#7a8276');
      for (i = 0; i < 7; i++) { c.save(); c.translate(-34 + w, -96); c.rotate(0.35 + i * 0.898); cutout(c, disc(0, -30, 13, 22), i % 2 ? 'rgba(168,160,166,.95)' : 'rgba(186,178,184,.95)'); c.restore(); } cutout(c, disc(-34 + w, -96, 24, 22), 'rgba(120,112,108,.97)');
      googly(c, -43 + w, -100, 7, t, '#ffd23f'); googly(c, -26 + w, -98, 7, t + 1, '#ffd23f'); brows(c, -34 + w, -110, 18, -5); c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.beginPath(); c.arc(-35 + w, -78, 8, Math.PI + 0.3, -0.3); c.stroke(); },
    dustbunny: function (c, t, bob) { var h = prefs.reducedMotion ? 0 : -Math.abs(Math.sin(t * 3.4)) * 14, i; [-1, 1].forEach(function (d) { c.save(); c.translate(d * 16 - 6, -84 + h); c.rotate(d * 0.22 + sway(t, 3, 0.05)); cutout(c, disc(0, -26, 10, 32), 'rgba(168,166,176,.96)'); cutout(c, disc(0, -24, 4, 20), 'rgba(210,190,200,.96)'); c.restore(); });
      for (i = 0; i < 11; i++) { var a = i / 11 * 6.283; cutout(c, disc(Math.cos(a) * 34, -44 + h + Math.sin(a) * 28, 18, 16), i % 2 ? 'rgba(160,158,170,.95)' : 'rgba(178,176,188,.95)'); } cutout(c, disc(0, -44 + h, 40, 34), 'rgba(188,186,198,.96)'); googly(c, -20, -54 + h, 10, t, '#ffd23f'); googly(c, 6, -54 + h, 10, t + 1, '#ffd23f'); brows(c, -7, -70 + h, 24, -6); c.fillStyle = '#d88a9a'; c.beginPath(); c.ellipse(-8, -40 + h, 6, 4, 0, 0, 7); c.fill(); teeth(c, -16, 0, -32 + h, 2, 9); },
    stumpgrump: function (c, t, bob) { var w = sway(t, 2, 4); [-34, 0, 34].forEach(function (x, i) { cutout(c, pth('M' + (x - 12) + ' -14L' + (x + 12) + ' -14L' + (x + 18 + (i - 1) * 10) + ' 0L' + (x - 14 + (i - 1) * 10) + ' 0Z'), 'rgba(106,96,90,.96)'); }); [-1, 1].forEach(function (d) { pipeCleaner(c, [[d * 44, -54], [d * 74, -70 + w * d], [d * 84, -96 + w * d]], '#6a605a'); pipeCleaner(c, [[d * 74, -70 + w * d], [d * 98, -76 + w * d]], '#6a605a'); });
      cutout(c, pth('M-50 -10C-44 -50 -46 -70 -42 -88L42 -88C46 -70 44 -50 50 -10Z'), 'rgba(128,116,106,.97)'); cutout(c, disc(0, -88, 42, 14), 'rgba(196,184,164,.97)'); c.strokeStyle = '#8a7c6a'; c.lineWidth = 2; [28, 16, 6].forEach(function (q) { c.beginPath(); c.ellipse(0, -88, q, q * 0.32, 0, 0, 7); c.stroke(); });
      googly(c, -18, -56, 10, t, '#ffd23f'); googly(c, 14, -56, 10, t + 1, '#ffd23f'); brows(c, -2, -70, 30, -9); c.fillStyle = '#1a1230'; c.fillRect(-24, -34, 44, 7); teeth(c, -22, 18, -34, 4, 7); },
    twigstrider: function (c, t, bob) { var i, w = sway(t, 2.6, 7); [[-60, 1], [-24, -1], [26, 1], [62, -1]].forEach(function (q) { paperStraw(c, q[0] * 0.3, -122, q[0] * 0.9, -76, '#7a6e64'); paperStraw(c, q[0] * 0.9, -76, q[0] + q[1] * w, 0, '#8e8276'); }); for (i = 0; i < 9; i++) paperStraw(c, -38 + i * 3, -148 + (i * 17 % 24), 40 - i * 2, -122 + (i * 13 % 26), i % 2 ? '#8e8276' : '#6a5e56'); cutout(c, disc(0, -132, 30, 22), 'rgba(126,114,102,.97)'); paperLeaf(c, 16, -148, 24, -1.1, '#8a9286');
      googly(c, -12, -138, 9, t, '#ffd23f'); googly(c, 8, -138, 9, t + 1, '#ffd23f'); brows(c, -2, -152, 20, -6); c.fillStyle = '#1a1230'; c.fillRect(-12, -122, 18, 4); },
    loosethread: function (c, t, bob) { var i, r = prefs.reducedMotion ? 0.3 : t * 0.9; pipeCleaner(c, [[40, -20], [66, -6 + sway(t, 2, 4)], [86, -18], [104, -2]], '#a49cac'); pipeCleaner(c, [[-10, -92], [-22, -116], [-6 + sway(t, 3, 6), -126]], '#a49cac'); cutout(c, disc(0, -48, 48, 46), 'rgba(150,140,158,.97)');
      c.save(); c.beginPath(); c.arc(0, -48, 45, 0, 7); c.clip(); c.translate(0, -48); c.rotate(r); c.lineWidth = 4; for (i = 0; i < 9; i++) { c.strokeStyle = i % 2 ? '#c8bece' : '#7c7288'; c.beginPath(); c.ellipse(0, 0, 48, 6 + i * 5, i * 0.7, 0, 7); c.stroke(); } c.restore(); cutout(c, disc(-4, -50, 27, 21), 'rgba(168,158,176,.97)'); googly(c, -16, -54, 9, t, '#ffd23f'); googly(c, 6, -54, 9, t + 1, '#ffd23f'); brows(c, -5, -68, 22, -6); c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.beginPath(); c.moveTo(-16, -38); c.lineTo(-10, -42); c.lineTo(-4, -38); c.lineTo(2, -42); c.lineTo(8, -38); c.stroke(); },
    ragcrow: function (c, t, bob) { var f = prefs.reducedMotion ? 0.4 : (Math.sin(t * 5) + 1) / 2, y = bob; [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 16 + ' ' + (y - 92) + 'L' + d * 84 + ' ' + (y - 128 + f * 40) + 'L' + d * 96 + ' ' + (y - 96 + f * 34) + 'L' + d * 76 + ' ' + (y - 88 + f * 26) + 'L' + d * 74 + ' ' + (y - 66 + f * 20) + 'L' + d * 50 + ' ' + (y - 70 + f * 10) + 'L' + d * 20 + ' ' + (y - 54) + 'Z'), d > 0 ? 'rgba(96,90,108,.96)' : 'rgba(112,104,122,.96)'); });
      [-10, 14].forEach(function (x) { paperStraw(c, x, y - 40, x - 2, 0, '#c8a04a'); }); cutout(c, disc(4, y - 72, 32, 38), 'rgba(110,102,120,.97)'); cutout(c, boxy(-4, y - 74, 24, 20), 'rgba(150,120,130,.97)'); c.strokeStyle = '#e8dcc8'; c.lineWidth = 2; c.setLineDash([5, 4]); c.strokeRect(-1, y - 71, 18, 14); c.setLineDash([]);
      cutout(c, disc(-28, y - 112, 24, 22), 'rgba(120,112,130,.97)'); cutout(c, pth('M-46 ' + (y - 116) + 'L-84 ' + (y - 102) + 'L-46 ' + (y - 98) + 'Z'), 'rgba(200,160,80,.97)'); googly(c, -34, y - 118, 9, t, '#ffd23f'); brows(c, -34, y - 129, 13, -5); cutout(c, disc(-14, y - 120, 7, 7), 'rgba(226,214,190,.98)'); c.fillStyle = '#1a1230'; [[-16, -122], [-12, -122], [-16, -118], [-12, -118]].forEach(function (q) { c.fillRect(q[0] - 1, y + q[1], 2, 2); }); },
    dusttwister: function (c, t, bob) { var i; for (i = 0; i < 9; i++) { var y = -8 - i * 17, w = 14 + i * 6.4, x = prefs.reducedMotion ? 0 : Math.sin(t * 5 + i * 0.7) * (4 + i); cutout(c, disc(x, y, w, 11), i % 2 ? 'rgba(172,158,138,.94)' : 'rgba(192,178,156,.94)'); c.strokeStyle = 'rgba(110,98,84,.8)'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, w * 0.6, 5, 0, 0.4, 2.6); c.stroke(); }
      googly(c, -20, -112, 11, t, '#ffd23f'); googly(c, 10, -112, 11, t + 1, '#ffd23f'); brows(c, -5, -128, 28, -8); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-5, -88, 13, 7, 0, 0, 7); c.fill(); [[-70, -40], [74, -70], [62, -20]].forEach(function (q, i) { cutout(c, disc(q[0] + sway(t + i, 3, 10), q[1], 6, 5), 'rgba(172,158,138,.95)'); }); },
    crackcrawler: function (c, t, bob) { var w = sway(t, 3, 5), i; [[-50, 1], [-6, -1], [44, 1]].forEach(function (q) { cutout(c, disc(q[0] + q[1] * w, -6, 15, 8), 'rgba(140,122,102,.96)'); }); cutout(c, pth('M56 -34L104 ' + (-20 + w) + 'L140 ' + (-30 + w * 1.5) + 'L104 ' + (-8 + w) + 'L56 -12Z'), 'rgba(160,142,120,.96)'); cutout(c, pth('M-66 -10C-70 -60 60 -66 70 -10Z'), 'rgba(166,148,124,.97)');
      [[-46, -34, 15], [-18, -46, 17], [14, -46, 17], [44, -32, 14], [-32, -20, 12], [0, -24, 14], [30, -20, 12]].forEach(function (q, i) { cutout(c, pth('M' + (q[0] - q[2]) + ' ' + q[1] + 'L' + (q[0] - q[2] * 0.4) + ' ' + (q[1] - q[2] * 0.7) + 'L' + (q[0] + q[2] * 0.7) + ' ' + (q[1] - q[2] * 0.5) + 'L' + (q[0] + q[2]) + ' ' + (q[1] + 3) + 'L' + q[0] + ' ' + (q[1] + q[2] * 0.6) + 'Z'), i % 2 ? 'rgba(198,180,152,.97)' : 'rgba(184,164,138,.97)'); });
      cutout(c, pth('M-60 -14L-66 -46L-96 -52L-128 -30L-124 -16L-92 -8Z'), 'rgba(176,158,132,.97)'); googly(c, -88, -42, 9, t, '#ffd23f'); brows(c, -88, -53, 13, -5); teeth(c, -124, -92, -22, 4, 8); },
    inkblot: function (c, t, bob) { var i, q = prefs.reducedMotion ? 0 : t, d = 'M'; for (i = 0; i <= 14; i++) { var a = i / 14 * 6.283, r = (i % 2 ? 62 : 40) + Math.sin(q * 2 + i % 14) * 4, x = Math.cos(a) * r, y = -48 + Math.sin(a) * r * 0.74; d += (i ? 'L' : '') + x.toFixed(1) + ' ' + Math.min(0, y).toFixed(1); } cutout(c, pth(d + 'Z'), 'rgba(58,56,92,.97)'); cutout(c, disc(0, -48, 44, 36), 'rgba(70,68,108,.97)'); [[-74, -14, 8], [76, -22, 7], [58, -100, 6]].forEach(function (z, i) { cutout(c, disc(z[0], z[1] + sway(t + i, 2, 4), z[2]), 'rgba(58,56,92,.97)'); });
      googly(c, -4, -58, 21, t, '#e8e4ff'); googly(c, -32, -34, 7, t + 1); googly(c, 26, -34, 7, t + 2); c.fillStyle = 'rgba(200,196,255,.6)'; c.beginPath(); c.ellipse(-24, -76, 9, 4, -0.5, 0, 7); c.fill(); },
    gloomfin: function (c, t, bob) { var y = bob * 2 - 84, w = sway(t, 4, 12), gl = prefs.reducedMotion ? 0.8 : 0.6 + 0.35 * Math.sin(t * 2.4); cutout(c, pth('M44 ' + y + 'L96 ' + (y - 36 + w) + 'L84 ' + (y + w * 0.5) + 'L98 ' + (y + 32 + w) + 'Z'), 'rgba(70,84,116,.96)'); cutout(c, pth('M-10 ' + (y - 36) + 'L20 ' + (y - 70) + 'L36 ' + (y - 30) + 'Z'), 'rgba(70,84,116,.96)'); cutout(c, disc(-4, y, 60, 42), 'rgba(92,108,142,.97)'); cutout(c, disc(-10, y + 18, 38, 20), 'rgba(140,152,178,.96)'); cutout(c, pth('M10 ' + (y + 4) + 'L42 ' + (y + 26 - w) + 'L18 ' + (y + 30) + 'Z'), 'rgba(70,84,116,.96)');
      pipeCleaner(c, [[-24, y - 38], [-44, y - 72], [-78, y - 62 + w * 0.3]], '#4a5878'); c.save(); c.shadowColor = 'rgba(255,240,150,' + gl.toFixed(2) + ')'; c.shadowBlur = 26; cutout(c, disc(-82, y - 56 + w * 0.3, 11), 'rgba(255,240,160,.98)'); c.restore(); googly(c, -34, y - 12, 13, t, '#ffd23f'); brows(c, -34, y - 28, 18, -6); c.fillStyle = '#1a1230'; c.beginPath(); c.moveTo(-62, y + 10); c.lineTo(-18, y + 8); c.lineTo(-52, y + 24); c.closePath(); c.fill(); teeth(c, -58, -24, y + 9, 4, 8); },
    graybull: function (c, t, bob) { var w = sway(t, 1.8, 5), st = prefs.reducedMotion ? 0 : Math.max(0, Math.sin(t * 2.2)) * 12; [[-52, 1], [-18, 0], [48, 0], [82, 0]].forEach(function (q) { cutout(c, boxy(q[0] - 13, -62 - q[1] * st * 0.5, 26, 62 - q[1] * st * 0.5), 'rgba(112,106,112,.97)'); }); pipeCleaner(c, [[100, -110], [128, -90 + w], [134, -56 + w]], '#6c666e'); cutout(c, disc(134, -48 + w, 9, 14), 'rgba(90,84,92,.97)');
      cutout(c, pth('M-84 -56C-96 -150 -40 -176 10 -160C70 -156 112 -150 108 -60C60 -44 -30 -42 -84 -56Z'), 'rgba(150,142,148,.97)'); cutout(c, pth('M20 -150L58 -150L50 -110L26 -118Z'), 'rgba(178,96,96,.9)'); for (var i = 0; i < 3; i++) tapeStrip(c, 10 + i * 28, -92, 34, 6, 0.5, 'rgba(220,214,200,.75)');
      cutout(c, disc(-86, -124, 46, 42), 'rgba(166,158,164,.98)'); [-1, 1].forEach(function (d) { cutout(c, pth('M' + (-86 + d * 30) + ' -152C' + (-86 + d * 70) + ' -156 ' + (-86 + d * 74) + ' -186 ' + (-86 + d * 62) + ' -204C' + (-86 + d * 60) + ' -178 ' + (-86 + d * 46) + ' -172 ' + (-86 + d * 20) + ' -166Z'), 'rgba(232,224,204,.98)'); }); cutout(c, disc(-98, -100, 32, 22), 'rgba(196,184,186,.98)');
      googly(c, -104, -136, 12, t, '#ffd23f'); googly(c, -70, -136, 12, t + 1, '#ffd23f'); brows(c, -87, -154, 32, -10); c.fillStyle = '#1a1230'; [-110, -88].forEach(function (x) { c.beginPath(); c.ellipse(x, -102, 5, 6, 0, 0, 7); c.fill(); }); c.strokeStyle = '#d8b84a'; c.lineWidth = 5; c.beginPath(); c.arc(-99, -88, 10, 0.1, Math.PI - 0.1); c.stroke(); },
    hollowstump: function (c, t, bob) { var w = sway(t, 1.3, 8), i, gl = prefs.reducedMotion ? 0.85 : 0.65 + 0.3 * Math.sin(t * 2); [-1, 1].forEach(function (d) { [[60, -90, 118, -128, 138, -176], [64, -60, 124, -66, 156, -98]].forEach(function (q) { c.save(); c.lineCap = 'round'; [['#1a1030', 22], ['#6c625c', 16]].forEach(function (g) { c.strokeStyle = g[0]; c.lineWidth = g[1]; c.beginPath(); c.moveTo(d * q[0], q[1]); c.quadraticCurveTo(d * q[2], q[3] + w * d, d * q[4], q[5] + w * d); c.stroke(); }); c.restore(); }); });
      [-70, -34, 4, 40, 74].forEach(function (x, i) { cutout(c, pth('M' + (x - 18) + ' -26L' + (x + 18) + ' -26L' + (x * 1.4 + 14) + ' 0L' + (x * 1.4 - 14) + ' 0Z'), 'rgba(100,92,86,.97)'); }); cutout(c, pth('M-86 -20C-72 -80 -78 -140 -70 -176L-46 -196L-20 -178L6 -200L34 -180L58 -194L72 -172C78 -130 72 -80 88 -20Z'), 'rgba(124,114,106,.98)'); c.strokeStyle = 'rgba(60,52,60,.7)'; c.lineWidth = 3; [-56, -34, 40, 58].forEach(function (x) { c.beginPath(); c.moveTo(x, -160); c.quadraticCurveTo(x * 1.1 + 6, -100, x * 1.15, -30); c.stroke(); });
      cutout(c, pth('M-34 -48C-46 -100 -30 -146 2 -148C34 -146 46 -100 36 -48Z'), 'rgba(26,20,40,.99)'); c.save(); c.shadowColor = '#ffe08a'; c.shadowBlur = 14; [[-15, -116, 12], [17, -116, 12], [-6, -82, 6], [10, -80, 6]].forEach(function (q, i) { c.fillStyle = 'rgba(255,224,120,' + gl.toFixed(2) + ')'; c.beginPath(); c.arc(q[0], q[1], q[2], 0, 7); c.fill(); c.fillStyle = '#1a1230'; c.beginPath(); c.arc(q[0] - 2, q[1], q[2] * 0.42, 0, 7); c.fill(); }); c.restore(); [[-62, -186], [48, -192]].forEach(function (q) { cutout(c, disc(q[0], q[1], 16, 8), 'rgba(150,158,146,.97)'); }); },
    greatsnarl: function (c, t, bob) { var i, q = prefs.reducedMotion ? 0.4 : t * 0.5; for (i = 0; i < 6; i++) { var a = -2.9 + i * 0.52, w = sway(t + i, 2, 12); pipeCleaner(c, [[Math.cos(a) * 60, -96 + Math.sin(a) * 60], [Math.cos(a) * 104 + w, -100 + Math.sin(a) * 84], [Math.cos(a) * 134 - w, -88 + Math.sin(a) * 92 + w]], i % 2 ? '#a89cb2' : '#867a94'); } cutout(c, disc(0, -92, 88, 88), 'rgba(118,106,130,.98)');
      c.save(); c.beginPath(); c.arc(0, -92, 84, 0, 7); c.clip(); c.translate(0, -92); c.lineWidth = 7; for (i = 0; i < 16; i++) { c.strokeStyle = ['#cdbfd4', '#6a5e78', '#a093ac', '#8a5a6a'][i % 4]; c.save(); c.rotate(i * 0.83 + q * (i % 2 ? 1 : -1) * 0.4); c.beginPath(); c.ellipse(i % 3 * 8 - 8, 0, 84, 10 + i % 5 * 14, 0, 0, 7); c.stroke(); c.restore(); } c.restore(); cutout(c, disc(-4, -100, 50, 40), 'rgba(140,128,152,.98)');
      googly(c, -28, -112, 16, t, '#ffd23f'); googly(c, 16, -110, 19, t + 1, '#ffd23f'); brows(c, -6, -138, 42, -12); c.strokeStyle = '#1a1230'; c.lineWidth = 5; c.beginPath(); for (i = 0; i < 9; i++) c[i ? 'lineTo' : 'moveTo'](-34 + i * 8, -78 + (i % 2 ? -8 : 0)); c.stroke(); [[-96, -6], [92, -8]].forEach(function (z) { cutout(c, disc(z[0], z[1], 13, 9), 'rgba(168,156,178,.97)'); }); },
    dustserpent: function (c, t, bob) { var i, w = sway(t, 1.7, 8); [[96, -18, 26], [66, -52, 28], [30, -34, 30]].forEach(function (q, i) { cutout(c, pth('M' + (q[0] - q[2]) + ' 0C' + (q[0] - q[2]) + ' ' + (q[1] * 2.2) + ' ' + (q[0] + q[2]) + ' ' + (q[1] * 2.2) + ' ' + (q[0] + q[2]) + ' 0L' + (q[0] + q[2] - 20) + ' 0C' + (q[0] + q[2] - 20) + ' ' + q[1] + ' ' + (q[0] - q[2] + 20) + ' ' + q[1] + ' ' + (q[0] - q[2] + 20) + ' 0Z'), i % 2 ? 'rgba(186,166,138,.97)' : 'rgba(168,148,122,.97)'); });
      cutout(c, pth('M-44 0C-60 -60 ' + (-36 + w) + ' -110 ' + (-46 + w) + ' -166L' + (4 + w) + ' -166C' + (10 + w) + ' -100 6 -60 12 0Z'), 'rgba(180,160,132,.98)'); for (i = 0; i < 6; i++) cutout(c, pth('M' + (-38 + w * i / 6) + ' ' + (-18 - i * 24) + 'L' + (-4 + w * i / 6) + ' ' + (-18 - i * 24) + 'L' + (-10 + w * i / 6) + ' ' + (-34 - i * 24) + 'L' + (-34 + w * i / 6) + ' ' + (-34 - i * 24) + 'Z'), 'rgba(222,204,174,.98)');
      cutout(c, pth('M' + (24 + w) + ' -160L' + (12 + w) + ' -206L' + (-40 + w) + ' -214L' + (-112 + w) + ' -186L' + (-108 + w) + ' -168L' + (-40 + w) + ' -152Z'), 'rgba(196,176,146,.98)'); [[8, -208, 30], [-12, -212, 26], [20, -188, 26]].forEach(function (q) { cutout(c, pth('M' + (q[0] - 8 + w) + ' ' + q[1] + 'L' + (q[0] + 22 + w) + ' ' + (q[1] - q[2]) + 'L' + (q[0] + 8 + w) + ' ' + (q[1] + 6) + 'Z'), 'rgba(150,130,106,.98)'); }); googly(c, -40 + w, -194, 13, t, '#ffd23f'); brows(c, -40 + w, -210, 18, -8); teeth(c, -106 + w, -48 + w, -168, 5, 12); pipeCleaner(c, [[-110 + w, -176], [-132 + w, -170], [-142 + w, -178]], '#b85a5a');
      [[-64, -4], [44, -4], [118, -4]].forEach(function (q) { cutout(c, disc(q[0], q[1], 16, 6), 'rgba(200,184,158,.95)'); }); },
    silentbell: function (c, t, bob) { var a = prefs.reducedMotion ? 0.06 : Math.sin(t * 1.5) * 0.17; [[-88, 0], [88, 0]].forEach(function (q) { cutout(c, boxy(q[0] - 9, -196, 18, 196), 'rgba(84,80,92,.97)'); }); cutout(c, boxy(-104, -210, 208, 20), 'rgba(98,92,104,.97)'); c.save(); c.translate(0, -194); c.rotate(a); cutout(c, disc(0, 6, 13, 13), 'rgba(110,118,128,.98)');
      cutout(c, pth('M-24 14C-48 26 -48 80 -56 112C-60 132 -78 142 -80 156L80 156C78 142 60 132 56 112C48 80 48 26 24 14Z'), 'rgba(104,128,130,.98)'); [40, 118, 146].forEach(function (y, i) { c.fillStyle = 'rgba(40,52,64,.55)'; c.fillRect(-44 - i * 14, y, 88 + i * 28, 4); }); [[-34, 60, 9], [30, 84, 12], [-20, 132, 8], [52, 136, 7]].forEach(function (q) { c.fillStyle = 'rgba(120,196,170,.6)'; c.beginPath(); c.arc(q[0], q[1], q[2], 0, 7); c.fill(); });
      googly(c, -22, 74, 15, t, '#ffd23f'); googly(c, 20, 74, 15, t + 1, '#ffd23f'); brows(c, 0, 52, 40, -10); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(0, 106, 17, 9, 0, 0, 7); c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 5; c.beginPath(); c.moveTo(-40, 24); c.lineTo(-28, 40); c.lineTo(-38, 52); c.stroke(); c.restore(); pipeCleaner(c, [[-88, -120], [-104, -90], [-96, -50]], '#4a7a62'); pipeCleaner(c, [[88, -150], [104, -110], [94, -80]], '#4a7a62'); },
    stormheart: function (c, t, bob) { var i, q = prefs.reducedMotion ? 0.5 : t, y = -100 + bob * 2; for (i = 0; i < 3; i++) { c.save(); c.translate(0, y); c.rotate(q * (0.5 + i * 0.2) * (i % 2 ? -1 : 1)); c.strokeStyle = ['rgba(196,168,255,.75)', 'rgba(130,110,190,.8)', 'rgba(232,208,255,.6)'][i]; c.lineWidth = 6; c.beginPath(); c.ellipse(0, 0, 122 - i * 12, 34 + i * 12, i * 0.8, 0.4, 5.2); c.stroke(); c.restore(); }
      for (i = 0; i < 12; i++) { var a = i / 12 * 6.283 + q * 0.4; cutout(c, disc(Math.cos(a) * 62, y + Math.sin(a) * 52, 28, 24), i % 2 ? 'rgba(78,64,118,.98)' : 'rgba(96,80,140,.98)'); } cutout(c, disc(0, y, 64, 54), 'rgba(88,72,130,.98)'); var fl = prefs.reducedMotion || Math.sin(q * 7) + Math.sin(q * 11) > 0.4; [[-88, 30, -1], [80, 34, 1]].forEach(function (z) { if (fl) cutout(c, pth('M' + z[0] + ' ' + (y + z[1]) + 'l' + z[2] * 14 + ' 26l-10 4l' + z[2] * 16 + ' 34l-8 -26l10 -4l-12 -34Z'), 'rgba(255,232,120,.98)'); });
      c.save(); c.shadowColor = '#fff2a8'; c.shadowBlur = 18; googly(c, -24, y - 8, 16, t, '#fff2a8'); googly(c, 24, y - 8, 16, t + 1, '#fff2a8'); c.restore(); brows(c, 0, y - 32, 48, -12); c.fillStyle = '#1a1030'; c.beginPath(); c.ellipse(0, y + 26, 22, 12, 0, 0, 7); c.fill(); teeth(c, -18, 18, y + 16, 5, 9); },
    // the bosses of the road
    summitroc: function (c, t, bob) { var f = prefs.reducedMotion ? 0.5 : (Math.sin(t * 2.4) + 1) / 2;
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 20 + ' -110C' + d * 90 + ' ' + (-200 + f * 60) + ' ' + d * 190 + ' ' + (-190 + f * 70) + ' ' + d * 210 + ' ' + (-130 + f * 50) + 'L' + d * 160 + ' -110L' + d * 140 + ' -96L' + d * 90 + ' -90L' + d * 50 + ' -80Z'), d > 0 ? 'rgba(120,80,50,.95)' : 'rgba(104,68,42,.95)'); for (var k = 0; k < 4; k++) paperLeaf(c, d * (100 + k * 26), -120 + f * 30 - k * 6, 16, d * 1.2, '#c8a070'); });
      [-16, 16].forEach(function (x) { paperStraw(c, x, -60, x - 4, 0, '#e8a03a'); }); cutout(c, disc(0, -100, 52, 44), 'rgba(140,96,60,.96)'); cutout(c, disc(-10, -92, 30, 26), 'rgba(236,220,190,.96)');
      cutout(c, disc(-50, -148, 30, 28), 'rgba(236,228,206,.97)'); paperFringe(c, -76, -170, -24, -176, 8, 14, '#f4f0e4'); cutout(c, pth('M-78 -150L-118 -136L-80 -128Z'), 'rgba(255,190,50,.97)');
      googly(c, -58, -156, 10, t, '#ffd23f'); brows(c, -58, -168, 16, -7); },
    hollowking: function (c, t, bob) { var pull = sway(t, 1.2, 4), glow = prefs.reducedMotion ? 0.8 : 0.6 + 0.3 * Math.sin(t * 3);
      c.save(); c.strokeStyle = 'rgba(200,140,255,' + (0.3 + glow * 0.4).toFixed(2) + ')'; c.lineWidth = 2; [[-60, -130], [60, -130], [-24, -210], [24, -210], [0, -230]].forEach(function (q, i) { c.beginPath(); c.moveTo(q[0], q[1] + (i < 2 ? pull : 0)); c.lineTo(q[0] * 0.5 + sway(t + i, 0.8, 6), -360); c.stroke(); }); c.restore();
      [-1, 1].forEach(function (d) { cutout(c, boxy(d * 26 - 16, -50, 32, 50), 'rgba(120,108,96,.96)'); cutout(c, boxy(d * 64 - 14, -150 + d * pull * 0.5, 28, 80), 'rgba(140,128,112,.96)'); cutout(c, disc(d * 64, -64 + d * pull * 0.5, 16, 14), 'rgba(120,108,96,.96)'); });
      cutout(c, pth('M-56 -170L56 -170L66 -50L-66 -50Z'), 'rgba(160,146,124,.97)'); for (var i = 0; i < 4; i++) tapeStrip(c, 0, -150 + i * 26, 100, 4, 0, 'rgba(255,214,120,.9)');
      paperFringe(c, -40, -170, 40, -170, 10, 50, '#c8c0b0');   // a long dwarvish beard of paper, with nobody behind it
      cutout(c, boxy(-34, -230, 68, 60), 'rgba(150,138,118,.97)'); c.fillStyle = '#07040f'; c.fillRect(-24, -212, 48, 12);
      [-12, 12].forEach(function (x) { c.save(); c.shadowColor = '#e0a0ff'; c.shadowBlur = 10; c.fillStyle = 'rgba(240,200,255,' + glow.toFixed(2) + ')'; c.fillRect(x - 4, -209, 8, 5); c.restore(); });
      cutout(c, pth('M-36 -230L-30 -258L-16 -240L0 -264L16 -240L30 -258L36 -230Z'), 'rgba(255,200,60,.97)'); [-16, 0, 16].forEach(function (x, i) { cutout(c, disc(x, -238, 4, 4), ['#e8334a', '#3ae0d8', '#62c25a'][i]); }); },
    // under the Crinkled Tomb
    scarab: function (c, t, bob) { var w = sway(t, 3, 4), i; for (i = 0; i < 3; i++) [-1, 1].forEach(function (d) { pipeCleaner(c, [[-30 + i * 30, -30], [-40 + i * 34 + d * 6, -4 + (i % 2 ? w : -w)]], '#5a3a10'); });
      cutout(c, pth('M-70 -30C-74 -96 74 -96 76 -30Z'), 'rgba(214,164,50,.95)'); c.strokeStyle = '#7a5210'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -94); c.lineTo(0, -30); c.stroke(); [[-34, -66], [30, -60], [-14, -46], [48, -42]].forEach(function (q, i) { cutout(c, disc(q[0], q[1], 7, 7), i % 2 ? 'rgba(58,138,216,.95)' : 'rgba(194,58,68,.95)'); });
      cutout(c, disc(-84, -44, 22, 18), 'rgba(170,124,36,.95)'); pipeCleaner(c, [[-98, -54], [-118, -76], [-112, -86]], '#5a3a10'); pipeCleaner(c, [[-90, -58], [-100, -84], [-92, -94]], '#5a3a10'); googly(c, -92, -48, 8, t, '#ffd23f'); c.fillStyle = '#1a1230'; c.fillRect(-106, -36, 16, 4); },
    jackal: function (c, t, bob) { var w = sway(t, 2.6, 5); [[-44, 1], [-22, -1], [30, 1], [50, -1]].forEach(function (q) { cutout(c, boxy(q[0] - 6, -42, 12, 42 - q[1] * w * 0.3), 'rgba(196,150,90,.95)'); });
      cutout(c, pth('M-60 -48C-64 -84 40 -90 66 -64C70 -48 50 -38 -60 -48Z'), 'rgba(214,170,104,.95)'); pipeCleaner(c, [[64, -62], [92, -84 + w], [100, -100 + w]], '#a8783a');
      cutout(c, pth('M-58 -74L-66 -118L-82 -114L-94 -138L-104 -110C-124 -104 -140 -92 -142 -80L-104 -70Z'), 'rgba(226,182,114,.96)'); cutout(c, pth('M-80 -112L-74 -156L-62 -112Z'), 'rgba(196,150,90,.96)'); cutout(c, pth('M-98 -110L-100 -152L-86 -114Z'), 'rgba(196,150,90,.96)');
      googly(c, -92, -96, 8, t, '#ffd23f'); brows(c, -92, -104, 12, 5); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-140, -82, 5, 4, 0, 0, 7); c.fill(); teeth(c, -136, -112, -74, 3, 6); paperFringe(c, -60, -48, 40, -46, 8, 8, '#f4d490'); },
    cobra: function (c, t, bob) { var w = sway(t, 1.6, 8), i; for (i = 0; i < 6; i++) cutout(c, disc(30 - i * 4 + (i % 2 ? w * 0.3 : 0), -10 - i * 2, 40 - i * 4, 12), i % 2 ? 'rgba(214,170,60,.95)' : 'rgba(120,150,60,.95)');
      cutout(c, pth('M' + (-4 + w) + ' -20C' + (-20 + w) + ' -70 ' + (-10 + w) + ' -110 ' + (-24 + w) + ' -130L' + (6 + w) + ' -130C' + (14 + w) + ' -104 ' + (20 + w) + ' -60 22 -20Z'), 'rgba(150,170,70,.95)');
      cutout(c, pth('M' + (-60 + w) + ' -130C' + (-60 + w) + ' -190 ' + (40 + w) + ' -190 ' + (40 + w) + ' -130C' + (20 + w) + ' -104 ' + (-40 + w) + ' -104 ' + (-60 + w) + ' -130Z'), 'rgba(214,170,60,.95)');
      for (i = 0; i < 4; i++) tapeStrip(c, -10 + w, -170 + i * 14, 50 - Math.abs(i - 1.5) * 10, 5, 0, i % 2 ? 'rgba(26,18,48,.7)' : 'rgba(194,58,68,.8)'); googly(c, -22 + w, -150, 8, t, '#ffd23f'); googly(c, 2 + w, -150, 8, t + 1, '#ffd23f'); c.strokeStyle = '#c23a44'; c.lineWidth = 3; c.beginPath(); c.moveTo(-10 + w, -128); c.lineTo(-14 + w, -114); c.moveTo(-14 + w, -114); c.lineTo(-20 + w, -108); c.moveTo(-14 + w, -114); c.lineTo(-8 + w, -108); c.stroke(); },
    sphinxcat: function (c, t, bob) { var w = sway(t, 2, 6);
      cutout(c, pth('M-50 -40C-60 -80 60 -86 80 -50C84 -30 70 -14 -50 -16Z'), 'rgba(214,170,104,.95)'); [-52, -24, 44, 66].forEach(function (x) { cutout(c, disc(x, -12, 14, 9), 'rgba(196,150,90,.95)'); }); pipeCleaner(c, [[76, -40], [104, -60 + w], [100, -90 + w]], '#a8783a');
      cutout(c, pth('M-76 -60C-96 -60 -104 -120 -76 -150L-30 -150C-6 -120 -12 -66 -30 -60Z'), 'rgba(58,138,216,.95)'); for (var i = 0; i < 4; i++) tapeStrip(c, -54, -136 + i * 18, 64, 7, 0, 'rgba(255,214,120,.95)');
      cutout(c, disc(-56, -102, 26, 26), 'rgba(226,182,114,.97)'); googly(c, -66, -108, 8, t, '#3ae07a'); googly(c, -44, -108, 8, t + 1, '#3ae07a'); c.fillStyle = '#c23a6a'; c.beginPath(); c.moveTo(-60, -94); c.lineTo(-52, -94); c.lineTo(-56, -90); c.closePath(); c.fill(); [[-1, -76], [1, -36]].forEach(function (q) { pipeCleaner(c, [[q[1], -92], [q[1] - 24 * q[0] * 0 - 22, -96]], '#fff'); }); },
    obelisk: function (c, t, bob) { var w = sway(t, 1.4, 6); [-1, 1].forEach(function (d) { cutout(c, boxy(d * 20 - 12, -30 - (d > 0 ? w : -w) * 0.3, 24, 30), 'rgba(150,130,104,.95)'); });
      cutout(c, pth('M-40 -24L-30 -190L0 -220L30 -190L40 -24Z'), 'rgba(196,174,140,.96)'); for (var i = 0; i < 5; i++) { c.fillStyle = 'rgba(90,64,40,.55)'; c.fillRect(-18 + (i % 2) * 14, -170 + i * 26, 10, 8); c.fillRect(4 - (i % 2) * 10, -160 + i * 26, 8, 12); }
      c.save(); c.shadowColor = '#3ae0d8'; c.shadowBlur = 14; c.fillStyle = '#f4f0ff'; c.beginPath(); c.ellipse(-4, -150, 16, 10, 0, 0, 7); c.fill(); c.restore(); googly(c, -6, -150, 7, t, '#3ae0d8'); c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.beginPath(); c.moveTo(-22, -150); c.lineTo(-34, -156); c.stroke(); },
    // under the Frostfold Halls
    frostwolf: function (c, t, bob) { var w = sway(t, 2.4, 5); [[-46, 1], [-24, -1], [28, 1], [50, -1]].forEach(function (q) { cutout(c, boxy(q[0] - 7, -40, 14, 40 - q[1] * w * 0.3), 'rgba(200,220,240,.95)'); });
      cutout(c, pth('M-62 -46C-70 -92 50 -100 74 -66C80 -48 60 -36 -62 -46Z'), 'rgba(236,244,255,.96)'); paperFringe(c, -50, -88, 60, -84, 10, 14, '#c8e8ff'); pipeCleaner(c, [[72, -64], [100, -92 + w], [112, -96 + w]], '#e8f8ff');
      cutout(c, pth('M-58 -70C-70 -120 -110 -122 -132 -96L-140 -78C-120 -64 -84 -60 -58 -70Z'), 'rgba(236,244,255,.97)'); cutout(c, pth('M-80 -112L-76 -146L-64 -110Z'), 'rgba(200,220,240,.96)'); cutout(c, pth('M-100 -112L-104 -144L-88 -114Z'), 'rgba(200,220,240,.96)');
      googly(c, -96, -98, 8, t, '#3ae0ff'); brows(c, -96, -106, 12, 5); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-140, -84, 5, 4, 0, 0, 7); c.fill(); c.fillStyle = '#e8f8ff'; [-130, -122, -114].forEach(function (x) { c.beginPath(); c.moveTo(x, -76); c.lineTo(x + 6, -76); c.lineTo(x + 3, -62); c.closePath(); c.fill(); }); },
    iciclebat: function (c, t, bob) { var f = prefs.reducedMotion ? 0.5 : (Math.sin(t * 6) + 1) / 2, y = bob * 2 - 50, i;
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 14 + ' ' + (y - 70) + 'L' + d * (70 + f * 20) + ' ' + (y - 110 + f * 30) + 'L' + d * (130 + f * 10) + ' ' + (y - 70 + f * 20) + 'L' + d * 106 + ' ' + (y - 50) + 'L' + d * 84 + ' ' + (y - 60) + 'L' + d * 62 + ' ' + (y - 44) + 'L' + d * 40 + ' ' + (y - 54) + 'L' + d * 14 + ' ' + (y - 40) + 'Z'), 'rgba(70,110,190,.93)');
        for (i = 0; i < 3; i++) { var x = d * (48 + i * 26); c.fillStyle = '#e8f8ff'; c.beginPath(); c.moveTo(x - 4, y - 52 + (i === 1 ? -6 : 0)); c.lineTo(x + 4, y - 52 + (i === 1 ? -6 : 0)); c.lineTo(x, y - 30 + (i === 1 ? -6 : 0)); c.closePath(); c.fill(); } });
      cutout(c, disc(0, y - 64, 26, 32), 'rgba(90,130,210,.95)'); cutout(c, pth('M-18 ' + (y - 86) + 'L-24 ' + (y - 112) + 'L-8 ' + (y - 92) + 'Z'), 'rgba(90,130,210,.95)'); cutout(c, pth('M18 ' + (y - 86) + 'L24 ' + (y - 112) + 'L8 ' + (y - 92) + 'Z'), 'rgba(90,130,210,.95)');
      googly(c, -10, y - 72, 8, t, '#ffd23f'); googly(c, 10, y - 72, 8, t + 1, '#ffd23f'); teeth(c, -10, 10, y - 54, 2, 7); },
    snowowl: function (c, t, bob) { var w = sway(t, 1.3, 0.08);
      cutout(c, pth('M-56 -10C-70 -60 -60 -130 0 -140C60 -130 70 -60 56 -10Z'), 'rgba(240,246,255,.96)'); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { c.fillStyle = 'rgba(140,170,210,.55)'; c.beginPath(); c.arc(-30 + j * 20 + (i % 2) * 10, -30 - i * 16, 6, 0, Math.PI); c.fill(); }
      [-1, 1].forEach(function (d) { c.save(); c.translate(d * 50, -70); c.rotate(d * (0.2 + w)); cutout(c, pth('M0 -30C' + d * 30 + ' -20 ' + d * 30 + ' 30 0 50Z'), 'rgba(214,228,246,.96)'); c.restore(); cutout(c, pth('M' + d * 24 + ' -128L' + d * 38 + ' -160L' + d * 8 + ' -134Z'), 'rgba(214,228,246,.96)'); });
      cutout(c, disc(-20, -104, 22, 22), 'rgba(255,236,150,.95)'); cutout(c, disc(20, -104, 22, 22), 'rgba(255,236,150,.95)'); googly(c, -20, -104, 14, t, '#ffd23f'); googly(c, 20, -104, 14, t, '#ffd23f'); c.fillStyle = '#e8a03a'; c.beginPath(); c.moveTo(-7, -86); c.lineTo(7, -86); c.lineTo(0, -72); c.closePath(); c.fill();
      [-20, 20].forEach(function (x) { pipeCleaner(c, [[x, -10], [x - 8, 2], [x + 8, 2]], '#e8a03a'); }); },
    mammoth: function (c, t, bob) { var w = sway(t, 1.6, 4); [[-40, 1], [-14, -1], [24, 1], [50, -1]].forEach(function (q) { cutout(c, boxy(q[0] - 12, -46, 24, 46 - q[1] * w * 0.3), 'rgba(150,176,214,.95)'); });
      cutout(c, pth('M-70 -40C-80 -130 70 -140 84 -60C88 -40 76 -30 -70 -40Z'), 'rgba(176,200,234,.96)'); paperFringe(c, -70, -60, 84, -58, 16, 22, '#e8f2ff');
      cutout(c, disc(-74, -90, 40, 38), 'rgba(186,208,240,.97)'); paperFringe(c, -108, -118, -44, -126, 8, 16, '#e8f2ff');
      pipeCleaner(c, [[-100, -70], [-112, -40 + w], [-104, -16 + w]], '#a8c0e0'); c.strokeStyle = '#fff8e8'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(-88, -66); c.quadraticCurveTo(-130, -60, -128, -100); c.stroke(); c.strokeStyle = '#1a1230'; c.lineWidth = 2; c.stroke();
      googly(c, -82, -100, 9, t, '#3ae0ff'); brows(c, -82, -110, 14, 5); },
    glacierram: function (c, t, bob) { var w = sway(t, 1.4, 4); [[-40, 1], [-16, -1], [24, 1], [48, -1]].forEach(function (q) { cutout(c, boxy(q[0] - 7, -44, 14, 44 - q[1] * w * 0.3), 'rgba(120,140,170,.95)'); });
      cutout(c, pth('M-60 -44C-70 -110 60 -120 76 -60C80 -40 66 -32 -60 -44Z'), 'rgba(236,240,248,.96)'); for (var i = 0; i < 12; i++) { c.fillStyle = 'rgba(190,210,236,.8)'; c.beginPath(); c.arc(-46 + (i % 6) * 22, -88 + Math.floor(i / 6) * 22, 11, 0, 7); c.fill(); }
      cutout(c, pth('M-64 -80C-84 -120 -120 -120 -128 -96L-122 -70C-104 -60 -80 -62 -64 -80Z'), 'rgba(200,210,226,.97)');
      c.save(); c.shadowColor = 'rgba(150,230,255,.9)'; c.shadowBlur = 14; c.strokeStyle = 'rgba(190,240,255,.95)'; c.lineWidth = 12; c.beginPath(); c.arc(-80, -112, 22, Math.PI * 0.9, Math.PI * 2.4); c.stroke(); c.restore(); c.strokeStyle = '#2a5a8a'; c.lineWidth = 2; c.beginPath(); c.arc(-80, -112, 28, Math.PI * 0.9, Math.PI * 2.4); c.stroke();
      googly(c, -104, -96, 8, t, '#3ae0ff'); brows(c, -104, -104, 12, 5); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-124, -78, 4, 3, 0, 0, 7); c.fill(); },
    // under the Sunken Sogworks
    bogfrog: function (c, t, bob) { var sq = prefs.reducedMotion ? 0 : Math.abs(Math.sin(t * 2.2)) * 8;
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 40 + ' -40C' + d * 96 + ' -50 ' + d * 100 + ' -10 ' + d * 80 + ' 0L' + d * 30 + ' 0Z'), 'rgba(70,140,60,.95)'); });
      cutout(c, pth('M-80 -10C-90 ' + (-90 - sq) + ' 80 ' + (-90 - sq) + ' 80 -10Z'), 'rgba(98,176,74,.96)'); [[-40, -40], [20, -54], [50, -30], [-10, -66 - sq]].forEach(function (q) { cutout(c, disc(q[0], q[1], 8, 7), 'rgba(255,214,90,.95)'); });
      [-34, 22].forEach(function (x, i) { cutout(c, disc(x, -90 - sq, 18, 18), 'rgba(98,176,74,.96)'); googly(c, x, -92 - sq, 12, t + i, '#ffd23f'); }); c.fillStyle = '#1a1230'; c.fillRect(-60, -44 - sq * 0.5, 80, 6); c.fillStyle = '#e8507a'; c.beginPath(); c.ellipse(-70, -40, 16, 5, 0, 0, 7); c.fill(); },
    mireeel: function (c, t, bob) { var i, n = 9; for (i = 0; i < n; i++) { var u = i / (n - 1), x = 50 - u * 110 + Math.sin(t * 2 + i) * (prefs.reducedMotion ? 0 : 6), y = -10 - Math.sin(u * Math.PI * 1.4) * 110 - u * 30; cutout(c, disc(x, y, 22 - u * 4, 20 - u * 3), i % 2 ? 'rgba(60,120,140,.95)' : 'rgba(80,150,170,.95)'); }
      var hx = -60, hy = -150; cutout(c, pth('M' + (hx + 20) + ' ' + (hy - 20) + 'L' + (hx + 6) + ' ' + (hy - 44) + 'L' + (hx - 6) + ' ' + (hy - 20) + 'Z'), 'rgba(140,220,230,.95)'); cutout(c, disc(hx, hy, 28, 22), 'rgba(90,170,190,.97)'); googly(c, hx - 8, hy - 6, 9, t, '#ffd23f'); c.fillStyle = '#1a1230'; c.fillRect(hx - 28, hy + 6, 30, 5); teeth(c, hx - 26, hx - 2, hy + 6, 3, 6); paperFringe(c, -60, -10, 60, -10, 10, 10, '#4a6a3a'); },
    heron: function (c, t, bob) { var w = sway(t, 1.1, 0.06); [-12, 12].forEach(function (x, i) { paperStraw(c, x, -70, x + (i ? 4 : -4), 0, '#e8a03a'); });
      cutout(c, pth('M-30 -70C-40 -120 40 -130 60 -96C66 -80 40 -64 -30 -70Z'), 'rgba(170,180,196,.96)'); paperFringe(c, 30, -96, 70, -80, 6, 18, '#e8eef6');
      c.save(); c.translate(-20, -110); c.rotate(w); pipeCleaner(c, [[0, 0], [-10, -30], [-4, -60]], '#c8d0dc'); cutout(c, disc(-6, -66, 14, 12), 'rgba(220,226,236,.97)'); cutout(c, pth('M-18 -68L-70 -62L-18 -58Z'), 'rgba(232,160,58,.97)'); googly(c, -8, -70, 6, t, '#ffd23f'); tapeStrip(c, 0, -76, 20, 4, -0.4, 'rgba(26,18,48,.9)'); c.restore(); },
    lilycroc: function (c, t, bob) { var sn = prefs.reducedMotion ? 6 : Math.abs(Math.sin(t * 1.7)) * 12, i;
      [-50, -20, 30, 60].forEach(function (x) { cutout(c, boxy(x - 8, -24, 16, 24), 'rgba(60,110,70,.95)'); }); cutout(c, pth('M-70 -24C-70 -60 80 -60 110 -40L150 -30L110 -24Z'), 'rgba(70,130,80,.96)');
      for (i = 0; i < 5; i++) { cutout(c, disc(-46 + i * 30, -52, 14, 6), 'rgba(98,176,74,.95)'); if (i % 2) { c.fillStyle = '#ff9ad0'; c.beginPath(); c.arc(-46 + i * 30, -58, 5, 0, 7); c.fill(); } }
      cutout(c, pth('M-70 -50L-150 -44L-150 -36L-70 -34Z'), 'rgba(80,140,90,.96)'); cutout(c, pth('M-70 -30L-150 ' + (-28 + sn) + 'L-150 ' + (-20 + sn) + 'L-70 -18Z'), 'rgba(70,124,80,.96)'); teeth(c, -146, -76, -36, 7, 6);
      [-96, -80].forEach(function (x, j) { cutout(c, disc(x, -54, 9, 8), 'rgba(80,140,90,.96)'); googly(c, x, -56, 6, t + j, '#ffd23f'); }); },
    bogwisp: function (c, t, bob) { var y = bob * 2 - 40, glow = prefs.reducedMotion ? 0.8 : 0.6 + 0.35 * Math.sin(t * 3), i;
      for (i = 0; i < 5; i++) { var a = (prefs.reducedMotion ? i : t * 1.5) + i * 1.26; sparkle(c, Math.cos(a) * 80, y - 90 + Math.sin(a) * 40, 6, 0.9); }
      c.save(); c.shadowColor = 'rgba(150,255,150,' + glow.toFixed(2) + ')'; c.shadowBlur = 40; cutout(c, pth('M0 ' + (y - 180) + 'C60 ' + (y - 170) + ' 80 ' + (y - 90) + ' 40 ' + (y - 40) + 'C30 ' + (y - 10) + ' 10 ' + (y - 20) + ' 0 ' + y + 'C-10 ' + (y - 20) + ' -30 ' + (y - 10) + ' -40 ' + (y - 40) + 'C-80 ' + (y - 90) + ' -60 ' + (y - 170) + ' 0 ' + (y - 180) + 'Z'), 'rgba(170,255,170,.85)'); c.restore();
      googly(c, -18, y - 110, 12, t, '#fff'); googly(c, 18, y - 110, 12, t + 1, '#fff'); c.strokeStyle = '#1a5a2a'; c.lineWidth = 4; c.beginPath(); c.arc(0, y - 90, 18, 0.2, Math.PI - 0.2); c.stroke(); },
    // under the Hollow Hill
    mole: function (c, t, bob) { var w = sway(t, 3, 6);
      cutout(c, pth('M-60 -10C-76 -80 -40 -130 10 -126C60 -120 76 -60 64 -10Z'), 'rgba(90,70,70,.96)'); cutout(c, disc(4, -40, 40, 30), 'rgba(120,96,96,.95)');
      [-1, 1].forEach(function (d) { cutout(c, pth('M' + d * 50 + ' -60L' + d * 92 + ' ' + (-50 + d * w) + 'L' + d * 96 + ' ' + (-30 + d * w) + 'L' + d * 50 + ' -36Z'), 'rgba(232,170,150,.96)'); for (var i = 0; i < 3; i++) { c.fillStyle = '#f4f0ff'; c.fillRect(d * 96 + (d > 0 ? 0 : -8), -52 + i * 8 + d * w, 8, 4); } });
      cutout(c, disc(-56, -98, 16, 12), 'rgba(232,150,150,.97)'); [-26, 2].forEach(function (x, i) { c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.beginPath(); c.arc(x, -100, 12, 0, 7); c.stroke(); googly(c, x, -100, 7, t + i); }); c.beginPath(); c.moveTo(-14, -100); c.lineTo(-10, -100); c.stroke(); },
    badger: function (c, t, bob) { var p = prefs.reducedMotion ? 0 : Math.max(0, Math.sin(t * 3)) * 12;
      [-34, 30].forEach(function (x) { cutout(c, boxy(x - 12, -30, 24, 30), 'rgba(60,60,70,.95)'); }); cutout(c, pth('M-60 -24C-70 -110 60 -120 70 -24Z'), 'rgba(110,110,120,.96)'); cutout(c, pth('M-40 -24C-44 -70 40 -74 44 -24Z'), 'rgba(220,220,228,.95)');
      cutout(c, disc(-70 - p, -70, 20, 18), 'rgba(194,58,68,.95)'); cutout(c, disc(66, -70, 20, 18), 'rgba(194,58,68,.95)'); tapeStrip(c, -70 - p, -60, 30, 6, 0, 'rgba(255,255,255,.9)');
      cutout(c, pth('M-36 -120C-40 -160 30 -164 32 -120Z'), 'rgba(40,40,48,.97)'); cutout(c, pth('M-8 -164L-2 -114L-14 -114Z'), 'rgba(240,240,246,.97)'); googly(c, -20, -136, 8, t); googly(c, 12, -136, 8, t + 1); brows(c, -4, -146, 22, 8); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(-4, -120, 6, 4, 0, 0, 7); c.fill(); },
    goldbeetle: function (c, t, bob) { var w = sway(t, 3, 4), sh = prefs.reducedMotion ? 0.5 : (Math.sin(t * 2) + 1) / 2, i; for (i = 0; i < 3; i++) [-1, 1].forEach(function (d) { pipeCleaner(c, [[-24 + i * 24, -20], [-34 + i * 30 + d * 8, 0 + (i % 2 ? w : -w)]], '#5a3a10'); });
      c.save(); c.shadowColor = 'rgba(255,214,90,' + (0.4 + sh * 0.4).toFixed(2) + ')'; c.shadowBlur = 20; cutout(c, pth('M-60 -20C-64 -110 64 -110 66 -20Z'), 'rgba(255,200,40,.97)'); c.restore(); c.strokeStyle = '#a87810'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -100); c.lineTo(0, -20); c.stroke();
      [[-30, -70, '#3ae0d8'], [26, -56, '#e8334a'], [-20, -40, '#7a3fe0'], [38, -84, '#62c25a']].forEach(function (q) { cutout(c, disc(q[0], q[1], 9, 8), q[2]); });
      cutout(c, disc(-70, -38, 18, 16), 'rgba(220,170,30,.97)'); googly(c, -76, -42, 7, t, '#fff'); pipeCleaner(c, [[-80, -50], [-100, -74], [-94, -82]], '#5a3a10'); },
    rockhare: function (c, t, bob) { var hop = prefs.reducedMotion ? 0 : Math.max(0, Math.sin(t * 3)) * 16;
      c.save(); c.translate(0, -hop); cutout(c, disc(20, -40, 30, 20), 'rgba(140,140,150,.95)'); cutout(c, disc(0, -64, 56, 46), 'rgba(160,160,170,.96)'); [[-20, -84], [20, -58], [-4, -40], [30, -90]].forEach(function (q) { c.fillStyle = 'rgba(100,100,110,.6)'; c.beginPath(); c.arc(q[0], q[1], 7, 0, 7); c.fill(); });
      cutout(c, disc(70, -60, 14, 14), 'rgba(240,240,246,.97)'); cutout(c, disc(-56, -102, 26, 22), 'rgba(170,170,180,.97)');
      [-62, -46].forEach(function (x, i) { cutout(c, pth('M' + (x - 6) + ' -118L' + (x - 10 + i * 6) + ' -176L' + (x + 6) + ' -118Z'), 'rgba(170,170,180,.97)'); });
      googly(c, -64, -106, 8, t, '#ffd23f'); c.fillStyle = '#e8507a'; c.beginPath(); c.ellipse(-80, -96, 4, 3, 0, 0, 7); c.fill(); c.restore(); },
    cairn: function (c, t, bob) { var w = sway(t, 1.2, 4), i; [-30, 26].forEach(function (x, j) { cutout(c, disc(x, -16, 22, 16), 'rgba(110,104,96,.95)'); });
      [[0, -64, 50, 34], [-6, -122, 40, 28], [4, -170, 30, 22], [-4, -206, 20, 16]].forEach(function (q, i) { cutout(c, disc(q[0] + (i % 2 ? w : -w) * 0.4, q[1], q[2], q[3]), i % 2 ? 'rgba(150,142,130,.96)' : 'rgba(130,124,114,.96)'); });
      [-1, 1].forEach(function (d) { cutout(c, disc(d * 66, -86 + d * w, 22, 18), 'rgba(140,134,124,.95)'); cutout(c, disc(d * 82, -54 + d * w, 18, 16), 'rgba(120,114,104,.95)'); });
      paperFringe(c, -30, -186, 32, -186, 8, 10, '#5a9a48'); googly(c, -12, -172, 8, t, '#ffd23f'); googly(c, 14, -172, 8, t + 1, '#ffd23f'); c.fillStyle = '#1a1230'; c.fillRect(-12, -158, 24, 4); },
    thrall: function (c, t, bob) {   // the masked knight: dark box armor, a glowing mask, and strings that go up out of sight
      var pull = sway(t, 1.3, 3), glow = prefs.reducedMotion ? 0.8 : 0.65 + 0.3 * Math.sin(t * 4);
      c.save(); c.strokeStyle = 'rgba(200,140,255,' + (0.35 + glow * 0.4).toFixed(2) + ')'; c.lineWidth = 2; [[-36, -96], [36, -96], [-14, -140], [14, -140], [66, -140]].forEach(function (q, i) { c.beginPath(); c.moveTo(q[0], q[1] + (i < 2 ? pull : 0)); c.lineTo(q[0] * 0.6 + sway(t + i, 0.9, 6), -330); c.stroke(); }); c.restore();
      c.save(); c.translate(0, pull * 0.5); GILD = 'rgba(52,38,92,.97)'; try { BEAST.knight(c, t, bob); } finally { GILD = null; }
      c.save(); c.shadowColor = 'rgba(200,120,255,' + glow.toFixed(2) + ')'; c.shadowBlur = 18; var Mk = pth('M-28 -134L28 -134L24 -104Q0 -94 -24 -104Z'); c.fillStyle = '#2a1648'; c.fill(Mk); c.restore(); c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.stroke(Mk);
      c.strokeStyle = 'rgba(220,160,255,.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-22, -128); c.lineTo(22, -128); c.moveTo(0, -134); c.lineTo(0, -100); c.stroke();
      [-11, 11].forEach(function (x) { c.save(); c.shadowColor = '#e0a0ff'; c.shadowBlur = 12; c.fillStyle = 'rgba(240,200,255,' + (0.6 + glow * 0.4).toFixed(2) + ')'; c.beginPath(); c.moveTo(x - 7, -118); c.lineTo(x + 7, -118); c.lineTo(x, -112); c.closePath(); c.fill(); c.restore(); });
      c.restore();
    },
    gilded: function (c, t, bob) { GILD = 'rgba(222,166,40,.94)'; try { BEAST.knight(c, t, bob); } finally { GILD = null; } [[-42, -96, 84, 10], [-42, -40, 84, 10], [-30, -140, 60, 9]].forEach(function (q) { c.fillStyle = '#ffd23f'; c.fillRect(q[0], q[1], q[2], q[3]); c.strokeStyle = '#1a1230'; c.lineWidth = 2; c.strokeRect(q[0], q[1], q[2], q[3]); }); c.save(); c.translate(0, -62); c.beginPath(); for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? 9 : 21; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fillStyle = '#ffe066'; c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 3; c.stroke(); c.restore(); [-20, 0, 20].forEach(function (x) { cutout(c, pth('M' + (x - 9) + ' -142L' + x + ' -164L' + (x + 9) + ' -142Z'), 'rgba(255,208,60,.98)'); }); brows(c, 0, -126, 24, 5); }
  };
  Object.keys(TBEAST).forEach(function (k) { BEAST[k] = TBEAST[k]; });
  var TOUGH_HEAD = { stormkite: { head: [0, -150], body: [0, -80] }, brute: { head: [0, -140], body: [0, -60] }, whirl: { head: [0, -140], body: [0, -60] }, ogre: { head: [0, -172], body: [0, -70] }, lurker: { head: [0, -158], body: [0, -60] }, cragjaw: { head: [0, -150], body: [0, -60] }, shade: { head: [0, -160], body: [0, -80] }, gilded: { head: [0, -154], body: [0, -62] } };
  Object.keys(TOUGH_HEAD).forEach(function (k) { PAL_AT[k] = TOUGH_HEAD[k]; });
  // a creature's attack, after Kreos's own move: it rears back, lunges at Kreos, and springs back. A big move goes further
  var STRIKE = { at: 0.45, len: 0.55 };
  function strikeOf(e) { if (!(CFX.struck > 0) || e < STRIKE.at || e > STRIKE.at + STRIKE.len || prefs.reducedMotion) return null; var u = (e - STRIKE.at) / STRIKE.len, big = CFX.struck > 1;
    var dx = u < 0.3 ? u / 0.3 * 18 : u < 0.55 ? 18 - (u - 0.3) / 0.25 * (big ? 170 : 120) : -(big ? 152 : 102) * (1 - (u - 0.55) / 0.45), rot = u < 0.3 ? u / 0.3 * 0.08 : u < 0.55 ? -0.12 : -0.12 * (1 - (u - 0.55) / 0.45), sq = u > 0.45 && u < 0.6 ? 1.06 : 1;
    return { dx: dx, rot: rot, sq: sq, u: u, big: big }; }
  function strikeFx(c, e) {   // where the blow lands on Kreos: slash lines, and a star for a big move
    var S0 = strikeOf(e); if (!S0 || S0.u < 0.48 || S0.u > 0.85) return; var a = 1 - (S0.u - 0.48) / 0.37, x = CKREOS[0] + 30, y = CKREOS[1] - 70;
    c.save(); c.globalAlpha = a; c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = 'round'; [[-18, -24, 22, 14], [-8, -30, 30, 4], [-22, -10, 16, 22]].forEach(function (q) { c.beginPath(); c.moveTo(x + q[0], y + q[1]); c.lineTo(x + q[2], y + q[3]); c.stroke(); });
    c.strokeStyle = '#ff5a6e'; c.lineWidth = 2.5; [[-18, -24, 22, 14], [-8, -30, 30, 4], [-22, -10, 16, 22]].forEach(function (q) { c.beginPath(); c.moveTo(x + q[0], y + q[1]); c.lineTo(x + q[2], y + q[3]); c.stroke(); });
    if (S0.big) { c.fillStyle = '#ffd23f'; c.beginPath(); for (var i = 0; i < 16; i++) { var r0 = i % 2 ? 14 : 34, an = i / 16 * 6.283; c.lineTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0); } c.closePath(); c.fill(); }
    c.restore(); }
  function squireArt(c, t) { var j = prefs.reducedMotion ? 0 : Math.sin(t * 3.1) * 8, glow = prefs.reducedMotion ? 0.8 : 0.6 + 0.3 * Math.sin(t * 5);
      c.save(); c.strokeStyle = 'rgba(200,140,255,' + (0.3 + glow * 0.4).toFixed(2) + ')'; c.lineWidth = 2; [[-30, -70 + j], [30, -70 - j], [0, -122]].forEach(function (q, i) { c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] * 0.5 + sway(t + i, 1.1, 5), -300); c.stroke(); }); c.restore();
      [-1, 1].forEach(function (d) { cutout(c, boxy(d * 14 - 8, -34, 16, 34), 'rgba(90,70,60,.94)'); cutout(c, boxy(d * 30 - 7, -84 + d * j * 0.6, 14, 34), 'rgba(110,100,140,.94)'); });
      cutout(c, pth('M-28 -92L28 -92L34 -26L-34 -26Z'), 'rgba(196,60,70,.93)'); tapeStrip(c, 0, -60, 40, 10, 0, 'rgba(255,214,120,.95)'); cutout(c, pth('M-14 -80L0 -66L14 -80L0 -50Z'), 'rgba(255,214,120,.95)');
      paperStraw(c, 34, -64 - j * 0.6, 70, -118 - j * 0.6, '#c8c8d8'); cutout(c, pth('M66 ' + (-114 - j * 0.6) + 'L82 ' + (-140 - j * 0.6) + 'L76 ' + (-108 - j * 0.6) + 'Z'), 'rgba(220,220,236,.95)');
      cutout(c, disc(0, -116, 24, 24), 'rgba(232,190,150,.95)'); paperFringe(c, -24, -132, 24, -132, 7, 12, '#6a4a2a');
      c.save(); c.shadowColor = 'rgba(200,120,255,' + glow.toFixed(2) + ')'; c.shadowBlur = 14; var Mk = pth('M-20 -126L20 -126L17 -106Q0 -100 -17 -106Z'); c.fillStyle = '#2a1648'; c.fill(Mk); c.restore(); c.strokeStyle = '#1a1230'; c.lineWidth = 2.5; c.stroke(Mk);
      [-8, 8].forEach(function (x) { c.fillStyle = 'rgba(240,200,255,.95)'; c.beginPath(); c.moveTo(x - 5, -118); c.lineTo(x + 5, -118); c.lineTo(x, -113); c.closePath(); c.fill(); }); }
  function thornhoundArt(c, t, bob) { var w = sway(t, 2.4, 5), i;
      [[-58, 1], [-34, -1], [34, 1], [58, -1]].forEach(function (q) { cutout(c, boxy(q[0] - 8, -40 + (q[1] * w) * 0.4, 16, 40 - (q[1] * w) * 0.4), 'rgba(110,70,40,.94)'); });
      cutout(c, pth('M-86 -52C-90 -90 -40 -100 30 -96C70 -94 84 -80 80 -52C60 -36 -60 -36 -86 -52Z'), 'rgba(140,92,52,.94)');
      pipeCleaner(c, [[-86, -70], [-112, -96 + w], [-118, -122 + w]], '#6a4a2a');
      for (i = 0; i < 8; i++) { var x = -60 + i * 16; pipeCleaner(c, [[x, -94], [x + 4, -116 - (i % 2) * 8]], '#d8e08a'); }
      cutout(c, pth('M58 -118C92 -126 124 -104 120 -76L134 -64C124 -50 100 -50 86 -58C70 -60 56 -76 58 -118Z'), 'rgba(160,106,62,.95)');
      [[66, -116, -0.6], [88, -124, -0.2]].forEach(function (q) { cutout(c, pth('M' + q[0] + ' ' + q[1] + 'L' + (q[0] + 4) + ' ' + (q[1] - 30) + 'L' + (q[0] + 16) + ' ' + (q[1] - 4) + 'Z'), 'rgba(120,78,44,.95)'); pipeCleaner(c, [[q[0] + 4, q[1] - 30], [q[0] + 2, q[1] - 40]], '#d8e08a'); });
      googly(c, 92, -96, 10, t, '#ffd23f'); brows(c, 92, -106, 16, 8); c.fillStyle = '#1a1230'; c.fillRect(100, -66, 32, 8); teeth(c, 102, 130, -66, 4, 7); c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(132, -78, 5, 4, 0, 0, 7); c.fill(); }
  function hollowstagArt(c, t, bob) { var w = sway(t, 1.2, 4), glow = prefs.reducedMotion ? 0.8 : 0.6 + 0.35 * Math.sin(t * 3), i;
      [[-44, 1], [-24, -1], [28, 1], [48, -1]].forEach(function (q) { paperStraw(c, q[0], -78, q[0] + q[1] * w * 0.6, 0, '#8a6a4a'); });
      cutout(c, pth('M-62 -74C-70 -118 -20 -126 40 -120C66 -116 70 -96 64 -74C30 -60 -30 -60 -62 -74Z'), 'rgba(160,128,92,.94)'); c.fillStyle = 'rgba(26,18,48,.85)'; c.beginPath(); c.ellipse(-4, -94, 26, 14, 0, 0, 7); c.fill();
      cutout(c, pth('M44 -112L60 -168L84 -166L76 -110Z'), 'rgba(176,142,104,.95)'); cutout(c, pth('M58 -186C58 -206 96 -208 100 -188L104 -150C94 -140 66 -140 58 -152Z'), 'rgba(186,152,112,.95)');
      [-1, 1].forEach(function (d) { var bx = 80 + d * 16; pipeCleaner(c, [[bx, -198], [bx + d * 22, -236 + w], [bx + d * 40, -250 + w]], '#6a4a2a'); pipeCleaner(c, [[bx + d * 12, -222 + w], [bx + d * 30, -232 + w]], '#6a4a2a'); pipeCleaner(c, [[bx + d * 22, -236 + w], [bx + d * 18, -262 + w]], '#6a4a2a'); });
      [70, 92].forEach(function (x) { c.save(); c.shadowColor = 'rgba(180,255,200,' + glow.toFixed(2) + ')'; c.shadowBlur = 16; c.fillStyle = 'rgba(210,255,220,' + (0.6 + glow * 0.4).toFixed(2) + ')'; c.beginPath(); c.arc(x, -176, 6, 0, 7); c.fill(); c.restore(); });
      c.fillStyle = '#1a1230'; c.beginPath(); c.ellipse(82, -150, 6, 4, 0, 0, 7); c.fill(); for (i = 0; i < 4; i++) paperLeaf(c, -40 + i * 26, -118, 14, -1.6 + i * 0.3, i % 2 ? '#3f7a3a' : '#5a9a48'); }
  function mossbackArt(c, t, bob) { var sn = prefs.reducedMotion ? 6 : Math.abs(Math.sin(t * 1.9)) * 14, i, j;
      [[-60, -1], [-24, 1], [24, -1], [60, 1]].forEach(function (q) { cutout(c, disc(q[0], -10, 17, 12), 'rgba(92,120,60,.94)'); });
      cutout(c, pth('M-96 -24C-96 -100 -40 -124 0 -124C40 -124 96 -100 96 -24Z'), 'rgba(196,178,140,.95)');
      for (j = 0; j < 2; j++) for (i = 0; i < 5 - j; i++) { var x = -64 + i * 32 + j * 16, y = -44 - j * 34; cutout(c, disc(x, y, 14, 12), 'rgba(176,156,118,.95)'); }
      [[-60, -98, 0.4], [-10, -120, -0.2], [40, -106, 0.8], [70, -66, 1.4], [-80, -54, -1.2]].forEach(function (q) { paperLeaf(c, q[0], q[1], 20, q[2], '#4a8a3a'); paperLeaf(c, q[0] + 6, q[1] + 2, 14, q[2] + 1, '#62a84a'); });
      cutout(c, pth('M84 -46C102 -64 140 -62 146 -42L150 ' + (-38 + sn * 0.2) + 'L92 ' + (-34 + sn * 0.2) + 'Z'), 'rgba(110,140,70,.95)'); cutout(c, pth('M92 -30L150 -30C146 ' + (-12 + sn) + ' 108 ' + (-8 + sn) + ' 92 -18Z'), 'rgba(96,124,60,.95)');
      c.fillStyle = '#1a1230'; c.fillRect(96, -34, 52, 4 + sn * 0.3); googly(c, 120, -56, 9, t, '#ffd23f'); brows(c, 120, -64, 14, 6); }
  function drawCreature(c, kind, x, y, t, k, e, fade, parts) {
    var bob = prefs.reducedMotion ? 0 : Math.sin(t * 2.2) * 4, shake = e >= 0 && e < 0.4 && !prefs.reducedMotion ? Math.sin(e * 60) * 5 : 0, r = rng(kind.length * 31), ST = fade === 1 && x >= CFOE[0] - 10 ? strikeOf(performance.now() / 1000 - CFX.at) : null;
    c.save(); c.globalAlpha = fade; c.translate(x + shake + (ST ? ST.dx : 0), y); if (ST) { c.rotate(ST.rot); c.scale(1 / ST.sq, ST.sq); } c.scale(k, k);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(0, 4, kind === 'wyrm' ? 120 : 60, 12, 0, 0, 7); c.fill();
    parts = parts || []; var At = PAL_AT[kind], hb = kind === 'sprite' ? bob * 2 : 0, has = function (p) { return parts.indexOf(p) >= 0; };
    if (has('wings')) {   // shiny foil wings, behind the body
      var fl = prefs.reducedMotion ? 0 : Math.sin(t * 9) * 0.25, bx = At.body[0], by = At.body[1] + hb;
      [-1, 1].forEach(function (sd) { c.save(); c.translate(bx + sd * 30, by - 20); c.rotate(sd * (0.5 + fl)); c.scale(sd, 1); var Wg = new Path2D('M0 0C30 -60 90 -70 96 -30C80 -20 40 -6 0 0Z');
        var gr = c.createLinearGradient(0, -60, 90, 0); gr.addColorStop(0, '#f4f7ff'); gr.addColorStop(0.5, '#b9c6e8'); gr.addColorStop(1, '#e8d2ff'); c.fillStyle = gr; c.fill(Wg); c.strokeStyle = '#8a8fb0'; c.lineWidth = 2; c.stroke(Wg); c.restore(); });
    }
    c.save();
    var P = new Path2D(), gems = [];
    if (BEAST[kind]) { PAINTED = true; try { BEAST[kind](c, t, bob); } finally { PAINTED = false; } }
    else if (kind === 'sprite') {
      c.translate(0, -70 + bob * 2); c.scale(1.5, 1.5);
      var wing = new Path2D('M-8 -20C-60 -70 -70 -10 -10 0Z M8 -20C60 -70 70 -10 10 0Z'); c.fillStyle = 'rgba(210,230,255,.75)'; c.fill(wing); c.strokeStyle = '#c0c8d8'; c.lineWidth = 2; c.stroke(wing);
      P.arc(0, 0, 26, 0, 7); cutout(c, P, 'rgba(255,170,220,.25)'); gems = [[-9, -6, 5, 0], [9, -6, 5, 1], [0, 12, 4, 4]];
      c.strokeStyle = '#6e4a26'; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, -24); c.lineTo(-14, -40); c.moveTo(8, -24); c.lineTo(14, -40); c.stroke(); gems.push([-14, -42, 4, 2], [14, -42, 4, 2]);
    } else if (kind === 'slime') {
      var w = 1 + (prefs.reducedMotion ? 0 : Math.sin(t * 3) * 0.06);
      P.moveTo(-58 * w, 0); P.quadraticCurveTo(-60 * w, -70 / w, 0, -84 / w); P.quadraticCurveTo(60 * w, -70 / w, 58 * w, 0); P.closePath(); cutout(c, P, 'rgba(80,220,140,.3)');
      gems = [[0, -40, 13, 2], [-30, -18, 5, 0], [28, -24, 5, 1], [-12, -64, 4, 4], [20, -56, 4, 3]];
      c.fillStyle = '#2b1a0e'; c.beginPath(); c.arc(-16, -56, 5, 0, 7); c.arc(14, -58, 5, 0, 7); c.fill();
    } else if (kind === 'gargoyle') {
      var wg = new Path2D('M-40 -70L-100 -110L-86 -60L-110 -50L-44 -36Z M40 -70L100 -110L86 -60L110 -50L44 -36Z'); cutout(c, wg, 'rgba(60,60,80,.45)');
      P.moveTo(-44, 0); P.lineTo(-50, -70); P.lineTo(-30, -100); P.lineTo(-24, -124); P.lineTo(-12, -104); P.lineTo(12, -104); P.lineTo(24, -124); P.lineTo(30, -100); P.lineTo(50, -70); P.lineTo(44, 0); P.closePath(); cutout(c, P, 'rgba(70,70,90,.45)');
      gems = [[-14, -84, 7, 0], [14, -84, 7, 0], [0, -40, 6, 2], [-24, -20, 4, 1], [24, -20, 4, 1]];
      c.strokeStyle = '#2b1a0e'; c.lineWidth = 3; c.beginPath(); c.moveTo(-14, -64); c.lineTo(-6, -58); c.lineTo(0, -64); c.lineTo(6, -58); c.lineTo(14, -64); c.stroke();
    } else if (kind === 'golem') {
      [[-40, -60, 80, 60], [-30, -110, 60, 50], [-70, -100, 28, 64], [42, -100, 28, 64]].forEach(function (b) { var Q = new Path2D(); Q.rect(b[0], b[1], b[2], b[3]); cutout(c, Q, 'rgba(70,140,60,.35)'); });
      for (var eg = 0; eg < 4; eg++) { c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(-26 + eg * 17, -40, 6, 0, 7); c.fill(); }
      gems = [[-12, -90, 6, 4], [12, -90, 6, 4], [0, -24, 7, 3], [-56, -70, 4, 1], [56, -70, 4, 5]];
      c.fillStyle = '#2b1a0e'; c.fillRect(-12, -76, 24, 4);
    } else {   // the Crystal Wyrm: a long curl of jewelled scales
      for (var i = 9; i >= 0; i--) { var u = i / 9, sx = -120 + u * 210 + (prefs.reducedMotion ? 0 : Math.sin(t * 2 + u * 5) * 6), sy = -30 - Math.sin(u * Math.PI) * 70 + (prefs.reducedMotion ? 0 : Math.cos(t * 2 + u * 5) * 4), rr = 18 + u * 14;
        var Sc = new Path2D(); Sc.arc(sx, sy, rr, 0, 7); cutout(c, Sc, 'rgba(120,80,200,.3)'); gem(c, sx, sy, rr * 0.35, GEMS[i % GEMS.length]); }
      P.moveTo(100, -60); P.lineTo(160, -90); P.lineTo(150, -40); P.lineTo(170, -20); P.lineTo(100, -10); P.closePath(); cutout(c, P, 'rgba(120,80,200,.3)');
      gems = [[132, -58, 6, 1]]; c.strokeStyle = '#6e4a26'; c.lineWidth = 3; c.beginPath(); c.moveTo(130, -86); c.lineTo(122, -120); c.moveTo(146, -84); c.lineTo(150, -116); c.stroke(); gems.push([122, -122, 5, 4], [150, -118, 5, 4]);
    }
    gems.forEach(function (g) { gem(c, g[0], g[1], g[2], GEMS[g[3]]); });
    for (var sp = 0; sp < 5; sp++) { var ph = prefs.reducedMotion ? 0.5 : (t * 0.8 + sp * 0.37) % 1; sparkle(c, (r() - 0.5) * (kind === 'wyrm' ? 260 : 120), -r() * 120, 5 + r() * 4, Math.sin(ph * Math.PI)); }
    c.restore();
    var hx = At.head[0], hy = At.head[1] + hb;
    if (has('horn')) {   // a glitter horn: a gold cardboard cone with a gem on the tip
      var Hn = new Path2D(); Hn.moveTo(hx - 12, hy + 6); Hn.lineTo(hx, hy - 40); Hn.lineTo(hx + 12, hy + 6); Hn.closePath(); cutout(c, Hn, 'rgba(255,200,40,.55)');
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - 8, hy - 6); c.lineTo(hx + 7, hy - 12); c.moveTo(hx - 5, hy - 20); c.lineTo(hx + 4, hy - 25); c.stroke(); gem(c, hx, hy - 40, 5, GEMS[4]);
    }
    if (has('eyes')) {   // googly eyes: they wobble
      [-1, 1].forEach(function (sd) { var ex = hx + sd * 13 + (kind === 'wyrm' ? -8 : 0), ey = hy + (kind === 'wyrm' ? 20 : 26), w2 = prefs.reducedMotion ? 0 : t * 5 + sd;
        c.fillStyle = '#fff'; c.strokeStyle = '#2b1a0e'; c.lineWidth = 2; c.beginPath(); c.arc(ex, ey, 10, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#111'; c.beginPath(); c.arc(ex + Math.cos(w2) * 4, ey + 3 + Math.sin(w2 * 1.3) * 2, 5, 0, 7); c.fill(); });
    }
    if (has('heart')) {   // a big red button, shaped like a heart, sewn on the front
      var bx2 = At.body[0], by2 = At.body[1] + hb + 6, Ht = new Path2D(); Ht.moveTo(bx2, by2 + 14); Ht.bezierCurveTo(bx2 - 24, by2 - 2, bx2 - 14, by2 - 22, bx2, by2 - 8); Ht.bezierCurveTo(bx2 + 14, by2 - 22, bx2 + 24, by2 - 2, bx2, by2 + 14); Ht.closePath();
      c.fillStyle = '#e8334a'; c.fill(Ht); c.strokeStyle = '#8a1424'; c.lineWidth = 2; c.stroke(Ht);
      c.fillStyle = '#8a1424'; [[-4, -2], [4, -2], [-4, 5], [4, 5]].forEach(function (o) { c.beginPath(); c.arc(bx2 + o[0], by2 + o[1], 1.8, 0, 7); c.fill(); });
    }
    c.restore();
  }
  function caveBack(c, g) {
    var R = M.caveRoom(S), rr = rng(500 + (R ? R.id * 17 + S.cave.seed % 997 : 0)), real = S.cave.role === 'explorer', i, x, h;
    var wall = new Path2D('M0 0H800V420C760 360 720 300 700 250C640 160 540 120 400 116C260 120 160 160 100 250C80 300 40 360 0 420Z');
    var floor = new Path2D(); floor.ellipse(400, 430, 390, 170, 0, 0, 7);
    if (real) {
      // just exploring: a real cave. Layered brown rock, damp stone, drips
      c.fillStyle = '#14100d'; c.fillRect(0, 0, W, H);
      c.save(); c.clip(wall); c.fillStyle = cardFill(c); c.fillRect(0, 0, W, H); c.globalAlpha = 0.72; c.fillStyle = lin(c, 0, 0, 0, 420, '#3e342c', '#5b4d40'); c.fillRect(0, 0, W, H); c.globalAlpha = 1;
      for (i = 0; i < 14; i++) { var sy = 20 + i * 28 + rr() * 10; c.strokeStyle = i % 2 ? 'rgba(25,18,12,.35)' : 'rgba(150,125,100,.18)'; c.lineWidth = 2 + rr() * 3; c.beginPath(); c.moveTo(0, sy); for (x = 0; x <= 800; x += 80) c.lineTo(x, sy + Math.sin(x / 120 + i) * 8 + rr() * 6); c.stroke(); }
      for (i = 0; i < 6; i++) { x = 80 + rr() * 640; var cy = 60 + rr() * 220; c.strokeStyle = 'rgba(15,10,6,.55)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, cy); c.lineTo(x + 8 - rr() * 16, cy + 22); c.lineTo(x + 4 - rr() * 16, cy + 46); c.stroke(); }
      c.restore();
      c.save(); c.clip(floor); c.fillStyle = cardFill(c); c.fillRect(0, 0, W, H); c.globalAlpha = 0.66; c.fillStyle = lin(c, 0, 260, 0, 600, '#3a3029', '#5a4b3e'); c.fillRect(0, 0, W, H); c.globalAlpha = 1; c.restore();
      c.strokeStyle = 'rgba(10,6,3,.6)'; c.lineWidth = 3; c.stroke(floor);
      for (i = 0; i < 11; i++) {   // stalactites, and a few stalagmites growing up from the floor
        x = 40 + rr() * 720; h = 30 + rr() * 70; var sg = c.createLinearGradient(x - 12, 0, x + 12, 0); sg.addColorStop(0, '#6b5a4a'); sg.addColorStop(0.5, '#8a7663'); sg.addColorStop(1, '#4a3d31');
        var stp = new Path2D(); stp.moveTo(x - 12 - rr() * 6, 0); stp.quadraticCurveTo(x - 4, h * 0.6, x, h); stp.quadraticCurveTo(x + 4, h * 0.6, x + 12 + rr() * 6, 0); stp.closePath(); cutout(c, stp, 'rgba(70,58,48,.6)');
        c.fillStyle = 'rgba(200,220,230,.5)'; c.beginPath(); c.arc(x, h + 3, 1.8, 0, 7); c.fill();   // a drip on the tip
      }
      [[90, 380], [712, 372], [150, 300], [650, 296]].forEach(function (q, j) { var hh = 30 + rr() * 40, sg2 = c.createLinearGradient(q[0] - 14, 0, q[0] + 14, 0); sg2.addColorStop(0, '#5a4b3e'); sg2.addColorStop(0.5, '#7d6a58'); sg2.addColorStop(1, '#3e332a'); var sgp = new Path2D(); sgp.moveTo(q[0] - 16, q[1]); sgp.quadraticCurveTo(q[0] - 4, q[1] - hh * 0.6, q[0], q[1] - hh); sgp.quadraticCurveTo(q[0] + 4, q[1] - hh * 0.6, q[0] + 16, q[1]); sgp.closePath(); cutout(c, sgp, 'rgba(70,58,48,.6)'); });
      for (i = 0; i < 9; i++) stone(c, 80 + rr() * 640, 380 + rr() * 140, 6 + rr() * 10, 4 + rr() * 5, rr, false);
      return;
    }
    // make-believe: the same cave turned magical. Violet cardboard walls with glowing veins, giant glued-on crystals,
    // and glowing mushrooms
    c.fillStyle = '#120822'; c.fillRect(0, 0, W, H);
    c.save(); c.clip(wall); c.fillStyle = cardFill(c); c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(60,24,110,.38)'; c.fillRect(0, 0, W, H);
    c.lineCap = 'round'; for (i = 0; i < 7; i++) { var vx = rr() * 800, vy = rr() * 300, col = ['#4fd1ff', '#ff4fa3', '#b56bff'][i % 3]; c.save(); c.shadowColor = col; c.shadowBlur = 10; c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = 2; c.beginPath(); c.moveTo(vx, vy); for (var q = 0; q < 5; q++) { vx += 20 + rr() * 40; vy += rr() * 40 - 20; c.lineTo(vx, vy); } c.stroke(); c.restore(); }
    c.restore();
    c.save(); c.clip(floor); c.fillStyle = cardFill(c); c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(50,22,90,.3)'; c.fillRect(0, 0, W, H); c.restore();
    c.strokeStyle = 'rgba(20,8,40,.7)'; c.lineWidth = 3; c.stroke(floor);
    for (i = 0; i < 9; i++) { x = 60 + rr() * 680; h = 34 + rr() * 60; var st = new Path2D(); st.moveTo(x - 15, 0); st.lineTo(x, h); st.lineTo(x + 15, 0); st.closePath(); cutout(c, st, 'rgba(60,20,110,.45)'); gem(c, x, h - 8, 4, GEMS[i % 6]); }
    var clusters = [[70, 330, 1.3], [730, 320, 1.4], [160, 250, 0.9], [640, 240, 0.9]]; for (i = 0; i < 3; i++) clusters.push([60 + rr() * 680, 160 + rr() * 120, 0.6 + rr() * 0.3]);
    clusters.forEach(function (cl, j) {
      if (Math.abs(cl[0] - 400) < 110 && cl[1] < 260) return;
      var col = GEMS[(j * 2 + 1) % GEMS.length], gl = c.createRadialGradient(cl[0], cl[1] - 30 * cl[2], 4, cl[0], cl[1] - 30 * cl[2], 90 * cl[2]); gl.addColorStop(0, col + '88'); gl.addColorStop(1, col + '00'); c.fillStyle = gl; c.fillRect(cl[0] - 100 * cl[2], cl[1] - 130 * cl[2], 200 * cl[2], 200 * cl[2]);
      for (var q2 = 0; q2 < 5; q2++) { var cx2 = cl[0] + (q2 - 2) * 13 * cl[2], ch = (30 + rr() * 50) * cl[2] * (q2 === 2 ? 1.4 : 1), lean = (q2 - 2) * 0.12, cr = new Path2D();
        cr.moveTo(cx2 - 8 * cl[2], cl[1]); cr.lineTo(cx2 - 8 * cl[2] + Math.sin(lean) * ch, cl[1] - ch * 0.8); cr.lineTo(cx2 + Math.sin(lean) * ch * 1.1, cl[1] - ch); cr.lineTo(cx2 + 8 * cl[2] + Math.sin(lean) * ch, cl[1] - ch * 0.8); cr.lineTo(cx2 + 8 * cl[2], cl[1]); cr.closePath();
        cutout(c, cr, col + 'b0');   // cardboard, painted, with a gem glued on and a stripe of glitter
        c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(cx2 - 3 * cl[2], cl[1] - 4); c.lineTo(cx2 + Math.sin(lean) * ch, cl[1] - ch * 0.9); c.lineTo(cx2 + 1, cl[1] - 4); c.fill();
        if (q2 % 2 === 0) gem(c, cx2 + Math.sin(lean) * ch * 0.5, cl[1] - ch * 0.5, 3.2 * cl[2], GEMS[(j + q2 + 2) % GEMS.length]); }
    });
    for (i = 0; i < 8; i++) {   // glowing mushrooms around the edge of the floor
      var an = Math.PI * (0.05 + rr() * 0.9), mx = 400 + Math.cos(an) * 360 * (rr() < 0.5 ? 1 : -1), my = 430 + Math.sin(an) * 150, ms = 0.7 + rr() * 0.7, mc = rr() < 0.5 ? '#4fe8ff' : '#ff7ad9';
      var mg = c.createRadialGradient(mx, my - 14 * ms, 2, mx, my - 14 * ms, 34 * ms); mg.addColorStop(0, mc + '77'); mg.addColorStop(1, mc + '00'); c.fillStyle = mg; c.fillRect(mx - 40 * ms, my - 50 * ms, 80 * ms, 80 * ms);
      c.fillStyle = '#e9e0f5'; c.fillRect(mx - 2.5 * ms, my - 14 * ms, 5 * ms, 14 * ms);
      var cap = new Path2D(); cap.ellipse(mx, my - 14 * ms, 12 * ms, 7 * ms, 0, Math.PI, 0); cap.closePath(); cutout(c, cap, mc + 'a8'); c.fillStyle = 'rgba(255,255,255,.8)'; [[-5, -17], [3, -19], [6, -15]].forEach(function (d) { c.beginPath(); c.arc(mx + d[0] * ms, my + d[1] * ms, 1.3 * ms, 0, 7); c.fill(); });
    }
  }
  function caveDoor(c, d, R) {
    var p = CDOOR[d], out = caveOut(R, d), N = out ? null : M.caveMap(S.cave.seed).rooms[R.doors[d]], r = rng(300 + R.id * 7 + d.charCodeAt(0)), dark = N && N.dark && !M.hasLight(S);
    var REAL = S.cave.role === 'explorer', boulder = function (P, tint) { cutout(c, P, REAL ? 'rgba(148,138,128,.8)' : tint); };
    c.save(); c.translate(p[0], p[1]);
    if (d === 's') {   // toward the viewer: the floor runs off the bottom between two piles of rock
      var g = c.createLinearGradient(0, -40, 0, 20); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, out ? 'rgba(255,236,180,.35)' : 'rgba(0,0,0,.85)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-70, -40); c.quadraticCurveTo(0, -52, 70, -40); c.lineTo(110, 14); c.lineTo(-110, 14); c.closePath(); c.fill();
      [-1, 1].forEach(function (sd) { for (var i = 0; i < 3; i++) { var B = new Path2D(); B.ellipse(sd * (96 + i * 26), -6 - i * 12, 30 - i * 4, 20 - i * 3, 0, 0, 7); boulder(B, 'rgba(40,30,20,.45)'); } });
      if (out) {   // light pours in from outside: daylight, or moonlight in a dream. No sign needed
        var L = S.cave.dream ? '205,225,255' : '255,240,190'; c.save(); c.globalCompositeOperation = 'screen';
        var pool = c.createRadialGradient(0, 18, 6, 0, 18, 235); pool.addColorStop(0, 'rgba(' + L + ',.5)'); pool.addColorStop(0.3, 'rgba(' + L + ',.28)'); pool.addColorStop(0.65, 'rgba(' + L + ',.09)'); pool.addColorStop(1, 'rgba(' + L + ',0)');
        c.save(); c.scale(1, 0.8); c.fillStyle = pool; c.beginPath(); c.arc(0, 18, 235, 0, 7); c.fill(); c.restore();
        [-0.34, -0.12, 0.1, 0.32].forEach(function (a, q) { var len = 210 - Math.abs(a) * 120, g2 = c.createLinearGradient(0, 14, Math.sin(a) * len, 14 - len); g2.addColorStop(0, 'rgba(' + L + ',.16)'); g2.addColorStop(1, 'rgba(' + L + ',0)'); c.fillStyle = g2;   // soft beams
          var w = 15 + q % 2 * 8; c.beginPath(); c.moveTo(Math.sin(a) * 60 - w, 14); c.lineTo(Math.sin(a) * 60 + w, 14); c.lineTo(Math.sin(a) * len * 1.35 + w * 2, 14 - len); c.lineTo(Math.sin(a) * len * 1.35 - w * 2, 14 - len); c.closePath(); c.fill(); });
        c.restore(); }
    } else {
      var side = d !== 'n', sk = d === 'e' ? 1 : d === 'w' ? -1 : 0, w = side ? 44 : 66, h = side ? 132 : 110;
      var hole = new Path2D(); hole.moveTo(-w, h * 0.42); hole.bezierCurveTo(-w - 6, -h * 0.1, -w * 0.6 + sk * 10, -h * 0.55, sk * 12, -h * 0.58); hole.bezierCurveTo(w * 0.6 + sk * 10, -h * 0.55, w + 6, -h * 0.1, w, h * 0.42); hole.closePath();
      var gg = c.createRadialGradient(sk * 22, 0, 4, sk * 10, -4, w * 1.4); gg.addColorStop(0, '#000000'); gg.addColorStop(0.55, '#0d0906'); gg.addColorStop(1, '#3a2614');
      c.fillStyle = gg; c.fill(hole);
      c.save(); c.clip(hole); c.fillStyle = 'rgba(120,85,50,.55)'; c.beginPath(); c.moveTo(-w, h * 0.42); c.lineTo(-w * 0.3 + sk * 26, h * 0.02); c.lineTo(w * 0.3 + sk * 26, h * 0.02); c.lineTo(w, h * 0.42); c.closePath(); c.fill(); c.restore();   // the floor running in
      for (var i = 0; i < 9; i++) { var a = Math.PI + i / 8 * Math.PI, rx = Math.cos(a) * (w + 10), ry = Math.sin(a) * h * 0.56 + (i === 0 || i === 8 ? h * 0.3 : 0); var B2 = new Path2D(); B2.ellipse(rx + sk * 6, ry, 14 + r() * 10, 10 + r() * 7, r() - 0.5, 0, 7); boulder(B2, 'rgba(40,30,20,.4)'); if (!REAL && r() < 0.25) gem(c, rx + sk * 6, ry, 3.5, GEMS[Math.floor(r() * 6)]); }
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, h * 0.46, w + 16, 10, 0, 0, 7); c.fill();
    }
    if (dark) { c.save(); c.translate(0, d === 's' ? -30 : 0); c.rotate(-0.06); plank(c, -26, -10, 52, 20, '#e6c08c', '#8e6a40', rng(9), false); c.fillStyle = INK; c.font = '800 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DARK', 0, 0.5); c.restore(); }
    c.restore();
  }
  // camping: tucked into the sleeping bag up to his chin, like in his bed at home (in the cave or the woods)
  function sleepingBag(c, x, y, k, t, nowS) {
    var bk = k / 1.05, bx = 236, by = 368, bw = 330;
    c.save(); c.translate(x, y); c.scale(bk, bk); c.translate(-384, -352);   // drawn the way the bed is, around where Kreos lies
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(bx + bw / 2, by + 40, bw * 0.55, 14, 0, 0, 7); c.fill();
    c.beginPath(); if (c.roundRect) c.roundRect(bx + 10, by - 40, bw - 20, 74, 34); else c.rect(bx + 10, by - 40, bw - 20, 74); c.fillStyle = '#245f45'; c.fill(); c.strokeStyle = '#163d2c'; c.lineWidth = 2; c.stroke();   // the bag underneath
    c.beginPath(); c.ellipse(bx + 52, by - 22, 40, 15, -0.05, 0, 7); c.fillStyle = '#c94a3a'; c.fill(); c.strokeStyle = '#7e2a20'; c.lineWidth = 1.2; c.stroke();   // his rolled-up jacket for a pillow
    c.restore();
    drawKreos(c, x, y, t, k, { sleep: true, costume: 'explorer' });
    c.save(); c.translate(x, y); c.scale(bk, bk); c.translate(-384, -352);
    c.beginPath(); c.moveTo(bx + 96, by - 66); c.quadraticCurveTo(bx + 190, by - 80, bx + bw - 14, by - 34); c.quadraticCurveTo(bx + bw + 6, by, bx + bw - 14, by + 34); c.quadraticCurveTo(bx + 210, by + 44, bx + 92, by + 32); c.quadraticCurveTo(bx + 80, by - 20, bx + 96, by - 66); c.closePath();
    c.save(); c.clip(); c.fillStyle = cardFill(c); c.fillRect(bx, by - 90, bw + 20, 140); c.fillStyle = 'rgba(47,125,91,.72)'; c.fillRect(bx, by - 90, bw + 20, 140); c.restore();
    c.strokeStyle = '#1d5139'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#f2c14e'; c.lineWidth = 2.5; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(bx + 100, by - 40); c.quadraticCurveTo(bx + 200, by - 50, bx + bw - 20, by - 10); c.stroke(); c.setLineDash([]);   // the zip
    c.beginPath(); c.moveTo(bx + 96, by - 66); c.quadraticCurveTo(bx + 80, by - 20, bx + 92, by + 32); c.lineWidth = 7; c.strokeStyle = '#3d9a6f'; c.stroke();   // the folded-down top
    c.restore();
    zzz(c, { x: x + 24 * bk, y: y - 18 * bk, k: k }, nowS);
  }
  var LIGHT_AT = null;   // where the lantern or flashlight is this frame, for the light in dark rooms
  // where Kreos's hand is, the way drawKreos draws his arm (side 1: the front hand, -1: the other), and how far the arm has swung
  function kreosHand(x, y, k, flip, t, walk, side) {
    var rm = prefs.reducedMotion, step = walk !== undefined ? Math.sin(walk) : 0, bob = walk !== undefined ? -Math.abs(step) * 1.6 : rm ? 0 : Math.sin(t * 2);
    var ang = side > 0 ? 1.25 + step * 0.45 : Math.PI - 1.25 + step * 0.45, L = KP.armLen;
    var hx = side * KP.shX + Math.cos(ang) * L, hy = KP.shY + Math.sin(ang) * L + bob * 0.4;
    return { x: x + hx * k * flip, y: y + hy * k, swing: step * 0.45 };
  }
  function caveKreos(c, t, nowS) {
    var role = S.cave.role, x = HK.x, y = HK.y, k = heroK(y), e = nowS - CFX.at, lunge = CFX.move === 'attack' && e < 0.5 && !prefs.reducedMotion ? Math.sin(e / 0.5 * Math.PI) * 40 : 0, mage = role === 'magician', war = role === 'warrior';
    var fdir = M.caveFoe(S) && HK.phase !== 'walk' ? 1 : HK.dir || 1, walking = HK.phase === 'walk', R = M.caveRoom(S);
    LIGHT_AT = null;
    if (SLEEP.start && S.gear.sleepingbag) { sleepingBag(c, x, y, k, t, nowS); return [x, y]; }   // camping
    var lightOut = !!(R && R.dark && (S.gear.lantern || S.gear.flashlight));
    drawKreos(c, x + lunge * fdir, y, t, k, walking ? { walk: t * 7, flip: HK.dir, costume: role, shieldBack: lightOut } : { flip: fdir, costume: role, shieldBack: lightOut });
    if (role !== 'explorer') wornArmor(c, x + lunge * fdir, y, k);
    var walkPh = walking ? t * 7 : undefined, flipNow = walking ? HK.dir : fdir, hand = kreosHand(x + lunge * fdir, y, k, flipNow, t, walkPh, flipNow);   // the hand on the right of the screen, whichever way he faces
    var hx = hand.x, hy = hand.y, a = (mage ? -1.1 : -0.7 + (lunge ? 0.9 : 0)) + hand.swing * 0.9;   // the sword or wand swings with his arm as he walks
    fdir = flipNow;   // (the sword or wand stays in the same hand when he turns around)
    var ca = Math.cos(a), sa = Math.sin(a), tx = hx, ty = hy;
    c.lineCap = 'round';
    if (war) {   // a real sword: steel blade, brass crossguard, leather grip
      var L = 74 * k; tx = hx + ca * L; ty = hy + sa * L;
      c.strokeStyle = '#4a2c16'; c.lineWidth = 6 * k; c.beginPath(); c.moveTo(hx - ca * 12 * k, hy - sa * 12 * k); c.lineTo(hx, hy); c.stroke();
      c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(hx - ca * 14 * k, hy - sa * 14 * k, 4 * k, 0, 7); c.fill();
      var bx = hx + ca * 6 * k, by = hy + sa * 6 * k, nx = -sa, ny = ca, bw2 = 4.5 * k;
      var bg = c.createLinearGradient(bx + nx * bw2, by + ny * bw2, bx - nx * bw2, by - ny * bw2); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.5, '#c3ccd5'); bg.addColorStop(1, '#6f7a86');
      c.fillStyle = bg; c.beginPath(); c.moveTo(bx + nx * bw2, by + ny * bw2); c.lineTo(tx - ca * 10 * k + nx * bw2, ty - sa * 10 * k + ny * bw2); c.lineTo(tx, ty); c.lineTo(tx - ca * 10 * k - nx * bw2, ty - sa * 10 * k - ny * bw2); c.lineTo(bx - nx * bw2, by - ny * bw2); c.closePath(); c.fill(); c.strokeStyle = '#3c444d'; c.lineWidth = 1; c.stroke();
      c.strokeStyle = '#d8b44a'; c.lineWidth = 4.5 * k; c.beginPath(); c.moveTo(bx + nx * 13 * k, by + ny * 13 * k); c.lineTo(bx - nx * 13 * k, by - ny * 13 * k); c.stroke();
      if (!prefs.reducedMotion) sparkle(c, tx - ca * 20 * k, ty - sa * 20 * k, 5 * k, 0.5 + 0.5 * Math.sin(t * 3));
    } else if (mage) {   // a wand: dark wood with a gold band and a glowing star
      var L2 = 52 * k; tx = hx + ca * L2; ty = hy + sa * L2;
      c.strokeStyle = '#2a160a'; c.lineWidth = 5 * k; c.beginPath(); c.moveTo(hx, hy); c.lineTo(tx, ty); c.stroke();
      c.strokeStyle = '#ffd54a'; c.lineWidth = 5.5 * k; c.beginPath(); c.moveTo(hx + ca * 10 * k, hy + sa * 10 * k); c.lineTo(hx + ca * 14 * k, hy + sa * 14 * k); c.stroke();
      var wg = c.createRadialGradient(tx, ty, 1, tx, ty, 26 * k); wg.addColorStop(0, 'rgba(255,240,150,.8)'); wg.addColorStop(1, 'rgba(255,240,150,0)'); c.fillStyle = wg; c.fillRect(tx - 30 * k, ty - 30 * k, 60 * k, 60 * k);
      c.save(); c.translate(tx, ty); c.rotate(prefs.reducedMotion ? 0 : t); c.fillStyle = '#ffe14a'; c.beginPath(); for (var i = 0; i < 10; i++) { var rr = (i % 2 ? 4 : 10) * k, an = i * Math.PI / 5; c.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); } c.closePath(); c.fill(); c.restore();
    }
    if ((war || mage) && S.fantasy.wear.weapon) for (var wg2 = 1; wg2 <= 4; wg2++) { var wu = wg2 / 5, wx2 = hx + (tx - hx) * wu, wy2 = hy + (ty - hy) * wu; if (S.fantasy.wear.weapon === 'rhinestone') gem(c, wx2, wy2, 3.4 * k, GEMS[wg2]); else { c.strokeStyle = 'rgba(235,245,255,.9)'; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(wx2 + sa * 4 * k, wy2 - ca * 4 * k); c.lineTo(wx2 - sa * 4 * k + ca * 4 * k, wy2 + ca * 4 * k + sa * 4 * k); c.stroke(); } }   // what's glued or wrapped on
    // a light in his other hand, pulled out in the dark rooms: the lantern swinging from its handle, or the flashlight pointing ahead
    if (R && R.dark) {
      var oh = kreosHand(x, y, k, fdir, t, walkPh, -fdir), lhx = oh.x, lhy = oh.y;
      if (role === 'explorer' && !S.gear.lantern) { lhx = hand.x; lhy = hand.y; }   // nothing else to hold: the flashlight goes in his good hand
      if (S.gear.lantern) {
        var sw = prefs.reducedMotion ? 0 : Math.sin(t * (walking ? 7 : 2)) * (walking ? 0.18 : 0.05), lx = lhx + Math.sin(sw) * 16 * k, ly = lhy + Math.cos(sw) * 16 * k;
        c.strokeStyle = '#2a2a2a'; c.lineWidth = 1.6 * k; c.beginPath(); c.moveTo(lhx, lhy); c.lineTo(lx, ly); c.stroke();
        c.save(); c.translate(lx, ly); c.rotate(sw); c.scale(k, k);
        c.fillStyle = '#3a3a3a'; c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.lineTo(5, -3); c.lineTo(-5, -3); c.closePath(); c.fill();
        c.fillStyle = '#ffd46b'; c.fillRect(-7, 0, 14, 18); c.fillStyle = '#fff6c8'; c.beginPath(); c.ellipse(0, 9, 3, 5, 0, 0, 7); c.fill();
        c.strokeStyle = '#3a3a3a'; c.lineWidth = 1.6; c.strokeRect(-7, 0, 14, 18); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 18); c.stroke(); c.fillStyle = '#3a3a3a'; c.fillRect(-9, 18, 18, 4);
        c.restore();
        LIGHT_AT = { x: lx, y: ly + 10 * k, lantern: true };
      } else if (S.gear.flashlight) {
        c.save(); c.translate(lhx, lhy); c.scale(k * fdir, k); c.rotate(0.12);
        c.fillStyle = '#d84a3a'; c.fillRect(-4, -4, 20, 8); c.fillStyle = '#9aa4ae'; c.fillRect(16, -6, 6, 12); c.fillStyle = '#fff8d0'; c.fillRect(21, -5, 2, 10);
        c.restore();
        LIGHT_AT = { x: lhx + 22 * k * fdir, y: lhy + 3 * k, dir: fdir };
      }
    }
    if (S.cave.guard) { c.save(); c.globalAlpha = 0.5; c.strokeStyle = mage ? '#9fe8ff' : '#ffffff'; c.lineWidth = 5; c.beginPath(); c.arc(x + 30 * fdir * k, y - 60 * k, 70 * k, fdir > 0 ? -1.2 : Math.PI - 1.2, fdir > 0 ? 1.2 : Math.PI + 1.2); c.stroke(); c.restore(); }
    return [tx, ty];
  }
  // the dark: a lantern is a warm circle of light around Kreos that moves with him; a flashlight a narrow beam the way he faces
  var DARK = document.createElement('canvas');
  function caveDark(c, R, t) {
    if (!R.dark) return;
    var s = cv.width / W; if (DARK.width !== cv.width || DARK.height !== cv.height) { DARK.width = cv.width; DARK.height = cv.height; }
    var d = DARK.getContext('2d'); d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, DARK.width, DARK.height); d.fillStyle = 'rgba(4,3,8,.96)'; d.fillRect(0, 0, DARK.width, DARK.height);
    d.setTransform(s, 0, 0, s, 0, 0); d.globalCompositeOperation = 'destination-out';
    var L = LIGHT_AT || { x: HK.x, y: HK.y - 50, dir: HK.dir || 1 }, fl = prefs.reducedMotion ? 1 : 1 + 0.03 * Math.sin(t * 9) + 0.02 * Math.sin(t * 23), g, RA = Math.max(105, 200 - 24 * M.darkness(S)) * fl;   // the deeper, the less the lantern can do
    if (S.gear.lantern) { g = d.createRadialGradient(L.x, L.y, 30, L.x, L.y, RA); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(L.x - RA, L.y - RA, RA * 2, RA * 2); }
    else if (S.gear.flashlight) {
      g = d.createRadialGradient(HK.x, HK.y - 45, 10, HK.x, HK.y - 45, 80); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(HK.x - 80, HK.y - 125, 160, 160);
      var fd = L.dir || 1, len = Math.max(330, 600 - 60 * M.darkness(S)), sp = 0.2, bg = d.createRadialGradient(L.x, L.y, 0, L.x, L.y, len); bg.addColorStop(0, 'rgba(0,0,0,1)'); bg.addColorStop(0.75, 'rgba(0,0,0,.85)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = bg; d.beginPath(); d.moveTo(L.x, L.y - 3); d.lineTo(L.x + fd * len, L.y - len * sp); d.lineTo(L.x + fd * len, L.y + len * sp); d.lineTo(L.x, L.y + 3); d.closePath(); d.fill();
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(DARK, 0, 0); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    if (S.gear.lantern) { var lg = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, RA); lg.addColorStop(0, 'rgba(255,190,90,.3)'); lg.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = lg; c.fillRect(L.x - RA, L.y - RA, RA * 2, RA * 2); }
    else if (S.gear.flashlight) { var fd2 = L.dir || 1, lg2 = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, 520); lg2.addColorStop(0, 'rgba(255,250,210,.22)'); lg2.addColorStop(1, 'rgba(255,250,210,0)'); c.fillStyle = lg2; c.beginPath(); c.moveTo(L.x, L.y - 3); c.lineTo(L.x + fd2 * 560, L.y - 112); c.lineTo(L.x + fd2 * 560, L.y + 112); c.lineTo(L.x, L.y + 3); c.closePath(); c.fill(); }
    c.restore();
  }
  // the cave map in the lower right corner: rooms Kreos has seen (and, with the flashlight, the rooms next door)
  function caveMini(c) {
    var Mp = M.caveMap(S.cave.seed), cs = 18, x0 = W - 18 - M.CAVE.cols * cs, y0 = H - 18 - M.CAVE.rows * cs;   // lower right
    c.save(); c.fillStyle = 'rgba(30,20,10,.75)'; c.strokeStyle = '#c9a170'; c.lineWidth = 2; c.beginPath(); c.rect(x0 - 8, y0 - 8, M.CAVE.cols * cs + 16, M.CAVE.rows * cs + 16); c.fill(); c.stroke();
    Mp.rooms.forEach(function (R) {
      if (!M.caveKnown(S, R.id)) return; var x = x0 + R.x * cs, y = y0 + R.y * cs;
      c.strokeStyle = 'rgba(201,161,112,.8)'; c.lineWidth = 3; ['e', 's'].forEach(function (d) { if (R.doors[d] !== undefined && M.caveKnown(S, R.doors[d])) { c.beginPath(); c.moveTo(x + cs / 2, y + cs / 2); c.lineTo(x + cs / 2 + (d === 'e' ? cs : 0), y + cs / 2 + (d === 's' ? cs : 0)); c.stroke(); } });
    });
    Mp.rooms.forEach(function (R) {
      if (!M.caveKnown(S, R.id)) return; var x = x0 + R.x * cs, y = y0 + R.y * cs;
      c.fillStyle = R.id === S.cave.at ? '#8c52ff' : R.dark ? '#5a4632' : '#b8956a'; c.fillRect(x + 3, y + 3, cs - 6, cs - 6);
      if (S.cave.role === 'explorer') { /* nothing make-believe to mark */ }
      else if (R.foe && !S.cave.beaten[R.id]) { c.fillStyle = '#ff4fa3'; c.beginPath(); c.arc(x + cs / 2, y + cs / 2, 3, 0, 7); c.fill(); }
      else if (R.chest && !S.cave.chest) { c.fillStyle = '#ffd23f'; c.fillRect(x + 6, y + 6, cs - 12, cs - 12); }
    });
    c.restore();
  }
  // Kreos's companion trots along behind him; summoned, it leaps at the creature and back
  var PALF = { x: 0, y: 0, room: -1 };
  function palFollow(c, P, t, e, f, back) {
    var dir = HK.dir || 1, tx = HK.x - 78 * (f ? 1 : dir), ty = HK.y - 14, R = M.caveRoom(S);
    if (PALF.room !== (R && R.id)) { PALF.x = tx; PALF.y = ty; PALF.room = R && R.id; }
    if (back) { PALF.x += (tx - PALF.x) * 0.08; PALF.y += (ty - PALF.y) * 0.08; return; }   // move once a frame, draw once (in front)
    var x = PALF.x, y = PALF.y, k = (P.kind === 'wyrm' ? 0.26 : 0.4) * (0.8 + 0.3 * Math.max(0, Math.min(1, (y - 300) / 240)));
    if (CFX.move === 'summon' && e < 1 && !prefs.reducedMotion) { var u = Math.sin(Math.min(1, e / 1) * Math.PI); x += (CFOE[0] - 90 - x) * u; y += (CFOE[1] + 10 - y) * u - Math.sin(u * Math.PI) * 60; k *= 1 + u * 0.5;
      for (var i = 0; i < 10; i++) sparkle(c, x + Math.cos(i * 0.63 + e * 6) * 50 * u, y - 40 + Math.sin(i * 0.63 + e * 6) * 40 * u, 7, u); }
    drawCreature(c, P.kind, x, y, t + 1.3, k, -1, 1, P.parts);
  }
  // the Sparkle Trader: a bedazzled cardboard stall with a striped awning and a gem-covered puppet keeper
  function traderStall(c, t) {
    var x = TRADER[0], y = TRADER[1], r = rng(77);
    c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y + 8, 104, 14, 0, 0, 7); c.fill();
    var keeper = new Path2D(); keeper.arc(x + 10, y - 96, 22, 0, 7); cutout(c, keeper, 'rgba(120,200,255,.3)');   // the keeper peeks over the counter
    c.fillStyle = '#2b1a0e'; c.beginPath(); c.arc(x + 2, y - 100, 3.5, 0, 7); c.arc(x + 18, y - 100, 3.5, 0, 7); c.fill(); c.strokeStyle = '#2b1a0e'; c.lineWidth = 2; c.beginPath(); c.arc(x + 10, y - 92, 7, 0.2, Math.PI - 0.2); c.stroke();
    var hat = new Path2D(); hat.rect(x - 4, y - 142, 28, 26); hat.rect(x - 12, y - 118, 44, 6); cutout(c, hat, 'rgba(120,40,160,.45)'); gem(c, x + 10, y - 130, 5, GEMS[0]);
    [-1, 1].forEach(function (sd) { var post = new Path2D(); post.rect(x + sd * 88 - 5, y - 150, 10, 150); cutout(c, post); });
    var counter = new Path2D(); counter.rect(x - 96, y - 62, 192, 62); cutout(c, counter, 'rgba(255,170,220,.18)');
    for (var i = 0; i < 6; i++) { var aw = new Path2D(); aw.moveTo(x - 100 + i * 33.3, y - 150); aw.lineTo(x - 100 + (i + 1) * 33.3, y - 150); aw.lineTo(x - 100 + (i + 1) * 33.3, y - 172); aw.lineTo(x - 100 + i * 33.3, y - 172); aw.closePath(); cutout(c, aw, i % 2 ? 'rgba(255,79,163,.45)' : 'rgba(255,240,200,.35)');
      c.fillStyle = i % 2 ? '#ff4fa3' : '#fff2c8'; c.beginPath(); c.arc(x - 100 + (i + 0.5) * 33.3, y - 150, 16.6, 0, Math.PI); c.fill(); }
    c.fillStyle = '#fff6dd'; c.fillRect(x - 70, y - 50, 140, 20); c.strokeStyle = '#6e4a26'; c.lineWidth = 2; c.strokeRect(x - 70, y - 50, 140, 20);
    c.fillStyle = '#5a2a6e'; c.font = '900 13px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SPARKLE TRADER', x, y - 39.5);
    [[-70, -66, 3], [-40, -70, 5], [-12, -66, 1], [44, -68, 2], [70, -66, 4]].forEach(function (g) { gem(c, x + g[0], y + g[1], 6, GEMS[g[2]]); });   // wares on the counter
    c.fillStyle = 'rgba(255,120,200,.85)'; c.beginPath(); c.arc(x + 20, y - 72, 7, 0, 7); c.fill(); c.fillStyle = '#6e4a26'; c.fillRect(x + 17, y - 84, 6, 6);   // a fizzy potion
    for (var j = 0; j < 8; j++) gem(c, x - 88 + j * 25, y - 10 + (j % 2) * 4, 3.5, GEMS[(j + 2) % 6]);
    for (var sp = 0; sp < 4; sp++) { var ph = prefs.reducedMotion ? 0.5 : (t * 0.7 + sp * 0.29) % 1; sparkle(c, x - 90 + r() * 180, y - 170 + r() * 110, 6, Math.sin(ph * Math.PI)); }
    c.restore();
  }
  // make-believe magic in the air: glowing motes drifting up
  function caveMotes(c, t) {
    if (prefs.reducedMotion || S.cave.role === 'explorer') return;
    for (var i = 0; i < 16; i++) { var px = (i * 97 + 30) % 760 + 20, py = 540 - ((t * 16 + i * 53) % 440); sparkle(c, px + Math.sin(t * 0.8 + i) * 14, py, 2.5 + (i % 3), 0.35 + 0.35 * Math.sin(t * 2 + i)); }
  }
  function caveScene(c, t, nowS) {
    var s = cv.width / W, R = M.caveRoom(S), real = S.cave.role === 'explorer'; LIGHTS = []; GLOWS = [];
    if (!R) return;
    if (!isNight(S.time || 0) || S.cave.dream) caveScene.camp = false;
    else if (!SLEEP.start) {
      if (S.gear.sleepingbag) { if (!caveScene.camp) { caveScene.camp = true; HK.x = 330; HK.y = 440; HK.path = []; HK.phase = 'idle'; HK.free = false; toast('Bedtime! Kreos rolled out his sleeping bag and camped in the cave.'); goToSleep(); } }
      else {   // it's getting late: Kreos comes out of the cave, then heads home from the woods (a sleeping bag lets him camp instead)
        var lv = M.act(S, 'leaveCave'); if (lv.ok) { toast('It’s getting late, so Kreos came out of the cave. With a sleeping bag he could camp in there.'); tab = tabsAt()[0]; save(); render('tab-' + tab); return; }
      }
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('cave-' + S.cave.seed + '-' + R.id + (real ? '-real' : FLAT ? '-rpg' : '-magic'), caveBack), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    caveExits(R).forEach(function (d) { caveDoor(c, d, R); }); 
    var f = M.caveFoe(S), e = nowS - CFX.at;
    if (R.chest && !real) { c.save(); c.translate(f ? 650 : CFOE[0], f ? 300 : CFOE[1] + 30); c.scale(f ? 1.1 : 1.6, f ? 1.1 : 1.6); tinChest(c, 0, 0); if (S.cave.chest) { c.fillStyle = 'rgba(30,20,10,.85)'; c.fillRect(-32, -36, 64, 8); } c.restore(); }
    if (battleOn() && HK.phase === 'idle' && Math.hypot(HK.x - CKREOS[0], HK.y - CKREOS[1]) > 50) { HK.x = CKREOS[0]; HK.y = CKREOS[1]; HK.dir = 1; }   // in a battle everyone has a place
    if (!SLEEP.start) { hkStep(); keyWalk(); }
    if (traderHere()) traderStall(c, t);
    var pal = !real && M.buddy(S) && !SLEEP.start ? M.buddy(S) : null; if (pal) palFollow(c, pal, t, e, f, true);
    // Kreos and the creature, the one farther back drawn first
    var fx = CFOE[0] + (f === 'wyrm' ? 40 : 0), foe = function () { drawCreature(c, f, fx, CFOE[1], t, f === 'wyrm' ? 0.9 : 1, CFX.foe === f && CFX.dealt > 0 ? e : -1, 1); };
    if (f && HK.y >= CFOE[1]) foe();
    var tip = caveKreos(c, t, nowS);
    if (f && HK.y < CFOE[1]) foe();
    if (pal) palFollow(c, pal, t, e, f, false);
    if (!f && CFX.won && e < 1.4) { drawCreature(c, CFX.won, CFOE[0], CFOE[1] - e * 30, t, 1 + e * 0.2, -1, Math.max(0, 1 - e / 1.2)); for (var i = 0; i < 24; i++) { var a = i / 24 * 6.28, d2 = e * 160; sparkle(c, CFOE[0] + Math.cos(a) * d2, CFOE[1] - 60 + Math.sin(a) * d2 * 0.7, 8, Math.max(0, 1 - e / 1.4)); gem(c, CFOE[0] + Math.cos(a + 0.2) * d2 * 0.8, CFOE[1] - 60 + Math.sin(a + 0.2) * d2 * 0.5, 3, GEMS[i % 6]); } }
    if (CFX.move === 'attack' && e < 0.8 && S.cave.role === 'magician' && !prefs.reducedMotion) { var u = Math.min(1, e / 0.35); for (var j = 0; j < 6; j++) sparkle(c, tip[0] + (CFOE[0] - tip[0]) * u + Math.sin(j * 2 + e * 20) * 10, tip[1] + (CFOE[1] - 70 - tip[1]) * u + Math.cos(j * 3) * 10, 10 - j, 1 - e / 0.8); }
    strikeFx(c, e); var fl = CFX.struck > 0 ? e - STRIKE.at - STRIKE.len * 0.5 : e; if (CFX.took > 0 && fl > 0 && fl < 0.5) { c.fillStyle = 'rgba(255,60,90,' + (0.3 * (1 - fl / 0.5)).toFixed(2) + ')'; c.fillRect(0, 0, W, H); }
    caveDark(c, R, t);
    if (f && R.dark) { drawCreature(c, f, fx, CFOE[1], t, f === 'wyrm' ? 0.9 : 1, CFX.foe === f && CFX.dealt > 0 ? e : -1, 0.2); }   // just a shape in the gloom, with its gems catching the light
    if (M.eggHere(S)) { var ex = EGGCAVE, gw = prefs.reducedMotion ? 0.8 : 0.7 + 0.3 * Math.sin(t * 1.6), gl = c.createRadialGradient(ex[0], ex[1] - 26, 4, ex[0], ex[1] - 26, 95); gl.addColorStop(0, 'rgba(140,255,215,' + (0.5 * gw).toFixed(2) + ')'); gl.addColorStop(1, 'rgba(140,255,215,0)'); c.fillStyle = gl; c.fillRect(ex[0] - 95, ex[1] - 121, 190, 190); }   // it glows, even in the dark and under the Wyrm
    if (M.eggHere(S) && !f) { c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(ex[0], ex[1] + 2, 44, 12, 0, 0, 7); c.fill(); for (var el = 0; el < 14; el++) { c.save(); c.translate(ex[0] - 34 + el * 5.2, ex[1] - 2 + (el % 3) * 3); c.rotate(-0.5 + (el * 37 % 10) / 10); c.fillStyle = ['#a8743a', '#c8924a', '#8a5a2a'][el % 3]; c.beginPath(); c.ellipse(0, 0, 12, 4.5, 0, 0, 7); c.fill(); c.restore(); } dragonEgg(c, ex[0], ex[1], t); }   // in its nest, by the chest
    lootDraw(c, t, nowS);
    caveMotes(c, t);
    if (!battleOn()) caveMini(c); else post(c, function (c) { battleUI(c, t, nowS); });
    if (!real) heartsHud(c, nowS);
    hitWords(c, nowS);
  }
  // a creature winding up for its big move, or dizzy after one that was blocked
  function windWarn(c, t) {
    var f = M.caveFoe(S), w = S.cave.wind, d = S.cave.dizzy; if (!f || (!w && !d) || OVER) return;
    post(c, function (c) {
      var b = prefs.reducedMotion ? 0 : Math.abs(Math.sin(t * 6)) * 6, x = CFOE[0] + (M.CREATURES[f].boss ? 20 : 0), y = Math.max(112, CFOE[1] - (M.CREATURES[f].boss || M.CREATURES[f].tough ? 200 : 150)) - b, s = w ? 'Big move coming! Guard!' : 'Dizzy! Hit it now!';
      c.save(); c.font = '900 ' + (FLAT ? 25 : 20) + 'px ' + gameFont(); var wd = c.measureText(s).width / 2 + 16; x = Math.min(W - wd - 8, x); c.fillStyle = w ? '#c2282e' : '#2f8a4a'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); if (c.roundRect) c.roundRect(x - wd, y - 19, wd * 2, 38, 8); else c.rect(x - wd, y - 19, wd * 2, 38); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y + 1);
      if (d && !prefs.reducedMotion) for (var i = 0; i < 4; i++) sparkle(c, CFOE[0] + Math.cos(t * 4 + i * 1.57) * 44, y + 46 + Math.sin(t * 4 + i * 1.57) * 10, 11, 1); c.restore();
    });
  }
  function hitWords(c, nowS) {
    windWarn(c, nowS);
    var e = nowS - CFX.at;
    if (e < 1.1 && e >= 0 && (CFX.missed || CFX.dealt > 0 || CFX.won) && CFX.move !== 'guard' && CFX.move !== 'run') post(c, function (c) {   // how it went, over the creature
      c.save(); c.globalAlpha = Math.min(1, (1.1 - e) / 0.4); c.font = '900 ' + (FLAT ? 36 : 26) + 'px ' + gameFont(); c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = 'rgba(20,8,40,.9)';
      var said = CFX.missed ? 'Miss!' : '−' + CFX.dealt, sy = CFOE[1] - 150 - (prefs.reducedMotion ? 0 : e * 34); c.strokeText(said, CFOE[0], sy); c.fillStyle = CFX.missed ? '#b9c6e8' : '#ffd95a'; c.fillText(said, CFOE[0], sy); c.restore();
    });
  }

  // ---------- the Imagination Realm's own look: an old-school role-playing game ----------
  // Only in the egg's dream. The scene is drawn as usual, then shrunk to 320 by 224 with few colours and blown up
  // again with hard edges (pixelate). Words and windows go on top afterwards (POST), so they stay sharp. With FLAT on,
  // cut-outs are painted in plain shades instead of cardboard. The town and the dungeon have their own pixel tiles.
  var FLAT = false, POST = [], LORES = document.createElement('canvas'), PX = 2.5, PIX = '"Jersey 15", "Avenir Next", system-ui, sans-serif';
  LORES.width = 320; LORES.height = 224;
  function RPG() { return !!S && !!S.cave && S.cave.dream === true && placeOf() === 'village' && !!S.realm; }
  function post(c, fn) { if (FLAT) POST.push(fn); else fn(c); }
  function gameFont() { return FLAT ? PIX : '"Avenir Next", Montserrat, system-ui, sans-serif'; }
  function heroK(y) { return !HEROPIC && placeOf() === 'village' && !RW.fight ? 0.55 : 0.8 + 0.3 * Math.max(0, Math.min(1, (y - 300) / 240)); }   // small in the town, big in the dungeon
  // The realm is drawn small from the start (LOW, two dots for every big pixel), never at full size and never read
  // back, so it's quick on any screen. Then it's halved and blown up with hard edges.
  var LOW = document.createElement('canvas'); LOW.width = 640; LOW.height = 448;
  function pixelate(c, coarse) {
    var w = Math.max(20, Math.round(320 / coarse)), h = Math.round(w * 0.7), l = LORES.getContext('2d');
    l.imageSmoothingEnabled = true; l.drawImage(LOW, 0, 0, 640, 448, 0, 0, w, h);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(LORES, 0, 0, w, h, 0, 0, cv.width, cv.height); c.imageSmoothingEnabled = true; c.restore();
    var s = cv.width / W; c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round'; POST.splice(0).forEach(function (f) { f(c); });
  }
  // little helpers: rectangles and lumps in big pixels
  function pr(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function plump(c, col, x, y, w, h) { pr(c, col, x + 3, y, w - 6, h); pr(c, col, x + 1, y + 1, w - 2, h - 2); pr(c, col, x, y + 3, w, h - 6); }
  function pTree(c, x, y, pink) {   // x, y: the foot of the trunk
    var A = pink ? ['#7a2a6a', '#c04a92', '#f07ab8', '#ffc0dc'] : ['#0e3a4a', '#16685f', '#2a9a72', '#7ad88a'];
    c.fillStyle = 'rgba(14,20,60,.4)'; c.fillRect(x - 9, y - 2, 19, 4); pr(c, '#3a2030', x - 3, y - 7, 6, 8); pr(c, '#8a5434', x - 2, y - 7, 3, 7);
    plump(c, A[0], x - 11, y - 27, 22, 22); plump(c, A[1], x - 10, y - 26, 20, 19); plump(c, A[2], x - 9, y - 25, 14, 12); pr(c, A[3], x - 6, y - 23, 4, 2); pr(c, A[3], x, y - 21, 3, 2); pr(c, A[3], x - 7, y - 18, 2, 2); pr(c, A[0], x + 2, y - 12, 4, 2); pr(c, A[0], x - 5, y - 10, 4, 2);
  }
  function pHouse(c, x, y, w, roof, wall, icon) {   // x, y: bottom left of the front wall
    var R = { blue: ['#1c2f86', '#2f55c8', '#6a94f2'], red: ['#7a1c34', '#c23a44', '#f27a6a'], green: ['#14564a', '#1f8a68', '#62cc94'], purple: ['#43207c', '#7038b8', '#a878ea'] }[roof], h = 28, i, j;
    c.fillStyle = 'rgba(14,20,60,.4)'; c.fillRect(x + 3, y - 2, w + 4, 5);
    pr(c, '#1a1230', x - 1, y - h - 1, w + 2, h + 2); pr(c, wall, x, y - h, w, h); pr(c, 'rgba(60,30,60,.22)', x, y - h, w, 5); for (i = 0; i < 4; i++) pr(c, '#7a4a34', x + Math.round(i * (w - 3) / 3), y - h, 3, h); pr(c, '#7a4a34', x, y - 3, w, 3);
    for (j = 0; j < 10; j++) { var ry = y - h - 38 + j * 4, ins = Math.max(0, 8 - j * 2) - 4; pr(c, '#1a1230', x + ins - 1, ry - 1, w - ins * 2 + 2, 5); pr(c, j % 2 ? R[1] : R[0], x + ins, ry, w - ins * 2, 4); for (i = 0; i < w - ins * 2 - 2; i += 8) pr(c, R[2], x + ins + i + (j % 2 ? 4 : 0), ry, 3, 1); }
    pr(c, '#1a1230', x + w / 2 - 8, y - 22, 16, 22); pr(c, '#8a4a2a', x + w / 2 - 6, y - 20, 12, 20); pr(c, '#b8703a', x + w / 2 - 5, y - 19, 4, 18); pr(c, '#ffd23f', x + w / 2 + 3, y - 10, 2, 2);
    [x + 8, x + w - 20].forEach(function (wx) { pr(c, '#1a1230', wx, y - 21, 12, 11); pr(c, '#ffe38a', wx + 1, y - 20, 10, 9); pr(c, '#fff8d8', wx + 2, y - 19, 3, 3); pr(c, '#7a4a34', wx + 5, y - 20, 2, 9); pr(c, '#7a4a34', wx + 1, y - 16, 10, 1); });
    if (icon) { var sx = x + w / 2 - 10, sy = y - 43; pr(c, '#1a1230', sx - 1, sy - 1, 22, 18); pr(c, '#f4e4b8', sx, sy, 20, 16); pr(c, '#c8a868', sx, sy + 14, 20, 2);
      if (icon === 'potion') { pr(c, '#7a4a34', sx + 8, sy + 2, 4, 2); pr(c, '#d83a8a', sx + 8, sy + 4, 4, 3); pr(c, '#d83a8a', sx + 6, sy + 7, 8, 6); pr(c, '#ffb0d8', sx + 7, sy + 8, 2, 3); }
      else { pr(c, '#5a6a8a', sx + 9, sy + 1, 3, 9); pr(c, '#dce6f4', sx + 9, sy + 1, 2, 8); pr(c, '#d8a020', sx + 6, sy + 9, 9, 2); pr(c, '#7a4a34', sx + 9, sy + 11, 3, 3); } }
  }
  // ---------- the Imagination Realm: a big scrolling world (design section "The realm") ----------
  // M.realmMap makes the maps; here Kreos walks them, a camera follows, creatures wander and chase, and the pixel art
  // is drawn. A tile is 16 big pixels, TL units on the 800 by 560 scene. The ground is painted once in chunks of
  // 20 by 14 tiles; trees, houses and people are sprites, sorted by how far down the screen they stand.
  var TL = 40, RW = { key: null, x: 0, y: 0, foes: [], people: [], path: [], then: null, say: null, grace: 0, hot: null, chunks: {}, mapImg: null, map: false, got: null, fade: -99, last: 0, moved: false, near: null, name: '', banner: -99, fight: false, saved: 0 };
  var FOLKS = {
    0: [['Button', 7, 10.7, '#e0a020', '#2f6fd8', ['Welcome to Foldover! The roads lead to two more villages, a castle and a cave.', 'Roads are quick, hills are slow. Keep to the road if something’s chasing you!', 'Every creature you beat makes you stronger. Tap yourself to see how you’re doing.'], ['Kreos! Everyone in Foldover is talking about you. All five treasures!', 'The roads feel safer already. Well, mostly. Creatures will be creatures.', 'Did you hear? Knights are coming to visit the ruler someday.']],
      ['Ribbon', 21.2, 10.7, '#7a3ab8', '#d84a6a', ['The ruler of this land lives in a great castle in the mountains.', 'If the ruler likes you, you’ll get places marked on your map.', 'Three pieces of one creature make a companion. The Sparkle Trader has the glue.'], ['The ruler wrote your name on the castle wall, in very small, very neat letters.', 'Peace will reign, they say. I’m going to plant a garden.']],
      ['Snip', 11.2, 14.6, '#c2502a', '#3a9a5a', ['I saw a door in the rocks with a star on it! It wouldn’t budge.', 'My friend says there are FIVE of those doors.', 'I bet there’s treasure behind them. I bet it’s the best treasure ever!'], ['You opened ALL FIVE star doors? I knew it was the best treasure ever!', 'When I grow up, I’m going to be a hero just like you.']]],
    1: [['Dusty', 8.4, 9.7, '#8a5a2a', '#c87a2a', ['Tapewell, the driest village there is. Good thing about the well!', 'Prickly Cutouts hate magic. Swords just bounce between the prickles.', 'Out in the dunes there’s a sealed door. The wind hums through the keyhole.'], ['Even the wind sounds happier in Tapewell now.', 'You opened the door in the dunes! What was the humming? No, don’t tell me. I like a mystery.']], ['Sandy', 14.6, 8.7, '#f0d070', '#3aa0a0', ['The Sparkle Trader’s cousin runs the shop here. Same prices, same sparkle.', 'The cave has two levels. The lower one is so dark that swings go wide.'], ['The Sparkle Trader’s cousin made a statue of you, covered in glitter. It’s a little lumpy.', 'Same prices, same sparkle, and a whole lot more peace.']]],
    2: [['Clover', 8.4, 9.7, '#3a7a3a', '#e0c040', ['Strawton! Best straws in the land.', 'A spring in the wild fills up your hearts. Look for the sparkle.', 'The dragon at the bottom of the cave hits hard. Guard when you’re low!'], ['Strawton is making you a crown of straws! It’s nearly finished. Nearly.', 'The dragon at the bottom of the cave is still grumpy that the key is gone.']], ['Bale', 14.6, 8.7, '#d8a848', '#7a4ab8', ['Our Gear Maker makes the same fine gear as in Foldover.', 'Chests in the wild only open once. Happy hunting!'], ['Our Gear Maker says that gear has been to every corner of the land.', 'Peace and quiet. I could get used to this.']]],
    castle: [['Guard Inch', 11.4, 6.6, '#b8c0d0', '#8a2a3a', ['Stand up straight! You’re in the presence of the ruler.'], ['Hero of the realm! Stand up straight… oh, you already are.']], ['Guard Foot', 16.6, 6.6, '#b8c0d0', '#8a2a3a', ['I’m twelve times as tall as Inch. On a good day.'], ['Knights are coming to visit someday. I’ve been practicing my bow.']]]
  };
  function rmap() { return M.realmHere(S); }
  function realmSay(p, lines) { RW.say = { p: p, lines: lines, i: 0, at: performance.now() / 1000 }; $('say').textContent = p.name + ': ' + lines.join(' '); }
  function allFive() { var R = S.realm; return !!R && [0, 1, 2, 3, 4].every(function (i) { return R.opened['prize' + i]; }); }
  function rulerLines() {
    var R = S.realm, all = allFive();
    // once the knights are home, it's all about the tower: go and find it, look at it, and then what lies ahead
    if (M.allKnightsHome(R) && R.looked) { var ahead = ['Past the meadow, the grass gives out. Those are the wastelands. Nothing grows there, and no village will be waiting. Pack plenty of potions.', 'Then comes the dark lake. An old causeway crosses it, but the middle has fallen in. You’ll have to find another way over.', 'The storm never leaves that tower. It goes round and round, as if it’s guarding something.', 'And that light at the top? Somebody is up there, Kreos. Somebody who holds the strings that took my knights.', 'I’ve measured every inch of this land, but never that tower. My diggers have opened an old passage at the realm’s eastern edge. It comes out in the wastelands. I’ve marked it on your map.' + (M.passageOpen(S) ? ' They’ll let you through.' : ' Nobody goes through without good armor, though. You still need ' + M.passageNeeds(S).join(', and ') + '.'), S.fantasy.kit.forged ? 'I see the blacksmith has been busy. That is armor fit for a battle like this. Every job you do at the forge makes it stronger still.' : 'You can’t go up there dressed like that, though. Go to the blacksmith in Foldover, by the well, and have a new armor forged for this battle.'].concat(S.fantasy.kit.forged ? [] : ['The blacksmith never forgets a good turn. The more you’ve helped at the forge, the stronger the armor will be.']);
      var inb = M.WASTE_ORDER.filter(function (k) { return M.played(R, k); }), num = ['no', 'one', 'two', 'three', 'four'];
      if (R.tower && inb.length) return [inb.length >= 3 ? 'I opened the window last night to measure the moon, and there was music on the wind. MUSIC, Kreos. I forgot to measure anything.' : inb.length === 2 ? 'I can hear it from up here on a quiet night, you know. Two of them, playing together. My throne is tapping its foot.' : { meadow: 'You say the meadow is green again? Because Sir Bram played a drum? Ha! I’ll need a new map. A much more colorful one.', dustflats: 'Rain, in the Dust Flats? Because Dame Sefa shook a tambourine? Ha! I’ll need a new map. And an umbrella.', stumpwood: 'Leaves, in Stumpwood? Because Sir Rowan finished a tune? Ha! I’ll need a new map. And a new name for Stumpwood.', threadbare: 'A whole village, in color? Because Sir Hale blew a horn? Ha! I’ll need a new map. And that village will need a new name.' }[inb[0]], (inb.length === 1 ? 'One part of the band is playing. ' : ['', '', 'Two', 'Three', 'Four'][inb.length] + ' parts of the band are playing. ') + num[5 - inb.length].charAt(0).toUpperCase() + num[5 - inb.length].slice(1) + ' more, and that door will hear you.', bandNext(R) ? 'Take ' + bandNext(R).who + ' to the ' + bandNext(R).tool + ' in ' + bandNext(R).where + ' next.' : 'The other instruments are still lying out there, Kreos. Their turn is coming.'];
      if (R.tower) return ['Music? In the tower? Somebody all alone up there, playing the same sad song…', 'I had measured everything about those strings, except what they were for. Lute strings! Of course.', 'Then it isn’t a villain we’re looking for, Kreos. It’s a musician.', 'And that door, with five silent strings across it… A door like that doesn’t want a key. It wants a band.', 'You’ve seen instruments lying about out there. Five of them. And I have five knights. I’m a ruler, Kreos. I can count.', 'Take Sir Bram to the cracked drum in the Faded Meadow. Start there.'];
      return R.told ? ['Ready to hear it again? Good. A careful hero measures twice.'].concat(ahead) : ['You’ve seen it. I can tell by your face. The tower is real, then.', 'Come closer, Kreos. Here is what lies ahead.'].concat(ahead); }
    if (M.allKnightsHome(R) && R.crossed) return ['You found the way across the mountains! Nobody has done that since the dwarves.', 'There’s an old telescope on the far side. Look through it, then come and tell me what you see.'];
    if (M.allKnightsHome(R)) return ['All five Star Knights, home at last! This hall hasn’t been so loud in years.', 'They all tell the same story: a mask, the strings, and a tower far beyond the mountains.', 'My workers have cleared the old pass, at the end of a snowy valley. I’ve marked it on your map.', 'Take the knights with you, Kreos. Go over the mountains or under them, and find that tower.'];
    if (R.kfreed && R.kfreed.length && !M.allKnightsHome(R)) return ['Every knight who comes home brings news. Free them all, Kreos!', 'I’ve sent workers to clear the old pass in the mountains. The Star Knights will need it.'];
    if (all) return ['Thank you, Kreos. All five treasures are safe, and peace will reign.', 'Come back later, when the knights visit.']; if (R.key && R.royal > 1) return ['Go on! Behind every star door is a whole dungeon, and something big in charge of it. They’re all on your map.', 'Each one is full of creatures from the land around it. Pack potions!'];
    if (R.key) return ['The Magic Key! You did it!', 'Let me measure this out on your map… one, two, three, four, five. There! Every star door in the land.'];
    if (R.royal) return ['The key is at the bottom of the cave, under a very large dragon.', 'Visit the Gear Maker first. You’ll be glad you did.'];
    return ['Welcome, brave ' + S.cave.role + '! I am Inchworth, the ruler. I know every inch of this land.', 'Long ago, five treasures were sealed behind star doors, and the one key was lost at the bottom of the cave.', 'A dragon sleeps on it. I’ve marked the cave on your map. Good luck!'];
  }
  function peopleHere() {
    // once all five treasures are found, everyone has something new to say (q[6])
    var m = rmap(), out = [], add = function (q, x, y, more) { var p = { name: q[0], x: x, y: y, hair: q[3], coat: q[4], says: allFive() && q[6] ? q[6] : q[5], n: 0 }; Object.keys(more || {}).forEach(function (k) { p[k] = more[k]; }); out.push(p); };
    if (S.realm.map === 'castle') { FOLKS.castle.forEach(function (q) { add(q, q[1], q[2], { guard: true }); });
      // the Star Knights who have come home, one at a time, each in a place of their own along the hall
      var team = M.partyOf(S), allIn = M.allKnightsHome(S.realm), home = [0, 1, 2, 3, 4].filter(function (n) { return M.knightHome(S.realm, n) && team.indexOf(n) < 0 && !M.inBand(S.realm, n); });
      home.forEach(function (n) { var at = [[9.6, 9.4], [18.4, 9.4], [9.6, 13.4], [18.4, 13.4], [11, 17.4]][n], more = home.length >= 5 ? 'All five Star Knights are home. When you’re ready, we ride for that tower.' : home.length + ' of us home. ' + (5 - home.length) + ' still out there, or on the way.';
        add([M.KNIGHT_NAMES[n], 0, 0, KNIGHT_LINES[n].hair, '#5a4a8a', allIn ? ['Ready when you are, Kreos. ' + M.KNIGHT_HELP[n].say, 'Want me along? Pick your team under “Star Knights” in Kreos’s panel. You can take all of us, some, or none.'] : [CASTLE_LINES[n]].concat(KNIGHT_LINES[n].lines, [more])], at[0], at[1], { bare: true, talk: true }); }); out.push({ name: 'Inchworth', x: 14, y: 5.1, ruler: true, hair: '#f4f0ff', coat: '#6a2ab0', n: 0 }); return out; }
    // under each star door, a knights' path: the robed figure by the secret stair, and the knight in the hall once free
    var vm = M.vaultOf(S.realm.map), pm = M.pathOf(S.realm.map), pn = +S.realm.map[1], freed = [0, 1, 2, 3, 4].filter(function (n) { return S.realm.beaten['k' + n + 'knight']; }).length;
    if (vm) { var st = m.things.filter(function (q) { return q.type === 'stair'; })[0], kf = S.realm.beaten['k' + pn + 'knight']; if (st) add(['Robed Figure', 0, 0, '#3a2a5a', '#4a3a7a', kf ? ['You freed the knight below! The strings went all the way up into the dark…', freed >= 5 ? 'All five Star Knights are free. Now we find out who was pulling the strings.' : 'Someone, somewhere, was pulling them. ' + (5 - freed) + ' more knight' + (5 - freed === 1 ? '' : 's') + ' to go.'] : [pn ? 'We meet again. Over here, by the wall.' : 'Psst. Over here, by the roots.', 'There’s a secret stair here. It goes down to the knights’ path, in the dungeon below.', 'A knight stands guard down there. Something from outside has taken control of that knight. Be careful.']], st.x - 1.2, st.y + 2.2, { robe: true, shout: kf ? null : 'Psst! Kreos! Over here!' }); return out; }
    if (pm) { if (S.realm.beaten[S.realm.map + 'knight'] && !M.knightHome(S.realm, pn)) { var kb = m.foes.filter(function (f) { return f.boss; })[0], KL = KNIGHT_LINES[pn], end = freed >= 5 ? 'That makes all five of us. I’ll rest, then meet the others at the castle.' : 'I’ll rest here a while, then head to the castle. Inchworth needs to hear about this.';
      add(['Freed Knight', 0, 0, KL.hair, '#5a4a8a', ['Thank you, Kreos. That mask moved me like a puppet. I couldn’t stop my own arms.'].concat(KL.lines, [end, 'Take what’s in the chest. It’s the least I can do.'])], kb.x + 1.6, kb.y, { bare: true, talk: true }); } return out; }
    if (S.realm.map === 'wastes') { var got5 = M.notesOf(S.realm), tw = S.realm.tower, near = function (x, y) { for (var d = 0; d < 5; d++) for (var i = 0; i < 8; i++) { var a = x + Math.cos(i * 0.785) * d, b = y + Math.sin(i * 0.785) * d; if (M.realmOpen(m, a, b) && M.realmOpen(m, a - 0.35, b) && M.realmOpen(m, a + 0.35, b)) return [a, b]; } return [x, y]; };
      if (M.played(S.realm, 'meadow')) { var st1 = m.things.filter(function (q) { return q.id === 'string_meadow'; })[0], b1 = near(st1.x + 2.4, st1.y + 1.6); add(['Sir Bram', 0, 0, KNIGHT_LINES[4].hair, '#5a4a8a', ['Boom, tap-tap, boom! Hear that? The bees came back. I think they like it.', 'Everybody in the meadow walks to the beat now. They don’t even know they’re doing it.', 'If you ever want it played another way, just say.']], b1[0], b1[1], { drum: true, band: 'meadow' });
        [['Poppy', -3.4, 3.6, '#c2502a', '#e8584a', ['We were asleep, I think. All of us. Then somebody started knocking on the dark.', 'Everything smells green! I’d forgotten green had a smell.']], ['Burdock', 4.6, 4.4, '#6a4a2a', '#3a7ab8', ['My feet are going all by themselves. Look! Look at them!', 'I used to grow sunflowers here. I’m going to do it again. Big ones.']], ['Tansy', -1.2, 6.2, '#e0a020', '#5aa070', ['It’s a good beat. It could use a tune on top, though, don’t you think?', M.played(S.realm, 'stumpwood') ? 'And there it is! A tune, from up in Stumpwood. My cousin must be dancing on the roof.' : 'My cousin lives in Stumpwood. It’s still so quiet up there.']]].forEach(function (q) { var a1 = near(st1.x + q[1], st1.y + q[2]); add(q, a1[0], a1[1]); }); }
      if (M.played(S.realm, 'stumpwood')) { var st2 = m.things.filter(function (q) { return q.id === 'string_stumpwood'; })[0], b2 = near(st2.x + 2.4, st2.y + 1.6); add(['Sir Rowan', 0, 0, KNIGHT_LINES[0].hair, '#5a4a8a', ['It doesn’t stop any more. Do you hear? It goes all the way round, and starts again.', 'A bird answered me this morning. Same tune. It had been practicing.', 'If you ever want it played another way, just say.']], b2[0], b2[1], { pipe: true, band: 'stumpwood' });
        [['Fern', -3.6, 3.8, '#3a7a3a', '#5cdc7a', ['I was a stump. No, really. I sat so still for so long, I think I was a stump.', 'Watch the trees when the high notes come. They stretch!']], ['Moss', 4.6, 4.4, '#6a5a3a', '#c87a2a', ['My grandfather planted this wood. He used to whistle while he did it.', 'He whistled THAT. I’d forgotten. How did you know the ending?']], ['Sorrel', -1.2, 6.2, '#a8442a', '#7a8ad8', [M.played(S.realm, 'meadow') || M.played(S.realm, 'dustflats') ? 'There’s a beat coming over the hill, and a tune going back to meet it.' : 'It’s a lovely tune. It could use something to walk to, though.', 'I’m going to follow the road and see where the music ends.']]].forEach(function (q) { var a2 = near(st2.x + q[1], st2.y + q[2]); add(q, a2[0], a2[1]); }); }
      if (M.played(S.realm, 'dustflats')) { var st4 = m.things.filter(function (q) { return q.id === 'string_dustflats'; })[0], b4 = near(st4.x + 2.4, st4.y + 1.6); add(['Dame Sefa', 0, 0, KNIGHT_LINES[1].hair, '#5a4a8a', ['Shake, shake, CHING! Come on, Kreos, move those feet!', 'It rains when I play and it rains when I rest. I think it just needed somebody to start.', 'If you ever want it played another way, just say.']], b4[0], b4[1], { tamb: true, band: 'dustflats' });
        [['Juniper', -3.6, 3.8, '#2c4a8a', '#4fb8ff', ['Is that… water? Coming DOWN?', 'My grandmother told me about rain. I thought she made it up.']], ['Mesa', 4.8, 4.2, '#8a4a2a', '#e8a03a', ['The frogs are back! I don’t know where they were. I don’t think they know either.', 'There’s a puddle by the road. It’s MY puddle. You can visit it.']], ['Dune', -1.4, 6.2, '#c8a060', '#d8587a', [M.played(S.realm, 'meadow') ? 'Listen! There’s a drum, far away. It fits. How does it fit?' : 'It’s a good shimmer. It could use a big, low boom under it, though.', 'I’ve been dancing since it started. I can’t feel my legs. It’s wonderful.']]].forEach(function (q) { var a4 = near(st4.x + q[1], st4.y + q[2]); add(q, a4[0], a4[1]); }); }
      [['Digger Slate', 17.6, 60.4, '#ffd23f', '#3a7ab8', tw ? ['You got to the tower? And somebody was playing music?', 'Music! No wonder it felt so strange out here. There wasn’t any.'] : ['This is as far as we go. The camp’s warm, at least. Rest by the fire whenever you like.', 'There are signs along the old roads. Somebody lived out here, once.', 'We counted five strings coming down from the sky. One of them is just south of the meadow road.']],
        ['Digger Chert', 11, 63.6, '#ffd23f', '#5aa070', ['I started humming this morning, to cheer us up. It just… stopped. In the middle.', 'As if the air didn’t want it.']]].concat(M.played(S.realm, 'threadbare') ? [['Thimble', 91, 63.4, '#d8443a', '#ff8ac0', ['We heard it! Somebody called us home. We were home already, but we’d forgotten.', 'Tap, tap-tap, tap! NOW I know why. It was a song the whole time!']],
        ['Bobbin', 97.4, 65.4, '#e8b04a', '#4fb8ff', ['The bread rose! It rose so high it pushed the oven door open!', 'I sang to it. I remembered the whole song. All of it. Do you want some bread?']],
        ['Selvage', 88.2, 60.6, '#5a3a8a', '#5cdc7a', ['Go on, pull at something! Anything! It’ll hold. I’ve been sewing since sunrise.', 'We voted on a new name. It’s Homespun now. It was my idea.']],
        ['Hem', 101, 61.2, '#8a5a3a', '#ffb03a', ['My grandmother scratched those words on the stone by the lake. “Five strings. Five notes.”', 'She’d have loved this. She’d have danced on the roof.']],
        ['Tuck', 95.8, 60.2, '#3a8a6a', '#c08aff', ['It wanted something else on top of it. I SAID so.', M.played(S.realm, 'darklake') ? 'That’s all of them. That’s the whole band. Shhh. Listen.' : 'There’s one part missing still. Something up high, like water. Over by the lake, maybe?']]] : [
        ['Thimble', 91, 63.4, '#a8a2b0', '#8a8494', ['Oh! A visitor. You’re very… bright. Were we ever that bright?', 'Tap, tap-tap, tap. Sorry. My foot does that. We all do it. Nobody knows why.']],
        ['Bobbin', 97.4, 65.4, '#b4aca0', '#7c8490', ['I had a song I sang to the bread, so it would rise. The bread doesn’t rise any more.', got5 ? 'I heard a hum, not long ago. Was that you? Do it again.' : 'I can remember that there was a song. I just can’t remember the song.']],
        ['Selvage', 88.2, 60.6, '#8e8a9a', '#a09890', ['Don’t pull at anything. The whole village is hanging by a thread.', 'The Great Snarl has our string, up the hill to the northeast. It has everybody’s loose ends.']],
        ['Hem', 101, 61.2, '#c0b8b4', '#86808e', ['Going to the tower? The causeway fell in. Go south, over the flats, and take the bridges.', 'And you’ll want all five notes before you try that storm. It’s written on a stone out there. My grandmother scratched it.']],
        ['Tuck', 95.8, 60.2, '#a49a92', '#94909c', ['Tap, tap-tap, tap. Tap, tap-tap, tap.', got5 >= 5 ? 'You hum funny. I like it.' : 'It wants something else on top of it. Doesn’t it?']]]).forEach(function (q) { var at = near(q[1], q[2]); add(q, at[0], at[1]); }); if (M.played(S.realm, 'threadbare')) { var st3 = m.things.filter(function (q) { return q.id === 'string_threadbare'; })[0], b3 = near(st3.x + 2.4, st3.y + 1.6); add(['Sir Hale', 0, 0, KNIGHT_LINES[2].hair, '#5a4a8a', ['Hold a note long enough, and somebody will come to see who’s holding it.', 'A family walked in from the hills this morning. They said they’d been lost for years. They followed the horn.', 'If you ever want it played another way, just say.']], b3[0], b3[1], { horn: true, band: 'threadbare' });
        [['Corduroy', -3.6, 3.8, '#4a3a2a', '#e8584a', ['I was out looking for my hat, and I got lost. That was… a while ago.', 'I still haven’t found the hat. But I found the way home!']], ['Velvet', 4.6, 4.4, '#e8e0f0', '#7a5ad8', ['We could see the village from the hills, but it was so gray that we thought nobody lived there.', 'Then it called us. By name, almost.']], ['Button-Eye', -1.2, 6.2, '#e0a020', '#3aa8a0', ['I’m little, so I ran the whole way!', 'Is it true that you know somebody in the tower? Are they coming home too?']]].forEach(function (q) { var a3 = near(st3.x + q[1], st3.y + q[2]); add(q, a3[0], a3[1]); }); } return out; }
    if (S.realm.map !== 'world') return out;
    if (m.pass) { var P0 = m.pass, done = M.allKnightsHome(S.realm), nh = [0, 1, 2, 3, 4].filter(function (n) { return M.knightHome(S.realm, n); }).length, spots = [[-1.2, 2.2], [1.6, 2.4], [0.5, 3.6], [-1.4, 3.8], [2.2, 3.4], [0.5, 4.8], [-2.2, 4.6], [2.6, 4.8]].map(function (d) { return [P0.x + 0.5 + d[0], P0.y + d[1]]; }).filter(function (q) { return M.realmOpen(m, q[0], q[1] - 0.2); }), wk = function (i) { return spots[i] || [P0.x + 0.5, P0.y + 2.4 + i]; };   // the workers clearing the old pass, on open ground below it
      add(['Foreman Pebble', 0, 0, '#ffd23f', '#e8823a', done ? ['All clear! The old pass is open. Good luck up there, and say hi to the dwarves, if there are any.'] : ['Mind the rocks! We’re clearing the old mountain pass, one stone at a time.', 'Inchworth says the Star Knights will need it. ' + nh + ' of the 5 are home so far.', 'We’ll be done by the time they’re all back. Promise.']], wk(0)[0], wk(0)[1]);
      if (!done) { add(['Worker Grit', 0, 0, '#ffd23f', '#3a7ab8', ['Heave… ho! This one’s heavy.', 'Under all this rubble there’s an old road. Dwarves built it, they say.']], wk(1)[0], wk(1)[1]); add(['Worker Shale', 0, 0, '#ffd23f', '#5aa070', ['I found a carved stone in the rubble. Funny little writing on it.', 'Lunch is in an hour. Not that I’m counting.']], wk(2)[0], wk(2)[1]); } }
    if (m.wastes) { var W0 = m.wastes, wt = !!S.realm.told, wo = M.passageOpen(S), sp2 = [[-1.3, 2.3], [1.2, 2.4], [0, 3.6], [-1.8, 3.6], [1.4, 3.8], [-3, 2.6], [0.2, 4.8], [-3, 4], [-2, 5]].map(function (d) { return [W0.x + 0.5 + d[0], W0.y + d[1]]; }).filter(function (q) { return M.realmOpen(m, q[0], q[1] - 0.2) && M.realmOpen(m, q[0] - 0.3, q[1]) && M.realmOpen(m, q[0] + 0.3, q[1]); });   // more workers, digging out the passage to the wastelands
      [['Digger Flint', '#3a7ab8', wo ? ['We’re through! The passage is open.', 'It’s gray over there, Kreos. And quiet. I’ve never heard anything so quiet.'] : wt ? ['You’ve seen the tower? Then you know what’s on the other side of this rock. The wastelands.', 'Nobody goes through without good armor. Ruler’s orders! You still need ' + M.passageNeeds(S).join(', and ') + '.'] : ['Careful! We’re opening up this old passage. Been at it for weeks.', 'Nobody remembers where it comes out. The ruler just said: “Dig.”']],
        ['Digger Cobble', '#e8823a', wo ? ['That’s fine armor. All right, you may go through. Mind your head!', 'We’ve set up a camp on the other side. Rest by our fire any time.'] : wt ? ['There’s a wind coming through the cracks now. It smells like dust and storms.', 'Get yourself some proper armor before you go through there.'] : ['Hear that? If you put your ear to the rock, there’s wind on the other side.', 'It doesn’t sound like a friendly wind, if you ask me.']],
        ['Digger Marl', '#5aa070', wo ? ['There’s more string over there. Long pieces of it, going right up into the sky.', 'I’m staying on this side.'] : wt ? ['I found another bit of string in the rubble. It was humming.', 'I put it down again. Quickly.'] : ['I found a bit of string in the rubble. It glows a little. Isn’t that odd?', 'Six hundred and four rocks so far. I’m counting.']]].forEach(function (d, i) { var q = sp2[i]; if (q) add([d[0], 0, 0, '#ffd23f', d[1], d[2]], q[0], q[1]); }); }
    m.towns.forEach(function (T, i) { FOLKS[i].forEach(function (q) { add(q, T.x + q[1], T.y + q[2]); }); });
    m.houses.forEach(function (q) { if (q.who === 'smith') add(['Blacksmith', 0, 0, '#8a3a1c', '#4a4250', []], q.x + 4.1, q.y + 1.6, { who: 'smith', apron: true }); if (q.who === 'trader') add(['Sparkle Trader', 0, 0, '#ffd23f', '#d83a8a', ['Welcome, welcome! Parts and potions!', 'Got three pieces of one creature? I’ll help you build a companion.'], ['The hero of the realm, in my shop! Parts and potions, the best around.', 'Got three pieces of one creature? I’ll help you build a companion.']], q.x + 4.3, q.y + 1.6, { who: 'trader' }); if (q.who === 'stable') add(['Stable Keeper', 0, 0, '#c8963a', '#3a7a4a', ['Bring your companions here! A little training goes a long way.', 'Every battle they help you win makes them stronger, too.'], ['The hero of the realm! Your companions are welcome here any time.', 'Every battle they help you win makes them stronger, too.']], q.x + 4.3, q.y + 1.6, { who: 'stable' }); if (q.who === 'kit') add(['Gear Maker', 0, 0, '#5a6a8a', '#c87a2a', ['Swords sharpened, wands polished, armor folded!', 'The better the gear, the more you need to have learned first.'], ['The hero of the realm wears my gear! I’m putting that on a sign.', 'The better the gear, the more you need to have learned first.']], q.x + 4.3, q.y + 1.6, { who: 'kit' }); });
    return out;
  }
  function placeName() { var R = S.realm, T = M.townAt(S); if (R.map === 'castle') return 'Castle Inchworth'; var V = M.vaultOf(R.map); if (V) return V.name; if (M.pathOf(R.map)) return M.PATH_NAME; if (R.map === 'wastes') return { meadow: 'The Bright Meadow', dustflats: 'The Golden Flats', stumpwood: 'The Singing Wood', threadbare: 'Homespun' }[M.songHere(S)] || M.WASTE_NAMES[M.wasteRegion(rmap(), R.x, R.y)]; if (M.trekOf(R.map)) return M.trekOf(R.map).name; if (R.map !== 'world') return 'The Cave, level ' + (R.map === 'd1' ? 1 : 2); if (T) return T.name; var m = rmap(); return { plains: 'The Plains', forest: 'The Forest', desert: 'The Desert', mountains: 'The Mountains', marsh: 'The Marsh', hills: 'The Hills' }[M.LANDS[m.b[Math.floor(R.y) * m.w + Math.floor(R.x)]]]; }
  function realmLoad(nowS) {
    var R = S.realm, key = R.seed + R.map + '/' + R.trip; if (RW.key === key && Math.hypot(R.x - RW.x, R.y - RW.y) < 2) return; var m = rmap(), sub = RW.key && RW.key.split('/')[0] !== key.split('/')[0];
    RW.key = key; RW.x = R.x; RW.y = R.y; RW.path = []; RW.then = null; RW.say = null; RW.mapImg = null; RW.grace = nowS + 1.5; RW.people = peopleHere(); RW.pk = peopleKey(); RW.fade = nowS; if (sub) RW.chunks = {}; PALF.room = -1; RW.hot = null;
    m.things.forEach(function (q) { if (/cave|castle|gate|up|down|door/.test(q.type) && Math.hypot(q.x + 0.5 - R.x, q.y + 0.5 - R.y) < 1.4) RW.hot = q.id; });   // just came through it: don't go straight back
    RW.foes = M.realmFoes(S).filter(function (f) { return M.realmLeft(S, f); }).map(function (f) { return { f: f, x: f.x, y: f.y, vx: 0, vy: 0, next: 0 }; });
  }
  function realmDo(name, args, quiet) {
    if (name === 'realmTouch' || name === 'realmMeet') M.act(S, 'realmStep', RW.x, RW.y);
    var r = M.act.apply(null, [S, name].concat(args || [])); if (r.msg && !quiet) toast(r.msg); if (r.ok) { if (r.news || name === 'realmTouch') RW.mapImg = null; save(); } render(); return r;
  }
  function feetFree(x, y) { var m = rmap(); return M.realmOpen(m, x - 0.28, y - 0.12) && M.realmOpen(m, x + 0.28, y - 0.12) && M.realmOpen(m, x - 0.28, y + 0.14) && M.realmOpen(m, x + 0.28, y + 0.14); }
  function inBattle(nowS) { return RPG() && !!(S.realm.foe || (RW.fight && (LOOT || nowS - CFX.at < 1.5))); }
  function realmStill() { return !$('dialog').hidden || !$('hero').hidden || RW.map || OVER || DREAM || CUT || RW.forge || BLOOM || S.realm.foe; }
  // the way to a tile: round everything in between, quicker by road
  function realmRoute(tx, ty) {
    var m = rmap(), w = m.w, sx = Math.floor(RW.x), sy = Math.floor(RW.y), gx = Math.floor(tx), gy = Math.floor(ty), open = function (j) { return M.realmOpen(m, j % w, Math.floor(j / w)); };
    if (!M.realmOpen(m, gx, gy)) { var b = null; for (var yy = -2; yy <= 2; yy++) for (var xx = -2; xx <= 2; xx++) if (M.realmOpen(m, gx + xx, gy + yy)) { var dd = Math.hypot(xx, yy) * 3 + Math.hypot(gx + xx - sx, gy + yy - sy) * 0.1; if (!b || dd < b[2]) b = [gx + xx, gy + yy, dd]; } if (!b) return null; gx = b[0]; gy = b[1]; tx = gx + 0.5; ty = gy + 0.5; }
    var Vp = M.vaultOf(S.realm.map), slow = Vp ? Vp.pace > 1 ? 1.8 : 6 : M.withKnight(S, 2) ? 3 : 6, s0 = sy * w + sx, goal = gy * w + gx, D = {}, P = {}, bk = [[s0]], c0 = 0, n = 0; D[s0] = 0;
    while (c0 < bk.length && n < 9000) { var B = bk[c0]; if (!B || !B.length) { c0++; continue; } var i = B.pop(); if (Math.floor(D[i]) < c0) continue; if (i === goal) break; n++;
      for (var q = 0; q < 8; q++) { var dx = [1, -1, 0, 0, 1, 1, -1, -1][q], dy = [0, 0, 1, -1, 1, -1, 1, -1][q], j = i + dy * w + dx; if (!open(j) || (q > 3 && (!open(i + dx) || !open(i + dy * w)))) continue; var t = m.t[j], nd = D[i] + (q > 3 ? 1.41 : 1) * (t === 5 ? slow : t === 1 || t === 6 ? 2.4 : 3); if (D[j] === undefined || nd < D[j]) { D[j] = nd; P[j] = i; var f = Math.floor(nd); (bk[f] = bk[f] || []).push(j); } } }
    if (D[goal] === undefined) return null; var cells = []; for (var z = goal; z !== s0 && z !== undefined; z = P[z]) cells.push([z % w + 0.5, Math.floor(z / w) + 0.5]); cells.reverse(); if (cells.length) cells[cells.length - 1] = feetFree(tx, ty) ? [tx, ty] : cells[cells.length - 1]; return cells;
  }
  function realmWalk(x, y, then) { var r = realmRoute(x, y); RW.then = null; RW.path = r || []; if (!r) return toast('Kreos can’t find a way there.'); RW.then = then || null; if (!r.length && then) { RW.then = null; then(); } }
  function loreOf(p) { return M.LORE.filter(function (L) { return L.who === p.name && !S.fantasy.lore[L.id]; })[0]; }
  // what each freed Star Knight has to say, under each star door in turn
  var KNIGHT_LINES = [
    { hair: '#7a4a2a', lines: ['I’m one of the Star Knights. There were five of us, one to watch over each star door.', 'The others may be down below the other star doors, in masks just like mine.', 'Someone far away was pulling the strings. I don’t know who. Not yet.'] },
    { hair: '#1a1230', lines: ['I watched over the Crinkled Tomb. I heard a voice in the mask, from very far away.', 'It never said its name. It only said: keep the door shut. Keep everyone out.'] },
    { hair: '#e8e0d0', lines: ['I watched over the Frostfold Halls. The cold never bothered me. That mask did.', 'Before it went dark, I saw a light far off. Like a star that was in the wrong place.'] },
    { hair: '#c8582a', lines: ['I watched over the Sunken Sogworks. Down here, nobody could hear me shout.', 'The strings were cut from the same thread as the others. Whoever did this, did it to all of us.'] },
    { hair: '#ffd23f', lines: ['I watched over the Hollow Hill, and I was the last to be taken.', 'I remember a tower, far beyond the realm’s edge. That’s where the strings went.'] }];
  var CASTLE_LINES = ['Good to be home. Inchworth listened to every word.', 'The Crinkled Tomb can look after itself for now. I’m staying close to the ruler.', 'Warm at last! The castle fires are much nicer than the Frostfold.', 'Dry at last. I never want to see another bog.', 'Back from the Hollow Hill. I keep looking out the window for that tower.'];
  function peopleKey() { var R = S.realm; return R.map + ':' + Object.keys(R.beaten).filter(function (k) { return /knight$/.test(k); }).join(',') + ':' + (R.kfreed || []).join('') + ':' + !!R.allHome + ':' + allFive() + ':' + M.passageOpen(S) + M.notesOf(R) + !!R.tower + !!R.told + M.WASTE_ORDER.filter(function (k) { return M.played(R, k); }).join(''); }
  function realmTalk(p) {
    RW.chatted = p; RW.path = []; HK.dir = p.x < RW.x ? -1 : 1; if (RW.say && RW.say.p === p) return sayNext();
    if (p.ruler) { var L = rulerLines(), grave = S.realm.looked && !S.realm.told; realmDo('realmTouch', ['ruler'], true); var Lr = grave || S.realm.royal === 3 && L[0].indexOf('Thank you') === 0 && !p.n++ ? null : loreOf(p); if (Lr) { realmDo('realmLore', [Lr.id]); L.push('And since you’re curious, some dragon lore: ' + Lr.text.charAt(0).toLowerCase() + Lr.text.slice(1)); } return realmSay(p, L); }
    if (p.band && p.n % 3 === 2) { p.n++; bandOpen(p.band, true); return; }
    if (p.who === 'smith') { var SL = smithLines(); if (!S.fantasy.smith.met) { S.fantasy.smith.met = S.day; save(); } if (tabsAt().indexOf('smith') >= 0) { tab = 'smith'; render('tab-smith'); $('panel').focus({ preventScroll: true }); } return realmSay(p, SL); }
    if (p.who === 'stable') { var sj = realmDo('realmShoes', [], true); if (sj.ok) { toast(sj.msg); return realmSay(p, ['New horseshoes, from the blacksmith? They’re perfect!', 'Tell the forge in Foldover we said thank you.']); } }
    var Lo = loreOf(p); if (Lo && realmDo('realmLore', [Lo.id]).ok) return realmSay(p, ['Do you like dragon lore? Here’s some my grandparents told me.', Lo.text]);
    var tw = p.who === 'stable' ? 'pals' : p.who; if (tw && tabsAt().indexOf(tw) >= 0) { tab = tw; render('tab-' + tw); $('panel').focus({ preventScroll: true }); }
    realmSay(p, p.talk ? p.says.slice() : [p.says[p.n++ % p.says.length]]);
  }
  function sayNext() { var y = RW.say; if (!y) return; var now = performance.now() / 1000, full = y.lines[y.i].length / 45; if (now - y.at < full) { y.at = now - full; return; } if (++y.i >= y.lines.length) RW.say = null; else y.at = now; }
  // a signpost: Kreos reads it when he stops beside it
  function signP(q) { return q.p || (q.p = { name: 'Sign', x: q.x + 0.5, y: q.y + 0.9, sign: q }); }
  function readSign(p) { RW.chatted = p; RW.path = []; if (RW.say && RW.say.p === p) return sayNext(); var L = [p.sign.text]; if (p.sign.id === 'sign_thread' && M.played(S.realm, 'threadbare')) L = ['HOMESPUN. Visitors very welcome. Come in, come in! (The old name has been crossed out, in five colors of thread.)']; if (p.sign.about === 'exit' && !S.realm.beaten[S.realm.map + 'boss']) L.push('Someone scratched underneath: “' + (S.realm.map === 'heights' ? 'Not while the Summit Roc is up there!' : 'Shut tight, until the Hollow King falls.') + '”'); realmSay(p, L); }
  function realmTouch(id) {
    var T = rmap().things.filter(function (q) { return q.id === id; })[0], r; if (!T) return; if (T.type === 'sign') return readSign(signP(T)); if (T.p && RW.say && RW.say.p === T.p) return sayNext(); RW.path = []; RW.hot = id; if (id === 'ruler') return realmTalk(RW.people.filter(function (p) { return p.ruler; })[0]);
    if (T.type === 'lookout') { r = realmDo('realmTouch', [id], true); if (r.ok) cutStart(r.msg, r.again); return; }
    if (T.type === 'clue' || T.type === 'towerdoor') { r = realmDo('realmTouch', [id], true); if (!r.ok) return toast(r.msg); realmSay(T.p || (T.p = { name: T.type === 'clue' ? M.WASTES[T.region].clue.replace(/^a (.)/, function (q, l) { return l.toUpperCase(); }) : 'The tower', x: T.x + 0.5, y: T.y + 0.9 }), r.lines); RW.say.big = true; return; }
    if (T.type === 'string' || T.type === 'stormgate') { r = realmDo('realmTouch', [id]); if (r.note) { HEARD_NOTE = { at: performance.now() / 1000, region: r.note }; noteSound([r.note]); if (r.first) RW.people = peopleHere(); } if (r.compose) { bandOpen(r.compose); return; } if (r.hush) noteSound(M.WASTE_ORDER); return; }
    r = realmDo('realmTouch', [id]); if (r.ok && r.loot) RW.got = { at: performance.now() / 1000, what: r.key ? 'key' : r.item || 'gold', name: r.key ? 'The Magic Key!' : r.item ? M.KIT[r.item].name + '!' : 'Treasure!' };
  }
  function realmUse() {   // Enter or Space: talk to whoever is closest, or use what's there
    if (RW.say) return sayNext(); var best = null; RW.people.forEach(function (p) { var d = Math.hypot(p.x - RW.x, p.y - RW.y); if (d < 2 && (!best || d < best[0])) best = [d, function () { realmTalk(p); }]; });
    rmap().things.forEach(function (q) { var d = Math.hypot(q.x + 0.5 - RW.x, q.y + 0.5 - RW.y); if (d < 2 && q.id !== 'ruler' && (q.type !== 'find' || M.findWanted(S, q)) && (!best || d < best[0])) best = [d, function () { realmTouch(q.id); }]; }); if (best) best[1]();
  }
  function realmTap(x, y) {
    if (CUT) return cutNext();
    var nowS = performance.now() / 1000; if (RW.map) { RW.map = false; return; }
    if (inBattle(nowS)) { var bi = battleAt(x, y); if (bi >= 0) return battlePick(bi); if (onPal(x, y)) return palTap(); if (onHero(x, y) && !S.realm.foe) return; if (!S.realm.foe) { LOOT = null; CFX.at = -99; } else if (Math.hypot(x - CFOE[0], y - CFOE[1] + 60) < 110) caveFightGo('attack'); return; }
    if (onMini(x, y)) return toggleMap(true);
    if (RW.say && RW.say.box && x > RW.say.box[0] && x < RW.say.box[0] + RW.say.box[2] && y > RW.say.box[1] && y < RW.say.box[1] + RW.say.box[3]) return sayNext();
    if (onHero(x, y)) return heroMenu(); if (onPal(x, y)) return palTap();
    var X = (x + RW.cam[0]) / TL, Y = (y + RW.cam[1]) / TL, w = realmAt(X, Y); RW.say = null;
    if (w && w.person) return realmWalk(w.person.x + (RW.x < w.person.x ? -1.1 : 1.1), w.person.y + 0.35, function () { realmTalk(w.person); });
    if (w && w.thing) return realmWalk(w.thing.x + 0.5, w.thing.y + (w.thing.type === 'gate' ? -0.5 : w.thing.dir === 's' ? -0.4 : w.thing.type === 'find' ? 0.6 : 1.45), function () { realmTouch(w.thing.id); });
    realmWalk(X, Y);
  }
  function realmAt(X, Y) {   // what's under the pointer, in tiles
    for (var i = 0; i < RW.people.length; i++) { var p = RW.people[i]; if (Math.abs(X - p.x) < 0.7 && Y > p.y - 1.7 && Y < p.y + 0.3) return { person: p }; }
    var T = rmap().things.filter(function (q) { var big = q.type === 'castle' ? [2, 4] : /cave|door|up|down|stair|treasure|gate|mtnroad|route|trail|pass|wastes/.test(q.type) ? [1.1, 2] : [0.8, 1.3]; return q.type !== 'ruler' && (q.type !== 'find' || M.findWanted(S, q)) && Math.abs(X - q.x - 0.5) < big[0] && Y > q.y + 1 - big[1] && Y < q.y + 1.2; })[0]; return T ? { thing: T } : null;
  }
  function onMini(x, y) { return RPG() && !S.realm.foe && !RW.map && !OVER && S.realm.map !== 'castle' && x > miniX() - 8 && x < miniX() + 124 && y > H - 104; }   // the small map: tap it for the big one
  function onRealm(x, y) { return onMini(x, y) || RPG() && !S.realm.foe && !RW.map && RW.cam && !!realmAt((x + RW.cam[0]) / TL, (y + RW.cam[1]) / TL); }
  // one step: Kreos (arrow keys or the way he was sent), then the creatures
  function realmStep(dt, nowS) {
    var m = rmap(), dx = (KEYS.e ? 1 : 0) - (KEYS.w ? 1 : 0), dy = (KEYS.s ? 1 : 0) - (KEYS.n ? 1 : 0), t = m.t[Math.floor(RW.y) * m.w + Math.floor(RW.x)], sp = 4.6 * (t === 5 ? M.vaultOf(S.realm.map) ? M.vaultOf(S.realm.map).pace : M.withKnight(S, 2) ? 1 : 0.55 : t === 1 || t === 6 ? 1.3 : 1) * (M.kit(S, 'speed') ? 1.35 : 1) * (M.songHere(S) === 'threadbare' ? 1.2 : 1) * (M.homeCharms(S).length ? 1.3 : 1) * dt, ox = RW.x, oy = RW.y, keyed = dx || dy; RW.moving = false;
    if (keyed) { RW.path = []; RW.then = null; var L = Math.hypot(dx, dy); realmMove(dx / L * sp, dy / L * sp); }
    else if (RW.path.length) { var left = sp; while (left > 0 && RW.path.length) { var p = RW.path[0], d = Math.hypot(p[0] - RW.x, p[1] - RW.y); if (d <= left) { RW.x = p[0]; RW.y = p[1]; left -= d; RW.path.shift(); } else { dx = p[0] - RW.x; RW.x += (p[0] - RW.x) / d * left; RW.y += (p[1] - RW.y) / d * left; left = 0; } } if (!RW.path.length && RW.then) { var go = RW.then; RW.then = null; go(); if (realmStill()) return; } }
    if (Math.hypot(RW.x - ox, RW.y - oy) > 0.001) { RW.moving = true; if (Math.abs(RW.x - ox) > 0.01 * Math.abs(RW.y - oy) + 0.002) HK.dir = RW.x > ox ? 1 : -1; }
    // walking into things
    if (RW.hot) { var h = m.things.filter(function (q) { return q.id === RW.hot; })[0]; if (!h || Math.hypot(h.x + 0.5 - RW.x, h.y + 0.5 - RW.y) > 1.6) RW.hot = null; }
    if (RW.moving) for (var fi = 0; fi < m.things.length; fi++) { var fq = m.things[fi]; if (fq.type === 'find' && M.findWanted(S, fq) && Math.hypot(fq.x + 0.5 - RW.x, fq.y + 0.6 - RW.y) < 0.85) { realmTouch(fq.id); break; } }
    if (RW.moving || keyed) for (var i = 0; i < m.things.length; i++) { var q = m.things[i], so = q.dir === 's' ? 's' : q.type === 'trailexit' ? 'n' : null, qd = Math.hypot(so ? Math.max(0, Math.abs(q.x + 0.5 - RW.x) - 1) : q.x + 0.5 - RW.x, q.y + 0.5 - RW.y); if (qd < 1.12 && q.id !== RW.hot && q.type !== 'ruler' && q.type !== 'sign' && q.type !== 'find' && (q.type === 'door' || !S.realm.opened[q.id])) { var tw = so ? (keyed && KEYS[so] ? 1 : 0) : keyed ? (q.x + 0.5 - RW.x) * ((KEYS.e ? 1 : 0) - (KEYS.w ? 1 : 0)) + (q.y + 0.5 - RW.y) * ((KEYS.s ? 1 : 0) - (KEYS.n ? 1 : 0)) : 0; if (tw > 0.35) { if (/cave|castle|gate|up|down|stair|mtnroad|route|trail|pass|wastes/.test(q.type) || (q.type === 'door' && S.realm.key)) KEYS = {}; realmTouch(q.id); return; } } }
    if (RW.moving) { var cell = Math.floor(RW.x) + ',' + Math.floor(RW.y); if (cell !== RW.cell) { RW.cell = cell; var r = M.act(S, 'realmStep', RW.x, RW.y); if (r.news) RW.mapImg = null; if (r.healed) toast('Safe in the village. Kreos’s hearts are full again.'); var near = M.realmNear(S), nm = placeName(); if (near !== RW.near || nm !== RW.name) { if (nm !== RW.name) { RW.name = nm; RW.banner = nowS; fitTitle(); } RW.near = near; render(); } if (nowS - RW.saved > 2) { RW.saved = nowS; save(); } } }
    // a dialogue box waits until he stands still (see the drawing of it), and goes away for good once he has walked off
    if (RW.moving) RW.movedAt = nowS; if (RW.say && Math.hypot(RW.say.p.x - RW.x, RW.say.p.y - RW.y) > (RW.moving && !RW.say.shout ? 2.8 : 5)) RW.say = null;
    // stop walking right by someone who has something to say, and they start talking (once, until Kreos walks off)
    if (RW.pk !== peopleKey()) { RW.people = peopleHere(); RW.pk = peopleKey(); }   // the freed knight shows up right after the battle, not on the next visit
    if (RW.chatted && Math.hypot(RW.chatted.x - RW.x, RW.chatted.y - RW.y) > 2.5) RW.chatted = null;
    if (!RW.say && !RW.moving) RW.people.forEach(function (p) { if (p.shout && !p.shouted && Math.hypot(p.x - RW.x, p.y - RW.y) < 5) { p.shouted = true; realmSay(p, [p.shout]); RW.say.shout = true; } });
    if (!RW.moving && !keyed && RW.wasMoving && (!RW.say || RW.say.shout) && !RW.then) { var nb = null; RW.people.forEach(function (p) { var d = Math.hypot(p.x - RW.x, p.y - RW.y); if (d < 2 && p !== RW.chatted && (!nb || d < nb[0])) nb = [d, p]; }); m.things.forEach(function (q) { if (q.type !== 'sign') return; var p = signP(q), d = Math.hypot(p.x - RW.x, p.y - RW.y); if (d < 2 && p !== RW.chatted && (!nb || d < nb[0])) nb = [d, p]; }); if (nb) { if (nb[1].sign) readSign(nb[1]); else realmTalk(nb[1]); } }
    RW.wasMoving = RW.moving || !!(keyed && RW.wasMoving);   // walking into somebody and letting go counts as stopping, too
    // creatures: they potter about, and come after Kreos when he's close
    if (RW.say && RW.say.big) RW.grace = nowS + 1.2;   // nobody jumps out in the middle of a scene
    var pw = M.buddy(S), wary = pw && pw.parts.indexOf('wings') >= 0 ? 3 : 4.6;   // a companion with wings spots them first
    RW.foes.forEach(function (o) {
      var d = Math.hypot(o.x - RW.x, o.y - RW.y); if (d > 15) return; var chase = d < wary && nowS > RW.grace && !M.inVillage(S), v = chase ? (o.f.kind === 'bat' || o.f.kind === 'spider' || M.CREATURES[o.f.kind].tough ? 3.5 : 3) : 1.1;
      if (o.f.boss) { o.vx = o.vy = 0; } else if (chase) { o.vx = (RW.x - o.x) / d; o.vy = (RW.y - o.y) / d; } else if (nowS > o.next) { o.next = nowS + 1 + Math.random() * 2.5; var a = Math.random() * 6.28, rest = Math.random() < 0.4, far = Math.hypot(o.f.x - o.x, o.f.y - o.y) > 4; if (far) a = Math.atan2(o.f.y - o.y, o.f.x - o.x); o.vx = rest ? 0 : Math.cos(a); o.vy = rest ? 0 : Math.sin(a); }
      var nx = o.x + o.vx * v * dt, ny = o.y + o.vy * v * dt, ok = function (x, y) { return M.realmOpen(m, x - 0.3, y) && M.realmOpen(m, x + 0.3, y) && !(S.realm.map === 'world' && m.towns.some(function (T) { return x > T.x - 1 && y > T.y - 1 && x < T.x + T.w + 1 && y < T.y + T.h + 1; })); }; if (ok(nx, o.y)) o.x = nx; else o.next = 0; if (ok(o.x, ny)) o.y = ny; else o.next = 0;
      if (d < (o.f.boss ? 1.9 : 0.85) && nowS > RW.grace && !RW.met) RW.met = o;
    });
    if (RW.met) { var me = RW.met; RW.met = null; RW.path = []; RW.then = null; KEYS = {}; RW.say = null; CFX = { at: -99 }; LOOT = null; var g = realmDo('realmMeet', [me.f.id]); if (g.ok) { var big = M.CREATURES[me.f.kind].boss; fxSound(big ? 'boss' : 'start'); cry(me.f.kind, 0, big ? 1.5 : 0.75); RW.fight = true; PALF.room = -1; tab = tabsAt()[0]; render('tab-' + tab); $('panel').focus({ preventScroll: true }); } }
  }
  function realmMove(dx, dy) {
    var bump = function (x, y) { return !feetFree(x, y) || RW.people.some(function (p) { var d = Math.hypot(p.x - x, (p.y - y) * 1.3); return d < 0.55 && d < Math.hypot(p.x - RW.x, (p.y - RW.y) * 1.3); }); };
    if (!bump(RW.x + dx, RW.y)) RW.x += dx; if (!bump(RW.x, RW.y + dy)) RW.y += dy;
  }
  // --- pixel art -----------------------------------------------------------------------------------------------
  var SPR = {}; function spr(key, w, h, fn) { if (!SPR[key]) { var k = SPR[key] = document.createElement('canvas'); k.width = w; k.height = h; fn(k.getContext('2d')); } return SPR[key]; }
  function stampAt(c, s, x, y) { c.drawImage(s, x, y, s.width * PX, s.height * PX); }   // x, y: top left, in scene units
  var GROUND = [['#3f9f6a', '#3b9964', '#78cc8a'], ['#236b59', '#206553', '#46a078'], ['#e4bd78', '#dfb66e', '#c4954a'], ['#d6e2f0', '#cdd9ea', '#ffffff'], ['#5f7f55', '#59784f', '#93b068'], ['#82ae50', '#7ba749', '#b0d672']];
  function chunk(cx, cy) {
    var m = rmap(); if (RW.chunksOf !== m) { RW.chunks = {}; RW.chunksOf = m; }   // painted for another place: start over
    var id = (BGRAY ? 'g' : '') + cx + ',' + cy; if (RW.chunks[id]) return RW.chunks[id]; var k = document.createElement('canvas'), c = k.getContext('2d'), map = S.realm.map; k.width = 320; k.height = 224;
    var at = function (x, y) { return x < 0 || y < 0 || x >= m.w || y >= m.h ? -1 : m.t[y * m.w + x]; }, land = function (x, y) { return m.b[Math.max(0, Math.min(m.h - 1, y)) * m.w + Math.max(0, Math.min(m.w - 1, x))]; };
    for (var j = 0; j < 14; j++) for (var i = 0; i < 20; i++) { var x = cx * 20 + i, y = cy * 14 + j, t = at(x, y), X = i * 16, Y = j * 16, r = rng(x * 7919 + y * 104729 + 5), v = r(); if (t < 0) { pr(c, '#0c0820', X, Y, 16, 16); continue; }
      if (map === 'wastes') wasteTile(c, m, at, x, y, t, X, Y, r, v); else if (UNDER[map] && UNDER[map].sky) skyTile(c, at, x, y, t, X, Y, r, v, map); else if (UNDER[map]) dungeonTile(c, m, at, x, y, t, X, Y, r, map); else if (map === 'castle') castleTile(c, at, x, y, t, X, Y); else worldTile(c, at, land, x, y, t, X, Y, r, v); }
    return (RW.chunks[id] = k);
  }
  function worldTile(c, at, land, x, y, t, X, Y, r, v) {
    var b = land(x, y), G = GROUND[b]; pr(c, G[(x + y) % 2], X, Y, 16, 16);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var o = land(x + d[0], y + d[1]); if (o === b) return; for (var q = 0; q < 9; q++) { var e = Math.floor(r() * 5), f = Math.floor(r() * 15); pr(c, GROUND[o][0], d[0] > 0 ? X + 14 - e : d[0] < 0 ? X + e : X + f, d[1] > 0 ? Y + 14 - e : d[1] < 0 ? Y + e : Y + f, 2, 2); } });   // one land runs into the next
    if (t !== 2 && t !== 1 && t !== 6 && v < 0.5) { var gx = X + 2 + Math.floor(r() * 10), gy = Y + 3 + Math.floor(r() * 9); if (b === 2) { pr(c, G[2], gx, gy, 6, 1); pr(c, G[2], gx + 2, gy + 2, 5, 1); } else if (b === 3) { pr(c, G[2], gx, gy, 4, 1); pr(c, '#b4c4dc', gx + 3, gy + 3, 3, 1); } else { pr(c, G[2], gx, gy, 1, 3); pr(c, G[2], gx + 2, gy - 1, 1, 4); pr(c, G[2], gx + 4, gy, 1, 3); if (b === 0 && v < 0.07) pr(c, ['#ffe066', '#ff8ac0', '#ffffff'][Math.floor(r() * 3)], gx + 1, gy - 3, 3, 3); } }
    if (t === 5) { var hi = ['#8ad69a', '#46a078', '#f2d296', '#ffffff', '#a8c078', '#b8de7c'][b], lo = ['#2a7a4c', '#16493c', '#b98a48', '#a4b6d2', '#425c3a', '#5c8434'][b]; pr(c, lo, X, Y + 13, 16, 3); pr(c, lo, X + 1, Y + 8, 14, 6); pr(c, G[0], X + 1, Y + 6, 14, 7); pr(c, G[0], X + 3, Y + 3, 10, 5); pr(c, hi, X + 4, Y + 3, 7, 1); pr(c, hi, X + 2, Y + 6, 4, 1); pr(c, lo, X + 12, Y + 7, 2, 5); }
    if (t === 2) { pr(c, b === 4 ? '#3a7a8a' : '#2f78d8', X, Y, 16, 16); if (v < 0.45) pr(c, b === 4 ? '#68a8a8' : '#6ab0f4', X + 2 + Math.floor(r() * 7), Y + 3 + Math.floor(r() * 9), 6, 1); var sh = b === 4 ? '#8aa868' : '#f0dca8'; [[0, -1, 0, 0, 16, 3], [0, 1, 0, 14, 16, 2], [-1, 0, 0, 0, 2, 16], [1, 0, 14, 0, 2, 16]].forEach(function (d) { var o = at(x + d[0], y + d[1]); if (o !== 2 && o !== 6 && o !== -1) { pr(c, sh, X + d[2], Y + d[3], d[4], d[5]); if (d[1] < 0) pr(c, '#1c4a9a', X, Y + 3, 16, 2); } }); }
    if (t === 1) { var rd = b === 3 ? ['#b0a090', '#8c7e78', '#ccc0b0'] : b === 2 ? ['#c89a5a', '#a87c42', '#e0b878'] : ['#e2c498', '#a88a68', '#f4dcb4']; pr(c, rd[0], X, Y, 16, 16); [[0, -1, 0, 0, 16, 1], [0, 1, 0, 15, 16, 1], [-1, 0, 0, 0, 1, 16], [1, 0, 15, 0, 1, 16]].forEach(function (d) { var o = at(x + d[0], y + d[1]); if (o !== 1 && o !== 6 && o !== 7) pr(c, rd[1], X + d[2], Y + d[3], d[4], d[5]); }); pr(c, v < 0.5 ? rd[1] : rd[2], X + 3 + Math.floor(r() * 8), Y + 3 + Math.floor(r() * 9), 3, 1); }
    if (t === 6) { pr(c, '#2f78d8', X, Y, 16, 16); for (var q2 = 0; q2 < 4; q2++) { pr(c, '#5a3a20', X, Y + q2 * 4, 16, 4); pr(c, q2 % 2 ? '#b8804a' : '#a8703c', X, Y + q2 * 4, 16, 3); } }
    if (t === 8) { var up = at(x, y - 1) === 8 || at(x, y + 1) === 8, sd = at(x - 1, y) === 8 || at(x + 1, y) === 8; if (sd) { pr(c, '#3a2030', X, Y + 5, 16, 8); pr(c, '#d09a62', X, Y + 6, 16, 2); pr(c, '#d09a62', X, Y + 10, 16, 2); } else if (up) { pr(c, '#3a2030', X + 6, Y, 4, 16); } pr(c, '#3a2030', X + 5, Y + 2, 6, 13); pr(c, '#e8b880', X + 6, Y + 3, 4, 11); }
    if (t === 4) pr(c, ['#2e7a50', '#174a3e', '#b88c4e', '#a8b8d4', '#425c3a', '#5c8238'][b], X, Y + 10, 16, 6);
  }
  // the looks of the places underground. wall: brick shades; floor: flagstones; bit: the odd spot on the floor; glow and
  // dark: the light round Kreos and how far it reaches; patch: the dungeon's own floor (see VAULTS in model.js)
  var UNDER = {
    d1: { wall: ['#3a4a86', '#465a9c', '#32407a', '#6a80c4'], floor: ['#4a4670', '#524e7c', '#444066', '#6c689c'], bit: '#3a9a6a', glow: '255,170,70', dark: '6,3,20', reach: 250 },
    d2: { wall: ['#5a2f6a', '#6a3a7c', '#4c2659', '#a070b4'], floor: ['#4a3a5c', '#524068', '#433452', '#6a5884'], bit: '#b06a9a', glow: '255,170,70', dark: '6,3,20', reach: 185 },
    v0: { wall: ['#5a3a22', '#6a4628', '#4c301c', '#94683c'], floor: ['#4a5a30', '#526436', '#43522c', '#6e8244'], bit: '#ff9ad0', glow: '190,255,140', dark: '4,14,8', reach: 360 },
    k0: { wall: ['#3a2616', '#46301c', '#301e12', '#64462a'], floor: ['#2e3a20', '#344224', '#28341c', '#4a5a30'], bit: '#b07ad0', glow: '170,140,255', dark: '2,6,6', reach: 230 },   // the knights' path: the Rootwork, darker
    v1: { wall: ['#b07c3c', '#c08a46', '#a07034', '#e8c078'], floor: ['#8a6a3e', '#947446', '#806238', '#b08c58'], bit: '#3a8ad8', glow: '255,190,90', dark: '20,10,4', reach: 240 },
    v2: { wall: ['#5a88c0', '#6a9ad0', '#4e7ab0', '#c8e8ff'], floor: ['#8aa8cc', '#94b2d6', '#809ec2', '#c0d8f0'], bit: '#ffffff', glow: '190,230,255', dark: '8,18,44', reach: 370 },
    v3: { wall: ['#3c5a44', '#46684e', '#344e3c', '#74986a'], floor: ['#4c5440', '#545e48', '#444c3a', '#707c5c'], bit: '#8ad86a', glow: '150,240,160', dark: '4,14,12', reach: 230 },
    v4: { wall: ['#6a5a4c', '#786858', '#5c4e42', '#a8947c'], floor: ['#5e5650', '#68605a', '#544c48', '#8a8078'], bit: '#ffd23f', glow: '255,200,120', dark: '12,8,6', reach: 250 }
  };
  // the road to the tower: outdoors in the mountains (no dark), and the Deep Road (dark, dwarven)
  UNDER.stargate = { wall: ['#7a7488', '#8a849a', '#6a6478', '#b0aac0'], floor: ['#62a04a', '#6aac50', '#5a9444', '#8ac86a'], bit: '#ffd23f', glow: '255,240,200', dark: '0,0,0', reach: 9999, sky: true };
  UNDER.heights = { wall: ['#7a7488', '#8a849a', '#6a6478', '#b0aac0'], floor: ['#a88a62', '#b0946a', '#9a7e58', '#c8aa80'], bit: '#ffffff', glow: '255,255,255', dark: '0,0,0', reach: 9999, sky: true };
  UNDER.deeps = { wall: ['#666e82', '#747c92', '#586074', '#98a2b8'], floor: ['#4c5466', '#545c70', '#444c5e', '#6a7288'], bit: '#6ae8ff', glow: '110,190,220', dark: '5,7,16', reach: 320 };
  UNDER.farside = { wall: ['#7a7488', '#8a849a', '#6a6478', '#b0aac0'], floor: ['#7ab04a', '#84ba52', '#70a444', '#a0d06a'], bit: '#ffd23f', glow: '255,240,200', dark: '0,0,0', reach: 9999, sky: true };
  function themeOf(key) { return /^k[0-4]$/.test(key) ? 'v' + key[1] : key; }   // a knights' path dresses like the star dungeon above it
  ['k1', 'k2', 'k3', 'k4'].forEach(function (k) { var U = UNDER[themeOf(k)], dim = function (h, f) { var n = parseInt(h.slice(1), 16); return '#' + [16, 8, 0].map(function (b) { return ('0' + Math.round(((n >> b) & 255) * f).toString(16)).slice(-2); }).join(''); };
    UNDER[k] = { wall: U.wall.map(function (h) { return dim(h, 0.62); }), floor: U.floor.map(function (h) { return dim(h, 0.62); }), bit: '#b07ad0', glow: '170,140,255', dark: U.dark.split(',').map(function (v) { return Math.round(v * 0.5); }).join(','), reach: Math.round(U.reach * 0.65) }; });
  // the places out in the open on the road to the tower (the Star Gate, the High Pass, the far side): drawn like the rest of the
  // realm outdoors, with grass, snow up high, a worn trail, bare cliffs, and canyons a long way down
  function skyLand(key, y) { return key === 'heights' ? (y < 17 ? 3 : 5) : key === 'stargate' ? 5 : 0; }
  function skyTile(c, at, x, y, t, X, Y, r, v, key) {
    var walk = function (q) { return q === 10 || q === 5 || q === 6; }, land = function (a, b) { return skyLand(key, b); }, snow = skyLand(key, y) === 3, i;
    var kind = function (a, b) { var q = at(a, b); if (q === -1 && b > 1) { q = at(a, b - 1); b--; } if (q === 6) return 6; if (key !== 'heights') return q === 5 ? 1 : 0; if (q !== 10) return 0; return walk(at(a, b - 1)) && (walk(at(a, b + 1)) || at(a, b + 1) === -1) && (walk(at(a - 1, b)) && walk(at(a + 1, b))) ? 1 : 0; };   // the trail is worn down the middle, with grass at its sides
    if (t === 13 || t === 6) {   // the canyon: mist, and a river far below
      pr(c, '#243a5c', X, Y, 16, 16); pr(c, '#2c4a70', X, Y + Math.floor(r() * 12), 16, 3); if (v < 0.4) pr(c, 'rgba(200,220,245,.22)', X + Math.floor(r() * 6), Y + 3 + Math.floor(r() * 9), 10, 2);
      var gap = function (q) { return q === 13 || q === 6; }, L = !gap(at(x - 1, y)), Rt = !gap(at(x + 1, y));
      if (!L && !Rt) { pr(c, '#3f86c4', X + 5 + Math.round(Math.sin(y * 0.9) * 2), Y, 5, 16); pr(c, '#8cc8f0', X + 6 + Math.round(Math.sin(y * 0.9) * 2), Y + Math.floor(r() * 11), 1, 5); }
      [[L, 0, 1], [Rt, 15, -1]].forEach(function (e) { if (!e[0]) return; for (i = 0; i < 16; i += 2) { var w = 5 + Math.floor(r() * 4); pr(c, '#4a4660', e[2] > 0 ? X : X + 16 - w, Y + i, w, 2); pr(c, '#7e7a94', e[2] > 0 ? X : X + 16 - w + 3, Y + i, w - 3, 2); } pr(c, snow ? '#ffffff' : '#93b85c', X + e[1], Y, 1, 16); });
      if (!gap(at(x, y - 1))) { pr(c, '#5c5872', X, Y, 16, 9); for (i = 0; i < 4; i++) pr(c, i % 2 ? '#7e7a94' : '#6a6680', X + i * 4, Y, 3, 6 + Math.floor(r() * 6)); }
      if (t === 6) {   // a rope bridge, planks set across the way Kreos walks
        for (i = 0; i < 4; i++) { pr(c, '#4a2e16', X + i * 4, Y, 4, 16); pr(c, (i + x) % 2 ? '#a87844' : '#94683c', X + i * 4, Y, 3, 16); pr(c, '#c4965c', X + i * 4, Y, 1, 16); }
        if (at(x, y - 1) !== 6) { pr(c, '#3a2412', X, Y, 16, 3); pr(c, '#e8d8a8', X, Y, 16, 1); pr(c, '#6a4420', X + 7, Y, 2, 5); } if (at(x, y + 1) !== 6) { pr(c, '#3a2412', X, Y + 13, 16, 3); pr(c, '#e8d8a8', X, Y + 13, 16, 1); pr(c, '#6a4420', X + 7, Y + 11, 2, 5); }
      } return;
    }
    worldTile(c, kind, land, x, y, kind(x, y), X, Y, r, v);
    if (t === 11 && walk(at(x, y + 1)) && at(x, y + 1) !== 6) {   // a bare rock face above the trail, with a ragged top
      var C = ['#4a4860', '#7c7890', '#918da6', '#b6b2c8']; for (i = 0; i < 8; i++) { var top = 1 + Math.floor(r() * 4), sh = Math.floor(r() * 3); pr(c, C[0], X + i * 2, Y + top, 2, 16 - top); pr(c, C[1 + (sh > 1 ? 1 : 0)], X + i * 2, Y + top + 1, 2, 11 + sh); pr(c, snow ? '#ffffff' : '#a8cc6c', X + i * 2, Y + top - 1, 2, 2); }
      pr(c, C[3], X + 2 + Math.floor(r() * 9), Y + 6, 4, 1); pr(c, C[0], X + 1 + Math.floor(r() * 9), Y + 9, 5, 1); pr(c, C[0], X + 3 + Math.floor(r() * 9), Y + 10, 1, 4);
    }
    if (kind(x, y) === 0 && walk(t) && at(x, y - 1) === 11) pr(c, 'rgba(20,24,60,.22)', X, Y, 16, 4);
    if (key === 'stargate' || key === 'farside') { if (t === 10 && v > 0.93) { pr(c, ['#ffe066', '#ff8ac0', '#ffffff', '#c8a0ff'][Math.floor(r() * 4)], X + 4, Y + 6, 3, 3); pr(c, '#ffd23f', X + 5, Y + 7, 1, 1); } }
  }
  // the wastelands: everything worn down to grays, each region with only a memory of its color (NOTE), which comes back for a moment when
  // Kreos feels the note in its string. GB: ground light, ground, tufts; road; its edge
  var WGB = [['#8b8690', '#86818b', '#a09aa6'], ['#8f958a', '#8a9085', '#abb0a2'], ['#827d78', '#7d7873', '#a09890'], ['#938b98', '#8e8693', '#b0a7b4'], ['#b3a794', '#aea28f', '#cbbfaa'], ['#7a8390', '#757e8b', '#98a2b0'], ['#5c5670', '#575168', '#787090']];
  // where the music is back: ground light, ground, tufts, road, its edge, flowers. BGRAY: paint it gray all the same, for while the color is still spreading
  var WCO = { 1: ['#7cbc52', '#75b44c', '#aedc72', '#e2c498', '#a88a68', ['#ff5a5a', '#ff7a6a', '#ffd23f', '#ffffff']], 4: ['#f0c47c', '#eabb70', '#fbe0a4', '#fae6c0', '#c49a5a', ['#4fb8ff', '#8ad8ff', '#4fb8ff', '#ff9ad0']], 2: ['#3f9a62', '#3a935b', '#74cf8e', '#d8c090', '#8a7450', ['#ffd23f', '#ffe98a', '#ff9a3a', '#ffffff']], 3: ['#a2d07c', '#98c872', '#d2f0a4', '#ecd2a4', '#b08a5c', ['#ff8ac0', '#8ad8ff', '#ffd23f', '#c08aff']] }, BGRAY = false;
  function backAt(b) { return !BGRAY && !!WCO[b] && M.played(S.realm, M.WASTE_ORDER[b - 1]); }
  function wgb(b) { return backAt(b) ? WCO[b] : WGB[b]; }
  var QUILT = [['#a2d07c', '#9ac874', '#cdeaa0'], ['#ecc98c', '#e6c284', '#fbe6b8'], ['#e6aeb4', '#e0a6ac', '#fad4d8'], ['#a8cde6', '#a0c5de', '#d4ecfa'], ['#c8b2e2', '#c0aada', '#e6d8f6']];
  function wasteTile(c, m, at, x, y, t, X, Y, r, v) {
    var b = m.b[y * m.w + x], G = wgb(b), back = backAt(b), i; if (back && b === 3 && (t === 0 || t === 3 || t === 4 || t === 7)) { var qx = x >> 2, qy = y >> 2, qc = QUILT[((qx * 3 + qy * 5 + (qx * qy) % 3) % 5 + 5) % 5]; G = [qc[0], qc[1], qc[2], G[3], G[4], G[5]]; } pr(c, G[(x + y) % 2], X, Y, 16, 16); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var a = x + d[0], z = y + d[1]; if (a < 0 || z < 0 || a >= m.w || z >= m.h) return; var o = m.b[z * m.w + a]; if (o === b) return; for (var q = 0; q < 9; q++) { var e = Math.floor(r() * 5), f = Math.floor(r() * 15); pr(c, wgb(o)[0], d[0] > 0 ? X + 14 - e : d[0] < 0 ? X + e : X + f, d[1] > 0 ? Y + 14 - e : d[1] < 0 ? Y + e : Y + f, 2, 2); } });
    if (t === 2 || t === 6 || t === 13) {   // the dark lake: still as ink, with a slow glint of the strings' light
      pr(c, '#252a44', X, Y, 16, 16); if (v < 0.4) pr(c, '#343a5c', X + 1 + Math.floor(r() * 7), Y + 2 + Math.floor(r() * 11), 8, 1); if (v > 0.95) pr(c, '#8a78b8', X + 5, Y + 7, 4, 1);
      if (t !== 6) [[0, -1, 0, 0, 16, 3], [0, 1, 0, 14, 16, 2], [-1, 0, 0, 0, 2, 16], [1, 0, 14, 0, 2, 16]].forEach(function (d) { var o = at(x + d[0], y + d[1]); if (o !== 2 && o !== 6 && o !== 13 && o !== -1) { pr(c, '#a8acb8', X + d[2], Y + d[3], d[4], d[5]); if (d[1] < 0) pr(c, '#171a2e', X, Y + 3, 16, 2); } });
      if (t === 6) { for (i = 0; i < 4; i++) { pr(c, '#3a3440', X, Y + i * 4, 16, 4); pr(c, (i + x) % 2 ? '#8c8488' : '#7e767c', X, Y + i * 4, 16, 3); } if (v < 0.12) pr(c, '#252a44', X + 4, Y + 4, 7, 3); } return; }
    if (t === 1) { pr(c, back ? G[3] : b === 4 ? '#c8bca6' : '#b2aca8', X, Y, 16, 16); [[0, -1, 0, 0, 16, 1], [0, 1, 0, 15, 16, 1], [-1, 0, 0, 0, 1, 16], [1, 0, 15, 0, 1, 16]].forEach(function (d) { var o = at(x + d[0], y + d[1]); if (o !== 1 && o !== 6) pr(c, back ? G[4] : '#78727a', X + d[2], Y + d[3], d[4], d[5]); }); if (v < 0.6) pr(c, back ? (v < 0.3 ? '#c0a074' : '#f4dcb4') : v < 0.3 ? '#9a949a' : '#ccc6c0', X + 3 + Math.floor(r() * 8), Y + 3 + Math.floor(r() * 9), 4, 1); return; }
    if (t === 5 && back && b === 4) { pr(c, '#5cc0e8', X, Y, 16, 16); pr(c, '#8adcf6', X + 2 + (x * 5 + y) % 7, Y + 3 + (y * 3) % 6, 6, 1); pr(c, '#d4f4ff', X + 4 + (x * 3) % 6, Y + 11, 4, 1); [[0, -1, 0, 0, 16, 2], [0, 1, 0, 14, 16, 2], [-1, 0, 0, 0, 2, 16], [1, 0, 14, 0, 2, 16]].forEach(function (d) { if (at(x + d[0], y + d[1]) !== 5) pr(c, '#d8a45c', X + d[2], Y + d[3], d[4], d[5]); }); return; }   // where the dust lay, shallow pools of rain
    if (t === 5 && back) { for (i = 0; i < 7; i++) { pr(c, i % 2 ? '#5a9a3a' : '#96d05c', X + 1 + i * 2, Y + 3 + (i * 5 + x) % 6, 1, 8); } return; }   // where the dust lay, tall grass
    if (t === 5) { pr(c, '#bfb29c', X, Y, 16, 16); pr(c, '#a89a84', X, Y + 4 + (x * 3 + y) % 4, 10, 1); pr(c, '#d6cab4', X + 5, Y + 10 + x % 3, 9, 1); if (v < 0.3) pr(c, '#a89a84', X + 8, Y + 2, 6, 1); return; }   // drifts of dust: slow going
    if (b === 4 && !back) { if (v < 0.55) { pr(c, '#877b6a', X + 2, Y + 3 + Math.floor(r() * 4), 7, 1); pr(c, '#877b6a', X + 8, Y + 5, 1, 6 + Math.floor(r() * 4)); pr(c, '#877b6a', X + 9, Y + 9, 6, 1); } }   // cracked clay
    else if (v < 0.42) { var gx = X + 2 + Math.floor(r() * 9), gy = Y + 4 + Math.floor(r() * 8); pr(c, G[2], gx, gy, 1, 3); pr(c, G[2], gx + 2, gy - 1, 1, 4); pr(c, G[2], gx + 4, gy + 1, 1, 2); if (back && v < (b === 4 ? 0.13 : b === 3 ? 0.09 : 0.2)) { var fc = G[5][Math.floor(r() * G[5].length)]; pr(c, fc, gx + 1, gy - 3, 3, 3); pr(c, fc, gx, gy - 2, 5, 1); pr(c, fc, gx + 2, gy - 4, 1, 5); pr(c, '#fff2a8', gx + 2, gy - 2, 1, 1); } else if (b === 1 && v < 0.12) { pr(c, '#c4c0c4', gx + 1, gy - 3, 3, 3); pr(c, '#8a848c', gx + 2, gy - 2, 1, 1); } if (b === 2 && !back && v < 0.1) { pr(c, '#5f5852', gx, gy, 6, 3); pr(c, '#a89c8c', gx, gy, 6, 1); } if (b === 3 && !back && v < 0.14) { pr(c, '#d4c8d8', gx, gy, 7, 1); pr(c, '#d4c8d8', gx + 6, gy + 1, 1, 3); pr(c, '#d4c8d8', gx + 2, gy + 3, 5, 1); } }
    if (back && b === 3 && t !== 1 && t !== 5) { if (x % 4 === 0) [1, 6, 11].forEach(function (q) { pr(c, 'rgba(255,255,255,.8)', X, Y + q, 1, 3); }); if (y % 4 === 0) [1, 6, 11].forEach(function (q) { pr(c, 'rgba(255,255,255,.8)', X + q, Y, 3, 1); }); }   // stitches
    if (t === 4) pr(c, 'rgba(40,34,56,.35)', X, Y + 11, 16, 5);
  }
  // the color spreading out from the string, when the music first comes back
  var BLOOM = null, BLOOMS = 5.5;
  function bloomR() { if (!BLOOM) return 1e9; var u = Math.min(1, (performance.now() / 1000 - BLOOM.at) / BLOOMS); return u * u * 26; }
  function bloomed(x, y) { return !BLOOM || Math.hypot(x + 0.5 - BLOOM.x, y + 0.5 - BLOOM.y) < bloomR(); }
  function wasteProp(b, k, v) {   // k 3: what once grew here. 4: rock
    if (k === 4) return spr('wrock' + (b === 4 ? 1 : b === 5 ? 2 : 0) + v, 20, 28, function (c) { var A = b === 4 ? ['#7e7260', '#a4967e', '#c8baa0'] : b === 5 ? ['#4c5264', '#6e7688', '#949cae'] : ['#5a5660', '#7e7a84', '#a6a2aa']; c.fillStyle = 'rgba(20,16,40,.35)'; c.fillRect(1, 25, 19, 3); plump(c, '#1c1830', 1, 7 + v * 4, 18, 20 - v * 4); plump(c, A[1], 2, 8 + v * 4, 16, 18 - v * 4); pr(c, A[2], 4, 10 + v * 4, 8, 4); pr(c, A[0], 12, 17, 4, 6); pr(c, A[0], 4, 21, 6, 2); });
    if (b === 2 && v) return spr('wstump', 22, 20, function (c) { c.fillStyle = 'rgba(20,16,40,.35)'; c.fillRect(1, 17, 20, 3); pr(c, '#1c1830', 3, 5, 16, 13); pr(c, '#1c1830', 1, 14, 20, 5); pr(c, '#6a625c', 4, 7, 14, 11); pr(c, '#6a625c', 2, 15, 18, 3); pr(c, '#8a8078', 4, 7, 4, 10); pr(c, '#1c1830', 3, 3, 16, 5); pr(c, '#b8ae9e', 4, 4, 14, 3); pr(c, '#8a8070', 8, 5, 6, 1); });
    if (b === 5) return spr('wreed' + v, 20, 26, function (c) { [3, 7, 11, 15].forEach(function (x, i) { var y = 4 + (i * 5 + v * 3) % 7; pr(c, '#1c1830', x - 1, y, 3, 26 - y); pr(c, '#70788a', x, y + 1, 1, 24 - y); if (i % 2) { pr(c, '#1c1830', x - 1, y - 3, 4, 8); pr(c, '#5a5664', x, y - 2, 2, 6); } }); });
    if (b === 4) return spr('wbone' + v, 22, 16, function (c) { c.fillStyle = 'rgba(20,16,40,.3)'; c.fillRect(1, 13, 20, 3); if (v) { [2, 8, 14].forEach(function (x) { pr(c, '#4c4438', x, 2, 5, 12); pr(c, '#d8ceb8', x + 1, 3, 3, 10); }); pr(c, '#4c4438', 0, 9, 21, 4); pr(c, '#d8ceb8', 1, 10, 19, 2); } else { plump(c, '#4c4438', 2, 5, 18, 10); plump(c, '#8c7e68', 3, 6, 16, 8); pr(c, '#b0a28a', 5, 7, 8, 2); } });   // old fence bits, half buried
    return spr('wtree' + v, 26, 34, function (c) { var K = '#1c1830', B = v ? '#6e686e' : '#7c767a', L = v ? '#8e888e' : '#9c969a'; c.fillStyle = 'rgba(20,16,40,.35)'; c.fillRect(5, 31, 17, 3); pr(c, K, 11, 10, 6, 23); [[4, 12, 9, 3], [3, 6, 3, 8], [15, 8, 8, 3], [21, 3, 3, 7], [8, 3, 3, 10], [12, 2, 3, 10], [16, 17, 7, 3], [21, 13, 3, 6]].forEach(function (q) { pr(c, K, q[0] - 1, q[1] - 1, q[2] + 2, q[3] + 2); }); pr(c, B, 12, 10, 4, 22); pr(c, L, 12, 10, 1, 22); [[4, 12, 9, 3], [3, 6, 3, 8], [15, 8, 8, 3], [21, 3, 3, 7], [8, 3, 3, 10], [12, 2, 3, 10], [16, 17, 7, 3], [21, 13, 3, 6]].forEach(function (q) { pr(c, B, q[0], q[1], q[2], q[3]); pr(c, L, q[0], q[1], q[2], 1); }); if (!v) { pr(c, '#b8b2b6', 5, 5, 3, 2); pr(c, '#b8b2b6', 18, 5, 3, 2); } });
  }
  function hutSpr(n, back) { if (back) return spr('wquilt' + n % 6, 76, 78, function (c) {   // mended: warm walls, lamps in the windows, and a patchwork roof, no two the same
    var x = 5, y = 76, w = 66, h = 28, i, j, C = ['#ff8a8a', '#ffd23f', '#7cd86a', '#6ac0ff', '#c08aff', '#ffb06a']; c.fillStyle = 'rgba(20,40,20,.35)'; c.fillRect(x + 3, y - 2, w + 3, 4); pr(c, '#1a1230', x - 1, y - h - 1, w + 2, h + 2); pr(c, '#fbeed4', x, y - h, w, h); pr(c, 'rgba(120,70,40,.2)', x, y - h, w, 5); pr(c, '#c8965a', x, y - 3, w, 3); [0, 22, 43, 63].forEach(function (q) { pr(c, '#c8965a', x + q, y - h, 3, h); });
    pr(c, '#1a1230', x + 27, y - 21, 14, 21); pr(c, C[n % 6], x + 28, y - 20, 12, 20); pr(c, 'rgba(255,255,255,.4)', x + 29, y - 19, 3, 18); pr(c, '#ffd23f', x + 37, y - 11, 2, 2); [8, 48].forEach(function (q) { pr(c, '#1a1230', x + q, y - 21, 11, 11); pr(c, '#ffe38a', x + q + 1, y - 20, 9, 9); pr(c, '#fff8d8', x + q + 2, y - 19, 3, 3); pr(c, '#c8965a', x + q + 5, y - 20, 1, 9); pr(c, C[(n + 3) % 6], x + q - 1, y - 9, 13, 2); });
    for (j = 0; j < 10; j++) { var ry = y - h - 36 + j * 4, ins = Math.max(0, 8 - j * 2) - 3, W2 = w - ins * 2; pr(c, '#1a1230', x + ins - 1, ry - 1, W2 + 2, 5); for (i = 0; i < W2; i += 9) { pr(c, C[(Math.floor(i / 9) * 2 + (j >> 1) * 3 + n) % 6], x + ins + i, ry, Math.min(9, W2 - i), 4); pr(c, 'rgba(255,255,255,.75)', x + ins + i, ry + (j % 2 ? 2 : 0), 1, 2); } if (j % 2 === 0) for (i = 2; i < W2 - 2; i += 5) pr(c, 'rgba(255,255,255,.75)', x + ins + i, ry, 2, 1); }
    pr(c, '#1a1230', x + 48, y - h - 45, 9, 14); pr(c, '#c87a5a', x + 49, y - h - 44, 7, 13); pr(c, '#e8a07a', x + 49, y - h - 44, 7, 2); });
    return spr('whut' + n % 3, 76, 78, function (c) {   // a house gone thin: threads where the walls have worn through
    var x = 5, y = 76, w = 66, h = 28, i, j, R0 = [['#6a6470', '#7e7884', '#9a94a0'], ['#6e6660', '#847a72', '#a0968c'], ['#606672', '#747a88', '#9298a4']][n % 3]; c.fillStyle = 'rgba(20,16,40,.4)'; c.fillRect(x + 3, y - 2, w + 3, 4); pr(c, '#1c1830', x - 1, y - h - 1, w + 2, h + 2); pr(c, '#c0b8bc', x, y - h, w, h); pr(c, 'rgba(60,40,70,.25)', x, y - h, w, 5);
    for (i = 0; i < 9; i++) for (j = 0; j < 3; j++) if ((i * 5 + j * 3 + n) % 4 === 0) { pr(c, '#9c949c', x + 3 + i * 7, y - h + 8 + j * 7, 5, 1); pr(c, '#9c949c', x + 5 + i * 7, y - h + 6 + j * 7, 1, 5); } pr(c, '#1c1830', x + 27, y - 21, 14, 21); pr(c, '#5a5058', x + 28, y - 20, 12, 20); pr(c, '#736870', x + 29, y - 19, 4, 18); [[8, 0], [48, 1]].forEach(function (q) { pr(c, '#1c1830', x + q[0], y - 21, 11, 11); pr(c, '#4a4660', x + q[0] + 1, y - 20, 9, 9); pr(c, '#8a84a0', x + q[0] + 2, y - 19, 3, 2); });
    for (j = 0; j < 10; j++) { var ry = y - h - 36 + j * 4, ins = Math.max(0, 8 - j * 2) - 3; pr(c, '#1c1830', x + ins - 1, ry - 1, w - ins * 2 + 2, 5); pr(c, R0[j % 2], x + ins, ry, w - ins * 2, 4); for (i = 0; i < w - ins * 2 - 3; i += 9) pr(c, R0[2], x + ins + i + (j % 2) * 3, ry, 4, 1); } pr(c, '#3a3448', x + 44, y - h - 22, 9, 7); pr(c, '#3a3448', x + 12, y - h - 12, 6, 5); [[46, -20], [50, -22], [14, -11]].forEach(function (q) { pr(c, '#d4ccd4', x + q[0], y - h + q[1] - 2, 1, 11); }); }); }
  function clueArt(c, k) {   // the instruments nobody plays any more
    var K = '#1c1830'; c.fillStyle = 'rgba(20,16,40,.35)'; c.fillRect(2, 21, 24, 3);
    if (k === 'meadow') { pr(c, K, 4, 6, 20, 16); plump(c, K, 3, 2, 22, 9); pr(c, '#8a7072', 5, 8, 18, 12); [6, 12, 18].forEach(function (x) { pr(c, '#c4b8a4', x, 9, 1, 10); }); plump(c, '#d4cabc', 4, 3, 20, 7); pr(c, K, 12, 3, 1, 3); pr(c, K, 13, 5, 1, 3); pr(c, K, 14, 7, 1, 3); }
    if (k === 'stumpwood') for (var i = 0; i < 22; i++) { pr(c, K, 2 + i, 17 - Math.floor(i * 0.5) - 1, 2, 7); pr(c, i % 5 === 3 && i > 4 ? '#3a3440' : '#a89878', 2 + i, 18 - Math.floor(i * 0.5), 2, 4); pr(c, '#c8bc9c', 2 + i, 18 - Math.floor(i * 0.5), 2, 1); }
    if (k === 'threadbare') { pr(c, K, 2, 12, 14, 6); pr(c, '#a09474', 3, 13, 13, 4); [[14, 10, 10], [17, 8, 14], [20, 6, 18], [23, 5, 19]].forEach(function (q) { pr(c, K, q[0], q[1] - 1, 4, q[2] + 1); pr(c, '#b4a884', q[0], q[1], 3, q[2] - 1); }); pr(c, '#6c6250', 20, 14, 3, 4); plump(c, K, 5, 15, 9, 8); pr(c, '#a09474', 7, 17, 5, 4); pr(c, K, 8, 18, 3, 2); }
    if (k === 'dustflats') { plump(c, K, 3, 3, 22, 20); plump(c, '#94866e', 4, 4, 20, 18); plump(c, '#d0c6b4', 7, 7, 14, 12); [[3, 11], [12, 2], [22, 11], [12, 20], [6, 5], [19, 5]].forEach(function (q) { pr(c, K, q[0], q[1], 4, 4); pr(c, '#c4bca8', q[0] + 1, q[1] + 1, 2, 2); }); }
    if (k === 'darklake') { plump(c, K, 2, 11, 13, 12); plump(c, K, 10, 7, 11, 11); plump(c, '#7c6a68', 3, 12, 11, 10); plump(c, '#8c7a76', 11, 8, 9, 9); pr(c, K, 9, 13, 2, 5); for (var j = 0; j < 9; j++) { pr(c, K, 17 + j, 9 - j, 3, 4); pr(c, '#5a4c50', 17 + j, 10 - j, 2, 2); } pr(c, '#4a3e44', 8, 14, 5, 3); }
  }
  var HEARD_NOTE = { at: -99, region: null };
  function noteSound(ks) { var R = realmAudio(); if (R) ks.forEach(function (k, i) { R.snd.string(k, R.ac.currentTime + 0.05 + i * 0.42, R.fx); }); }   // one note, or all five, plucked
  // strings of light coming down out of the sky, the storm round the tower, dust on the wind
  function wasteSky(c, m, cx, cy, t) {
    var tt = prefs.reducedMotion ? 0 : t, S0 = M.WASTE.storm, i; c.save(); c.scale(PX, PX); var ox = cx / PX, oy = cy / PX;
    var sx = (S0[0] + 0.5) * 16 - ox, sy = (S0[1] + 0.5) * 16 - oy, R0 = (S0[2] - 1.4) * 16;
    if (!S.realm.beaten.wastesboss && sx > -R0 - 90 && sx < 410 + R0 && sy > -R0 - 90 && sy < 314 + R0) for (i = 0; i < 126; i++) { var lane = i % 3, a = i / 126 * 6.283 + tt * (0.16 + lane * 0.05), rr = R0 + (lane - 1) * 15, px = sx + Math.cos(a) * rr, py = sy + Math.sin(a) * rr; if (px < -60 || px > 380 || py < -40 || py > 264) continue; if (S.realm.hushed && Math.sin(a) > 0.93) continue; c.globalAlpha = 0.88; c.drawImage(puffSpr(i % 3), Math.round(px - 42), Math.round(py - 15)); }
    c.globalAlpha = 1; if (!S.realm.beaten.wastesboss && !prefs.reducedMotion && Math.hypot(RW.x - S0[0], RW.y - S0[1]) < 32 && (t % 5.3) < 0.09) { c.fillStyle = 'rgba(220,200,255,.16)'; c.fillRect(0, 0, 320, 224); }   // far lightning, seldom and soft
    m.things.forEach(function (q) { if (q.type !== 'string') return; var X = Math.round((q.x + 0.5) * 16 - ox), Y = Math.round((q.y + 0.3) * 16 - oy); if (X < -140 || X > 460 || Y < -20 || Y > 460) return; var got = S.realm.notes[q.region], col = got ? M.WASTES[q.region].color : '#dcb0ff', dx = (S0[0] - q.x) * 0.9, w = Math.sin(tt * (got ? 5 : 1.4)) * (got ? 1.4 : 0.6); for (i = 0; i < 60; i++) { var u = i / 60, yy = Y - i * 8; var lx = Math.round(X + dx * u * u * 3 + Math.sin(i * 0.5) * w); c.globalAlpha = 0.3 - u * 0.15; pr(c, col, lx - 2, yy - 8, 5, 8); c.globalAlpha = 1 - u * 0.4; pr(c, col, lx, yy - 8, 2, 8); } for (i = 0; i < 3; i++) { var v = (tt * 0.22 + i / 3) % 1; c.globalAlpha = 0.9 * (1 - v); pr(c, '#ffffff', Math.round(X + dx * v * v * 3) - 1, Y - Math.round(v * 480), 3, 3); } c.globalAlpha = 1; });
    var N = HEARD_NOTE, e = performance.now() / 1000 - N.at; if (N.region && e < 4) { var T = m.things.filter(function (q) { return q.id === 'string_' + N.region; })[0]; if (T) { var gx = (T.x + 0.5) * 16 - ox, gy = (T.y + 1) * 16 - oy, rd = prefs.reducedMotion ? 110 : 20 + e * 70, g = c.createRadialGradient(gx, gy, 2, gx, gy, rd), C = [1, 3, 5].map(function (i) { return parseInt(M.WASTES[N.region].color.slice(i, i + 2), 16); }).join(','), al = Math.min(1, e * 3) * Math.max(0, 1 - e / 4); g.addColorStop(0, 'rgba(' + C + ',' + (0.55 * al).toFixed(2) + ')'); g.addColorStop(0.8, 'rgba(' + C + ',' + (0.3 * al).toFixed(2) + ')'); g.addColorStop(1, 'rgba(' + C + ',0)'); c.fillStyle = g; c.fillRect(0, 0, 320, 224); for (i = 0; i < 12; i++) { var an = i * 0.524 + e * 0.4, z = Math.min(rd * 0.8, 90); c.globalAlpha = al; pr(c, M.WASTES[N.region].color, gx + Math.cos(an) * z, gy + Math.sin(an) * z * 0.7, 3, 3); } c.globalAlpha = 1; } }
    var hr = M.WASTE_ORDER[M.wasteRegion(m, RW.x, RW.y) - 1], home = M.played(S.realm, hr) && !BLOOM; WLIFT += ((home ? 1 : 0) - WLIFT) * 0.04; if (BLOOM) { var bx = BLOOM.x * 16 - ox, by = BLOOM.y * 16 - oy, br = bloomR() * 16; c.save(); c.globalAlpha = Math.max(0, 0.8 - br / 520); c.strokeStyle = '#fff2c8'; c.lineWidth = 4; c.beginPath(); c.arc(bx, by, br, 0, 7); c.stroke(); for (i = 0; i < 40; i++) { var ba = i * 2.4 + tt * 0.5; pr(c, WCO[BLOOM.b][5][i % 4], bx + Math.cos(ba) * br * (0.7 + (i % 5) * 0.08), by + Math.sin(ba) * br * (0.7 + (i % 5) * 0.08), 3, 3); } c.restore(); if (BLOOM.b === 4) for (i = 0; i < 90; i++) { var rx = (i * 53 + tt * 60) % 340 - 10, ry = (i * 89 + tt * 420) % 236 - 6; if (Math.hypot(rx - bx, ry - by) < br) pr(c, i % 3 ? '#a8dcff' : '#ffffff', Math.round(rx), Math.round(ry), 1, 6); } }
    if (BLOOM && BLOOM.b === 2) for (i = 0; i < 46; i++) { var la = i * 1.7 + tt * 1.1, lr = br * ((i * 37 % 100) / 100); pr(c, ['#74cf8e', '#aedc72', '#ffd23f'][i % 3], Math.round(bx + Math.cos(la) * lr), Math.round(by + Math.sin(la) * lr * 0.8), i % 2 ? 4 : 3, 2); }   // leaves, all in a whirl
    if (WLIFT > 0.3 && hr === 'stumpwood' && !prefs.reducedMotion) for (i = 0; i < 16; i++) { c.globalAlpha = WLIFT * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i * 1.9))); if (i % 3) pr(c, '#fff2a0', Math.round(((i * 83 + Math.sin(t * 0.5 + i) * 20) % 320 + 320) % 320), Math.round(((i * 57 + Math.cos(t * 0.6 + i * 2) * 14) % 224 + 224) % 224), 2, 2); else pr(c, '#8ada8a', Math.round((i * 97 + t * 9) % 340 - 10), Math.round((i * 61 + t * 16) % 236 - 6), 4, 2); } c.globalAlpha = 1;   // fireflies, and a leaf now and then
    if (WLIFT > 0.3 && hr === 'dustflats' && !prefs.reducedMotion) { c.globalAlpha = WLIFT * 0.5; for (i = 0; i < 26; i++) pr(c, '#c8ecff', Math.round((i * 53 + tt * 30) % 340 - 10), Math.round((i * 89 + tt * 300) % 236 - 6), 1, 5); c.globalAlpha = 1; }   // a light rain, that never quite stops
    var inside = Math.hypot(RW.x - S0[0], RW.y - S0[1]) < S0[2]; c.globalAlpha = 1 - WLIFT; c.fillStyle = inside ? 'rgba(48,26,84,.2)' : 'rgba(120,116,134,.12)'; c.fillRect(0, 0, 320, 224); if (!prefs.reducedMotion) { c.fillStyle = 'rgba(226,218,214,.4)'; for (i = 0; i < 26; i++) c.fillRect(Math.round((i * 97 + t * (22 + i % 5 * 9)) % 340 - 10), Math.round((i * 61 + Math.sin(t * 0.8 + i) * 6 + 224) % 224), i % 4 ? 2 : 5, 1); } c.globalAlpha = 1; if (WLIFT > 0.3 && hr === 'meadow' && !prefs.reducedMotion) for (i = 0; i < 14; i++) { c.globalAlpha = WLIFT; pr(c, ['#ff7a6a', '#ffe066', '#ffffff'][i % 3], Math.round((i * 97 + t * (10 + i % 4 * 5)) % 340 - 10), Math.round((i * 61 + t * 7 + Math.sin(t + i) * 8) % 230), 2, 2); } c.globalAlpha = 1;   // petals, where there was dust
    c.restore();
  }
  var WLIFT = 0;
  // what grows on the slopes beside the trail: peaks and boulders, pines, and only low things right below it, so the way stays in view
  function skyProp(m, x, y, key) {
    var i = y * m.w + x, t = m.t[i], open = function (a, b) { var q = m.t[b * m.w + a]; return q === 10 || q === 5 || q === 6; }, gap = function (a) { return m.t[y * m.w + a] === 13 || m.t[y * m.w + a] === 6; };
    if ((t !== 11 && t !== 12) || m.solid[i] || (y + 1 < m.h && open(x, y + 1)) || gap(x - 1) || gap(x + 1)) return null;
    var h = ((x * 73 + y * 151 + x * y * 7) % 97 + 97) % 97, b = skyLand(key, y); if (y > 0 && (open(x, y - 1) || (y > 1 && open(x, y - 2)))) return h % 5 < 3 ? rockSpr(b === 3 ? 0 : 5, 1) : null;
    if (h % 7 === 0) return null; if (b === 3) return h % 3 ? rockSpr(3, h % 2) : treeSpr(3, 0); return h % 5 < 2 ? rockSpr(3, h % 2) : h % 5 === 2 ? rockSpr(0, h % 2) : pineSpr(h % 2);
  }
  // the dwarven kingdom under the mountain: rough gray rock in the wild caves, great cut stones everywhere the dwarves built, and
  // their runes over all of it. The runes are a made-up alphabet, five dots by five
  var GLYPHS = ['#####,#....,#.###,#...#,###.#', '#.#.#,#.#.#,#.###,#....,####.', '##.##,#...#,..#..,#...#,##.##', '###..,#.#..,#.###,#...#,#####', '..#..,.#.#.,#.#.#,.#.#.,..#..', '#####,..#..,#.#.#,..#..,#####', '.###.,#...#,#.#.#,#...#,#.#.#', '#...#,#.#.#,###.#,....#,#####', '#.###,#.#.#,#.#.#,#.#.#,###.#', '.#.#.,#####,.#.#.,##.##,.#.#.'].map(function (g) { return g.split(','); });
  function glyph(c, n, x, y, col, k) { var G = GLYPHS[n % GLYPHS.length], j, i; c.fillStyle = col; k = k || 1; for (j = 0; j < 5; j++) for (i = 0; i < 5; i++) if (G[j][i] === '#') c.fillRect(x + i * k, y + j * k, k, k); }
  function runesOf(m) {   // where every rune is, worked out once for each map: [x, y in big pixels, which rune, color, size]
    if (m.runes) return m.runes; var out = m.runes = [], w = m.w, x, y, t, at = function (a, b) { return a < 0 || b < 0 || a >= w || b >= m.h ? -1 : m.t[b * w + a]; }, n = 0, CY = '#6ae8ff', GO = '#ffc65a';
    var busy = function (a, b) { return m.things.some(function (q) { return Math.abs(q.x - a) < 1.5 && Math.abs(q.y - b) < 1.5; }); };
    for (y = 0; y < m.h; y++) for (x = 0; x < w; x++) { t = at(x, y); n = (x * 31 + y * 57 + x * y) % 97; if (busy(x, y)) continue; var f = at(x, y + 1);
      if (t === 11 && (f === 5 || f === 6 || f === 4)) out.push([x * 16 + 5, y * 16 + 6, n, CY, 1]);   // along the walls
      else if (t === 11 && f === 10 && n % 2 === 0) out.push([x * 16 + 5, y * 16 + 6, n, CY, 1]);   // here and there in the wild caves
      else if (t === 5 && (((at(x - 1, y) === 5 && at(x + 1, y) === 5) && at(x, y - 1) === 5 && at(x, y + 1) === 5 && at(x, y - 2) !== 5 && at(x, y + 2) !== 5 && x % 3 === 0) || (at(x, y - 1) === 5 && at(x, y + 1) === 5 && at(x - 1, y) === 5 && at(x + 1, y) === 5 && at(x - 2, y) !== 5 && at(x + 2, y) !== 5 && y % 3 === 0))) out.push([x * 16 + 5, y * 16 + 5, n, GO, 1]);   // down the middle of the roads
    }
    (m.halls || []).forEach(function (H, h) { var cx = (H.x + H.w / 2) * 16, cy = (H.y + H.h / 2) * 16, R = Math.min(H.w, H.h) * 16 * 0.3, k = 14 + (h % 3) * 2, i; for (i = 0; i < k; i++) out.push([Math.round(cx + Math.cos(i / k * 6.283) * R) - 2, Math.round(cy + Math.sin(i / k * 6.283) * R) - 2, i * 3 + h, CY, 1]); out.push([cx - 7, cy - 7, h * 2 + 1, GO, 3]); });   // a ring of runes on the floor of every hall
    return out;
  }
  var RGLOW = {};
  function runeGlow(col) { if (!RGLOW[col]) { var k = RGLOW[col] = document.createElement('canvas'); k.width = k.height = 32; var c = k.getContext('2d'), g = c.createRadialGradient(16, 16, 1, 16, 16, 16), n = parseInt(col.slice(1), 16), q = (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255); g.addColorStop(0, 'rgba(' + q + ',.5)'); g.addColorStop(1, 'rgba(' + q + ',0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); } return RGLOW[col]; }
  function drawRunes(c, m, cx, cy, t, dark) {   // they wake up as Kreos comes near. dark: a second time over the dark, so they shine from far off
    var kx = HK.x / PX, ky = HK.y / PX, ox = cx / PX, oy = cy / PX, who = dark ? RW.foes.map(function (o) { return [o.x * 16 - ox, o.y * 16 - oy - 12]; }) : null; c.save(); c.scale(PX, PX);
    runesOf(m).forEach(function (q, i) { var x = Math.round(q[0] - ox), y = Math.round(q[1] - oy), z = q[4] * 5; if (x < -20 || y < -20 || x > 336 || y > 240) return; var d = Math.hypot(x + z / 2 - kx, y + z / 2 - ky), near = Math.max(0, 1 - d / 105);
      if (dark && (d < 100 || who.some(function (f) { return Math.abs(f[0] - x) < 26 && Math.abs(f[1] - y) < 24; }))) return;
      var a = (dark ? 0.34 : 0.5) + near * 0.5 + (prefs.reducedMotion ? 0 : 0.12 * Math.sin(t * 1.6 + i * 1.3)); if (!dark) glyph(c, q[2], x, y + 1, '#1a2030', q[4]);
      c.globalAlpha = a * (dark ? 0.55 : 0.8); var gz = 22 + z; c.drawImage(runeGlow(q[3]), x + z / 2 - gz / 2, y + z / 2 - gz / 2, gz, gz); c.globalAlpha = Math.min(1, a); glyph(c, q[2], x, y, q[3], q[4]); if (near > 0.45 && !dark) { c.globalAlpha = (near - 0.45) * 1.2; glyph(c, q[2], x, y, '#f0fdff', q[4]); } c.globalAlpha = 1; });
    c.restore();
  }
  function deepTile(c, m, at, x, y, t, X, Y, r) {
    var U = UNDER.deeps, hue = U.wall, f = U.floor, i, j, v = r(), S1 = '#232938';
    if (t === 11) { var fr = at(x, y + 1);
      if (fr === 10) { pr(c, S1, X, Y, 16, 16); for (i = 0; i < 8; i++) { var tp = Math.floor(r() * 4); pr(c, hue[Math.floor(r() * 3)], X + i * 2, Y + tp, 2, 14 - Math.floor(r() * 3) - tp); if (r() < 0.5) pr(c, hue[3], X + i * 2, Y + tp, 2, 1); } pr(c, S1, X + 2 + Math.floor(r() * 8), Y + 5 + Math.floor(r() * 5), 5, 1); return; }   // rough cave rock
      if (fr === 5 || fr === 6 || fr === 4) { pr(c, S1, X, Y, 16, 16); var big = x % 2 === 0; pr(c, '#a4aec4', X, Y, 16, 2); pr(c, '#7a849c', X, Y + 2, 16, 1); pr(c, big ? hue[1] : hue[0], X + (big ? 1 : 0), Y + 4, 15, 9); pr(c, hue[3], X + (big ? 1 : 0), Y + 4, 15, 1); pr(c, hue[2], X + (big ? 1 : 0), Y + 11, 15, 2); pr(c, '#8a94aa', X, Y + 14, 16, 1); if (v < 0.2) pr(c, hue[2], X + 9, Y + 6, 4, 1); return; }   // great cut blocks, with a ledge above and a step below
      pr(c, '#0a0d16', X, Y, 16, 16); pr(c, '#1e2432', X + 1, Y + 1, 14, 14); if (v < 0.4) pr(c, '#2a3244', X + 3, Y + 4, 8, 4); return; }
    if (t === 10) { pr(c, f[0], X, Y, 16, 16); for (i = 0; i < 5; i++) pr(c, r() < 0.5 ? f[1] : f[2], X + Math.floor(r() * 11), Y + Math.floor(r() * 13), 5, 3); if (v < 0.18) { pr(c, '#2c3342', X + 5, Y + 8, 6, 3); pr(c, hue[0], X + 5, Y + 6, 5, 3); pr(c, hue[3], X + 5, Y + 6, 3, 1); } }   // the cave floor: worn rock and pebbles
    else if (t === 5) { pr(c, '#2e3546', X, Y, 16, 16); pr(c, '#7c869c', X, Y, 15, 15); pr(c, v < 0.5 ? '#8892a8' : '#828ca2', X + 1, Y + 1, 13, 13); pr(c, '#a0aabf', X + 1, Y + 1, 13, 1); [[0, -1, 0, 0, 16, 3], [0, 1, 0, 13, 16, 3], [-1, 0, 0, 0, 3, 16], [1, 0, 13, 0, 3, 16]].forEach(function (d) { var o = at(x + d[0], y + d[1]); if (o === 11 || o === 13) { pr(c, '#4a5266', X + d[2], Y + d[3], d[4], d[5]); pr(c, '#bcc6d8', X + d[2], Y + d[3], d[4] > 3 ? 16 : 1, d[4] > 3 ? 1 : 16); } }); }   // the road: pale paving with a raised curb
    else { pr(c, '#232938', X, Y, 16, 16); var a = x % 2, b = y % 2, sl = ((x >> 1) + (y >> 1)) % 2 ? '#606a80' : '#586278'; pr(c, sl, X + (a ? 0 : 1), Y + (b ? 0 : 1), a ? 15 : 15, b ? 15 : 15); if (!b) pr(c, '#7a849c', X + (a ? 0 : 1), Y + 1, 15, 1); if (!a) pr(c, '#6e788e', X + 1, Y + (b ? 0 : 1), 1, 15); if (v < 0.1) { pr(c, '#3c4458', X + 4, Y + 5, 6, 1); pr(c, '#3c4458', X + 9, Y + 6, 1, 4); }
      if (at(x, y - 1) === 13) { pr(c, '#a4aec4', X, Y, 16, 3); pr(c, '#4a5266', X, Y + 3, 16, 1); } if (at(x, y + 1) === 13) { pr(c, '#4a5266', X, Y + 12, 16, 4); pr(c, '#a4aec4', X, Y + 12, 16, 1); } }   // the halls: slabs two paces wide, and low walls where a bridge crosses the chasm
    if (at(x, y - 1) === 11) pr(c, 'rgba(6,8,20,.42)', X, Y, 16, 5);
  }
  function dungeonTile(c, m, at, x, y, t, X, Y, r, key) {
    if (key === 'deeps' && t !== 12 && t !== 13 && t !== 14 && t !== 15) return deepTile(c, m, at, x, y, t, X, Y, r);
    var U = UNDER[key], hue = U.wall, f = U.floor, v = +key[1];
    if (t === 13) { pr(c, '#07040f', X, Y, 16, 16); if (r() < 0.2) pr(c, '#1a1230', X + 4, Y + 6, 3, 2); return; }   // a chasm: a long way down
    if (t === 14) { pr(c, '#1c4a7a', X, Y, 16, 16); pr(c, '#2c6aa8', X + 1, Y + 1, 14, 14); if (r() < 0.4) pr(c, '#8ac8ff', X + 3 + Math.floor(r() * 8), Y + 4 + Math.floor(r() * 8), 4, 1); return; }   // an underground pool
    if (t === 15) { pr(c, '#7a1a0a', X, Y, 16, 16); pr(c, '#e8501a', X + 1, Y + 1, 14, 14); pr(c, '#ffb020', X + 4, Y + 4, 8, 6); pr(c, '#fff2a8', X + 6, Y + 6, 3, 2); return; }   // forge fire
    if (t === 12) return pr(c, '#0c0820', X, Y, 16, 16);
    if (t === 11) {
      var front = at(x, y + 1); if (front === 10 || front === 5 || front === 6) {
        pr(c, '#0c0820', X, Y, 16, 16); for (var j = 0; j < 2; j++) for (var i = 0; i < 3; i++) { var bx = i * 8 - (j ? 4 : 0), a = Math.max(0, bx), w = Math.min(16, bx + 7) - a; if (w > 0) { pr(c, hue[Math.floor(r() * 3)], X + a, Y + j * 7 + 1, w, 6); pr(c, hue[3], X + a, Y + j * 7 + 1, Math.max(1, w - 2), 1); } }
        var tk = themeOf(key); if (tk === 'v0' && r() < 0.6) { var rx = X + 2 + Math.floor(r() * 10); pr(c, '#8a5a2a', rx, Y, 2, 12); pr(c, '#b07c40', rx, Y, 1, 12); pr(c, '#62c25a', rx - 2, Y + 8, 3, 2); pr(c, '#62c25a', rx + 2, Y + 5, 3, 2); }   // roots
        if (tk === 'v1' && r() < 0.45) { pr(c, '#e8c078', X + 4, Y + 3, 8, 9); pr(c, ['#3a8ad8', '#c23a44', '#2a8a6a'][Math.floor(r() * 3)], X + 6, Y + 4, 4, 3); pr(c, '#6a4420', X + 5, Y + 9, 6, 1); }   // painted signs
        if (tk === 'v2') for (i = 0; i < 3; i++) { var il = 3 + Math.floor(r() * 7); pr(c, '#e8f8ff', X + 1 + i * 5, Y, 3, il); pr(c, '#a8d8ff', X + 2 + i * 5, Y + il, 1, 3); }   // icicles
        if (tk === 'v3' && r() < 0.6) { var sx = X + 2 + Math.floor(r() * 9); pr(c, '#8ad86a', sx, Y, 4, 6 + Math.floor(r() * 7)); pr(c, '#c8ff9a', sx, Y, 1, 6); }   // slime
        if (tk === 'v4' && r() < 0.3) { pr(c, '#ffd23f', X + 5, Y + 4, 4, 3); pr(c, '#fff2a8', X + 5, Y + 4, 2, 1); pr(c, '#ffb020', X + 10, Y + 9, 3, 2); }   // gold in the rock
      } else { pr(c, 'rgb(' + U.dark + ')', X, Y, 16, 16); pr(c, mix(hue[2], '#0c0820', 0.68), X + 1, Y + 1, 14, 14); if (r() < 0.3) pr(c, mix(hue[0], '#0c0820', 0.55), X + 4, Y + 5, 6, 3); } return;
    }
    var tn = r(); pr(c, mix(f[2], '#0c0820', 0.6), X, Y, 16, 16); pr(c, f[Math.floor(tn * 3)], X + 1, Y + 1, 14, 14); pr(c, f[3], X + 1, Y + 1, 13, 1); if (r() < 0.1) { pr(c, mix(f[2], '#0c0820', 0.4), X + 5, Y + 5, 5, 1); pr(c, mix(f[2], '#0c0820', 0.4), X + 8, Y + 6, 1, 4); } if (r() < 0.05) pr(c, U.bit, X + 3, Y + 9, 5, 3);
    if (t === 5) {
      if (v === 0) { for (i = 0; i < 4; i++) { pr(c, '#2c5a24', X + i * 4, Y + 2 + (i % 2) * 6, 6, 3); pr(c, '#4a8a34', X + 1 + i * 4, Y + 2 + (i % 2) * 6, 3, 1); pr(c, '#1c3a18', X + 2 + i * 4, Y + (i % 2) * 8, 1, 4); } if (tn < 0.2) pr(c, '#ff5a8a', X + 7, Y + 6, 3, 3); }
      if (v === 1) { pr(c, '#e0b468', X, Y, 16, 16); pr(c, '#c8964a', X + 2, Y + 4 + y % 2 * 5, 9, 1); pr(c, '#f4d490', X + 5, Y + 9 - y % 2 * 5, 8, 1); }
      if (v === 2) { pr(c, '#a8e0ff', X, Y, 16, 16); pr(c, '#8accf4', X + 8, Y + 8, 8, 8); pr(c, '#ffffff', X + 3, Y + 3, 5, 1); pr(c, '#ffffff', X + 2, Y + 4, 2, 3); if (tn < 0.3) pr(c, '#e8f8ff', X + 9, Y + 11, 5, 1); }
      if (v === 3) { pr(c, '#3a7a5a', X, Y, 16, 16); pr(c, '#5aa070', X + 3, Y + 4, 6, 1); pr(c, '#2c6448', X + 8, Y + 10, 6, 2); if (tn < 0.25) { pr(c, '#9ae07a', X + 5, Y + 8, 4, 4); pr(c, '#d8ffb8', X + 6, Y + 9, 1, 1); } }
      if (v === 4) { pr(c, '#6a4420', X + 1, Y + 2, 14, 3); pr(c, '#6a4420', X + 1, Y + 10, 14, 3); pr(c, '#d8dce8', X + 3, Y, 2, 16); pr(c, '#d8dce8', X + 11, Y, 2, 16); pr(c, '#8a90a8', X + 5, Y, 1, 16); pr(c, '#8a90a8', X + 13, Y, 1, 16); }
    }
    if (at(x, y - 1) === 11) pr(c, 'rgba(8,4,24,.4)', X, Y, 16, 5);
  }
  // what stands about in each dungeon
  function propSpr(key, v) {
    return spr('prop' + key + v, 20, 30, function (c) {
      c.fillStyle = 'rgba(10,6,24,.4)'; c.fillRect(1, 26, 18, 4); var K = '#1a1230';
      if (key === 'deeps') { pr(c, K, 2, 24, 16, 5); pr(c, '#7a849c', 3, 25, 14, 3); pr(c, K, 4, 2, 12, 23); pr(c, K, 6, 0, 8, 3); pr(c, '#747c92', 5, 3, 10, 22); pr(c, '#747c92', 7, 1, 6, 2); pr(c, '#a4aec4', 5, 3, 2, 22); pr(c, '#586074', 13, 3, 2, 22); [4, 11, 18].forEach(function (y, i) { glyph(c, i * 3 + v * 4 + 1, 8, y, i === 1 ? '#ffc65a' : '#6ae8ff'); }); return; }   // a standing stone, carved all the way down
      var tk = themeOf(key); if (tk === 'v0') { pr(c, K, 7, 14, 6, 15); pr(c, '#f4e4c8', 8, 14, 4, 14); plump(c, K, 0, 3, 20, 14); plump(c, v ? '#c23a6a' : '#7a4ad8', 1, 4, 18, 11); pr(c, v ? '#ff9ac0' : '#b48cff', 4, 5, 6, 2); [[5, 9], [12, 7], [9, 11]].forEach(function (q) { pr(c, '#fff8d8', q[0], q[1], 3, 2); }); }   // glowing mushrooms
      if (tk === 'v1') { if (v) { pr(c, K, 5, 2, 10, 27); pr(c, '#d8a458', 6, 3, 8, 25); pr(c, '#f4d490', 6, 3, 2, 25); pr(c, K, 3, 0, 14, 5); pr(c, '#e8c078', 4, 1, 12, 3); pr(c, '#3a8ad8', 6, 9, 8, 2); pr(c, '#c23a44', 6, 15, 8, 2); } else { plump(c, K, 2, 8, 16, 21); plump(c, '#c8784a', 3, 9, 14, 19); pr(c, K, 5, 4, 10, 5); pr(c, '#e8a070', 6, 5, 8, 3); pr(c, '#f4d490', 4, 14, 12, 2); pr(c, '#3a8ad8', 4, 19, 12, 2); } }   // pillars and jars
      if (tk === 'v2') { [[6, 0, 8, 29], [1, 10, 6, 19], [13, 13, 6, 16]].forEach(function (q) { pr(c, K, q[0], q[1] + 2, q[2], q[3] - 2); pr(c, K, q[0] + 2, q[1], q[2] - 4, 3); pr(c, '#8cd0ff', q[0] + 1, q[1] + 3, q[2] - 2, q[3] - 4); pr(c, '#e8f8ff', q[0] + 1, q[1] + 3, 2, q[3] - 6); }); }   // ice crystals
      if (tk === 'v3') { if (v) { [3, 8, 13].forEach(function (x, i) { pr(c, K, x - 1, 4 + i * 2, 4, 25 - i * 2); pr(c, '#62a04a', x, 5 + i * 2, 2, 24 - i * 2); pr(c, K, x - 2, 2 + i * 2, 6, 9); pr(c, '#8a5430', x - 1, 3 + i * 2, 4, 7); }); } else { plump(c, K, 0, 10, 20, 19); plump(c, '#5a6a50', 1, 11, 18, 17); pr(c, '#8ad86a', 2, 11, 15, 5); pr(c, '#8ad86a', 5, 15, 3, 6); pr(c, '#8ad86a', 12, 15, 2, 4); } }   // reeds, and slimy stones
      if (tk === 'v4') { if (v) { pr(c, K, 1, 11, 18, 16); pr(c, '#8a5a2a', 2, 12, 16, 12); pr(c, '#b07c40', 2, 12, 16, 3); pr(c, '#ffd23f', 4, 8, 5, 5); pr(c, '#ffd23f', 10, 7, 5, 6); pr(c, '#fff2a8', 5, 8, 2, 2); [4, 12].forEach(function (x) { plump(c, K, x - 2, 22, 8, 8); pr(c, '#8a90a8', x, 24, 4, 4); }); } else { [[2, 20, 16, 9], [4, 12, 12, 9], [6, 5, 8, 8]].forEach(function (q, i) { plump(c, K, q[0] - 1, q[1] - 1, q[2] + 2, q[3] + 1); plump(c, ['#8a8078', '#9c9288', '#b0a698'][i], q[0], q[1], q[2], q[3] - 1); }); } }   // mine carts and stacked stones
    });
  }
  function castleTile(c, at, x, y, t, X, Y) {
    if (t === 11) { pr(c, '#2a1a4a', X, Y, 16, 16); if (at(x, y + 1) !== 11 && at(x, y + 1) !== -1) { pr(c, '#8f86b8', X, Y, 16, 16); for (var j = 0; j < 2; j++) { pr(c, '#b8b0dc', X + (j ? 8 : 0), Y + j * 8, 7, 7); pr(c, '#a49ccc', X + (j ? 0 : 8), Y + j * 8, 7, 7); } if (x % 4 === 1) { pr(c, '#1a1230', X + 2, Y, 12, 15); pr(c, '#b8304a', X + 3, Y, 10, 13); pr(c, '#ffd23f', X + 6, Y + 3, 4, 5); } } return; }
    pr(c, (x + y) % 2 ? '#d8d0ec' : '#b4a8d4', X, Y, 16, 16); pr(c, 'rgba(255,255,255,.4)', X, Y, 15, 1); if (t === 1) { pr(c, '#b8304a', X, Y, 16, 16); pr(c, '#d84a62', X + 3, Y + (y % 2) * 8, 10, 4); pr(c, '#ffd23f', x % 2 ? X : X + 13, Y, 3, 16); }
  }
  function treeSpr(b, v) {
    return spr('tree' + b + v, 24, 30, function (c) {
      if (b === 2) { if (v) { pr(c, '#1c4a30', 9, 6, 8, 22); pr(c, '#3f9a5a', 10, 7, 5, 20); pr(c, '#1c4a30', 3, 12, 7, 5); pr(c, '#1c4a30', 3, 8, 5, 8); pr(c, '#3f9a5a', 4, 9, 3, 6); pr(c, '#1c4a30', 16, 14, 6, 5); pr(c, '#1c4a30', 18, 9, 5, 9); pr(c, '#3f9a5a', 19, 10, 3, 6); pr(c, '#ff8ac0', 10, 4, 5, 3); } else { pr(c, '#5a3a20', 10, 10, 5, 19); pr(c, '#b8804a', 11, 10, 3, 18); [[1, 6, 10, 4], [13, 6, 10, 4], [4, 2, 8, 4], [12, 2, 8, 4], [2, 10, 5, 3], [18, 10, 5, 3]].forEach(function (q) { pr(c, '#1c5a38', q[0], q[1], q[2], q[3]); pr(c, '#4ab06a', q[0] + 1, q[1], q[2] - 2, 2); }); } return; }
      if (b === 3) { pr(c, '#3a2030', 10, 24, 5, 5); [[2, 18, 20, 8], [4, 11, 16, 8], [7, 4, 10, 8], [10, 1, 4, 4]].forEach(function (q) { pr(c, '#0e3a4a', q[0], q[1], q[2], q[3]); pr(c, '#1c6a6a', q[0] + 1, q[1] + 1, q[2] - 2, q[3] - 2); pr(c, '#f4faff', q[0] + 1, q[1], q[2] - 6, 3); }); return; }
      if (b === 4) { pr(c, '#2a2420', 10, 8, 5, 21); pr(c, '#6a5a48', 11, 9, 2, 19); [[4, 8, 7, 2], [14, 5, 7, 2], [3, 5, 2, 4], [20, 2, 2, 4], [14, 14, 5, 2]].forEach(function (q) { pr(c, '#2a2420', q[0], q[1], q[2], q[3]); }); pr(c, '#7a9a50', 3, 10, 2, 8); pr(c, '#7a9a50', 18, 7, 2, 9); return; }
      pTree(c, 12, 28, b === 1 && v === 1);
    });
  }
  function pineSpr(v) { return spr('pine' + v, 24, 30, function (c) { c.fillStyle = 'rgba(14,20,60,.35)'; c.fillRect(3, 27, 18, 3); pr(c, '#3a2030', 10, 23, 5, 6); (v ? [[2, 17, 20, 8], [4, 10, 16, 8], [7, 3, 10, 8], [10, 0, 4, 4]] : [[3, 19, 18, 6], [5, 13, 14, 7], [7, 7, 10, 7], [9, 3, 6, 5]]).forEach(function (q) { pr(c, '#12382c', q[0], q[1], q[2], q[3]); pr(c, v ? '#2a7048' : '#35804e', q[0] + 1, q[1] + 1, q[2] - 2, q[3] - 2); pr(c, '#6ab868', q[0] + 2, q[1] + 1, Math.max(2, q[2] - 11), 2); }); }); }
  function rockSpr(b, v) {
    return spr('rock' + b + v, 20, 28, function (c) { var A = [['#4a4a5c', '#7a7a90', '#a8a8bc'], ['#3a4a50', '#62767a', '#90a6a6'], ['#8a5a34', '#c08a50', '#e8b878'], ['#4a5478', '#7a88b0', '#a8b6d8'], ['#3c4438', '#64705a', '#8c987c'], ['#5c5a44', '#8c8a68', '#b8b690']][b], tall = b === 3; c.fillStyle = 'rgba(14,20,60,.35)'; c.fillRect(1, 25, 19, 3);
      if (tall) { for (var y = 0; y < 26; y++) { var w = 2 + Math.floor(y * 0.72), x = 10 - (w >> 1); pr(c, '#1a1a34', x - 1, y + 1, w + 2, 1); pr(c, A[1], x, y + 1, w, 1); pr(c, A[2], x, y + 1, Math.ceil(w * 0.4), 1); if (y < 9 - (v ? 2 : 0)) pr(c, '#ffffff', x, y + 1, w, 1); } } else { plump(c, '#1a1a34', 1, 9 + v * 2, 18, 18 - v * 2); plump(c, A[1], 2, 10 + v * 2, 16, 16 - v * 2); pr(c, A[2], 5, 12 + v * 2, 7, 4); pr(c, A[0], 12, 18, 4, 5); pr(c, A[0], 5, 21, 5, 2); } });
  }
  function houseSpr(q) {
    if (q.kind === 'lot') return spr('lot', 90, 84, function (c) {   // bare ground marked out with stakes and string, and a sign
      pr(c, 'rgba(120,80,40,.25)', 6, 22, 78, 60); [[6, 22], [80, 22], [6, 76], [80, 76]].forEach(function (p) { pr(c, '#1a1230', p[0] - 1, p[1] - 9, 5, 12); pr(c, '#c8964a', p[0], p[1] - 8, 3, 10); });
      pr(c, '#f4f0ff', 8, 16, 74, 1); pr(c, '#f4f0ff', 8, 70, 74, 1); pr(c, '#f4f0ff', 7, 16, 1, 55); pr(c, '#f4f0ff', 81, 16, 1, 55);
      pr(c, '#1a1230', 43, 44, 3, 14); pr(c, '#8a5a2a', 44, 45, 1, 12); pr(c, '#1a1230', 37, 36, 15, 10); pr(c, '#f2dcb8', 38, 37, 13, 8); pr(c, 'rgba(120,80,40,.35)', 38, 44, 13, 1);   // a small blank sign
      [[20, 54], [60, 34], [64, 60], [16, 34]].forEach(function (p) { pr(c, '#7a5a34', p[0], p[1], 3, 2); pr(c, '#4a8a34', p[0] + 8, p[1] + 6, 2, 3); }); });
    if (q.kind === 'smithy') return spr('smithy', 90, 84, function (c) {   // a stone forge: open at the front, a fire inside, an anvil outside
      var x = 5, y = 82, w = 80, h = 32, i, j; c.fillStyle = 'rgba(14,20,60,.4)'; c.fillRect(x + 3, y - 2, w + 4, 5);
      pr(c, '#1a1230', x + 58, y - h - 46, 16, 40); for (j = 0; j < 6; j++) { pr(c, j % 2 ? '#7a7c94' : '#8e90a8', x + 59, y - h - 45 + j * 6, 14, 5); pr(c, '#a8aac0', x + 59, y - h - 45 + j * 6, 14, 1); } pr(c, '#1a1230', x + 56, y - h - 48, 20, 5); pr(c, '#9698b0', x + 57, y - h - 47, 18, 3);
      pr(c, '#1a1230', x - 1, y - h - 1, w + 2, h + 2); for (j = 0; j < 5; j++) for (i = -1; i < 9; i++) { var bx = x + i * 10 + (j % 2 ? 5 : 0), a = Math.max(x, bx), e = Math.min(x + w, bx + 9); if (e > a) { pr(c, ['#7a7c94', '#8486a0', '#70728a'][(i * 3 + j * 5 + 9) % 3], a, y - h + j * 6 + 1, e - a, 5); pr(c, '#9ea0b8', a, y - h + j * 6 + 1, e - a, 1); } }
      for (i = 0; i < 22; i++) { var ww = 34 + Math.round(12 * i / 22); pr(c, '#1a1230', x + w / 2 - ww - 1, y - h - 23 + i, ww * 2 + 2, 1); pr(c, i % 6 < 1 ? '#2c2f44' : i % 6 < 4 ? '#454a66' : '#3a3e58', x + w / 2 - ww, y - h - 23 + i, ww * 2, 1); } pr(c, '#5a607e', x + 6, y - h - 23, 68, 1);
      pr(c, '#1a1230', x + 20, y - 27, 38, 28); pr(c, '#2a1a1c', x + 21, y - 26, 36, 27); pr(c, '#5a2418', x + 27, y - 18, 24, 18); pr(c, '#e8501a', x + 30, y - 13, 18, 11); pr(c, '#ffb020', x + 33, y - 10, 12, 8); pr(c, '#fff2a8', x + 36, y - 7, 6, 5); pr(c, '#4a4c62', x + 27, y - 3, 24, 4); pr(c, '#8a5a2a', x + 19, y - 28, 40, 3); pr(c, '#b07c40', x + 19, y - 28, 40, 1);
      pr(c, '#1a1230', x + 5, y - 22, 11, 12); pr(c, '#c8a878', x + 6, y - 21, 9, 10); pr(c, '#5a5c74', x + 7, y - 19, 7, 2); pr(c, '#5a5c74', x + 9, y - 17, 3, 2); pr(c, '#5a5c74', x + 8, y - 15, 5, 2);   // a sign with an anvil on it
      pr(c, '#1a1230', x + 1, y - 9, 18, 11); pr(c, '#5a5c74', x + 2, y - 8, 16, 4); pr(c, '#9ea0b8', x + 2, y - 8, 16, 1); pr(c, '#4a4c62', x + 7, y - 4, 6, 3); pr(c, '#5a5c74', x + 5, y - 1, 10, 2); [[63, 8], [69, 8], [66, 13]].forEach(function (b) { plump(c, '#1a1230', x + b[0], y - b[1], 9, 9); plump(c, '#3a3a4a', x + b[0] + 1, y - b[1] + 1, 7, 7); }); });   // the anvil, and a heap of coal
    if (q.kind === 'stable') return spr('stable' + q.roof, 90, 84, function (c) {   // a wide barn door, hay, and a horse looking out
      var R0 = { blue: ['#1c2f86', '#2f55c8', '#6a94f2'], red: ['#7a1c34', '#c23a44', '#f27a6a'], green: ['#14564a', '#1f8a68', '#62cc94'], purple: ['#43207c', '#7038b8', '#a878ea'] }[q.roof || 'red'], x = 5, y = 82, w = 80, h = 30, i;
      c.fillStyle = 'rgba(14,20,60,.4)'; c.fillRect(x + 3, y - 2, w + 4, 5);
      pr(c, '#1a1230', x - 1, y - h - 1, w + 2, h + 2); pr(c, R0[1], x, y - h, w, h); for (i = 0; i < 10; i++) pr(c, R0[0], x + 2 + i * 8, y - h, 1, h); pr(c, '#f2dcb8', x, y - h, w, 2); pr(c, '#f2dcb8', x, y - 2, w, 2);
      for (i = 0; i < 24; i++) { var ww = Math.round(40 * i / 24); pr(c, '#1a1230', x + w / 2 - ww - 3, y - h - 26 + i, ww * 2 + 6, 1); pr(c, i % 6 < 3 ? R0[0] : R0[1], x + w / 2 - ww - 2, y - h - 26 + i, ww * 2 + 4, 1); }
      pr(c, '#1a1230', x + 26, y - 26, 28, 26); pr(c, '#3a2418', x + 27, y - 25, 26, 25); pr(c, '#f2dcb8', x + 27, y - 25, 26, 2); pr(c, '#f2dcb8', x + 27, y - 25, 2, 25); pr(c, '#f2dcb8', x + 51, y - 25, 2, 25); for (i = 0; i < 2; i++) { pr(c, '#f2dcb8', x + 28, y - 23 + i * 10, 24, 2); }
      pr(c, '#1a1230', x + 35, y - 24, 12, 13); pr(c, '#c8964a', x + 36, y - 23, 10, 11); pr(c, '#1a1230', x + 38, y - 20, 2, 2); pr(c, '#5a3a22', x + 36, y - 25, 3, 5); pr(c, '#5a3a22', x + 43, y - 25, 3, 5); pr(c, '#e8a07a', x + 39, y - 15, 5, 3);   // the horse
      [[x + 4, y - 10], [x + 62, y - 10]].forEach(function (p) { pr(c, '#1a1230', p[0] - 1, p[1] - 1, 15, 11); pr(c, '#e8c060', p[0], p[1], 13, 9); pr(c, '#c8963a', p[0], p[1] + 3, 13, 1); pr(c, '#c8963a', p[0], p[1] + 6, 13, 1); });   // hay bales
      pr(c, '#1a1230', x + 32, y - h - 18, 16, 12); pr(c, '#2a1a10', x + 33, y - h - 17, 14, 10); });
    return spr('house' + q.roof + (q.who || ''), 90, 84, function (c) { pHouse(c, 5, 82, 80, q.roof, '#f2dcb8', q.who === 'trader' ? 'potion' : q.who === 'kit' ? 'sword' : null); }); }
  function castleSpr() {
    return spr('castle', 216, 190, function (c) { var i, j, wall = function (x, y, w, h) { pr(c, '#1a1230', x - 1, y - 1, w + 2, h + 1); pr(c, '#a49ccc', x, y, w, h); for (j = 0; j < h / 6; j++) for (i = -1; i < w / 11; i++) { var bx = x + i * 11 + (j % 2 ? 5 : 0), a = Math.max(x, bx), e = Math.min(x + w, bx + 10); if (e > a) pr(c, (i * 7 + j * 5) % 3 ? '#b8b0dc' : '#a8a0cc', a, y + j * 6, e - a, Math.min(5, h - j * 6)); } }, teeth = function (x, y, w) { for (i = 0; i < w; i += 8) { pr(c, '#1a1230', x + i - 1, y - 6, 7, 7); pr(c, '#c8c0e8', x + i, y - 5, 5, 6); } }, tower = function (x, y, w, h, col) { wall(x, y, w, h); for (var q = 0; q < 26; q++) { var ww = Math.round(w / 2 * q / 26) + 2; pr(c, '#1a1230', x + w / 2 - ww - 2, y - 27 + q, ww * 2 + 4, 1); pr(c, col[q % 4 < 2 ? 0 : 1], x + w / 2 - ww - 1, y - 27 + q, ww * 2 + 2, 1); } pr(c, '#1a1230', x + w / 2 - 1, y - 38, 2, 12); pr(c, '#ffd23f', x + w / 2 + 1, y - 38, 9, 6); pr(c, '#1a1230', x + w / 2 - 4, y + 12, 8, 13); pr(c, '#ffe38a', x + w / 2 - 3, y + 13, 6, 11); }, B = ['#3a5ad8', '#2c46b0'], V = ['#b8304a', '#8c2038'];
      tower(66, 46, 26, 70, B); tower(124, 46, 26, 70, B); wall(52, 84, 112, 60); teeth(52, 84, 112); tower(92, 60, 32, 60, V); wall(14, 120, 188, 68); teeth(14, 120, 188); tower(4, 86, 30, 102, V); tower(182, 86, 30, 102, V);
      [52, 152].forEach(function (x) { pr(c, '#1a1230', x - 1, 130, 14, 32); pr(c, '#b8304a', x, 130, 12, 28); pr(c, '#ffd23f', x + 4, 136, 4, 14); pr(c, '#ffd23f', x + 2, 138, 8, 1); pr(c, '#ffd23f', x + 2, 143, 8, 1); });   // banners with a ruler on them
      pr(c, '#1a1230', 88, 142, 40, 48); pr(c, '#d8d0ec', 90, 144, 36, 46); pr(c, '#1a1230', 94, 150, 28, 40); pr(c, '#3a2418', 95, 152, 26, 38); for (i = 0; i < 5; i++) pr(c, '#5a5a70', 97 + i * 5, 152, 2, 38); for (i = 0; i < 5; i++) pr(c, '#5a5a70', 95, 156 + i * 7, 26, 2); });
  }
  var DOORCOL = [['#1f8a68', '#62cc94'], ['#c87a2a', '#ffc070'], ['#3a6ad8', '#9ac0ff'], ['#7038b8', '#c090f8'], ['#c23a6a', '#ff9ac0']];
  function thingSpr(q) {
    var op = S.realm.opened[q.id]; if (q.type === 'door') return spr('door' + q.n + (op ? 'o' : ''), 30, 40, function (c) { var D = DOORCOL[q.n]; plump(c, '#1a1230', 1, 2, 28, 42); plump(c, '#c8bce4', 2, 3, 26, 40); pr(c, '#1a1230', 5, 8, 20, 32); if (op) { pr(c, '#07040f', 6, 9, 18, 31); pr(c, '#ffe066', 13, 4, 4, 3); return; } pr(c, D[0], 6, 9, 18, 31); pr(c, D[1], 7, 10, 3, 28); pr(c, '#1a1230', 14, 9, 2, 31); pr(c, '#1a1230', 9, 17, 12, 12); pr(c, '#ffe066', 14, 18, 2, 10); pr(c, '#ffe066', 10, 22, 10, 2); pr(c, '#ffe066', 12, 20, 6, 6); pr(c, '#1a1230', 14, 22, 2, 3); pr(c, '#ffe066', 13, 4, 4, 3); });
    if (q.type === 'cave') return spr('cave', 44, 46, function (c) { for (var i = 0; i < 5; i++) { var w = 21 - Math.max(0, 3 - i) * 4; pr(c, '#1a1230', 22 - w, 4 + i * 9, w * 2, 10); pr(c, i % 2 ? '#b0a4d0' : '#c8bce4', 23 - w, 5 + i * 9, w * 2 - 2, 8); } pr(c, '#4fd1ff', 20, 1, 5, 5); pr(c, '#120a24', 11, 14, 22, 32); pr(c, '#120a24', 14, 10, 16, 5); pr(c, '#2c1c50', 13, 38, 18, 3); pr(c, '#45307a', 12, 43, 20, 3); });
    if (q.type === 'chest') return spr('chest' + (op ? 'o' : ''), 18, 17, function (c) { pr(c, '#1a1230', 0, 2, 18, 15); pr(c, '#8a4a2a', 1, 3, 16, 13); pr(c, '#b8703a', 1, 3, 16, 4); pr(c, '#ffd23f', 3, 3, 2, 13); pr(c, '#ffd23f', 13, 3, 2, 13); if (op) { pr(c, '#07040f', 1, 5, 16, 5); } else { pr(c, '#1a1230', 1, 8, 16, 1); pr(c, '#ffd23f', 7, 6, 4, 5); pr(c, '#1a1230', 8, 8, 2, 2); } });
    if (q.type === 'mtnroad') return spr('mtnroad' + (M.allKnightsHome(S.realm) ? 'o' : ''), 30, 40, function (c) { var o = M.allKnightsHome(S.realm); plump(c, '#1a1230', 1, 2, 28, 42); plump(c, '#c8bce4', 2, 3, 26, 40); pr(c, '#1a1230', 5, 8, 20, 32); pr(c, o ? '#9ad0ff' : '#5a4a8a', 6, 9, 18, 31); if (o) { pr(c, '#e8f0fc', 6, 26, 18, 14); pr(c, '#7a7488', 8, 16, 6, 10); pr(c, '#7a7488', 13, 12, 9, 14); pr(c, '#fff', 15, 12, 4, 3); } else { pr(c, '#ffd23f', 10, 18, 10, 2); pr(c, '#ffd23f', 14, 14, 2, 10); } });
    if (q.type === 'wastes') return spr('wastes' + (M.passageOpen(S) ? 2 : S.realm.told ? 1 : 0), 60, 54, function (c) {   // a timber-propped tunnel, half dug out. Once Kreos knows about the tower, a dusty red light comes through the cracks
      var far = S.realm.told, i, thru = M.passageOpen(S); plump(c, '#1a1a34', 0, 0, 60, 60); plump(c, '#8c8a68', 1, 1, 58, 58); plump(c, '#a4a27c', 3, 2, 34, 24); pr(c, '#b8b690', 10, 4, 14, 2); pr(c, '#5c5a44', 42, 14, 9, 3); pr(c, '#5c5a44', 4, 26, 6, 3);
      pr(c, '#1a1230', 11, 12, 38, 42); pr(c, '#170f1c', 12, 13, 36, 41); if (far) { pr(c, '#4a1c2c', 18, 18, 24, 20); pr(c, '#8a3a34', 22, 20, 16, 13); pr(c, '#d8784a', 26, 22, 8, 7); }
      [[10, 10, 5, 44], [45, 10, 5, 44]].forEach(function (b) { pr(c, '#1a1230', b[0] - 1, b[1], b[2] + 2, b[3]); pr(c, '#8a5a2a', b[0], b[1], b[2], b[3]); pr(c, '#b07c40', b[0], b[1], 1, b[3]); }); pr(c, '#1a1230', 6, 7, 48, 8); pr(c, '#a06a34', 7, 8, 46, 6); pr(c, '#c8904c', 7, 8, 46, 1); [12, 46].forEach(function (x) { pr(c, '#4a4c62', x, 10, 2, 2); });
      pr(c, '#1a1230', 28, 15, 5, 8); pr(c, '#ffb020', 29, 17, 3, 4); pr(c, '#fff2a8', 30, 18, 1, 2);   // a lantern
      if (thru) { pr(c, '#4a4658', 16, 18, 28, 36); pr(c, '#8a8694', 19, 21, 22, 33); pr(c, '#b8b2bc', 22, 24, 16, 14); pr(c, '#8f958a', 19, 38, 22, 16); pr(c, '#c4beba', 25, 38, 10, 16); pr(c, '#dcb0ff', 33, 24, 1, 12); [[8, 46, 9], [44, 47, 8]].forEach(function (b) { plump(c, '#1a1230', b[0] - 1, b[1] - 1, b[2] + 2, 9); plump(c, '#8a8070', b[0], b[1], b[2], 7); }); return; }
      [[15, 38, 14], [29, 35, 15], [38, 41, 11], [21, 44, 14], [33, 46, 13], [14, 47, 10]].forEach(function (b) { plump(c, '#1a1230', b[0] - 1, b[1] - 1, b[2] + 2, 11); plump(c, '#8a8070', b[0], b[1], b[2], 9); pr(c, '#b0a690', b[0] + 2, b[1] + 1, b[2] - 6, 2); }); });
    if (q.type === 'clue' && S.realm.band[q.region]) return spr('cluegone', 28, 25, function (c) { c.fillStyle = 'rgba(40,30,56,.28)'; c.beginPath(); c.ellipse(14, 19, 11, 4, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.ellipse(14, 18, 8, 2.5, 0, 0, 7); c.fill(); });
    if (q.type === 'clue') return spr('clue' + q.region, 28, 25, function (c) { clueArt(c, q.region); });
    if (q.type === 'towerdoor') return spr('towerdoor', 34, 44, function (c) { plump(c, '#0c0820', 0, 0, 34, 50); plump(c, '#5c4c8c', 1, 1, 32, 48); pr(c, '#0c0820', 4, 6, 26, 38); pr(c, '#3a2a58', 5, 7, 24, 37); [9, 15, 21].forEach(function (x) { pr(c, '#4c3a70', x, 7, 4, 37); }); pr(c, '#ffd8ff', 5, 42, 24, 2); [[11, 16], [14, 14], [17, 13], [20, 14], [23, 16]].forEach(function (p, i) { pr(c, M.WASTES[M.WASTE_ORDER[i]].color, p[0] - 1, p[1], 2, 14); }); });
    if (q.type === 'stormgate') return null;
    if (q.type === 'string') { var nt = !!S.realm.notes[q.region]; return spr('string' + q.region + (nt ? 1 : 0), 26, 24, function (c) { var K = '#1c1830', C = nt ? M.WASTES[q.region].color : '#dcb0ff'; c.fillStyle = 'rgba(20,16,40,.4)'; c.fillRect(1, 21, 24, 3); plump(c, K, 1, 10, 24, 13); plump(c, '#76707e', 2, 11, 22, 11); pr(c, '#9c96a4', 4, 12, 11, 2); pr(c, '#565060', 15, 17, 7, 3); pr(c, K, 9, 3, 8, 11); pr(c, '#b0aab8', 10, 4, 6, 9); pr(c, K, 11, 5, 4, 5); pr(c, C, 12, 0, 2, 10); pr(c, C, 10, 9, 6, 1); [5, 19].forEach(function (x) { pr(c, C, x, 16, 2, 2); }); }); }   // a stone peg, with a string of light tied to it
    if (q.type === 'pass') { var clear = M.allKnightsHome(S.realm); return spr('pass' + (clear ? 'o' : ''), 44, 46, function (c) { for (var i = 0; i < 5; i++) { var w = 21 - Math.max(0, 3 - i) * 4; pr(c, '#1a1230', 22 - w, 4 + i * 9, w * 2, 10); pr(c, i % 2 ? '#8a849a' : '#a8a2b8', 23 - w, 5 + i * 9, w * 2 - 2, 8); } pr(c, clear ? '#9ad0ff' : '#3a3050', 11, 14, 22, 32);
      if (clear) { pr(c, '#e8f0fc', 11, 30, 22, 16); pr(c, '#7a7488', 13, 20, 7, 10); pr(c, '#7a7488', 21, 16, 10, 14); pr(c, '#fff', 23, 16, 5, 3); pr(c, '#c8aa80', 19, 34, 6, 12); return; }
      [[12, 30, 9], [20, 26, 10], [26, 32, 8], [16, 38, 10], [28, 40, 7], [11, 42, 6]].forEach(function (b) { pr(c, '#1a1230', b[0] - 1, b[1] - 1, b[2] + 2, b[2] - 1); pr(c, '#8a8070', b[0], b[1], b[2], b[2] - 3); pr(c, '#b0a690', b[0], b[1], b[2] - 2, 2); }); pr(c, '#ffd23f', 33, 22, 8, 6); pr(c, '#1a1230', 36, 28, 2, 16); pr(c, '#1a1230', 34, 24, 4, 1); }); }
    if (q.type === 'seal') { var lit = !!S.realm.seals[q.n]; return spr('seal' + q.n + (lit ? 'o' : ''), 22, 22, function (c) { pr(c, '#1a1230', 2, 4, 18, 18); pr(c, lit ? '#ffd23f' : '#6a6478', 3, 5, 16, 16); pr(c, lit ? '#fff8c0' : '#8a849a', 5, 7, 12, 12); var st = [[10, 8], [11, 10], [14, 10], [12, 13], [13, 16], [10, 14], [7, 16], [8, 13], [6, 10], [9, 10]]; c.fillStyle = lit ? '#e8a020' : '#4a4458'; c.beginPath(); st.forEach(function (p, i) { if (i) c.lineTo(p[0] + 0.5, p[1]); else c.moveTo(p[0] + 0.5, p[1]); }); c.closePath(); c.fill(); }); }
    if (q.type === 'route') { var opn = M.passOpen(S.realm), up = q.to === 'heights'; return spr('route' + q.to + (opn ? 'o' : ''), 40, 44, function (c) { for (var i = 0; i < 5; i++) { var w = 19 - Math.max(0, 3 - i) * 4; pr(c, '#1a1230', 20 - w, 2 + i * 9, w * 2, 10); pr(c, up ? (i % 2 ? '#e8f0fc' : '#ffffff') : (i % 2 ? '#6a5646' : '#7a664c'), 21 - w, 3 + i * 9, w * 2 - 2, 8); } if (opn) { pr(c, up ? '#9ad0ff' : '#120a24', 10, 14, 20, 30); if (up) { pr(c, '#ffffff', 10, 30, 20, 14); pr(c, '#a88a62', 17, 22, 6, 22); } else { pr(c, '#ffd23f', 18, 20, 4, 4); } } else { pr(c, '#5a4a8a', 10, 14, 20, 30); pr(c, '#ffd23f', 19, 22, 2, 14); pr(c, '#ffd23f', 13, 28, 14, 2); } }); }
    if (q.type === 'find') return !M.findWanted(S, q) ? null : q.job === 'tongs' ? spr('tongs', 20, 18, function (c) { c.fillStyle = 'rgba(14,20,60,.3)'; c.fillRect(2, 15, 16, 3); [[3, 3, 1], [14, 3, -1]].forEach(function (p) { for (var i = 0; i < 12; i++) { pr(c, '#1a1230', p[0] - 1 + p[2] * Math.round(i * 0.75), p[1] + i, 5, 3); } }); [[3, 3, 1], [14, 3, -1]].forEach(function (p) { for (var i = 0; i < 12; i++) pr(c, i < 5 ? '#c4cede' : '#8a94aa', p[0] + p[2] * Math.round(i * 0.75), p[1] + i, 3, 2); }); pr(c, '#ffd23f', 8, 8, 3, 3); }) : spr('ore' + q.bit, 20, 17, function (c) { c.fillStyle = 'rgba(8,4,24,.4)'; c.fillRect(1, 14, 18, 3); plump(c, '#1a1230', 1, 3, 18, 13); plump(c, '#6a6e88', 2, 4, 16, 11); pr(c, '#9ea4bc', 5, 5, 7, 2); [[5, 8], [11, 6], [13, 10], [8, 11]].forEach(function (p) { pr(c, '#ffb84a', p[0], p[1], 3, 2); pr(c, '#fff2c0', p[0], p[1], 1, 1); }); });
    if (q.type === 'sign') return spr('signpost', 26, 30, function (c) { c.fillStyle = 'rgba(14,20,60,.3)'; c.fillRect(6, 27, 15, 3); pr(c, '#1a1230', 11, 12, 5, 17); pr(c, '#8a5a2a', 12, 13, 3, 15); pr(c, '#b07c40', 12, 13, 1, 15); pr(c, '#1a1230', 0, 1, 26, 14); pr(c, '#e8c890', 1, 2, 24, 12); pr(c, '#f8e4b8', 1, 2, 24, 2); pr(c, '#c89a5a', 1, 12, 24, 2); [[4, 5, 17], [4, 8, 13]].forEach(function (l) { pr(c, '#7a4a34', l[0], l[1], l[2], 1); }); pr(c, '#8a90a8', 2, 3, 1, 1); pr(c, '#8a90a8', 23, 3, 1, 1); });
    if (q.type === 'trailback' || q.type === 'trailexit') {   // the ways out: walk right through
      var shut = q.type === 'trailexit' && !S.realm.beaten[S.realm.map + 'boss'], dw = S.realm.map === 'deeps', snowy = S.realm.map === 'heights';
      if (q.dir === 's') return spr('gap' + S.realm.map + q.to + (shut ? 'x' : ''), 104, 46, function (c) {   // between two rocks, off the edge of the map
        if (q.to === 'deeps') { [0, 1, 2, 3, 4].forEach(function (i) { pr(c, ['#7c869c', '#5c667c', '#3e4658', '#242a3a', '#10131e'][i], 28, 28 + i * 4, 48, 4); pr(c, ['#a4aec4', '#7c869c', '#5c667c', '#3a4256', '#1c2130'][i], 28, 28 + i * 4, 48, 1); }); }   // steps, going down into the dark
        [4, 76].forEach(function (x, n) { if (q.to === 'deeps') { pr(c, '#1a1230', x, 2, 24, 44); pr(c, '#747c92', x + 1, 3, 22, 42); pr(c, '#a4aec4', x + 1, 3, 3, 42); pr(c, '#586074', x + 18, 3, 5, 42); pr(c, '#1a1230', x - 2, 0, 28, 7); pr(c, '#98a2b8', x - 1, 1, 26, 5); [10, 19, 28, 37].forEach(function (y, i) { glyph(c, i * 3 + n * 4, x + 10, y, i % 2 ? '#ffc65a' : '#6ae8ff'); }); return; }
          plump(c, '#1a1230', x - 2, 10, 28, 36); plump(c, '#7a7c94', x - 1, 11, 26, 34); plump(c, '#9698b0', x + 1, 12, 15, 20); pr(c, '#c0c2d6', x + 4, 15, 7, 2); pr(c, '#56586e', x + 15, 24, 6, 2); pr(c, '#56586e', x + 6, 34, 8, 2); pr(c, '#56586e', x + 13, 38, 2, 5); plump(c, '#1a1230', x + (n ? -8 : 16), 30, 16, 16); plump(c, '#8a8ca4', x + (n ? -7 : 17), 31, 14, 14); pr(c, '#b0b2c8', x + (n ? -4 : 20), 33, 5, 2); pr(c, '#6a9a44', x + 2, 9, 14, 3); pr(c, '#8ab85c', x + 4, 8, 8, 2); });
        if (shut) [[30, 24, 18], [46, 20, 20], [60, 26, 16], [38, 32, 16], [54, 33, 15]].forEach(function (b) { plump(c, '#1a1230', b[0] - 1, b[1] - 1, b[2] + 2, 15); plump(c, '#8a8070', b[0], b[1], b[2], 13); pr(c, '#b0a690', b[0] + 3, b[1] + 2, b[2] - 9, 2); }); });
      if (q.type === 'trailexit') return spr('fargate' + (shut ? 'x' : ''), 76, 62, function (c) {   // the dwarves' Far Gate
        pr(c, '#1a1230', 2, 6, 72, 56); pr(c, '#747c92', 3, 7, 70, 55); pr(c, '#a4aec4', 3, 7, 70, 2); pr(c, '#1a1230', 0, 0, 76, 9); pr(c, '#98a2b8', 1, 1, 74, 7); pr(c, '#c4cede', 1, 1, 74, 1); for (var i = 0; i < 8; i++) glyph(c, i * 3 + 1, 6 + i * 9, 2, i % 3 ? '#6ae8ff' : '#ffc65a'); [6, 63].forEach(function (x, n) { for (var j = 0; j < 6; j++) glyph(c, j * 2 + n, x, 14 + j * 8, '#6ae8ff'); });
        pr(c, '#1a1230', 15, 14, 46, 48); if (shut) { pr(c, '#586074', 16, 15, 21, 47); pr(c, '#4c5466', 39, 15, 21, 47); pr(c, '#98a2b8', 16, 15, 21, 1); pr(c, '#98a2b8', 39, 15, 21, 1); glyph(c, 1, 19, 28, '#ffc65a', 3); glyph(c, 6, 42, 28, '#ffc65a', 3); } else { pr(c, '#bfe4ff', 16, 15, 44, 47); pr(c, '#e8f6ff', 16, 15, 44, 14); pr(c, '#8a9ac8', 22, 32, 14, 10); pr(c, '#8a9ac8', 34, 28, 18, 14); pr(c, '#82c45a', 16, 42, 44, 20); pr(c, '#e2c498', 30, 42, 14, 20); pr(c, '#586074', 16, 15, 4, 47); pr(c, '#586074', 56, 15, 4, 47); } });
      return spr('caveout', 56, 48, function (c) {   // a rough cave mouth, with daylight outside
        plump(c, '#141a28', 0, 0, 56, 56); plump(c, '#666e82', 1, 1, 54, 54); plump(c, '#7c849a', 3, 2, 34, 26); pr(c, '#98a2b8', 10, 4, 16, 2); pr(c, '#4c5466', 40, 14, 8, 2); pr(c, '#4c5466', 4, 26, 6, 2); plump(c, '#141a28', 10, 10, 36, 44); plump(c, '#a8dcff', 12, 12, 32, 40); pr(c, '#e8f6ff', 16, 16, 24, 6); pr(c, '#f4faff', 12, 30, 32, 18); pr(c, '#8a9ac8', 18, 25, 8, 6); pr(c, '#8a9ac8', 28, 22, 11, 9); pr(c, '#e2c498', 23, 36, 10, 12); });
    }
    if (q.type === 'relic') { var got = !!S.realm.relics[q.relic]; return spr('relic' + (got ? 'o' : ''), 22, 26, function (c) { pr(c, '#1a1230', 3, 14, 16, 12); pr(c, '#8a849a', 4, 15, 14, 10); pr(c, '#b0aac0', 4, 15, 14, 2); if (got) return; c.fillStyle = '#1a1230'; c.beginPath(); c.moveTo(11, 0); c.lineTo(19, 8); c.lineTo(11, 16); c.lineTo(3, 8); c.closePath(); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(11, 2); c.lineTo(17, 8); c.lineTo(11, 14); c.lineTo(5, 8); c.closePath(); c.fill(); pr(c, '#fff8c0', 9, 5, 2, 3); }); }
    if (q.type === 'camp') return spr('camp', 30, 26, function (c) { c.fillStyle = '#1a1230'; c.beginPath(); c.moveTo(1, 20); c.lineTo(12, 2); c.lineTo(23, 20); c.closePath(); c.fill(); c.fillStyle = '#c23a44'; c.beginPath(); c.moveTo(3, 19); c.lineTo(12, 4); c.lineTo(21, 19); c.closePath(); c.fill(); pr(c, '#5a1a2a', 11, 10, 2, 9); pr(c, '#1a1230', 20, 20, 10, 5); pr(c, '#8a5a2a', 21, 22, 8, 2); pr(c, '#ff8a2a', 23, 15, 4, 6); pr(c, '#ffd23f', 24, 17, 2, 3); });
    if (q.type === 'lookout') return spr('lookout', 26, 34, function (c) { pr(c, '#1a1230', 12, 12, 3, 22); pr(c, '#8a5a2a', 13, 13, 1, 20); pr(c, '#1a1230', 4, 30, 19, 4); pr(c, '#8a5a2a', 5, 31, 17, 2); c.save(); c.translate(13, 10); c.rotate(-0.4); pr(c, '#1a1230', -10, -4, 22, 8); pr(c, '#c8963a', -9, -3, 20, 6); pr(c, '#ffd23f', -9, -3, 3, 6); pr(c, '#9ad0ff', 9, -2, 2, 4); c.restore(); });
    if (q.type === 'stair') return spr('stair' + (q.n || 0), 30, 30, function (c) { pr(c, '#1a1230', 0, 0, 30, 30); for (var i = 0; i < 5; i++) pr(c, ['#0c0820', '#1a1430', '#2c2450', '#443a70', '#5c5290'][i], 3, 1 + i * 6, 24, 5); var drape = [null, ['#c8a060', '#f4e4c8'], ['#a8d8ff', '#e8f8ff'], ['#3a6a3a', '#62a04a'], ['#6a5a4c', '#a8947c']][q.n || 0]; if (drape) { [[4, 0, 12], [12, 0, 18], [21, 0, 10]].forEach(function (p) { pr(c, drape[0], p[0], p[1], 4, p[2]); pr(c, drape[1], p[0], p[1], 1, p[2]); }); return; } [[4, 0, 16], [13, 0, 22], [22, 0, 13], [9, 0, 9]].forEach(function (q) { pr(c, '#5a3a22', q[0], q[1], 3, q[2]); pr(c, '#94683c', q[0], q[1], 1, q[2]); pr(c, '#62c25a', q[0] + 2, q[2] - 4, 3, 2); }); });
    if (q.type === 'up' || q.type === 'down') return spr(q.type, 30, 30, function (c) { pr(c, '#1a1230', 0, 0, 30, 30); pr(c, '#a49ccc', 1, 1, 4, 28); pr(c, '#a49ccc', 25, 1, 4, 28); for (var i = 0; i < 5; i++) pr(c, q.type === 'up' ? ['#fff2c0', '#e0cc90', '#b8a470', '#8a7a68', '#6a5e60'][i] : ['#0c0820', '#1a1430', '#2c2450', '#443a70', '#5c5290'][i], 6, 1 + i * 6, 18, 5); });
    if (q.type === 'treasure') return spr('treasure' + S.realm.map + (op ? 'o' : ''), 30, 34, function (c) { pr(c, '#1a1230', 2, 16, 26, 18); pr(c, '#b8b0dc', 3, 17, 24, 16); pr(c, '#d8d0ec', 3, 17, 24, 4); pr(c, '#ffd23f', 12, 24, 6, 6); if (op) return; if (S.realm.map[0] === 'v') { c.translate(15, 9); c.scale(0.42, 0.42); itemArt(c, M.BEST_ORDER[+S.realm.map[1]]); } else keyArt(c, 6, 3); });
    return null;
  }
  function keyArt(c, x, y) { pr(c, '#1a1230', x, y, 9, 11); pr(c, '#ffe066', x + 1, y + 1, 7, 9); pr(c, '#1a1230', x + 3, y + 3, 3, 4); pr(c, '#1a1230', x + 8, y + 3, 11, 5); pr(c, '#ffe066', x + 8, y + 4, 10, 3); pr(c, '#1a1230', x + 12, y + 7, 7, 5); pr(c, '#ffe066', x + 13, y + 7, 2, 4); pr(c, '#ffe066', x + 16, y + 7, 2, 3); pr(c, '#fff8d8', x + 2, y + 1, 4, 1); }
  function person(c, p, sx, sy, t, i) {   // a townsperson, 16 pixels wide, marching on the spot
    var st = prefs.reducedMotion ? 0 : Math.floor(t * 2.5 + i) % 2, x = Math.round(sx / PX) - 8, y = Math.round(sy / PX) - 24; c.save(); c.scale(PX, PX); c.fillStyle = 'rgba(14,20,60,.35)'; c.fillRect(x + 1, y + 22, 14, 3);
    pr(c, '#1a1230', x + 3 + st, y + 19, 4, 5 - st); pr(c, '#1a1230', x + 9 - st, y + 19, 4, 4 + st); pr(c, '#1a1230', x + 1, y + 11, 14, 10); pr(c, p.coat, x + 2, y + 12, 12, 8); pr(c, 'rgba(255,255,255,.35)', x + 3, y + 12, 3, 6); pr(c, '#f4c49a', x + 1, y + 15, 2, 3); pr(c, '#f4c49a', x + 13, y + 15, 2, 3); pr(c, '#ffe066', x + 7, y + 14, 2, 2);
    pr(c, '#1a1230', x + 1, y, 14, 12); pr(c, p.hair, x + 2, y + 1, 12, 10); pr(c, 'rgba(255,255,255,.4)', x + 4, y + 2, 5, 1); pr(c, '#f4c49a', x + 4, y + 5, 8, 6); pr(c, '#1a1230', x + 5, y + 7, 2, 2); pr(c, '#1a1230', x + 9, y + 7, 2, 2);
    if (p.ruler) { pr(c, '#1a1230', x + 1, y - 6, 14, 7); pr(c, '#ffd23f', x + 2, y - 2, 12, 3); [2, 7, 12].forEach(function (q) { pr(c, '#ffd23f', x + q, y - 5, 2, 4); }); pr(c, '#ff4fa3', x + 7, y - 2, 2, 2); pr(c, '#1a1230', x + 15, y - 4, 6, 28); pr(c, '#f4d060', x + 16, y - 3, 4, 26); for (var q = 0; q < 8; q++) pr(c, '#1a1230', x + 16, y - 1 + q * 3, q % 2 ? 1 : 2, 1); }   // a crown, and a ruler for a scepter
    if (p.helm) {   // a Star Knight on the road: armor on, helmet on, the plume in the color of the knight's hair
      pr(c, '#1a1230', x, y + 10, 16, 10); pr(c, '#5a4a8a', x + 1, y + 11, 14, 8); pr(c, '#8a80b8', x + 2, y + 11, 12, 2); pr(c, '#ffd23f', x + 7, y + 13, 2, 4);
      pr(c, '#1a1230', x, y - 1, 16, 13); pr(c, '#a8b0c8', x + 1, y, 14, 11); pr(c, '#e4e8f4', x + 2, y, 5, 3); pr(c, '#7a82a0', x + 12, y + 1, 3, 10); pr(c, '#ffd23f', x + 1, y + 4, 14, 1); pr(c, '#1a1230', x + 3, y + 6, 10, 2); pr(c, '#ffffff', x + 5, y + 6, 2, 1); pr(c, '#ffffff', x + 9, y + 6, 2, 1); pr(c, '#1a1230', x + 7, y + 8, 2, 3);
      pr(c, '#1a1230', x + 5, y - 6, 8, 6); pr(c, p.hair, x + 6, y - 5, 6, 5); pr(c, p.hair, x + 11, y - 3, 3, 4); pr(c, 'rgba(255,255,255,.35)', x + 6, y - 5, 3, 1);
    }
    if (p.apron) { pr(c, '#1a1230', x + 3, y + 12, 10, 9); pr(c, '#a8683a', x + 4, y + 12, 8, 8); pr(c, '#c8844c', x + 4, y + 12, 8, 1); pr(c, p.hair, x + 4, y + 9, 8, 3); pr(c, '#1a1230', x + 14, y + 6, 3, 12); pr(c, '#b07c40', x + 15, y + 9, 1, 9); pr(c, '#1a1230', x + 11, y + 2, 9, 7); pr(c, '#a4aec4', x + 12, y + 3, 7, 5); pr(c, '#d8e0ee', x + 12, y + 3, 7, 1); }   // a leather apron, a beard, and a hammer over one shoulder
    if (p.bare) { pr(c, '#1a1230', x, y + 10, 16, 10); pr(c, '#5a4a8a', x + 1, y + 11, 14, 8); pr(c, '#8a80b8', x + 2, y + 11, 12, 2); pr(c, '#ffd23f', x + 7, y + 13, 2, 4); pr(c, '#1a1230', x + 13, y + 12, 8, 8); pr(c, '#5a4a8a', x + 14, y + 13, 6, 6); pr(c, '#1a1230', x + 15, y + 15, 4, 2); pr(c, '#e8334a', x + 16, y + 10, 2, 3); }   // armor on, helmet tucked under an arm
    if (p.horn) {   // Sir Hale, chest out, one long gold horn, and rings of sound rolling off the end of it
      var hb = beatNow('threadbare'); pr(c, '#1a1230', x - (hb ? 1 : 0), y + 10, 16 + (hb ? 2 : 0), 10); pr(c, '#5a4a8a', x + 1 - (hb ? 1 : 0), y + 11, 14 + (hb ? 2 : 0), 8); pr(c, '#8a80b8', x + 2, y + 11, 12, 2); pr(c, '#5cdc7a', x + 7, y + 13, 2, 5); pr(c, '#1a1230', x + 9, y + 6, 13, 5); pr(c, '#ffd23f', x + 10, y + 7, 12, 3); pr(c, '#fff2a8', x + 10, y + 7, 12, 1); [[20, 5, 9], [23, 3, 13], [26, 1, 17]].forEach(function (q) { pr(c, '#1a1230', x + q[0], y + q[1] - 1, 4, q[2] + 2); pr(c, '#ffd23f', x + q[0], y + q[1], 3, q[2]); }); pr(c, '#b8862a', x + 28, y + 3, 1, 13); pr(c, '#f4c49a', x + 12, y + 10, 4, 3);
      if (!prefs.reducedMotion) for (var hr2 = 0; hr2 < 3; hr2++) { var hu = (t * 0.6 + hr2 / 3) % 1; c.globalAlpha = (1 - hu) * 0.8; pr(c, '#fff2a8', x + 31 + hu * 20, y + 9 - 4 - hu * 9, 1, 8 + hu * 18); } c.globalAlpha = 1;
    }
    if (p.pipe) {   // Sir Rowan, eyes shut, leaning with the tune, with notes drifting up
      var pb = beatNow('stumpwood'); pr(c, '#1a1230', x, y + 10, 16, 10); pr(c, '#5a4a8a', x + 1, y + 11, 14, 8); pr(c, '#8a80b8', x + 2, y + 11, 12, 2); pr(c, '#5cdc7a', x + 2, y + 16, 12, 3); pr(c, '#f4c49a', x + 5, y + 7, 6, 2); pr(c, '#1a1230', x + 5, y + 8, 2, 1); pr(c, '#1a1230', x + 9, y + 8, 2, 1); pr(c, '#1a1230', x + 6, y + 9, 17, 4); pr(c, '#d8a860', x + 7, y + 10, 15, 2); pr(c, '#f4d090', x + 7, y + 10, 15, 1); [11, 14, 17].forEach(function (q) { pr(c, '#6a4420', x + q, y + 10, 1, 1); }); pr(c, '#f4c49a', x + 10 + (pb ? 1 : 0), y + 12, 3, 2); pr(c, '#f4c49a', x + 16 - (pb ? 1 : 0), y + 12, 3, 2);
      if (!prefs.reducedMotion) for (var nq = 0; nq < 3; nq++) { var nu = (t * 0.45 + nq / 3) % 1; c.globalAlpha = 1 - nu; var nx = Math.round(x + 22 + Math.sin(nu * 6 + nq) * 4), ny = Math.round(y + 6 - nu * 24); pr(c, ['#ffd23f', '#5cdc7a', '#c08aff'][nq], nx, ny, 3, 2); pr(c, ['#ffd23f', '#5cdc7a', '#c08aff'][nq], nx + 2, ny - 5, 1, 6); } c.globalAlpha = 1;
    }
    if (p.tamb) {   // Dame Sefa, dancing: a hop on every beat, and the tambourine up in the air
      var bs = beatNow('dustflats'), up = bs ? 3 : 0; pr(c, '#1a1230', x, y + 10, 16, 10); pr(c, '#5a4a8a', x + 1, y + 11, 14, 8); pr(c, '#8a80b8', x + 2, y + 11, 12, 2); pr(c, '#ffd23f', x + 7, y + 13, 2, 4); pr(c, '#4fb8ff', x + 1, y + 17, 14, 3); pr(c, '#8ad8ff', x + (Math.floor(t * 3) % 2 ? 3 : 5), y + 18, 4, 4);
      pr(c, '#1a1230', x + 13, y + 1 - up, 4, 12); pr(c, '#f4c49a', x + 14, y + 2 - up, 2, 10); plump(c, '#1a1230', x + 9, y - 9 - up, 14, 13); plump(c, '#d8963a', x + 10, y - 8 - up, 12, 11); plump(c, '#fff4dc', x + 12, y - 6 - up, 8, 7); [[9, -4], [21, -4], [15, -10], [15, 2]].forEach(function (q) { pr(c, bs ? '#ffffff' : '#ffe066', x + q[0], y + q[1] - up, 2, 2); }); if (bs) [[5, -10], [25, -8], [24, 3]].forEach(function (q) { pr(c, '#8ad8ff', x + q[0], y + q[1], 2, 2); });
    }
    if (p.drum) {   // Sir Bram, armor on, helmet off, and the drum in front. The sticks go down on the beat
      var bt = beatNow('meadow'); pr(c, '#1a1230', x, y + 10, 16, 10); pr(c, '#5a4a8a', x + 1, y + 11, 14, 8); pr(c, '#8a80b8', x + 2, y + 11, 12, 2); pr(c, '#1a1230', x + 1, y + 13, 14, 11); plump(c, '#1a1230', x, y + 11, 16, 6); pr(c, '#c23a44', x + 2, y + 15, 12, 8); [3, 7, 11].forEach(function (q) { pr(c, '#ffd23f', x + q, y + 16, 1, 6); }); pr(c, '#fff4dc', x + 2, y + 12, 12, 3); pr(c, '#8a5a2a', x + 4, y + 16, 8, 2);
      [[-3, bt & 1], [14, bt & 2]].forEach(function (k) { var dn = k[1] ? 5 : 0; pr(c, '#1a1230', x + k[0] - 1, y + 4 + dn, 7, 4); pr(c, '#e8b870', x + k[0], y + 5 + dn, 5, 2); }); if (bt) { c.globalAlpha = 0.9; [[-6, 6], [20, 8]].forEach(function (k) { pr(c, bt & 1 ? '#ff5a5a' : '#ffd23f', x + k[0], y + k[1] - 4, 3, 3); }); c.globalAlpha = 1; }
    }
    if (p.robe) { pr(c, '#1a1230', x, y + 10, 16, 14); pr(c, p.coat, x + 1, y + 11, 14, 12); pr(c, 'rgba(255,255,255,.18)', x + 3, y + 11, 2, 11); pr(c, '#1a1230', x, y - 1, 16, 9); pr(c, p.hair, x + 1, y, 14, 7); pr(c, '#1a1230', x + 4, y + 4, 8, 7); pr(c, '#ffe066', x + 5, y + 7, 2, 1); pr(c, '#ffe066', x + 9, y + 7, 2, 1); }   // a long robe, and a hood with only the eyes showing
    if (p.guard) { pr(c, '#8a90a8', x + 2, y + 1, 12, 4); pr(c, '#1a1230', x - 3, y - 6, 3, 30); pr(c, '#c8ccd8', x - 3, y - 8, 3, 6); } c.restore();
  }
  function waterJet(c, x, y, t) {   // a well or a spring. x, y: its middle, in big pixels
    var f = prefs.reducedMotion ? 0 : Math.floor(t * 6) % 3; c.save(); c.scale(PX, PX); c.fillStyle = 'rgba(14,20,60,.35)'; c.fillRect(x - 15, y + 5, 31, 4); plump(c, '#1a1230', x - 16, y - 8, 32, 16); plump(c, '#b8b0d0', x - 15, y - 7, 30, 13); plump(c, '#2f78d8', x - 11, y - 5, 22, 8); pr(c, '#8cd0ff', x - 7 + f * 3, y - 3, 5, 1); pr(c, '#1a1230', x - 3, y - 16, 6, 14); pr(c, '#d8d0ec', x - 2, y - 15, 4, 12); [[-5, -14], [4, -14], [-7, -10 + f], [6, -11 + f]].forEach(function (q) { pr(c, '#bfe8ff', x + q[0], y + q[1], 2, 3); }); c.restore();
  }
  // the spot a set way back along Kreos's trail, measured, so whoever follows glides instead of hopping from footprint to footprint
  function trailAt(m, back) {
    var cr = RW.crumbs, z = cr && cr[cr.length - 1], i, p, d;
    if (!cr || cr.map !== S.realm.map || Math.hypot(z[0] - RW.x, z[1] - RW.y) > 2.5) {   // just arrived: line up behind him, as far as there's room
      cr = RW.crumbs = []; cr.map = S.realm.map; var far = 0, dir = HK.dir || 1; while (far < 6.6 && M.realmOpen(m, RW.x - dir * (far + 0.5), RW.y)) far += 0.2; for (i = far; i > 0.1; i -= 0.2) cr.push([RW.x - dir * i, RW.y]); cr.push([RW.x, RW.y]); z = cr[cr.length - 1]; }
    if (Math.hypot(z[0] - RW.x, z[1] - RW.y) > 0.15) { cr.push([RW.x, RW.y]); if (cr.length > 90) cr.shift(); }
    for (i = cr.length - 1, p = [RW.x, RW.y]; i >= 0; i--) { d = Math.hypot(cr[i][0] - p[0], cr[i][1] - p[1]); if (d >= back && d > 0) return [p[0] + (cr[i][0] - p[0]) * back / d, p[1] + (cr[i][1] - p[1]) * back / d]; back -= d; p = cr[i]; }
    return p;
  }
  function realmView(c, t, nowS) {
    var m = rmap(), s = c.canvas.width / W, map = S.realm.map, cw = m.w * TL, ch = m.h * TL, snap = function (v) { return Math.round(v / PX) * PX; }, cx = snap(cw < W ? (cw - W) / 2 : Math.max(0, Math.min(cw - W, RW.x * TL - W / 2))), cy = snap(ch < H ? (ch - H) / 2 : Math.max(0, Math.min(ch - H, RW.y * TL - H * 0.54))); RW.cam = [cx, cy];
    c.setTransform(s, 0, 0, s, 0, 0); c.fillStyle = '#0c0820'; c.fillRect(0, 0, W, H); c.imageSmoothingEnabled = false; c.lineJoin = 'round'; c.lineCap = 'round';
    for (var gy = Math.floor(cy / 560); gy <= Math.floor((cy + H - 1) / 560); gy++) for (var gx = Math.floor(cx / 800); gx <= Math.floor((cx + W - 1) / 800); gx++) if (gx >= 0 && gy >= 0 && gx * 20 < m.w && gy * 14 < m.h) { if (BLOOM && map === 'wastes') { BGRAY = true; c.drawImage(chunk(gx, gy), gx * 800 - cx, gy * 560 - cy, 800, 560); BGRAY = false; c.save(); c.beginPath(); c.arc(BLOOM.x * TL - cx, BLOOM.y * TL - cy, bloomR() * TL, 0, 7); c.clip(); c.drawImage(chunk(gx, gy), gx * 800 - cx, gy * 560 - cy, 800, 560); c.restore(); } else c.drawImage(chunk(gx, gy), gx * 800 - cx, gy * 560 - cy, 800, 560); }
    var ks = Object.keys(RW.chunks); if (ks.length > 24) delete RW.chunks[ks[0]];
    HK.x = snap(RW.x * TL - cx); HK.y = snap(RW.y * TL - cy); if (map === 'deeps') drawRunes(c, m, cx, cy, t); HK.phase = RW.moving ? 'walk' : 'idle'; HK.free = false; HK.path = [];
    var items = [], x0 = Math.floor(cx / TL) - 1, x1 = x0 + 23, y0 = Math.floor(cy / TL) - 1, y1 = y0 + 18, put = function (y, fn) { items.push([y, fn]); };
    if (map === 'world' || map === 'wastes') for (var y = Math.max(0, y0); y <= Math.min(m.h - 1, y1); y++) for (var x = Math.max(0, x0); x <= Math.min(m.w - 1, x1); x++) { var k = m.t[y * m.w + x], b = m.b[y * m.w + x]; if (k !== 3 && k !== 4) continue; (function (x, y, k, b) { var v = (x * 7 + y * 13) % 3 === 0 ? 1 : 0, sp = map === 'wastes' ? (backAt(b) && bloomed(x, y) ? (k === 3 ? treeSpr(b === 4 ? 2 : b === 2 ? 1 : 0, b === 4 ? 1 - v : v) : rockSpr(b === 4 ? 2 : b === 2 ? 1 : 0, v)) : wasteProp(b, k, v)) : k === 3 ? treeSpr(b, v) : rockSpr(b, v), jx = ((x * 31 + y * 17) % 5 - 2) * PX; put(y + 0.92, function () { stampAt(c, sp, (x + 0.5) * TL - cx - sp.width * PX / 2 + jx, (y + 1) * TL - cy - sp.height * PX); }); })(x, y, k, b); }
    else if (map !== 'castle' && !(UNDER[map] && UNDER[map].sky)) for (y = Math.max(0, y0); y <= Math.min(m.h - 2, y1); y++) for (x = Math.max(0, x0); x <= Math.min(m.w - 1, x1); x++) if (m.t[y * m.w + x] === 11 && m.t[(y + 1) * m.w + x] === 10 && (x * 5 + y * 3) % 11 === 0) torchAt(c, (x + 0.5) * TL - cx, y * TL - cy + 8, t, x); else if (m.t[y * m.w + x] === 4) (function (x, y) { var sp = propSpr(map, (x + y) % 2); put(y + 0.92, function () { stampAt(c, sp, (x + 0.5) * TL - cx - 25, (y + 1) * TL - cy - 75); }); })(x, y);
    if (UNDER[map] && UNDER[map].sky) for (y = Math.max(0, y0); y <= Math.min(m.h - 1, y1); y++) for (x = Math.max(0, x0); x <= Math.min(m.w - 1, x1); x++) (function (x, y) { var sp = skyProp(m, x, y, map); if (!sp) return; var jx = ((x * 31 + y * 17) % 5 - 2) * PX; put(y + 0.92, function () { stampAt(c, sp, (x + 0.5) * TL - cx - sp.width * PX / 2 + jx, (y + 1) * TL - cy - sp.height * PX); }); })(x, y);
    if (map === 'castle') { [[7, 7], [20, 7], [7, 11], [20, 11], [7, 15], [20, 15]].forEach(function (q) { put(q[1] + 0.95, function () { c.save(); c.scale(PX, PX); var X = Math.round(((q[0] + 0.5) * TL - cx) / PX), Y = Math.round(((q[1] + 1) * TL - cy) / PX); pr(c, '#1a1230', X - 8, Y - 48, 16, 48); pr(c, '#7a6eb0', X - 6, Y - 46, 12, 44); pr(c, '#a49ccc', X - 5, Y - 46, 4, 44); pr(c, '#1a1230', X - 10, Y - 8, 20, 8); pr(c, '#ffd23f', X - 9, Y - 7, 18, 5); pr(c, '#1a1230', X - 10, Y - 51, 20, 8); pr(c, '#ffd23f', X - 9, Y - 50, 18, 5); c.restore(); }); }); put(4.9, function () { c.save(); c.scale(PX, PX); var X = Math.round((14 * TL - cx) / PX), Y = Math.round((5 * TL - cy) / PX); pr(c, '#1a1230', X - 14, Y - 40, 28, 42); pr(c, '#ffd23f', X - 13, Y - 39, 26, 40); pr(c, '#8a2a9a', X - 9, Y - 34, 18, 32); pr(c, '#b050c8', X - 8, Y - 33, 6, 30); pr(c, '#ff4fa3', X - 2, Y - 38, 4, 3); c.restore(); }); }
    if (map === 'farside') put(-2, function () { c.save(); c.scale(PX, PX); var X = Math.round((20.5 * TL - cx) / PX), Y = Math.round((3 * TL - cy) / PX); pr(c, '#3a3050', X - 5, Y - 40, 10, 44); pr(c, '#4a4068', X - 4, Y - 40, 3, 44); pr(c, '#3a3050', X - 8, Y - 46, 16, 7); pr(c, '#2a2040', X - 6, Y - 54, 12, 8); pr(c, '#e0a0ff', X - 1, Y - 34, 2, 3); for (var sl = 0; sl < 5; sl++) pr(c, 'rgba(220,160,255,.45)', X - 4 + sl * 2, Y - 54 - 30 + sl * 3, 1, 30 - sl * 3); c.restore(); });   // the tower, far off, its strings running up into the sky
    (m.huts || []).forEach(function (q, n) { if (q.x > x1 + 1 || q.x + 5 < x0 || q.y < y0 || q.y - 5 > y1) return; put(q.y + 0.95, function () { var hs = hutSpr(n, M.played(S.realm, 'threadbare') && bloomed(q.x + 2, q.y)); stampAt(c, hs, q.x * TL - cx - 6 * PX, (q.y + 1) * TL - cy - hs.height * PX + 2 * PX); }); });
    if (map === 'wastes') { var twx = (M.WASTE.tower[0] + 0.5) * TL - cx, twy = (M.WASTE.tower[1] + 1) * TL - cy; if (twx > -200 && twx < W + 200 && twy > -10 && twy < H + 970) put(M.WASTE.tower[1] + 0.93, function () { var ts = towerSpr(true); c.fillStyle = 'rgba(12,8,32,.4)'; c.fillRect(twx - 90, twy - 12, 180, 22); stampAt(c, ts, twx - 65 * PX, twy - ts.height * PX + 6); }); }
    m.houses.forEach(function (q) { if (q.x > x1 || q.x + 5 < x0 || q.y < y0 || q.y - 5 > y1) return; var hs = houseSpr(q); put(q.kind === 'lot' ? -1 : q.y + 0.95, function () { stampAt(c, hs, q.x * TL - cx - 5 * PX, (q.y + 1) * TL - cy - hs.height * PX + 2 * PX); }); if (q.who) { var X = (q.x + 2.5) * TL - cx, Y = (q.y - 3.85) * TL - cy; post(c, function (c) { pixWords(c, { kit: 'Gear Maker', trader: 'Sparkle Trader', stable: 'Stable', smith: 'Blacksmith' }[q.who], X, Y, 16, '#fff', 'center'); }); } });
    m.houses.forEach(function (q) { if (q.kind !== 'smithy' || q.x > x1 || q.x + 6 < x0 || q.y < y0 - 1 || q.y - 7 > y1) return; var bx = (q.x * TL - cx) / PX - 5, by = ((q.y + 1) * TL - cy) / PX + 2 - 84, ts = prefs.reducedMotion ? 0 : t; put(q.y + 0.96, function () { c.save(); c.scale(PX, PX); c.fillStyle = 'rgba(255,150,50,' + (0.14 + 0.06 * Math.sin(ts * 7)).toFixed(2) + ')'; c.fillRect(Math.round(bx + 24), Math.round(by + 54), 42, 30); for (var i = 0; i < 6; i++) { var u = (ts * 0.22 + i / 6) % 1; c.fillStyle = 'rgba(196,196,214,' + (0.55 * (1 - u)).toFixed(2) + ')'; var z = 4 + Math.round(u * 9); c.fillRect(Math.round(bx + 71 - z / 2 + Math.sin(u * 5 + i) * 5 * u + u * 10), Math.round(by + 2 - u * 34), z, z); } c.restore(); }); });
    if (RW.forge) { var fe = nowS - RW.forge.at; if (fe > 2.2) { RW.forge = null; RW.got = { at: nowS, what: 'forged', name: 'Starforged Armor!' }; } else { var beat = fe % 0.7, hit = Math.max(0, 1 - beat / 0.35); put(999, function () { c.save(); c.fillStyle = 'rgba(255,170,60,' + (0.16 * hit).toFixed(2) + ')'; c.fillRect(0, 0, W, H); for (var i = 0; i < 16; i++) { var an = -Math.PI * (0.1 + 0.8 * ((i * 37 % 16) / 16)), d = beat * (90 + i * 13 % 60); c.fillStyle = i % 3 ? '#ffd23f' : '#fff6c8'; c.globalAlpha = Math.max(0, 1 - beat / 0.6); c.fillRect(HK.x + Math.cos(an) * d, HK.y - 30 + Math.sin(an) * d + beat * beat * 160, PX * 2, PX * 2); } c.restore(); }); } }
    m.towns.forEach(function (T) { var X = T.well[0] * TL - cx, Y = (T.well[1] - 0.3) * TL - cy; if (X > -60 && X < W + 60 && Y > -60 && Y < H + 60) put(T.well[1], function () { waterJet(c, Math.round(X / PX), Math.round(Y / PX), t); }); });
    if (m.castle) { var cs = castleSpr(), CX = (m.castle.x + 0.5) * TL - cx, CY = (m.castle.y + 1) * TL - cy; if (CX > -300 && CX < W + 300 && CY > -20 && CY < H + 500) put(m.castle.y + 0.95, function () { stampAt(c, cs, CX - 108 * PX, CY - 189 * PX); }); }
    m.things.forEach(function (q) { if (q.x < x0 - 1 || q.x > x1 || q.y < y0 - 1 || q.y > y1 + 1) return; var X = (q.x + 0.5) * TL - cx, Y = (q.y + 1) * TL - cy; if (q.type === 'spring') return put(q.y + 0.9, function () { waterJet(c, Math.round(X / PX), Math.round((Y - 16) / PX), t); sparkle(c, X + 24, Y - 46, 8, prefs.reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(t * 3)); }); var sp = thingSpr(q); if (!sp) return; put(q.y + 0.94, function () { stampAt(c, sp, X - sp.width * PX / 2, Y - sp.height * PX + (q.type === 'cave' || q.type === 'door' ? PX : 0)); if ((q.type === 'door' && S.realm.key && !S.realm.opened['prize' + q.n]) || (q.type === 'treasure' && !S.realm.opened[q.id]) || (q.type === 'chest' && !S.realm.opened[q.id]) || q.type === 'find') sparkle(c, X + 18, Y - sp.height * PX + 10, 9, prefs.reducedMotion ? 0.8 : Math.max(0, Math.sin(t * 2.4 + q.x))); }); });
    RW.people.forEach(function (p, i) { if (BLOOM && !p.band && !bloomed(p.x, p.y)) return; var X = p.x * TL - cx, Y = p.y * TL - cy; if (X < -40 || X > W + 40 || Y < -20 || Y > H + 80) return; put(p.y, function () { person(c, p, X, Y, t, i); if (!RW.say && !loreOf(p) && Math.hypot(p.x - RW.x, p.y - RW.y) < 2) { c.save(); c.scale(PX, PX); var bx = Math.round(X / PX), by = Math.round(Y / PX) - 36 - (prefs.reducedMotion ? 0 : Math.floor(t * 3) % 2); pr(c, '#1a1230', bx - 7, by - 1, 14, 9); pr(c, '#fff', bx - 6, by, 12, 7); [-4, -1, 2].forEach(function (d) { pr(c, '#1a1230', bx + d, by + 3, 2, 2); }); pr(c, '#fff', bx - 1, by + 7, 2, 3); c.restore(); }
      else if (!RW.say && loreOf(p)) { c.save(); c.scale(PX, PX); var lx = Math.round(X / PX), ly = Math.round(Y / PX) - (p.ruler ? 44 : 37) - (prefs.reducedMotion ? 0 : Math.floor(t * 2) % 2); pr(c, '#1a1230', lx - 8, ly - 1, 16, 11); pr(c, '#c23a44', lx - 7, ly, 14, 9); pr(c, '#fff8e0', lx - 6, ly, 5, 8); pr(c, '#fff8e0', lx + 1, ly, 5, 8); pr(c, '#b8a888', lx - 5, ly + 2, 3, 1); pr(c, '#b8a888', lx + 2, ly + 2, 3, 1); pr(c, '#b8a888', lx - 5, ly + 4, 3, 1); pr(c, '#b8a888', lx + 2, ly + 4, 3, 1); c.restore(); } }); });   // a book: this one has dragon lore to tell
    RW.foes.forEach(function (o) { var X = o.x * TL - cx, Y = o.y * TL - cy; if (X < -80 || X > W + 80 || Y < -20 || Y > H + 120) return; put(o.y, function () { if (o.f.boss) return drawCreature(c, o.f.kind, X, Y, t + o.f.x, 0.72, -1, 1); if (M.CREATURES[o.f.kind].tough) { var T3 = walkSpr(o.f.kind, prefs.reducedMotion ? 0 : Math.floor((t + o.f.x) * 7) % 12); c.drawImage(T3, X - 78, Y - 109, 156, 125); return; } c.drawImage(walkSpr(o.f.kind, prefs.reducedMotion ? 0 : Math.floor((t + o.f.x) * 7) % 12), X - 60, Y - 84, 120, 96); }); });
    var pal = M.buddy(S); if (pal) { var px = RW.x - 1.2 * (HK.dir || 1), py = RW.y + 0.05; if (PALF.room !== 'realm') { PALF.wx = px; PALF.wy = py; PALF.room = 'realm'; } PALF.wx += (px - PALF.wx) * 0.09; PALF.wy += (py - PALF.wy) * 0.09; PALF.x = PALF.wx * TL - cx; PALF.y = PALF.wy * TL - cy; put(PALF.wy, function () { drawCreature(c, pal.kind, PALF.x, PALF.y, t + 1.3, palK(pal.kind) * 0.6, -1, 1, pal.parts); }); }
    if (M.partyOf(S).length) M.partyOf(S).forEach(function (n, i) {   // the Star Knights follow Kreos in a line, along the very way he walked
      var KL = KNIGHT_LINES[n], at = trailAt(m, 1.2 * (i + 1)); put(at[1] - 0.01, function () { person(c, { name: M.KNIGHT_NAMES[n], hair: KL.hair, coat: '#5a4a8a', helm: true }, HK.x + snap((at[0] - RW.x) * TL), HK.y + snap((at[1] - RW.y) * TL), t, n + 3); }); });
    put(RW.y + 0.02, function () { caveKreos(c, t, nowS); });
    items.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (o) { o[1](); }); c.imageSmoothingEnabled = true; if (map === 'wastes') { c.imageSmoothingEnabled = false; wasteSky(c, m, cx, cy, t); c.imageSmoothingEnabled = true; }
    if (UNDER[map] && UNDER[map].sky) {   // out in the open: cloud shadows drift over, and snow blows up high
      var wt = prefs.reducedMotion ? 0 : t; c.fillStyle = 'rgba(20,30,70,.09)'; for (var cl = 0; cl < 3; cl++) { var clx = ((cl * 520 + wt * 14 - cx * 1) % 1500 + 1500) % 1500 - 300, cly = ((cl * 330 + 90 - cy) % 900 + 900) % 900 - 150; c.beginPath(); c.ellipse(clx, cly, 170, 60, 0, 0, 7); c.ellipse(clx + 110, cly + 24, 120, 46, 0, 0, 7); c.fill(); }
      if (map === 'heights' && RW.y < 19 && !prefs.reducedMotion) { c.fillStyle = 'rgba(255,255,255,.85)'; for (var fl = 0; fl < 46; fl++) c.fillRect(snap(((fl * 197 + t * (50 + fl % 5 * 14)) % (W + 20)) - 10), snap((fl * 131 + t * (34 + fl % 4 * 11)) % (H + 10)), fl % 3 ? PX : PX * 2, PX); }
    } else if (UNDER[map]) {   // the dark: only so much light round Kreos, in the color of the place
      var Ur = UNDER[map], ra = (M.kit(S, 'light') ? Math.max(420, Ur.reach + 60) : Ur.reach) * (prefs.reducedMotion ? 1 : 1 + 0.02 * Math.sin(t * 9)), g = c.createRadialGradient(HK.x, HK.y - 30, ra * 0.35, HK.x, HK.y - 30, ra), far = Ur.reach > 300 ? 0.72 : 0.95; g.addColorStop(0, 'rgba(' + Ur.glow + ',.06)'); g.addColorStop(0.6, 'rgba(' + Ur.dark + ',' + (far * 0.52).toFixed(2) + ')'); g.addColorStop(1, 'rgba(' + Ur.dark + ',' + far + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (map === 'deeps') drawRunes(c, m, cx, cy, t, true);
    }
    var fa = nowS - RW.fade; if (fa < 0.6 && !prefs.reducedMotion) { c.fillStyle = 'rgba(5,4,26,' + (1 - fa / 0.6).toFixed(2) + ')'; c.fillRect(0, 0, W, H); }
    heartsHud(c, nowS); realmMini(c); post(c, function (c) { realmWords(c, t, nowS); });
  }
  // a creature out in the world: twelve drawings, made once, so a screen full of them stays quick
  function walkSpr(kind, f) { return spr('walk' + kind + f, 240, 192, function (c) { c.scale(2, 2); c.lineJoin = 'round'; c.lineCap = 'round'; drawCreature(c, kind, 60, 84, f / 12 * 2.856 + 0.01, 0.42, -1, 1); }); }
  function torchAt(c, x, y, t, i) { if (/^v[02]$/.test(themeOf(S.realm.map))) { c.save(); c.scale(PX, PX); var gx = Math.round(x / PX), gy = Math.round(y / PX); pr(c, '#1a1230', gx - 3, gy - 2, 7, 9); pr(c, S.realm.map === 'v2' ? '#8cf0ff' : '#c8ff7a', gx - 2, gy - 1, 5, 7); pr(c, '#fff', gx - 1, gy, 2, 2); c.restore(); return; }   // glowing ice, and glow-moss
    var k = prefs.reducedMotion ? 0 : (Math.floor(t * 5) + i) % 2; c.save(); c.scale(PX, PX); x = Math.round(x / PX); y = Math.round(y / PX); pr(c, '#3a2030', x - 1, y + 4, 3, 7); pr(c, '#ff7a2a', x - 2, y - 2 + k, 5, 7 - k); pr(c, '#ffe066', x - 1, y + k, 3, 4 - k); c.restore(); }
  function palK(k) { return k === 'wyrm' ? 0.26 : M.CREATURES[k].boss ? 0.28 : 0.4; }
  function wrapText(c, s, w) { var out = [], line = ''; s.split(' ').forEach(function (q) { var n = line ? line + ' ' + q : q; if (c.measureText(n).width > w && line) { out.push(line); line = q; } else line = n; }); out.push(line); return out; }
  function realmWords(c, t, nowS) {
    var y = RW.say, cx = RW.cam[0], cy = RW.cam[1];
    if (y) {   // what someone says, in a bubble right next to them
      if (nowS - (RW.movedAt || -9) < 0.15) { y.at = nowS; y.box = null; return; }   // still walking: not yet
      var txt = y.lines[y.i], e = nowS - y.at, full = txt.length / 45; if (e > full + 2 + txt.length * 0.05) { if (y.i + 1 < y.lines.length) { y.i++; y.at = nowS; } else RW.say = null; return; }
      c.save(); c.font = '400 20px ' + PIX; var L = wrapText(c, txt, 300), w = Math.max(c.measureText(y.p.name).width, Math.max.apply(null, L.map(function (q) { return c.measureText(q).width; }))) + 36, h = L.length * 23 + 46, px = y.p.x * TL - cx, py = y.p.y * TL - cy, right = px < W / 2, X = right ? px + 32 : px - 32 - w, Y = Math.max(72, Math.min(H - h - 10, py - h - 4)); X = Math.max(8, Math.min(W - w - 8, X));
      if (Math.abs(HK.x - X - w / 2) < w / 2 + 20 && HK.y - 70 < Y + h && HK.y > Y) Y = Math.max(8, Math.min(Y, HK.y - 78 - h)); pixWindow(c, X, Y, w, h); c.fillStyle = '#fff'; var tx = Math.max(X + 14, Math.min(X + w - 14, px)), ty = Y + h - 3; c.beginPath(); c.moveTo(tx - 9, ty); c.lineTo(tx + 9, ty); c.lineTo(px + (right ? 8 : -8), Math.max(ty + 8, Math.min(ty + 26, py - 62))); c.closePath(); if (py - 50 > ty) c.fill();
      RW.say && (RW.say.box = [X, Y, w, h]); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#ffe066'; c.fillText(y.p.name, X + 18, Y + 28); c.fillStyle = '#fff'; var n = prefs.reducedMotion ? 999 : Math.floor(e * 45); L.forEach(function (q, i) { if (n > 0) c.fillText(q.slice(0, n), X + 18, Y + 51 + i * 23); n -= q.length; });
      if (e > full && y.i + 1 < y.lines.length) { c.fillStyle = '#ffe066'; var b = Math.floor(t * 3) % 2 * 2; c.beginPath(); c.moveTo(X + w - 28, Y + h - 18 + b); c.lineTo(X + w - 14, Y + h - 18 + b); c.lineTo(X + w - 21, Y + h - 10 + b); c.fill(); } c.restore();
    }
    var be = nowS - RW.banner; if (be < 2.6 && !RW.map) { c.save(); c.globalAlpha = Math.min(1, be / 0.3, (2.6 - be) / 0.5); c.font = '700 26px ' + PIX; var bw = c.measureText(RW.name).width + 48; pixWindow(c, 14, 14, bw, 46); c.fillStyle = '#ffe066'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(RW.name, 38, 38); c.restore(); }
    var g = RW.got; if (g) { var ge = nowS - g.at; if (ge > 2.6) RW.got = null; else { var gy = HK.y - 98 - Math.min(14, ge * 60); c.save(); c.globalAlpha = Math.min(1, (2.6 - ge) / 0.4); for (var i = 0; i < 8; i++) sparkle(c, HK.x + Math.cos(i * 0.785 + t * 2) * 34, gy + Math.sin(i * 0.785 + t * 2) * 24, 9, 1); c.translate(HK.x, gy); if (g.what === 'key') { c.scale(PX * 1.2, PX * 1.2); keyArt(c, -9, -6); } else if (g.what === 'gold') lootArt(c, 'coin', 18); else itemArt(c, g.what); c.restore(); pixWords(c, g.name, HK.x, gy - 34, 22, '#ffe066', 'center'); } }
    if (RW.map) realmBig(c, t);
  }
  // every charm has a little picture of its own, 12 dots by 12, with a dark edge drawn round it
  var CHARMS = {
    button: ['............', '...rrrrrr...', '..rppppppr..', '.rppRRRRppr.', '.rpRwRRwRpr.', '.rpRRRRRRpr.', '.rpRRRRRRpr.', '.rpRwRRwRpr.', '.rppRRRRppr.', '..rppppppr..', '...rrrrrr...', '............'],
    bracelet: ['............', '...cycpcy...', '..p......p..', '.y........c.', '.c........y.', '.p........p.', '.y........c.', '.c........y.', '..p......p..', '...ycpyyc...', '.....yy.....', '....y..y....'],
    sneakers: ['............', 'bb..........', 'bbbb.www....', '.bbb.www....', 'bbbbbwwww...', '..bbrwrwww..', '....rrrrwww.', '....rrrrrrrw', '....rrrrrrrw', '....wwwwwwww', '............', '............'],
    glow: ['.....yy.....', '.....yy.....', '....yYYy....', '....yYYy....', 'yyyyYwwYyyyy', '.yYYwwwwYYy.', '..yYwwwwYy..', '..yYYwwYYy..', '..yYYyyYYy..', '.yYyy..yyYy.', '.yy......yy.', '............'],
    golden: ['............', '...yyyyyy...', '..yYYYYYYy..', '.yYwwwwwwYy.', '.yYwwwwwwYy.', '.yYwwkkwwYy.', '.yYwwkkkwYy.', '.yYwwkkkwYy.', '.yYwwwwwwYy.', '..yYYYYYYy..', '...yyyyyy...', '............'],
    crest: ['............', '.sssssssss..', '.sgggsGGGs..', '.sgggsGGGs..', '.sggyyyGGs..', '.sGGyyyggs..', '.sGGGsgggs..', '.sGGGsgggs..', '..sGGsggs...', '...sGsgs....', '....sss.....', '............'],
    sunscarab: ['.....y......', '..y..y..y...', '...ooooo....', '.k.oOOOo.k..', '..kooooook..', '..obbobbo...', '.kobBoBbok..', '..obbobbo...', '.kobbobbok..', '..oobobo....', '.k..ooo..k..', '............'],
    frostfeather: ['.........ww.', '.......wwcw.', '......wccbw.', '.....wcbcw..', '....wcbccw..', '....wbccw...', '...wbcccw...', '...bcccw....', '..bwccw.....', '..b.ww......', '.b..........', 'b...........'],
    lilypad: ['............', '....pp......', '...pwwp.....', '..ppwwpp....', '...gppgggg..', '.gggGGGGggg.', 'ggGGGGGGG...', 'gGGGGGG.....', 'gGGGGGGGGgg.', '.gGGGGGGGgg.', '...gggggg...', '............'],
    starbadge: ['.uu......uu.', '.uUu....uUu.', '..uUu..uUu..', '...uUuuUu...', '.....yy.....', '....yYYy....', '.yyyYYYYyyy.', '..yYYwwYYy..', '...yYYYYy...', '..yYYyyYYy..', '..yy....yy..', '............'],
    holder: ['............', '....oooo....', '...o....o...', '.oooooooooo.', '.oOOOOOOOOo.', '.oOrOyOcOOo.', '.oOrOyOcOOo.', '.oooooooooo.', '.oOOOOOOOOo.', '.oOOOOOOOOo.', '.oooooooooo.', '............'] };
  var CHARMCOL = { r: '#d8344a', R: '#ff7a84', p: '#ff9ac0', w: '#ffffff', c: '#6ad8ff', y: '#ffc02a', Y: '#ffe98a', b: '#4aa0f0', B: '#bfe8ff', k: '#2a1a4a', s: '#c4cce0', g: '#2f9a52', G: '#7cd86a', o: '#a8683a', O: '#e8b070', u: '#4a5ad8', U: '#8aa0ff' }, CICON = {};
  function charmArt(c, k, z) {   // z: how big one dot is. Drawn with its middle at 0, 0
    var A = CHARMS[k], i, j, at = function (a, b) { return A[b] && A[b][a] && A[b][a] !== '.' ? A[b][a] : null; }; for (j = -1; j < 13; j++) for (i = -1; i < 13; i++) { var q = at(i, j); if (q) pr(c, CHARMCOL[q], (i - 6) * z, (j - 6) * z, z, z); else if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) pr(c, '#1a1230', (i - 6) * z, (j - 6) * z, z, z); }
  }
  function charmIcon(k) { if (!CHARMS[k]) return ''; if (!CICON[k]) { var v = document.createElement('canvas'), c = v.getContext('2d'); v.width = v.height = 56; c.translate(28, 28); charmArt(c, k, 4); CICON[k] = v.toDataURL(); } return '<img class="cicon" src="' + CICON[k] + '" alt="" width="42" height="42">'; }
  function itemArt(c, k) {   // the five great treasures
    if (CHARMS[k]) return charmArt(c, k, 3.4);
    var T = M.KIT[k]; c.save(); if (k === 'forged') { plump(c, '#1a1230', -20, -18, 40, 40); plump(c, '#6a8cc8', -18, -16, 36, 36); plump(c, '#a8c4f0', -16, -15, 20, 24); pr(c, '#dfeaff', -12, -13, 12, 3); pr(c, '#1a1230', -7, -18, 14, 5); pr(c, '#ffd23f', -2, -8, 4, 18); pr(c, '#ffd23f', -9, -2, 18, 5); pr(c, '#ffd23f', -6, -5, 12, 11); pr(c, '#fff6c8', -2, -4, 3, 6); } else if (T.slot === 'weapon') { ['#ff4fa3', '#ff9a2a', '#ffe066', '#5cf28a', '#4fd1ff', '#b56bff'].forEach(function (q, i) { pr(c, q, -5, 16 - i * 8, 10, 8); }); pr(c, '#ffd23f', -13, 18, 26, 5); } else if (T.slot === 'armor') { plump(c, '#1a1230', -18, -18, 36, 38); plump(c, '#c23a44', -16, -16, 32, 34); for (var i = 0; i < 9; i++) pr(c, '#ffb040', -12 + i % 3 * 9, -11 + Math.floor(i / 3) * 10, 6, 5); } else if (k === 'sneakers') { pr(c, '#1a1230', -18, -4, 34, 18); pr(c, '#fff', -16, -2, 14, 12); pr(c, '#e8334a', -16, 2, 30, 8); pr(c, '#bfe8ff', -22, -12, 12, 6); pr(c, '#bfe8ff', -24, -6, 10, 4); } else if (k === 'glow') { c.scale(1.6, 1.6); lootArt(c, 'coin', 14); sparkle(c, 0, 0, 22, 1); } else googly(c, 0, 0, 17, 0, '#ffd23f'); c.restore();
  }
  // --- the map of the realm: only where Kreos has been, and what the ruler marked
  var MAPCOL = [['#4fae78', '#2a7a5a', '#e8c484', '#dfe8f4', '#6a8a5c', '#8cb85a'], ['#2f7a50', '#164a3c', '#a8803c', '#8aa0b8', '#4a6040', '#5c8a40'], ['#76708a', '#54686a', '#b0743c', '#8490b4', '#5c6452', '#8a8664'], ['#6cc08a', '#3a8a68', '#cfa45c', '#b4c4de', '#7c9a68', '#a4cc6c']];
  function mapPic() {
    if (RW.mapImg) return RW.mapImg; var m = rmap(), k = document.createElement('canvas'), c = k.getContext('2d'), sn = S.realm.seen[S.realm.map], B = M.REALM.block, cols = m.w / B; k.width = m.w; k.height = m.h;
    var im = c.createImageData(m.w, m.h), d = im.data, HEX = mapPic.hex || (mapPic.hex = {}), col, rgb, p;
    for (var y = 0; y < m.h; y++) for (var x = 0; x < m.w; x++) { if (sn[Math.floor(y / B) * cols + Math.floor(x / B)] !== '1') { col = (x + y) % 2 ? '#14104a' : '#18145a'; } else { var t = m.t[y * m.w + x], b = m.b[y * m.w + x]; col = S.realm.map === 'wastes' ? (t === 2 ? '#2a3050' : t === 13 ? '#4c3a78' : t === 6 ? '#9a9094' : t === 1 ? '#d4ccc4' : t === 7 ? '#5a4e64' : t === 4 ? '#55505e' : t === 3 ? '#6c6870' : t === 5 ? '#c8bca6' : backAt(b) ? WCO[b][0] : S.realm.notes[M.WASTE_ORDER[b - 1]] ? mix(WGB[b][0], M.WASTES[M.WASTE_ORDER[b - 1]].color, 0.3) : WGB[b][0]) : UNDER[S.realm.map] && UNDER[S.realm.map].sky ? (t === 13 ? '#2c4a70' : t === 6 ? '#b8804a' : t === 10 || t === 5 ? (t === 5 && S.realm.map !== 'heights' ? '#f4dcb4' : skyLand(S.realm.map, y) === 3 ? '#ffffff' : '#a4cc64') : skyLand(S.realm.map, y) === 3 ? '#98a4c4' : '#4a7248') : t === 2 ? '#2f78d8' : t === 1 && S.realm.map === 'world' ? '#f4dcb4' : t === 6 ? (S.realm.map === 'deeps' ? '#8490a8' : '#b8804a') : t === 7 ? '#c23a44' : t === 8 ? '#7a5230' : t === 13 ? '#07040f' : t === 14 ? '#2c6aa8' : t === 15 ? '#e8501a' : UNDER[S.realm.map] && t === 5 ? (['#62a04a', '#e8c078', '#a8e0ff', '#5aa070', '#c8ccd8'][+S.realm.map[1]] || '#b8c4d8') : UNDER[S.realm.map] && t === 4 ? '#5c548c' : t === 10 || t === 1 ? '#9a90cc' : t === 11 ? '#3c3266' : t === 12 ? '#120c30' : MAPCOL[t === 3 ? 1 : t === 4 ? 2 : t === 5 ? 3 : 0][b]; } col = col || '#9a90cc'; rgb = HEX[col] || (HEX[col] = [1, 3, 5].map(function (q) { return parseInt(col.slice(q, q + 2), 16); })); p = (y * m.w + x) * 4; d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = 255; }
    c.putImageData(im, 0, 0);
    return (RW.mapImg = k);
  }
  function mapSeen(q) { var R = S.realm, m = rmap(), B = M.REALM.block; return R.seen[R.map][Math.floor(q.y / B) * (m.w / B) + Math.floor(q.x / B)] === '1' || (q.type === 'cave' && R.royal > 0) || (q.type === 'pass' && M.allKnightsHome(R)) || (q.type === 'wastes' && R.told) || (q.type === 'door' && R.royal > 1); }
  function mapMarks(c, x0, y0, k, small) {
    rmap().things.forEach(function (q) { if (q.type === 'ruler' || q.type === 'gate' || q.type === 'sign' || (q.type === 'find' && !M.findWanted(S, q)) || !mapSeen(q) || (q.type === 'chest' && S.realm.opened[q.id])) return; var X = x0 + (q.x + 0.5) * k, Y = y0 + (q.y + 0.5) * k, z = small ? 2.5 : 5; if (X < x0 || Y < y0) return; c.fillStyle = '#05041a'; c.fillRect(X - z - 1, Y - z - 1, z * 2 + 2, z * 2 + 2); c.fillStyle = q.type === 'door' ? S.realm.opened['prize' + q.n] ? '#8a80a8' : DOORCOL[q.n][1] : { cave: '#120a24', castle: '#b8b0dc', spring: '#7cd0ff', chest: '#ffd23f', up: '#fff2c0', down: '#443a70', treasure: '#ffe066', trailback: '#ffe8b0', trailexit: '#ffe8b0', route: '#ffe8b0', relic: '#ffd23f', camp: '#e8583a', lookout: '#6ae8ff', find: '#ff9a3a', wastes: '#c86a5a', string: S.realm.notes[q.region] ? M.WASTES[q.region || 'meadow'].color : '#f0d8ff', clue: '#e8dcc0', stormgate: '#8a6ad8', towerdoor: '#ffd8ff' }[q.type] || '#c4ccff'; c.fillRect(X - z, Y - z, z * 2, z * 2); if (q.type === 'door' && !S.realm.opened['prize' + q.n]) { c.fillStyle = '#fff'; c.fillRect(X - 1, Y - z + 1, 2, z * 2 - 2); c.fillRect(X - z + 1, Y - 1, z * 2 - 2, 2); } });
  }
  function miniX() { if (!RW.cam) return W - 128; var a = RW.x * TL - RW.cam[0], b = RW.y * TL - RW.cam[1]; if (a > W - 250 && b > H - 230) RW.miniL = true; else if (a < W - 330 || b < H - 290) RW.miniL = false; return RW.miniL ? 12 : W - 128; }
  function realmMini(c) {   // a small map in the lower right corner
    if (RW.map || S.realm.map === 'castle') return; var w = 116, h = 84, x = miniX(), y = H - h - 12, k = 2.5, m = rmap(), sx = m.w < w / k ? (m.w - w / k) / 2 : Math.max(0, Math.min(m.w - w / k, RW.x - w / k / 2)), sy = m.h < h / k ? (m.h - h / k) / 2 : Math.max(0, Math.min(m.h - h / k, RW.y - h / k / 2)); c.fillStyle = '#05041a'; c.fillRect(x - 5, y - 5, w + 10, h + 10); c.fillStyle = '#fff'; c.fillRect(x - 3, y - 3, w + 6, h + 6); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#14104a'; c.fillRect(x, y, w, h); c.imageSmoothingEnabled = false; c.drawImage(mapPic(), x - sx * k, y - sy * k, m.w * k, m.h * k); c.imageSmoothingEnabled = true; mapMarks(c, x - sx * k, y - sy * k, k, true); c.fillStyle = '#ff3131'; c.fillRect(x + (RW.x - sx) * k - 3, y + (RW.y - sy) * k - 3, 6, 6); c.restore();
  }
  function realmBig(c, t) {
    var m = rmap(), k = Math.min(756 / m.w, 452 / m.h), w = m.w * k, h = m.h * k, x = (W - w) / 2, y = 56 + (452 - h) / 2; c.save(); c.globalAlpha = 1; pixWindow(c, 14, 10, W - 28, H - 20); c.fillStyle = '#ffe066'; c.font = '700 24px ' + PIX; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(S.realm.map === 'world' ? 'The Imagination Realm' : S.realm.map === 'wastes' ? 'The Wastelands' : RW.name, 36, 38); c.fillStyle = '#c4ccff'; c.font = '400 17px ' + PIX; c.textAlign = 'right'; c.fillText('Tap to close', W - 36, 38); c.imageSmoothingEnabled = false; c.drawImage(mapPic(), x, y, w, h); c.imageSmoothingEnabled = true; mapMarks(c, x, y, k);
    if (S.realm.map === 'world') m.towns.forEach(function (T) { if (mapSeen({ x: T.x + 8, y: T.y + 8 })) pixWords(c, T.name, x + (T.x + T.w / 2) * k, y + T.y * k - 4, 16, '#fff', 'center'); }); if (m.castle && mapSeen(m.castle)) pixWords(c, 'Castle', x + m.castle.x * k, y + (m.castle.y - 7) * k, 16, '#ffe066', 'center'); if (S.realm.map === 'world') m.things.forEach(function (q) { if (q.type === 'wastes' && mapSeen(q)) pixWords(c, S.realm.told ? 'To the wastelands' + (M.passageOpen(S) ? '' : ' (closed)') : 'Old passage', x + (q.x + 0.5) * k - 12, y + (q.y - 1.2) * k, 14, '#e8b8a0', 'center'); if (q.type === 'pass' && (mapSeen(q) || M.allKnightsHome(S.realm))) pixWords(c, 'Old pass', x + (q.x + 0.5) * k, y + (q.y - 1.2) * k, 14, '#c8ccd8', 'center'); if (q.type === 'door' && mapSeen(q)) pixWords(c, M.VAULTS[q.n].name.replace('The ', ''), x + (q.x + 0.5) * k, y + (q.y - 1.2) * k, 14, '#ff9ac0', 'center'); });   // each star door with its dungeon's name
    if (S.realm.map === 'wastes') m.things.forEach(function (q) { if (q.type === 'string' && mapSeen(q)) pixWords(c, S.realm.notes[q.region] ? '♪' : 'String', x + (q.x + 0.5) * k, y + (q.y - 1.6) * k, 14, S.realm.notes[q.region] ? M.WASTES[q.region].color : '#f0d8ff', 'center'); if (q.type === 'towerdoor' && mapSeen(q)) pixWords(c, 'The tower', x + (q.x + 0.5) * k, y + (q.y - 1.6) * k, 14, '#ffd8ff', 'center'); });
    if (S.realm.map === 'wastes' && mapSeen({ x: 94, y: 62 })) pixWords(c, M.played(S.realm, 'threadbare') ? 'Homespun' : 'Threadbare', x + 94 * k, y + 50 * k, 15, '#fff', 'center');
    if (Math.floor(t * 3) % 2 || prefs.reducedMotion) { c.fillStyle = '#fff'; c.fillRect(x + RW.x * k - 6, y + RW.y * k - 6, 12, 12); } c.fillStyle = '#ff3131'; c.fillRect(x + RW.x * k - 4, y + RW.y * k - 4, 8, 8);
    c.textAlign = 'left'; c.font = '400 16px ' + PIX; var lx = 36; (S.realm.map === 'wastes' ? [['#ff3131', 'Kreos'], ['#ffd23f', 'chest'], ['#e8583a', 'camp'], ['#f0d8ff', 'string'], ['#e8dcc0', 'something odd']] : [['#ff3131', 'Kreos'], ['#ffd23f', 'chest'], ['#7cd0ff', 'spring'], ['#120a24', 'cave'], ['#ff9ac0', 'star door']]).forEach(function (q) { c.fillStyle = '#fff'; c.fillRect(lx - 1, H - 43, 14, 14); c.fillStyle = q[0]; c.fillRect(lx, H - 42, 12, 12); c.fillStyle = '#fff'; c.fillText(q[1], lx + 19, H - 35); lx += 34 + c.measureText(q[1]).width; }); c.restore();
  }
  // --- a battle out in the world
  function battleLand() { var R = S.realm, m = rmap(); if (R.map === 'wastes') return M.songHere(S) ? { meadow: 'plains', dustflats: 'desert', stumpwood: 'forest' }[M.songHere(S)] || 'plains' : 'waste' + (m.b[Math.floor(R.y) * m.w + Math.floor(R.x)] || 1); return UNDER[R.map] && UNDER[R.map].sky ? (R.map === 'stargate' || (R.map === 'heights' && R.y >= 17) ? 'alpine' : M.trekOf(R.map).land) : R.map === 'deeps' && R.x < 39 ? 'cavern' : UNDER[R.map] ? R.map : M.LANDS[m.b[Math.floor(R.y) * m.w + Math.floor(R.x)]] || 'plains'; }
  function wasteBack(c, b) {   // a gray sky, strings far off, and what's left of each region
    var r = rng(610 + b), G = WGB[b], i, x, y, n1 = function (i, q) { var v = Math.sin(i * 127.1 + q * 311.7) * 43758.5453; return v - Math.floor(v); }, line = function (x, q, f) { var u = x / f, i = Math.floor(u); u -= i; u = u * u * (3 - 2 * u); return n1(i, q) * (1 - u) + n1(i + 1, q) * u; }, eye = b === 6; c.save(); c.scale(PX, PX);
    for (y = 0; y < 27; y++) pr(c, mix(eye ? '#2a1e4a' : '#6c6a7c', eye ? '#7a5490' : b === 4 ? '#cfc2ae' : '#b8b4bc', y / 26), 0, y * 4, 320, 4); for (i = 0; i < 15; i++) { x = Math.round(n1(i, 3) * 330 - 30); y = Math.round(4 + n1(i, 4) * 46); var w = Math.round(50 + n1(i, 5) * 90); pr(c, mix(eye ? '#46306a' : '#807e8e', '#c4c0c8', n1(i, 6) * (eye ? 0.2 : 0.5)), x, y, w, 3); pr(c, mix(eye ? '#3a2658' : '#74727f', '#b4b0ba', n1(i, 6) * (eye ? 0.2 : 0.5)), x + 10, y + 3, w - 26, 2); }
    if (!eye) { for (x = 236; x < 246; x++) pr(c, '#4c4660', x, 48 + (x < 238 || x > 243 ? 4 : 0), 1, 50); pr(c, '#4c4660', 233, 44, 16, 6); pr(c, '#e8b8ff', 240, 52, 2, 3); [[-120, 0], [-60, 0], [-20, 0], [30, 0], [70, 0]].forEach(function (q, i) { for (y = 0; y < 44; y++) pr(c, 'rgba(228,190,255,' + (0.25 + y / 110).toFixed(2) + ')', Math.round(241 + q[0] * Math.pow(1 - y / 44, 2)), y, 1, 1); }); }   // the tower, far off
    for (x = 0; x < 320; x++) { y = 88 + Math.round(line(x, 11, 40) * 12 + line(x, 12, 9) * 3); pr(c, mix(G[1], '#5a5668', 0.55), x, y, 1, 30); pr(c, mix(G[2], '#5a5668', 0.4), x, y, 1, 1); }
    if (b === 5) { for (y = 92; y < 108; y++) pr(c, y % 3 ? '#252a44' : '#343a5c', 0, y, 320, 1); pr(c, '#a8acb8', 0, 107, 320, 2); } if (b === 3) [30, 112, 262].forEach(function (x, i) { c.drawImage(hutSpr(i), x, 34 + i % 2 * 4); }); else if (eye) { for (i = 0; i < 9; i++) c.drawImage(puffSpr(i % 3), i * 40 - 24, 82 + i % 2 * 6); } else for (i = 0; i < (b === 2 ? 24 : b === 4 ? 7 : 11); i++) { var P = wasteProp(b, n1(i, 8) < (b === 4 ? 0.6 : 0.2) ? 4 : 3, i % 2), px = Math.round(n1(i, 9) * 310 - 6), py = 108 - P.height + i % 3 * 3; if (Math.abs(px - 236) > 14 || b === 2) c.drawImage(P, px, py); }
    pr(c, G[0], 0, 108, 320, 116); for (i = 0; i < 300; i++) { x = Math.floor(r() * 320); y = 109 + Math.floor(r() * 113); pr(c, r() < 0.5 ? G[1] : G[2], x, y, 2 + Math.floor((y - 100) / 24), 1); } for (i = 0; i < 26; i++) { x = Math.floor(r() * 312); y = 113 + Math.floor(r() * 100); if (b === 4) { pr(c, '#877b6a', x, y, 12, 1); pr(c, '#877b6a', x + 11, y, 1, 6); pr(c, '#877b6a', x + 12, y + 5, 8, 1); } else if (b === 3 && i % 3 === 0) { pr(c, '#d4c8d8', x, y, 10, 1); pr(c, '#d4c8d8', x + 9, y + 1, 1, 4); pr(c, '#d4c8d8', x + 3, y + 4, 7, 1); } else if (eye) pr(c, '#8a6ab8', x, y, 6, 1); else { pr(c, G[2], x, y, 1, 4); pr(c, G[2], x + 2, y - 1, 1, 5); pr(c, G[2], x + 4, y + 1, 1, 3); } }
    c.fillStyle = 'rgba(20,10,60,.16)'; c.beginPath(); c.ellipse(132, 182, 44, 8, 0, 0, 7); c.fill(); c.restore();
  }
  function battleLayer(land) { return spr('battle' + land, 640, 448, function (c) { c.scale(0.8, 0.8); battleBack(land)(c); }); }
  function battleBack(land) {
    return function (c) {
      if (/^waste/.test(land)) return wasteBack(c, +land[5]); if (UNDER[land]) return dungeonBack(c, land, 17); var alp = land === 'alpine', b = alp ? 3 : M.LANDS.indexOf(land), G = GROUND[alp ? 5 : b], r = rng(90 + b), i, x, y, sky = [['#7cc8f4', '#bfe8ff'], ['#2a5a6a', '#5a9a90'], ['#f4b860', '#ffe6a8'], ['#8ab4e8', '#dcecff'], ['#6a7a6a', '#a8b890'], ['#7cc8f4', '#d4f0d8']][b]; c.save(); c.scale(PX, PX);
      for (y = 0; y < 14; y++) pr(c, mix(sky[0], sky[1], y / 13), 0, y * 8, 320, 8); if (b !== 1) for (i = 0; i < 5; i++) { x = r() * 290; y = 12 + r() * 34; plump(c, b === 2 ? '#fff2c8' : '#ffffff', x, y, 40, 10); plump(c, b === 2 ? '#fff2c8' : '#ffffff', x + 9, y - 6, 20, 12); }
      if (b === 3 || b === 5 || b === 0) for (i = 0; i < 7; i++) { var px = i * 52 - 10 + r() * 14, ph = b === 3 ? 56 + r() * 24 : 22 + r() * 16, wd = b === 3 ? 0.8 : 2; for (y = 0; y < ph; y++) { var w2 = Math.round(b === 3 ? y * wd + 2 : Math.sqrt(y) * 11); pr(c, b === 3 ? (y < 18 ? '#ffffff' : '#7a88b0') : mix(G[0], sky[1], 0.35), px + 26 - w2 / 2, 106 - ph + y, w2, 1); if (b === 3 && y >= 18) pr(c, '#a8b6d8', px + 26 - w2 / 2, 106 - ph + y, w2 * 0.35, 1); } }
      if (b === 2) for (x = 0; x < 320; x++) { y = 92 + Math.sin(x / 26) * 7 + Math.sin(x / 61) * 5; pr(c, '#d8a458', x, y, 1, 30); } if (b === 1 || b === 4) for (i = 0; i < 22; i++) { var T = treeSpr(b, i % 3 === 1 ? 1 : 0); c.drawImage(T, i * 15 - 8, 80 + (i % 2) * 5); }
      if (alp) { for (x = 0; x < 320; x++) { y = 92 + Math.sin(x / 31) * 5 + Math.sin(x / 13 + 1) * 2; pr(c, '#5c8a4a', x, y, 1, 30); pr(c, '#74a458', x, y, 1, 2); } for (i = 0; i < 30; i++) { if (r() < 0.25) continue; c.drawImage(i % 7 === 3 ? rockSpr(0, 1) : pineSpr(i % 2), i * 11 - 8, 79 + (i % 3) * 4); } }   // below the snow line: green slopes and pines, with the mountains behind
      pr(c, G[0], 0, 106, 320, 118); for (i = 0; i < 260; i++) { x = Math.floor(r() * 320); y = 108 + Math.floor(r() * r() * 112 + r() * 4); pr(c, r() < 0.5 ? G[1] : G[2], x, y, 2 + Math.floor((y - 100) / 24), 1); } for (i = 0; i < 26; i++) { x = Math.floor(r() * 316); y = 112 + Math.floor(r() * 100); if (b === 2 || (b === 3 && !alp)) pr(c, b === 2 ? '#b98a48' : '#a4b6d2', x, y, 5, 2); else { if (alp && i % 4 === 0) { pr(c, ['#ffe066', '#ff8ac0', '#ffffff'][i % 3], x + 8, y, 3, 3); pr(c, '#1a1230', x + 9, y + 1, 1, 1); } pr(c, G[2], x, y, 1, 4); pr(c, G[2], x + 2, y - 1, 1, 5); pr(c, G[2], x + 4, y, 1, 4); } }
      c.fillStyle = 'rgba(20,10,60,.16)'; c.beginPath(); c.ellipse(132, 182, 44, 8, 0, 0, 7); c.fill(); c.restore();   // a soft spot where Kreos stands. The creature brings its own shadow, so none is left once it's gone
    };
  }
  function realmBattle(c, t, nowS) {
    var s = c.canvas.width / W, f = M.caveFoe(S), e = nowS - CFX.at, land = battleLand(); LIGHTS = []; GLOWS = []; RW.fight = true; RW.land = land;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(battleLayer(land), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round'; if (UNDER[land] && land !== 'cavern' && !/^v[02]$/.test(themeOf(land))) torches(c, t);
    HK.x = CKREOS[0]; HK.y = CKREOS[1]; HK.dir = 1; HK.phase = 'idle'; HK.free = false; var big = function (k) { return k === 'dragon' ? 1.18 : M.CREATURES[k].boss ? 1.12 : 1; }, pal = M.buddy(S); if (pal) palFollow(c, pal, t, e, f || CFX.won, true);
    if (f) drawCreature(c, f, CFOE[0] + (M.CREATURES[f].boss ? 20 : 0), CFOE[1] + 6, t, big(f), CFX.foe === f && CFX.dealt > 0 ? e : -1, 1);
    var team = RPG() ? M.partyOf(S) : []; team.forEach(function (n, j) { var bx = 232 - j * 54, by = 426 + (j % 2) * 24, ch = CFX.move === 'knights' && e >= 0 && e < 0.8 && !prefs.reducedMotion ? Math.sin(e / 0.8 * Math.PI) * (CFOE[0] - 90 - bx) : 0;   // the Star Knights who came along
      c.save(); c.translate(bx + ch, by); c.scale(1.5, 1.5); person(c, { name: M.KNIGHT_NAMES[n], hair: KNIGHT_LINES[n].hair, coat: '#5a4a8a', helm: true }, 0, 0, t, n + 2); c.restore(); });
    var tip = caveKreos(c, t, nowS); if (pal) palFollow(c, pal, t, e, f || CFX.won, false);
    if (!f && CFX.won && e < 1.4) { drawCreature(c, CFX.won, CFOE[0], CFOE[1] - e * 30, t, (1 + e * 0.2) * big(CFX.won), -1, Math.max(0, 1 - e / 1.2)); for (var i = 0; i < 24; i++) { var a = i / 24 * 6.28, d2 = e * 160; sparkle(c, CFOE[0] + Math.cos(a) * d2, CFOE[1] - 60 + Math.sin(a) * d2 * 0.7, 10, Math.max(0, 1 - e / 1.4)); } }
    if (CFX.move === 'attack' && e < 0.8 && S.cave.role === 'magician' && !prefs.reducedMotion) { var u = Math.min(1, e / 0.35); for (var j = 0; j < 6; j++) sparkle(c, tip[0] + (CFOE[0] - tip[0]) * u + Math.sin(j * 2 + e * 20) * 10, tip[1] + (CFOE[1] - 70 - tip[1]) * u + Math.cos(j * 3) * 10, 12 - j, 1 - e / 0.8); }
    strikeFx(c, e); var fl = CFX.struck > 0 ? e - STRIKE.at - STRIKE.len * 0.5 : e; if (CFX.took > 0 && fl > 0 && fl < 0.5) { c.fillStyle = 'rgba(255,60,90,' + (0.3 * (1 - fl / 0.5)).toFixed(2) + ')'; c.fillRect(0, 0, W, H); } lootDraw(c, t, nowS); heartsHud(c, nowS); if (battleOn()) post(c, function (c) { battleUI(c, t, nowS); }); hitWords(c, nowS);
  }
  // ---- looking through the telescope on the far side: a cut scene that shows the tower --------------------------
  // One long painted view in big pixels: the plain, the tower at TOWX, its strings going up. A camera (x, y: the middle of the
  // picture, z: zoom) moves over it, and `r` is how wide the telescope's eye is. Each part has a line and a place for the camera
  var CUT = null, TOWX = 620;
  function cutParts() {
    var team = M.partyOf(S), who = team.length ? M.KNIGHT_NAMES[team[0]] : null;
    return [{ x: 60, y: 120, z: 1.25, r: 78, len: 3.4, say: 'Kreos leaned in, and closed one eye…' },
      { x: 400, y: 128, z: 1.25, r: 84, len: 5, say: 'Past the meadow. Past the last hills, to where nothing grows…' },
      { x: TOWX, y: 118, z: 1.25, r: 84, len: 3.6, say: 'Wait. What’s that?' },
      { x: TOWX, y: -150, z: 1.25, r: 84, len: 6, say: 'A tower. Up, and up, and up it went, higher than the mountains.' },
      { x: TOWX, y: -22, z: 0.34, r: 330, len: 6.5, say: 'And from the top, strings of light. Hundreds of them, running up into the sky.' },
      { x: TOWX, y: -160, z: 1.7, r: 330, len: 4.6, lit: true, say: 'High in the tower, a light came on.' },
      { x: TOWX, y: -22, z: 0.34, r: 330, len: 6, lit: true, say: who ? '“That’s where the strings lead,” said ' + who + '. “That’s where we’re going.”' : 'So that’s where all the strings lead.' }];
  }
  function cutStart(msg, again) { KEYS = {}; RW.path = []; RW.say = null; RW.moving = false; var P = cutParts(); if (again) P = [Object.assign({}, P[P.length - 1], { len: 8, again: true, say: 'There it stands. The strings still run up into the sky, and the light is still on.' })];   // after the first time: straight to the wide view
    CUT = { parts: P, i: 0, at: performance.now() / 1000, t0: performance.now() / 1000, from: again ? P[0] : Object.assign({}, P[0], { x: 0 }), cam: null, msg: msg, full: false }; $('say').textContent = P[0].say; }
  function cutGo() { CUT.i++; if (CUT.i >= CUT.parts.length) return cutEnd(); CUT.from = CUT.cam || CUT.parts[CUT.i - 1]; CUT.at = performance.now() / 1000; CUT.full = false; $('say').textContent = CUT.parts[CUT.i].say; }
  function cutNext() { var P = CUT.parts[CUT.i], e = performance.now() / 1000 - CUT.at; if (!CUT.full && !prefs.reducedMotion && e * 34 < P.say.length) CUT.full = true; else cutGo(); }   // a tap finishes the line first, then goes on
  function cutEnd() { var m = CUT && CUT.msg; CUT = null; RW.fade = performance.now() / 1000; RW.grace = RW.fade + 1.5; if (m) toast(m); }
  function towerSpr(lit) {
    return spr('strtower' + (lit ? 1 : 0), 130, 384, function (c) {   // great dark boxes stacked up and taped, a little crooked, with a crown the strings are tied to
      var K = '#0c0820', A = ['#2c2348', '#372c5a', '#443770'], r = rng(4242), y = 384, i = 0, j, x, w, h;
      while (y > 84) { h = 26 + Math.floor(r() * 10); w = Math.round(34 + (y / 384) * 34) + (i % 3 === 1 ? 6 : 0); x = 65 - (w >> 1) + (i % 2 ? 2 : -2); h = Math.min(h, y - 80);
        pr(c, K, x - 1, y - h, w + 2, h); pr(c, A[1], x, y - h + 1, w, h - 1); pr(c, A[2], x, y - h + 1, Math.round(w * 0.28), h - 1); pr(c, A[0], x + Math.round(w * 0.74), y - h + 1, w - Math.round(w * 0.74), h - 1); pr(c, '#5c4c8c', x, y - h + 1, w, 1);
        pr(c, '#574a7c', 62 + (i % 2 ? 6 : -6), y - h + 1, 6, h - 1); for (j = 0; j < 3; j++) pr(c, A[0], x + 3 + Math.floor(r() * (w - 12)), y - h + 5 + Math.floor(r() * Math.max(1, h - 9)), 6, 1);
        if (i > 1 && i % 2 === 0) { var wx = 65 + (i % 4 ? 9 : -14); pr(c, K, wx, y - h + 9, 6, 10); pr(c, '#1c1536', wx + 1, y - h + 10, 4, 8); }
        if (i % 3 === 2) { pr(c, K, x - 9, y - h + 4, 10, 14); pr(c, A[1], x - 8, y - h + 5, 9, 8); pr(c, K, x + w - 1, y - h + 10, 10, 14); pr(c, A[0], x + w - 1, y - h + 11, 9, 8); }   // boxes sticking out at the sides
        y -= h; i++; }
      pr(c, K, 34, 58, 62, 28); pr(c, A[1], 35, 59, 60, 26); pr(c, A[2], 35, 59, 18, 26); pr(c, '#5c4c8c', 35, 59, 60, 2); pr(c, A[0], 80, 61, 15, 24);
      pr(c, K, 56, 64, 18, 19); pr(c, lit ? '#e8a0ff' : '#1c1536', 57, 65, 16, 17); if (lit) { pr(c, '#ffe8ff', 60, 68, 10, 11); } pr(c, K, 64, 64, 2, 19); pr(c, K, 56, 73, 18, 1);   // the great window
      [[34, 30, 30], [50, 12, 48], [64, 2, 58], [78, 14, 46], [92, 34, 26]].forEach(function (q) { for (j = 0; j < q[2]; j++) { var tw = 1 + Math.floor(j / q[2] * 5); pr(c, K, q[0] - tw, q[1] + j, tw * 2 + 1, 1); if (tw > 1) pr(c, A[2], q[0] - tw + 1, q[1] + j, tw, 1); } pr(c, '#f0c8ff', q[0] - 1, q[1] - 1, 3, 3); });   // the prongs of the crown
    });
  }
  // the land round the tower, painted once: x from LX, y from LY. A green meadow on the left dries out toward the tower, which
  // stands on a crag in a dark lake, with the mountains and the last of the sunset behind it
  var LX = -160, LY = -300, LW = 1320, LH = 720, SHORE = 178;
  function towerLand() {
    return spr('towerland', LW, LH, function (c) {
      var n1 = function (i, sd) { var v = Math.sin(i * 127.1 + sd * 311.7) * 43758.5453; return v - Math.floor(v); }, line = function (x, sd, f) { var u = x / f, i = Math.floor(u); u -= i; return n1(i, sd) * (1 - u) + n1(i + 1, sd) * u; };
      var ridge = function (x, q) { return q.y - q.h * (0.62 * line(x, q.s, q.f) + 0.25 * line(x, q.s + 9, q.f / 2.7) + 0.13 * line(x, q.s + 17, q.f / 7)); }, hex = function (h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
      var B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], sky = ['#0b0828', '#140d3a', '#21124e', '#351a62', '#522472', '#77307c', '#a0427c', '#c85c74', '#e8836a', '#fbb46e', '#ffd992'].map(hex);
      var far = [{ y: 158, h: 118, f: 74, s: 3, a: '#7c4684', b: '#6a3a78', w: '#d890a0', cap: 13 }, { y: 162, h: 92, f: 52, s: 21, a: '#573470', b: '#452a60', w: '#a870a0', cap: 7 }, { y: 166, h: 54, f: 38, s: 40, a: '#3a2856', b: '#2e2048', w: null, cap: 0 }];
      far.forEach(function (q) { q.a = hex(q.a); q.b = hex(q.b); q.w = q.w && hex(q.w); q.r = []; for (var x = -60; x <= LW + 60; x++) q.r[x + 60] = Math.round(ridge(x + LX, q)); });
      var im = c.createImageData(LW, LH), d = im.data, x, y, i, k;
      for (y = 0; y < LH; y++) for (x = 0; x < LW; x++) {
        var X = x + LX, Y = y + LY, dt = (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16, near = Math.max(0, 1 - Math.abs(X - TOWX) / 620), v = Math.pow(Math.max(0, Math.min(1, (Y + 300) / 445)), 1.5) * (0.84 + 0.16 * near) * 10, col = sky[Math.min(10, Math.floor(v + dt))];
        for (k = 0; k < 3; k++) { var q = far[k], top = q.r[x + 60]; if (Y < top) continue; var dp = Y - top, sx = x + 60 + Math.round(dp * 0.45), lit = (q.r[Math.min(LW + 119, sx + 3)] || top) < (q.r[Math.max(0, sx - 3)] || top); col = lit ? q.a : q.b; if (q.w && top < q.y - q.h * 0.5 && dp < q.cap + (n1(X, k) * 5) - (lit ? 0 : 4)) col = q.w; if (Y > q.y - 34 && dt < (Y - q.y + 34) / 60) col = k === 2 ? hex('#6a3e74') : hex('#a85c84'); }   // haze pools at their feet
        i = (y * LW + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; }
      c.putImageData(im, 0, 0); c.translate(-LX, -LY);
      var disc = function (cx, cy, r, col) { for (var j = -r; j <= r; j++) { var w = Math.round(Math.sqrt(r * r - j * j)); pr(c, col, Math.round(cx) - w, Math.round(cy) + j, w * 2 + 1, 1); } };
      // the moon, low and huge, off to one side
      c.globalAlpha = 0.1; [92, 78, 66].forEach(function (r) { disc(800, -78, r, '#ffd8e8'); }); c.globalAlpha = 1; disc(800, -78, 52, '#f6d0c8'); disc(797, -81, 48, '#ffe8d8'); [[782, -100, 10], [812, -66, 13], [776, -62, 6], [822, -100, 5], [800, -84, 4]].forEach(function (q) { disc(q[0], q[1], q[2], '#ecc4bc'); disc(q[0] + 1, q[1] + 1, q[2] - 2, '#f4d2c8'); });
      // the ground, from meadow to ash
      var dry = function (x) { return Math.max(0, Math.min(1, (x - 150) / 250)); }, mixC = function (a, b, u) { a = hex(a); b = hex(b); return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * u); }).join(',') + ')'; };
      [[156, 9, 90, 60, '#6a7c50', '#5c3c5e', '#8a9860', '#8a5a78'], [170, 7, 61, 70, '#4e6a44', '#43304e', '#6c8854', '#6a4866'], [196, 8, 77, 80, '#38503a', '#30243e', '#4e6c48', '#4c3854'], [236, 10, 120, 90, '#26382e', '#1e1830', '#3a5240', '#342848']].forEach(function (g, n) {
        for (x = LX; x < LX + LW; x += 1) { var u = dry(x), wet = Math.abs(x - TOWX) < 250 - (n > 1 ? 0 : 0) && n < 3; y = Math.round(g[0] + (line(x, g[3], g[2]) - 0.5) * 2 * g[1] + (line(x, g[3] + 5, 9) - 0.5) * 3); if (wet && n > 0) continue; pr(c, mixC(g[4], g[5], u), x, y, 1, 420 - y); pr(c, mixC(g[6], g[7], u), x, y, 1, 1 + (x % 5 === 0 ? 1 : 0)); if (n1(x, n + 60) < 0.3) pr(c, mixC(g[6], g[7], u), x, y + 4 + Math.floor(n1(x, n + 70) * 26), 3, 1); }
        // pines in the meadow, then bare trees, then stumps
        for (i = 0; i < 95; i++) { x = Math.round(LX + 6 + i * 14 + n1(i, n + 80) * 10); u = dry(x); if (Math.abs(x - TOWX) < 262 && n < 3) continue; if (n1(i, n + 90) < 0.25 + u * 0.35) continue; y = Math.round(g[0] + (line(x, g[3], g[2]) - 0.5) * 2 * g[1]); var z = 0.7 + n * 0.35, D = mixC('#1c3028', '#1c142c', u), h = Math.round((13 + n1(i, n) * 9) * z), j;
          if (u < 0.45) { pr(c, '#2a2028', x, y - 3, 2, 5); for (j = 0; j < 4; j++) { var ww = Math.round((3 + j * 3) * z); pr(c, D, x + 1 - (ww >> 1), y - 2 - h + j * h / 4, ww, Math.ceil(h / 4) + 1); pr(c, mixC('#3e6a48', '#3a2c48', u), x + 1 - (ww >> 1), y - 2 - h + j * h / 4, Math.max(1, ww >> 1), 1); } }
          else { pr(c, D, x, y - h, 2, h + 2); [[0.35, -1, 6], [0.5, 1, 7], [0.72, -1, 4], [0.85, 1, 3]].forEach(function (b, bi) { if (n1(i * 5 + bi, n) < 0.25) return; for (var a = 0; a < b[2] * z; a++) pr(c, D, x + (b[1] > 0 ? 1 + a : -a), y - h * b[0] - Math.floor(a * 0.8), 1, 1); }); } } });
      // the lake: the sunset lying on dark water
      for (y = SHORE - 8; y < 420; y++) { var half = 262 + (y - SHORE) * 0.5 - (y < SHORE ? (SHORE - y) * 9 : 0); for (x = Math.round(TOWX - half); x < TOWX + half; x += 2) { var w2 = n1(x * 0.31 + y * 7.7, 2), e2 = (y - SHORE + 8) / 70 + (w2 - 0.5) * 0.3; pr(c, e2 < 0.12 ? '#b8607c' : e2 < 0.3 ? '#7c4078' : e2 < 0.55 ? '#4c2c66' : e2 < 0.9 ? '#2e1e50' : '#1e1640', x, y, 2, 1); } }
      for (i = 0; i < 130; i++) { x = TOWX - 250 + n1(i, 31) * 500; y = SHORE - 4 + n1(i, 32) * 90; pr(c, n1(i, 33) < 0.3 ? '#ffb48c' : '#a05888', Math.round(x), Math.round(y), 5 + Math.floor(n1(i, 34) * 14), 1); }
      for (y = SHORE + 8; y < 330; y++) { var sh = Math.round(Math.sin(y * 0.7) * 3 + Math.sin(y * 0.23) * 4); if (y % 3) pr(c, 'rgba(20,12,44,.72)', TOWX - 30 + sh, y, 60, 1); }   // the tower, upside down in the water
      // the broken causeway, coming out from the meadow side and stopping short
      for (x = TOWX - 262; x < TOWX - 34; x++) { if (x > TOWX - 142 && x < TOWX - 84) continue; var br = SHORE - 7 + Math.round(line(x, 44, 23) * 2); pr(c, '#5e4a74', x, br, 1, 2); pr(c, '#372a50', x, br + 2, 1, 4); if ((x - TOWX + 262) % 24 < 6) { pr(c, '#2a2042', x, br + 6, 1, 9); pr(c, '#4a3a62', x, br - 4, 1, 4); } }
      [[-138, 5], [-129, 9], [-104, 8], [-93, 4]].forEach(function (q) { pr(c, '#2a2042', TOWX + q[0], SHORE + q[1] - 6, 6, 5); pr(c, '#5e4a74', TOWX + q[0], SHORE + q[1] - 6, 6, 1); });
      // the crag the tower grows out of
      for (x = -92; x <= 92; x++) { var u2 = Math.abs(x) / 92, tp = Math.round(157 + Math.pow(u2, 1.7) * 26 - line(x + 300, 51, 11) * 9 * (u2 > 0.4 ? 1 : 0.2)); if (tp > SHORE + 7) continue; pr(c, x < -8 ? '#4a3a68' : '#33274e', TOWX + x, tp, 1, SHORE + 8 - tp); pr(c, x < 0 ? '#8a6090' : '#54406c', TOWX + x, tp, 1, 2); if (n1(x, 52) < 0.35) pr(c, '#241a3c', TOWX + x, tp + 4 + Math.floor(n1(x, 53) * 12), 1, 6); }
      pr(c, 'rgba(255,190,170,.55)', TOWX - 90, SHORE + 8, 180, 1); [[-104, 9], [101, 10], [116, 7], [-120, 6]].forEach(function (q) { for (var j = 0; j < q[1]; j++) pr(c, j < 2 ? '#6a4c7c' : '#33274e', TOWX + q[0] - (j >> 1), SHORE + 8 - q[1] + j, 2 + j, 1); });
    });
  }
  // a strip of storm cloud that repeats end to end. n: 0 far and small, 1 the middle, 2 near and heavy
  function stormSpr(n) {
    var Q = [{ w: 560, h: 64, r: 8, k: 64, p: ['#e8849a', '#9a4c84', '#74367a', '#5a2a6c'] }, { w: 760, h: 100, r: 13, k: 74, p: ['#c0608c', '#642e70', '#46205e', '#32184e'] }, { w: 1000, h: 140, r: 20, k: 80, p: ['#8a4484', '#34184c', '#241242', '#180c30'] }][n];
    return spr('storm' + n, Q.w, Q.h, function (c) { var r = rng(77 + n * 31), b = [], i; for (i = 0; i < Q.k; i++) { var bank = i % 5, mid = (bank + 0.5) / 5 * Q.w, u = (r() + r() + r()) / 1.5 - 1; b.push([mid + u * Q.w * 0.19, Q.h * 0.72 - Q.r * (0.5 + (1 - u * u) * r() * 2.2), Q.r * (0.55 + (1 - u * u) * (0.35 + r() * 0.5))]); } b.sort(function (a, z) { return a[1] - z[1]; });
      Q.p.forEach(function (col, l) { b.forEach(function (e) { var R2 = Math.round(e[2] - l * (1 + n)); if (R2 < 2) return; [-Q.w, 0, Q.w].forEach(function (o) { for (var y = -R2; y <= R2; y++) { var w = Math.round(Math.sqrt(R2 * R2 - y * y) * 1.75), yy = Math.round(e[1] + y - l * (1.6 + n)); if (yy > Q.h * 0.76 - l) continue; pr(c, col, Math.round(e[0] + o - w), yy, w * 2, 1); } }); }); });
      for (i = 0; i < 26 + n * 8; i++) { var x = r() * Q.w, y = Q.h * (0.7 + r() * 0.25), w = 20 + r() * 60 * (n + 1); [-Q.w, 0].forEach(function (o) { pr(c, Q.p[i % 3 ? 1 : 0], Math.round(x + o), Math.round(y), Math.round(w), 1 + (i % 2) * (n > 0 ? 1 : 0)); }); } });   // rags hanging underneath
  }
  function storm(c, cam, L, wide, n, y, speed, deep, tt, al) {   // deep: how far away. The farther, the less it moves when the camera does
    var k = stormSpr(n), off = tt * speed + cam.x * (1 - deep), yy = Math.round(y + (cam.y + 22) * (1 - deep) * 0.6), x = L - ((((L + off) % k.width) + k.width) % k.width); c.globalAlpha = al; for (; x < L + wide; x += k.width) c.drawImage(k, Math.round(x), yy); c.globalAlpha = 1; }
  function puffSpr(v) { return spr('puff' + v, 84, 30, function (c) { [['#a45c94', 0], ['#4a2a68', 2], ['#38205a', 5]].forEach(function (g) { for (var j = 0; j < 7; j++) { var u = j / 3 - 1, R2 = Math.round(5 + (1 - u * u) * 7 + (j * 5 + v * 3) % 4 - g[1] * 0.5), cx = 42 + u * 30, cy = 18 - g[1] * 0.7; for (var q = -R2; q <= R2; q++) { if (cy + q > 24 - g[1] * 0.4) continue; var w = Math.round(Math.sqrt(R2 * R2 - q * q)); pr(c, g[0], Math.round(cx - w), Math.round(cy + q), w * 2, 1); } } }); }); }
  function cutScene(c, t, nowS) {
    var P = CUT.parts[CUT.i], e = nowS - CUT.at, still = prefs.reducedMotion, F = CUT.from, u = still ? 1 : Math.min(1, e / (P.len * 0.72)), k = u * u * (3 - 2 * u), mixN = function (a, b) { return a + (b - a) * k; }, cam = CUT.cam = { x: mixN(F.x, P.x), y: mixN(F.y, P.y), z: mixN(F.z, P.z), r: mixN(F.r, P.r) };
    if (e > Math.max(P.len, P.say.length / 34 + 2.2)) { cutGo(); if (!CUT) return; return cutScene(c, t, nowS); }
    var s = c.canvas.width / W, tt = still ? 0 : t, i, x, y, wob = still || cam.r > 200 ? 0 : 1; c.setTransform(s, 0, 0, s, 0, 0); c.imageSmoothingEnabled = false; c.save(); c.scale(PX, PX);   // 320 by 224 big pixels
    c.save(); var full = cam.r > 200; c.translate(160, full ? 90 : 84); c.scale(cam.z, cam.z); c.translate(-cam.x + Math.sin(tt * 1.7) * 1.2 * wob, -cam.y + Math.sin(tt * 2.3) * wob);
    var vx = 175 / cam.z, L = cam.x - vx, wide = vx * 2; c.imageSmoothingEnabled = cam.z < 1; pr(c, '#0b0828', L, -1200, wide, 902); c.drawImage(towerLand(), LX, LY);
    for (i = 0; i < 120; i++) { x = (i * 263) % LW + LX; y = LY - 60 + (i * 97) % 250; if (x < L || x > L + wide || Math.hypot(x - 800, y + 78) < 100) continue; c.globalAlpha = Math.max(0.1, (0.35 + 0.5 * Math.abs(Math.sin(tt * 0.8 + i))) * Math.min(1, (-40 - y) / 120)); var sz = cam.z < 0.8 ? 2 : i % 9 ? 1 : 2; pr(c, i % 5 ? '#e8e0ff' : '#ffe8c0', x, y, sz, sz); } c.globalAlpha = 1;
    storm(c, cam, L, wide, 0, 0, 5, 0.35, tt, 0.85); storm(c, cam, L, wide, 0, -120, 7, 0.45, tt, 0.9); storm(c, cam, L, wide, 1, -262, 13, 0.6, tt, 1); storm(c, cam, L, wide, 1, -70, 16, 0.7, tt, 0.95);
    var puffs = function (front) { for (var n = 0; n < 11; n++) { var an = n / 11 * 6.283 + tt * 0.16, near = Math.sin(an) > 0; if (near !== front) continue; c.globalAlpha = front ? 0.92 : 0.75; c.drawImage(puffSpr(n % 3), Math.round(TOWX + Math.cos(an) * (104 + n % 3 * 12) - 42), Math.round(-62 + Math.sin(an) * 15 + n % 2 * 7 - 15)); } c.globalAlpha = 1; };   // storm clouds circling the tower
    // the strings: tied to the crown, up and out of sight, with light running along them
    var TX = TOWX, top = -216; for (i = 0; i < 26; i++) { var a = [-31, -15, -1, 13, 27][i % 5], off = (i - 12.5) * 13, sx = TX + a, sy = top + [30, 12, 2, 14, 34][i % 5]; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + off * 0.25, sy - 170, sx + off, sy - 430); c.lineWidth = Math.max(1, 0.8 / cam.z); c.strokeStyle = 'rgba(232,176,255,' + (0.4 + 0.25 * Math.sin(tt * 1.5 + i)).toFixed(2) + ')'; c.stroke();
      for (var b = 0; b < 2; b++) { var q = ((still ? 0.37 : tt * 0.16) + i * 0.137 + b * 0.5) % 1, m1 = 1 - q, px = m1 * m1 * sx + 2 * m1 * q * (sx + off * 0.25) + q * q * (sx + off), py = m1 * m1 * sy + 2 * m1 * q * (sy - 170) + q * q * (sy - 430), z = cam.z < 0.8 ? 4 : 2; pr(c, '#fff4ff', px - z / 2, py - z / 2, z, z); } }
    var gl = c.createRadialGradient(TX, top + 30, 4, TX, top + 30, 190); gl.addColorStop(0, 'rgba(236,170,255,.42)'); gl.addColorStop(1, 'rgba(236,170,255,0)'); c.fillStyle = gl; c.fillRect(TX - 200, top - 170, 400, 400); puffs(false);
    var lit = P.lit && (P.again || CUT.i > 5 || still || e > 1.7); c.drawImage(towerSpr(lit), TX - 65, top, 130, 384);
    if (lit) { var on = P.again || CUT.i > 5 || still ? 1 : Math.min(1, (e - 1.7) / 0.5), lg = c.createRadialGradient(TX, top + 73, 2, TX, top + 73, 80); lg.addColorStop(0, 'rgba(255,220,255,' + (0.75 * on).toFixed(2) + ')'); lg.addColorStop(1, 'rgba(232,140,255,0)'); c.fillStyle = lg; c.fillRect(TX - 80, top - 7, 160, 160); }
    puffs(true); storm(c, cam, L, wide, 2, -345, 34, 1.15, tt, 0.96); storm(c, cam, L, wide, 2, -10, 44, 1.3, tt, 0.4); for (i = 0; i < 9; i++) { x = ((i * 151 + tt * (5 + i % 3 * 2)) % 700) + TOWX - 350; y = SHORE - 6 + (i * 29) % 34; c.fillStyle = 'rgba(232,170,200,.16)'; c.fillRect(Math.round(x), y, 80, 3); c.fillRect(Math.round(x) + 12, y - 2, 46, 2); c.fillRect(Math.round(x) + 20, y + 3, 50, 2); }   // mist on the lake
    for (i = 0; i < 12; i++) { y = SHORE + 12 + i * 7; c.fillStyle = 'rgba(240,180,255,' + (0.3 + 0.2 * Math.sin(tt * 2 + i * 1.7)).toFixed(2) + ')'; c.fillRect(TOWX - 9 + Math.round(Math.sin(tt * 1.3 + i) * 5), y, 14 - (i % 3) * 3, 1); }   // and the strings' light, broken up on the water
    for (i = 0; i < 7; i++) { x = ((i * 23 + tt * 11) % 900) + 180; y = -30 + (i * 31) % 40 + Math.sin(tt * 0.7 + i) * 4; var wg = Math.floor(tt * 4 + i) % 2; pr(c, '#1c1238', x, y, 2, 1); pr(c, '#1c1238', x - 3, y - (wg ? 2 : 0), 3, 1); pr(c, '#1c1238', x + 2, y - (wg ? 2 : 0), 3, 1); }   // birds, keeping their distance
    c.restore();
    if (cam.r < 325) { c.beginPath(); c.rect(0, 0, 320, 224); c.moveTo(160 + cam.r, 84); c.arc(160, 84, cam.r, 0, Math.PI * 2, true); c.closePath(); c.fillStyle = '#07041a'; c.fill('evenodd'); [['#1a1230', 7, 4], ['#c8963a', 4, 3], ['#ffe066', 2, 1]].forEach(function (g) { c.beginPath(); c.arc(160, 84, cam.r + g[1] - 2, 0, 7); c.lineWidth = g[2]; c.strokeStyle = g[0]; c.stroke(); }); c.beginPath(); c.arc(160, 84, cam.r - 9, 3.6, 4.4); c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.22)'; c.stroke(); }   // the telescope's eye
    var fi = nowS - CUT.t0; if (fi < 0.7 && !still) { c.fillStyle = 'rgba(5,4,26,' + (1 - fi / 0.7).toFixed(2) + ')'; c.fillRect(0, 0, 320, 224); } c.restore();
    post(c, function (c) {   // the words, typed out along the bottom
      pixWindow(c, 40, H - 98, W - 80, 86); c.save(); c.font = '400 25px ' + PIX; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; var n = still || CUT && CUT.full ? 999 : Math.floor(e * 34); wrapText(c, P.say, W - 140).forEach(function (q, i) { if (n > 0) c.fillText(q.slice(0, n), 68, H - 64 + i * 27); n -= q.length; });
      c.font = '400 15px ' + PIX; c.textAlign = 'right'; c.fillStyle = '#c4ccff'; c.fillText('Tap to go on · Esc to skip', W - 58, H - 22); c.restore(); });
  }
  var RT = 0;
  function realmScene(c, t, nowS) {
    var dt = Math.min(0.05, nowS - RT); RT = nowS; LIGHTS = []; GLOWS = []; realmLoad(nowS); if (inBattle(nowS)) return realmBattle(c, t, nowS); if (CUT) { RW.map = false; cutScene(c, t, nowS); if (CUT) return; }
    if (RW.fight) { RW.fight = false; RW.grace = nowS + 2; LOOT = null; PALF.room = -1; var left = {}; rmap().foes.forEach(function (f) { left[f.id] = M.realmLeft(S, f); }); RW.foes = RW.foes.filter(function (o) { return left[o.f.id]; }); RW.foes.forEach(function (o) { if (Math.hypot(o.x - RW.x, o.y - RW.y) < 2.5) { o.x = o.f.x; o.y = o.f.y; } }); render(); }
    if (!RW.name || RW.banner < 0) { RW.name = placeName(); RW.banner = nowS; } if (!realmStill()) realmStep(dt, nowS); else RW.moving = false; if (!RPG() || S.realm.foe) { realmLoad(nowS); if (inBattle(nowS)) return realmBattle(c, t, nowS); } realmLoad(nowS); realmView(c, t, nowS);
  }
  function pixWords(c, s, x, y, size, col, al) { c.save(); c.font = '700 ' + size + 'px ' + PIX; c.textAlign = al || 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'miter'; c.strokeStyle = '#120a24'; c.lineWidth = 5; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); c.restore(); }
  // the blue window every one of these games has
  function pixWindow(c, x, y, w, h) {
    var g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#3450c8'); g.addColorStop(1, '#0c1660'); c.save(); c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 9) : c.rect(x, y, w, h); c.fillStyle = '#0a0a24'; c.fill();
    c.beginPath(); c.roundRect ? c.roundRect(x + 2, y + 2, w - 4, h - 4, 8) : c.rect(x + 2, y + 2, w - 4, h - 4); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.roundRect ? c.roundRect(x + 5, y + 5, w - 10, h - 10, 5) : c.rect(x + 5, y + 5, w - 10, h - 10); c.fillStyle = g; c.fill(); c.restore();
  }
  // the battle: a command window to pick from (tap, or the arrow keys and Enter), and how everyone is doing
  var BCUR = 0, BSTART = { key: null, at: -99 }, BW = { x: 12, y: 462, w: 336, h: 90 }, SW = { x: 354, y: 462, w: 434, h: 90 };
  function battleOn() { return RPG() && !!M.caveFoe(S) && !OVER; }
  function battleMenu() {
    var P = M.buddy(S), F = S.fantasy; return [{ n: S.cave.role === 'magician' ? 'Magic' : 'Attack', go: function () { caveFightGo('attack'); }, on: true }, { n: 'Guard', go: function () { caveFightGo('guard'); }, on: true },
      { n: 'Summon', go: palTap, on: M.canSummon(S), no: P ? P.name + ' already helped in this battle.' : 'Kreos has no companion with him yet.' },
      { n: 'Potion', go: function () { doAct('drinkPotion', []); }, on: F.potions > 0 && S.cave.hp < M.maxHp(S), no: F.potions ? 'Kreos’s hearts are already full.' : 'Kreos has no potions. The Sparkle Trader sells them.' }, { n: 'Run', go: realmRunGo, on: !S.realm.foe.boss, no: 'There’s no running from this one!' }].concat(M.partyOf(S).length > 0 ? [{ n: 'Knights', go: function () { caveFightGo('knights'); }, on: !S.cave.knighted, no: 'The knights already charged this battle. Once per battle!' }] : []);
  }
  function battleCell(i) { return [BW.x + 10 + (i % 3) * 106, BW.y + 12 + Math.floor(i / 3) * 34, 104, 32]; }
  function battleAt(x, y) { if (!battleOn()) return -1; for (var i = 0; i < battleMenu().length; i++) { var q = battleCell(i); if (x >= q[0] && x < q[0] + q[2] && y >= q[1] && y < q[1] + q[3]) return i; } return x > BW.x && x < SW.x + SW.w && y > BW.y && y < BW.y + BW.h ? 9 : -1; }
  function battlePick(i) { if (i >= battleMenu().length) return; BCUR = i; var o = battleMenu()[i]; if (o.on) o.go(); else toast(o.no); }
  function battleUI(c, t, nowS) {
    var f = M.caveFoe(S), K = M.CREATURES[f], P = M.buddy(S), hp = shownHp(performance.now() / 1000), mx = M.maxHp(S), lv = M.level(S), F = S.fantasy, i;
    pixWindow(c, BW.x, BW.y, BW.w, BW.h); battleMenu().forEach(function (o, i) { var q = battleCell(i); c.font = '700 21px ' + PIX; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = o.on ? '#fff' : '#8f9bd8'; c.fillText(o.n, q[0] + 21, q[1] + 17);
      if (i === BCUR) { var bob = prefs.reducedMotion ? 0 : Math.floor(t * 3) % 2 * 2; c.fillStyle = '#ffe066'; c.beginPath(); c.moveTo(q[0] + 4 + bob, q[1] + 8); c.lineTo(q[0] + 17 + bob, q[1] + 16); c.lineTo(q[0] + 4 + bob, q[1] + 24); c.closePath(); c.fill(); } });
    pixWindow(c, SW.x, SW.y, SW.w, SW.h); var bar = function (x, y, w, u, col) { pr(c, '#0a0a24', x, y, w, 12); pr(c, '#fff', x + 1, y + 1, w - 2, 10); pr(c, '#2a1a3a', x + 2, y + 2, w - 4, 8); pr(c, col, x + 2, y + 2, Math.max(0, Math.round((w - 4) * u)), 8); };
    c.font = '700 20px ' + PIX; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; c.fillText('KREOS', SW.x + 18, SW.y + 29); c.fillStyle = '#ffe066'; c.fillText('LV ' + lv, SW.x + 96, SW.y + 29); c.fillStyle = hp <= 2 ? '#ff8a8a' : '#fff'; c.fillText('HP ' + hp + '/' + mx, SW.x + 160, SW.y + 29); bar(SW.x + 252, SW.y + 23, 162, hp / mx, hp <= 2 ? '#ff4a5a' : '#4ae07a');
    var top = lv >= M.LEVELS.max, a = M.xpFor(lv); if (P) { c.fillStyle = '#fff'; c.fillText(P.name.toUpperCase(), SW.x + 18, SW.y + 62); } c.fillStyle = S.cave.summoned ? '#8f9bd8' : '#8affb0'; if (P) c.fillText(S.cave.summoned ? 'RESTING' : 'READY', SW.x + 160, SW.y + 62); c.fillStyle = '#c8d0ff'; c.fillText('EXP', SW.x + 252, SW.y + 62); bar(SW.x + 296, SW.y + 56, 118, top ? 1 : (F.xp - a) / (M.xpFor(lv + 1) - a), '#b48cff');
    pixWindow(c, 12, 12, 300, 62); c.fillStyle = '#fff'; c.fillText(K.name, 30, 33); bar(30, 48, 264, Math.min(1, Math.max(0, S.cave.foeHp) / M.foeHp(S, f)), '#ff6a4a');
  }
  // a battle down in the cave: brick walls, flagstones and torches
  UNDER.cavern = UNDER.deeps;   // the wild caves before the dwarves' road: only for the picture behind a battle
  function cavernBack(c) {   // rough rock, stone icicles, a still pool, and glowing mushrooms. Nobody built any of this
    var r = rng(9107), i, j, x, y, n1 = function (i, sd) { var v = Math.sin(i * 127.1 + sd * 311.7) * 43758.5453; return v - Math.floor(v); }, line = function (x, sd, f) { var u = x / f, i = Math.floor(u); u -= i; return n1(i, sd) * (1 - u) + n1(i + 1, sd) * u; };
    c.save(); c.scale(PX, PX); pr(c, '#0b0f1a', 0, 0, 320, 224);
    [[30, 30, 26, '#161c2a', '#20283a', 4], [52, 26, 19, '#222a3c', '#303a50', 8], [70, 20, 14, '#343e54', '#4a566e', 12]].forEach(function (g, n) {   // walls of rock, one behind the other, with a dark way through the middle
      for (x = 0; x < 320; x++) { var gap = Math.max(0, 1 - Math.abs(x - 160 - n * 6) / (112 - n * 6)), top = g[0] - 26 + line(x, g[5], g[2]) * g[1], ed = Math.abs(x - 160 - n * 6) > (52 + n * 34) + (line(x, g[5] + 1, 9) - 0.5) * 20; if (!ed) continue; pr(c, g[3], x, 0, 1, 118); if (line(x, g[5] + 2, 7) > 0.52) pr(c, g[4], x, top + 14, 1, 70 - line(x, g[5] + 3, 13) * 36); } 
      for (i = 0; i < 26; i++) { x = Math.floor(r() * 320); y = 16 + Math.floor(r() * 84); if (Math.abs(x - 160 - n * 6) < 60 + n * 34) continue; pr(c, g[4], x, y, 5 + Math.floor(r() * 9), 1); pr(c, '#0f1420', x + 2, y + 1, 5, 1); } });
    for (i = 0; i < 46; i++) { x = i * 7 + Math.floor(r() * 5); var h = 8 + Math.floor(r() * r() * 58), w = 3 + Math.floor(h / 9), back = i % 3 === 0; for (y = 0; y < h; y++) { var ww = Math.max(1, Math.round(w * (1 - y / h))); pr(c, back ? '#2a3448' : '#4a566e', x - (ww >> 1), y, ww, 1); if (!back && ww > 1) pr(c, '#76829c', x - (ww >> 1), y, 1, 1); } if (r() < 0.25) pr(c, '#8cd8ff', x, h + 2 + Math.floor(r() * 8), 1, 2); }   // stone icicles, some of them dripping
    for (y = 100; y < 224; y++) for (x = 0; x < 320; x += 4) { var v = n1(x * 0.7 + y * 13, 5) * 0.6 + line(x + y * 1.7, 71, 31) * 0.6; if (y < 104 + line(x, 72, 12) * 8) continue; pr(c, v < 0.36 ? '#333c50' : v < 0.72 ? '#3e485e' : '#4a556c', x, y, 4, 1); }   // the floor, worn smooth in places
    for (i = 0; i < 46; i++) { x = Math.floor(r() * 312); y = 116 + Math.floor(r() * 100); w = 5 + Math.floor(r() * 9); pr(c, '#232b3c', x, y + 3, w + 1, 2); pr(c, '#5e6a82', x, y, w, 3); pr(c, '#8490a8', x + 1, y, w - 3, 1); }
    plump(c, '#1c2436', 218, 124, 96, 22); plump(c, '#1c4a7a', 220, 125, 92, 19); plump(c, '#2c6aa8', 226, 127, 78, 13); [[236, 131, 18], [262, 136, 24], [282, 130, 12]].forEach(function (q) { pr(c, '#8cd8ff', q[0], q[1], q[2], 1); });   // the pool
    [[14, 118, 34, 14], [300, 112, 40, 16], [40, 110, 20, 9], [276, 108, 22, 9]].forEach(function (q) { for (y = 0; y < q[2]; y++) { w = Math.max(2, Math.round(q[3] * y / q[2])); pr(c, '#0f1420', q[0] - w / 2 - 1, q[1] - q[2] + y, w + 2, 1); pr(c, '#5a667e', q[0] - w / 2, q[1] - q[2] + y, w, 1); pr(c, '#8c98b0', q[0] - w / 2, q[1] - q[2] + y, Math.ceil(w / 3), 1); } });   // and the ones that grow up from the floor
    [[62, 112, 0], [72, 116, 1], [54, 118, 1], [206, 112, 1], [214, 117, 0], [120, 108, 1], [306, 158, 0], [10, 150, 1]].forEach(function (q) { var g = c.createRadialGradient(q[0], q[1] - 8, 1, q[0], q[1] - 8, 20), C = q[2] ? ['110,232,255', '#6ae8ff', '#d8faff'] : ['150,255,170', '#7ae08a', '#e0ffe4']; g.addColorStop(0, 'rgba(' + C[0] + ',.32)'); g.addColorStop(1, 'rgba(' + C[0] + ',0)'); c.fillStyle = g; c.fillRect(q[0] - 20, q[1] - 28, 40, 40); pr(c, '#c8d4dc', q[0] - 1, q[1] - 7, 3, 8); pr(c, '#10182a', q[0] - 6, q[1] - 12, 13, 6); pr(c, C[1], q[0] - 5, q[1] - 11, 11, 4); pr(c, C[2], q[0] - 3, q[1] - 11, 4, 1); });
    c.restore();
  }
  function dungeonBack(c, key, seed) {
    if (key === 'cavern') return cavernBack(c);
    var r = rng(700 + seed * 13), i, j, x, y, U = UNDER[key], hue = U.wall, f = U.floor, v = /^[vk]/.test(key) ? +key[1] : -1;
    c.save(); c.scale(PX, PX); pr(c, '#0c0820', 0, 0, 320, 224);
    for (j = 0; j < 12; j++) for (i = -1; i < 20; i++) { var bx = i * 17 + (j % 2 ? 8 : 0); pr(c, hue[Math.floor(r() * 3)], bx, 14 + j * 8, 16, 7); pr(c, hue[3], bx + 1, 14 + j * 8, 11, 1); } pr(c, '#0c0820', 0, 0, 320, 14); for (i = 0; i < 20; i++) pr(c, '#0c0820', i * 16 + 3, 14, 10, 2 + (i % 3) * 2);
    pr(c, 'rgba(10,6,30,.45)', 0, 96, 320, 10);
    for (j = 0; j < 8; j++) for (i = 0; i < 21; i++) { var x = i * 16 - (j % 2 ? 8 : 0), y = 106 + j * 15, tone = r(); pr(c, mix(f[2], '#0c0820', 0.6), x, y, 16, 15); pr(c, tone < 0.4 ? f[0] : tone < 0.75 ? f[1] : f[2], x + 1, y + 1, 14, 13); pr(c, f[3], x + 1, y + 1, 13, 1); if (r() < 0.12) { pr(c, mix(f[2], '#0c0820', 0.4), x + 5, y + 5, 5, 1); pr(c, mix(f[2], '#0c0820', 0.4), x + 8, y + 6, 1, 4); } if (r() < 0.06) pr(c, U.bit, x + 3, y + 9, 5, 3); }
    [[0, 26], [294, 26]].forEach(function (q) { for (j = 0; j < 8; j++) { pr(c, hue[j % 3], q[0], 106 + j * 8, q[1], 7); pr(c, hue[3], q[0] + 1, 106 + j * 8, q[1] - 6, 1); } pr(c, '#0c0820', q[0] ? q[0] - 1 : 26, 100, 2, 70); pr(c, 'rgba(10,6,30,.5)', q[0] ? q[0] - 1 : 0, 170, 27, 4); });
    [66, 250].forEach(function (x) { pr(c, '#1c1638', x - 9, 22, 18, 90); pr(c, mix('#8f86b8', hue[1], v < 0 && key !== 'deeps' ? 0 : 0.75), x - 8, 24, 16, 86); pr(c, mix('#b8b0dc', hue[3], v < 0 && key !== 'deeps' ? 0 : 0.75), x - 6, 24, 4, 86); pr(c, mix('#6c629c', hue[2], v < 0 && key !== 'deeps' ? 0 : 0.75), x + 4, 24, 4, 86); pr(c, '#1c1638', x - 12, 104, 24, 10); pr(c, mix('#a49ccc', hue[3], v < 0 && key !== 'deeps' ? 0 : 0.75), x - 11, 105, 22, 8); pr(c, '#1c1638', x - 12, 18, 24, 9); pr(c, mix('#a49ccc', hue[3], v < 0 && key !== 'deeps' ? 0 : 0.75), x - 11, 19, 22, 7); });
    for (i = 0; i < 5; i++) { x = 34 + r() * 250; y = 122 + r() * 84; pr(c, ['#4fd1ff', '#ff7ad0', '#8affb0'][i % 3], x, y, 3, 5); pr(c, '#fff', x, y, 1, 2); }
    if (key === 'deeps') { pr(c, '#8a94aa', 0, 36, 320, 1); pr(c, '#4a5266', 0, 37, 320, 13); pr(c, '#8a94aa', 0, 50, 320, 1); for (i = 0; i < 27; i++) if (Math.abs(i * 12 + 4 - 66) > 13 && Math.abs(i * 12 + 4 - 250) > 13) { glyph(c, i * 7 + 2, i * 12 + 2, 42, '#1a2030'); glyph(c, i * 7 + 2, i * 12 + 2, 41, i % 4 ? '#6ae8ff' : '#ffc65a'); }   // a band of runes along the wall, and runes down the pillars
      [66, 250].forEach(function (x, n) { for (i = 0; i < 8; i++) glyph(c, i * 3 + n * 5, x - 2, 30 + i * 9, '#6ae8ff'); }); glyph(c, 1, 148, 60, '#1a2030', 5); glyph(c, 1, 148, 59, '#6ae8ff', 5); }
    if (v === 0) for (i = 0; i < 16; i++) { x = Math.floor(r() * 316); y = 20 + Math.floor(r() * 60); pr(c, '#5a3a1c', x, 14, 4, y); pr(c, '#9a6a38', x, 14, 1, y); pr(c, '#62c25a', x - 3, 14 + y - 8, 4, 2); pr(c, '#62c25a', x + 4, 14 + y - 16, 4, 2); }
    if (v === 1) { for (i = 0; i < 7; i++) { x = 92 + i * 20; pr(c, '#e8c078', x, 44, 14, 18); pr(c, ['#3a8ad8', '#c23a44', '#2a8a6a'][i % 3], x + 3, 47, 8, 5); pr(c, '#6a4420', x + 3, 55, 8, 2); pr(c, '#6a4420', x + 5, 58, 4, 2); } for (x = 26; x < 294; x++) { y = 5 + Math.sin(x / 19) * 4 + Math.sin(x / 7) * 1.5; if (y > 3) pr(c, '#e0b468', x, 108 - y, 1, y + 2); } }
    if (v === 2) for (i = 0; i < 40; i++) { x = i * 8 + Math.floor(r() * 3); y = 6 + Math.floor(r() * 26); pr(c, '#a8d8ff', x, 14, 5, y); pr(c, '#e8f8ff', x, 14, 2, y); pr(c, '#e8f8ff', x + 2, 14 + y, 1, 5); }
    if (v === 3) { for (i = 0; i < 18; i++) { x = Math.floor(r() * 312); y = 10 + Math.floor(r() * 50); pr(c, '#8ad86a', x, 14, 6, y); plump(c, '#8ad86a', x - 1, 10 + y, 8, 9); pr(c, '#d8ffb8', x, 14, 1, y); } for (i = 0; i < 4; i++) { x = 40 + r() * 210; y = 190 + r() * 16; plump(c, '#3a7a5a', x, y, 46, 10); pr(c, '#7ac090', x + 8, y + 3, 14, 1); } }
    if (v === 4) { for (i = 0; i < 22; i++) { x = Math.floor(r() * 312); y = 18 + Math.floor(r() * 74); pr(c, '#ffb020', x, y, 6, 4); pr(c, '#fff2a8', x, y, 3, 1); } pr(c, '#6a4420', 0, 30, 320, 7); pr(c, '#9a6a38', 0, 30, 320, 2); for (i = 0; i < 24; i++) pr(c, '#6a4420', i * 14, 112, 4, 12); pr(c, '#d8dce8', 0, 114, 320, 2); pr(c, '#d8dce8', 0, 120, 320, 2); }
    c.restore();
  }
  function torches(c, t) { var g = prefs.reducedMotion ? 0 : Math.floor(t * 5) % 2; c.save(); c.scale(PX, PX); [96, 220].forEach(function (x, i) { var k = (g + i) % 2; pr(c, '#3a2030', x - 2, 70, 4, 12); pr(c, '#ff7a2a', x - 4, 60 + k, 8, 10 - k); pr(c, '#ffe066', x - 2, 64 + k, 4, 6 - k); c.fillStyle = 'rgba(255,170,70,.13)'; c.beginPath(); c.arc(x, 66, 26 + k * 2, 0, 7); c.fill(); }); c.restore(); }
  function onHero(x, y) { var p = placeOf(); if (p !== 'village' && !(p === 'cave' && M.makeBelieve(S))) return false; if (OVER) return false; var k = heroK(HK.y); return Math.abs(x - HK.x) < 36 * k && y > HK.y - 128 * k && y < HK.y + 8; }
  // tapping his companion summons it, in a battle
  function onPal(x, y) {
    var p = placeOf(); if ((p !== 'village' && p !== 'cave') || OVER || !M.makeBelieve(S) || !M.buddy(S) || PALF.room === -1) return false;
    var k = heroK(PALF.y); return Math.abs(x - PALF.x) < 42 * k && y > PALF.y - 66 * k && y < PALF.y + 10;
  }
  function palTap() {
    var P = M.buddy(S); if (M.caveFoe(S)) return !M.canSummon(S) ? toast(P.name + ' already helped in this battle.') : caveFightGo('summon');
    toast(P.name + ' wiggles happily. In a battle, tap ' + P.name + ' to summon your companion!');
  }
  function wornArmor(c, x, y, k) {   // bubble wrap or bottle caps over his costume
    var a = S.fantasy.wear.armor; if (!a) return; c.save(); c.translate(x, y - 44 * k); c.scale(k, k);
    for (var r = 0; r < 3; r++) for (var q = -1; q <= 1; q++) { var px = q * 8.5, py = r * 8.5 - 8; c.beginPath(); c.arc(px, py, 3.9, 0, 7);
      if (a === 'forged') { c.fillStyle = (r + q) % 2 ? '#8fb4e8' : '#dfeaff'; c.fill(); c.strokeStyle = '#2c3f78'; c.lineWidth = 1.2; c.stroke(); if (r === 1 && q === 0) { c.fillStyle = '#ffd23f'; c.beginPath(); for (var st = 0; st < 10; st++) { var sr = st % 2 ? 2.4 : 6, sa = st * 0.6283 - 1.5708; c.lineTo(px + Math.cos(sa) * sr, py + Math.sin(sa) * sr); } c.closePath(); c.fill(); c.strokeStyle = '#8a5a00'; c.lineWidth = 0.8; c.stroke(); } } else if (a === 'dragonmail') { c.fillStyle = (r + q) % 2 ? '#e8503a' : '#ffb040'; c.fill(); c.strokeStyle = '#7a1c34'; c.lineWidth = 1.2; c.stroke(); } else if (a === 'vest') { c.fillStyle = 'rgba(215,240,255,.62)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 0.9; c.stroke(); } else { c.fillStyle = ['#e0463c', '#f0b429', '#3f8ae0'][(r + q + 3) % 3]; c.fill(); c.setLineDash([1.4, 1]); c.strokeStyle = '#e9edf2'; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]); } }
    c.restore();
  }
  var HEROBTN = '<button class="btn" data-ui="hero">Experience and gear</button>';
  // what to do next in the realm
  function questText() {
    var R = S.realm, n = [0, 1, 2, 3, 4].filter(function (i) { return R.opened['prize' + i]; }).length, V = M.vaultOf(R.map);
    if (R.foe) return M.tidy('Beat the ' + M.CREATURES[R.foe.kind].name + '!'); if (R.map === 'stargate') return M.passOpen(R) ? 'Pick a way over the mountains: up the snowy trail, or down the dark tunnel.' : 'Open the five seals of the Star Gate, one for each knight.'; if (R.map === 'heights') return R.beaten.heightsboss ? 'Follow the trail down the far side.' : 'Climb to the summit. Something big nests up there.'; if (R.map === 'deeps') return R.beaten.deepsboss ? 'Cross to the far gate, behind the throne.' : 'Find the way through the dwarven kingdom. Look out for relics!'; if (R.map === 'wastes') { var nn = M.notesOf(R), wreg = M.WASTE_ORDER[M.wasteRegion(rmap(), R.x, R.y) - 1]; return R.tower ? bandQuest(R) : R.beaten.wastesboss ? 'The storm is gone. Go to the door of the tower.' : M.allNotes(R) ? (R.hushed && R.y < 71 && R.x > 140 ? 'The Stormheart is in the way. Beat it, and reach the tower!' : 'All five notes! Hum them to the storm, over the bridges in the dark lake.') : wreg && !R.notes[wreg] ? (R.beaten['w_' + wreg] ? 'Touch the string of light, and feel its note.' : 'Follow the string of light down from the sky, and get past whoever guards it.') + ' (' + nn + ' of 5 notes)' : 'Find the five strings that come down from the sky, one in each region (' + nn + ' of 5 notes).'; }
    if (R.map === 'farside') return !R.looked ? 'Look through the telescope, at the top of the path.' : !R.told ? 'Take the old road home, and tell Inchworth about the tower.' : 'The tower waits, far across the wastelands. The way there starts at the realm’s eastern edge.'; if (M.allKnightsHome(R) && !R.crossed) return 'The Star Knights are ready. Take the old pass, at the end of a snowy valley in the mountains (it’s on your map).'; if (M.pathOf(R.map) && !R.opened[R.map + 'prize']) return R.beaten[R.map + 'knight'] ? 'Open the freed knight’s chest.' : 'Follow the path down to the knight, and break the mask’s hold.'; if (V && !R.opened['prize' + R.map[1]]) return R.beaten[R.map + 'boss'] ? 'Claim the treasure of ' + V.name.replace('The ', 'the ') + '!' : 'Find ' + M.CREATURES[V.boss].name + ', who guards the treasure of ' + V.name.replace('The ', 'the ') + '.'; if (M.allKnightsHome(R) && R.crossed && !R.looked) return 'Cross the mountains again, and look through the telescope on the far side.'; if (M.allKnightsHome(R) && R.looked && !R.told) return 'Go to Castle Inchworth, and tell the ruler about the tower.'; if (R.told && !S.fantasy.kit.forged) return 'Go to the blacksmith in Foldover, by the well, and have a new armor forged for the battle at the tower.'; if (R.told && M.forgeReady(S) && (R.waste || !M.passageOpen(S))) return 'The blacksmith can make the Starforged Armor stronger now. Go back to the forge in Foldover.'; if (R.tower) return bandQuest(R); if (R.told && M.passageOpen(S)) return 'The passage to the wastelands is open! It’s by the realm’s eastern edge (it’s on your map).'; if (R.told) return 'For the passage to the wastelands, Kreos still needs ' + M.passageNeeds(S).join(', and ') + '.'; if (n === 5 && R.told) return (M.smithHelps(S) < M.JOB_ORDER.length ? 'Help the blacksmith to make the armor stronger, and stock up on potions.' : 'Rest, train and stock up on potions.') + ' Inchworth will send word when the passage to the wastelands is open.'; if (n === 5) return R.royal < 3 ? 'All five treasures are found! Go back to the castle and tell the ruler.' : 'Peace reigns in the Imagination Realm. Come back later, when the knights visit.';
    if (R.key) return 'Use the Magic Key on the star doors, and win the treasure in each dungeon (' + n + ' of 5).' + (R.royal < 2 ? ' The ruler may know where they are.' : ''); if (R.map === 'd2') return 'Find the Magic Key. Something big is guarding it.'; if (R.map === 'd1') return 'Find the stairs down to the second level.';
    return R.royal ? 'Find the Magic Key at the bottom of the cave. The cave is on the map.' : 'Find the ruler’s castle, up in the mountains.';
  }
  function bandNext(R) {   // the next one whose music can be brought back: the instrument Kreos is already carrying first
    var L = M.BAND_READY.filter(function (k) { return !M.played(R, k); }), k = L.filter(function (q) { return R.band[q]; })[0] || L[0]; return k ? { k: k, who: M.KNIGHT_NAMES[M.WASTES[k].knight], tool: M.BAND[k].tool, where: M.wasteThe(k), got: !!R.band[k] } : null;
  }
  function bandQuest(R) {
    if (!R.plan) return 'Somebody up there is playing a lute. Tell Inchworth what you heard.'; var q = bandNext(R), n = M.WASTE_ORDER.filter(function (k) { return M.played(R, k); }).length;
    if (!q) return ['', 'One', 'Two', 'Three', 'Four', 'All five'][n] + ' of the band are playing, and the land is waking up! ' + (5 - n === 1 ? 'One more instrument is' : ['', '', 'Two', 'Three', 'Four'][5 - n] + ' more instruments are') + ' still waiting. To be continued…'; return (q.got ? 'Take ' + q.who + ' and the ' + q.tool + ' to the string in ' + q.where + '.' : 'Take ' + q.who + ' to the ' + q.tool + ' in ' + q.where + '.') + (M.withKnight(S, M.WASTES[q.k].knight) ? '' : ' Pick ' + q.who + ' for the team first.');
  }
  function villagePanel() {
    var F = S.fantasy, P = M.buddy(S), R = S.realm, top = '<div class="card" id="sec-village"><h3>Kreos the ' + S.cave.role + ' <small>level ' + M.level(S) + '</small></h3><p class="fantasy-line">✨ <b>' + F.coins + '</b> gold · 🧪 <b>' + F.potions + '</b> potion' + (F.potions === 1 ? '' : 's') + (M.homeCharms(S).length ? ' · <b class="home-boost">' + M.homeCharms(S).map(charmIcon).join('') + '<span class="sr">' + M.homeCharms(S).map(function (k) { return M.KIT[k].name; }).join(', ') + '</span> at home here</b>' : '') + (P ? ' · <b>' + esc(P.name) + '</b> is with Kreos' : '') + (R.key ? ' · 🗝️ <b>Magic Key</b>' : '') + '</p>', f = M.caveFoe(S), hurt = F.potions && S.cave.hp < M.maxHp(S) ? btn('Drink a potion (' + F.potions + ' left)', 'drinkPotion', []) : '';
    if (f) { var K = M.CREATURES[f], mv = M.MOVES[S.cave.role], miss = M.missChance(S); return top + (S.cave.wind ? '<p><b>It’s winding up for a big move. Guard!</b></p>' : S.cave.dizzy ? '<p><b>It’s dizzy! The next hit will be a strong one.</b></p>' : '') + '<p><b>' + K.name + '</b><span class="sr">, ' + S.cave.foeHp + ' of ' + M.foeHp(S, f) + ' hearts left. Kreos has ' + S.cave.hp + ' of ' + M.maxHp(S) + '.</span><br>' + esc(K.text.charAt(0).toUpperCase() + K.text.slice(1)) + '.' + (K.weak ? ' <small>' + (K.weak === S.cave.role ? 'Weak to ' + S.cave.role + 's!' : 'Tough against ' + S.cave.role + 's.') + '</small>' : '') + '</p>' + (miss ? '<p>It’s dark. About ' + Math.round(miss * 10) + ' in 10 ' + (S.cave.role === 'warrior' ? 'swings' : 'spells') + ' will miss.</p>' : '') + '<div class="row">' + btn(mv.attack.name, 'caveFight', ['attack'], 'go') + btn(mv.guard.name, 'caveFight', ['guard'], S.cave.wind ? 'go' : '') + (P && !S.cave.summoned ? btn('Summon ' + P.name + ' (' + M.palPower(P) + ')', 'caveFight', ['summon'], 'summon') : '') + hurt + (R.foe.boss ? '' : '<button class="btn" data-ui="realmrun">Run</button>') + '</div></div>'; }
    return top + '<p>Tap where Kreos should go, or use the arrow keys. Tap people to talk to them. Roads are quick, and hills are slow.</p>' +
      '<div class="row"><button class="btn go" data-ui="realmmap">Map</button>' + HEROBTN + hurt + '</div>' + jobBox() + teamBox() + '<div class="row links">' + btn('Wake up', 'wakeUp', []) + '</div></div>';
  }
  // the dragon lore he has gathered so far, and who might know the rest
  function lorePanel() {
    var n = M.loreCount(S), F = S.fantasy;
    return '<div class="card" id="sec-lore"><h3>Dragon lore <small>' + n + ' of ' + M.LORE.length + ' pages</small></h3>' + (RPG() ? '' : F.egg ? '<p>' + (F.knows ? 'Kreos wrote down what he remembers from his dreams. The egg on his dresser is a dragon egg!' : 'Kreos wrote down what he remembers from his dreams. Some of it sounds a lot like the egg on his dresser…') + '</p>' : '') + '<ul class="list lore">' +
      M.LORE.map(function (L) { return '<li><b>' + (F.lore[L.id] ? L.title + '.' : '???') + '</b> ' + (F.lore[L.id] ? L.text : '<small>' + (L.at === 'castle' ? 'Somebody in the castle knows this one.' : L.who ? 'Somebody in ' + L.at + ' knows this one.' : 'A very large dragon is sitting on this page.') + '</small>') + '</li>'; }).join('') + '</ul></div>';
  }
  function jobTodo(id) { return M.JOBS[id].todo + (id === 'tongs' ? ', ' + M.tongsHint(S) + '.' : ''); }
  function jobCount(id) { var J = M.JOBS[id]; return J.need > 1 ? ' <small>' + M.jobProg(S, id) + ' of ' + J.need + '</small>' : ''; }
  function smithPanel() {
    var F = S.fantasy, n = M.smithHelps(S), all = M.JOB_ORDER.length, pct = function (q) { return Math.round(M.forgePower(q) * 100) + '%'; }, now = F.kit.forged ? F.smith.made : null, st = {}; M.JOB_ORDER.forEach(function (k) { st[k] = M.jobState(S, k); });
    var row = function (k) { var J = M.JOBS[k], a = st[k]; return '<div class="kititem"><p><b>' + J.name + '</b>' + (a === 'on' || a === 'ready' ? jobCount(k) : '') + '<br>' + (a === 'done' ? '“' + J.thanks + '”' : a === 'later' ? (J.level && M.level(S) < J.level ? 'The blacksmith will ask at level ' + J.level + '.' : J.key ? 'The blacksmith will ask once Kreos has the Magic Key.' : 'The blacksmith will ask once the Star Knights are home.') : a === 'new' ? '“' + J.ask + '”' : a === 'ready' ? 'Done! The blacksmith is waiting for it.' : jobTodo(k)) + '</p>' + (a === 'done' ? '<b>✔ Helped</b>' : a === 'new' ? btn('I’ll help', 'realmJobTake', [k], 'go') : a === 'ready' ? btn('Hand it over', 'realmJobGive', [k], 'go') : a === 'on' ? '<b>On it</b>' : '<small>later</small>') + '</div>'; };
    var order = ['ready', 'on', 'new', 'later', 'done'], list = M.JOB_ORDER.slice().sort(function (a, b) { return order.indexOf(st[a]) - order.indexOf(st[b]) || M.JOB_ORDER.indexOf(a) - M.JOB_ORDER.indexOf(b); });
    var pips = '<p class="pips" role="img" aria-label="Helped ' + n + ' of ' + all + ' times">' + M.JOB_ORDER.map(function (k, i) { return '<i class="' + (i < n ? 'on' : '') + '"></i>'; }).join('') + ' <small>helped ' + n + ' of ' + all + '</small></p>';
    var forge = !S.realm.told ? '<p>“One day I’ll build a suit of armor for the biggest battle there ever was. The more you help me, the stronger I can make it.”</p>' + pips
      : now === null ? '<p>“Inchworth sent word about the tower. It’s time!” With the help Kreos has given, the armor will block <b>' + pct(n) + '</b> of every hit.' + (n < all ? ' Each job done makes it 5% stronger, even after it’s forged.' : ' It doesn’t get any stronger than this!') + '</p>' + pips + '<div class="row">' + btn('Forge the armor', 'realmForge', [], 'go') + '</div>'
      : n > now ? '<p>“You’ve helped me again! Hand me that armor.” It blocks <b>' + pct(now) + '</b> now, and could block <b>' + pct(n) + '</b>.</p>' + pips + '<div class="row">' + btn('Make it stronger', 'realmForge', [], 'go') + '</div>'
      : '<p>The Starforged Armor blocks <b>' + pct(now) + '</b> of every hit.' + (n < all ? ' Help some more, and it can be made stronger.' : ' “The best thing I ever made,” says the blacksmith.') + '</p>' + pips;
    return '<div class="card" id="sec-smith"><h3>The Blacksmith <small>✨ ' + F.coins + ' gold</small></h3>' + forge + '<h4>Around the forge</h4><div class="kitlist">' + list.map(row).join('') + '</div></div>';
  }
  function jobBox() {   // the side quests Kreos has taken on, wherever he is in the realm. Not in the wastelands: the forge is far away
    if (S.realm.map === 'wastes') return '';
    var L = M.JOB_ORDER.filter(function (k) { return /^(on|ready)$/.test(M.jobState(S, k)); }); if (!L.length) return S.fantasy.smith.met || M.smithHelps(S) ? '' : '<p class="note">The blacksmith by the well in Foldover is looking for someone to help out.</p>';
    return '<div class="jobs"><p><b>Side quests</b> <small>for the blacksmith in Foldover</small></p><ul>' + L.map(function (k) { return '<li><b>' + M.JOBS[k].name + '</b>' + jobCount(k) + '<br>' + (M.jobState(S, k) === 'ready' ? '✔ Done! Take it to the blacksmith in Foldover.' : jobTodo(k)) + '</li>'; }).join('') + '</ul></div>';
  }
  function smithLines() {
    var F = S.fantasy, n = M.smithHelps(S), st = M.JOB_ORDER.map(function (k) { return M.jobState(S, k); }), has = function (q) { return st.indexOf(q) >= 0; };
    if (has('ready')) return ['Is that what I think it is? Hand it over!'];
    if (S.realm.told && !F.kit.forged) return ['Inchworth sent word. A tower, a storm, and strings in the sky… So the day has come.', n >= 6 ? 'After everything you’ve done for this forge, I’m going to make you the finest armor there has ever been.' : n >= 3 ? 'You’ve been a real friend to this forge. I’ll put all of that into the armor.' : n ? 'You’ve helped me before, and I don’t forget. A few more good turns, and I could make it stronger still.' : 'I’ll do my best with what I have. If you lend me a hand first, though, I can make it much stronger.', 'Say the word, and I’ll light the big fire.'];
    if (F.kit.forged) return n > F.smith.made ? ['You’ve helped me again! Hand me that armor. I can make it stronger.'] : n === st.length ? ['Look at you, in that armor! Best thing I ever made.', 'Go and find out what those strings are for, Kreos.'] : ['How does it fit? Not too tight in the ears?', 'There’s more to do around here. Every job makes that armor stronger.'];
    if (!F.smith.met) return ['Mind the sparks! I’m the blacksmith. If it’s a hinge, a nail or a horseshoe, I made it.', 'I have a dream, you know: a suit of armor for the biggest battle there ever was.', 'I can’t build it alone, though. Lend me a hand around the forge, and I’ll remember it when the day comes.'];
    if (has('new')) return [n ? n + (n === 1 ? ' good turn' : ' good turns') + ' you’ve done me so far. I’m keeping count!' : 'Back again? Good! There’s always something to do at a forge.', 'I’m still drawing up that armor. The more you help, the stronger I can make it.']; if (has('on')) return ['How’s it going out there? I’ll keep the fire warm.', 'Every bit of help goes into that armor. Mark my words.'];
    return ['Nothing for you just now. You’ve been busy!', 'I’m still working on the drawings for that armor. One day we’ll need it.'];
  }
  function kitPanel() {
    var F = S.fantasy, lv = M.level(S);
    return '<div class="card" id="sec-kit"><h3>The Gear Maker <small>✨ ' + F.coins + ' gold</small></h3><p>“Made to measure, glued by hand!” Kreos can wear one thing in each slot' + (F.kit.holder ? ', and up to three charms.' : '. A charm holder fits three charms.') + '</p><div class="kitlist">' + M.KIT_ORDER.map(function (k) { var T = M.KIT[k], on = F.wear[T.slot] === k;
      on = on || (T.slot === 'charm' && (F.wear.charm2 === k || F.wear.charm3 === k));
      return '<div class="kititem' + (CHARMS[k] ? ' pic' : '') + '">' + charmIcon(k) + '<p><b>' + T.name + '</b> <small>' + (T.slot === 'holder' ? 'upgrade' : T.slot) + '</small><br>' + T.text.replace('fantasy coins', 'gold') + '</p>' + (F.kit[k] ? (T.slot === 'holder' ? '<b>Have it</b>' : on ? '<b>Wearing</b>' : btn('Wear', 'wearKit', [T.slot, k])) : lv < T.level ? '<button class="btn off" aria-disabled="true" data-why="The Gear Maker sells this one from level ' + T.level + '.">Level ' + T.level + '</button>' : btn('Buy ✨ ' + T.cost, 'buyKit', [k])) + '</div>'; }).join('') + '</div></div>';
  }
  // Kreos's own menu: how far along he is, and what he wears
  var HEROBACK = null, HEROPIC = false;
  function heroMenu() { if (!M.makeBelieve(S)) return; HEROBACK = document.activeElement; KEYS = {}; heroDraw(); $('hero').hidden = false; var x = $('hero-close'); if (x) x.focus(); }
  function heroClose() { $('hero').hidden = true; if (HEROBACK && HEROBACK.isConnected && HEROBACK.focus) HEROBACK.focus(); }
  var HCHARM = null;   // the charm tapped last, so its words can be read even when it isn't worn
  function heroDraw() {
    var F = S.fantasy, lv = M.level(S), top = lv >= M.LEVELS.max, a = M.xpFor(lv), b = M.xpFor(lv + 1), pc = top ? 100 : Math.round((F.xp - a) / (b - a) * 100), hit = M.heroHit(S), mage = S.cave.role === 'magician';
    $('hero-box').innerHTML = '<div class="hero-top"><canvas id="hero-pic" width="' + (RPG() ? 65 : 260) + '" height="' + (RPG() ? 75 : 300) + '" aria-hidden="true"></canvas><div><h2 id="hero-title">Kreos the ' + S.cave.role + '</h2><p><b>Level ' + lv + '</b>' + (top ? ', the highest there is!' : '') + '</p><div class="xpbar" role="progressbar" aria-label="Experience" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div><p>' + F.xp + ' experience' + (top ? '.' : '. ' + (b - F.xp) + ' more for level ' + (lv + 1) + ': ' + (lv % 2 ? '1 more heart.' : 'hits 1 harder.')) + '</p>' +
      '<dl class="hero-stats"><div><dt>Hearts</dt><dd>' + S.cave.hp + '/' + M.maxHp(S) + '</dd></div><div><dt>Blocks</dt><dd>' + Math.round(M.resist(S) * 100) + '%</dd></div><div><dt>Hits</dt><dd>' + (mage ? (1 + hit) + '–' + (3 + hit) : 2 + hit) + '</dd></div><div><dt>' + (RPG() ? 'Gold' : 'Coins') + '</dt><dd>' + F.coins + '</dd></div><div><dt>Potions</dt><dd>' + F.potions + '</dd></div></dl></div></div>' +
      ['weapon', 'armor', 'charms'].map(function (sl) { if (sl === 'charms') { var cs = M.KIT_ORDER.concat(M.BEST_ORDER, M.PATH_KIT).filter(function (k) { return M.KIT[k].slot === 'charm' && F.kit[k]; }), worn = (F.kit.holder ? ['charm', 'charm2', 'charm3'] : ['charm']).map(function (q) { return F.wear[q]; }).filter(Boolean), max = F.kit.holder ? 3 : 1;   // the charms in one list: tap to put on or take off
          return '<div class="slot"><b>charms <small>' + worn.length + '/' + max + '</small></b><div class="chips" role="group" aria-label="Charms, up to ' + max + '">' + (cs.length ? cs.map(function (k) { return '<button class="chip charm" id="w-charm-' + k + '" data-charm="' + k + '" aria-pressed="' + (worn.indexOf(k) >= 0) + '" aria-label="' + M.KIT[k].name + '" title="' + M.KIT[k].name + '">' + charmIcon(k) + '</button>'; }).join('') : '<span class="note">Nothing yet. The Gear Maker in the village has some.</span>') + '</div>' +
            worn.concat(HCHARM && worn.indexOf(HCHARM) < 0 && F.kit[HCHARM] ? [HCHARM] : []).map(function (k) { return '<p class="cline' + (worn.indexOf(k) < 0 ? ' off' : '') + '">' + charmIcon(k) + '<span><b>' + M.KIT[k].name + ':</b> ' + (M.homeCharms(S).indexOf(k) >= 0 ? '<span class="tag">Home here: +2 hits, faster</span> ' : '') + M.KIT[k].text.replace('fantasy coins', RPG() ? 'gold' : 'fantasy coins') + (worn.indexOf(k) < 0 ? ' <i>Not wearing it' + (worn.length >= max ? '. Take one off first.' : '.') + '</i>' : '') + '</span></p>'; }).join('') + (!F.kit.holder && cs.length > 1 ? '<p class="note">A charm holder from the Gear Maker lets Kreos wear three.</p>' : '') + '</div>'; }
        var own = M.KIT_ORDER.concat(M.BEST_ORDER, M.PATH_KIT, M.FORGE_KIT).filter(function (k) { return M.KIT[k].slot === sl && F.kit[k]; }), w = F.wear[sl], lbl = sl;
        return '<div class="slot"><b>' + lbl + '</b><div class="chips" role="group" aria-label="' + sl + '">' + (own.length ? '<button class="chip" id="w-' + sl + '-0" data-wear="' + sl + '" aria-pressed="' + !w + '">Nothing</button>' + own.map(function (k) { return '<button class="chip" id="w-' + sl + '-' + k + '" data-wear="' + sl + '" data-kit="' + k + '" aria-pressed="' + (w === k) + '">' + M.KIT[k].name + '</button>'; }).join('') : '<span class="note">Nothing yet. The Gear Maker in the village has some.</span>') + '</div>' + (w ? '<p>' + M.KIT[w].text.replace('fantasy coins', RPG() ? 'gold' : 'fantasy coins') + '</p>' : '') + '</div>'; }).join('') +
      '<div class="dialog-actions">' + (F.potions && S.cave.hp < M.maxHp(S) ? '<button class="btn" id="hero-drink">Drink a potion</button>' : '') + '<button class="btn go" id="hero-close">Done</button></div>';
    var c = $('hero-pic').getContext('2d'); c.lineJoin = 'round'; c.lineCap = 'round'; c.save(); var hs = $('hero-pic').width / 130; c.scale(hs, hs);
    var keep = [HK.x, HK.y, HK.dir, HK.phase, CFX, LIGHT_AT]; HK.x = 0; HK.y = 420; HK.dir = 1; HK.phase = 'idle'; CFX = { at: -99 }; c.translate(58, 142); c.scale(1.12, 1.12); c.translate(0, -420); var at = S.cave.at, g = S.cave.guard; S.cave.at = -1; S.cave.guard = false; HEROPIC = true;
    try { caveKreos(c, 0, 0); } finally { HEROPIC = false; S.cave.at = at; S.cave.guard = g; HK.x = keep[0]; HK.y = keep[1]; HK.dir = keep[2]; HK.phase = keep[3]; CFX = keep[4]; LIGHT_AT = keep[5]; } c.restore();
  }
  // ---------- the band: hear a rhythm, play it back, then write your own ----------
  // Colors, shapes and names go with every sound, so it works with the sound off, and nobody has to keep time
  var BANDUI = null, BPADS = [['●', '#ff5a5a'], ['▲', '#ffd23f'], ['✦', '#6ad8ff']], PADSETS = { meadow: BPADS, dustflats: [['◆', '#4fb8ff'], ['★', '#ffd23f'], ['≋', '#ff9ad0']], stumpwood: [['●', '#ff5a5a'], ['▲', '#ffd23f'], ['■', '#5cdc7a'], ['◆', '#4fb8ff'], ['★', '#c08aff']] }; PADSETS.threadbare = PADSETS.stumpwood;
  var BANDTEXT = { meadow: { title: 'Sir Bram’s drum', intro: '“Something keeps going round in my head,” said Sir Bram. “Tap, tap-tap, tap. Listen!”', turn: 'Your turn! Play it back on the drum. Take all the time you like.', yes: 'That’s it! That’s the rhythm everybody in Threadbare taps.', write: '“That’s how it starts,” said Sir Bram. “But I don’t think it’s finished. What comes next?”', more: '“Go on, then,” said Sir Bram. “What shall I play?”' },
    dustflats: { title: 'Dame Sefa’s tambourine', intro: '“Listen,” said Dame Sefa. “Shake, shake, CHING! What does that sound like to you?”', turn: 'Your turn! Play it back on the tambourine. Take all the time you like.', yes: 'That’s it! It sounds like the first drops of rain.', write: '“That’s only a drizzle,” said Dame Sefa. “This place needs a downpour. How should it go?”', more: '“Ooh, a new dance?” said Dame Sefa. “Show me!”' },
    stumpwood: { title: 'Sir Rowan’s flute', intro: '“This is the tune I can’t get out of my head,” said Sir Rowan. “Five notes, and then it stops.”', turn: 'Your turn! Play the five notes back. Take all the time you like.', yes: 'That’s it! And then it stops. It always stops there…', write: '“How does it go on?” said Sir Rowan. “I’ve wondered for years. You decide.” The first half is the tune. The second half is yours.', more: '“I know it by heart now,” said Sir Rowan. “But let’s hear what you’ve got.”' },
    threadbare: { title: 'Sir Hale’s horn', head: 'Write the call', intro: '“This is how it went,” said Sir Hale. “Up, and up, and back. Come… home… for… supper.”', turn: 'Your turn! Play the call back. Take all the time you like.', yes: 'That’s it! Come home for supper!', write: '“Now call the whole village,” said Sir Hale. “And don’t rush! Leave room after a note, and I’ll hold it.”', more: '“I’ve got plenty of breath left,” said Sir Hale. “How should it go?”', half: 'And then? One more note, at least. Call them all the way home!', done: 'That’s our call!' } };
  function bandOpen(k, again) {
    BPADS = PADSETS[k]; KEYS = {}; RW.path = []; RW.say = null; HEROBACK = $('panel'); var part = again ? S.realm.band[k].part.slice() : M.BAND[k].start.slice(); BANDUI = { k: k, again: !!again, step: again ? 'write' : 'listen', part: part, got: 0, wait: [], loop: null, say: '', along: M.BAND_READY.filter(function (q) { return q !== k && M.played(S.realm, q); }), withThem: true }; realmSound(); bandDraw(); $('hero').hidden = false; var f = $('hero-box').querySelector('button'); if (f) f.focus(); if (!again) bandHear();
  }
  function bandClose() { $('hero-box').classList.remove('wide'); bandStop(); BANDUI = null; $('hero').hidden = true; BEAT.t0 = 0; BEAT.log = []; $('panel').focus({ preventScroll: true }); }
  function bandStop() { var B = BANDUI; if (!B) return; B.wait.forEach(clearTimeout); B.wait = []; if (B.loop) { clearInterval(B.loop); B.loop = null; } $('hero-box').querySelectorAll('.lit').forEach(function (q) { q.classList.remove('lit'); }); }
  function padSound(r, len) { var R = realmAudio(); if (R) voice(BANDUI.k, r, R.ac.currentTime + 0.01, 1, R.fx, len); }
  function padFlash(r) { var p = $('pad-' + r); if (!p) return; p.classList.add('lit'); setTimeout(function () { p.classList.remove('lit'); }, 190); }
  function bandHear() { var B = BANDUI, L = M.BAND[B.k].learn; bandStop(); B.got = 0; B.say = 'Listen…'; bandSay(); L.forEach(function (q, i) { B.wait.push(setTimeout(function () { padSound(q[0]); padFlash(q[0]); if (i === L.length - 1) B.wait.push(setTimeout(function () { B.say = BANDTEXT[B.k].turn; bandSay(); }, 450)); }, 500 + q[1] * 300)); }); }
  function bandSay() { var e = $('band-say'); if (e) e.textContent = BANDUI.say; var d = $('band-dots'); if (d) d.innerHTML = M.BAND[BANDUI.k].learn.map(function (q, i) { return '<i style="' + (i < BANDUI.got ? 'background:' + BPADS[q[0]][1] : '') + '">' + (i < BANDUI.got ? BPADS[q[0]][0] : '') + '</i>'; }).join(''); }
  function bandPad(r) {
    var B = BANDUI, L = M.BAND[B.k].learn; if (B.wait.length && B.say === 'Listen…') { bandStop(); } padSound(r); padFlash(r); if (r === L[B.got][0]) { B.got++; B.say = B.got < L.length ? ['Yes!', 'Keep going!', 'Nearly!'][(B.got - 1) % 3] : BANDTEXT[B.k].yes; bandSay(); if (B.got === L.length) B.wait.push(setTimeout(function () { B.step = 'write'; B.say = ''; bandDraw(); var f = $('hero-box').querySelector('.cell'); if (f) f.focus(); }, 1500)); }
    else { B.got = 0; B.say = 'Not quite. No hurry! Tap “Hear it again” and have another go.'; bandSay(); }
  }
  function bandReady() { var B = BANDUI, D = M.BAND[B.k], same = !B.again && B.part.join() === D.start.join(); if (D.tune && B.part.reduce(function (a, v) { return a + (M.partHits([v >> 8])); }, 0) < (D.half || 2)) return BANDTEXT[B.k].half || 'The second half is waiting for you. What comes next?'; if (M.partHits(B.part) > (D.most || 999)) return 'Sir Hale needs to breathe! ' + D.most + ' notes at most, so take some out.'; return M.partHits(B.part) < D.least ? (D.tune ? 'Add a few more notes.' : 'Add a few more beats.') : same ? 'Now make it yours. Change it any way you like!' : ''; }
  function bandDraw() {
    var B = BANDUI, D = M.BAND[B.k], h, off = !prefs.music ? '<p class="note">The sound is off. <button class="btn" data-band="sound">Turn it on</button></p>' : '';
    if (B.step === 'listen') h = '<h2 id="hero-title">' + BANDTEXT[B.k].title + '</h2><p>' + BANDTEXT[B.k].intro + '</p>' + off + '<p id="band-say" class="bandsay" aria-live="polite"></p><p id="band-dots" class="banddots" aria-hidden="true"></p><div class="pads">' + D.rows.map(function (n, r) { return '<button class="pad" id="pad-' + r + '" data-pad="' + r + '" style="--pc:' + BPADS[r][1] + '"><b aria-hidden="true">' + BPADS[r][0] + '</b>' + n + '</button>'; }).join('') + '</div><div class="dialog-actions"><button class="btn" data-band="close">Not now</button><button class="btn go" data-band="hear">Hear it again</button></div>';
    else { var why = bandReady(); h = '<h2 id="hero-title">' + (D.tune ? (BANDTEXT[B.k].head ? (B.again ? 'Change the call' : BANDTEXT[B.k].head) : B.again ? 'Change the tune' : 'Finish the tune') : B.again ? 'Change the beat' : 'Write the beat') + '</h2><p>' + (B.again ? BANDTEXT[B.k].more : BANDTEXT[B.k].write) + '</p>' + off + '<div class="halves">' + Array.from({ length: stepsOf(B.k) / 8 }, function (_, hf) { return '<div class="grid8' + (D.tune ? ' tune' : '') + '" role="group" aria-label="' + (D.tune ? (hf ? 'Second half, yours' : 'First half') : 'The beat, 8 steps') + '">' + (D.tune ? D.rows.map(function (_, r) { return D.rows.length - 1 - r; }) : D.rows.map(function (_, r) { return r; })).map(function (r) { var n = D.rows[r], o = '<span class="rown" style="color:' + BPADS[r][1] + '"><b aria-hidden="true">' + BPADS[r][0] + '</b> ' + n + '</span>'; for (var i = hf * 8; i < hf * 8 + 8; i++) { var on = B.part[r] >> i & 1; o += '<button class="cell' + (i % 4 === 0 ? ' down' : '') + '" id="cell-' + r + '-' + i + '" data-cell="' + r + ':' + i + '" aria-pressed="' + !!on + '" aria-label="' + n + ', step ' + (i + 1) + '" style="--pc:' + BPADS[r][1] + '">' + (on ? BPADS[r][0] : '') + '</button>'; } return o; }).join('') + '</div>'; }).join('') + '</div>' +
      '<div class="row bandrow"><button class="btn" id="band-play" data-band="play">' + (B.loop ? '■ Stop' : '▶ Play it') + '</button><button class="btn" data-band="any">Surprise me</button><button class="btn" data-band="clear">Start empty</button>' + (B.along.length ? '<button class="btn" id="band-with" data-band="with" aria-pressed="' + B.withThem + '">' + bandWith() + '</button>' : '') + '</div><p id="band-why" class="note" aria-live="polite">' + why + '</p><div class="dialog-actions"><button class="btn" data-band="close">Not now</button><button class="btn go' + (why ? ' off' : '') + '" id="band-done" data-band="done" aria-disabled="' + !!why + '">' + (BANDTEXT[B.k].done ? BANDTEXT[B.k].done : D.tune ? 'That’s our tune!' : 'That’s our beat!') + '</button></div>'; }
    $('hero-box').innerHTML = h; $('hero-box').classList.toggle('wide', B.step === 'write' && !!D.tune); if (B.step === 'listen') bandSay(); else bandTails();
  }
  function bandWith() { var B = BANDUI, n = B.along.length > 1 ? 'the band' : M.KNIGHT_NAMES[M.WASTES[B.along[0]].knight]; return B.withThem ? '♪ With ' + n : 'Without ' + n; }
  function bandTails() {   // the horn holds its notes: show how far each one reaches
    var B = BANDUI, D = M.BAND[B.k], n = stepsOf(B.k); if (!D.hold || B.step !== 'write') return; $('hero-box').querySelectorAll('.cell.tail').forEach(function (q) { q.classList.remove('tail'); }); B.part.forEach(function (v, r) { for (var i = 0; i < n; i++) if (v >> i & 1) for (var L = Math.round(noteLen(B.part, r, i, n, D.hold) / 0.92 / STEP), q = 1; q < L; q++) $('cell-' + r + '-' + (i + q) % n).classList.add('tail'); }); }
  function bandCells() { var B = BANDUI; B.part.forEach(function (v, r) { for (var i = 0; i < stepsOf(B.k); i++) { var e = $('cell-' + r + '-' + i), on = v >> i & 1; e.setAttribute('aria-pressed', !!on); e.textContent = on ? BPADS[r][0] : ''; } }); bandTails(); var w = bandReady(); $('band-why').textContent = w; $('band-done').classList.toggle('off', !!w); $('band-done').setAttribute('aria-disabled', !!w); $('band-play').textContent = B.loop ? '■ Stop' : '▶ Play it'; }
  function bandLoop() {
    var B = BANDUI; if (B.loop) { bandStop(); return bandCells(); } var i = 0, n = stepsOf(B.k), go = function () { $('hero-box').querySelectorAll('.cell.lit').forEach(function (q) { q.classList.remove('lit'); }); var at = i % n; B.part.forEach(function (v, r) { $('cell-' + r + '-' + at).classList.add('lit'); if (v >> at & 1) padSound(r, noteLen(B.part, r, at, n, M.BAND[B.k].hold)); }); var R = realmAudio(); if (R && B.withThem) B.along.forEach(function (k) { var m2 = stepsOf(k), a2 = i % m2, P2 = S.realm.band[k].part; P2.forEach(function (v, r) { if (v >> a2 & 1) voice(k, r, R.ac.currentTime + 0.01, 0.6, R.fx, noteLen(P2, r, a2, m2, M.BAND[k].hold)); }); }); i++; }; B.loop = setInterval(go, STEP * 1000); go(); bandCells();
  }
  function bandClick(e) {
    var B = BANDUI, q = e.target.closest('[data-pad]'); if (q) return bandPad(+q.dataset.pad);
    if ((q = e.target.closest('[data-cell]'))) { var a = q.dataset.cell.split(':'); if (M.BAND[B.k].tune && !(B.part[+a[0]] >> +a[1] & 1)) B.part = B.part.map(function (v) { return v & ~(1 << +a[1]); }); B.part[+a[0]] ^= 1 << +a[1]; if (B.part[+a[0]] >> +a[1] & 1 && !B.loop) padSound(+a[0]); return bandCells(); }
    q = e.target.closest('[data-band]'); if (!q) return; var d = q.dataset.band; if (d === 'close') return bandClose(); if (d === 'hear') return bandHear(); if (d === 'play') return bandLoop();
    if (d === 'sound') { prefs.music = true; savePrefs(); showMusic(true); HEARD = true; realmSound(); bandStop(); bandDraw(); return B.step === 'listen' ? bandHear() : null; }
    if (d === 'with') { B.withThem = !B.withThem; q.textContent = bandWith(); q.setAttribute('aria-pressed', B.withThem); return; }
    if (d === 'clear') { B.part = B.part.map(function () { return 0; }); return bandCells(); }
    if (d === 'any' && M.BAND[B.k].tune) { var at5 = 2, half = B.part.map(function (v) { return v & 255; }); if (!M.partHits(half)) half = M.BAND[B.k].start.slice(); for (var sx = 8; sx < 16; sx++) if (M.BAND[B.k].hold ? sx === 8 || (sx === 12 && Math.random() < 0.8) || (sx === 10 && Math.random() < 0.4) || (sx === 14 && Math.random() < 0.3) : sx === 8 || sx === 12 || Math.random() < 0.5) { at5 = Math.max(0, Math.min(4, at5 + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)])); half[at5] |= 1 << sx; } B.part = half; return bandCells(); }   // keeps the first half, and wanders off from there
    if (d === 'any') { B.part = [1 | (Math.random() < 0.5 ? 16 : 8) | (Math.random() < 0.5 ? 64 : 32), 4 | (Math.floor(Math.random() * 256) & 234), Math.floor(Math.random() * 256) & [85, 170, 136, 68][Math.floor(Math.random() * 4)]]; return bandCells(); }
    if (d === 'done') { if (bandReady()) return toast(bandReady()); var k = B.k, r = realmDo('realmBand', [k, B.part], true); if (!r.ok) return toast(r.msg); bandClose(); if (!r.first) return toast(r.msg);
      var T = rmap().things.filter(function (z) { return z.id === 'string_' + k; })[0]; RW.chunks = {}; RW.mapImg = null; RW.people = peopleHere(); RW.pk = peopleKey(); RW.foes = RW.foes.filter(function (o) { return M.realmFoes(S).some(function (f) { return f.id === o.f.id; }); });
      var after = function () { var bp = RW.people.filter(function (z) { return z.band === k; })[0]; BLOOM = null; RW.mapImg = null; if (bp) { realmSay(bp, r.lines); RW.say.big = true; } render(); }; if (prefs.reducedMotion) after(); else { BLOOM = { at: performance.now() / 1000, x: T.x + 0.5, y: T.y + 1, b: M.WASTES[k].n }; setTimeout(after, BLOOMS * 1000); } }
  }
  $('hero').addEventListener('click', function (e) {
    if (BANDUI) return bandClick(e);
    if (e.target === $('hero') || e.target.closest('#hero-close')) return heroClose();
    var ch = e.target.closest('[data-charm]'); if (ch) { var cid = ch.id; HCHARM = ch.dataset.charm; doAct('toggleCharm', [ch.dataset.charm]); heroDraw(); if ($(cid)) $(cid).focus(); return; }
    var w = e.target.closest('[data-wear]'), id = w && w.id; if (w) { doAct('wearKit', [w.dataset.wear, w.dataset.kit || null]); heroDraw(); if ($(id)) $(id).focus(); return; }
    if (e.target.closest('#hero-drink')) { doAct('drinkPotion', []); heroDraw(); $('hero-close').focus(); }
  });
  $('hero').addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.stopPropagation(); return BANDUI ? bandClose() : heroClose(); }
    if (e.key === 'Tab') { var f = $('hero').querySelectorAll('button'), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });

  // ---------- the shopping center, beside the market: the hardware store and two shops still to come (issue #62) ----------
  function storefront(c, x, y, w, h, col, sign, open, seed) {
    var r = rng(seed); c.fillStyle = 'rgba(30,60,10,.3)'; c.beginPath(); c.ellipse(x + w / 2 + 8, y + h + 4, w * 0.6, 10, 0, 0, 7); c.fill();
    var n = Math.ceil(w / 14); for (var p = 0; p < n; p++) plank(c, x + p * w / n, y, w / n, h, p % 2 ? mix(col[0], '#000000', 0.05) : col[0], col[1], r, true);
    c.fillStyle = col[2]; c.beginPath(); c.moveTo(x - 10, y + 6); c.lineTo(x + w + 10, y + 6); c.lineTo(x + w, y - 26); c.lineTo(x, y - 26); c.closePath(); c.fill(); c.strokeStyle = SOFT; c.lineWidth = 1; c.stroke();
    if (sign) { plank(c, x + 14, y + 12, w - 28, 26, '#fbf0d4', '#a3733e', r, false); c.fillStyle = INK; c.font = '900 ' + Math.min(18, (w - 30) / sign.length * 1.6) + 'px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sign, x + w / 2, y + 25.5); }
    c.fillStyle = open ? 'rgba(190,230,250,.9)' : 'rgba(120,130,140,.8)'; c.fillRect(x + 14, y + 52, w * 0.44, h - 70); c.strokeStyle = '#6e4a26'; c.lineWidth = 3; c.strokeRect(x + 14, y + 52, w * 0.44, h - 70);
    c.fillStyle = open ? '#7a4a2a' : '#5a5a5a'; c.fillRect(x + w * 0.62, y + 60, w * 0.26, h - 60); c.strokeRect(x + w * 0.62, y + 60, w * 0.26, h - 60);
    if (!open) { c.save(); c.translate(x + w * 0.36, y + h * 0.6); c.rotate(-0.12); plank(c, -48, -12, 96, 24, '#f2c14e', '#a77a20', r, false); c.fillStyle = INK; c.font = '800 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('COMING SOON', 0, 0.5); c.restore(); }
  }
  function shopRow(c, x, y, k) {   // the little picture on the map
    c.save(); c.translate(x, y); c.scale(k, k);
    storefront(c, -170, -70, 110, 110, ['#e8edf2', '#8a96a2', '#d84a3a'], 'TOOLS', true, 81); storefront(c, -50, -70, 100, 110, ['#f3e2c2', '#b09070', '#3a8ad8'], S.grocery.open ? 'FOOD' : '', !!S.grocery.open, 82); storefront(c, 60, -70, 100, 110, ['#e2f0dc', '#90a888', '#8c52ff'], '', false, 83);
    c.restore();
  }
  function shopsBack(c, g) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(ground(true), 0, 0); c.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    fence(c, 14, 786, 44, 16);
    c.fillStyle = lin(c, 0, 400, 0, 560, '#e3cf9e', '#d2b884'); c.fillRect(0, 410, W, 150); cobbles(c, 85, 0, 410, W, 560);
    c.fillStyle = '#cfc6b4'; c.fillRect(0, 396, W, 16); c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(0, 410, W, 3);
    storefront(c, 70, 170, 250, 230, ['#e8edf2', '#8a96a2', '#d84a3a'], 'HARDWARE', true, 91);
    storefront(c, 350, 190, 200, 210, S.grocery.open ? ['#f7ecd2', '#b09a70', '#3f9a4c'] : ['#f3e2c2', '#b09070', '#3a8ad8'], S.grocery.tip ? 'GROCERY' : '', !!S.grocery.open, 92);
    if (S.grocery.open) produce(c, 364, 242, 88, 140);
    storefront(c, 580, 190, 190, 210, ['#e2f0dc', '#90a888', '#8c52ff'], '', false, 93);
    // in the hardware store's window: a lantern and a flashlight
    var wx = 84, wy = 222; c.fillStyle = '#3d4147'; c.fillRect(wx + 20, wy + 60, 26, 6); c.fillStyle = 'rgba(255,210,120,.9)'; c.beginPath(); c.ellipse(wx + 33, wy + 44, 11, 15, 0, 0, 7); c.fill(); c.strokeStyle = '#3d4147'; c.lineWidth = 3; c.strokeRect(wx + 21, wy + 28, 24, 32); c.beginPath(); c.arc(wx + 33, wy + 26, 9, Math.PI, 0); c.stroke();
    c.fillStyle = '#d63a3a'; c.fillRect(wx + 60, wy + 52, 34, 12); c.fillStyle = '#c9d0d8'; c.fillRect(wx + 94, wy + 49, 8, 18);
    recolor(g, LOOK);
  }
  function produce(c, x, y, w, h) {   // the grocery store's window: crates of what grows round here
    var r = rng(77); [[y + 44, ['#e0463c', '#c83028']], [y + 92, ['#f08a28', '#d86a10']], [y + 138, ['#5aa83c', '#3f8a2c']]].forEach(function (s, n) { c.fillStyle = '#8a5a2a'; c.fillRect(x + 2, s[0] - 12, w - 4, 14); c.fillStyle = '#b07c40'; c.fillRect(x + 2, s[0] - 12, w - 4, 3); for (var i = 0; i < 9; i++) { c.beginPath(); c.arc(x + 9 + i * (w - 18) / 8, s[0] - 15 - r() * 5, 6.4, 0, 7); c.fillStyle = s[1][i % 2]; c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(x + 7 + i * (w - 18) / 8, s[0] - 18 - r() * 3, 1.8, 0, 7); c.fill(); } });
  }
  function shopsScene(c, t, nowS) {
    var s = cv.width / W; LIGHTS = []; GLOWS = [];
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('shops', shopsBack), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    if (!S.grocery.open) {   // a paper sign in the window next door, with how close it is
      var q = S.grocery, n = Math.min(1, q.total / M.GROCERY.goal); c.save(); c.translate(450, 262); c.fillStyle = '#fffdf4'; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.roundRect ? c.roundRect(-86, -30, 172, 62, 8) : c.rect(-86, -30, 172, 62); c.fill(); c.stroke(); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 14px "Avenir Next", system-ui, sans-serif'; c.fillText(q.tip ? 'OPENING TOMORROW' : 'SOMETHING NEW IS COMING', 0, -15, 158);
      c.fillStyle = '#e6dcc4'; c.fillRect(-72, -3, 144, 13); c.fillStyle = '#3f9a4c'; c.fillRect(-72, -3, 144 * (q.tip ? 1 : n), 13); c.strokeRect(-72, -3, 144, 13); c.fillStyle = INK; c.font = '800 11.5px "Avenir Next", system-ui, sans-serif'; c.fillText(q.tip ? 'It’s a grocery store!' : Math.min(M.GROCERY.goal, q.total) + ' of ' + M.GROCERY.goal + ' sold at the market', 0, 21, 160); c.restore(); }
    drawKreos(c, 260, 470, t, 1.05, { wave: (t % 10) < 1.3 });
  }
  // ---------- the garden beside the house ----------
  // Two sets of raised beds, vegetables on the left and flowers on the right. BEDS: the middle of each bed's soil
  var GBED = { w: 104, h: 74 }, GK = { x: 400, y: 505, path: [], dir: 1, job: null, at: -99 }, GDNBOX = [22, 126, 778, 546];
  // walking about: tap the ground, or use the arrow keys. Round the beds and the barn, never over them
  function gardenObst() {
    var o = []; M.GARDEN_ORDER.forEach(function (kind) { if (S.garden[kind]) for (var i = 0; i < 6; i++) { var p = bedAt(kind, i); o.push({ r: [p[0] - 54 + KFOOT.x, p[1] - 40 + KFOOT.y, p[0] + 54 - KFOOT.x, p[1] + 43 - KFOOT.y] }); } });
    var st = M.barnStep(S); if (st >= 0) { o.push({ r: [34, 90, st === 4 ? 268 : 228, 186] }); if (st < 4) o.push({ r: [246, 126, 324, 184] }); } return o;
  }
  function gkGo(x, y) { GK.path = prefs.reducedMotion ? [] : findPath([GK.x, GK.y], [x, y], gardenObst(), GDNBOX); if (prefs.reducedMotion) { var q = findPath([GK.x, GK.y], [x, y], gardenObst(), GDNBOX).pop(); if (q) { GK.x = q[0]; GK.y = q[1]; } } }
  function gardenKeys(dt) {
    var dx = (KEYS.e ? 1 : 0) - (KEYS.w ? 1 : 0), dy = (KEYS.s ? 1 : 0) - (KEYS.n ? 1 : 0); if ((!dx && !dy) || MAP.open || !$('dialog').hidden) return false; GK.job = null; GK.path = [];
    var L = Math.hypot(dx, dy), nx = GK.x + dx / L * 125 * dt, ny = GK.y + dy / L * 125 * dt, o = gardenObst(), stuck = o.some(function (q) { return hits(GK.x, GK.y, q); }), ok = function (x, y) { return x >= GDNBOX[0] && x <= GDNBOX[2] && y >= GDNBOX[1] && y <= GDNBOX[3] && (stuck || !o.some(function (q) { return hits(x, y, q); })); };
    if (dx) GK.dir = dx; if (ok(nx, ny)) { GK.x = nx; GK.y = ny; } else if (ok(nx, GK.y)) GK.x = nx; else if (ok(GK.x, ny)) GK.y = ny; return true;
  }
  function bedAt(kind, i) { return [(kind === 'veg' ? 92 : 486) + (i % 3) * 114, 316 + Math.floor(i / 3) * 104]; }
  var CANAT = [403, 300];   // where the watering can stands when nobody's using it: on the path between the two gardens
  function waterCan(c, x, y, tip) {   // x, y: the top of its handle. tip: 0 upright, 1 pouring
    c.save(); c.translate(x, y); c.rotate(tip * 0.62); c.lineJoin = 'round'; c.strokeStyle = '#3f6f8c'; c.lineWidth = 3; c.beginPath(); c.arc(0, 8, 9, Math.PI, 0); c.stroke();
    c.beginPath(); c.moveTo(9, 24); c.lineTo(27, 9); c.lineWidth = 7; c.strokeStyle = '#35607a'; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#7fb4d0'; c.stroke(); c.beginPath(); c.moveTo(24, 4); c.lineTo(32, 13); c.lineWidth = 6; c.strokeStyle = '#35607a'; c.stroke(); c.lineWidth = 3; c.strokeStyle = '#a8d2e6'; c.stroke();
    c.beginPath(); c.moveTo(-11, 8); c.lineTo(11, 8); c.lineTo(13, 29); c.lineTo(-13, 29); c.closePath(); c.fillStyle = '#6aa6c6'; c.fill(); c.strokeStyle = '#35607a'; c.lineWidth = 2; c.stroke(); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-8, 11, 4, 15); c.fillStyle = '#4f8caf'; c.fillRect(-12, 20, 24, 3); c.restore();
  }
  // watering: fetch the can, go along the top row, round the far end, back along the bottom row, and put the can back
  function waterRoute(kind, todo) {
    var veg = kind === 'veg', mid = CANAT[0], dir = veg ? -1 : 1, rows = [veg ? [2, 1, 0] : [0, 1, 2], veg ? [3, 4, 5] : [5, 4, 3]].map(function (L) { return L.filter(function (i) { return todo.indexOf(i) >= 0; }); }), lane = [366, 470], far = veg ? 22 : 778, R = [];
    findPath([GK.x, GK.y], [mid, CANAT[1] + 8], gardenObst(), GDNBOX).forEach(function (q) { R.push({ x: q[0], y: q[1] }); }); R.push({ x: mid, y: CANAT[1] + 8, take: true });
    if (rows[0].length) { R.push({ x: mid, y: lane[0] }); rows[0].forEach(function (i) { R.push({ x: bedAt(kind, i)[0] - dir * 38, y: lane[0], bed: i, dir: dir }); }); }
    if (rows[1].length) { R.push(rows[0].length ? { x: far, y: lane[0] } : { x: mid, y: lane[1] }, { x: far, y: lane[1] }); rows[1].forEach(function (i) { R.push({ x: bedAt(kind, i)[0] + dir * 38, y: lane[1], bed: i, dir: -dir }); }); }
    R.push({ x: mid, y: rows[1].length ? lane[1] : lane[0] }, { x: mid, y: CANAT[1] + 8, put: true }, { x: mid, y: 356 }); return R;
  }
  function stillDry(kind, i) { var J = GK.job; return !!J && J.route && J.kind === kind && J.todo.indexOf(i) >= 0; }   // the soil turns dark as Kreos gets to each bed
  function gardenJob(name, args) {
    var kind = args[0], p = name === 'plantBed' || name === 'pickBed' ? bedAt(kind, args[1]) : [kind === 'veg' ? 206 : 600, 400], was = GK.was && GK.was[kind];
    if (name === 'waterGarden' && was && !prefs.reducedMotion) { var todo = [0, 1, 2, 3, 4, 5].filter(function (i) { var b = S.garden[kind].beds[i]; return b && b.w && !was[i]; }); if (todo.length) { GK.job = { name: name, kind: kind, todo: todo, route: waterRoute(kind, todo) }; GK.at = -1; GK.path = []; return; } }
    gkGo(Math.max(60, Math.min(740, p[0] + (p[0] < 400 ? 40 : -40))), p[1] < 380 ? 370 : 476); GK.job = { name: name, kind: kind, i: args[1] }; GK.at = -1; }
  function gardenWater(c, t, nowS, dt) {   // one frame of it
    var J = GK.job, q = J.route[0], dx = q.x - GK.x, dy = q.y - GK.y, d = Math.hypot(dx, dy), can = J.can;
    if (d > 2) { var st = Math.min(d, 150 * dt); GK.x += dx / d * st; GK.y += dy / d * st; var f = Math.abs(dx) > 2 ? (dx < 0 ? -1 : 1) : J.dir || 1; J.dir = f; drawKreos(c, GK.x, GK.y, t, 0.72, { walk: t * 6.5, flip: f, can: can ? 0 : undefined }); return; }
    if (q.bed === undefined) { if (q.take) J.can = true; if (q.put) J.can = false; J.route.shift(); if (!J.route.length) { GK.job = null; GK.dir = J.dir || 1; } drawKreos(c, GK.x, GK.y, t, 0.72, { flip: J.dir, can: J.can ? 0 : undefined }); return; }
    if (J.pour === undefined) J.pour = nowS; var e = nowS - J.pour, tip = Math.min(1, e / 0.18) * Math.min(1, Math.max(0, (0.95 - e) / 0.15)); J.dir = q.dir; drawKreos(c, GK.x, GK.y, t, 0.72, { flip: q.dir, can: tip });
    if (e > 0.16 && e < 0.9) for (var i = 0; i < 18; i++) { var u = (e * 2.6 + i * 0.171) % 1; c.fillStyle = 'rgba(90,180,235,' + (0.95 - u * 0.5).toFixed(2) + ')'; c.beginPath(); c.arc(GK.x + q.dir * (47 + (i % 6) * 2 + u * (4 + i % 4 * 3)), GK.y - 40 + (i % 3) * 2 + u * u * 30, 2.1, 0, 7); c.fill(); }
    if (e > 0.45) J.todo = J.todo.filter(function (i) { return i !== q.bed; }); if (e > 0.95) { delete J.pour; J.route.shift(); }
  }
  function gardenTap(x, y) {
    if (S.garden.barn && x > 30 && x < 330 && y > 40 && y < 212) { var bc = $('sec-barn'); if (bc) bc.scrollIntoView({ block: 'nearest' }); return toast(barnWords()); }
    var hit = null; M.GARDEN_ORDER.forEach(function (kind) { for (var i = 0; i < 6; i++) { var p = bedAt(kind, i); if (Math.abs(x - p[0]) < GBED.w / 2 && y > p[1] - 38 && y < p[1] + GBED.h / 2 + 4) hit = [kind, i]; } }); if (!hit) { GK.job = null; return gkGo(x, y); }
    if (!S.garden[hit[0]]) { var el = $('sec-' + hit[0]); if (el) el.scrollIntoView({ block: 'nearest' }); return toast('Kreos could build the ' + M.GARDENS[hit[0]].name.toLowerCase() + ' here.'); } bedTap(hit[0], hit[1]);
  }
  function gardenBack(c, g) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(ground(true), 0, 0); c.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    fence(c, 14, 786, 96, 16);
    c.fillStyle = lin(c, 0, 210, 0, 560, '#e6d3a2', '#d6be8a'); c.fillRect(382, 250, 38, 310); c.fillRect(0, 470, W, 66); if (S.garden.barn) { c.beginPath(); c.moveTo(106, 186); c.quadraticCurveTo(190, 246, 382, 250); c.lineTo(420, 250); c.quadraticCurveTo(230, 226, 156, 184); c.closePath(); c.fill(); }   // a path to the barn, once there is one
    var r = rng(29); for (var i = 0; i < 34; i++) stone(c, r() * W, 474 + r() * 58, 3 + r() * 3, 2 + r() * 2, r, false);
    recolor(g, LOOK);
  }
  function plantArt(c, k, u, x, y, j) {   // one plant. u: how grown, 0 to 1; x, y: where it stands
    var G1 = '#4f9a3a', G2 = '#3a7d2c', G3 = '#7cc25a', a, i, s = 0.35 + 0.65 * u, dot = function (dx, dy, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fill(); }, leaf = function (dx, dy, rx, ry, rot, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x + dx, y + dy, rx, ry, rot, 0, 7); c.fill(); }, stem = function (h, col, w) { c.strokeStyle = col || G2; c.lineWidth = w || 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 2, y - h / 2, x, y - h); c.stroke(); };
    if (u < 0.22) { stem(6 + u * 20); leaf(-4, -7 - u * 16, 4.5, 2.4, 0.5, G3); leaf(4, -7 - u * 16, 4.5, 2.4, -0.5, G1); return; }
    var daisy = function (dx, dy, r, col, mid, n) { for (i = 0; i < n; i++) { a = i / n * 6.283; leaf(dx + Math.cos(a) * r * 0.62, dy + Math.sin(a) * r * 0.62, r * 0.5, r * 0.26, a, col); } dot(dx, dy, r * 0.36, mid); };
    if (k === 'lettuce') { for (i = 0; i < 7; i++) { a = i / 7 * 6.283; leaf(Math.cos(a) * 9 * s, -7 * s + Math.sin(a) * 5 * s, 9 * s, 6 * s, a, i % 2 ? G3 : '#93d468'); } dot(0, -8 * s, 6 * s, '#b8e88a'); }
    else if (k === 'kale') { for (i = 0; i < 7; i++) { a = -2.7 + i * 0.38; c.strokeStyle = '#8fae78'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 18 * s, y + Math.sin(a) * 24 * s); c.stroke(); for (var q = 0; q < 4; q++) dot(Math.cos(a) * 18 * s + (q % 2 ? 4 : -3) * s, Math.sin(a) * 24 * s + (q > 1 ? 4 : -3) * s, 5 * s, i % 2 ? '#2f6b4a' : '#3d7f58'); } }
    else if (k === 'carrots') { for (i = 0; i < 7; i++) { a = -2.5 + i * 0.32; c.strokeStyle = i % 2 ? G1 : G3; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 6, y - 14 * s, x + Math.cos(a) * 16 * s, y + Math.sin(a) * 26 * s); c.stroke(); dot(Math.cos(a) * 16 * s, Math.sin(a) * 26 * s, 3 * s, G1); } if (u >= 1) leaf(0, 1, 7, 5, 0, '#f08a28'); }
    else if (k === 'corn') { stem(58 * s, G1, 4); for (i = 0; i < 6; i++) leaf((i % 2 ? 11 : -11) * s, -(8 + i * 8) * s, 13 * s, 3.2 * s, i % 2 ? -0.6 : 0.6, i % 3 ? G1 : G3); if (u > 0.6) { c.strokeStyle = '#e8c860'; c.lineWidth = 1.6; for (i = -2; i < 3; i++) { c.beginPath(); c.moveTo(x, y - 56 * s); c.lineTo(x + i * 4, y - 68 * s); c.stroke(); } } if (u >= 1) { leaf(6, -30, 5, 11, 0.3, '#ffd84a'); leaf(9, -25, 4, 10, 0.5, G3); } }
    else if (k === 'tomatoes') { c.fillStyle = '#a8763f'; c.fillRect(x - 1.5, y - 48 * s, 3, 48 * s); for (i = 0; i < 9; i++) dot(((i * 37) % 21 - 10) * s, -(8 + i * 4.4) * s, 7 * s, i % 2 ? G1 : G2); if (u > 0.55 && u < 1) [[-6, -14], [6, -24], [-3, -34]].forEach(function (p) { dot(p[0], p[1], 3.4, '#a8d060'); }); if (u >= 1) [[-8, -13], [7, -18], [-4, -27], [8, -34]].forEach(function (p) { dot(p[0], p[1], 5.6, '#e0382c'); dot(p[0] - 1.6, p[1] - 1.8, 1.5, 'rgba(255,255,255,.6)'); }); }
    else if (k === 'pumpkins') { for (i = 0; i < 6; i++) leaf((i * 11 - 27) * s, -(5 + (i % 3) * 5) * s, 10 * s, 7 * s, i * 0.5, i % 2 ? G1 : G2); if (u > 0.45 && u < 0.75) daisy(4, -14, 7, '#ffc22e', '#f09018', 5); if (u >= 0.75) { var z = u >= 1 ? 1 : 0.55; [[-9, 8], [0, 11], [9, 8]].forEach(function (p) { leaf(p[0] * z, -8 * z, p[1] * z, 11 * z, 0, p[0] ? '#e87818' : '#f79030'); }); c.fillStyle = G2; c.fillRect(x - 2, y - 24 * z, 4, 7 * z); } }
    else if (k === 'peas' || k === 'sweetpeas') { c.strokeStyle = '#c8a878'; c.lineWidth = 1.6; [[-10, 0], [10, 0]].forEach(function (p) { c.beginPath(); c.moveTo(x + p[0], y); c.lineTo(x, y - 50); c.stroke(); }); for (i = 0; i < 11 * s; i++) leaf(Math.sin(i * 1.7) * (10 - i * 0.6), -4 - i * 4.4, 5, 3.4, i, i % 2 ? G3 : G1); if (u > 0.6) for (i = 0; i < 5; i++) { var py = -10 - i * 8, px = Math.sin(i * 2.4) * 8; if (k === 'sweetpeas') { dot(px, py, 4.4, ['#ff8ac0', '#c88aff', '#ffd0e4'][(i + j) % 3]); dot(px + 1, py + 2, 2.2, '#fff'); } else if (u >= 1) leaf(px, py, 7, 2.6, 1.1, '#9ae05a'); else dot(px, py, 2.6, '#fff'); } }
    else if (k === 'sunflowers') { stem(62 * s, G2, 3.4); for (i = 0; i < 4; i++) leaf((i % 2 ? 9 : -9) * s, -(12 + i * 11) * s, 10 * s, 5 * s, i % 2 ? -0.4 : 0.4, G1); if (u > 0.7) daisy(0, -64 * s, u >= 1 ? 17 : 9, '#ffc81e', '#6a3f1a', 14); }
    else if (k === 'mums') { for (i = 0; i < 9; i++) dot(((i * 29) % 25 - 12) * s, -(5 + (i * 7) % 14) * s, 7 * s, i % 2 ? G1 : G2); if (u > 0.6) for (i = 0; i < 13; i++) daisy(((i * 29) % 31 - 15), -7 - (i * 11) % 24, u >= 1 ? 7.4 : 4.2, ['#b8324a', '#e0902a', '#f4c430'][j % 3], '#ffe48a', 9); }
    else { var pal = { pansies: ['#7a48c8', '#f4c430', '#c84a8a'], zinnias: ['#f0503c', '#ff8a2a', '#ff5fa0'], asters: ['#8a6ae0', '#b08af0', '#6a54c8'] }[k] || ['#ff8ac0']; [[-9, 16], [0, 26], [10, 19]].forEach(function (p, n) { var ht = p[1] * s * (k === 'pansies' ? 0.75 : 1.25); c.strokeStyle = G2; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + p[0], y - ht); c.stroke(); leaf(p[0] * 0.6, -ht * 0.4, 6 * s, 3 * s, n, G1); if (u > 0.7) daisy(p[0], -ht, u >= 1 ? 8.5 : 4.5, pal[(n + j) % 3], '#ffe066', k === 'pansies' ? 5 : 11); else dot(p[0], -ht, 2.6, G3); }); }
  }
  function gardenBeds(c, t, small, which) {   // which: only the beds behind Kreos, or only the ones in front of him
    var sn = LOOK ? LOOK.snow : 0, wx = M.weather(S), rain = wx && wx.id === 'rain';
    M.GARDEN_ORDER.forEach(function (kind) { var G = S.garden[kind]; for (var i = 0; i < 6; i++) { var p = bedAt(kind, i); if (which && !which(p[1] + 30)) continue; var x = p[0] - GBED.w / 2, y = p[1] - GBED.h / 2, b = G && G.beds[i], wet = b && (b.w && !(!small && stillDry(kind, i)) || rain);
      if (!G) { if (small) continue; c.save(); c.setLineDash([9, 7]); c.strokeStyle = 'rgba(110,74,38,.55)'; c.lineWidth = 2.5; c.strokeRect(x + 5, y + 5, GBED.w - 10, GBED.h - 10); c.restore(); continue; }
      c.fillStyle = 'rgba(30,60,10,.28)'; c.fillRect(x + 4, y + 8, GBED.w, GBED.h); c.fillStyle = '#7a4f28'; c.fillRect(x, y, GBED.w, GBED.h + 5); c.fillStyle = '#b8864e'; c.fillRect(x, y, GBED.w, GBED.h - 2); c.fillStyle = '#d0a064'; c.fillRect(x, y, GBED.w, 3); c.strokeStyle = SOFT; c.lineWidth = 1; c.strokeRect(x, y, GBED.w, GBED.h + 5);
      c.fillStyle = wet ? '#4a2f1c' : '#7a5434'; c.fillRect(x + 7, y + 7, GBED.w - 14, GBED.h - 16); c.fillStyle = wet ? '#3a2414' : '#64432a'; for (var q = 0; q < 3; q++) c.fillRect(x + 9, y + 18 + q * 18, GBED.w - 18, 3); if (b && b.c) { c.fillStyle = 'rgba(60,70,50,.75)'; for (q = 0; q < 9; q++) { c.beginPath(); c.ellipse(x + 15 + q * 9.4, y + 14 + (q * 23) % 44, 5, 2.4, q, 0, 7); c.fill(); } }
      if (sn > 0.25) { c.fillStyle = 'rgba(248,251,255,' + Math.min(0.95, sn * 1.1).toFixed(2) + ')'; c.beginPath(); c.roundRect ? c.roundRect(x + 5, y + 3, GBED.w - 10, GBED.h - 12, 9) : c.rect(x + 5, y + 3, GBED.w - 10, GBED.h - 12); c.fill(); c.fillStyle = 'rgba(150,180,220,.25)'; c.fillRect(x + 12, y + GBED.h - 18, GBED.w - 24, 4); }
      if (b) { var u = Math.min(1, b.g / M.CROPS[b.k].need), sw = prefs.reducedMotion || small ? 0 : Math.sin(t * 1.4 + i + p[0]) * 0.03; [[-31, 2], [0, 13], [31, 4], [-16, 24], [17, 26]].forEach(function (o, j) { if (b.k === 'pumpkins' && j > 1) return; c.save(); c.translate(p[0] + (b.k === 'pumpkins' ? (j ? 24 : -22) : o[0]), p[1] + (b.k === 'pumpkins' ? 16 : o[1])); c.rotate(sw); plantArt(c, b.k, u, 0, 0, j + i); c.restore(); }); if (M.bedReady(b) && !small && !prefs.reducedMotion) sparkle(c, p[0] + 38, p[1] - 34, 9, 0.5 + 0.5 * Math.sin(t * 3 + i)); } } });
  }
  // the barn, at any point of being built. st: M.barnStep. x: its left side, y: the ground
  function barnArt(c, x, y, st) {
    var w = 176, h = 84, i, r = rng(303), top = y - h, ridge = top - 62, sn = LOOK ? LOOK.snow : 0, wood = function (x0, y0, x1, y1, lw) { c.lineCap = 'butt'; c.strokeStyle = '#6e4a26'; c.lineWidth = lw + 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.strokeStyle = '#d6a868'; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.lineCap = 'round'; };
    c.fillStyle = 'rgba(30,60,10,.25)'; c.beginPath(); c.ellipse(x + w / 2 + 6, y + 3, w * 0.58, 10, 0, 0, 7); c.fill();
    c.fillStyle = '#b9a98c'; c.fillRect(x - 4, y - 8, w + 8, 10); c.strokeStyle = SOFT; c.lineWidth = 1; c.strokeRect(x - 4, y - 8, w + 8, 10);   // the footing
    if (st === 0) { [[x, y - 8], [x + w, y - 8], [x, y - 40], [x + w, y - 40]].forEach(function (p) { wood(p[0], p[1] + 8, p[0], p[1] - 12, 4); }); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x, y - 46, w, 32); return; }
    var roof = [[x - 8, top + 4], [x + 26, top - 40], [x + w / 2, ridge], [x + w - 26, top - 40], [x + w + 8, top + 4]];
    if (st >= 3) {   // walls: half of them on the way, all of them when it's finished
      var many = st === 4 ? 16 : 9; c.save(); c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x, top + 4); c.lineTo(roof[1][0], roof[1][1]); c.lineTo(roof[2][0], roof[2][1]); c.lineTo(roof[3][0], roof[3][1]); c.lineTo(x + w, top + 4); c.lineTo(x + w, y - 8); c.closePath(); c.clip(); for (i = 0; i < many; i++) plank(c, x + i * w / 16, ridge, w / 16, y - ridge - 8, i % 2 ? '#c23a30' : '#b43228', '#7e1f1a', r, true); c.restore(); }
    if (st < 4) { for (i = 0; i < 5; i++) if (st < 3 || i > 1) wood(x + i * w / 4, y - 8, x + i * w / 4, top + 2, 6); if (st >= 2) { wood(x - 2, top + 2, x + w + 2, top + 2, 6); for (i = 0; i < 4; i++) wood(roof[i][0], roof[i][1], roof[i + 1][0], roof[i + 1][1], 6); wood(x + w / 2, top, x + w / 2, ridge, 5); wood(roof[1][0], roof[1][1], roof[3][0], roof[3][1], 5); } }
    else {
      var white = function (a) { c.strokeStyle = '#fff8ec'; c.lineWidth = 5; c.lineJoin = 'miter'; c.beginPath(); a.forEach(function (p, n) { if (n) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); };
      c.fillStyle = '#8e2620'; c.fillRect(x + 52, y - 66, 72, 58); white([[x + 52, y - 8], [x + 52, y - 66], [x + 124, y - 66], [x + 124, y - 8]]); white([[x + 88, y - 66], [x + 88, y - 8]]); [[52, 88], [88, 124]].forEach(function (d) { white([[x + d[0], y - 66], [x + d[1], y - 8]]); white([[x + d[1], y - 66], [x + d[0], y - 8]]); });
      c.fillStyle = '#5a1a16'; c.fillRect(x + 74, top - 34, 28, 26); white([[x + 74, top - 8], [x + 74, top - 34], [x + 102, top - 34], [x + 102, top - 8], [x + 71, top - 8]]); c.fillStyle = '#f2c14e'; c.fillRect(x + 78, top - 18, 20, 8);
      c.lineJoin = 'round'; [['#3c4048', 15], ['#6a707c', 10]].forEach(function (q) { c.strokeStyle = q[0]; c.lineWidth = q[1]; c.beginPath(); roof.forEach(function (p, n) { if (n) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); }); if (sn > 0.2) { c.strokeStyle = 'rgba(250,252,255,' + Math.min(1, sn * 1.2).toFixed(2) + ')'; c.lineWidth = 8; c.beginPath(); roof.forEach(function (p, n) { if (n) c.lineTo(p[0], p[1] - 5); else c.moveTo(p[0], p[1] - 5); }); c.stroke(); }
      c.fillStyle = '#7a4f28'; c.fillRect(x + w + 10, y - 42, 30, 40); c.fillStyle = '#a8763f'; c.fillRect(x + w + 12, y - 42, 26, 40); c.fillStyle = '#4a4c54'; c.fillRect(x + w + 9, y - 34, 32, 4); c.fillRect(x + w + 9, y - 14, 32, 4); c.fillStyle = '#5ab4e8'; c.beginPath(); c.ellipse(x + w + 25, y - 42, 14, 4, 0, 0, 7); c.fill(); c.strokeStyle = '#6a707c'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + w + 8, top + 8); c.lineTo(x + w + 24, top + 16); c.lineTo(x + w + 24, y - 46); c.stroke();   // the rain barrel, and the pipe down from the roof
    }
  }
  function barnSite(c, t) {
    var st = M.barnStep(S); if (st < 0) return; barnArt(c, 44, 180, st); if (st === 4) return;
    var r = rng(8), wx = M.weather(S), off = wx && /^(rain|snow)$/.test(wx.id); for (var i = 0; i < 6; i++) plank(c, 252 + (i % 2) * 4, 174 - i * 7, 62, 7, i % 2 ? '#e2b882' : '#d6a868', '#8e5f30', r, false);   // a stack of boards
    if (off || isNight(S.time || 0)) return; [['slim', 96, 192, 1], ['kwaai', 214, 193, -1]].forEach(function (f, n) { var hit = prefs.reducedMotion ? 0 : Math.max(0, Math.sin(t * 6 + n * 2)); drawFriend(c, f[1 - 1], f[1], f[2], t, 0.66, { flip: f[3], wave: (t + n * 3) % 9 > 7.6 }); c.save(); c.translate(f[1] + f[3] * 22, f[2] - 24); c.rotate(f[3] * (-0.9 + hit * 0.9)); c.fillStyle = '#8a5a2a'; c.fillRect(-1.6, -17, 3.4, 19); c.fillStyle = '#5a5e68'; c.fillRect(-6.5, -21, 13, 7); c.restore(); });   // Slim and Kwaai, hammering away
  }
  function gardenScene(c, t, nowS) {
    var s = cv.width / W; LIGHTS = []; GLOWS = []; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(placeLayer('garden', gardenBack), 0, 0); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    barnSite(c, t); gardenBeds(c, t, false, function (y) { return y <= GK.y; }); GK.was = {}; M.GARDEN_ORDER.forEach(function (k) { if (S.garden[k]) GK.was[k] = S.garden[k].beds.map(function (b) { return !!b && b.w; }); });
    M.GARDEN_ORDER.forEach(function (kind) { var x = kind === 'veg' ? 206 : 600; c.save(); plank(c, x - 78, 196, 156, 26, '#fbf0d4', '#a3733e', rng(kind.length), false); c.fillStyle = INK; c.font = '900 14px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(M.GARDENS[kind].name.toUpperCase(), x, 209.5, 148); c.restore(); });
    if (S.garden.flowers && !prefs.reducedMotion && S.garden.flowers.beds.some(M.bedReady) && !isNight(S.time || 0) && M.season(S).id !== 'winter') for (var i = 0; i < 3; i++) { var bx = 600 + Math.sin(t * 0.5 + i * 2.1) * 130, by = 300 + Math.sin(t * 0.8 + i * 1.7) * 55, f = Math.abs(Math.sin(t * 11 + i)); c.fillStyle = ['#ff9a2a', '#ffe066', '#9ad0ff'][i]; [[-1, 1], [1, 1]].forEach(function (w) { c.beginPath(); c.ellipse(bx + w[0] * 5 * f, by, 6 * f + 1, 7, w[0] * 0.4, 0, 7); c.fill(); }); c.fillStyle = INK; c.fillRect(bx - 1, by - 5, 2, 11); }   // butterflies, once something's in bloom
gardenKreos(c, t, nowS); gardenBeds(c, t, false, function (y) { return y > GK.y; });
  }
  function gardenKreos(c, t, nowS) {
    var dt = Math.min(0.05, nowS - (GK.last || nowS)); GK.last = nowS; var keyed = gardenKeys(dt); if ((S.garden.veg || S.garden.flowers) && !(GK.job && GK.job.can)) waterCan(c, CANAT[0], CANAT[1] - 22, 0);
    if (GK.job && GK.job.route) { if (prefs.reducedMotion) GK.job = null; else return gardenWater(c, t, nowS, dt); }
    var left = 140 * dt, walk = keyed || GK.path.length > 0; while (left > 0 && GK.path.length) { var q = GK.path[0], dx = q[0] - GK.x, dy = q[1] - GK.y, d = Math.hypot(dx, dy); if (Math.abs(dx) > 1) GK.dir = dx < 0 ? -1 : 1; if (d <= left) { GK.x = q[0]; GK.y = q[1]; left -= d; GK.path.shift(); } else { GK.x += dx / d * left; GK.y += dy / d * left; left = 0; } }
    if (!walk && GK.job && GK.at < 0) GK.at = nowS;
    var e = GK.job && GK.at > 0 ? nowS - GK.at : 9, busy = e < 1.3; if (GK.job && e >= 1.3 && GK.at > 0) GK.job = null;
    drawKreos(c, GK.x, GK.y, t, 0.72, walk ? { walk: t * 6.5, flip: GK.dir } : busy ? { work: true, flip: GK.dir } : { wave: (t % 11) < 1.2 });
  }
  // a frame while Kreos is at home or at the market: the place's scene, the weather, the time of day and lights
  function placeFrame(c, t, nowS, now) {
    var s = cv.width / W, p = placeOf();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    INDOORS_DRAW = p === 'home' || p === 'garage'; FLAT = RPG(); if (CUT && !FLAT) CUT = null; POST.length = 0; var low = FLAT ? LOW.getContext('2d') : c;
    if (OVER && (p !== OVER.place || MAP.open)) overEnd();   // he went somewhere else from the map
    if (OVER) { overScene(low, t, nowS); if (FLAT) pixelate(c, 1); INDOORS_DRAW = false; clockLast = now; requestAnimationFrame(frame); return; }
    if (p === 'market') marketScene(c, t, nowS); else if (p === 'garage') garageScene(c, t, nowS); else if (p === 'forest') woodsScene(c, t, nowS); else if (p === 'cave') caveScene(c, t, nowS); else if (p === 'village') realmScene(low, t, nowS); else if (p === 'shops') shopsScene(c, t, nowS); else if (p === 'garden') gardenScene(c, t, nowS); else homeScene(c, t, nowS);
    INDOORS_DRAW = false;
    var nt = isNight(S.time || 0); if (nt !== placeFrame.night) { placeFrame.night = nt; render(); }   // refresh buttons (like Read a book) at nightfall and morning
    c.setTransform(s, 0, 0, s, 0, 0);
    if (p === 'market' || p === 'forest' || p === 'shops' || p === 'garden') weatherFx(c, t);
    INDOORS = p !== 'market' && p !== 'forest' && p !== 'shops' && p !== 'garden'; if (p !== 'cave' && p !== 'village') tint(c, lightTime(), t); INDOORS = false;   // the cave has its own dark
    if (p !== 'village') placeGlow(c);
    if (FLAT && RPG()) {
      var bk = battleOn() ? S.realm.foe.id : null; if (bk !== BSTART.key) { BSTART = { key: bk, at: bk ? nowS : -99 }; BCUR = 0; } var be = nowS - BSTART.at, burst = be < 0.55 && !prefs.reducedMotion;   // a battle starts: the picture breaks up into big blocks for a moment
      pixelate(c, burst ? 1 + Math.sin(be / 0.55 * Math.PI) * 9 : 1); if (burst) { c.fillStyle = 'rgba(255,255,255,' + (0.35 * Math.abs(Math.sin(be * 17))).toFixed(2) + ')'; c.fillRect(0, 0, W, H); }
    }
    sceneFade(c);
    dreamSwirl(c, nowS);
    stepSleep(c);
    tickClock(now);
    requestAnimationFrame(frame);
  }

  // --- the map: the pond, the house and the market in the pond's style, joined by footpaths
  function mapTree(c, x, y, k, i) {
    var cover = LOOK ? LOOK.leafCover : 1, turn = LOOK ? LOOK.leafTurn : 0, sn = LOOK ? LOOK.snow : 0, r = rng(400 + i);
    c.fillStyle = 'rgba(' + Math.round(30 + 60 * sn) + ',' + Math.round(60 + 45 * sn) + ',' + Math.round(10 + 130 * sn) + ',.28)'; c.beginPath(); c.ellipse(x + 6 * k, y + 2, 16 * k, 5 * k, 0, 0, 7); c.fill();
    c.fillStyle = lin(c, x - 3 * k, 0, x + 3 * k, 0, '#a77548', '#5a3a1e'); c.fillRect(x - 2.5 * k, y - 14 * k, 5 * k, 15 * k);
    if (cover < 0.6) { c.strokeStyle = '#6b4a2a'; c.lineWidth = 1.4 * k; [[-9, -30], [8, -32], [0, -36], [-13, -22], [12, -24]].forEach(function (b) { c.beginPath(); c.moveTo(x, y - 12 * k); c.quadraticCurveTo(x + b[0] * 0.3 * k, y - 22 * k, x + b[0] * k, y + b[1] * k); c.stroke(); }); }
    if (cover > 0.1) {
      c.globalAlpha = Math.min(1, cover * 1.4);
      [[0, -26, 13], [-9, -20, 10], [9, -21, 10], [-4, -31, 9], [5, -16, 9]].forEach(function (p) { c.fillStyle = mix('#2f6f2a', '#7a3a18', turn); c.beginPath(); c.arc(x + p[0] * k, y + p[1] * k, p[2] * k, 0, 7); c.fill(); });
      for (var l = 0; l < 26; l++) { var a = r() * 6.3, d = Math.sqrt(r()) * 13, lx = x + Math.cos(a) * d * k, ly = y - 23 * k + Math.sin(a) * d * 0.85 * k, sh = Math.max(0, Math.min(1, 0.5 - Math.sin(a) * d / 20 - Math.cos(a) * d / 30 + (r() - 0.5) * 0.4));
        mulberryLeaf(c, lx, ly, 5 * k, a + 1.6, mix(sh < 0.35 ? '#3b8c35' : sh < 0.7 ? '#56a944' : '#86cf62', AUTUMN[Math.floor(sh * 3.99)], turn)); }
      c.globalAlpha = 1;
    }
    if (sn > 0.3) { c.fillStyle = 'rgba(250,252,255,' + Math.min(1, sn).toFixed(2) + ')'; c.beginPath(); c.ellipse(x - 2 * k, y - (cover > 0.3 ? 36 : 34) * k, 8 * k, 2.6 * k, 0, 0, 7); c.fill(); }
  }
  var MAPAT = { pond: [240, 300], home: [416, 172], garage: [532, 172], market: [640, 425], forest: [276, 118], shops: [724, 300], garden: [658, 172], cave: [276, 74] };
  function woodsAt() { return S.woods && S.woods.found ? [136, 44] : MAPAT.forest; }   // once the cave is there in the middle of the woods, the woods' own name moves over to the left
  var MAPATHS = ['M262 236C266 214 270 196 274 180', 'M346 258C380 236 400 222 428 214', 'M500 232C540 300 590 340 618 380', 'M690 404C708 380 716 364 720 350', 'M352 344C440 400 510 424 556 430'];
  function mapArt(mc) {
    var s = mc.width / W, c = mc.getContext('2d'), sn = LOOK ? LOOK.snow : 0;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(ground(true), 0, 0, mc.width, mc.height); c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    var frz = streamFrozen(), sp = 'M-10 72C90 100 120 200 176 262';
    c.strokeStyle = '#d9c48c'; c.lineWidth = 28; c.stroke(new Path2D(sp)); c.strokeStyle = frz > 0.5 ? '#dcebf5' : '#3a9fcf'; c.lineWidth = 18; c.stroke(new Path2D(sp));
    if (frz <= 0.5) { c.strokeStyle = 'rgba(200,240,255,.55)'; c.lineWidth = 3; c.setLineDash([10, 14]); c.stroke(new Path2D(sp)); c.setLineDash([]); }
    MAPATHS.forEach(function (d) {
      var p = new Path2D(d); c.strokeStyle = 'rgba(120,90,40,.35)'; c.lineWidth = 26; c.stroke(p); c.strokeStyle = '#e2cc94'; c.lineWidth = 21; c.stroke(p); c.strokeStyle = 'rgba(255,245,215,.6)'; c.lineWidth = 7; c.stroke(p);
    });
    var pr = rng(17); [[384, 236], [410, 222], [540, 300], [580, 342], [420, 386], [480, 412], [520, 424]].forEach(function (p) { stone(c, p[0] + (pr() - 0.5) * 10, p[1] + (pr() - 0.5) * 8, 3, 2, pr, false); });
    // the pond, with the same wandering shoreline as the real one
    var shore = function (k, dx, dy, fill) { c.save(); c.translate(240 + dx, 306 + dy); c.scale(0.424, 0.43); c.translate(-POND.x, -POND.y); c.beginPath(); shorePath(c, k, POND.y, 0); c.restore(); c.fillStyle = fill; c.fill(); };
    shore(1.2, 5, 7, 'rgba(30,60,10,.2)'); shore(1.15, 0, 0, lin(c, 0, 230, 0, 380, '#efdcaa', '#cdb37a')); shore(1.02, 0, 0, '#b89a62');
    var ice = M.iceCover(S); shore(0.99, 0, 1, lin(c, 0, 250, 0, 360, '#16749e', '#79d6ef'));
    c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.ellipse(220, 284, 62, 14, -0.08, 0, 7); c.fill();
    if (ice > 0) shore(0.99, 0, 1, 'rgba(232,243,251,' + Math.min(0.92, ice).toFixed(2) + ')');
    var rr = rng(23); for (var k = 0; k < 26; k++) { var a = k / 26 * Math.PI * 2 + (rr() - 0.5) * 0.16; if (rr() < 0.25) continue; var sp2 = shorePoint(a, 1.06 + rr() * 0.07, POND.y); stone(c, 240 + (sp2[0] - POND.x) * 0.424, 306 + (sp2[1] - POND.y) * 0.43, 3 + rr() * 3, 2.2 + rr() * 1.4, rr, true); }
    if (V.ducks.built) { c.save(); c.translate(150, 214); c.scale(0.45, 0.45); duckHouse(c, -52, -64); if (sn > 0.12) roofSnow(c, -52, -64, sn); c.restore(); }
    c.save(); c.translate(200, 226); c.scale(0.45, 0.45); hay(c, 0, 0); c.restore();
    // Kreos's house right by the pond, with the garage built onto its side
    c.strokeStyle = '#e2cc94'; c.lineWidth = 14; c.beginPath(); c.moveTo(512, 206); c.quadraticCurveTo(516, 226, 528, 240); c.stroke();   // the driveway
    garage(c, 478, 162, 62, 42, 67);
    cottage(c, 400, 156, 64, 42, ['#f2e2c4', '#c9b08a', '#8a5434'], 61);
    var fr = rng(63); for (var f = 0; f < 5; f++) plank(c, 386 + f * 18, 206, 4, 12, '#e2b882', '#8e5f30', fr, true); plank(c, 384, 210, 80, 3, '#d8ad75', '#9c6c3a', fr, false);
    if (S.woods && S.woods.found) { c.save(); c.translate(MAPAT.cave[0], MAPAT.cave[1] + 4); c.scale(0.42, 0.42); c.translate(-CAVE.x, -CAVE.y); caveMouth0(c); c.restore(); }   // the cave, once Kreos has found it
    c.save(); c.beginPath(); c.ellipse(646, 449, 92, 44, 0, 0, 7); c.fillStyle = lin(c, 0, 405, 0, 495, '#e3cf9e', '#d2b884'); c.fill(); c.clip(); cobbles(c, 71, 550, 405, 740, 495); c.restore();
    if (sn > 0.12) { c.fillStyle = 'rgba(248,251,255,' + Math.min(0.85, (sn - 0.12) * 1.5).toFixed(2) + ')'; c.beginPath(); c.ellipse(646, 449, 92, 44, 0, 0, 7); c.fill(); }
    shopRow(c, 724, 300, 0.32);
    if (M.groceryOpen(S)) { c.save(); c.translate(658, 176); c.scale(0.2, 0.2); c.translate(-400, -330); if (M.barnStep(S) >= 0) barnArt(c, 44, 180, M.barnStep(S)); gardenBeds(c, 0, true); c.restore(); }
    STALLS.forEach(function (st, i) { c.save(); c.translate(576 + i * 52, 449); c.scale(0.22, 0.22); stallBack(c, 0, 0, 50 + i); stallFront(c, 0, 0, st.cols, '', 70 + i); c.restore(); });
    recolor(mc, LOOK);
    var spots = [], tr = rng(91); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.lineWidth = 64 * s;
    var paths = MAPATHS.map(function (d) { var P2 = new Path2D(); P2.addPath(new Path2D(d), new DOMMatrix([s, 0, 0, s, 0, 0])); return P2; });
    for (var n = 0; n < 70; n++) { var tx = 20 + tr() * 760, ty = 30 + tr() * 520;
      if (Math.hypot((tx - 240) / 160, (ty - 306) / 110) < 1 || Math.hypot((tx - 520) / 168, (ty - 180) / 84) < 1 || Math.hypot((tx - 648) / 86, (ty - 178) / 60) < 1 || Math.hypot((tx - 646) / 120, (ty - 445) / 80) < 1 || Math.hypot((tx - 276) / 124, (ty - 84) / 76) < 1 || Math.hypot((tx - 724) / 70, (ty - 296) / 50) < 1 || (S.woods && S.woods.found && Math.hypot((tx - MAPAT.cave[0]) / 60, (ty - MAPAT.cave[1]) / 50) < 1)) continue;
      if (paths.some(function (P2) { return c.isPointInStroke(P2, tx * s, ty * s); })) continue;
      if (tx < 200 && Math.abs(ty - (72 + tx * 0.95)) < 40) continue;
      spots.push([tx, ty]); }
    // the woods, north of the pond: a thick stand of trees around a small clearing where the path ends
    var wr = rng(57); for (var wn = 0; wn < 44; wn++) { var wa = wr() * Math.PI * 2, wd = 0.45 + Math.sqrt(wr()) * 0.6, wx = 276 + Math.cos(wa) * 116 * wd, wy = 82 + Math.sin(wa) * 62 * wd; if (wy > 22 && wy < 170 && !(Math.abs(wx - 276) < 70 && wy > 112) && !(S.woods && S.woods.found && Math.hypot((wx - MAPAT.cave[0]) / 52, (wy - MAPAT.cave[1] + 14) / 46) < 1)) spots.push([wx, wy, 1]); }
    if (S.woods && S.woods.found) [[176, 60], [196, 40], [214, 66], [188, 88], [210, 98], [228, 46], [166, 92], [228, 112], [252, 30], [276, 26], [300, 30], [324, 46], [340, 68], [326, 112], [346, 98], [362, 48], [372, 76], [358, 116], [384, 34], [212, 24], [340, 24], [150, 74], [236, 24], [316, 22]].forEach(function (p) { spots.push([p[0], p[1], 1]); });   // trees close in all round the cave
    c.restore(); spots.sort(function (a, b) { return a[1] - b[1]; }).forEach(function (p, i) { if (p[2] && i % 2) pineTree(c, p[0], p[1], 0.36 + (i % 3) * 0.05, i); else mapTree(c, p[0], p[1], 0.9 + (i % 3) * 0.15, i); });
    var at = placeOf() === 'forest' ? S.woods.found && M.woodsTile(S).cave ? MAPAT.cave : woodsAt() : MAPAT[placeOf()];
    if (M.townOpen(S) && M.marketOpen(S)) { drawFriend(c, 'cogi', 634, 445, 0, 0.3, { flip: -1 }); drawFriend(c, 'oulik', 686, 445, 0, 0.3, {}); }
    drawKreos(c, at[0] + (placeOf() === 'pond' ? 70 : -34), at[1] + (placeOf() === 'pond' ? 66 : 34), 0, 0.5, {});
  }
  function mapImage() { var mc = document.createElement('canvas'); mc.width = cv.width; mc.height = Math.round(cv.width * H / W); mapArt(mc); return mc.toDataURL('image/jpeg', 0.9); }

  // a soft crossfade whenever the scene changes: walking home to bed, nightfall at home, morning, travel
  var SCN = { key: null, at: -99, img: document.createElement('canvas'), len: 1.3 };
  function whichScene() { var p = placeOf(); return p === 'home' && isNight(S.time || 0) ? 'bed' : p; }
  function sceneChange() {
    var key = whichScene();
    if (SCN.key !== null && key !== SCN.key && !prefs.reducedMotion) {
      SCN.img.width = cv.width; SCN.img.height = cv.height; SCN.img.getContext('2d').drawImage(cv, 0, 0); SCN.at = performance.now() / 1000;
    }
    if (key !== SCN.key) { MKT.lit = null; CLOSE.at = 0; CLOSE.done = false; SHOP = {}; FB = null; FBAT = performance.now() / 1000; }   // a fresh look at the market each time you arrive
    if (key !== SCN.key && placeOf() !== 'garage') garageStop();
    SCN.key = key;
  }
  function sceneFade(c) {
    var e = performance.now() / 1000 - SCN.at; if (e >= SCN.len || SCN.img.width !== cv.width) return;
    var u = e / SCN.len, a = 1 - u * u * (3 - 2 * u);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.drawImage(SCN.img, 0, 0); c.restore();
  }
  function frame(now) {
    keepPace(now); sceneChange();
    if (now - SYNCED > 1000) { SYNCED = now; syncMusic(); }   // a place can go quiet on its own (the DJ packs up at dusk, Kreos falls asleep)
    var t = prefs.reducedMotion ? 0 : now / 1000, c = cx, s = cv.width / W;
    V = VS || S; stepWater(); LASTSWIM = SWIM; SWIM = []; LOOK = M.seasonLook(S);
    if (MAP.open) mapSky(now); else MAPSKY.at = 0;
    var nowS = performance.now() / 1000;
    if (placeOf() !== 'pond') return placeFrame(c, t, nowS, now);   // at home or at the market: that place's scene
    // first fill: water runs down the stream once the gate is open, and the pond fills from
    // the stream mouth over about two days; the land greens outward over about three
    var hasW = V.flags.filling || V.flags.filled, part = hasW && !V.flags.full;
    var streamP = part ? Math.min(1, GATE.g * 1.3) : 1, pondP = part ? Math.max(0, Math.min(1, shownWater() / 100)) : 1;
    var wet = hasW && pondP > 0.02, green = hasW ? M.greenness(S) : 0;
    STREAMX = part ? -14 + 230 * streamP : 1e4;
    var frozen = M.ducksOffIce(S), acc = !!(V.ducks.built && V.ducks.access && wet && !frozen);
    if (DK.access === null || prefs.reducedMotion) DK.access = acc;
    if (acc !== DK.access) { DK.access = acc; DK.start = nowS; }
    var duckMoving = nowS - DK.start < DK.len(V.ducks.n);
    var asleep = isNight(S.time || 0);
    if (DN.inside === null || prefs.reducedMotion) DN.inside = asleep;
    if (asleep !== DN.inside) { DN.inside = asleep; DN.start = nowS; }
    var duckNightMoving = nowS - DN.start < DN.len(V.ducks.n), duckNight = DN.inside || duckNightMoving;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (green >= 1) c.drawImage(scenery(true), 0, 0);
    else {
      c.drawImage(scenery(false), 0, 0);
      if (green > 0) {   // green spreads out from the water's edge, with a soft rim
        [[40, 0.2], [20, 0.3], [0, 0.4], [-20, 0.55], [-40, 1]].forEach(function (ring) {
          var k = s, gr = green * 1.15 + ring[0] / 700;
          if (gr <= 0) return;
          c.save(); c.globalAlpha = ring[1]; c.beginPath(); c.ellipse(POND.x * k, POND.y * k, (POND.rx * 1.05 + gr * 620) * k, (POND.ry * 1.1 + gr * 420) * k, 0, 0, 7); c.clip(); c.drawImage(scenery(true), 0, 0); c.restore();
        });
      }
    }
    c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round';
    bedPlants(c, t, green > 0.5);
    if (green > 0.5) groundLeaves(c);
    var angelHere = KW.trick && KW.trick.angel && typeof KW.trick.at === 'number' && (t - KW.trick.at) < ANGEL_T.up;
    if (LOOK && LOOK.snow > 0.5) angelsToday().forEach(function (A) {
      if (angelHere && A.at === KW.trick.at) return;   // the one being made is drawn with Kreos
      // each fills in with snow over about half a day, twice as fast while snow is falling
      var wxA = M.weather(S), fillIn = ((S.time || 0) - A.made) / (wxA && wxA.id === 'snow' ? 0.25 : 0.5), fadeA = Math.max(0, 1 - fillIn);
      if (fadeA > 0) { c.save(); c.translate(A.x, A.y); c.scale(A.k * A.flip, A.k); angelPrint(c, 99, fadeA); c.restore(); }
    });
    litter(c);
    treasureX(c, t);
    if (V.ducks.built && !building() && V.ducks.nest > 0) {   // straw nest by the door, with today's eggs
      var nx = 136, ny = 174; c.fillStyle = 'rgba(30,60,10,.25)'; c.beginPath(); c.ellipse(nx + 2, ny + 4, 19, 6, 0, 0, 7); c.fill();
      c.fillStyle = '#d9b95a'; c.beginPath(); c.ellipse(nx, ny, 18, 7, 0, 0, 7); c.fill(); c.fillStyle = '#b8963a'; c.beginPath(); c.ellipse(nx, ny - 1, 13, 4, 0, 0, 7); c.fill();
      for (var eg = 0; eg < Math.min(8, V.ducks.nest); eg++) { var ex2 = nx - 10 + (eg % 4) * 6.5, ey2 = ny - 3 - Math.floor(eg / 4) * 3.5; c.fillStyle = '#fbf6ea'; c.beginPath(); c.ellipse(ex2, ey2, 3.4, 4.3, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(ex2 - 1, ey2 - 1.6, 1, 0, 7); c.fill(); }
    }
    if (V.ducks.built && building()) {   // the duck house rises board by board
      var bp = Math.min(1, (nowS - BUILD.at) / BUILD.len), top = 158 - bp * 112;
      c.save(); c.beginPath(); c.rect(40, top, 160, 170 - top); c.clip(); duckHouse(c, 72, 84); c.restore();
      c.strokeStyle = '#c9a66a'; c.lineWidth = 2; c.beginPath(); c.moveTo(66, top); c.lineTo(182, top); c.stroke();
    }
    inlet(c, t, hasW && streamP > 0, V.flags.inletClear);
    if (wet) {
      var FE = [212 + (POND.x - 212) * pondP, 298 + (POND.y - 298) * pondP, 20 + POND.rx * 1.2 * pondP, 12 + POND.ry * 1.2 * pondP];   // the spreading water's edge
      if (part) {
        // damp, darker soil just ahead of the water as it soaks into the dry basin, following the puddle's uneven edge
        c.save(); shorePath(c, 1, POND.y + 4, 0); c.clip();
        [48, 42, 36, 30, 25, 20, 15, 11, 7, 3].map(function (g, n) { return [g, 0.045 + n * 0.006]; }).forEach(function (D) { c.fillStyle = 'rgba(58,38,20,' + D[1] + ')'; blobPath(c, FE, D[0]); c.fill(); });
        c.restore();
        c.save(); blobPath(c, FE, 0); c.clip();
      }
      var wv = water(c, t);
      // where the stream runs in: a soft plume of stream-colored water that spreads and fades into the pond (no hard edges)
      var inflowA = 1 - Math.max(streamFrozen(), M.iceCover(S));   // fresh water flowing in: none once the stream freezes
      if (V.flags.inletClear && inflowA > 0.02) { var lvM = 0.9 + 0.1 * shownWater() / 100; c.save(); c.globalAlpha = inflowA; shorePath(c, lvM, POND.y + 4, 0); c.clip(); var mg = c.createRadialGradient(176, 298, 0, 176, 298, 115); mg.addColorStop(0, 'rgba(42,155,200,.9)'); mg.addColorStop(0.3, 'rgba(42,155,200,.55)'); mg.addColorStop(0.65, 'rgba(42,155,200,.18)'); mg.addColorStop(1, 'rgba(42,155,200,0)'); c.fillStyle = mg; c.beginPath(); c.ellipse(176, 298, 115, 80, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
      drawSchool(c, t, prefs.reducedMotion);
      surface(c, t, wv); algae(c, t); floaters(c, t);
      // water plants come in one by one as the pond settles
      [[POND.x - 170, POND.y + 50, 0.3, true], [POND.x + 190, POND.y + 30, 2.2, false], [POND.x - 120, POND.y + 95, 4, false], [POND.x + 60, POND.y + 105, 1.2, true]].forEach(function (L, i) { if (green >= 0.35 + i * 0.15 && pondP > 0.6 && !(LOOK && (LOOK.w.winter > 0.5 || (LOOK.w.fall > 0.5 && LOOK.leafCover < 0.5) || (i > 1 && LOOK.w.winter + LOOK.w.fall > 0.6)))) lily(c, L[0], L[1], L[2], t, i, L[3] && LOOK && LOOK.w.spring + LOOK.w.summer >= 0.5); });   // lilies die back in late fall and flower only in spring and summer
      seasonWater(c, t);   // seasonal water colour, floating leaves and ice go over the water plants
      if (part) {
        c.restore();
        // soften the water's leading edge: a shallow, half-clear fringe instead of a hard line
        c.save(); shorePath(c, 1, POND.y + 4, 0); c.clip();
        [[14, 'rgba(60,140,170,.22)'], [7, 'rgba(70,160,190,.35)'], [2, 'rgba(220,245,250,.35)']].forEach(function (L) { c.lineWidth = L[0]; c.strokeStyle = L[1]; blobPath(c, FE, 0); c.stroke(); });
        c.restore();
      }
      // where the stream meets the pond water: a soft wash across the bank edge so there is no straight seam
      if (V.flags.inletClear && (wet || part)) {
        var smA = 1 - streamFrozen(), smIce = 1 - smA;   // frozen: the seam is ice too
        var sm = c.createRadialGradient(176, 299, 0, 176, 299, 34); sm.addColorStop(0, 'rgba(48,150,196,.75)'); sm.addColorStop(0.6, 'rgba(48,150,196,.35)'); sm.addColorStop(1, 'rgba(48,150,196,0)');
        c.save(); band(c, 1.0, 4); c.clip(); c.globalAlpha = smA; c.fillStyle = sm; c.beginPath(); c.ellipse(176, 299, 34, 26, 0, 0, Math.PI * 2); c.fill();
        if (smIce > 0) { c.globalAlpha = smIce; c.fillStyle = LOOK.snow > 0.3 ? 'rgba(244,249,253,.92)' : 'rgba(214,234,248,.88)'; c.beginPath(); c.ellipse(176, 299, 34, 26, 0, 0, Math.PI * 2); c.fill(); }
        c.restore();
      }
      if (V.ducks.built && V.ducks.access && !frozen && !duckMoving && !duckNight) for (var u = 0; u < V.ducks.n; u++) { var da = duckDa(t, u); duck(c, duckSwimX(da), duckSwimY(da), duckSwimX(da + 0.02) >= duckSwimX(da) ? 1 : -1, true, t, u); }
      aerator(c, t, V.today.aerated, V.today.stirred, pondP > 0.7);
    } else aerator(c, t, false, false, false);
    // the cattail by the stream mouth is there from the start; the others come up as the land greens
    [[POND.x - 238, POND.y - 22, 0, 0], [POND.x + 236, POND.y - 48, 1, 0.4], [POND.x - 180, POND.y + 118, 2, 0.7]].forEach(function (p) { if (p[3] === 0 || green >= p[3]) cattails(c, p[0], p[1], t, p[2]); });
    if (V.ducks.built && !building() && !(V.ducks.access && wet && !frozen) && !duckMoving && !duckNight) for (var v = 0; v < V.ducks.n; v++) {
      // in winter they huddle close together by the duck house and barely move
      var huddle = LOOK && LOOK.w.winter > 0.5, wx = huddle ? 92 + v * 17 + Math.sin(t * 0.2 + v * 1.9) * 2 : 64 + v * 30 + Math.sin(t * 0.35 + v * 1.9) * 10;
      duck(c, wx, 178 + (v % 2) * 9, Math.cos(t * 0.35 + v * 1.9) > 0 ? 1 : -1, false, t, v);
    }
    if (duckMoving && !duckNight) ducksMoving(c, t, nowS);
    if (V.ducks.built && duckNightMoving) ducksBedtime(c, t, nowS, acc);
    // trees and Kreos drawn back to front, so Kreos passes behind the trees in front
    var kz = placeOf() === 'pond' ? updateKreos(prefs.reducedMotion ? now / 1000 : t) : null; LASTK = kz;
    var pvn = $('place-view'), nightNow = isNight(S.time || 0); if (pvn.classList.contains('night') !== nightNow) pvn.classList.toggle('night', nightNow);
    var awayNow = nightBlocked('aerate', []) ; if (awayNow !== frame.away) { frame.away = awayNow; render(); }   // grey out pond jobs as Kreos heads home (and back in the morning)
    var sid = 'season-' + M.season(S).id; if (!pvn.classList.contains(sid)) { pvn.classList.remove('season-spring', 'season-summer', 'season-fall', 'season-winter'); pvn.classList.add(sid); }
    [{ y: 464, d: function () { tree(c, 90, 446, V.trees[0], 0, t); } }, { y: 513, d: function () { tree(c, 260, 495, V.trees[1], 1, t); } }, { y: 342, d: function () { tree(c, 735, 324, V.trees[2], 2, t); } },
     { y: kz ? kz.y : -1, d: function () { if (!kz) return; drawKreos(c, kz.x, kz.y, t, kz.k, kz.pose); if (kz.pose.work) workBits(c, kz, t); if (kz.pose.sleep) zzz(c, kz, nowS); } },
     { y: RP.y + 20, d: function () { recordPlayer(c, t); } }]   // the record player too, so Kreos can stand in front of it (still before the visitors)
      .sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { o.d(); });
    monarchs(c, t);
    // today's visitor, waiting by the pond with a purple "!" bubble
    var introOn = drawIntro(c, t, nowS);
    var vis = introOn ? null : shownVisitor();
    if (vis) {
      var vh = 130, wp = prefs.reducedMotion ? 1 : Math.min(1, (nowS - VIS.at) / 3), vx = 470 + 410 * Math.pow(1 - wp, 2);   // walks in from the right
      drawFriend(c, vis.friend.id, vx, 548, t, 1.1, { walk: wp < 1 ? t * 7 : undefined, flip: -1, wave: wp >= 1 && KW.job === null && (t % 9) < 1.2 });
      if (wp >= 1) { c.beginPath(); c.arc(532, 542 - vh, 16, 0, Math.PI * 2); shape(c, '#8c52ff', 2.5);
      c.fillStyle = '#fff'; c.font = '900 22px "Avenir Next", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', 532, 543 - vh); }
    }
    // a visitor who is done heads home, waving, the way they came
    if (!vis && VIS.last && nowS - VIS.out < 3.2 && !prefs.reducedMotion) {
      var op = (nowS - VIS.out) / 3.2; drawFriend(c, VIS.last, 470 + 410 * op * op, 548, t, 1.1, { walk: t * 7, flip: 1 });
    }
    drawHelper(c, t, nowS);   // a friend asked for help comes over and does the job
    // ring around the place the current objective points to
    showObjective(false);
    var target = !nextReady() || introOn ? null : !S.flags.inletClear ? 'inlet' : !S.flags.bankRepaired ? 'bank' : !S.flags.filling && !S.flags.filled ? 'inlet' : null;
    // (no purple ring: players find the next job themselves — Michael, 0.52)
    weatherFx(c, t);
    tint(c, lightTime(), t);
    sceneFade(c);
    stepSleep(c);
    tickClock(now);
    requestAnimationFrame(frame);
  }

  // ---------- start ----------
  friendPictures(); load(); statusText(); showMusic(prefs.music); resize(); render(); requestAnimationFrame(frame); startIntro();
})();
